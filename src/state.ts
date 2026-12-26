import { answersMemory, answersSession, type AnswersState } from './answers.js'
import { agentMemory, type AgentState } from './replies/agents.js'
import { artifactsMemory, type ArtifactsState } from './replies/artifacts.js'
import { attachmentsMemory, type AttachmentsState } from './replies/attachments.js'
import { blocksMemory, type BlocksState } from './replies/blocks.js'
import { buttonsSession, type ButtonsState } from './replies/emphasis.js'
import { messagesMemory, messagesSession, type MessagesState } from './replies/messages.js'
import { optionsMemory, type OptionsState } from './replies/options.js'
import { ownModelSession, type OwnModelState } from './own-model.js'
import { poolGlobal, poolMemory, type PoolState } from './oneclaude/state.js'
import { contextMemory, type ContextState } from './widgets/context.js'
import { rolesMemory, type RolesState } from './roles/roles.js'
import { recallMemory, type RecallState } from './totalrecall/recall.js'
import { referencesMemory, type ReferencesState } from './replies/references.js'
import { titlesMemory, type TitlesState } from './replies/titles.js'

export type CmodClaudeCodeState = {
  readonly session: AnswersState['session'] & MessagesState['session'] & ButtonsState['session'] & OwnModelState['session']
  readonly global: PoolState['global']
  readonly memory: AgentState['memory'] & AnswersState['memory'] & ArtifactsState['memory'] & AttachmentsState['memory'] & BlocksState['memory'] & ContextState['memory'] & MessagesState['memory'] & OptionsState['memory'] & RecallState['memory'] & ReferencesState['memory'] & RolesState['memory'] & TitlesState['memory'] & PoolState['memory']
}

export const initialState: CmodClaudeCodeState = {
  session: { ...answersSession, ...messagesSession, ...buttonsSession, ...ownModelSession },
  global: { ...poolGlobal },
  memory: { ...agentMemory, ...answersMemory, ...artifactsMemory, ...attachmentsMemory, ...blocksMemory, ...contextMemory, ...messagesMemory, ...optionsMemory, ...recallMemory, ...referencesMemory, ...rolesMemory, ...titlesMemory, ...poolMemory },
}
