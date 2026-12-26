import { lookAgain } from './cmod/history.js'
import { costed } from './processor.js'
import { changes, forgetDeleted, messages, sessions, state } from './reads.js'
import { deleteSession, updateSession } from './session-files.js'
import { takes, type ReadsAnswered, type ReadsAsk, type ReadsHandedOver } from './reads-thread.js'

declare const self: { onmessage: (event: MessageEvent<ReadsHandedOver>) => void; postMessage(answered: ReadsAnswered): void }

const answerOf = (ask: ReadsAsk, folder: string): unknown => {
  if (ask.kind === 'sessions') return sessions()
  if (ask.kind === 'changes') return changes(ask.native, { after: ask.after }, folder)
  if (ask.kind === 'messages') return messages(ask.native, ask.places)
  if (ask.kind === 'state') return state(ask.native, folder)
  if (ask.kind === 'update') return updateSession(ask.native, ask.changes)
  if (ask.kind === 'delete') return deleteSession(ask.native)
  return forgetDeleted(folder, ask.natives)
}

// Whoever waits asked before the thread looks in the folders, so one look is
// news enough for all of them.
self.onmessage = async ({ data: { folder, asks, taken } }) => {
  lookAgain()
  for (const [at, ask] of asks.entries()) if (takes(taken, at)) self.postMessage(await costed(() => answerOf(ask, folder)))
}
