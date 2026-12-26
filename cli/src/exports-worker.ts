import { NativeId } from '@cmodjs/core/ids.js'
import { exportSession, fork, importSession, readExports } from './cmod/harness/claude-code.js'
import type { ExportsAsk } from './exports-thread.js'
import { costed, type Costed } from './processor.js'

declare const self: { onmessage: (event: MessageEvent<ExportsAsk>) => void; postMessage(answered: Costed): void }

const cancelled = new AbortController()

const answerOf = (ask: Exclude<ExportsAsk, { kind: 'cancel' }>): unknown => {
  if (ask.kind === 'import') return importSession(ask.from)
  if (ask.kind === 'read') return readExports(ask.exports, ask.part, ask.options)
  if (ask.kind === 'fork') return fork(NativeId.parse(ask.source), ask.options)
  return exportSession(NativeId.parse(ask.native), ask.to, undefined, cancelled.signal)
}

self.onmessage = ({ data: ask }) => {
  if (ask.kind === 'cancel') cancelled.abort()
  else void costed(() => answerOf(ask)).then((answered) => self.postMessage(answered))
}
