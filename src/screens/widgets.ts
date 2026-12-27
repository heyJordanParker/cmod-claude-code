import { AbovePrompt, BelowPrompt, Dashboard, fs, sessions, TurnEnd, Working, type Area, type Mod, type Surface, type Turn, type Widget, type WidgetContext, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { isObject, widgetsPath } from '../../node_modules/@cmodjs/core/records.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { onStateChange } from '../../node_modules/@cmodjs/core/runtime/state.js'
import { styledAt, viewportColumns } from '../../node_modules/@cmodjs/core/runtime/ui.js'
import { areas } from '../../node_modules/@cmodjs/core/ui/areas.js'
import { List, ListItem } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Button, drawWith, elementData, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { ElementTable, RenderElement } from '../../node_modules/@cmodjs/core/ui/types.js'
import type { AddHook } from '../../claude-code/src/register.js'
import { readJson, storeOf } from '../store.js'
import { copyPath } from './log.js'

type Row = { readonly left: readonly string[]; readonly right: readonly string[] }

export type Places = { readonly areas: Readonly<Record<Area, readonly Row[]>>; readonly hidden: readonly string[] }

type Move = 'up' | 'down' | 'left' | 'right'

type Listed = { readonly key: string; readonly title: string; readonly areas: readonly Area[] }

type At = { readonly columns: number; readonly surface: Surface }

export type WidgetsState = { readonly session: { selectedWidget: string | null }; readonly memory: { widgetPlaces: Places } }

export type WidgetsView<State extends object> = {
  add(widget: WidgetInit<State>): Widget
  rows(area: Area, at: At, turn?: Turn): JSX.Element[]
  drawPlaces(): JSX.Element
  start(): Promise<void>
}

const noPlaces: Places = { areas: { [AbovePrompt]: [], [BelowPrompt]: [], [Working]: [], [TurnEnd]: [], [Dashboard]: [] }, hidden: [] }

export const widgetsSession: WidgetsState['session'] = { selectedWidget: null }

export const widgetsMemory: WidgetsState['memory'] = { widgetPlaces: noPlaces }

const claudeHint = 'claude/hint'

const claudeModes = 'claude/modes'

const claudesOwn: readonly Listed[] = [
  { key: claudeHint, title: "Claude Code's hint", areas: [BelowPrompt] },
  { key: claudeModes, title: "Claude Code's mode labels", areas: [BelowPrompt] },
]

const areaTitles: Readonly<Record<Area, string>> = {
  [AbovePrompt]: 'Above the prompt',
  [BelowPrompt]: 'Below the prompt',
  [Working]: 'While Claude works',
  [TurnEnd]: 'When a turn ends',
  [Dashboard]: 'On the Dashboard, in the Sidebar',
}

const moves: readonly { readonly move: Move; readonly hotkey: string; readonly label: string }[] = [
  { move: 'left', hotkey: 'h', label: '← left' },
  { move: 'down', hotkey: 'j', label: '↓ down' },
  { move: 'up', hotkey: 'k', label: '↑ up' },
  { move: 'right', hotkey: 'l', label: '→ right' },
]

const promptIndent = 4

const transcriptIndent = 2

const sizes = { fit: { flexShrink: 0 }, fill: { flexGrow: 1, flexShrink: 1, minWidth: 0 } } as const

const between = ''

const holds = (row: Row, key: string) => row.left.includes(key) || row.right.includes(key)

const isFilled = (row: Row) => row.left.length + row.right.length > 0

function placesOf(value: unknown, isOwn: (key: string) => boolean): Places {
  const keys = (list: unknown) => (Array.isArray(list) ? list.filter((key): key is string => typeof key === 'string' && isOwn(key)) : [])
  const rows = (list: unknown): Row[] => (Array.isArray(list) ? list.filter(isObject).map((row) => ({ left: keys(row['left']), right: keys(row['right']) })).filter(isFilled) : [])
  const stored = isObject(value) && isObject(value['areas']) ? value['areas'] : {}
  return { areas: Object.fromEntries(areas.map((area) => [area, rows(stored[area])])) as unknown as Places['areas'], hidden: isObject(value) ? keys(value['hidden']) : [] }
}

const areaOf = (places: Places, key: string) => areas.find((area) => places.areas[area].some((row) => holds(row, key)))

const toggled = (places: Places, key: string): Places => ({ ...places, hidden: places.hidden.includes(key) ? places.hidden.filter((each) => each !== key) : [...places.hidden, key] })

function moved(places: Places, widget: Listed, move: Move): Places {
  const { key } = widget
  const area = areaOf(places, key)
  if (area === undefined) return places
  const rows = places.areas[area]
  const at = rows.findIndex((row) => holds(row, key))
  const row = rows[at] as Row
  const side = row.left.includes(key) ? 'left' : 'right'
  const withRows = (changed: Partial<Record<Area, readonly Row[]>>): Places => ({ ...places, areas: { ...places.areas, ...Object.fromEntries(Object.entries(changed).map(([name, list]) => [name, list.filter(isFilled)])) } })
  if (move === 'left' || move === 'right') {
    const line = [...row.left, between, ...row.right]
    const from = line.indexOf(key)
    const to = move === 'left' ? from - 1 : from + 1
    if (to < 0 || to >= line.length) return places
    ;[line[from], line[to]] = [line[to] as string, key]
    const split = line.indexOf(between)
    return withRows({ [area]: rows.with(at, { left: line.slice(0, split), right: line.slice(split + 1) }) })
  }
  const without = rows.with(at, { left: row.left.filter((each) => each !== key), right: row.right.filter((each) => each !== key) })
  const added = (target: Row = { left: [], right: [] }): Row => ({ ...target, [side]: [...target[side], key] })
  const target = at + (move === 'up' ? -1 : 1)
  if (target >= 0 && target < rows.length) return withRows({ [area]: without.with(target, added(without[target])) })
  if (move === 'down' && row.left.length + row.right.length > 1) return withRows({ [area]: [...without, added()] })
  const next = (move === 'up' ? areas.slice(0, areas.indexOf(area)).reverse() : areas.slice(areas.indexOf(area) + 1)).find((each) => widget.areas.includes(each))
  if (next === undefined) return places
  const landing = places.areas[next]
  return withRows({ [area]: without, [next]: move === 'up' ? [...landing.slice(0, -1), added(landing.at(-1))] : [added(landing[0]), ...landing.slice(1)] })
}

type Band = 'AbovePrompt' | 'PromptHint' | 'SessionMode' | 'Spinner' | 'TurnDuration'

// Claude Code takes each value it follows only as a constant of its own.
const abovePrompt = { plugin: 'cmod-claude-code', key: 'AbovePrompt' } as const

const promptHint = { plugin: 'cmod-claude-code', key: 'PromptHint' } as const

const sessionMode = { plugin: 'cmod-claude-code', key: 'SessionMode' } as const

const spinner = { plugin: 'cmod-claude-code', key: 'Spinner' } as const

const turnDuration = { plugin: 'cmod-claude-code', key: 'TurnDuration' } as const

type Render = Parameters<typeof styledAt>[0]

let drawBand: ((e: Render, next: (e: Render) => Promise<RenderElement>) => Promise<RenderElement>) | undefined

let redrawBand: ((band: Band) => Promise<void>) | undefined

// Claude Code draws a row again when a value its drawing read changes, so a
// widget that changes draws its own row again and no other part of the screen.
export function followBands(addHook: AddHook): void {
  addHook('ui.render', { component: ['AbovePrompt', 'PromptHint', 'SessionMode', 'Spinner', 'TurnDuration'] }, async ($, e, next) => {
    if (drawBand === undefined) return next(e)
    redrawBand ??= async (band) => {
      if (band === 'AbovePrompt') await $.state.set(abovePrompt, (await $.state.get(abovePrompt)).version + 1)
      if (band === 'PromptHint') await $.state.set(promptHint, (await $.state.get(promptHint)).version + 1)
      if (band === 'SessionMode') await $.state.set(sessionMode, (await $.state.get(sessionMode)).version + 1)
      if (band === 'Spinner') await $.state.set(spinner, (await $.state.get(spinner)).version + 1)
      if (band === 'TurnDuration') await $.state.set(turnDuration, (await $.state.get(turnDuration)).version + 1)
    }
    if (e.component === 'AbovePrompt') await $.state.get(abovePrompt)
    if (e.component === 'PromptHint') await $.state.get(promptHint)
    if (e.component === 'SessionMode') await $.state.get(sessionMode)
    if (e.component === 'Spinner') await $.state.get(spinner)
    if (e.component === 'TurnDuration') await $.state.get(turnDuration)
    return (await drawBand(e as never, next as never)) as never
  })
}

export function widgets<State extends WidgetsState>(mod: Mod<State>): WidgetsView<State> {
  const { claude, markdownIn, report } = engineOf(mod)
  const { memory, session } = mod.state
  const added = new Map<string, WidgetInit<State>>()
  const failed = new Set<string>()
  const path = copyPath(mod, 'widgets')
  const own = `${mod.name}/`
  const isOwn = (key: string) => key.startsWith(own) || claudesOwn.some((each) => each.key === key)

  const listed = (): readonly Listed[] => [...claudesOwn, ...[...added].map(([key, { title, areas: allowed }]) => ({ key, title, areas: allowed }))]

  // A widget nobody has placed stands in the first row of its first area. That
  // is worked out at each drawing, so only a move of the person is written.
  const placed = (): Places =>
    [...added].reduce((places, [key, { areas: [area], place }]) => {
      if (areaOf(places, key) !== undefined) return places
      const [first = { left: [], right: [] }, ...rest] = places.areas[area]
      const side = place?.side ?? 'left'
      return { ...places, areas: { ...places.areas, [area]: [{ ...first, [side]: [...first[side], key] }, ...rest] } }
    }, memory.widgetPlaces)

  const read = async () => placesOf((await readJson(path)) ?? (await readJson(widgetsPath(await storeOf(mod)))), isOwn)

  const load = async () => {
    const places = await read()
    if (JSON.stringify(places) !== JSON.stringify(memory.widgetPlaces)) memory.widgetPlaces = places
  }

  let saving: Promise<void> = Promise.resolve()
  const change = (edit: (places: Places) => Places) =>
    (saving = saving
      .then(async () => {
        await load()
        const before = placed()
        const after = edit(before)
        if (after === before) return
        await fs.write(path, `${JSON.stringify(after, null, 2)}\n`)
        memory.widgetPlaces = after
      })
      .catch((error: unknown) => report({ id: 'widgets:places', message: 'Could not save where you placed the widget', error })))

  const drawWidget = (key: string, area: Area, { columns, surface }: At, turn: Turn | undefined): JSX.Element[] => {
    const widget = added.get(key)
    if (widget === undefined || !widget.areas.includes(area)) return []
    try {
      const drawn = widget.render(mod, { area, columns, surface, ...(turn === undefined ? {} : { turn }) } as WidgetContext)
      failed.delete(key)
      return drawn === undefined || drawn === null ? [] : [Box({ ...sizes[widget.place?.size ?? 'fit'], children: drawn })]
    } catch (error) {
      if (!failed.has(key)) report({ id: `widget:${widget.id}`, message: `The ${widget.title} widget could not draw`, error })
      failed.add(key)
      return []
    }
  }

  const rows = (area: Area, at: At, turn?: Turn, isBesideMode = false): JSX.Element[] => {
    const places = placed()
    return places.areas[area].flatMap((row) => {
      const [left, right] = [row.left, row.right].map((side) => {
        const keys = side.filter((key) => !places.hidden.includes(key))
        const children = keys.flatMap((key) => drawWidget(key, area, at, turn))
        return { children, isFilling: keys.some((key) => added.get(key)?.place?.size === 'fill') }
      }) as [{ children: JSX.Element[]; isFilling: boolean }, { children: JSX.Element[]; isFilling: boolean }]
      if (left.children.length + right.children.length === 0) return []
      const group = ({ children, isFilling }: typeof left) => Box({ flexShrink: isFilling ? 1 : 0, minWidth: 0, columnGap: 2, children })
      return [Box({ ...(isBesideMode ? {} : { justifyContent: 'space-between' as const, width: at.columns }), columnGap: 2, children: [group(left), group(right)] })]
    })
  }

  // What each band drew last, so a change of state asks for a redraw only when
  // a drawing differs.
  const drawn = new Map<Band, { read(): string; last: string }>()
  const keepDrawn = (band: Band, read: () => string) => void drawn.set(band, { read, last: read() })
  const signature = (area: Area, at: At, turn?: Turn) => () => JSON.stringify([elementData(Box({ children: rows(area, at, turn) }), () => 0), memory.widgetPlaces.hidden])

  let isChecking = false
  const check = () => {
    isChecking = false
    for (const [band, shown] of drawn) {
      const now = shown.read()
      if (now === shown.last) continue
      shown.last = now
      void (redrawBand?.(band) ?? Promise.reject(new Error('Claude Code has drawn no row yet'))).catch(() => claude.ui.invalidate('ui.render'))
    }
  }
  onStateChange(mod.state, () => {
    if (isChecking || drawn.size === 0) return
    isChecking = true
    claude.clock.after(0, check)
  })

  // A turn is told once it ends, and Claude Code then draws the row that closes
  // it, so the next new row belongs to the turn that ended last.
  const turns = new Map<string, Turn>()
  let ended: Turn | undefined
  sessions.current.onTurnStart(() => void (ended = undefined))
  sessions.current.onTurnEnd((turn) => void (ended = turn))
  const turnOf = (row: string) => {
    if (ended !== undefined && !turns.has(row)) {
      turns.set(row, ended)
      ended = undefined
    }
    return turns.get(row)
  }

  drawBand = async (e, next) => {
    if (e.component === 'AbovePrompt' && e.props.hasSurvey) return next(e)
    const isHidden = (key: string) => memory.widgetPlaces.hidden.includes(key)
    const table = claude.ui.resolve(e) as ElementTable
    const column = (children: readonly RenderElement[]) => drawWith(table, () => Box({ flexDirection: 'column', children }))
    const under = async (band: Band, area: Area, at: At, turn?: Turn) => {
      keepDrawn(band, signature(area, at, turn))
      const above = await next(e)
      const below = rows(area, at, turn)
      return below.length === 0 ? above : column([above, drawWith(table, () => Box({ flexDirection: 'column', children: below }), markdownIn(table, at))])
    }
    const inTranscript = styledAt(e, viewportColumns(e) - transcriptIndent)
    if (e.component === 'AbovePrompt') return under('AbovePrompt', AbovePrompt, styledAt(e, e.props.bodyColumns))
    if (e.component === 'Spinner') return under('Spinner', Working, inTranscript)
    if (e.component === 'SessionMode') {
      keepDrawn('SessionMode', () => String(isHidden(claudeModes)))
      return isHidden(claudeModes) ? column([]) : next(e)
    }
    if (e.component === 'PromptHint') {
      const at = styledAt(e, viewportColumns(e) - promptIndent)
      if (!isHidden(claudeHint)) return under('PromptHint', BelowPrompt, at)
      keepDrawn('PromptHint', signature(BelowPrompt, at))
      return drawWith(table, () => Box({ flexDirection: 'column', children: rows(BelowPrompt, at, undefined, true) }), markdownIn(table, at))
    }
    if (e.component !== 'TurnDuration') return next(e)
    const turn = turnOf(e.requestId)
    return turn === undefined ? next(e) : under('TurnDuration', TurnEnd, inTranscript, turn)
  }

  const select = (key: string) => void (session.selectedWidget = key)

  const drawPlaces = (): JSX.Element => {
    const places = placed()
    const known = listed()
    const selected = known.find(({ key }) => key === session.selectedWidget)
    const item = (key: string) => {
      const isHidden = places.hidden.includes(key)
      const notes = [claudesOwn.some((each) => each.key === key) ? undefined : mod.name, isHidden ? 'hidden' : undefined].filter((note) => note !== undefined)
      return ListItem({ key: `widget:${key}`, label: known.find((each) => each.key === key)?.title ?? key, ...(notes.length === 0 ? {} : { description: notes.join(' · ') }), ...(isHidden ? { tone: 'off' as const } : {}), isSelected: selected?.key === key, onPress: () => select(key) })
    }
    const groups = areas.map((area) => {
      const keys = [...(area === BelowPrompt ? claudesOwn.map(({ key }) => key) : []), ...places.areas[area].flatMap((row) => [...row.left, ...row.right]).filter((key) => added.has(key))]
      return Box({ key: `area:${area}`, flexDirection: 'column', children: [Text({ dimColor: true, children: areaTitles[area] }), keys.length === 0 ? Text({ dimColor: true, children: 'No widgets' }) : List({ label: areaTitles[area], children: keys.map(item) })] })
    })
    if (selected === undefined) return Box({ flexDirection: 'column', gap: 1, children: [...groups, Text({ dimColor: true, children: 'Pick a widget to move it, hide it, or show it.' })] })
    const arrows = areaOf(places, selected.key) === undefined ? [] : moves.map(({ move, hotkey, label }) => Button({ plain: true, key: `move:${move}`, hotkey, label, onPress: () => change((now) => moved(now, selected, move)) }))
    const hide = Button({ plain: true, key: 'hide', hotkey: 'x', label: places.hidden.includes(selected.key) ? 'Show' : 'Hide', onPress: () => change((now) => toggled(now, selected.key)) })
    return Box({ flexDirection: 'column', gap: 1, children: [...groups, Box({ columnGap: 2, flexWrap: 'wrap', children: [...arrows, hide] })] })
  }

  return {
    add(widget) {
      const key = `${own}${widget.id}`
      added.set(key, widget)
      return { id: widget.id, remove: () => void added.delete(key) }
    },
    rows,
    drawPlaces,
    async start() {
      fs.onChange({ path }, () => load())
      await load().catch((error: unknown) => report({ id: 'widgets:places', message: 'Could not read where you placed the widgets', error }))
    },
  }
}
