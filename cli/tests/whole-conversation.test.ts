import { expect, test } from 'bun:test'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TranscriptRows } from '../src/cmod/harness/transcript-rows.ts'
import { moveSummarized } from '../src/cmod/harness/summarized.ts'

const program = join(import.meta.dir, 'move-program.ts')

const id = (kind: string, count: number) => `${kind}0000000-0000-4000-8000-${String(count).padStart(12, '0')}`

// A context is what one compaction ends: its messages, then the boundary.
const contextOf = (context: number) =>
  [
    ...Array.from({ length: 8 }, (_, message) => ({ type: 'user', uuid: id('a', context * 100 + message), message: { role: 'user', content: `Message ${message} of context ${context}. ${'x'.repeat(400 * (4 - context))}` } })),
    { type: 'system', subtype: 'compact_boundary', uuid: id('b', context), content: 'Conversation compacted' },
  ]
    .map((row) => `${JSON.stringify(row)}\n`)
    .join('')

const messagesIn = (contexts: number) => Array.from({ length: contexts }, (_, context) => Array.from({ length: 8 }, (_, message) => id('a', context * 100 + message))).flat()

async function messagesOf(transcript: string): Promise<string[]> {
  const rows = await TranscriptRows.open(transcript)
  try {
    return (await rows.holding(['"type":"user"'])).map((line) => (JSON.parse(line.toString('utf8')) as { uuid: string }).uuid)
  } finally {
    await rows.close()
  }
}

function newProject(): string {
  const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-whole-'))
  process.env['XDG_DATA_HOME'] = join(home, 'share')
  const project = join(home, 'projects', '-work-app')
  mkdirSync(project, { recursive: true })
  return project
}

test('two programs that move the same conversations at once keep every message', async () => {
  const project = newProject()
  const transcripts = Array.from({ length: 40 }, (_, each) => join(project, `${id('c', each)}.jsonl`))
  for (const transcript of transcripts) writeFileSync(transcript, contextOf(0))

  for (const context of [1, 2]) {
    for (const transcript of transcripts) appendFileSync(transcript, contextOf(context))
    const programs = ['one', 'other'].map((name) => Bun.spawn(['bun', program, ...transcripts], { env: { ...process.env, XDG_DATA_HOME: join(project, name) }, stderr: 'pipe' }))
    const failures = await Promise.all(programs.map(async (each) => ((await each.exited) === 0 ? '' : new Response(each.stderr).text())))
    expect(failures).toEqual(['', ''])
  }

  const cut = []
  for (const transcript of transcripts) if (JSON.stringify(await messagesOf(transcript)) !== JSON.stringify(messagesIn(3))) cut.push(transcript.slice(-10))
  expect(cut).toEqual([])
}, 30_000)

test('a conversation with one bad archive reads every other part of it', async () => {
  const project = newProject()
  const session = id('d', 1)
  const transcript = join(project, `${session}.jsonl`)
  for (const context of [0, 1, 2]) {
    appendFileSync(transcript, contextOf(context))
    await moveSummarized(session, transcript, () => false)
  }
  appendFileSync(transcript, contextOf(3).split('\n')[0] + '\n')
  const archives = join(project, session, 'summarized')
  expect(await messagesOf(transcript)).toEqual([...messagesIn(3), id('a', 300)])

  writeFileSync(join(archives, '2.jsonl'), readFileSync(join(archives, '3.jsonl')))

  expect(await messagesOf(transcript)).toEqual([...messagesIn(1), ...messagesIn(3).slice(16), id('a', 300)])
})
