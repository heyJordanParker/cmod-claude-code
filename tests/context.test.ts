import { expect, test } from 'bun:test'
import { BelowPrompt, ToolCall } from '../node_modules/@cmodjs/core/mod.js'
import { testMod, type TestedMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'
import type { CmodClaudeCodeState } from '../src/state.js'

type Fill = { tokens?: number; compactsAt?: number; estimate?: number }

const breakdown = (fill: Fill) => ({
  categories: [],
  totalTokens: fill.estimate ?? 0,
  maxTokens: 1_000_000,
  rawMaxTokens: 1_000_000,
  autocompactSource: 'settings' as const,
  percentage: 0,
  gridRows: [],
  model: 'claude-opus-5-5',
  memoryFiles: [],
  mcpTools: [],
  agents: [],
  isAutoCompactEnabled: fill.compactsAt !== undefined,
  ...(fill.compactsAt === undefined ? {} : { autoCompactThreshold: fill.compactsAt }),
  apiUsage: null,
})

const engine = (fill: Fill) => async (args?: { breakdown?: string }) => ({
  startedAt: 0,
  context: {
    ...(fill.tokens === undefined ? {} : { tokens: fill.tokens }),
    window: 1_000_000,
    ...(args?.breakdown === undefined ? {} : { breakdown: breakdown(fill) }),
  },
  rateLimits: [],
})

const bar = async (tested: TestedMod<CmodClaudeCodeState>) => {
  await tested.settle()
  return (await tested.lines(BelowPrompt)).join('\n')
}

test('the context bar fills toward the point where Claude Code compacts the session', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.session.usage = engine({ tokens: 508_940, compactsAt: 567_000 })
  await tested.start()

  expect(await bar(tested)).toContain('context ━━━━━━━━━━╸━ 89%')
})

test('the context bar fills toward the whole window when auto-compaction is off', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.session.usage = engine({ tokens: 508_940 })
  await tested.start()

  expect(await bar(tested)).toContain('context ━━━━━━━━━━━━ 50%')
})

test('the context bar moves after each tool call, before the turn ends', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.session.usage = engine({ tokens: 200_000, compactsAt: 567_000 })
  await tested.start()
  await tested.settle()
  tested.fakes.session.usage = engine({ tokens: 340_200, compactsAt: 567_000 })
  await tested.add({ type: ToolCall, name: 'Bash', input: { command: 'ls' } })

  expect(await bar(tested)).toContain('context ━━━━━━━━━━━━ 60%')
})

test('the context bar shows what a compaction left, not the fill before it', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.session.usage = engine({ tokens: 560_000, compactsAt: 567_000 })
  await tested.start()
  await tested.settle()
  tested.fakes.session.usage = engine({ compactsAt: 567_000 })
  await tested.raise.beforeSessionStart({ source: 'compact', contextTokenCount: 56_700 })

  expect(await bar(tested)).toContain('context ━━━━━━━━━━━━ 10%')
})

test('the context bar shows the estimated fill of a session with no reply yet', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.session.usage = engine({ compactsAt: 567_000, estimate: 28_350 })
  await tested.start()

  expect(await bar(tested)).toContain('context ╸━━━━━━━━━━━ 5%')
})
