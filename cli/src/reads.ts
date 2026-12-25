import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { NativeId, sessionOfNative, type SessionId, type SubagentId } from '@cmodjs/core/ids.js'
import { claudeCodeHarness, isObject, type SessionMetadata } from '@cmodjs/core/records.js'
import { Message, type Unplaced } from '@cmodjs/core/session/context/turn/message/message.js'
import { ToolCall } from '@cmodjs/core/session/context/turn/message/tool-call.js'
import { ToolResult } from '@cmodjs/core/session/context/turn/message/tool-result.js'
import { createConversation, emptyConversation, metadataOf, type ConversationState, type SessionChange } from '@cmodjs/core/session/conversation.js'
import { UsageChange } from '@cmodjs/core/session/session.js'
import type { Request } from '@cmodjs/core/telemetry.js'
import { factsAfter, hasTranscript, isInOneFolder, noFacts, placeReader, projectFolders, sessionTranscripts, sizeOf, stepThrough, usageOfRow, type Facts, type LineAt, type Place, type Step, type Transcript } from './cmod/history.js'

export type HeldSession = { readonly native: NativeId; readonly revision: string }

export type SessionFacts = { readonly title: string | null; readonly model: string | null; readonly color: string | null; readonly agentType: string | null; readonly effort: string | null; readonly cwd: string | null; readonly forkedFrom: NativeId | null; readonly metadata: SessionMetadata; readonly goal: string | null }

export type ReplyRequest = Request & { readonly id: string; readonly task?: SubagentId; readonly at: string; readonly cacheCreationHour: number; readonly isFast: boolean }

export type PlacedChange = { readonly change: SessionChange; readonly place: string | null }

export type ChangePage = { readonly changes: readonly PlacedChange[]; readonly requests: readonly ReplyRequest[]; readonly session: SessionFacts; readonly cursor: string; readonly isRestart: boolean; readonly isLast: boolean; readonly places?: string }

export type Handover = { readonly files: readonly { readonly path: string; readonly offset: number }[]; readonly state: ConversationState; readonly session: Partial<SessionFacts>; readonly messages: string }

type Kept = {
  readonly folder?: string
  readonly offsets: Readonly<Record<string, number>>
  readonly state: ConversationState
  readonly facts: Facts
  readonly calls: Readonly<Record<string, number>>
  readonly requested: Readonly<Record<string, ReplyRequest>>
  readonly held?: LineAt
}

const readsVersion = 2

const pageBytes = 2_097_152

const keptCursors = 8

const transcriptName = /^(.+)\.jsonl$/

const subagentName = /^agent-(.+)\.jsonl$/

type Listing = { readonly changedAt: number; readonly names: ReadonlySet<string> }

// A folder's own time changes with each file added to it or removed from it, so
// a folder is listed again only then, as git's untracked cache does. One changed
// within the last second is listed each time, because a file system's clock can
// give two changes one time.
const settledMs = 1000

let listings: ReadonlyMap<string, Listing> = new Map()

const noNames: ReadonlySet<string> = new Set()

function namesIn(folder: string, listed: Map<string, Listing>): ReadonlySet<string> {
  const changedAt = statSync(folder, { throwIfNoEntry: false })?.mtimeMs
  if (changedAt === undefined) return noNames
  const known = listings.get(folder)
  const listing = known?.changedAt === changedAt ? known : { changedAt, names: new Set(readdirSync(folder)) }
  if (Date.now() - changedAt > settledMs) listed.set(folder, listing)
  return listing.names
}

