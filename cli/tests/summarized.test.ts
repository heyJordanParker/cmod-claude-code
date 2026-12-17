import { expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { moveSummarized } from '../src/cmod/harness/summarized.ts'

test('a fork whose transcript starts at its compaction keeps its transcript file', async () => {
  const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-fork-'))
  process.env['XDG_DATA_HOME'] = join(home, 'share')
  const session = 'f0000000-0000-4000-8000-000000000000'
  const folder = join(home, 'projects', '-Users-person-project')
  mkdirSync(folder, { recursive: true })
  const transcript = join(folder, `${session}.jsonl`)
  const rows = [
    { type: 'system', subtype: 'compact_boundary', uuid: 'b0000000-0000-4000-8000-000000000001', parentUuid: null, sessionId: session, content: 'Conversation compacted' },
    { type: 'user', uuid: 'u0000000-0000-4000-8000-000000000002', parentUuid: 'b0000000-0000-4000-8000-000000000001', sessionId: session, isCompactSummary: true, message: { role: 'user', content: 'The summary.' } },
    { type: 'assistant', uuid: 'a0000000-0000-4000-8000-000000000003', parentUuid: 'u0000000-0000-4000-8000-000000000002', sessionId: session, message: { role: 'assistant', content: 'Picked up.' } },
  ]
  writeFileSync(transcript, rows.map((row) => `${JSON.stringify(row)}\n`).join(''))
  const before = statSync(transcript).ino

  await moveSummarized(session, transcript, () => false)

  expect(statSync(transcript).ino).toBe(before)
  expect(existsSync(join(folder, session, 'summarized.json'))).toBe(false)
})
