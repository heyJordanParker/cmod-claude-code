import { registerMod, type AddHook, type PluginOptions } from '../claude-code/src/register.js'
import { followReloads, followTurns } from '../src/harness.js'
import { cmodClaudeCode } from '../src/mod.js'
import { followFlags } from '../src/own-model.js'
import { followPages } from '../src/pages.js'
import { followTitles } from '../src/replies/titles.js'
import { leaveOutRestartedAgents } from '../src/restarted-agents.js'

export function register(addHook: AddHook, options: PluginOptions): void {
  followTurns(addHook)
  followReloads(addHook)
  followFlags(addHook)
  followPages(addHook)
  followTitles(addHook)
  leaveOutRestartedAgents(addHook)
  registerMod(addHook, cmodClaudeCode, options)
}
