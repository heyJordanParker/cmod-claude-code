import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'

// One test run keeps every file in one folder, which is the temporary folder of
// all it starts. Its name holds the program that made it, so the next run
// deletes the folder of a run that was killed.
const prefix = 'cmod-claude-code-run-'

export const isInRunFolder = () => basename(tmpdir()).startsWith(prefix)

const remove = (folder: string) => rmSync(folder, { recursive: true, force: true })

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false
    throw error
  }
}

// Chrome on a Mac leaves TMPDIR out, and reads a variable of its own.
const variables = ['TMPDIR', 'MAC_CHROMIUM_TMPDIR']

/** Makes this run's folder, and answers what deletes it. */
export function runFolder(): () => void {
  const outer = tmpdir()
  for (const name of readdirSync(outer)) if (name.startsWith(prefix) && !isRunning(Number.parseInt(name.slice(prefix.length), 10))) remove(join(outer, name))
  const folder = mkdtempSync(join(outer, `${prefix}${process.pid}-`))
  for (const name of variables) process.env[name] = folder
  return () => {
    remove(folder)
    for (const name of variables) process.env[name] = outer
  }
}
