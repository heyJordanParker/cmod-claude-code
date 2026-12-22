import { existsSync, readdirSync, readFileSync, realpathSync, statSync, type Stats } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import type { AgentDefinition, CatalogItems, Hook, HookEvent, SkillDefinition, Tool } from '@cmodjs/core/agent.js'
import { isObject, type JsonValue } from '@cmodjs/core/records.js'
import { toolsOf } from '@cmodjs/core/runtime/agents.js'
import { bunYaml } from '@cmodjs/core/runtime/bun.js'
import { processEvents } from '@cmodjs/core/session/session.js'
import { MetadataError, readMetadata } from '@cmodjs/core/utils/metadata.js'
import { messageOf } from '@cmodjs/core/utils/text.js'
import { home } from './cmod/files.js'
import { configRoot } from './cmod/settings.js'

type Plugin = { readonly name: string; readonly root: string }

type Places = {
  readonly agents: readonly string[]
  readonly skills: readonly string[]
  readonly settings: readonly string[]
  readonly instructions: readonly string[]
  readonly rules: readonly string[]
  readonly plugins: readonly Plugin[]
}

type Report = (error: unknown) => void

type Fields = Readonly<Record<string, JsonValue>>

export type Catalog = Required<CatalogItems> & { readonly files: readonly string[]; readonly folders: readonly string[] }

export type CatalogAsk = { readonly kind: 'person' } | { readonly kind: 'project' | 'root'; readonly folder: string }

export type CatalogAnswered = { readonly value?: Catalog | string; readonly error?: string; readonly reports: readonly string[] }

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

const installedPluginsPath = () => join(configRoot(), 'plugins', 'installed_plugins.json')

function enabledIn(settings: readonly string[]): ReadonlySet<string> {
  const enabled = new Map(settings.flatMap((path) => Object.entries(fieldsOf(jsonAt(path)['enabledPlugins']))))
  return new Set([...enabled].flatMap(([id, isOn]) => (isOn === true ? [id] : [])))
}

function pluginsOf(ids: ReadonlySet<string>): Plugin[] {
  const roots = new Map<string, string>()
  for (const [id, copies] of Object.entries(fieldsOf(jsonAt(installedPluginsPath())['plugins']))) {
    const root = Array.isArray(copies) ? textOf(fieldsOf(copies[0])['installPath']) : undefined
    const name = id.slice(0, id.lastIndexOf('@'))
    if (ids.has(id) && root !== undefined && !roots.has(name)) roots.set(name, root)
  }
  return [...roots].map(([name, root]) => ({ name, root }))
}

function personPlaces(): Places {
  const root = configRoot()
  const settings = settingsIn(root)
  return { agents: [join(root, 'agents')], skills: [join(root, 'skills')], settings, instructions: [join(root, 'CLAUDE.md')], rules: [join(root, 'rules')], plugins: pluginsOf(enabledIn(settings)) }
}

function projectPlaces(project: string): Places {
  const own = join(project, '.claude')
  const folders: string[] = []
  for (let at = project; ; at = dirname(at)) {
    folders.unshift(at)
    if (dirname(at) === at) break
  }
  const instructions = folders.flatMap((folder) => [join(folder, 'CLAUDE.md'), join(folder, '.claude', 'CLAUDE.md'), join(folder, 'CLAUDE.local.md')]).filter((path) => dirname(path) !== configRoot())
  if (own === configRoot()) return { agents: [], skills: [], settings: [], instructions, rules: [], plugins: [] }
  const settings = settingsIn(own)
  const persons = enabledIn(settingsIn(configRoot()))
  return { agents: [join(own, 'agents')], skills: [join(own, 'skills')], settings, instructions, rules: [join(own, 'rules')], plugins: pluginsOf(new Set([...enabledIn(settings)].filter((id) => !persons.has(id)))) }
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

function skillAt(path: string, prefix: string, report: Report): SkillDefinition {
  const skill = { name: `${prefix}${basename(dirname(path))}`, description: '', folder: { path: dirname(path) } }
  try {
    const { description = '' } = readMetadata(readFileSync(path, 'utf8'), { type: 'frontmatter' }, bunYaml)
    return { ...skill, description }
  } catch (error) {
    if (!(error instanceof MetadataError)) throw error
    report(new Error(`${path} lists with no description: ${error.message}`))
    return skill
  }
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
      hooks: [join(root, 'hooks', 'hooks.json'), ...named('hooks')],
    }
  })
  const agents = [{ prefix: '', agents: places.agents.flatMap(agentsIn) }, ...plugins]
  const skills = [{ prefix: '', skills: places.skills.flatMap(skillsIn) }, ...plugins]
  const hookFiles = [...new Set([...places.settings, ...plugins.flatMap(({ hooks }) => hooks)])].filter(isFile)
  const instructions = [...new Set([...places.instructions, ...places.rules.flatMap((folder) => markdownUnder(folder))].flatMap((path) => withImports(path)))]
  return {
    agents: agents.flatMap(({ prefix, agents: paths }) => paths.flatMap((path) => kept(path, () => agentAt(path, prefix)))),
    skills: skills.flatMap(({ prefix, skills: paths }) => paths.flatMap((path) => kept(path, () => skillAt(path, prefix, report)))),
    hooks: [...hookFiles.flatMap((path) => kept(path, () => hooksIn(jsonAt(path)['hooks'], path, report)).flat()), ...plugins.flatMap(({ inlineHooks, manifestPath }) => hooksIn(inlineHooks, manifestPath, report))],
    instructions: instructions.map((path) => ({ path })),
    files: [...new Set([...agents.flatMap(({ agents: paths }) => paths), ...skills.flatMap(({ skills: paths }) => paths), ...hookFiles, ...instructions])],
    folders: [...new Set([...[...places.agents, ...places.skills, ...places.rules].filter(isFolder), ...[...places.settings, ...instructions].filter(isFile).map((path) => dirname(realpathSync(path)))])],
  }
}

export function personCatalog(report: Report): Catalog {
  const catalog = read(personPlaces(), report)
  return { ...catalog, files: [...catalog.files, installedPluginsPath()] }
}

export function projectCatalog(project: string, report: Report): Catalog {
  return read(projectPlaces(project), report)
}

export function projectOf(folder: string): string {
  for (let at = folder; ; at = dirname(at)) {
    if (existsSync(join(at, '.git')) || existsSync(join(at, '.agents'))) return at
    if (dirname(at) === at) return folder
  }
}

export function answerOf(ask: CatalogAsk, report: Report): Catalog | string {
  if (ask.kind === 'person') return personCatalog(report)
  return ask.kind === 'project' ? projectCatalog(ask.folder, report) : projectOf(ask.folder)
}
