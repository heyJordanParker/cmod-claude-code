import type { Color } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { Account, Block, Blocks, Codex, Family, Problem, Status } from '../../types/index.js'

export const PROBLEMS: Readonly<Record<Problem, string>> = {
  'proxy-down': 'pool unreachable',
  'plugin-off': 'plugin off',
  unreadable: 'status unreadable',
}

export function warningOf(problem: Problem, status: Status): string {
  return `${PROBLEMS[problem]} since ${momentOf(status.now, new Date().toISOString())}`
}

// A rate limit's block is a throttle, or a spent week, which the account's row
// already shows. A login's block holds while the proxy renews the login, and
// the plugin's signed_out says whether the login on disk is rejected.
const RATE_LIMITS = ['quota', 'credential_quota']
const LOGINS = ['unauthorized', 'invalid_grant']

// heldOn is every block the proxy holds on the account at now. The blocks are
// read only when they may have changed, so one whose time is up is gone.
function heldOn(account: Account, blocks: Blocks, now: string): readonly Block[] {
  const held = account.auth_index === undefined ? [] : blocks[account.auth_index] ?? []
  return held.filter((block) => Date.parse(block.until) > Date.parse(now))
}

// blocksOf is the account's blocks that no rate limit or login explains.
export function blocksOf(account: Account, blocks: Blocks, now: string): readonly Block[] {
  return heldOn(account, blocks, now).filter((block) => !RATE_LIMITS.includes(block.reason) && !LOGINS.includes(block.reason))
}

// A Trouble is one thing in the pool that needs the person, with the key of
// the Accounts page row it opens at.
export type Trouble = { readonly text: string; readonly key: string }

export const ACCOUNTS = 'accounts'

export const rowKey = (account: Account): string => `account-${account.name}`

