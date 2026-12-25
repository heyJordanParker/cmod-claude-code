import { expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { NativeId } from '@cmodjs/core/ids.js'
import { exportSession, readExports, type Roots } from '../src/cmod/harness/claude-code.ts'
import { moveSummarized } from '../src/cmod/harness/summarized.ts'

const session = 'e0000000-0000-4000-8000-000000000000'

const row = (type: string, uuid: string, parentUuid: string | null, content: string, extra: Record<string, unknown> = {}) => ({ type, uuid, parentUuid, sessionId: session, cwd: '/work/app', timestamp: '2026-12-22T02:00:00.000Z', message: { role: type, content }, ...extra })

async function compactedSession(): Promise<{ readonly roots: Roots; readonly folder: string }> {
  const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-export-'))
  process.env['XDG_DATA_HOME'] = join(home, 'share')
  const roots: Roots = { home, claude: join(home, 'claude'), claudeTmp: join(home, 'tmp'), checkout: '/work/app', cmod: join(home, 'share', 'cmod') }
  const project = join(roots.claude, 'projects', '-work-app')
  const folder = join(project, session)
  mkdirSync(join(folder, 'subagents'), { recursive: true })
  mkdirSync(join(folder, 'tool-results'), { recursive: true })
  const transcript = join(project, `${session}.jsonl`)
  const rows = [
    row('user', 'u0000000-0000-4000-8000-000000000001', null, 'Plan the release before the compaction.'),
    row('assistant', 'a0000000-0000-4000-8000-000000000002', 'u0000000-0000-4000-8000-000000000001', 'The plan is ready.'),
    { ...row('system', 'b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002', 'Conversation compacted'), subtype: 'compact_boundary' },
    row('user', 'u0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000003', 'The summary.', { isCompactSummary: true }),
    row('assistant', 'a0000000-0000-4000-8000-000000000005', 'u0000000-0000-4000-8000-000000000004', 'Picked up after the compaction.'),
  ]
  writeFileSync(transcript, rows.map((each) => `${JSON.stringify(each)}\n`).join(''))
  await moveSummarized(session, transcript, () => false)
  writeFileSync(join(folder, 'tool-results', 'result.txt'), 'a tool result')
  writeFileSync(join(folder, 'subagents', 'agent-a.jsonl'), `${JSON.stringify(row('user', 's0000000-0000-4000-8000-000000000006', null, 'A built-in subagent.'))}\n`)
  return { roots, folder }
}

const namesIn = (path: string) => [...readFileSync(path, 'utf8').matchAll(/\{"name":"(claude\/[^"]+)"/g)].map((found) => found[1] as string)

test("a session's default export leaves its built-in subagents out and keeps what reads it whole, and isAll takes every file", async () => {
  const { roots } = await compactedSession()
  const exported = join(roots.home, 'default.export')
  const all = join(roots.home, 'all.export')

  await exportSession(NativeId.parse(session), { path: exported }, roots)
  await exportSession(NativeId.parse(session), { path: all, isAll: true }, roots)

  const owned = (path: string) => namesIn(path).filter((name) => name.includes(`/${session}/`)).map((name) => name.split(`/${session}/`)[1]).toSorted()
  expect(owned(exported)).toEqual(['summarized.json', 'summarized/1.jsonl', 'tool-results/result.txt'])
  expect(owned(all)).toEqual(['subagents/agent-a.jsonl', 'summarized.json', 'summarized/1.jsonl', 'tool-results/result.txt'])
  expect(JSON.stringify(readExports([exported], 'messages', {}))).toContain('Plan the release before the compaction.')
})

test('an export of a session that went on in another folder holds the file Claude Code writes to', async () => {
  const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-export-'))
  process.env['XDG_DATA_HOME'] = join(home, 'share')
  const roots: Roots = { home, claude: join(home, 'claude'), claudeTmp: join(home, 'tmp'), checkout: '/work/app', cmod: join(home, 'share', 'cmod') }
  const write = (folder: string, text: string, at: number) => {
    const file = join(roots.claude, 'projects', folder, `${session}.jsonl`)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, `${JSON.stringify(row('user', 'u0000000-0000-4000-8000-000000000001', null, text))}\n`)
    utimesSync(file, at, at)
  }
  // The file system lists the two folders in one order, so each of them holds
  // the newest file once.
  for (const [older, newer] of [['-work-one', '-work-two'], ['-work-two', '-work-one']] as const) {
    write(older, 'The old question.', 1000)
    write(newer, 'The new question.', 2000)
    const exported = join(home, `${newer}.export`)

    await exportSession(NativeId.parse(session), { path: exported }, roots)

    expect(namesIn(exported).filter((name) => name.endsWith(`${session}.jsonl`))).toEqual([`claude/projects/${newer}/${session}.jsonl`])
  }
})
