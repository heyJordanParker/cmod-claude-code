import type { InterfaceProvider } from '@cmodjs/core/mod.js'
import { messageOf } from '@cmodjs/core/utils/text.js'
import type { Catalog } from './catalog.js'
import { catalogReader } from './catalog-reader.js'
import { observe, type Observer } from './cmod/observer.js'

const mod = 'cmod-claude-code'

type Listed = { readonly person: ReadonlySet<string>; readonly others: ReadonlyMap<string, ReadonlySet<string>> }

const itemsOf = ({ agents, defaultAgent, skills, hooks, instructions }: Catalog) => ({ defaultAgent, agents: [...agents], skills: [...skills], hooks: [...hooks], instructions: [...instructions] })

export function serveCatalog(catalogs: InterfaceProvider<'cmod/Agents'>, runningFolders: () => readonly string[], profiles: () => readonly string[], reportEach: (error: unknown) => void): { readonly registered: Promise<void>; readonly observer: Observer } {
  const told = new Set<string>()
  const report = (error: unknown) => {
    const message = messageOf(error)
    if (told.has(message)) return
    told.add(message)
    reportEach(error)
  }
  const reader = catalogReader(report)
  const register = async () => {
    const { agents, skills, hooks, instructions } = itemsOf(await reader.person())
    await catalogs.register(mod, agents)
    await catalogs.registerSkills(mod, skills)
    await catalogs.registerHooks(mod, hooks)
    await catalogs.registerInstructions(mod, instructions)
  }
  catalogs.beforeList(async ({ project, profile }) => {
    try {
      return { mod, ...itemsOf(await reader.project(project.path, profile)) }
    } catch (error) {
      report(error)
      return { mod }
    }
  })

  let folders: readonly string[] = []
  let before: Listed | undefined
  let now: Listed | undefined
  let arrived: ReadonlySet<string> = new Set()
  const observer: Observer = observe({
    folders: () => folders,
    isRecursive: false,
    list: async () => {
      const person = await reader.person()
      const others = new Map(await reader.watched(runningFolders()))
      for (const profile of profiles()) {
        const catalog = await reader.person(profile).catch(report)
        if (catalog !== undefined) others.set(profile, catalog)
      }
      before = now
      now = { person: new Set(person.files), others: new Map([...others].map(([place, catalog]) => [place, new Set(catalog.files)])) }
      arrived = new Set(before === undefined ? [] : [...others.keys()].filter((place) => before?.others.has(place) !== true))
      const watching = [...new Set([person, ...others.values()].flatMap((catalog) => catalog.folders))]
      const isNew = watching.some((folder) => !folders.includes(folder))
      folders = watching
      if (isNew) void observer.look()
      return [...new Set([person, ...others.values()].flatMap((catalog) => catalog.files))]
    },
    onChange: (changed) => {
      const paths = [...changed.keys()]
      const holds = (files: (listed: Listed) => ReadonlySet<string> | undefined) => paths.some((path) => [before, now].some((listed) => listed !== undefined && files(listed)?.has(path) === true))
      if (holds(({ person }) => person)) void register().catch(report)
      if ([...(now?.others.keys() ?? [])].some((place) => !arrived.has(place) && holds(({ others }) => others.get(place)))) void catalogs.changed(mod).catch(report)
      arrived = new Set()
    },
    report,
  })
  return { registered: register(), observer }
}
