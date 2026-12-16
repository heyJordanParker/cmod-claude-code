import { device, messageOf, providers, type InterfaceName, type InterfaceProvider, type Mod, type Timer } from '../node_modules/@cmodjs/core/mod.js'

export type Section<Name extends InterfaceName> = (provider: InterfaceProvider<Name>) => () => void

export function follow<Name extends InterfaceName>(mod: Mod<object>, name: Name, section: Section<Name>): void {
  void watch(mod, name, section).catch((error: unknown) => mod.log(`cmod-claudecode-ui does not follow ${name}, so its section stays off: ${messageOf(error)}`, { level: 'error' }))
}

async function watch<Name extends InterfaceName>(mod: Mod<object>, name: Name, section: Section<Name>): Promise<void> {
  const here = (await device.read()).id
  let stop: (() => void) | undefined
  let reading: Promise<void> = Promise.resolve()
  const read = () => {
    reading = reading
      .then(async () => {
        const found = (await providers(name)).find((provider) => provider.device.id === here)
        stop?.()
        stop = found === undefined ? undefined : section(found)
      })
      .catch((error: unknown) => mod.log(`cmod-claudecode-ui could not read the ${name} provider, so its section keeps what it showed: ${messageOf(error)}`, { level: 'warning' }))
    return reading
  }
  const [changes] = await providers('cmod/Providers')
  changes?.onChange({ interface: name }, () => read())
  await read()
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
        mod.log(`cmod-claudecode-ui read no ${what}, and asks again in ${wait / 1000} s: ${messageOf(error)}`, { level: 'warning' })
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
