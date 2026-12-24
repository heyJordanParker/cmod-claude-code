/* @jsx h */
import type { ClientSurface } from '../claude-code/src/register.js'

const frames = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢']

const frameMs = 120

export default function Star(_props: Record<string, never>, surface: ClientSurface<{ readonly frame: number }>) {
  const { Text } = surface.elements
  const { frame } = surface.state ?? { frame: 0 }
  if (surface.state === undefined) {
    surface.setState({ frame })
    surface.every(frameMs, () => {
      if (!surface.isMotionReduced && surface.isWindowFocused) surface.setState({ frame: (surface.state?.frame ?? 0) + 1 })
    })
  }
  return <Text color="claude">{frames[frame % frames.length]}</Text>
}
