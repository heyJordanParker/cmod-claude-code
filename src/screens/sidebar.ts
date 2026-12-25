import { Dashboard, messageOf, type Mod, type Pane, type Surface, type View, type ViewInit } from '../../node_modules/@cmodjs/core/mod.js'
import { isObject } from '../../node_modules/@cmodjs/core/records.js'
import { filledButton } from '../../node_modules/@cmodjs/core/runtime/buttons.js'
import { engineOf } from '../../node_modules/@cmodjs/core/runtime/engine.js'
import { installView } from '../../node_modules/@cmodjs/core/runtime/installer.js'
import { Panel } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Button, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { SettingsView } from './settings.js'
import type { WidgetsState, WidgetsView } from './widgets.js'

export type SidebarState = { readonly session: { openTabs: readonly string[]; shownTab: string; hasCmodsTabs: boolean } }

export const dashboardTab = 'dashboard'

export const settingsTab = 'settings'

export const sidebarSession: SidebarState['session'] = { openTabs: [], shownTab: dashboardTab, hasCmodsTabs: false }

type Place = { readonly columns: number; readonly isFocused: boolean; readonly surface: Surface }

type Heard = { readonly onShow?: () => void; readonly onClose?: () => void }

type Tab<State extends object> = { readonly init: Extract<ViewInit<State>, { render: unknown }>; readonly panel: string } & Heard

export type SidebarView<State extends object> = {
  readonly pane: Pane
  add(view: ViewInit<State>, options?: Heard & { readonly panel?: string }): View
  toggle(): Promise<void>
  toggleSettings(): Promise<void>
  openSettings(name?: string): Promise<void>
  start(): Promise<void>
}

const tabHotkeys = 8

const barColor = 'userMessageBackground'

const shownColor = 'claude'

const focusedKeys = [
  ['↑↓', 'scroll'],
  ['tab', 'move'],
  ['esc', 'hide'],
] as const

const unfocusedKeys = [['click', 'focus']] as const

const panelColumns = 4

const bodyPadding = 2

const closeGlyph = ' × '

type Drawn = { readonly key: string; readonly label: string; readonly hotkey: string | undefined; readonly isShown: boolean; readonly onClose: (() => void) | undefined }

const textOf = ({ label, hotkey }: Drawn) => (hotkey === undefined ? label : `${hotkey}: ${label}`)

const columnsOf = (tab: Drawn) => [...textOf(tab)].length + 2 + (tab.onClose === undefined ? 0 : 1 + [...closeGlyph].length)

export const setupTab = (mod: string) => `setup:${mod}`

// The mods whose tabs this mod draws. Any other mod draws its own.
const drawnMods: ReadonlySet<string> = new Set(['cmod', 'cmod-claude-code', 'claude-roles', 'oneclaude', 'anyhost', 'rulebook'])

const tabOf = ({ mod, id }: { readonly mod: string; readonly id: string }) => (id === installView ? setupTab(mod) : id)

function cmodsTabs(answer: unknown): { readonly tabs: readonly string[]; readonly shown: string } {
  const listed = isObject(answer) && Array.isArray(answer['tabs']) ? (answer['tabs'] as unknown[]) : []
  const open = listed.filter(isObject).flatMap(({ mod, id }) => (typeof mod === 'string' && typeof id === 'string' && (drawnMods.has(mod) || id === installView) ? [{ mod, id }] : []))
  const shown = isObject(answer) ? answer['shown'] : undefined
  const found = open.find(({ mod, id }) => `${mod}/${id}` === shown)
  return { tabs: open.map(tabOf), shown: found !== undefined ? tabOf(found) : shown === settingsTab ? settingsTab : dashboardTab }
}

