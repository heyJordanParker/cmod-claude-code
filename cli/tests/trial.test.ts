import { afterEach, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const trial = join(import.meta.dir, '../src/trial.ts')
const made: string[] = []

afterEach(() => {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true })
})

function folder(files: Readonly<Record<string, unknown>>): string {
  const path = realpathSync(mkdtempSync(join(tmpdir(), 'ccc-trial-')))
  made.push(path)
  mkdirSync(join(path, '.claude'))
  for (const [name, value] of Object.entries(files)) writeFileSync(join(path, name), JSON.stringify(value))
  return path
}

const contents = (path: string) => Object.fromEntries(readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isFile()).map(({ name }) => [name, readFileSync(join(path, name), 'utf8')]))

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as unknown

function keepLogin(home: string, settingsFrom: string): unknown {
  const env = { PATH: process.env['PATH'], HOME: home }
  const { stdout, stderr, exitCode } = Bun.spawnSync(['bun', '-e', `console.log(JSON.stringify(await (await import(${JSON.stringify(trial)})).keepLogin(${JSON.stringify(settingsFrom)})))`], { env })
  if (exitCode !== 0) throw new Error(stderr.toString())
  return JSON.parse(stdout.toString())
}

test("a trial keeps the person's login and model settings, and nothing else of theirs", () => {
  const person = join(folder({
    '.claude/settings.json': { env: { ANTHROPIC_BASE_URL: 'http://pool' }, apiKeyHelper: '/bin/key', permissions: { deny: ['Bash(rm *)'], allow: ['Bash(ls)'] }, hooks: { Stop: [] }, enabledPlugins: { 'a@b': true } },
    '.claude/.claude.json': { oauthAccount: { emailAddress: 'a@example.com' }, projects: { '/work': {} } },
  }), '.claude')
  const home = folder({ '.claude/settings.json': { env: { MOD: '1' }, permissions: { deny: ['Read(x)'] }, theme: 'dark' } })
  const before = contents(person)

  const env = keepLogin(home, person)

  expect(read(join(home, '.claude/settings.json'))).toEqual({ env: { ANTHROPIC_BASE_URL: 'http://pool', MOD: '1' }, permissions: { deny: ['Bash(rm *)', 'Read(x)'] }, theme: 'dark', apiKeyHelper: '/bin/key' })
  expect(read(join(home, '.claude.json'))).toEqual({ hasCompletedOnboarding: true, oauthAccount: { emailAddress: 'a@example.com' } })
  expect(env).toMatchObject({ CLAUDE_SECURESTORAGE_CONFIG_DIR: person })
  expect(contents(person)).toEqual(before)
})

test("a trial in the person's own home changes no file", () => {
  const home = folder({ '.claude/settings.json': { hooks: {} } })
  const before = contents(join(home, '.claude'))

  expect(keepLogin(home, join(home, '.claude'))).toEqual({})
  expect(contents(join(home, '.claude'))).toEqual(before)
  expect(existsSync(join(home, '.claude.json'))).toBe(false)
})

test("a trial finds the account beside a Claude Code folder in the person's home", () => {
  const person = folder({ '.claude.json': { oauthAccount: { emailAddress: 'a@example.com' } }, '.claude/settings.json': { apiKeyHelper: '~/key' } })
  const home = folder({})

  keepLogin(home, join(person, '.claude'))

  expect(read(join(home, '.claude.json'))).toEqual({ hasCompletedOnboarding: true, oauthAccount: { emailAddress: 'a@example.com' } })
  expect(read(join(home, '.claude/settings.json'))).toEqual({ apiKeyHelper: join(person, 'key') })
})
