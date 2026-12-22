import { expect, test } from 'bun:test'
import { fs, Prompt } from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'

const path = '/test/home/.cache/cmod/cmod-claude-code/skills.json'

function sessionOf(files: Readonly<Record<string, string>> = {}) {
  const tested = testMod(cmodClaudeCode, { files: { '/test/plugins/cmod-claude-code/.claude-plugin/plugin.json': '{"version":"1.0.0"}', ...files } })
  const read = { count: 0 }
  tested.fakes.session.usage = async (args?: { readonly breakdown?: string }) => {
    if (args?.breakdown !== undefined) read.count += 1
    const skillFrontmatter = [{ name: 'loop', source: 'built-in' }, { name: 'pdf', source: 'syncedSkills' }, { name: 'guide', source: 'built-in' }, { name: 'ship', source: 'userSettings' }]
    return { startedAt: 0, context: { window: 200_000, breakdown: { agents: [], skills: { skillFrontmatter } } }, rateLimits: [] }
  }
  tested.fakes.command.list = async () => [
    { name: 'loop', description: 'on an interval', source: 'builtin' },
    { name: 'pdf', description: 'reads a PDF', source: 'user' },
    { name: 'ship', description: 'ships', source: 'user' },
    { name: 'verify', description: 'runs the change', source: 'builtin' },
    { name: 'clear', description: 'clears', source: 'builtin' },
  ]
  const turn = async () => {
    await tested.add({ type: Prompt, text: 'Hello' })
    await tested.endTurn({ answer: 'Hi' })
    await tested.settle()
  }
  return { tested, read, turn }
}

test('a session keeps the bundled and account Skills it lists, and no command that is no Skill', async () => {
  const { turn } = sessionOf()
  await turn()

  expect(JSON.parse(await fs.read(path))).toEqual({
    version: '2.1.317 1.0.0',
    readAt: expect.any(Number),
    skills: [
      { name: 'loop', description: 'on an interval' },
      { name: 'pdf', description: 'reads a PDF' },
      { name: 'guide', description: '', isUserInvocable: false },
      { name: 'verify', description: 'runs the change', isAgentInvocable: false },
    ],
  })
})

test('a session reads the Skills again only for another version of Claude Code or the mod, or after a day', async () => {
  const kept = (version: string, readAt: number) => ({ [path]: JSON.stringify({ version, readAt, skills: [] }) })
  const readsAfter = async (files: Readonly<Record<string, string>>) => {
    const { tested, read, turn } = sessionOf(files)
    await tested.start()
    await tested.settle()
    const before = read.count
    await turn()
    return read.count - before
  }

  expect(await readsAfter(kept('2.1.317 1.0.0', Date.now()))).toBe(0)
  expect(await readsAfter(kept('2.1.316 1.0.0', Date.now()))).toBe(1)
  expect(await readsAfter(kept('2.1.317 0.9.0', Date.now()))).toBe(1)
  expect(await readsAfter(kept('2.1.317 1.0.0', Date.now() - 86_400_001))).toBe(1)
})
