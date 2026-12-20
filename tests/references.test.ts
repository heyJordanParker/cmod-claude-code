import { expect, test } from 'bun:test'
import { Reply } from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'
import { timeLabel } from '../src/replies/references.js'

process.env.TZ = 'Europe/Sofia'

test("a time names its day by today, yesterday, tomorrow, or its date, in the reader's zone", () => {
  const now = new Date('2026-12-20T03:50:00Z')

  expect(timeLabel('2026-12-20T02:45Z', now)).toBe('today 04:45')
  expect(timeLabel('2026-12-19T19:47:05Z', now)).toBe('yesterday 21:47')
  expect(timeLabel('2026-12-21T08:00Z', now)).toBe('tomorrow 10:00')
  expect(timeLabel('2026-12-16T08:00Z', now)).toBe('Wed 16 Dec 10:00')
  expect(timeLabel('2025-03-14T09:05Z', now)).toBe('Fri 14 Mar 2025 11:05')
})

test('a reply draws a time in the Board form as a chip in the reader\'s zone', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: 'Shipped #time:2025-03-14T09:05Z.' } as never)).toEqual(['', 'Shipped  Fri 14 Mar 2025 11:05 .'])
})
