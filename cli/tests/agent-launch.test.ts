import { expect, test } from 'bun:test'
import { NativeId } from '@cmodjs/core/ids.js'
import type { LaunchIntent } from '@cmodjs/core/session/session.js'
import { launch } from '../src/cmod/harness/claude-code.ts'

const intent: LaunchIntent = {
  kind: 'start',
  native: NativeId.parse('e0000000-0000-4000-8000-000000000000'),
  cwd: '/tmp',
  agentType: 'cto',
  agent: { name: 'cto', description: 'the cto', color: { name: 'orange' }, tools: [{ name: 'Read', pattern: null }, { name: 'Bash', pattern: 'git *' }], settings: { permissionMode: 'plan', disallowedTools: 'Write, Edit', icon: 'crown' } as never },
  instructions: 'You are the cto.',
  permissions: { deny: ['Bash(rm *)'], ask: [] },
}

const after = (args: readonly string[], flag: string) => args[args.indexOf(flag) + 1] ?? ''

test('a launch gives Claude Code the agent with its tools, and its instructions once', () => {
  const { args } = launch(intent)

  expect(JSON.parse(after(args, '--agents'))).toEqual({ cto: { description: 'the cto', prompt: '', tools: ['Read', 'Bash(git *)'], color: 'orange', disallowedTools: ['Write', 'Edit'], permissionMode: 'plan' } })
  expect(after(args, '--agent')).toBe('cto')
  expect(after(args, '--append-system-prompt')).toBe('You are the cto.')
  expect(args.join('\n').split('You are the cto.').length).toBe(2)
  expect(JSON.parse(after(args, '--settings')).permissions).toEqual({ deny: ['Bash(rm *)'], ask: [] })
})

test('a launch of an agent cmod does not list names it to Claude Code', () => {
  const { args } = launch({ kind: 'start', native: intent.native, cwd: '/tmp', agentType: 'explorer' })

  expect(after(args, '--agent')).toBe('explorer')
  expect(args).not.toContain('--agents')
})

test("a session starts and resumes on the instructions its launch gives, never on Claude Code's recorded prompt", () => {
  for (const kind of ['start', 'resume'] as const) {
    const { args } = launch({ ...intent, kind, instructions: 'The fact word is FIG.', args: ['--system-prompt-snapshot', 'on'] })

    expect(after(args, '--append-system-prompt')).toBe('The fact word is FIG.')
    expect(after(args, '--system-prompt-snapshot')).toBe('off')
    expect(args.lastIndexOf('--system-prompt-snapshot')).toBeGreaterThan(args.indexOf('--system-prompt-snapshot'))
  }
})
