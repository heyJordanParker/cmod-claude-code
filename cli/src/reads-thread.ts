import { join } from 'node:path'
import { dataFolder, storeFolder } from '@cmodjs/core/records.js'
import type { ConversationState } from '@cmodjs/core/session/conversation.js'
import type { Unplaced } from '@cmodjs/core/session/context/turn/message/message.js'
import type { Costed } from './processor.js'
import type { ChangePage, HeldSession } from './reads.js'
import type { SessionChanges } from './session-files.js'
import { costOfCall, waitOfCall } from './work.js'

// `sharesLook` says the ask waited here while the thread looked in every folder,
// so what the thread saw there is news enough for it.
export type ReadsAsk = { readonly folder: string; readonly sharesLook: boolean } & (
  | { readonly kind: 'sessions' }
  | { readonly kind: 'changes'; readonly native: string; readonly after: string | null }
  | { readonly kind: 'messages'; readonly native: string; readonly places: readonly string[] }
  | { readonly kind: 'state'; readonly native: string }
  | { readonly kind: 'update'; readonly native: string; readonly changes: SessionChanges }
  | { readonly kind: 'delete'; readonly native: string }
  | { readonly kind: 'forget'; readonly natives?: readonly string[] }
)

export type ReadsAnswered = Costed

export type Reads = {
  sessions(signal?: AbortSignal): Promise<HeldSession[]>
  changes(native: string, options: { readonly after: string | null }, signal?: AbortSignal): Promise<ChangePage>
  messages(native: string, places: readonly string[], signal?: AbortSignal): Promise<(Unplaced | null)[]>
  state(native: string, signal?: AbortSignal): Promise<ConversationState | null>
  update(native: string, changes: SessionChanges): Promise<null>
  delete(native: string): Promise<null>
  forgetDeleted(natives?: readonly string[]): Promise<void>
  close(): void
}

type Unnumbered<Ask> = Ask extends unknown ? Omit<Ask, 'folder' | 'sharesLook'> : never

type Asked = { ask: ReadsAsk; begins(): void; readonly cost: ReturnType<typeof costOfCall>; resolve(value: unknown): void; reject(error: unknown): void }

type Thread = { on<Answer>(ask: Unnumbered<ReadsAsk>, signal?: AbortSignal): Promise<Answer>; close(): void }

// The thread holds one call at a time, and the others wait here, where a call
// its caller cancelled is dropped before it starts.
function startThread(folder: string): Thread {
  const queue: Asked[] = []
  let running: Asked | undefined
  let worker: Worker | undefined
  const next = () => {
    if (running !== undefined) return
    running = queue.shift()
    if (running === undefined) return
    running.begins()
    if (!running.ask.sharesLook) for (const waiting of queue) waiting.ask = { ...waiting.ask, sharesLook: true }
    worker ??= started()
    worker.postMessage(running.ask)
  }
  const settle = (answer: (ask: Asked) => void) => {
    const settled = running
    running = undefined
    if (settled !== undefined) answer(settled)
    next()
  }
  const started = (): Worker => {
    const starting = new Worker(new URL('./reads-worker.ts', import.meta.url).href, { env: { ...process.env } } as WorkerOptions)
    starting.onmessage = ({ data: { value, error, cost: used } }: MessageEvent<ReadsAnswered>) =>
      settle(({ cost, resolve, reject }) => {
        cost(used)
        if (error === undefined) resolve(value)
        else reject(new Error(error))
      })
    starting.onerror = (event) => {
      worker = undefined
      starting.terminate()
      settle(({ reject }) => reject(new Error(`The thread that reads transcripts stopped: ${event.message}`)))
    }
    return starting
  }
  return {
    on: <Answer>(ask: Unnumbered<ReadsAsk>, signal?: AbortSignal) =>
      new Promise<Answer>((resolve, reject) => {
        signal?.throwIfAborted()
        const waiting: Asked = { ask: { ...ask, folder, sharesLook: false }, begins: running === undefined ? () => undefined : waitOfCall('in line'), cost: costOfCall(), resolve: resolve as (value: unknown) => void, reject }
        signal?.addEventListener('abort', () => {
          const at = queue.indexOf(waiting)
          if (at < 0) return
          queue.splice(at, 1)
          reject(signal.reason)
        }, { once: true })
        queue.push(waiting)
        next()
      }),
    close: () => worker?.terminate(),
  }
}

// What looks at every session has a thread of its own, so a read of one session
// never waits for it.
export function startReads(folder = join(process.env['CMOD_DATA'] ?? dataFolder(storeFolder(process.env), 'cmod-claude-code'), 'reads')): Reads {
  const one = startThread(folder)
  const every = startThread(folder)
  return {
    sessions: (signal) => every.on({ kind: 'sessions' }, signal),
    changes: (native, { after }, signal) => one.on({ kind: 'changes', native, after }, signal),
    messages: (native, places, signal) => one.on({ kind: 'messages', native, places }, signal),
    state: (native, signal) => one.on({ kind: 'state', native }, signal),
    update: (native, changes) => one.on({ kind: 'update', native, changes }),
    delete: (native) => one.on({ kind: 'delete', native }),
    forgetDeleted: (natives) => every.on({ kind: 'forget', ...(natives === undefined ? {} : { natives }) }),
    close: () => {
      one.close()
      every.close()
    },
  }
}
