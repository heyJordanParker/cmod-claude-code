import { linesHolding, linesStarting, rowOf, TranscriptRows, type FoundRow, type Line } from './transcript-rows.js'
import { randomUUID } from 'node:crypto'
import { appendFileSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, watch, writeFileSync, writeSync, type FSWatcher } from 'node:fs'
import { mkdir, open, readFile, rm, writeFile, type FileHandle } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { claudeCodeHarness, dataFolder, isObject, storeFolder } from '@cmodjs/core/records.js'
import { NativeId, SessionId, sessionOfNative } from '@cmodjs/core/ids.js'
import { claudeCodeProcess, type ClaudeCodeStatus } from '@cmodjs/core/runtime/claude-code-process.js'
import type { TaskData } from '@cmodjs/core/session/conversation.js'
import type { HarnessCapabilities, HarnessChange, HarnessRunning, LaunchIntent, LaunchSpec } from '@cmodjs/core/session/session.js'
import { backgroundAgents, claudeCode, pluginDirArguments } from '../claude.js'
import { folderOf, leadingJson, projectsFolder, sessionTranscripts, transcriptPaths } from '../history.js'
import { exportFormat, exportVersion } from '../export.js'
import { observe, quietAfterMs, quietScanMs, type ObserverWork } from '../observer.js'
import { writeAtomically } from '../files.js'
import { readPart } from '../../exports.js'
import { onExportsThread } from '../../exports-thread.js'
import { capture, cmodArgv, isAlive, sessionEnvironment } from '../process.js'
import { macEnvironmentOf, macStartOf } from '../mac-process.js'
import { configRoot } from '../settings.js'
import { environmentOf, onProfile, profileRoot, profileRoots } from '../../profile.js'
import { relocate, type Roots as Relocated } from './relocate.js'
import { followTranscript, moveSummarized } from './summarized.js'

const sessionVariable = 'CLAUDE_CODE_SESSION_ID'

export const capabilities: HarnessCapabilities & { readonly sessionVariable: string } = { harness: claudeCodeHarness, canFork: true, canResume: true, sessionVariable }

export type Running = HarnessRunning & { readonly carries?: HarnessRunning['native'] }

const sdkEntrypoint = 'sdk-cli'

export function currentSession(env: Readonly<Record<string, string | undefined>>): SessionId | undefined {
  const id = env[sessionVariable]
  return id === undefined || id === '' ? undefined : SessionId.parse(id)
}

export function runningFolder(root: string = configRoot()): string {
  return join(root, 'sessions')
}

type RunningEntry = { readonly session: SessionId; readonly cwd: string; readonly pid: number; readonly entrypoint: string; readonly kind?: string; readonly jobId?: string; readonly name?: string; readonly status?: ClaudeCodeStatus; readonly waitingFor?: string; readonly statusAt?: number; readonly startedAt?: number }

const recordedStatuses: readonly unknown[] = ['busy', 'shell', 'idle', 'waiting'] satisfies ClaudeCodeStatus[]

type RegistryRecord = { readonly changedAt: bigint; readonly size: bigint; readonly entry: RunningEntry | undefined; readonly procStart: string | undefined }

type Registry = {
  readonly records: Map<string, RegistryRecord>
  readonly carriedBy: Map<string, { readonly told: Carried | undefined; readonly starter?: SessionId }>
  startedAsRecorded: ReadonlyMap<string, boolean>
  listed?: { readonly changedAt: bigint; readonly names: readonly string[] }
}

const registries = new Map<string, Registry>()

function registryOf(root: string): Registry {
  const known = registries.get(root) ?? { records: new Map(), carriedBy: new Map(), startedAsRecorded: new Map() }
  registries.set(root, known)
  return known
}

function recordFiles(root: string): readonly string[] {
  const registry = registryOf(root)
  const folder = runningFolder(root)
  const changedAt = statSync(folder, { bigint: true, throwIfNoEntry: false })?.mtimeNs
  if (changedAt === undefined) return []
  if (registry.listed?.changedAt !== changedAt) registry.listed = { changedAt, names: readdirSync(folder).filter((name) => name.endsWith('.json')) }
  return registry.listed.names
}

function runningEverywhere(): (RunningEntry & { readonly root: string })[] {
  return profileRoots().flatMap((root) => runningEntries(root).map((entry) => ({ ...entry, root })))
}

export const runningCwds = (): string[] => runningEverywhere().flatMap(({ entrypoint, cwd }) => (entrypoint === sdkEntrypoint ? [] : [cwd]))

function runningEntries(root: string): RunningEntry[] {
  const registry = registryOf(root)
  const { records: registryRecords, startedAsRecorded } = registry
  const folder = runningFolder(root)
  const files = recordFiles(root)
  for (const name of registryRecords.keys()) if (!files.includes(name)) registryRecords.delete(name)
  const alive = files.flatMap((name) => {
    const record = registryRecordOf(join(folder, name), registryRecords.get(name))
    if (record === undefined) return []
    registryRecords.set(name, record)
    return record.entry !== undefined && isAlive(record.entry.pid) ? [{ entry: record.entry, procStart: record.procStart }] : []
  })
  const pairOf = ({ entry, procStart }: { readonly entry: RunningEntry; readonly procStart: string | undefined }) => `${entry.pid} ${procStart}`
  const started = startTimes(alive.flatMap((record) => (record.procStart === undefined || startedAsRecorded.has(pairOf(record)) ? [] : [record.entry.pid])))
  const checked = new Map(alive.flatMap((record) => (record.procStart === undefined ? [] : [[pairOf(record), startedAsRecorded.get(pairOf(record)) ?? started.get(record.entry.pid) === record.procStart] as const])))
  registry.startedAsRecorded = checked
  return alive
    .filter((record) => record.procStart === undefined || checked.get(pairOf(record)) === true)
    .map(({ entry }) => entry)
    .toSorted((one, other) => (one.startedAt ?? 0) - (other.startedAt ?? 0))
}

function registryRecordOf(path: string, known: RegistryRecord | undefined): RegistryRecord | undefined {
  const stat = statSync(path, { bigint: true, throwIfNoEntry: false })
  if (stat === undefined) return undefined
  const { mtimeNs, size } = stat
  if (known?.changedAt === mtimeNs && known.size === size) return known
  const text = readIfPresent(path)
  if (text === undefined) return undefined
  const read = leadingJson(text)
  const row = isObject(read) ? read : undefined
  if (typeof row?.['pid'] !== 'number' || !SessionId.is(row['sessionId'])) return { changedAt: mtimeNs, size, entry: undefined, procStart: undefined }
  return {
    changedAt: mtimeNs,
    size,
    entry: {
      session: row['sessionId'],
      cwd: typeof row['cwd'] === 'string' ? row['cwd'] : '',
      pid: row['pid'],
      entrypoint: typeof row['entrypoint'] === 'string' ? row['entrypoint'] : '',
      ...(typeof row['kind'] === 'string' ? { kind: row['kind'] } : {}),
      ...(typeof row['jobId'] === 'string' ? { jobId: row['jobId'] } : {}),
      ...(typeof row['name'] === 'string' && row['name'] !== '' ? { name: row['name'] } : {}),
      ...(recordedStatuses.includes(row['status']) ? { status: row['status'] as ClaudeCodeStatus } : {}),
      ...(typeof row['waitingFor'] === 'string' ? { waitingFor: row['waitingFor'] } : {}),
      ...(typeof row['statusUpdatedAt'] === 'number' ? { statusAt: row['statusUpdatedAt'] } : {}),
      ...(typeof row['startedAt'] === 'number' ? { startedAt: row['startedAt'] } : {}),
    },
    procStart: typeof row['procStart'] === 'string' ? row['procStart'].replace(/\s+/g, ' ') : undefined,
  }
}

