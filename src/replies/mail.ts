import { isObject } from '../../node_modules/@cmodjs/core/records.js'

const subjectMax = 120

export function boardPostOf(body: string): { readonly sender: string; readonly channel: string; readonly text: string } | undefined {
  const opening = /^\s*<board-event>/.exec(body)?.[0]
  const end = body.lastIndexOf('</board-event>')
  if (opening === undefined || end < opening.length) return undefined
  const parsed: unknown = JSON.parse(body.slice(opening.length, end))
  if (!isObject(parsed) || parsed['type'] !== 'message.posted' || !isObject(parsed['message'])) return undefined
  const { channel, text, author } = parsed['message']
  if (typeof channel !== 'string' || typeof text !== 'string' || !isObject(author) || typeof author['name'] !== 'string') return undefined
  const handle = author['kind'] === 'agent' && typeof author['handle'] === 'string' ? ` (${author['handle']})` : ''
  return { sender: `${author['name']}${handle}`, channel, text }
}

export function subjectOf(body: string): string {
  const first = body.split('\n').find((line) => line.trim() !== '')?.replace(/^\s*(#+|[-*+>]|\d+\.)\s+/, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim() ?? ''
  return first.length > subjectMax ? `${first.slice(0, subjectMax - 1)}…` : first
}
