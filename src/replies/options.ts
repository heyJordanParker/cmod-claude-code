import { artifacts, messageOf, optionsOf, sessions, timeLabel, wordsOf, type Mod, type OptionsFile } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { optionsInput, star } from '../../hooks/clients.js'
import type { PageEvent } from '../../types/index.js'
import type { Answers, AnswersState, Items, On } from '../answers.js'
import type { Keys } from '../keys.js'
import { onOptionsUsed } from '../pages.js'
import { cellsOf } from './emphasis.js'

type Typing = { readonly item: string; readonly at: number }

/** What the person looks at in a file of options. `tab` is a question, or the number of questions for Submit. `regions` counts how often its keys went back to the prompt. */
export type View = { readonly tab: number; readonly row: number; readonly open: number | null; readonly typing: Typing | null; readonly isHeld: boolean; readonly regions: number; readonly version?: number }

export type OptionsState = { readonly memory: { optionFiles: Readonly<Record<string, OptionsFile>>; optionViews: Readonly<Record<string, View>> } }

export const optionsMemory: OptionsState['memory'] = { optionFiles: {}, optionViews: {} }

const firstView: View = { tab: 0, row: 0, open: null, typing: null, isHeld: false, regions: 0 }

type Look = { readonly color?: string; readonly backgroundColor?: string; readonly bold?: boolean; readonly dimColor?: boolean; readonly inverse?: boolean }

type Part = { readonly text: string; readonly look?: Look }

type Act = { readonly type: 'tab'; readonly tab: number } | { readonly type: 'open' | 'pick'; readonly row: number }

type Line = { readonly parts: readonly Part[]; readonly press?: (x: number) => Act | undefined }

type Drawn = { readonly head: readonly Line[]; readonly preview?: string; readonly foot: readonly Line[] }

type Question = OptionsFile['questions'][number]

const pickOf = (question: number, option: number) => `pick ${question} ${option}`

const commentOf = (question: number, option: number) => `comment ${question} ${option}`

const otherOf = (question: number) => `other ${question}`

const wrote = (items: Items, item: string) => items[item]?.trim() ?? ''

const isPicked = (items: Items, question: number, option: number) => items[pickOf(question, option)] === '1'

const isAnswered = (items: Items, question: Question, at: number) => wrote(items, otherOf(at)) !== '' || question.options.some((_, option) => isPicked(items, at, option))

const besideMin = 28

const labelMax = 32

/** `text` in lines of at most `columns` cells, broken between words, and inside a word that is longer. */
export function wrapped(text: string, columns: number): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines = ['']
    for (const word of paragraph.split(/(?<= )(?=[^ ])/)) {
      let rest = word
      if (cellsOf(lines.at(-1) ?? '') + cellsOf(word.trimEnd()) > columns && lines.at(-1) !== '') lines.push('')
      while (cellsOf(rest.trimEnd()) > columns) {
        lines[lines.length - 1] = [...rest].slice(0, columns).join('')
        rest = [...rest].slice(columns).join('')
        lines.push('')
      }
      lines[lines.length - 1] += rest
    }
    return lines.map((line) => line.trimEnd())
  })
}

const cursorLook: Look = { color: 'suggestion' }

/** A text the person writes, with the cursor in it. */
function written(text: string, typing: Typing | null, item: string, columns: number, look: Look): Part[][] {
  if (typing?.item !== item) return wrapped(text, columns).map((line) => [{ text: line, look }])
  const chars = [...text, ' ']
  const lines: Part[][] = []
  for (let from = 0; from < chars.length; from += columns) {
    const line = chars.slice(from, from + columns)
    const at = typing.at - from
    lines.push(at < 0 || at >= line.length ? [{ text: line.join('') }] : [{ text: line.slice(0, at).join('') }, { text: line[at] ?? ' ', look: { inverse: true } }, { text: line.slice(at + 1).join('') }])
  }
  return lines
}

