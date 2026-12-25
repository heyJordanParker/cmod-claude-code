import type { Mod } from '../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../node_modules/@cmodjs/core/runtime/engine.js'

const promptReadMs = 1000

type Holder = {
  /** The keys are gone from it. */
  lost(): void
  /** Draws its region anew, which gives the keys back to the prompt. */
  redraw(): void
}

export type Keys = {
  take(owner: string, holder: Holder): Promise<void>
  /** The keys went somewhere else. */
  drop(): void
  /** Gives the keys back to the prompt. */
  giveBack(): void
  holder(): string | undefined
}

/** Which region of a reply a press gave the keys. One has them at a time. */
export function keysOf(mod: Mod<object>): Keys {
  const { claude } = engineOf(mod)
  let held: { readonly owner: string; readonly holder: Holder; readonly check: { cancel(): void } } | undefined
  const drop = () => {
    const before = held
    held = undefined
    before?.check.cancel()
    before?.holder.lost()
  }
  return {
    drop,
    giveBack: () => {
      held?.holder.redraw()
      drop()
    },
    holder: () => held?.owner,
    async take(owner, holder) {
      if (held?.owner === owner) return
      drop()
      const { text: prompt } = await claude.prompt.read()
      // Claude Code tells no mod of the Escape that gives the keys back, so the prompt's next letter does.
      const check = claude.clock.every(promptReadMs, async () => {
        if (held?.owner === owner && (await claude.prompt.read()).text !== prompt) drop()
      })
      held = { owner, holder, check }
    },
  }
}
