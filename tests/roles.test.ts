import { expect, spyOn, test } from 'bun:test'
import { BelowPrompt, type Role } from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import * as elements from '../node_modules/@cmodjs/core/ui/elements.js'
import { cmodClaudeCode } from '../src/mod.js'
import { contextHidden } from './layout.js'

const role = (name: string, color = ''): Role => ({ name, description: '', color, instructions: '', permissions: { deny: [], ask: [] }, model: null, effort: null, tools: null, settings: {} })

const folder = '/test/home/.agents/roles'

const files = {
  ...contextHidden,
  [`${folder}/orchestrator.md`]: '---\ndescription: Hands out work.\ncolor: green\n---\nYou hand out work.',
  [`${folder}/locked.md`]: '---\ndescription: Reads only.\npermissions:\n  deny: ["Edit", "Bash(uname:*)"]\n  ask: ["Bash(git push:*)"]\n---\nYou read.',
}

const started = async (roles: readonly Role[], held: Readonly<Record<string, string>> = files) => {
  const tested = testMod(cmodClaudeCode, { files: held, sessions: [{ id: 'test-session', roles }] })
  await tested.start()
  await tested.settle()
  return tested
}

test('a person sees each role of the session below the prompt', async () => {
  const tested = await started([role('orchestrator', 'green'), role('locked')])

  expect(await tested.lines(BelowPrompt)).toEqual(['role  orchestrator   locked'])
})

test('a session with no agent shows the role named default, and one with no role shows none', async () => {
  expect(await (await started([role('default')])).lines(BelowPrompt)).toEqual(['role  default'])
  expect(await (await started([])).lines(BelowPrompt)).toEqual([])
})

test('/roles shows each role with its rules, no problem, and the folders roles live in', async () => {
  const tested = await started([])
  await tested.type('/roles')
  await tested.settle()
  const view = (await tested.shown.view.lines()).join('\n')

  expect(view).toContain('orchestrator')
  expect(view).toContain('Hands out work.')
  expect(view).toContain('denies Edit, Bash(uname:*)')
  expect(view).toContain('asks before Bash(git push:*)')
  expect(view).toContain('No problems.')
  expect(view).toContain('~/.agents/roles')
})

test('/roles names a role file that does not parse', async () => {
  const tested = await started([], { ...files, [`${folder}/broken.md`]: '---\npermissions: [\n---\n' })
  await tested.type('/roles')
  await tested.settle()
  const view = (await tested.shown.view.lines()).join('\n')

  expect(view).toContain('Problems')
  expect(view).toContain('broken.md')
})

test('/roles with no role says where to add one', async () => {
  const tested = await started([], contextHidden)
  await tested.type('/roles')
  await tested.settle()

  expect((await tested.shown.view.lines()).join(' ')).toContain('No roles yet. Add a Markdown file to one of the folders below, such as review.md.')
})

test("a role's badge is filled in Claude Code's own shade of its color, as an agent's badge is", async () => {
  const tested = await started([role('architect', 'purple')])
  const texts = spyOn(elements, 'Text')
  try {
    await tested.lines(BelowPrompt)
    expect(texts.mock.calls.map(([props]) => props)).toContainEqual(expect.objectContaining({ backgroundColor: 'purple_FOR_SUBAGENTS_ONLY', children: [' ', ['architect'], ' '] }))
  } finally {
    texts.mockRestore()
  }
})

test("/roles keeps a role's badge on one line when its description is longer than the view", async () => {
  const tested = await started([], { ...contextHidden, [`${folder}/orchestrator.md`]: '---\ndescription: Runs a project. Owns its triage, designs, Decisions, and releases.\n---\n' })
  await tested.type('/roles')
  await tested.settle()

  expect((await tested.shown.view.lines({ columns: 44 })).join('\n')).toContain(' orchestrator ')
})
