import { provide } from '@cmodjs/core/mod.js'
import { connect } from '@cmodjs/core/rpc.js'
import { cancellable, harnessInterface } from '@cmodjs/core/runtime/interfaces.js'
import { NativeId } from '@cmodjs/core/ids.js'
import { messageOf } from '@cmodjs/core/utils/text.js'
import { agentType, capabilities, detach, exportSession, followClaudeCode, fork, importIndexed, launch, list, openFromLastCompaction, readExports, stop, trustFolder } from './cmod/harness/claude-code.js'
import { whenParentEnds } from './cmod/process.js'
import plugin from '../../.claude-plugin/plugin.json' with { type: 'json' }

const help = `Usage: cmod-claude-code serve
       cmod-claude-code detach -- <claude arguments>
       cmod-claude-code --version

serve provides cmod/Harness for Claude Code to cmod serve, and tells a Change
for each session whose record or transcript changed.

detach runs claude --bg with the arguments, and prints the id of the session
Claude Code started as its last line, for a launch with isBackground.`

const snapshotAboveBytes = 300 * 1024 * 1024

const memoryCheckMs = 60_000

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

async function serve(): Promise<void> {
  const report = (error: unknown) => void process.stderr.write(`cmod-claude-code serve: ${messageOf(error)}\n`)
  whenParentEnds(() => process.exit(0))
  snapshotOnce(report)
  await connect()
  let provided: ReturnType<typeof provide<'cmod/Harness'>> | undefined
  followClaudeCode((change) => provided?.tell('Change', change), report)
  provided = provide(harnessInterface, {
    capabilities: () => capabilities,
    launch: async (intent) => {
      const spec = launch(intent)
      await trustFolder(spec.cwd)
      if (intent.kind === 'resume') await openFromLastCompaction(NativeId.parse(intent.native), intent.cwd)
      return { ...spec, args: [...spec.args], env: { ...spec.env } }
    },
    fork: (source, options) => fork(NativeId.parse(source), options ?? {}),
    stop: (native) => stop(NativeId.parse(native)),
    list,
    exportSession: cancellable((native: string, to: { readonly path: string; readonly since?: string }, signal?: AbortSignal) => exportSession(NativeId.parse(native), to, undefined, signal)),
    importSession: importIndexed,
    readExports: (exports, part, options) => readExports(exports, part, options ?? {}),
    agentType: async (name, cwd) => {
      const found = await agentType(name, cwd)
      return found === null ? null : { ...found }
    },
  })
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
  process.stderr.write(`cmod-claude-code takes serve or detach, not ${verb ?? 'nothing'}.\n\n${help}\n`)
  return 2
}

process.exitCode = await main(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`cmod-claude-code: ${messageOf(error)}\n`)
  return 1
})
