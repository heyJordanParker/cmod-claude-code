import { AbovePrompt, BelowPrompt, messageOf, sessions, settings, type Mod, type Usage } from '../../node_modules/@cmodjs/core/mod.js'
import { Text } from '../../node_modules/@cmodjs/core/ui/elements.js'

export type ContextState = { readonly memory: { context: { readonly usage: Usage | null; readonly autoCompactWindow: number | null } } }

export const contextMemory: ContextState['memory'] = { context: { usage: null, autoCompactWindow: null } }

const compactBuffer = 33_000

const cells = 10

function fillPercent(usage: Usage, autoCompactWindow: number | null): number {
  const { tokenCount = 0, size } = usage.contextWindow
  const window = Math.min(...[size, autoCompactWindow].filter((value): value is number => value !== null && value !== undefined))
  return Math.min(Math.floor((tokenCount * 100) / (window - compactBuffer)), 100)
}

export function contextWidget<State extends ContextState>(mod: Mod<State>): void {
  const readSettings = () =>
    void settings.user.read().then(
      (values) => (mod.state.memory.context = { ...mod.state.memory.context, autoCompactWindow: typeof values['autoCompactWindow'] === 'number' ? values['autoCompactWindow'] : null }),
      (error: unknown) => mod.log(`cmod-claude-code fills the context bar toward the whole window, because it could not read autoCompactWindow: ${messageOf(error)}`, { level: 'warning' }),
    )
  const take = (usage: Usage) => (mod.state.memory.context = { ...mod.state.memory.context, usage })
  mod.widgets.add({
    id: 'context',
    title: 'Context',
    areas: [BelowPrompt, AbovePrompt],
    render: (current) => {
      const { usage, autoCompactWindow } = current.state.memory.context
      if (usage === null || usage.contextWindow.size === undefined) return undefined
      const percent = fillPercent(usage, autoCompactWindow)
      const filled = Math.floor((percent * cells) / 100)
      return <Text dimColor>{`${'━'.repeat(filled)}${'┄'.repeat(cells - filled)} ${percent}%`}</Text>
    },
  })
  readSettings()
  settings.onChange({ source: 'user' }, readSettings)
  sessions.current.usage().then(take, (error: unknown) => mod.log(`cmod-claude-code draws no context bar yet, because it could not read the session's usage: ${messageOf(error)}`, { level: 'warning' }))
  sessions.current.onUsageChange(take)
}