function linuxStartOf(pid: number): string | undefined {
  const stat = readIfPresent(`/proc/${pid}/stat`)
  return stat?.slice(stat.lastIndexOf(')') + 2).split(' ')[19]
}

function readJsonIfPresent(path: string): unknown {
  const text = readIfPresent(path)
  return text === undefined ? undefined : JSON.parse(text)
}

function readIfPresent(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

function startTimes(pids: readonly number[]): Map<number, string> {
  const startOf = process.platform === 'linux' ? linuxStartOf : macStartOf
  return new Map(pids.flatMap((pid) => {
    const started = startOf(pid)
    return started === undefined ? [] : [[pid, started] as const]
  }))
}

type Carried = { readonly session: SessionId; readonly pid: number }

function carriedIn(pid: number): Carried | undefined {
  const environment = process.platform === 'linux' ? readIfPresent(`/proc/${pid}/environ`) : macEnvironmentOf(pid)
  const valueOf = (name: string) => new RegExp(`(?:^|\\0)${name}=([^\\0]+)`).exec(environment ?? '')?.[1]
  const session = valueOf(sessionVariable)
  const starter = Number(valueOf('CLAUDE_PID'))
  return SessionId.is(session) && Number.isInteger(starter) && starter > 0 ? { session, pid: starter } : undefined
}

function starterOf(entry: RunningEntry, entries: readonly RunningEntry[], carriedBy: Registry['carriedBy']): SessionId | undefined {
  const key = `${entry.pid} ${entry.startedAt}`
  const { told, starter } = carriedBy.get(key) ?? { told: carriedIn(entry.pid) }
  const isRecorded = told !== undefined && told.pid !== entry.pid && entries.some(({ pid, session }) => pid === told.pid && session === told.session)
  const found = starter ?? (isRecorded ? told.session : undefined)
  carriedBy.set(key, { told, ...(found === undefined ? {} : { starter: found }) })
  return found === entry.session ? undefined : found
}

const permissionPrompt = 'permission prompt'

// Where permissions are off, no person answers what Claude Code still asks: a hook does within a moment, or Claude Code blocks the call itself.
function arePermissionsOff(root: string): boolean {
  const settings = leadingJson(readIfPresent(join(root, 'settings.json')) ?? '')
  return isObject(settings) && isObject(settings['permissions']) && settings['permissions']['defaultMode'] === 'bypassPermissions'
}

export function list(profile?: string): Running[] {
  const root = profileRoot(profile)
  const entries = runningEntries(root)
  const { carriedBy } = registryOf(root)
  const running = new Set(entries.map((entry) => `${entry.pid} ${entry.startedAt}`))
  for (const key of carriedBy.keys()) if (!running.has(key)) carriedBy.delete(key)
  const isPermission = (entry: RunningEntry) => entry.status === 'waiting' && entry.waitingFor === permissionPrompt
  const isSettled = entries.some(isPermission) && arePermissionsOff(root)
  return entries
    .filter((entry) => entry.entrypoint !== sdkEntrypoint)
    .map((entry): Running => {
      const starter = starterOf(entry, entries, carriedBy)
      const { status, hasBackgroundWork } = claudeCodeProcess(isSettled && isPermission(entry) ? 'busy' : entry.status)
      return {
        native: { harness: claudeCodeHarness, id: NativeId.parse(entry.session) },
        pid: entry.pid,
        startedAt: new Date(entry.startedAt ?? entry.statusAt ?? 0).toISOString(),
        status,
        ...(entry.statusAt === undefined ? {} : { statusSince: new Date(entry.statusAt).toISOString() }),
        hasBackgroundWork,
        ...(status === 'waiting' && entry.waitingFor !== undefined ? { waitingFor: { dialog: entry.waitingFor } } : {}),
        cwd: entry.cwd,
        ...(entry.name === undefined ? {} : { title: entry.name }),
        isHosted: entry.kind === 'bg',
        ...(starter === undefined ? {} : { carries: { harness: claudeCodeHarness, id: NativeId.parse(starter) } }),
      }
    })
}

const options = ['compactAt', 'permissionMode'] as const
const permissionModes = ['default', 'acceptEdits', 'plan', 'auto', 'dontAsk', 'bypassPermissions']

export function launch(intent: LaunchIntent, now: Date = new Date()): LaunchSpec {
  const refused = Object.keys(intent.options ?? {}).find((option) => !(options as readonly string[]).includes(option))
  if (refused !== undefined) throw new Error(`Claude Code takes no field ${refused}. It takes model, effort, agentType, ${options.slice(0, -1).join(', ')}, and ${options.at(-1)}.`)
  if (intent.kind === 'start' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(intent.native)) throw new Error(`Claude Code starts a session only under a lowercase UUID, not ${intent.native}.`)
  const compactAt = intent.options?.['compactAt']
  if (compactAt !== undefined && !/^[1-9]\d*$/.test(compactAt)) throw new Error(`Claude Code takes compactAt as a whole number of tokens, not ${compactAt}.`)
  const permissionMode = intent.options?.['permissionMode']
  if (permissionMode !== undefined && !permissionModes.includes(permissionMode)) throw new Error(`Claude Code takes permissionMode as one of ${permissionModes.join(', ')}, not ${permissionMode}.`)
  const env = environmentOf(profileRoot(intent.profile))
  const owned = [
    ...(permissionMode === undefined ? [] : ['--permission-mode', permissionMode]),
    ...agentArguments(intent),
    ...(intent.instructions === undefined ? [] : ['--append-system-prompt', intent.instructions]),
    // Claude Code records a conversation's first system prompt and resends it on each resume, whatever the launch gives.
    '--system-prompt-snapshot', 'off',
    ...(intent.model === undefined ? [] : ['--model', intent.model]),
    ...(intent.effort === undefined ? [] : ['--effort', intent.effort]),
    ...(intent.title === undefined ? [] : ['--name', intent.title]),
    ...pluginDirArguments(intent.pluginDirs ?? []),
    ...settingsOf(intent, compactAt, permissionMode, now),
    ...(intent.args ?? []),
    ...(intent.prompt === undefined ? [] : ['--', intent.prompt]),
  ]
  const args = [intent.kind === 'start' ? '--session-id' : '--resume', intent.native, ...owned]
  if (intent.isBackground === true) return { program: cmodArgv()[0] as string, args: [...cmodArgv().slice(1), 'detach', '--', ...args], env, cwd: intent.cwd, isDetached: true }
  return { program: claudeCode(), args, env, cwd: intent.cwd }
}

const agentColors = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan']

const agentLists = ['disallowedTools', 'skills'] as const

const agentFields = ['permissionMode', 'mcpServers', 'hooks', 'maxTurns', 'initialPrompt', 'background', 'isolation'] as const

function agentArguments({ agent, agentType }: LaunchIntent): string[] {
  if (agent === undefined) return agentType === undefined ? [] : ['--agent', agentType]
  const settings = agent.settings as Readonly<Record<string, unknown>>
  const definition = {
    description: agent.description,
    prompt: '',
    ...(agent.tools === null ? {} : { tools: agent.tools.map(({ name, pattern }) => (pattern === null ? name : `${name}(${pattern})`)) }),
    ...(agent.color === null || !agentColors.includes(agent.color.name) ? {} : { color: agent.color.name }),
    ...Object.fromEntries(agentLists.flatMap((key) => (settings[key] === undefined ? [] : [[key, typeof settings[key] === 'string' ? settings[key].split(',').map((each) => each.trim()) : settings[key]]]))),
    ...Object.fromEntries(agentFields.flatMap((key) => (settings[key] === undefined ? [] : [[key, settings[key]]]))),
  }
  return ['--agents', JSON.stringify({ [agent.name]: definition }), '--agent', agent.name]
}

function settingsOf(intent: LaunchIntent, compactAt: string | undefined, permissionMode: string | undefined, now: Date): string[] {
  const settings = {
    ...(intent.effort === undefined ? {} : { effort: intent.effort }),
    ...(compactAt === undefined ? {} : { compactAt: Number(compactAt) }),
    ...(permissionMode === undefined ? {} : { permissionMode }),
    ...(intent.agentType === undefined ? {} : { agentType: intent.agentType }),
    ...(intent.isBackground === undefined ? {} : { isBackground: intent.isBackground }),
  }
  const plugins = intent.disablesInstalledPlugins === true ? { enabledPlugins: installedPluginsOff(intent.pluginDirs ?? []) } : {}
  const telemetry = intent.telemetry === undefined ? {} : { CLAUDE_CODE_ENABLE_TELEMETRY: '1', OTEL_LOGS_EXPORTER: 'otlp', OTEL_EXPORTER_OTLP_PROTOCOL: 'http/json', OTEL_EXPORTER_OTLP_ENDPOINT: intent.telemetry.endpoint }
  const env = { ...taskEnvOf(intent, settings, compactAt, now), ...telemetry }
  const permissions = intent.permissions === undefined ? {} : { permissions: intent.permissions }
  if (Object.keys(plugins).length === 0 && Object.keys(env).length === 0 && intent.permissions === undefined) return []
  return ['--settings', JSON.stringify({ ...plugins, ...permissions, ...(Object.keys(env).length === 0 ? {} : { env }) })]
}

function taskEnvOf(intent: LaunchIntent, settings: Readonly<Record<string, unknown>>, compactAt: string | undefined, now: Date): Readonly<Record<string, string>> {
  if (intent.parent === undefined && intent.metadata === undefined && intent.color === undefined && Object.keys(settings).length === 0) return {}
  const task: Omit<TaskData, 'id'> & { readonly session: string } = {
    session: intent.parent ?? '',
    title: intent.title ?? '',
    ...(intent.forkedFrom === undefined ? {} : { forkedFrom: intent.forkedFrom }),
    ...(intent.agentType === undefined ? {} : { agentType: intent.agentType }),
    ...(intent.model === undefined ? {} : { model: intent.model }),
    openedBy: '',
    openedAt: now.toISOString(),
    isBackground: true,
  }
  const told = { ...task, ...(intent.metadata === undefined ? {} : { metadata: intent.metadata }), ...(intent.color === undefined ? {} : { color: intent.color }), ...(Object.keys(settings).length === 0 ? {} : { settings }) }
  return { CMOD_TASK: JSON.stringify(told), ...(compactAt === undefined ? {} : { CLAUDE_CODE_AUTO_COMPACT_WINDOW: compactAt }) }
}

function installedPluginsOff(pluginDirs: readonly string[]): Readonly<Record<string, false>> {
  const installed: unknown = readJsonIfPresent(join(configRoot(), 'plugins', 'installed_plugins.json'))
  const kept = new Set(['cmod', ...pluginDirs.map((folder) => String((readJsonIfPresent(join(folder, '.claude-plugin', 'plugin.json')) as { readonly name?: unknown } | undefined)?.name ?? ''))])
  const ids = isObject(installed) && isObject(installed['plugins']) ? Object.keys(installed['plugins']) : []
  return Object.fromEntries(ids.filter((id) => !kept.has(id.slice(0, id.lastIndexOf('@')))).map((id) => [id, false] as const))
}

const importsAnswer = { hasClaudeMdExternalIncludesApproved: true, hasClaudeMdExternalIncludesWarningShown: true }

// Every session writes this file too, so what stands in it is read back once the lock is free.
export async function trustFolder(given: string, profile?: string): Promise<void> {
  const cwd = realpathSync(given)
  const path = join(profile === undefined ? process.env['CLAUDE_CONFIG_DIR'] || homedir() : profileRoot(profile), '.claude.json')
  for (let write = 0; write < 3; write++) {
    if ((await withoutQuestions(path, cwd)) === undefined) return
    await using _ = await lockConfiguration(path)
    const answered = await withoutQuestions(path, cwd)
    if (answered === undefined) return
    const mode = statSync(path, { throwIfNoEntry: false })?.mode ?? 0o600
    await writeAtomically(path, `${JSON.stringify(answered, null, 2)}\n`, { mode: mode & 0o777 })
  }
  if ((await withoutQuestions(path, cwd)) !== undefined) throw new Error(`${path} lost the answers cmod recorded for ${cwd} three times, so Claude Code would stop at a question there.`)
}

async function withoutQuestions(path: string, cwd: string): Promise<Record<string, unknown> | undefined> {
  const text = await readFile(path, 'utf8').catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '{}'
    throw error
  })
  const config: unknown = JSON.parse(text)
  if (!isObject(config)) throw new Error(`${path} holds no JSON object, so cmod cannot record that Claude Code trusts ${cwd}.`)
  const projects = isObject(config['projects']) ? config['projects'] : {}
  const recorded = (folder: string): Record<string, unknown> => (isObject(projects[folder]) ? projects[folder] : {})
  const top = repositoryRoot(cwd)
  const isTrusted = (folder: string): boolean => recorded(folder)['hasTrustDialogAccepted'] === true || (folder !== top && dirname(folder) !== folder && isTrusted(dirname(folder)))
  const asksImportsAt = top === undefined ? cwd : sharedRoot(top)
  const imports = recorded(asksImportsAt)
  const answers: Record<string, Record<string, unknown>> = {
    ...(isTrusted(cwd) ? {} : { [cwd]: { ...recorded(cwd), hasTrustDialogAccepted: true } }),
  }
  if (imports['hasClaudeMdExternalIncludesApproved'] !== true && imports['hasClaudeMdExternalIncludesWarningShown'] !== true) {
    answers[asksImportsAt] = { ...(answers[asksImportsAt] ?? imports), ...importsAnswer }
  }
  return Object.keys(answers).length === 0 ? undefined : { ...config, projects: { ...projects, ...answers } }
}

