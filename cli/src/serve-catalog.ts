import type { InterfaceProvider } from '@cmodjs/core/mod.js'
import { messageOf } from '@cmodjs/core/utils/text.js'
import { personCatalog, projectCatalog, projectOf, type Catalog } from './catalog.js'
import { observe, type Observer } from './cmod/observer.js'

const mod = 'cmod-claude-code'

type Listed = { readonly person: ReadonlySet<string>; readonly projects: ReadonlyMap<string, ReadonlySet<string>> }

const itemsOf = ({ agents, skills, hooks, instructions }: Catalog) => ({ agents: [...agents], skills: [...skills], hooks: [...hooks], instructions: [...instructions] })

export function serveCatalog(catalogs: InterfaceProvider<'cmod/Agents'>, runningFolders: () => readonly string[], reportEach: (error: unknown) => void): { readonly registered: Promise<void>; readonly observer: Observer } {
  const told = new Set<string>()
  const report = (error: unknown) => {
    const message = messageOf(error)
    if (told.has(message)) return
    told.add(message)
    reportEach(error)
  }
  const register = async () => {
    const { agents, skills, hooks, instructions } = itemsOf(personCatalog(report))
    await catalogs.register(mod, agents)
    await catalogs.registerSkills(mod, skills)
    await catalogs.registerHooks(mod, hooks)
    await catalogs.registerInstructions(mod, instructions)
  }
  catalogs.beforeList(({ project }) => ({ mod, ...itemsOf(projectCatalog(project.path, report)) }))

  let files: readonly string[] = []
  let before: Listed | undefined
  let now: Listed | undefined
  let arrived: ReadonlySet<string> = new Set()
  const observer = observe({
    folders: () => {
      const person = personCatalog(report)
      const projects = new Map([...new Set(runningFolders().map(projectOf))].map((project) => [project, projectCatalog(project, report)] as const))
      before = now
      now = { person: new Set(person.files), projects: new Map([...projects].map(([project, catalog]) => [project, new Set(catalog.files)])) }
      arrived = new Set(before === undefined ? [] : [...projects.keys()].filter((project) => before?.projects.has(project) !== true))
      files = [...new Set([person, ...projects.values()].flatMap((catalog) => catalog.files))]
      return [...new Set([person, ...projects.values()].flatMap((catalog) => catalog.folders))]
    },
    isRecursive: false,
    list: async () => files,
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
