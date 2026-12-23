import { messageOf } from '@cmodjs/core/utils/text.js'
import { changes, forgetDeleted, messages, sessions } from './reads.js'
import type { ReadsAnswered, ReadsAsk } from './reads-thread.js'

declare const self: { onmessage: (event: MessageEvent<ReadsAsk>) => void; postMessage(answered: ReadsAnswered): void }

const answerOf = (ask: ReadsAsk): unknown => {
  if (ask.kind === 'sessions') return sessions()
  if (ask.kind === 'changes') return changes(ask.native, { after: ask.after }, ask.folder)
  if (ask.kind === 'messages') return messages(ask.native, ask.places)
  return forgetDeleted(ask.folder, ask.natives)
}

self.onmessage = ({ data: ask }) => {
  try {
    self.postMessage({ id: ask.id, value: answerOf(ask) })
  } catch (error) {
    self.postMessage({ id: ask.id, error: messageOf(error) })
  }
}
