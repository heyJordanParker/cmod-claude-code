import { SHARE_ENV } from 'node:worker_threads'
import type { Catalog, CatalogAsk, CatalogAnswered, Watched } from './catalog.js'

export type CatalogThread = Pick<Worker, 'postMessage' | 'terminate'> & { onmessage: ((event: MessageEvent<CatalogAnswered>) => void) | null; onerror: ((event: ErrorEvent) => void) | null; addEventListener(type: 'open', listener: () => void): void }

export type CatalogReader = {
  person(profile?: string): Promise<Catalog>
  project(folder: string, profile?: string): Promise<Catalog>
  watched(folders: readonly string[]): Promise<Watched>
  close(): void
}

type Waiting = { readonly ask: CatalogAsk; readonly key: string; resolve(value: unknown): void; reject(error: Error): void }

const startThread = (): CatalogThread => new Worker(new URL('./catalog-worker.ts', import.meta.url).href, { env: SHARE_ENV })

const onProfile = (profile: string | undefined) => (profile === undefined ? {} : { profile })

export function catalogReader(report: (error: unknown) => void, { start = startThread, deadlineMs = 5000 }: { readonly start?: () => CatalogThread; readonly deadlineMs?: number } = {}): CatalogReader {
  const queue: Waiting[] = []
  const held = new Set<string>()
  let thread: CatalogThread | undefined
  let isOpen: Promise<void> = Promise.resolve()
  let isReading = false

  const next = () => {
    if (isReading) return
    const waiting = queue.shift()
    if (waiting === undefined) return
    const refuse = () => waiting.reject(new Error(`${waiting.key} did not open within ${deadlineMs / 1000} s, so the catalog leaves it out until it does. macOS may be asking whether cmod may open it.`))
    if (held.has(waiting.key)) {
      refuse()
      next()
      return
    }
    if (thread === undefined) {
      const started = (thread = start())
      isOpen = new Promise((resolve) => started.addEventListener('open', resolve))
    }
    const reading = thread
    isReading = true
    let deadline: ReturnType<typeof setTimeout> | undefined
    let isDone = false
    const done = () => {
      isDone = true
      clearTimeout(deadline)
      isReading = false
      next()
    }
    const giveUp = () => {
      held.add(waiting.key)
      thread = undefined
      refuse()
      done()
    }
    // A full Mac starts a thread late, and only a file that does not open holds one.
    void isOpen.then(() => {
      if (!isDone) deadline = setTimeout(giveUp, deadlineMs)
    })
    reading.onmessage = ({ data: { value, error, reports } }) => {
      if (thread !== reading) {
        held.delete(waiting.key)
        reading.terminate()
        return
      }
      for (const message of reports) report(new Error(message))
      if (error === undefined) waiting.resolve(value)
      else waiting.reject(new Error(error))
      done()
    }
    reading.onerror = (event) => {
      if (thread !== reading) return
      thread = undefined
      waiting.reject(new Error(`The catalog reader stopped: ${event.message}`))
      done()
    }
    reading.postMessage(waiting.ask)
  }
  const read = <Answer>(ask: CatalogAsk, key: string) =>
    new Promise<Answer>((resolve, reject) => {
      queue.push({ ask, key, resolve: resolve as (value: unknown) => void, reject })
      next()
    })
  return {
    person: (profile) => read<Catalog>({ kind: 'person', ...onProfile(profile) }, profile ?? "Claude Code's settings folder"),
    project: (folder, profile) => read<Catalog>({ kind: 'project', folder, ...onProfile(profile) }, folder),
    async watched(folders) {
      const projects = new Map<string, Catalog>()
      for (const folder of new Set(folders)) {
        try {
          const root = await read<string>({ kind: 'root', folder }, folder)
          if (!projects.has(root)) projects.set(root, await read<Catalog>({ kind: 'project', folder: root }, root))
        } catch (error) {
          report(error)
        }
      }
      return projects
    },
    close() {
      thread?.terminate()
      thread = undefined
    },
  }
}
