/* @jsx h */
import type { ClientSurface } from '../claude-code/src/register.js'
import type { PageEvent } from '../types/index.js'

const sendMs = 20

export default function PageInput(props: { readonly artifact: string; readonly x: number; readonly y: number; readonly takesKeys: boolean }, surface: ClientSurface<{ readonly isReady: true }>) {
  const { Box } = surface.elements
  if (surface.state === undefined) {
    surface.setState({ isReady: true })
    const queue: PageEvent[] = []
    let stop: (() => void) | undefined
    // Claude Code drops a post that another follows in the same frame.
    const sendQueued = () => {
      if (queue.length === 0) {
        stop?.()
        stop = undefined
      } else surface.post({ artifact: props.artifact, isField: props.takesKeys, events: queue.splice(0) })
    }
    const add = (event: PageEvent) => {
      queue.push(event)
      stop ??= surface.every(sendMs, sendQueued)
    }
    surface.onPointer(({ type, x, y, fine, button }) => {
      if (type === 'enter' || type === 'leave' || button !== 'left') return
      add({ type, x: props.x + (fine?.x ?? x + 0.5), y: props.y + (fine?.y ?? y + 0.5) })
    })
    if (props.takesKeys) surface.onKey(({ key, ctrl, shift, meta }) => add({ type: 'key', key, ...(ctrl === true ? { ctrl } : {}), ...(shift === true ? { shift } : {}), ...(meta === true ? { meta } : {}) }))
  }
  return <Box width="100%" height="100%" />
}
