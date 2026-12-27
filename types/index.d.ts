export type Recall = { readonly scope: 'global' | 'user' | 'project' | 'local'; readonly isBranched: boolean }

export type Family = 'opus' | 'sonnet' | 'haiku' | 'fable'

export type Pool = {
  readonly used: number
  readonly even: number
  readonly pace?: number
  readonly next_refill?: string
  readonly refill_gain: number
  readonly agents: number
  readonly accounts: number
  readonly known: number
  readonly limit_reached: boolean
}

export type Account = {
  readonly name: string
  readonly auth_index?: string
  readonly plan?: string
  readonly known: boolean
  readonly used: number
  readonly resets_at?: string
  readonly observed_at?: string
  readonly projected: boolean
  readonly empty: boolean
  readonly signed_out: boolean
  readonly signs_out_at?: string
  readonly refused?: string
  readonly throttled_at?: string
  readonly reset?: Reset
  readonly agents: Readonly<Partial<Record<Family, number>>>
  readonly limits: Readonly<Partial<Record<Family, number>>>
}

// A Reset is a limit reset Anthropic offers an account that refills its week:
// its label, how many are left, and when they expire.
export type Reset = { readonly label: string; readonly left: number; readonly expires: string }

// A LogEntry is one event that changed where requests go, worded by the
// plugin.
export type LogEntry = {
  readonly at: string
  readonly level: 'WARN' | 'INFO'
  readonly text: string
}

// A Codex account the proxy holds. oneclaude routes none of its requests and
// shows only its weekly usage.
export type Codex = {
  readonly name: string
  readonly known: boolean
  readonly used: number
  readonly resets_at?: string
  readonly projected: boolean
  readonly empty: boolean
}

// change counts the changes to the status, and blocks_change the events that
// may have changed the proxy's blocks. answers_within_ms is when the answer
// to status.json?after=<change> comes at the latest. reads_blocks marks the
// one answer per machine whose session reads the blocks of its blocks change.
// The plugin of oneclaude 0.9.3 and earlier sends none of them, and answers
// at once.
export type Status = {
  readonly version: string
  readonly now: string
  readonly change?: number
  readonly blocks_change?: number
  readonly answers_within_ms?: number
  readonly reads_blocks?: boolean
  readonly pool: Pool
  readonly accounts: readonly Account[]
  readonly codex: readonly Codex[]
  readonly log: readonly LogEntry[]
}

// A Block is a cooldown the proxy holds on an account, for one model or for
// all of them, until it ends. Blocks maps each account's auth_index to its
// blocks.
export type Block = { readonly model?: string; readonly until: string; readonly reason: string }

export type Blocks = Readonly<Record<string, readonly Block[]>>

export type Problem = 'proxy-down' | 'plugin-off' | 'unreadable'

export type Reading = { readonly status: Status; readonly blocks: Blocks }

export type Period = 'quarter' | 'month' | 'week' | 'yesterday' | 'today'
export type Breakdown = 'account' | 'model' | 'agent' | 'project' | 'worktree' | 'time'
export type Units = 'cost' | 'tokens'

// Tokens and Cost are counted by kind. A cost is in dollars at API list
// prices, a cache write at the rate of the cache Claude Code writes it to.
export type Tokens = { readonly input: number; readonly output: number; readonly cache_write: number; readonly cache_read: number }
export type Cost = Tokens

// A UsageRow is one row of the Usage table as the plugin labels it. Its key
// is '' for requests whose account, agent type, project or worktree was not recorded.
export type UsageRow = { readonly key: string; readonly label: string; readonly tokens: Tokens; readonly cost: Cost }

// UsageTable is the plugin's Usage table for one period and breakdown, rows
// largest first or newest first by time, and the last 30 days for the chart.
export type UsageTable = {
  readonly today: string
  readonly rows: readonly UsageRow[]
  readonly total: UsageRow
  readonly days: readonly { readonly day: string; readonly rows: readonly UsageRow[] }[]
}

// PoolView is what the pool line and the Accounts view draw from: the
// pool's latest reading, and why the latest ask brought none.
export type PoolView = { readonly reading: Reading | null; readonly problem: Problem | null }

export type PanelPage = 'dashboard' | 'sign-in'

export type Machine = {
  readonly id: string
  readonly name: string
  readonly os: string
  readonly arch: string
  readonly isReached: boolean
  readonly seenAt: string
  readonly isHere: boolean
}

export type Candidate = { readonly target: string; readonly os: string; readonly isOnline: boolean }

export type Adding = { readonly target: string; readonly error?: string }

export type RulebookFinding = {
  readonly rule: string
  readonly line: number
  readonly level: 'error' | 'warning'
  readonly message: string
}

