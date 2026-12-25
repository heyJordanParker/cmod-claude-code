import { expect, test } from 'bun:test'
import { MailId, Prompt, Reply, type ArtifactAnswer, type OptionsFile } from '../node_modules/@cmodjs/core/mod.js'
import { findElement } from '../node_modules/@cmodjs/core/testing/fake-elements.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import type { AddHook } from '../claude-code/src/register.js'
import { cmodClaudeCode } from '../src/mod.js'
import { followPages } from '../src/pages.js'
import type { PageEvent } from '../types/index.js'

const id = 'ar_cccccccccccc'

const file: OptionsFile = {
  questions: [
    { question: 'Which chart?', header: 'Chart', options: [{ label: 'The flow', description: 'left to right', preview: 'Every state at once.' }, { label: 'The machine', description: 'one state at a time' }] },
    { question: 'Which parts?', header: 'Parts', multiSelect: true, options: [{ label: 'Overview' }, { label: 'Steps' }] },
  ],
}

type Given = Pick<ArtifactAnswer, 'id' | 'version' | 'text' | 'items' | 'on'>

const by = { kind: 'person', handle: 'jordan', name: 'Jordan', avatar: null } as const

type Setup = { readonly file?: OptionsFile; readonly version?: number; readonly held?: readonly ArtifactAnswer[]; readonly take?: (given: Given) => Promise<unknown>; readonly on?: string; readonly isUp?: () => boolean; readonly shared?: Record<string, unknown>; readonly state?: object }

/** A session that shows one file of options, over a Board that keeps what `take` lets through. */
async function options({ file: shown = file, version = 1, held = [], take = async () => undefined, on, isUp = () => true, shared, state }: Setup = {}) {
  const answers = [...held]
  const callers: unknown[] = []
  const tried: Given[] = []
  const tested = testMod(cmodClaudeCode, {
    ...(state === undefined ? {} : { state: state as never }),
    providers: [
      {
        name: 'cmod/Board',
        mod: 'cmod',
        program: 'cmod',
        methods: {
          artifacts: async () => [{ id, title: 'How to draw it', type: 'application/json', version }] as never,
          artifactRead: async () => ({ text: JSON.stringify(shown) }) as never,
          artifactAnswers: async () => {
            if (!isUp()) throw new Error('cmod serve is not running')
            return answers
          },
          artifactAnswer: async (as: unknown, artifact: string, given: Given) => {
            callers.push(as)
            tried.push(given)
            await take(given)
            const answer = { ...given, artifact, by, createdAt: new Date().toISOString() }
            answers.push(answer)
            return answer
          },
        },
      },
      ...(shared === undefined ? [] : [{ name: 'anyhost/KeyValue' as const, mod: 'anyhost', program: 'anyhost', methods: { all: async () => shared, set: async (_store: string, key: string, value: unknown) => void (shared[key] = value) } }]),
    ],
  })
  const timers: { at: number; every?: number; run(): unknown }[] = []
  let now = 0
  const timer = (ms: number, run: () => unknown, every?: number) => {
    const each = { at: now + ms, run, ...(every === undefined ? {} : { every }) }
    timers.push(each)
    return { cancel: () => void (timers.includes(each) && timers.splice(timers.indexOf(each), 1)) }
  }
  tested.fakes.clock.after = (ms, run) => {
    if (ms === 1000) return timer(ms, run)
    const real = setTimeout(run, ms)
    return { cancel: () => clearTimeout(real) }
  }
  tested.fakes.clock.every = (ms, run) => timer(ms, run, ms)
  const pass = async (ms: number) => {
    now += ms
    for (const each of timers.filter(({ at }) => at <= now)) {
      if (each.every === undefined) timers.splice(timers.indexOf(each), 1)
      else each.at = now + each.every
      await each.run()
    }
    await tested.settle()
  }
  await tested.start()
  await tested.settle()
  const hooks: Record<string, (engine: unknown, e: unknown, next: (e: unknown) => unknown) => Promise<unknown>> = {}
  followPages(((event: string, ...rest: unknown[]) => void (hooks[event] = rest.at(-1) as never)) as unknown as AddHook)
  const say = async (part: string, events: readonly PageEvent[]) => {
    await hooks['ui.message']?.({}, { module: 'hooks/page-input.tsx', data: { artifact: `options:${id}:${part}:${on ?? ''}`, isField: true, events } }, (e) => e)
    await tested.settle()
  }
  const lines = async () => {
    const draw = () => tested.lines(Reply, { text: `![x](artifact:${id})` } as never)
    await draw()
    await tested.settle()
    return (await draw()).map((line) => line.trimEnd())
  }
  await lines()
  const button = async (key: string) => {
    const tree = (await tested.fire('ui.render', { component: 'AssistantMessage', surface: 'terminal', requestId: 'reply-1', props: { text: `![x](artifact:${id})`, isExpanded: false, onScreen: { first: 0, last: 9, of: 10 } }, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['x'] } as never)) as never
    const found = findElement(tree, 'Button', (each) => each.includes(key)) as unknown as { onPress(press: unknown): void }
    found.onPress({})
    await tested.settle()
  }
  return { tested, pass, button, tried, callers, answers, lines, say, text: async () => (await lines()).join('\n'), press: (part: 'head' | 'foot', x: number, y: number) => say(part, [{ type: 'down', x, y }, { type: 'up', x, y }]), keys: (...keys: string[]) => say('head', keys.map((key) => ({ type: 'key', key }))) }
}

