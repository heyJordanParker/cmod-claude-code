import { expect, test } from 'bun:test'
import { findElement, rowsOf } from '../node_modules/@cmodjs/core/testing/fake-elements.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import type { BoardMessage } from '../node_modules/@cmodjs/core/mod.js'
import { cmodClaudeCode } from '../src/mod.js'

const actor = { actor: 'person+agent', principal: 'person', profile: 'agent' }

const messageOf = (id: string, text: string): BoardMessage => ({ id, channel: 'cmod-claude-code', text, re: id === 'th_card' ? null : 'th_card', replyTo: null, thread: 'th_card', labels: {}, reactions: {}, by: actor, noSync: false, createdAt: '2026-12-22T00:00:00.000Z', editedAt: null, deleted: false, attachments: [], links: [], version: 1, revision: 1, author: { kind: 'agent', handle: 'agent', name: 'agent', avatar: null }, references: [] })

const progress = 'Build <mark>Passed</mark>\n\n> [!NOTE]\n> Two steps left'

function tested(newestWrites: Readonly<Record<string, string>> = {}) {
  const replies = [messageOf('th_card-abc', progress)]
  const mod = testMod(cmodClaudeCode, {
    state: { session: { newestWrites } },
    providers: [
      { name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: { thread: async () => ({ message: messageOf('th_card', 'Progress'), replies, labelChanges: [], statuses: [], cursor: '' }) } },
      { name: 'cmod/Opener', mod: 'cmod-web-ui', program: 'cmod-web-ui', methods: { kinds: async () => ['thread'], open: async (reference: { id: string }) => ({ href: `http://127.0.0.1:4000/board?thread=${reference.id}` }) } },
    ],
  })
  const element = async (callId: string, command: string, stdout: string, isErrored = false) => {
    const props = { tool: 'Bash', tool_use_id: callId, input: { command }, output: { stdout, stderr: '' }, isRunning: false, isErrored, isInterrupted: false }
    const render = () => mod.fire('ui.render', { surface: 'terminal', component: 'ToolUse', requestId: callId, props, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['raw command'] } as never)
    await render()
    await mod.settle()
    return render()
  }
  const drawn = async (callId: string, command: string, stdout: string, isErrored = false) => rowsOf(await element(callId, command, stdout, isErrored), 80).join('\n')
  const group = async (calls: readonly { readonly id: string; readonly command: string; readonly stdout: string }[], isExpanded = false) => {
    const props = { calls: calls.map(({ id, command, stdout }) => ({ tool_use_id: id, tool: 'Bash', input: { command }, output: { stdout, stderr: '' }, isRunning: false, isErrored: false, isInterrupted: false })), isActive: false, isExpanded }
    const render = () => mod.fire('ui.render', { surface: 'terminal', component: 'ToolGroup', requestId: 'group', props, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: [`Ran ${calls.length} shell commands`] } as never)
    await render()
    await mod.settle()
    return rowsOf((await render()) as never, 80).join('\n')
  }
  return { mod, drawn, element, group }
}

test('a cmod board reply call draws its post as a card in place of the command', async () => {
  const { drawn } = tested()
  const card = await drawn('call_1', 'cmod board reply th_card "Build <mark>Passed</mark>"', '#th_card-abc\n')

  expect(card).toContain('Passed')
  expect(card).toContain('Two steps left')
  expect(card).not.toContain('raw command')
})

test('earlier writes of a post fold to one line and the newest write draws the card', async () => {
  const { drawn } = tested({ 'th_card-abc': 'call_3' })
  const first = await drawn('call_1', 'cmod board reply th_card "Build"', '#th_card-abc\n')
  const newest = await drawn('call_3', 'cmod board edit th_card-abc "Build"', 'edited #th_card-abc\n')

  expect(first).toContain('updated below')
  expect(first).not.toContain('Two steps left')
  expect(newest).toContain('Two steps left')
})

const run = [
  { id: 'call_1', command: 'ls', stdout: 'src\n' },
  { id: 'call_2', command: 'cmod board reply th_card "Build"', stdout: '#th_card-abc\n' },
  { id: 'call_3', command: 'cmod board edit th_card-abc "Build"', stdout: 'edited #th_card-abc\n' },
]

test('a run of calls that writes a post stays one line, with one card of the post under it', async () => {
  const { group } = tested()
  const drawn = await group(run)

  expect(drawn).toContain('Ran 3 shell commands')
  expect(drawn.split('Two steps left')).toHaveLength(2)
  expect(drawn).not.toContain('updated below')
})

test('a run whose post a later call wrote again draws no card', async () => {
  const { group } = tested({ 'th_card-abc': 'call_9' })
  const drawn = await group(run)

  expect(drawn).toContain('Ran 3 shell commands')
  expect(drawn).not.toContain('Two steps left')
})

test('an opened run shows its calls, and no second card under them', async () => {
  const { group } = tested()
  const drawn = await group(run, true)

  expect(drawn).toContain('Ran 3 shell commands')
  expect(drawn).not.toContain('Two steps left')
})

test("an edit of the post redraws the card's text", async () => {
  const { mod, drawn } = tested()
  await drawn('call_1', 'cmod board reply th_card "Build"', '#th_card-abc\n')
  await mod.providers[0]?.tell('Event', { cursor: '', type: 'message.edited', createdAt: '2026-12-22T00:01:00.000Z', payload: {}, message: messageOf('th_card-abc', 'Build <mark>Shipped</mark>'), actor: { id: 'person', kind: 'person', handle: 'jordan', name: 'jordan', avatar: null } } as never)
  await mod.settle()

  expect(await drawn('call_1', 'cmod board reply th_card "Build"', '#th_card-abc\n')).toContain('Shipped')
})

test("a card's Open opens the post's thread in the browser app", async () => {
  const { mod, element } = tested()
  const runs: unknown[] = []
  mod.fakes.process.run = (async (command: readonly string[]) => (runs.push(command), { stdout: 'Darwin\n', stderr: '', exitCode: 0 })) as never
  const open = findElement(await element('call_1', 'cmod board reply th_card "Build"', '#th_card-abc\n'), 'Button', 'open:th_card-abc')

  expect(open).toMatchObject({ label: 'Open' })
  await (open as { onPress: (press: { surface: string }) => unknown }).onPress({ surface: 'terminal' })
  await mod.settle()
  expect(runs).toContainEqual(['open', 'http://127.0.0.1:4000/board?thread=th_card-abc'])
})

test('a Bash call that writes no post, or a write that failed, draws as Claude Code draws it', async () => {
  const { drawn } = tested()

  expect(await drawn('call_3', 'cmod board reply th_card "Build"', '#th_card-abc\n', true)).toContain('raw command')

  expect(await drawn('call_1', 'cmod board read th_card', '#th_card  cmod · 1d\n')).toContain('raw command')
  expect(await drawn('call_2', 'ls', '#th_card-abc\n')).toContain('raw command')
})