export function sessions(): HeldSession[] {
  const listed = new Map<string, Listing>()
  const found = new Map<NativeId, { readonly revision: string; readonly changedAt: number; readonly writtenAt: number }>()
  for (const folder of projectFolders()) {
    const names = namesIn(folder, listed)
    for (const name of names) {
      const native = transcriptName.exec(name)?.[1]
      if (!NativeId.is(native)) continue
      const other = found.get(native)
      if (other !== undefined && other.writtenAt >= (statSync(join(folder, name), { throwIfNoEntry: false })?.mtimeMs ?? 0)) continue
      const subagents = join(folder, native, 'subagents')
      const tasks = names.has(native) ? [...namesIn(subagents, listed)].filter((each) => subagentName.test(each)) : []
      const files = [join(folder, name), ...tasks.map((each) => join(subagents, each))]
      const stats = files.map((path) => statSync(path, { throwIfNoEntry: false }))
      const seen = stats.map((stat) => (stat === undefined ? '' : `${stat.size}:${stat.mtimeMs}`))
      found.set(native, { revision: Bun.hash(seen.join()).toString(36), changedAt: stats.reduce((latest, stat) => Math.max(latest, stat?.mtimeMs ?? 0), 0), writtenAt: stats[0]?.mtimeMs ?? 0 })
    }
  }
  listings = listed
  return [...found].toSorted(([, one], [, other]) => other.changedAt - one.changedAt).map(([native, { revision }]) => ({ native, revision }))
}

function transcriptsOf(native: string): Transcript[] {
  return sessionTranscripts(sessionOf(native))
}

function sessionOf(native: string): SessionId {
  return sessionOfNative({ harness: claudeCodeHarness, id: NativeId.parse(native) })
}

export function changes(native: string, { after }: { readonly after: string | null }, folder: string, limit = pageBytes): ChangePage {
  const transcripts = transcriptsOf(native)
  const handed = after?.startsWith('{') === true ? (JSON.parse(after) as Handover) : undefined
  const kept = handed !== undefined ? keptFrom(handed, transcripts) : after === null ? undefined : keptAt(folder, native, after)
  const start = kept !== undefined && isReadOn(kept, transcripts) ? kept : undefined
  const { page, next } = readOn(sessionOf(native), transcripts, start, limit)
  const cursor = cursorOf(next)
  keep(folder, native, cursor, next, after)
  return { ...page, cursor, isRestart: after !== null && start === undefined, ...(handed === undefined ? {} : { places: placesOf(handed) }) }
}

export function state(native: string, folder: string): ConversationState | null {
  if (!hasTranscript(sessionOf(native))) return null
  const transcripts = transcriptsOf(native)
  const kept = lastKept(folder, native)
  let read = kept !== undefined && isReadOn(kept, transcripts) ? kept : undefined
  for (;;) {
    const { page, next } = readOn(sessionOf(native), transcripts, read, pageBytes)
    if (page.isLast) return next.state
    read = next
  }
}

export function* pagesOf(native: string): Generator<{ readonly changes: readonly PlacedChange[]; readonly state: ConversationState }> {
  const transcripts = transcriptsOf(native)
  let kept: Kept | undefined
  for (let isLast = false; !isLast; ) {
    const { page, next } = readOn(sessionOf(native), transcripts, kept, pageBytes)
    yield { changes: page.changes, state: next.state }
    kept = next
    isLast = page.isLast
  }
}

function readOn(session: SessionId, transcripts: readonly Transcript[], start: Kept | undefined, limit: number): { readonly page: Pick<ChangePage, 'changes' | 'requests' | 'session' | 'isLast'>; readonly next: Kept } {
  const conversation = createConversation(start?.state ?? emptyConversation(session))
  const offsets = new Map(transcripts.map(({ path, task }) => [path, start?.offsets[task ?? ''] ?? 0]))
  const calls = new Map(Object.entries(start?.calls ?? {}))
  const requested = new Map(Object.entries(start?.requested ?? {}))
  const placed: PlacedChange[] = []
  const requests = new Map<string, ReplyRequest>()
  let facts = start?.facts ?? noFacts
  let held = start?.held
  const { reached, isEnded } = stepThrough(
    conversation,
    transcripts,
    offsets,
    (step) => {
      if (step.at.task === undefined) facts = factsAfter(facts, session, step.raw, step.row)
      const request = requestOf(step)
      if (request !== undefined) {
        const told = requested.get(request.task ?? '')
        if (requests.has(request.id) || told === undefined || !Bun.deepEquals({ ...told, at: request.at }, request)) requests.set(request.id, request)
        requested.set(request.task ?? '', request)
      }
      for (const change of step.changes) {
        if (change.type !== Message) {
          placed.push({ change, place: null })
          continue
        }
        const { message } = change
        const { released } = step
        const isReleased = released !== undefined && isOf(message.id, released.row)
        const at = isReleased ? released : step.at
        const call = message.type === ToolResult ? calls.get(message.callId) : undefined
        if (message.type === ToolCall) calls.set(message.callId, at.offset)
        if (message.type === ToolResult) calls.delete(message.callId)
        const place = placeText({ task: at.task ?? '', offset: at.offset, length: at.length, part: message.id === at.row ? 0 : Number(message.id.slice(at.row.length + 1)), ...(call === undefined ? {} : { call }) })
        placed.push({ change, place })
      }
      const usage = step.at.task === undefined && step.changes.length > 0 ? usageOfRow(step.raw) : undefined
      if (usage !== undefined) placed.push({ change: { type: UsageChange, usage }, place: null })
      held = step.holding
    },
    { limit, ...(held === undefined ? {} : { held }) },
  )
  return {
    page: { changes: placed, requests: [...requests.values()], session: sessionFacts(facts, conversation.state), isLast: isEnded },
    next: {
      ...(transcripts[0] === undefined ? {} : { folder: transcripts[0].folder }),
      offsets: Object.fromEntries(transcripts.map(({ path, task }) => [task ?? '', reached.get(path) ?? offsets.get(path) ?? 0])),
      state: conversation.state,
      facts,
      calls: Object.fromEntries(calls),
      requested: Object.fromEntries(requested),
      ...(held === undefined ? {} : { held }),
    },
  }
}

