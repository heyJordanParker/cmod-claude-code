import { messageOf } from '@cmodjs/core/utils/text.js'
import type { BundleAsk, Bundled } from './bundle-thread.js'
import { bundledFiles } from './cmod/bundle.js'

declare const self: { onmessage: (event: MessageEvent<BundleAsk>) => void; postMessage(bundled: Bundled): void }

self.onmessage = ({ data: { root } }) => {
  bundledFiles(root).then(
    (files) => self.postMessage({ files }),
    (error: unknown) => self.postMessage({ error: messageOf(error) }),
  )
}
