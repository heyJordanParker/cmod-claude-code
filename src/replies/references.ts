import { board, describe, messageOf, open, references, timeLabel, type BoardReference, type Mod, type Reference, type Timer } from '../../node_modules/@cmodjs/core/mod.js'
import { fallbackOf } from '../../node_modules/@cmodjs/core/references.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { Link, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { Look, Press, Segment } from './emphasis.js'

export type ReferencesState = { readonly memory: { titles: Readonly<Record<string, string | null>>; hrefs: Readonly<Record<string, string>>; clockTimes: Readonly<Record<string, boolean>>; timesDrawnAt: number } }

export const referencesMemory: ReferencesState['memory'] = { titles: {}, hrefs: {}, clockTimes: {}, timesDrawnAt: 0 }

export const referenceChip: Look = { color: 'suggestion', backgroundColor: 'userMessageBackground' }

let shownIn: Mod<ReferencesState> | undefined

const keyOf = (reference: Pick<Reference, 'kind' | 'id'>) => `${reference.kind}:${reference.id}`

const unnamedRetryMs = 60_000

const asked = new Map<string, 'asking' | 'heard'>()

const linked = new Set<string>()

const arrived = { titles: new Map<string, string | null>(), hrefs: new Map<string, string>() }

const arrivedMs = 100

let arrivedWait: Timer | undefined

// A state write redraws every row of the conversation, and a session that starts asks for every title and link it shows, so what arrives together is written once.
function drawArrived(mod: Mod<ReferencesState>): void {
  arrivedWait ??= mod.after(arrivedMs, () => {
    arrivedWait = undefined
    if (arrived.titles.size > 0) mod.state.memory.titles = { ...mod.state.memory.titles, ...Object.fromEntries(arrived.titles) }
    if (arrived.hrefs.size > 0) mod.state.memory.hrefs = { ...mod.state.memory.hrefs, ...Object.fromEntries(arrived.hrefs) }
    arrived.titles.clear()
    arrived.hrefs.clear()
  })
}

function titleOf(mod: Mod<ReferencesState>, key: string): string | null {
  const drawn = mod.state.memory.titles[key] ?? null
  return arrived.titles.has(key) ? (arrived.titles.get(key) ?? null) : drawn
}

function keepTitle(mod: Mod<ReferencesState>, key: string, title: string | null): void {
  asked.set(key, 'heard')
  if (title === titleOf(mod, key)) return
  arrived.titles.set(key, title)
  drawArrived(mod)
}

const forgottenAtStart = 25

// Up to 0.1.50 each session kept its titles in the store, which Claude Code stops writing at 4 MiB.
async function forgetKeptTitles(mod: Mod<ReferencesState>): Promise<void> {
  const { store } = engineOf(mod).claude
  const kept = (await store.keys()).filter((key) => key.startsWith('cmod-claude-code.titles.sessions.'))
  for (const key of kept.slice(0, forgottenAtStart)) await store.delete(key)
}

const titledBy = ({ kind, id }: Pick<Reference, 'kind' | 'id'>): Reference => ({ kind, id: id.startsWith('th_') ? (id.split('-')[0] ?? id) : id })

export function keepTitles(named: readonly Pick<BoardReference, 'kind' | 'id' | 'label'>[]): void {
  const mod = shownIn
  if (mod === undefined) return
  for (const { kind, id, label } of named) if (kind === 'thread' || kind === 'agent' || kind === 'person') keepTitle(mod, keyOf(titledBy({ kind, id })), label)
}

const minuteMs = 60_000

const hourMs = 60 * minuteMs

const dayMs = 24 * hourMs

const monthMs = 30 * dayMs

const drawnTimes = new Set<string>()

let redraw: { readonly at: number; readonly timer: Timer } | undefined

function relativeChangesAt(at: number, now: number): number | undefined {
  const apart = Math.abs(at - now)
  if (apart >= monthMs) return at > now ? at - monthMs + 1 : undefined
  if (apart < minuteMs) return at + minuteMs
  const unit = apart < hourMs ? minuteMs : apart < dayMs ? hourMs : dayMs
  const count = Math.floor(apart / unit)
  return at > now ? at - count * unit + 1 : at + (count + 1) * unit
}

function clockChangesAt(at: number, now: number): number | undefined {
  if (at <= now - monthMs) return undefined
  const midnight = new Date(now)
  return midnight.setHours(24, 0, 0, 0)
}

// Each redraw draws every row of the conversation, so one timer serves every chip, set to the end of the minute the next label changes in.
function redrawTimes(mod: Mod<ReferencesState>): void {
  const now = Date.now()
  let next = now + dayMs
  for (const id of drawnTimes) {
    const changes = (mod.state.memory.clockTimes[id] === true ? clockChangesAt : relativeChangesAt)(Date.parse(id), now)
    if (changes === undefined) drawnTimes.delete(id)
    else next = Math.min(next, changes)
  }
  if (drawnTimes.size === 0) return
  const at = Math.ceil(next / minuteMs) * minuteMs
  if (redraw !== undefined && redraw.at <= at && redraw.at > now) return
  redraw?.timer.stop()
  redraw = {
    at,
    timer: mod.after(at - now, () => {
      redraw = undefined
      mod.state.memory.timesDrawnAt = Date.now()
      redrawTimes(mod)
    }),
  }
}

