import { expect, test } from 'bun:test'
import { MailId, Prompt, Reply } from '../node_modules/@cmodjs/core/mod.js'
import { findElement } from '../node_modules/@cmodjs/core/testing/fake-elements.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import type { AddHook } from '../claude-code/src/register.js'
import { cmodClaudeCode } from '../src/mod.js'
import { followPages } from '../src/pages.js'
import type { PageAnswer, PageAt, PageEvent } from '../types/index.js'

const chart = 'ar_aaaaaaaaaaaa'

const notes = 'ar_bbbbbbbbbbbb'

type Held = { readonly id: string; readonly title: string; readonly type: 'text/html' | 'text/markdown'; readonly version: number; readonly text: string }

/** A session whose replies place artifacts, over a Board that holds `held` and a program that answers what `asks` is given. */
function session(held: Readonly<Record<string, Held>>, use: (events: readonly PageEvent[]) => unknown = () => undefined) {
  const asks: { at: PageAt; after: number | null; answer(value: PageAnswer | null): void }[] = []
  const used: PageEvent[] = []
  const left: string[] = []
  const swapped: string[] = []
  const opened: (string | undefined)[] = []
  let redraws = 0
  const tested = testMod(cmodClaudeCode, {
    providers: [
      {
        name: 'cmod/Board',
        mod: 'cmod',
        program: 'cmod',
        methods: {
          artifacts: async () => Object.values(held) as never,
          artifactRead: async (_as: string | null, id: string) => held[id] as never,
        },
      },
      {
        name: 'cmod-claude-code/Pages',
        mod: 'cmod-claude-code',
        program: 'cmod-claude-code',
        methods: {
          next: (at: PageAt, after: number | null) => new Promise<PageAnswer | null>((answer) => void asks.push({ at, after, answer })),
          use: async (_at: unknown, events: readonly PageEvent[]) => {
            used.push(...events)
            await use(events)
          },
          leave: ({ artifact }: { readonly artifact: string }) => void left.push(artifact),
        },
      },
      { name: 'cmod/Opener', mod: 'cmod-web-ui', program: 'cmod-web-ui', methods: { kinds: async () => ['artifact'] as never, open: async ({ id, session }: { readonly id: string; readonly session?: string }) => (opened.push(session), { href: `http://127.0.0.1:4000/artifact/${id}` }) } },
    ],
  })
  const hooks: Record<string, (engine: unknown, e: unknown, next: (e: unknown) => unknown) => Promise<unknown>> = {}
  followPages(((event: string, ...rest: unknown[]) => void (hooks[event] = rest.at(-1) as never)) as unknown as AddHook)
  const engine = { ui: { blit: async ({ source }: { readonly source: { readonly png: string } }) => (swapped.push(source.png), {}), invalidate: () => void (redraws += 1) } }
  const fire = (text: string, onScreen: unknown) => tested.fire('ui.render', { component: 'AssistantMessage', surface: 'terminal', requestId: 'reply-1', props: { text, isExpanded: false, onScreen }, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['x'] } as never)
  return {
    tested,
    asks,
    used,
    left,
    swapped,
    opened,
    redraws: () => redraws,
    async draw(text: string, onScreen: unknown = { first: 0, last: 9, of: 10 }) {
      const drawn = (await fire(text, onScreen)) as never
      const standing = [findElement(drawn, 'Image', (key) => key.includes('page:')), findElement(drawn, 'Client', (key) => key.includes('page-star:'))]
      await hooks['ui.render']?.(engine, { requestId: 'reply-1', props: { onScreen } }, () => standing.filter((each) => each !== undefined))
      await tested.settle()
      return drawn
    },
    async say(artifact: string, isField: boolean, events: readonly PageEvent[]) {
      await hooks['ui.message']?.(engine, { module: 'hooks/page-input.tsx', data: { artifact, isField, events } }, (e) => e)
      await tested.settle()
    },
  }
}

const page: Held = { id: chart, title: 'Searches', type: 'text/html', version: 1, text: '<p>chart</p>' }

const picture = (at: number, png: string, rows = 4, fields: NonNullable<PageAnswer['fields']> = []): PageAnswer => ({ at, png, columns: 80, rows, fields })

const placed = `Here:\n\n![Searches](artifact:${chart})`

type Drawn = { readonly key?: string; readonly props?: unknown }

