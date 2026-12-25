import { afterAll, beforeEach, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defaultModels } from '../src/default-model.ts'

const given = process.env['XDG_DATA_HOME']
const roots: string[] = []
let root = ''

const settings = () => readFileSync(join(root, 'settings.json'), 'utf8')
const typeModel = (model: string) => writeFileSync(join(root, 'settings.json'), settings().replace(/"model": "[^"]*"/, `"model": "${model}"`))

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'ccc-default-')))
  roots.push(root)
  process.env['XDG_DATA_HOME'] = root
  writeFileSync(join(root, 'settings.json'), '{\n  // mine\n  "model": "opus[1m]",\n  "theme": "dark"\n}\n')
})

afterAll(() => {
  if (given === undefined) delete process.env['XDG_DATA_HOME']
  else process.env['XDG_DATA_HOME'] = given
  for (const each of roots) rmSync(each, { recursive: true, force: true })
})

test("two sessions that move at the same time leave the person's default model as it was", async () => {
  const before = settings()
  const { hold, release } = defaultModels(() => undefined)
  const move = async (model: string) => {
    const id = await hold({ root })
    typeModel(model)
    await Bun.sleep(10)
    await release(id)
  }
  await Promise.all([move('claude-sonnet-5-6'), move('claude-haiku-5-5')])

  expect(settings()).toBe(before)
})

test('a person with no default model still has none after a session moved', async () => {
  writeFileSync(join(root, 'settings.json'), '{\n  "theme": "dark"\n}\n')
  const { hold, release } = defaultModels(() => undefined)
  const id = await hold({ root })
  writeFileSync(join(root, 'settings.json'), '{\n  "theme": "dark",\n  "model": "claude-sonnet-5-6"\n}\n')
  await release(id)

  expect(JSON.parse(settings())).toEqual({ theme: 'dark' })
})

test('a session that dies while it moves gives the default back, and the next one can move', async () => {
  const before = settings()
  const { hold } = defaultModels(() => undefined, 30)
  await hold({ root })
  typeModel('claude-sonnet-5-6')
  await hold({ root })

  expect(settings()).toBe(before)
})
