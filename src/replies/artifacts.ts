import { artifacts, messageOf, sessions, type ArtifactTheme, type Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, drawnIn, Image, Link, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { pageInput, star } from '../../hooks/clients.js'
import type { PageField } from '../../types/index.js'
import type { Section } from '../follow.js'
import { drewPage, keepPages, type PageLook, type Picture } from '../pages.js'
import type { Node } from './emphasis.js'
import { hrefOf } from './references.js'

type Shown =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly why: string }
  | { readonly status: 'text'; readonly title: string; readonly text: string }
  | { readonly status: 'page'; readonly title: string; readonly size?: Omit<Picture, 'png'>; readonly regions: number }

export type ArtifactsState = { readonly memory: { artifacts: Readonly<Record<string, Shown>> } }

export const artifactsMemory: ArtifactsState['memory'] = { artifacts: {} }

const columnsMax = 80

const address = /^artifact:(ar_[a-z2-7]{12})$/

const fullScreenIcon = '⤢'

const dark = { background: '#000000', foreground: '#ffffff', card: '#373737', primary: '#d77757', 'primary-foreground': '#000000', secondary: '#373737', muted: '#373737', 'muted-foreground': '#999999', accent: '#b1b9f9', 'accent-foreground': '#000000', destructive: '#ff6b80', border: '#505050', input: '#888888', ring: '#b1b9f9', 'chart-1': '#b1b9f9', 'chart-2': '#4eba65', 'chart-3': '#ffc107', 'chart-4': '#d77757', 'chart-5': '#af87ff' }

const light = { background: '#ffffff', foreground: '#000000', card: '#f0f0f0', primary: '#d77757', 'primary-foreground': '#ffffff', secondary: '#f0f0f0', muted: '#f0f0f0', 'muted-foreground': '#666666', accent: '#5769f7', 'accent-foreground': '#ffffff', destructive: '#ab2b3f', border: '#cccccc', input: '#999999', ring: '#5769f7', 'chart-1': '#5769f7', 'chart-2': '#2c7a39', 'chart-3': '#966c1e', 'chart-4': '#d77757', 'chart-5': '#8700ff' }

const whole = (colors: typeof dark): ArtifactTheme['colors'] => ({ ...colors, 'card-foreground': colors.foreground, popover: colors.card, 'popover-foreground': colors.foreground, 'secondary-foreground': colors.foreground })

const themes: Readonly<Record<'dark' | 'light', ArtifactTheme>> = { dark: { appearance: 'dark', colors: whole(dark) }, light: { appearance: 'light', colors: whole(light) } }

let drawnFor: ((id: string, label: string, columns: number) => JSX.Element) | undefined

const artifactOf = (node: Node): string | undefined => (node.type === 'image' ? address.exec(node.url ?? '')?.[1] : undefined)

export const holdsArtifact = (node: Node): boolean => (node.children ?? []).some((child) => artifactOf(child) !== undefined)

export const artifactElement = (id: string, label: string, columns: number): JSX.Element => drawnFor?.(id, label, columns) ?? Text({ children: id })

export function withArtifacts(node: Node, columns: number, rest: (nodes: readonly Node[]) => JSX.Element): JSX.Element {
  const drawn: JSX.Element[] = []
  const seen = new Set<string>()
  let text: Node[] = []
  const endText = () => {
    if (text.some((each) => each.type !== 'text' || (each.value ?? '').trim() !== '')) drawn.push(rest(text))
    text = []
  }
  for (const child of node.children ?? []) {
    const id = artifactOf(child)
    if (id === undefined) {
      text.push(child)
      continue
    }
    endText()
    if (!seen.has(id)) drawn.push(artifactElement(id, child.alt ?? '', columns))
    seen.add(id)
  }
  endText()
  return drawn.length === 1 ? (drawn[0] as JSX.Element) : Box({ flexDirection: 'column', children: drawn })
}

const sameFields = (one: readonly PageField[], other: readonly PageField[]) => JSON.stringify(one) === JSON.stringify(other)

