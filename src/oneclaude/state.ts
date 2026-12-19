import type { Breakdown, Period, PoolView, Units, UsageTable } from '../../types/index.js'
import type { Line } from './pool-line.js'
import type { Shown } from './status.js'

export type UsageView = { readonly period: Period; readonly by: Breakdown; readonly units: Units }

export type PoolState = {
  readonly global: { poolView: PoolView | null }
  readonly memory: {
    poolView: PoolView | null
    line: Line | null
    isOpen: boolean
    shown: Readonly<Record<string, Shown>>
    usage: UsageView
    table: UsageTable | null
    isConfirming: boolean
    resetting: string | null
  }
}

export const poolGlobal: PoolState['global'] = { poolView: null }

export const poolMemory: PoolState['memory'] = {
  poolView: null,
  line: null,
  isOpen: false,
  shown: {},
  usage: { period: 'month', by: 'account', units: 'cost' },
  table: null,
  isConfirming: false,
  resetting: null,
}
