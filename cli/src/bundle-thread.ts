import type { TextFile } from '@cmodjs/core/plugins.js'
import type { Costed } from './processor.js'
import { costOfCall } from './work.js'

export type BundleAsk = { readonly root: string }

// Bundling a release takes the thread it runs on, so it runs on its own, and
// the program answers every other call meanwhile.
export function onBundleThread(ask: BundleAsk): Promise<readonly TextFile[]> {
  const cost = costOfCall()
  const thread = new Worker(new URL('./bundle-worker.ts', import.meta.url).href, { env: { ...process.env } } as WorkerOptions)
  return new Promise<readonly TextFile[]>((resolve, reject) => {
    thread.onmessage = ({ data: { value, error, cost: used } }: MessageEvent<Costed>) => {
      cost(used)
      if (error === undefined) resolve(value as readonly TextFile[])
      else reject(new Error(error))
    }
    thread.onerror = (event) => reject(new Error(`The thread that bundles a release stopped: ${event.message}`))
    thread.postMessage(ask)
  }).finally(() => thread.terminate())
}
