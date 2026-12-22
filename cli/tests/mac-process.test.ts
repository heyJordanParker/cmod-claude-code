import { expect, test } from 'bun:test'
import { macStartOf } from '../src/cmod/mac-process.ts'

test.skipIf(process.platform !== 'darwin')('a process starts at the time ps prints for it, and an ended one has none', async () => {
  const child = Bun.spawn(['/bin/sleep', '30'])
  const printed = Bun.spawnSync(['/bin/ps', '-o', 'lstart=', '-p', String(child.pid)], { env: { ...process.env, TZ: 'UTC', LC_ALL: 'C' } }).stdout.toString()

  expect(macStartOf(child.pid)).toBe(printed.trim().replace(/\s+/g, ' '))

  child.kill()
  await child.exited
  expect(macStartOf(child.pid)).toBeUndefined()
})
