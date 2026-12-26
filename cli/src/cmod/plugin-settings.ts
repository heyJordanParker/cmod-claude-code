import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { isObject } from '@cmodjs/core/records.js'
import { readText } from './files.js'
import { parse } from 'jsonc-parser'

const everyFolder = '/'

// Claude Code takes a project's plugin settings from the folder it runs in up to the repository's root, and a worktree's also from the main checkout.
export async function pluginSettingsOf(folder: string): Promise<{ readonly key: string; readonly cwd: string }> {
  const { folders, root } = projectFolders(resolve(folder))
  const main = await mainCheckout(root)
  const setting = await Promise.all([...folders, ...(main === undefined ? [] : [main])].map(async (each) => ((await setsPlugins(each)) ? [each] : [])))
  const found = setting.flat()
  if (found.length === 0) return { key: '', cwd: everyFolder }
  const cwd = folders.find((each) => found.includes(each)) ?? root
  return { key: [cwd, ...found].join('\n'), cwd }
}

function projectFolders(folder: string): { readonly folders: readonly string[]; readonly root: string } {
  const folders = [folder]
  for (let each = folder; !existsSync(join(each, '.git')); each = dirname(each)) {
    if (dirname(each) === each) return { folders: [folder], root: folder }
    folders.push(dirname(each))
  }
  return { folders, root: folders.at(-1) ?? folder }
}

async function mainCheckout(root: string): Promise<string | undefined> {
  const text = await readText(join(root, '.git')).catch(() => undefined)
  const gitFolder = /^gitdir: (.+)$/m.exec(text ?? '')?.[1]
  const found = gitFolder === undefined ? null : /^(.+)\/\.git\/worktrees\/[^/]+$/.exec(resolve(root, gitFolder))
  return found?.[1]
}

async function setsPlugins(folder: string): Promise<boolean> {
  const texts = await Promise.all(['settings.json', 'settings.local.json'].map((name) => readText(join(folder, '.claude', name))))
  return texts.some((text) => {
    const settings: unknown = text === undefined ? undefined : parse(text)
    return isObject(settings) && ['enabledPlugins', 'extraKnownMarketplaces', 'pluginConfigs'].some((key) => isObject(settings[key]) && Object.keys(settings[key]).length > 0)
  })
}