function repositoryRoot(folder: string): string | undefined {
  return existsSync(join(folder, '.git')) ? folder : dirname(folder) === folder ? undefined : repositoryRoot(dirname(folder))
}

// Claude Code asks about imports once for a repository and all its worktrees, and keeps the answer under the main worktree, or under a bare repository itself.
function sharedRoot(top: string): string {
  const pointer = join(top, '.git')
  if (statSync(pointer).isDirectory()) return top
  const gitFolder = resolve(top, readFileSync(pointer, 'utf8').replace(/^gitdir: /, '').trim())
  const common = join(gitFolder, 'commondir')
  if (!existsSync(common)) return top
  const shared = resolve(gitFolder, readFileSync(common, 'utf8').trim())
  return basename(shared) === '.git' ? dirname(shared) : shared
}

// The lock Claude Code takes on the file: a folder beside it, left behind by a dead process once it is 10 s old.
async function lockConfiguration(path: string): Promise<AsyncDisposable> {
  const lock = `${path}.lock`
  await mkdir(dirname(path), { recursive: true })
  while (!(await mkdir(lock).then(() => true, (error: NodeJS.ErrnoException) => {
    if (error.code === 'EEXIST') return false
    throw error
  }))) {
    const heldSince = statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()
    if (Date.now() - heldSince > 10_000) await rm(lock, { recursive: true, force: true })
    else await Bun.sleep(20)
  }
  return { [Symbol.asyncDispose]: () => rm(lock, { recursive: true, force: true }) }
}

