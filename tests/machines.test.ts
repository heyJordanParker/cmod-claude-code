import { expect, test } from 'bun:test'
import { defineMod, type Pane } from '../node_modules/@cmodjs/core/mod.js'
import { slashCommand } from '../node_modules/@cmodjs/core/jobs/slash-command.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { machines, machinesMemory } from '../src/anyhost/machines.js'
import { follow } from '../src/follow.js'
import type { Adding, Candidate, Machine } from '../types/index.js'

const machinesScreen = defineMod({
  name: 'cmod-claude-code',
  state: { memory: machinesMemory },

  setup(mod) {
    const view = machines(mod, () => pane.isShown)
    const pane: Pane = mod.panes.add({ id: 'sidebar', title: 'Sidebar', render: () => view.draw() })
    follow(mod, 'anyhost/Machines', view.section)
    mod.use(
      slashCommand({
        name: 'machines',
        description: 'Show Machines',
        immediate: true,
        reply: async () => {
          view.open()
          await pane.open()
        },
      }),
    )
  },
})

type Anyhost = { machines: readonly Machine[]; candidates: readonly Candidate[]; adding: readonly Adding[]; error?: string }

const mac: Machine = { id: 'mac-id', name: 'macbook', os: 'darwin', arch: 'arm64', isReached: true, seenAt: '2026-11-06T09:00:00.000Z', isHere: true }

const linux: Machine = { id: 'b-id', name: 'anyhost-b', os: 'linux', arch: 'arm64', isReached: false, seenAt: '2026-11-05T08:00:00.000Z', isHere: false }

async function shownMachines(given: Partial<Anyhost> = {}) {
  const now: Anyhost = { machines: [linux, mac], candidates: [{ target: 'mac-studio', os: 'macOS', isOnline: true }], adding: [], ...given }
  const acted: string[] = []
  const answer = <Value>(value: () => Value): Value => {
    if (now.error !== undefined) throw new Error(now.error)
    return value()
  }
  const tested = testMod(machinesScreen, {
    providers: [
      {
        name: 'anyhost/Machines',
        mod: 'anyhost',
        program: 'anyhost',
        methods: {
          machines: () => answer(() => now.machines),
          candidates: () => answer(() => now.candidates),
          adding: () => answer(() => now.adding),
          add(target: string) {
            acted.push(`add ${target}`)
            now.adding = [...now.adding, { target }]
          },
          remove(machine: string) {
            acted.push(`remove ${machine}`)
            now.machines = now.machines.filter(({ id }) => id !== machine)
          },
        },
      },
    ],
  })
  await tested.start()
  await tested.settle()
  await tested.type('/machines')
  await tested.settle()
  const lines = async () => (await tested.shown.pane.lines({ columns: 160 })).map((line) => line.trim())
  return { tested, now, acted, lines }
}

test('Machines shows every machine of the relay, with which one this is and when another was last seen', async () => {
  const { lines } = await shownMachines()
  const drawn = await lines()

  expect(drawn.find((line) => line.startsWith('anyhost-b'))).toMatch(/^anyhost-b {2}linux-arm64 {3}last seen .+ {2}\[Remove\]$/)
  expect(drawn.find((line) => line.startsWith('macbook'))).toBe('macbook    darwin-arm64  connected  this machine')
})

test('Add a machine offers the computers of the Tailscale network, adds the one pressed or typed, and shows each add that runs', async () => {
  const { tested, acted, lines } = await shownMachines()
  await tested.shown.pane.press('add')
  const offered = (await lines()).join('\n')
  await tested.shown.pane.press('candidate-mac-studio')
  await tested.settle()
  await tested.shown.pane.input('target', ' me@10.0.0.7 ')
  await tested.settle()
  const adding = (await lines()).join('\n')

  expect(offered).toContain('On your Tailscale network:  [mac-studio]')
  expect(acted).toEqual(['add mac-studio', 'add me@10.0.0.7'])
  expect(adding).toContain('Adding mac-studio: anyhost installs there and joins it')
})

test('Machines names why an add failed', async () => {
  const { lines } = await shownMachines({ adding: [{ target: 'devbox', error: 'ssh refused the key.' }] })

  expect((await lines()).join('\n')).toContain('devbox was not added: ssh refused the key.')
})

test('Remove asks first, Cancel keeps the machine, and a second press removes it', async () => {
  const { tested, acted, lines } = await shownMachines()
  await tested.shown.pane.press('remove-b-id')
  const asked = (await lines()).join('\n')
  await tested.shown.pane.press('remove-no-b-id')
  const kept = (await lines()).join('\n')
  await tested.shown.pane.press('remove-b-id')
  await tested.shown.pane.press('remove-yes-b-id')
  await tested.settle()

  expect(asked).toContain('Remove anyhost-b? It stops uploading at once')
  expect(kept).not.toContain('Remove anyhost-b?')
  expect(acted).toEqual(['remove b-id'])
  expect((await lines()).some((line) => line.startsWith('anyhost-b'))).toBe(false)
})

test('a computer that has not joined a relay shows why, as anyhost says it', async () => {
  const { lines } = await shownMachines({ error: 'This computer is joined to no relay.' })

  expect((await lines()).join('\n')).toContain('This computer is joined to no relay.')
})

test('an open Machines follows each change anyhost tells', async () => {
  const { tested, now, lines } = await shownMachines()
  now.machines = [{ ...linux, isReached: true }, mac]
  await tested.providers[0]?.tell('Change', { part: 'machines' })
  await tested.settle()

  expect((await lines()).find((line) => line.startsWith('anyhost-b'))).toContain('connected')
})
