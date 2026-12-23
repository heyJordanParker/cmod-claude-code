import { registerMod, type AddHook, type PluginOptions } from '../claude-code/src/register.js'
import { followTurns } from '../src/harness.js'
import { cmodClaudeCode } from '../src/mod.js'
import { leaveOutRestartedAgents } from '../src/restarted-agents.js'

export function register(addHook: AddHook, options: PluginOptions): void {
  followTurns(addHook)
  leaveOutRestartedAgents(addHook)
  registerMod(addHook, cmodClaudeCode, options)
}
