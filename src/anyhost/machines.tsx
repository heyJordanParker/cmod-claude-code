import { messageOf, type InterfaceProvider, type Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, Input, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { Adding, Candidate, Machine } from '../../types/index.js'
import type { Section } from '../follow.js'

type Machines = { readonly machines: readonly Machine[]; readonly candidates: readonly Candidate[]; readonly adding: readonly Adding[] }

export type MachinesState = { readonly memory: { machines: Machines | null; isAddingMachine: boolean; removingMachine: string | null; machinesProblem: string | null } }

export const machinesMemory: MachinesState['memory'] = { machines: null, isAddingMachine: false, removingMachine: null, machinesProblem: null }

export type MachinesView = { readonly title: string; draw(): JSX.Element; open(): void; readonly section: Section<'anyhost/Machines'> }

function momentOf(iso: string): string {
  const at = new Date(iso)
  const time = at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  return at.toDateString() === new Date().toDateString() ? time : `${at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${time}`
}

const kindOf = ({ os, arch }: Machine): string => `${os}-${arch}`

export function machines<State extends MachinesState>(mod: Mod<State>, isShown: () => boolean): MachinesView {
  let provider: InterfaceProvider<'anyhost/Machines'> | undefined
  const { memory } = mod.state

  const act = async (work: (provider: InterfaceProvider<'anyhost/Machines'>) => Promise<void>): Promise<void> => {
    if (provider === undefined) return
    memory.machinesProblem = null
    await work(provider).catch((error: unknown) => void (memory.machinesProblem = messageOf(error)))
  }

  const read = async (from: InterfaceProvider<'anyhost/Machines'>): Promise<void> => {
    const [listed, candidates, adding] = await Promise.all([from.machines(), from.candidates(), from.adding()])
    memory.machines = { machines: listed, candidates, adding }
  }

  const add = (target: string): Promise<void> =>
    act(async (to) => {
      await to.add(target.trim())
      await read(to)
    })

  const remove = (id: string): Promise<void> =>
    act(async (from) => {
      await from.remove(id)
      memory.removingMachine = null
      await read(from)
    })

  const row = (machine: Machine, width: number, kindWidth: number): JSX.Element => (
    <Box key={machine.id} flexDirection="column">
      <Box gap={2}>
        <Box flexShrink={0}><Text bold={machine.isHere}>{machine.name.padEnd(width)}</Text></Box>
        <Box flexShrink={0}><Text dimColor>{kindOf(machine).padEnd(kindWidth)}</Text></Box>
        {machine.isReached ? <Text color="success">connected</Text> : <Text dimColor>{`last seen ${momentOf(machine.seenAt)}`}</Text>}
        {machine.isHere ? <Text dimColor>this machine</Text> : <Button key={`remove-${machine.id}`} plain dimColor onPress={() => void (memory.removingMachine = machine.id)}>[Remove]</Button>}
      </Box>
      {memory.removingMachine !== machine.id ? null : (
        <Box flexDirection="column" paddingLeft={2}>
          <Text wrap="wrap">{`Remove ${machine.name}? It stops uploading at once, and its sessions stay listed and resumable here. Add a machine joins it again.`}</Text>
          <Box gap={2}>
            <Button key={`remove-yes-${machine.id}`} plain onPress={() => remove(machine.id)}><Text color="error">[Remove]</Text></Button>
            <Button key={`remove-no-${machine.id}`} plain dimColor onPress={() => void (memory.removingMachine = null)}>[Cancel]</Button>
          </Box>
        </Box>
      )}
    </Box>
  )

  const list = ({ machines: listed }: Machines): JSX.Element => {
    const width = Math.max(...listed.map(({ name }) => name.length))
    const kindWidth = Math.max(...listed.map((machine) => kindOf(machine).length))
    return <Box flexDirection="column">{listed.map((machine) => row(machine, width, kindWidth))}</Box>
  }

  const adder = (candidates: readonly Candidate[]): JSX.Element => (
    <Box flexDirection="column">
      {candidates.length === 0 ? null : (
        <Box gap={2}>
          <Text dimColor>On your Tailscale network:</Text>
          {candidates.map(({ target, isOnline }) => (
            <Button key={`candidate-${target}`} plain onPress={() => add(target)}>
              <Text color={isOnline ? 'claude' : undefined} dimColor={!isOnline}>{`[${target}]`}</Text>
            </Button>
          ))}
        </Box>
      )}
      <Input key="target" label="› " placeholder="how ssh reaches it: devbox, me@10.0.0.7" submitLabel="add" onSubmit={(target) => void add(target)} />
    </Box>
  )

  const draw = (): JSX.Element => {
    const { machines: known, isAddingMachine, machinesProblem } = memory
    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        {known === null ? <Text dimColor>{machinesProblem === null ? 'Reading your machines' : ''}</Text> : list(known)}
        {known?.adding.map(({ target, error }) => (error === undefined ? <Text key={`adding-${target}`} dimColor>{`Adding ${target}: anyhost installs there and joins it`}</Text> : <Text key={`adding-${target}`} color="error" wrap="wrap">{`${target} was not added: ${error}`}</Text>))}
        {isAddingMachine ? (
          adder(known?.candidates ?? [])
        ) : (
          <Box>
            <Button key="add" plain onPress={() => void (memory.isAddingMachine = true)}><Text color="claude">[Add a machine]</Text></Button>
          </Box>
        )}
        {machinesProblem === null ? null : <Text color="error" wrap="wrap">{machinesProblem}</Text>}
      </Box>
    )
  }

  return {
    title: 'Machines',
    draw,
    open() {
      memory.isAddingMachine = false
      memory.removingMachine = null
      void act(read)
    },
    section(found) {
      provider = found
      const listening = found.onChange(() => (isShown() ? act(read) : undefined))
      if (isShown()) void act(read)
      return () => {
        listening.remove()
        provider = undefined
        memory.machines = null
      }
    },
  }
}
