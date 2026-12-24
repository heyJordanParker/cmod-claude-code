import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { lstat, mkdir, readdir, readFile, readlink, rm, symlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isAtLeast, isObject } from '@cmodjs/core/records.js'
import { parse } from 'jsonc-parser'
import { ifMissing, readJson, readLink, readText, writeAtomically } from './files.js'
import { configRoot, excludeRules, includeRules, knownMarketplacesPath, linkedPlugins, settingsPath } from './settings.js'
import { storePath, takeLock } from './store.js'

export type Rule = { readonly name: string; readonly isGlobal: boolean; readonly text: string }

export type LinkedRules = { readonly mod: string; readonly folder: string; readonly rules: readonly Rule[] }

const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

export function rulesFolderOf(root: string): string {
  return join(root, 'rules')
}

export async function readRules(folder: string): Promise<Rule[]> {
  if (!existsSync(folder)) return []
  const names = (await readdir(folder)).filter((name) => name.endsWith('.md')).sort()
  return Promise.all(
    names.map(async (name) => {
      const text = await readFile(join(folder, name), 'utf8')
      const head = frontmatter.exec(text)
      return { name: name.slice(0, -'.md'.length), isGlobal: !/^paths\s*:/m.test(head?.[1] ?? ''), text: text.slice(head?.[0].length ?? 0).trim() }
    }),
  )
}

export type SyncedRules = { readonly linked: readonly LinkedRules[]; readonly placed: readonly string[]; readonly removed: readonly string[]; readonly watched: readonly string[] }

export type RulesMod = { readonly name: string; readonly folder?: string }

type Copy = { readonly id: string; readonly root: string; readonly version: string; readonly isLinked: boolean; readonly isUsed: boolean }

export function installedPluginsPath(): string {
  return join(dirname(knownMarketplacesPath()), 'installed_plugins.json')
}

// Each copy of a plugin Claude Code's files name, so a session start links the
// rules of its mods without a claude plugin list.
async function copiesIn(enabled: ReadonlyMap<string, boolean>): Promise<(name: string) => Copy | undefined> {
  const linked = new Map((await linkedPlugins()).map((plugin) => [plugin.id, plugin.folder]))
  const installed = await readJson(installedPluginsPath())
  const entries = Object.entries(isObject(installed) && isObject(installed['plugins']) ? installed['plugins'] : {})
  return (name) => {
    const copies = entries.filter(([id]) => nameOf(id) === name).flatMap(([id, found]) => (Array.isArray(found) ? found.filter(isObject) : []).map((entry): Copy => {
      const found = linked.get(id) ?? String(entry['installPath'])
      const root = existsSync(found) ? realpathSync(found) : found
      return { id, root, version: versionIn(root) ?? String(entry['version']), isLinked: linked.has(id), isUsed: enabled.get(id) === true || typeof entry['projectPath'] === 'string' }
    }))
    const used = copies.filter((copy) => copy.isUsed)
    return (used.length === 0 ? copies : used).toSorted(newestThenLinked)[0]
  }
}

const newestThenLinked = (one: Copy, other: Copy) => (one.version === other.version ? Number(other.isLinked) - Number(one.isLinked) : isAtLeast(one.version, other.version) ? -1 : 1)

function versionIn(root: string): string | undefined {
  const manifest: unknown = parse(readTextSync(join(root, '.claude-plugin', 'plugin.json')) ?? '')
  return isObject(manifest) && typeof manifest['version'] === 'string' ? manifest['version'] : undefined
}

function readTextSync(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8')
  } catch (error) {
    return ifMissing(undefined)(error as NodeJS.ErrnoException)
  }
}

const nameOf = (id: string) => id.replace(/@[^@]*$/, '')

