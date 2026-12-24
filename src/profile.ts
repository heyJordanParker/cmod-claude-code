import { device, providers, sessions, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { relative } from '../node_modules/@cmodjs/core/path.js'
import { engineOf } from '../node_modules/@cmodjs/core/runtime/engine.js'
import { reader } from './follow.js'

export function tellProfile(mod: Mod<object>): void {
  const { claude } = engineOf(mod)
  let told: string | undefined
  const tell = reader(mod, 'profile this session runs on', async () => {
    const [root, home] = await Promise.all([claude.env.configHome(), claude.env.home()])
    const session = sessions.current.id
    if (root === undefined || root === '' || home === undefined || told === session) return
    const here = (await device.read()).id
    const harness = (await providers('cmod/Harness')).find((provider) => provider.device.id === here)
    if (harness === undefined) throw new Error('nothing on this computer provides cmod/Harness yet')
    if ((await harness.configRoot()).path === root) return
    const under = relative(home, root)
    await sessions.current.update({ profile: under.startsWith('..') ? root : under })
    told = session
  })
  tell.refresh()
  sessions.current.onSessionStart(() => tell.refresh())
}
