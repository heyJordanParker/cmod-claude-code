import { join } from 'node:path'
import { dataFolder, storeFolder } from '@cmodjs/core/records.js'
import type { ConversationState } from '@cmodjs/core/session/conversation.js'
import type { Unplaced } from '@cmodjs/core/session/context/turn/message/message.js'
import type { Costed } from './processor.js'
import type { ChangePage, HeldSession } from './reads.js'
import type { SessionChanges } from './session-files.js'
import { costOfCall, waitOfCall } from './work.js'

export type ReadsAsk =
  | { readonly kind: 'sessions' }
  | { readonly kind: 'changes'; readonly native: string; readonly after: string | null }
  | { readonly kind: 'messages'; readonly native: string; readonly places: readonly string[] }
  | { readonly kind: 'state'; readonly native: string }
  | { readonly kind: 'update'; readonly native: string; readonly changes: SessionChanges }
  | { readonly kind: 'delete'; readonly native: string }
  | { readonly kind: 'forget'; readonly natives?: readonly string[] }

// Every ask that waited, handed to the thread at once. `taken` holds one place
// for each, which the thread fills as it starts the ask, or its caller as it
// cancels it, whoever is first.
export type ReadsHandedOver = { readonly folder: string; readonly asks: readonly ReadsAsk[]; readonly taken: Int32Array }

export function takes(taken: Int32Array, at: number): boolean {
  return Atomics.compareExchange(taken, at, 0, 1) === 0
}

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

type Asked = { readonly ask: ReadsAsk; begins(): void; readonly cost: ReturnType<typeof costOfCall>; resolve(value: unknown): void; reject(error: unknown): void; cancels(): boolean }

type Thread = { on<Answer>(ask: ReadsAsk, signal?: AbortSignal): Promise<Answer>; close(): void }

// Each hand-over waits for a processor, so the thread gets everything that
// waits at once, and answers it in order. A call its caller cancelled is
// dropped before it starts.
function startThread(folder: string): Thread {
  const queue: Asked[] = []
  let handedOver: Asked[] = []
  let worker: Worker | undefined
  const next = () => {
    if (handedOver.length === 0) {
      if (queue.length === 0) return
      handedOver = queue.splice(0)
      const taken = new Int32Array(new SharedArrayBuffer(handedOver.length * Int32Array.BYTES_PER_ELEMENT))
      for (const [at, asked] of handedOver.entries()) asked.cancels = () => takes(taken, at)
      worker ??= started()
      worker.postMessage({ folder, asks: handedOver.map(({ ask }) => ask), taken } satisfies ReadsHandedOver)
    }
    handedOver[0]?.begins()
  }
  const settle = (answer: (asked: Asked) => void) => {
    const settled = handedOver.shift()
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
      settle(({ reject }) => {
        reject(new Error(`The thread that reads transcripts stopped: ${event.message}`))
        queue.unshift(...handedOver.splice(0))
      })
    }
    return starting
  }
  return {
    on: <Answer>(ask: ReadsAsk, signal?: AbortSignal) =>
      new Promise<Answer>((resolve, reject) => {
        signal?.throwIfAborted()
        const waited = queue.length + handedOver.length === 0 ? () => undefined : waitOfCall('in line')
        let hasBegun = false
        const asked: Asked = {
          ask,
          begins: () => {
            if (!hasBegun) waited()
            hasBegun = true
          },
          cost: costOfCall(),
          resolve: resolve as (value: unknown) => void,
          reject,
          cancels: () => true,
        }
        signal?.addEventListener('abort', () => {
          const line = [queue, handedOver].find((each) => each.includes(asked))
          if (line === undefined || !asked.cancels()) return
          line.splice(line.indexOf(asked), 1)
          reject(signal.reason)
          next()
        }, { once: true })
        queue.push(asked)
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
