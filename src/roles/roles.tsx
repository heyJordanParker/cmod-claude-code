import { AbovePrompt, BelowPrompt, messageOf, type Hotkey, type Mod, type ViewInit, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { slashCommand, type SlashCommand } from '../../node_modules/@cmodjs/core/jobs/slash-command.js'
import { Badge, Tabs } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Button, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { RolesSession, RolesView } from '../../types/index.js'
import type { Section } from '../follow.js'

export type RolesTab = 'role' | 'settings'

export type RolesState = {
  readonly memory: { roles: RolesView | null; roleSession: RolesSession | null; rolesFailure: string }
  readonly session: { rolesTab: RolesTab }
}

export const rolesMemory: RolesState['memory'] = { roles: null, roleSession: null, rolesFailure: '' }

export const rolesSession: RolesState['session'] = { rolesTab: 'settings' }

function roleWidget<State extends RolesState>(cycle: () => void): WidgetInit<State> {
  return {
    id: 'role',
    title: 'Role',
    areas: [BelowPrompt, AbovePrompt],
    render: (mod) => {
      const main = mod.state.memory.roleSession?.role ?? null
      if (main === null) return undefined
      const color = mod.state.memory.roles?.roles.find((role) => role.name === main)?.color
      return (
        <Button key="role" plain label={`role: ${main}`} onPress={cycle}>
          <Text dimColor>role</Text> {color === undefined ? <Badge>{main}</Badge> : <Badge color={color}>{main}</Badge>}
        </Button>
      )
    },
  }
}

function RoleLine({ role, isCurrent, enter }: { readonly role: RolesView['roles'][number]; readonly isCurrent: boolean; readonly enter: (role: string) => void }): JSX.Element {
  return (
    <Box flexDirection="column">
      <Box gap={1}>
        <Button key={`enter:${role.name}`} variant={isCurrent ? 'primary' : 'secondary'} label={role.name} onPress={() => enter(role.name)}>
          <Text {...(role.color === undefined ? {} : { color: role.color })}>{role.name}</Text>
        </Button>
        <Text dimColor wrap="truncate-end">{role.description}</Text>
      </Box>
      {role.facts.map((fact) => (
        <Text dimColor>{`    ${fact}`}</Text>
      ))}
    </Box>
  )
}

function SettingsTab({ list, failure, current, enter }: { readonly list: RolesView | null; readonly failure: string; readonly current: string | null; readonly enter: (role: string) => void }): JSX.Element {
  if (list === null) return <Text dimColor>{failure === '' ? 'Loading the roles…' : failure}</Text>
  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text bold>Roles</Text>
        {list.roles.length === 0 ? <Text dimColor>No roles yet. Add a Markdown file to one of the folders below, such as review.md.</Text> : null}
        {list.roles.map((role) => (
          <RoleLine role={role} isCurrent={role.name === current} enter={enter} />
        ))}
      </Box>
      <Box flexDirection="column">
        <Text>{`New sessions start in ${list.defaultRole === '' ? 'the first role' : list.defaultRole}.`}</Text>
        <Text dimColor wrap="wrap">Change it under roles in /config, or for a project in .claude/cmods/roles/options.json.</Text>
      </Box>
      {list.problems.length === 0 ? (
        <Text dimColor>No problems.</Text>
      ) : (
        <Box flexDirection="column">
          <Text bold color="red">Problems</Text>
          {list.problems.map((problem) => (
            <Text color="red">{`${problem.source}: ${problem.message}`}</Text>
          ))}
        </Box>
      )}
      <Box flexDirection="column">
        <Text bold>Folders</Text>
        {list.folders.map((folder) => (
          <Text dimColor wrap="truncate-start">{folder}</Text>
        ))}
        <Text dimColor>A saved change applies to the next prompt.</Text>
      </Box>
    </Box>
  )
}