export function artifactsIn<State extends ArtifactsState>(mod: Mod<State>): Section<'cmod-claude-code/Pages'> {
  const looks = new Map<string, PageLook>()
  const pictures = new Map<string, string>()
  const stateOf = (id: string): Shown | undefined => mod.state.memory.artifacts[id]
  const keep = (id: string, shown: Shown) => void (mod.state.memory.artifacts = { ...mod.state.memory.artifacts, [id]: shown })

  const load = async (id: string) => {
    const found = (await artifacts.list()).find((each) => each.id === id)
    if (found === undefined) throw new Error('This artifact was deleted')
    if (found.type === 'text/html') return keep(id, { status: 'page', title: found.title, regions: 0 })
    keep(id, { status: 'text', title: found.title, text: await artifacts.get(id).read() })
  }

  const read = (id: string) => void load(id).catch((error: unknown) => keep(id, { status: 'failed', why: messageOf(error) }))

  const retry = (id: string) => {
    pictures.delete(id)
    keep(id, { status: 'loading' })
    read(id)
  }

  const pages = keepPages(mod, {
    lookOf: (id) => (stateOf(id)?.status === 'page' ? looks.get(id) : undefined),
    show(id, { png, ...size }) {
      const before = stateOf(id)
      pictures.set(id, png)
      if (before?.status !== 'page') return 'redrawn'
      if (before.size !== undefined && before.size.columns === size.columns && before.size.rows === size.rows && sameFields(before.size.fields, size.fields)) return 'swapped'
      keep(id, { ...before, size })
      return 'redrawn'
    },
    fail: (id, why) => keep(id, { status: 'failed', why }),
    takeKeysBack(id) {
      const before = stateOf(id)
      if (before?.status === 'page') keep(id, { ...before, regions: before.regions + 1 })
    },
  })

  artifacts.onPublish(({ id, title, type }) => {
    const before = stateOf(id)
    if (before === undefined) return
    if (before.status !== 'page' || type !== 'text/html') return read(id)
    if (title !== before.title) keep(id, { ...before, title })
  })

  const titleLine = (id: string, title: string) => {
    const href = hrefOf({ kind: 'artifact' as never, id, session: sessions.current.id })
    return Box({ flexDirection: 'row', columnGap: 1, children: [Text({ bold: true, wrap: 'truncate-end', children: title }), ...(href === undefined ? [] : [Box({ flexShrink: 0, children: Link({ href, children: Text({ color: 'suggestion', children: fullScreenIcon }) }) })])] })
  }

  const drawPage = (id: string, shown: Extract<Shown, { status: 'page' }>, columns: number) => {
    drewPage()
    const theme = themes[drawnIn().theme.startsWith('light') ? 'light' : 'dark']
    const look = looks.get(id)
    if (look === undefined || look.columns !== columns || look.theme !== theme) {
      looks.set(id, { columns, theme })
      pages.refresh(id)
    }
    const png = pictures.get(id)
    const { size } = shown
    if (size === undefined || png === undefined) return star(id)
    return Box({
      width: size.columns,
      height: size.rows,
      children: [
        Image({ key: `page:${id}`, source: { png }, columns: size.columns, rows: size.rows, label: shown.title }),
        pageInput(id, `page-input:${id}`, { x: 0, y: 0, columns: size.columns, rows: size.rows }, false),
        ...size.fields.map((field, index) => pageInput(id, `page-field:${id}:${index}:${shown.regions}`, field, true)),
      ],
    })
  }

  drawnFor = (id, label, columns) => {
    const shown = stateOf(id)
    if (shown === undefined) {
      keep(id, { status: 'loading' })
      read(id)
    }
    if (shown?.status === 'failed') return Box({ flexDirection: 'row', columnGap: 1, children: [Text({ color: 'warning', wrap: 'truncate-end', children: shown.why }), Box({ flexShrink: 0, children: Button({ key: `retry:${id}`, dimColor: true, label: 'Retry', onPress: () => retry(id) }) })] })
    if (shown?.status === 'text') return Box({ borderStyle: 'round', borderColor: 'inactive', paddingX: 1, flexDirection: 'column', width: Math.min(columnsMax, columns), children: [titleLine(id, shown.title), Markdown({ text: shown.text })] })
    if (shown?.status === 'page') return Box({ flexDirection: 'column', children: [titleLine(id, shown.title), drawPage(id, shown, Math.min(columnsMax, columns))] })
    return Box({ flexDirection: 'column', children: [Text({ bold: true, wrap: 'truncate-end', children: label === '' ? id : label }), star(id)] })
  }

  return pages.section
}
