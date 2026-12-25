import { afterEach, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { CatalogAnswer } from '@cmodjs/core/agent.js'
import type { InterfaceProvider } from '@cmodjs/core/mod.js'
import { personCatalog, projectCatalog } from '../src/catalog.ts'
import { serveCatalog } from '../src/serve-catalog.ts'

const given = process.env['CLAUDE_CONFIG_DIR']

const givenCache = process.env['XDG_CACHE_HOME']

const closing: (() => void)[] = []

afterEach(() => {
  if (given === undefined) delete process.env['CLAUDE_CONFIG_DIR']
  else process.env['CLAUDE_CONFIG_DIR'] = given
  if (givenCache === undefined) delete process.env['XDG_CACHE_HOME']
  else process.env['XDG_CACHE_HOME'] = givenCache
  for (const close of closing.splice(0)) close()
})

const refuse = (error: unknown) => {
  throw error
}

const agent = (name: string, more = '') => `---\nname: ${name}\ndescription: the ${name}\n${more}---\nYou are the ${name}.\n`

const skill = (name: string) => `---\nname: ${name}\ndescription: how to ${name}\n---\nSteps.\n`

const hooks = (event: string, command: string, matcher?: string) => JSON.stringify({ hooks: { [event]: [{ ...(matcher === undefined ? {} : { matcher }), hooks: [{ type: 'command', command }] }] } })

function written(files: Readonly<Record<string, string>>) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'catalog-')))
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  for (const [path, text] of Object.entries(files)) write(path, text.replaceAll('$ROOT', root))
  process.env['CLAUDE_CONFIG_DIR'] = join(root, 'home/.claude')
  process.env['XDG_CACHE_HOME'] = join(root, 'cache')
  return { root, write, project: join(root, 'project') }
}

test('the person catalog holds the agents, Skills, hooks, and instruction files Claude Code reads for every project', () => {
  const { root } = written({
    'home/.claude/agents/cto.md': agent('cto', 'model: opus\neffort: high\ncolor: orange\ntools: Read, Bash(git *)\npermissionMode: plan\n'),
    'home/.claude/agents/lead/AGENT.md': agent('lead', 'model: inherit\n'),
    'home/.claude/skills/ship/SKILL.md': skill('ship'),
    'home/.claude/settings.json': hooks('PreToolUse', 'check.sh', 'Write|Edit'),
    'home/.claude/CLAUDE.md': 'Read @words.md and `@ignored.md`.\n',
    'home/.claude/words.md': 'Words.\n',
    'home/.claude/ignored.md': 'No.\n',
    'home/.claude/rules/code.md': 'Rules.\n',
  })
  const claude = join(root, 'home/.claude')
  const catalog = personCatalog(refuse)

  expect(catalog.agents).toEqual([
    { name: 'cto', description: 'the cto', roles: [], instructions: [{ path: join(claude, 'agents/cto.md') }], model: { name: 'opus' }, effort: { name: 'high' }, color: { name: 'orange' }, tools: [{ name: 'Read', pattern: null }, { name: 'Bash', pattern: 'git *' }], settings: { permissionMode: 'plan' } as never },
    { name: 'lead', description: 'the lead', roles: [], instructions: [{ path: join(claude, 'agents/lead/AGENT.md') }], model: null, effort: null, color: null, tools: null, settings: {} },
  ])
  expect(catalog.skills).toEqual([{ name: 'ship', description: 'how to ship', folder: { path: join(claude, 'skills/ship') } }])
  expect(catalog.hooks).toEqual([{ event: 'beforeToolCall', tools: [{ name: 'Write', pattern: null }, { name: 'Edit', pattern: null }], run: { line: 'check.sh' }, definedIn: { path: join(claude, 'settings.json') } }])
  expect(catalog.instructions.map(({ path }) => path)).toEqual([join(claude, 'CLAUDE.md'), join(claude, 'words.md'), join(claude, 'rules/code.md')])
})