// claude --bg ignores --session-id and resumes only a transcript that holds a row with a uuid, so a new session's transcript starts with an empty one.
async function openTranscript(native: string, given: string): Promise<string> {
  const cwd = realpathSync(given)
  const path = join(folderOf(cwd), `${native}.jsonl`)
  const row = { parentUuid: null, isSidechain: false, userType: 'external', cwd, sessionId: native, type: 'system', subtype: 'informational', content: '', isMeta: true, timestamp: new Date().toISOString(), uuid: randomUUID(), level: 'info' }
  mkdirSync(dirname(path), { recursive: true })
  await writeFile(path, `${JSON.stringify(row)}\n`, { flag: 'wx', mode: 0o600 })
  return path
}

export async function detach(args: readonly string[], cwd: string): Promise<string> {
  const [flag, native = '', ...rest] = args
  const opened = flag === '--session-id' ? await openTranscript(native, cwd) : undefined
  const { exitCode, stdout, stderr } = await capture([claudeCode(), '--bg', ...(opened === undefined ? args : ['--resume', native, ...rest])], { cwd, env: sessionEnvironment() })
  const printed = `${stdout}${stderr}`.trim()
  if (exitCode !== 0 && opened !== undefined) await rm(opened, { force: true })
  if (exitCode !== 0) throw new Error(`claude --bg exited ${exitCode}${printed === '' ? '' : `:\n${printed.split('\n').slice(-5).join('\n')}`}`)
  const short = /backgrounded · (\S+)/.exec(printed)?.[1]
  if (short === undefined) throw new Error(`claude --bg printed no session id:\n${printed}`)
  const found = (await backgroundAgents()).find((agent) => agent.id === short || agent.sessionId.startsWith(short))
  if (found === undefined) throw new Error(`claude agents --json --all lists no background session ${short}.`)
  return found.sessionId
}

export async function end(native: NativeId): Promise<{ readonly isEnded: boolean }> {
  const session = indexedAs(native)
  const records = runningEverywhere().filter((entry) => entry.session === session && entry.kind === 'bg')
  for (const record of records) {
    if (record.jobId === undefined) throw new Error(`Claude Code's record of background session ${session} names no jobId, so cmod cannot run claude stop for it.`)
    const { exitCode, stdout, stderr } = await capture([claudeCode(), 'stop', record.jobId], { env: { ...process.env, ...environmentOf(record.root) } })
    if (exitCode !== 0) throw new Error(`claude stop ${record.jobId} exited ${exitCode}: ${`${stdout}${stderr}`.trim()}`)
  }
  return { isEnded: records.length > 0 }
}

type Row = Readonly<Record<string, unknown>> & { readonly type?: unknown; readonly uuid?: unknown; readonly parentUuid?: unknown; readonly isSidechain?: unknown }

const messageTypes = new Set(['user', 'assistant', 'attachment', 'system', 'progress'])

const uuidMark = '"uuid":"'

const carriedTypes = new Set(['content-replacement', 'memory-mode', 'relocated'])

// Claude Code writes the type of these rows first.
const carriedStarts = [...carriedTypes].map((type) => Buffer.from(`{"type":"${type}"`))

function indexedAs(native: NativeId): SessionId {
  return sessionOfNative({ harness: claudeCodeHarness, id: native })
}

const moving = new Map<string, Promise<unknown>>()

function serialized<Result>(session: string, work: () => Promise<Result>): Promise<Result> {
  const run = (moving.get(session) ?? Promise.resolve()).then(work, work)
  moving.set(session, run)
  const done = () => void (moving.get(session) === run && moving.delete(session))
  run.then(done, done)
  return run
}

function mainTranscriptOf(native: string, cwd: string): string | undefined {
  return transcriptPaths(indexedAs(NativeId.parse(native)), cwd)[0]
}

export async function importIndexed(from: { readonly paths: readonly string[]; readonly cwd?: string; readonly native?: string; readonly title?: string }): Promise<{ readonly native: NativeId }> {
  const imported = await onExportsThread<ReturnType<typeof importSession>>({ kind: 'import', from })
  const path = transcriptPaths(indexedAs(imported.native), from.cwd ?? '')[0]
  if (path !== undefined) await serialized(imported.native, () => followTranscript(imported.native, path))
  return imported
}

export function openFromLastCompaction(native: NativeId, cwd: string): Promise<void> {
  const isRunning = () => runningEverywhere().some(({ session, entrypoint }) => entrypoint !== sdkEntrypoint && NativeId.parse(session) === native)
  const path = isRunning() ? undefined : mainTranscriptOf(native, cwd)
  return path === undefined ? Promise.resolve() : serialized(native, () => moveSummarized(native, path, isRunning))
}

export async function fork(source: NativeId, { at, native }: { readonly at?: string; readonly native?: string } = {}): Promise<NativeId> {
  const [main] = sessionTranscripts(indexedAs(source), '')
  if (main === undefined) throw new Error(`session ${source} has no transcript yet, so it has nothing to fork.`)
  if (native !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(native)) throw new Error(`Claude Code starts a session only under a lowercase UUID, not ${native}.`)
  const forked = NativeId.parse(native ?? randomUUID())
  const rows = await TranscriptRows.open(main.path)
  try {
    const isMessage = (row: Row) => typeof row.uuid === 'string' && messageTypes.has(String(row.type)) && row.isSidechain !== true
    const linesOfMessage = new Map<string, Line[]>()
    const carried: Row[] = []
    for await (const { bytes, at: start } of rows.blocks()) {
      for (const { from, to, found } of linesHolding(bytes, uuidMark)) {
        const uuid = bytes.toString('latin1', found + uuidMark.length, bytes.indexOf('"', found + uuidMark.length))
        const lines = linesOfMessage.get(uuid)
        const line = { from: start + from, to: start + to }
        if (lines === undefined) linesOfMessage.set(uuid, [line])
        else lines.push(line)
      }
      for (const { from, to } of linesStarting(bytes, carriedStarts)) {
        const row = rowOf(bytes.subarray(from, to))
        if (row !== undefined && carriedTypes.has(String(row['type'])) && row['sessionId'] === source) carried.push(row)
      }
    }
    const messageBefore = async (uuid: string, before: number): Promise<FoundRow | undefined> => {
      for (const line of linesOfMessage.get(uuid)?.toReversed() ?? []) {
        if (line.from >= before) continue
        const row = await rows.rowAt(line)
        if (row !== undefined && row['uuid'] === uuid && isMessage(row)) return { row, at: line.from }
      }
      return undefined
    }
    const last = at === undefined ? await rows.lastBefore(rows.size, (row) => (row.type === 'user' || row.type === 'assistant') && isMessage(row)) : ((await messageBefore(at, rows.size)) ?? (await messageBefore(at.replace(/:\d+$/, ''), rows.size)))
    if (last === undefined) throw new Error(at === undefined ? `session ${source} holds no message to fork.` : `session ${source} holds no message ${at} to fork from. Its read lists each message's id.`)
    const chain = new Map<string, Row>()
    for (let found: FoundRow | undefined = last; found !== undefined; ) {
      const row: Row = found.row
      chain.set(String(row.uuid), row)
      const { parentUuid } = row
      if (typeof parentUuid !== 'string' || chain.has(parentUuid)) break
      found = (await messageBefore(parentUuid, found.at)) ?? (await messageBefore(parentUuid, rows.size))
    }
    let parentUuid: unknown = null
    const lines: unknown[] = []
    for (const row of [...chain.values()].reverse()) {
      lines.push({ ...row, sessionId: forked, parentUuid, isSidechain: false, forkedFrom: { sessionId: source, messageUuid: row.uuid } })
      if (row.type !== 'progress') parentUuid = row.uuid
    }
    for (const row of carried) lines.push({ ...row, sessionId: forked })
    await writeFile(join(main.folder, `${forked}.jsonl`), lines.map((line) => `${JSON.stringify(line)}\n`).join(''), { flag: 'wx' })
  } finally {
    await rows.close()
  }
  return forked
}

