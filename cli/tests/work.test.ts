import { expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { appendRotated, countsLine, tally, timed } from '../src/work.ts'

test("the minute line lists each part's calls, time, bytes read, and growth, then starts the next minute empty", async () => {
  countsLine()
  const fork = timed('fork', async () => 'forked')
  const list = timed('list', () => ['one'])

  expect(await fork()).toBe('forked')
  expect(list()).toEqual(['one'])
  tally('followTranscript', { ms: 40, bytes: 3 * 1048576 })
  tally('followTranscript', { ms: 20, bytes: 1048576 })
  tally('readExports index', { ms: 4000, bytes: 154 * 1048576, grown: 540 * 1048576 })

  expect(countsLine().replace(/ \d+ ms/g, ' N ms')).toBe('fork 1× N ms, list 1× N ms, followTranscript 2× N ms 4 MB read, readExports index 1× N ms 154 MB read resident grew up to 540 MB')
  expect(countsLine()).toBe('')
})

test('a timed method keeps its declared arguments, so cmod serve hands a cancellable one its abort signal last', async () => {
  const exportSession = timed('exportSession', (native: string, to: { readonly path: string }, signal?: AbortSignal) => [native, to.path, signal?.aborted])

  expect(exportSession.length).toBe(3)
  expect(exportSession('6e52c0ab', { path: '/tmp/out' }, new AbortController().signal)).toEqual(['6e52c0ab', '/tmp/out', false])
})

test('the log keeps its lines, and moves aside once it holds 5 MB', () => {
  const log = join(mkdtempSync(join(tmpdir(), 'cmod-claude-code-log-')), 'cache', 'serve.log')
  appendRotated(log, 'one\n')
  appendRotated(log, 'two\n')
  expect(readFileSync(log, 'utf8')).toBe('one\ntwo\n')

  writeFileSync(log, 'x'.repeat(5 * 1048576))
  appendRotated(log, 'three\n')
  expect(readFileSync(log, 'utf8')).toBe('three\n')
  expect(readFileSync(`${log}.1`, 'utf8')).toHaveLength(5 * 1048576)
})