test('a plugin that is on adds its agents, Skills, command hooks, and linked rules, and one that is off adds none', () => {
  const plugin = (name: string) => ({
    [`plugins/${name}/.claude-plugin/plugin.json`]: JSON.stringify({ name, skills: ['./more/tdd'] }),
    [`plugins/${name}/agents/reviewer.md`]: agent('reviewer'),
    [`plugins/${name}/skills/draw/SKILL.md`]: skill('draw'),
    [`plugins/${name}/more/tdd/SKILL.md`]: skill('tdd'),
    [`plugins/${name}/hooks/hooks.json`]: hooks('SessionStart', `${name}.sh`),
    [`plugins/${name}/rules/style.md`]: 'Style.\n',
  })
  const { root } = written({
    ...plugin('used'),
    ...plugin('unused'),
    'plugins/module/hooks/hooks.json': JSON.stringify({ modules: ['./register.js'] }),
    'home/.claude/settings.json': JSON.stringify({ enabledPlugins: { 'used@shop': true, 'unused@shop': false, 'module@shop': true } }),
    'home/.claude/plugins/installed_plugins.json': JSON.stringify({ plugins: Object.fromEntries(['used', 'unused', 'module'].map((name) => [`${name}@shop`, [{ installPath: `$ROOT/plugins/${name}` }]])) }),
    'home/.claude/rules/own.md': 'Own.\n',
  })
  symlinkSync(join(root, 'plugins/used/rules'), join(root, 'home/.claude/rules/used'))
  const catalog = personCatalog(refuse)

  expect(catalog.agents.map(({ name }) => name)).toEqual(['used:reviewer'])
  expect(catalog.skills.map(({ name }) => name)).toEqual(['used:draw', 'used:tdd'])
  expect(catalog.hooks.map(({ event, run }) => [event, run.line])).toEqual([['beforeSessionStart', 'used.sh']])
  expect(catalog.instructions.map(({ path }) => path)).toEqual([join(root, 'home/.claude/rules/own.md'), join(root, 'home/.claude/rules/used/style.md')])
})

test("a project catalog holds the project's own files and each CLAUDE.md above it, and none of the person's", () => {
  const { root, project } = written({
    'home/.claude/agents/cto.md': agent('cto'),
    'CLAUDE.md': 'Outer.\n',
    'project/CLAUDE.md': 'Project.\n',
    'project/.claude/CLAUDE.md': 'More.\n',
    'project/.claude/rules/tests.md': 'Tests.\n',
    'project/.claude/agents/builder.md': agent('builder'),
    'project/.claude/skills/deploy/SKILL.md': skill('deploy'),
    'project/.claude/settings.local.json': hooks('Stop', 'done.sh'),
  })
  const catalog = projectCatalog(project, refuse)

  expect(catalog.agents.map(({ name }) => name)).toEqual(['builder'])
  expect(catalog.skills.map(({ name }) => name)).toEqual(['deploy'])
  expect(catalog.hooks.map(({ event, run }) => [event, run.line])).toEqual([['beforeTurnEnd', 'done.sh']])
  expect(catalog.instructions.map(({ path }) => path).filter((path) => path.startsWith(root))).toEqual([join(root, 'CLAUDE.md'), join(project, 'CLAUDE.md'), join(project, '.claude/CLAUDE.md'), join(project, '.claude/rules/tests.md')])
})

test('a Skill whose front matter is broken lists with the description on its line, and the program names the file', () => {
  const { root } = written({ 'home/.claude/skills/plan/SKILL.md': '---\nname: plan\ndescription: Two: parts: here\n---\nSteps.\n' })
  const reports: string[] = []

  expect(personCatalog((error) => void reports.push(String(error))).skills).toEqual([{ name: 'plan', description: 'Two: parts: here', folder: { path: join(root, 'home/.claude/skills/plan') } }])
  expect(reports.join()).toContain('skills/plan/SKILL.md')
})

test('the Skills a session kept list with no folder, and one with a file wins over one of its name', () => {
  const { root } = written({
    'home/.claude/skills/run/SKILL.md': skill('run'),
    'cache/cmod/cmod-claude-code/skills.json': JSON.stringify({ version: '2.1.355', readAt: 0, skills: [{ name: 'loop', description: 'on an interval' }, { name: 'run', description: 'bundled' }, { name: 'verify', description: 'runs the change' }, { name: 'guide', description: '', isUserInvocable: false }] }),
  })

  expect(personCatalog(refuse).skills).toEqual([
    { name: 'run', description: 'how to run', folder: { path: join(root, 'home/.claude/skills/run') } },
    { name: 'loop', description: 'on an interval', folder: null },
    { name: 'verify', description: 'runs the change', folder: null, isAgentInvocable: false },
    { name: 'guide', description: '', folder: null, isUserInvocable: false },
  ])
})

test("a project's default agent is the one its local settings name, then its settings, then the person's", () => {
  const { write, project } = written({ 'project/.git/HEAD': '', 'home/.claude/settings.json': '{}' })
  const defaultAgent = () => projectCatalog(project, refuse).defaultAgent
  const named = (name: string) => JSON.stringify({ agent: name })

  expect(defaultAgent()).toBeNull()
  write('home/.claude/settings.json', named('cto'))
  expect(defaultAgent()).toEqual({ name: 'cto' })
  write('project/.claude/settings.json', named('explorer'))
  expect(defaultAgent()).toEqual({ name: 'explorer' })
  write('project/.claude/settings.local.json', named('engineer'))
  expect(defaultAgent()).toEqual({ name: 'engineer' })
})