export function readExports(exports: readonly string[], part: string, options: Readonly<Record<string, unknown>>): unknown {
  const folder = mkdtempSync(join(tmpdir(), 'cmod-exports-'))
  const before = { CLAUDE_CONFIG_DIR: process.env['CLAUDE_CONFIG_DIR'], XDG_DATA_HOME: process.env['XDG_DATA_HOME'] }
  try {
    const machine: Machine = { ...machineHere(), claude: join(folder, 'claude'), cmod: dataFolder(storeFolder({ XDG_DATA_HOME: join(folder, 'share') }), 'cmod') }
    const { native } = importSession({ paths: exports }, machine)
    process.env['CLAUDE_CONFIG_DIR'] = machine.claude
    process.env['XDG_DATA_HOME'] = join(folder, 'share')
    return readPart(indexedAs(native), part, options)
  } finally {
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    rmSync(folder, { recursive: true, force: true })
  }
}

export type Roots = Relocated & { readonly cmod: string }

export type Machine = Omit<Roots, 'checkout'>

const chunkBytes = 8 * 1024 * 1024

const tailBytes = 64 * 1024

type Header = { readonly format: string; readonly version: number; readonly harness: string; readonly session: string; readonly roots: Roots; readonly cwd: string }

type Copied = { readonly name: string; readonly from: number; readonly length: number; readonly kind?: 'lines' }

type Removed = { readonly name: string; readonly isRemoved: true }

type Entry = Copied | Removed

type Marks = Readonly<Record<string, string>>

type Cursor = { readonly marks: Marks; readonly named: readonly string[]; readonly cwd?: string }

const historyName = 'claude/history.jsonl'

type SessionFile = { readonly name: string; readonly path: string; readonly mode: 'appended' | 'whole' | 'lines' }

export function machineHere(): Machine {
  return {
    home: homedir(),
    claude: configRoot(),
    claudeTmp: join(realpathSync(process.env['CLAUDE_CODE_TMPDIR'] || '/tmp'), `claude-${process.getuid?.() ?? 0}`),
    cmod: dataFolder(storeFolder(process.env), 'cmod'),
  }
}

function checkoutOf(cwd: string): string {
  for (let folder = cwd; ; folder = dirname(folder)) {
    if (existsSync(join(folder, '.git'))) return folder
    if (dirname(folder) === folder) return cwd
  }
}

export async function exportSession(session: NativeId, to: { readonly path: string; readonly since?: string; readonly isAll?: boolean }, given: Roots | Machine = machineHere(), signal?: AbortSignal): Promise<{ readonly cursor: string }> {
  const before: Cursor = to.since === undefined ? { marks: {}, named: [] } : cursorOf(to.since)
  const main = transcriptOf(session, given.claude, before)
  if (main === undefined) throw new Error(`No Claude Code transcript is named ${session}.jsonl under ${join(given.claude, 'projects')}.`)
  const cwd = before.cwd ?? cwdOf(main)
  const roots: Roots = 'checkout' in given ? given : { ...given, checkout: checkoutOf(cwd) }
  const owned = sessionFiles(session, main, roots, to.isAll === true).flatMap((file) => seen(file, before.marks) ?? [])
  const appended = owned.filter(({ file, from, end }) => file.mode === 'appended' && end > from)
  const isScanned = to.since === undefined || appended.length > 0
  const plans = isScanned ? filesUnder(join(roots.claude, 'plans')) : []
  const pastes = isScanned ? filesUnder(join(roots.claude, 'paste-cache'), 1) : []
  const found = await namedIn(appended.map(({ file, from, end }) => ({ path: file.path, from, end })), plans, pastes, signal)
  const whole = (path: string): SessionFile => ({ name: `claude/${relative(roots.claude, path)}`, path, mode: 'whole' })
  const candidates = isScanned ? [...plans, ...pastes].map(whole).filter((file) => found.has(file.path) || before.named.includes(file.name)) : before.named.map((name) => whole(join(roots.claude, name.slice('claude/'.length))))
  const named = candidates.flatMap((file) => seen(file, before.marks) ?? [])
  signal?.throwIfAborted()
  const out = await open(to.path, 'w')
  const marks: Record<string, string> = {}
  try {
    const header: Header = { format: exportFormat, version: exportVersion, harness: claudeCodeHarness, session, roots, cwd }
    await out.writeFile(`${JSON.stringify(header)}\n`)
    for (const { file, size, mtimeMs, from, end } of [...owned, ...named]) {
      signal?.throwIfAborted()
      if (file.mode === 'whole') {
        const mark = `${mtimeMs}:${size}`
        marks[file.name] = mark
        if (before.marks[file.name] !== mark) await copyInto(out, { name: file.name, from: 0, length: size }, file.path, signal)
        continue
      }
      marks[file.name] = `${size}:${end}`
      if (file.mode === 'appended') {
        if (end > from) await copyInto(out, { name: file.name, from, length: end - from }, file.path, signal)
        continue
      }
      const lines = end > from ? await linesOf(file.path, from, end, session) : Buffer.alloc(0)
      if (lines.length === 0) continue
      await out.writeFile(`${JSON.stringify({ name: file.name, from, length: lines.length, kind: 'lines' } satisfies Entry)}\n`)
      await out.writeFile(lines)
    }
    for (const name of Object.keys(before.marks)) {
      if (name !== historyName && marks[name] === undefined) await out.writeFile(`${JSON.stringify({ name, isRemoved: true } satisfies Entry)}\n`)
    }
  } catch (error) {
    await rm(to.path, { force: true })
    throw error
  } finally {
    await out.close()
  }
  return { cursor: Buffer.from(JSON.stringify({ marks, named: named.map(({ file }) => file.name), cwd } satisfies Cursor)).toString('base64url') }
}

