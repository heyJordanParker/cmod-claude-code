import { afterAll, expect, test } from 'bun:test'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createConversation, emptyConversation } from '@cmodjs/core/session/conversation.js'
import { SessionId } from '@cmodjs/core/ids.js'
import { changes, forgetDeleted, messages, sessions, state, type ChangePage, type PlacedChange, type ReplyRequest } from '../src/reads.ts'
import { updateSession } from '../src/session-files.ts'

const session = 'e0000000-0000-4000-8000-000000000000'
const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-reads-'))
process.env['XDG_DATA_HOME'] = join(home, 'share')
process.env['CLAUDE_CONFIG_DIR'] = join(home, 'claude')
afterAll(() => rmSync(home, { recursive: true, force: true }))
const project = join(home, 'claude', 'projects', '-work-app')
const transcript = join(project, `${session}.jsonl`)
const subagents = join(project, session, 'subagents')

const lines = (rows: readonly object[]) => rows.map((each) => `${JSON.stringify(each)}\n`).join('')
const uuid = (index: number) => `a0000000-0000-4000-8000-${String(index).padStart(12, '0')}`
const row = (type: string, index: number, content: unknown, extra: object = {}) => ({ type, uuid: uuid(index), sessionId: session, cwd: '/work/app', timestamp: `2026-12-22T02:00:${String(index).padStart(2, '0')}.000Z`, message: { role: type, content, ...(type === 'assistant' ? { id: `msg_${index}`, model: 'claude-opus-5-6', usage: { input_tokens: 10, output_tokens: index, cache_read_input_tokens: 3 } } : {}) }, ...extra })
const typedModel = '<command-name>/model</command-name>\n<command-message>model</command-message>\n<command-args>opus</command-args>'

const typedEffort = typedModel.replaceAll('model', 'effort').replace('opus', 'high')

const main = [
  row('user', 1, 'Find the slow query.'),
  row('assistant', 2, [{ type: 'text', text: 'I look.' }, { type: 'tool_use', id: 'toolu_1', name: 'Bash', input: { command: 'explain' } }]),
  row('user', 3, [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'A full scan.' }]),
  row('assistant', 4, [{ type: 'tool_use', id: 'toolu_2', name: 'Agent', input: { prompt: 'Read the schema.' } }]),
  row('user', 5, [{ type: 'tool_result', tool_use_id: 'toolu_2', content: 'The index is missing.' }]),
  { ...row('system', 6, ''), subtype: 'compact_boundary', content: 'Conversation compacted', message: undefined },
  row('user', 7, 'The summary.', { isCompactSummary: true }),
  row('user', 8, typedModel),
  { type: 'cmod-settings', sessionId: session, effort: 'low', agentType: 'cto' },
  row('user', 11, typedEffort),
  row('assistant', 9, [{ type: 'text', text: 'Add the index.' }]),
]
const subagent = [row('user', 20, 'Read the schema.', { isSidechain: true }), row('assistant', 21, [{ type: 'text', text: 'No index on email.' }], { isSidechain: true })]

function newSession(): string {
  rmSync(project, { recursive: true, force: true })
  mkdirSync(subagents, { recursive: true })
  writeFileSync(transcript, lines(main))
  writeFileSync(join(subagents, 'agent-a1.jsonl'), lines(subagent))
  writeFileSync(join(subagents, 'agent-a1.meta.json'), JSON.stringify({ toolUseId: 'toolu_2', description: 'Read the schema', agentType: 'explorer' }))
  return mkdtempSync(join(home, 'kept-'))
}

function readFrom(folder: string, after: string | null, limit?: number): { readonly changes: readonly PlacedChange[]; readonly requests: readonly ReplyRequest[]; readonly last: ChangePage; readonly pages: number } {
  const read: PlacedChange[] = []
  const requests: ReplyRequest[] = []
  let last = changes(session, { after }, folder, limit)
  let pages = 1
  for (;;) {
    read.push(...last.changes)
    requests.push(...last.requests)
    if (last.isLast) return { changes: read, requests, last, pages }
    last = changes(session, { after: last.cursor }, folder, limit)
    pages += 1
  }
}

const said = (read: readonly PlacedChange[]) => read.flatMap(({ change }) => (change.type === 'message' && 'text' in change.message ? [change.message.text] : []))

