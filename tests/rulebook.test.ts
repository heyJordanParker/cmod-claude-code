import { expect, test } from 'bun:test'
import { defineMod, type Pane } from '../node_modules/@cmodjs/core/mod.js'
import { slashCommand } from '../node_modules/@cmodjs/core/jobs/slash-command.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { follow } from '../src/follow.js'
import { results, resultsMemory } from '../src/rulebook/results.js'
import type { RulebookResults } from '../types/index.js'

const resultsScreen = defineMod({
  name: 'cmod-claude-code',
  state: { memory: resultsMemory },

  setup(mod) {
    const view = results(mod)
    const pane: Pane = mod.panes.add({ id: 'sidebar', title: 'Sidebar', render: () => view.draw() })
    follow(mod, 'rulebook/Results', view.section)
    mod.use(slashCommand({ name: 'results', description: 'Show the results', immediate: true, reply: () => pane.open() }))
  },
})

async function shownResults(first: RulebookResults) {
  let run = first
  const tested = testMod(resultsScreen, { providers: [{ name: 'rulebook/Results', mod: 'rulebook', methods: { results: () => run } }] })
  await tested.start()
  await tested.settle()
  await tested.type('/results')
  await tested.settle()
  const lines = async () => (await tested.shown.pane.lines({ columns: 160 })).map((line) => line.trimEnd())
  const change = async (next: RulebookResults) => {
    run = next
    await tested.providers[0]?.tell('Change', {})
    await tested.settle()
    return lines()
  }
  return { lines, change }
}

test('the results of rulebook say how to start a run, and which files a run checks', async () => {
  const { lines, change } = await shownResults({ status: 'idle' })

  expect(await lines()).toEqual(['Run /rulebook to check every Prompt in this project.'])
  expect(await change({ status: 'running', files: [] })).toEqual(['Checking every Prompt in this project with every rule…'])
  expect(await change({ status: 'running', files: ['a.md', 'b.md'] })).toEqual(['Checking a.md, b.md with every rule…'])
})

test('the results of rulebook list every finding under its file, each rule that did not run with its reason, and what failed for the whole run', async () => {
  const { change } = await shownResults({ status: 'running', files: [] })
  const drawn = await change({
    status: 'done',
    reports: [
      {
        path: 'CLAUDE.md',
        findings: [
          { rule: 'global/block-em-dashes', line: 3, level: 'error', message: 'Split the sentence at the em dash.' },
          { rule: 'global/block-em-dashes', line: 3, level: 'warning', message: 'Split the second sentence too.' },
        ],
        failures: [{ rule: 'global/require-true-facts', reason: 'no agent answered.' }],
      },
      { path: 'clean.md', findings: [], failures: [] },
    ],
    failures: ['/work/rules/block-x.ts: a rule needs a description.'],
  })

  expect(drawn).toEqual([
    '1 error, 1 warning in 2 files',
    '',
    '/work/rules/block-x.ts: a rule needs a description.',
    '',
    'CLAUDE.md',
    '  3  error  global/block-em-dashes  Split the sentence at the em dash.',
    '  3  warning  global/block-em-dashes  Split the second sentence too.',
    '  global/require-true-facts did not run: no agent answered.',
  ])
})

test('the results of rulebook show why a run failed', async () => {
  const { change } = await shownResults({ status: 'running', files: ['nope.md'] })

  expect(await change({ status: 'failed', error: 'nope.md does not exist.' })).toEqual(['rulebook failed: nope.md does not exist.'])
})
