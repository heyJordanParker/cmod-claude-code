import type { BundleAsk } from './bundle-thread.js'
import { bundledFiles } from './cmod/bundle.js'
import { costed, type Costed } from './processor.js'

declare const self: { onmessage: (event: MessageEvent<BundleAsk>) => void; postMessage(answered: Costed): void }

self.onmessage = ({ data: { root } }) => void costed(() => bundledFiles(root)).then((answered) => self.postMessage(answered))
