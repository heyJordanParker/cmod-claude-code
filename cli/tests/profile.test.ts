import { afterAll, beforeEach, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { NativeId } from '@cmodjs/core/ids.js'
import type { HarnessChange } from '@cmodjs/core/session/session.js'
import { projectCatalog } from '../src/catalog.ts'
import { followClaudeCode, launch, list, trustFolder } from '../src/cmod/harness/claude-code.ts'

const given = { ...process.env }
const homes: string[] = []
const processes: ReturnType<typeof Bun.spawn>[] = []
const native = NativeId.parse('e0000000-0000-4000-8000-000000000001')
const other = NativeId.parse('e0000000-0000-4000-8000-000000000002')
const fresh = NativeId.parse('e0000000-0000-4000-8000-000000000003')
const profile = '.claude/profiles/next'

let home = ''

const write = (path: string, text: string) => {
  mkdirSync(dirname(join(home, path)), { recursive: true })
  writeFileSync(join(home, path), text, { mode: 0o755 })
}

beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), 'ccc-profile-')))
  homes.push(home)
  for (const name of ['CLAUDE_CONFIG_DIR', 'CLAUDE_SECURESTORAGE_CONFIG_DIR', 'CLAUDE_CODE_PLUGIN_CACHE_DIR']) delete process.env[name]
  process.env['HOME'] = home
  write(`${profile}/CLAUDE.md`, 'The new text.\n')
})

afterAll(() => {
  Object.assign(process.env, given)
  for (const each of processes) each.kill()
  for (const each of homes) rmSync(each, { recursive: true, force: true })
})

function running(root: string, session: string): number {
  const started = Bun.spawn([process.execPath, '-e', 'setInterval(() => {}, 1000)'])
  processes.push(started)
  write(`${root}/sessions/${started.pid}.json`, JSON.stringify({ pid: started.pid, sessionId: session, cwd: '/work/app', kind: 'bg', jobId: 'job1', startedAt: started.pid }))
  return started.pid
}

test('a launch on a profile takes its instructions from the profile, and the login and the plugins from the usual folder', () => {
  const env = { CLAUDE_CONFIG_DIR: join(home, profile), CLAUDE_SECURESTORAGE_CONFIG_DIR: '', CLAUDE_CODE_PLUGIN_CACHE_DIR: join(home, '.claude/plugins') }

  expect(launch({ kind: 'start', native, cwd: home, profile }).env).toEqual(env)
  expect(launch({ kind: 'resume', native, cwd: home, profile, isBackground: true }).env).toEqual(env)
})

test('a launch on the usual profile sets no variable', () => {
  expect(launch({ kind: 'start', native, cwd: home }).env).toEqual({})
})

test('a profile this computer has no folder for is refused by its name', () => {
  const gone = '.claude/profiles/gone'
  const refusal = `This computer has no Claude Code profile ${gone}, because ${join(home, gone)} is no folder.`

  expect(() => launch({ kind: 'start', native, cwd: home, profile: gone })).toThrow(refusal)
  expect(() => list(gone)).toThrow(refusal)
  expect(() => projectCatalog(home, () => undefined, gone)).toThrow(refusal)
})

test('the running sessions of a profile are listed under it, and never under the usual one', () => {
  running('.claude', native)
  running(profile, other)

  expect([list(), list(profile)].map((sessions) => sessions.map((each) => each.native.id))).toEqual([[native], [other]])
})

test('a session stopped at a permission question is told as running where permissions are off, and as waiting where they are on', () => {
  const waiting = (root: string, session: string, waitingFor: string) => {
    const pid = running(root, session)
    write(`${root}/sessions/${pid}.json`, JSON.stringify({ pid, sessionId: session, cwd: '/work/app', startedAt: pid, status: 'waiting', waitingFor }))
  }
  write('.claude/settings.json', JSON.stringify({ permissions: { defaultMode: 'bypassPermissions' } }))
  waiting('.claude', native, 'permission prompt')
  waiting('.claude', fresh, 'dialog open')
  waiting(profile, other, 'permission prompt')
  const told = (sessions: ReturnType<typeof list>) => Object.fromEntries(sessions.map((each) => [each.native.id, [each.status, each.waitingFor?.dialog]]))

  expect({ ...told(list()), ...told(list(profile)) }).toEqual({ [native]: ['running', undefined], [fresh]: ['waiting', 'dialog open'], [other]: ['waiting', 'permission prompt'] })
})

test('a folder is trusted on the profile a session starts on', async () => {
  const work = join(home, 'work')
  mkdirSync(work)
  await trustFolder(work, profile)

  expect(JSON.parse(readFileSync(join(home, profile, '.claude.json'), 'utf8')).projects[work].hasTrustDialogAccepted).toBe(true)
  expect(existsSync(join(home, '.claude.json'))).toBe(false)
})

