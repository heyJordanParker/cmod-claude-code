import { AbovePrompt, BelowPrompt, messageOf, sessions, settings, type Mod, type Usage } from '../../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { Text } from '../../node_modules/@cmodjs/core/ui/elements.js'

type ContextFill = { readonly tokens: number | null; readonly window: number | null; readonly compactsAt: number | null }

export type ContextState = { readonly memory: { context: ContextFill } }

export const contextMemory: ContextState['memory'] = { context: { tokens: null, window: null, compactsAt: null } }

const cells = 12

function numberIn(breakdown: object | undefined, key: 'autoCompactThreshold' | 'totalTokens'): number | null {
  const value: unknown = breakdown === undefined ? undefined : (breakdown as Record<string, unknown>)[key]
  return typeof value === 'number' ? value : null
}

function colorOf(percent: number): 'text' | 'warning' | 'error' {
  return percent >= 85 ? 'error' : percent >= 60 ? 'warning' : 'text'
}

function gauge(percent: number): JSX.Element {
  const halves = Math.round((percent * cells * 2) / 100)
  const full = Math.floor(halves / 2)
  const half = halves % 2 === 1 ? '╸' : ''
  const color = colorOf(percent)
  return (
    <Text>
      <Text dimColor>context </Text>
      <Text color={color}>{`${'━'.repeat(full)}${half}`}</Text>
      <Text color="subtle">{'━'.repeat(cells - full - half.length)}</Text>
      <Text color={color === 'text' ? undefined : color} dimColor={color === 'text'}>{` ${percent}%`}</Text>
    </Text>
  )
}

export function contextWidget<State extends ContextState>(mod: Mod<State>): void {
  const set = (change: Partial<ContextFill>) => (mod.state.memory.context = { ...mod.state.memory.context, ...change })
  const take = ({ contextWindow }: Usage) => set({ window: contextWindow.size ?? null, ...(contextWindow.tokenCount === undefined ? {} : { tokens: contextWindow.tokenCount }) })
  const readUsage = () => void sessions.current.usage().then(take, (error: unknown) => mod.log(`cmod-claude-code could not read the session's usage, so the context bar keeps its last fill: ${messageOf(error)}`, { level: 'warning' }))
  const readCompaction = () =>
    void engineOf(mod)
      .claude.session.usage({ breakdown: 'summary' })
      .then(
        ({ context }) => set({ window: context.window, compactsAt: numberIn(context.breakdown, 'autoCompactThreshold'), tokens: context.tokens ?? numberIn(context.breakdown, 'totalTokens') }),
        (error: unknown) => mod.log(`cmod-claude-code could not read where Claude Code compacts this session, so the context bar fills toward the whole window: ${messageOf(error)}`, { level: 'warning' }),
      )
  mod.widgets.add({
    id: 'context',
    title: 'Context',
    areas: [BelowPrompt, AbovePrompt],
    render: (current) => {
      const { tokens, window, compactsAt } = current.state.memory.context
      const full = compactsAt ?? window
      if (tokens === null || full === null) return undefined
      return gauge(Math.min(Math.floor((tokens * 100) / full), 100))
    },
  })
  readCompaction()
  settings.onChange({ source: 'user' }, readCompaction)
  sessions.current.onModelChange(readCompaction)
  sessions.current.beforeSessionStart({ source: 'compact' }, ({ contextTokenCount }) => {
    if (contextTokenCount === undefined) readCompaction()
    else set({ tokens: contextTokenCount })
    return {}
  })
  sessions.current.onToolCall(readUsage)
  sessions.current.onUsageChange(take)
}
