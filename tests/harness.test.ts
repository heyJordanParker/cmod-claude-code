import { expect, test } from 'bun:test'
import { interfaceMethods } from '../node_modules/@cmodjs/core/runtime/interfaces.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import type { AddHook } from '../claude-code/src/register.js'
import { followTurns } from '../src/harness.js'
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

const mail = '<cmod-message id="42" from="af4cf5be-c629-4eb3-87ce-995ba7497689" title="cmod">\nBuild passed\n</cmod-message>'

test("a person's prompt enters whole, as the person's", async () => {
  const { mod, act, made } = tested()
  await mod.start()
  await act('prompt', { type: 'prompt', text: mail, as: 'person' })

  expect(made('prompt.submit')).toEqual([{ text: mail, asUser: true }])
})

test("another session's message enters whole as a row and submits its one line", async () => {
  const { mod, act, made } = tested()
  await mod.start()
  await act('prompt', { type: 'prompt', text: mail })

  expect(made('session.append')).toContainEqual({ message: { type: 'user', content: [{ type: 'text', text: mail }] } })
  expect(made('prompt.submit')).toEqual([{ text: 'Message 42 from cmod (af4cf5be): Build passed' }])
})

test('a prompt that is no message submits its text', async () => {
  const { mod, act, made } = tested()
  await mod.start()
  await act('prompt', { type: 'prompt', text: 'Run the tests' })

  expect(made('prompt.submit')).toEqual([{ text: 'Run the tests' }])
})

test('a prompt Claude Code drops throws its reason', async () => {
  const { mod, act } = tested()
  mod.fakes.prompt.submit = async () => ({ drop: 'a hook refused it' }) as never
  await mod.start()

  expect(JSON.stringify(await act('prompt', { type: 'prompt', text: 'Run the tests' }).catch(String))).toContain('Claude Code dropped the prompt: a hook refused it')
})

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

test('a reload answers before the plugins reload', async () => {
  const { mod, act, made } = tested()
  mod.fakes.command.run = (args) => (args.command === 'reload-plugins' ? new Promise(() => undefined) : Promise.resolve({})) as never
  await mod.start()
  await act('reload')
  await mod.settle()

  expect(made('command.run')).toEqual([{ command: 'reload-skills' }, { command: 'reload-plugins' }])
})

test("a tool call answers the tool's output and throws its failure", async () => {
  const { mod, act } = tested()
  mod.fakes.tool.call = async () => ({ result: { stdout: 'ok' } }) as never
  await mod.start()
  expect(JSON.stringify(await act('callTool', { name: 'Bash' }, { command: 'ls' }))).toContain('{"stdout":"ok"}')

  mod.fakes.tool.call = async () => ({ result: 'no such file', isError: true }) as never
  expect(JSON.stringify(await act('callTool', { name: 'Bash' }, { command: 'ls x' }).catch(String))).toContain('no such file')
})