export type RulebookReport = {
  readonly path: string
  readonly findings: readonly RulebookFinding[]
  readonly failures: readonly { readonly rule: string; readonly reason: string }[]
}

export type RulebookResults =
  | { readonly status: 'idle' }
  | { readonly status: 'running'; readonly files: readonly string[] }
  | { readonly status: 'done'; readonly reports: readonly RulebookReport[]; readonly failures: readonly string[] }
  | { readonly status: 'failed'; readonly error: string }

// A picture as Claude Code draws it. data is base64.
export type PicturePng = { readonly data: string; readonly width: number; readonly height: number }

// A title of a reply as a session shows it, at most `columns` wide. A run is
// words of one color, and `cell` the pixels of one cell.
export type TitleRun = { readonly text: string; readonly color: string; readonly background?: string }

export type TitleAt = { readonly runs: readonly TitleRun[]; readonly level: 1 | 2 | 3; readonly columns: number; readonly cell: { readonly width: number; readonly height: number } }

// A title as a picture, with the cells it takes. `end` is the column its last
// line ends at, and png is base64.
export type TitlePicture = { readonly png: string; readonly columns: number; readonly rows: number; readonly end: number }

// A page of an artifact as a session shows it: `columns` wide, in the
// terminal's colors.
export type PageAt = {
  readonly session: string
  readonly artifact: string
  readonly columns: number
  readonly theme: { readonly appearance: 'light' | 'dark'; readonly colors: Readonly<Record<string, string>> }
}

// Where a text field of a page stands in its picture, in cells.
export type PageField = { readonly x: number; readonly y: number; readonly columns: number; readonly rows: number }

// A page's newest picture, `at` naming it for the next ask, the texts its
// buttons answered since with what the page stored, and why it can't be read.
export type PageAnswer = {
  readonly at?: number
  readonly png?: string
  readonly columns?: number
  readonly rows?: number
  readonly fields?: readonly PageField[]
  readonly replies?: readonly string[]
  readonly stored?: Readonly<Record<string, string>>
  readonly failure?: string
}

// What the person did in a page. x and y are cells from its top left corner,
// with fractions. `blur` takes the keys from its text field.
export type PageEvent =
  | { readonly type: 'down' | 'move' | 'up'; readonly x: number; readonly y: number }
  | { readonly type: 'key'; readonly key: string; readonly ctrl?: true; readonly shift?: true; readonly meta?: true }
  | { readonly type: 'blur' }

declare module 'claude-code' {
  interface AgentSettings {
    readonly icon?: string
  }

  interface PluginState {
    'cmod-claude-code': { AbovePrompt: number; PromptHint: number; SessionMode: number; Spinner: number; TurnDuration: number }
  }

  interface CmodInterfaces {
    // What each app keeps for the person on every device they have.
    'anyhost/KeyValue': {
      methods: {
        all(store: string): Readonly<Record<string, unknown>> | null
        set(store: string, key: string, value: unknown): void
      }
      events: { Change: { readonly store: string; readonly keys: readonly string[] } }
    }
    'anyhost/Machines': {
      methods: {
        machines(): readonly Machine[]
        candidates(): readonly Candidate[]
        adding(): readonly Adding[]
        add(target: string): void
        remove(machine: string): void
      }
      events: { Change: { readonly part: 'machines' | 'adding' } }
    }
    'cmod-claude-code/Pages': {
      methods: {
        next(page: PageAt, after: number | null): PageAnswer | null
        use(page: Pick<PageAt, 'session' | 'artifact'>, events: readonly PageEvent[]): void
        leave(page: Pick<PageAt, 'session' | 'artifact'>): void
      }
      events: Record<never, never>
    }
    // Typing /model also makes that model the person's default. A session that
    // moves itself holds the default first, and release puts it back.
    'cmod-claude-code/DefaultModel': {
      methods: {
        hold(input: { readonly root: string }): string
        release(hold: string): void
      }
      events: Record<never, never>
    }
    'cmod-claude-code/Pictures': {
      methods: {
        png(picture: string): PicturePng | null
        title(at: TitleAt): TitlePicture | null
      }
      events: Record<never, never>
    }
    'oneclaude/Pool': {
      methods: {
        status(): PoolView
        usage(query: { readonly period: Period; readonly by: Breakdown; readonly units: Units }): UsageTable | null
        retry(input: { readonly account: string }): void
        reset(input: { readonly account: string }): void
        openPanel(input: { readonly page: PanelPage }): void
        optimizePrompt(): { readonly text: string }
      }
      events: { Change: { readonly change?: number } }
    }
    'rulebook/Results': {
      methods: { results(): RulebookResults }
      events: { Change: Record<string, never> }
    }
    'totalrecall/Recall': {
      methods: { state(): Recall | null }
      events: { Change: Record<never, never> }
    }
  }
}
