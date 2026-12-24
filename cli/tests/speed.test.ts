import { expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { personCatalog, projectCatalog } from '../src/catalog.ts'
import { end, exportSession, fork, importIndexed, launch, list, openFromLastCompaction } from '../src/cmod/harness/claude-code.ts'
import { translate } from '../src/cmod/harness/translate.ts'
import { pngOf } from '../src/pictures.ts'
import { cursor, exported, HELD_MS, home, longestHold, milliseconds, session } from './long-session.ts'

// Every operation of the program stays inside the limits of
// docs/designs/speed-standard/design.md on a session of 61 MB. Processor time is what
// is measured, and the quickest of three runs counts, because other work on
// the computer only adds to it.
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
  'a resume': () => openFromLastCompaction(session, '/work/app'),
}

for (const [operation, run] of Object.entries(long))
  test(`other sessions wait at most ${HELD_MS} ms for ${operation} of a 61 MB session`, async () => {
    const held: number[] = []
    for (let turn = 0; turn < 3; turn += 1) held.push(await longestHold(() => run(turn)))
    console.log(`${operation} holds the program: ${Math.min(...held).toFixed(1)} ms`)
    expect(Math.min(...held)).toBeLessThan(HELD_MS)
  }, 60_000)

test(`other sessions wait at most ${HELD_MS} ms while a picture as large as the Board keeps becomes a PNG`, async () => {
  const pixels = Buffer.alloc(2576 * 1449 * 4, 200)
  for (let at = 0; at < pixels.length; at += 7) pixels[at] = at % 251
  const picture = Buffer.from(await new Bun.Image(bmpOf(pixels, 2576, 1449)).webp({ quality: 80 }).bytes()).toString('base64')
  const held: number[] = []
  for (let turn = 0; turn < 3; turn += 1) held.push(await longestHold(() => pngOf(picture)))
  console.log(`a picture holds the program: ${Math.min(...held).toFixed(1)} ms`)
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
