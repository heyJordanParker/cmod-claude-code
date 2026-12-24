import { board, messageOf, type InterfaceProvider, type Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { Attachment } from '../../node_modules/@cmodjs/core/ui/markdown.js'
import { Box, Image, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { PicturePng } from '../../types/index.js'
import type { Section } from '../follow.js'
import type { Node } from './emphasis.js'

const address = 'attachment:'

export type NamedFile = { readonly id: string; readonly name: string }

export function fileOf(node: Node): NamedFile | undefined {
  if ((node.type !== 'link' && node.type !== 'image') || node.url?.startsWith(address) !== true) return undefined
  const id = node.url.slice(address.length)
  return { id, name: (node.type === 'image' ? (node.alt ?? '') : textOf(node)) || id }
}

const textOf = (node: Node): string => node.value ?? (node.children ?? []).map(textOf).join('')

export const filesIn = (node: Node): readonly NamedFile[] => {
  const file = fileOf(node)
  return file === undefined ? (node.children ?? []).flatMap(filesIn) : [file]
}

export const holdsFile = (node: Node): boolean => filesIn(node).length > 0

type Loaded =
  | { readonly name: string; readonly type: string; readonly size: number; readonly png?: PicturePng; readonly text?: string }
  | { readonly failure: string }
  | { readonly isLoading: true }

export type AttachmentsState = { readonly memory: { attachments: Readonly<Record<string, Loaded>> } }

export const attachmentsMemory: AttachmentsState['memory'] = { attachments: {} }

const shownTextMax = 200_000

const keptFiles = 16

const imageColumnsMax = 80

const imageRowsMax = 40

const languages: Readonly<Record<string, string>> = { ts: 'ts', tsx: 'tsx', js: 'js', jsx: 'jsx', json: 'json', py: 'python', rb: 'ruby', rs: 'rust', go: 'go', php: 'php', sh: 'sh', zsh: 'sh', yml: 'yaml', yaml: 'yaml', toml: 'toml', sql: 'sql', css: 'css', html: 'html', diff: 'diff', patch: 'diff', mmd: 'mermaid', mermaid: 'mermaid', csv: 'csv', log: 'text', txt: 'text' }

const isPicture = (type: string) => type.startsWith('image/') && type !== 'image/svg+xml'

const isText = (type: string) => type.startsWith('text/') || type === 'application/json' || type === 'image/svg+xml'

const sizeText = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

function base64Of(bytes: Uint8Array): string {
  let text = ''
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(text)
}

let pictures: InterfaceProvider<'cmod-claude-code/Pictures'> | undefined

const waiting = new Set<string>()

async function load(mod: Mod<AttachmentsState>, id: string): Promise<Loaded> {
  const { data, name, type, size } = await board.download(id)
  if (isPicture(type)) {
    const png = await pictures?.png(base64Of(data)).catch((error: unknown) => void mod.log(`cmod-claude-code draws ${name} by its name, because its program made no picture of it: ${messageOf(error)}`, { level: 'warning' }))
    if (png === undefined) waiting.add(id)
    return { name, type, size, ...(png === undefined || png === null ? {} : { png }) }
  }
  if (isText(type) && data.length <= shownTextMax) return { name, type, size, text: new TextDecoder().decode(data) }
  return { name, type, size }
}

function languageOf(name: string, type: string): string {
  if (type === 'text/vnd.mermaid') return 'mermaid'
  if (type === 'application/json') return 'json'
  const dot = name.lastIndexOf('.')
  return (dot > 0 ? languages[name.slice(dot + 1).toLowerCase()] : undefined) ?? 'text'
}

type Described = { readonly name: string; readonly type: string; readonly size: number }

const captionText = (label: string, file: Described) => `${label !== '' && label !== file.name ? `${label} · ` : ''}${file.name} · ${file.type} · ${sizeText(file.size)}`

const caption = (label: string, file: Described) => Text({ color: 'inactive', wrap: 'truncate-end', children: captionText(label, file) })

function drawn(id: string, label: string, loaded: Loaded | undefined, columns: number): JSX.Element {
  if (loaded === undefined || 'isLoading' in loaded) return Text({ color: 'inactive', children: `◌ ${label === '' ? id : label}` })
  if ('failure' in loaded) return Text({ color: 'warning', wrap: 'wrap', children: `⚠ ${label === '' ? id : label}: ${loaded.failure}` })
  if (loaded.png !== undefined) {
    const width = Math.max(1, Math.min(imageColumnsMax, columns, loaded.png.width))
    const rows = Math.max(1, Math.min(imageRowsMax, Math.round((width * loaded.png.height) / loaded.png.width / 2)))
    return Box({ flexDirection: 'column', children: [Image({ key: id, source: { png: loaded.png.data }, columns: width, rows, label: label === '' ? loaded.name : label }), caption(label, loaded)] })
  }
  if (loaded.text === undefined) return Text({ wrap: 'wrap', children: `▤ ${captionText(label, loaded)} · cmod board download ${id}` })
  const language = languageOf(loaded.name, loaded.type)
  const body = loaded.type === 'text/markdown' ? loaded.text : `\`\`\`${language}\n${loaded.text.replace(/\n$/, '')}\n\`\`\``
  return Box({ flexDirection: 'column', children: [caption(label, loaded), Markdown({ text: body })] })
}

function kept(files: Readonly<Record<string, Loaded>>, id: string, file: Loaded): Readonly<Record<string, Loaded>> {
  return Object.fromEntries([...Object.entries(files).filter(([key]) => key !== id).slice(-(keptFiles - 1)), [id, file]])
}

export function loadAttachment<State extends AttachmentsState>(mod: Mod<State>, id: string): Loaded | undefined {
  const keep = (file: Loaded) => (mod.state.memory.attachments = kept(mod.state.memory.attachments, id, file))
  const loaded = mod.state.memory.attachments[id]
  if (loaded === undefined) {
    keep({ isLoading: true })
    void load(mod as unknown as Mod<AttachmentsState>, id).then(keep, (error: unknown) => keep({ failure: messageOf(error) }))
  }
  return loaded
}

export function attachmentElement<State extends AttachmentsState>(mod: Mod<State>, id: string, label: string, columns: number): JSX.Element {
  return drawn(id, label, loadAttachment(mod, id), columns)
}

let drawnFor: ((file: NamedFile, columns: number) => JSX.Element) | undefined

export function withFiles(text: JSX.Element, files: readonly NamedFile[], columns: number): JSX.Element {
  if (files.length === 0) return text
  const each = [...new Map(files.map((file) => [file.id, file])).values()]
  return Box({ flexDirection: 'column', children: [text, ...each.map((file) => drawnFor?.(file, columns) ?? Text({ children: file.name }))] })
}

export function attachments<State extends AttachmentsState>(mod: Mod<State>): Section<'cmod-claude-code/Pictures'> {
  pictures = undefined
  waiting.clear()
  drawnFor = ({ id, name }, columns) => attachmentElement(mod, id, name, columns)
  mod.styles.add({
    kind: Attachment,
    render: (_current, { attachment: id, label, columns }) => attachmentElement(mod, id, label, columns),
  })
  return (found) => {
    pictures = found
    if (waiting.size > 0) mod.state.memory.attachments = Object.fromEntries(Object.entries(mod.state.memory.attachments).filter(([id]) => !waiting.has(id)))
    waiting.clear()
    return () => void (pictures = undefined)
  }
}
