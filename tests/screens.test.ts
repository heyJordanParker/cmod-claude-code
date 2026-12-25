import { expect, test } from 'bun:test'
import { AbovePrompt, BelowPrompt, Dashboard, defineMod, Prompt, Reply, ToolCall, ToolResult, TurnEnd, Working, type Message, type ModAsk, type ModRow, type Pane, type WidgetInit } from '../node_modules/@cmodjs/core/mod.js'
import { slashCommand } from '../node_modules/@cmodjs/core/jobs/slash-command.js'
import { conversationMethods } from '../node_modules/@cmodjs/core/runtime/sessions.js'
import { elements, findElement, rowsOf } from '../node_modules/@cmodjs/core/testing/fake-elements.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { Box, Button, elementData, Text } from '../node_modules/@cmodjs/core/ui/elements.js'
import { machinesMemory } from '../src/anyhost/machines.js'
import { follow } from '../src/follow.js'
import { resultsMemory } from '../src/rulebook/results.js'
import { history, historyMemory, historySession } from '../src/screens/history.js'
import { followReloads, notices } from '../src/screens/notices.js'
import { screens } from '../src/screens/screens.js'
import { settings, settingsMemory, settingsSession } from '../src/screens/settings.js'
import { sidebarSession } from '../src/screens/sidebar.js'
import { steps, stepsMemory } from '../src/screens/steps.js'
import { followBands, widgetsMemory, widgetsSession } from '../src/screens/widgets.js'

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
    const view = settings(mod, () => pane.isShown, () => Text({ children: 'No widgets' }))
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

const row = (name: string, version: string, more: Partial<ModRow> = {}): ModRow => ({ name, version, state: 'ready', unsatisfied: [], isEnabled: true, isLinked: false, isRemoved: false, hotkeys: [], webApps: [], changedAt: null, buildError: null, needsCmod: null, uninstallError: null, folder: `/plugins/${name.split('@')[0]}`, dataFolder: `/data/${name.split('@')[0]}`, ...more })

const { folder: _folder, dataFolder: _dataFolder, ...builtIn } = row('builtin@builtin', '', { state: 'built into Claude Code' })

const rowsFor = (demo: Partial<ModRow> = {}): readonly ModRow[] => [builtIn, row('cmod@cmod', '33.14.0', { services: ['cmod'] }), row('demo@demo', '0.2.0', { services: ['server'], ...demo })]

const preferences = [
  { name: 'showsInstalledModErrors', title: 'Show errors from installed mods', value: false },
  { name: 'servesTailnet', title: 'Open web apps from your other devices, through Tailscale', value: true },
]

const failure = (index: number, more: object = {}) => ({ mod: 'other', id: `timer-${index}`, level: 'error', message: `Failure ${index}.`, details: `other 1.0.0, failure ${index}`, at: `2026-10-25T08:${String(index).padStart(2, '0')}:00.000Z`, session: 'older', count: 1, firstAt: '2026-10-25T08:00:00.000Z', versions: { mod: '1.0.0', cmod: '33.14.0', claudeCode: '2.1.357' }, ...more })

type Ran = { list: () => readonly ModRow[] | Promise<readonly ModRow[]>; log: () => unknown; exit?: { readonly exitCode: number; readonly stderr: string } }

function testSettings(options: { readonly answers?: Partial<Ran>; readonly files?: Readonly<Record<string, string>>; readonly projectRoot?: string } = {}) {
  const answers: Ran = { list: () => rowsFor(), log: () => [], ...options.answers }
  const listed: string[] = []
  let preferred = preferences
  const tested = testMod(settingsScreen, {
    projectRoot: options.projectRoot ?? '/work/app',
    providers: [{ name: 'cmod/Mods', mod: 'cmod', program: 'cmod', methods: { list: async () => (listed.push('list'), [...(await answers.list())]) } }],
    files: { '/plugins/demo/.claude-plugin/plugin.json': JSON.stringify({ name: 'demo', version: '0.2.0', description: 'A demo mod' }), ...options.files },
  })
  const ran: string[] = []
  tested.fakes.process.run = async (argv) => {
    const line = argv.map((word) => word.split('/').at(-1)).join(' ')
    ran.push(line)
    const isAct = !line.endsWith('--json')
    if (line.startsWith('cmod preferences set')) preferred = preferred.map((each) => (line.includes(each.name) ? { ...each, value: line.endsWith('true') } : each))
    const stdout = line === 'cmod preferences --json' ? JSON.stringify(preferred) : line === 'cmod log --json' ? JSON.stringify(await answers.log()) : ''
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
  return { tested, answers, ran, listed, shown, open }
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
  const { open } = testSettings({
    answers: {
      list: () => [
        row('linked@market', '1.0.0'),
        row('linked@Developer-linked', '1.1.0', { isLinked: true, isEnabled: false }),
        row('linked@Developer-linked', '1.2.0', { isLinked: true, projectPath: '/work/app' }),
        row('linked@Developer-linked', '1.3.0', { isLinked: true, projectPath: '/work/other' }),
        row('running@one', '2.9.0', { isEnabled: false }),
        row('running@two', '2.1.0'),
        row('stopped@one', '3.9.0', { isEnabled: false }),
        row('stopped@two', '3.10.0', { isEnabled: false }),
      ],
    },
  })
  const list = await open()

  expect(list.split('\n').map((line) => line.trim())).toEqual(['linked 1.2.0', 'running 2.1.0', '○ stopped off'])
})

