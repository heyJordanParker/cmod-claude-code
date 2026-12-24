import { afterAll, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { claudeCode } from '../src/cmod/claude.ts'

const given = { ...process.env }
const home = realpathSync(mkdtempSync(join(tmpdir(), 'ccc-claude-path-')))
afterAll(() => {
  Object.assign(process.env, given)
  rmSync(home, { recursive: true, force: true })
})

test('a program finds Claude Code again after an update deleted the version that started it', () => {
  const started = join(home, 'versions', '2.1.357')
  const launcher = join(home, '.local', 'bin', 'claude')
  for (const folder of ['versions', '.local/bin']) mkdirSync(join(home, folder), { recursive: true })
  for (const path of [started, launcher]) writeFileSync(path, '', { mode: 0o755 })
  process.env['HOME'] = home
  process.env['CLAUDE_CODE_EXECPATH'] = started
  expect(claudeCode()).toBe(started)

  rmSync(started)

  expect(claudeCode()).toBe(launcher)
})
