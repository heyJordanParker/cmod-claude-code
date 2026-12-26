import { AsyncLocalStorage } from 'node:async_hooks'
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { dirname } from 'node:path'
import { heldSince, milliseconds, type Cost } from './processor.js'

type Waits = Map<string, number>

type Count = { calls: number; ms: number; bytes: number; readonly waits: Waits }

type Call = { ms: number; readonly waits: Waits }

const counts = new Map<string, Count>()

const calls = new AsyncLocalStorage<Call>()

function add(waits: Waits, name: string, ms: number): void {
  waits.set(name, (waits.get(name) ?? 0) + ms)
}

export function tally(part: string, { ms = 0, bytes = 0, waits = new Map() }: { readonly ms?: number; readonly bytes?: number; readonly waits?: ReadonlyMap<string, number> } = {}): void {
  const known = counts.get(part) ?? { calls: 0, ms: 0, bytes: 0, waits: new Map() }
  for (const [name, waited] of waits) add(known.waits, name, waited)
  counts.set(part, { calls: known.calls + 1, ms: known.ms + ms, bytes: known.bytes + bytes, waits: known.waits })
}

/** Counts each call of `run` as `part`, with the work done for it alone and its waits by name. */
export function timed<Args extends readonly unknown[], Result>(part: string, run: (...args: Args) => Result): (...args: Args) => Result {
  const wrapped = (...args: Args): Result => {
    const call: Call = { ms: 0, waits: new Map() }
    const done = () => tally(part, call)
    const result = calls.run(call, () => run(...args))
    if (result instanceof Promise) return result.finally(done) as Result
    done()
    return result
  }
  return Object.defineProperty(wrapped, 'length', { value: run.length })
}

/** Counts processor time for the call that asked for it, also when it is told after other calls ran. */
export function workOfCall(): (ms: number) => void {
  const call = calls.getStore()
  return (ms) => {
    if (call !== undefined) call.ms += ms
  }
}

/** Counts the time from now until it is told as a wait of the call that asked, under this name. */
export function waitOfCall(name: string): () => void {
  const call = calls.getStore()
  const started = performance.now()
  return () => {
    if (call !== undefined) add(call.waits, name, performance.now() - started)
  }
}

/** Counts what a thread answered that one ask cost it. */
export function costOfCall(): (cost: Cost) => void {
  const call = calls.getStore()
  return ({ work, held }) => {
    if (call === undefined) return
    call.ms += work
    add(call.waits, 'held', held)
  }
}

const waitsText = (waits: ReadonlyMap<string, number>) => {
  const told = [...waits].filter(([, ms]) => ms >= 0.5).map(([name, ms]) => `${Math.round(ms)} ms ${name}`)
  return told.length === 0 ? '' : ` (${told.join(', ')})`
}

const megabytes = (bytes: number) => `${Math.round(bytes / 1048576)} MB`

export function countsLine(): string {
  const line = [...counts].map(([part, { calls, ms, bytes, waits }]) => `${part} ${calls}× ${Math.round(ms)} ms${waitsText(waits)}${bytes === 0 ? '' : ` ${megabytes(bytes)} read`}`).join(', ')
  counts.clear()
  return line
}

type Hold = Cost

/** Looks every so often, and keeps the longest hold of this thread: its work, and the time a file held it. The queue for a processor is in neither. */
export function holdMeter(everyMs: number): { longest(): Hold } {
  let expected = performance.now() + everyMs
  let used = process.threadCpuUsage()
  let held = heldSince()
  let longest: Hold = { work: 0, held: 0 }
  setInterval(() => {
    const now = performance.now()
    const late = Math.max(0, now - expected)
    const work = Math.min(late, milliseconds(process.threadCpuUsage(used)))
    const hold = { work, held: Math.min(late - work, Math.max(0, held() - everyMs)) }
    if (hold.work + hold.held > longest.work + longest.held) longest = hold
    expected = now + everyMs
    used = process.threadCpuUsage()
    held = heldSince()
  }, everyMs).unref()
  return {
    longest() {
      const found = longest
      longest = { work: 0, held: 0 }
      return found
    },
  }
}

/** The work of this thread and of the whole program since the last ask. */
export function workMeter(): () => string {
  let thread = process.threadCpuUsage()
  let whole = process.cpuUsage()
  return () => {
    const line = `main thread ${Math.round(milliseconds(process.threadCpuUsage(thread)))} ms, whole program ${Math.round(milliseconds(process.cpuUsage(whole)))} ms`
    thread = process.threadCpuUsage()
    whole = process.cpuUsage()
    return line
  }
}

export function processLine({ work, held }: Hold): string {
  const { rss, heapUsed, external } = process.memoryUsage()
  return `held ${megabytes(rss)} resident, ${megabytes(heapUsed)} heap, ${megabytes(external)} external, longest hold ${Math.round(work)} ms${waitsText(new Map([['held', held]]))}`
}

const rotateAtBytes = 5 * 1048576

export function appendRotated(path: string, line: string): void {
  mkdirSync(dirname(path), { recursive: true })
  if ((statSync(path, { throwIfNoEntry: false })?.size ?? 0) >= rotateAtBytes) renameSync(path, `${path}.1`)
  appendFileSync(path, line)
}
