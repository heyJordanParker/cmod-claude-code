import { commands, defineMod, messageOf, sessions } from '../node_modules/@cmodjs/core/mod.js'
import { agentWidget } from './replies/agents.js'
import { contextWidget } from './widgets/context.js'
import { attachments } from './replies/attachments.js'
import { blocks } from './replies/blocks.js'
import { code } from './replies/code.js'
import { emphasis, setCommands } from './replies/emphasis.js'
import { messageRows } from './replies/messages.js'
import { posts } from './replies/posts.js'
import { referencesIn } from './replies/references.js'
import { program } from '../node_modules/@cmodjs/core/jobs/program.js'
import { follow } from './follow.js'
import { harnessSession } from './harness.js'
import { keepSkills } from './skills.js'
import { subagentsOf } from './subagents.js'
import { rolesSection } from './roles/roles.js'
import { poolSection } from './oneclaude/pool.js'
import { recallSection } from './totalrecall/recall.js'
import { initialState } from './state.js'

export const cmodClaudeCode = defineMod({
  name: 'cmod-claude-code',
  state: initialState,
  hotkeys: {
    nextRole: { title: 'Switch to the next role', default: 'shift+tab' },
  },

  setup(mod) {
    mod.use(program({ command: ['cmod-claude-code', 'serve'], singleInstance: true }))
    harnessSession(mod)
    keepSkills(mod)
    const pool = poolSection(mod)
    contextWidget(mod)
    agentWidget(mod)
    const recall = recallSection(mod)
    const roles = rolesSection(mod, mod.hotkeys.nextRole)
    messageRows(mod)
    referencesIn(mod)
    emphasis(mod)
    blocks(mod)
    attachments(mod)
    posts(mod)
    code(mod)
    subagentsOf(mod)
    const readCommands = () =>
      void commands.list().then(
        (found) => setCommands(found.map(({ name }) => name)),
        (error: unknown) => mod.log(`cmod-claude-code draws no /skill in the permission color, because it could not list the commands: ${messageOf(error)}`, { level: 'warning' }),
      )
    readCommands()
    sessions.current.onPrompt(readCommands)
    follow(mod, 'totalrecall/Recall', recall)
    follow(mod, 'roles/Roles', roles)
    follow(mod, 'oneclaude/Pool', pool)
  },
})
