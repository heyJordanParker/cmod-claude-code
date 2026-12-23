import type { AddHook } from '../claude-code/src/register.js'

const unfinished = /^<task-notification>[\s\S]*before the previous session ended/

const taskId = /<task-id>([^<]+)<\/task-id>/g

const cmodId = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

// A cmod agent runs on while the session that started it restarts, and Claude
// Code then calls it unfinished. A message kept with no content is neither
// drawn nor sent.
export function leaveOutRestartedAgents(addHook: AddHook): void {
  addHook('session.append', { origin: { kind: 'task-notification' } }, (_claude, e, next) => {
    const text = e.message.content.map((block) => (block.type === 'text' ? block.text : '')).join('')
    if (!unfinished.test(text)) return next(e)
    const isOurs = [...text.matchAll(taskId)].every((match) => cmodId.test(match[1] ?? ''))
    return next(isOurs ? { ...e, message: { ...e.message, content: [] } } : e)
  })
}