function isOf(message: string, row: string): boolean {
  return message === row || message.startsWith(`${row}:`)
}

function requestOf({ at, raw }: Step): ReplyRequest | undefined {
  const message = raw['type'] === 'assistant' && raw['forkedFrom'] === undefined && isObject(raw['message']) ? raw['message'] : undefined
  const usage = usageOfRow(raw)
  if (message === undefined || usage === undefined || typeof message['id'] !== 'string' || typeof raw['timestamp'] !== 'string') return undefined
  const counts = message['usage'] as Readonly<Record<string, unknown>>
  const count = (key: string, of = counts) => (typeof of[key] === 'number' ? of[key] : 0)
  const written = isObject(counts['cache_creation']) ? counts['cache_creation'] : {}
  return { id: message['id'], ...(at.task === undefined ? {} : { task: at.task }), at: raw['timestamp'], model: usage.model, kind: at.task === undefined ? 'turn' : 'subagent', input: count('input_tokens'), output: count('output_tokens'), cacheRead: count('cache_read_input_tokens'), cacheCreation: count('cache_creation_input_tokens'), costUsd: null, durationMs: null, cacheCreationHour: count('ephemeral_1h_input_tokens', written), isFast: counts['speed'] === 'fast' }
}

function sessionFacts({ title, customTitle, model, modelChoice, color, agentType, agentChoice, effort, cwd, forkedFrom }: Facts, state: ConversationState): SessionFacts {
  return { title: customTitle ?? title, model: modelChoice ?? model, color: color === 'default' ? null : color, agentType: agentChoice ?? agentType, effort, cwd, forkedFrom: forkedFrom === null ? null : NativeId.parse(forkedFrom), metadata: metadataOf(state), goal: state.goal ?? null }
}

// A session that went on in another folder is another file, so what was read of
// the one it left says nothing about it. A file that moved is still the same.
// What an earlier version kept names no folder.
function isSameFile({ folder }: Kept, [main]: readonly Transcript[]): boolean {
  if (main === undefined || folder === main.folder) return true
  return folder === undefined ? isInOneFolder(main.session) : !existsSync(join(folder, basename(main.path)))
}

function isReadOn(kept: Kept, transcripts: readonly Transcript[]): boolean {
  if (!isSameFile(kept, transcripts)) return false
  const paths = new Map(transcripts.map(({ path, task }) => [task ?? '', path]))
  return Object.entries(kept.offsets).every(([task, offset]) => {
    const path = paths.get(task)
    return offset === 0 || (path !== undefined && sizeOf(path) >= offset)
  })
}

function placeText({ task, offset, length, part, call }: Place): string {
  return [task, offset, length, part, ...(call === undefined ? [] : [call])].join(':')
}

const placePattern = /^([^:]*):(\d+):(\d+):(\d+)(?::(\d+))?$/