const region = (tree: never, name: string) => findElement(tree, 'Client', (key) => key.includes(name)) as Drawn | undefined

const image = (tree: never) => findElement(tree, 'Image', (key) => key.includes(chart))

/** Draws a page until its first picture stands in the reply. */
async function shown(fields: NonNullable<PageAnswer['fields']> = [], use?: (events: readonly PageEvent[]) => unknown) {
  const at = session({ [chart]: page }, use)
  await at.draw(placed)
  await at.draw(placed)
  at.asks[0]?.answer(picture(1, 'one', 4, fields))
  await at.tested.settle()
  return { ...at, tree: await at.draw(placed) }
}

test('a Markdown artifact draws its title and its text where the reply places it, and in code its line stays code', async () => {
  const { tested } = session({ [notes]: { id: notes, title: 'Steps', type: 'text/markdown', version: 1, text: '1. Stop\n2. Start' } })
  const reply = { text: `Do this:\n\n![Steps](artifact:${notes})\n\nThen \`![Steps](artifact:${notes})\`.` }
  await tested.lines(Reply, reply as never)
  await tested.settle()
  await tested.lines(Reply, reply as never)
  await tested.settle()

  const lines = (await tested.lines(Reply, reply as never)).map((line) => line.trim()).filter((line) => line !== '')
  expect(lines.map((line) => line.replace(/^│ (.*?) *│$/, '$1')).filter((line) => !/^[╭╰]/.test(line))).toEqual(['AssistantMessage', 'text: "Do this:"', 'Steps ⤢', '1. Stop', '2. Start', `Then  ![Steps](artifact:${notes}) .`])
})

test('a page draws its title and the star until its first picture, then the picture with the full screen icon', async () => {
  const { draw, asks, redraws, tested, opened } = session({ [chart]: page })
  await draw(placed)
  expect(region(await draw(placed), 'page-star')).toBeDefined()
  expect(asks[0]).toMatchObject({ at: { artifact: chart, columns: 80, theme: { appearance: 'dark' } }, after: null })
  asks[0]?.answer(picture(1, 'one'))
  await tested.settle()
  expect(redraws()).toBe(1)
  const tree = await draw(placed)
  expect(image(tree)).toMatchObject({ source: { png: 'one' }, columns: 80, rows: 4 })
  expect(region(tree, 'page-star')).toBeUndefined()
  expect((await tested.lines(Reply, { text: placed } as never)).join('\n')).toContain('Searches ⤢')
  expect(opened).toEqual(['test-session'])
})

test('the next picture is swapped in with no redraw, and one of another height redraws the reply', async () => {
  const { asks, swapped, redraws, tested, draw } = await shown()
  const before = redraws()
  asks[1]?.answer(picture(2, 'two'))
  await tested.settle()
  expect(swapped).toEqual(['two'])
  expect(redraws()).toBe(before)
  asks[2]?.answer(picture(3, 'tall', 9))
  await tested.settle()
  expect(redraws()).toBe(before + 1)
  expect(image(await draw(placed))).toMatchObject({ source: { png: 'tall' }, rows: 9 })
})

test('a page is left when its reply is scrolled away, its last picture stays, and it runs again on return', async () => {
  const { asks, left, draw } = await shown()
  const away = await draw(placed, null)
  expect(left).toEqual([chart])
  expect(image(away)).toMatchObject({ source: { png: 'one' } })
  const count = asks.length
  await draw(placed)
  expect(asks.length).toBe(count + 1)
  expect(asks.at(-1)?.after).toBeNull()
})

test('a page that can not be read is one line with Retry, and Retry reads it again', async () => {
  const { asks, draw, tested } = session({ [chart]: page })
  await draw(placed)
  await draw(placed)
  asks[0]?.answer({ failure: 'Mac Studio is off' })
  await tested.settle()
  const failed = await draw(placed)
  const lines = (await tested.lines(Reply, { text: placed } as never)).join('\n')
  expect(lines).toContain('Mac Studio is off [ Retry ]')
  expect(lines).not.toContain('Searches')
  const retry = findElement(failed, 'Button', (key) => key.includes('retry')) as unknown as { onPress(press: unknown): void }
  retry.onPress({})
  await tested.settle()
  await draw(placed)
  await draw(placed)
  expect(asks.length).toBe(2)
})

