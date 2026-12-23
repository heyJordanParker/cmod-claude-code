import { afterAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import { emptyConversation } from '@cmodjs/core/session/conversation.js'
import { SessionId } from '@cmodjs/core/ids.js'
import { onExportsThread } from '../src/exports-thread.ts'
import { startReads } from '../src/reads-thread.ts'
import { exported, HELD_MS, home, longestHold, milliseconds, session } from './long-session.ts'

const EXPORT_MS = 2000
const LAST_MESSAGES_MS = 50

const reads = startReads(join(home, 'reads'))
afterAll(() => reads.close())

const first = await reads.changes(session, { after: null })
const places = first.changes.flatMap(({ place }) => (place === null ? [] : [place]))
const handedMessages = 1_000_000
const handed = JSON.stringify({ files: [{ path: `/work/${session}.jsonl`, offset: 0 }], state: emptyConversation(SessionId.parse(session)), session: first.session, messages: Array.from({ length: handedMessages }, (_, index) => `0:${index * 2300}:2300:0`).join('\n') })

const answers: Readonly<Record<string, () => Promise<unknown>>> = {
  'a read of an export of a 61 MB session': () => onExportsThread({ kind: 'read', exports: [exported], part: 'messages', options: { last: 10 } }),
  'a page of changes': () => reads.changes(session, { after: null }),
  'the last 50 messages': () => reads.messages(session, places.slice(-50)),
  'a list of every session': () => reads.sessions(),
  'the hand-over of a million indexed messages': () => reads.changes(session, { after: handed }),
}

for (const [operation, run] of Object.entries(answers))
  test(`other sessions wait at most ${HELD_MS} ms for ${operation}`, async () => {
    const held: number[] = []
    for (let turn = 0; turn < (operation.startsWith('the hand-over') ? 1 : 3); turn += 1) held.push(await longestHold(run))
    console.log(`${operation} holds the program: ${Math.min(...held).toFixed(1)} ms`)
    expect(Math.min(...held)).toBeLessThan(HELD_MS)
  }, 0)

async function usedBy(run: () => Promise<unknown>): Promise<number> {
  const measured: number[] = []
  for (let turn = 0; turn < 3; turn += 1) {
    const before = process.cpuUsage()
    await run()
    measured.push(milliseconds(process.cpuUsage(before)))
  }
  return Math.min(...measured)
}

const limits: Readonly<Record<string, number>> = { 'a read of an export of a 61 MB session': EXPORT_MS, 'the last 50 messages': LAST_MESSAGES_MS }

for (const [operation, limit] of Object.entries(limits))
  test(`${operation} takes at most ${limit} ms`, async () => {
    const used = await usedBy(answers[operation] as () => Promise<unknown>)
    console.log(`${operation}: ${used.toFixed(1)} ms`)
    expect(used).toBeLessThan(limit)
  }, 0)
