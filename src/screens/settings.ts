import { fs, longestMs, messageOf, process, type ConfigRow, type Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { isObject } from '../../node_modules/@cmodjs/core/records.js'
import { filledButton } from '../../node_modules/@cmodjs/core/runtime/buttons.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { cmodError } from '../../node_modules/@cmodjs/core/runtime/programs.js'
import { Banner, List, ListItem, Panel } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Button, Input, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { changelogSections, type ChangelogSection } from '../../node_modules/@cmodjs/core/utils/changelog.js'
import { ifMissing } from '../../node_modules/@cmodjs/core/utils/paths.js'
import { formatExit } from '../../node_modules/@cmodjs/core/utils/text.js'
import { readJson } from '../store.js'
import { answerOf, copyPath, log, logMemory, logSession, type Act, type LogState } from './log.js'

type ListedMod = { readonly name: string; readonly version: string; readonly state: string; readonly folder?: string; readonly projectPath?: string; readonly dataFolder?: string; readonly services?: readonly string[] }

type ModRow = { readonly name: string; readonly version: string; readonly description: string; readonly folder: string | null; readonly isOn: boolean; readonly isService: boolean }

export type SettingsState = {
  readonly session: LogState['session'] & { selectedMod: string | null; notice: string | null }
  readonly memory: LogState['memory'] & {
    mods: readonly ModRow[] | null
    options: readonly ConfigRow[]
    changelog: { readonly mod: string; readonly sections: readonly ChangelogSection[] } | null
    removing: string | null
  }
}

export const settingsSession: SettingsState['session'] = { ...logSession, selectedMod: null, notice: null }

export const settingsMemory: SettingsState['memory'] = { ...logMemory, mods: null, options: [], changelog: null, removing: null }

const cmodName = 'cmod'

const shownVersions = 5

const baseName = (name: string) => name.replace(/@[^@]*$/, '')

const isLinked = ({ state }: ListedMod) => state.startsWith('linked from ')

const isOn = ({ state }: ListedMod) => !/(^|, )(disabled|removed: |Claude Code turned it off)/.test(state)

const newer = (left: ListedMod, right: ListedMod) => right.version.localeCompare(left.version, undefined, { numeric: true })

function pickedOf(copies: readonly ListedMod[], folder: string): ListedMod | undefined {
  const newest = copies.toSorted(newer)
  return newest.find((copy) => isLinked(copy) && copy.projectPath === folder) ?? newest.find(isOn) ?? newest[0]
}

async function descriptionOf(folder: string | undefined): Promise<string> {
  const plugin = folder === undefined ? undefined : await readJson(`${folder}/.claude-plugin/plugin.json`)
  return isObject(plugin) && typeof plugin['description'] === 'string' ? plugin['description'] : ''
}

async function rowsOf(listed: unknown, folder: string): Promise<ModRow[]> {
  if (!Array.isArray(listed)) throw new Error('cmod list answered no list.')
  const mods = (listed as readonly ListedMod[]).filter((each) => each.dataFolder !== undefined)
  const names = [...new Set(mods.map(({ name }) => baseName(name)))]
  const rows = await Promise.all(
    names.flatMap((name) => {
      const picked = pickedOf(mods.filter((each) => baseName(each.name) === name), folder)
      return picked === undefined ? [] : [descriptionOf(picked.folder).then((description): ModRow => ({ name, version: picked.version, description, folder: picked.folder ?? null, isOn: isOn(picked), isService: (picked.services ?? []).length > 0 }))]
    }),
  )
  return rows.toSorted((left, right) => Number(right.name === cmodName) - Number(left.name === cmodName) || left.name.localeCompare(right.name))
}

async function hashOf(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(new TextEncoder().encode(text)))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export type SettingsView = { readonly title: string; draw(): JSX.Element; start(): Promise<void>; open(name?: string): Promise<void> }

export function settings<State extends SettingsState>(mod: Mod<State>, isShown: () => boolean): SettingsView {
  const { claude } = engineOf(mod)
  const { memory, session } = mod.state

  const place = async () => {
    const folder = await claude.session.root()
    return { folder, path: copyPath(mod, `mods-${await hashOf(folder)}`) }
  }

  const readMods = async () => {
    const { folder, path } = await place()
    memory.mods = await answerOf(['list'], path, (listed) => rowsOf(listed, folder), folder)
  }

  const readCopy = async () => {
    const { path } = await place()
    memory.mods ??= ((await readJson(path)) as readonly ModRow[] | undefined) ?? null
  }

  const readChangelog = async () => {
    const row = memory.mods?.find(({ name }) => name === session.selectedMod)
    if (row === undefined || row.folder === null) return
    const text = await fs.read(`${row.folder}/CHANGELOG.md`).catch(ifMissing(''))
    if (session.selectedMod === row.name) memory.changelog = { mod: row.name, sections: changelogSections(text) }
  }

  const failed = (what: string) => (error: unknown) => void (session.notice = `${what} did not load: ${messageOf(error)}`)

  const refresh = async () => {
    await Promise.all([
      readMods().then(readChangelog).catch(failed('The mods')),
      failures.refresh().catch(failed('The Log')),
      claude.config.list().then((rows) => void (memory.options = rows)).catch(failed('The options')),
    ])
  }

  const act: Act = async (task) => {
    try {
      session.notice = await task()
    } catch (error) {
      session.notice = messageOf(error)
    }
  }

  const failures = log(mod, act)

  const run = (args: readonly string[], done: string, change: () => void, timeoutMs?: number) =>
    act(async () => {
      const { exitCode, stderr } = await process.run(['cmod', ...args], { cwd: await claude.session.root(), ...(timeoutMs === undefined ? {} : { timeoutMs }) })
      if (exitCode !== 0) return `cmod ${args.slice(0, 2).join(' ')} ${formatExit(exitCode, cmodError(stderr, args[0]))}`
      change()
      void refresh()
      return done
    })

  const changeRow = (name: string, change: Partial<ModRow>) => void (memory.mods = memory.mods?.map((row) => (row.name === name ? { ...row, ...change } : row)) ?? null)

  const turn = ({ name, isOn: wasOn }: ModRow) => run([wasOn ? 'disable' : 'enable', name], `Turned ${name} ${wasOn ? 'off' : 'on'}.`, () => changeRow(name, { isOn: !wasOn }))

  const remove = (name: string) => {
    memory.removing = null
    session.notice = `Removing ${name}…`
    return run(['remove', name], `Removed ${name}.`, () => {
      memory.mods = memory.mods?.filter((row) => row.name !== name) ?? null
      select(null)
    }, longestMs)
  }

  const setOption = (name: string, row: ConfigRow, text: string) => {
    const value = text.split(',').map((item) => item.trim()).join(',')
    return run(['options', 'set', name, row.key.slice(name.length + 1), value], `Saved ${row.label}. ${name} reads it at its next start.`, () => undefined)
  }

  const select = (name: string | null) => {
    session.selectedMod = name
    memory.removing = null
    memory.changelog = null
    void readChangelog().catch(failed('The changelog'))
  }

  const section = (key: string, title: string, children: JSX.Children) => Box({ key: `section:${key}`, flexDirection: 'column', children: Panel({ title, children }) })

  const optionRow = (name: string, row: ConfigRow) =>
    row.isLocked
      ? ListItem({ key: `option:${row.key}`, label: row.label, description: `${String(row.value)} · set by your organization` })
      : Input({ key: `option:${row.key}`, label: row.label, value: Array.isArray(row.value) ? row.value.join(', ') : String(row.value), submitLabel: 'save', onSubmit: (text: string) => void setOption(name, row, text) })

  const versions = (row: ModRow, sections: readonly ChangelogSection[]) => {
    const installed = sections.findIndex(({ version }) => version === row.version)
    return sections
      .filter((_, index) => index < shownVersions || index === installed)
      .map(({ version, date, text }) =>
        Box({
          key: `changelog:${version}`,
          flexDirection: 'column',
          children: [Text({ children: [Text({ bold: true, children: version }), Text({ dimColor: true, children: `${date === undefined ? '' : ` · ${date}`}${version === row.version ? ' · installed' : ''}` })] }), Markdown({ text: text === '' ? '_No changes listed._' : text })],
        }),
      )
  }

  const notice = () => (session.notice === null ? [] : [Text({ dimColor: true, wrap: 'wrap', children: session.notice })])

  const page = (row: ModRow): JSX.Element => {
    const { removing, changelog } = memory
    const isCmod = row.name === cmodName
    const isRemoving = removing === row.name
    const actions = isCmod || isRemoving ? undefined : [filledButton({ key: 'turn', label: row.isOn ? 'Turn off' : 'Turn on', onPress: () => void turn(row) }), filledButton({ key: 'remove', label: 'Remove', onPress: () => void (memory.removing = row.name) })]
    const about = [row.version, row.description].filter((part) => part !== '').join(' · ')
    const options = isCmod ? [] : memory.options.filter(({ key }) => key.startsWith(`${row.name}.`))
    const sections = changelog?.mod === row.name ? changelog.sections : []
    const children = [
      ...(row.isService ? [Text({ dimColor: true, wrap: 'wrap', children: 'Runs as a service of this computer' })] : []),
      ...(isRemoving
        ? [Banner({ tone: 'warning', children: `Remove ${row.name}? Its uninstall step runs, and Claude Code deletes it.`, actions: [filledButton({ key: 'keep', variant: 'primary', label: 'Keep', onPress: () => void (memory.removing = null) }), filledButton({ key: 'remove-confirmed', label: 'Remove', onPress: () => void remove(row.name) })] })]
        : []),
      ...(row.isOn ? [] : [Banner({ tone: 'warning', children: 'Off: Claude Code does not load it.' })]),
      ...notice(),
      ...(options.length === 0 ? [] : [section('options', 'Options', Box({ flexDirection: 'column', gap: 1, children: options.map((option) => optionRow(row.name, option)) }))]),
      ...(isCmod ? [section('log', 'Log', failures.draw())] : []),
      ...(sections.length === 0 ? [] : [section('changelog', 'Changelog', Box({ flexDirection: 'column', gap: 1, children: versions(row, sections) }))]),
    ]
    return Box({
      flexDirection: 'column',
      gap: 1,
      children: [
        Button({ plain: true, dimColor: true, key: 'back', label: '← All mods', onPress: () => select(null) }),
        Panel({ title: row.name, ...(about === '' ? {} : { description: about }), ...(actions === undefined ? {} : { actions }), children: Box({ flexDirection: 'column', gap: 1, children }) }),
      ],
    })
  }

  const item = (row: ModRow) => {
    const description = row.isOn ? row.version : 'off'
    return ListItem({ key: `mod:${row.name}`, label: row.name, ...(description === '' ? {} : { description }), ...(row.isOn ? {} : { tone: 'off' as const }), onPress: () => select(row.name) })
  }

  return {
    title: 'Settings',
    draw() {
      const rows = memory.mods
      if (rows === null) return Text({ dimColor: true, wrap: 'wrap', children: session.notice ?? 'Reading your mods…' })
      const selected = rows.find(({ name }) => name === session.selectedMod)
      if (selected !== undefined) return page(selected)
      return Box({ flexDirection: 'column', gap: 1, children: [...notice(), List({ label: 'Mods', children: rows.map(item) })] })
    },
    async start() {
      try {
        await readCopy()
        if (memory.mods === null) await readMods()
      } catch (error) {
        mod.log(`cmod-claude-code read no list of the mods at the start, and Settings reads it when it opens: ${messageOf(error)}`, { level: 'warning' })
      }
    },
    async open(name) {
      session.notice = null
      if (name !== undefined) select(name)
      await Promise.all([readCopy().catch(failed('The kept list of mods')), failures.readCopy()])
      await refresh()
    },
  }
}