test('a press goes to the page, and only a text field takes keys', async () => {
  const { tree, say, used } = await shown([{ x: 0, y: 1, columns: 20, rows: 2 }])
  expect(region(tree, 'page-input')).toMatchObject({ props: { x: 0, y: 0, takesKeys: false } })
  expect(region(tree, 'page-field')).toMatchObject({ props: { x: 0, y: 1, takesKeys: true } })
  await say(chart, false, [{ type: 'down', x: 5, y: 3 }, { type: 'up', x: 5, y: 3 }])
  expect(used).toEqual([{ type: 'down', x: 5, y: 3 }, { type: 'up', x: 5, y: 3 }])
})

test('what the person does while a move is on its way reaches the page together and in order', async () => {
  const calls: (readonly PageEvent[])[] = []
  let arrive = () => undefined as void
  const { say, tested } = await shown([], (events) => new Promise<void>((done) => ((arrive = done), calls.push(events))))
  await say(chart, false, [{ type: 'down', x: 1, y: 3 }])
  for (const x of [2, 3, 4]) await say(chart, false, [{ type: 'move', x, y: 3 }])
  await say(chart, false, [{ type: 'up', x: 4, y: 3 }])
  expect(calls).toHaveLength(1)
  arrive()
  await tested.settle()
  expect(calls.slice(1)).toEqual([[{ type: 'move', x: 2, y: 3 }, { type: 'move', x: 3, y: 3 }, { type: 'move', x: 4, y: 3 }, { type: 'up', x: 4, y: 3 }]])
  arrive()
})

test('a press on the rest of the page after a field gives the keys back to the prompt', async () => {
  const { tree, say, used, draw } = await shown([{ x: 0, y: 1, columns: 20, rows: 2 }])
  await say(chart, true, [{ type: 'down', x: 2, y: 1 }, { type: 'up', x: 2, y: 1 }, { type: 'key', key: 'a' }])
  await say(chart, false, [{ type: 'down', x: 5, y: 3 }])
  expect(used.map(({ type }) => type)).toEqual(['down', 'up', 'key', 'blur', 'down'])
  expect(region(await draw(placed), 'page-field')?.key).not.toBe(region(tree, 'page-field')?.key)
})

test("the answer of a page's button stands in the prompt after what was typed, sends nothing, and gives the prompt the keys", async () => {
  const { asks, say, tested, tree, draw } = await shown([{ x: 0, y: 1, columns: 20, rows: 2 }])
  let box = 'My pick:'
  tested.fakes.prompt.read = async () => ({ text: box, cursor: box.length })
  tested.fakes.prompt.fill = async ({ text, mode }) => ((box = mode === 'append' ? box + text : text), { isFilled: true })
  await say(chart, true, [{ type: 'down', x: 2, y: 1 }])
  asks[1]?.answer({ replies: ['Use Typesense'] })
  await tested.settle()
  expect(box).toBe('My pick: Use Typesense')
  expect(tested.shown.prompts).toEqual([])
  expect(region(await draw(placed), 'page-field')?.key).not.toBe(region(tree, 'page-field')?.key)
})

test('a Board post that reaches the session shows the artifact it places under its line', async () => {
  const { tested } = session({ [notes]: { id: notes, title: 'Steps', type: 'text/markdown', version: 1, text: '1. Stop' } })
  await tested.start()
  const event = { type: 'message.posted', message: { id: 'thread-2', channel: 'loops', text: `See this:\n![Steps](artifact:${notes})`, artifacts: [{ id: notes, title: 'Steps', type: 'text/markdown', version: 1 }], author: { kind: 'person', handle: 'jordan', name: 'jordan', avatar: null } } }
  await tested.raise.beforeMail({ id: MailId.parse(48526), text: `<board-event>${JSON.stringify(event)}</board-event>` })
  const prompt = { text: 'Message 48526 from jordan in #loops: See this:', origin: { kind: 'plugin', name: 'cmod' }, isExpanded: false }
  await tested.lines(Prompt, prompt as never)
  await tested.settle()
  const lines = (await tested.lines(Prompt, prompt as never)).join('\n')
  expect(lines).toContain('jordan in #loops · See this:')
  expect(lines).toContain('1. Stop')
})

test('a reply that places one artifact twice in a line draws it once', async () => {
  const { tested } = session({ [chart]: page })
  const line = `![Searches](artifact:${chart})`
  expect((await tested.lines(Reply, { text: `${line} ${line}` } as never)).filter((each) => each.includes('Searches'))).toHaveLength(1)
})
