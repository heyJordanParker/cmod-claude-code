import { mods, process, sessions, type Mod, type ModRow } from '../../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { cmodError } from '../../node_modules/@cmodjs/core/runtime/programs.js'
import type { Failure } from '../../node_modules/@cmodjs/core/runtime/toaster.js'
import { formatExit } from '../../node_modules/@cmodjs/core/utils/text.js'
import type { AddHook } from '../../claude-code/src/register.js'
import { reader } from '../follow.js'
import { baseName } from './settings.js'

const reloadToast = 'reload'

const shownChanges = 3

// A session reloads by the command a person types, or by cmod, which writes this
// note over the command's rows.
const reloadRows = ['<command-name>/reload-plugins</command-name>', 'cmod reloaded the plugins and skills.']

const reloadListeners = new Set<() => void>()

export function followReloads(addHook: AddHook): void {
  addHook('session.append', { door: 'command' }, async (_claude, e, next) => {
    const appended = await next(e)
    const text = JSON.stringify(e.message.content)
    if (reloadRows.some((row) => text.includes(row))) for (const listener of reloadListeners) listener()
    return appended
  })
}

type Versions = ReadonlyMap<string, string>

// Claude Code loads the next build of a linked mod by itself most of the time,
// so its version says nothing, and mods.needsReload names one it did not load.
const linked = 'linked'

function versionsOf(rows: readonly ModRow[], folder: string): Versions {
  const loads = rows.filter(({ isEnabled, version, projectPath }) => isEnabled && version !== '' && (projectPath === undefined || projectPath === folder))
  const projectLast = loads.toSorted((left, right) => Number(left.projectPath !== undefined) - Number(right.projectPath !== undefined))
  return new Map(projectLast.map(({ name, version, isLinked }) => [baseName(name), isLinked ? linked : version]))
}

function changesOf(loaded: Versions, now: Versions, stale: readonly string[]): readonly string[] {
  const updated = [...now].filter(([name, version]) => loaded.has(name) && loaded.get(name) !== version)
  return [
    ...updated.map(([name, version]) => (version === linked ? `${name} changed` : `${name} updated to ${version}`)),
    ...stale.filter((name) => !updated.some(([each]) => each === name)).map((name) => `${name} changed`),
    ...[...now.keys()].filter((name) => !loaded.has(name)).map((name) => `${name} turned on`),
    ...[...loaded.keys()].filter((name) => !now.has(name)).map((name) => `${name} turned off`),
  ]
}

function failuresOf(rows: readonly ModRow[], update: () => Promise<void>): readonly Failure[] {
  const off = rows.filter(({ needsCmod }) => needsCmod !== null)
  return [
    ...rows.flatMap(({ name, buildError, folder }): Failure[] => (buildError === null ? [] : [{ id: `build:${baseName(name)}`, message: `${baseName(name)} does not build`, description: buildError, ...(folder === undefined ? {} : { root: folder }) }])),
    ...rows.flatMap(({ name, uninstallError }): Failure[] => (uninstallError === null ? [] : [{ id: `teardown:${baseName(name)}`, message: `Could not uninstall ${baseName(name)}`, description: uninstallError }])),
    ...(off.length === 0 ? [] : [{ id: 'needs-cmod', message: `${off.map(({ name }) => baseName(name)).join(', ')} ${off.length === 1 ? 'is' : 'are'} off`, description: off.map(({ needsCmod }) => needsCmod).join('\n'), retry: update }]),
  ]
}

export function notices(mod: Mod<object>): void {
  const { claude, report } = engineOf(mod)
  const told = new Map<string, string>()
  let loaded: Versions | undefined
  let offered: string | undefined
  let removing: ReadonlySet<string> = new Set()
  let isWorking = false
  let isDue = false
  let isReloadDue = false

  const updateCmod = async () => {
    const { exitCode, stderr } = await process.run(['cmod', 'update', 'cmod'])
    if (exitCode !== 0) throw new Error(`cmod update ${formatExit(exitCode, cmodError(stderr, 'update'))}`)
  }

  const offer = (description: string, action?: { readonly label: string; onClick(): unknown }) => {
    if (offered === description) return
    offered = description
    mod.toast.info('Plugins changed', { id: reloadToast, description, duration: Infinity, ...(action === undefined ? {} : { action }) })
  }

  const reload = async () => {
    const { runs } = await sessions.current.reload()
    if (runs !== 'afterTurn') return
    isReloadDue = true
    offer('Reloads when this turn ends.')
  }

  const showChanges = (now: Versions, stale: readonly string[]) => {
    const changes = changesOf(loaded ?? now, now, stale)
    loaded ??= now
    if (isReloadDue) return
    if (changes.length > 0) return offer(`${changes.length > shownChanges ? `${changes.length} plugins changed` : changes.join(', ')}. Reload to use them in this session.`, { label: 'Reload', onClick: reload })
    offered = undefined
    mod.toast.dismiss(reloadToast)
  }

  const showFailures = (failures: readonly Failure[]) => {
    for (const id of [...told.keys()].filter((id) => !failures.some((each) => each.id === id))) {
      told.delete(id)
      mod.toast.dismiss(id)
    }
    isDue = isWorking
    if (isWorking) return
    for (const failure of failures) {
      const text = `${failure.message}\n${failure.description}`
      if (told.get(failure.id) === text) continue
      told.set(failure.id, text)
      report(failure)
    }
  }

  const showRemoved = (rows: readonly ModRow[]) => {
    const present = new Set(rows.map(({ name }) => baseName(name)))
    for (const name of removing) if (!present.has(name)) mod.toast.success(`${name} is uninstalled`)
    removing = new Set(rows.filter(({ isRemoved }) => isRemoved).map(({ name }) => baseName(name)))
  }

  let checking = Promise.resolve()
  const read = async () => {
    const folder = await claude.session.root()
    const [rows, stale] = await Promise.all([mods.list({ folder }), mods.needsReload()])
    showChanges(versionsOf(rows, folder), stale)
    showFailures(failuresOf(rows, updateCmod))
    showRemoved(rows)
  }
  const list = reader(mod, 'list of the mods for its notices', () => (checking = checking.catch(() => undefined).then(read)))
  const check = () => list.refresh()

  mods.onChange(check)
  mods.onAsk((asked) => (asked.asks === 'reload' ? check() : undefined))
  reloadListeners.add(() => {
    loaded = undefined
    isReloadDue = false
    void check()
  })
  sessions.current.onTurnStart(() => {
    isWorking = true
    isReloadDue = false
  })
  sessions.current.onTurnEnd(() => {
    isWorking = false
    return isDue ? check() : undefined
  })
  void check()
}
