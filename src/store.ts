import { fs } from '../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../node_modules/@cmodjs/core/runtime/engine.js'
import { cmodStore } from '../node_modules/@cmodjs/core/runtime/programs.js'
import { ifMissing } from '../node_modules/@cmodjs/core/utils/paths.js'

export function storeOf(mod: object): Promise<string> {
  return cmodStore(engineOf(mod).claude)
}

export async function readJson(path: string): Promise<unknown> {
  const text = await fs.read(path).catch(ifMissing(undefined))
  return text === undefined ? undefined : JSON.parse(text)
}
