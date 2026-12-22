import { expect, test } from 'bun:test'
import { BelowPrompt, type Role } from '../node_modules/@cmodjs/core/mod.js'
import { claudeCodeOf } from '../node_modules/@cmodjs/core/testing/claude-code.js'
import { interfaceMethods } from '../node_modules/@cmodjs/core/runtime/interfaces.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'
import type { Status } from '../types/index.js'

// Every operation a person waits on keeps the session's thread for at most
// 50 ms, the longest a key may wait on it. Processor time is what is measured,
// and the quickest of seven runs counts, because other work only adds to it.
const HELD_MS = 50

const section = (index: number) => `## Step ${index} <mark>Passed</mark>

The build of \`src/file-${index}.ts\` **ran** in #th_step${index}aaaaaa and <kbd>ctrl+${index}</kbd> opens it.

- [x] build
  - publish, <ins>0.1.${index}</ins>

| Run | Time |
| --- | --- |
| ${index} | ${index} ms |

\`\`\`diff lang="ts" title="src/file-${index}.ts"
- const count = ${index}
+ const count = ${index + 1}
\`\`\`

> [!warning] Deletes the index
> Step ${index} rebuilds it.
`

const reply = Array.from({ length: 10 }, (_, index) => section(index)).join('\n')

const role = (name: string): Role => ({ name, description: 'Hands out work.', color: 'green', instructions: 'You hand out work.', permissions: { deny: [], ask: [] }, metadata: {} })

const roleFiles = Object.fromEntries(Array.from({ length: 20 }, (_, index) => [`/test/home/.agents/roles/role-${index}.md`, `---\ndescription: Role ${index}.\n---\nYou work.`]))

const account = (index: number): Status['accounts'][number] => ({ name: `account-${index}`, auth_index: `a${index}`, known: true, used: 0.4, resets_at: '2026-10-21T16:00:00Z', projected: false, empty: false, signed_out: false, agents: { opus: 2 }, limits: { opus: 19, sonnet: 19, haiku: 19, fable: 6 } })

const status: Status = {
  version: '0.1.0',
  now: '2026-10-15T16:00:00Z',
  pool: { used: 0.58, even: 0.67, pace: -0.09, agents: 14, accounts: 12, known: 12, refill_gain: 0.11, limit_reached: false },
  accounts: Array.from({ length: 12 }, (_, index) => account(index)),
  codex: [],
  log: Array.from({ length: 50 }, (_, index) => ({ at: '2026-10-15T13:00:00Z', level: 'WARN' as const, text: `Anthropic rate limited account ${index} (429).` })),
}

async function started() {
  const tested = testMod(cmodClaudeCode, {
    files: roleFiles,
    sessions: [{ id: 'test-session', roles: [role('orchestrator'), role('architect')] }],
    providers: [{ name: 'oneclaude/Pool', mod: 'oneclaude', program: 'oneclaude', methods: { status: () => ({ reading: { status, blocks: {} }, problem: null }), usage: () => null } }],
  })
  await tested.start()
  await tested.settle()
  return tested
}

type Tested = Awaited<ReturnType<typeof started>>

const drawn = (tested: Tested, text: string) => tested.fire('ui.render', { surface: 'terminal', component: 'AssistantMessage', requestId: 'msg_1', props: { text }, viewport: { columns: 120, rows: 50 } } as never, { type: 'Text', children: ['x'] } as never)

const asked = (tested: Tested, method: string, ...args: readonly unknown[]) => tested.fire('cmod.call', { to: 'cmod-claude-code', method: interfaceMethods.provided, input: { interface: 'cmod/HarnessSession', method, args, mod: 'cmod-claude-code' }, caller: 'cmod' } as never, {} as never)

async function heldMs(tested: Tested, run: (tested: Tested, turn: number) => Promise<unknown>): Promise<number> {
  const measured: number[] = []
  for (let turn = 0; turn < 7; turn += 1) {
    const before = process.cpuUsage()
    await run(tested, turn)
    const { user, system } = process.cpuUsage(before)
    measured.push((user + system) / 1000)
  }
  return Math.min(...measured)
}

// 0.1% of a core.
const IDLE_MS = 30

const operations: Readonly<Record<string, (tested: Tested, turn: number) => Promise<unknown>>> = {
  'a long reply draws': (tested, turn) => drawn(tested, `${reply}\n${turn}`),
  'a long reply draws again': (tested) => drawn(tested, reply),
  'the lines below the prompt draw': (tested) => tested.lines(BelowPrompt),
  'Roles opens': async (tested) => {
    await tested.type('/roles')
    await tested.settle()
  },
  'a compaction starts': (tested) => asked(tested, 'compact', { keep: 'the plan' }),
  'a reload starts': (tested) => asked(tested, 'reload'),
  'a tool call answers': (tested) => asked(tested, 'callTool', { name: 'Bash' }, { command: 'ls' }),
  'a stop is answered': (tested) => Promise.resolve(asked(tested, 'abort')).catch(() => undefined),
  'a subagent starts': (tested) => tested.raise.beforeToolCall({ name: 'Agent', input: { description: 'Map the auth code', prompt: 'Map it.', run_in_background: true } }),
  '30 s of an idle session, with a pool change every 3 s,': async (tested) => {
    for (let change = 0; change < 10; change += 1) {
      tested.providers[0]?.tell('Change', { change })
      await tested.settle()
    }
    await tested.lines(BelowPrompt)
  },
  'Accounts opens': async (tested) => {
    await claudeCodeOf(tested).fire('command.run', { command: 'accounts', args: '', origin: { kind: 'composer' } } as never, { text: '' } as never)
    await tested.settle()
  },
}

for (const [operation, run] of Object.entries(operations)) {
  const limit = operation.includes('idle') ? IDLE_MS : HELD_MS
  test(`${operation} in at most ${limit} ms`, async () => {
    const ms = await heldMs(await started(), run)
    console.log(`${operation}: ${ms.toFixed(1)} ms`)
    expect(ms).toBeLessThan(limit)
  }, 60_000)
}
