import { join } from 'node:path'
import { dataFolder, storeFolder } from '@cmodjs/core/records.js'
import type { Unplaced } from '@cmodjs/core/session/context/turn/message/message.js'
import type { ChangePage, HeldSession } from './reads.js'

export type ReadsAsk = { readonly id: number; readonly folder: string } & (
  | { readonly kind: 'sessions' }
  | { readonly kind: 'changes'; readonly native: string; readonly after: string | null }
  | { readonly kind: 'messages'; readonly native: string; readonly places: readonly string[] }
  | { readonly kind: 'forget'; readonly natives?: readonly string[] }
)

export type ReadsAnswered = { readonly id: number; readonly value?: unknown; readonly error?: string }

export type Reads = {
  sessions(): Promise<HeldSession[]>
  changes(native: string, options: { readonly after: string | null }): Promise<ChangePage>
  messages(native: string, places: readonly string[]): Promise<(Unplaced | null)[]>
  forgetDeleted(natives?: readonly string[]): Promise<void>
  close(): void
}

type Asked = { resolve(value: unknown): void; reject(error: Error): void }

type Unnumbered<Ask> = Ask extends unknown ? Omit<Ask, 'id' | 'folder'> : never

export function startReads(folder = join(process.env['CMOD_DATA'] ?? dataFolder(storeFolder(process.env), 'cmod-claude-code'), 'reads')): Reads {
  const waiting = new Map<number, Asked>()
  let thread: Worker | undefined
  let asked = 0
  const started = (): Worker => {
    const starting = new Worker(new URL('./reads-worker.ts', import.meta.url).href, { env: { ...process.env } } as WorkerOptions)
    starting.onmessage = ({ data: { id, value, error } }: MessageEvent<ReadsAnswered>) => {
      const ask = waiting.get(id)
      waiting.delete(id)
      if (error === undefined) ask?.resolve(value)
      else ask?.reject(new Error(error))
    }
    starting.onerror = (event) => {
      thread = undefined
      starting.terminate()
      const stopped = [...waiting.values()]
      waiting.clear()
      for (const { reject } of stopped) reject(new Error(`The thread that reads transcripts stopped: ${event.message}`))
    }
    return starting
  }
  const on = <Answer>(ask: Unnumbered<ReadsAsk>) =>
    new Promise<Answer>((resolve, reject) => {
      asked += 1
      waiting.set(asked, { resolve: resolve as (value: unknown) => void, reject })
      thread ??= started()
      thread.postMessage({ ...ask, id: asked, folder })
    })
  return {
    sessions: () => on({ kind: 'sessions' }),
    changes: (native, { after }) => on({ kind: 'changes', native, after }),
    messages: (native, places) => on({ kind: 'messages', native, places }),
    forgetDeleted: (natives) => on({ kind: 'forget', ...(natives === undefined ? {} : { natives }) }),
    close: () => thread?.terminate(),
  }
}
