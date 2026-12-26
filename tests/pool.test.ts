import { expect, test } from 'bun:test'
import { BelowPrompt, providers } from '../node_modules/@cmodjs/core/mod.js'
import { partMethods } from '../node_modules/@cmodjs/core/runtime/ui.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'
import { contextHidden } from './layout.js'
import { barSections } from '../src/oneclaude/pool-bar.js'
import { factText, lineOf } from '../src/oneclaude/pool-line.js'
import { clockOf, FRAME_MS } from '../src/oneclaude/status.js'
import type { Breakdown, PoolView, Status, UsageTable } from '../types/index.js'
import { clockOf as handClock } from './clock.js'

const now = '2026-10-15T16:00:00Z'

const status: Status = {
  version: '0.1.0',
  now,
  pool: { used: 0.58, even: 0.67, pace: -0.09, next_refill: '2026-10-17T16:00:00Z', refill_gain: 0.11, agents: 14, accounts: 3, known: 2, limit_reached: false },
  accounts: [
    { name: 'turing', auth_index: 't1', plan: 'default_claude_max_20x', known: true, used: 0.4, resets_at: '2026-10-21T16:00:00Z', projected: false, empty: false, signed_out: false, agents: { opus: 9, haiku: 2 }, limits: { opus: 19, sonnet: 19, haiku: 19, fable: 6 } },
    { name: 'lamport', auth_index: 'l1', known: true, used: 1, resets_at: '2026-10-15T19:00:00Z', projected: false, empty: true, signed_out: false, agents: {}, limits: { opus: 19, sonnet: 19, haiku: 19, fable: 6 } },
    { name: 'jarvis', auth_index: 'j1', known: false, used: 0, projected: false, empty: false, signed_out: true, agents: {}, limits: { opus: 19, sonnet: 19, haiku: 19, fable: 6 } },
  ],
  codex: [{ name: 'ada', known: true, used: 0.3, resets_at: '2026-10-16T21:30:00Z', projected: false, empty: false }],
  log: [
    { at: '2026-10-15T13:00:00Z', level: 'WARN', text: 'Anthropic rate limited turing (429).' },
    { at: '2026-10-15T15:30:00Z', level: 'INFO', text: "oneclaude cleared the proxy's blocks on lamport, set after a 404 for Opus 5.5." },
  ],
}

function withPool(view: { current: PoolView }, acted: string[] = []) {
  return testMod(cmodClaudeCode, {
    files: contextHidden,
    providers: [
      {
        name: 'oneclaude/Pool',
        mod: 'oneclaude',
        program: 'oneclaude',
        methods: {
          status: () => view.current,
          usage: () => null,
          retry: ({ account }: { readonly account: string }) => void acted.push(`retry ${account}`),
          reset: ({ account }: { readonly account: string }) => void acted.push(`reset ${account}`),
          openPanel: ({ page }: { readonly page: string }) => void acted.push(`open ${page}`),
          optimizePrompt: () => ({ text: 'Optimize.' }),
        },
      },
    ],
  })
}

test("the line below the prompt shows the pool's bar, usage, pace, and what needs the person, with + to open Accounts", async () => {
  const tested = withPool({ current: { reading: { status, blocks: {} }, problem: null } })
  await tested.start()
  await tested.settle()
  const line = (await tested.lines(BelowPrompt)).join('\n')

  expect(line).toContain('58% · 9% under pace this week · 9% under pace now · next refill in 2d · 14 agents')
  expect(line).toContain('· 1 account signed out')
  expect(line).toMatch(/\[ \+ \]/)
})

for (const [used, even, words, color] of [
  [0.5, 0.67, '50% · 17% under pace this week', undefined],
  [0.7, 0.67, '70% · 3% over pace this week', undefined],
  [0.57, 0.35, '57% · 22% over pace this week', 'warning'],
  [0.62, 0.35, '62% · 27% over pace this week', 'error'],
] as const) {
  test(`the line reads "${words}" while nothing is spent now, and its bar passes an even pace in ${color ?? 'its own color'}`, () => {
    const line = lineOf({ status: { ...status, pool: { ...status.pool, used, even, pace: -1 } }, blocks: {} }, null, undefined)
    if (line.kind !== 'pool') throw new Error('The line draws no pool.')

    expect(factText(line.facts)).toStartWith(`${words} · 100% under pace now · next refill in 2d`)
    const [upToEven, beyond] = barSections(line.bar, line.ahead)
    expect(upToEven).toMatchObject({ tone: 'neutral' })
    expect(beyond).toMatchObject(color === undefined ? { tone: 'neutral' } : { color })
  })
}

