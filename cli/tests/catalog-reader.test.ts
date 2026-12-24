import { expect, test } from 'bun:test'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { appendFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { catalogReader, type CatalogThread } from '../src/catalog-reader.ts'

test('a file that never opens holds only its own project, and the project reads again once it opens', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-reader-'))
  const pipe = join(root, 'pipe')
  Bun.spawnSync(['mkfifo', pipe])
  writeFileSync(
    join(root, 'thread.ts'),
    `import { existsSync, readFileSync, writeFileSync } from 'node:fs'
self.onmessage = ({ data: { folder } }) => {
  if (folder === '/guarded' && !existsSync(${JSON.stringify(join(root, 'opened'))})) {
    writeFileSync(${JSON.stringify(join(root, 'opening'))}, '')
    readFileSync(${JSON.stringify(pipe)})
  }
  self.postMessage({ value: folder, reports: [] })
}
self.postMessage({ isReady: true })`,
  )
  const reader = catalogReader(() => undefined, { start: () => new Worker(join(root, 'thread.ts')) as CatalogThread, deadlineMs: 1000 })
  const project = (folder: string) => (reader.project(folder) as Promise<unknown>).catch(({ message }: Error) => message)

  const [guarded, other] = await Promise.all([project('/guarded'), project('/other')])
  expect(guarded).toContain('/guarded did not open within 1 s')
  expect(other).toBe('/other')
  expect(await project('/guarded')).toContain('/guarded did not open')

  while (!existsSync(join(root, 'opening'))) await Bun.sleep(5)
  writeFileSync(join(root, 'opened'), '')
  await appendFile(pipe, 'opened')
  while ((await project('/guarded')) !== '/guarded') await Bun.sleep(5)
  reader.close()
}, 8000)

test('a folder that opens at once is read, however late the thread starts', async () => {
  const thread: CatalogThread = {
    onmessage: null,
    onerror: null,
    postMessage: ({ folder }: { readonly folder: string }) =>
      void setTimeout(() => {
        thread.onmessage?.(new MessageEvent('message', { data: { isReady: true } }))
        thread.onmessage?.(new MessageEvent('message', { data: { value: folder, reports: [] } }))
      }, 60),
    terminate: () => undefined,
  }
  const reader = catalogReader(() => undefined, { start: () => thread, deadlineMs: 20 })
  expect(await (reader.project('/work') as Promise<unknown>)).toBe('/work')
  reader.close()
})