function tabLines(options: OptionsFile, items: Items, view: View, columns: number): Line[] {
  const tabs = [...options.questions.map((question, at) => `${isAnswered(items, question, at) ? '☒' : '☐'} ${question.header}`), '✔ Submit'].map((text) => ` ${text} `)
  const lines: { readonly parts: Part[]; readonly ends: { readonly tab: number; readonly end: number }[]; cells: number }[] = [{ parts: [], ends: [], cells: 0 }]
  for (const [tab, text] of tabs.entries()) {
    if ((lines.at(-1)?.cells ?? 0) + cellsOf(text) > columns) lines.push({ parts: [], ends: [], cells: 0 })
    const line = lines.at(-1) as (typeof lines)[number]
    line.parts.push(tab === view.tab ? { text, look: { backgroundColor: 'permission', color: 'inverseText' } } : { text })
    line.parts.push({ text: ' ' })
    line.cells += cellsOf(text) + 1
    line.ends.push({ tab, end: line.cells })
  }
  return lines.map(({ parts, ends }) => ({
    parts,
    press: (x) => {
      const tab = ends.find(({ end }) => x < end)?.tab
      return tab === undefined ? undefined : { type: 'tab', tab }
    },
  }))
}

function optionLines(question: Question, at: number, option: number, items: Items, view: View, columns: number, labelColumns: number): Line[] {
  const { label, description = '' } = question.options[option] as Question['options'][number]
  const isHere = view.isHeld && view.row === option
  const isOn = isPicked(items, at, option)
  const number = `${isHere ? '❯' : ' '} ${option + 1}. ${question.multiSelect === true ? (isOn ? '[✔] ' : '[ ] ') : ''}`
  const indent = cellsOf(number)
  const isBeside = columns - indent - labelColumns - 2 >= besideMin
  const textAt = isBeside ? indent + labelColumns + 2 : indent
  const comment = commentOf(at, option)
  const isWriting = view.typing?.item === comment
  const look: Look = isOn ? { color: 'success' } : isHere ? cursorLook : {}
  const mark = isOn && question.multiSelect !== true ? ' ✔' : ''
  const named = wrapped(`${label}${mark}`, isBeside ? labelColumns : columns - indent)
  const beside: Part[][] = [
    ...(description === '' ? [] : wrapped(description, columns - textAt).map((text) => [{ text, look: { color: 'inactive' } }])),
    ...(isWriting || wrote(items, comment) !== '' ? written(items[comment] ?? '', view.typing, comment, columns - textAt - 2, {}).map((parts, index) => [{ text: index === 0 ? '✎ ' : '  ', look: cursorLook }, ...parts]) : []),
  ]
  const press = (x: number): Act => ({ type: x < indent ? 'pick' : 'open', row: option })
  const names = named.map((text, index): Part[] => [{ text: index === 0 ? number : ' '.repeat(indent), ...(isHere ? { look: cursorLook } : {}) }, { text, look }])
  if (!isBeside) return [...names, ...beside.map((parts) => [{ text: ' '.repeat(indent) }, ...parts])].map((parts) => ({ parts, press }))
  return Array.from({ length: Math.max(names.length, beside.length) }, (_, index) => {
    const name = names[index] ?? []
    const gap = textAt - name.reduce((sum, { text }) => sum + cellsOf(text), 0)
    return { parts: beside[index] === undefined ? name : [...name, { text: ' '.repeat(gap) }, ...beside[index]], press }
  })
}

function submitLine(row: number, items: Items, options: OptionsFile, view: View): Line {
  const isHere = view.isHeld && view.row === row
  const isReady = options.questions.some((question, at) => isAnswered(items, question, at))
  return { parts: [{ text: `${isHere ? '❯' : ' '} Submit`, look: { bold: isReady, ...(isReady ? cursorLook : { color: 'inactive' }) } }], press: () => ({ type: 'pick', row }) }
}

/** A space no line breaks at. */
const held = '\u00a0'

const blank: Line = { parts: [] }

