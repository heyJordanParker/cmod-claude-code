import { expect, test } from 'bun:test'
import { Prompt } from '../node_modules/@cmodjs/core/mod.js'
import { claudeCodeOf } from '../node_modules/@cmodjs/core/testing/claude-code.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import type { AddHook } from '../claude-code/src/register.js'
import { cmodClaudeCode } from '../src/mod.js'
import { afterFlag, followFlags } from '../src/own-model.js'

const own = 'claude-opus-5-6'
const other = 'claude-opus-5-5'

type Hook = (claude: unknown, e: object, next: (e: object) => object) => unknown

const hooks = new Map<string, Hook>()

followFlags(((event: string, ...given: (object | Hook)[]) => void hooks.set(event, given.at(-1) as Hook)) as unknown as AddHook)

const hear = (event: string, below: object = {}) => hooks.get(event)?.({}, {}, () => below)

async function session({ hold = () => 'hold-1' }: { hold?: () => string } = {}) {
  const did: string[] = []
  const asked: unknown[] = []
  const tested = testMod(cmodClaudeCode, { providers: [{ name: 'cmod-claude-code/DefaultModel', mod: 'cmod-claude-code', program: 'cmod-claude-code', methods: { hold: () => (did.push('hold'), hold()), release: () => void did.push('release') } }] })
  await tested.start()
  await tested.settle()
  const claudeCode = claudeCodeOf(tested)
  let model = own
  const move = async (to: string, source: string) => {
    const from = model
    model = to
    await claudeCode.fire('PostModelSwitch', { from_model: from, to_model: to, requested_model: null, source, context_tokens: 0, prompt_cache_warm: false, cache_ttl: '5m', estimated_cache_write_usd: 0, pricing: 'catalog' } as never)
  }
  tested.fakes.command.run = async ({ command, args }) => {
    did.push(`/${command} ${args}`)
    if (command !== 'model') return {} as never
    asked.push(await hear('classic.PreModelSwitch'))
    await move(args ?? '', 'command')
    return {} as never
  }
  const turn = async ({ isFlagged = false } = {}) => {
    tested.add({ type: Prompt, text: 'Go on.' } as never)
    if (isFlagged) {
      hear('session.append')
      await move(other, 'auto')
    }
    tested.endTurn({ answer: 'Done.' })
    await tested.settle()
    return model
  }
  return { tested, did, asked, move, turn, model: () => model }
}

test('a flagged session is back on its own model once the turn ends, and the default model is held while it moves', async () => {
  const { did, asked, turn } = await session()

  expect(await turn({ isFlagged: true })).toBe(own)
  expect(did).toEqual(['hold', `/model ${own}`, 'release'])
  expect(asked).toEqual([{ permissionDecision: 'allow' }])
})

test("a switch the person asks for still asks them to confirm it", async () => {
  expect(await hear('classic.PreModelSwitch')).toEqual({})
})

test('each new flag right after the way back waits longer: 2 turns, then 4', async () => {
  const { turn } = await session()
  await turn({ isFlagged: true })

  const waits: number[] = []
  for (let flag = 0; flag < 2; flag += 1) {
    let turns = 0
    for (let model = await turn({ isFlagged: true }); model !== own; model = await turn()) turns += 1
    waits.push(turns)
  }
  expect(waits).toEqual([2, 4])
})

test('the wait after a new flag grows to 16 turns, and never more', () => {
  const waitAfter = (wait: number) => afterFlag({ model: null, turns: 0, wait, clean: 0 }, own).wait

  expect([4, 8, 16].map(waitAfter)).toEqual([8, 16, 16])
})

test('a session that worked on its own model for a while goes back at once after the next flag', async () => {
  const { turn } = await session()
  await turn({ isFlagged: true })
  await turn()
  await turn()

  expect(await turn({ isFlagged: true })).toBe(own)
})

test('a model the person picks stays, and so does a move Claude Code makes for another reason', async () => {
  const picked = await session()
  await picked.turn({ isFlagged: true })
  await picked.turn({ isFlagged: true })
  await picked.move('claude-haiku-5-5', 'picker')
  for (let turns = 0; turns < 4; turns += 1) await picked.turn()
  expect(picked.model()).toBe('claude-haiku-5-5')

  const retired = await session()
  await retired.move(other, 'auto')
  expect(await retired.turn()).toBe(other)
})

test('a session whose default model can not be held tries again after its next turn', async () => {
  let isDown = true
  const { turn } = await session({ hold: () => {
    if (isDown) throw new Error('down')
    return 'hold-1'
  } })

  expect(await turn({ isFlagged: true })).toBe(other)
  isDown = false
  expect(await turn()).toBe(own)
})

test('/clear takes a moved session back at once', async () => {
  const { tested, turn, model } = await session()
  await turn({ isFlagged: true })
  expect(await turn({ isFlagged: true })).toBe(other)
  await tested.startSession({ source: 'clear', id: 'e0000000-0000-4000-8000-000000000009' as never })
  await tested.settle()

  expect(model()).toBe(own)
})
