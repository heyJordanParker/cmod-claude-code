import { afterEach, setSystemTime } from 'bun:test'
import type { testMod } from '../node_modules/@cmodjs/core/testing.js'

type Timer = { at: number; readonly every?: number; readonly run: () => unknown }

// How often the test kit looks for changed files, in place of a file system that tells of them.
const filesPollMs = 500

afterEach(() => void setSystemTime())

// The test's own clock, as Sinon's fake timers: time stands still, every timer of
// the mod and its library waits on it, and pass(ms) runs each one that is due in order.
export function clockOf({ fakes, settle }: Pick<ReturnType<typeof testMod>, 'fakes' | 'settle'>, start = Date.now()) {
  const timers = new Set<Timer>()
  const looks = new Set<() => unknown>()
  setSystemTime(start)
  const held = (timer: Timer) => {
    timers.add(timer)
    return { cancel: () => void timers.delete(timer) }
  }
  // A wait of 0 ms is the next turn, not a time.
  fakes.clock.after = (ms, run) => {
    if (ms > 0) return held({ at: Date.now() + ms, run })
    const turn = setImmediate(run)
    return { cancel: () => clearImmediate(turn) }
  }
  fakes.clock.every = (ms, run) => {
    if (ms !== filesPollMs) return held({ at: Date.now() + ms, every: ms, run })
    looks.add(run)
    return { cancel: () => void looks.delete(run) }
  }
  // next runs the first timer due within ms, and says whether there was one.
  const next = async (ms: number): Promise<boolean> => {
    await settle()
    const [timer] = [...timers].toSorted((one, other) => one.at - other.at)
    if (timer === undefined || timer.at > Date.now() + ms) return false
    setSystemTime(timer.at)
    if (timer.every === undefined) timers.delete(timer)
    else timer.at += timer.every
    void timer.run()
    await settle()
    return true
  }
  // Two looks at the same files find the same, so one at the end finds what every look would.
  const pass = async (ms: number): Promise<void> => {
    const end = Date.now() + ms
    while (await next(end - Date.now())) continue
    setSystemTime(end)
    for (const look of looks) look()
    await settle()
  }
  return { periods: () => [...timers].flatMap(({ every }) => every ?? []), pass, next }
}