function rolesView<State extends RolesState>(enter: (role: string) => void): ViewInit<State> {
  return {
    id: 'roles',
    title: 'Roles',
    render: (mod) => {
      const tab = mod.state.memory.roleSession?.tab ?? null
      const shown: RolesTab = tab === null ? 'settings' : mod.state.session.rolesTab
      const tabs = [...(tab === null ? [] : [{ key: 'role', label: tab.title }]), { key: 'settings', label: 'Settings' }]
      return (
        <Tabs tabs={tabs} selected={shown} onSelect={(key) => void (mod.state.session.rolesTab = key as RolesTab)}>
          {shown === 'role' && tab !== null ? (
            <Markdown text={tab.markdown.slice(0, 10000)} />
          ) : (
            <SettingsTab list={mod.state.memory.roles} failure={mod.state.memory.rolesFailure} current={mod.state.memory.roleSession?.role ?? null} enter={enter} />
          )}
        </Tabs>
      )
    },
  }
}

const ownCommands = new Set(['role', 'roles'])

export function rolesSection<State extends RolesState>(mod: Mod<State>, nextRole: Hotkey): Section<'roles/Roles'> {
  let cycle: (() => void) | undefined
  mod.widgets.add(roleWidget<State>(() => cycle?.()))
  nextRole.onPress(() => cycle?.())
  return (provider) => {
    const failureOf = (error: unknown) => messageOf(error)
    const roleCommands = new Map<string, SlashCommand>()
    const syncCommands = (list: RolesView) => {
      const names = new Set(list.roles.map(({ name }) => name).filter((name) => !ownCommands.has(name)))
      for (const [name, command] of roleCommands) {
        if (names.has(name)) continue
        command.remove()
        roleCommands.delete(name)
      }
      for (const role of list.roles) {
        if (!names.has(role.name) || roleCommands.has(role.name)) continue
        try {
          roleCommands.set(
            role.name,
            mod.use(
              slashCommand({
                name: role.name,
                description: role.description === '' ? `Switch to the ${role.name} role` : `Switch to the ${role.name} role: ${role.description}`,
                immediate: true,
                reply: () => provider.enter(role.name).then(() => undefined, (error: unknown) => `/${role.name} failed: ${failureOf(error)}`),
              }),
            ),
          )
        } catch (error) {
          mod.log(`/${role.name} is not added: ${failureOf(error)}`, { level: 'warning' })
        }
      }
    }
    const readRoles = () =>
      void provider.roles().then(
        (list) => {
          mod.state.memory.roles = list
          mod.state.memory.rolesFailure = ''
          syncCommands(list)
        },
        (error: unknown) => void (mod.state.memory.rolesFailure = `Roles could not read the roles: ${failureOf(error)}`),
      )
    const readCurrent = () => void provider.current().then((read) => void (mod.state.memory.roleSession = read), () => undefined)
    const act = (what: string, run: () => Promise<unknown>) => void run().catch((error: unknown) => mod.toast.error(`Roles could not enter ${what}`, { description: failureOf(error) }))
    const listening = provider.onChange(() => {
      readRoles()
      readCurrent()
    })
    cycle = () => act('the next role', () => provider.cycle())
    const view = mod.views.add(rolesView<State>((role) => act(role, () => provider.enter(role))))
    const commands = [
      mod.use(
        slashCommand({
          name: 'roles',
          description: 'Show or hide the Roles view: the roles and their problems',
          immediate: true,
          reply: () => void view.toggle({ focus: true }),
        }),
      ),
      mod.use(
        slashCommand({
          name: 'role',
          description: 'Switch to the next role, or to the role you name',
          argumentHint: '[role]',
          immediate: true,
          reply: ({ args }) => {
            const named = args.trim()
            return (named === '' ? provider.cycle() : provider.enter(named)).then(() => undefined, (error: unknown) => `/role failed: ${failureOf(error)}`)
          },
        }),
      ),
    ]
    readRoles()
    readCurrent()
    return () => {
      listening.remove()
      for (const command of [...commands, ...roleCommands.values()]) command.remove()
      view.remove()
      cycle = undefined
      mod.state.memory.roles = null
      mod.state.memory.roleSession = null
    }
  }
}
