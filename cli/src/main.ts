import { defaultModels } from './default-model.js'
import { join } from 'node:path'
import { provide, providers } from '@cmodjs/core/mod.js'
import { connect } from '@cmodjs/core/rpc.js'
import { cancellable, harnessInterface } from '@cmodjs/core/runtime/interfaces.js'
import { NativeId, SessionId, nativeOf } from '@cmodjs/core/ids.js'
import { claudeCodeHarness } from '@cmodjs/core/records.js'
import { messageOf } from '@cmodjs/core/utils/text.js'
import { capabilities, detach, end, followClaudeCode, importIndexed, launch, list, openFromLastCompaction, runningCwds, trustFolder } from './cmod/harness/claude-code.js'
import { whenParentEnds } from './cmod/process.js'
import { translate } from './cmod/harness/translate.js'
import { onExportsThread, onOwnThread } from './exports-thread.js'
import { install } from './install.js'
import { keepLogin } from './trial.js'
import { servePages } from './pages.js'
import { pngOf } from './pictures.js'
import { namedProfiles } from './profile.js'
import { servePlugins } from './serve-plugins.js'
import { questionOn } from './question.js'
import { startReads } from './reads-thread.js'
import { serveCatalog } from './serve-catalog.js'
import type { SessionChanges } from './session-files.js'
import { titleOf } from './titles.js'
import { appendRotated, countsLine, holdMeter, processLine, tally, timed, workMeter } from './work.js'
import plugin from '../../.claude-plugin/plugin.json' with { type: 'json' }

const help = `Usage: cmod-claude-code serve
       cmod-claude-code detach -- <claude arguments>
       cmod-claude-code install
       cmod-claude-code --version

serve provides cmod/Harness for Claude Code to cmod serve, and tells a Change
for each session whose record or transcript changed.

detach runs claude --bg with the arguments, and prints the id of the session
Claude Code started as its last line, for a launch with isBackground.

install registers this program with cmod as the adapter of Claude Code, on a
computer without the plugin, such as a mod's publish workflow.`

const snapshotAboveBytes = 300 * 1024 * 1024

const memoryCheckMs = 60_000

const holdCheckMs = 100

function reportWork(followed: { work(): string }, report: (error: unknown) => void): void {
  const folder = process.env['CMOD_CACHE']
  if (folder === undefined) return report(new Error('CMOD_CACHE is not set, so the program keeps no serve.log.'))
  const log = join(folder, 'serve.log')
  const hold = holdMeter(holdCheckMs)
  const worked = workMeter()
  const check = setInterval(() => {
    const work = [countsLine(), worked(), followed.work()].filter((part) => part !== '').join(', ')
    const held = processLine(hold.longest())
    void providers(harnessInterface).then(
      (found) => (found.some((provider) => provider.mod === 'cmod-claude-code' && provider.program !== undefined) ? 'connected yes' : 'connected no, cmod serve lists another provider'),
      (error: unknown) => `connected no, ${messageOf(error)}`,
    ).then((connected) => appendRotated(log, `${new Date().toISOString()} pid ${process.pid} ${plugin.version}: work in the last 60 s: ${work}, ${held}, ${connected}\n`)).catch(report)
  }, memoryCheckMs)
  check.unref()
}

function snapshotOnce(report: (error: unknown) => void): void {
  const folder = process.env['CMOD_CACHE']
  if (folder === undefined) return
  const check = setInterval(() => {
    const { rss } = process.memoryUsage()
    if (rss <= snapshotAboveBytes) return
    clearInterval(check)
    const path = `${folder}/serve-${new Date().toISOString().replaceAll(':', '-')}.heapsnapshot`
    void Bun.write(path, Bun.generateHeapSnapshot('v8')).then(() => process.stderr.write(`cmod-claude-code serve: held ${Math.round(rss / 1024 / 1024)} MB, so it wrote a heap snapshot to ${path}\n`), report)
  }, memoryCheckMs)
  check.unref()
}

async function theBoard() {
  const [board] = await providers('cmod/Board')
  if (board === undefined) throw new Error('No Board runs on this computer')
  return board
}

