import { device, providers, sessions, type InterfaceName, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { relative } from '../node_modules/@cmodjs/core/path.js'
import { engineOf } from '../node_modules/@cmodjs/core/runtime/engine.js'
import { reader } from './follow.js'

async function providerHere<Name extends InterfaceName>(name: Name) {
  const here = (await device.read()).id
  const found = (await providers(name)).find((provider) => provider.device.id === here)
  if (found === undefined) throw new Error(`nothing on this computer provides ${name} yet`)
  return found
}

export function tellProfile(mod: Mod<object>): void {
  const { claude } = engineOf(mod)
  let told: string | undefined
  const tell = reader(mod, 'profile this session runs on', async () => {
    const [root, home] = await Promise.all([claude.env.configHome(), claude.env.home()])
    const session = sessions.current.id
    if (root === undefined || root === '' || home === undefined || told === session) return
    if ((await (await providerHere('cmod/Harness')).configRoot()).path === root) return
    const under = relative(home, root)
    await (await providerHere('cmod/Sessions')).update(session, { profile: under.startsWith('..') ? root : under })
    told = session
  })
  tell.refresh()
  sessions.current.onSessionStart(() => tell.refresh())
}
