import { provide, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../node_modules/@cmodjs/core/runtime/engine.js'
import type { AddHook } from '../claude-code/src/register.js'

const turns = new Map<string, string>()

export function followTurns(addHook: AddHook): void {
  addHook('turn.start', (_claude, e, next) => {
    turns.set(e.agentId ?? '', e.turnId)
    return next(e)
  })
  addHook('turn.complete', (_claude, e, next) => {
    if (turns.get(e.agentId ?? '') === e.turnId) turns.delete(e.agentId ?? '')
    return next(e)
  })
}

const reloadsWaiting = new Set<() => void>()

export function followReloads(addHook: AddHook): void {
  addHook('command.run', { command: 'reload-plugins' }, (_claude, e, next) => {
    for (const answer of reloadsWaiting) answer()
    reloadsWaiting.clear()
    return next(e)
  })
}

export function harnessSession(mod: Mod<object>): void {
  const { claude } = engineOf(mod)
  provide('cmod/HarnessSession', {
    async abort({ task } = {}) {
      const turnId = turns.get(task ?? '')
      if (turnId === undefined) throw new Error(task === undefined ? 'No turn is running in this session.' : `No turn is running in subagent ${task}.`)
      await claude.turn.abort({ turnId })
    },
    async compact({ keep } = {}) {
      await claude.command.run({ command: 'compact', ...(keep === undefined ? {} : { args: keep }) })
    },
    async reload() {
      let isAnswered = false
      const ran = claude.command.run({ command: 'reload-plugins' }).then(
        () => undefined,
        (error: unknown) => {
          if (!isAnswered) throw error
          mod.log(`cmod-claude-code could not reload this session's plugins: ${String(error)}`, { level: 'error' })
        },
      )
      await Promise.race([new Promise<void>((resolve) => reloadsWaiting.add(resolve)), ran])
      isAnswered = true
    },
    async callTool({ name }, input) {
      const answered = await claude.agent.call({ tool: name, input: input as Record<string, unknown> })
      if (answered.deny !== undefined || answered.isError === true) throw new Error(String(answered.deny ?? answered.result ?? answered.text))
      return (answered.result ?? answered.text ?? null) as never
    },
  })
}