function transcriptOf(session: string, claude: string, before: Cursor): string | undefined {
  const known = Object.keys(before.marks).find((name) => name.startsWith('claude/projects/') && name.endsWith(`/${session}.jsonl`) && name.split('/').length === 4)
  if (known !== undefined && existsSync(join(claude, known.slice('claude/'.length)))) return join(claude, known.slice('claude/'.length))
  const projects = join(claude, 'projects')
  return existsSync(projects) ? readdirSync(projects).map((folder) => join(projects, folder, `${session}.jsonl`)).find((path) => existsSync(path)) : undefined
}

type Seen = { readonly file: SessionFile; readonly size: number; readonly mtimeMs: number; readonly from: number; readonly end: number }

function seen(file: SessionFile, marks: Marks): Seen | undefined {
  const stat = statSync(file.path, { throwIfNoEntry: false })
  if (stat === undefined) return undefined
  const { size, mtimeMs } = stat
  if (file.mode === 'whole') return { file, size, mtimeMs, from: 0, end: size }
  const [markedSize, markedEnd = 0] = (marks[file.name] ?? '').split(':').map(Number)
  const end = markedSize === size ? markedEnd : lastLineEnd(file.path, size)
  return { file, size, mtimeMs, from: markedEnd <= end ? markedEnd : 0, end }
}

export function importSession(from: { readonly paths: readonly string[]; readonly cwd?: string; readonly native?: string; readonly title?: string }, machine: Machine = machineHere()): { readonly native: NativeId } {
  let native: NativeId | undefined
  for (const path of from.paths) {
    const imported = importFile(path, from, machine)
    if (native !== undefined && native !== imported) throw new Error(`${path} holds session ${imported}, and the export before it holds session ${native}.`)
    native = imported
  }
  if (native === undefined) throw new Error('importSession takes at least one export file.')
  return { native }
}

const sessionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

function importFile(path: string, given: { readonly cwd?: string; readonly native?: string; readonly title?: string }, machine: Machine): NativeId {
  if (given.native !== undefined && !sessionIdPattern.test(given.native)) throw new Error(`Claude Code places a session only under a lowercase UUID, not ${given.native}.`)
  const input = openSync(path, 'r')
  try {
    const reader = lineReader(input)
    const header = headerOf(reader.line(), path)
    const session = NativeId.parse(given.native ?? header.session)
    const renamed = (text: string): string => (session === header.session ? text : text.replaceAll(header.session, session).replaceAll(`session-${header.session.slice(0, 8)}`, `session-${session.slice(0, 8)}`))
    const cwd = given.cwd ?? movedPath(header.cwd, header.roots.home, machine.home)
    const below = relative(header.roots.checkout, header.cwd)
    const checkout = below !== '' && cwd.endsWith(`/${below}`) ? cwd.slice(0, -below.length - 1) : cwd
    const to: Roots = { ...machine, checkout }
    const project = projectFolderOf(cwd)
    const recordPath = join(machine.cmod, 'imports', `${session}.json`)
    const held: Record<string, number> = existsSync(recordPath) ? (JSON.parse(readFileSync(recordPath, 'utf8')) as Record<string, number>) : {}
    for (let line = reader.line(); line !== undefined; line = reader.line()) {
      const entry = entryOf(line, path)
      const name = renamed(entry.name)
      const { source } = placesOf(entry.name, header.roots, machine, project)
      const { target } = placesOf(name, header.roots, machine, project)
      if ('isRemoved' in entry) {
        rmSync(target, { force: true })
        delete held[name]
        continue
      }
      const moved = (chunk: Uint8Array): Uint8Array => {
        const bytes = relocate(chunk, source, header.roots, to).bytes
        return session === header.session || entry.name.startsWith('claude/file-history/') ? bytes : withSession(bytes, header.session, session)
      }
      if (entry.kind === 'lines') {
        const chunks: Uint8Array[] = []
        reader.bytes(entry.length, (chunk) => void chunks.push(moved(chunk)))
        appendNewLines(target, Buffer.concat(chunks).toString('utf8'))
        continue
      }
      if (entry.from > 0 && held[name] !== entry.from) throw new Error(`${path} continues ${name} from byte ${entry.from}, and this computer holds ${held[name] ?? 0} bytes of it from earlier imports. Import the exports before it first.`)
      mkdirSync(dirname(target), { recursive: true })
      const out = openSync(target, entry.from === 0 ? 'w' : 'a')
      try {
        reader.bytes(entry.length, (chunk) => void writeSync(out, moved(chunk)))
      } finally {
        closeSync(out)
      }
      held[name] = entry.from + entry.length
    }
    if (given.title !== undefined) appendFileSync(join(machine.claude, 'projects', project, `${session}.jsonl`), `${JSON.stringify({ type: 'custom-title', customTitle: given.title, sessionId: session })}\n`)
    mkdirSync(dirname(recordPath), { recursive: true })
    writeFileSync(`${recordPath}.next`, JSON.stringify(held))
    renameSync(`${recordPath}.next`, recordPath)
    return session
  } finally {
    closeSync(input)
  }
}

function withSession(chunk: Uint8Array, from: string, to: string): Uint8Array {
  const buffer = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
  if (!buffer.includes(from) || buffer.subarray(0, 8000).includes(0)) return chunk
  return Buffer.from(buffer.toString('utf8').replaceAll(from, to))
}

function appendNewLines(target: string, text: string): void {
  const held = existsSync(target) ? readFileSync(target, 'utf8') : ''
  const known = new Set(held.split('\n'))
  const fresh = text.split('\n').filter((line) => line !== '' && !known.has(line))
  if (fresh.length === 0) return
  mkdirSync(dirname(target), { recursive: true })
  appendFileSync(target, `${held === '' || held.endsWith('\n') ? '' : '\n'}${fresh.join('\n')}\n`)
}

const isTransient = (path: string): boolean => basename(path).startsWith('.') || /\.tmp\.[0-9a-f]+$/.test(path)

function sessionFiles(session: string, main: string, roots: Roots, isAll: boolean): SessionFile[] {
  const claude = (path: string, mode: SessionFile['mode']): SessionFile => ({ name: `claude/${relative(roots.claude, path)}`, path, mode })
  const folder = join(dirname(main), session)
  const own = filesUnder(folder).filter((path) => isAll || relative(folder, path).split(sep)[0] !== 'subagents')
  const folders = [join(roots.claude, 'file-history', session), join(roots.claude, 'session-env', session), join(roots.claude, 'tasks', session), join(roots.claude, 'tasks', `session-${session.slice(0, 8)}`)]
  const goal = join(roots.cmod, 'goals', `${session}.txt`)
  return [
    claude(main, 'appended'),
    ...own.map((path) => claude(path, path.endsWith('.jsonl') ? 'appended' : 'whole')),
    ...folders.flatMap((folder) => filesUnder(folder)).map((path) => claude(path, 'whole')),
    claude(join(roots.claude, 'history.jsonl'), 'lines'),
    { name: `cmod/${relative(roots.cmod, goal)}`, path: goal, mode: 'whole' },
  ]
}

function filesUnder(folder: string, depth = Infinity): string[] {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    if (isTransient(path)) return []
    return entry.isDirectory() ? (depth > 1 ? filesUnder(path, depth - 1) : []) : entry.isFile() ? [path] : []
  })
}

const hashMarks = [Buffer.from('contentHash":"'), Buffer.from('contentHash\\":\\"')]

const markOverlapBytes = 512

