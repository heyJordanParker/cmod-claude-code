import { afterEach, expect, setSystemTime, spyOn, test } from 'bun:test'
import { Prompt, Reply } from '../node_modules/@cmodjs/core/mod.js'
import { elements, findElement } from '../node_modules/@cmodjs/core/testing/fake-elements.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'

process.env.TZ = 'Europe/Sofia'

const minuteMs = 60_000

const start = Date.parse('2026-12-20T12:30:00Z')

afterEach(() => void setSystemTime())

function atNoon() {
  setSystemTime(new Date(start))
  const tested = testMod(cmodClaudeCode)
  const timers: { readonly at: number; readonly run: () => unknown; isStopped: boolean }[] = []
  tested.fakes.clock.after = (ms, run) => {
    if (ms < 1000) {
      setTimeout(run, ms)
      return { cancel: () => undefined }
    }
    const timer = { at: Date.now() + ms, run, isStopped: false }
    timers.push(timer)
    return { cancel: () => void (timer.isStopped = true) }
  }
  const pass = async (until: number) => {
    let redraws = 0
    for (;;) {
      const next = timers.filter(({ isStopped }) => !isStopped).sort((a, b) => a.at - b.at)[0]
      if (next === undefined || next.at > until) break
      next.isStopped = true
      setSystemTime(new Date(next.at))
      const drawnAt = tested.state.memory.timesDrawnAt
      await next.run()
      await tested.settle()
      if (tested.state.memory.timesDrawnAt !== drawnAt) redraws += 1
    }
    setSystemTime(new Date(until))
    return redraws
  }
  const line = async (text: string) => (await tested.lines(Reply, { text } as never)).join('\n').trim()
  return { tested, pass, line }
}

test('a reply, and a prompt the person typed, draw a time relative to now', async () => {
  const { tested, line } = atNoon()

  expect(await line('Shipped #time:2026-12-20T12:25Z.')).toBe('Shipped  5m ago .')
  expect(await line('Due #time:2026-12-20T14:30Z.')).toBe('Due  in 2h .')
  expect(await line('Shipped #time:2025-03-14T09:05Z.')).toBe('Shipped  14 Mar 2025 .')
  expect((await tested.lines(Prompt, { text: 'Ship by #time:2026-12-20T14:30Z now', origin: { kind: 'composer' }, isExpanded: false } as never)).join('\n')).toContain('Ship by  in 2h  now')
})

test('a time two days away stays true as it comes nearer, redrawn within a minute of each change', async () => {
  const { tested, pass, line } = atNoon()
  const due = Date.parse('2026-12-22T13:00:00Z')
  const text = 'Due #time:2026-12-22T13:00Z.'
  expect(await line(text)).toBe('Due  in 2d .')

  const drawnAt = async (at: number) => {
    await pass(at)
    return tested.state.memory.timesDrawnAt
  }
  for (const [before, label] of [[2 * 24 * 60, 'in 1d'], [24 * 60, 'in 23h'], [60, 'in 59m'], [1, 'now']] as const) {
    const changes = due - before * minuteMs
    expect(await drawnAt(changes + minuteMs)).toBeGreaterThan(changes)
    expect(await line(text)).toBe(`Due  ${label} .`)
  }
})

test('one timer redraws every chip: once a minute under an hour away, once an hour over it, and never past 30 days', async () => {
  const near = atNoon()
  await near.line('#time:2026-12-20T12:25Z and #time:2026-12-20T12:20Z and #time:2026-12-20T12:10:30Z')
  expect(await near.pass(start + 10 * minuteMs)).toBeLessThanOrEqual(10)

  const far = atNoon()
  await far.line('#time:2026-12-20T18:30Z')
  expect(await far.pass(start + 180 * minuteMs)).toBeLessThanOrEqual(4)

  const past = atNoon()
  await past.line('#time:2026-10-01T18:30Z')
  expect(await past.pass(start + 5 * 24 * 60 * minuteMs)).toBe(0)
})

test('a press on a time shows its date and clock time, and the next press shows it relative again', async () => {
  const { tested, line } = atNoon()
  const text = 'Shipped #time:2026-12-19T19:47Z, and it runs.'
  const press = async () => {
    const drawn = await tested.fire('ui.render', { surface: 'terminal', component: 'AssistantMessage', requestId: 'msg_1', props: { text }, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['x'] } as never)
    const chip = findElement(drawn, 'Button', (key) => key.endsWith('time:2026-12-19T19:47Z')) as unknown as { onPress: (press: { surface: string }) => unknown }
    await chip.onPress({ surface: 'terminal' })
    await tested.settle()
  }
  expect(await line(text)).toBe('Shipped  16h ago , and it runs.')
  await press()
  expect(await line(text)).toBe('Shipped  yesterday 21:47 , and it runs.')
  await press()
  expect(await line(text)).toBe('Shipped  16h ago , and it runs.')
})

const typedPrompt = (text: string) => ({ text, origin: { kind: 'composer' }, isExpanded: false }) as never

test('a prompt of 71,000 characters that names a time draws within the 20,000 elements Claude Code takes', async () => {
  const { tested } = atNoon()
  const line = 'says what the work is '.repeat(23).trim()
  const text = [...Array.from({ length: 145 }, () => line), 'Ship by #time:2026-12-20T14:30Z now'].join('\n')
  expect(text.length).toBeGreaterThan(71_000)
  const texts = spyOn(elements, 'Text')

  const drawn = await tested.lines(Prompt, typedPrompt(text))
  const count = texts.mock.calls.length
  texts.mockRestore()

  expect(count).toBeLessThan(1000)
  expect(drawn.at(-2)).toContain('Ship by  in 2h  now')
})

test('a prompt that names a time keeps its blank lines', async () => {
  const { tested } = atNoon()

  expect(await tested.lines(Prompt, typedPrompt('Two things.\n\nShip by #time:2026-12-20T14:30Z now.\n\nThen rest.'))).toEqual(['', '\u276F Two things.', '', '  Ship by  in 2h  now.', '', '  Then rest.', ''])
})
