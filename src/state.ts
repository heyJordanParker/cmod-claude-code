import { agentMemory, type AgentState } from './replies/agents.js'
import { artifactsMemory, type ArtifactsState } from './replies/artifacts.js'
import { attachmentsMemory, type AttachmentsState } from './replies/attachments.js'
import { blocksMemory, type BlocksState } from './replies/blocks.js'
import { buttonsSession, type ButtonsState } from './replies/emphasis.js'
import { messagesMemory, type MessagesState } from './replies/messages.js'
import { ownModelSession, type OwnModelState } from './own-model.js'
import { poolGlobal, poolMemory, type PoolState } from './oneclaude/state.js'
import { contextMemory, type ContextState } from './widgets/context.js'
import { rolesMemory, type RolesState } from './roles/roles.js'
import { recallMemory, type RecallState } from './totalrecall/recall.js'
import { referencesMemory, type ReferencesState } from './replies/references.js'

export type CmodClaudeCodeState = {
  readonly session: ButtonsState['session'] & OwnModelState['session']
  readonly global: PoolState['global']
  readonly memory: AgentState['memory'] & ArtifactsState['memory'] & AttachmentsState['memory'] & BlocksState['memory'] & ContextState['memory'] & MessagesState['memory'] & RecallState['memory'] & ReferencesState['memory'] & RolesState['memory'] & PoolState['memory']
}

export const initialState: CmodClaudeCodeState = {
  session: { ...buttonsSession, ...ownModelSession },
  global: { ...poolGlobal },
  memory: { ...agentMemory, ...artifactsMemory, ...attachmentsMemory, ...blocksMemory, ...contextMemory, ...messagesMemory, ...recallMemory, ...referencesMemory, ...rolesMemory, ...poolMemory },
}
