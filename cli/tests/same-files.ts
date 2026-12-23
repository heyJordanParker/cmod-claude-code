import { lstat, mkdir, mkdtemp, readdir, readFile, readlink, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import type { Plugin } from '@cmodjs/core/plugins.js'
import { bindKeys, changePlugin, changeSettings, configurePlugin, hotkeys, link, linkRules, plugins, unlink } from '../src/plugins.js'

const copiedFrom = '10ffed45'
const copied = ['claude', 'settings', 'store', 'plugin', 'process', 'rules', 'files', 'progress', 'cmod-types', 'commands/publish'].map((name) => `cli/src/${name}.ts`)

if (process.argv[2] === undefined) throw new Error('Name the cmod checkout: bun cli/tests/same-files.ts <cmod checkout>')
const checkout = resolve(process.argv[2])

const later = Bun.spawnSync(['git', '-C', checkout, 'log', '--oneline', `${copiedFrom}..HEAD`, '--', ...copied])
if (later.exitCode !== 0) throw new Error(later.stderr.toString())
const missed = later.stdout.toString().trim()
if (missed !== '') throw new Error(`cmod changed files this mod copied since ${copiedFrom}. Copy each change, then raise copiedFrom:\n${missed}`)

const program = process.env['CLAUDE_CODE_EXECPATH'] ?? Bun.which('claude') ?? ''
if (program === '') throw new Error('Claude Code is not on the PATH.')

const environment = (home: string) => ({ HOME: home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`, CLAUDE_CODE_EXECPATH: program, XDG_RUNTIME_DIR: join(home, 'run'), TERM: 'dumb', CI: '1' })

async function run(argv: string[], home: string, cwd = home): Promise<void> {
  const child = Bun.spawn(argv, { cwd, env: environment(home), stdout: 'pipe', stderr: 'pipe', stdin: 'ignore' })
  const [stdout, stderr, exitCode] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  if (exitCode !== 0) throw new Error(`${argv.slice(-4).join(' ')} exited ${exitCode}: ${stdout}${stderr}`)
}

const manifest = (name: string, version: string, more: object = {}) => JSON.stringify({ name, version, description: name, ...more })
const marketplace = (name: string, plugin: string) => JSON.stringify({ name, owner: { name: 'tests' }, plugins: [{ name: plugin, source: './plugin', description: plugin }] })
const userConfig = { branch: { type: 'string', title: 'Branch', description: 'The branch' }, count: { type: 'number', title: 'Count', description: 'A count' } }
const mod = (folder: string, name: string) => ({
  [`${folder}/rules/${name}.md`]: `# ${name}\n`,
  [`${folder}/.claude-plugin/plugin.json`]: manifest(name, '1.0.0', { userConfig }),
  [`${folder}/package.json`]: JSON.stringify({ name, version: '1.0.0', cmod: { hotkeys: { open: { title: `Open ${name}`, ...(name === 'demo' ? { default: 'ctrl+shift+y' } : {}) } } } }),
})
const files: Readonly<Record<string, string>> = {
  'markets/cmod/.claude-plugin/marketplace.json': marketplace('cmod', 'cmod'),
  'markets/cmod/plugin/.claude-plugin/plugin.json': manifest('cmod', '99.0.0'),
  'markets/cmod/plugin/rules/cmod.md': '# cmod\n',
  'markets/demo/.claude-plugin/marketplace.json': marketplace('demos', 'demo'),
  ...mod('markets/demo/plugin', 'demo'),
  ...mod('Developer/demo', 'demo'),
  ...mod('Developer/other', 'other'),
  '.claude/settings.json': '{\n  "theme": "dark",\n  "env": { "MINE": "1" }\n}\n',
  'work/README.md': 'A project.\n',
}

async function newHome(name: string): Promise<string> {
  const home = await realpath(await mkdtemp(join(tmpdir(), `ccc-same-${name}-`)))
  for (const [path, text] of Object.entries(files)) await Bun.write(join(home, path), text)
  await mkdir(join(home, 'run'))
  for (const folder of ['markets/demo', 'Developer/demo', 'Developer/other', 'work']) await run(['git', 'init', '-q'], home, join(home, folder))
  await run([program, 'plugin', 'marketplace', 'add', join(home, 'markets/cmod')], home)
  await run([program, 'plugin', 'install', 'cmod@cmod'], home)
  return home
}

const compared = ['.claude', 'Developer', 'markets', 'work', '.local/share/cmod/settings', '.local/share/cmod/links.json', '.local/share/cmod/releases', '.local/share/cmod/rules.json']
const skipped = /(^|\/)(node_modules|statsig|backups|debug|\.in_use|\.last-cleanup|bun\.lock|[^/]*\.lock)(\/|$)|\.git\/(?!info$|info\/exclude$)/

async function held(home: string): Promise<Map<string, string>> {
  const found = new Map<string, string>()
  const visit = async (path: string): Promise<void> => {
    const name = relative(home, path)
    if (skipped.test(name)) return
    const entry = await lstat(path).catch(() => undefined)
    if (entry === undefined) return
    if (entry.isDirectory()) for (const child of await readdir(path)) await visit(join(path, child))
    else found.set(name, normal(entry.isSymbolicLink() ? `-> ${await readlink(path)}` : await readFile(path, 'utf8'), home))
  }
  for (const path of compared) await visit(join(home, path))
  return found
}

const normal = (text: string, home: string) => text.replaceAll(home, '~').replaceAll(basename(home), 'HOME').replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'TIME').replace(/\b1[789]\d{11}\b/g, 'MS')

