import { expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { capture } from '../src/cmod/process.ts'
import type { Cost } from '../src/processor.ts'
import { startReads } from '../src/reads-thread.ts'
import { appendRotated, countsLine, processLine, tally, timed, waitOfCall, workOfCall } from '../src/work.ts'

test("the minute line lists each part's calls, time, and bytes read, then starts the next minute empty", async () => {
  countsLine()
  const fork = timed('fork', async () => 'forked')
  const list = timed('list', () => ['one'])

  expect(await fork()).toBe('forked')
  expect(list()).toEqual(['one'])
  tally('followTranscript', { ms: 40, bytes: 3 * 1048576 })
  tally('followTranscript', { ms: 20, bytes: 1048576 })

  expect(countsLine().replace(/ \d+ ms/g, ' N ms')).toBe('fork 1× N ms, list 1× N ms, followTranscript 2× N ms 4 MB read')
  expect(countsLine()).toBe('')
})

test('a timed method keeps its declared arguments, so cmod serve hands a cancellable one its abort signal last', async () => {
  const exportSession = timed('exportSession', (native: string, to: { readonly path: string }, signal?: AbortSignal) => [native, to.path, signal?.aborted])

  expect(exportSession.length).toBe(3)
  expect(exportSession('6e52c0ab', { path: '/tmp/out' }, new AbortController().signal)).toEqual(['6e52c0ab', '/tmp/out', false])
})

test('the log keeps its lines, and moves aside once it holds 5 MB', () => {
  const log = join(mkdtempSync(join(tmpdir(), 'cmod-claude-code-log-')), 'cache', 'serve.log')
  appendRotated(log, 'one\n')
  appendRotated(log, 'two\n')
  expect(readFileSync(log, 'utf8')).toBe('one\ntwo\n')

  writeFileSync(log, 'x'.repeat(5 * 1048576))
  appendRotated(log, 'three\n')
  expect(readFileSync(log, 'utf8')).toBe('three\n')
  expect(readFileSync(`${log}.1`, 'utf8')).toHaveLength(5 * 1048576)
})

const countOf = (part: string, line: string) => {
  const [, ms, waits = ''] = new RegExp(`${part} \\d+× (\\d+) ms(?: \\(([^)]*)\\))?`).exec(line) ?? []
  return { ms: Number(ms), waits: Object.fromEntries(waits.split(', ').filter((each) => each !== '').map((each) => [each.replace(/^\d+ ms /, ''), Number.parseInt(each)])) }
}

const counting = (rounds: number) => `let x = 0; for (let i = 0; i < ${rounds}; i++) x += Math.sqrt(i); console.log(x > 0)`

test('a call that only waits logs no work and names its wait, beside one whose program works', async () => {
  countsLine()
  const waits = timed('waits', async () => {
    const waited = waitOfCall('claude')
    await Bun.sleep(300)
    waited()
  })
  const works = timed('works', () => capture([process.execPath, '-e', counting(2e8)]))
  await Promise.all([waits(), works()])
  const line = countsLine()

  expect(countOf('waits', line).ms).toBe(0)
  expect(countOf('waits', line).waits['claude']).toBeGreaterThanOrEqual(290)
  expect(countOf('works', line).ms).toBeGreaterThan(50)
  expect(Object.keys(countOf('works', line).waits)).toEqual([process.execPath.split('/').at(-1) ?? ''])
})

test('work told after another call ran still counts for the call that asked', async () => {
  countsLine()
  const one = timed('one', async () => {
    const work = workOfCall()
    await Bun.sleep(20)
    work(40)
  })
  const other = timed('other', async () => Bun.sleep(5))
  await Promise.all([one(), other()])

  expect(countsLine()).toBe('other 1× 0 ms, one 1× 40 ms')
})

test('a read behind another waits in line, and only the first works for its own answer', async () => {
  const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-work-'))
  const folder = join(home, 'projects', '-work-app')
  const native = 'e0000000-0000-4000-8000-000000000000'
  mkdirSync(folder, { recursive: true })
  const row = (index: number) => JSON.stringify({ type: 'user', uuid: `a0000000-0000-4000-8000-${String(index).padStart(12, '0')}`, parentUuid: null, sessionId: native, cwd: '/work/app', timestamp: '2026-12-22T02:00:00.000Z', message: { role: 'user', content: 'x'.repeat(200) } })
  writeFileSync(join(folder, `${native}.jsonl`), `${Array.from({ length: 5000 }, (_, index) => row(index)).join('\n')}\n`)
  const before = process.env['CLAUDE_CONFIG_DIR']
  process.env['CLAUDE_CONFIG_DIR'] = home
  const reads = startReads(join(home, 'reads'))
  try {
    await reads.state(native)
    countsLine()
    const first = timed('first', () => reads.changes(native, { after: null }))
    const second = timed('second', () => reads.state('e0000000-0000-4000-8000-00000000000f'))
    await Promise.all([first(), second()])
  } finally {
    reads.close()
    if (before === undefined) delete process.env['CLAUDE_CONFIG_DIR']
    else process.env['CLAUDE_CONFIG_DIR'] = before
  }
  const line = countsLine()

  expect(countOf('first', line).ms).toBeGreaterThan(5)
  expect(countOf('first', line).waits['in line']).toBeUndefined()
  expect(countOf('second', line).ms).toBeLessThan(countOf('first', line).ms)
  expect(countOf('second', line).waits['in line']).toBeGreaterThan(5)
})

// Each runs in a program of its own, because "held" is told less while other threads of the program run or queue.
const costIn = async (run: string): Promise<Cost> => {
  const { stdout } = await capture([process.execPath, '-e', `const { costed } = await import(${JSON.stringify(join(import.meta.dir, '../src/processor.ts'))}); const { cost } = await costed(() => { ${run} }); console.log(JSON.stringify(cost))`])
  return JSON.parse(stdout) as Cost
}

test.if(process.platform === 'darwin')('a file that is held shows as held', async () => {
  const pipe = join(mkdtempSync(join(tmpdir(), 'cmod-claude-code-held-')), 'pipe')
  spawnSync('mkfifo', [pipe])
  // The shell gets past its first command only once the pipe is read, so the file is held for the whole sleep.
  Bun.spawn(['/bin/sh', '-c', 'exec 3> "$0"; sleep 1; echo opened >&3', pipe])
  const { work, held } = await costIn(`require('node:fs').readFileSync(${JSON.stringify(pipe)})`)

  expect(held).toBeGreaterThan(500)
  expect(work).toBeLessThan(50)
})

test.if(process.platform === 'darwin')('work that queues for a processor does not show as held', async () => {
  const others = Array.from({ length: navigator.hardwareConcurrency }, () => Bun.spawn([process.execPath, '-e', counting(1e11)], { stdout: 'ignore' }))
  const { work, held } = await costIn('const before = process.threadCpuUsage(); while (process.threadCpuUsage(before).user < 50_000);')
  for (const other of others) other.kill()

  expect(work).toBeGreaterThanOrEqual(50)
  expect(held).toBeLessThan(20)
})

test('the longest hold tells its work, and the time a file held it', () => {
  expect(processLine({ work: 12.4, held: 0 })).toEndWith('longest hold 12 ms')
  expect(processLine({ work: 3, held: 30_000 })).toEndWith('longest hold 3 ms (30000 ms held)')
})
