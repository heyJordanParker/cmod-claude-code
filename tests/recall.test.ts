import { expect, spyOn, test } from 'bun:test'
import { BelowPrompt } from '../node_modules/@cmodjs/core/mod.js'
import * as core from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { cmodClaudeCode } from '../src/mod.js'
import { contextHidden } from './layout.js'
import type { Recall } from '../types/index.js'

test('the recall badge shows the memory totalrecall answers, with branched when its history branches', async () => {
  const tested = testMod(cmodClaudeCode, { files: contextHidden, providers: [{ name: 'totalrecall/Recall', mod: 'totalrecall', methods: { state: () => ({ scope: 'project', isBranched: true }) } }] })
  await tested.start()
  await tested.settle()

  expect(await tested.lines(BelowPrompt)).toEqual(['recall  project  branched'])
})

test('the recall badge follows each Change totalrecall tells, and hides while recall is off', async () => {
  let recall: Recall | null = { scope: 'global', isBranched: false }
  const tested = testMod(cmodClaudeCode, { files: contextHidden, providers: [{ name: 'totalrecall/Recall', mod: 'totalrecall', methods: { state: () => recall } }] })
  await tested.start()
  await tested.settle()
  const on = await tested.lines(BelowPrompt)
  recall = null
  tested.providers[0].tell('Change', {})
  await tested.settle()

  expect([on, await tested.lines(BelowPrompt)]).toEqual([['recall  global'], []])
})

test('the recall badge shows once totalrecall starts providing, and leaves when it stops', async () => {
  const tested = testMod(cmodClaudeCode, { files: contextHidden, providers: [{ name: 'totalrecall/Recall', mod: 'totalrecall', isStarted: false, methods: { state: () => ({ scope: 'user', isBranched: false }) } }] })
  await tested.start()
  await tested.settle()
  const before = await tested.lines(BelowPrompt)
  tested.providers[0].start()
  await tested.settle()
  const started = await tested.lines(BelowPrompt)
  tested.providers[0].remove()
  await tested.settle()

  expect([before, started, await tested.lines(BelowPrompt)]).toEqual([[], ['recall  user'], []])
})

test('the recall badge shows after a providers lookup that timed out, with no reload', async () => {
  const providers = core.providers
  let isTimedOut = true
  const lookup = spyOn(core, 'providers').mockImplementation(((name: Parameters<typeof providers>[0]) => {
    if (name !== 'totalrecall/Recall' || !isTimedOut) return providers(name)
    isTimedOut = false
    return Promise.reject(new Error('cmod:providers did not answer in 30 s'))
  }) as typeof providers)
  const retries: (() => void)[] = []
  const tested = testMod(cmodClaudeCode, { files: contextHidden, providers: [{ name: 'totalrecall/Recall', mod: 'totalrecall', methods: { state: () => ({ scope: 'project', isBranched: false }) } }] })
  tested.fakes.clock.after = (ms, run) => (ms === 1000 ? retries.push(run) : setTimeout(run, ms), { cancel: () => undefined })
  await tested.start()
  await tested.settle()
  const timedOut = await tested.lines(BelowPrompt)
  for (const run of retries.splice(0)) run()
  await tested.settle()
  lookup.mockRestore()

  expect([timedOut, await tested.lines(BelowPrompt)]).toEqual([[], ['recall  project']])
})
