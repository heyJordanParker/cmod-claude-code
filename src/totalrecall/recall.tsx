import { AbovePrompt, BelowPrompt, type Mod, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Badge } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Text, type Color } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { Recall } from '../../types/index.js'
import { reader, type Section } from '../follow.js'

export type RecallState = { readonly memory: { recall: Recall | null } }

export const recallMemory: RecallState['memory'] = { recall: null }

const colors: Readonly<Record<Recall['scope'], Color>> = { global: 'magenta', user: 'blue', project: 'green', local: 'yellow' }

export function recallWidget<State extends RecallState>(): WidgetInit<State> {
  return {
    id: 'recall',
    title: 'Recall',
    areas: [BelowPrompt, AbovePrompt],
    render: (mod) => {
      const { recall } = mod.state.memory
      if (recall === null) return undefined
      return (
        <Text>
          <Text dimColor>recall </Text>
          <Badge color={colors[recall.scope]}>{recall.scope}</Badge>
          {recall.isBranched ? <Text dimColor> branched</Text> : null}
        </Text>
      )
    },
  }
}

export function recallSection<State extends RecallState>(mod: Mod<State>): Section<'totalrecall/Recall'> {
  mod.widgets.add(recallWidget<State>())
  return (provider) => {
    const recall = reader(mod, "the session's recall from totalrecall", async () => void (mod.state.memory.recall = await provider.state()))
    const listening = provider.onChange(() => recall.refresh())
    recall.refresh()
    return () => {
      recall.stop()
      listening.remove()
      mod.state.memory.recall = null
    }
  }
}