const [byCommand, byMethod] = await Promise.all([newHome('command'), newHome('method')])
for (const key of Object.keys(process.env)) if (/^(CLAUDE|CMOD|XDG)/.test(key)) delete process.env[key]
Object.assign(process.env, environment(byMethod))

const cmod = (...argv: string[]) => (home: string) => run([process.execPath, join(checkout, 'cli/src/main.ts'), ...argv.map((each) => each.replace(/^~/, home))], home)
const copyOf = async (id: string): Promise<Plugin> => {
  const found = (await plugins()).find((plugin) => plugin.id === id)
  if (found === undefined) throw new Error(`plugins does not list ${id}.`)
  return found
}
const rules = (...names: string[]) => linkRules({ path: byMethod }, names.map((name) => ({ name })))
const work = { path: join(byMethod, 'work') }

type Way = (home: string) => Promise<unknown>
type Step = readonly [name: string, command: Way, method: Way]
const demo = 'demo@demos'
const steps: readonly Step[] = [
  ['install', cmod('install', '~/markets/demo'), async (home) => {
    const installed = await changePlugin({ type: 'install', source: { type: 'folder', folder: { path: join(home, 'markets/demo') } } })
    if (installed?.id !== demo || !installed.isEnabled) throw new Error(`changePlugin answered ${JSON.stringify(installed)}`)
    await changePlugin({ type: 'autoUpdate', plugin: await copyOf('cmod@cmod') })
    await changePlugin({ type: 'autoUpdate', plugin: installed })
    await bindKeys({ name: 'demo' }, [{ combo: 'ctrl+shift+y', command: 'demo--open' }])
    await rules('demo')
  }],
  ['set options', async (home) => {
    await cmod('options', 'set', 'demo', 'branch', 'main')(home)
    await cmod('options', 'set', 'demo', 'count', '3')(home)
  }, async () => {
    await configurePlugin(await copyOf(demo), { branch: 'main' })
    await configurePlugin(await copyOf(demo), { count: '3' })
    const { options } = await copyOf(demo)
    if (options['branch'] !== 'main' || options['count'] !== 3) throw new Error(`plugins answers the options ${JSON.stringify(options)}`)
  }],
  ['unset an option', cmod('options', 'unset', 'demo', 'branch'), async () => configurePlugin(await copyOf(demo), { branch: null })],
  ['change user settings', cmod('settings', 'update', 'demo', 'user', '{"env":{"DEMO":"1"},"theme":"light"}'), (home) => changeSettings({ name: 'demo' }, [{ key: 'env', value: { DEMO: '1' }, in: 'user', project: { path: home } }, { key: 'theme', value: 'light', in: 'user', project: { path: home } }])],
  ['change project settings', cmod('settings', 'update', 'demo', 'project', '{"mcpServers":{"demo":{"command":"demo"}},"model":"opus"}', '--project', '~/work'), () => changeSettings({ name: 'demo' }, [{ key: 'mcpServers', value: { demo: { command: 'demo' } }, in: 'project', project: work }, { key: 'model', value: 'opus', in: 'project', project: work }])],
  ['bind another combo', cmod('hotkeys', 'set', 'demo', 'open', 'ctrl+shift+u'), async () => {
    await bindKeys({ name: 'demo' }, [{ combo: 'ctrl+shift+u', command: 'demo--open' }])
    const bound = await hotkeys()
    if (!bound.some(({ combo, command }) => combo === 'ctrl+shift+u' && command === 'demo--open')) throw new Error(`hotkeys answers ${JSON.stringify(bound)}`)
  }],
  ['disable', cmod('disable', demo), async () => {
    await changePlugin({ type: 'disable', plugin: await copyOf(demo) })
    await rules('demo')
  }],
  ['enable', cmod('enable', demo), async () => {
    await changePlugin({ type: 'enable', plugin: await copyOf(demo) })
    await rules('demo')
  }],
  ['link a mod with no other copy', cmod('link', '~/Developer/other'), async (home) => {
    const linked = await link({ path: join(home, 'Developer/other') })
    if (linked.origin !== 'linked') throw new Error(`link answered ${JSON.stringify(linked)}`)
    await rules('demo', 'other')
  }],
  ['link a mod that is installed', cmod('link', '~/Developer/demo'), async (home) => {
    await link({ path: join(home, 'Developer/demo') })
    await rules('demo', 'other')
  }],
  ['unlink it', cmod('unlink', '~/Developer/demo'), async (home) => {
    await unlink({ path: join(home, 'Developer/demo') })
    await rules('demo', 'other')
  }],
  ['a method unlinks what the command linked, and the command what the method linked', async (home) => {
    await unlinkAs(home, 'other')
    await rulesAs(home, 'demo')
  }, async (home) => {
    await cmod('unlink', '~/Developer/other')(home)
    await rules('demo')
  }],
  ['a method takes back the settings the command changed, and the command those the method changed', async (home) => {
    await as(home, () => changeSettings({ name: 'demo' }, []))
  }, () => cmodTakesBackSettings()],
  ['remove', cmod('remove', demo), async () => {
    await changePlugin({ type: 'remove', plugin: await copyOf(demo) })
    await bindKeys({ name: 'demo' }, [])
    await rules()
  }],
]

