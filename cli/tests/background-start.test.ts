import { afterEach, expect, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NativeId } from '@cmodjs/core/ids.js'
import { launch } from '../src/cmod/harness/claude-code.ts'

const session = 'e0000000-0000-4000-8000-000000000000'

const homes: string[] = []

afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true })
})

// Claude Code 2.1.357 runs a background session under a given id only when it resumes a transcript that holds a row with a uuid.
const claudeCode = `#!/bin/sh
if [ "$1" = agents ]; then cat "$HOME/agents.json"; exit 0; fi
printf '%s\\n' "$@" > "$HOME/arguments"
[ "$REFUSES" = 1 ] && { echo 'Workspace not trusted.' >&2; exit 1; }
id=another-id
if [ "$2" = --resume ] && grep -q '"uuid"' "$CLAUDE_CONFIG_DIR"/projects/*/"$3.jsonl"; then id=$3; fi
echo "[{\\"id\\":\\"job1\\",\\"sessionId\\":\\"$id\\",\\"status\\":\\"idle\\"}]" > "$HOME/agents.json"
echo 'backgrounded · job1'
`

async function start({ refuses = false } = {}) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'ccc-background-')))
  homes.push(home)
  const work = join(home, 'work')
  mkdirSync(work)
  writeFileSync(join(home, 'claude'), claudeCode)
  chmodSync(join(home, 'claude'), 0o755)
  const { args } = launch({ kind: 'start', native: NativeId.parse(session), cwd: work, isBackground: true, prompt: 'Say hello' })
  const child = Bun.spawn([process.execPath, join(import.meta.dir, '../src/main.ts'), ...args.slice(args.indexOf('detach'))], {
    cwd: work,
    env: { HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), CLAUDE_CODE_EXECPATH: join(home, 'claude'), PATH: '/usr/bin:/bin', REFUSES: refuses ? '1' : '0' },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const [stdout, stderr, exitCode] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  return { stdout: stdout.trim(), stderr, exitCode, given: readFileSync(join(home, 'arguments'), 'utf8').trim().split('\n'), transcript: join(home, '.claude', 'projects', work.replace(/[^A-Za-z0-9]/g, '-'), `${session}.jsonl`) }
}

test('a session cmod starts in the background runs under the id cmod gave it', async () => {
  const { stdout, stderr, given } = await start()

  expect({ stdout, stderr }).toEqual({ stdout: session, stderr: '' })
  expect(given.slice(-2)).toEqual(['--', 'Say hello'])
}, 60_000)

test('a background start Claude Code refuses says why and leaves no session behind', async () => {
  const { stderr, exitCode, transcript } = await start({ refuses: true })

  expect(exitCode).toBe(1)
  expect(stderr).toContain('Workspace not trusted.')
  expect(existsSync(transcript)).toBe(false)
}, 60_000)