test('a session reads as its messages, turns, contexts, and subagents, with what it says of itself', () => {
  const { changes: read, last } = readFrom(newSession(), null)

  expect(said(read)).toEqual(['Find the slow query.', 'I look.', '/model opus', '/effort high', 'Add the index.', 'Read the schema.', 'No index on email.'])
  expect(read.filter(({ change }) => change.type === 'taskStart').map(({ change }) => 'task' in change && change.task.title)).toEqual(['Read the schema'])
  expect(read.filter(({ change }) => change.type === 'contextStart').length).toBe(2)
  expect(last.session).toEqual({ title: 'Find the slow query.', model: 'opus', color: null, agentType: 'cto', effort: 'high', cwd: '/work/app', forkedFrom: null, metadata: { harness: 'claude-code', isHeadless: false, metadata: {} }, goal: 'Find the slow query.' } as never)
  expect([last.isLast, last.isRestart]).toEqual([true, false])
})

test('each model reply tells its tokens once', () => {
  const { requests } = readFrom(newSession(), null)

  expect(requests.map(({ kind, output }) => [kind, output])).toEqual([['turn', 2], ['turn', 4], ['turn', 9], ['subagent', 21]])
})

test('a reply tells what its price needs, and a later page tells it again once a row holds its final tokens', () => {
  const folder = newSession()
  const usage = { input_tokens: 2, output_tokens: 3, cache_read_input_tokens: 40, cache_creation_input_tokens: 900, cache_creation: { ephemeral_1h_input_tokens: 800, ephemeral_5m_input_tokens: 100 }, speed: 'fast' }
  const reply = (index: number, block: object, output: number) => row('assistant', index, [], { message: { role: 'assistant', id: 'msg_last', model: 'claude-opus-5-6', content: [block], usage: { ...usage, output_tokens: output } } })
  const { cursor } = readFrom(folder, null).last
  appendFileSync(transcript, lines([reply(10, { type: 'text', text: 'I write.' }, 3), reply(12, { type: 'text', text: 'Still.' }, 3), reply(13, { type: 'thinking', thinking: '', signature: 'x' }, 1440)]))

  const first = { id: 'msg_last', at: '2026-12-22T02:00:10.000Z', model: 'claude-opus-5-6', kind: 'turn' as const, input: 2, output: 3, cacheRead: 40, cacheCreation: 900, cacheCreationHour: 800, isFast: true, costUsd: null, durationMs: null }
  const final = { ...first, at: '2026-12-22T02:00:13.000Z', output: 1440 }
  expect(readFrom(folder, cursor, 1).requests).toEqual([first, final])
  expect(readFrom(folder, null).requests.at(-2)).toEqual(final)
})

test("a session's metadata and the session it is a fork of are in what it says of itself", () => {
  const folder = newSession()
  const { cursor } = readFrom(folder, null).last
  const metadata = { harness: 'claude-code', forkedFrom: 'e1000000-0000-4000-8000-000000000000', isHeadless: true, metadata: { lane: 'reads' } }
  updateSession(session, { metadata: metadata as never })

  expect(readFrom(folder, cursor).last.session.metadata).toEqual(metadata as never)
})

test("a session's state is that of the end of its file, whether or not cmod read it before", () => {
  const folder = newSession()
  const fresh = state(session, folder)
  readFrom(folder, null)
  const { cursor } = readFrom(folder, null).last
  const kept = readdirSync(join(folder, session))

  expect(state(session, folder)).toEqual(fresh)
  expect(fresh).toMatchObject({ session, context: 2 })

  appendFileSync(transcript, lines([row('user', 14, 'And the users table?')]))
  expect(state(session, folder)?.turn?.prompt.text).toBe('And the users table?')
  expect(readdirSync(join(folder, session))).toEqual(kept)
  expect(said(readFrom(folder, cursor).changes)).toEqual(['And the users table?'])
  expect(state('e9000000-0000-4000-8000-000000000000', folder)).toBeNull()
})

