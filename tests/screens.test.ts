import { expect, test } from 'bun:test'
import { defineMod, Prompt, Reply, ToolCall, ToolResult, type Message, type Pane } from '../node_modules/@cmodjs/core/mod.js'
import { slashCommand } from '../node_modules/@cmodjs/core/jobs/slash-command.js'
import { conversationMethods } from '../node_modules/@cmodjs/core/runtime/sessions.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { history, historyMemory, historySession } from '../src/screens/history.js'
import { settings, settingsMemory, settingsSession } from '../src/screens/settings.js'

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

const screensFolder = '/test/home/.local/share/cmod/data/cmod-claude-code/screens'

const settingsScreen = defineMod({
  name: 'cmod-claude-code',
  state: { session: settingsSession, memory: settingsMemory },

  setup(mod) {
    const view = settings(mod, () => pane.isShown)
    const pane: Pane = mod.panes.add({ id: 'sidebar', title: 'Sidebar', render: () => view.draw() })
    void view.start()
    mod.use(
      slashCommand({
        name: 'mods',
        description: 'Show Settings',
        immediate: true,
        reply: async ({ positionals }) => {
          void view.open(positionals[0])
          await pane.open()
        },
      }),
    )
  },
})

const changelog = '# Changelog\n\n## [Unreleased]\n\n- Watches two branches.\n\n## [0.2.0] - 2026-10-13\n\n- CI failures on your branch.\n\n## [0.1.0] - 2026-09-30\n\n- First.\n'

const rowsFor = (demo: string) => [
  { name: 'builtin@builtin', version: '', state: 'built into Claude Code', unsatisfied: [] },
  { name: 'cmod@cmod', version: '33.14.0', state: 'ready, runs cmod as a service of this computer', folder: '/plugins/cmod', dataFolder: '/data/cmod', services: ['cmod'], unsatisfied: [] },
  { name: 'demo@demo', version: '0.2.0', state: demo, folder: '/plugins/demo', dataFolder: '/data/demo', services: ['server'], unsatisfied: [] },
]

const failure = (index: number, more: object = {}) => ({ mod: 'other', id: `timer-${index}`, level: 'error', message: `Failure ${index}.`, details: `other 1.0.0, failure ${index}`, at: `2026-10-25T08:${String(index).padStart(2, '0')}:00.000Z`, session: 'older', count: 1, firstAt: '2026-10-25T08:00:00.000Z', versions: { mod: '1.0.0', cmod: '33.14.0', claudeCode: '2.1.357' }, ...more })

type Ran = { list: () => unknown; log: () => unknown; exit?: { readonly exitCode: number; readonly stderr: string } }

function testSettings(options: { readonly answers?: Partial<Ran>; readonly files?: Readonly<Record<string, string>>; readonly projectRoot?: string } = {}) {
  const answers: Ran = { list: () => rowsFor('ready'), log: () => [], ...options.answers }
  const tested = testMod(settingsScreen, {
    projectRoot: options.projectRoot ?? '/work/app',
    files: { '/plugins/demo/.claude-plugin/plugin.json': JSON.stringify({ name: 'demo', version: '0.2.0', description: 'A demo mod' }), ...options.files },
  })
  const ran: string[] = []
  tested.fakes.process.run = async (argv) => {
    const line = argv.map((word) => word.split('/').at(-1)).join(' ')
    ran.push(line)
    const isAct = !line.endsWith('--json')
    const stdout = line === 'cmod list --json' ? JSON.stringify(await answers.list()) : line === 'cmod log --json' ? JSON.stringify(await answers.log()) : ''
    return { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false, ...(isAct ? answers.exit : {}) }
  }
  tested.fakes.config.list = async () => [
    { key: 'demo.branch', label: 'Branch', kind: 'text', value: 'main', provider: { plugin: 'demo', tier: 'user' }, isLocked: false } as never,
    { key: 'demo.team', label: 'Team', kind: 'text', value: 'core', provider: { plugin: 'demo', tier: 'user' }, isLocked: true } as never,
  ]
  const shown = async () => {
    await tested.settle()
    return (await tested.shown.pane.lines()).join('\n')
  }
  const open = async (name = '') => {
    await tested.type(`/mods ${name}`.trim())
    return shown()
  }
  return { tested, answers, ran, shown, open }
}

