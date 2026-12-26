import type { exportSession, fork, importSession } from './cmod/harness/claude-code.js'
import type { Costed } from './processor.js'
import { costOfCall, waitOfCall } from './work.js'

type InLine =
  | { readonly kind: 'import'; readonly from: Parameters<typeof importSession>[0] }
  | { readonly kind: 'read'; readonly exports: readonly string[]; readonly part: string; readonly options: Readonly<Record<string, unknown>> }

type OnItsOwn =
  | { readonly kind: 'fork'; readonly source: string; readonly options: NonNullable<Parameters<typeof fork>[1]> }
  | { readonly kind: 'export'; readonly native: string; readonly to: Parameters<typeof exportSession>[1] }

export type ExportsAsk = InLine | OnItsOwn | { readonly kind: 'cancel' }

let last: Promise<unknown> = Promise.resolve()

let isBusy = false

// An export holds a whole session, so importing or reading one runs on its own
// thread, one at a time, and the program answers every other session meanwhile.
export function onExportsThread<Answer>(ask: InLine): Promise<Answer> {
  const begins = isBusy ? waitOfCall('in line') : () => undefined
  const cost = costOfCall()
  isBusy = true
  const run = last.then(() => {
    begins()
    return answered<Answer>(ask, cost)
  })
  const settled = run.catch(() => undefined).then(() => {
    if (last === settled) isBusy = false
  })
  last = settled
  return run
}

// A fork and an export read a session piece by piece, so they hold little and
// wait for no other. Each has a thread, which tells its work from every other call's.
export function onOwnThread<Answer>(ask: OnItsOwn, signal?: AbortSignal): Promise<Answer> {
  return answered<Answer>(ask, costOfCall(), signal)
}

function answered<Answer>(ask: InLine | OnItsOwn, cost: ReturnType<typeof costOfCall>, signal?: AbortSignal): Promise<Answer> {
  signal?.throwIfAborted()
  const thread = new Worker(new URL('./exports-worker.ts', import.meta.url).href, { env: { ...process.env } } as WorkerOptions)
  const cancel = () => thread.postMessage({ kind: 'cancel' } satisfies ExportsAsk)
  return new Promise<Answer>((resolve, reject) => {
    thread.onmessage = ({ data: { value, error, cost: used } }: MessageEvent<Costed>) => {
      cost(used)
      if (error === undefined) resolve(value as Answer)
      else reject(signal?.aborted === true ? signal.reason : new Error(error))
    }
    thread.onerror = (event) => reject(new Error(`The thread that reads exports stopped: ${event.message}`))
    signal?.addEventListener('abort', cancel, { once: true })
    thread.postMessage(ask)
  }).finally(() => {
    signal?.removeEventListener('abort', cancel)
    thread.terminate()
  })
}