export function troublesOf(status: Status, blocks: Blocks): readonly Trouble[] {
  const refused = status.accounts.filter((account) => account.refused !== undefined)
  const signedOut = status.accounts.filter((account) => account.refused === undefined && account.signed_out)
  const signingOut = status.accounts.filter((account) => account.refused === undefined && !account.signed_out && account.signs_out_at !== undefined).sort((a, b) => Date.parse(a.signs_out_at!) - Date.parse(b.signs_out_at!))
  const blocked = status.accounts.filter((account) => account.refused === undefined && !account.signed_out && account.signs_out_at === undefined && blocksOf(account, blocks, status.now).length > 0)
  return [
    ...(refused.length > 0 ? [{ text: `${plural(refused.length, 'account')} refused`, key: rowKey(refused[0]!) }] : []),
    ...(signedOut.length > 0 ? [{ text: `${plural(signedOut.length, 'account')} signed out`, key: rowKey(signedOut[0]!) }] : []),
    ...(signingOut.length > 0 ? [{ text: `${plural(signingOut.length, 'account')} ${signingOut.length === 1 ? 'signs' : 'sign'} out in ${until(signingOut[0]!.signs_out_at, status.now)}`, key: rowKey(signingOut[0]!) }] : []),
    ...(blocked.length > 0 ? [{ text: `${plural(blocked.length, 'account')} blocked`, key: rowKey(blocked[0]!) }] : []),
    ...(status.pool.limit_reached ? [{ text: 'agent limit reached', key: ACCOUNTS }] : []),
  ]
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// clockOf is iso's local time of day, as 04:50:12.
export function clockOf(iso: string): string {
  const at = new Date(iso)
  return [at.getHours(), at.getMinutes(), at.getSeconds()].map((part) => String(part).padStart(2, '0')).join(':')
}

// momentOf is when iso falls: its local time, then its day when that is not
// the day of now, as 04:50 or Oct 21 04:50.
export function momentOf(iso: string, now: string): string {
  const at = new Date(iso)
  const time = clockOf(iso).slice(0, 5)
  return at.toDateString() === new Date(now).toDateString() ? time : `${MONTHS[at.getMonth()]} ${at.getDate()} ${time}`
}

export const FAMILIES: readonly Family[] = ['opus', 'sonnet', 'haiku', 'fable']

export function percent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`
}

export function pace(ahead: number): string {
  const points = Math.round(Math.abs(ahead) * 100)
  if (points === 0) return 'on pace'
  return `${points}% ${ahead < 0 ? 'under' : 'over'} pace`
}

export type PaceState = 'on' | 'under' | 'over' | 'far-over'

export function paceState(ahead: number): PaceState {
  if (ahead > 0.25) return 'far-over'
  if (ahead > 0.05) return 'over'
  if (ahead < -0.05) return 'under'
  return 'on'
}

export const NEARLY_EMPTY = 0.95

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export function evenOf(account: { readonly resets_at?: string }, now: string): number | undefined {
  if (account.resets_at === undefined) return undefined
  return clamp(1 - (Date.parse(account.resets_at) - Date.parse(now)) / WEEK_MS)
}

// until says how long until iso: days from 2 days on, days and hours under 2
// days, hours and minutes under a day, and minutes under an hour.
export function until(iso: string | undefined, now: string): string {
  if (iso === undefined) return 'unknown'
  const minutes = Math.round((Date.parse(iso) - Date.parse(now)) / 60_000)
  if (minutes <= 0) return 'now'
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return withRest(`${hours}h`, minutes % 60, 'm')
  if (hours < 48) return withRest('1d', hours % 24, 'h')
  return `${Math.round(minutes / (24 * 60))}d`
}

function withRest(head: string, rest: number, unit: string): string {
  return rest === 0 ? head : `${head} ${rest}${unit}`
}

export function ago(iso: string, now: string): string {
  const passed = until(now, iso)
  return passed === 'now' ? 'just now' : `${passed} ago`
}

// A calendar cell holds one color, or a glyph in its color on a background.
// A dim cell draws its color faint.
export type Cell = { readonly text: string; readonly color: Color; readonly background?: Color; readonly isDim?: boolean }

// BAR_WIDTH is a bar's columns, its rounded ends included.
export const BAR_WIDTH = 22

// The caps are Nerd Font's rounded ends, which round the bar's full height.
export const CAP_LEFT = ''
export const CAP_RIGHT = ''

// runsOf joins neighbouring cells of the same colors into one run.
export function runsOf(cells: readonly Cell[]): Cell[] {
  return cells.reduce<Cell[]>((runs, cell) => {
    const last = runs.at(-1)
    if (last !== undefined && last.color === cell.color && last.background === cell.background && last.isDim === cell.isDim) runs[runs.length - 1] = { ...last, text: last.text + cell.text }
    else runs.push(cell)
    return runs
  }, [])
}

// GLIDE is how far a bar moves toward its reading each frame, so a change
// eases in over about 0.4 s at 30 frames a second.
export const GLIDE = 0.18

export const FRAME_MS = 33

export type Shown = { readonly used: number; readonly pace: number }

// LINE is the bar under the prompt. The Accounts page's bars are POOL and one
// per account, so opening the page grows them from 0 and leaves LINE where it
// is.
export const LINE = 'line'
export const POOL = 'pool'

export const claudeKey = (account: Account): string => `claude:${account.name}`
export const codexKey = (account: Codex): string => `codex:${account.name}`

// paceOf is where an account's bar marks even pace. An empty account shows
// none, because pace means nothing once it is spent.
export function paceOf(account: Account | Codex, now: string): number {
  return account.empty ? account.used : evenOf(account, now) ?? account.used
}

// barsOf is what every bar should show for this status.
export function barsOf(status: Status): Readonly<Record<string, Shown>> {
  const pool = { used: status.pool.used, pace: status.pool.even }
  const bars: Record<string, Shown> = { [LINE]: pool, [POOL]: pool }
  for (const account of status.accounts) if (account.known) bars[claudeKey(account)] = { used: account.used, pace: paceOf(account, status.now) }
  for (const account of status.codex) if (account.known) bars[codexKey(account)] = { used: account.used, pace: paceOf(account, status.now) }
  return bars
}

// glide moves a shown bar one frame toward its reading, and lands on it once
// it is within 0.05%.
export function glide(shown: Shown, target: Shown): Shown {
  const step = (from: number, to: number): number => (Math.abs(to - from) < 0.0005 ? to : from + (to - from) * GLIDE)
  return { used: step(shown.used, target.used), pace: step(shown.pace, target.pace) }
}

function clamp(fraction: number): number {
  return Math.min(1, Math.max(0, fraction))
}

export function agentsOf(account: Account): number {
  return FAMILIES.reduce((sum, family) => sum + (account.agents[family] ?? 0), 0)
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