test('Settings lists cmod and each mod with its version, and a press opens that mod as its own page, which All mods leaves', async () => {
  const { tested, open, shown } = testSettings()
  const list = await open()
  await tested.shown.pane.press('mod:demo')
  const page = await shown()
  await tested.shown.pane.press('back')
  const back = await shown()

  expect(list.split('\n').map((line) => line.trim())).toEqual(['cmod 33.14.0', 'demo 0.2.0'])
  expect(page).toContain('← All mods')
  expect(page).toContain('0.2.0 · A demo mod')
  expect(page).toContain('Turn off    Remove')
  expect(page).toContain('Runs as a service of this computer')
  expect(back).not.toContain('A demo mod')
})

test('Settings shows one row for each mod: the copy linked for the folder, else the one that is on, else the newest', async () => {
  const row = (name: string, version: string, state: string, projectPath?: string) => ({ name, version, state, folder: `/plugins/${version}`, dataFolder: '/data/x', unsatisfied: [], ...(projectPath === undefined ? {} : { projectPath }) })
  const { open } = testSettings({
    answers: {
      list: () => [
        row('linked@market', '1.0.0', 'ready'),
        row('linked@Developer-linked', '1.1.0', 'linked from /plugins/1.1.0, disabled'),
        row('linked@Developer-linked', '1.2.0', 'linked from /plugins/1.2.0, ready', '/work/app'),
        row('linked@Developer-linked', '1.3.0', 'linked from /plugins/1.3.0, ready', '/work/other'),
        row('running@one', '2.9.0', 'disabled'),
        row('running@two', '2.1.0', 'ready'),
        row('stopped@one', '3.9.0', 'disabled'),
        row('stopped@two', '3.10.0', 'disabled'),
      ],
    },
  })
  const list = await open()

  expect(list.split('\n').map((line) => line.trim())).toEqual(['linked 1.2.0', 'running 2.1.0', '○ stopped off'])
})

test('Settings marks a mod that is off, and Turn on runs cmod enable and shows it on', async () => {
  let state = 'disabled'
  const { tested, open, shown, ran } = testSettings({ answers: { list: () => rowsFor(state) } })
  const off = await open('demo')
  state = 'ready'
  await tested.shown.pane.press('turn')
  const on = await shown()

  expect(off).toContain('Off: Claude Code does not load it.')
  expect(ran).toContain('cmod enable demo')
  expect(on).toContain('Turned demo on.')
  expect(on).not.toContain('Off:')
  expect(on).toContain('Turn off')
})

test('a command that fails says why in Settings, and the mod stays as it was', async () => {
  const { tested, open, shown } = testSettings({ answers: { exit: { exitCode: 1, stderr: 'cmod disable: demo is needed by other.\n' } } })
  await open('demo')
  await tested.shown.pane.press('turn')
  const page = await shown()

  expect(page.replaceAll(/[│\s]+/g, ' ')).toContain('demo is needed by other')
  expect(page).toContain('Turn off')
})

test('Remove asks first, Keep leaves the mod, and Remove runs cmod remove and goes back to the list', async () => {
  let rows = rowsFor('ready')
  const { tested, open, shown, ran } = testSettings({ answers: { list: () => rows } })
  await open('demo')
  await tested.shown.pane.press('remove')
  const asked = await shown()
  await tested.shown.pane.press('keep')
  const kept = await shown()
  await tested.shown.pane.press('remove')
  rows = rows.slice(0, 2)
  await tested.shown.pane.press('remove-confirmed')
  const removed = await shown()

  expect(asked.replaceAll(/[│\s]+/g, ' ')).toContain('Remove demo? Its uninstall step runs, and Claude Code deletes it.')
  expect(kept).not.toContain('Remove demo?')
  expect(ran.filter((line) => line === 'cmod remove demo')).toHaveLength(1)
  expect(removed).toContain('Removed demo.')
  expect(removed).not.toContain('demo 0.2.0')
})

test('an option saves through cmod options set, and one an organization locks takes no text', async () => {
  const { tested, open, shown, ran } = testSettings()
  const page = await open('demo')
  await tested.shown.pane.input('option:demo.branch', 'release')

  expect(page).toContain('Branch')
  expect(page).toContain('core · set by your organization')
  expect(await shown()).toContain('Saved Branch. demo reads it at its next start.')
  expect(ran).toContain('cmod options set demo branch release')
})

