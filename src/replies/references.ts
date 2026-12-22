import { board, describe, messageOf, open, references, type BoardLabels, type Mod, type Reference } from '../../node_modules/@cmodjs/core/mod.js'
import { Link, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { Look, Segment } from './emphasis.js'

export type ReferencesState = { readonly memory: { hrefs: Readonly<Record<string, string | null>>; labels: Readonly<BoardLabels> } }

export const referencesMemory: ReferencesState['memory'] = { hrefs: {}, labels: { threads: {}, messages: {}, agents: {}, channels: {}, projects: {} } }

export const referenceChip: Look = { color: 'suggestion', backgroundColor: 'userMessageBackground' }

const kindLabels = { thread: 'threads', message: 'messages', agent: 'agents', channel: 'channels', project: 'projects' } as const

let shownIn: Mod<ReferencesState> | undefined

const keyOf = (reference: Pick<Reference, 'kind' | 'id'>) => `${reference.kind}:${reference.id}`

function threadOf(labels: BoardLabels, id: string): string {
  const own = id.startsWith('th_') ? id.split('-')[0] ?? id : id
  return labels.threads[id] === undefined ? (labels.messages[id] ?? own) : id
}

function relabel(mod: Mod<ReferencesState>, kind: keyof typeof kindLabels, id: string, label: string | null): void {
  const { labels } = mod.state.memory
  const rest = Object.fromEntries(Object.entries(labels[kindLabels[kind]]).filter(([each]) => each !== id))
  mod.state.memory.labels = { ...labels, [kindLabels[kind]]: label === null ? rest : { ...rest, [id]: label } }
}

const described = new Set<string>()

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
  const { labels } = mod.state.memory
  const listed = kind === 'thread' ? labels.threads[threadOf(labels, id)] : labels[kindLabels[kind]][id]
  if (listed !== undefined || described.has(keyOf({ kind, id }))) return listed
  described.add(keyOf({ kind, id }))
  void describe([{ kind, id }]).then(
    ([label]) => {
      if (label !== undefined && label !== id) relabel(mod, kind, id, label)
    },
    (error: unknown) => mod.log(`cmod-claude-code draws ${id} by its id, because the Board's labels lack it and cmod could not name the ${kind}: ${messageOf(error)}`, { level: 'warning' }),
  )
  return undefined
}

export function hrefOf(reference: Pick<Reference, 'kind' | 'id'>): string | undefined {
  const mod = shownIn
  if (mod === undefined || reference.kind === 'agent' || reference.kind === 'person' || reference.kind === 'time') return undefined
  const key = keyOf(reference)
  const known = mod.state.memory.hrefs[key]
  if (known !== undefined) return known ?? undefined
  mod.state.memory.hrefs = { ...mod.state.memory.hrefs, [key]: null }
  void open(reference).then(
    (opened) => {
      if (opened !== undefined && 'href' in opened) mod.state.memory.hrefs = { ...mod.state.memory.hrefs, [key]: opened.href }
    },
    (error: unknown) => mod.log(`cmod-claude-code draws ${reference.id} with no link, because it could not open the ${reference.kind}: ${messageOf(error)}`, { level: 'warning' }),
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
  board.onEvent({ type: 'label.changed' }, ({ payload }) => {
    const { kind, id, label } = payload as { readonly kind: keyof typeof kindLabels; readonly id: string; readonly label: string | null }
    relabel(held, kind, id, label)
  })
  void board.labels().then(
    (listed) => void (held.state.memory.labels = listed),
    (error: unknown) => mod.log(`cmod-claude-code could not list the Board's labels, so a reference draws its id until its label changes: ${messageOf(error)}`, { level: 'warning' }),
  )
}