test('an agent\'s options draw a tab for each question, the options with their text, and how many are answered', async () => {
  const { text } = await options()
  const drawn = await text()
  for (const part of ['How to draw it', '☐ Chart', '☐ Parts', '✔ Submit', 'Which chart?', '1. The flow', 'left to right', '3. Something else', '0 of 2 answered']) expect(drawn).toContain(part)
  expect(drawn).not.toContain('esc leaves')
})

test('one question has no tabs, and Submit stands under it', async () => {
  const { text } = await options({ file: { questions: [file.questions[0] as OptionsFile['questions'][number]] } })
  const drawn = await text()
  expect(drawn).not.toContain('☐')
  expect(drawn).toContain('Submit')
})

test('a press gives the options the keys, and the keys pick, open, comment, and move', async () => {
  const { press, keys, text, tested } = await options()
  await press('head', 8, 4)
  expect(await text()).toContain('esc leaves')
  expect(await text()).toContain('Every state at once.')
  await keys(' ')
  expect(await text()).not.toContain('Every state at once.')
  await keys('c', 'z', 'o', 'o', 'm', 'space', 'x', 'backspace', 'i', 't', 'return', 'down', 'return')
  const drawn = await text()
  expect(drawn).toContain('✎ zoom it')
  expect(drawn).toContain('The machine ✔')
  expect(drawn).toContain('☒ Chart')
  expect(drawn).toContain('1 of 2 answered')
  await keys('right')
  expect(await text()).toContain('1. [ ] Overview')
  expect(tested.shown.prompts).toEqual([])
})

test('the keys are back in the prompt once its text changes', async () => {
  const { press, text, tested, pass } = await options()
  let box = ''
  tested.fakes.prompt.read = async () => ({ text: box, cursor: 0 })
  await press('head', 8, 4)
  box = 'a'
  await pass(1100)
  expect(await text()).not.toContain('esc leaves')
})

test('Submit sends the picks as the person, from the post that asked, and the options stand as sent', async () => {
  const { press, keys, text, tried, callers, tested } = await options({ on: 'th_abcdefghijkl' })
  await press('head', 1, 5)
  await keys('right', 'right')
  expect(await text()).toContain('No answer yet')
  await keys('down', 'down', 'return')
  expect(callers).toEqual([{ account: 'person', by: 'press' }])
  expect(tried[0]).toMatchObject({ version: 1, items: { 'pick 0 1': '1' }, on: { post: 'th_abcdefghijkl' }, text: '**Which chart?**\n- Picked: The machine\n\n**Which parts?**\nNo answer.' })
  const drawn = await text()
  expect(drawn).toMatch(/Sent \d\d:\d\d/)
  expect(drawn).toContain('Answer again')
  expect(drawn).toContain('The machine ✔')
  expect(tested.shown.prompts).toEqual([])
  await press('head', 1, 4)
  expect(await text()).not.toContain('The flow ✔')
})

