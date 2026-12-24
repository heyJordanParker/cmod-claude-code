import { messageOf, sessions, type InterfaceProvider, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../node_modules/@cmodjs/core/runtime/engine.js'
import type { AddHook } from '../claude-code/src/register.js'
import type { PageAnswer, PageAt, PageEvent } from '../types/index.js'

type Screen = {
  swap(on: { readonly requestId: string; readonly key: string }, png: string): Promise<unknown>
  redraw(): void
}

type Place = { readonly artifact: string; readonly requestId: string; readonly key: string; readonly isOnScreen: boolean }

type Said = { readonly artifact: string; readonly isField: boolean; readonly events: readonly PageEvent[] }

const placeKey = /(?:^|[^a-z-])(page|page-star):(ar_[a-z2-7]{12})$/

let screen: Screen | undefined

const places = new Map<string, Place>()

const heardPlaces = new Set<() => void>()

let hear: (said: Said) => void = () => undefined

function keysIn(drawn: unknown, found: Map<string, string> = new Map()): Map<string, string> {
  if (Array.isArray(drawn)) for (const each of drawn) keysIn(each, found)
  else if (typeof drawn === 'object' && drawn !== null) {
    const key: unknown = (drawn as { readonly key?: unknown }).key
    const artifact = typeof key === 'string' ? placeKey.exec(key)?.[2] : undefined
    if (artifact !== undefined) found.set(key as string, artifact)
    for (const each of Object.values(drawn)) if (typeof each === 'object') keysIn(each, found)
  }
  return found
}

function note(requestId: string, drawn: unknown, onScreen: unknown): void {
  const before = [...places.values()].filter((place) => place.requestId === requestId)
  const found = pagesDrawn > 0 ? keysIn(drawn) : new Map<string, string>()
  if (before.length === 0 && found.size === 0) return
  for (const { key } of before) places.delete(`${requestId} ${key}`)
  for (const [key, artifact] of found) places.set(`${requestId} ${key}`, { artifact, requestId, key, isOnScreen: onScreen !== null })
  for (const heard of heardPlaces) heard()
}

let pagesDrawn = 0

export function drewPage(): void {
  pagesDrawn += 1
}

export function followPages(addHook: AddHook): void {
  addHook('ui.render', { component: ['AssistantMessage', 'UserMessage'] }, async (claude, e, next) => {
    const drawn = await next(e)
    screen = {
      swap: ({ requestId, key }, png) => claude.ui.blit({ requestId, key, source: { png } }),
      redraw: () => claude.ui.invalidate('ui.render'),
    }
    note(e.requestId, drawn, (e.props as { readonly onScreen?: unknown }).onScreen)
    return drawn
  })
  addHook('ui.message', (_claude, e, next) => {
    if (e.module.endsWith('page-input.tsx')) hear(e.data as Said)
    return next(e)
  })
}

export type Picture = Required<Pick<PageAnswer, 'png' | 'columns' | 'rows' | 'fields'>>

export type PageLook = Pick<PageAt, 'columns' | 'theme'>

export type Shows = {
  readonly lookOf: (artifact: string) => PageLook | undefined
  readonly show: (artifact: string, picture: Picture) => 'swapped' | 'redrawn'
  readonly fail: (artifact: string, why: string) => void
  readonly takeKeysBack: (artifact: string) => void
}

const retryMs = [1000, 2000, 4000, 8000, 16_000]

const promptReadMs = 1000

export function keepPages(mod: Mod<object>, { lookOf, show, fail, takeKeysBack }: Shows) {
  const { claude } = engineOf(mod)
  const current = sessions.current
  let provider: InterfaceProvider<'cmod-claude-code/Pages'> | undefined
  const running = new Set<string>()
  const nudges = new Map<string, () => void>()
  const passing = new Map<string, PageEvent[]>()
  let field: { readonly artifact: string; readonly prompt: string; readonly check: { cancel(): void } } | undefined

  const session = () => claude.session.id()

  const isWanted = (artifact: string) => provider !== undefined && current.isVisible && lookOf(artifact) !== undefined && [...places.values()].some((place) => place.artifact === artifact && place.isOnScreen)

  const warn = (what: string, error: unknown) => mod.log(`cmod-claude-code could not ${what}: ${messageOf(error)}`, { level: 'warning' })

  const pass = async (artifact: string, events: readonly PageEvent[]): Promise<void> => {
    const waiting = passing.get(artifact)
    if (waiting !== undefined) return void waiting.push(...events)
    const queue = [...events]
    passing.set(artifact, queue)
    while (queue.length > 0 && provider !== undefined) {
      const at = provider
      await session().then((id) => at.use({ session: id, artifact }, queue.splice(0))).catch((error: unknown) => warn('pass on what you did in a page', error))
    }
    passing.delete(artifact)
  }

  const leaveField = (isInPage: boolean) => {
    if (field === undefined) return
    const { artifact, check } = field
    check.cancel()
    field = undefined
    if (isInPage) takeKeysBack(artifact)
    void pass(artifact, [{ type: 'blur' }])
  }

  const enterField = async (artifact: string) => {
    if (field?.artifact === artifact) return
    leaveField(false)
    const { text: prompt } = await claude.prompt.read()
    // Claude Code tells no mod of the Escape that gives the keys back, so the prompt's next letter does.
    const check = claude.clock.every(promptReadMs, async () => {
      if (field?.artifact === artifact && (await claude.prompt.read()).text !== prompt) leaveField(false)
    })
    field = { artifact, prompt, check }
  }

  const answer = async (artifact: string, replies: readonly string[]) => {
    if (field?.artifact === artifact) leaveField(true)
    const { text } = await claude.prompt.read()
    await claude.prompt.fill({ text: `${text === '' || /\s$/.test(text) ? '' : ' '}${replies.join('\n')}`, mode: 'append' })
  }

  const swap = (artifact: string, png: string) => {
    for (const place of places.values()) if (place.artifact === artifact) void screen?.swap(place, png).catch((error: unknown) => warn('show the next picture of a page', error))
  }

  const run = async (artifact: string) => {
    let after: number | null = null
    let failures = 0
    while (isWanted(artifact)) {
      const at = provider
      const look = lookOf(artifact)
      if (at === undefined || look === undefined) return
      const nudged = new Promise<null>((done) => nudges.set(artifact, () => done(null)))
      const next: PageAnswer | null | 'lost' = await Promise.race([session().then((id) => at.next({ session: id, artifact, ...look }, after)), nudged]).then(
        (got) => ((failures = 0), got),
        (error: unknown) => (warn('read the next picture of a page', error), 'lost'),
      )
      if (next === 'lost') {
        await new Promise<void>((done) => claude.clock.after(retryMs[Math.min(failures++, retryMs.length - 1)] ?? 16_000, done))
        continue
      }
      if (next === null) continue
      if (next.failure !== undefined) return fail(artifact, next.failure)
      const { at: taken, png, columns, rows, fields, replies } = next
      if (taken !== undefined && png !== undefined && columns !== undefined && rows !== undefined && fields !== undefined) {
        after = taken
        if (show(artifact, { png, columns, rows, fields }) === 'swapped') swap(artifact, png)
        else screen?.redraw()
      }
      if (replies !== undefined) await answer(artifact, replies).catch((error: unknown) => warn('put the answer of a page in the prompt', error))
    }
    if (field?.artifact === artifact) leaveField(false)
    const at = provider
    if (at !== undefined) await session().then((id) => at.leave({ session: id, artifact })).catch((error: unknown) => warn('leave a page', error))
  }

  const settle = () => {
    for (const artifact of new Set([...places.values()].map((place) => place.artifact))) {
      if (!isWanted(artifact)) nudges.get(artifact)?.()
      else if (!running.has(artifact)) {
        running.add(artifact)
        void run(artifact).finally(() => {
          running.delete(artifact)
          nudges.delete(artifact)
          if (isWanted(artifact)) settle()
        })
      }
    }
  }

  hear = ({ artifact, isField, events }) => {
    if (provider === undefined) return
    if (events.some(({ type }) => type === 'down')) {
      if (isField) void enterField(artifact).catch((error: unknown) => warn('read the prompt', error))
      else leaveField(true)
    }
    void pass(artifact, events)
  }
  heardPlaces.clear()
  heardPlaces.add(settle)
  current.onVisibleChange(settle)

  return {
    settle,
    refresh: (artifact: string) => nudges.get(artifact)?.(),
    section: (found: InterfaceProvider<'cmod-claude-code/Pages'>) => {
      provider = found
      settle()
      return () => {
        provider = undefined
        for (const nudge of nudges.values()) nudge()
      }
    },
  }
}
