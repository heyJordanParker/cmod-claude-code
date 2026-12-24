import { afterAll, beforeEach, expect, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Plugin } from '@cmodjs/core/plugins.js'

const inherited = { ...process.env }
const programs = realpathSync(mkdtempSync(join(tmpdir(), 'ccc-plugins-program-')))
const program = join(programs, 'claude')
const homes: string[] = [programs]
let home = ''

beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), 'ccc-plugins-')))
  homes.push(home)
  for (const key of Object.keys(process.env)) if (/^(CLAUDE|CMOD|XDG)/.test(key)) delete process.env[key]
  process.env['HOME'] = home
  process.env['CLAUDE_CODE_EXECPATH'] = program
})

afterAll(() => {
  Object.assign(process.env, inherited)
  for (const each of homes) rmSync(each, { recursive: true, force: true })
})

const { changePlugin, changeSettings, hotkeys, bindKeys, linkRules, pluginFiles, plugins, releaseFiles } = await import('../src/plugins.ts')
const { watchPlugins } = await import('../src/serve-plugins.ts')
const { longestHold, milliseconds } = await import('./long-session.ts')

function write(files: Readonly<Record<string, unknown>>): void {
  for (const [path, value] of Object.entries(files)) {
    mkdirSync(dirname(join(home, path)), { recursive: true })
    writeFileSync(join(home, path), typeof value === 'string' ? value : JSON.stringify(value))
  }
}

const read = (path: string): unknown => JSON.parse(readFileSync(join(home, path), 'utf8'))

function answering(listed: readonly unknown[]): void {
  writeFileSync(program, `#!/bin/sh\necho "$*" >> ${home}/calls\necho '${JSON.stringify(listed)}'\n`)
  chmodSync(program, 0o755)
}

function install(name: string): string {
  const root = `.claude/plugins/cache/market/${name}/1.0.0`
  write({
    [`${root}/.claude-plugin/plugin.json`]: { name, version: '1.0.0' },
    [`${root}/rules/${name}.md`]: `# ${name}\n`,
    '.claude/plugins/installed_plugins.json': { version: 2, plugins: { [`${name}@market`]: [{ scope: 'user', installPath: join(home, root), version: '1.0.0' }] } },
    '.claude/settings.json': { enabledPlugins: { [`${name}@market`]: true } },
  })
  return join(home, root)
}

test('a session start links the rules of a mod that is on without starting Claude Code, in under 50 ms of processor time', async () => {
  const root = install('demo')
  answering([])
  const first = await linkRules({ path: home }, [{ name: 'demo' }])
  const again = async () => {
    const before = process.cpuUsage()
    const answered = await linkRules({ path: home }, [{ name: 'demo' }])
    return { answered, ms: milliseconds(process.cpuUsage(before)) }
  }
  const [{ answered: second, ms }, ...others] = [await again(), await again(), await again()]
  expect(Math.min(ms, ...others.map((other) => other.ms))).toBeLessThan(50)

  expect(first).toMatchObject({ placed: ['demo'], removed: [], linked: [{ mod: 'demo', folder: { path: join(home, '.claude/rules/demo') }, rules: [{ name: 'demo', isGlobal: true, text: '# demo' }] }] })
  expect(second).toMatchObject({ placed: [], removed: [], linked: [{ mod: 'demo' }] })
  expect(readlinkSync(join(home, '.claude/rules/demo'))).toBe(join(root, 'rules'))
  expect(existsSync(join(home, 'calls'))).toBe(false)
})

test('a mod turned off for one project loads its rules in every other, and turned off for all in none', async () => {
  install('demo')
  write({ 'app/.claude/settings.local.json': { enabledPlugins: { 'demo@market': false } }, 'other/README.md': '' })
  const inApp = () => linkRules({ path: join(home, 'app') }, [{ name: 'demo' }])
  const inOther = () => linkRules({ path: join(home, 'other') }, [{ name: 'demo' }])

  expect((await inApp()).linked).toEqual([])
  expect(read('app/.claude/settings.local.json')).toMatchObject({ claudeMdExcludes: [join(home, '.claude/rules/demo/**')] })
  expect((await inOther()).linked).toMatchObject([{ mod: 'demo' }])

  write({ '.claude/settings.json': { enabledPlugins: { 'demo@market': false } } })
  expect(await inOther()).toMatchObject({ linked: [], removed: ['demo'] })
  expect(existsSync(join(home, '.claude/rules/demo'))).toBe(false)
})