function timeChip(id: string): { readonly label: string; readonly press?: Press } {
  const mod = shownIn
  if (mod === undefined) return { label: timeLabel(id) }
  void mod.state.memory.timesDrawnAt
  const isClock = mod.state.memory.clockTimes[id] === true
  if (!drawnTimes.has(id)) {
    drawnTimes.add(id)
    redrawTimes(mod)
  }
  const onPress = () => {
    mod.state.memory.clockTimes = { ...mod.state.memory.clockTimes, [id]: !isClock }
    drawnTimes.add(id)
    redrawTimes(mod)
  }
  return { label: timeLabel(id, { format: isClock ? 'clock' : 'relative' }), press: { key: `time:${id}`, onPress } }
}

function labelOf({ kind, id }: Pick<Reference, 'kind' | 'id'>): string | undefined {
  const mod = shownIn
  if (mod === undefined) return undefined
  const titled = titledBy({ kind, id })
  const key = keyOf(titled)
  const known = titleOf(mod, key) ?? undefined
  if (asked.has(key)) return known
  asked.set(key, 'asking')
  const asksAgainLater = () =>
    void mod.after(unnamedRetryMs, () => {
      if (asked.get(key) === 'asking') asked.delete(key)
    })
  void (kind === 'person' ? board.labels().then(({ people }) => people[id]) : describe([titled]).then(([title]) => title)).then(
    (title) => {
      if (asked.get(key) !== 'asking') return
      if (title === undefined || title === fallbackOf(titled)) asksAgainLater()
      else keepTitle(mod, key, title)
    },
    (error: unknown) => {
      asksAgainLater()
      mod.log(`cmod-claude-code draws ${id} by its id, because cmod could not name the ${kind}: ${messageOf(error)}`, { level: 'warning' })
    },
  )
  return known
}

export function hrefOf(reference: Pick<Reference, 'kind' | 'id'> & { readonly session?: string }): string | undefined {
  const mod = shownIn
  if (mod === undefined || reference.kind === 'agent' || reference.kind === 'person' || reference.kind === 'time') return undefined
  const key = keyOf(reference)
  const known = mod.state.memory.hrefs[key] ?? arrived.hrefs.get(key)
  if (linked.has(key)) return known
  linked.add(key)
  void open(reference).then(
    (opened) => {
      if (opened === undefined || !('href' in opened)) return
      arrived.hrefs.set(key, opened.href)
      drawArrived(mod)
    },
    (error: unknown) => mod.log(`cmod-claude-code draws ${reference.id} with no link, because it could not open the ${reference.kind}: ${messageOf(error)}`, { level: 'warning' }),
  )
  return undefined
}

function chipOf(reference: Reference, look: Look, chipLook: Look): Segment {
  if (reference.kind === 'time') {
    const { label, press } = timeChip(reference.id)
    return { text: ` ${label} `, look: { ...look, ...chipLook }, ...(press === undefined ? {} : { press }) }
  }
  const chip = { text: ` ${labelOf(reference) ?? reference.id} `, look: { ...look, ...chipLook } }
  const href = hrefOf({ kind: reference.kind, id: reference.id })
  return href === undefined ? chip : { ...chip, element: Link({ href, children: Text({ ...chip.look, children: chip.text }) }) }
}

export function hasReference(text: string): boolean {
  return references(text).length > 0
}

export function referencesOf(text: string, look: Look, rest: (text: string, look: Look) => Segment[], chipLook: Look = referenceChip): Segment[] {
  const found = references(text)
  if (found.length === 0) return rest(text, look)
  const segments: Segment[] = []
  let from = 0
  for (const reference of found) {
    if (reference.start > from) segments.push(...rest(text.slice(from, reference.start), look))
    segments.push(chipOf(reference, look, chipLook))
    from = reference.end
  }
  return from < text.length ? [...segments, ...rest(text.slice(from), look)] : segments
}

export function referencesIn<State extends ReferencesState>(mod: Mod<State>): void {
  const held = mod as unknown as Mod<ReferencesState>
  shownIn = held
  asked.clear()
  linked.clear()
  arrived.titles.clear()
  arrived.hrefs.clear()
  arrivedWait?.stop()
  arrivedWait = undefined
  void forgetKeptTitles(held).catch((error: unknown) => mod.log(`cmod-claude-code could not delete the thread titles older versions kept: ${messageOf(error)}`, { level: 'warning' }))
  drawnTimes.clear()
  redraw?.timer.stop()
  redraw = undefined
  board.onEvent({ type: 'label.changed' }, ({ payload }) => {
    const { kind, id, label } = payload as Pick<Reference, 'kind' | 'id'> & { readonly label: string | null }
    const key = keyOf({ kind, id })
    if (asked.has(key)) keepTitle(held, key, label)
  })
}
