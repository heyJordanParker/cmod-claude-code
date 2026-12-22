import { device, messageOf, providers, type InterfaceName, type InterfaceProvider, type Mod, type Timer } from '../node_modules/@cmodjs/core/mod.js'

export type Section<Name extends InterfaceName> = (provider: InterfaceProvider<Name>) => () => void

export function follow<Name extends InterfaceName>(mod: Mod<object>, name: Name, section: Section<Name>): void {
  let stop: (() => void) | undefined
  let following: string | undefined
  let reading: Promise<void> = Promise.resolve()
  const lookup = async () => {
    const here = (await device.read()).id
    const found = (await providers(name)).find((provider) => provider.device.id === here)
    const identity = found === undefined ? undefined : `${found.mod}/${found.program ?? ''}`
    if (identity === following) return
    stop?.()
    following = identity
    stop = found === undefined ? undefined : section(found)
  }
  const provider = reader(mod, `${name} provider`, () => (reading = reading.catch(() => undefined).then(lookup)))
  onProviders(mod, name, () => provider.refresh())
}

export function onProviders(mod: Mod<object>, name: InterfaceName, changed: () => void): void {
  reader(mod, `cmod/Providers to follow ${name}`, async () => {
    const [watched] = await providers('cmod/Providers')
    watched?.onChange({ interface: name }, changed)
    changed()
  }).refresh()
}

const retryMs = [1000, 2000, 4000, 8000, 16_000]

export type Reader = { refresh(): void; stop(): void }

export function reader(mod: Mod<object>, what: string, read: () => Promise<void>): Reader {
  let failures = 0
  let retry: Timer | undefined
  let isStopped = false
  const refresh = (): void => {
    retry?.stop()
    retry = undefined
    void read().then(
      () => void (failures = 0),
      (error: unknown) => {
        if (isStopped) return
        const wait = retryMs[Math.min(failures++, retryMs.length - 1)] ?? 16_000
        mod.log(`cmod-claude-code read no ${what}, and asks again in ${wait / 1000} s: ${messageOf(error)}`, { level: 'warning' })
        retry = mod.after(wait, refresh)
      },
    )
  }
  return {
    refresh,
    stop: () => {
      isStopped = true
      retry?.stop()
    },
  }
}