test('a mod linkRules no longer names loses its rules', async () => {
  install('demo')
  await linkRules({ path: home }, [{ name: 'demo' }])

  expect(await linkRules({ path: home }, [])).toMatchObject({ linked: [], removed: ['demo'] })
  expect(existsSync(join(home, '.claude/rules/demo'))).toBe(false)
})

test('plugins asks Claude Code once, and answers where each plugin came from and its options without the secret ones', async () => {
  const root = install('demo')
  write({
    [`${root.slice(home.length + 1)}/.claude-plugin/plugin.json`]: { name: 'demo', version: '1.0.0', userConfig: { branch: { type: 'string', title: 'Branch' }, key: { type: 'string', title: 'Key', sensitive: true } } },
    '.claude/settings.json': { enabledPlugins: { 'demo@market': true }, pluginConfigs: { 'demo@market': { options: { branch: 'main', key: 'hidden' } } } },
    '.claude/plugins/known_marketplaces.json': { market: { source: { source: 'github', repo: 'someone/market' }, installLocation: '/market', autoUpdate: true } },
  })
  answering([{ id: 'demo@market', version: '1.0.0', scope: 'user', enabled: true, installPath: root }, { id: 'pdf@builtin', scope: 'user', enabled: true }])

  expect(await plugins()).toMatchObject([
    { id: 'pdf@builtin', origin: 'builtIn', isEnabled: true },
    { id: 'demo@market', name: 'demo', origin: 'installed', source: { type: 'github', repository: 'someone/market' }, isEnabled: true, isAutoUpdated: true, options: { branch: 'main' } },
  ])
  expect((await plugins()).find(({ name }) => name === 'demo')?.options).toEqual({ branch: 'main' })
  expect(readFileSync(join(home, 'calls'), 'utf8')).toBe('plugin list --json\n'.repeat(2))
})

test('an update runs in the scope and folder of its own install, and one whose folder is gone names that folder', async () => {
  const root = install('demo')
  write({ 'app/README.md': '' })
  const [app, gone] = [join(home, 'app'), join(home, 'gone')]
  const listed = [
    { id: 'demo@market', version: '1.0.0', scope: 'user', enabled: true, installPath: root },
    { id: 'demo@market', version: '1.0.0', scope: 'project', projectPath: app, enabled: true, installPath: root },
    { id: 'demo@market', version: '1.0.0', scope: 'local', projectPath: gone, enabled: true, installPath: root },
  ]
  writeFileSync(program, `#!/bin/sh\nif [ "$2" = list ]; then echo '${JSON.stringify(listed)}'; else echo "$PWD $*" >> ${home}/calls; echo '{"outcome":"ok"}'; fi\n`)
  chmodSync(program, 0o755)
  const update = async (project?: string) => changePlugin({ type: 'update', plugin: (await plugins()).find((each) => each.project?.path === project) as Plugin })

  expect(await update()).toMatchObject({ id: 'demo@market', project: null })
  expect(await update(app)).toMatchObject({ id: 'demo@market', project: { path: app } })
  await expect(update(gone)).rejects.toThrow(`demo@market is installed for ${gone}, a folder this computer no longer has, so Claude Code cannot change it from there.`)
  expect(readFileSync(join(home, 'calls'), 'utf8')).toBe(`${process.cwd()} plugin update demo@market --scope user --json\n${app} plugin update demo@market --scope project --json\n`)
})

