import { registerMod, type AddHook, type PluginOptions } from '../claude-code/src/register.js'
import { followTurns } from '../src/harness.js'
import { cmodClaudeCode } from '../src/mod.js'

export function register(addHook: AddHook, options: PluginOptions): void {
  followTurns(addHook)
  registerMod(addHook, cmodClaudeCode, options)
}
