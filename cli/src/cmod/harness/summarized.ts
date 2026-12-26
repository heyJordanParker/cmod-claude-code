import { closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isObject, storeFolder } from '@cmodjs/core/records.js'
import { writeAtomically } from '../files.js'
import { takeLock } from '../store.js'
import { milliseconds } from '../../processor.js'
import { tally } from '../../work.js'
import { leadingJson, readFileLines, readSummarized, segmentsOf, summarizedFolder, type Summarized, type SummarizedBoundary, type SummarizedSegment } from '../history.js'

type Range = { readonly offset: number; readonly length: number }

type Compaction = SummarizedBoundary & { readonly kept: readonly Range[]; readonly metadata: Readonly<Record<string, Range>> }

// The context a compaction ended, and the messages it kept of it.
type Compacted = { readonly from: number; readonly preserved: ReadonlySet<string> }

type Position = {
  readonly ino: number
  readonly read: number
  readonly tail?: Range & { readonly hash: string }
  readonly first?: SummarizedBoundary
  readonly last?: Compaction
  readonly after: readonly string[]
  readonly metadata: Readonly<Record<string, Range>>
}

const boundaryMarker = Buffer.from('"compact_boundary"')

const uuidKey = Buffer.from('"uuid":"')

const metadataRowBytes = 4096

const copyChunkBytes = 8 * 1024 * 1024

// A transcript is read this much at a time, and the program answers other
// sessions between two reads.
const windowBytes = 1024 * 1024

function positionPath(session: string): string {
  return join(storeFolder(process.env), 'harness-claude-code', 'positions', `${session}.json`)
}

function storedPosition(session: string): Position | undefined {
  const path = positionPath(session)
  const read = existsSync(path) ? leadingJson(readFileSync(path, 'utf8')) : undefined
  return isObject(read) && typeof read['ino'] === 'number' && typeof read['read'] === 'number' ? (read as Position) : undefined
}

export async function followTranscript(session: string, transcript: string): Promise<Position | undefined> {
  const stat = statSync(transcript, { throwIfNoEntry: false })
  if (stat === undefined) return undefined
  const known = storedPosition(session)
  const start = known !== undefined && known.ino === stat.ino && known.read <= stat.size && tailHolds(transcript, known.tail) ? known : { ino: stat.ino, read: 0, after: [], metadata: {} }
  if (start.read === stat.size && start === known) return known
  let ms = 0
  let position = start
  let compacted: Compacted | undefined
  await inWindows(start.read, stat.size, (_, to) => {
    const before = process.threadCpuUsage()
    const next = advanced(transcript, position, to)
    ms += milliseconds(process.threadCpuUsage(before))
    position = next.position
    compacted = next.compacted ?? compacted
    return position.read
  })
  if (compacted !== undefined && position.last !== undefined) position = { ...position, last: { ...position.last, kept: await keptRows(transcript, compacted.from, position.last.offset, compacted.preserved) } }
  tally('followTranscript', { ms, bytes: stat.size - start.read })
  await writeAtomically(positionPath(session), JSON.stringify(position))
  return position
}

// inWindows hands read one window after another, from where the last one ended.
async function inWindows(from: number, end: number, read: (from: number, to: number) => number): Promise<void> {
  for (let at = from, window = windowBytes; at < end; ) {
    const to = Math.min(end, at + window)
    const next = read(at, to)
    if (to === end) return
    if (next === at) window *= 2
    at = next
    await new Promise((answered) => setImmediate(answered))
  }
}

function tailHolds(path: string, tail: Position['tail']): boolean {
  if (tail === undefined) return true
  const bytes = Buffer.alloc(tail.length)
  const descriptor = openSync(path, 'r')
  try {
    return readSync(descriptor, bytes, 0, tail.length, tail.offset) === tail.length && hashOf(bytes) === tail.hash
  } finally {
    closeSync(descriptor)
  }
}

function hashOf(bytes: Uint8Array): string {
  return Bun.hash(bytes).toString(36)
}

function advanced(path: string, start: Position, size: number): { readonly position: Position; readonly compacted?: Compacted } {
  let compacted: Compacted | undefined
  let { first, last, tail } = start
  let contextStart = last?.offset ?? 0
  const metadata: Record<string, Range> = { ...start.metadata }
  const after = new Set(start.after)
  const read = readFileLines(path, start.read, size, 0, (line) => {
    tail = { offset: line.offset, length: line.length, hash: hashOf(line.bytes) }
    const isMetadata = line.length <= metadataRowBytes && !line.bytes.includes(uuidKey)
    const row = isMetadata || line.bytes.includes(boundaryMarker) ? leadingJson(line.bytes.toString('utf8')) : undefined
    if (!isObject(row)) return true
    if (isMetadata) {
      const type = typeof row['type'] === 'string' ? row['type'] : ''
      metadata[type] = { offset: line.offset, length: line.length }
      after.add(type)
      return true
    }
    if (row['subtype'] !== 'compact_boundary' || typeof row['uuid'] !== 'string') return true
    const boundary = { uuid: row['uuid'], offset: line.offset }
    first ??= boundary
    last = { ...boundary, kept: [], metadata: { ...metadata } }
    compacted = { from: contextStart, preserved: preservedOf(row) }
    contextStart = line.offset
    after.clear()
    return true
  })
  const position = { ino: start.ino, read, ...(tail === undefined ? {} : { tail }), ...(first === undefined ? {} : { first }), ...(last === undefined ? {} : { last }), after: [...after], metadata }
  return { position, ...(compacted === undefined ? {} : { compacted }) }
}

