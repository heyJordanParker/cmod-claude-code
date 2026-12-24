import { Glob } from 'bun'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, type Stats } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import type { AgentDefinition, CatalogItems, Hook, HookEvent, SkillDefinition, Tool } from '@cmodjs/core/agent.js'
import { cacheFolder, isObject, type JsonValue } from '@cmodjs/core/records.js'
import { toolsOf } from '@cmodjs/core/runtime/agents.js'
import { bunYaml } from '@cmodjs/core/runtime/bun.js'
import { processEvents } from '@cmodjs/core/session/session.js'
import { MetadataError, readMetadata } from '@cmodjs/core/utils/metadata.js'
import { messageOf } from '@cmodjs/core/utils/text.js'
import { home } from './cmod/files.js'
import { personOnly } from '../../src/person-only.js'
import type { KeptSkills } from '../../src/skills.js'
import { configRoot } from './cmod/settings.js'
import { profileRoot } from './profile.js'

type Plugin = { readonly name: string; readonly root: string }

type Command = { readonly path: string; readonly name: string }

type Places = {
  readonly agents: readonly string[]
  readonly skills: readonly string[]
  readonly commands: readonly string[]
  readonly settings: readonly string[]
  readonly instructions: readonly string[]
  readonly rules: readonly string[]
  readonly excluded: readonly string[]
  readonly plugins: readonly Plugin[]
}

type Report = (error: unknown) => void

type Fields = Readonly<Record<string, JsonValue>>

export type Catalog = Required<CatalogItems> & { readonly files: readonly string[]; readonly folders: readonly string[] }

export type CatalogAsk = { readonly kind: 'person'; readonly profile?: string } | { readonly kind: 'project'; readonly folder: string; readonly profile?: string } | { readonly kind: 'root'; readonly folder: string }

export type CatalogAnswered = { readonly value?: Catalog | string; readonly error?: string; readonly reports: readonly string[] }

/** A thread says it is ready once its own script is read, and then answers each ask. */
export type CatalogSaid = CatalogAnswered | { readonly isReady: true }

export type Watched = ReadonlyMap<string, Catalog>

const importDepth = 5

const ownKeys = new Set(['name', 'description', 'model', 'effort', 'color', 'tools'])

const toolEvents = new Set(['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest', 'PermissionDenied'])

const events = new Map<string, string>([
  ...Object.entries(processEvents).flatMap(([name, event]) => [[event.on, `on${name}`] as const, ...('before' in event ? [[event.before, `before${name}`] as const] : [])]),
  ['PreToolUse', 'beforeToolCall'],
  ['PostToolUse', 'beforeToolResult'],
  ['PostToolUseFailure', 'beforeToolResult'],
  ['UserPromptSubmit', 'beforePrompt'],
  ['InstructionsLoaded', 'onInstructionFile'],
  ['SubagentStart', 'beforeSubagentStart'],
  ['SubagentStop', 'onSubagentEnd'],
  ['Stop', 'beforeTurnEnd'],
  ['StopFailure', 'onTurnEnd'],
  ['PreCompact', 'beforeContextEnd'],
  ['PostCompact', 'onContextStart'],
])

const isGone = (error: unknown) => ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')

function entriesOf(folder: string): string[] {
  try {
    return readdirSync(folder).toSorted()
  } catch (error) {
    if (isGone(error)) return []
    throw error
  }
}

function statOf(path: string): Stats | undefined {
  try {
    return statSync(path)
  } catch (error) {
    if (isGone(error)) return undefined
    throw error
  }
}

const isFile = (path: string) => statOf(path)?.isFile() === true

const isFolder = (path: string) => statOf(path)?.isDirectory() === true

const fieldsOf = (value: unknown): Fields => (isObject(value) ? (value as Fields) : {})

const jsonAt = (path: string): Fields => (isFile(path) ? fieldsOf(JSON.parse(readFileSync(path, 'utf8'))) : {})

const listOf = (value: unknown): string[] => (typeof value === 'string' ? [value] : Array.isArray(value) ? value.filter((each): each is string => typeof each === 'string') : [])

const textOf = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined)

const namedOf = (value: unknown): { readonly name: string } | null => {
  const name = textOf(value)
  return name === undefined ? null : { name }
}

const settingsIn = (folder: string) => ['settings.json', 'settings.local.json'].map((name) => join(folder, name))

