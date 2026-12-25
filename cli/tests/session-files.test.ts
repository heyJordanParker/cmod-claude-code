import { afterAll, beforeEach, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HarnessId, SessionId } from '@cmodjs/core/ids.js'
import { sessionMetadataOf, type SessionMetadata } from '@cmodjs/core/records.js'
import { changes } from '../src/reads.ts'
import { deleteSession, updateSession } from '../src/session-files.ts'

const session = 'e0000000-0000-4000-8000-000000000000'
const other = 'e1000000-0000-4000-8000-000000000000'
const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-session-files-'))
process.env['XDG_DATA_HOME'] = join(home, 'share')
process.env['CLAUDE_CONFIG_DIR'] = join(home, 'claude')
afterAll(() => rmSync(home, { recursive: true, force: true }))
const projects = join(home, 'claude', 'projects')
const transcript = join(projects, '-work-app', `${session}.jsonl`)
const prompt = { type: 'user', uuid: 'a0000000-0000-4000-8000-000000000001', sessionId: session, cwd: '/work/app', timestamp: '2026-12-22T02:00:01.000Z', message: { role: 'user', content: 'Find the slow query.' } }
const answer = { type: 'assistant', uuid: 'a0000000-0000-4000-8000-000000000002', sessionId: session, cwd: '/work/app/api', timestamp: '2026-12-22T02:00:02.000Z', message: { role: 'assistant', id: 'msg_2', model: 'claude-opus-5-6', content: [{ type: 'text', text: 'x'.repeat(200_000) }], usage: { input_tokens: 10, output_tokens: 2 } } }
const titled = { type: 'custom-title', customTitle: 'Old title', sessionId: session }
const metadata: SessionMetadata = { harness: HarnessId.parse('claude-code'), forkedFrom: SessionId.parse(other), isHeadless: true, metadata: { roles: { held: ['builder'] } }, settings: { compactAt: 200000 } }

const write = (folder: string, id: string) => {
  mkdirSync(join(projects, folder, id, 'subagents'), { recursive: true })
  writeFileSync(join(projects, folder, `${id}.jsonl`), [prompt, answer, titled].map((row) => `${JSON.stringify(row)}\n`).join(''))
  writeFileSync(join(projects, folder, id, 'subagents', 'agent-a1.jsonl'), `${JSON.stringify(prompt)}\n`)
}
const rows = () => readFileSync(transcript, 'utf8').trimEnd().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>)

beforeEach(() => {
  rmSync(projects, { recursive: true, force: true })
  write('-work-app', session)
})

test('a session updated through the adapter has its new title, model, effort, and agent', () => {
  updateSession(session, { title: 'Slow query', model: 'opus', effort: 'high', agentType: 'cto' })

  expect(rows().slice(3)).toEqual([
    { type: 'custom-title', customTitle: 'Slow query', sessionId: session },
    { type: 'cmod-settings', model: 'opus', effort: 'high', agentType: 'cto', sessionId: session },
  ])
  expect(changes(session, { after: null }, mkdtempSync(join(home, 'kept-'))).session).toMatchObject({ title: 'Slow query', model: 'opus', effort: 'high', agentType: 'cto', cwd: '/work/app/api' })
})

test('a session updated through the adapter holds the whole metadata record, after its last message', () => {
  updateSession(session, { metadata })

  const [added, ...more] = rows().slice(3)
  expect(more).toEqual([])
  expect(added).toMatchObject({ parentUuid: answer.uuid, isSidechain: false, userType: 'external', cwd: '/work/app/api', sessionId: session, type: 'system', subtype: 'informational', isMeta: false, level: 'info' })
  expect(sessionMetadataOf(String(added?.['content']))).toEqual(metadata)
})

test('an update of a session this computer does not hold fails by its name and writes nothing', () => {
  expect(() => updateSession(other, { title: 'Slow query' })).toThrow(other)
  expect(existsSync(join(projects, '-work-app', `${other}.jsonl`))).toBe(false)
})

test('a deleted session leaves no file and no folder in any project, and every other session stays', () => {
  write('-work-app-api', session)
  write('-work-app', other)

  deleteSession(session)
  deleteSession(session)

  for (const folder of ['-work-app', '-work-app-api']) for (const name of [`${session}.jsonl`, session]) expect(existsSync(join(projects, folder, name))).toBe(false)
  expect(existsSync(join(projects, '-work-app', `${other}.jsonl`))).toBe(true)
  expect(existsSync(join(projects, '-work-app', other, 'subagents', 'agent-a1.jsonl'))).toBe(true)
})