async function serve(): Promise<void> {
  const report = (error: unknown) => void process.stderr.write(`cmod-claude-code serve: ${messageOf(error)}\n`)
  whenParentEnds(() => process.exit(0))
  snapshotOnce(report)
  await connect()
  const reads = startReads()
  let provided: ReturnType<typeof provide<'cmod/Harness'>> | undefined
  const followed = followClaudeCode((change) => {
    tally('Change')
    provided?.tell('Change', change)
  }, report, (natives) => void reads.forgetDeleted(natives).catch(report))
  void reads.forgetDeleted().catch(report)
  reportWork(followed, report)
  const transcripts = {
    sessions: cancellable(timed('sessions', (signal?: AbortSignal) => reads.sessions(signal))),
    changes: cancellable(timed('changes', (native: string, options: { readonly after: string | null }, signal?: AbortSignal) => reads.changes(native, options, signal))),
    messages: cancellable(timed('messages', (native: string, places: readonly string[], signal?: AbortSignal) => reads.messages(native, places, signal))),
    state: cancellable(timed('state', (native: string, signal?: AbortSignal) => reads.state(native, signal))),
    update: timed('update', (native: string, changes: SessionChanges) => reads.update(native, changes)),
    delete: timed('delete', (native: string) => reads.delete(native)),
  }
  const screens = { question: timed('question', questionOn) }
  provided = provide(harnessInterface, {
    capabilities: () => capabilities,
    launch: timed('launch', async (intent) => {
      const spec = launch(intent)
      const login = intent.trial === undefined ? {} : await keepLogin(intent.trial.settingsFrom.path)
      await trustFolder(spec.cwd, intent.profile)
      if (intent.kind === 'resume') await openFromLastCompaction(NativeId.parse(intent.native), intent.cwd)
      return { ...spec, args: [...spec.args], env: { ...spec.env, ...login } }
    }),
    fork: timed('fork', (source, options) => onOwnThread({ kind: 'fork', source, options: options ?? {} })),
    end: timed('end', ({ id }) => end(nativeOf(claudeCodeHarness, SessionId.parse(id)).id)),
    translate,
    list: timed('list', list),
    ...transcripts,
    ...screens,
    ...servePlugins(report),
    exportSession: cancellable(timed('exportSession', (native: string, to: { readonly path: string; readonly since?: string; readonly isAll?: boolean }, signal?: AbortSignal) => onOwnThread({ kind: 'export', native, to }, signal))),
    importSession: timed('importSession', importIndexed),
    readExports: timed('readExports', (exports, part, options) => onExportsThread({ kind: 'read', exports, part, options: options ?? {} })),
  })
  const defaults = defaultModels(report)
  provide('cmod-claude-code/DefaultModel', { hold: timed('hold', defaults.hold), release: timed('release', defaults.release) })
  provide('cmod-claude-code/Pictures', { png: timed('picture', pngOf), title: timed('title', titleOf) })
  const pages = await servePages({
    browserSession: `cmod-claude-code-${Bun.hash(process.env['CMOD_CACHE'] ?? '').toString(36)}`,
    read: async (artifact) => (await theBoard()).artifactRead({ account: 'app+claude-code' }, artifact).then(({ text }) => text),
    running: async () => new Set(list().map(({ native }) => native.id)),
    report,
  })
  void theBoard().then((board) => board.onEvent({ type: 'artifact.published' }, ({ payload }) => pages.published(String(payload['id'])))).catch(report)
  provide('cmod-claude-code/Pages', { next: timed('page', (page, after) => pages.next(page, after)), use: (page, events) => pages.use(page, events), leave: (page) => pages.leave(page) })
  const [catalog] = await providers('cmod/Agents')
  if (catalog === undefined) throw new Error('No cmod/Agents provider runs, so cmod cannot list the agents and Skills Claude Code reads.')
  const served = serveCatalog(catalog, runningCwds, namedProfiles, report)
  await served.registered.catch(report)
  await new Promise(() => undefined)
}

async function main(argv: readonly string[]): Promise<number> {
  const [verb, ...rest] = argv
  if (verb === '--version' && rest.length === 0) {
    process.stdout.write(`${plugin.version}\n`)
    return 0
  }
  if (verb === 'serve' && rest.length === 0) {
    await serve()
    return 0
  }
  if (verb === 'detach') {
    process.stdout.write(`${await detach(rest[0] === '--' ? rest.slice(1) : rest, process.cwd())}\n`)
    return 0
  }
  if (verb === 'install' && rest.length === 0) return install()
  process.stderr.write(`cmod-claude-code takes serve, detach, or install, not ${verb ?? 'nothing'}.\n\n${help}\n`)
  return 2
}

process.exitCode = await main(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`cmod-claude-code: ${messageOf(error)}\n`)
  return 1
})
