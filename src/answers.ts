import { artifacts, messageOf, type ArtifactAnswer, type InterfaceProvider, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import type { Section } from './follow.js'

export type Items = Readonly<Record<string, string>>

/** What the person picked and wrote and has not sent. `refused` is why the Board did not take it. An empty one is sent or cleared, and its time keeps an older copy of another device out. */
export type Draft = { readonly items: Items; readonly at: number; readonly refused?: string }

export type On = ArtifactAnswer['on']

type Sending = { readonly id: string; readonly artifact: string; readonly version: number; readonly text: string; readonly items: Items; readonly on: On; readonly isDraft: boolean }

export type AnswersState = {
  readonly session: { answerDrafts: Readonly<Record<string, Draft>>; answersSending: readonly Sending[] }
  readonly memory: { answers: Readonly<Record<string, readonly ArtifactAnswer[]>>; pagesRefused: Readonly<Record<string, string>> }
}

export const answersSession: AnswersState['session'] = { answerDrafts: {}, answersSending: [] }

export const answersMemory: AnswersState['memory'] = { answers: {}, pagesRefused: {} }

const store = 'cmod-claude-code'

const draftKey = 'draft:'

const keptDrafts = 64

const mirrorMs = 1000

const retryMs = [1000, 2000, 4000, 8000, 16_000]

const person = { account: 'person', by: 'press' } as const

const keyOf = (artifact: string, version: number) => `${artifact}:${version}`

const isWritten = (draft: Draft | undefined): draft is Draft => draft !== undefined && Object.values(draft.items).some((value) => value.trim() !== '')

const isDraft = (value: unknown): value is Draft => typeof value === 'object' && value !== null && typeof (value as Draft).at === 'number' && typeof (value as Draft).items === 'object'

/** Keeps what the person picks in an artifact until the Board has it, and each answer the Board holds. */
export function keepAnswers<State extends AnswersState>(mod: Mod<State>) {
  const state = mod.state as unknown as AnswersState
  let board: InterfaceProvider<'cmod/Board'> | undefined
  let shared: InterfaceProvider<'anyhost/KeyValue'> | undefined
  const mirrors = new Map<string, { stop(): void }>()
  /** Whether an answer came in while the answers of an artifact were read. */
  const reading = new Map<string, boolean>()
  const delivering = new Set<string>()

  const warn = (what: string, error: unknown) => mod.log(`cmod-claude-code could not ${what}: ${messageOf(error)}`, { level: 'warning' })

  const keep = (key: string, draft: Draft) => {
    const others = Object.entries(state.session.answerDrafts).filter(([each]) => each !== key)
    state.session.answerDrafts = Object.fromEntries([...others.slice(-(keptDrafts - 1)), [key, draft]])
  }

  const mirror = (key: string) => {
    if (shared === undefined) return
    mirrors.get(key)?.stop()
    mirrors.set(
      key,
      mod.after(mirrorMs, async () => {
        mirrors.delete(key)
        await shared?.set(store, draftKey + key, state.session.answerDrafts[key]).catch((error: unknown) => warn('keep your picks on your other devices', error))
      }),
    )
  }

  const change = (key: string, items: Items, refused?: string) => {
    keep(key, { items, at: Date.now(), ...(refused === undefined ? {} : { refused }) })
    mirror(key)
  }

  const read = (artifact: string) => {
    if (reading.has(artifact)) return void reading.set(artifact, true)
    reading.set(artifact, false)
    artifacts
      .get(artifact)
      .answers()
      .then(
        (found) => void (state.memory.answers = { ...state.memory.answers, [artifact]: found.filter(({ by }) => by.kind === 'person') }),
        (error: unknown) => warn('read the answers of an artifact', error),
      )
      .finally(() => {
        const isAskedAgain = reading.get(artifact) === true
        reading.delete(artifact)
        if (isAskedAgain) read(artifact)
      })
  }

  const isSending = (id: string) => state.session.answersSending.some((each) => each.id === id)

  const isTaken = async ({ id, artifact }: Sending) => {
    const answer = (await artifacts.get(artifact).answers()).find((each) => each.id === id)
    if (answer !== undefined) taken(answer)
    return answer !== undefined
  }

  const taken = (answer: ArtifactAnswer) => {
    state.memory.answers = { ...state.memory.answers, [answer.artifact]: [...(state.memory.answers[answer.artifact] ?? []).filter((each) => each.id !== answer.id), answer] }
    state.session.answersSending = state.session.answersSending.filter((each) => each.id !== answer.id)
  }

  const refused = ({ id, artifact, version, items, isDraft }: Sending, why: string) => {
    state.session.answersSending = state.session.answersSending.filter((each) => each.id !== id)
    const key = keyOf(artifact, version)
    if (isDraft) change(key, { ...items, ...state.session.answerDrafts[key]?.items }, why)
    else state.memory.pagesRefused = { ...state.memory.pagesRefused, [artifact]: why }
  }

  const deliver = async (sending: Sending) => {
    if (delivering.has(sending.id)) return
    delivering.add(sending.id)
    const { id, artifact, version, text, items, on } = sending
    let before: string | undefined
    for (let failures = 0; board !== undefined && isSending(id); ) {
      try {
        taken(await board.artifactAnswer(person, artifact, { id, version, text, items, on }))
      } catch (error) {
        // A mod is told no code with an error. So the Board refused an answer when it says the same twice and answers in between that it has none.
        const why = messageOf(error)
        if (why === before) refused(sending, why)
        else if (await isTaken(sending).then((isIn) => !isIn, () => false)) before = why
        else if (isSending(id)) {
          before = undefined
          warn('send an answer, and sends it again', error)
          await new Promise<void>((done) => void mod.after(retryMs[Math.min(failures++, retryMs.length - 1)] ?? 16_000, done))
        }
      }
    }
    delivering.delete(id)
  }

  const send = (sending: Omit<Sending, 'id'>) => {
    const next = { ...sending, id: crypto.randomUUID() }
    state.session.answersSending = [...state.session.answersSending, next]
    void deliver(next)
  }

  const takeShared = async (keys?: readonly string[]) => {
    const all = await shared?.all(store)
    if (all === undefined || all === null) return
    for (const [name, theirs] of Object.entries(all)) {
      if (!name.startsWith(draftKey) || (keys !== undefined && !keys.includes(name)) || !isDraft(theirs)) continue
      const key = name.slice(draftKey.length)
      if (theirs.at > (state.session.answerDrafts[key]?.at ?? 0)) keep(key, theirs)
    }
  }

  artifacts.onAnswer(({ artifact }) => {
    if (state.memory.answers[artifact] !== undefined) read(artifact)
  })

  const showBoard: Section<'cmod/Board'> = (found) => {
    board = found
    for (const sending of state.session.answersSending) void deliver(sending)
    return () => void (board = undefined)
  }

  const showShared: Section<'anyhost/KeyValue'> = (found) => {
    shared = found
    const failed = (error: unknown) => warn('read your picks of your other devices', error)
    takeShared().catch(failed)
    const changes = found.onChange({ store }, ({ keys }) => void takeShared(keys).catch(failed))
    return () => {
      changes.remove()
      shared = undefined
    }
  }

  return {
    read,
    showBoard,
    showShared,
    draftOf: (artifact: string, version: number): Draft | undefined => {
      const draft = state.session.answerDrafts[keyOf(artifact, version)]
      return isWritten(draft) ? draft : undefined
    },
    /** The newest version that holds something the person has not sent. */
    draftVersion: (artifact: string): number | undefined =>
      Object.entries(state.session.answerDrafts)
        .filter(([key, draft]) => key.startsWith(`${artifact}:`) && isWritten(draft))
        .map(([key]) => Number(key.slice(artifact.length + 1)))
        .toSorted((one, other) => other - one)[0],
    write: (artifact: string, version: number, items: Items) => change(keyOf(artifact, version), items, state.session.answerDrafts[keyOf(artifact, version)]?.refused),
    sendingOf: (artifact: string, version: number): Items | undefined => state.session.answersSending.findLast((each) => each.artifact === artifact && each.version === version)?.items,
    answersOf: (artifact: string): readonly ArtifactAnswer[] => state.memory.answers[artifact] ?? [],
    refusalOf: (artifact: string): string | undefined => state.memory.pagesRefused[artifact],
    submit: (artifact: string, version: number, text: string, on: On) => {
      const key = keyOf(artifact, version)
      const items = state.session.answerDrafts[key]?.items
      if (items === undefined) return
      change(key, {})
      send({ artifact, version, text, items, on, isDraft: true })
    },
    sendPage: (artifact: string, version: number, text: string, items: Items, on: On) => {
      state.memory.pagesRefused = Object.fromEntries(Object.entries(state.memory.pagesRefused).filter(([each]) => each !== artifact))
      send({ artifact, version, text, items, on, isDraft: false })
    },
  }
}

export type Answers = ReturnType<typeof keepAnswers>