export function placeIn(text: string): Place | undefined {
  const [, task, offset, length, part, call] = placePattern.exec(text) ?? []
  return task === undefined ? undefined : { task, offset: Number(offset), length: Number(length), part: Number(part), ...(call === undefined ? {} : { call: Number(call) }) }
}

export function messages(native: string, places: readonly string[]): (Unplaced | null)[] {
  const reader = placeReader(transcriptsOf(native))
  try {
    return places.map((text) => {
      const place = placeIn(text)
      return place === undefined ? null : (reader.messageAt(place) ?? null)
    })
  } finally {
    reader.close()
  }
}

function taskOf(path: string): string {
  return subagentName.exec(path.slice(path.lastIndexOf('/') + 1))?.[1] ?? ''
}

function keptFrom({ files, state, session }: Handover, transcripts: readonly Transcript[]): Kept {
  const offsets = new Map(files.map(({ path, offset }) => [taskOf(path), offset]))
  return { offsets: Object.fromEntries(transcripts.map(({ task }) => [task ?? '', offsets.get(task ?? '') ?? 0])), state, facts: { ...noFacts, ...session }, calls: {}, requested: {} }
}

function placesOf({ files, messages: held }: Handover): string {
  const tasks = files.map(({ path }) => taskOf(path))
  return held === '' ? '' : held.split('\n').map((line) => {
    const at = line.indexOf(':')
    return `${tasks[Number(line.slice(0, at))]}${line.slice(at)}`
  }).join('\n')
}

function cursorOf({ folder, offsets, held }: Kept): string {
  return `${readsVersion}-${offsets[''] ?? 0}-${Bun.hash(JSON.stringify([folder, offsets, held?.offset])).toString(36)}`
}

const cursorPattern = new RegExp(`^${readsVersion}-\\d+-[0-9a-z]+$`)

let last: { readonly path: string; readonly kept: Kept } | undefined

function keptAt(folder: string, native: string, cursor: string): Kept | undefined {
  if (!cursorPattern.test(cursor)) return undefined
  const path = keptPath(folder, native, cursor)
  if (!existsSync(path)) return undefined
  return last?.path === path ? last.kept : (JSON.parse(Buffer.from(Bun.zstdDecompressSync(readFileSync(path))).toString('utf8')) as Kept)
}

function lastKept(folder: string, native: string): Kept | undefined {
  const [newest] = keptNames(folder, native)
  return newest === undefined ? undefined : keptAt(folder, native, newest.slice(0, -'.json.zst'.length))
}

function keptNames(folder: string, native: string): string[] {
  const held = join(folder, native)
  const kept = existsSync(held) ? readdirSync(held).flatMap((name) => (name.endsWith('.json.zst') ? [{ name, at: statSync(join(held, name)).mtimeMs }] : [])) : []
  return kept.toSorted((one, other) => other.at - one.at).map(({ name }) => name)
}

function keptPath(folder: string, native: string, cursor: string): string {
  return join(folder, native, `${cursor}.json.zst`)
}

function keep(folder: string, native: string, cursor: string, kept: Kept, asked: string | null): void {
  const path = keptPath(folder, native, cursor)
  if (!existsSync(path)) {
    mkdirSync(join(folder, native), { recursive: true })
    writeFileSync(`${path}.next`, Bun.zstdCompressSync(Buffer.from(JSON.stringify(kept)), { level: 1 }))
    renameSync(`${path}.next`, path)
  }
  last = { path, kept }
  const wanted = new Set([...[cursor, asked].map((each) => `${each}.json.zst`), ...keptNames(folder, native).slice(0, keptCursors)])
  for (const name of readdirSync(join(folder, native))) if (!wanted.has(name)) rmSync(join(folder, native, name))
}

export function forgetDeleted(folder: string, natives: readonly string[] | undefined): void {
  const kept = natives ?? (existsSync(folder) ? readdirSync(folder) : [])
  const transcripts = new Set(projectFolders().flatMap((project) => readdirSync(project)))
  for (const native of kept) {
    if (NativeId.is(native) && !transcripts.has(`${native}.jsonl`)) rmSync(join(folder, native), { recursive: true, force: true })
  }
}
