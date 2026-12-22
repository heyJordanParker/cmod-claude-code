import { agentMemory, type AgentState } from './replies/agents.js'
import { attachmentsMemory, type AttachmentsState } from './replies/attachments.js'
import { blocksMemory, type BlocksState } from './replies/blocks.js'
import { buttonsSession, type ButtonsState } from './replies/emphasis.js'
import { messagesMemory, type MessagesState } from './replies/messages.js'
import { postsMemory, postsSession, type PostsState } from './replies/posts.js'
import { poolGlobal, poolMemory, type PoolState } from './oneclaude/state.js'
import { contextMemory, type ContextState } from './widgets/context.js'
import { rolesMemory, rolesSession, type RolesState } from './roles/roles.js'
import { recallMemory, type RecallState } from './totalrecall/recall.js'
import { referencesMemory, type ReferencesState } from './replies/references.js'

export type CmodClaudeCodeState = {
  readonly session: RolesState['session'] & ButtonsState['session'] & PostsState['session']
  readonly global: PoolState['global']
  readonly memory: AgentState['memory'] & AttachmentsState['memory'] & BlocksState['memory'] & ContextState['memory'] & MessagesState['memory'] & PostsState['memory'] & RecallState['memory'] & ReferencesState['memory'] & RolesState['memory'] & PoolState['memory']
}

export const initialState: CmodClaudeCodeState = {
  session: { ...rolesSession, ...buttonsSession, ...postsSession },
  global: { ...poolGlobal },
  memory: { ...agentMemory, ...attachmentsMemory, ...blocksMemory, ...contextMemory, ...messagesMemory, ...postsMemory, ...recallMemory, ...referencesMemory, ...rolesMemory, ...poolMemory },
}
