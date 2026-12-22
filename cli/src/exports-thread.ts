import type { importSession } from './cmod/harness/claude-code.js'

export type ExportsAsk =
  | { readonly kind: 'import'; readonly from: Parameters<typeof importSession>[0] }
  | { readonly kind: 'read'; readonly exports: readonly string[]; readonly part: string; readonly options: Readonly<Record<string, unknown>> }

export type ExportsAnswered = { readonly value?: unknown; readonly error?: string }

let last: Promise<unknown> = Promise.resolve()

// An export holds a whole session, so importing or reading one runs on its own
// thread, one at a time, and the program answers every other session meanwhile.
export function onExportsThread<Answer>(ask: ExportsAsk): Promise<Answer> {
  const run = last.then(() => answered<Answer>(ask))
  last = run.catch(() => undefined)
  return run
}

function answered<Answer>(ask: ExportsAsk): Promise<Answer> {
  const thread = new Worker(new URL('./exports-worker.ts', import.meta.url).href, { env: { ...process.env } } as WorkerOptions)
  return new Promise<Answer>((resolve, reject) => {
    thread.onmessage = ({ data: { value, error } }: MessageEvent<ExportsAnswered>) => (error === undefined ? resolve(value as Answer) : reject(new Error(error)))
    thread.onerror = (event) => reject(new Error(`The thread that reads exports stopped: ${event.message}`))
    thread.postMessage(ask)
  }).finally(() => thread.terminate())
}
