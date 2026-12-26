import { initWasm, Resvg } from '@resvg/resvg-wasm'
import resvg from '@resvg/resvg-wasm/index_bg.wasm' with { type: 'file' }
import type { TitleAt, TitlePicture, TitleRun } from '../../types/index.js'
import bold from '../fonts/JetBrainsMono-Bold.ttf' with { type: 'file' }
import extraBold from '../fonts/JetBrainsMono-ExtraBold.ttf' with { type: 'file' }

// `size` is the height of the letters' font and `rows` what one line of them takes, both in rows of the terminal.
const levels = { 1: { size: 1.7, rows: 2, font: extraBold, weight: 800 }, 2: { size: 1.2, rows: 2, font: extraBold, weight: 800 }, 3: { size: 0.9, rows: 1, font: bold, weight: 700 } } as const

// The proportions of JetBrains Mono, in parts of its size: how far each letter moves the pen, the space above the baseline and the longest letter below it.
const advance = 0.6
const above = 0.94
const below = 0.21

// How much of a terminal's row lies below its baseline.
const belowRow = 0.23

type Letter = { readonly text: string; readonly run: TitleRun }

type Font = { readonly bytes: Uint8Array; readonly letters: ReadonlySet<number> }

/** The letters a TrueType font draws, from the format 4 table of its `cmap`. */
function lettersOf(font: Uint8Array): ReadonlySet<number> {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength)
  const tables = Array.from({ length: view.getUint16(4) }, (_, index) => 12 + index * 16)
  const cmap = view.getUint32((tables.find((at) => view.getUint32(at) === 0x636d6170) ?? 0) + 8)
  const parts = Array.from({ length: view.getUint16(cmap + 2) }, (_, index) => cmap + view.getUint32(cmap + 8 + index * 8))
  const at = parts.find((part) => view.getUint16(part) === 4)
  if (at === undefined) throw new Error('The font of the titles lists its letters in no format 4 table')
  const length = view.getUint16(at + 6)
  const letters = new Set<number>()
  for (let segment = 0; segment < length; segment += 2) {
    const last = view.getUint16(at + 14 + segment)
    const first = view.getUint16(at + 16 + length + segment)
    const delta = view.getUint16(at + 16 + 2 * length + segment)
    const offsetAt = at + 16 + 3 * length + segment
    const offset = view.getUint16(offsetAt)
    for (let letter = first; letter <= last && letter !== 0xffff; letter += 1) {
      const glyph = offset === 0 ? letter + delta : view.getUint16(offsetAt + offset + 2 * (letter - first))
      if ((glyph & 0xffff) !== 0) letters.add(letter)
    }
  }
  return letters
}

const fonts = new Map<string, Promise<Font>>()

function fontAt(path: string): Promise<Font> {
  const known = fonts.get(path) ?? Bun.file(path).bytes().then((bytes) => ({ bytes, letters: lettersOf(bytes) }))
  fonts.set(path, known)
  return known
}

let started: Promise<void> | undefined

const renderer = () => (started ??= Bun.file(resvg).arrayBuffer().then((module) => initWasm(module)))

function linesOf(letters: readonly Letter[], most: number): Letter[][] {
  const lines: Letter[][] = []
  let rest = [...letters]
  while (rest.length > most) {
    const space = rest.slice(0, most + 1).findLastIndex(({ text }) => text === ' ')
    lines.push(rest.slice(0, space > 0 ? space : most))
    rest = rest.slice(space > 0 ? space + 1 : most)
  }
  return [...lines, rest]
}

function runsIn(line: readonly Letter[]): { readonly run: TitleRun; readonly at: number; readonly text: string }[] {
  const runs: { run: TitleRun; at: number; text: string }[] = []
  line.forEach(({ text, run }, at) => {
    const last = runs.at(-1)
    if (last?.run === run) last.text += text
    else runs.push({ run, at, text })
  })
  return runs
}

const escaped = (text: string) => text.replace(/[&<>]/g, (sign) => `&#${sign.charCodeAt(0)};`)

/** Draws a title for a terminal's cells, broken between words to `columns`, or null when the font lacks one of its letters. */
export async function titleOf({ runs, level, columns, cell }: TitleAt): Promise<TitlePicture | null> {
  const { size, rows, font: path, weight } = levels[level]
  const font = await fontAt(path)
  const letters = runs.flatMap((run) => [...run.text].map((text) => ({ text, run })))
  if (letters.some(({ text }) => !font.letters.has(text.codePointAt(0) ?? 0))) return null
  await renderer()
  const pixels = size * cell.height
  const step = pixels * advance
  const lines = linesOf(letters, Math.max(1, Math.floor((columns * cell.width) / step)))
  const cellsOf = (line: readonly Letter[]) => Math.ceil((line.length * step) / cell.width)
  const width = Math.max(1, ...lines.map(cellsOf))
  const lifted = Math.max(0, below * size - belowRow)
  const drawn = lines.flatMap((line, index) => {
    const baseline = ((index + 1) * rows - belowRow - lifted) * cell.height
    return runsIn(line).map(({ run, at, text }) => {
      const x = at * step
      const behind = run.background === undefined ? '' : `<rect x="${x}" y="${baseline - above * pixels}" width="${text.length * step}" height="${(above + below) * pixels}" fill="${run.background}"/>`
      return `${behind}<text x="${x}" y="${baseline}" fill="${run.color}" xml:space="preserve">${escaped(text)}</text>`
    })
  })
  const image = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${width * cell.width}" height="${lines.length * rows * cell.height}" font-family="JetBrains Mono" font-weight="${weight}" font-size="${pixels}">${drawn.join('')}</svg>`, { font: { fontBuffers: [font.bytes], loadSystemFonts: false } })
  const rendered = image.render()
  const png = Buffer.from(rendered.asPng()).toString('base64')
  rendered.free()
  image.free()
  return { png, columns: width, rows: lines.length * rows, end: cellsOf(lines.at(-1) ?? []) }
}