async function namedIn(appended: readonly { readonly path: string; readonly from: number; readonly end: number }[], plans: readonly string[], pastes: readonly string[], signal?: AbortSignal): Promise<Set<string>> {
  const named = new Set<string>()
  const planNames = plans.map((path) => ({ path, name: Buffer.from(basename(path)) }))
  const pasteOf = new Map(pastes.map((path) => [basename(path).replace(/\.[^.]*$/, ''), path]))
  const buffer = Buffer.alloc(chunkBytes + markOverlapBytes)
  for (const { path: transcript, from, end } of appended) {
    if (end <= from) continue
    const handle = await open(transcript, 'r')
    try {
      for (let at = from; at < end; at += chunkBytes) {
        signal?.throwIfAborted()
        const chunk = buffer.subarray(0, (await handle.read(buffer, 0, Math.min(buffer.length, end - at), at)).bytesRead)
        for (const { path, name } of planNames) if (chunk.includes(name)) named.add(path)
        for (const mark of hashMarks) {
          for (let found = chunk.indexOf(mark); found >= 0; found = chunk.indexOf(mark, found + 1)) {
            const hash = /^[0-9a-f]+/.exec(chunk.toString('latin1', found + mark.length, found + mark.length + 130))?.[0]
            const paste = hash === undefined ? undefined : pasteOf.get(hash)
            if (paste !== undefined) named.add(paste)
          }
        }
      }
    } finally {
      await handle.close()
    }
  }
  return named
}

async function linesOf(path: string, from: number, end: number, session: string): Promise<Buffer> {
  const rows = await TranscriptRows.of([{ path, from, to: end }])
  try {
    const own = (await rows.holding([session])).filter((line) => rowOf(line)?.['sessionId'] === session)
    return Buffer.concat(own.flatMap((line) => [line, Buffer.from('\n')]))
  } finally {
    await rows.close()
  }
}

function placesOf(name: string, from: Roots, machine: Machine, project: string): { readonly source: string; readonly target: string } {
  const [root, ...rest] = name.split('/')
  const inside = rest.join('/')
  if (inside.split('/').includes('..') || rest.length === 0) throw new Error(`The export names ${name}, which is outside a session's files.`)
  if (root === 'cmod') return { source: join(from.cmod, inside), target: join(machine.cmod, inside) }
  if (root !== 'claude') throw new Error(`The export names ${name}, whose root is neither claude nor cmod.`)
  const [folder, , ...below] = rest
  return { source: join(from.claude, inside), target: join(machine.claude, folder === 'projects' ? join('projects', project, ...below) : inside) }
}

function projectFolderOf(cwd: string): string {
  return basename(folderOf(cwd))
}

function movedPath(path: string, from: string, to: string): string {
  return from === to || (path !== from && !path.startsWith(`${from}/`)) ? path : `${to}${path.slice(from.length)}`
}

function cwdOf(transcript: string): string {
  const head = Buffer.alloc(Math.min(statSync(transcript).size, 256 * 1024))
  const handle = openSync(transcript, 'r')
  try {
    readSync(handle, head, 0, head.length, 0)
  } finally {
    closeSync(handle)
  }
  for (const line of head.toString('utf8').split('\n')) {
    const row = leadingJson(line)
    if (isObject(row) && typeof row['cwd'] === 'string' && row['cwd'] !== '') return row['cwd']
  }
  throw new Error(`${transcript} names no working folder in its first 256 KiB, so cmod cannot say where the session ran.`)
}

function lastLineEnd(path: string, size: number): number {
  const handle = openSync(path, 'r')
  try {
    const tail = Buffer.alloc(Math.min(size, tailBytes))
    for (let end = size; end > 0; end -= tail.length) {
      const start = Math.max(0, end - tail.length)
      const read = readSync(handle, tail, 0, end - start, start)
      const at = tail.subarray(0, read).lastIndexOf(10)
      if (at >= 0) return start + at + 1
    }
    return 0
  } finally {
    closeSync(handle)
  }
}

async function copyInto(out: FileHandle, entry: Copied, path: string, signal?: AbortSignal): Promise<void> {
  await out.writeFile(`${JSON.stringify(entry)}\n`)
  const handle = await open(path, 'r')
  try {
    const buffer = Buffer.alloc(Math.min(chunkBytes, Math.max(entry.length, 1)))
    for (let done = 0; done < entry.length; ) {
      signal?.throwIfAborted()
      const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, entry.length - done), entry.from + done)
      if (bytesRead === 0) throw new Error(`${path} ended at byte ${entry.from + done} while cmod exported it.`)
      await out.writeFile(buffer.subarray(0, bytesRead))
      done += bytesRead
    }
  } finally {
    await handle.close()
  }
}

function lineReader(handle: number) {
  const buffer = Buffer.alloc(chunkBytes)
  let held = Buffer.alloc(0)
  let position = 0
  const fill = () => {
    const read = readSync(handle, buffer, 0, buffer.length, position)
    position += read
    held = Buffer.concat([held, buffer.subarray(0, read)])
    return read
  }
  return {
    line(): string | undefined {
      for (;;) {
        const at = held.indexOf(10)
        if (at >= 0) {
          const line = held.subarray(0, at).toString('utf8')
          held = held.subarray(at + 1)
          return line
        }
        if (fill() === 0) {
          if (held.length === 0) return undefined
          throw new Error('The export ends inside a line, so it was cut short.')
        }
      }
    },
    bytes(length: number, each: (chunk: Uint8Array) => void): void {
      let left = length
      let partial = Buffer.alloc(0)
      while (left > 0) {
        if (held.length === 0 && fill() === 0) throw new Error(`The export ends ${left} bytes before its entry does, so it was cut short.`)
        const taken = held.subarray(0, Math.min(left, held.length))
        held = held.subarray(taken.length)
        left -= taken.length
        const joined = Buffer.concat([partial, taken])
        const end = left === 0 ? joined.length : joined.lastIndexOf(10) + 1
        if (end > 0) each(joined.subarray(0, end))
        partial = Buffer.from(joined.subarray(end))
      }
    },
  }
}

function headerOf(line: string | undefined, path: string): Header {
  const header: unknown = line === undefined ? undefined : JSON.parse(line)
  if (!isObject(header) || header['format'] !== exportFormat) throw new Error(`${path} is not a ${exportFormat} file.`)
  if (header['version'] !== exportVersion) throw new Error(`${path} is version ${String(header['version'])} of ${exportFormat}, and this cmod reads version ${exportVersion}. Update cmod.`)
  for (const key of ['harness', 'session', 'cwd']) if (typeof header[key] !== 'string') throw new Error(`${path} names no ${key} in its header.`)
  const roots = header['roots']
  for (const key of ['home', 'claude', 'claudeTmp', 'cmod', 'checkout']) if (!isObject(roots) || typeof roots[key] !== 'string') throw new Error(`${path} names no roots.${key} in its header.`)
  return header as Header
}

function entryOf(line: string, path: string): Entry {
  const entry: unknown = JSON.parse(line)
  if (!isObject(entry) || typeof entry['name'] !== 'string' || (entry['isRemoved'] !== true && (typeof entry['from'] !== 'number' || typeof entry['length'] !== 'number'))) throw new Error(`${path} holds an entry that names no name, or no from and length.`)
  return entry as Entry
}