test('a session read one line at a time tells the same as one read whole', () => {
  const whole = readFrom(newSession(), null)
  const stepped = readFrom(newSession(), null, 1)

  expect(stepped.pages).toBeGreaterThan(8)
  expect(stepped.changes).toEqual(whole.changes)
  expect(stepped.requests).toEqual(whole.requests)
  expect(stepped.last.session).toEqual(whole.last.session)
})

test('a long read keeps the state of its last eight cursors', () => {
  const folder = newSession()
  expect(readFrom(folder, null, 1).pages).toBeGreaterThan(9)
  expect(readdirSync(join(folder, session)).length).toBe(8)
})

test('a cursor reads only what came after it, and answers the same when asked again', () => {
  const folder = newSession()
  const { cursor } = readFrom(folder, null).last
  expect(changes(session, { after: cursor }, folder)).toMatchObject({ changes: [], cursor, isLast: true, isRestart: false })

  appendFileSync(transcript, lines([row('assistant', 10, [{ type: 'text', text: 'The query is fast now.' }])]))
  const next = changes(session, { after: cursor }, folder)

  expect(said(next.changes)).toEqual(['The query is fast now.'])
  expect(changes(session, { after: cursor }, folder)).toEqual(next)
  expect(readdirSync(join(folder, session)).length).toBe(2)
})

test('two readers of a growing session each read on from the answer they got', () => {
  const folder = newSession()
  const { cursor } = readFrom(folder, null).last
  appendFileSync(transcript, lines([row('assistant', 10, [{ type: 'text', text: 'The query is fast now.' }])]))
  const first = changes(session, { after: cursor }, folder)
  appendFileSync(transcript, lines([row('assistant', 12, [{ type: 'text', text: 'It takes 3 ms.' }])]))
  const second = changes(session, { after: cursor }, folder)

  const afterFirst = changes(session, { after: first.cursor }, folder)
  expect(afterFirst.isRestart).toBe(false)
  expect(said(afterFirst.changes)).toEqual(['It takes 3 ms.'])
  expect(changes(session, { after: second.cursor }, folder)).toMatchObject({ isRestart: false, changes: [] })
})

test('the session that changed last is listed first, also when only its subagent did', () => {
  newSession()
  const older = 'e0000000-0000-4000-8000-000000000001'
  const newer = 'e0000000-0000-4000-8000-000000000002'
  for (const each of [older, newer]) writeFileSync(join(project, `${each}.jsonl`), lines(main))
  utimesSync(join(project, `${older}.jsonl`), 1000, 1000)
  utimesSync(join(project, `${newer}.jsonl`), 2000, 2000)
  utimesSync(transcript, 500, 500)
  utimesSync(join(subagents, 'agent-a1.jsonl'), 3000, 3000)

  expect(sessions().map(({ native }) => native as string)).toEqual([session, newer, older])
})

test('a session starts again when its state is gone or its transcript got shorter', () => {
  const folder = newSession()
  const { last } = readFrom(folder, null)
  const whole = readFrom(mkdtempSync(join(home, 'kept-')), null)

  expect(changes(session, { after: last.cursor }, mkdtempSync(join(home, 'kept-')))).toMatchObject({ isRestart: true, changes: whole.changes as never })
  writeFileSync(transcript, lines(main.slice(0, 2)))
  expect(changes(session, { after: last.cursor }, folder).isRestart).toBe(true)
})

// Claude Code goes on with a session in another folder under its id, and the
// file it wrote before stays where it was.
function goOnIn(folder: string, text: string, at: number): string {
  const file = join(home, 'claude', 'projects', folder, `${session}.jsonl`)
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, lines([row('user', 30, text), row('assistant', 31, [{ type: 'text', text: `${text} Done.` }])]))
  utimesSync(file, at, at)
  return file
}

test('a session that went on in another folder reads from the file Claude Code writes to', () => {
  rmSync(project, { recursive: true, force: true })
  // The file system lists the two folders in one order, so each of them holds
  // the newest file once.
  for (const [older, newer] of [['-work-one', '-work-two'], ['-work-two', '-work-one']] as const) {
    goOnIn(older, 'The old question.', 1000)
    const file = goOnIn(newer, 'The new question.', 2000)
    const folder = mkdtempSync(join(home, 'kept-'))
    const revision = () => sessions().find(({ native }) => native === session)?.revision
    const before = revision()

    expect(said(readFrom(folder, null).changes)).toEqual(['The new question.', 'The new question. Done.'])
    expect(state(session, folder)).not.toBeNull()
    appendFileSync(file, lines([row('assistant', 32, [{ type: 'text', text: 'More.' }])]))
    expect(revision()).not.toBe(before as string)
  }
  for (const each of ['-work-one', '-work-two']) rmSync(join(home, 'claude', 'projects', each), { recursive: true })
})

