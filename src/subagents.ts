import { process, SessionId, sessions, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { dirname, join } from '../node_modules/@cmodjs/core/path.js'
import { engineOf } from '../node_modules/@cmodjs/core/runtime/engine.js'

const forkType = 'fork'

const startMs = 120_000

const builtInType = 'general-purpose'

const startRefusal = 'Start an agent with the Agent tool, which starts a cmod subagent, or with cmod sessions start.'

const commandStart = /(?:^|&&|\|\||[;&|(]|\$\()\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*claude(?=\s|$|[;&|)])(\s+[^\s;&|)]+)?/g

const runsNoAgent = new Set(['--version', '-v', '--help', '-h', 'agents', 'auth', 'auto-mode', 'doctor', 'gateway', 'import', 'install', 'logs', 'mcp', 'plugin', 'plugins', 'purge', 'rm', 'setup-token', 'stop', 'kill', 'update', 'upgrade', 'accept-program'])

const quoted = /'[^']*'|"(?:[^"\\]|\\.)*"/g

export function startsClaude(command: string): boolean {
  return [...command.replace(quoted, "''").matchAll(commandStart)].some((match) => !runsNoAgent.has((match[1] ?? '').trim()))
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

async function worktreeOf(cwd: string, id: string): Promise<string> {
  const root = (await process.run(['git', '-C', cwd, 'rev-parse', '--show-toplevel'])).stdout.trim()
  const folder = join(root, '.claude', 'worktrees', `agent-${id.slice(0, 8)}`)
  const added = await process.run(['git', '-C', root, 'worktree', 'add', '--detach', folder])
  if (added.exitCode !== 0) throw new Error(`git worktree add ${folder} failed: ${added.stderr.trim()}`)
  return folder
}

export function subagentsOf(mod: Mod<object>): void {
  const isHeadless = async () => !(await engineOf(mod).claude.session.isInteractive())
  let turnStarted: { readonly id: string; readonly title: string }[] = []
  sessions.current.onPrompt(() => void (turnStarted = []))

  const stillWaiting = async () => {
    const shown = await Promise.all(turnStarted.map(async (each) => ({ ...each, isAnswered: (await sessions.get(SessionId.parse(each.id)).catch(() => undefined))?.lastTurn?.reason === 'answered' })))
    return shown.filter(({ isAnswered }) => !isAnswered)
  }

  sessions.current.beforeToolCall({ name: 'Agent' }, async (call) => {
    if (await isHeadless()) return undefined
    const { input } = call
    const parent = sessions.current.id
    const id = SessionId.parse(crypto.randomUUID())
    const title = text(input['name']) || text(input['description']) || 'Agent'
    const prompt = typeof input['prompt'] === 'string' ? input['prompt'] : ''
    const type = typeof input['subagent_type'] === 'string' ? input['subagent_type'] : undefined
    const { transcriptPath } = await engineOf(mod).claude.session.info()
    const settings = {
      ...(type === undefined || type === builtInType || type === forkType ? {} : { agentType: type }),
      ...(typeof input['model'] === 'string' ? { model: input['model'] } : {}),
    }
    const cwd = input['isolation'] === 'worktree' ? await worktreeOf(sessions.current.cwd, id) : undefined
    await sessions.start({ id, title, prompt, parent, openedBy: call.callId, ...(input['run_in_background'] === true ? {} : { isForeground: true as const }), ...(type === forkType ? { fork: { source: parent } } : settings), ...(cwd === undefined ? {} : { cwd }) })
    turnStarted = [...turnStarted, { id, title }]
    const waiting = await stillWaiting()
    const short = id.slice(0, 8)
    return {
      result: { status: 'async_launched', agentId: id, description: title, prompt, outputFile: join(dirname(transcriptPath), `${id}.jsonl`), canReadOutputFile: false, canContinueAgent: false },
      note: [
        `"${title}" runs as the cmod subagent ${id}. Its answer arrives as a message from it, so go on with other work until it does.`,
        `This turn waits on ${waiting.length} subagent${waiting.length === 1 ? '' : 's'}: ${waiting.map((each) => each.id.slice(0, 8)).join(', ')}. Use their answers once a message has come from each.`,
        `Read it with \`cmod sessions read messages ${short}\`, message it with \`cmod sessions send ${short} <text>\`, and stop it with \`cmod sessions stop ${short}\`.`,
      ].join('\n\n'),
    }
  }, { timeoutMs: startMs, onFailure: 'refuse' })

  sessions.current.beforeToolCall({ name: 'Bash', input: { command: /claude/ } }, (call) => (startsClaude(text(call.input['command'])) ? { refuse: startRefusal } : undefined))

  sessions.current.beforeSubagentStart(async (start) => {
    if (await isHeadless()) return undefined
    return start.openedBy.startsWith('toolu_') ? { refuse: startRefusal } : undefined
  })
}