const keptSkillsPath = () => join(cacheFolder(process.env, 'cmod-claude-code'), 'skills.json')

const installedPluginsPath = () => join(configRoot(), 'plugins', 'installed_plugins.json')

function enabledIn(settings: readonly string[]): ReadonlySet<string> {
  const enabled = new Map(settings.flatMap((path) => Object.entries(fieldsOf(jsonAt(path)['enabledPlugins']))))
  return new Set([...enabled].flatMap(([id, isOn]) => (isOn === true ? [id] : [])))
}

const excludedIn = (settings: readonly string[]) => settings.flatMap((path) => listOf(jsonAt(path)['claudeMdExcludes']))

function pluginsOf(ids: ReadonlySet<string>): Plugin[] {
  const roots = new Map<string, string>()
  for (const [id, copies] of Object.entries(fieldsOf(jsonAt(installedPluginsPath())['plugins']))) {
    const root = Array.isArray(copies) ? textOf(fieldsOf(copies[0])['installPath']) : undefined
    const name = id.slice(0, id.lastIndexOf('@'))
    if (ids.has(id) && root !== undefined && !roots.has(name)) roots.set(name, root)
  }
  return [...roots].map(([name, root]) => ({ name, root }))
}

function personPlaces(root: string): Places {
  const settings = settingsIn(root)
  return { agents: [join(root, 'agents')], skills: [join(root, 'skills')], commands: [join(root, 'commands')], settings, instructions: [join(root, 'CLAUDE.md')], rules: [join(root, 'rules')], excluded: excludedIn(settings), plugins: pluginsOf(enabledIn(settings)) }
}

function projectPlaces(project: string, root: string): Places {
  const own = join(project, '.claude')
  const folders: string[] = []
  for (let at = project; ; at = dirname(at)) {
    folders.unshift(at)
    if (dirname(at) === at) break
  }
  const instructions = folders.flatMap((folder) => [join(folder, 'CLAUDE.md'), join(folder, '.claude', 'CLAUDE.md'), join(folder, 'CLAUDE.local.md')]).filter((path) => dirname(path) !== root)
  const excluded = excludedIn(settingsIn(root))
  if (own === root) return { agents: [], skills: [], commands: [], settings: [], instructions, rules: [], excluded, plugins: [] }
  const settings = settingsIn(own)
  const persons = enabledIn(settingsIn(root))
  return { agents: [join(own, 'agents')], skills: [join(own, 'skills')], commands: [join(own, 'commands')], settings, instructions, rules: [join(own, 'rules')], excluded, plugins: pluginsOf(new Set([...enabledIn(settings)].filter((id) => !persons.has(id)))) }
}

const agentsIn = (path: string): string[] => (isFolder(path) ? entriesOf(path).map((name) => join(path, name.endsWith('.md') ? name : `${name}/AGENT.md`)) : [path]).filter(isFile)

const skillsIn = (path: string): string[] => [join(path, 'SKILL.md'), ...entriesOf(path).map((name) => join(path, name, 'SKILL.md'))].filter(isFile)

function markdownUnder(folder: string, above: readonly string[] = []): string[] {
  if (!isFolder(folder)) return []
  const real = realpathSync(folder)
  if (above.includes(real)) return []
  return entriesOf(folder).flatMap((name) => (isFile(join(folder, name)) ? (name.endsWith('.md') ? [join(folder, name)] : []) : markdownUnder(join(folder, name), [...above, real])))
}

