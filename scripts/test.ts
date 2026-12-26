import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { runFolder } from '../tests/run-folder.ts'

// Runs `bun test`, and ends with what the run cost: the processor seconds of
// every program it started, and the moments in which none of them ran. Bun's
// short limit stops a test that waits, and a correct one on a busy computer. So
// the tests it stopped run once more with 2 minutes. One that then ends within
// the short limit is still a fault when it waited the first time, which is when
// its programs neither ran nor queued for a processor in most of the looks. A
// stopped test also goes on beside the ones after it in its file, so one of
// those that failed runs once more too.
const limitMs = Number(process.env['TEST_STOP_MS'] ?? 5000)
const lastLimitMs = 120_000
const lookEveryMs = 500

const remove = runFolder()
const folder = tmpdir()

// Each program that ran or queued at one look, with every program above it, and
// the test worker that started it.
type Look = { readonly at: number; readonly busy: ReadonlySet<number | string> }

type Cost = { readonly work: number; readonly waits: number; readonly looks: readonly Look[] }

type Start = { readonly worker: number; readonly id: string; readonly name: string; readonly file: string; readonly at: number }

type Case = { readonly name: string; readonly file: string; readonly seconds: number; readonly isStopped: boolean; readonly isFailed: boolean }

const secondsOf = (time: string) => time.split(':').reduce((total, part) => total * 60 + Number(part), 0)

const listing = ['ps', '-A', '-o', 'pid=,ppid=,state=,time=']

const programsIn = (listed: string) =>
  listed.split('\n').flatMap((row) => {
    const [pid, parent, state, time] = row.trim().split(/\s+/)
    return time === undefined ? [] : [{ pid: Number(pid), parent: Number(parent), state: state ?? '', seconds: secondsOf(time) }]
  })

// agent-browser lets go of the program that started it, so no test stands above
// its Chrome. Chrome names the run's folder, and has its worker's environment.
const letGo = () => Bun.spawnSync(['pgrep', '-f', '--', `--user-data-dir=${folder}`]).stdout.toString().split('\n').filter((line) => line !== '').map(Number)

const workers = new Map<number, string>()

function workerOf(pid: number): string {
  const known = workers.get(pid)
  if (known !== undefined) return known
  const environment = Bun.spawnSync(['ps', process.platform === 'darwin' ? '-Eww' : 'eww', '-o', 'command=', '-p', String(pid)]).stdout.toString()
  const worker = `worker ${/ JEST_WORKER_ID=(\d+)/.exec(environment)?.[1] ?? ''}`
  workers.set(pid, worker)
  return worker
}

/** Adds every program that one of `found` started, and what those started. */
function addStarted(found: Set<number>, running: ReturnType<typeof programsIn>): void {
  for (let size = -1; size < found.size; ) {
    size = found.size
    for (const { pid, parent } of running) if (found.has(parent)) found.add(pid)
  }
}

function endProgram(pid: number): void {
  try {
    process.kill(pid, 'SIGKILL')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
  }
}

// A stopped run ends every program of its tests first, so none writes into the
// folder once it is gone.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
  process.once(signal, () => {
    const started = new Set([process.pid])
    for (let living = [process.pid]; living.length > 0; ) {
      const { pid: lister, stdout } = Bun.spawnSync(listing)
      const running = programsIn(stdout.toString()).filter(({ pid }) => pid !== lister)
      for (const pid of letGo()) started.add(pid)
      addStarted(started, running)
      living = running.filter(({ pid, state }) => started.has(pid) && pid !== process.pid && !state.startsWith('Z')).map(({ pid }) => pid)
      for (const pid of living) endProgram(pid)
    }
    remove()
    process.exit(130)
  })

async function costOf(run: Bun.Subprocess): Promise<Cost> {
  const used = new Map<number, number>()
  let started = new Set([run.pid])
  const looks: Look[] = []
  let waits = 0
  let looked = performance.now()
  while (run.exitCode === null) {
    await Promise.race([run.exited, Bun.sleep(lookEveryMs)])
    const running = programsIn(await new Response(Bun.spawn(listing, { stdout: 'pipe' }).stdout).text())
    const browsers = new Map(letGo().map((pid) => [pid, workerOf(pid)]))
    const found = new Set([...running.filter(({ pid }) => started.has(pid)).map(({ pid }) => pid), ...browsers.keys()])
    addStarted(found, running)
    started = found
    const own = running.filter(({ pid }) => found.has(pid))
    for (const { pid, seconds } of own) used.set(pid, Math.max(seconds, used.get(pid) ?? 0))
    const parents = new Map(own.map(({ pid, parent }) => [pid, parent]))
    const busy = new Set<number | string>()
    for (const { pid, state } of own)
      if (/^[RUD]/.test(state))
        for (let each: number | undefined = pid; each !== undefined && !busy.has(each); each = parents.get(each)) {
          busy.add(each)
          const worker = browsers.get(each)
          if (worker !== undefined) busy.add(worker)
        }
    looks.push({ at: Date.now(), busy })
    const now = performance.now()
    if (own.length > 0 && busy.size === 0) waits += (now - looked) / 1000
    looked = now
  }
  return { work: Math.max(Number(run.resourceUsage()?.cpuTime.total ?? 0) / 1e6, [...used.values()].reduce((total, seconds) => total + seconds, 0)), waits, looks }
}