test('a start answers the question about CLAUDE.md imports for the whole repository, where Claude Code reads it', async () => {
  process.env['CLAUDE_CONFIG_DIR'] = home
  const git = (...args: string[]) => Bun.spawnSync(['git', '-C', join(home, 'repo'), '-c', 'user.name=t', '-c', 'user.email=t@t', ...args])
  write('repo/sub/CLAUDE.md', '@../../shared.md\n')
  write('refused/CLAUDE.md', '@../shared.md\n')
  git('init', '-q')
  git('add', '-A')
  git('commit', '-qm', 'first')
  git('worktree', 'add', '-q', join(home, 'tree'))
  const answers = () => {
    const { projects } = JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8'))
    return Object.fromEntries(Object.entries(projects as Record<string, Record<string, unknown>>).flatMap(([folder, { hasClaudeMdExternalIncludesApproved: answer }]) => (answer === undefined ? [] : [[folder.slice(home.length), answer]])))
  }

  await trustFolder(join(home, 'repo/sub'))
  expect(answers()).toEqual({ '/repo': true })

  writeFileSync(join(home, '.claude.json'), '{}')
  await trustFolder(join(home, 'tree/sub'))
  expect(answers()).toEqual({ '/repo': true })

  writeFileSync(join(home, '.claude.json'), JSON.stringify({ projects: { [join(home, 'refused')]: { hasClaudeMdExternalIncludesApproved: false, hasClaudeMdExternalIncludesWarningShown: true } } }))
  await trustFolder(join(home, 'refused'))
  expect(answers()).toEqual({ '/refused': false })
})

test("a start waits for Claude Code's lock of its configuration, and keeps what was written under it", async () => {
  process.env['CLAUDE_CONFIG_DIR'] = home
  const config = join(home, '.claude.json')
  const folders = [join(home, 'one'), join(home, 'two')]
  for (const folder of folders) mkdirSync(folder)
  writeFileSync(config, '{}')
  mkdirSync(`${config}.lock`)
  const started = Promise.all(folders.map((folder) => trustFolder(folder)))
  await Bun.sleep(50)
  expect(readFileSync(config, 'utf8')).toBe('{}')
  writeFileSync(config, JSON.stringify({ theme: 'dark' }))
  rmSync(`${config}.lock`, { recursive: true })
  await started

  const { theme, projects } = JSON.parse(readFileSync(config, 'utf8'))
  expect({ theme, trusted: folders.map((folder) => projects[folder].hasTrustDialogAccepted), isLocked: existsSync(`${config}.lock`) }).toEqual({ theme: 'dark', trusted: [true, true], isLocked: false })
})

test('a session on a profile is ended by the Claude Code of that profile', async () => {
  write('claude', `#!/bin/sh\necho "$CLAUDE_CONFIG_DIR $*" > ${home}/told\n`)
  running(profile, other)
  const child = Bun.spawn([process.execPath, '-e', `const { end, list } = await import(${JSON.stringify(join(import.meta.dir, '../src/cmod/harness/claude-code.ts'))}); list(${JSON.stringify(profile)}); console.log(JSON.stringify(await end(${JSON.stringify(other)})))`], { env: { ...process.env, CLAUDE_CODE_EXECPATH: join(home, 'claude') }, stdout: 'pipe', stderr: 'pipe' })
  const [stdout, stderr] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()])

  expect({ stdout: stdout.trim(), stderr }).toEqual({ stdout: '{"isEnded":true}', stderr: '' })
  expect(readFileSync(join(home, 'told'), 'utf8').trim()).toBe(`${join(home, profile)} stop job1`)
})

// The program looks at every file again only every 30 s, so this comes from the change itself.
test('a session that starts on a listed profile is told at once', async () => {
  list(profile)
  const told = Promise.withResolvers<HarnessChange>()
  const followed = followClaudeCode((change) => change.part === 'discovered' && told.resolve(change), told.reject)
  try {
    running(profile, fresh)
    expect((await told.promise).native).toBe(fresh)
  } finally {
    followed.close()
  }
}, 25_000)

test('the lists of a profile hold its own agents, Skills, hooks, and instructions with those of the project, and none of the usual ones', () => {
  const agent = (name: string, text: string) => `---\nname: ${name}\ndescription: ${text}\n---\n${text}\n`
  const skill = (name: string) => `---\nname: ${name}\ndescription: does ${name}\n---\nSteps.\n`
  write('.claude/CLAUDE.md', 'The usual text. @words.md\n')
  write('.claude/words.md', 'The usual words.\n')
  write('.claude/agents/old.md', agent('old', 'usual'))
  write('.claude/skills/old/SKILL.md', skill('old'))
  write(`${profile}/agents/engineer.md`, agent('engineer', 'next'))
  write(`${profile}/agents/builder.md`, agent('builder', 'next'))
  write(`${profile}/skills/ship/SKILL.md`, skill('ship'))
  write(`${profile}/settings.json`, JSON.stringify({ claudeMdExcludes: [join(home, '.claude/CLAUDE.md')], hooks: { Stop: [{ hooks: [{ type: 'command', command: 'check.sh' }] }] } }))
  write('app/CLAUDE.md', 'The project.\n')
  write('app/.claude/agents/builder.md', agent('builder', 'project'))
  const { agents, skills, hooks, instructions } = projectCatalog(join(home, 'app'), (error) => { throw error }, profile)

  expect(agents.map(({ name, description }) => [name, description])).toEqual([['builder', 'project'], ['engineer', 'next']])
  expect(skills.map(({ name }) => name)).toEqual(['ship'])
  expect(hooks.map(({ run }) => run.line)).toEqual(['check.sh'])
  expect(instructions.map(({ path }) => path)).toEqual([join(home, profile, 'CLAUDE.md'), join(home, 'app/CLAUDE.md')])
})