test('Settings marks a mod that is off, and Turn on runs cmod enable and shows it on', async () => {
  let isEnabled = false
  const { tested, open, shown, ran } = testSettings({ answers: { list: () => rowsFor({ isEnabled }) } })
  const off = await open('demo')
  isEnabled = true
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
  let rows = rowsFor()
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
  const atStart = [...again.listed]
  const drawn = await again.open()

  expect(first.listed).toEqual(['list'])
  expect(atStart).toEqual([])
  expect(drawn).toContain('demo 0.2.0')
  expect(again.listed).toEqual(['list'])
})

test('two folders each draw their own answer', async () => {
  const app = testSettings({ answers: { list: () => rowsFor({ isEnabled: false }) } })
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

test('Settings lists the hotkeys of a mod, and one typed into its field is bound', async () => {
  const hotkeys = [
    { name: 'open', title: 'Open the demo', combo: 'meta+d', default: 'meta+d' },
    { name: 'close', title: 'Close the demo', combo: null, default: null },
  ]
  const { tested, open, shown, ran } = testSettings({ answers: { list: () => rowsFor({ hotkeys }) } })
  const page = await open('demo')
  await tested.shown.pane.input('hotkey:close', ' meta+k ')

  expect(page).toContain('Open the demo')
  expect(page).toContain('meta+d')
  expect(page).toContain('Close the demo')
  expect(ran).toContain('cmod hotkeys set demo close meta+k')
  expect(await shown()).toContain('Bound meta+k to Close the demo.')
})

test('the page of cmod turns a preference on, and the page of another mod shows none', async () => {
  const { tested, open, shown, ran } = testSettings()
  const other = await open('demo')
  const page = await open('cmod')
  await tested.shown.pane.press('toggle:Show errors from installed mods')

  expect(other).not.toContain('Show errors from installed mods')
  expect(page).toContain('[ ] Show errors from installed mods')
  expect(page).toContain('[x] Open web apps from your other devices, through Tailscale')
  expect(ran).toContain('cmod preferences set showsInstalledModErrors true')
  expect(await shown()).toContain('[x] Show errors from installed mods')
})

test('Settings shows where each web app opens on other devices, or why it does not', async () => {
  const webApps = [
    { program: 'board', url: 'https://mac.tail.ts.net:8443', reason: null },
    { program: 'graph', url: null, reason: 'Tailscale is off' },
    { program: 'quiet', url: null, reason: null },
  ]
  const page = await testSettings({ answers: { list: () => rowsFor({ webApps }) } }).open('demo')

  expect(page).toContain('board opens from your other devices at https://mac.tail.ts.net:8443')
  expect(page).toContain('graph is not on your tailnet: Tailscale is off')
  expect(page).not.toContain('quiet')
})

const cmodCalls = (tested: Pick<Tested, 'fakes'>, answers: Readonly<Record<string, (input: { readonly name: string }) => unknown>>) => {
  const asked: string[] = []
  const { call } = tested.fakes.cmod
  tested.fakes.cmod.call = async (request) => {
    const answer = request.to === 'cmod' ? answers[request.method] : undefined
    if (answer === undefined) return call?.(request)
    asked.push(request.method)
    return answer(request.input as never)
  }
  return asked
}

test('Settings asks every other mod for its setup steps, and never this one, whose own call would wait for itself', async () => {
  const { tested, open } = testSettings({ answers: { list: () => [...rowsFor(), row('cmod-claude-code@market', '0.7.3')] } })
  const names: string[] = []
  cmodCalls(tested, { 'cmod:modPendingSteps': ({ name }) => (names.push(name), []) })
  await open()

  expect(names).toEqual(['demo'])
})

test('a mod with setup left says so in Settings, Finish setup makes it ask, and the note goes once the step closes', async () => {
  const { tested, open, shown } = testSettings()
  let left = ['Sign in', 'Pick a team']
  const asked = cmodCalls(tested, { 'cmod:modPendingSteps': () => left, 'cmod:modFinishSteps': () => [{ mod: 'demo', asks: 'step', is: 'opened' }], 'cmod:closeStep': () => [{ mod: 'demo', asks: 'step', is: 'closed' }] })
  const page = await open('demo')
  await tested.shown.pane.press('finish')
  left = []
  await tellAsk(tested, { mod: 'demo', asks: 'step', is: 'closed' })

  expect(page).toContain('Needs setup: Sign in, Pick a team')
  expect(asked).toContain('cmod:modFinishSteps')
  expect(await shown()).not.toContain('Needs setup')
})

const tellAsk = async (tested: Pick<Tested, 'fire' | 'settle'>, asked: ModAsk) => {
  await tested.fire('cmod.call', { to: 'cmod-claude-code', method: 'cmod:asked', input: asked, caller: 'cmod' })
  await tested.settle()
}

const stepsScreen = defineMod({
  name: 'cmod-claude-code',
  state: { memory: { ...stepsMemory, opened: null as string | null, settings: null as string | null } },

  setup(mod) {
    const { memory } = mod.state
    const view = steps(mod, { opened: (name) => void (memory.opened = name), closed: () => void (memory.opened = null), settings: (name) => void (memory.settings = name) })
    const pane: Pane = mod.panes.add({
      id: 'sidebar',
      title: 'Sidebar',
      render: (_own, { bodyColumns, isFocused, surface }) => (memory.opened === null ? Text({ children: `Settings of ${memory.settings}` }) : view.draw(memory.opened, { columns: bodyColumns, isFocused, surface })),
    })
    void view.start()
    mod.use(slashCommand({ name: 'show', description: 'Show', immediate: true, reply: () => pane.open() }))
  },
})

function testSteps(open: readonly string[] = []) {
  const tested = testMod(stepsScreen)
  const demo = { text: 'Sign in with GitHub', pressed: 0 }
  cmodCalls(tested, {
    'cmod:openSteps': () => open,
    'cmod:drawStep': ({ name }) => ({ draw: 7, tree: elementData(Box({ children: [Text({ children: `${name}: ${demo.text}` }), Button({ key: 'next', label: 'Next', onPress: () => undefined })] }), () => 0) }),
    'cmod:pressStep': () => ((demo.pressed += 1), []),
  })
  const shown = async () => {
    await tested.settle()
    await tested.shown.pane.lines()
    await tested.settle()
    return (await tested.shown.pane.lines()).join('\n')
  }
  return { tested, demo, shown }
}

test('a setup step that opens is drawn, drawn again when it changes, and gone when it closes', async () => {
  const { tested, demo, shown } = testSteps()
  await tested.type('/show')
  await tellAsk(tested, { mod: 'demo', asks: 'step', is: 'opened' })
  const opened = await shown()
  demo.text = 'Finish Sign in first.'
  await tellAsk(tested, { mod: 'demo', asks: 'step', is: 'changed' })
  const changed = await shown()
  await tellAsk(tested, { mod: 'demo', asks: 'step', is: 'closed' })

  expect(opened).toContain('demo: Sign in with GitHub')
  expect(changed).toContain('demo: Finish Sign in first.')
  expect(changed).not.toContain('Sign in with GitHub')
  expect(await shown()).not.toContain('demo:')
})

test('a setup step that opened before this mod started is drawn', async () => {
  const { tested, shown } = testSteps(['demo'])
  await tested.type('/show')

  expect(await shown()).toContain('demo: Sign in with GitHub')
})

test('a mod that asks for Settings opens them on that mod', async () => {
  const { tested, shown } = testSteps()
  await tested.type('/show')
  await tellAsk(tested, { mod: 'demo', asks: 'settings' })

  expect(await shown()).toContain('Settings of demo')
})

const noticesScreen = defineMod({ name: 'cmod-claude-code', setup: (mod) => notices(mod) })

const hooks: ((claude: unknown, e: object, next: (e: object) => object) => unknown)[] = []

followReloads(((_event: string, _matcher: object, hook: (typeof hooks)[number]) => void hooks.push(hook)) as never)

async function testNotices(first: readonly ModRow[], failures = 0) {
  let rows = first
  let left = failures
  const provider = { name: 'cmod/Mods', mod: 'cmod', program: 'cmod', methods: { list: () => (left-- > 0 ? Promise.reject(new Error('cmod serve starts')) : rows) } } as const
  const tested = testMod(noticesScreen, { projectRoot: '/work/app', providers: [provider] })
  const ran: string[] = []
  tested.fakes.process.run = async (argv) => (ran.push(argv.map((word) => word.split('/').at(-1)).join(' ')), { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false })
  await tested.start()
  await tested.settle()
  const change = async (next: readonly ModRow[]) => {
    rows = next
    await tested.providers[0]?.tell('Change', { folder: '/work/app' })
    await tested.settle()
  }
  const toasts = () => tested.shown.toasts.filter(({ message }) => message !== 'Installed').map(({ message, description }) => (description === undefined ? message : `${message}: ${description}`))
  return { tested, ran, change, toasts }
}

test('one Plugins changed toast names what changed since the session loaded its plugins, and goes when it changes back', async () => {
  const { change, toasts } = await testNotices(rowsFor())
  const atStart = toasts()
  await change([...rowsFor({ version: '0.3.0' }), row('new@market', '1.0.0')])
  const changed = toasts()
  await change([row('cmod@cmod', '34.0.0'), row('a@m', '1'), row('b@m', '1'), row('c@m', '1')])
  const many = toasts()
  await change(rowsFor())

  expect(atStart).toEqual([])
  expect(changed).toEqual(['Plugins changed: demo updated to 0.3.0, new turned on. Reload to use them in this session.'])
  expect(many).toEqual(['Plugins changed: 5 plugins changed. Reload to use them in this session.'])
  expect(toasts()).toEqual([])
})

test('a linked mod whose new build the session has not loaded is named in the toast, and its new version alone is not', async () => {
  const linked = (version: string) => rowsFor({ isLinked: true, version })
  const { tested, change, toasts } = await testNotices(linked('0.2.0'))
  let stale: readonly string[] = []
  cmodCalls(tested, { 'cmod:needsReload': () => stale })
  await change(linked('0.3.0'))
  const loadedByItself = toasts()
  stale = ['demo']
  await tellAsk(tested, { mod: 'demo', asks: 'reload', is: 'opened' })
  const old = toasts()
  stale = []
  await tellAsk(tested, { mod: 'demo', asks: 'reload', is: 'closed' })

  expect(loadedByItself).toEqual([])
  expect(old).toEqual(['Plugins changed: demo changed. Reload to use them in this session.'])
  expect(toasts()).toEqual([])
})

test('a session whose first list failed reads it again, and tells what changed after that', async () => {
  const { change, toasts } = await testNotices(rowsFor(), 1)
  await Bun.sleep(1100)
  await change(rowsFor({ version: '0.3.0' }))

  expect(toasts()).toEqual(['Plugins changed: demo updated to 0.3.0. Reload to use them in this session.'])
})

test('a copy of a plugin for another project changes nothing in this session', async () => {
  const { change, toasts } = await testNotices(rowsFor())
  await change([...rowsFor(), row('demo@Developer-linked', '9.0.0', { isLinked: true, projectPath: '/work/other' })])

  expect(toasts()).toEqual([])
})

test('the Plugins changed toast goes once the session reloaded, by its command or by cmod', async () => {
  for (const text of ['<command-name>/reload-plugins</command-name>', '<local-command-caveat>cmod reloaded the plugins and skills.</local-command-caveat>']) {
    const { tested, change, toasts } = await testNotices(rowsFor())
    await change(rowsFor({ version: '0.3.0' }))
    const before = toasts()
    for (const hook of hooks) await hook({}, { door: 'command', message: { content: [{ type: 'text', text }] } }, () => ({}))
    await tested.settle()

    expect(before).toHaveLength(1)
    expect(toasts()).toEqual([])
  }
})

test('a linked mod that does not build says so with its error, and the toast goes once it builds', async () => {
  const { change, toasts } = await testNotices(rowsFor())
  await change(rowsFor({ buildError: 'src/mod.ts:4 is no JavaScript' }))
  const broken = toasts()
  await change(rowsFor())

  expect(broken).toEqual(['demo does not build: src/mod.ts:4 is no JavaScript'])
  expect(toasts()).toEqual([])
})

test('a mod that waits for a newer cmod says it is off, and one that did not uninstall says why', async () => {
  const { change, toasts } = await testNotices(rowsFor())
  await change(rowsFor({ needsCmod: 'demo needs cmod 36.0.0' }))
  const off = toasts()
  await change(rowsFor({ uninstallError: 'the key is locked' }))

  expect(off).toEqual(['demo is off: demo needs cmod 36.0.0'])
  expect(toasts()).toEqual(['Could not uninstall demo: the key is locked'])
})

test('a removed mod says it is uninstalled once its uninstall step ran', async () => {
  const { change, toasts } = await testNotices([row('cmod@cmod', '33.14.0'), row('demo', '', { isEnabled: false, isRemoved: true })])
  const waiting = toasts()
  await change([row('cmod@cmod', '33.14.0')])

  expect(waiting).toEqual([])
  expect(toasts()).toEqual(['demo is uninstalled'])
})

async function pressToast(tested: Pick<Tested, 'fire' | 'settle'>, label: string) {
  const band = await tested.fire('ui.render', { surface: 'terminal', component: 'AbovePrompt', requestId: 'band', props: { hasSurvey: false }, viewport: { columns: 100, rows: 24 } } as never, { type: 'Text', children: ['>'] } as never)
  const button = findElement(band, 'Button', label)
  if (button === undefined) throw new Error(`No toast has the button ${label}.`)
  await (button['onPress'] as () => Promise<void>)()
  await tested.settle()
}

test('Reload in the toast reloads the session, and while a turn runs the toast says it waits for its end', async () => {
  const { tested, change, toasts } = await testNotices(rowsFor())
  const { call } = tested.fakes.cmod
  const asked: string[] = []
  tested.fakes.cmod.call = async (request) => {
    if (!JSON.stringify(request).includes('"reload"')) return call?.(request)
    asked.push('reload')
    return { runs: 'afterTurn' }
  }
  await change(rowsFor({ version: '0.3.0' }))
  await pressToast(tested, 'Reload')
  await change(rowsFor({ version: '0.4.0' }))
  const waiting = toasts()

  expect(asked).toEqual(['reload'])
  expect(waiting).toEqual(['Plugins changed: Reloads when this turn ends.'])
})

test('Retry in the toast of a mod that is off updates cmod', async () => {
  const { tested, ran, change } = await testNotices(rowsFor())
  await change(rowsFor({ needsCmod: 'demo needs cmod 36.0.0' }))
  await pressToast(tested, 'Retry')

  expect(ran).toContain('cmod update cmod')
})

test('a mod that stops building while Claude works is told once the turn ends', async () => {
  const { tested, change, toasts } = await testNotices(rowsFor())
  await tested.add({ type: Prompt, text: 'fix the build' })
  await change(rowsFor({ buildError: 'no JavaScript' }))
  const during = toasts()
  await tested.endTurn()
  await tested.settle()

  expect(during).toEqual([])
  expect(toasts()).toEqual(['demo does not build: no JavaScript'])
})

const label = (id: string, text: string, areas: WidgetInit['areas'], place: WidgetInit['place'] = {}): WidgetInit<ScreensTest> => ({ id, title: id, areas, place, render: () => Text({ children: text }) })

type ScreensTest = { readonly memory: { branch: string } }

const branch: WidgetInit<ScreensTest> = { id: 'branch', title: 'Branch', areas: [BelowPrompt, AbovePrompt, Dashboard], render: (mod) => Text({ children: mod.state.memory.branch }) }

const allScreens = (added: readonly WidgetInit<ScreensTest>[]) =>
  defineMod({
    name: 'cmod-claude-code',
    state: {
      session: { ...historySession, ...settingsSession, ...sidebarSession, ...widgetsSession },
      memory: { ...historyMemory, ...machinesMemory, ...resultsMemory, ...settingsMemory, ...stepsMemory, ...widgetsMemory, branch: 'main' },
    },

    setup(mod) {
      const shown = screens(mod)
      for (const widget of added) shown.widgets.add(widget)
      const roles = shown.views.add({ id: 'roles', title: 'Roles', render: (_mod, { columns }) => Text({ children: `Every role, ${columns} columns` }) })
      const accounts = shown.views.add({ id: 'accounts', title: 'Accounts', render: () => Text({ children: 'Combined usage' }) })
      follow(mod, 'anyhost/Machines', shown.sections.machines)
      follow(mod, 'rulebook/Results', shown.sections.results)
      void shown.start()
      const command = (name: string, reply: () => unknown) => mod.use(slashCommand({ name, description: name, immediate: true, reply: () => void reply() }))
      command('sidebar', shown.toggle)
      command('mods', shown.toggleSettings)
      command('history', () => shown.history.toggle({ focus: true }))
      command('machines', () => shown.machines.toggle({ focus: true }))
      command('rulebook', () => shown.results.toggle({ focus: true }))
      command('roles', () => roles.toggle({ focus: true }))
      command('accounts', () => accounts.toggle({ focus: true }))
      command('checkout', () => (mod.state.memory.branch = 'fix-login'))
    },
  })

const store = '/test/home/.local/share/cmod'

const placesFile = `${screensFolder}/widgets.json`

const placed = (areas: object, hidden: readonly string[] = []) => JSON.stringify({ areas: { abovePrompt: [], belowPrompt: [], working: [], turnEnd: [], dashboard: [], ...areas }, hidden })

const left = (...ids: readonly string[]) => [{ left: ids.map((id) => `cmod-claude-code/${id}`), right: [] }]

const ownWidgets = [branch, label('clock', '00:03', [BelowPrompt], { side: 'right' })]

function testScreens({ files = {}, open, added = ownWidgets }: { readonly files?: Readonly<Record<string, string>>; readonly open?: unknown; readonly added?: readonly WidgetInit<ScreensTest>[] } = {}) {
  const tested = testMod(allScreens(added), {
    projectRoot: '/work/app',
    files,
    providers: [
      { name: 'cmod/Mods', mod: 'cmod', program: 'cmod', methods: { list: () => [...rowsFor()] } },
      { name: 'anyhost/Machines', mod: 'anyhost', program: 'anyhost', methods: { machines: () => [{ id: 'mac-id', name: 'macbook', os: 'darwin', arch: 'arm64', isReached: true, seenAt: '2026-11-06T09:00:00.000Z', isHere: true }], candidates: () => [], adding: () => [], add: () => undefined, remove: () => undefined } },
      { name: 'rulebook/Results', mod: 'rulebook', program: 'rulebook', methods: { results: () => ({ status: 'failed', error: 'no rules' }) } },
    ],
  })
  tested.fakes.process.run = async (argv) => ({ exitCode: 0, stdout: argv.includes('preferences') ? JSON.stringify(preferences) : '[]', stderr: '', isStdoutTruncated: false, isStderrTruncated: false })
  const calls = cmodCalls(tested, { 'cmod:openSteps': () => [], 'cmod:closeStep': () => [], 'cmod:screens': () => open ?? { isDrawn: false, tabs: [], shown: 'dashboard' }, 'cmod:drawStep': () => ({ draw: 1, tree: elementData(Text({ children: 'Sign in with GitHub' }), () => 0) }) })
  const lines = async () => {
    await tested.settle()
    await tested.shown.pane.lines()
    await tested.settle()
    return tested.shown.pane.lines()
  }
  const band = async (component: string, props: object, below: string, requestId = component, columns = 44) => {
    await tested.start()
    await tested.settle()
    const drawn = await bandOf.draw?.(claude, { surface: 'terminal', component, requestId, props, viewport: { columns, rows: 24 } }, async () => elements.Text({ children: below }))
    return rowsOf(drawn as never, columns).map((row) => row.trimEnd())
  }
  const hint = () => band('PromptHint', { isDraft: false, isWorking: false, hint: '' }, '? for shortcuts')
  const hintWords = async () => (await hint()).map((row) => row.trim())
  return { tested, calls, lines, band, hint, hintWords }
}

const versions: Record<string, number> = {}

const claude = { state: { get: async ({ key }: { readonly key: string }) => ({ version: versions[key] ?? 0 }), set: async ({ key }: { readonly key: string }, version: number) => void (versions[key] = version) } }

const bandOf: { draw?: (...args: readonly unknown[]) => Promise<unknown> } = {}

followBands(((_event: string, _matcher: object, hook: never) => void (bandOf.draw = hook)) as never)

test('the Sidebar shows the Dashboard first, each open tab under its number, and Settings at the right end, and a press shows a tab without moving another', async () => {
  const { tested, lines } = testScreens()
  await tested.type('/roles')
  await tested.type('/machines')
  const machinesShown = await lines()
  await tested.shown.pane.press('tab:roles')
  const rolesShown = await lines()
  await tested.shown.pane.press('tab:dashboard')

  expect(machinesShown[1]).toBe(` 0: Dashboard  1: Roles  ×   2: Machines  ×${' '.repeat(25)}9: Settings`)
  expect(machinesShown.join('\n')).toContain('macbook')
  expect(rolesShown[1]).toBe(machinesShown[1] as string)
  expect(rolesShown.slice(4, 7)).toEqual([` ╭─ cmod-claude-code ${'─'.repeat(57)}╮`, ` │ Every role, 74 columns${' '.repeat(53)}│`, ` ╰${'─'.repeat(76)}╯`])
  expect(rolesShown.at(-1)).toBe(' ↑↓ scroll  tab move  esc hide')
  expect((await lines()).join('\n')).toContain('Nothing is on the Dashboard yet.')
})

test('each tab of the Sidebar draws its screen', async () => {
  const { tested, lines } = testScreens()
  await tested.add({ type: Prompt, text: 'fix the login bug' })
  await tested.endTurn()
  const drawn: Record<string, string> = {}
  for (const name of ['history', 'accounts', 'rulebook', 'machines', 'mods']) {
    await tested.type(`/${name}`)
    drawn[name] = (await lines()).join('\n')
  }

  expect(drawn['history']).toContain('fix the login bug')
  expect(drawn['accounts']).toContain('Combined usage')
  expect(drawn['rulebook']).toContain('rulebook failed: no rules')
  expect(drawn['machines']).toContain('[Add a machine]')
  expect(drawn['mods']).toContain('demo')
})

test('× closes a tab and shows the one beside it, and the last one takes the Sidebar with it', async () => {
  const { tested, lines } = testScreens()
  await tested.type('/roles')
  await tested.type('/accounts')
  await tested.shown.pane.press('close:accounts')
  const beside = (await lines()).join('\n')
  await tested.shown.pane.press('close:roles')

  expect(beside).toContain('Every role')
  expect(beside).not.toContain('Accounts')
  expect(tested.shown.openPanes.has('sidebar')).toBe(false)
})

test('a command shows the Sidebar on its tab and hides it again', async () => {
  const { tested, lines } = testScreens()
  await tested.type('/sidebar')
  const first = (await lines()).join('\n')
  await tested.type('/mods')
  const second = (await lines()).join('\n')
  await tested.type('/mods')

  expect(first).toContain('Nothing is on the Dashboard yet.')
  expect(second).toContain('demo')
  expect(tested.shown.openPanes.has('sidebar')).toBe(false)
})

test('a session keeps the tabs cmod had open and the one it showed, without the tabs of other mods', async () => {
  const { tested, lines } = testScreens({ open: { isDrawn: false, tabs: [{ mod: 'git', id: 'log', params: null }, { mod: 'cmod-claude-code', id: 'roles', params: null }, { mod: 'cmod', id: 'history', params: null }], shown: 'cmod-claude-code/roles' } })
  await tested.start()
  await tested.settle()
  await tested.type('/sidebar')
  const drawn = await lines()

  expect(drawn[1]).toBe(` 0: Dashboard  1: Roles  ×   2: History  ×${' '.repeat(26)}9: Settings`)
  expect(drawn.join('\n')).toContain('Every role')
})

test('the setup of a mod opens as a tab named for it, and × closes the step in that mod', async () => {
  const { tested, calls, lines } = testScreens()
  await tested.start()
  await tellAsk(tested, { mod: 'demo', asks: 'step', is: 'opened' })
  const drawn = await lines()
  await tested.shown.pane.press('close:setup:demo')

  expect(drawn[1]).toContain('1: Install demo  ×')
  expect(drawn.join('\n')).toContain('Sign in with GitHub')
  expect(calls).toContain('cmod:closeStep')
})

test('each widget stands where the person put it in cmod', async () => {
  const { tested, hintWords, lines } = testScreens({ files: { [`${store}/widgets.json`]: placed({ dashboard: left('branch') }) } })
  await tested.type('/sidebar')
  const drawn = await lines()

  expect(drawn.slice(4, 7)).toEqual([` ╭─ Widgets ${'─'.repeat(66)}╮`, ` │ main${' '.repeat(71)}│`, ` ╰${'─'.repeat(76)}╯`])
  expect(await hintWords()).toEqual(['? for shortcuts', '00:03'])
})

test('a widget nobody placed stands in the first row of its first place, and nothing is written', async () => {
  const { tested, hint } = testScreens()

  expect(await hint()).toEqual(['? for shortcuts', `main${' '.repeat(31)}00:03`])
  await expect(tested.fakes.fs.read!(placesFile)).rejects.toThrow('ENOENT')
})

test('a widget draws above the prompt, while Claude works, and under the turn that ended', async () => {
  const { tested, band } = testScreens({
    added: [
      label('above', 'ahead by 2', [AbovePrompt]),
      label('working', 'tests run', [Working]),
      { id: 'ended', title: 'Ended', areas: [TurnEnd], render: (_mod, context) => Text({ children: context.area === TurnEnd ? `answered: ${context.turn.prompt.text}` : '' }) },
    ],
  })
  await tested.add({ type: Prompt, text: 'fix the build' })
  await tested.endTurn()

  expect(await band('AbovePrompt', { hasSurvey: false, bodyColumns: 44 }, '')).toContain('ahead by 2')
  expect(await band('Spinner', {}, 'Thinking…')).toEqual(['Thinking…', 'tests run'])
  expect(await band('TurnDuration', {}, 'Worked for 3s', 'row-1')).toEqual(['Worked for 3s', 'answered: fix the build'])
  expect(await band('TurnDuration', {}, 'Worked for 9s', 'row-0')).toEqual(['Worked for 9s'])
})

test('Arrange widgets opens the Widgets of Settings, where a press moves a widget to the Dashboard', async () => {
  const { tested, lines, hintWords } = testScreens()
  await tested.type('/sidebar')
  await lines()
  await tested.shown.pane.press('arrange-widgets')
  const listed = (await lines()).join('\n')
  await tested.shown.pane.press('widget:cmod-claude-code/branch')
  await tested.shown.pane.press('move:down')
  await tested.shown.pane.press('move:down')
  await tested.shown.pane.press('tab:dashboard')

  expect(listed).toContain('Below the prompt')
  expect(listed).toContain("Claude Code's mode labels")
  expect((await lines()).join('\n')).toContain('│ main')
  expect(await hintWords()).toEqual(['? for shortcuts', '00:03'])
  expect(JSON.parse(await tested.fakes.fs.read!(placesFile) as string).areas.dashboard).toEqual(left('branch'))
})

test('a press in Widgets hides a widget and shows it again, and moves it along its row and to the row above the prompt', async () => {
  const { tested, lines, hintWords, band } = testScreens()
  await tested.type('/mods')
  await lines()
  await tested.shown.pane.press('mod:cmod')
  await tested.shown.pane.press('widget:cmod-claude-code/branch')
  const press = async (key: string) => {
    await tested.shown.pane.press(key)
    return hintWords()
  }

  expect(await press('hide')).toEqual(['? for shortcuts', '00:03'])
  expect(await press('hide')).toEqual(['? for shortcuts', `main${' '.repeat(31)}00:03`])
  expect(await press('move:right')).toEqual(['? for shortcuts', 'main  00:03'])
  expect(await press('move:up')).toEqual(['? for shortcuts', '00:03'])
  expect((await band('AbovePrompt', { hasSurvey: false, bodyColumns: 44 }, '')).at(-1)?.trim()).toBe('main')
})

test("hiding Claude Code's hint puts the widgets beside its permission mode, and hiding its mode labels draws none", async () => {
  const { hint, band } = testScreens({ files: { [placesFile]: placed({ belowPrompt: left('branch') }, ['claude/hint', 'claude/modes']) } })

  expect(await hint()).toEqual(['main  00:03'])
  expect(await band('SessionMode', { modes: ['auto mode on'] }, 'auto mode on')).toEqual([])
})

test('a widget moved in another session moves here', async () => {
  const { tested, hint } = testScreens()
  const ticks: (() => void)[] = []
  tested.fakes.clock.every = (_ms, run) => (ticks.push(run), { cancel: () => undefined })
  await hint()
  await tested.fakes.fs.write!(placesFile, placed({ belowPrompt: left('clock', 'branch') }))
  for (const tick of ticks) tick()
  await tested.settle()

  expect(await hint()).toEqual(['? for shortcuts', '00:03  main'])
})

test('a widget that changes draws only its own row again, and a change it does not show draws none', async () => {
  const { tested, hint } = testScreens()
  await hint()
  for (const component of ['PromptHint', 'AbovePrompt']) await bandOf.draw?.(claude, { surface: 'terminal', component, requestId: component, props: { hasSurvey: false, bodyColumns: 44 }, viewport: { columns: 44, rows: 24 } }, async () => elements.Text({ children: '' }))
  await tested.settle()
  const before = { ...versions }
  await tested.type('/roles')
  await tested.settle()
  const unchanged = { ...versions }
  await tested.type('/checkout')
  await tested.settle()

  expect(unchanged).toEqual(before)
  expect(versions).toEqual({ ...before, PromptHint: (before['PromptHint'] ?? 0) + 1 })
})
