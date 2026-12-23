import { clipboard, fs, messageOf, process, type Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { logReport, parseLog, versionsLine, type LogEntry } from '../../node_modules/@cmodjs/core/records.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { cmodError } from '../../node_modules/@cmodjs/core/runtime/programs.js'
import { reportLink, reportPrompt } from '../../node_modules/@cmodjs/core/runtime/toaster.js'
import { Badge, Pagination } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Button, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { formatExit } from '../../node_modules/@cmodjs/core/utils/text.js'
import { readJson } from '../store.js'

export type LogState = {
  readonly session: { logPage: number }
  readonly memory: { log: readonly LogEntry[] | null; reporting: string | null }
}

export const logSession: LogState['session'] = { logPage: 1 }

export const logMemory: LogState['memory'] = { log: null, reporting: null }

export type Act = (task: () => Promise<string | null>) => Promise<void>

const pageSize = 10

const two = (value: number) => String(value).padStart(2, '0')

function timeOf(at: string): string {
  const date = new Date(at)
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`
}

export const copyPath = (mod: Mod<object>, name: string) => `${mod.dataFolder}/screens/${name}.json`

// Runs a cmod command that answers JSON, and keeps the answer as the copy the
// next session draws while the command runs.
export async function answerOf<Answer>(args: readonly string[], path: string, parse: (value: unknown) => Answer | Promise<Answer>, cwd?: string): Promise<Answer> {
  const { exitCode, stdout, stderr } = await process.run(['cmod', ...args, '--json'], cwd === undefined ? {} : { cwd })
  if (exitCode !== 0) throw new Error(`cmod ${args.join(' ')} ${formatExit(exitCode, cmodError(stderr, args[0]))}`)
  const answer = await parse(JSON.parse(stdout))
  const text = JSON.stringify(answer)
  if (text !== JSON.stringify(await readJson(path).catch(() => undefined))) await fs.write(path, text)
  return answer
}

export function log<State extends LogState>(mod: Mod<State>, act: Act) {
  const { memory, session } = mod.state
  const path = copyPath(mod, 'log')

  const row = (entry: LogEntry): JSX.Element => {
    const key = `${entry.mod}/${entry.id}`
    const copy = () =>
      act(async () => {
        await clipboard.write(logReport(entry))
        return 'Copied the error.'
      })
    const askClaude = () =>
      act(async () => {
        memory.reporting = null
        await engineOf(mod).claude.prompt.submit({ text: reportPrompt(entry.mod, entry.contact, logReport(entry)), asUser: true })
        return null
      })
    const button = (id: string, label: string, onPress: () => unknown) => Button({ plain: true, dimColor: true, key: `${id}:${key}`, label, onPress: () => void onPress() })
    const choices =
      memory.reporting === key
        ? [
            button('ask-claude', 'Ask Claude to report it', askClaude),
            ...(entry.contact === undefined ? [] : [reportLink(`report-link:${key}`, entry.contact, entry.mod, entry.message, logReport(entry))]),
            button('back', 'Back', () => (memory.reporting = null)),
          ]
        : [button('copy', 'Copy', copy), button('report', 'Report', () => (memory.reporting = key))]
    const count = entry.count ?? 1
    const heading = Box({
      columnGap: 1,
      minWidth: 0,
      children: [
        Box({ columnGap: 1, flexShrink: 0, children: [Text({ bold: true, children: entry.mod }), ...(entry.level === 'warning' ? [Badge({ tone: 'warning', children: 'warning' })] : [])] }),
        Text({ dimColor: true, wrap: 'truncate-end', children: `${timeOf(entry.at)}${count > 1 ? ` · ${count} times since ${timeOf(entry.firstAt ?? entry.at)}` : ''}` }),
      ],
    })
    return Box({
      key: `log:${key}`,
      flexDirection: 'column',
      children: [
        Box({ justifyContent: 'space-between', columnGap: 2, children: [heading, Box({ columnGap: 2, flexShrink: 0, children: choices })] }),
        Text({ wrap: 'wrap', children: entry.message }),
        ...(entry.versions === undefined ? [] : [Text({ dimColor: true, wrap: 'truncate-end', children: versionsLine(entry.versions) })]),
      ],
    })
  }

  return {
    async readCopy(): Promise<void> {
      memory.log ??= await readJson(path)
        .then((value) => (value === undefined ? null : parseLog(value, path)))
        .catch((error: unknown) => (mod.log(`cmod-claude-code reads the Log again, because its copy is broken: ${messageOf(error)}`, { level: 'warning' }), null))
    },
    async refresh(): Promise<void> {
      memory.log = await answerOf(['log'], path, (value) => parseLog(value, 'cmod log'))
    },
    draw(): JSX.Element {
      const entries = memory.log
      if (entries === null) return Text({ dimColor: true, children: 'Reading the Log…' })
      if (entries.length === 0) return Text({ dimColor: true, children: 'No mod has failed.' })
      const pages = Math.ceil(entries.length / pageSize)
      const page = Math.min(Math.max(session.logPage, 1), pages)
      return Box({
        flexDirection: 'column',
        gap: 1,
        children: [...entries.slice((page - 1) * pageSize, page * pageSize).map(row), ...(pages > 1 ? [Pagination({ page, pages, onPage: (next) => void (session.logPage = next) })] : [])],
      })
    },
  }
}
