import { existsSync, realpathSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { join, posix, relative, resolve } from 'node:path'
import type { File, Folder, Project } from '@cmodjs/core/agent.js'
import { optionsOf } from '@cmodjs/core/options.js'
import type { BoundKey, LinkedRules, Plugin, PluginChange, PluginSource, SettingChange, TextFile } from '@cmodjs/core/plugins.js'
import { isObject, type JsonValue } from '@cmodjs/core/records.js'
import { applyEdits, modify, parse } from 'jsonc-parser'
import { adapterPluginEntry, addMarketplace, changePlugin as runChange, claudeApi, cmodPluginEntry, configurePlugin as configure, githubOf, installRelease, linkPlugin, listMarketplaces, loadRefusal, nameOf, readPluginList, releasesMarketplace, removeRelease, testPlugin, unlinkPlugin, validatePlugin, type InstalledPlugin } from './cmod/claude.js'
import { home, readJson, readText, writeAtomically } from './cmod/files.js'
import { cmodFloor, cmodRangeOf, raisedCmodRange, readDeclared, readPlugin } from './cmod/plugin.js'
import { capture } from './cmod/process.js'
import { linkRules as linkModRules } from './cmod/rules.js'
import { bindKeys as addKeys, changeSettings as writeSettings, configRoot as configFolder, indentation, keybindingsPath, knownMarketplacesPath, linkedPlugins, modBindings, removePluginFolder, restoreSettings, settingsFileOf, settingsPath, turnOnUpdates, unbindKeys, updatesToTurnOnFor } from './cmod/settings.js'
import { onBundleThread } from './bundle-thread.js'

// The marketplaces whose plugins Claude Code updates by itself unless the person turned that off:
// https://code.claude.com/docs/en/discover-plugins#keep-plugins-updated
const updatedByDefault: ReadonlySet<string> = new Set(['claude-plugins-official', 'claude-code-marketplace', 'claude-code-plugins', 'anthropic-marketplace', 'anthropic-plugins', 'agent-skills', 'anthropic-agent-skills', 'life-sciences', 'claude-for-legal', 'claude-for-financial-services', 'financial-services-plugins', 'claude-tag-plugins'])

export type Release = {
  readonly plugin: Plugin
  readonly repository: string
  readonly tag: string
  readonly archive: { readonly url: string; readonly sha256: string }
  readonly dependencies: readonly { readonly name: string; readonly repository: string; readonly description?: string }[]
}

type Refusal = { readonly refuse: string }

const objectAt = (value: unknown, key: string): Record<string, unknown> => {
  const found = isObject(value) ? value[key] : undefined
  return isObject(found) ? found : {}
}

const marketplaceOf = (id: string) => id.slice(id.lastIndexOf('@') + 1)

async function readSettings(): Promise<unknown> {
  const text = await readText(settingsPath())
  return text === undefined ? undefined : parse(text)
}

function sourceOf(marketplace: unknown): PluginSource | null {
  const source = objectAt(marketplace, 'source')
  if (typeof source['path'] === 'string') return { type: 'folder', folder: { path: source['path'] } }
  const repository = [source['repo'], source['url']].map((each) => (typeof each === 'string' ? githubOf(each) : undefined)).find((each) => each !== undefined)
  return repository === undefined ? null : { type: 'github', repository }
}

export async function plugins(folder?: Folder): Promise<Plugin[]> {
  const [{ installed, builtIn }, settings, known, linked] = await Promise.all([readPluginList(folder?.path ?? home()), readSettings(), readJson(knownMarketplacesPath()), linkedPlugins()])
  const isAutoUpdated = (marketplace: string) => {
    const decided = [objectAt(settings, 'extraKnownMarketplaces'), isObject(known) ? known : {}].map((all) => objectAt(all, marketplace)['autoUpdate']).find((each) => typeof each === 'boolean')
    return typeof decided === 'boolean' ? decided : updatedByDefault.has(marketplace)
  }
  const listed = installed.map(async (plugin): Promise<Plugin> => {
    const checkout = linked.find((each) => each.id === plugin.id)
    const marketplace = marketplaceOf(plugin.id)
    return {
      id: plugin.id,
      name: plugin.name,
      version: plugin.version,
      origin: plugin.scope === 'session' ? 'session' : checkout === undefined ? 'installed' : 'linked',
      source: checkout !== undefined ? { type: 'folder', folder: { path: checkout.folder } } : plugin.scope === 'session' ? { type: 'folder', folder: { path: plugin.installPath } } : sourceOf(objectAt(known, marketplace)),
      folder: { path: plugin.installPath },
      project: plugin.projectPath === undefined ? null : { path: plugin.projectPath },
      isEnabled: plugin.enabled,
      isAutoUpdated: checkout === undefined && plugin.scope !== 'session' && isAutoUpdated(marketplace),
      errors: plugin.errors,
      unsatisfied: plugin.unsatisfied,
      options: await personOptions(plugin, settings),
    }
  })
  const missing = linked.filter((each) => !installed.some((plugin) => plugin.id === each.id)).map(async ({ id, folder: checkout }): Promise<Plugin> => {
    const plugin = await readPlugin(checkout).catch(() => undefined)
    const error = plugin === undefined ? 'It is linked, but its folder holds no plugin.' : 'It is linked, but claude plugin list does not show it.'
    return { id, name: nameOf(id), version: plugin?.version ?? '', origin: 'linked', source: { type: 'folder', folder: { path: checkout } }, folder: { path: checkout }, project: null, isEnabled: false, isAutoUpdated: false, errors: [error], unsatisfied: [], options: {} }
  })
  return [
    ...builtIn.map(({ id, name, enabled }): Plugin => ({ id, name, version: '', origin: 'builtIn', source: null, folder: null, project: null, isEnabled: enabled, isAutoUpdated: false, errors: [], unsatisfied: [], options: {} })),
    ...(await Promise.all([...listed, ...missing])),
  ]
}

async function declaredOptions(folder: string): Promise<ReturnType<typeof optionsOf>> {
  return optionsOf(objectAt(await readJson(join(folder, '.claude-plugin', 'plugin.json')), 'userConfig'))
}

async function personOptions({ id, installPath }: InstalledPlugin, settings: unknown): Promise<Record<string, JsonValue>> {
  const given = objectAt(objectAt(objectAt(settings, 'pluginConfigs'), id), 'options')
  if (Object.keys(given).length === 0) return {}
  const declared = await declaredOptions(installPath)
  return Object.fromEntries(Object.entries(given).filter(([key]) => declared[key] !== undefined && declared[key].type !== 'secret')) as Record<string, JsonValue>
}

export async function changePlugin(change: PluginChange): Promise<Plugin | null> {
  if (change.type === 'install') {
    const id = 'source' in change ? await installFrom(change.source, change.name) : change.version === undefined ? await installKnown(change.name) : await installRelease(change.name, change.version)
    return shown(id)
  }
  const { plugin } = change
  const where = plugin.project === null ? undefined : { folder: plugin.project.path }
  if (plugin.origin === 'linked' && change.type !== 'remove') throw new Error(`${plugin.id} is linked from ${plugin.folder?.path}, so Claude Code loads it in the sessions that work in its folder. cmod unlink stops loading it.`)
  if (where !== undefined && change.type !== 'autoUpdate' && !existsSync(where.folder)) throw new Error(`${plugin.id} is installed for ${where.folder}, a folder this computer no longer has, so Claude Code cannot change it from there.`)
  if (change.type === 'remove') {
    await runChange('uninstall', plugin.id, where)
    return null
  }
  if (change.type === 'update') return update(plugin)
  if (change.type === 'autoUpdate') {
    const marketplace = await updatesToTurnOnFor(marketplaceOf(plugin.id))
    if (marketplace !== undefined) await turnOnUpdates(marketplace)
  } else await runChange(change.type, plugin.id, where)
  return shown(plugin.id, plugin.project)
}

async function update(plugin: Plugin): Promise<Plugin> {
  if (marketplaceOf(plugin.id) !== releasesMarketplace) {
    await runChange('update', plugin.id, await ownInstall(plugin))
    return shown(plugin.id, plugin.project)
  }
  await removeRelease(plugin.name)
  const copies = (await plugins()).filter((each) => each.name === plugin.name && each.origin === 'installed' && each.project === null)
  for (const copy of copies) await runChange('update', copy.id)
  const copy = copies.find((each) => each.isEnabled) ?? copies[0]
  if (copy === undefined) throw new Error(`Claude Code holds no copy of ${plugin.name} beside the release it was held at. Install it again from its repository.`)
  return shown(copy.id)
}

async function ownInstall({ id, project }: Plugin): Promise<Parameters<typeof runChange>[2]> {
  const { installed } = await readPluginList(project?.path ?? home())
  const scope = installed.find((each) => each.id === id && each.projectPath === project?.path)?.scope
  if (project === null) return scope === 'user' ? 'user' : undefined
  return { folder: project.path, scope: scope === 'project' ? 'project' : 'local' }
}

async function shown(id: string, project: Project | null = null): Promise<Plugin> {
  const copies = (await plugins(project ?? undefined)).filter((plugin) => plugin.id === id)
  const found = copies.find((plugin) => plugin.project?.path === project?.path) ?? copies[0]
  if (found === undefined) throw new Error(`Claude Code changed ${id}, but claude plugin list does not show it.`)
  return found
}

async function installKnown(name: string): Promise<string> {
  const known = (await plugins()).find((plugin) => plugin.origin !== 'builtIn' && (plugin.name === name || plugin.id === name))
  const id = known?.id ?? name
  if (known === undefined && !Object.hasOwn(objectAt({ known: await readJson(knownMarketplacesPath()) }, 'known'), marketplaceOf(name))) throw new Error(`Claude Code holds no plugin named ${name}, and has added no marketplace that ${name} names.`)
  if (known?.origin !== 'linked') await runChange('install', id)
  return id
}

async function installFrom(source: PluginSource, chosen: string | undefined): Promise<string> {
  const from = source.type === 'github' ? source.repository : realpathSync(source.folder.path)
  await addMarketplace(from)
  const marketplace = (await listMarketplaces()).find((each) => (source.type === 'github' ? each.repo === from : each.path !== undefined && existsSync(each.path) && realpathSync(each.path) === from))
  if (marketplace?.installLocation === undefined) throw new Error(`Claude Code added ${from} but claude plugin marketplace list does not show where it saved it.`)
  const manifest = await readJson(join(marketplace.installLocation, '.claude-plugin', 'marketplace.json'))
  const names = isObject(manifest) && Array.isArray(manifest['plugins']) ? manifest['plugins'].filter(isObject).map((plugin) => String(plugin['name'])) : []
  const own = names.filter((name) => name !== cmodPluginEntry.name && name !== adapterPluginEntry.name)
  const candidates = chosen === undefined ? (own.length > 0 ? own : names.length > 1 ? names.filter((name) => name !== cmodPluginEntry.name) : names) : names.filter((name) => name === chosen)
  const [name] = candidates
  if (name === undefined) throw new Error(chosen === undefined ? `${from} lists no plugin, so there is nothing to install.` : `${from} lists no plugin named ${chosen}. It lists ${names.join(', ') || 'none'}.`)
  if (candidates.length > 1) throw new Error(`${from} lists several plugins: ${candidates.slice(0, 10).join(', ')}${candidates.length > 10 ? `, and ${candidates.length - 10} more` : ''}. Name the one to install.`)
  const id = `${name}@${marketplace.name}`
  await runChange('install', id)
  return id
}

export async function configurePlugin(plugin: Plugin, options: Readonly<Record<string, string | null>>): Promise<null> {
  const declared = plugin.folder === null ? {} : await declaredOptions(plugin.folder.path)
  const unset = Object.keys(options).filter((key) => options[key] === null)
  const secret = unset.find((key) => declared[key]?.type === 'secret')
  if (secret !== undefined) throw new Error(`${secret} is a secret option, which Claude Code keeps in the system keychain, so it stays set.`)
  await configure(plugin.id, Object.fromEntries(Object.entries(options).filter((entry): entry is [string, string] => entry[1] !== null)))
  const text = unset.length === 0 ? undefined : await readText(settingsPath())
  if (text === undefined) return null
  const given = objectAt(objectAt(objectAt(parse(text), 'pluginConfigs'), plugin.id), 'options')
  const next = unset.filter((key) => Object.hasOwn(given, key)).reduce((current, key) => applyEdits(current, modify(current, ['pluginConfigs', plugin.id, 'options', key], undefined, { formattingOptions: indentation(current) })), text)
  if (next !== text) await writeAtomically(realpathSync(settingsPath()), next)
  return null
}

export async function link(checkout: Folder): Promise<Plugin> {
  const plugin = await readPlugin(checkout.path)
  const { id } = await linkPlugin(plugin)
  await removePluginFolder(plugin.root)
  return shown(id, { path: plugin.root })
}

export async function unlink(checkout: Folder): Promise<boolean> {
  return unlinkPlugin(await readPlugin(checkout.path))
}

export async function validate(checkout: Folder, use: 'link' | 'release'): Promise<Refusal | null> {
  const refuse = await (use === 'link' ? loadRefusal(checkout.path) : validatePlugin(checkout.path))
  return refuse === undefined ? null : { refuse }
}

export async function test(checkout: Folder): Promise<Refusal | { hasTests: boolean }> {
  if (!(await hasKitTests(checkout.path))) return { hasTests: false }
  const { exitCode, stdout, stderr } = await testPlugin(checkout.path)
  return exitCode === 0 ? { hasTests: true } : { refuse: `${stdout}${stderr}`.trim() }
}

const skippedFolders: ReadonlySet<string> = new Set(['node_modules', '.git', 'target', '.target'])

async function hasKitTests(root: string): Promise<boolean> {
  const config = await readText(join(root, 'bunfig.toml'))
  const testRoot = config === undefined ? undefined : objectAt(Bun.TOML.parse(config), 'test')['root']
  const folder = typeof testRoot === 'string' ? join(root, testRoot) : root
  const files = existsSync(folder) ? (await filesBelow(folder, root)).filter((file) => /\.test\.[jt]sx?$/.test(file)) : []
  if (files.length === 0) return false
  const { exitCode, stdout } = await capture(['git', '-C', root, 'check-ignore', '--stdin'], { stdin: { text: `${files.join('\n')}\n` } })
  const ignored = new Set(exitCode > 1 ? [] : stdout.split('\n'))
  for (const file of files) if (!ignored.has(file) && /['"]claude-code\/testing['"]/.test((await readText(join(root, file))) ?? '')) return true
  return false
}

async function filesBelow(folder: string, root: string): Promise<string[]> {
  const files: string[] = []
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = relative(root, join(folder, entry.name))
    if (entry.isDirectory() && !skippedFolders.has(entry.name) && path !== 'cli' && path !== '.claude-plugin/types') files.push(...(await filesBelow(join(folder, entry.name), root)))
    if (entry.isFile()) files.push(path)
  }
  return files
}

export async function types(checkout: Folder): Promise<TextFile[]> {
  return (await claudeApi(await readPlugin(checkout.path))).map(({ path, text }) => ({ path: posix.join('.claude-plugin/types', path), text }))
}

const manifestPath = '.claude-plugin/plugin.json'

export async function pluginFiles(checkout: Folder, use: 'link' | 'release'): Promise<TextFile[]> {
  const files = [{ path: manifestPath, text: await manifestText(checkout.path) }]
  return use === 'link' ? files : [...files, ...(await onBundleThread({ root: realpathSync(checkout.path) }))]
}

async function manifestText(root: string): Promise<string> {
  const plugin = await readPlugin(root)
  const text = (await readText(join(root, manifestPath))) ?? '{}\n'
  const edit = (current: string, path: (string | number)[], value: unknown, isArrayInsertion = false) => applyEdits(current, modify(current, path, value, { formattingOptions: indentation(current), isArrayInsertion }))
  const current = parse(text) as Record<string, unknown>
  let next = current['version'] === plugin.version ? text : edit(text, ['version'], plugin.version)
  const declared = await readDeclared(root)
  if (declared.type === 'declared' && JSON.stringify(current['userConfig'] ?? {}) !== JSON.stringify(declared.userConfig)) next = edit(next, ['userConfig'], Object.keys(declared.userConfig).length === 0 ? undefined : declared.userConfig)
  if (plugin.name === cmodPluginEntry.name) return next
  const dependencies: unknown[] = Array.isArray(current['dependencies']) ? current['dependencies'] : []
  const indexOf = (name: string) => dependencies.findIndex((each) => each === name || (isObject(each) && each['name'] === name))
  const cmodAt = indexOf(cmodPluginEntry.name)
  const floor = await cmodFloor(plugin)
  const isAdapter = plugin.name === adapterPluginEntry.name
  if (floor !== undefined && (cmodAt !== -1 || isAdapter)) {
    const version = raisedCmodRange(cmodRangeOf(current), floor.cmod)
    if (version !== cmodRangeOf(current)) next = isObject(dependencies[cmodAt]) ? edit(next, ['dependencies', cmodAt, 'version'], version) : edit(next, ['dependencies', cmodAt === -1 ? dependencies.length : cmodAt], { name: cmodPluginEntry.name, version }, cmodAt === -1)
  }
  if (!isAdapter && indexOf(adapterPluginEntry.name) === -1) next = edit(next, ['dependencies', dependencies.length], { name: adapterPluginEntry.name }, true)
  return next
}

export async function releaseFiles({ plugin, repository, archive, dependencies }: Release): Promise<TextFile[]> {
  const manifest = plugin.folder === null ? undefined : await readJson(join(plugin.folder.path, manifestPath))
  const description = isObject(manifest) && typeof manifest['description'] === 'string' ? manifest['description'] : `${plugin.name}, a Claude Code mod`
  const own = githubOf(repository) ?? repository
  const published = [cmodPluginEntry, adapterPluginEntry].filter(({ name }) => plugin.name !== cmodPluginEntry.name && name !== plugin.name)
  const others = dependencies.filter(({ name }) => name !== plugin.name && !published.some((entry) => entry.name === name))
  const listed = [
    { name: plugin.name, description, source: { source: 'archive', url: archive.url, sha256: archive.sha256 } },
    ...published,
    ...others.map((each) => ({ name: each.name, description: each.description ?? `${each.name}, a Claude Code mod`, source: { source: 'url', url: `https://github.com/${githubOf(each.repository) ?? each.repository}.git`, ref: 'release' } })),
  ]
  return [{ path: '.claude-plugin/marketplace.json', text: `${JSON.stringify({ name: plugin.name, owner: { name: own.split('/')[0] }, description, plugins: listed }, null, 2)}\n` }]
}

export async function changeSettings(mod: Pick<Plugin, 'name'>, changes: readonly SettingChange[]): Promise<File[]> {
  if (changes.length === 0) {
    await restoreSettings(mod.name)
    return []
  }
  const written = changes.map(({ key, value, in: source, project }) => ({ file: settingsFileOf(source, project.path, key), key, value }))
  await writeSettings(mod.name, written)
  return written.map(({ file }) => ({ path: file }))
}

export async function hotkeys(): Promise<BoundKey[]> {
  const keybindings: unknown = parse((await readText(keybindingsPath())) ?? '{}')
  const blocks: unknown[] = isObject(keybindings) && Array.isArray(keybindings['bindings']) ? keybindings['bindings'] : []
  return blocks.flatMap((block) => (isObject(block) && block['context'] === 'Chat' ? Object.entries(objectAt(block, 'bindings')) : [])).flatMap(([combo, action]) => (typeof action === 'string' && action.startsWith('command:') ? [{ combo, command: action.slice('command:'.length) }] : []))
}

export async function bindKeys(mod: Pick<Plugin, 'name'>, keys: readonly BoundKey[]): Promise<{ bound: BoundKey[]; kept: BoundKey[] }> {
  const wanted = Object.fromEntries(keys.map(({ combo, command }) => [combo, command]))
  const current = await modBindings(mod.name, wanted)
  await unbindKeys(Object.fromEntries(Object.entries(current).filter(([combo, command]) => wanted[combo] !== command)))
  const { bound } = await addKeys(wanted)
  return { bound: keys.filter(({ combo, command }) => bound[combo] === command), kept: keys.filter(({ combo }) => bound[combo] === undefined) }
}

export async function linkRules(project: Project, mods: readonly { readonly name: string; readonly folder?: Folder }[]): Promise<{ linked: LinkedRules[]; placed: string[]; removed: string[]; watched: (File | Folder)[] }> {
  const { linked, placed, removed, watched } = await linkModRules(resolve(project.path), mods.map(({ name, folder }) => ({ name, ...(folder === undefined ? {} : { folder: folder.path }) })))
  return { linked: linked.map(({ mod, folder, rules }) => ({ mod, folder: { path: folder }, rules })), placed: [...placed], removed: [...removed], watched: watched.map((path) => ({ path })) }
}

export function configRoot(): Folder {
  return { path: configFolder() }
}