export function sidebar<State extends SidebarState & WidgetsState>(mod: Mod<State>, widgets: WidgetsView<State>, settingsOf: (isShown: () => boolean) => SettingsView): SidebarView<State> {
  const { session } = mod.state
  const tabs = new Map<string, Tab<State>>()

  // A tab whose mod is off, or has not started yet, stays kept and undrawn.
  const openTabs = () => session.openTabs.filter((key) => tabs.has(key))

  const shownTab = () => (session.shownTab === settingsTab || openTabs().includes(session.shownTab) ? session.shownTab : dashboardTab)

  // Reads what the tab shows, because nothing reads it while it is hidden.
  const readShown = () => {
    const shown = shownTab()
    if (shown === settingsTab) void settings.open()
    else tabs.get(shown)?.onShow?.()
  }

  const show = (key: string) => {
    session.shownTab = key
    readShown()
  }

  const closeTab = async (key: string) => {
    const open = openTabs()
    const index = open.indexOf(key)
    if (index === -1) return
    const wasShown = shownTab() === key
    const left = open.filter((each) => each !== key)
    session.openTabs = session.openTabs.filter((each) => each !== key)
    tabs.get(key)?.onClose?.()
    if (!wasShown) return
    const next = left[Math.min(index, left.length - 1)]
    show(next ?? dashboardTab)
    if (next === undefined) await pane.close()
  }

  const drawnTab = (tab: Drawn): JSX.Element => {
    const { key, label, hotkey, isShown, onClose } = tab
    const close = onClose === undefined ? [] : [Button({ plain: true, key: `close:${key}`, onPress: onClose, children: Text({ ...(isShown ? { color: shownColor, backgroundColor: 'inverseText' } : { color: barColor, backgroundColor: 'inactive' }), children: closeGlyph }) })]
    const name = isShown ? Text({ color: 'inverseText', bold: true, children: textOf(tab) }) : Button({ plain: true, dimColor: true, key: `tab:${key}`, ...(hotkey === undefined ? {} : { hotkey }), label, onPress: () => show(key) })
    return Box({ flexShrink: 0, paddingX: 1, columnGap: 1, ...(isShown ? { backgroundColor: shownColor } : {}), children: [name, ...close] })
  }

  const edge = (glyph: string, left: readonly Drawn[], right: Drawn, columns: number): JSX.Element => {
    const widths = left.map(columnsOf)
    const rightColumns = columnsOf(right)
    const before = (index: number) => widths.slice(0, index).reduce((sum, width) => sum + width, 0)
    if (before(widths.length) + rightColumns > columns) return Text({ color: barColor, children: glyph.repeat(columns) })
    const shown = left.findIndex(({ isShown }) => isShown)
    const start = shown === -1 ? columns - rightColumns : before(shown)
    const width = widths[shown] ?? rightColumns
    return Text({ children: [Text({ color: barColor, children: glyph.repeat(start) }), Text({ color: shownColor, children: glyph.repeat(width) }), Text({ color: barColor, children: glyph.repeat(columns - start - width) })] })
  }

  const arrangeWidgets = async () => {
    session.shownTab = settingsTab
    await settings.open('cmod')
    await pane.scrollTo({ key: 'section:widgets' }, { block: 'start' })
  }

  const drawDashboard = (columns: number, surface: Surface) => {
    const rows = widgets.rows(Dashboard, { columns: columns - panelColumns, surface })
    const empty = () =>
      Box({
        flexDirection: 'column',
        gap: 1,
        children: [
          Box({ flexDirection: 'column', children: [Text({ children: 'Nothing is on the Dashboard yet.' }), Text({ dimColor: true, wrap: 'wrap', children: 'Place the widgets your mods add here, in Settings.' })] }),
          filledButton({ key: 'arrange-widgets', variant: 'primary', label: 'Arrange widgets', onPress: () => void arrangeWidgets() }),
        ],
      })
    return Panel({ title: 'Widgets', children: rows.length === 0 ? empty() : Box({ flexDirection: 'column', children: rows }) })
  }

  const drawBody = (key: string, { columns, isFocused, surface }: Place): JSX.Element => {
    if (key === settingsTab) return settings.draw()
    const tab = tabs.get(key)
    if (tab === undefined) return drawDashboard(columns, surface)
    return Panel({ title: tab.panel, children: tab.init.render(mod, { params: undefined, columns: columns - panelColumns, isFocused, surface }) })
  }

  const pane: Pane = mod.panes.add({
    id: 'sidebar',
    title: 'Sidebar',
    closeOnEscape: true,
    render(_current, { bodyColumns, isFocused, placement, scroll, surface }) {
      const shown = shownTab()
      const left: readonly Drawn[] = [
        { key: dashboardTab, label: 'Dashboard', hotkey: '0', isShown: shown === dashboardTab, onClose: undefined },
        ...openTabs().map((key, index): Drawn => ({ key, label: tabs.get(key)?.init.title ?? key, hotkey: index < tabHotkeys ? `${index + 1}` : undefined, isShown: key === shown, onClose: () => void closeTab(key) })),
      ]
      const right: Drawn = { key: settingsTab, label: 'Settings', hotkey: '9', isShown: shown === settingsTab, onClose: undefined }
      const tabBar = Box({
        flexDirection: 'column',
        children: [
          edge('▄', left, right, bodyColumns),
          Box({ backgroundColor: barColor, justifyContent: 'space-between', children: [Box({ flexWrap: 'wrap', flexShrink: 1, minWidth: 0, children: left.map(drawnTab) }), drawnTab(right)] }),
          edge('▀', left, right, bodyColumns),
        ],
      })
      const keyBar = Box({
        backgroundColor: barColor,
        paddingX: 1,
        columnGap: 2,
        flexWrap: 'wrap',
        children: (isFocused ? focusedKeys : unfocusedKeys).map(([keys, does]) => Text({ wrap: 'truncate-end', children: [keys, Text({ dimColor: true, children: ` ${does}` })] })),
      })
      return Box({
        flexDirection: 'column',
        gap: 1,
        ...(placement === 'dock' ? { minHeight: scroll.bodyRows } : {}),
        children: [tabBar, Box({ flexDirection: 'column', flexGrow: 1, paddingX: 1, children: drawBody(shown, { columns: bodyColumns - bodyPadding, isFocused, surface }) }), keyBar],
      })
    },
  })

  const settings = settingsOf(() => pane.isShown && shownTab() === settingsTab)

  const openSettings = async (name?: string) => {
    session.shownTab = settingsTab
    const opened = settings.open(name)
    await pane.open({ focus: true })
    await opened
  }

  return {
    pane,
    add(init, { panel = mod.name, ...heard } = {}) {
      if (init.render === undefined) throw new Error(`The Sidebar draws no web app, so give the view ${init.id} a render.`)
      const { id } = init
      const tab: Tab<State> = { init, panel, ...heard }
      tabs.set(id, tab)
      const view: View = {
        id,
        get isOpen() {
          return openTabs().includes(id)
        },
        get isShown() {
          return pane.isShown && shownTab() === id
        },
        get isFocused() {
          return pane.isFocused && shownTab() === id
        },
        params: undefined,
        async open(options) {
          if (!session.openTabs.includes(id)) session.openTabs = [...session.openTabs, id]
          show(id)
          await pane.open(options?.focus === true ? { focus: true } : {})
        },
        toggle: (options) => (view.isOpen ? view.close() : view.open(options)),
        close: () => closeTab(id),
        scrollTo: (target, options) => pane.scrollTo(target, options),
        focus: (key) => pane.focus(key),
        remove() {
          if (tabs.get(id) === tab) tabs.delete(id)
        },
      }
      return view
    },
    async toggle() {
      if (!pane.isShown) readShown()
      await pane.toggle({ focus: true })
    },
    async toggleSettings() {
      if (pane.isShown && shownTab() === settingsTab) return pane.close()
      await openSettings()
    },
    openSettings,
    // cmod kept the open tabs of each session until this mod draws them, so
    // the first start of a session here takes them over.
    async start() {
      if (session.hasCmodsTabs) return
      try {
        const { tabs: open, shown } = cmodsTabs(await engineOf(mod).claude.cmod.call({ to: 'cmod', method: 'cmod:screens', input: null }))
        session.hasCmodsTabs = true
        if (session.openTabs.length > 0) return
        session.openTabs = open
        session.shownTab = shown
      } catch (error) {
        mod.log(`The Sidebar opens with no tabs, because cmod did not tell which this session had open: ${messageOf(error)}`, { level: 'warning' })
      }
    },
  }
}
