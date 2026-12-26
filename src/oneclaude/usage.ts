import { MONTHS, percent } from './status.js'
import type { Breakdown, Cost, Period, Tokens, Units, UsageRow, UsageTable } from '../../types/index.js'

export const PERIODS: readonly (readonly [Period, string])[] = [['quarter', '90 days'], ['month', '30 days'], ['week', '7 days'], ['yesterday', 'Yesterday'], ['today', 'Today']]
// Time steps by the hour over Today or Yesterday, by the week over 90 days,
// and by the day otherwise.
export const BREAKDOWNS: readonly (readonly [Breakdown, string])[] = [['account', 'Account'], ['model', 'Model'], ['agent', 'Agent'], ['project', 'Project'], ['worktree', 'Worktree'], ['time', 'Time']]
export const UNITS: readonly (readonly [Units, string])[] = [['cost', 'Cost'], ['tokens', 'Tokens']]

const KINDS = ['input', 'output', 'cache_write', 'cache_read'] as const
const KIND_TITLES = { input: 'Input', output: 'Output', cache_write: 'Cache write', cache_read: 'Cache read' } as const

// COLD is the cache share below which a row starts too many conversations or
// subagents cold.
export const COLD = 0.9

export function totalOf(row: { readonly tokens: Tokens; readonly cost: Cost }, units: Units): number {
  const counted = units === 'cost' ? row.cost : row.tokens
  return KINDS.reduce((total, kind) => total + counted[kind], 0)
}

// cachedOf is the share of a row's input that came from the cache.
export function cachedOf(tokens: Tokens): number | undefined {
  const input = tokens.input + tokens.cache_write + tokens.cache_read
  return input === 0 ? undefined : tokens.cache_read / input
}

function dayLabel(day: string): string {
  const [, month, date] = day.split('-').map(Number)
  return `${MONTHS[(month ?? 1) - 1]} ${date}`
}

export function money(dollars: number): string {
  if (dollars < 0.005) return '$0'
  if (dollars < 1) return `$${dollars.toFixed(2)}`
  return `$${Math.round(dollars).toLocaleString('en-US')}`
}

const COUNT = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 })

// tokenCount writes a count in 3 figures: 1.4M, 32.7M, 832M, 1.05B.
export function tokenCount(count: number): string {
  return COUNT.format(count)
}

export function amount(value: number, units: Units): string {
  return units === 'cost' ? money(value) : tokenCount(value)
}

// A TableLine is one line of the Usage table, each cell padded to its
// column: the label, the token kinds when the table is wide, then Cached,
// Share, and Total, last because it matters most. cold marks a cache share
// under COLD.
export type TableLine = { readonly cells: readonly string[]; readonly cold: boolean }

export type UsageLayout = { readonly header: TableLine; readonly rows: readonly TableLine[]; readonly total: TableLine; readonly width: number }

export const GUTTER = '   '

export function usageLayout(table: UsageTable, units: Units, isWide: boolean): UsageLayout {
  const grand = totalOf(table.total, units)
  const columns: [string, (row: UsageRow) => string][] = [
    ...(isWide ? KINDS.map((kind): [string, (row: UsageRow) => string] => [KIND_TITLES[kind], (row) => amount((units === 'cost' ? row.cost : row.tokens)[kind], units)]) : []),
    ['Cached', (row) => { const cached = cachedOf(row.tokens); return cached === undefined ? '' : percent(cached) }],
    ['Share', (row) => (row === table.total ? '' : grand === 0 ? '0%' : percent(totalOf(row, units) / grand))],
    ['Total', (row) => amount(totalOf(row, units), units)],
  ]
  const all = [...table.rows, table.total]
  const labelWidth = Math.max(...all.map((row) => row.label.length))
  const widths = columns.map(([title, cell]) => Math.max(title.length, ...all.map((row) => cell(row).length)))
  const line = (label: string, cells: readonly string[], cold: boolean): TableLine => ({
    cells: [label.padEnd(labelWidth), ...cells.map((cell, index) => cell.padStart(widths[index] ?? 0))],
    cold,
  })
  const rowLine = (row: UsageRow): TableLine => {
    const cached = cachedOf(row.tokens)
    return line(row.label, columns.map(([, cell]) => cell(row)), cached !== undefined && cached < COLD)
  }
  const header = line('', columns.map(([title]) => title), false)
  return { header, rows: table.rows.map(rowLine), total: rowLine(table.total), width: header.cells.join(GUTTER).length }
}

// A DailyChart is 4 rows of cells, one column per day for the last 30 days,
// each bar exact to an eighth of a row; '·' is a day with no request.
export type DailyChart = { readonly peak: string; readonly rows: readonly (readonly string[])[]; readonly first: string; readonly last: string }

const CHART_ROWS = 4
const RISERS = ['', '▁', '▂', '▃', '▄', '▅', '▆', '▇', '█']

export function dailyChart(table: UsageTable, units: Units): DailyChart {
  const totals = table.days.map((day) => (day.rows.length === 0 ? undefined : day.rows.reduce((sum, row) => sum + totalOf(row, units), 0)))
  const peak = Math.max(0, ...totals.map((total) => total ?? 0))
  const eighths = totals.map((total) => (total === undefined ? undefined : peak === 0 ? 0 : Math.max(total > 0 ? 1 : 0, Math.round((total / peak) * CHART_ROWS * 8))))
  const rows = Array.from({ length: CHART_ROWS }, (_, fromTop) => {
    const floor = (CHART_ROWS - 1 - fromTop) * 8
    return eighths.map((height) => {
      if (height === undefined) return fromTop === CHART_ROWS - 1 ? '·' : ' '
      return RISERS[Math.min(8, Math.max(0, height - floor))] || ' '
    })
  })
  return { peak: amount(peak, units), rows, first: dayLabel(table.days[0]?.day ?? table.today), last: dayLabel(table.days.at(-1)?.day ?? table.today) }
}
