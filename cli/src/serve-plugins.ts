import { existsSync, readFileSync, statSync } from 'node:fs'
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
// Claude Code writes the marketplaces again each time it looks for updates, with only the time of that look changed.
export function watchPlugins(changed: (part: Part) => Promise<void>, report: (error: unknown) => void, everyMs = lookEveryMs): { close(): void } {
  const looks: readonly (readonly [() => string, Part])[] = [[() => stampOf(installedPluginsPath()), 'plugins'], [marketplacesText, 'links'], [() => stampOf(storePath('links.json')), 'links']]
  const seen = looks.map(([look]) => look())
  const looking = setInterval(() => {
    for (const [index, [look, part]] of looks.entries()) {
      const now = look()
      if (now === seen[index]) continue
      seen[index] = now
      void changed(part).catch(report)
    }
  }, everyMs)
  looking.unref()
  return { close: () => clearInterval(looking) }
}

function marketplacesText(): string {
  const path = knownMarketplacesPath()
  return existsSync(path) ? readFileSync(path, 'utf8').replaceAll(/"lastUpdated":\s*"[^"]*"/g, '') : ''
}

function stampOf(path: string): string {
  const found = statSync(path, { throwIfNoEntry: false })
  return found === undefined ? '' : `${found.mtimeMs} ${found.size} ${found.ino}`
}
