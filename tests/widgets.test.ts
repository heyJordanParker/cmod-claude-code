import { expect, test } from 'bun:test'
import { BelowPrompt } from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'

test('the row below the prompt reads pool, agent, then role, the order the originals draw in, whichever mod answers first', async () => {
  const tested = testMod(cmodClaudeCode, {
    files: { '/test/home/.claude/agents/lead.md': '---\nname: cto\n---\nYou lead.' },
    providers: [
      {
        name: 'roles/Roles',
        mod: 'roles',
        program: 'claude-roles',
        methods: {
          roles: () => ({ roles: [{ name: 'build', description: 'Edits code.', order: 0, facts: [] }], hooks: [], problems: [], folders: [], defaultRole: '' }),
          current: () => ({ role: 'build', tab: null }),
          enter: () => undefined,
          cycle: () => undefined,
        },
      },
      {
        name: 'oneclaude/Pool',
        mod: 'oneclaude',
        program: 'oneclaude',
        methods: {
          status: () => new Promise((resolve) => setTimeout(() => resolve({ reading: null, problem: null }), 50)),
          usage: () => null,
          retry: () => undefined,
          reset: () => undefined,
          openPanel: () => undefined,
          optimizePrompt: () => ({ text: '' }),
        },
      },
    ],
  })
  tested.fakes.session.info = async () => ({ transcriptPath: '/test/transcripts/test-session.jsonl', agentType: 'cto' })
  await tested.start()
  await tested.settle()
  const row = (await tested.lines(BelowPrompt)).join('\n')

  expect([row.indexOf('oneclaude'), row.indexOf('agent'), row.indexOf('role')].map((at) => at >= 0)).toEqual([true, true, true])
  expect(row.indexOf('oneclaude') < row.indexOf('agent') && row.indexOf('agent') < row.indexOf('role')).toBe(true)
})