test('the line names the problem oneclaude reports while the pool answers nothing', async () => {
  const tested = withPool({ current: { reading: null, problem: 'proxy-down' } })
  await tested.start()
  await tested.settle()

  expect((await tested.lines(BelowPrompt)).join('\n')).toContain('oneclaude: proxy unreachable')
})

// The usage line with its clock in the test's hands: pass(ms) runs the timer of
// that length, and rest tells the mod what the cmod plugin tells it when nobody
// looks at the session.
async function paced() {
  const view: { current: PoolView } = { current: { reading: { status, blocks: {} }, problem: null } }
  const tested = withPool(view)
  const { pass, periods } = handClock(tested)
  await tested.start()
  await tested.settle()
  // The mod hears a change some time after it was told, and settle does not wait for it. This listener hears it right after the mod does.
  const [pool] = await providers('oneclaude/Pool')
  let heard = () => undefined as void
  pool?.onChange(() => heard())
  // A provider answers a call once it knows each listener sent before it, so the first change told is heard.
  await pool?.status()
  const told = async (used: number) => {
    const isHeard = new Promise<void>((done) => (heard = done))
    view.current = { reading: { status: { ...status, pool: { ...status.pool, used } }, blocks: {} }, problem: null }
    tested.providers[0].tell('Change', { change: 2 })
    await isHeard
    await tested.settle()
  }
  const look = async (isActive: boolean) => {
    await tested.fire('cmod.call', { to: 'cmod-claude-code', method: partMethods.shown, input: { open: [], shown: null, isFocused: false, isActive }, caller: 'cmod' } as never, {} as never)
    await tested.settle()
  }
  const line = async () => (await tested.lines(BelowPrompt)).join('\n')
  return { tested, pass, told, look, line, periods }
}

test('an active session reads the pool once for every change oneclaude tells within 30 s, and opening Accounts reads it at once', async () => {
  const { tested, pass, told, line } = await paced()

  await told(0.6)
  await told(0.7)
  await pass(29_000)
  expect(await line()).toContain('58%')

  await pass(1000)
  expect(await line()).toContain('70%')

  await told(0.8)
  expect(await line()).toContain('70%')
  await tested.type('/accounts')
  for (let turn = 0; turn < 20 && !(await line()).includes('80%'); turn += 1) await tested.settle()
  expect(await line()).toContain('80%')
})

test('a session at rest reads the pool once a minute, draws the new percent and its whole bar together, and reads at once when a person looks', async () => {
  const { tested, pass, told, look, line, periods } = await paced()
  await look(false)
  expect(periods()).toEqual([60_000])

  await told(1)
  expect(await line()).toContain('58%')
  await pass(60_000)
  const rested = await line()
  expect(rested).toContain('100%')
  const fresh = withPool({ current: { reading: { status: { ...status, pool: { ...status.pool, used: 1 } }, blocks: {} }, problem: null } })
  await fresh.start()
  await fresh.settle()
  expect(rested).toBe((await fresh.lines(BelowPrompt)).join('\n'))

  await told(0.6)
  await look(true)
  for (let turn = 0; turn < 100 && !(await line()).includes('60%'); turn += 1) await pass(FRAME_MS)
  expect(await line()).toContain('60%')
  expect(periods()).toContain(30_000)
})

test('/accounts shows the combined usage, every account with its pace and trouble, and the log newest first', async () => {
  const tested = withPool({ current: { reading: { status, blocks: {} }, problem: null } })
  await tested.start()
  await tested.settle()
  await tested.type('/accounts')
  await tested.settle()
  const pane = (await tested.shown.view.lines()).join('\n')

  expect(pane).toContain('9% under pace this week · 9% under pace now · next refill in 2d frees 11% · 14 agents')
  expect(pane).toContain('26% over pace · refills in 6d · 9 opus, 2 haiku')
  expect(pane).toMatch(/jarvis +signed out {2}\[ Sign in \]\n/)
  expect(pane).toContain('[ Open dashboard ]')
  expect(pane).toContain(`${clockOf('2026-10-15T15:30:00Z')}  INFO  oneclaude cleared the proxy's blocks on lamport`)
  expect(pane.indexOf("oneclaude cleared the proxy's blocks")).toBeLessThan(pane.indexOf('Anthropic rate limited'))
})

test('Sign in, Open dashboard, and Retry act through oneclaude', async () => {
  const acted: string[] = []
  const troubled = { ...status, accounts: [...status.accounts, { ...status.accounts[0]!, name: 'hopper', auth_index: 'h1', refused: 'no' }] }
  const tested = withPool({ current: { reading: { status: troubled, blocks: {} }, problem: null } }, acted)
  await tested.start()
  await tested.settle()
  await tested.type('/accounts')
  await tested.settle()
  await tested.shown.view.press('sign-in-jarvis')
  await tested.shown.view.press('open-dashboard')
  await tested.shown.view.press('retry-hopper')
  await tested.settle()

  expect(acted).toEqual(['open sign-in', 'open dashboard', 'retry hopper'])
})

