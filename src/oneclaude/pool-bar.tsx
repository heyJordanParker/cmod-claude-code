import { Progress, type ProgressSection } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { BAR_WIDTH, NEARLY_EMPTY, PACE_COLORS, paceState, type Cell, type Shown } from './status.js'

// poolBar fills to the lower of used and pace, and the color change marks
// pace: over pace fills on in the color of the words that say how far ahead
// the week is, under pace the headroom shows as Progress's buffer, a lifted
// track. A nearly empty bar turns red, and its
// part over pace a darker red. Both land on the eighth of a cell Progress
// draws, so a poll that moves neither draws the same bar.
const STEPS = BAR_WIDTH * 8

const stepped = (share: number): number => Math.round(share * STEPS) / STEPS

// steppedBar is the bar as poolBar draws it, so a Line holds only what shows.
export function steppedBar(shown: Shown): Shown {
  const used = stepped(shown.used)
  return { used: (used >= NEARLY_EMPTY) === (shown.used >= NEARLY_EMPTY) ? used : shown.used, pace: stepped(shown.pace) }
}

// barSections is the used part up to even pace and the part beyond it.
export function barSections(shown: Shown, ahead: number): ProgressSection[] {
  const used = stepped(shown.used)
  const even = Math.min(used, stepped(shown.pace))
  const over = (used - even) * 100
  if (shown.used >= NEARLY_EMPTY) return [{ value: even * 100, tone: 'critical' }, { value: over, color: 'diffRemoved' }]
  const color = ahead > 0 ? PACE_COLORS[paceState(ahead)] : undefined
  return [{ value: even * 100, tone: 'neutral' }, color === undefined ? { value: over, tone: 'neutral' } : { value: over, color }]
}

export function poolBar(shown: Shown, ahead = 0): JSX.Element {
  return <Progress width={BAR_WIDTH} buffer={stepped(shown.pace) * 100} sections={barSections(shown, ahead)} />
}

export function drawCells(cells: readonly Cell[]): JSX.Element[] {
  return cells.map((cell) => <Text color={cell.color} backgroundColor={cell.background} dimColor={cell.isDim}>{cell.text}</Text>)
}
