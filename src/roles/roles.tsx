import { AbovePrompt, BelowPrompt, messageOf, providers, roles, sessions, type Mod, type Role, type ViewInit, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { slashCommand } from '../../node_modules/@cmodjs/core/jobs/slash-command.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { Badge } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { reader } from '../follow.js'
import { badgeColor } from '../replies/agents.js'

export type RolesList = { readonly roles: readonly Role[]; readonly errors: readonly string[]; readonly folders: readonly string[] }

export type RolesState = { readonly memory: { roles: RolesList | null; sessionRoles: readonly Pick<Role, 'name' | 'color'>[] } }

export const rolesMemory: RolesState['memory'] = { roles: null, sessionRoles: [] }

function RoleBadge({ role }: { readonly role: Pick<Role, 'name' | 'color'> }): JSX.Element {
  return role.color === '' ? <Badge>{role.name}</Badge> : <Badge color={badgeColor(role.color)}>{role.name}</Badge>
}

function roleWidget<State extends RolesState>(): WidgetInit<State> {
  return {
    id: 'role',
    title: 'Role',
    areas: [BelowPrompt, AbovePrompt],
    render: (mod) => {
      const { roles: listed, sessionRoles } = mod.state.memory
      if (sessionRoles.length === 0) return undefined
      return (
        <Text wrap="truncate-end">
          <Text dimColor>role</Text>
          {sessionRoles.flatMap((role) => [' ', <RoleBadge role={listed?.roles.find(({ name }) => name === role.name) ?? role} />])}
        </Text>
      )
    },
  }
}

function RoleLine({ role }: { readonly role: Role }): JSX.Element {
  return (
    <Box flexDirection="column">
      <Box gap={1}>
        <Box flexShrink={0}><RoleBadge role={role} /></Box>
        <Text dimColor wrap="truncate-end">{role.description}</Text>
      </Box>
      {role.permissions.deny.length === 0 ? null : <Text dimColor>{`    denies ${role.permissions.deny.join(', ')}`}</Text>}
      {role.permissions.ask.length === 0 ? null : <Text dimColor>{`    asks before ${role.permissions.ask.join(', ')}`}</Text>}
    </Box>
  )
}

function rolesView<State extends RolesState>(): ViewInit<State> {
  return {
    id: 'roles',
    title: 'Roles',
    render: (mod) => {
      const listed = mod.state.memory.roles
      if (listed === null) return <Text dimColor>Loading the roles…</Text>
      return (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="column">
            <Text bold>Roles</Text>
            {listed.roles.length === 0 ? <Text dimColor>No roles yet. Add a Markdown file to one of the folders below, such as review.md.</Text> : null}
            {listed.roles.map((role) => (
              <RoleLine role={role} />
            ))}
          </Box>
          {listed.errors.length === 0 ? (
            <Text dimColor>No problems.</Text>
          ) : (
            <Box flexDirection="column">
              <Text bold color="red">Problems</Text>
              {listed.errors.map((error) => (
                <Text color="red" wrap="wrap">{error}</Text>
              ))}
            </Box>
          )}
          <Box flexDirection="column">
            <Text bold>Folders</Text>
            {listed.folders.map((folder) => (
              <Text dimColor wrap="truncate-start">{folder}</Text>
            ))}
          </Box>
        </Box>
      )
    },
  }
}

export function rolesOf<State extends RolesState>(mod: Mod<State>): void {
  mod.widgets.add(roleWidget<State>())
  const view = mod.views.add(rolesView<State>())
  mod.use(
    slashCommand({
      name: 'roles',
      description: 'Show or hide the Roles view: the roles, their rules, and their problems',
      immediate: true,
      reply: () => void view.toggle({ focus: true }),
    }),
  )
  const { refresh } = reader(mod, 'roles', async () => {
    const project = await engineOf(mod).claude.session.root()
    mod.state.memory.sessionRoles = (await sessions.get(sessions.current.id)).roles
    const [catalog] = await providers('cmod/Agents')
    if (catalog === undefined) return
    const { roles: found, errors } = await catalog.list(project)
    mod.state.memory.roles = { roles: found, errors, folders: ['~/.agents/roles', `${project}/.agents/roles`] }
  })
  sessions.current.onSessionStart(refresh)
  sessions.current.onPrompt(refresh)
  roles.onChange(refresh)
  refresh()
}
