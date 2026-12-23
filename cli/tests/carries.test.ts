import { afterAll, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { capabilities, list } from '../src/cmod/harness/claude-code.ts'

const home = mkdtempSync(join(tmpdir(), 'cmod-claude-code-carries-'))
process.env['CLAUDE_CONFIG_DIR'] = home
mkdirSync(join(home, 'sessions'), { recursive: true })

const id = (each: number) => `e0000000-0000-4000-8000-00000000000${each}`
const processes: ReturnType<typeof Bun.spawn>[] = []
afterAll(() => {
  for (const each of processes) each.kill()
  rmSync(home, { recursive: true, force: true })
})

function running(session: string, env: Readonly<Record<string, string>>): number {
  const { CLAUDE_CODE_SESSION_ID, CLAUDE_PID, ...clean } = process.env
  const started = Bun.spawn([process.execPath, '-e', 'setInterval(() => {}, 1000)'], { env: { ...clean, ...env } })
  processes.push(started)
  writeFileSync(join(home, 'sessions', `${started.pid}.json`), JSON.stringify({ pid: started.pid, sessionId: session, cwd: '/work/app', startedAt: started.pid }))
  return started.pid
}

test('a session lists the session whose environment it was started in, once Claude Code recorded that one', async () => {
  const starter = running(id(1), {})
  running(id(2), { [capabilities.sessionVariable]: id(1), CLAUDE_PID: String(starter) })
  running(id(3), { [capabilities.sessionVariable]: id(9), CLAUDE_PID: String(starter) })
  await Bun.sleep(100)

  expect(Object.fromEntries(list().map(({ native, carries }) => [native.id, carries?.id]))).toEqual({ [id(1)]: undefined, [id(2)]: id(1), [id(3)]: undefined } as never)
})