function cursorOf(cursor: string): Cursor {
  const read: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  if (!isObject(read) || !isObject(read['marks']) || !Object.values(read['marks']).every((mark) => typeof mark === 'string') || !Array.isArray(read['named']) || !read['named'].every((name) => typeof name === 'string') || (read['cwd'] !== undefined && typeof read['cwd'] !== 'string')) throw new Error('since is not a cursor an export of this harness returned.')
  return read as Cursor
}

const tellMs = 200

const followTranscriptMs = 30_000

const exitCheckMs = 1000

export function followClaudeCode(tell: (change: HarnessChange) => void, report: (error: unknown) => void, onDeleted: (natives: readonly string[]) => void = () => undefined): { work(): string; close(): void } {
  const pending = new Map<NativeId, Set<HarnessChange['part']>>()
  const pendingPaths = new Map<NativeId, Set<string> | undefined>()
  let flush: ReturnType<typeof setTimeout> | undefined
  const told = (given: string, part: HarnessChange['part'], path?: string) => {
    if (!NativeId.is(given)) return
    pending.set(given, (pending.get(given) ?? new Set()).add(part))
    if (part === 'messages') {
      const known = pendingPaths.has(given) ? pendingPaths.get(given) : new Set<string>()
      pendingPaths.set(given, path === undefined || known === undefined ? undefined : known.add(path))
    }
    flush ??= setTimeout(() => {
      flush = undefined
      const changes = [...pending]
      const paths = new Map(pendingPaths)
      pending.clear()
      pendingPaths.clear()
      for (const [each, parts] of changes)
        for (const changed of parts) {
          const named = changed === 'messages' ? paths.get(each) : undefined
          tell({ harness: claudeCodeHarness, native: each, part: changed, ...(named === undefined ? {} : { paths: [...named] }) })
        }
    }, tellMs)
  }
  const recordsOf = () => new Map(runningEverywhere().map((entry) => [entry.session, { status: JSON.stringify([entry.status, entry.waitingFor, entry.name]), cwd: entry.cwd, pid: entry.pid }]))
  let known = recordsOf()
  const compareRecords = () => {
    const read = recordsOf()
    for (const session of new Set([...known.keys(), ...read.keys()])) {
      const [before, after] = [known.get(session), read.get(session)]
      if (before === undefined) told(session, 'discovered')
      else if (after === undefined) {
        told(session, 'ended')
        const path = mainTranscriptOf(session, before.cwd)
        if (path !== undefined) void serialized(session, () => moveSummarized(session, path, () => recordsOf().has(session))).catch(report)
      }
      else if (before.status !== after.status) told(session, 'status')
    }
    known = read
    listedAt = 0
    void transcripts.look()
  }
  const records = observe({
    folders: () => profileRoots().map((root) => runningFolder(root)),
    isRecursive: false,
    list: async () => profileRoots().flatMap((root) => recordFiles(root).map((name) => join(runningFolder(root), name))),
    onChange: compareRecords,
    report,
  })
  const lookEverywhere = () => {
    for (const root of profileRoots()) mkdirSync(runningFolder(root), { recursive: true })
    void records.look().then(compareRecords).catch(report)
  }
  lookEverywhere()
  const stopHearing = onProfile(lookEverywhere)
  const exits = setInterval(() => {
    if ([...known.values()].some(({ pid }) => !isAlive(pid))) compareRecords()
  }, exitCheckMs)
  const watched = new Map<string, string>()
  const followedAt = new Map<string, number>()
  let listedAt = 0
  let active: string[] = []
  let transcriptFolders: string[] = []
  const transcripts = observe({
    folders: () => transcriptFolders,
    isRecursive: false,
    list: async () => {
      if (Date.now() - listedAt < quietScanMs) return active
      listedAt = Date.now()
      watched.clear()
      for (const [session, { cwd }] of known) for (const path of transcriptPaths(session, cwd)) watched.set(path, session)
      transcriptFolders = [...new Set([...watched.keys()].map(dirname))]
      const recent = Date.now() - quietAfterMs
      active = [...watched].flatMap(([path, session]) => (path.endsWith(`${sep}${session}.jsonl`) || (statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= recent ? [path] : []))
      return active
    },
    onChange: (changed) => {
      for (const path of changed.keys()) {
        const session = watched.get(path)
        if (session === undefined) continue
        told(session, 'messages', path)
        if (!path.endsWith(`${sep}${session}.jsonl`) || Date.now() - (followedAt.get(session) ?? 0) < followTranscriptMs) continue
        followedAt.set(session, Date.now())
        void serialized(session, () => followTranscript(session, path)).catch(report)
      }
    },
    report,
  })
  const projects = projectsFolder()
  mkdirSync(projects, { recursive: true })
  const transcriptNames = (folder: string) => new Set(existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.jsonl')) : [])
  const listed = new Map<string, ReadonlySet<string>>()
  let isBaseline = true
  const folders = observe({
    folders: () => [],
    isRecursive: false,
    list: async () => {
      const found = readdirSync(projects, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? [join(projects, entry.name)] : []))
      if (isBaseline) for (const folder of found) listed.set(folder, transcriptNames(folder))
      isBaseline = false
      return found
    },
    onChange: (changed) => {
      for (const folder of changed.keys()) {
        const now = transcriptNames(folder)
        const before = listed.get(folder) ?? new Set()
        for (const name of now) if (!before.has(name)) told(name.slice(0, -'.jsonl'.length), 'messages', join(folder, name))
        const deleted = [...before].filter((name) => !now.has(name)).map((name) => name.slice(0, -'.jsonl'.length))
        if (deleted.length > 0) onDeleted(deleted)
        listed.set(folder, now)
      }
    },
    report,
  })
  let projectEvents = 0
  const watcher = watchedFolder(
    projects,
    (name) => {
      projectEvents += 1
      if (name === null || !watched.has(join(projects, name))) {
        listedAt = 0
        void folders.look()
      }
      const [, file] = name === null ? [] : name.split(sep)
      const session = file?.endsWith('.jsonl') === true ? file.slice(0, -'.jsonl'.length) : file
      if (session !== undefined && session !== '') told(session, 'messages', name?.endsWith('.jsonl') === true ? join(projects, name) : undefined)
    },
    report,
  )
  const observed = (name: string, { looks, lists, files, watchers }: ObserverWork) => `${name} ${looks} looks ${lists} lists of ${files} files in ${watchers} watchers`
  return {
    work: () => {
      const line = [observed('records', records.work()), observed('transcripts', transcripts.work()), observed('folders', folders.work()), `projects watch ${projectEvents} events`].join(', ')
      projectEvents = 0
      return line
    },
    close: () => {
      stopHearing()
      watcher?.close()
      records.close()
      clearInterval(exits)
      transcripts.close()
      folders.close()
      clearTimeout(flush)
    },
  }
}

const watchLimits: readonly unknown[] = ['ENOSPC', 'EMFILE', 'ENFILE']

function watchedFolder(folder: string, onChange: (name: string | null) => void, report: (error: unknown) => void): FSWatcher | undefined {
  try {
    const watcher = watch(folder, { recursive: true }, (_event, name) => onChange(name))
    watcher.on('error', report)
    return watcher
  } catch (error) {
    if (!watchLimits.includes((error as NodeJS.ErrnoException).code)) throw error
    report(new Error(`cmod cannot watch ${folder}, so a new session reaches a list or search within 30 seconds instead of 5: ${(error as Error).message}`))
    return undefined
  }
}
