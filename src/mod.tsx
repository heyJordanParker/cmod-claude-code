import { commands, defineMod, messageOf, sessions } from '../node_modules/@cmodjs/core/mod.js'
import { keepAnswers } from './answers.js'
import { keysOf } from './keys.js'
import { agentWidget } from './replies/agents.js'
import { contextWidget } from './widgets/context.js'
import { artifactsIn } from './replies/artifacts.js'
import { attachments } from './replies/attachments.js'
import { blocks } from './replies/blocks.js'
import { code } from './replies/code.js'
import { emphasis, setCommands } from './replies/emphasis.js'
import { messageRows } from './replies/messages.js'
import { referencesIn } from './replies/references.js'
import { titlesIn } from './replies/titles.js'
import { program } from '../node_modules/@cmodjs/core/jobs/program.js'
import { follow } from './follow.js'
import { harnessSession } from './harness.js'
import { tellProfile } from './profile.js'
import { ownModel } from './own-model.js'
import { keepSkills } from './skills.js'
import { subagentsOf } from './subagents.js'
import { rolesOf } from './roles/roles.js'
import { poolSection } from './oneclaude/pool.js'
import { recallSection } from './totalrecall/recall.js'
import { initialState } from './state.js'

export const cmodClaudeCode = defineMod({
  name: 'cmod-claude-code',
  state: initialState,

  setup(mod) {
    mod.use(program({ command: ['cmod-claude-code', 'serve'], singleInstance: true }))
    harnessSession(mod)
    keepSkills(mod)
    tellProfile(mod)
    const keepsModel = ownModel(mod)
    const pool = poolSection(mod)
    contextWidget(mod)
    agentWidget(mod)
    const recall = recallSection(mod)
    rolesOf(mod)
    messageRows(mod)
    referencesIn(mod)
    const answers = keepAnswers(mod)
    const showPages = artifactsIn(mod, keysOf(mod), answers)
    emphasis(mod)
    blocks(mod)
    const showTitles = titlesIn(mod)
    const showPictures = attachments(mod)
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
    follow(mod, 'oneclaude/Pool', pool)
    follow(mod, 'cmod-claude-code/DefaultModel', keepsModel)
    follow(mod, 'cmod-claude-code/Pages', showPages)
    follow(mod, 'cmod-claude-code/Pictures', (found) => {
      const stops = [showPictures(found), showTitles(found)]
      return () => stops.forEach((stop) => stop())
    })
    follow(mod, 'cmod/Board', answers.showBoard)
    follow(mod, 'anyhost/KeyValue', answers.showShared)
  },
})
