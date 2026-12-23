import { expect, test } from 'bun:test'
import type { AddHook } from '../claude-code/src/register.js'
import { leaveOutRestartedAgents } from '../src/restarted-agents.js'

const logs = '11111111-1111-4111-8111-111111111111'
const auth = '22222222-2222-4222-8222-222222222222'

type Row = { readonly message: { readonly type: string; readonly content: readonly { readonly type: string; readonly text: string }[] } }

type AppendHook = (claude: unknown, e: Row, next: (e: Row) => Row) => Row

function kept(row: Row): Row {
  let found: AppendHook | undefined
  leaveOutRestartedAgents(((_event: string, _matcher: object, hook: AppendHook) => {
    found = hook
  }) as unknown as AddHook)
  if (found === undefined) throw new Error('No hook was added.')
  return found({}, row, (e) => e)
}

const notice = (ids: readonly string[], summary: string): Row => ({
  message: { type: 'user', content: [{ type: 'text', text: ['<task-notification>', ...ids.map((id) => `<task-id>${id}</task-id>`), '<status>failed</status>', `<summary>${summary}</summary>`, '<note>launch them again if their results are still needed.</note>', '</task-notification>'].join('\n') }] },
})

test("a restart says nothing of a session's cmod agents, which run on", () => {
  expect(kept(notice([logs, auth], "2 background agents didn't finish before the previous session ended")).message.content).toEqual([])
})

test("a restart still names a background command and an agent of Claude Code's own, which it does end", () => {
  const command = notice(['b1yi1zgwm'], "Background shell command didn't finish before the previous session ended")
  const mixed = notice([logs, 'a1b2c3d4e5f60718a'], "2 background agents didn't finish before the previous session ended")

  expect(kept(command)).toEqual(command)
  expect(kept(mixed)).toEqual(mixed)
})

test("an agent's answer stays as it came", () => {
  const answered = notice([logs], 'Agent "Check the logs" completed')

  expect(kept(answered)).toEqual(answered)
})
