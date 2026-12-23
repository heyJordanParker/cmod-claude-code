import { AbovePrompt, agents, BelowPrompt, sessions, type Mod, type Session } from '../../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { Badge } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { iconNamed } from './icons.js'
import { reader } from '../follow.js'

const builtInType = 'general-purpose'

const agentColors: ReadonlySet<string> = new Set(['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'])

const uncolored = 'inactive'

const iconName = /^[a-z0-9-]+$/

export type AgentLook = { readonly name: string; readonly color: string; readonly icon?: string }

export type AgentState = { readonly memory: { agent: AgentLook | null } }

export const agentMemory: AgentState['memory'] = { agent: null }

export const badgeColor = (color: string | undefined): string => (color === undefined ? uncolored : agentColors.has(color) ? `${color}_FOR_SUBAGENTS_ONLY` : color)

export async function agentLook({ agentType, color, project }: Pick<Session, 'agentType' | 'color' | 'project'>): Promise<AgentLook | undefined> {
  if (agentType === undefined) return undefined
  if (agentType === builtInType) return { name: agentType, color: uncolored }
  const defined = await agents.get(agentType, { path: project })
  const icon = defined?.settings.icon
  return { name: agentType, color: badgeColor(color ?? defined?.color?.name), ...(icon === undefined || icon === '' ? {} : { icon }) }
}

function glyphOf(icon: string | undefined): string | undefined {
  if (icon === undefined) return undefined
  return iconName.test(icon) ? iconNamed(icon) : icon
}

export function agentBadge(look: AgentLook | null, name: string = look?.name ?? ''): JSX.Element {
  if (look === null) return Badge({ children: name })
  const glyph = glyphOf(look.icon)
  return Badge({ color: look.color, children: glyph === undefined ? name : `${glyph} ${name}` })
}

export function agentWidget<State extends AgentState>(mod: Mod<State>): void {
  const { refresh } = reader(mod, "look of this session's agent", async () => {
    const { agentType } = await engineOf(mod).claude.session.info()
    if (agentType !== mod.state.memory.agent?.name) mod.state.memory.agent = agentType === undefined ? null : { name: agentType, color: uncolored }
    if (agentType === undefined) return
    mod.state.memory.agent = (await agentLook({ agentType, project: await engineOf(mod).claude.session.root() })) ?? null
  })
  mod.widgets.add({
    id: 'agent',
    title: 'Agent',
    areas: [BelowPrompt, AbovePrompt],
    render: () => {
      const { agent } = mod.state.memory
      return agent === null ? undefined : Text({ wrap: 'truncate-end', children: [Text({ dimColor: true, children: 'agent ' }), agentBadge(agent)] })
    },
  })
  sessions.current.onSessionStart(refresh)
  sessions.current.onPrompt(refresh)
  agents.onChange(refresh)
  refresh()
}
