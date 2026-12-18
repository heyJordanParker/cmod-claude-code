import { registerMod, type AddHook, type PluginOptions } from '../register.js'
import { cmodClaudeCode } from '../src/mod.js'

export function register(addHook: AddHook, options: PluginOptions): void {
  registerMod(addHook, cmodClaudeCode, options)
}
