import { board, messageOf, type Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { Attachment } from '../../node_modules/@cmodjs/core/ui/markdown.js'
import { Box, Image, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'

type Loaded =
  | { readonly name: string; readonly type: string; readonly size: number; readonly png?: { readonly data: string; readonly width: number; readonly height: number }; readonly text?: string }
  | { readonly failure: string }
  | { readonly isLoading: true }

export type AttachmentsState = { readonly memory: { attachments: Readonly<Record<string, Loaded>> } }

export const attachmentsMemory: AttachmentsState['memory'] = { attachments: {} }

const shownTextMax = 200_000

const keptFiles = 16

const imageBytesMax = 2 * 1024 * 1024

const imageColumnsMax = 80

const imageRowsMax = 40

const languages: Readonly<Record<string, string>> = { ts: 'ts', tsx: 'tsx', js: 'js', jsx: 'jsx', json: 'json', py: 'python', rb: 'ruby', rs: 'rust', go: 'go', php: 'php', sh: 'sh', zsh: 'sh', yml: 'yaml', yaml: 'yaml', toml: 'toml', sql: 'sql', css: 'css', html: 'html', diff: 'diff', patch: 'diff', mmd: 'mermaid', mermaid: 'mermaid', csv: 'csv', log: 'text', txt: 'text' }

const isText = (type: string) => type.startsWith('text/') || type === 'application/json' || type === 'image/svg+xml'

const sizeText = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

function pngSize(bytes: Uint8Array): { readonly width: number; readonly height: number } | undefined {
  if (bytes.length < 24 || bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) return undefined
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

function base64Of(bytes: Uint8Array): string {
  let text = ''
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(text)
}

async function load(id: string): Promise<Loaded> {
  const { data, name, type, size } = await board.download(id)
  const png = type === 'image/png' && data.length <= imageBytesMax ? pngSize(data) : undefined
  if (png !== undefined) return { name, type, size, png: { data: base64Of(data), ...png } }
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
    return Box({ flexDirection: 'column', children: [Image({ key: 'image', source: { png: loaded.png.data }, columns: width, rows, label: label === '' ? loaded.name : label }), caption(label, loaded)] })
  }
  if (loaded.text === undefined) return Text({ wrap: 'wrap', children: `▤ ${captionText(label, loaded)} · cmod board download ${id}` })
  const language = languageOf(loaded.name, loaded.type)
  const body = loaded.type === 'text/markdown' ? loaded.text : `\`\`\`${language}\n${loaded.text.replace(/\n$/, '')}\n\`\`\``
  return Box({ flexDirection: 'column', children: [caption(label, loaded), Markdown({ key: 'file', text: body })] })
}

function kept(files: Readonly<Record<string, Loaded>>, id: string, file: Loaded): Readonly<Record<string, Loaded>> {
  return Object.fromEntries([...Object.entries(files).filter(([key]) => key !== id).slice(-(keptFiles - 1)), [id, file]])
}

export function loadAttachment<State extends AttachmentsState>(mod: Mod<State>, id: string): Loaded | undefined {
  const keep = (file: Loaded) => (mod.state.memory.attachments = kept(mod.state.memory.attachments, id, file))
  const loaded = mod.state.memory.attachments[id]
  if (loaded === undefined) {
    keep({ isLoading: true })
    void load(id).then(keep, (error: unknown) => keep({ failure: messageOf(error) }))
  }
  return loaded
}

export function attachmentElement<State extends AttachmentsState>(mod: Mod<State>, id: string, label: string, columns: number): JSX.Element {
  return drawn(id, label, loadAttachment(mod, id), columns)
}

export function attachments<State extends AttachmentsState>(mod: Mod<State>): void {
  mod.styles.add({
    kind: Attachment,
    render: (_current, { attachment: id, label, columns }) => attachmentElement(mod, id, label, columns),
  })
}
