import { board, messageOf, sessions, ToolCall, ToolGroup, type BoardMessage, type Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { runsOf } from './emphasis.js'
import { hrefOf, referencesOf } from './references.js'

type Post = { readonly text: string } | { readonly isDeleted: true } | { readonly failure: string } | { readonly isLoading: true }

export type PostsState = { readonly memory: { posts: Readonly<Record<string, Post>> }; readonly session: { newestWrites: Readonly<Record<string, string>> } }

export const postsMemory: PostsState['memory'] = { posts: {} }

export const postsSession: PostsState['session'] = { newestWrites: {} }

const writeCommand = /\bcmod\s+board\s+(?:post|reply|edit)\b/

const writtenLine = /^(?:edited\s+)?#?((?:th_[a-z0-9]+|[0-9a-f]{8})(?:-[a-z0-9]+)?)\s*$/gm

export function writtenPosts(input: unknown, output: unknown): string[] {
  const command = typeof input === 'object' && input !== null && typeof (input as { readonly command?: unknown }).command === 'string' ? (input as { readonly command: string }).command : ''
  if (!writeCommand.test(command)) return []
  const stdout = typeof output === 'string' ? output : typeof output === 'object' && output !== null && typeof (output as { readonly stdout?: unknown }).stdout === 'string' ? (output as { readonly stdout: string }).stdout : ''
  return [...new Set([...stdout.matchAll(writtenLine)].map((found) => found[1] as string))]
}

async function messageNamed(id: string): Promise<BoardMessage | undefined> {
  let after: string | undefined
  for (;;) {
    const thread = await board.thread(id, after === undefined ? undefined : { after })
    const found = [thread.message, ...thread.replies].find((message) => message.id === id)
    if (found !== undefined || thread.replies.length === 0 || thread.cursor === '' || thread.cursor === after) return found
    after = thread.cursor
  }
}

function postOf<State extends PostsState>(mod: Mod<State>, id: string): Post {
  const known = mod.state.memory.posts[id]
  if (known !== undefined) return known
  const keep = (post: Post) => (mod.state.memory.posts = { ...mod.state.memory.posts, [id]: post })
  keep({ isLoading: true })
  void messageNamed(id).then(
    (message) => keep(message === undefined ? { failure: 'the Board holds no such post' } : message.deleted ? { isDeleted: true } : { text: message.text }),
    (error: unknown) => keep({ failure: messageOf(error) }),
  )
  return { isLoading: true }
}

function chipOf(id: string): JSX.Element {
  return Text({ children: runsOf(referencesOf(`#${id}`, {}, (text, look) => [{ text, look }])) })
}

function cardOf<State extends PostsState>(mod: Mod<State>, id: string): JSX.Element {
  const post = postOf(mod, id)
  const href = hrefOf({ kind: 'thread', id })
  const header = Box({ columnGap: 1, children: [chipOf(id), Box({ flexGrow: 1, minWidth: 1 }), ...(href === undefined ? [] : [Button({ plain: true, key: `open:${id}`, label: 'Open', href })])] })
  const body = 'text' in post ? Markdown({ text: post.text }) : 'isDeleted' in post ? Text({ dimColor: true, children: 'deleted' }) : 'failure' in post ? Text({ dimColor: true, children: `cmod-claude-code could not read the post: ${post.failure}` }) : Text({ dimColor: true, children: '…' })
  return Box({ flexDirection: 'column', children: [header, Box({ paddingLeft: 2, children: body })] })
}

function foldedOf(id: string): JSX.Element {
  return Box({ columnGap: 1, children: [chipOf(id), Text({ dimColor: true, children: 'updated below' })] })
}

export function posts<State extends PostsState>(mod: Mod<State>): void {
  sessions.current.onToolResult(({ callId, name, input, output, isError }) => {
    if (name !== 'Bash' || isError) return
    const written = writtenPosts(input, output)
    if (written.length > 0) mod.state.session.newestWrites = { ...mod.state.session.newestWrites, ...Object.fromEntries(written.map((id) => [id, callId])) }
  })
  const update = (message: BoardMessage | undefined, post: Post) => {
    if (message === undefined || mod.state.memory.posts[message.id] === undefined) return
    mod.state.memory.posts = { ...mod.state.memory.posts, [message.id]: post }
  }
  board.onEvent({ type: 'message.edited' }, ({ message }) => update(message, { text: message?.text ?? '' }))
  board.onEvent({ type: 'message.deleted' }, ({ message }) => update(message, { isDeleted: true }))
  mod.styles.add({
    kind: ToolCall,
    render: (current, { tool, tool_use_id, input, output, isRunning, isErrored, Default }) => {
      if (tool !== 'Bash' || isRunning || isErrored) return Default({})
      const written = writtenPosts(input, output)
      if (written.length === 0) return Default({})
      const newest = current.state.session.newestWrites
      return Box({ flexDirection: 'column', children: written.map((id) => (newest[id] === undefined || newest[id] === tool_use_id ? cardOf(mod, id) : foldedOf(id))) })
    },
  })
  // An opened run draws each of its calls, and each write its own card.
  mod.styles.add({
    kind: ToolGroup,
    render: (current, { calls, isExpanded, Default }) => {
      if (isExpanded) return Default({})
      const newest = current.state.session.newestWrites
      const writes = new Map(calls.flatMap((call) => (call.tool === 'Bash' && !call.isRunning && !call.isErrored ? writtenPosts(call.input, call.output).map((id) => [id, call.tool_use_id] as const) : [])))
      const shown = [...writes].flatMap(([id, callId]) => (newest[id] === undefined || newest[id] === callId ? [id] : []))
      return shown.length === 0 ? Default({}) : Box({ flexDirection: 'column', children: [Default({}), ...shown.map((id) => cardOf(mod, id))] })
    },
  })
}