function footLine(options: OptionsFile, items: Items, view: View, isEditing: boolean, columns: number): Line[] {
  const { questions } = options
  const many = questions.length > 1
  const answered = questions.filter((question, at) => isAnswered(items, question, at)).length
  const count = many ? [answered === questions.length ? `All ${answered} answered` : `${answered} of ${questions.length} answered`] : []
  const isSubmit = view.tab === questions.length
  const keys = !view.isHeld ? [] : view.typing !== null ? ['enter keeps it', 'esc leaves'] : [...(many ? ['←→ question'] : []), '↑↓ option', ...(isSubmit ? [] : ['space opens']), ...(isEditing ? (isSubmit ? ['enter chooses'] : ['c comments', 'enter picks']) : []), 'esc leaves']
  const text = [...count, ...keys].map((each) => each.replaceAll(' ', held)).join(' · ')
  return text === '' ? [] : wrapped(text, columns).map((line) => ({ parts: [{ text: line.replaceAll(held, ' '), look: { color: 'inactive' } }] }))
}

/** The rows of the tab the person is on that the cursor can stand on. */
function rowsOf({ questions }: OptionsFile, tab: number, isEditing: boolean): number {
  const question = questions[tab]
  if (question === undefined) return questions.length + (isEditing ? 1 : 0)
  return question.options.length + 1 + (questions.length === 1 && isEditing ? 1 : 0)
}

/** Every line of the options, with what a press on it does. The opened option's preview stands between `head` and `foot`. */
export function linesOf(options: OptionsFile, items: Items, view: View, isEditing: boolean, columns: number): Drawn {
  const { questions } = options
  const tabs = questions.length > 1 ? [...tabLines(options, items, view, columns), blank] : []
  const foot = footLine(options, items, view, isEditing, columns)
  const question = questions[view.tab]
  if (question === undefined) {
    const review = questions.flatMap((each, at): Line[] => {
      const isHere = view.isHeld && view.row === at
      const picked = [...each.options.filter((_, option) => isPicked(items, at, option)).map(({ label }) => label), ...(wrote(items, otherOf(at)) === '' ? [] : [wrote(items, otherOf(at))])].join(', ')
      const lines: Part[] = [
        ...wrapped(each.question, columns - 2).map((text) => ({ text, look: isHere ? cursorLook : { color: 'inactive' } })),
        ...(picked === '' ? [{ text: 'No answer yet', look: { color: 'error' } }] : wrapped(picked, columns - 2).map((text) => ({ text }))),
        ...each.options.flatMap(({ label }, option) => (wrote(items, commentOf(at, option)) === '' ? [] : wrapped(`✎ ${label}: ${wrote(items, commentOf(at, option))}`, columns - 2).map((text) => ({ text, look: { color: 'inactive' } })))),
      ]
      return lines.map((part, index) => ({ parts: [{ text: isHere && index === 0 ? '❯ ' : '  ', look: cursorLook }, part], press: () => ({ type: 'tab', tab: at }) }))
    })
    return { head: [...tabs, { parts: [{ text: 'Review your answers', look: { bold: true } }] }, blank, ...review, blank], foot: [...(isEditing ? [submitLine(questions.length, items, options, view), blank] : []), ...foot] }
  }
  const at = view.tab
  const labelColumns = Math.min(labelMax, Math.max(...question.options.map(({ label }) => cellsOf(label) + (question.multiSelect === true ? 0 : 2))))
  const lines = question.options.map((_, option) => optionLines(question, at, option, items, view, columns, labelColumns))
  const opened = view.open === null ? undefined : question.options[view.open]?.preview
  const upTo = opened === undefined || view.open === null ? lines.length : view.open + 1
  const other = question.options.length
  const isHere = view.isHeld && view.row === other
  const number = `${isHere ? '❯' : ' '} ${other + 1}. `
  const text = items[otherOf(at)] ?? ''
  const own: Line[] =
    view.typing?.item === otherOf(at) || text.trim() !== ''
      ? written(text, view.typing, otherOf(at), columns - cellsOf(number), { color: 'success' }).map((parts, index) => ({ parts: [{ text: index === 0 ? number : ' '.repeat(cellsOf(number)), look: isHere ? cursorLook : {} }, ...parts], press: () => ({ type: 'pick', row: other }) }))
      : [{ parts: [{ text: number, look: isHere ? cursorLook : {} }, { text: 'Something else', look: isHere ? cursorLook : { color: 'inactive' } }], press: () => ({ type: 'pick', row: other }) }]
  return {
    head: [...tabs, ...wrapped(question.question, columns).map((line) => ({ parts: [{ text: line, look: { bold: true } }] })), blank, ...lines.slice(0, upTo).flat()],
    ...(opened === undefined ? {} : { preview: opened }),
    foot: [...lines.slice(upTo).flat(), ...own, blank, ...(questions.length === 1 && isEditing ? [submitLine(other + 1, items, options, view), blank] : []), ...foot],
  }
}