test('a session read before it went on in another folder is read again from its start', () => {
  const folder = newSession()
  utimesSync(transcript, 1000, 1000)
  const { last } = readFrom(folder, null)
  const file = goOnIn('-work-two', 'The new question.'.repeat(1000), 2000)

  const next = changes(session, { after: last.cursor }, folder)

  expect(next.isRestart).toBe(true)
  expect(said(next.changes)[0]).toStartWith('The new question.')
  rmSync(join(file, '..'), { recursive: true })
})

test('a session whose file moved to another folder is read on from where it was', () => {
  const folder = newSession()
  const { last } = readFrom(folder, null)
  const moved = join(home, 'claude', 'projects', '-work-two')
  renameSync(project, moved)

  expect(changes(session, { after: last.cursor }, folder)).toMatchObject({ isRestart: false, changes: [] })
  rmSync(moved, { recursive: true })
})

test('every place finds its message again, a tool result with the call it answers', () => {
  const { changes: read } = readFrom(newSession(), null)
  const placed = read.flatMap(({ change, place }) => (change.type === 'message' && place !== null ? [{ message: change.message, place }] : []))
  const unplaced = placed.map(({ message: { session, context, turn, task, agentType, ...message } }) => message)

  expect(messages(session, placed.map(({ place }) => place))).toEqual(unplaced as never)
  expect(messages(session, placed.map(({ place }) => place.split(':').slice(0, 4).join(':')))).toEqual(unplaced as never)
  expect(messages(session, [':900000:10:0', 'no place'])).toEqual([null, null])
})

test('what cmod indexed before is handed over once, and reads nothing again', () => {
  const folder = newSession()
  const { changes: read, last } = readFrom(folder, null)
  const conversation = createConversation({ ...emptyConversation(SessionId.parse(session)), context: 2, contextOpenedAt: '2026-12-22T02:00:06.000Z' })
  const placed = read.flatMap(({ change, place }) => (change.type === 'message' && place !== null ? [{ id: change.message.id as string, place: place.split(':').slice(0, 4) }] : []))
  const files = [{ path: transcript, offset: Bun.file(transcript).size }, { path: join(subagents, 'agent-a1.jsonl'), offset: Bun.file(join(subagents, 'agent-a1.jsonl')).size }]
  appendFileSync(transcript, lines([row('assistant', 10, [{ type: 'text', text: 'The query is fast now.' }])]))

  const first = changes(session, { after: JSON.stringify({ files, state: conversation.state, session: last.session, messages: placed.map(({ place: [task, ...at] }) => [task === '' ? 0 : 1, ...at].join(':')).join('\n') }) }, folder)

  expect(said(first.changes)).toEqual(['The query is fast now.'])
  expect(first).toMatchObject({ isRestart: false, isLast: true, session: { title: 'Find the slow query.' } })
  expect(messages(session, first.places?.split('\n') ?? []).map((message) => message?.id as string)).toEqual(placed.map(({ id }) => id))
  expect(changes(session, { after: first.cursor }, folder).changes).toEqual([])
})

test("a session's revision changes with its transcript and with a subagent's", () => {
  newSession()
  const revision = () => sessions().find(({ native }) => native === session)?.revision
  const before = revision()
  expect(revision()).toBe(before as string)

  appendFileSync(join(subagents, 'agent-a1.jsonl'), lines([row('assistant', 22, 'More.')]))
  const after = revision()

  expect(after).not.toBe(before)
})

test('a deleted session leaves no state behind', () => {
  const folder = newSession()
  readFrom(folder, null)
  forgetDeleted(folder, undefined)
  expect(existsSync(join(folder, session))).toBe(true)

  rmSync(transcript)
  forgetDeleted(folder, undefined)

  expect(readdirSync(folder)).toEqual([])
})
