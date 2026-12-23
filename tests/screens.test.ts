import { expect, test } from 'bun:test'
import { defineMod, Prompt, Reply, ToolCall, ToolResult, type Message, type Pane } from '../node_modules/@cmodjs/core/mod.js'
import { slashCommand } from '../node_modules/@cmodjs/core/jobs/slash-command.js'
import { conversationMethods } from '../node_modules/@cmodjs/core/runtime/sessions.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { history, historyMemory, historySession } from '../src/screens/history.js'

declare const Bun: { sleep(ms: number): Promise<void> }

type Tested = ReturnType<typeof testMod>

const historyScreen = defineMod({
  name: 'cmod-claude-code',
  state: { session: historySession, memory: historyMemory },

  setup(mod) {
    const view = history(mod, () => pane.isShown)
    const pane: Pane = mod.panes.add({ id: 'sidebar', title: 'Sidebar', render: () => view.draw() })
    mod.use(
      slashCommand({
        name: 'history',
        description: 'Show History',
        immediate: true,
        reply: async () => {
          view.refresh()
          await pane.open()
        },
      }),
    )
  },
})

async function conversation(tested: Tested) {
  await tested.start()
  await tested.add({ type: Prompt, text: 'set up the auth tests' })
  await tested.add({ type: Reply, text: 'Set up.' })
  await tested.endTurn()
  const [prompt] = await tested.add({ type: Prompt, text: 'fix the login bug' })
  const [read] = await tested.add({ type: ToolCall, callId: 'call-read', name: 'Read', input: { file_path: 'src/auth.ts' } })
  await tested.add({ type: ToolResult, callId: 'call-read', output: 'export function login() {}' })
  await tested.add({ type: ToolCall, callId: 'call-bash', name: 'Bash', input: { command: 'bun test' } })
  await tested.add({ type: ToolResult, callId: 'call-bash', output: '1 fail', isError: true })
  const [agent] = await tested.add({ type: ToolCall, callId: 'call-agent', name: 'Agent', input: { description: 'Find the callers' } })
  const task = await tested.startSubagent({ title: 'find every caller of refreshToken', agentType: 'Explore', openedBy: 'call-agent' })
  await tested.add({ type: Prompt, text: 'Find every caller of refreshToken.', from: { type: 'engine' } }, { task })
  await tested.add({ type: ToolCall, callId: 'call-grep', name: 'Grep', input: { pattern: 'refreshToken' } }, { task })
  await tested.add({ type: Reply, text: 'Fixed the expired token check in auth.ts.' })
  if (prompt === undefined || read === undefined || agent === undefined) throw new Error('The test kit added no message.')
  return { prompt: prompt.id, read: read.id, agent: agent.id }
}

async function historyLines(tested: Tested): Promise<string> {
  await tested.settle()
  await tested.shown.pane.lines()
  await tested.settle()
  return (await tested.shown.pane.lines()).join('\n')
}

async function shownHistory() {
  const tested = testMod(historyScreen)
  const ids = await conversation(tested)
  await tested.type('/history')
  return { tested, ids, drawn: await historyLines(tested) }
}

const rowOf = (drawn: string, text: string | RegExp) => drawn.split('\n').findIndex((row) => (typeof text === 'string' ? row.includes(text) : text.test(row)))

test('History shows the newest prompt first with its time, each closed to one line, and opening one shows what Claude did, with a subagent under the call that started it', async () => {
  const { tested, ids, drawn: closed } = await shownHistory()
  await tested.shown.pane.press(`history:${ids.prompt}:toggle`)
  await historyLines(tested)
  await tested.shown.pane.press(`history:${ids.agent}:toggle`)
  const opened = await historyLines(tested)

  expect(rowOf(closed, /▸ fix the login bug +\d\d:\d\d +Working/)).toBeGreaterThan(-1)
  expect(rowOf(closed, /▸ fix the login bug/)).toBeLessThan(rowOf(closed, /▸ set up the auth tests +\d\d:\d\d/))
  expect(closed).not.toContain('Read src/auth.ts')
  expect(opened).toContain('Read src/auth.ts')
  expect(opened).toContain('● Bash bun test')
  expect(opened).toMatch(/▸ Explore find every caller of refreshToken +Working/)
  expect(opened).toContain('Claude Fixed the expired token check in auth.ts.')
  expect(opened).not.toContain('Set up.')
})

test('History shows a prompt the person sends while it is open above the ones before it, and reads only the messages after the last one it holds', async () => {
  const { tested, ids } = await shownHistory()
  await tested.shown.pane.press(`history:${ids.prompt}:toggle`)
  await historyLines(tested)
  await tested.add({ type: Prompt, text: 'add a regression test' })
  await Bun.sleep(1100)
  const drawn = await historyLines(tested)

  expect(rowOf(drawn, 'add a regression test')).toBeGreaterThan(-1)
  expect(rowOf(drawn, 'add a regression test')).toBeLessThan(rowOf(drawn, 'fix the login bug'))
  expect(drawn.split('Read src/auth.ts').length).toBe(2)
  const reads = tested.calls.flatMap(({ call, args }) => {
    const [asked] = args as readonly [{ readonly method?: string; readonly input?: { readonly task?: string; readonly after?: string } }]
    return call === 'cmod.call' && asked.method === conversationMethods.messages && asked.input?.task === undefined ? [asked.input?.after] : []
  })
  expect(reads.length).toBeGreaterThan(1)
  expect(reads.map((after) => after === undefined)).toEqual(reads.map((_, index) => index === 0))
})

