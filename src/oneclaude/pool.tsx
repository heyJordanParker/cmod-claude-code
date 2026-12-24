import { BelowPrompt, Dashboard, sessions, type Mod, type Timer } from '../../node_modules/@cmodjs/core/mod.js'
import { slashCommand } from '../../node_modules/@cmodjs/core/jobs/slash-command.js'
import type { Reading } from '../../types/index.js'
import { reader, type Section } from '../follow.js'
import { accountsView, showUsage } from './accounts.js'
import { lineOf, PoolLine } from './pool-line.js'
import type { PoolState } from './state.js'
import { barsOf, FRAME_MS, glide, LINE, type Shown } from './status.js'

// oneclaude tells a change every few seconds while agents work, and each one
// read costs every session a request and a drawing. A closed line reads at
// most this often. An open Accounts reads each change.
const ACTIVE_READ_MS = 30_000
const REST_READ_MS = 60_000

export function poolSection<State extends PoolState>(mod: Mod<State>): Section<'oneclaude/Pool'> {
  let actions: { readonly toggle: () => Promise<void>; readonly showTrouble: (key: string) => Promise<void> } | undefined
  mod.widgets.add({
    id: 'pool',
    title: 'Combined usage',
    areas: [BelowPrompt, Dashboard],
    render: (current) => {
      const { line } = current.state.memory
      if (line === null || actions === undefined) return undefined
      const { toggle, showTrouble } = actions
      return <PoolLine line={line} isOpen={current.state.memory.isOpen} onToggle={() => void toggle()} onTrouble={(key) => void showTrouble(key)} />
    },
  })
  return (pool) => {
    let received = Date.now()
    const nowOf = (reading: Reading | null): string | undefined => (reading === null ? undefined : new Date(Date.parse(reading.status.now) + Date.now() - received).toISOString())
    const showLine = (): void => {
      const reading = mod.state.memory.poolView?.reading ?? null
      const line = lineOf(reading, mod.state.memory.poolView?.problem ?? null, mod.state.memory.shown[LINE], nowOf(reading))
      if (JSON.stringify(line) !== JSON.stringify(mod.state.memory.line)) mod.state.memory.line = line
    }
    let frames: Timer | undefined
    const settle = (): void => {
      frames?.stop()
      frames = undefined
    }
    // A session at rest draws once a minute, so a bar there takes its new
    // length at once.
    const isGliding = (): boolean => view.isOpen || sessions.current.isActive
    const frame = (): void => {
      const reading = mod.state.memory.poolView?.reading ?? null
      if (reading === null) {
        settle()
        return showLine()
      }
      const shown: Record<string, Shown> = {}
      let isMoving = false
      for (const [key, target] of Object.entries(barsOf(reading.status))) {
        const next = isGliding() ? glide(mod.state.memory.shown[key] ?? target, target) : target
        shown[key] = next
        isMoving ||= next.used !== target.used || next.pace !== target.pace
      }
      if (JSON.stringify(shown) !== JSON.stringify(mod.state.memory.shown)) mod.state.memory.shown = shown
      showLine()
      if (!isMoving) settle()
      else frames ??= mod.every(FRAME_MS, frame)
    }
    const view = mod.views.add(accountsView(pool))
    const read = async (): Promise<void> => {
      const read = await pool.status()
      if (JSON.stringify(read.reading?.status) !== JSON.stringify(mod.state.memory.poolView?.reading?.status)) received = Date.now()
      mod.state.memory.poolView = read
      const saved = mod.state.global.poolView
      const change = read.reading?.status.change
      if (saved === null || change === undefined || saved.reading?.status.change !== change || saved.problem !== read.problem) mod.state.global.poolView = read
      frame()
      if (mod.state.memory.isOpen !== view.isOpen) mod.state.memory.isOpen = view.isOpen
      if (view.isOpen) await showUsage(mod, pool)
    }
    const status = reader(mod, "oneclaude's status", read)
    const toggle = async (): Promise<void> => {
      if (!view.isOpen) {
        mod.state.memory.isConfirming = false
        void showUsage(mod, pool)
        mod.state.memory.shown = Object.fromEntries(Object.entries(mod.state.memory.shown).map(([key, shown]) => [key, key === LINE ? shown : { used: 0, pace: 0 }]))
        frames ??= mod.every(FRAME_MS, frame)
      }
      await view.toggle({ focus: true })
      if (view.isOpen) void refresh()
      if (mod.state.memory.isOpen !== view.isOpen) mod.state.memory.isOpen = view.isOpen
    }
    const showTrouble = async (key: string): Promise<void> => {
      if (!view.isOpen) await toggle()
      await view.scrollTo({ key }, { block: 'start' })
    }
    actions = { toggle, showTrouble }
    mod.state.memory.poolView ??= mod.state.global.poolView
    if (mod.state.memory.poolView === null) mod.state.memory.line = { kind: 'waiting', problem: null }
    else showLine()
    let isStale = false
    const refresh = (): Promise<void> => {
      isStale = false
      return status.refresh()
    }
    // The library redraws a session at rest once this read has settled.
    const tick = (): void | Promise<void> => (isStale ? refresh() : showLine())
    // This one never starts again, so it is due within a minute when the session
    // comes to rest, and the library runs it at that moment.
    const minutes = mod.every(REST_READ_MS, () => (sessions.current.isActive ? undefined : tick()))
    let ticks: Timer | undefined
    const pace = (isActive: boolean): void => {
      ticks?.stop()
      ticks = isActive ? mod.every(ACTIVE_READ_MS, tick) : undefined
    }
    const changed = (): void => {
      isStale = true
      if (view.isOpen) void refresh()
    }
    const pacing = sessions.current.onActiveChange((isActive) => {
      pace(isActive)
      if (isActive) void tick()
    })
    const listening = pool.onChange(changed)
    const command = mod.use(
      slashCommand({
        name: 'accounts',
        description: 'Show every Claude account: combined usage, pace, agents and the log',
        reply: () => void toggle(),
      }),
    )
    pace(sessions.current.isActive)
    void status.refresh()
    return () => {
      status.stop()
      minutes.stop()
      ticks?.stop()
      pacing.remove()
      settle()
      command.remove()
      listening.remove()
      view.remove()
      actions = undefined
      mod.state.memory.poolView = null
      mod.state.memory.line = null
    }
  }
}