test('Settings shows the Changelog of the mod that is open, with the installed version marked, and none for a mod without one', async () => {
  const withOne = await testSettings({ files: { '/plugins/demo/CHANGELOG.md': changelog } }).open('demo')
  const without = await testSettings().open('demo')

  expect(withOne).toContain('0.2.0 · 2026-10-13 · installed')
  expect(withOne).toContain('CI failures on your branch.')
  expect(withOne).toContain('Unreleased')
  expect(without).not.toContain('Changelog')
})

test('the page of cmod has no Turn off or Remove, and shows the Log', async () => {
  const page = await testSettings().open('cmod')

  expect(page).not.toContain('Turn off')
  expect(page).not.toContain('Remove')
  expect(page).toContain('No mod has failed.')
})

test('the Log shows ten failures a page, newest first, with the versions, the repeats, and a warning marked', async () => {
  const failures = Array.from({ length: 25 }, (_, index) => failure(index)).toReversed()
  const { tested, open, shown } = testSettings({ answers: { log: () => [failure(30, { level: 'warning', count: 3 }), ...failures] } })
  const first = await open('cmod')
  await tested.shown.pane.press('Next')
  const second = await shown()

  const failuresIn = (page: string) => [...page.matchAll(/Failure (\d+)\./g)].map((found) => Number(found[1]))
  expect(failuresIn(first)).toEqual([30, 24, 23, 22, 21, 20, 19, 18, 17, 16])
  expect(first).toContain('other  warning')
  expect(first).toContain('3 times since')
  expect(first).toContain('mod 1.0.0')
  expect(first).toContain('1 of 3')
  expect(failuresIn(second)[0]).toBe(15)
})

test('a failure is copied whole, and Report asks Claude to report it', async () => {
  const { tested, open, shown } = testSettings({ answers: { log: () => [failure(1)] } })
  await open('cmod')
  await tested.shown.pane.press('copy:other/timer-1')
  const copied = await shown()
  await tested.shown.pane.press('report:other/timer-1')
  await tested.shown.pane.press('ask-claude:other/timer-1')
  await tested.settle()

  const texts = (name: string) => tested.calls.filter(({ call }) => call === name).map(({ args }) => (args[0] as { readonly text: string }).text)
  expect(copied).toContain('Copied the error.')
  expect(texts('ui.copy')[0]).toContain('other 1.0.0, failure 1')
  expect(texts('prompt.submit')[0]).toContain('other 1.0.0, failure 1')
})

test('a start reads the list only in a folder with no copy, and the next Settings draws the copy while the command runs', async () => {
  const first = testSettings()
  await first.tested.start()
  await first.tested.settle()
  const files = Object.fromEntries(
    await Promise.all(
      (await first.tested.fakes.fs.list?.(screensFolder) ?? []).map(async ({ name }) => [`${screensFolder}/${name}`, String(await first.tested.fakes.fs.read?.(`${screensFolder}/${name}`))] as const),
    ),
  )
  const again = testSettings({ files, answers: { list: () => new Promise(() => undefined) } })
  await again.tested.start()
  await again.tested.settle()
  const atStart = [...again.ran]
  const drawn = await again.open()

  expect(first.ran).toEqual(['cmod list --json'])
  expect(atStart).toEqual([])
  expect(drawn).toContain('demo 0.2.0')
  expect(again.ran).toContain('cmod list --json')
})

test('two folders each draw their own answer', async () => {
  const app = testSettings({ answers: { list: () => rowsFor('disabled') } })
  await app.open()
  const [kept] = (await app.tested.fakes.fs.list?.(screensFolder))?.filter(({ name }) => name.startsWith('mods-')) ?? []
  const text = String(await app.tested.fakes.fs.read?.(`${screensFolder}/${kept?.name}`))
  const other = testSettings({ projectRoot: '/work/other', files: { [`${screensFolder}/${kept?.name}`]: text }, answers: { list: () => new Promise(() => undefined) } })

  expect(await other.open()).toContain('Reading your mods…')
})

test('Settings says why the mods did not load', async () => {
  const { open } = testSettings({ answers: { list: () => Promise.reject(new Error('cmod is missing')) } })

  expect(await open()).toContain('The mods did not load: cmod is missing')
})
