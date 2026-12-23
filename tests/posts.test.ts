import { expect, test } from 'bun:test'
import { rowsOf } from '../node_modules/@cmodjs/core/testing/fake-elements.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'

const drawn = async (component: string, props: Readonly<Record<string, unknown>>) => {
  const render = () => testMod(cmodClaudeCode).fire('ui.render', { surface: 'terminal', component, requestId: 'call_1', props, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['as Claude Code draws it'] } as never)
  return rowsOf((await render()) as never, 80).join('\n')
}

const wrote = { tool: 'Bash', tool_use_id: 'call_1', input: { command: 'cmod board edit th_card-abc "Build"' }, output: { stdout: 'edited #th_card-abc\n', stderr: '' }, isRunning: false, isErrored: false, isInterrupted: false }

test('a call that posts to the Board draws as Claude Code draws it, and none of the post', async () => {
  expect(await drawn('ToolUse', wrote)).toBe('as Claude Code draws it')
})

test('a run of calls that posts to the Board draws as Claude Code draws it, and none of the post', async () => {
  expect(await drawn('ToolGroup', { calls: [wrote], isActive: false, isExpanded: false })).toBe('as Claude Code draws it')
})
