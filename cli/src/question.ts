// cmod's HarnessQuestion, which the released @cmodjs/core does not have yet.
export type Question = { readonly text: string; readonly choices: readonly { readonly label: string; readonly keys: string }[]; readonly decline: string }

const escape = '\u001b'

const down = '\u001b[B'

const up = '\u001b[A'

const footer = /\besc to \w+/

const rule = /^─{20,}\s*$/

const divider = /^\s*╌{20,}\s*$/

const choice = /^(\s*)(❯ )?(\s*)(?:(\d+)\. )?(\S.*)$/

// Its last choice only opens a field to type in, and an answer in the person's own words does that already.
const ownWords = 'Type something else'

type Line = { readonly label: string; readonly at: number; readonly digit: string | undefined; readonly isMarked: boolean }

function lineOf(text: string): Line | undefined {
  const [, before = '', mark = '', after = '', digit, label = ''] = choice.exec(text) ?? []
  return label === '' ? undefined : { label: label.trimEnd(), at: before.length + mark.length + after.length, digit, isMarked: mark !== '' }
}

const joined = (lines: readonly string[]) => lines.map((line) => line.trim()).filter((line) => line !== '').join(' ')

function trimmed(lines: readonly string[]): string {
  const from = lines.findIndex((line) => line.trim() !== '')
  const kept = lines.slice(Math.max(from, 0), lines.findLastIndex((line) => line.trim() !== '') + 1)
  const indent = Math.min(...kept.filter((line) => line.trim() !== '').map((line) => line.length - line.trimStart().length))
  return kept.map((line) => line.slice(indent).trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n')
}

// Claude Code draws a question as a rule, its text, its choices with ❯ at the one Enter takes, and a line that names Esc.
export function questionOn(screen: string): Question | null {
  const lines = screen.split('\n')
  const end = lines.findLastIndex((line) => footer.test(line))
  const marked = lines.findLastIndex((line, index) => index < end && lineOf(line)?.isMarked === true)
  if (marked === -1 || lines.slice(marked, end).some((line) => rule.test(line))) return null
  const at = lineOf(lines[marked] ?? '')?.at ?? 0
  const isChoice = (line: string) => line.trim() !== '' && (lineOf(line)?.at ?? -1) >= at
  let first = marked
  while (isChoice(lines[first - 1] ?? '')) first -= 1
  let last = marked
  while (last + 1 < end && isChoice(lines[last + 1] ?? '')) last += 1

  const top = lines.slice(0, first).findLastIndex((line) => rule.test(line))
  const said = lines.slice(top + 1, first).filter((line) => !divider.test(line))
  const title = said.find((line) => line.trim() !== '') ?? ''
  const isAsked = /^\s*Ask\s/.test(title)
  const text = isAsked ? joined(said.slice(said.indexOf(title) + 1)) : trimmed(said)
  if (text === '') return null

  const choices: { label: string; more: string[]; digit: string | undefined; isMarked: boolean }[] = []
  for (const line of lines.slice(first, last + 1)) {
    const read = lineOf(line)
    if (read?.at === at) choices.push({ ...read, more: [] })
    else choices.at(-1)?.more.push(line)
  }
  // Boxes to tick take several keys and then Submit, so only words answer them.
  if (choices.some(({ label }) => /^\[.\] /.test(label))) return { text, choices: [], decline: escape }
  const selected = choices.findIndex(({ isMarked }) => isMarked)
  return {
    text,
    choices: choices.flatMap(({ label, more, digit }, index) => {
      if (label === ownWords) return []
      const steps = index - selected
      const said = joined(more)
      return [{ label: said === '' ? label : `${label}${isAsked ? ': ' : ' '}${said}`, keys: digit ?? `${(steps > 0 ? down : up).repeat(Math.abs(steps))}\r` }]
    }),
    decline: escape,
  }
}
