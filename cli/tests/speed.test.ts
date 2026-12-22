import { expect, test } from 'bun:test'
import { closeSync, mkdirSync, mkdtempSync, openSync, writeFileSync, writeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NativeId } from '@cmodjs/core/ids.js'
import { personCatalog, projectCatalog } from '../src/catalog.ts'
import { end, exportSession, fork, importIndexed, launch, list, openFromLastCompaction } from '../src/cmod/harness/claude-code.ts'
import { translate } from '../src/cmod/harness/translate.ts'
import { onExportsThread } from '../src/exports-thread.ts'

// Every operation of the program stays inside the limits of
// docs/designs/speed-standard/design.md on a session of 61 MB. Processor time is what
// is measured, and the quickest of three runs counts, because other work on
// the computer only adds to it.
const ANSWER_MS = 200
const FORK_MS = 1000
const HELD_MS = 50
const PROGRAM_MB = 300

const session = NativeId.parse('e0000000-0000-4000-8000-000000000000')
const uuid = (index: number) => `a0000000-0000-4000-8000-${String(index).padStart(12, '0')}`
const row = (index: number, parent: number | null, content: string, extra: object = {}) => ({ type: index % 2 === 0 ? 'user' : 'assistant', uuid: uuid(index), parentUuid: parent === null ? null : uuid(parent), sessionId: session, cwd: '/work/app', timestamp: '2026-12-22T02:00:00.000Z', message: { role: 'user', content }, ...extra })

const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-speed-'))
process.env['XDG_DATA_HOME'] = join(home, 'share')
process.env['XDG_CACHE_HOME'] = join(home, 'cache')
process.env['CLAUDE_CONFIG_DIR'] = join(home, 'claude')

const transcripts = join(home, 'claude', 'projects', '-work-app')
mkdirSync(transcripts, { recursive: true })
const transcript = openSync(join(transcripts, `${session}.jsonl`), 'w')
// As long sessions here are: rows of 2 KB, a compaction every 9 MB, and 400
// messages kept by each.
const text = 'x'.repeat(2000)
const rows = 27_000
const contextRows = 4000
const compaction = (index: number) => ({ ...row(index, null, 'Conversation compacted'), type: 'system', subtype: 'compact_boundary', compactMetadata: { preservedMessages: { allUuids: Array.from({ length: 400 }, (_, kept) => uuid(index - 1 - kept)) } } })
for (let index = 0; index < rows; index += 1) writeSync(transcript, `${JSON.stringify(index > 0 && index % contextRows === 0 ? compaction(index) : row(index, index === 0 ? null : index - 1, text))}\n`)
for (const each of [compaction(rows), row(rows + 2, rows, 'The summary.', { isCompactSummary: true }), row(rows + 3, rows + 2, 'Done.')]) writeSync(transcript, `${JSON.stringify(each)}\n`)
closeSync(transcript)

const project = join(home, 'project')
for (const folder of [join(project, '.claude'), join(home, 'claude')])
  for (let index = 0; index < 40; index += 1) {
    mkdirSync(join(folder, 'agents'), { recursive: true })
    mkdirSync(join(folder, 'skills', `skill-${index}`), { recursive: true })
    writeFileSync(join(folder, 'agents', `agent-${index}.md`), `---\nname: agent-${index}\ndescription: Agent ${index}.\n---\nYou work.\n`)
    writeFileSync(join(folder, 'skills', `skill-${index}`, 'SKILL.md'), `---\nname: skill-${index}\ndescription: Skill ${index}.\n---\nSteps.\n`)
  }

const exported = join(home, 'session.export')
await exportSession(session, { path: exported })
const { cursor } = await exportSession(session, { path: join(home, 'first.export') })

const milliseconds = (used: NodeJS.CpuUsage) => (used.user + used.system) / 1000

