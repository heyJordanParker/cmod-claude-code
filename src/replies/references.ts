import { board, describe, messageOf, providers, references, type BoardReference, type InterfaceProvider, type Mod, type Reference } from '../../node_modules/@cmodjs/core/mod.js'
import { fallbackOf } from '../../node_modules/@cmodjs/core/references.js'
import { Link, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { onProviders } from '../follow.js'
import type { Look, Segment } from './emphasis.js'

export type ReferencesState = { readonly memory: { hrefs: Readonly<Record<string, string>> }; readonly session: { titles: Readonly<Record<string, string | null>> } }

export const referencesMemory: ReferencesState['memory'] = { hrefs: {} }

export const referencesSession: ReferencesState['session'] = { titles: {} }

export const referenceChip: Look = { color: 'suggestion', backgroundColor: 'userMessageBackground' }

let shownIn: Mod<ReferencesState> | undefined

const keyOf = (reference: Pick<Reference, 'kind' | 'id'>) => `${reference.kind}:${reference.id}`

const unnamedRetryMs = 60_000

const asked = new Map<string, 'asking' | 'heard'>()

const firstDrawMs = 300

const drawEveryMs = 2000

const arrived = { titles: new Map<string, string | null>(), hrefs: new Map<string, string>() }

let isDrawDue = false

// A state write redraws every row of the conversation, so what arrives is written in groups, at the pace k9s redraws a table.
function drawArrived(mod: Mod<ReferencesState>, wait = firstDrawMs): void {
  if (isDrawDue || mod !== shownIn) return
  isDrawDue = true
  void mod.after(wait, () => {
    if (mod !== shownIn) return
    isDrawDue = false
    if (arrived.titles.size + arrived.hrefs.size === 0) return
    if (arrived.titles.size > 0) mod.state.session.titles = { ...mod.state.session.titles, ...Object.fromEntries(arrived.titles) }
    if (arrived.hrefs.size > 0) mod.state.memory.hrefs = { ...mod.state.memory.hrefs, ...Object.fromEntries(arrived.hrefs) }
    arrived.titles.clear()
    arrived.hrefs.clear()
    drawArrived(mod, drawEveryMs)
  })
}

function titleOf(mod: Mod<ReferencesState>, key: string): string | null {
  const drawn = mod.state.session.titles[key] ?? null
  const newer = arrived.titles.get(key)
  return newer === undefined ? drawn : newer
}

function keepTitle(mod: Mod<ReferencesState>, key: string, title: string | null): void {
  asked.set(key, 'heard')
  if (title === titleOf(mod, key)) return
  arrived.titles.set(key, title)
  drawArrived(mod)
}

const titledBy = ({ kind, id }: Pick<Reference, 'kind' | 'id'>): Reference => ({ kind, id: id.startsWith('th_') ? (id.split('-')[0] ?? id) : id })

export function keepTitles(named: readonly Pick<BoardReference, 'kind' | 'id' | 'label'>[]): void {
  const mod = shownIn
  if (mod === undefined) return
  for (const { kind, id, label } of named) if ((kind === 'thread' || kind === 'agent')) keepTitle(mod, keyOf(titledBy({ kind, id })), label)
}

const dayMs = 86_400_000

const dayOf = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()

export function timeLabel(iso: string, now: Date): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return iso
  const clock = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const days = Math.round((dayOf(at) - dayOf(now)) / dayMs)
  if (days === 0) return `today ${clock}`
  if (days === -1) return `yesterday ${clock}`
  if (days === 1) return `tomorrow ${clock}`
  const day = at.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }).replace(',', '')
  return `${day} ${clock}`
}

function labelOf({ kind, id }: Pick<Reference, 'kind' | 'id'>): string | undefined {
  if (kind === 'time') return timeLabel(id, new Date())
  if (kind === 'person') return id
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
  void describe([titled]).then(
    ([title]) => {
      if (asked.get(key) !== 'asking' || mod !== shownIn) return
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

type Opener = { readonly provider: InterfaceProvider<'cmod/Opener'>; readonly kinds: readonly string[] }

let openers: Promise<readonly Opener[]> | undefined

const linked = new Set<string>()

async function readOpeners(): Promise<readonly Opener[]> {
  return Promise.all((await providers('cmod/Opener')).map(async (provider) => ({ provider, kinds: await provider.kinds() })))
}

async function linkOf(reference: Pick<Reference, 'kind' | 'id'>): Promise<string | undefined> {
  for (const { provider, kinds } of await (openers ??= readOpeners())) {
    const opened = kinds.includes(reference.kind) ? await provider.open(reference as never) : null
    if (opened !== null) return 'href' in opened ? opened.href : undefined
  }
  return undefined
}

export function hrefOf(reference: Pick<Reference, 'kind' | 'id'>): string | undefined {
  const mod = shownIn
  if (mod === undefined || reference.kind === 'agent' || reference.kind === 'person' || reference.kind === 'time') return undefined
  const key = keyOf(reference)
  const known = mod.state.memory.hrefs[key] ?? arrived.hrefs.get(key)
  if (known !== undefined || linked.has(key)) return known
  linked.add(key)
  void linkOf(reference).then(
    (href) => {
      if (href === undefined || mod !== shownIn) return
      arrived.hrefs.set(key, href)
      drawArrived(mod)
    },
    (error: unknown) => {
      openers = undefined
      mod.log(`cmod-claude-code draws ${reference.id} with no link, because it could not open the ${reference.kind}: ${messageOf(error)}`, { level: 'warning' })
    },
  )
  return undefined
}

function chipOf(reference: Reference, look: Look, chipLook: Look): Segment {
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
  isDrawDue = false
  openers = undefined
  onProviders(held, 'cmod/Opener', () => (openers = undefined))
  board.onEvent({ type: 'label.changed' }, ({ payload }) => {
    const { kind, id, label } = payload as Pick<Reference, 'kind' | 'id'> & { readonly label: string | null }
    const key = keyOf({ kind, id })
    if (asked.has(key)) keepTitle(held, key, label)
  })
}
