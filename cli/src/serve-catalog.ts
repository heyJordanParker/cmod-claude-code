import type { InterfaceProvider } from '@cmodjs/core/mod.js'
import { messageOf } from '@cmodjs/core/utils/text.js'
import type { Catalog } from './catalog.js'
import { catalogReader } from './catalog-reader.js'
import { observe, type Observer } from './cmod/observer.js'

const mod = 'cmod-claude-code'

type Listed = { readonly person: ReadonlySet<string>; readonly projects: ReadonlyMap<string, ReadonlySet<string>> }

const itemsOf = ({ agents, defaultAgent, skills, hooks, instructions }: Catalog) => ({ defaultAgent, agents: [...agents], skills: [...skills], hooks: [...hooks], instructions: [...instructions] })

export function serveCatalog(catalogs: InterfaceProvider<'cmod/Agents'>, runningFolders: () => readonly string[], reportEach: (error: unknown) => void): { readonly registered: Promise<void>; readonly observer: Observer } {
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
  catalogs.beforeList(async ({ project }) => {
    try {
      return { mod, ...itemsOf(await reader.project(project.path)) }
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
      const projects = await reader.watched(runningFolders())
      before = now
      now = { person: new Set(person.files), projects: new Map([...projects].map(([project, catalog]) => [project, new Set(catalog.files)])) }
      arrived = new Set(before === undefined ? [] : [...projects.keys()].filter((project) => before?.projects.has(project) !== true))
      const watching = [...new Set([person, ...projects.values()].flatMap((catalog) => catalog.folders))]
      const isNew = watching.some((folder) => !folders.includes(folder))
      folders = watching
      if (isNew) void observer.look()
      return [...new Set([person, ...projects.values()].flatMap((catalog) => catalog.files))]
    },
    onChange: (changed) => {
      const paths = [...changed.keys()]
      const holds = (files: (listed: Listed) => ReadonlySet<string> | undefined) => paths.some((path) => [before, now].some((listed) => listed !== undefined && files(listed)?.has(path) === true))
      if (holds(({ person }) => person)) void register().catch(report)
      if ([...(now?.projects.keys() ?? [])].some((project) => !arrived.has(project) && holds(({ projects }) => projects.get(project)))) void catalogs.changed(mod).catch(report)
      arrived = new Set()
    },
    report,
  })
  return { registered: register(), observer }
}
