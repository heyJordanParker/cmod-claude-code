import { dlopen } from 'bun:ffi'

const bsdInfo = 3

const bsdInfoBytes = 136

const startSecondsAt = 120

const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const openLibrary = () => dlopen('/usr/lib/libproc.dylib', { proc_pidinfo: { args: ['i32', 'i32', 'u64', 'ptr', 'i32'], returns: 'i32' } })

let library: ReturnType<typeof openLibrary> | undefined

export function macStartOf(pid: number): string | undefined {
  library ??= openLibrary()
  const info = new Uint8Array(bsdInfoBytes)
  if (library.symbols.proc_pidinfo(pid, bsdInfo, 0n, info, bsdInfoBytes) !== bsdInfoBytes) return undefined
  const at = new Date(Number(new DataView(info.buffer).getBigUint64(startSecondsAt, true)) * 1000)
  return `${days[at.getUTCDay()]} ${months[at.getUTCMonth()]} ${at.getUTCDate()} ${at.toISOString().slice(11, 19)} ${at.getUTCFullYear()}`
}
