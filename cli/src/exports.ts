import { ContextEnd, ContextStart } from '@cmodjs/core/session/context/context.js'
import { Message, type Message as SessionMessage } from '@cmodjs/core/session/context/turn/message/message.js'
import { TurnEnd, TurnStart } from '@cmodjs/core/session/context/turn/turn.js'
import { SubagentEnd, SubagentStart } from '@cmodjs/core/session/subagent.js'
import type { ContextData, ConversationState, GoalData, RunningTask, TaskData, TurnData } from '@cmodjs/core/session/conversation.js'
import type { SessionId, SubagentId } from '@cmodjs/core/ids.js'
import { count, placeReader, readUsage, savedGoal, sessionTranscripts, taskOf, text, type Place } from './cmod/history.js'
import { pagesOf, placeIn } from './reads.js'

type Options = Readonly<Record<string, unknown>>

type Entry = Pick<SessionMessage, 'id' | 'session' | 'context' | 'turn' | 'task' | 'agentType'> & { readonly place: Place }

type Session = { readonly entries: readonly Entry[]; readonly turns: readonly TurnData[]; readonly contexts: readonly ContextData[]; readonly tasks: readonly RunningTask[]; readonly state: ConversationState }

const surroundingMessages = 3

export function readPart(session: SessionId, part: string, options: Options): unknown {
  const { task } = taskOf(options)
  if (part === 'usage') return readUsage({ session, project: '', ...(task === undefined ? {} : { task }) })
  if (part === 'messages') return messagesIn(session, readSession(session), task, options)
  if (part === 'turns') return turnsIn(readSession(session), task, options)
  if (part === 'contexts') return contextsIn(session, readSession(session), task)
  if (part === 'tasks') return tasksIn(readSession(session), task, options['all'] === true)
  if (part === 'goal') return goalIn(session, readSession(session), task)
  if (part === 'state') return stateIn(session, readSession(session))
  throw new Error(`An export holds no part ${part}. Read messages, turns, contexts, tasks, goal, usage, or state.`)
}

function readSession(session: SessionId): Session {
  const entries: Entry[] = []
  const turns = new Map<string, TurnData>()
  const contexts = new Map<string, ContextData>()
  const tasks = new Map<string, RunningTask>()
  let state: ConversationState | undefined
  for (const page of pagesOf(session)) {
    state = page.state
    for (const { change, place } of page.changes) {
      if (change.type === Message) {
        const { id, context, turn, task, agentType } = change.message
        entries.push({ id, session, context, ...(turn === undefined ? {} : { turn }), ...(task === undefined ? {} : { task }), ...(agentType === undefined ? {} : { agentType }), place: placeIn(place ?? '') as Place })
      } else if (change.type === TurnStart || change.type === TurnEnd) turns.set(change.turn.prompt.id, change.turn)
      else if (change.type === ContextStart || change.type === ContextEnd) contexts.set(`${change.context.task ?? ''}:${change.context.number}`, change.context)
      else if (change.type === SubagentStart || change.type === SubagentEnd) tasks.set(change.task.id, { ...change.task, context: tasks.get(change.task.id)?.context ?? change.task.context })
    }
  }
  if (state === undefined) throw new Error(`Session ${session} has no transcript to read.`)
  return { entries: entries.toSorted((one, other) => one.place.offset - other.place.offset || one.place.part - other.place.part), turns: [...turns.values()], contexts: [...contexts.values()], tasks: [...tasks.values()], state }
}

function messagesIn(session: SessionId, { entries }: Session, task: string | undefined, options: Options): SessionMessage[] {
  const { turn, after, around } = { ...text('turn', options), ...text('after', options), ...text('around', options) }
  const { last, surrounding = surroundingMessages } = { ...count('last', options), ...count('surrounding', options) }
  const own = entries.filter((entry) => entry.task === task)
  const reader = placeReader(sessionTranscripts(session, ''))
  const read = (chosen: readonly Entry[]) =>
    chosen.map(({ place, ...entry }) => {
      const message = reader.messageAt(place)
      if (message?.id !== entry.id) throw new Error(`The export of session ${session} changed while message ${entry.id} was read.`)
      return { ...message, ...entry } as SessionMessage
    })
  try {
    if (around !== undefined) {
      const at = own.findIndex((entry) => entry.id === around)
      if (at < 0) throw new Error(`session ${session} has no message ${around}${task === undefined ? '' : ` in task ${task}`}. read messages lists each message's id.`)
      return read(own.slice(Math.max(0, at - surrounding), at + surrounding + 1))
    }
    const from = after === undefined ? -1 : own.findIndex((entry) => entry.id === after)
    if (after !== undefined && from < 0) return []
    const found = own.slice(from + 1).filter((entry) => turn === undefined || entry.turn === turn)
    return read(last === undefined ? found : found.slice(-last))
  } finally {
    reader.close()
  }
}

const byOpening = <Opened extends { readonly openedAt: string }>(opened: readonly Opened[]) => opened.toSorted((one, other) => (one.openedAt < other.openedAt ? -1 : one.openedAt > other.openedAt ? 1 : 0))

function turnsIn({ turns }: Session, task: string | undefined, options: Options): TurnData[] {
  const { context, last } = { ...count('context', options), ...count('last', options) }
  const found = byOpening(turns).filter((turn) => turn.prompt.task === task && (context === undefined || turn.context === context))
  return last === undefined ? found : found.slice(-last)
}

function contextsIn(session: SessionId, { contexts, tasks }: Session, task: string | undefined): ContextData[] {
  const own = contexts.filter((context) => context.task === task).toSorted((one, other) => one.number - other.number)
  if (task === undefined) return own
  const owner = tasks.find((each) => each.id === task)
  if (owner === undefined) throw new Error(`Session ${session} has no task ${task}.`)
  const all = own.some((context) => context.number === owner.context) ? own : [{ number: owner.context, openedAt: owner.openedAt, task: owner.id }, ...own]
  const last = all.at(-1)
  return owner.closedAt === undefined || last === undefined || last.closedAt !== undefined ? all : [...all.slice(0, -1), { ...last, closedAt: owner.closedAt }]
}

function tasksIn({ tasks }: Session, parent: string | undefined, isNested: boolean): TaskData[] {
  return byOpening(tasks)
    .filter((task) => isNested || task.parent === parent)
    .map(({ context, contextOpenedAt, device, ...task }) => task)
}

function goalIn(session: SessionId, read: Session, task: SubagentId | undefined): GoalData {
  if (task === undefined) return { text: stateIn(session, read).goal ?? '' }
  return { text: savedGoal(task) ?? turnsIn(read, task, {})[0]?.prompt.text ?? '' }
}

function stateIn(session: SessionId, { state }: Session): ConversationState {
  const goal = savedGoal(session)
  return goal === undefined ? state : { ...state, goal }
}
