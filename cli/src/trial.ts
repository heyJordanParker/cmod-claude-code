import { existsSync, realpathSync } from 'node:fs'
import { mkdir, symlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { home } from './cmod/files.js'
import { capture } from './cmod/process.js'
import { configRoot, isInHome, keepSettings, keptSettings } from './cmod/settings.js'

export async function keepLogin(settingsFrom: string): Promise<Readonly<Record<string, string>>> {
  if (!existsSync(settingsFrom)) throw new Error(`${settingsFrom} is no folder, so the trial session has no login to keep. Give trial.settingsFrom the folder that configRoot answers.`)
  if (existsSync(configRoot()) && realpathSync(configRoot()) === realpathSync(settingsFrom)) return {}
  const ownHome = isInHome(settingsFrom) ? dirname(settingsFrom) : await accountHome()
  await keepSettings(await keptSettings(settingsFrom, ownHome))
  const keychains = join(ownHome, 'Library/Keychains')
  const linked = join(home(), 'Library/Keychains')
  if (existsSync(keychains) && !existsSync(linked)) {
    await mkdir(join(home(), 'Library'), { recursive: true })
    await symlink(keychains, linked)
  }
  const profiles = join(ownHome, '.config/anthropic')
  return {
    ...(process.platform === 'darwin' && isInHome(settingsFrom) ? {} : { CLAUDE_SECURESTORAGE_CONFIG_DIR: settingsFrom }),
    ...(existsSync(profiles) ? { ANTHROPIC_CONFIG_DIR: profiles } : {}),
  }
}

async function accountHome(): Promise<string> {
  const { stdout } = await capture(['/bin/sh', '-c', 'eval echo "~$(id -un)"'])
  return stdout.trim()
}
