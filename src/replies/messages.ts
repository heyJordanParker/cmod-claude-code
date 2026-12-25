import { fs, Prompt, sessions, type BoardArtifact, type BoardAttachment, type BoardMessage, type Mod, type Session } from '../../node_modules/@cmodjs/core/mod.js'
import { cmodPluginName } from '../../node_modules/@cmodjs/core/runtime/dependencies.js'
import { boardPostOf, mailLineOf, subjectOf } from '../../node_modules/@cmodjs/core/records.js'
import { Badge } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { ifMissing } from '../../node_modules/@cmodjs/core/utils/paths.js'
import { agentBadge, agentLook, type AgentLook } from './agents.js'
import { artifactElement } from './artifacts.js'
import { attachmentElement, loadAttachment, withFiles, type AttachmentsState, type NamedFile } from './attachments.js'
import { runsOf, wrappedOf, type Look, type Segment } from './emphasis.js'
import { iconNamed } from './icons.js'
import { hasReference, keepTitles, referencesOf } from './references.js'
import { storeOf } from '../store.js'

export type ModLook = { readonly icon?: string; readonly color?: string }

type Sender = { readonly status: 'loading' } | { readonly status: 'known'; readonly look: AgentLook | null } | { readonly status: 'unknown'; readonly at: number }

type Shown = { readonly pictures: readonly BoardAttachment[]; readonly artifacts: readonly BoardArtifact[]; readonly post?: string }

const nothingShown: Shown = { pictures: [], artifacts: [] }

export type MessagesState = { readonly memory: { senders: Readonly<Record<string, Sender>>; mods: Readonly<Record<string, ModLook>> }; readonly session: { posts: Readonly<Record<string, Shown>> } }

const unknownRetryMs = 60_000

export const messagesMemory: MessagesState['memory'] = { senders: {}, mods: {} }

export const messagesSession: MessagesState['session'] = { posts: {} }

const keptPosts = 64

const pictureColumns = 80

function messageIn(event: string): Partial<BoardMessage> {
  const opening = event.indexOf('<board-event>')
  const end = event.lastIndexOf('</board-event>')
  if (opening === -1 || end < opening) return {}
  return (JSON.parse(event.slice(opening + '<board-event>'.length, end)) as { readonly message?: Partial<BoardMessage> }).message ?? {}
}

const shownIn = ({ attachments = [], artifacts = [], id }: Partial<BoardMessage>): Shown => ({ pictures: attachments.filter((file) => file.type.startsWith('image/')), artifacts, ...(id === undefined ? {} : { post: id }) })

