import { fs, Prompt, sessions, type Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { cmodPluginName } from '../../node_modules/@cmodjs/core/runtime/dependencies.js'
import { boardPostOf, subjectOf } from '../../node_modules/@cmodjs/core/runtime/interfaces.js'
import { Badge } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { ifMissing } from '../../node_modules/@cmodjs/core/utils/paths.js'
import { agentBadge, agentLook, type AgentLook } from './agents.js'
import { iconNamed } from './icons.js'
import { configRootOf, storeOf } from '../store.js'

export type ModLook = { readonly icon?: string; readonly color?: string }

type Sender = { readonly status: 'loading' } | { readonly status: 'known'; readonly look: AgentLook | null } | { readonly status: 'unknown'; readonly at: number }

export type MessagesState = { readonly memory: { senders: Readonly<Record<string, Sender>>; mods: Readonly<Record<string, ModLook>> } }

const unknownRetryMs = 60_000

export const messagesMemory: MessagesState['memory'] = { senders: {}, mods: {} }

const mailLine = /^Message (\d+)(?: from (?:(.+?) \([0-9a-f]{8}\)|([0-9a-f]{8})|(.+?)(?= in #)))?(?: in #(\S+?))?(?:: (.*))?$/

function snippetOf(body: string): string {
  const line = body.split('\n').find((each) => each.trim() !== '') ?? ''
  return line.replace(/^\s*(#+|[-*+]|\d+\.)\s+/, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim()
}

export function messageRows<State extends MessagesState>(mod: Mod<State>): void {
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
        const configRoot = await configRootOf(mod)
        const found: Record<string, Sender> = {}
        for (const session of listed) if (session.title !== '') found[session.title] = { status: 'known', look: (await agentLook(configRoot, session)) ?? null }
        settle(found)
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
    return Text({ wrap: 'truncate-end', children: [badge, ...(snippet === '' ? [] : [Text({ dimColor: true, children: ` · ${snippet}` })])] })
  }

  const row = (name: string, snippet: string, isSender = true, channel?: string) => {
    const shown = isSender ? agentBadge(senderOf(name), name) : Text({ children: name })
    return Text({ wrap: 'truncate-end', children: [shown, ...(channel === undefined ? [] : [Text({ dimColor: true, children: ` in #${channel}` })]), ...(snippet === '' ? [] : [Text({ dimColor: true, children: ` · ${snippet}` })])] })
  }

  mod.styles.add({
    kind: Prompt,
    render: (_current, { text, origin, from, isExpanded, Default }) => {
      if (isExpanded) return Default({})
      const mail = origin.kind === 'plugin' && origin.name === cmodPluginName ? mailLine.exec(text) : null
      if (mail !== null) {
        const [, id, titled, hex, person, channel, subject = ''] = mail
        if (person !== undefined) return row(person, subject, false, channel)
        const sender = titled ?? hex
        return sender === undefined ? row(`Message ${id ?? ''}`, subject, false) : row(sender, subject, true, channel)
      }
      if (origin.kind === 'plugin' && origin.name !== cmodPluginName) return modRow(origin.name, snippetOf(text))
      if (from === undefined) return Default({})
      const posted = boardPostOf(text)
      return posted === undefined ? row(from.name, snippetOf(text)) : row(from.name, subjectOf(posted.text), true, posted.channel)
    },
  })
}