const textOf = (written: string) => written.replace(/&(quot|apos|lt|gt|amp|#10|#39);/g, (_, code: string) => ({ quot: '"', apos: "'", lt: '<', gt: '>', '#10': '\n', '#39': "'", amp: '&' })[code] ?? '')

async function testRun(name: string, timeoutMs: number, args: readonly string[]): Promise<{ readonly exitCode: number; readonly cost: Cost; readonly cases: readonly Case[]; readonly starts: readonly Start[] }> {
  const report = join(folder, `${name}.xml`)
  const heard = join(folder, `${name}.starts`)
  const run = Bun.spawn([process.execPath, 'test', '--parallel=4', `--timeout=${timeoutMs}`, '--reporter=junit', `--reporter-outfile=${report}`, ...args], { stdio: ['inherit', 'inherit', 'inherit'], env: { ...process.env, TEST_LIMIT_MS: String(timeoutMs), TEST_STARTS: heard } })
  const cost = await costOf(run)
  const cases = [...readFileSync(report, 'utf8').matchAll(/<testcase name="([^"]*)"[^>]* time="([\d.]+)" file="([^"]*)"[^>]*?(?:\/>|>([\s\S]*?)<\/testcase>)/g)].map(([, test = '', seconds, file = '', result = '']) => ({ name: textOf(test), file: textOf(file), seconds: Number(seconds), isStopped: result.includes('type="TimeoutError"'), isFailed: result.includes('<failure') }))
  const starts = existsSync(heard) ? readFileSync(heard, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as Start) : []
  return { exitCode: await run.exited, cost, cases, starts }
}

try {
  const first = await testRun('first', limitMs, process.argv.slice(2))
  const stopped = first.cases.filter(({ isStopped }) => isStopped)
  const beside = first.cases.filter(({ file, isFailed, isStopped }, index) => isFailed && !isStopped && first.cases.slice(0, index).some((other) => other.file === file && other.isStopped))
  const isBroken = first.exitCode !== 0 && (stopped.length === 0 || first.cases.some((each) => each.isFailed && !each.isStopped && !beside.includes(each)))
  let work = first.cost.work
  let waits = first.cost.waits
  let isPass = !isBroken
  if (stopped.length > 0) {
    const again = [...stopped, ...beside]
    const pattern = again.map(({ name }) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
    console.log(`\nStopped after ${limitMs / 1000} s: ${stopped.length}. Failed beside a stopped test: ${beside.length}. Each runs once more, with ${lastLimitMs / 1000} s:`)
    const last = await testRun('last', lastLimitMs, ['--test-name-pattern', `(${pattern})$`, ...new Set(again.map(({ file }) => file))])
    work += last.cost.work
    waits += last.cost.waits
    const waited = ({ name, file }: Case): boolean => {
      const start = first.starts.find((each) => each.name === name && each.file === resolve(file))
      const during = start === undefined ? [] : first.cost.looks.filter(({ at }) => at > start.at && at <= start.at + limitMs)
      return during.filter(({ busy }) => !busy.has(start?.worker ?? 0) && !busy.has(`worker ${start?.id}`)).length > during.length / 2
    }
    let faults = 0
    for (const each of last.cases) {
      const isSame = (other: Case) => other.name === each.name && other.file === each.file
      if (beside.some(isSame)) console.log(each.isFailed ? `(fail) ${each.name}: it failed again` : `(pass) ${each.name}: it failed only beside a stopped test`)
      if (!stopped.some(isSame)) continue
      const isFault = !each.isFailed && each.seconds * 1000 < limitMs && waited(each)
      if (isFault) faults += 1
      console.log(each.isFailed ? `(fail) ${each.name}: it failed again` : isFault ? `(fail) ${each.name}: it waited ${limitMs / 1000} s, and then ended in ${each.seconds.toFixed(1)} s. Find what it waited for.` : `(pass) ${each.name}: it was at work, and then ended in ${each.seconds.toFixed(1)} s`)
    }
    isPass = !isBroken && last.exitCode === 0 && faults === 0
  }
  console.log(`${(work + waits).toFixed(1)} seconds: ${work.toFixed(1)} of work, ${waits.toFixed(1)} of waits`)
  process.exitCode = isPass ? 0 : 1
} finally {
  remove()
}
