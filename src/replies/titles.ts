import { messageOf, type InterfaceProvider, type Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { Heading, markdownBlocks } from '../../node_modules/@cmodjs/core/ui/markdown.js'
import { Box, Button, drawnIn, Image, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { AddHook } from '../../claude-code/src/register.js'
import type { TitleAt, TitlePicture, TitleRun } from '../../types/index.js'
import type { Section } from '../follow.js'
import { themeNow } from './artifacts.js'
import { codeChip, parsed, plainOf, segmentsOf, wrappedOf, type Look, type Segment } from './emphasis.js'

// Null is a title that stays text.
type Pictures = Readonly<Record<string, TitlePicture | null>>

export type TitlesState = { readonly memory: { titlePictures: Pictures } }

export const titlesMemory: TitlesState['memory'] = { titlePictures: {} }

// More titles than one screen holds, so a picture that leaves is off the screen and is not asked for again at once.
const keptTitles = 512

// The bullet of a reply, two columns before the icon, and the word Copy in its place.
const besideTitle = 8

// The proportion of a cell where the terminal does not say it.
const usualCell = { width: 18, height: 40 }

let cell: TitleAt['cell'] = usualCell

let drawsPictures = false

let opening: { readonly reply: string; readonly source: string } | undefined

const picturePrograms = ['ghostty', 'herdr']

/** Reads what a title's picture rests on before Claude Code draws a reply: the terminal, the size of its cells, and the title a reply opens with. */
export function followTitles(addHook: AddHook): void {
  addHook('ui.render', { component: 'AssistantMessage' }, async (claude, e, next) => {
    const [program, term, { value }] = await Promise.all([claude.env.get('TERM_PROGRAM'), claude.env.get('TERM'), claude.state.get({ plugin: 'engine', key: 'cellPixels' })])
    drawsPictures = picturePrograms.includes(program ?? '') || term === 'xterm-kitty'
    cell = value ?? usualCell
    const { text, isFirstOfReply } = e.props
    const source = isFirstOfReply && text.trimStart().startsWith('#') ? markdownBlocks(text, Heading)[0]?.source : undefined
    if (source !== undefined) opening = { reply: e.requestId, source }
    return next(e)
  })
}

const plainLooks: readonly (keyof Look)[] = ['bold', 'italic', 'color', 'backgroundColor']

/** The words of a title with their colors, or undefined when one of them opens something or has a look of its own. */
function runsOf(segments: readonly Segment[]): readonly TitleRun[] | undefined {
  const { colors } = themeNow()
  const isDrawn = ({ element, press, look }: Segment) => element === undefined && press === undefined && Object.keys(look).every((key) => plainLooks.includes(key as keyof Look)) && (look.color === undefined || look.color === codeChip.color) && (look.backgroundColor === undefined || look.color !== undefined)
  if (!segments.every(isDrawn)) return undefined
  return segments.map(({ text, look }) => ({ text: text.replace(/\s/g, ' '), color: String(look.color === undefined ? colors.foreground : colors.accent), ...(look.backgroundColor === undefined ? {} : { background: String(colors.muted) }) }))
}

export type DrawnTitle = { readonly source: string; readonly depth: number; readonly columns: number; readonly surface: string; readonly id?: string }

export function titlesIn<State extends TitlesState>(mod: Mod<State>): Section<'cmod-claude-code/Pictures'> {
  let provider: InterfaceProvider<'cmod-claude-code/Pictures'> | undefined
  const asked = new Set<string>()
  const keep = (titles: Pictures) => void (mod.state.memory.titlePictures = Object.fromEntries(Object.entries(titles).slice(-keptTitles)))
  const ask = (key: string, at: TitleAt) => {
    if (provider === undefined || asked.has(key)) return
    asked.add(key)
    void provider.title(at).then(
      (picture) => {
        asked.delete(key)
        keep({ ...mod.state.memory.titlePictures, [key]: picture })
      },
      (error: unknown) => mod.log(`cmod-claude-code draws a title as text, because its program made no picture of it: ${messageOf(error)}`, { level: 'warning' }),
    )
  }
  const copyOf = (key: string, words: string) =>
    Button({
      plain: true,
      key: `copy-title:${key}`,
      label: 'Copy',
      children: Text({ color: 'inactive', children: drawnIn().hasNerdFont ? '\u{F018F} ' : 'Copy' }),
      onPress: ({ surface }) => void engineOf(mod).claude.ui.copy(surface === 'browser' || surface === 'herdr' ? { text: words } : { text: words, surface }).catch((error: unknown) => mod.log(`cmod-claude-code could not copy a title: ${messageOf(error)}`, { level: 'warning' })),
    })
  mod.styles.add({
    kind: Heading,
    render: (_current, { source, depth, columns, surface, id }) => {
      const children = parsed(source)[0]?.children ?? []
      const segments = segmentsOf(children, { bold: true })
      const text = wrappedOf(segments)
      if (depth > 3) return Box({ marginBottom: -1, children: text })
      const level = depth as 1 | 2 | 3
      const isOpening = opening !== undefined && opening.reply === id && opening.source === source
      const free = level === 1 || isOpening ? 0 : 1
      const runs = drawsPictures && surface === 'terminal' ? runsOf(segments) : undefined
      const at = runs === undefined ? undefined : { runs, level, columns: Math.max(1, columns - besideTitle), cell }
      const key = JSON.stringify(at)
      const picture = at === undefined ? null : mod.state.memory.titlePictures[key]
      if (at !== undefined && picture === undefined) ask(key, at)
      if (picture === null || picture === undefined) return Box({ marginTop: free + (level === 3 || (isOpening && picture === null) ? 0 : 1), children: text })
      const words = children.map(plainOf).join('')
      return Box({
        marginTop: free,
        width: picture.columns + besideTitle - 2,
        height: picture.rows,
        children: [Image({ key: `title:${key}`, source: { png: picture.png }, columns: picture.columns, rows: picture.rows, label: words }), Box({ position: 'absolute', left: picture.end + 2, bottom: 0, children: copyOf(key, words) })],
      })
    },
  })
  return (found) => {
    provider = found
    asked.clear()
    keep(mod.state.memory.titlePictures)
    return () => void (provider = undefined)
  }
}
