import { join } from 'node:path'
import { dataFolder, storeFolder } from '@cmodjs/core/records.js'
import manifest from '../../.claude-plugin/plugin.json' with { type: 'json' }
import packageJson from '../../package.json' with { type: 'json' }
import { runAttached } from './cmod/process.js'

export async function install(): Promise<number> {
  const cmod = Bun.which('cmod')
  if (cmod === null) throw new Error('cmod is not on the PATH, and it keeps the list of adapters. Run npm install --global @cmodjs/cli, then run cmod-claude-code install again.')
  const folder = join(dataFolder(storeFolder(process.env), manifest.name), 'plugin')
  await Bun.write(join(folder, '.claude-plugin', 'plugin.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  await Bun.write(join(folder, 'package.json'), `${JSON.stringify(packageJson, null, 2)}\n`)
  return runAttached([cmod, 'setup', folder])
}