const keyNames = new Set(['up', 'down', 'return', 'enter', 'escape', 'tab', 'pageup', 'pagedown', 'insert', 'clear', ...Array.from({ length: 24 }, (_, index) => `f${index + 1}`)])

/** One key in a text the person writes. */
export function typed(text: string, at: number, { key, ctrl, meta }: Extract<PageEvent, { type: 'key' }>): { readonly text: string; readonly at: number } {
  const chars = [...text]
  if (key === 'left') return { text, at: Math.max(0, at - 1) }
  if (key === 'right') return { text, at: Math.min(chars.length, at + 1) }
  if (key === 'home' || (ctrl === true && key === 'a')) return { text, at: 0 }
  if (key === 'end' || (ctrl === true && key === 'e')) return { text, at: chars.length }
  if (ctrl === true && key === 'u') return { text: chars.slice(at).join(''), at: 0 }
  if (key === 'backspace') return at === 0 ? { text, at } : { text: [...chars.slice(0, at - 1), ...chars.slice(at)].join(''), at: at - 1 }
  if (key === 'delete') return { text: [...chars.slice(0, at), ...chars.slice(at + 1)].join(''), at }
  const added = key === 'space' ? ' ' : key
  if (ctrl === true || meta === true || keyNames.has(added)) return { text, at }
  return { text: [...chars.slice(0, at), ...added, ...chars.slice(at)].join(''), at: at + cellsOf(added) }
}

const regionName = /^options:(ar_[a-z2-7]{12}):(head|foot):(.*)$/

export type ShownOptions = { readonly status: 'options'; readonly title: string; readonly version: number }

