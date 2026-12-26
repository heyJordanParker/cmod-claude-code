import { dlopen, ptr } from 'bun:ffi'
import { messageOf } from '@cmodjs/core/utils/text.js'

/** What one ask cost the thread that did it: its processor time, and the time in which a file held it. */
export type Cost = { readonly work: number; readonly held: number }

export type Costed = { readonly value?: unknown; readonly error?: string; readonly cost: Cost }

export const milliseconds = ({ user, system }: NodeJS.CpuUsage) => (user + system) / 1000

// The fields of macOS's rusage_info_v4 are 64 bits each, after an id of two.
const readyField = 36
const usageFields = 40
const usageVersion = 4

function macUsage(): (() => number) | undefined {
  if (process.platform !== 'darwin') return undefined
  const { symbols } = dlopen('/usr/lib/libSystem.B.dylib', {
    proc_pid_rusage: { args: ['i32', 'i32', 'ptr'], returns: 'i32' },
    mach_timebase_info: { args: ['ptr'], returns: 'i32' },
  })
  const base = new Uint32Array(2)
  symbols.mach_timebase_info(ptr(base))
  const perMs = ((base[0] ?? 1) / (base[1] ?? 1)) / 1e6
  const usage = new BigUint64Array(usageFields)
  return () => {
    if (symbols.proc_pid_rusage(process.pid, usageVersion, ptr(usage)) !== 0) return Infinity
    return Number(usage[readyField]) * perMs
  }
}

let usage: ReturnType<typeof macUsage> | null = null

/** How long the threads of this program have run or stood ready to run, which macOS alone counts. */
function readyMs(): number | undefined {
  if (usage === null) usage = macUsage()
  return usage?.()
}

/** Tells how much of the time since it was made the program neither ran nor queued for a processor. While other threads run it tells too little, and never the queue. */
export function heldSince(): () => number {
  const started = performance.now()
  const ready = readyMs()
  return () => (ready === undefined ? 0 : Math.max(0, performance.now() - started - ((readyMs() ?? Infinity) - ready)))
}

/** Runs one ask on the thread that calls it, and answers with what it cost that thread. */
export async function costed(run: () => unknown): Promise<Costed> {
  const held = heldSince()
  const before = process.threadCpuUsage()
  const cost = (): Cost => ({ work: milliseconds(process.threadCpuUsage(before)), held: held() })
  try {
    const value = await run()
    return { value, cost: cost() }
  } catch (error) {
    return { error: messageOf(error), cost: cost() }
  }
}