test('Answer again starts from the picks that were sent', async () => {
  const sent: ArtifactAnswer = { id: 'one', artifact: id, version: 1, text: '', items: { 'pick 0 1': '1' }, on: { session: 's' }, by, createdAt: '2026-12-25T12:00:00.000Z' }
  const { button, text } = await options({ held: [sent] })
  await text()
  await button(`again:${id}`)
  const drawn = await text()
  expect(drawn).not.toContain('Answer again')
  expect(drawn).toContain('The machine ✔')
})

test('a refused answer stands in the options again, with the reason', async () => {
  const { press, keys, text } = await options({ take: async () => { throw new Error('the post was deleted') } })
  await press('head', 1, 4)
  await keys('right', 'right', 'up', 'return')
  const drawn = await text()
  expect(drawn).toContain('Not sent: the post was deleted')
  expect(drawn).toContain('The flow ✔')
})

test('an answer the Board did not hear is sent again under the same id', async () => {
  let isUp = true
  const { press, keys, text, tried, pass } = await options({ isUp: () => isUp, take: async () => { if (!isUp) throw new Error('cmod serve is not running') } })
  isUp = false
  await press('head', 1, 4)
  await keys('right', 'right', 'up', 'return')
  expect(await text()).toContain('Sending…')
  isUp = true
  await pass(1100)
  expect(new Set(tried.map((each) => each.id)).size).toBe(1)
  expect(tried).toHaveLength(2)
  expect(await text()).toMatch(/Sent \d\d:\d\d/)
})

test('a newer version stands unanswered, with the answer to the one before a press away', async () => {
  const sent: ArtifactAnswer = { id: 'one', artifact: id, version: 1, text: '', items: { 'pick 0 1': '1' }, on: { session: 's' }, by, createdAt: '2026-12-25T12:00:00.000Z' }
  const { button, text } = await options({ held: [sent], version: 2 })
  const drawn = await text()
  expect(drawn).toContain('0 of 2 answered')
  expect(drawn).toContain('Sent ')
  await button(`sent:${id}`)
  expect(await text()).toContain('The machine ✔')
  expect(await text()).toContain('Open the newer version')
})

test('a pick made on another device stands here, and one made here reaches it', async () => {
  const shared: Record<string, unknown> = { [`draft:${id}:1`]: { items: { 'pick 0 1': '1' }, at: 5 } }
  const { press, text, pass } = await options({ shared })
  expect(await text()).toContain('The machine ✔')
  await press('head', 1, 4)
  await pass(1100)
  expect(shared[`draft:${id}:1`]).toMatchObject({ items: { 'pick 0 0': '1' } })
})

test('a post that places options answers on that post', async () => {
  const { tested, say } = await options({ on: 'th_abcdefghijkl' })
  const event = { type: 'message.posted', message: { id: 'th_abcdefghijkl', channel: 'loops', text: `Pick:\n![x](artifact:${id})`, artifacts: [{ id, title: 'x', type: 'application/json', version: 1 }], author: { kind: 'agent', handle: 'a', name: 'a', avatar: null } } }
  await tested.raise.beforeMail({ id: MailId.parse(48526), text: `<board-event>${JSON.stringify(event)}</board-event>` })
  const post = { text: 'Message 48526 from a in #loops: Pick:', origin: { kind: 'plugin', name: 'cmod' }, isExpanded: false }
  await tested.lines(Prompt, post as never)
  await tested.settle()
  await tested.lines(Prompt, post as never)
  await say('head', [{ type: 'up', x: 1, y: 4 }, ...['right', 'right', 'up', 'return'].map((key) => ({ type: 'key' as const, key }))])
  expect((await tested.lines(Prompt, post as never)).join('\n')).toMatch(/Sent \d\d:\d\d/)
  const fire = () => tested.fire('ui.render', { component: 'UserMessage', surface: 'terminal', requestId: 'post-1', props: post, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['x'] } as never)
  expect(findElement((await fire()) as never, 'Client', (key) => key.includes('options-head'))).toMatchObject({ props: { artifact: `options:${id}:head:th_abcdefghijkl` } })
})
