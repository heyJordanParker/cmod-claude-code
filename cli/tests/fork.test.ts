import { expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NativeId } from '@cmodjs/core/ids.js'
import { fork } from '../src/cmod/harness/claude-code.ts'

const session = 'e0000000-0000-4000-8000-000000000000'
const uuid = (index: number) => `a0000000-0000-4000-8000-${String(index).padStart(12, '0')}`

const row = (index: number, parent: number | null, content: string, extra: Record<string, unknown> = {}) => ({
  type: index % 2 === 0 ? 'user' : 'assistant',
  uuid: uuid(index),
  parentUuid: parent === null ? null : uuid(parent),
  sessionId: session,
  cwd: '/work/app',
  message: { role: 'user', content },
  ...extra,
})

function sessionOf(rows: readonly object[]): string {
  const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-fork-'))
  process.env['XDG_DATA_HOME'] = join(home, 'share')
  process.env['CLAUDE_CONFIG_DIR'] = join(home, 'claude')
  const folder = join(home, 'claude', 'projects', '-work-app')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, `${session}.jsonl`), rows.map((each) => `${JSON.stringify(each)}\n`).join(''))
  return folder
}

async function forked(folder: string, at?: string) {
  const id = await fork(NativeId.parse(session), at === undefined ? {} : { at })
  const rows = readFileSync(join(folder, `${id}.jsonl`), 'utf8').trimEnd().split('\n').map((line) => JSON.parse(line) as Record<string, any>)
  return { id, rows, said: rows.flatMap((each) => (each['message'] === undefined ? [] : [each['message'].content])) }
}

const compacted = [
  row(0, null, 'Before the compaction.'),
  { type: 'relocated', sessionId: session, cwd: '/work/app' },
  { ...row(2, null, 'Conversation compacted'), type: 'system', subtype: 'compact_boundary' },
  row(4, 2, 'The summary.'),
  row(5, 4, 'A subagent.', { isSidechain: true }),
  row(7, 4, `The answer to "uuid":"${uuid(4)}".`),
]

test('a fork holds the conversation since its last compaction, under its own id', async () => {
  const { id, rows, said } = await forked(sessionOf(compacted))

  expect(said).toEqual(['Conversation compacted', 'The summary.', `The answer to "uuid":"${uuid(4)}".`])
  expect(rows.every((each) => each['sessionId'] === id)).toBe(true)
  expect(rows.at(-1)).toEqual({ type: 'relocated', sessionId: id, cwd: '/work/app' })
})

test('a fork at an earlier message ends there', async () => {
  const { said } = await forked(sessionOf(compacted), uuid(4))

  expect(said).toEqual(['Conversation compacted', 'The summary.'])
})

test('a fork at a message the session does not hold says so', async () => {
  sessionOf(compacted)

  expect(fork(NativeId.parse(session), { at: uuid(99) })).rejects.toThrow(`holds no message ${uuid(99)} to fork from`)
})

test('other sessions are answered while a session with a long history forks', async () => {
  const history = Array.from({ length: 6000 }, (_, index) => row(index * 2 + 1000, index === 0 ? null : index * 2 + 998, 'x'.repeat(10_000)))
  const folder = sessionOf([...history, ...compacted])
  let answered = 0
  const other = setInterval(() => (answered += 1), 1)
  const { said } = await forked(folder)
  clearInterval(other)

  expect(said.length).toBe(3)
  expect(answered).toBeGreaterThan(3)
})
