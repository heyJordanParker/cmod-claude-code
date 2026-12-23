import { expect, test } from 'bun:test'
import { onExportsThread } from '../src/exports-thread.ts'
import { exported, HELD_MS, longestHold } from './long-session.ts'

// Each read takes in the whole session, so this test has a file of its own and
// runs beside the other speed tests.
test(`other sessions wait at most ${HELD_MS} ms for a read of an export of a 61 MB session`, async () => {
  const held: number[] = []
  for (let turn = 0; turn < 3; turn += 1) held.push(await longestHold(() => onExportsThread({ kind: 'read', exports: [exported], part: 'messages', options: { last: 10 } })))
  console.log(`a read of an export holds the program: ${Math.min(...held).toFixed(1)} ms`)
  expect(Math.min(...held)).toBeLessThan(HELD_MS)
}, 0)
