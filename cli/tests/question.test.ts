import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { questionOn } from '../src/question.ts'

// Each screen is what Claude Code 2.1.358 drew.
const screen = (name: string) => readFileSync(join(import.meta.dir, 'questions', `${name}.txt`), 'utf8')

const acceptEdits = 'Yes, and switch to accept edits (auto-approve file edits and common file commands) for this session (shift+tab)'

test('a permission question reads whole, with the command, the reason, and the digit of each choice', () => {
  expect(questionOn(screen('bash'))).toEqual({
    text: 'Bash command\nDelete the listed files\n\nrm -r $(cat list.txt)\n\n│ Dangerous rm operation on statically-unresolvable target: command substitution output\n\nDo you want to proceed?',
    choices: [{ label: 'Yes', keys: '1' }, { label: 'No', keys: '2' }],
    decline: '\u001b',
  })
  expect(questionOn(screen('fetch'))?.choices.map(({ label }) => label)).toEqual(['Yes', "Yes, and don't ask again for example.com", 'No, and tell Claude what to do differently'])
})

test('a choice that wraps reads as one', () => {
  for (const name of ['write', 'edit', 'tall']) expect(questionOn(screen(name))?.choices).toEqual([{ label: 'Yes', keys: '1' }, { label: acceptEdits, keys: '2' }, { label: 'No', keys: '3' }])
  expect(questionOn(screen('long'))?.choices).toHaveLength(4)
})

test("Claude's own question reads as the words it asked, each choice with what it means", () => {
  expect(questionOn(screen('ask'))).toEqual({ text: 'Which color should the button have?', choices: [{ label: 'Blue: As today', keys: '1' }, { label: 'Green: As the logo', keys: '2' }], decline: '\u001b' })
  expect(questionOn(screen('two'))?.text).toBe('Which color?')
})

test('a question with boxes to tick offers no choice, because one key does not answer it', () => {
  expect(questionOn(screen('multi'))).toEqual({ text: 'Which pages should change?', choices: [], decline: '\u001b' })
})

test('a choice with no digit is reached with the arrows', () => {
  const asked = questionOn(screen('imports'))

  expect(asked?.text).toStartWith('Allow external CLAUDE.md file imports?')
  expect(asked?.choices).toEqual([{ label: 'No, disable external imports', keys: '\r' }, { label: 'Yes, allow external imports', keys: '\u001b[B\r' }])
})

test('a screen with no question answers null, also when it shows a prompt or names esc', () => {
  const line = '─'.repeat(110)

  expect(questionOn('')).toBeNull()
  expect(questionOn(`⏺ Done.\n\n${line}\n❯ fix the tests\n${line}\n  ⏵⏵ auto mode on (shift+tab to cycle)`)).toBeNull()
  expect(questionOn(`✻ Working… (3s · esc to interrupt)\n\n${line}\n❯ fix the tests\n${line}\n  ⏸ manual mode on · esc to interrupt`)).toBeNull()
  expect(questionOn(`❯ Which key? 1. esc\n\n⏺ Press esc to cancel.\n\n${line}\n❯\n${line}\n  ⏸ manual mode on`)).toBeNull()
})
