import { describe, messageOf, open, references, type Mod, type Reference } from '../../node_modules/@cmodjs/core/mod.js'
import { Link, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { Look, Segment } from './emphasis.js'

type Shown = { readonly label: string; readonly href?: string } | { readonly isLoading: true }

export type ReferencesState = { readonly memory: { references: Readonly<Record<string, Shown>> } }

export const referencesMemory: ReferencesState['memory'] = { references: {} }

const keptReferences = 200

export const referenceChip: Look = { color: 'suggestion', backgroundColor: 'userMessageBackground' }

let shownIn: Mod<ReferencesState> | undefined

const keyOf = (reference: Reference) => `${reference.kind}:${reference.id}`

async function shownOf(reference: Reference): Promise<Shown> {
  const [label = reference.id] = await describe([reference])
  if (reference.kind === 'agent') return { label }
  const opened = await open(reference)
  return opened !== undefined && 'href' in opened ? { label, href: opened.href } : { label }
}

function shown(reference: Reference): Shown | undefined {
  const mod = shownIn
  if (mod === undefined) return undefined
  const key = keyOf(reference)
  const known = mod.state.memory.references[key]
  if (known !== undefined) return known
  const keep = (each: Shown) => (mod.state.memory.references = Object.fromEntries([...Object.entries(mod.state.memory.references).filter(([kept]) => kept !== key).slice(-(keptReferences - 1)), [key, each]]))
  keep({ isLoading: true })
  void shownOf(reference).then(keep, (error: unknown) => {
    mod.log(`cmod-claude-code draws ${reference.id} as typed, because it could not name the ${reference.kind}: ${messageOf(error)}`, { level: 'warning' })
    keep({ label: reference.id })
  })
  return undefined
}

function chipOf(text: string, { kind, id }: Reference, look: Look): Segment {
  const named = shown({ kind, id })
  if (named === undefined || 'isLoading' in named) return { text, look }
  const chip = { text: ` ${named.label} `, look: { ...look, ...referenceChip } }
  return named.href === undefined ? chip : { ...chip, element: Link({ href: named.href, children: Text({ ...chip.look, children: chip.text }) }) }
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
    segments.push(chipOf(text.slice(reference.start, reference.end), reference, look))
    from = reference.end
  }
  return from < text.length ? [...segments, ...rest(text.slice(from), look)] : segments
}

export function wholeReference(text: string): Reference | undefined {
  const [only, ...more] = references(text.trim())
  return only !== undefined && more.length === 0 && only.start === 0 && only.end === text.trim().length ? only : undefined
}

export function codeReferenceOf(code: string, look: Look): Segment | undefined {
  const reference = wholeReference(code)
  if (reference === undefined) return undefined
  const segment = chipOf(code, reference, look)
  return segment.text === code ? undefined : segment
}

export function referencesIn<State extends ReferencesState>(mod: Mod<State>): void {
  shownIn = mod as unknown as Mod<ReferencesState>
}
