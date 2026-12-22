import { messageOf } from '@cmodjs/core/utils/text.js'
import { importSession, readExports } from './cmod/harness/claude-code.js'
import type { ExportsAnswered, ExportsAsk } from './exports-thread.js'

declare const self: { onmessage: (event: MessageEvent<ExportsAsk>) => void; postMessage(answered: ExportsAnswered): void }

self.onmessage = ({ data: ask }) => {
  try {
    self.postMessage({ value: ask.kind === 'import' ? importSession(ask.from) : readExports(ask.exports, ask.part, ask.options) })
  } catch (error) {
    self.postMessage({ error: messageOf(error) })
  }
}