const mailLine = /^Message (\d+)(?: from (?:(.+?) \([0-9a-f]{8}\)|([0-9a-f]{8})|(.+?)(?= in #)))?(?: in #(\S+?))?(?:: (.*))?$/

const typedChip = { color: 'suggestion' } as const

const fileLink = /!?\[([^\]\n]*)\]\(attachment:([\w-]+)\)/g

const filesNamed = (text: string): readonly NamedFile[] => [...text.matchAll(fileLink)].map(([, name, id = '']) => ({ id, name: name || id }))

function asTyped(text: string, look: Look): Segment[] {
  const segments: Segment[] = []
  let from = 0
  for (const link of text.matchAll(fileLink)) {
    if (link.index > from) segments.push({ text: text.slice(from, link.index), look })
    segments.push({ text: ` ${link[1] || link[2]} `, look: { ...look, ...typedChip } })
    from = link.index + link[0].length
  }
  return from < text.length ? [...segments, { text: text.slice(from), look }] : segments
}

function partsOf(text: string): string[] {
  const parts: string[] = ['']
  for (const line of text.split('\n')) {
    parts.push(`${parts.pop() ?? ''}${line}\n`)
    if (filesNamed(line).length > 0) parts.push('')
  }
  return parts.map((part) => part.replace(/\n$/, '')).filter((part, index) => index === 0 || part !== '')
}

const snippetRuns = (snippet: string) => runsOf(referencesOf(` · ${snippet}`, { dimColor: true }, asTyped))

function snippetOf(body: string): string {
  const line = body.split('\n').find((each) => each.trim() !== '') ?? ''
  return line.replace(/^\s*(#+|[-*+]|\d+\.)\s+/, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim()
}

export function messageRows<State extends MessagesState & AttachmentsState>(mod: Mod<State>): void {
  let reading: Promise<void> | undefined
  const settle = (found: Readonly<Record<string, Sender>>) => {
    const at = Date.now()
    mod.state.memory.senders = Object.fromEntries(Object.entries({ ...mod.state.memory.senders, ...found }).map(([title, sender]) => [title, sender.status === 'loading' ? { status: 'unknown', at } : sender]))
  }
  const readSenders = (title: string) => {
    mod.state.memory.senders = { ...mod.state.memory.senders, [title]: { status: 'loading' } }
    reading ??= sessions
      .list({ running: true, everyProject: true })
      .then(async (listed) => {
        const looks = new Map<string, Promise<AgentLook | undefined>>()
        const lookOf = (session: Session) => {
          const key = JSON.stringify([session.agentType, session.color, session.project])
          const look = looks.get(key) ?? agentLook(session)
          looks.set(key, look)
          return look
        }
        const titled = listed.filter(({ title }) => title !== '')
        settle(Object.fromEntries(await Promise.all(titled.map(async (session) => [session.title, { status: 'known', look: (await lookOf(session)) ?? null }] as const))))
      })
      .catch((error: unknown) => {
        settle({})
        mod.log(`cmod read no running sessions, so a message's sender draws without its agent badge: ${String(error)}`)
      })
      .finally(() => (reading = undefined))
  }
  const senderOf = (title: string): AgentLook | null => {
    const sender = mod.state.memory.senders[title]
    if (sender === undefined || (sender.status === 'unknown' && Date.now() - sender.at > unknownRetryMs)) readSenders(title)
    return sender?.status === 'known' ? sender.look : null
  }

  const readMods = new Set<string>()
  const modLookOf = (name: string): ModLook | undefined => {
    const known = mod.state.memory.mods[name]
    if (known !== undefined || readMods.has(name)) return known
    readMods.add(name)
    void (async () => {
      const record = JSON.parse(await fs.read(`${await storeOf(mod)}/records/${name}.json`).catch(ifMissing('null'))) as { readonly root?: unknown } | null
      const manifest = typeof record?.root === 'string' ? (JSON.parse(await fs.read(`${record.root}/package.json`).catch(ifMissing('{}'))) as { readonly cmod?: { readonly icon?: unknown; readonly color?: unknown } }) : {}
      const { icon, color } = manifest.cmod ?? {}
      mod.state.memory.mods = { ...mod.state.memory.mods, [name]: { ...(typeof icon === 'string' ? { icon } : {}), ...(typeof color === 'string' ? { color } : {}) } }
    })().catch((error: unknown) => mod.log(`cmod read no look of ${name}, so its prompts draw with a plain badge: ${String(error)}`))
    return undefined
  }

  const modRow = (name: string, snippet: string) => {
    const look = modLookOf(name) ?? {}
    const glyph = iconNamed(look.icon)
    const badge = Badge({ ...(look.color === undefined ? {} : { color: look.color }), children: glyph === undefined ? name : `${glyph} ${name}` })
    return Text({ wrap: 'truncate-end', children: [badge, ...(snippet === '' ? [] : snippetRuns(snippet))] })
  }

  sessions.current.beforeMail((mail) => {
    const message = messageIn(mail.text)
    keepTitles(message.references ?? [])
    const shown = shownIn(message)
    if (shown.pictures.length + shown.artifacts.length === 0) return undefined
    for (const picture of shown.pictures) loadAttachment(mod, picture.id)
    const id = String(mail.id)
    mod.state.session.posts = Object.fromEntries([...Object.entries(mod.state.session.posts).filter(([key]) => key !== id).slice(-(keptPosts - 1)), [id, shown]])
    return undefined
  })
  const withShown = (line: JSX.Element, { pictures, artifacts, post }: Shown) =>
    pictures.length + artifacts.length === 0 ? line : Box({ flexDirection: 'column', children: [line, ...pictures.map((picture) => attachmentElement(mod, picture.id, picture.name, pictureColumns)), ...artifacts.map(({ id, title }) => artifactElement(id, title, pictureColumns, post))] })

  const row = (name: string, snippet: string, isSender = true, channel?: string) => {
    const shown = isSender ? agentBadge(senderOf(name), name) : Text({ children: name })
    return Text({ wrap: 'truncate-end', children: [shown, ...(channel === undefined ? [] : [Text({ dimColor: true, children: ` in #${channel}` })]), ...(snippet === '' ? [] : snippetRuns(snippet))] })
  }

  const typedPart = (text: string) => withFiles(wrappedOf(referencesOf(text, { color: 'text' }, asTyped, typedChip)), filesNamed(text), pictureColumns)

  const typed = (text: string) =>
    Box({ flexDirection: 'row', marginTop: 1, marginBottom: 1, backgroundColor: 'userMessageBackground', children: [Text({ color: 'subtle', children: '\u276F ' }), Box({ flexDirection: 'column', children: partsOf(text).map(typedPart) })] })

  mod.styles.add({
    kind: Prompt,
    render: (_current, { text, origin, from, isExpanded, Default }) => {
      if (isExpanded) return Default({})
      const wrapped = mailLineOf(text)
      const line = wrapped ?? (origin.kind === 'plugin' && origin.name === cmodPluginName ? text : undefined)
      const mail = line === undefined ? null : mailLine.exec(line)
      if (mail !== null) {
        const [, id, titled, hex, person, channel, subject = ''] = mail
        const shown = channel === undefined || id === undefined ? nothingShown : wrapped === undefined ? (mod.state.session.posts[id] ?? nothingShown) : shownIn(messageIn(text))
        if (person !== undefined) return withShown(row(person, subject, false, channel), shown)
        const sender = titled ?? hex
        return withShown(sender === undefined ? row(`Message ${id ?? ''}`, subject, false) : row(sender, subject, true, channel), shown)
      }
      if (origin.kind === 'plugin' && origin.name !== cmodPluginName) return modRow(origin.name, snippetOf(text))
      const isTyped = origin.kind === 'composer' || (origin.kind === 'plugin' && origin.asUser === true) || (origin.kind === 'unclassified' && from === undefined)
      if (isTyped && (hasReference(text) || filesNamed(text).length > 0)) return typed(text)
      if (from === undefined) return Default({})
      const posted = boardPostOf(text)
      return posted === undefined ? row(from.name, snippetOf(text)) : withShown(row(from.name, subjectOf(posted.text), true, posted.channel), shownIn(messageIn(text)))
    },
  })
}