function withImports(path: string, depth = 0): string[] {
  if (!isFile(path)) return []
  if (depth === importDepth) return [path]
  const prose = readFileSync(path, 'utf8').replace(/^(```|~~~)[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '')
  const imported = [...prose.matchAll(/(?:^|\s)@([^\s@]+)/g)].map(([, given = '']) => (given.startsWith('~/') ? join(home(), given.slice(2)) : resolve(dirname(realpathSync(path)), given)))
  return [path, ...imported.flatMap((each) => withImports(each, depth + 1))]
}

function agentAt(path: string, prefix: string): AgentDefinition | undefined {
  const { data, description, body } = readMetadata(readFileSync(path, 'utf8'), { type: 'frontmatter' }, bunYaml)
  const name = textOf(data['name'])
  if (name === undefined) return undefined
  const model = namedOf(data['model'])
  return {
    name: `${prefix}${name}`,
    description: description ?? '',
    roles: [],
    instructions: textOf(body) === undefined ? [] : [{ path }],
    model: model?.name === 'inherit' ? null : model,
    effort: namedOf(data['effort']),
    color: namedOf(data['color']),
    tools: toolsOf(data['tools']),
    settings: Object.fromEntries(Object.entries(data).filter(([key]) => !ownKeys.has(key))),
  }
}

function commandsIn(path: string): Command[] {
  if (isFile(path)) return [{ path, name: basename(path, '.md') }]
  return markdownUnder(path).map((file) => ({ path: file, name: relative(path, file).slice(0, -'.md'.length).split(sep).join(':') }))
}

function skillAt(path: string, name: string, report: Report): SkillDefinition {
  const text = readFileSync(path, 'utf8')
  const skill = (description: string | undefined, isUserInvocable: boolean, isAgentInvocable: boolean): SkillDefinition => ({ name, description: description ?? '', folder: { path: dirname(path) }, ...(isUserInvocable ? {} : { isUserInvocable }), ...(isAgentInvocable ? {} : { isAgentInvocable }) })
  try {
    const { data, description } = readMetadata(text, { type: 'frontmatter' }, bunYaml)
    return skill(description, data['user-invocable'] !== false, data['disable-model-invocation'] !== true)
  } catch (error) {
    if (!(error instanceof MetadataError)) throw error
    report(new Error(`${path} lists with the description on its own line: ${error.message}`))
    const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
    const lineOf = (key: string) => textOf(new RegExp(`^${key}:(.*)$`, 'm').exec(head)?.[1])
    return skill(lineOf('description'), lineOf('user-invocable') !== 'false', lineOf('disable-model-invocation') !== 'true')
  }
}

const onePerName = (skills: readonly SkillDefinition[]): SkillDefinition[] => {
  const first = new Map<string, SkillDefinition>()
  for (const skill of skills) if (!first.has(skill.name)) first.set(skill.name, skill)
  return [...first.values()]
}

function keptSkills(): SkillDefinition[] {
  const { skills = [] } = jsonAt(keptSkillsPath()) as Partial<KeptSkills>
  return skills.map((skill) => ({ ...skill, folder: null, ...(personOnly.has(skill.name) ? { isAgentInvocable: false } : {}) }))
}

function matchedBy(event: string, matcher: unknown): Tool[] | null {
  const written = textOf(matcher)
  return !toolEvents.has(event) || written === undefined || written === '*' ? null : written.split('|').map((name) => ({ name: name.trim(), pattern: null }))
}

function hooksIn(given: unknown, path: string, report: Report): Hook[] {
  return Object.entries(fieldsOf(given)).flatMap(([event, groups]) => {
    const found = (Array.isArray(groups) ? groups : []).flatMap((group) => {
      const { matcher, hooks } = fieldsOf(group)
      return (Array.isArray(hooks) ? hooks : []).flatMap((hook) => {
        const { type, command } = fieldsOf(hook)
        return type === 'command' && typeof command === 'string' ? [{ tools: matchedBy(event, matcher), run: { line: command }, definedIn: { path } }] : []
      })
    })
    const named = events.get(event)
    if (named === undefined && found.length > 0) report(new Error(`${path} has a hook on ${event}, which cmod has no event for, so hooks.list() leaves it out.`))
    return named === undefined ? [] : found.map((hook) => ({ ...hook, event: named as HookEvent }))
  })
}

function read(places: Places, report: Report): Catalog {
  const kept = <Item>(path: string, reader: () => Item | undefined): Item[] => {
    try {
      const item = reader()
      return item === undefined ? [] : [item]
    } catch (error) {
      if (!isGone(error)) report(new Error(`${path} is left out of the catalog: ${messageOf(error)}`))
      return []
    }
  }
  const plugins = places.plugins.map(({ name, root }) => {
    const manifestPath = join(root, '.claude-plugin', 'plugin.json')
    const manifest = kept(manifestPath, () => jsonAt(manifestPath))[0] ?? {}
    const named = (key: string) => listOf(manifest[key]).map((path) => resolve(root, path))
    return {
      prefix: `${name}:`,
      manifestPath,
      inlineHooks: manifest['hooks'],
      agents: (manifest['agents'] === undefined ? [join(root, 'agents')] : named('agents')).flatMap(agentsIn),
      skills: [...new Set([join(root, 'skills'), ...named('skills')].flatMap(skillsIn))],
      commands: [join(root, 'commands'), ...named('commands')].flatMap(commandsIn),
      hooks: [join(root, 'hooks', 'hooks.json'), ...named('hooks')],
    }
  })
  const agents = [{ prefix: '', agents: places.agents.flatMap(agentsIn) }, ...plugins]
  const skills = [{ prefix: '', skills: places.skills.flatMap(skillsIn), commands: places.commands.flatMap(commandsIn) }, ...plugins].flatMap(({ prefix, skills: paths, commands }) => [...paths.map((path) => ({ path, name: `${prefix}${basename(dirname(path))}` })), ...commands.map(({ path, name }) => ({ path, name: `${prefix}${name}` }))])
  const hookFiles = [...new Set([...places.settings, ...plugins.flatMap(({ hooks }) => hooks)])].filter(isFile)
  const excluded = places.excluded.map((pattern) => new Glob(pattern))
  const isRead = (path: string) => !excluded.some((glob) => glob.match(path))
  const instructions = [...new Set([...places.instructions, ...places.rules.flatMap((folder) => markdownUnder(folder))].filter(isRead).flatMap((path) => withImports(path)).filter(isRead))]
  return {
    agents: agents.flatMap(({ prefix, agents: paths }) => paths.flatMap((path) => kept(path, () => agentAt(path, prefix)))),
    skills: onePerName(skills.flatMap(({ path, name }) => kept(path, () => skillAt(path, name, report)))),
    hooks: [...hookFiles.flatMap((path) => kept(path, () => hooksIn(jsonAt(path)['hooks'], path, report)).flat()), ...plugins.flatMap(({ inlineHooks, manifestPath }) => hooksIn(inlineHooks, manifestPath, report))],
    instructions: instructions.map((path) => ({ path })),
    defaultAgent: null,
    files: [...new Set([...agents.flatMap(({ agents: paths }) => paths), ...skills.map(({ path }) => path), ...hookFiles, ...instructions])],
    folders: [...new Set([...[...places.agents, ...places.skills, ...places.commands, ...places.rules].filter(isFolder), ...[...places.settings, ...instructions].filter(isFile).map((path) => dirname(realpathSync(path)))])],
  }
}

export function personCatalog(report: Report, profile?: string): Catalog {
  const catalog = read(personPlaces(profileRoot(profile)), report)
  return { ...catalog, skills: onePerName([...catalog.skills, ...keptSkills()]), files: [...catalog.files, installedPluginsPath(), keptSkillsPath()] }
}

export function projectCatalog(project: string, report: Report, profile?: string): Catalog {
  const root = profileRoot(profile)
  const settings = [...settingsIn(join(project, '.claude')).toReversed(), join(root, 'settings.json')]
  const defaultAgent = settings.map((path) => namedOf(jsonAt(path)['agent'])).find((agent) => agent !== null) ?? null
  const own = { ...read(projectPlaces(project, root), report), defaultAgent }
  return profile === undefined ? own : withPerson(own, personCatalog(report, profile))
}

// cmod joins the usual profile's lists to a project's in this order, and a profile's lists reach it already joined.
function withPerson(project: Catalog, person: Catalog): Catalog {
  const agents = new Set(project.agents.map(({ name }) => name))
  return {
    agents: [...project.agents, ...person.agents.filter(({ name }) => !agents.has(name))],
    skills: onePerName([...project.skills, ...person.skills]),
    hooks: [...project.hooks, ...person.hooks],
    instructions: [...person.instructions, ...project.instructions],
    defaultAgent: project.defaultAgent,
    files: [...new Set([...project.files, ...person.files])],
    folders: [...new Set([...project.folders, ...person.folders])],
  }
}

export function projectOf(folder: string): string {
  for (let at = folder; ; at = dirname(at)) {
    if (existsSync(join(at, '.git')) || existsSync(join(at, '.agents'))) return at
    if (dirname(at) === at) return folder
  }
}

export function answerOf(ask: CatalogAsk, report: Report): Catalog | string {
  if (ask.kind === 'person') return personCatalog(report, ask.profile)
  return ask.kind === 'project' ? projectCatalog(ask.folder, report, ask.profile) : projectOf(ask.folder)
}
