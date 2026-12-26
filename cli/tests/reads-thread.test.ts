import { afterAll, expect, spyOn, test } from 'bun:test'
import { appendFileSync, mkdirSync, mkdtempSync, renameSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startReads } from '../src/reads-thread.ts'

const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-reads-thread-'))
process.env['CLAUDE_CONFIG_DIR'] = join(home, 'claude')
const folders = 300
const sessionsInFolder = 20
const nativeOf = (index: number) => `e0000000-0000-4000-8000-${String(index).padStart(12, '0')}`
const projectOf = (folder: number) => join(home, 'claude', 'projects', `-work-app-${folder}`)
const rowOf = (native: string, index: number, text: string) => `${JSON.stringify({ type: 'user', uuid: `a0000000-0000-4000-8000-${String(index).padStart(12, '0')}`, sessionId: native, cwd: '/work/app', timestamp: '2026-12-22T02:00:01.000Z', message: { role: 'user', content: text } })}\n`
for (let folder = 0; folder < folders; folder += 1) {
  mkdirSync(projectOf(folder), { recursive: true })
  for (let index = 0; index < sessionsInFolder; index += 1) {
    const native = nativeOf(folder * sessionsInFolder + index)
    writeFileSync(join(projectOf(folder), `${native}.jsonl`), rowOf(native, 1, 'Find the slow query.'))
  }
  utimesSync(projectOf(folder), 1000, 1000)
}
const read = nativeOf(folders * sessionsInFolder - 1)

const reads = startReads(join(home, 'reads'))
afterAll(() => reads.close())

test('a page of a session answers while a list of 6,000 sessions runs', async () => {
  await reads.state(read)
  const answered: string[] = []
  const list = reads.sessions().then((held) => {
    answered.push('list')
    return held
  })
  const page = await reads.changes(read, { after: null })
  answered.push('page')

  expect(page.changes.length).toBeGreaterThan(0)
  expect(await list).toHaveLength(folders * sessionsInFolder)
  expect(answered).toEqual(['page', 'list'])
})

test('a second list with nothing changed takes under 0.1 s of work, and one names what changed since', async () => {
  const first = await reads.sessions()
  // Processor time, as in speed.test.ts, because other work on the computer
  // only adds to the time on the clock.
  const took: number[] = []
  for (let turn = 0; turn < 3; turn += 1) {
    const before = process.cpuUsage()
    const again = await reads.sessions()
    const { user, system } = process.cpuUsage(before)
    took.push((user + system) / 1000)
    console.log(`a second list: ${took.at(-1)?.toFixed(1)} ms`)
    expect(again).toEqual(first)
  }
  expect(Math.min(...took)).toBeLessThan(100)

  const added = nativeOf(folders * sessionsInFolder)
  appendFileSync(join(projectOf(7), `${nativeOf(140)}.jsonl`), rowOf(nativeOf(140), 2, 'Add the index.'))
  writeFileSync(join(projectOf(9), `${added}.jsonl`), rowOf(added, 1, 'A new one.'))
  const next = await reads.sessions()

  expect(next.slice(0, 2).map(({ native }) => native as string)).toEqual(expect.arrayContaining([nativeOf(140), added]))
  expect(next).toHaveLength(first.length + 1)
})

test('a read asked behind 1,400 reads of sessions that are gone is answered within 0.2 s of work', async () => {
  // As cmod asks of sessions it once knew: for the messages of each, and then
  // for its state.
  const gone = Array.from({ length: 1400 }, (_, index) => `e2000000-0000-4000-8000-${String(index).padStart(12, '0')}`)
  const took: number[] = []
  for (let turn = 0; turn < 3; turn += 1) {
    const before = process.cpuUsage()
    const others = gone.map((native) => reads.messages(native, []).catch(() => reads.state(native)))
    const state = await reads.state(read)
    const { user, system } = process.cpuUsage(before)
    took.push((user + system) / 1000)
    console.log(`a read behind 1,400 others: ${took.at(-1)?.toFixed(1)} ms`)
    expect(state).not.toBeNull()
    expect(new Set(await Promise.all(others))).toEqual(new Set([null]))
  }
  expect(Math.min(...took)).toBeLessThan(200)
})

test('a read finds a session written or moved to another folder just before it was asked', async () => {
  const native = nativeOf(folders * sessionsInFolder + 1)
  const [first, second] = [projectOf(11), projectOf(12)].map((folder) => join(folder, `${native}.jsonl`)) as [string, string]
  const earlier = reads.state(native)
  const waiting = reads.state(native)
  expect(await earlier).toBeNull()
  await waiting
  writeFileSync(first, rowOf(native, 1, 'A new one.'))
  const behind = reads.state(read)
  expect(await reads.state(native)).not.toBeNull()
  renameSync(first, second)
  expect(await reads.state(native)).not.toBeNull()
  await behind
})

test('a read its caller cancelled before it started never runs', async () => {
  const started = reads.state(read)
  const cancelled = new AbortController()
  const waiting = reads.delete(nativeOf(0)).then(() => 'deleted')
  const dropped = reads.changes(nativeOf(0), { after: null }, cancelled.signal).then(() => 'read', (error: unknown) => error)
  cancelled.abort(new Error('The caller gave up.'))

  expect(await dropped).toEqual(new Error('The caller gave up.'))
  expect(await started).not.toBeNull()
  expect(await waiting).toBe('deleted')
})

test('each read cancelled while the thread works through them is answered or dropped, and the next is answered', async () => {
  const caller = new AbortController()
  const first = reads.state(read)
  const cancelled = Array.from({ length: 3000 }, () => reads.state(read, caller.signal).then(() => 'answered', (error: unknown) => error))
  await first
  await cancelled[0]
  const gaveUp = new Error('The caller gave up.')
  caller.abort(gaveUp)

  const ends = await Promise.all(cancelled)
  expect(ends[0]).toBe('answered')
  expect(ends.every((end) => end === 'answered' || end === gaveUp)).toBe(true)
  expect(await reads.state(read)).not.toBeNull()
})

test('a thread that stops fails the read it ran, and the others are answered by a new one', async () => {
  const stopping = startReads(join(home, 'stopping'))
  const handOver = spyOn(Worker.prototype, 'postMessage')
  try {
    const ran = stopping.state(read).then(() => 'answered', (error: unknown) => String(error))
    const others = [stopping.state(read), stopping.state(read)]
    const thread = handOver.mock.contexts[0] as Worker
    thread.onerror?.(new ErrorEvent('error', { message: 'out of memory' }))

    expect(await ran).toContain('out of memory')
    expect(await Promise.all(others)).not.toContain(null)
  } finally {
    handOver.mockRestore()
    stopping.close()
  }
})
