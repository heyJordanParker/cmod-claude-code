import { afterAll } from 'bun:test'
import { closeSync, mkdirSync, mkdtempSync, openSync, rmSync, writeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NativeId } from '@cmodjs/core/ids.js'
import { exportSession } from '../src/cmod/harness/claude-code.ts'

// The session of 61 MB the speed tests work on, in a home of its own.
export const HELD_MS = 50

export const session = NativeId.parse('e0000000-0000-4000-8000-000000000000')
const uuid = (index: number) => `a0000000-0000-4000-8000-${String(index).padStart(12, '0')}`
const row = (index: number, parent: number | null, content: string, extra: object = {}) => ({ type: index % 2 === 0 ? 'user' : 'assistant', uuid: uuid(index), parentUuid: parent === null ? null : uuid(parent), sessionId: session, cwd: '/work/app', timestamp: '2026-12-22T02:00:00.000Z', message: { role: 'user', content }, ...extra })

export const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-speed-'))
afterAll(() => rmSync(home, { recursive: true, force: true }), 60_000)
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

export const exported = join(home, 'session.export')
await exportSession(session, { path: exported })
export const { cursor } = await exportSession(session, { path: join(home, 'first.export') })

export const milliseconds = (used: NodeJS.CpuUsage) => (used.user + used.system) / 1000

// The longest time the program's own thread worked without a pause.
export async function longestHold(run: () => Promise<unknown>): Promise<number> {
  let longest = 0
  let last = milliseconds(process.threadCpuUsage())
  const beat = () => {
    const now = milliseconds(process.threadCpuUsage())
    longest = Math.max(longest, now - last)
    last = now
  }
  const beats = setInterval(beat, 1)
  await run()
  clearInterval(beats)
  beat()
  return longest
}
