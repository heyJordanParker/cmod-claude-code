import type { Mod, View, ViewInit, Widget, WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { machines, type MachinesState, type MachinesView } from '../anyhost/machines.js'
import { results, type ResultsState, type ResultsView } from '../rulebook/results.js'
import { history, type HistoryState } from './history.js'
import { settings, type SettingsState } from './settings.js'
import { setupTab, sidebar, type SidebarState, type SidebarView } from './sidebar.js'
import { steps, type StepsState } from './steps.js'
import { widgets, type WidgetsState } from './widgets.js'

// Where a section of this mod puts its widget and its view: cmod's own screens,
// or the ones this mod draws.
export type Screen<State extends object> = { readonly widgets: { add(widget: WidgetInit<State>): Widget }; readonly views: { add(view: ViewInit<State>): View } }

export type ScreensState = HistoryState & MachinesState & ResultsState & SettingsState & SidebarState & StepsState & WidgetsState

export type Screens<State extends object> = Screen<State> &
  Pick<SidebarView<State>, 'toggle' | 'toggleSettings' | 'openSettings'> & {
    readonly history: View
    readonly machines: View
    readonly results: View
    readonly sections: { readonly machines: MachinesView['section']; readonly results: ResultsView['section'] }
    start(): Promise<void>
  }

export function screens<State extends ScreensState>(mod: Mod<State>): Screens<State> {
  const placed = widgets(mod)
  const shown = sidebar(mod, placed, (isShown) => settings(mod, isShown, placed.drawPlaces))

  const historyView = history(mod, () => historyTab.isShown)
  const historyTab = shown.add({ id: 'history', title: historyView.title, render: () => historyView.draw() }, { panel: historyView.title, onShow: historyView.refresh })

  const machinesView = machines(mod, () => machinesTab.isShown)
  const machinesTab = shown.add({ id: 'machines', title: machinesView.title, render: () => machinesView.draw() }, { panel: 'anyhost', onShow: machinesView.open })

  const resultsView = results(mod)
  const resultsTab = shown.add({ id: 'results', title: resultsView.title, render: () => resultsView.draw() }, { panel: 'rulebook' })

  const setups = new Map<string, View>()
  const setup = steps(mod, {
    opened(name) {
      const view = shown.add({ id: setupTab(name), title: setup.titleOf(name), render: (_current, place) => setup.draw(name, place) }, { panel: name, onClose: () => void setup.close(name) })
      setups.set(name, view)
      void view.open({ focus: true })
    },
    closed(name) {
      const view = setups.get(name)
      setups.delete(name)
      void view?.close().then(() => view.remove())
    },
    settings: (name) => void shown.openSettings(name),
  })

  return {
    widgets: { add: placed.add },
    views: { add: (view) => shown.add(view) },
    toggle: shown.toggle,
    toggleSettings: shown.toggleSettings,
    openSettings: shown.openSettings,
    history: historyTab,
    machines: machinesTab,
    results: resultsTab,
    sections: { machines: machinesView.section, results: resultsView.section },
    async start() {
      await Promise.all([placed.start(), shown.start()])
      await setup.start()
    },
  }
}