test('cmod is told the default agent of the project it asks for', async () => {
  const { project } = written({ 'project/.git/HEAD': '', 'project/.claude/settings.json': JSON.stringify({ agent: 'explorer' }) })

  expect((await served(() => []).ask(project)).defaultAgent).toEqual({ name: 'explorer' })
})

test('each file in a commands folder lists as a Skill, and one only Claude or only a person may call says so', () => {
  const { root, project } = written({
    'home/.claude/commands/copy.md': '---\ndescription: copies\n---\nCopy.\n',
    'home/.claude/skills/principle/SKILL.md': '---\ndescription: a belief\nuser-invocable: false\n---\nBelieve.\n',
    'project/.git/HEAD': '',
    'project/.claude/commands/db/reset.md': '---\ndescription: resets\ndisable-model-invocation: true\n---\nReset.\n',
  })

  expect(personCatalog(refuse).skills).toEqual([
    { name: 'principle', description: 'a belief', folder: { path: join(root, 'home/.claude/skills/principle') }, isUserInvocable: false },
    { name: 'copy', description: 'copies', folder: { path: join(root, 'home/.claude/commands') } },
  ])
  expect(projectCatalog(project, refuse).skills).toEqual([{ name: 'db:reset', description: 'resets', folder: { path: join(project, '.claude/commands/db') }, isAgentInvocable: false }])
})

function served(folders: () => readonly string[], profiles: () => readonly string[] = () => []) {
  const registered: string[][] = []
  let changes = 0
  let answer: ((asked: { readonly project: { readonly path: string } }) => unknown) | undefined
  const catalogs = {
    register: async (_mod: string, agents: readonly { readonly name: string }[]) => void registered.push(agents.map(({ name }) => name)),
    registerSkills: async () => null,
    registerHooks: async () => null,
    registerInstructions: async () => null,
    changed: async () => void (changes += 1),
    beforeList: (listener: typeof answer) => {
      answer = listener
      return { remove() {} }
    },
  }
  const { registered: first, observer } = serveCatalog(catalogs as unknown as InterfaceProvider<'cmod/Agents'>, folders, profiles, refuse)
  closing.push(() => observer.close())
  const look = async () => {
    await observer.look()
    await observer.settled()
  }
  return { registered, first, look, settled: observer.settled, changes: () => changes, ask: async (path: string) => (await answer?.({ project: { path } })) as CatalogAnswer }
}

test('an edit to an agent of the person registers the agents again', async () => {
  const { write } = written({ 'home/.claude/agents/cto.md': agent('cto') })
  const { registered, first, look } = served(() => [])
  await first
  await look()
  write('home/.claude/agents/tester.md', agent('tester'))
  await look()
  while (registered.length < 2) await Bun.sleep(5)

  expect(registered).toEqual([['cto'], ['cto', 'tester']])
})

// The program looks at every file again only every 30 s, so this comes from the change itself.
test('an edit right after the program starts is seen without a scan', async () => {
  const { write } = written({ 'home/.claude/agents/cto.md': agent('cto') })
  const { registered, first, settled } = served(() => [])
  await first
  await settled()
  write('home/.claude/agents/tester.md', agent('tester'))
  while (registered.length < 2) await Bun.sleep(5)

  expect(registered.at(-1)).toEqual(['cto', 'tester'])
}, 25_000)

test("a project's edit is told while a session runs in it, and read at the next ask once none does", async () => {
  const { write, project } = written({ 'project/.git/HEAD': '', 'project/src/a.ts': '', 'project/.claude/agents/builder.md': agent('builder') })
  let running = [join(project, 'src')]
  const { look, changes, ask } = served(() => running)
  await look()
  expect((await ask(project)).agents?.map(({ name }) => name)).toEqual(['builder'])

  write('project/.claude/agents/tester.md', agent('tester'))
  await look()
  expect(changes()).toBe(1)

  running = []
  await look()
  write('project/.claude/agents/writer.md', agent('writer'))
  await look()
  expect(changes()).toBe(1)
  expect((await ask(project)).agents?.map(({ name }) => name)).toEqual(['builder', 'tester', 'writer'])
})

test("an edit to an agent of a profile is told while cmod knows the profile, and its first look tells nothing", async () => {
  const { root, write } = written({ 'home/next/agents/builder.md': agent('builder') })
  const profiles: string[] = []
  const { look, changes } = served(() => [], () => profiles)
  await look()
  profiles.push(join(root, 'home/next'))
  await look()
  const arrived = changes()
  write('home/next/agents/tester.md', agent('tester'))
  await look()

  expect([arrived, changes()]).toEqual([0, 1])
})

test('a session that starts in another project tells no change', async () => {
  const { project } = written({ 'project/.git/HEAD': '', 'project/.claude/agents/builder.md': agent('builder') })
  const running: string[] = []
  const { look, changes } = served(() => running)
  await look()
  running.push(project)
  await look()

  expect(changes()).toBe(0)
})
