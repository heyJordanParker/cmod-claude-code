import { fs, Prompt, sessions, type BoardAttachment, type BoardMessage, type Mod, type Session } from '../../node_modules/@cmodjs/core/mod.js'
import { cmodPluginName } from '../../node_modules/@cmodjs/core/runtime/dependencies.js'
import { mailLineOf } from '../../node_modules/@cmodjs/core/records.js'
import { boardPostOf, subjectOf } from './mail.js'
import { Badge } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { ifMissing } from '../../node_modules/@cmodjs/core/utils/paths.js'
import { agentBadge, agentLook, type AgentLook } from './agents.js'
import { attachmentElement, loadAttachment, type AttachmentsState } from './attachments.js'
import { runsOf, wrappedOf } from './emphasis.js'
import { iconNamed } from './icons.js'
import { hasReference, keepTitles, referencesOf } from './references.js'
import { storeOf } from '../store.js'

export type ModLook = { readonly icon?: string; readonly color?: string }

type Sender = { readonly status: 'loading' } | { readonly status: 'known'; readonly look: AgentLook | null } | { readonly status: 'unknown'; readonly at: number }

export type MessagesState = { readonly memory: { senders: Readonly<Record<string, Sender>>; mods: Readonly<Record<string, ModLook>>; pictures: Readonly<Record<string, readonly BoardAttachment[]>> } }

const unknownRetryMs = 60_000

export const messagesMemory: MessagesState['memory'] = { senders: {}, mods: {}, pictures: {} }

const keptPosts = 64

const pictureColumns = 80

function messageIn(event: string): Partial<BoardMessage> {
  const opening = event.indexOf('<board-event>')
  const end = event.lastIndexOf('</board-event>')
  if (opening === -1 || end < opening) return {}
  return (JSON.parse(event.slice(opening + '<board-event>'.length, end)) as { readonly message?: Partial<BoardMessage> }).message ?? {}
}

const picturesOf = ({ attachments = [] }: Partial<BoardMessage>): readonly BoardAttachment[] => attachments.filter((file) => file.type.startsWith('image/'))

const mailLine = /^Message (\d+)(?: from (?:(.+?) \([0-9a-f]{8}\)|([0-9a-f]{8})|(.+?)(?= in #)))?(?: in #(\S+?))?(?:: (.*))?$/

const asTyped = (text: string, look: object) => [{ text, look }]

const typedChip = { color: 'suggestion' } as const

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
    const pictures = picturesOf(message)
    if (pictures.length === 0) return undefined
    for (const picture of pictures) loadAttachment(mod, picture.id)
    const id = String(mail.id)
    mod.state.memory.pictures = Object.fromEntries([...Object.entries(mod.state.memory.pictures).filter(([key]) => key !== id).slice(-(keptPosts - 1)), [id, pictures]])
    return undefined
  })
  const withPictures = (shown: JSX.Element, pictures: readonly BoardAttachment[]) =>
    pictures.length === 0 ? shown : Box({ flexDirection: 'column', children: [shown, ...pictures.map((picture) => attachmentElement(mod, picture.id, picture.name, pictureColumns))] })

  const row = (name: string, snippet: string, isSender = true, channel?: string) => {
    const shown = isSender ? agentBadge(senderOf(name), name) : Text({ children: name })
    return Text({ wrap: 'truncate-end', children: [shown, ...(channel === undefined ? [] : [Text({ dimColor: true, children: ` in #${channel}` })]), ...(snippet === '' ? [] : snippetRuns(snippet))] })
  }

  const typed = (text: string) =>
    Box({ flexDirection: 'row', marginTop: 1, marginBottom: 1, backgroundColor: 'userMessageBackground', children: [Text({ color: 'subtle', children: '\u276F ' }), wrappedOf(referencesOf(text, { color: 'text' }, asTyped, typedChip))] })

  mod.styles.add({
    kind: Prompt,
    render: (_current, { text, origin, from, isExpanded, Default }) => {
      if (isExpanded) return Default({})
      const wrapped = mailLineOf(text)
      const line = wrapped ?? (origin.kind === 'plugin' && origin.name === cmodPluginName ? text : undefined)
      const mail = line === undefined ? null : mailLine.exec(line)
      if (mail !== null) {
        const [, id, titled, hex, person, channel, subject = ''] = mail
        const pictures = channel === undefined || id === undefined ? [] : wrapped === undefined ? (mod.state.memory.pictures[id] ?? []) : picturesOf(messageIn(text))
        if (person !== undefined) return withPictures(row(person, subject, false, channel), pictures)
        const sender = titled ?? hex
        return withPictures(sender === undefined ? row(`Message ${id ?? ''}`, subject, false) : row(sender, subject, true, channel), pictures)
      }
      if (origin.kind === 'plugin' && origin.name !== cmodPluginName) return modRow(origin.name, snippetOf(text))
      const isTyped = origin.kind === 'composer' || (origin.kind === 'unclassified' && from === undefined)
      if (isTyped && hasReference(text)) return typed(text)
      if (from === undefined) return Default({})
      const posted = boardPostOf(text)
      return posted === undefined ? row(from.name, snippetOf(text)) : withPictures(row(from.name, subjectOf(posted.text), true, posted.channel), picturesOf(messageIn(text)))
    },
  })
}
