import type { TextFile } from '@cmodjs/core/plugins.js'

export type BundleAsk = { readonly root: string }

export type Bundled = { readonly files: readonly TextFile[] } | { readonly error: string }

// Bundling a release takes the thread it runs on, so it runs on its own, and
// the program answers every other call meanwhile.
export function onBundleThread(ask: BundleAsk): Promise<readonly TextFile[]> {
  const thread = new Worker(new URL('./bundle-worker.ts', import.meta.url).href, { env: { ...process.env } } as WorkerOptions)
  return new Promise<readonly TextFile[]>((resolve, reject) => {
    thread.onmessage = ({ data }: MessageEvent<Bundled>) => ('error' in data ? reject(new Error(data.error)) : resolve(data.files))
    thread.onerror = (event) => reject(new Error(`The thread that bundles a release stopped: ${event.message}`))
    thread.postMessage(ask)
  }).finally(() => thread.terminate())
}