export async function linkRules(project: string, mods: readonly RulesMod[]): Promise<SyncedRules> {
  const userRules = join(configRoot(), 'rules')
  const projectRules = join(project, '.claude', 'rules')
  const projectLocal = join(project, '.claude', 'settings.local.json')
  const projectSettings = [join(project, '.claude', 'settings.json'), projectLocal]
  const [user, here] = await Promise.all([settingsOf([settingsPath()]), settingsOf(projectSettings)])
  const names = mods.map(({ name }) => name)
  const on: { readonly mod: string; readonly folder: string; readonly source: string }[] = []
  const linked: LinkedRules[] = []
  const placed: string[] = []
  const removed: string[] = []
  const watched = new Set([settingsPath(), join(project, '.claude', 'settings.json'), projectLocal, userRules, projectRules, installedPluginsPath(), knownMarketplacesPath(), storePath('links.json'), storePath('rules.json')])
  if (names.length === 0 && !existsSync(storePath('rules.json'))) return { linked, placed, removed, watched: [...watched] }
  await withPlaced(async (recorded) => {
    const drop = async (entry: Placed) => {
      if (await undo(entry)) removed.push(entry.mod)
      recorded.splice(recorded.indexOf(entry), 1)
    }
    const copyOf = await copiesIn(user.ids)
    for (const { name: mod, folder } of mods) {
      const copy = copyOf(mod)
      const root = copy?.root ?? folder
      const source = root === undefined ? undefined : rulesFolderOf(root)
      if (source !== undefined) watched.add(source)
      const isWanted = source !== undefined && existsSync(source)
      const ids = [...new Set([...user.ids.keys(), ...here.ids.keys(), ...(copy === undefined ? [] : [copy.id])])].filter((id) => nameOf(id) === mod)
      const isOnFor = (id: string) => user.ids.get(id) ?? (copy?.isLinked === true && copy.id === id)
      const isEverywhere = root === folder || ids.some(isOnFor)
      const isHere = root === folder || ids.some((id) => here.ids.get(id) ?? isOnFor(id))
      const link = !isWanted ? undefined : isEverywhere ? join(userRules, mod) : isHere ? join(projectRules, mod) : undefined
      const exclude = link !== undefined && isEverywhere && !isHere ? `${link}/**` : undefined
      const isMine = (entry: Placed) => entry.mod === mod && (!isWanted || ('link' in entry ? [join(userRules, mod), join(projectRules, mod)].includes(entry.link) : entry.settings === projectLocal))
      for (const entry of recorded.filter(isMine)) {
        const isKept = 'link' in entry ? entry.link === link && entry.source === source && (await readLink(entry.link)) === source : entry.pattern === exclude
        if (!isKept) await drop(entry)
      }
      if (source !== undefined && link !== undefined && !recorded.some((each) => 'link' in each && each.link === link)) {
        await placeLink(link, source)
        recorded.push({ mod, link, source })
        placed.push(mod)
      }
      if (exclude !== undefined && !recorded.some((each) => 'pattern' in each && each.settings === projectLocal && each.pattern === exclude)) {
        if (await excludeRules(projectLocal, exclude)) {
          recorded.push({ mod, settings: projectLocal, pattern: exclude })
          removed.push(mod)
        }
      }
      if (source !== undefined && link !== undefined && isHere) on.push({ mod, folder: link, source })
    }
    for (const entry of recorded.filter((each) => !names.includes(each.mod))) await drop(entry)
  })
  const excluded = (await Promise.all([settingsOf([settingsPath()]), settingsOf(projectSettings)])).flatMap((settings) => settings.excluded)
  const isExcluded = (path: string) => excluded.some((glob) => glob.match(path))
  for (const { mod, folder, source } of on) {
    const rules = await readRules(source)
    for (const rule of rules) watched.add(join(source, `${rule.name}.md`))
    linked.push({ mod, folder, rules: rules.filter((rule) => !isExcluded(join(folder, `${rule.name}.md`)) && !isExcluded(join(source, `${rule.name}.md`))) })
  }
  return { linked, placed, removed: [...new Set(removed)].filter((mod) => !placed.includes(mod) && !linked.some((each) => each.mod === mod)), watched: [...watched] }
}

type Placed = { readonly mod: string; readonly link: string; readonly source: string } | { readonly mod: string; readonly settings: string; readonly pattern: string }

async function withPlaced(change: (recorded: Placed[]) => Promise<void>): Promise<void> {
  const lock = await takeLock(storePath('rules.lock'))
  try {
    const parsed = await readJson(storePath('rules.json'))
    const recorded = Array.isArray(parsed) ? (parsed as Placed[]) : []
    const before = JSON.stringify(recorded)
    try {
      await change(recorded)
    } finally {
      if (JSON.stringify(recorded) !== before) await writeAtomically(storePath('rules.json'), `${JSON.stringify(recorded)}\n`)
    }
  } finally {
    await lock[Symbol.asyncDispose]()
  }
}

async function placeLink(link: string, source: string): Promise<void> {
  const found = await lstat(link).catch(ifMissing(undefined))
  if (found?.isSymbolicLink() === true) throw new Error(`${link} links to ${await readlink(link)}, which cmod did not link, so cmod leaves it. Move it away, then run the command again.`)
  if (found !== undefined) throw new Error(`${link} is a folder of its own, so cmod cannot link the mod's rules there. Move it away, then run the command again.`)
  await mkdir(dirname(link), { recursive: true })
  await symlink(source, link)
}

async function undo(entry: Placed): Promise<boolean> {
  if ('settings' in entry) {
    await includeRules(entry.settings, entry.pattern)
    return false
  }
  if ((await readLink(entry.link)) !== entry.source) return false
  await rm(entry.link)
  return true
}

async function settingsOf(files: readonly string[]): Promise<{ readonly ids: ReadonlyMap<string, boolean>; readonly excluded: readonly Bun.Glob[] }> {
  const ids = new Map<string, boolean>()
  const excluded: Bun.Glob[] = []
  for (const file of files) {
    const text = await readText(file)
    const parsed: unknown = text === undefined ? undefined : parse(text)
    if (!isObject(parsed)) continue
    for (const [id, value] of Object.entries(isObject(parsed['enabledPlugins']) ? parsed['enabledPlugins'] : {})) ids.set(id, value === true)
    const patterns: unknown = parsed['claudeMdExcludes']
    if (Array.isArray(patterns)) excluded.push(...patterns.filter((pattern) => typeof pattern === 'string').map((pattern) => new Bun.Glob(pattern)))
  }
  return { ids, excluded }
}
