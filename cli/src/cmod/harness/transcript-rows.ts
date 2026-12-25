import { open, type FileHandle } from 'node:fs/promises'
import { leadingJson, piecesOf } from '../history.js'

export type TranscriptRow = Readonly<Record<string, unknown>>

export type FoundRow = { readonly row: TranscriptRow; readonly at: number }

// A line stands in a transcript from one byte to another, without its newline.
export type Line = { readonly from: number; readonly to: number }

const windowBytes = 1024 * 1024

const blockBytes = 4 * windowBytes

const newline = 10

// TranscriptRows reads a session's transcript one window at a time, so a
// transcript of any size takes a few megabytes and never holds the program.
export class TranscriptRows {
  private window: Buffer = Buffer.alloc(0)
  private windowAt = 0

  private constructor(private readonly pieces: readonly { readonly handle: FileHandle; readonly from: number; readonly at: number; readonly length: number }[]) {}

  static open(transcript: string): Promise<TranscriptRows> {
    return TranscriptRows.of(piecesOf(transcript))
  }

  static async of(ranges: readonly { readonly path: string; readonly from: number; readonly to: number }[]): Promise<TranscriptRows> {
    let at = 0
    const pieces = []
    for (const { path, from, to } of ranges) {
      pieces.push({ handle: await open(path, 'r'), from, at, length: to - from })
      at += to - from
    }
    return new TranscriptRows(pieces)
  }

  async close(): Promise<void> {
    for (const { handle } of this.pieces) await handle.close()
  }

  get size(): number {
    const last = this.pieces.at(-1)
    return last === undefined ? 0 : last.at + last.length
  }

  // lastBefore is the newest row before the offset that matches.
  async lastBefore(before: number, matches: (row: TranscriptRow) => boolean): Promise<FoundRow | undefined> {
    for (let end = before; end > 0; ) {
      const from = (await this.newlineBefore(end)) + 1
      const row = await this.rowAt({ from, to: end })
      if (row !== undefined && matches(row)) return { row, at: from }
      end = from - 1
    }
    return undefined
  }

  async rowAt({ from, to }: Line): Promise<TranscriptRow | undefined> {
    return rowOf(await this.read(from, to))
  }

  // blocks is one pass over the transcript, as pieces that end at a line's end.
  // Each piece is overwritten by the next one.
  async *blocks(): AsyncGenerator<{ readonly bytes: Buffer; readonly at: number }> {
    const size = this.size
    let block = Buffer.allocUnsafe(Math.min(blockBytes, size))
    let held = 0
    for (let at = 0; at + held < size; ) {
      const to = Math.min(size, at + block.length)
      await this.fill(block.subarray(held), at + held, to)
      const length = to - at
      const end = to === size ? length : block.subarray(0, length).lastIndexOf(newline) + 1
      if (end === 0) {
        const longer = Buffer.allocUnsafe(block.length * 2)
        block.copy(longer, 0, 0, length)
        block = longer
        held = length
        continue
      }
      yield { bytes: block.subarray(0, end), at }
      block.copy(block, 0, end, length)
      held = length - end
      at += end
    }
  }

  // holding is every line that holds one of the texts, oldest first.
  async holding(texts: readonly string[]): Promise<Buffer[]> {
    const lines: Buffer[] = []
    for await (const { bytes } of this.blocks()) {
      const held = new Map(texts.flatMap((text) => linesHolding(bytes, text).map(({ from, to }) => [from, to] as const)))
      for (const [from, to] of [...held].sort(([one], [other]) => one - other)) lines.push(Buffer.from(bytes.subarray(from, to)))
    }
    return lines
  }

  private async newlineBefore(before: number): Promise<number> {
    for (let end = before; end > 0; end = this.windowAt) {
      if (this.windowAt >= end || end > this.windowAt + this.window.length) await this.hold(Math.max(0, end - windowBytes), end)
      const found = this.window.subarray(0, end - this.windowAt).lastIndexOf(newline)
      if (found >= 0) return this.windowAt + found
    }
    return -1
  }

  // The next row read is mostly near this one on the same side, so the window
  // goes on from the last one in its direction.
  private async read(from: number, to: number): Promise<Buffer> {
    if (from < this.windowAt) await this.hold(Math.min(from, Math.max(0, to - windowBytes)), to)
    else if (to > this.windowAt + this.window.length) await this.hold(from, Math.max(to, Math.min(this.size, from + windowBytes)))
    return this.window.subarray(from - this.windowAt, to - this.windowAt)
  }

  private async hold(from: number, to: number): Promise<void> {
    this.window = await this.fill(Buffer.allocUnsafe(to - from), from, to)
    this.windowAt = from
  }

  private async fill(into: Buffer, from: number, to: number): Promise<Buffer> {
    let done = 0
    for (const { handle, from: start, at, length } of this.pieces) {
      while (from + done < to && from + done >= at && from + done < at + length) {
        const wanted = Math.min(to, at + length) - (from + done)
        const { bytesRead } = await handle.read(into, done, wanted, start + from + done - at)
        if (bytesRead === 0) throw new Error(`A transcript ended at byte ${from + done} while cmod read it.`)
        done += bytesRead
      }
    }
    return into.subarray(0, done)
  }
}

export function linesHolding(bytes: Buffer, text: string): (Line & { readonly found: number })[] {
  const lines = []
  for (let found = bytes.indexOf(text); found >= 0; found = bytes.indexOf(text, found + text.length)) {
    const to = bytes.indexOf(newline, found)
    lines.push({ from: bytes.lastIndexOf(newline, found) + 1, to: to < 0 ? bytes.length : to, found })
  }
  return lines
}

export function linesStarting(bytes: Buffer, starts: readonly Buffer[]): Line[] {
  const lines = []
  for (let from = 0; from < bytes.length; ) {
    const found = bytes.indexOf(newline, from)
    const to = found < 0 ? bytes.length : found
    if (starts.some((start) => bytes[from + start.length - 1] === start[start.length - 1] && start.equals(bytes.subarray(from, from + start.length)))) lines.push({ from, to })
    from = to + 1
  }
  return lines
}

export function rowOf(bytes: Buffer): TranscriptRow | undefined {
  const text = bytes.toString('utf8')
  try {
    const row: unknown = JSON.parse(text)
    return typeof row === 'object' && row !== null && !Array.isArray(row) ? (row as TranscriptRow) : undefined
  } catch {
    const row = leadingJson(text)
    return typeof row === 'object' && row !== null && !Array.isArray(row) ? (row as TranscriptRow) : undefined
  }
}
