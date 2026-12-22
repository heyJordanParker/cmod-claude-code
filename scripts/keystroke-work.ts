import { $ } from 'bun'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, loadavg, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'

type Run = { readonly mod: string; readonly label: string; readonly ms: number; readonly at: number }

type Session = { readonly id: string; readonly cwd: string; readonly agentType?: string; readonly isRunning: boolean; readonly lastAt: string }

const { values } = parseArgs({ options: { session: { type: 'string' }, runs: { type: 'string', default: '5' }, keys: { type: 'string', default: '100' }, keep: { type: 'boolean', default: false } } })
const runCount = Number(values.runs)
const keyCount = Number(values.keys)
const workBarMs = 2
const holdBarMs = 16
const minMessages = 1000
const typedKey = 'ж'
const checkout = join(import.meta.dir, '..')
const probeFile = join(process.env['XDG_CACHE_HOME'] ?? join(homedir(), '.cache'), 'cmod', 'cmod-claude-code', 'keystroke-probe.json')

const load = () => loadavg()[0] ?? 0

const percentile = (sorted: readonly number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0

const fixed = (ms: number) => ms.toFixed(2)

async function messageCount(id: string): Promise<number> {
  const read = await $`cmod sessions read messages ${id} --last ${minMessages} --json`.quiet().nothrow()
  if (read.exitCode !== 0) return 0
  const parsed: unknown = JSON.parse(read.stdout.toString())
  const messages = Array.isArray(parsed) ? parsed : (parsed as { messages?: unknown[] }).messages
  return messages?.length ?? 0
}

function isSingleInstance(session: Session): boolean {
  if (session.agentType === undefined) return false
  const name = session.agentType.split(':').at(-1) ?? ''
  const files = [join(session.cwd, '.claude', 'agents', `${name}.md`), join(homedir(), '.claude', 'agents', `${name}.md`)]
  return files.some((file) => existsSync(file) && /^single-instance:\s*true\s*$/m.test(readFileSync(file, 'utf8'))) || !files.some((file) => existsSync(file))
}

async function sourceSession(): Promise<Session> {
  const listed = JSON.parse((await $`cmod sessions list --json --every-project --since 30d`.quiet()).stdout.toString()) as Session[] | { sessions: Session[] }
  const sessions = (Array.isArray(listed) ? listed : listed.sessions).filter((session) => !session.isRunning && !isSingleInstance(session))
  if (values.session !== undefined) {
    const named = sessions.find((session) => session.id.startsWith(values.session ?? ''))
    if (named === undefined) throw new Error(`${values.session} is not an ended session of an agent type that may run twice, so its fork could end a running agent.`)
    return named
  }
  for (const session of sessions.toSorted((a, b) => b.lastAt.localeCompare(a.lastAt))) if ((await messageCount(session.id)) >= minMessages) return session
  throw new Error(`No ended session of an agent type that may run twice holds ${minMessages} messages.`)
}

function probeCopy(): string {
  const copy = mkdtempSync(join(tmpdir(), 'keystroke-work-'))
  for (const entry of ['.claude-plugin', 'claude-code', 'hooks', 'src', 'types', 'package.json', 'tsconfig.json']) cpSync(join(checkout, entry), join(copy, entry), { recursive: true })
  mkdirSync(join(copy, 'node_modules', '@cmodjs'), { recursive: true })
  cpSync(join(checkout, 'node_modules', '@cmodjs', 'core'), join(copy, 'node_modules', '@cmodjs', 'core'), { recursive: true, dereference: true })
  const holds = join(copy, 'node_modules', '@cmodjs', 'core', 'runtime', 'holds.js')
  const timed = readFileSync(holds, 'utf8').replace('const held = performance.now() - started;', 'const held = performance.now() - started;\n        (globalThis.__keystrokeProbe ??= []).push({ mod, label, ms: held, at: Date.now() });')
  if (!timed.includes('__keystrokeProbe')) throw new Error(`${holds} changed, so the probe cannot time each hook run.`)
  writeFileSync(holds, timed)
  writeFileSync(
    join(copy, 'src', 'probe.ts'),
    `import { fs, type Mod } from '../node_modules/@cmodjs/core/mod.js'\n\nexport function probe(mod: Mod<object>): void {\n  let written = 0\n  mod.log('keystroke probe on', { level: 'warning' })\n  mod.every(500, () => {\n    mod.log(\`keystroke probe tick \${((globalThis as unknown as { __keystrokeProbe?: unknown[] }).__keystrokeProbe ?? []).length}\`, { level: 'warning' })\n    const runs = (globalThis as unknown as { __keystrokeProbe?: unknown[] }).__keystrokeProbe ?? []\n    if (runs.length === written) return\n    written = runs.length\n    void fs.write(${JSON.stringify(probeFile)}, JSON.stringify(runs)).catch((error: unknown) => mod.log(\`keystroke probe: \${String(error)}\`, { level: 'warning' }))\n  })\n}\n`,
  )
  const modFile = join(copy, 'src', 'mod.tsx')
  writeFileSync(modFile, `import { probe } from './probe.js'\n${readFileSync(modFile, 'utf8').replace('  setup(mod) {\n', '  setup(mod) {\n    probe(mod)\n')}`)
  return copy
}

function linkedPlugins(): string[] {
  const path = join(homedir(), '.claude', 'plugins', 'installed_plugins.json')
  if (!existsSync(path)) return []
  const installed = JSON.parse(readFileSync(path, 'utf8')) as { plugins?: Record<string, unknown> }
  return Object.keys(installed.plugins ?? {}).filter((id) => id.startsWith('cmod-claude-code@'))
}

async function typeKeys(name: string): Promise<number[]> {
  const pressedAt: number[] = []
  for (let key = 1; key <= keyCount; key += 1) {
    pressedAt.push(Date.now())
    await $`tuistory type -s ${name} ${typedKey}`.quiet()
    await $`tuistory wait -s ${name} ${typedKey.repeat(key)} --timeout 15000`.quiet()
  }
  pressedAt.push(Date.now())
  return pressedAt
}

async function measure(run: number, source: Session, copy: string): Promise<{ readonly loads: readonly [number, number]; readonly perKey: number[]; readonly runs: Run[] }> {
  const atStart = load()
  rmSync(probeFile, { force: true })
  mkdirSync(dirname(probeFile), { recursive: true })
  const name = `keystroke-work-${process.pid}-${run}`
  const settings = JSON.stringify({ enabledPlugins: Object.fromEntries(linkedPlugins().map((id) => [id, false])) })
  try {
    await $`tuistory launch ${`claude --resume ${source.id} --fork-session --plugin-dir ${copy} --settings '${settings}'`} -s ${name} --cwd ${source.cwd} --cols 160 --rows 50 --background`.quiet()
    await $`tuistory wait-idle -s ${name}`.quiet()
    const pressedAt = await typeKeys(name)
    await $`tuistory wait-idle -s ${name}`.quiet()
    const atEnd = load()
    const runs = (existsSync(probeFile) ? (JSON.parse(readFileSync(probeFile, 'utf8')) as Run[]) : []).filter((each) => each.mod === 'cmod-claude-code')
    const perKey = pressedAt.slice(0, -1).map((at, index) => runs.filter((each) => each.at >= at && each.at < (pressedAt[index + 1] ?? at)).reduce((sum, each) => sum + each.ms, 0))
    return { loads: [atStart, atEnd], perKey, runs: runs.filter((each) => each.at >= (pressedAt[0] ?? 0) && each.at < (pressedAt.at(-1) ?? 0)) }
  } finally {
    if (values.keep) console.log(`kept tuistory session ${name} and ${copy}`)
    else await $`tuistory close -s ${name}`.quiet().nothrow()
  }
}

const source = await sourceSession()
const copy = probeCopy()
console.log(`source ${source.id} (${source.cwd}), ${runCount} runs of ${keyCount} keys, bar: p95 under ${workBarMs} ms of mod work per key, no hold over ${holdBarMs} ms, at the load the Mac runs`)
let passed = 0
try {
  for (let run = 1; run <= runCount; run += 1) {
    const { loads, perKey, runs } = await measure(run, source, copy)
    const sorted = perKey.toSorted((a, b) => a - b)
    const longest = runs.reduce<Run | undefined>((top, each) => (top === undefined || each.ms > top.ms ? each : top), undefined)
    const byLabel = new Map<string, number>()
    for (const each of runs) byLabel.set(each.label, (byLabel.get(each.label) ?? 0) + each.ms)
    const [limiter, limiterMs] = [...byLabel].toSorted((a, b) => b[1] - a[1])[0] ?? ['none', 0]
    const isPass = runs.length > 0 && percentile(sorted, 0.95) < workBarMs && (longest?.ms ?? 0) <= holdBarMs
    if (isPass) passed += 1
    console.log(
      `run ${run}: ${isPass ? 'PASS' : 'FAIL'}${runs.length === 0 ? ' (the copied mod ran no hook, so it did not register)' : ''} keys ${sorted.length}, mod ms per key median ${fixed(percentile(sorted, 0.5))}, p95 ${fixed(percentile(sorted, 0.95))}, range ${fixed(sorted[0] ?? 0)} to ${fixed(sorted.at(-1) ?? 0)}; longest hold ${fixed(longest?.ms ?? 0)} ms in ${longest?.label ?? 'none'}; limiter ${limiter} ${fixed(limiterMs)} ms over ${runs.length} hook runs; load ${loads[0].toFixed(1)} at start and ${loads[1].toFixed(1)} at end`,
    )
  }
} finally {
  if (!values.keep) rmSync(copy, { recursive: true, force: true })
}
console.log(`${passed} of ${runCount} runs passed`)
process.exitCode = passed === runCount ? 0 : 1