test('a person splits their usage by worktree, between Project and Time, and reads what Not recorded holds', async () => {
  const none = { input: 0, output: 0, cache_write: 0, cache_read: 0 }
  const row = (key: string, label: string, output: number) => ({ key, label, tokens: { ...none, output }, cost: none })
  const tables: Partial<Record<Breakdown, UsageTable>> = {
    account: { today: '2026-10-15', rows: [row('t1', 'turing', 109)], total: row('', 'All accounts', 109), days: [] },
    worktree: { today: '2026-10-15', rows: [row('dent/design', 'dent/design', 95), row('dent', 'dent', 4), row('', 'Not recorded', 10)], total: row('', 'All worktrees', 109), days: [] },
  }
  const tested = testMod(cmodClaudeCode, {
    files: contextHidden,
    providers: [{ name: 'oneclaude/Pool', mod: 'oneclaude', program: 'oneclaude', methods: { status: () => ({ reading: { status, blocks: {} }, problem: null }), usage: ({ by }: { readonly by: Breakdown }) => tables[by] ?? null } }],
  })
  await tested.start()
  await tested.settle()
  await tested.type('/accounts')
  await tested.settle()
  expect((await tested.shown.view.lines()).join('\n')).toMatch(/Project\W+Worktree\W+Time/)

  await tested.shown.view.press('tab:worktree')
  await tested.settle()
  const page = (await tested.shown.view.lines()).join('\n')
  expect(page).toMatch(/dent\/design .*\n.*dent .*\n.*Not recorded .*\n.*All worktrees /)
  expect(page.replace(/\s+/g, ' ')).toContain("from a folder whose name can't say which project it was")
})

test('no pool line shows while oneclaude provides nothing', async () => {
  const tested = testMod(cmodClaudeCode, { files: contextHidden })
  await tested.start()
  await tested.settle()

  expect(await tested.lines(BelowPrompt)).toEqual([])
})

test('a status oneclaude fails to answer while it starts is asked again, and the line fills once it answers', async () => {
  let isStarting = true
  const tested = testMod(cmodClaudeCode, {
    files: contextHidden,
    providers: [
      {
        name: 'oneclaude/Pool',
        mod: 'oneclaude',
        program: 'oneclaude',
        methods: {
          status: () => {
            if (isStarting) throw new Error('oneclaude did not answer in time')
            return { reading: { status, blocks: {} }, problem: null }
          },
          usage: () => null,
          retry: () => undefined,
          reset: () => undefined,
          openPanel: () => undefined,
          optimizePrompt: () => ({ text: '' }),
        },
      },
    ],
  })
  const clock = handClock(tested)
  await tested.start()
  await tested.settle()
  const waiting = (await tested.lines(BelowPrompt)).join('\n')
  isStarting = false
  await clock.pass(1000)

  expect(waiting).toContain('oneclaude: reading accounts')
  expect((await tested.lines(BelowPrompt)).join('\n')).toContain('58% · 9% under')
})

test('the pool line and an open Accounts view stay while cmod tells that another provider of the pool started', async () => {
  let calls = 0
  const tested = testMod(cmodClaudeCode, {
    files: contextHidden,
    providers: [
      { name: 'oneclaude/Pool', mod: 'oneclaude', program: 'oneclaude', methods: { status: () => (calls++ === 0 ? { reading: { status, blocks: {} }, problem: null } : new Promise<PoolView>(() => undefined)), usage: () => null } },
      { name: 'oneclaude/Pool', mod: 'oneclaude', program: 'oneclaude', device: { id: 'devbox', name: 'devbox' }, isStarted: false, methods: {} },
    ],
  })
  await tested.start()
  await tested.settle()
  await tested.type('/accounts')
  await tested.settle()
  tested.providers[1].start()
  await tested.settle()

  expect((await tested.lines(BelowPrompt)).join('\n')).toContain('58% · 9% under')
  expect((await tested.shown.view.lines()).join('\n')).toContain('9% under pace')
})

test("a new session's pool line draws the last reading before oneclaude answers", async () => {
  const tested = testMod(cmodClaudeCode, {
    files: contextHidden,
    state: { global: { poolView: { reading: { status, blocks: {} }, problem: null } } },
    providers: [{ name: 'oneclaude/Pool', mod: 'oneclaude', program: 'oneclaude', methods: { status: () => new Promise<PoolView>(() => undefined) } }],
  })
  await tested.start()
  await tested.settle()

  expect((await tested.lines(BelowPrompt)).join('\n')).toContain('58% · 9% under')
})
