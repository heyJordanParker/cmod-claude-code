import { mailLineOf, provide, type Mod } from '../node_modules/@cmodjs/core/mod.js'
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

export function harnessSession(mod: Mod<object>): void {
  const { claude } = engineOf(mod)
  const submit = async (args: Parameters<typeof claude.prompt.submit>[0]) => {
    const submitted = await claude.prompt.submit(args)
    if ('drop' in submitted && typeof submitted.drop === 'string') throw new Error(`Claude Code dropped the prompt: ${submitted.drop}`)
  }
  provide('cmod/HarnessSession', {
    async prompt({ text, as }) {
      if (as === 'person') return submit({ text, asUser: true })
      const line = mailLineOf(text)
      if (line === undefined) return submit({ text })
      const appended = await claude.session.append({ message: { type: 'user', content: [{ type: 'text', text }] } })
      if ('deny' in appended && typeof appended.deny === 'string') throw new Error(`Claude Code refused the message: ${appended.deny}`)
      return submit({ text: line })
    },
    async abort({ task } = {}) {
      const turnId = turns.get(task ?? '')
      if (turnId === undefined) throw new Error(task === undefined ? 'No turn is running in this session.' : `No turn is running in subagent ${task}.`)
      await claude.turn.abort({ turnId })
    },
    async compact({ keep } = {}) {
      await claude.command.run({ command: 'compact', ...(keep === undefined ? {} : { args: keep }) })
    },
    async reload() {
      await claude.command.run({ command: 'reload-skills' })
      claude.clock.after(1, () => void claude.command.run({ command: 'reload-plugins' }).catch((error: unknown) => mod.log(`cmod-claude-code could not reload this session's plugins: ${String(error)}`, { level: 'error' })))
    },
    async callTool({ name }, input) {
      const answered = await claude.agent.call({ tool: name, input: input as Record<string, unknown> })
      if (answered.deny !== undefined || answered.isError === true) throw new Error(String(answered.deny ?? answered.result ?? answered.text))
      return (answered.result ?? answered.text ?? null) as never
    },
  })
}
