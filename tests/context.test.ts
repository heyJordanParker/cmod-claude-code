import { expect, test } from 'bun:test'
import { BelowPrompt } from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'

const usage = (tokens: number | undefined) => async () => ({ startedAt: 0, context: { ...(tokens === undefined ? {} : { tokens }), window: 1_000_000 }, rateLimits: [] })

test('the row below the prompt draws the context bar the status line drew, filled toward the auto-compact window', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.session.usage = usage(85_000)
  tested.fakes.settings.read = async () => ({ autoCompactWindow: 400_000 })
  await tested.start()
  await tested.settle()

  expect((await tested.lines(BelowPrompt)).join('\n')).toContain('━━┄┄┄┄┄┄┄┄ 23%')
})

test('the context bar fills toward the whole window when no auto-compact window is set', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.session.usage = usage(483_500)
  await tested.start()
  await tested.settle()

  expect((await tested.lines(BelowPrompt)).join('\n')).toContain('━━━━━┄┄┄┄┄ 50%')
})

test('the context bar reads empty before the session has an answer, as the status line did', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.session.usage = usage(undefined)
  await tested.start()
  await tested.settle()

  expect((await tested.lines(BelowPrompt)).join('\n')).toContain('┄┄┄┄┄┄┄┄┄┄ 0%')
})
