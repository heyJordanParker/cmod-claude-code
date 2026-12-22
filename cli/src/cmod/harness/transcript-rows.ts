import { open, type FileHandle } from 'node:fs/promises'
import { leadingJson, piecesOf } from '../history.js'

export type TranscriptRow = Readonly<Record<string, unknown>>

export type FoundRow = { readonly row: TranscriptRow; readonly at: number }

const windowBytes = 1024 * 1024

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

  // lastBefore is the newest row before the offset that matches and, when a
  // text is given, holds it.
  async lastBefore(before: number, matches: (row: TranscriptRow) => boolean, text?: string): Promise<FoundRow | undefined> {
    const mark = Buffer.from(text ?? '\n')
    for (let end = before; end > 0; ) {
      const hit = await this.lastIndexOf(mark, end)
      if (hit === undefined && text !== undefined) return undefined
      const [from, to] = text === undefined ? [hit === undefined ? 0 : hit + 1, end] : await this.lineAt(hit!)
      const row = rowOf(await this.read(from, to))
      if (row !== undefined && matches(row)) return { row, at: from }
      end = text === undefined ? (hit ?? 0) : from
    }
    return undefined
  }

  // holding is every line that holds one of the texts, oldest first.
  async holding(texts: readonly string[]): Promise<Buffer[]> {
    const marks = texts.map((text) => Buffer.from(text))
    const overlap = Math.max(...marks.map((mark) => mark.length)) - 1
    const hits = new Set<number>()
    const size = this.size
    const chunk = Buffer.allocUnsafe(windowBytes)
    for (let at = 0; at < size; at += chunk.length - overlap) {
      const read = await this.fill(chunk, at, Math.min(size, at + chunk.length))
      for (const mark of marks) for (let found = read.indexOf(mark); found >= 0; found = read.indexOf(mark, found + 1)) hits.add(at + found)
    }
    const starts = new Set<number>()
    const lines: Buffer[] = []
    for (const hit of [...hits].sort((one, other) => one - other)) {
      const [from, to] = await this.lineAt(hit)
      if (starts.has(from)) continue
      starts.add(from)
      lines.push(Buffer.from(await this.read(from, to)))
    }
    return lines
  }

  private async lineAt(offset: number): Promise<readonly [number, number]> {
    const before = await this.lastIndexOf(Buffer.from('\n'), offset)
    const size = this.size
    for (let at = offset; at < size; at += windowBytes) {
      const found = (await this.read(at, Math.min(size, at + windowBytes))).indexOf(newline)
      if (found >= 0) return [before === undefined ? 0 : before + 1, at + found]
    }
    return [before === undefined ? 0 : before + 1, size]
  }

  private async lastIndexOf(mark: Buffer, before: number): Promise<number | undefined> {
    for (let end = before; end >= mark.length; ) {
      const isHeld = this.windowAt <= end - mark.length && end <= this.windowAt + this.window.length
      if (!isHeld) {
        const from = Math.max(0, end - windowBytes)
        this.window = await this.fill(Buffer.allocUnsafe(end - from), from, end)
        this.windowAt = from
      }
      const found = this.window.subarray(0, end - this.windowAt).lastIndexOf(mark)
      if (found >= 0) return this.windowAt + found
      if (this.windowAt === 0) return undefined
      end = this.windowAt + mark.length - 1
    }
    return undefined
  }

  private async read(from: number, to: number): Promise<Buffer> {
    if (this.windowAt <= from && to <= this.windowAt + this.window.length) return this.window.subarray(from - this.windowAt, to - this.windowAt)
    return this.fill(Buffer.allocUnsafe(to - from), from, to)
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
