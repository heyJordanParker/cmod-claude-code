import { fs, messageOf, sessions, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { engineOf } from '../node_modules/@cmodjs/core/runtime/engine.js'
import { readJson } from './store.js'

type KeptSkill = { readonly name: string; readonly description: string; readonly isUserInvocable?: false; readonly isAgentInvocable?: false }

export type KeptSkills = { readonly version: string; readonly readAt: number; readonly skills: readonly KeptSkill[] }

const dayMs = 86_400_000

const filelessSources: ReadonlySet<string> = new Set(['built-in', 'syncedSkills'])

const personOnly: ReadonlySet<string> = new Set(['batch', 'deep-research', 'design-sync', 'doctor', 'run-skill-generator', 'verify'])

export function keepSkills(mod: Mod<object>): void {
  let isRead = false
  const read = async () => {
    const { claude } = engineOf(mod)
    const path = `${mod.cacheFolder}/skills.json`
    const plugin = (await readJson(`${claude.plugin.root}/.claude-plugin/plugin.json`)) as { readonly version?: string } | undefined
    const version = `${await claude.session.version()} ${plugin?.version ?? ''}`.trim()
    const kept = (await readJson(path)) as KeptSkills | undefined
    if (kept?.version === version && Date.now() - kept.readAt < dayMs) return
    const [{ context }, commands] = await Promise.all([claude.session.usage({ breakdown: 'summary' }), claude.command.list()])
    const listed = new Map(commands.map((command) => [command.name, command]))
    const called = (context.breakdown?.skills?.skillFrontmatter ?? []).filter(({ source }) => filelessSources.has(source))
    if (called.length === 0) return
    const skills: KeptSkill[] = [
      ...called.map(({ name }) => {
        const command = listed.get(name)
        return command === undefined ? { name, description: '', isUserInvocable: false as const } : { name, description: command.description }
      }),
      ...commands.filter(({ name, source }) => source === 'builtin' && personOnly.has(name) && !called.some((each) => each.name === name)).map(({ name, description }) => ({ name, description, isAgentInvocable: false as const })),
    ]
    await fs.write(path, JSON.stringify({ version, readAt: Date.now(), skills } satisfies KeptSkills))
  }
  sessions.current.onTurnEnd(() => {
    if (isRead) return
    isRead = true
    void read().catch((error: unknown) => mod.log(`cmod-claude-code could not list the Skills Claude Code bundles, so cmod's list may miss one: ${messageOf(error)}`, { level: 'warning' }))
  })
}