test('changeSettings with no changes takes back what a mod set, and leaves what the person changed since', async () => {
  write({ '.claude/settings.json': { theme: 'dark', model: 'opus' } })
  const project = { path: home }
  await changeSettings({ name: 'demo' }, [{ key: 'theme', value: 'light', in: 'user', project }, { key: 'model', value: 'haiku', in: 'user', project }])
  expect(read('.claude/settings.json')).toEqual({ theme: 'light', model: 'haiku' })

  write({ '.claude/settings.json': { theme: 'light', model: 'sonnet' } })
  await changeSettings({ name: 'demo' }, [])
  expect(read('.claude/settings.json')).toMatchObject({ model: 'sonnet' })
  expect(read('.claude/settings.json')).not.toMatchObject({ theme: 'light' })
})

test('bindKeys moves a mod to its new combo, and leaves a combo that runs something else', async () => {
  write({ '.claude/keybindings.json': { bindings: [{ context: 'Chat', bindings: { 'ctrl+e': 'chat:externalEditor' } }] } })
  await bindKeys({ name: 'demo' }, [{ combo: 'ctrl+y', command: 'demo--open' }])

  expect(await bindKeys({ name: 'demo' }, [{ combo: 'ctrl+e', command: 'demo--open' }])).toEqual({ bound: [], kept: [{ combo: 'ctrl+e', command: 'demo--open' }] })
  expect(await bindKeys({ name: 'demo' }, [{ combo: 'ctrl+u', command: 'demo--open' }])).toEqual({ bound: [{ combo: 'ctrl+u', command: 'demo--open' }], kept: [] })
  expect(await hotkeys()).toEqual([{ combo: 'ctrl+u', command: 'demo--open' }])
})

test('a release lists its archive, then cmod and cmod-claude-code, which it depends on', async () => {
  write({ 'mod/.claude-plugin/plugin.json': { name: 'demo', version: '1.0.0', description: 'A demo', dependencies: [{ name: 'cmod', version: '>=33.3.0' }] }, 'mod/package.json': { name: 'demo', version: '1.0.0' } })
  const folder = { path: join(home, 'mod') }
  const [manifest] = await pluginFiles(folder, 'release')
  expect(JSON.parse(manifest?.text ?? '')).toMatchObject({ dependencies: [{ name: 'cmod', version: '>=33.3.0' }, { name: 'cmod-claude-code' }] })

  const archive = { url: 'https://github.com/someone/demo/releases/download/v1.0.0/demo-1.0.0.zip', sha256: 'a'.repeat(64) }
  const [listed] = await releaseFiles({ plugin: { name: 'demo', folder } as Plugin, repository: 'someone/demo', tag: 'v1.0.0', archive, dependencies: [] })
  expect(listed?.path).toBe('.claude-plugin/marketplace.json')
  expect(JSON.parse(listed?.text ?? '')).toMatchObject({ name: 'demo', owner: { name: 'someone' }, plugins: [{ name: 'demo', description: 'A demo', source: { source: 'archive', ...archive } }, { name: 'cmod' }, { name: 'cmod-claude-code' }] })
})

test('a release is bundled with no path of this computer in it, while other calls wait at most 50 ms', async () => {
  const root = join(import.meta.dir, '../..')
  let files: Awaited<ReturnType<typeof pluginFiles>> = []
  const held = await longestHold(async () => (files = await pluginFiles({ path: root }, 'release')))
  expect(held).toBeLessThan(50)

  const module = files.find(({ path }) => path === 'hooks/register.js')
  expect(module?.text).toContain('// node_modules/@cmodjs/core/')
  expect(module?.text).not.toContain(realpathSync(root).slice(1))
})

test('cmod hears of a plugin installed and of a checkout linked outside it', async () => {
  const heard: string[] = []
  const heardAll = Promise.withResolvers<void>()
  const watch = watchPlugins(async (part) => {
    heard.push(part)
    if (heard.length === 3) heardAll.resolve()
  }, heardAll.reject, 5)
  write({ '.claude/plugins/installed_plugins.json': '{}', '.claude/plugins/known_marketplaces.json': '{}', '.local/share/cmod/links.json': '{}' })
  await heardAll.promise
  watch.close()

  expect(heard.toSorted()).toEqual(['links', 'links', 'plugins'])
})
