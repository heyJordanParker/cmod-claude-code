import { BelowPrompt, commands, Dashboard, sessions, type Mod, type Timer } from '../../node_modules/@cmodjs/core/mod.js'
import type { Reading } from '../../types/index.js'
import { reader, type Section } from '../follow.js'
import { accountsView, showUsage } from './accounts.js'
import { lineOf, PoolLine } from './pool-line.js'
import type { PoolState } from './state.js'
import { barsOf, FRAME_MS, glide, LINE, type Shown } from './status.js'

const MINUTE_MS = 60_000

// oneclaude tells a change every few seconds while agents work, and each one
// read costs every session a request and a drawing. A closed line reads one
// at most this often. An open Accounts reads each.
const LINE_READ_MS = 30_000

export function poolSection<State extends PoolState>(mod: Mod<State>): Section<'oneclaude/Pool'> {
  let isWorking = false
  let turnStarted: () => void = () => undefined
  sessions.current.onTurnStart(() => {
    isWorking = true
    turnStarted()
  })
  sessions.current.onTurnEnd(() => void (isWorking = false))
  let actions: { readonly toggle: () => Promise<void>; readonly showTrouble: (key: string) => Promise<void> } | undefined
  mod.widgets.add({
    id: 'pool',
    title: 'Pool usage',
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
    const frame = (): void => {
      const reading = mod.state.memory.poolView?.reading ?? null
      if (reading === null) return settle()
      const shown: Record<string, Shown> = {}
      let isMoving = false
      for (const [key, target] of Object.entries(barsOf(reading.status))) {
        const next = glide(mod.state.memory.shown[key] ?? target, target)
        shown[key] = next
        isMoving ||= next.used !== target.used || next.pace !== target.pace
      }
      if (JSON.stringify(shown) !== JSON.stringify(mod.state.memory.shown)) mod.state.memory.shown = shown
      showLine()
      if (!isMoving) settle()
    }
    const animate = (): void => {
      frames ??= mod.every(FRAME_MS, frame)
    }
    const view = mod.views.add(accountsView(pool))
    const read = async (): Promise<void> => {
      const read = await pool.status()
      if (JSON.stringify(read.reading?.status) !== JSON.stringify(mod.state.memory.poolView?.reading?.status)) received = Date.now()
      mod.state.memory.poolView = read
      const saved = mod.state.global.poolView
      const change = read.reading?.status.change
      if (saved === null || change === undefined || saved.reading?.status.change !== change || saved.problem !== read.problem) mod.state.global.poolView = read
      if (isWorking || view.isOpen) animate()
      else if (read.reading !== null) mod.state.memory.shown = { ...mod.state.memory.shown, ...barsOf(read.reading.status) }
      showLine()
      if (mod.state.memory.isOpen !== view.isOpen) mod.state.memory.isOpen = view.isOpen
      if (view.isOpen) await showUsage(mod, pool)
    }
    const status = reader(mod, "oneclaude's pool status", read)
    const toggle = async (): Promise<void> => {
      if (!view.isOpen) {
        mod.state.memory.isConfirming = false
        void showUsage(mod, pool)
        mod.state.memory.shown = Object.fromEntries(Object.entries(mod.state.memory.shown).map(([key, shown]) => [key, key === LINE ? shown : { used: 0, pace: 0 }]))
        animate()
      }
      await view.toggle({ focus: true })
      if (view.isOpen) refresh()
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
    let readAt = Date.now()
    let due: Timer | undefined
    let isBehind = false
    const refresh = (): void => {
      due?.stop()
      due = undefined
      isBehind = false
      readAt = Date.now()
      status.refresh()
    }
    // Each drawing draws the whole conversation again, so a session between turns takes a change with the line's own minute, as Chrome runs a hidden tab's timers once a minute.
    const changed = (): void => {
      if (!isWorking && !view.isOpen) return void (isBehind = true)
      const wait = view.isOpen ? 0 : readAt + LINE_READ_MS - Date.now()
      if (wait <= 0) refresh()
      else due ??= mod.after(wait, refresh)
    }
    const listening = pool.onChange(changed)
    const command = commands.onRun({ name: 'accounts' }, () => void toggle())
    const minute = mod.every(MINUTE_MS, () => (isBehind ? refresh() : showLine()))
    turnStarted = () => void (isBehind && refresh())
    status.refresh()
    return () => {
      status.stop()
      due?.stop()
      settle()
      minute.stop()
      turnStarted = () => undefined
      command.remove()
      listening.remove()
      view.remove()
      actions = undefined
      mod.state.memory.poolView = null
      mod.state.memory.line = null
    }
  }
}
