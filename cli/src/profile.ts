import { statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { home } from './cmod/files.js'
import { configRoot } from './cmod/settings.js'

const named = new Set<string>()

const hearing = new Set<() => void>()

const isFolder = (path: string) => statSync(path, { throwIfNoEntry: false })?.isDirectory() === true

export function profileRoot(profile: string | undefined): string {
  if (profile === undefined) return configRoot()
  const root = resolve(home(), profile)
  if (!isFolder(root)) throw new Error(`This computer has no Claude Code profile ${profile}, because ${root} is no folder.`)
  if (!named.has(root)) {
    named.add(root)
    for (const hear of hearing) hear()
  }
  return root
}

export function namedProfiles(): string[] {
  return [...named].filter((root) => root !== configRoot() && isFolder(root))
}

export function profileRoots(): string[] {
  return [configRoot(), ...namedProfiles()]
}

export function onProfile(hear: () => void): () => void {
  hearing.add(hear)
  return () => void hearing.delete(hear)
}

export function environmentOf(root: string): Readonly<Record<string, string>> {
  if (root === configRoot()) return {}
  return {
    CLAUDE_CONFIG_DIR: root,
    // Claude Code names its login after this folder, and an empty value is the usual login.
    CLAUDE_SECURESTORAGE_CONFIG_DIR: process.env['CLAUDE_SECURESTORAGE_CONFIG_DIR'] ?? process.env['CLAUDE_CONFIG_DIR'] ?? '',
    CLAUDE_CODE_PLUGIN_CACHE_DIR: process.env['CLAUDE_CODE_PLUGIN_CACHE_DIR'] || join(configRoot(), 'plugins'),
  }
}
