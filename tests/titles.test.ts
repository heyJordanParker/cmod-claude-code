import { expect, test } from 'bun:test'
import { Reply } from '../node_modules/@cmodjs/core/mod.js'
import { findElement } from '../node_modules/@cmodjs/core/testing/fake-elements.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import type { AddHook } from '../claude-code/src/register.js'
import { cmodClaudeCode } from '../src/mod.js'
import { followTitles } from '../src/replies/titles.js'
import type { TitleAt } from '../types/index.js'

/** A session in `terminal`, whose program draws each title 20 columns wide, and none that holds a Japanese letter. */
async function session(terminal: Readonly<Record<string, string>> = { TERM_PROGRAM: 'ghostty' }) {
  const asked: TitleAt[] = []
  const tested = testMod(cmodClaudeCode, {
    providers: [
      {
        name: 'cmod-claude-code/Pictures',
        mod: 'cmod-claude-code',
        program: 'cmod-claude-code',
        methods: {
          png: () => null,
          title: (at: TitleAt) => {
            asked.push(at)
            return at.runs.some(({ text }) => /[\u3040-\u9fff]/.test(text)) ? null : { png: `${at.level}`, columns: 20, rows: at.level === 3 ? 1 : 2, end: 20 }
          },
        },
      },
    ],
  })
  await tested.start()
  await tested.settle()
  let hook: ((engine: unknown, e: unknown, next: (e: unknown) => unknown) => Promise<unknown>) | undefined
  followTitles(((_event: string, ...rest: unknown[]) => void (hook = rest.at(-1) as never)) as unknown as AddHook)
  const engine = { env: { get: async (name: string) => terminal[name] }, state: { get: async () => ({ value: { width: 17, height: 37 } }) } }
  const fire = (text: string) => {
    const e = { component: 'AssistantMessage', surface: 'terminal', requestId: 'reply-1', props: { text, isExpanded: false, isFirstOfReply: false }, viewport: { columns: 80, rows: 24 } }
    return hook?.(engine, e, (given) => tested.fire('ui.render', given as never, { type: 'Text', children: ['x'] } as never)) as Promise<never>
  }
  return {
    tested,
    asked,
    async draw(text: string) {
      await fire(text)
      await tested.settle()
      return fire(text)
    },
  }
}

const image = (tree: never) => findElement(tree, 'Image', (key) => key.includes('title:'))

const copy = (tree: never) => findElement(tree, 'Button', (key) => key.includes('copy-title:')) as { onPress(press: { surface: string }): unknown } | undefined

test('an H1, an H2, and an H3 draw as pictures of their words, each at its level, and an H4 as bold text', async () => {
  const at = await session()

  expect(image(await at.draw('# Release 8.14.0'))).toMatchObject({ source: { png: '1' }, columns: 20, rows: 2, alt: 'Release 8.14.0' })
  expect(image(await at.draw('## What changed'))).toMatchObject({ source: { png: '2' }, rows: 2 })
  expect(image(await at.draw('### Where the color comes from'))).toMatchObject({ source: { png: '3' }, rows: 1 })
  expect(image(await at.draw('#### Plugin agents'))).toBeUndefined()
  expect(at.asked.map(({ level, cell }) => [level, cell.width])).toEqual([[1, 17], [2, 17], [3, 17]])
})

test('a press on the icon beside a title copies the words of that title and nothing else', async () => {
  const at = await session()
  const copies: unknown[] = []
  at.tested.fakes.ui.copy = async (args) => (copies.push(args), { isCopied: true as const })
  const tree = await at.draw('## Run `bun test` first\n\nIt takes a minute.')

  await copy(tree)?.onPress({ surface: 'terminal' })

  expect(copies).toEqual([{ text: 'Run bun test first', surface: 'terminal' }])
})

test('a title that names a thread, holds a link, or has a letter the font lacks stays bold text with no icon', async () => {
  const at = await session()

  for (const text of ['## About @th_u433li6gtpsc', '## See [the docs](https://cmod.dev)', '## The cause \u65e5\u672c']) {
    const tree = await at.draw(text)
    expect(image(tree)).toBeUndefined()
    expect(copy(tree)).toBeUndefined()
  }
})

test('a terminal that draws no pictures shows titles as text without a rule, closer to their own text than to the part before', async () => {
  const at = await session({ TERM_PROGRAM: 'vscode' })

  expect(image(await at.draw('## What changed'))).toBeUndefined()
  expect(at.asked).toEqual([])
  expect(await at.tested.lines(Reply, { text: '<mark>Done</mark>\n\n## What changed\n\nThe `cause`.' } as never)).toEqual(['', ' Done', '', '', '', 'What changed', '', 'The  cause .'])
})
