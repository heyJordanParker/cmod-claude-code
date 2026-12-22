import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { dirname } from 'node:path'

type Count = { calls: number; ms: number; bytes: number; grown: number }

const counts = new Map<string, Count>()

export function tally(part: string, { ms = 0, bytes = 0, grown = 0 }: { readonly ms?: number; readonly bytes?: number; readonly grown?: number } = {}): void {
  const known = counts.get(part) ?? { calls: 0, ms: 0, bytes: 0, grown: 0 }
  counts.set(part, { calls: known.calls + 1, ms: known.ms + ms, bytes: known.bytes + bytes, grown: Math.max(known.grown, grown) })
}

export function timed<Args extends readonly unknown[], Result>(part: string, run: (...args: Args) => Result): (...args: Args) => Result {
  const wrapped = (...args: Args): Result => {
    const started = performance.now()
    const done = () => tally(part, { ms: performance.now() - started })
    const result = run(...args)
    if (result instanceof Promise) return result.finally(done) as Result
    done()
    return result
  }
  return Object.defineProperty(wrapped, 'length', { value: run.length })
}

const megabytes = (bytes: number) => `${Math.round(bytes / 1048576)} MB`

export function countsLine(): string {
  const line = [...counts].map(([part, { calls, ms, bytes, grown }]) => `${part} ${calls}× ${Math.round(ms)} ms${bytes === 0 ? '' : ` ${megabytes(bytes)} read`}${grown === 0 ? '' : ` resident grew up to ${megabytes(grown)}`}`).join(', ')
  counts.clear()
  return line
}

export function lagMeter(everyMs: number): { longest(): number } {
  let expected = performance.now() + everyMs
  let longest = 0
  setInterval(() => {
    const now = performance.now()
    longest = Math.max(longest, now - expected)
    expected = now + everyMs
  }, everyMs).unref()
  return {
    longest() {
      const found = longest
      longest = 0
      return found
    },
  }
}

export function processLine(lagMs: number): string {
  const { rss, heapUsed, external } = process.memoryUsage()
  return `held ${megabytes(rss)} resident, ${megabytes(heapUsed)} heap, ${megabytes(external)} external, longest lag ${Math.round(lagMs)} ms`
}

const rotateAtBytes = 5 * 1048576

export function appendRotated(path: string, line: string): void {
  mkdirSync(dirname(path), { recursive: true })
  if ((statSync(path, { throwIfNoEntry: false })?.size ?? 0) >= rotateAtBytes) renameSync(path, `${path}.1`)
  appendFileSync(path, line)
}
