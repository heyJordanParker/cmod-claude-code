import { afterAll, expect, spyOn, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { provide } from '@cmodjs/core/mod.js'
import { personCatalog, projectCatalog } from '../src/catalog.ts'
import { capabilities, end, importIndexed, launch, list, openFromLastCompaction } from '../src/cmod/harness/claude-code.ts'
import { onOwnThread } from '../src/exports-thread.ts'
import { translate } from '../src/cmod/harness/translate.ts'
import { pngOf } from '../src/pictures.ts'
import { questionOn } from '../src/question.ts'
import { startReads } from '../src/reads-thread.ts'
import { titleOf } from '../src/titles.ts'
import type { servePlugins } from '../src/serve-plugins.ts'
import { cursor, exported, HELD_MS, home, longestHold, milliseconds, session } from './long-session.ts'

// Every operation of the program stays inside the limits of
// docs/designs/speed-standard/design.md, on a session of 61 MB beside 6,000
// others, as many as a computer here holds. Processor time is what is measured,
// and the quickest of three runs counts, because other work only adds to it.
const ANSWER_MS = 200
const FORK_MS = 1000
const PROGRAM_MB = 300

const project = join(home, 'project')
for (const folder of [join(project, '.claude'), join(home, 'claude')])
  for (let index = 0; index < 40; index += 1) {
    mkdirSync(join(folder, 'agents'), { recursive: true })
    mkdirSync(join(folder, 'skills', `skill-${index}`), { recursive: true })
    writeFileSync(join(folder, 'agents', `agent-${index}.md`), `---\nname: agent-${index}\ndescription: Agent ${index}.\n---\nYou work.\n`)
    writeFileSync(join(folder, 'skills', `skill-${index}`, 'SKILL.md'), `---\nname: skill-${index}\ndescription: Skill ${index}.\n---\nSteps.\n`)
  }

const others = Array.from({ length: 6000 }, (_, index) => `e1000000-0000-4000-8000-${String(index).padStart(12, '0')}`)
for (const [index, native] of others.entries()) {
  const folder = join(home, 'claude', 'projects', `-work-other-${index % 300}`)
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, `${native}.jsonl`), `${JSON.stringify({ type: 'user', uuid: native, sessionId: native, cwd: '/work/other', timestamp: '2026-12-22T02:00:00.000Z', message: { role: 'user', content: 'Find the slow query.' } })}\n`)
}

const reads = startReads(join(home, 'reads'))
// A page in the middle is asked of a program of its own, as the one that read on keeps where it ended.
const paging = startReads(join(home, 'paging'))
afterAll(() => [reads, paging].forEach((each) => each.close()))
const page = await paging.changes(session, { after: null })
// cmod reads a session to its end once, and asks everything after that.
let read = await reads.changes(session, { after: null })
while (!read.isLast) read = await reads.changes(session, { after: read.cursor })
const places = page.changes.flatMap(({ place }) => (place === null ? [] : [place]))

async function usedBy(run: (turn: number) => unknown): Promise<number> {
  const measured: number[] = []
  for (let turn = 0; turn < 3; turn += 1) {
    const before = process.cpuUsage()
    await run(turn)
    measured.push(milliseconds(process.cpuUsage(before)))
  }
  return Math.min(...measured)
}

function bmpOf(pixels: Buffer, width: number, height: number): Buffer {
  const head = Buffer.alloc(54)
  head.write('BM')
  head.writeUInt32LE(54 + pixels.length, 2)
  head.writeUInt32LE(54, 10)
  head.writeUInt32LE(40, 14)
  head.writeInt32LE(width, 18)
  head.writeInt32LE(height, 22)
  head.writeUInt16LE(1, 26)
  head.writeUInt16LE(32, 28)
  return Buffer.concat([head, pixels])
}

const importedAs = (turn: number) => ({ paths: [exported], native: `e0000000-0000-4000-8000-00000000000${turn + 1}`, cwd: '/tmp' })

type Limit = readonly [operation: string, limit: number, run: (turn: number) => unknown]

// The calls that change or check plugins run the claude command, which takes the time they take.
type Call = Exclude<keyof Parameters<typeof provide<'cmod/Harness'>>[1], keyof ReturnType<typeof servePlugins>>

// Every call has its limit here. One that takes as long as the session is large
// is 'held', and is measured by how long it keeps the others waiting.
const calls = {
  capabilities: ['what the program can do', ANSWER_MS, () => capabilities],
  launch: ['a launch', ANSWER_MS, () => launch({ kind: 'resume', native: session, cwd: '/tmp', instructions: 'You work.' })],
  list: ['a list', ANSWER_MS, () => list()],
  end: ['an end', ANSWER_MS, () => end(session)],
  fork: ['a fork of a 61 MB session', FORK_MS, () => onOwnThread({ kind: 'fork', source: session, options: {} })],
  translate: ['a request read for telemetry', ANSWER_MS, () => translate({ 'event.name': 'api_request', model: 'opus', query_source: 'repl_main_thread', input_tokens: '12' })],
  question: ['the question a terminal shows', ANSWER_MS, () => questionOn('x'.repeat(200).concat('\n').repeat(200))],
  sessions: ['a list of 6,000 sessions', ANSWER_MS, () => reads.sessions()],
  changes: ['a page of what changed in a session', ANSWER_MS, () => paging.changes(session, { after: page.cursor })],
  messages: ['the messages of a page', ANSWER_MS, () => reads.messages(session, places)],
  state: ['the state of a session', ANSWER_MS, () => reads.state(session)],
  update: ['a new title', ANSWER_MS, (turn) => reads.update(session, { title: `Title ${turn}` })],
  delete: ['a delete', ANSWER_MS, (turn) => reads.delete(others[turn] ?? '')],
  exportSession: ['an export with nothing new', ANSWER_MS, () => onOwnThread({ kind: 'export', native: session, to: { path: join(home, 'next.export'), since: cursor } })],
  importSession: 'held',
  readExports: 'held',
} satisfies Readonly<Record<Call, Limit | 'held'>>