async function usedBy(run: (turn: number) => unknown): Promise<number> {
  const measured: number[] = []
  for (let turn = 0; turn < 3; turn += 1) {
    const before = process.cpuUsage()
    await run(turn)
    measured.push(milliseconds(process.cpuUsage(before)))
  }
  return Math.min(...measured)
}

const importedAs = (turn: number) => ({ paths: [exported], native: `e0000000-0000-4000-8000-00000000000${turn + 1}`, cwd: '/tmp' })

const answers: Readonly<Record<string, readonly [number, (turn: number) => unknown]>> = {
  'a launch': [ANSWER_MS, () => launch({ kind: 'resume', native: session, cwd: '/tmp', instructions: 'You work.' })],
  'a list': [ANSWER_MS, () => list()],
  'an end': [ANSWER_MS, () => end(session)],
  'an export with nothing new': [ANSWER_MS, () => exportSession(session, { path: join(home, 'next.export'), since: cursor })],
  "a person's agents, Skills, hooks, and instructions": [ANSWER_MS, () => personCatalog(() => undefined)],
  "a project's agents, Skills, hooks, and instructions": [ANSWER_MS, () => projectCatalog(project, () => undefined)],
  'a request read for telemetry': [ANSWER_MS, () => translate({ 'event.name': 'api_request', model: 'opus', query_source: 'repl_main_thread', input_tokens: '12' })],
  'a fork of a 61 MB session': [FORK_MS, () => fork(session)],
}

for (const [operation, [limit, run]] of Object.entries(answers))
  test(`${operation} takes at most ${limit} ms`, async () => {
    const used = await usedBy(run)
    console.log(`${operation}: ${used.toFixed(1)} ms`)
    expect(used).toBeLessThan(limit)
  }, 60_000)

// These take as long as the session is large, so what is held is that the
// program answers other sessions while they run.
const long: Readonly<Record<string, (turn: number) => Promise<unknown>>> = {
  'a fork': () => fork(session),
  'a first export': () => exportSession(session, { path: join(home, 'whole.export') }),
  'an import': (turn) => importIndexed(importedAs(turn)),
  'a read of an export': () => onExportsThread({ kind: 'read', exports: [exported], part: 'messages', options: { last: 10 } }),
  'a resume': () => openFromLastCompaction(session, '/work/app'),
}

// The longest time the program's own thread worked without a pause.
async function longestHold(run: () => Promise<unknown>): Promise<number> {
  let longest = 0
  let last = milliseconds(process.threadCpuUsage())
  const beat = setInterval(() => {
    const now = milliseconds(process.threadCpuUsage())
    longest = Math.max(longest, now - last)
    last = now
  }, 1)
  await run()
  await Bun.sleep(2)
  clearInterval(beat)
  return longest
}

for (const [operation, run] of Object.entries(long))
  test(`other sessions wait at most ${HELD_MS} ms for ${operation} of a 61 MB session`, async () => {
    const held: number[] = []
    for (let turn = 0; turn < 3; turn += 1) held.push(await longestHold(() => run(turn)))
    console.log(`${operation} holds the program: ${Math.min(...held).toFixed(1)} ms`)
    expect(Math.min(...held)).toBeLessThan(HELD_MS)
  }, 60_000)

test(`a fork of a 61 MB session holds at most ${PROGRAM_MB} MB`, () => {
  const program = `const { fork } = await import(${JSON.stringify(join(import.meta.dir, '../src/cmod/harness/claude-code.ts'))}); let most = 0; const look = () => (most = Math.max(most, process.memoryUsage.rss())); const each = setInterval(look, 1); await fork(${JSON.stringify(session)}); look(); clearInterval(each); console.log(most)`
  const { exitCode, stdout } = Bun.spawnSync([process.execPath, '-e', program], { env: { ...process.env } })
  const held = Number(stdout.toString()) / 1048576
  console.log(`a fork's memory: ${held.toFixed(0)} MB`)
  expect(exitCode).toBe(0)
  expect(held).toBeLessThan(PROGRAM_MB)
}, 60_000)