async function as<Value>(home: string, act: () => Promise<Value>): Promise<Value> {
  Object.assign(process.env, environment(home))
  try {
    return await act()
  } finally {
    Object.assign(process.env, environment(byMethod))
  }
}
const unlinkAs = (home: string, name: string) => as(home, () => unlink({ path: join(home, 'Developer', name) }))
const rulesAs = (home: string, ...names: string[]) => as(home, () => linkRules({ path: home }, names.map((name) => ({ name }))))
const cmodTakesBackSettings = () => run([process.execPath, '-e', `const { restoreSettings } = await import(${JSON.stringify(join(checkout, 'cli/src/settings.ts'))}); await restoreSettings('demo')`], byMethod)

let failed = false
try {
  for (const [name, command, method] of steps) {
    const bothWays = [() => timed(() => command(byCommand)), () => timed(() => method(byMethod))] as const
    const [commandMs, methodMs] = name.startsWith('a method') ? [await bothWays[0](), await bothWays[1]()] : await Promise.all(bothWays.map((way) => way()))
    const [one, other] = [await held(byCommand), await held(byMethod)]
    const differing = [...new Set([...one.keys(), ...other.keys()])].filter((path) => one.get(path) !== other.get(path)).sort()
    console.log(`${differing.length === 0 ? 'same' : 'DIFFERENT'}  ${name}: ${one.size} files, ${commandMs} ms and ${methodMs} ms`)
    for (const path of differing) console.log(`--- ${path}\ncommand: ${one.get(path) ?? '(no file)'}\nmethods: ${other.get(path) ?? '(no file)'}`)
    failed = differing.length > 0
    if (failed) break
  }
} finally {
  for (const home of [byCommand, byMethod]) await rm(home, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)

async function timed(act: () => Promise<unknown>): Promise<number> {
  const started = performance.now()
  await act()
  return Math.round(performance.now() - started)
}
