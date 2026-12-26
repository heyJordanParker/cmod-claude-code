import { expect, test } from 'bun:test'
import { interfaceMethods } from '../node_modules/@cmodjs/core/runtime/interfaces.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import type { AddHook } from '../claude-code/src/register.js'
import { followReloads, followTurns } from '../src/harness.js'
import { cmodClaudeCode } from '../src/mod.js'

function tested() {
  const mod = testMod(cmodClaudeCode)
  const act = (method: string, ...args: readonly unknown[]) => mod.fire('cmod.call', { to: 'cmod-claude-code', method: interfaceMethods.provided, input: { interface: 'cmod/HarnessSession', method, args, mod: 'cmod-claude-code' }, caller: 'cmod' } as never)
  const made = (call: string) => mod.calls.filter((each) => each.call === call).map(({ args }) => args[0])
  return { mod, act, made }
}

type TurnHook = (claude: unknown, e: { agentId?: string; turnId: string }, next: (e: unknown) => unknown) => unknown

function turnHooks(): Record<string, TurnHook> {
  const hooks: Record<string, TurnHook> = {}
  followTurns(((event: string, hook: TurnHook) => void (hooks[event] = hook)) as unknown as AddHook)
  return hooks
}

test('a stop ends the running turn, or the turn of the subagent it names', async () => {
  const { mod, act, made } = tested()
  const hooks = turnHooks()
  await mod.start()
  hooks['turn.start']?.({}, { turnId: 'turn-main' }, (e) => e)
  hooks['turn.start']?.({}, { turnId: 'turn-task', agentId: 'agent-1' }, (e) => e)
  await act('abort')
  await act('abort', { task: 'agent-1' })
  hooks['turn.complete']?.({}, { turnId: 'turn-main' }, (e) => e)

  expect(made('turn.abort')).toEqual([{ turnId: 'turn-main' }, { turnId: 'turn-task' }])
  expect(JSON.stringify(await act('abort').catch(String))).toContain('No turn is running in this session.')
})

test('a compaction runs /compact with what to keep', async () => {
  const { mod, act, made } = tested()
  await mod.start()
  await act('compact', { keep: 'the plan' })

  expect(made('command.run')).toEqual([{ command: 'compact', args: 'the plan' }])
})

test('a reload is one command, so no prompt starts a turn inside it, and it answers once the reload starts', async () => {
  const { mod, act, made } = tested()
  let start: ((claude: unknown, e: unknown, next: (e: unknown) => unknown) => unknown) | undefined
  followReloads(((_event: string, _match: unknown, hook: typeof start) => void (start = hook)) as unknown as AddHook)
  mod.fakes.command.run = () => new Promise(() => undefined) as never
  await mod.start()
  let isAnswered = false
  const reload = act('reload').then(() => (isAnswered = true))
  await mod.settle()

  expect(made('command.run')).toEqual([{ command: 'reload-plugins' }])
  expect(isAnswered).toBe(false)
  start?.({}, { command: 'reload-plugins' }, (e) => e)
  await reload
  expect(isAnswered).toBe(true)
})

test('a reload Claude Code refuses throws why', async () => {
  const { mod, act } = tested()
  mod.fakes.command.run = () => Promise.reject(new Error('the host has ended its input')) as never
  await mod.start()

  expect(JSON.stringify(await act('reload').catch(String))).toContain('the host has ended its input')
})

test("a tool call answers the tool's output and throws its failure", async () => {
  const { mod, act } = tested()
  mod.fakes.tool.call = async () => ({ result: { stdout: 'ok' } }) as never
  await mod.start()
  expect(JSON.stringify(await act('callTool', { name: 'Bash' }, { command: 'ls' }))).toContain('{"stdout":"ok"}')

  mod.fakes.tool.call = async () => ({ result: 'no such file', isError: true }) as never
  expect(JSON.stringify(await act('callTool', { name: 'Bash' }, { command: 'ls x' }).catch(String))).toContain('no such file')
})
