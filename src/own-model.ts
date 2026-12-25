import { messageOf, sessions, type InterfaceProvider, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../node_modules/@cmodjs/core/runtime/engine.js'
import type { AddHook } from '../claude-code/src/register.js'
import type { Section } from './follow.js'

// model is what the session goes back to, turns how many more end first. wait is
// the last pause, and clean counts the turns since the session went back.
export type Flagged = { readonly model: string | null; readonly turns: number; readonly wait: number; readonly clean: number }

export type OwnModelState = { readonly session: { flagged: Flagged | null } }

export const ownModelSession: OwnModelState['session'] = { flagged: null }

const longestWait = 16

// Claude Code writes this row just before it moves a flagged session to another model. It tells every other move of its own the same way, and those stay.
let isFlag = false

// Claude Code asks a person to confirm a switch while the conversation is cached, and nobody sits at an agent's session.
let isGoingBack = false

export function followFlags(addHook: AddHook): void {
  addHook('session.append', { message: { name: 'model_refusal_fallback' } }, (_claude, e, next) => {
    if (e.agentId === undefined) isFlag = true
    return next(e)
  })
  addHook('classic.PreModelSwitch', { source: 'command' }, async (_claude, e, next) => {
    const answer = await next(e)
    return isGoingBack && answer?.permissionDecision !== 'deny' ? { ...answer, permissionDecision: 'allow' } : answer
  })
}

const settled = (wait: number) => Math.max(2, wait)

export function afterFlag(before: Flagged | null, model: string): Flagged {
  if (before === null) return { model, turns: 1, wait: 0, clean: 0 }
  if (before.model !== null) return before
  const wait = Math.min(settled(before.wait * 2), longestWait)
  return { model, turns: wait + 1, wait, clean: 0 }
}

export function ownModel(mod: Mod<OwnModelState>): Section<'cmod-claude-code/DefaultModel'> {
  const { claude } = engineOf(mod)
  let defaults: InterfaceProvider<'cmod-claude-code/DefaultModel'> | undefined
  let carried: Flagged | null = null
  const keep = (flagged: Flagged | null) => (mod.state.session.flagged = carried = flagged)

  // /model also saves the model as the person's default, so the program puts that back.
  const goBack = async (model: string) => {
    if (defaults === undefined) throw new Error('the program that keeps the default model does not run')
    const [root, home] = await Promise.all([claude.env.configHome(), claude.env.home()])
    const hold = await defaults.hold({ root: root || `${home}/.claude` })
    isGoingBack = true
    try {
      await claude.command.run({ command: 'model', args: model })
    } finally {
      isGoingBack = false
      await defaults.release(hold)
    }
  }

  const tryBack = async () => {
    const { flagged } = mod.state.session
    if (flagged === null || flagged.model === null) return
    await goBack(flagged.model).catch((error: unknown) => {
      keep({ ...flagged, turns: 1 })
      mod.log(`This session stays on the model it was moved to, and tries ${flagged.model} again after its next turn: ${messageOf(error)}`, { level: 'warning' })
    })
  }

  sessions.current.onModelChange(({ model, previous, source }) => {
    const { flagged } = mod.state.session
    const wasFlag = isFlag && source === 'auto'
    isFlag = false
    if (wasFlag) keep(afterFlag(flagged, previous))
    else if (flagged === null) return
    else if (model === flagged.model) keep({ ...flagged, model: null, clean: 0 })
    else if (source !== 'auto' && source !== 'resume') keep(null)
  })

  sessions.current.onTurnEnd(() => {
    const { flagged } = mod.state.session
    if (flagged === null) return
    if (flagged.model === null) {
      const clean = flagged.clean + 1
      keep(clean >= settled(flagged.wait) ? null : { ...flagged, clean })
      return
    }
    const turns = flagged.turns - 1
    keep({ ...flagged, turns })
    if (turns <= 0) void tryBack()
  })

  // /clear starts a session on the model the last one was moved to, without what was flagged.
  sessions.current.onSessionStart({ source: 'clear' }, () => {
    if (carried === null) return
    keep(carried.model === null ? null : { ...carried, turns: 0 })
    void tryBack()
  })

  return (provider) => {
    defaults = provider
    return () => void (defaults = undefined)
  }
}