test('pressing a row of History scrolls the conversation to that message', async () => {
  const { tested, ids } = await shownHistory()
  const scrolled: unknown[] = []
  tested.fakes.ui.scroll = async (request) => (scrolled.push(request), {})
  await tested.shown.pane.press(`history:${ids.prompt}:toggle`)
  await historyLines(tested)

  await tested.shown.pane.press(`history:${ids.read}`)

  expect(scrolled).toEqual([{ to: { requestId: ids.read }, block: 'start' }])
})

test('Find keeps the prompts that hold a match, and opens them down to the rows that match', async () => {
  const { tested } = await shownHistory()

  await tested.shown.pane.input('history:find', 'refreshtoken')
  const found = await historyLines(tested)
  await tested.shown.pane.input('history:find', 'nothing like this')
  const none = await historyLines(tested)

  expect(found).toContain('fix the login bug')
  expect(found).toContain('Explore find every caller of refreshToken')
  expect(found).toContain('Grep refreshToken')
  expect(found).not.toContain('set up the auth tests')
  expect(found).not.toContain('Read src/auth.ts')
  expect(none).toContain('No prompt matches.')
})

test('History shows the newest 50 prompts, and Show earlier adds the ones before them', async () => {
  const tested = testMod(historyScreen)
  await tested.start()
  for (let index = 0; index < 55; index += 1) {
    await tested.add({ type: Prompt, text: `prompt number ${index}.` })
    await tested.endTurn({ answer: '' })
  }
  await tested.type('/history')
  const first = await historyLines(tested)

  await tested.shown.pane.press('history:earlier')
  const all = await historyLines(tested)

  expect(first).toContain('prompt number 54.')
  expect(first).toContain('prompt number 5.')
  expect(first).not.toContain('prompt number 4.')
  expect(first).toContain('Show 5 earlier')
  expect(all).toContain('prompt number 0.')
  expect(all).not.toContain('earlier')
})

test('a History whose read failed shows the conversation once Try again reads it', async () => {
  const tested = testMod(historyScreen)
  await conversation(tested)
  const { call } = tested.fakes.cmod
  tested.fakes.cmod.call = async (asked) => {
    if (asked.method === conversationMethods.turns) throw new Error('the index is busy')
    return call?.(asked)
  }
  await tested.type('/history')
  const failed = await historyLines(tested)
  tested.fakes.cmod.call = call

  await tested.shown.pane.press('history:retry')

  expect(failed).toContain('The conversation did not load: the index is busy')
  expect(await historyLines(tested)).toContain('fix the login bug')
})

test('History shows each row once when a read that failed answers after the next one', async () => {
  const tested = testMod(historyScreen)
  const ids = await conversation(tested)
  const { call } = tested.fakes.cmod
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  let isFirst = true
  tested.fakes.cmod.call = async (asked) => {
    if (isFirst && asked.method === conversationMethods.turns) throw new Error('the index is busy')
    if (isFirst && asked.method === conversationMethods.messages) {
      isFirst = false
      await held
    }
    return call?.(asked)
  }
  await tested.type('/history')
  await tested.shown.pane.lines()
  await tested.shown.pane.press('history:retry')
  release()
  await historyLines(tested)
  await tested.add({ type: Reply, text: 'Pushed the fix.' })
  await historyLines(tested)
  await tested.shown.pane.press(`history:${ids.prompt}:toggle`)

  expect((await historyLines(tested)).split('Read src/auth.ts').length).toBe(2)
})

test('History shows the rows in the order they happened when a read brings an earlier one late', async () => {
  const tested = testMod(historyScreen)
  const ids = await conversation(tested)
  const { call } = tested.fakes.cmod
  let isLate = true
  tested.fakes.cmod.call = async (asked) => {
    const answer = await call?.(asked)
    if (asked.method !== conversationMethods.messages || (asked.input as { readonly task?: string }).task !== undefined) return answer
    if (isLate) return (answer as readonly Message[]).filter(({ id }) => id !== ids.read)
    return call?.({ ...asked, input: { session: 'test-session' } })
  }
  await tested.type('/history')
  await historyLines(tested)
  isLate = false
  await tested.add({ type: Reply, text: 'Pushed the fix.' })
  await historyLines(tested)
  await tested.shown.pane.press(`history:${ids.prompt}:toggle`)
  const drawn = await historyLines(tested)

  expect(rowOf(drawn, 'Read src/auth.ts')).toBeGreaterThan(-1)
  expect(rowOf(drawn, 'Read src/auth.ts')).toBeLessThan(rowOf(drawn, 'Bash bun test'))
})
