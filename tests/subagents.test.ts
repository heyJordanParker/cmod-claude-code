import { expect, test } from 'bun:test'
import { claudeCodeOf } from '../node_modules/@cmodjs/core/testing/claude-code.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { matches, receivedMatcher, type SentMatcher } from '../node_modules/@cmodjs/core/utils/matcher.js'
import { cmodClaudeCode } from '../src/mod.js'

function startedBy(tested: ReturnType<typeof testMod>): Readonly<Record<string, unknown>>[] {
  return tested.calls.flatMap(({ call, args }) => {
    const [asked] = args as [{ readonly method?: string; readonly input?: Readonly<Record<string, unknown>> }?]
    return call === 'cmod.call' && asked?.method === 'cmod:start' && asked.input !== undefined ? [asked.input] : []
  })
}

const agent = { description: 'Map the auth code', prompt: 'Map every file the auth code reads.' }

test('every Agent call starts a cmod subagent of this session, in the foreground unless it runs in the background, and answers at once with its id', async () => {
  const tested = testMod(cmodClaudeCode)
  await claudeCodeOf(tested).fire('SessionStart', { source: 'startup' })

  const calls = [
    { ...agent, subagent_type: 'Explore', model: 'haiku' },
    { ...agent, run_in_background: false },
    { ...agent, name: 'mapper' },
    { ...agent, run_in_background: true },
  ]
  const answers = []
  for (const input of calls) answers.push(await tested.raise.beforeToolCall({ name: 'Agent', input }))
  await tested.settle()
  const started = startedBy(tested)

  expect(started).toEqual([
    { as: { account: 'person+test-session' }, id: expect.any(String), title: 'Map the auth code', prompt: 'Map every file the auth code reads.', parent: 'test-session', openedBy: expect.stringMatching(/^toolu_/), isForeground: true, agentType: 'Explore', model: 'haiku' },
    { as: { account: 'person+test-session' }, id: expect.any(String), title: 'Map the auth code', prompt: 'Map every file the auth code reads.', parent: 'test-session', openedBy: expect.stringMatching(/^toolu_/), isForeground: true },
    { as: { account: 'person+test-session' }, id: expect.any(String), title: 'mapper', prompt: 'Map every file the auth code reads.', parent: 'test-session', openedBy: expect.stringMatching(/^toolu_/), isForeground: true },
    { as: { account: 'person+test-session' }, id: expect.any(String), title: 'Map the auth code', prompt: 'Map every file the auth code reads.', parent: 'test-session', openedBy: expect.stringMatching(/^toolu_/) },
  ])
  expect(answers.map((answer) => (answer as { readonly result: { readonly agentId: string } }).result.agentId)).toEqual(started.map(({ id }) => String(id)))
  expect(answers[0]).toMatchObject({ result: { status: 'async_launched', description: 'Map the auth code' } })
  expect((answers[2] as { readonly note: string }).note).toContain(`waits on 3 subagents: ${started.slice(0, 3).map(({ id }) => String(id).slice(0, 8)).join(', ')}`)
})

test('a fork starts a cmod subagent forked from this session', async () => {
  const tested = testMod(cmodClaudeCode)
  await claudeCodeOf(tested).fire('SessionStart', { source: 'startup' })

  await tested.raise.beforeToolCall({ name: 'Agent', input: { ...agent, subagent_type: 'fork' } })
  await tested.settle()
  const started = startedBy(tested)

  expect(started).toEqual([{ as: { account: 'person+test-session' }, id: expect.any(String), title: 'Map the auth code', prompt: 'Map every file the auth code reads.', parent: 'test-session', openedBy: expect.stringMatching(/^toolu_/), isForeground: true, fork: { source: 'test-session' } }])
})

test('a headless session leaves its Agent call to Claude Code, since its process ends with its turn', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.session.isInteractive = async () => false
  await claudeCodeOf(tested).fire('SessionStart', { source: 'startup' })

  expect(await tested.raise.beforeToolCall({ name: 'Agent', input: agent })).toBeUndefined()
  expect(startedBy(tested)).toEqual([])
})

test('running claude from Bash is refused, naming the Agent tool, and a command that only names claude, or quotes it, runs', async () => {
  const tested = testMod(cmodClaudeCode)
  await claudeCodeOf(tested).fire('SessionStart', { source: 'startup' })
  const refusal = { refuse: 'Start an agent with the Agent tool, which starts a cmod subagent, or with cmod sessions start.' }

  expect(await tested.raise.beforeToolCall({ name: 'Bash', input: { command: 'claude -p hi' } })).toEqual(refusal)
  expect(await tested.raise.beforeToolCall({ name: 'Bash', input: { command: 'cd /work && CLAUDE_X=1 claude --bg' } })).toEqual(refusal)
  expect(await tested.raise.beforeToolCall({ name: 'Bash', input: { command: 'tuistory launch "claude" -s probe' } })).toBeUndefined()
  expect(await tested.raise.beforeToolCall({ name: 'Bash', input: { command: 'claude --version && claude plugin list' } })).toBeUndefined()
  for (const command of ['claude --version; ls', '(claude --version)', 'claude --help| head']) expect(await tested.raise.beforeToolCall({ name: 'Bash', input: { command } })).toBeUndefined()
  for (const command of ['claude; ls', 'claude -p hi; ls']) expect(await tested.raise.beforeToolCall({ name: 'Bash', input: { command } })).toEqual(refusal)
  expect(await tested.raise.beforeToolCall({ name: 'Bash', input: { command: `cmod board reply th_1 "Refused: a Workflow's agent(); claude -p from Bash."` } })).toBeUndefined()
})

test('a shell command without the word claude waits for no answer of this mod, and one that holds it does', async () => {
  const tested = testMod(cmodClaudeCode)
  await claudeCodeOf(tested).fire('SessionStart', { source: 'startup' })
  await tested.settle()
  const asked = tested.calls.flatMap(({ call, args }) => {
    const [sent] = args as [{ readonly method?: string; readonly input?: { readonly subscriptions?: readonly { readonly event: string; readonly matcher?: SentMatcher }[] } }?]
    return call === 'cmod.call' && sent?.method === 'cmod:watchBefore' ? (sent.input?.subscriptions ?? []) : []
  }).filter(({ event }) => event === 'toolCall')
  const waits = (command: string) => asked.some(({ matcher }) => matcher === undefined || matches({ name: 'Bash', input: { command } }, receivedMatcher(matcher)))

  expect(waits('git status')).toBe(false)
  expect(waits('cd /work && CLAUDE_X=1 claude --bg')).toBe(true)
})

test("a Workflow's agent() is refused, naming the Agent tool, and a fork a person's command starts runs", async () => {
  const tested = testMod(cmodClaudeCode)
  await claudeCodeOf(tested).fire('SessionStart', { source: 'startup' })
  const spawn = { prompt: 'Map the auth code', description: 'Map', subagentType: 'general-purpose', fork: false, model: 'claude-opus-5-5' }

  const workflow = await claudeCodeOf(tested).fire('agent.spawn', { ...spawn, tool_use_id: 'toolu_01Workflow', workflow: { runId: 'wf_1' } } as never)
  const side = await claudeCodeOf(tested).fire('agent.spawn', { ...spawn, tool_use_id: '', fork: true } as never)

  expect(workflow).toEqual({ deny: 'Start an agent with the Agent tool, which starts a cmod subagent, or with cmod sessions start.' })
  expect(side).not.toHaveProperty('deny')
})
