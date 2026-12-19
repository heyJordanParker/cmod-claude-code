import { expect, test } from 'bun:test'
import { BelowPrompt } from '../node_modules/@cmodjs/core/mod.js'
import { claudeCodeOf } from '../node_modules/@cmodjs/core/testing/claude-code.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'
import { contextHidden } from './layout.js'
import type { RolesSession, RolesView } from '../types/index.js'

const list: RolesView = {
  roles: [
    { name: 'build', description: 'Edits code.', color: 'green', order: 0, facts: [] },
    { name: 'review', description: 'Reads only.', order: 1, facts: ['refuses the Edit tool'] },
  ],
  problems: [],
  folders: ['~/.claude/cmods/roles'],
  defaultRole: '',
}

function rolesProvider(state: { session: RolesSession; entered: string[] }) {
  return {
    name: 'roles/Roles',
    mod: 'roles',
    methods: {
      roles: () => list,
      current: () => state.session,
      enter: (role: string) => void state.entered.push(role),
      cycle: () => void state.entered.push('next'),
    },
  } as const
}

test('the role pill shows the session role roles answers, and a press asks roles for the next role', async () => {
  const state = { session: { role: 'build', tab: null }, entered: [] as string[] }
  const tested = testMod(cmodClaudeCode, { files: contextHidden, providers: [rolesProvider(state)] })
  await tested.start()
  await tested.settle()
  const lines = await tested.lines(BelowPrompt)
  await tested.press(BelowPrompt, 'role')
  await tested.settle()

  expect([lines, state.entered]).toEqual([['role  build'], ['next']])
})

test('the role pill follows a Change for this session', async () => {
  const state = { session: { role: 'build', tab: null } as RolesSession, entered: [] as string[] }
  const tested = testMod(cmodClaudeCode, { files: contextHidden, providers: [rolesProvider(state)] })
  await tested.start()
  await tested.settle()
  state.session = { role: 'review', tab: null }
  tested.providers[0].tell('Change', {})
  await tested.settle()

  expect(await tested.lines(BelowPrompt)).toEqual(['role  review'])
})

test('/roles shows the Roles view with each role, its facts, and the folders, and a press enters a role', async () => {
  const state = { session: { role: 'build', tab: null }, entered: [] as string[] }
  const tested = testMod(cmodClaudeCode, { files: contextHidden, providers: [rolesProvider(state)] })
  await tested.start()
  await tested.settle()
  await tested.type('/roles')
  await tested.settle()
  const view = await tested.shown.view.lines()
  await tested.shown.view.press('enter:review')
  await tested.settle()

  expect(view.join('\n')).toContain('review')
  expect(view.join('\n')).toContain('refuses the Edit tool')
  expect(state.entered).toEqual(['review'])
})

test('no role pill or Roles view shows while roles provides nothing', async () => {
  const tested = testMod(cmodClaudeCode, { files: contextHidden })
  await tested.start()
  await tested.settle()

  expect(await tested.lines(BelowPrompt)).toEqual([])
})

test('a session roles does not answer for yet shows its pill at the Change roles tells once the session registers', async () => {
  let isRegistered = false
  const state = { session: { role: 'build', tab: null }, entered: [] as string[] }
  const provider = rolesProvider(state)
  const tested = testMod(cmodClaudeCode, {
    files: contextHidden,
    providers: [
      {
        ...provider,
        methods: {
          ...provider.methods,
          current: () => {
            if (!isRegistered) throw new Error('Session test-session does not run Roles now.')
            return state.session
          },
        },
      },
    ],
  })
  await tested.start()
  await tested.settle()
  const before = await tested.lines(BelowPrompt)
  isRegistered = true
  tested.providers[0].tell('Change', {})
  await tested.settle()

  expect([before, await tested.lines(BelowPrompt)]).toEqual([[], ['role  build']])
})

test('a role file added in this session shows in the Roles view at the Change roles tells', async () => {
  let roles = list
  const provider = rolesProvider({ session: { role: 'build', tab: null }, entered: [] })
  const tested = testMod(cmodClaudeCode, { files: contextHidden, providers: [{ ...provider, methods: { ...provider.methods, roles: () => roles } }] })
  await tested.start()
  await tested.settle()
  await tested.type('/roles')
  await tested.settle()
  roles = { ...list, roles: [...list.roles, { name: 'ship', description: 'Releases.', order: 2, facts: [] }] }
  tested.providers[0].tell('Change', {})
  await tested.settle()

  expect((await tested.shown.view.lines()).join('\n')).toContain('Releases.')
})

test('/role, /role <name>, a command named for a role, and shift+tab each move this session to a role', async () => {
  const state = { session: { role: 'build', tab: null }, entered: [] as string[] }
  const tested = testMod(cmodClaudeCode, { files: contextHidden, providers: [rolesProvider(state)] })
  await tested.start()
  await tested.settle()
  await tested.type('/role')
  await tested.type('/role review')
  await tested.type('/build')
  await tested.hotkey('nextRole')
  await tested.settle()

  expect(state.entered).toEqual(['next', 'review', 'build', 'next'])
})
