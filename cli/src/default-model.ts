import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { readConfig, settingsObject, withSettingsLock, writeValues } from './cmod/settings.js'

// A session that dies while it holds the default gives it back after this long.
const heldMs = 60_000

const modelIn = async (file: string) => settingsObject((await readConfig(file)).text)['model']

export function defaultModels(report: (error: unknown) => void, limitMs: number = heldMs) {
  const holds = new Map<string, () => Promise<void>>()
  let free: Promise<void> = Promise.resolve()

  return {
    async hold({ root }: { readonly root: string }): Promise<string> {
      const before = free
      const { promise, resolve } = Promise.withResolvers<void>()
      free = promise
      await before
      const file = join(root, 'settings.json')
      const kept = await modelIn(file).catch((error: unknown) => {
        resolve()
        throw error
      })
      const id = randomUUID()
      const giveBack = () =>
        withSettingsLock(async () => {
          if ((await modelIn(file)) !== kept) await writeValues(file, '{}\n', { model: kept })
        }).finally(resolve)
      const timer = setTimeout(() => {
        holds.delete(id)
        void giveBack().catch(report)
      }, limitMs)
      holds.set(id, () => (clearTimeout(timer), giveBack()))
      return id
    },
    async release(hold: string): Promise<void> {
      const giveBack = holds.get(hold)
      holds.delete(hold)
      await giveBack?.()
    },
  }
}
