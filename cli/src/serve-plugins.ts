import { unwatchFile, watchFile } from 'node:fs'
import { providers } from '@cmodjs/core/mod.js'
import { storeInterface } from '@cmodjs/core/runtime/interfaces.js'
import { relinkPluginFolders } from './cmod/claude.js'
import { installedPluginsPath } from './cmod/rules.js'
import { knownMarketplacesPath } from './cmod/settings.js'
import { storePath } from './cmod/store.js'
import { bindKeys, changePlugin, changeSettings, configRoot, configurePlugin, hotkeys, link, linkRules, pluginFiles, plugins, releaseFiles, test, types, unlink, validate } from './plugins.js'
import { timed } from './work.js'

type Part = 'plugins' | 'links'

export function servePlugins(report: (error: unknown) => void) {
  watchPlugins(async (part) => {
    const [store] = await providers(storeInterface)
    await store?.changed(part)
  }, report)
  void relinkPluginFolders().catch(report)
  return {
    plugins: timed('plugins', (folder?: Parameters<typeof plugins>[0]) => plugins(folder ?? undefined)),
    changePlugin: timed('changePlugin', changePlugin),
    configurePlugin: timed('configurePlugin', configurePlugin),
    link: timed('link', link),
    unlink: timed('unlink', unlink),
    validate: timed('validate', validate),
    test: timed('test', test),
    types: timed('types', types),
    pluginFiles: timed('pluginFiles', pluginFiles),
    releaseFiles: timed('releaseFiles', releaseFiles),
    changeSettings: timed('changeSettings', changeSettings),
    hotkeys: timed('hotkeys', hotkeys),
    bindKeys: timed('bindKeys', bindKeys),
    linkRules: timed('linkRules', linkRules),
    configRoot,
  }
}

const lookEveryMs = 2000

// Tells cmod of a change nobody made through it: a plugin installed or removed,
// and a checkout linked or unlinked. It looks at the three files by name,
// because cmod's store folder also holds files that change all the time.
export function watchPlugins(changed: (part: Part) => Promise<void>, report: (error: unknown) => void, everyMs = lookEveryMs): { close(): void } {
  const files: readonly (readonly [string, Part])[] = [[installedPluginsPath(), 'plugins'], [knownMarketplacesPath(), 'links'], [storePath('links.json'), 'links']]
  for (const [path, part] of files) watchFile(path, { interval: everyMs, persistent: false }, (now, before) => {
    if (now.mtimeMs !== before.mtimeMs || now.size !== before.size) void changed(part).catch(report)
  })
  return { close: () => files.forEach(([path]) => unwatchFile(path)) }
}