/** Draws an agent's options in a reply or a post, and hears the person's keys and presses on them. */
export function optionsIn<State extends OptionsState & AnswersState>(mod: Mod<State>, keys: Keys, answers: Answers, shownOf: (artifact: string) => ShownOptions | undefined) {
  const state = mod.state as unknown as OptionsState
  const widths = new Map<string, number>()
  const readingFiles = new Set<string>()

  const viewOf = (id: string) => state.memory.optionViews[id] ?? firstView
  const look = (id: string, change: Partial<View>) => void (state.memory.optionViews = { ...state.memory.optionViews, [id]: { ...viewOf(id), ...change } })

  const versionOf = (id: string, newest: number) => viewOf(id).version ?? answers.draftVersion(id) ?? newest

  const readFile = async (id: string, version: number) => {
    const key = `${id}:${version}`
    if (state.memory.optionFiles[key] !== undefined) return
    const file = optionsOf(await artifacts.get(id).read({ version }))
    state.memory.optionFiles = { ...state.memory.optionFiles, [key]: file }
  }

  const fileOf = (id: string, version: number): OptionsFile | undefined => {
    const key = `${id}:${version}`
    const file = state.memory.optionFiles[key]
    if (file === undefined && !readingFiles.has(key)) {
      readingFiles.add(key)
      void readFile(id, version)
        .catch((error: unknown) => mod.log(`cmod-claude-code could not read version ${version} of an agent's options: ${messageOf(error)}`, { level: 'warning' }))
        .finally(() => mod.after(1000, () => readingFiles.delete(key)))
    }
    return file
  }

  const sentOf = (id: string, version?: number) => answers.answersOf(id).findLast((each) => version === undefined || each.version === version)

  const standing = (id: string, version: number) => {
    const draft = answers.draftOf(id, version)
    const sending = draft === undefined ? answers.sendingOf(id, version) : undefined
    const sent = draft === undefined && sending === undefined ? sentOf(id, version) : undefined
    return { draft, isSending: sending !== undefined, sent, isEditing: sending === undefined && sent === undefined, items: draft?.items ?? sending ?? sent?.items ?? {} }
  }

  const here = (id: string) => {
    const shown = shownOf(id)
    if (shown === undefined) return undefined
    const version = versionOf(id, shown.version)
    const options = state.memory.optionFiles[`${id}:${version}`]
    return options === undefined ? undefined : { version, options, view: viewOf(id), ...standing(id, version) }
  }

  type Here = NonNullable<ReturnType<typeof here>>

  const goTo = (id: string, { options }: Here, tab: number) => look(id, { tab: Math.max(0, Math.min(options.questions.length > 1 ? options.questions.length : 0, tab)), row: 0, open: null, typing: null })

  const write = (id: string, { version, items }: Here, change: Items) => {
    look(id, { version })
    answers.write(id, version, Object.fromEntries(Object.entries({ ...items, ...change }).filter(([, value]) => value !== '')))
  }

  const type = (id: string, { items }: Here, item: string) => look(id, { typing: { item, at: cellsOf(items[item] ?? '') } })

  const submit = (id: string, { version, options, items }: Here, on: On) => {
    if (!options.questions.some((question, at) => isAnswered(items, question, at))) return
    answers.submit(id, version, wordsOf(options, items), on)
    look(id, { tab: 0, row: 0, open: null, version })
    keys.giveBack()
  }

  const pick = (id: string, at: Here, row: number, on: On) => {
    const { options, view, items, isEditing } = at
    look(id, { row, typing: null })
    const question = options.questions[view.tab]
    if (question === undefined) return row < options.questions.length ? goTo(id, at, row) : submit(id, at, on)
    if (!isEditing) return
    if (row === question.options.length) return type(id, at, otherOf(view.tab))
    if (row > question.options.length) return submit(id, at, on)
    const isOn = isPicked(items, view.tab, row)
    const others = question.multiSelect === true ? {} : Object.fromEntries(question.options.map((_, option) => [pickOf(view.tab, option), '']))
    write(id, at, { ...others, [pickOf(view.tab, row)]: isOn ? '' : '1' })
  }

  const open = (id: string, { options, view }: Here, row: number) => {
    const preview = options.questions[view.tab]?.options[row]?.preview
    look(id, { row, typing: null, ...(preview === undefined ? {} : { open: view.open === row ? null : row }) })
  }

  const press = (id: string, at: Here, part: 'head' | 'foot', { x, y }: Extract<PageEvent, { type: 'down' | 'move' | 'up' }>, on: On) => {
    const act = linesOf(at.options, at.items, at.view, at.isEditing, widths.get(id) ?? 0)[part][Math.floor(y)]?.press?.(x)
    if (act === undefined) return
    if (act.type === 'tab') goTo(id, at, act.tab)
    else if (act.type === 'pick') pick(id, at, act.row, on)
    else open(id, at, act.row)
  }

  const key = (id: string, at: Here, event: Extract<PageEvent, { type: 'key' }>, on: On) => {
    const { options, view, items, isEditing } = at
    const rows = rowsOf(options, view.tab, isEditing)
    const move = (by: number) => look(id, { row: (view.row + by + rows) % rows, typing: null })
    const name = event.key
    if (name === 'up') return move(-1)
    if (name === 'down') return move(1)
    if (view.typing !== null) {
      if (name === 'return' || name === 'enter') return look(id, { typing: null })
      const { item } = view.typing
      const next = typed(items[item] ?? '', view.typing.at, event)
      look(id, { typing: { item, at: next.at } })
      if (next.text !== (items[item] ?? '')) write(id, at, { [item]: next.text })
      return
    }
    if (event.ctrl === true || event.meta === true) return
    if (name === 'left') return goTo(id, at, view.tab - 1)
    if (name === 'right') return goTo(id, at, view.tab + 1)
    if (name === 'return' || name === 'enter') return pick(id, at, view.row, on)
    const question = options.questions[view.tab]
    if (question?.options[view.row] === undefined) return
    if (name === ' ' || name === 'space') return open(id, at, view.row)
    if (name === 'c' && isEditing) type(id, at, commentOf(view.tab, view.row))
  }

  onOptionsUsed(({ artifact, events }) => {
    const [, id, part, post] = regionName.exec(artifact) ?? []
    if (id === undefined) return false
    const on: On = post === '' || post === undefined ? { session: sessions.current.id } : { post }
    for (const event of events) {
      const at = here(id)
      if (at === undefined) return true
      // The options grow under a press, so they move away from a button that is still down, and Claude Code then gives the keys to what stands there.
      if (event.type === 'up') {
        if (!at.view.isHeld) look(id, { isHeld: true })
        keys
          .take(`options:${id}`, { lost: () => look(id, { isHeld: false, typing: null }), redraw: () => look(id, { regions: viewOf(id).regions + 1 }) })
          .catch((error: unknown) => mod.log(`cmod-claude-code could not read the prompt: ${messageOf(error)}`, { level: 'warning' }))
        press(id, { ...at, view: viewOf(id) }, part === 'foot' ? 'foot' : 'head', event, on)
      } else if (event.type === 'key') key(id, at, event, on)
    }
    return true
  })

  const lineElement = ({ parts }: Line) => Box({ height: 1, children: Text({ wrap: 'truncate-end', children: parts.length === 0 ? ' ' : parts.map(({ text, look: worn = {} }) => Text({ ...worn, children: text })) }) })

  // Claude Code matches what it draws by its place among its siblings, and takes the keys back from a region that moved to another place. So the count of siblings before a region never changes.
  const region = (id: string, part: 'head' | 'foot', lines: readonly Line[], columns: number, regions: number, post: string | undefined) =>
    Box({ width: columns, flexDirection: 'column', children: [Box({ flexDirection: 'column', children: lines.map(lineElement) }), optionsInput(`options:${id}:${part}:${post ?? ''}`, `options-${part}:${id}:${regions}`)] })

  return {
    read: (id: string, version: number) => {
      answers.read(id)
      return readFile(id, versionOf(id, version))
    },
    draw(id: string, shown: ShownOptions, columns: number, post: string | undefined, titleLine: (more: readonly JSX.Element[]) => JSX.Element): JSX.Element {
      const version = versionOf(id, shown.version)
      const options = fileOf(id, version)
      if (options === undefined) return Box({ flexDirection: 'column', children: [titleLine([]), star(id)] })
      widths.set(id, columns)
      const view = viewOf(id)
      const { draft, isSending, sent, isEditing, items } = standing(id, version)
      const before = sent === undefined && !isSending ? sentOf(id) : undefined
      const show = (to: number) => look(id, { version: to, tab: 0, row: 0, open: null, typing: null })
      const more = [
        ...(isSending ? [Text({ color: 'inactive', children: 'Sending…' })] : []),
        ...(sent === undefined ? [] : [Text({ color: 'success', children: `Sent ${timeLabel(sent.createdAt, { format: 'clock' })}` }), Button({ key: `again:${id}`, dimColor: true, label: 'Answer again', onPress: () => (show(version), answers.write(id, version, sent.items)) })]),
        ...(before === undefined || before.version === version ? [] : [Button({ key: `sent:${id}`, dimColor: true, label: `Sent ${timeLabel(before.createdAt, { format: 'clock' })}`, onPress: () => show(before.version) })]),
      ]
      const { head, preview, foot } = linesOf(options, items, view, isEditing, columns)
      return Box({
        flexDirection: 'column',
        width: columns,
        children: [
          Box({
            flexDirection: 'column',
            children: [
              titleLine(more),
              ...(version < shown.version ? [Button({ key: `newer:${id}`, dimColor: true, label: 'Open the newer version', onPress: () => show(shown.version) })] : []),
              ...(draft?.refused === undefined ? [] : [Text({ color: 'error', wrap: 'wrap', children: `Not sent: ${draft.refused}` })]),
            ],
          }),
          region(id, 'head', head, columns, view.regions, post),
          Box({ paddingLeft: 5, flexDirection: 'column', children: preview === undefined ? [] : [Markdown({ text: preview })] }),
          region(id, 'foot', foot, columns, view.regions, post),
        ],
      })
    },
  }
}