function preservedOf(boundary: Readonly<Record<string, unknown>>): ReadonlySet<string> {
  const metadata = boundary['compactMetadata']
  const preserved = isObject(metadata) ? metadata['preservedMessages'] : undefined
  const uuids = isObject(preserved) ? (preserved['allUuids'] ?? preserved['uuids']) : undefined
  return new Set(Array.isArray(uuids) ? uuids.filter((uuid): uuid is string => typeof uuid === 'string') : [])
}

async function keptRows(path: string, from: number, end: number, preserved: ReadonlySet<string>): Promise<Range[]> {
  if (preserved.size === 0) return []
  const kept: Range[] = []
  await inWindows(from, end, (at, to) =>
    readFileLines(path, at, to, 0, (line) => {
      if (!namesAny(line.bytes, preserved)) return true
      const row = leadingJson(line.bytes.toString('utf8'))
      if (isObject(row) && typeof row['uuid'] === 'string' && preserved.has(row['uuid']) && row['subtype'] !== 'compact_boundary') kept.push({ offset: line.offset, length: line.length })
      return true
    }),
  )
  return kept
}

function namesAny(bytes: Buffer, uuids: ReadonlySet<string>): boolean {
  for (let at = bytes.indexOf(uuidKey); at >= 0; at = bytes.indexOf(uuidKey, at + uuidKey.length)) {
    const start = at + uuidKey.length
    const end = bytes.indexOf(34, start)
    if (end > start && uuids.has(bytes.toString('latin1', start, end))) return true
  }
  return false
}

// moveSummarized holds the lock beside the transcript, so one program moves it
// at a time, whichever data folder each one has.
export async function moveSummarized(session: string, transcript: string, isRunning: () => boolean): Promise<void> {
  if (!existsSync(transcript)) return
  await using _ = await takeLock(join(summarizedFolder(transcript), 'summarized.lock'))
  await moveLocked(session, transcript, isRunning)
}

async function moveLocked(session: string, transcript: string, isRunning: () => boolean): Promise<void> {
  const position = await followTranscript(session, transcript)
  const last = position?.last
  const summarized = readSummarized(transcript)
  if (position === undefined || last === undefined) return
  const isOpenedAtLast = [...last.kept, ...Object.values(last.metadata)].reduce((total, range) => total + range.length + 1, 0) === last.offset
  if (isOpenedAtLast && (summarized === undefined || last.uuid === summarized.boundary)) return
  const read = statSync(transcript)
  if (read.ino !== position.ino) return
  const folder = summarizedFolder(transcript)
  const { settled, from } = splitOf(summarized, last.uuid === summarized?.boundary ? undefined : position.first)
  const file = archiveFor(folder, settled.length + 1, read.ino)
  const prefix = [...last.kept, ...Object.entries(last.metadata).flatMap(([type, range]) => (position.after.includes(type) ? [] : [range]))].sort((one, other) => one.offset - other.offset)
  const next = `${transcript}.${process.pid}.tmp`
  const ranges = [...prefix.map(({ offset, length }) => ({ offset, length: length + 1 })), { offset: last.offset, length: read.size - last.offset }]
  const before = process.threadCpuUsage()
  copyRanges(transcript, next, ranges)
  tally('moveSummarized', { ms: milliseconds(process.threadCpuUsage(before)), bytes: ranges.reduce((total, range) => total + range.length, 0) })
  mkdirSync(join(folder, 'summarized'), { recursive: true })
  if (!existsSync(join(folder, file))) linkSync(transcript, join(folder, file))
  const segment: SummarizedSegment = { file, ...(from === undefined ? {} : { from }), to: { uuid: last.uuid, offset: last.offset } }
  await writeAtomically(join(folder, 'summarized.json'), `${JSON.stringify({ boundary: last.uuid, segments: [...settled, segment] } satisfies Summarized)}\n`)
  const now = statSync(transcript, { throwIfNoEntry: false })
  if (now?.size !== read.size || now.mtimeMs !== read.mtimeMs || now.ino !== read.ino || isRunning()) {
    rmSync(next, { force: true })
    return
  }
  renameSync(next, transcript)
}

// archiveFor is the first name from number on that is free, or that already
// holds this transcript. An archive may be the only copy of its rows, so no
// move replaces one.
function archiveFor(folder: string, number: number, ino: number): string {
  const file = join('summarized', `${number}.jsonl`)
  const held = statSync(join(folder, file), { throwIfNoEntry: false })
  return held === undefined || held.ino === ino ? file : archiveFor(folder, number + 1, ino)
}

function splitOf(summarized: Summarized | undefined, head: SummarizedBoundary | undefined): { readonly settled: readonly SummarizedSegment[]; readonly from: SummarizedBoundary | undefined } {
  if (summarized === undefined) return { settled: [], from: undefined }
  const segments = segmentsOf(summarized)
  if (head?.uuid === summarized.boundary) return { settled: segments, from: head }
  return { settled: segments.slice(0, -1), from: segments.at(-1)?.from }
}

function copyRanges(source: string, target: string, ranges: readonly Range[]): void {
  mkdirSync(dirname(target), { recursive: true })
  const input = openSync(source, 'r')
  const output = openSync(target, 'w')
  try {
    const chunk = Buffer.alloc(Math.min(copyChunkBytes, Math.max(1, ...ranges.map((range) => range.length))))
    let written = 0
    for (const { offset, length } of ranges) {
      for (let done = 0; done < length; ) {
        const count = readSync(input, chunk, 0, Math.min(chunk.length, length - done), offset + done)
        if (count === 0) break
        written += writeSync(output, chunk, 0, count, written)
        done += count
      }
    }
    fsyncSync(output)
  } finally {
    closeSync(input)
    closeSync(output)
  }
}