const catalogs: readonly Limit[] = [
  ["a person's agents, Skills, hooks, and instructions", ANSWER_MS, () => personCatalog(() => undefined)],
  ["a project's agents, Skills, hooks, and instructions", ANSWER_MS, () => projectCatalog(project, () => undefined)],
]

for (const [operation, limit, run] of [...Object.values(calls).filter((call) => call !== 'held'), ...catalogs])
  test(`${operation} takes at most ${limit} ms`, async () => {
    const used = await usedBy(run)
    console.log(`${operation}: ${used.toFixed(1)} ms`)
    expect(used).toBeLessThan(limit)
  })

// Each hand-over to a thread waits for a processor, and processor time never
// shows that wait. So the hand-overs are counted: one for the read that runs,
// and one for all that wait behind it.
for (const call of ['changes', 'messages', 'state', 'update', 'delete'] as const)
  test(`${calls[call][0]} asked behind 1,000 other reads takes two hand-overs`, async () => {
    const [, , run] = calls[call]
    const gone = Array.from({ length: 1000 }, (_, index) => `e2000000-0000-4000-8000-${String(index).padStart(12, '0')}`)
    const handOver = spyOn(Worker.prototype, 'postMessage')
    try {
      const waiting = gone.map((native) => (call === 'changes' ? paging : reads).state(native))
      await run(3)
      expect(handOver).toHaveBeenCalledTimes(2)
      expect(new Set(await Promise.all(waiting))).toEqual(new Set([null]))
    } finally {
      handOver.mockRestore()
    }
  })

// These take as long as the session is large, so what is held is that the
// program answers other sessions while they run.
const long: Readonly<Record<string, (turn: number) => Promise<unknown>>> = {
  'a fork': () => onOwnThread({ kind: 'fork', source: session, options: {} }),
  'a first export': () => onOwnThread({ kind: 'export', native: session, to: { path: join(home, 'whole.export') } }),
  'an import': (turn) => importIndexed(importedAs(turn)),
  'a resume': () => openFromLastCompaction(session, '/work/app'),
}

for (const [operation, run] of Object.entries(long))
  test(`other sessions wait at most ${HELD_MS} ms for ${operation} of a 61 MB session`, async () => {
    const held: number[] = []
    for (let turn = 0; turn < 3; turn += 1) held.push(await longestHold(() => run(turn)))
    console.log(`${operation} holds the program: ${Math.min(...held).toFixed(1)} ms`)
    expect(Math.min(...held)).toBeLessThan(HELD_MS)
  })

test(`other sessions wait at most ${HELD_MS} ms while a picture as large as the Board keeps becomes a PNG`, async () => {
  const pixels = Buffer.alloc(2576 * 1449 * 4, 200)
  for (let at = 0; at < pixels.length; at += 7) pixels[at] = at % 251
  const picture = Buffer.from(await new Bun.Image(bmpOf(pixels, 2576, 1449)).webp({ quality: 80 }).bytes()).toString('base64')
  const held: number[] = []
  for (let turn = 0; turn < 3; turn += 1) held.push(await longestHold(() => pngOf(picture)))
  console.log(`a picture holds the program: ${Math.min(...held).toFixed(1)} ms`)
  expect(Math.min(...held)).toBeLessThan(HELD_MS)
})

test(`other sessions wait at most ${HELD_MS} ms while a title becomes a picture`, async () => {
  const held: number[] = []
  for (let turn = 0; turn < 3; turn += 1) held.push(await longestHold(() => titleOf({ runs: [{ text: `cmod processes are down from 111 to ${turn}`, color: '#ffffff' }], level: 1, columns: 120, cell: { width: 17, height: 37 } })))
  console.log(`a title holds the program: ${Math.min(...held).toFixed(1)} ms`)
  expect(Math.min(...held)).toBeLessThan(HELD_MS)
})

test(`a fork of a 61 MB session holds at most ${PROGRAM_MB} MB`, () => {
  const program = `const { fork } = await import(${JSON.stringify(join(import.meta.dir, '../src/cmod/harness/claude-code.ts'))}); let most = 0; const look = () => (most = Math.max(most, process.memoryUsage.rss())); const each = setInterval(look, 1); await fork(${JSON.stringify(session)}); look(); clearInterval(each); console.log(most)`
  const { exitCode, stdout } = Bun.spawnSync([process.execPath, '-e', program], { env: { ...process.env } })
  const held = Number(stdout.toString()) / 1048576
  console.log(`a fork's memory: ${held.toFixed(0)} MB`)
  expect(exitCode).toBe(0)
  expect(held).toBeLessThan(PROGRAM_MB)
})
