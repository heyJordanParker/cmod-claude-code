import { afterEach, expect, spyOn, test } from 'bun:test'
import * as core from '../node_modules/@cmodjs/core/mod.js'
import * as engine from '../node_modules/@cmodjs/core/runtime/engine.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'

const usual = '/home/ada/.claude'

const { engineOf } = engine
const replaced: { mockRestore(): void }[] = []

afterEach(() => {
  for (const each of replaced.splice(0)) each.mockRestore()
})

// The test kit names no CLAUDE_CONFIG_DIR, and its session keeps no profile it is told.
function on(configHome: string | undefined) {
  const told: unknown[][] = []
  const asked: string[] = []
  replaced.push(
    spyOn(engine, 'engineOf').mockImplementation(((mod: Parameters<typeof engineOf>[0]) => {
      const real = engineOf(mod)
      return { ...real, claude: { ...real.claude, env: { ...real.claude.env, configHome: async () => configHome, home: async () => '/home/ada' } } }
    }) as typeof engineOf),
  )
  const kept = Object.getOwnPropertyDescriptor(core.sessions, 'current')!
  replaced.push({ mockRestore: () => void Object.defineProperty(core.sessions, 'current', kept) })
  Object.defineProperty(core.sessions, 'current', {
    ...kept,
    get: () => {
      const session = kept.get?.() as typeof core.sessions.current
      const update = async (changes: unknown) => void told.push([session.id, changes])
      return Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(session), update: { value: update } })
    },
  })
  const tested = testMod(cmodClaudeCode, { providers: [{ name: 'cmod/Harness', mod: 'cmod-claude-code', program: 'cmod-claude-code', methods: { configRoot: () => (asked.push('configRoot'), { path: usual }) } }] })
  return { tested, told, asked }
}

test('a session on a profile tells cmod the folder of the profile under the home folder, and tells it again after /clear', async () => {
  const { tested, told } = on('/home/ada/.claude/profiles/next')
  await tested.start()
  await tested.settle()
  await tested.startSession({ source: 'clear', id: 'e0000000-0000-4000-8000-000000000009' })
  await tested.settle()

  expect(told).toEqual([
    [expect.any(String), { profile: '.claude/profiles/next' }],
    ['e0000000-0000-4000-8000-000000000009', { profile: '.claude/profiles/next' }],
  ])
})

test('a session on the usual profile tells and asks nothing', async () => {
  const { tested, told, asked } = on(undefined)
  await tested.start()
  await tested.settle()

  expect([told, asked]).toEqual([[], []])
})

test('a session whose folder is the one cmod uses tells no profile', async () => {
  const { tested, told, asked } = on(usual)
  await tested.start()
  await tested.settle()

  expect([told, asked]).toEqual([[], ['configRoot']])
})
