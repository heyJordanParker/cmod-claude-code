import { describe, messageOf, open, references, sessions, type Mod, type Reference } from '../../node_modules/@cmodjs/core/mod.js'
import { Link, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { Look, Segment } from './emphasis.js'

type Shown = { readonly label?: string; readonly href?: string; readonly isAsked?: true }

export type ReferencesState = { readonly memory: { references: Readonly<Record<string, Shown>> } }

export const referencesMemory: ReferencesState['memory'] = { references: {} }

const keptReferences = 2000

export const referenceChip: Look = { color: 'suggestion', backgroundColor: 'userMessageBackground' }

let shownIn: Mod<ReferencesState> | undefined

const keyOf = (reference: Pick<Reference, 'kind' | 'id'>) => `${reference.kind}:${reference.id}`

function keep(mod: Mod<ReferencesState>, key: string, shown: Shown): void {
  const kept = Object.entries(mod.state.memory.references).filter(([each]) => each !== key).slice(-(keptReferences - 1))
  mod.state.memory.references = Object.fromEntries([...kept, [key, shown]])
}

async function shownOf(reference: Pick<Reference, 'kind' | 'id'>, known: Shown | undefined): Promise<Shown> {
  const label = known?.label ?? (await describe([reference]))[0] ?? reference.id
  if (reference.kind === 'agent') return { label, isAsked: true }
  const opened = await open(reference)
  return opened !== undefined && 'href' in opened ? { label, href: opened.href, isAsked: true } : { label, isAsked: true }
}

function shown(reference: Pick<Reference, 'kind' | 'id'>): Shown | undefined {
  const mod = shownIn
  if (mod === undefined) return undefined
  const key = keyOf(reference)
  const known = mod.state.memory.references[key]
  if (known?.isAsked === true) return known
  keep(mod, key, { ...known, isAsked: true })
  void shownOf(reference, known).then((each) => keep(mod, key, each), (error: unknown) => {
    mod.log(`cmod-claude-code draws ${reference.id} by its id, because it could not name the ${reference.kind}: ${messageOf(error)}`, { level: 'warning' })
    keep(mod, key, { label: known?.label ?? reference.id, isAsked: true })
  })
  return known
}

export function keepLabels(found: readonly { readonly kind: Reference['kind']; readonly id: string; readonly label?: string }[]): void {
  const mod = shownIn
  if (mod === undefined) return
  for (const { kind, id, label } of found) {
    if (label === undefined || label === '' || label === id) continue
    const key = keyOf({ kind, id })
    keep(mod, key, { ...mod.state.memory.references[key], label })
  }
}

function chipOf({ kind, id }: Reference, look: Look): Segment {
  const named = shown({ kind, id })
  const chip = { text: ` ${named?.label ?? id} `, look: { ...look, ...referenceChip } }
  return named?.href === undefined ? chip : { ...chip, element: Link({ href: named.href, children: Text({ ...chip.look, children: chip.text }) }) }
}

export function hasReference(text: string): boolean {
  return references(text).length > 0
}

export function referencesOf(text: string, look: Look, rest: (text: string, look: Look) => Segment[]): Segment[] {
  const found = references(text)
  if (found.length === 0) return rest(text, look)
  const segments: Segment[] = []
  let from = 0
  for (const reference of found) {
    if (reference.start > from) segments.push(...rest(text.slice(from, reference.start), look))
    segments.push(chipOf(reference, look))
    from = reference.end
  }
  return from < text.length ? [...segments, ...rest(text.slice(from), look)] : segments
}

type Posted = { readonly id?: string; readonly re?: string | null; readonly text?: string; readonly references?: readonly { readonly kind: Reference['kind']; readonly id: string; readonly label?: string }[] }

export function labelsIn(text: string): { readonly kind: Reference['kind']; readonly id: string; readonly label?: string }[] {
  return [...text.matchAll(/<board-event>([\s\S]*?)<\/board-event>/g)].flatMap(([, json = '']) => {
    const { message } = JSON.parse(json) as { readonly message?: Posted }
    if (message === undefined) return []
    const root = message.id !== undefined && (message.re ?? null) === null ? [{ kind: 'thread' as const, id: message.id, label: (message.text ?? '').split('\n')[0]?.trim() }] : []
    return [...root, ...(message.references ?? [])]
  })
}

export function referencesIn<State extends ReferencesState>(mod: Mod<State>): void {
  shownIn = mod as unknown as Mod<ReferencesState>
  sessions.current.onPrompt(({ text }) => keepLabels(labelsIn(text)))
}
