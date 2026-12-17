import { agentMemory, type AgentState } from './replies/agents.js'
import { attachmentsMemory, type AttachmentsState } from './replies/attachments.js'
import { blocksSession, type BlocksState } from './replies/blocks.js'
import { messagesMemory, type MessagesState } from './replies/messages.js'
import { poolMemory, type PoolState } from './oneclaude/state.js'
import { contextMemory, type ContextState } from './widgets/context.js'
import { rolesMemory, rolesSession, type RolesState } from './roles/roles.js'
import { recallMemory, type RecallState } from './totalrecall/recall.js'

export type CmodClaudeCodeState = {
  readonly session: BlocksState['session'] & RolesState['session']
  readonly memory: AgentState['memory'] & AttachmentsState['memory'] & ContextState['memory'] & MessagesState['memory'] & RecallState['memory'] & RolesState['memory'] & PoolState['memory']
}

export const initialState: CmodClaudeCodeState = {
  session: { ...blocksSession, ...rolesSession },
  memory: { ...agentMemory, ...attachmentsMemory, ...contextMemory, ...messagesMemory, ...recallMemory, ...rolesMemory, ...poolMemory },
}
