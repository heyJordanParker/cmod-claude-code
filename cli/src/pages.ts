import { artifactPage, type ArtifactTheme } from '@cmodjs/core/mod.js'
import { messageOf } from '@cmodjs/core/utils/text.js'
import type { PageAnswer, PageAt, PageEvent, PageField } from '../../types/index.js'
import { startBrowser, type Browser, type Tab } from './browser.js'
import { publicOnly, type Addresses } from './public-only.js'

const cell = { width: 8, height: 16 }

const sharpness = 2

/** Claude Code draws a picture of at most 255 rows. */
const rowsMax = 255

const firstRows = 30

const readMs = 1000

const workMs = 200

const dragMs = 66

const sharpAgainMs = 200

const worksForMs = 3000

const answerMs = 20_000

const unaskedMs = 5000

const sessionsMs = 60_000

/** agent-browser takes 5 s to close, so a page scrolled away and back finds the browser still open. */
const emptyMs = 30_000

const pictureBytesMax = 1024 * 1024

type Watch = { readonly after: number | null; answer(value: PageAnswer | null): void }

type Page = {
  readonly session: string
  readonly artifact: string
  columns: number
  theme: ArtifactTheme
  tab?: Tab
  opening?: Promise<void>
  isWatched: boolean
  isUsed: boolean
  isChanged: boolean
  isTaking: boolean
  isDragged: boolean
  workedAt: number
  dragEndedAt: number
  rows: number
  picture?: { readonly at: number; readonly png: string; readonly columns: number; readonly rows: number; readonly fields: readonly PageField[] }
  replies: string[]
  stored?: Readonly<Record<string, string>>
  failure?: string
  watch?: Watch
  unasked?: Timer
  turn: Promise<unknown>
}

type SessionPictures = { lastAt: number; timer?: Timer }

export type Pages = {
  next(at: PageAt, after: number | null): Promise<PageAnswer | null>
  use(at: Pick<PageAt, 'session' | 'artifact'>, events: readonly PageEvent[]): Promise<void>
  leave(at: Pick<PageAt, 'session' | 'artifact'>): Promise<void>
  published(artifact: string): void
  readonly browserPid: number | undefined
  end(): Promise<void>
}

export type PagesFrom = {
  readonly browserSession: string
  readonly read: (artifact: string) => Promise<string>
  readonly running: (sessions: readonly string[]) => Promise<ReadonlySet<string>>
  readonly report: (error: unknown) => void
  readonly addressesOf?: Addresses
}

const says = 'cmodSays'

const hearScript = `addEventListener('message',(event)=>{if(event.source===window&&event.data&&typeof event.data==='object')${says}(JSON.stringify(event.data))})`

/** A list opens inside the page, because a picture holds nothing the browser draws in a window of its own. */
const listStyle = 'select,::picker(select){appearance:base-select}'

const measureScript = `(()=>{
const height=Math.ceil(Math.max(document.documentElement.getBoundingClientRect().height,document.body.getBoundingClientRect().bottom+parseFloat(getComputedStyle(document.body).marginBottom)));
const isField=(each)=>each.isContentEditable||each.tagName==='TEXTAREA'||(each.tagName==='INPUT'&&!['button','checkbox','color','file','hidden','image','radio','range','reset','submit'].includes(each.type));
const fields=[...document.querySelectorAll('input,textarea,[contenteditable]')].filter((each)=>isField(each)&&!each.disabled&&each.checkVisibility()).map((each)=>{const {left,top,width,height}=each.getBoundingClientRect();return {left,top,width,height}}).filter(({width,height})=>width>0&&height>0);
return {height,fields}})()`

const namedKeys: Readonly<Record<string, { readonly key: string; readonly code: number; readonly text?: string }>> = {
  return: { key: 'Enter', code: 13, text: '\r' },
  tab: { key: 'Tab', code: 9 },
  backspace: { key: 'Backspace', code: 8 },
  delete: { key: 'Delete', code: 46 },
  up: { key: 'ArrowUp', code: 38 },
  down: { key: 'ArrowDown', code: 40 },
  left: { key: 'ArrowLeft', code: 37 },
  right: { key: 'ArrowRight', code: 39 },
  home: { key: 'Home', code: 36 },
  end: { key: 'End', code: 35 },
  pageup: { key: 'PageUp', code: 33 },
  pagedown: { key: 'PageDown', code: 34 },
  space: { key: ' ', code: 32, text: ' ' },
}

async function typeKey(tab: Tab, event: Extract<PageEvent, { type: 'key' }>): Promise<void> {
  const modifiers = (event.meta === true ? 1 : 0) + (event.ctrl === true ? 2 : 0) + (event.shift === true ? 8 : 0)
  const named = namedKeys[event.key]
  if (named === undefined && (modifiers & 3) === 0) return void (await tab.send('Input.insertText', { text: event.key }))
  const key = { key: named?.key ?? event.key, windowsVirtualKeyCode: named?.code ?? event.key.toUpperCase().charCodeAt(0), modifiers }
  await tab.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key, ...(named?.text === undefined || (modifiers & 3) !== 0 ? {} : { text: named.text }) })
  await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key })
}

export async function servePages({ browserSession, read, running, report, addressesOf }: PagesFrom): Promise<Pages> {
  const pages = new Map<string, Page>()
  const sessions = new Map<string, SessionPictures>()
  let proxy: ReturnType<typeof publicOnly> | undefined
  let browser: Promise<Browser> | undefined
  let browserPid: number | undefined
  let checking: Timer | undefined
  let count = Date.now()

  const keyOf = ({ session, artifact }: Pick<PageAt, 'session' | 'artifact'>) => `${session}/${artifact}`

  const answered = ({ failure, picture, replies, stored }: Page, after: number | null): PageAnswer => {
    if (failure !== undefined) return { failure }
    return { ...(picture === undefined || picture.at === after ? {} : picture), ...(replies.length === 0 ? {} : { replies: replies.splice(0), ...(stored === undefined ? {} : { stored }) }) }
  }

  const settle = (page: Page) => {
    const { watch } = page
    if (watch === undefined) return
    if (page.replies.length === 0 && page.failure === undefined && (page.picture === undefined || page.picture.at === watch.after)) return
    watch.answer(answered(page, watch.after))
  }

  const fail = (page: Page, error: unknown) => {
    const { tab } = page
    delete page.tab
    page.isUsed = false
    page.failure = messageOf(error)
    void tab?.close()
    settle(page)
  }

  const browserEnded = () => {
    report(new Error('The browser ended while pages showed, so each page on the screen opens again'))
    browser = undefined
    browserPid = undefined
    for (const page of pages.values()) {
      delete page.tab
      if (page.isWatched) void open(page)
      else pages.delete(keyOf(page))
    }
  }

  const theBrowser = (): Promise<Browser> => {
    if (browser !== undefined) return browser
    const starting = (async () => {
      proxy ??= publicOnly(addressesOf)
      return startBrowser(browserSession, (await proxy).port, browserEnded)
    })()
    browser = starting
    void starting.then(
      ({ pid }) => (browserPid = pid),
      () => {
        if (browser === starting) browser = undefined
      },
    )
    return starting
  }

  let ending: Promise<void> | undefined
  let emptied: Timer | undefined

  const isEmpty = () => browser !== undefined && ![...pages.values()].some(({ tab, opening }) => tab !== undefined || opening !== undefined)

  const endWhenEmpty = () => {
    clearTimeout(emptied)
    if (isEmpty()) emptied = setTimeout(() => void endBrowser().catch(report), emptyMs)
  }

  const endBrowser = async () => {
    clearTimeout(emptied)
    if (browser === undefined || !isEmpty()) return
    const last = browser
    browser = undefined
    browserPid = undefined
    ending = last.then((each) => each.end(), () => undefined).finally(() => (ending = undefined))
    await ending
  }

  /** The browser halves where a press lands while it takes a picture, so a page does one at a time. */
  const inTurn = <Done>(page: Page, run: () => Promise<Done>): Promise<Done> => {
    const done = page.turn.then(run)
    page.turn = done.catch(() => undefined)
    return done
  }

  const size = (page: Page, tab: Tab) => tab.send('Emulation.setDeviceMetricsOverride', { width: page.columns * cell.width, height: page.rows * cell.height, deviceScaleFactor: sharpness, mobile: false })

  const load = async (page: Page, tab: Tab) => {
    const html = await read(page.artifact)
    const { frameTree } = await tab.send<{ frameTree: { frame: { id: string } } }>('Page.getFrameTree')
    await tab.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: artifactPage(html, page.theme).replace('<style>:root{', `<style>${listStyle}:root{`).replace('body{background:var(--background)', 'body{background:transparent') })
    await tab.send('Runtime.evaluate', { expression: hearScript })
    change(page)
  }

  const heard = (page: Page, said: unknown) => {
    const message = JSON.parse(String(said)) as { type?: unknown; text?: unknown; items?: Readonly<Record<string, string>> }
    if (message.type === 'artifact.reply' && typeof message.text === 'string') {
      page.replies.push(message.text)
      settle(page)
    } else if (message.type === 'artifact.stored' && message.items !== undefined) page.stored = message.items
    else if (message.type === 'artifact.size') change(page)
  }

  const start = async (page: Page) => {
    await ending
    const tab = await (await theBrowser()).open()
    const mainFrame = (await tab.send<{ frameTree: { frame: { id: string } } }>('Page.getFrameTree')).frameTree.frame.id
    tab.on('Page.screencastFrame', ({ sessionId }: { sessionId: number }) => {
      change(page)
      void tab.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined)
    })
    tab.on('Runtime.bindingCalled', ({ payload }: { payload: string }) => heard(page, payload))
    // A link would replace the page with the site it names, so the page itself never leaves.
    tab.on('Fetch.requestPaused', ({ requestId, frameId }: { requestId: string; frameId: string }) => {
      void tab.send(frameId === mainFrame ? 'Fetch.failRequest' : 'Fetch.continueRequest', { requestId, ...(frameId === mainFrame ? { errorReason: 'Aborted' } : {}) }).catch(() => undefined)
    })
    await Promise.all([
      tab.send('Page.enable'),
      tab.send('Runtime.enable'),
      tab.send('Runtime.addBinding', { name: says }),
      tab.send('Fetch.enable', { patterns: [{ resourceType: 'Document' }] }),
      tab.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }),
      tab.send('Emulation.setFocusEmulationEnabled', { enabled: true }),
      size(page, tab),
    ])
    await load(page, tab)
    if (!page.isWatched && !page.isUsed) return void (await tab.close())
    page.tab = tab
    if (page.isWatched) await follow(tab)
    change(page)
  }

  const follow = (tab: Tab) => tab.send('Page.startScreencast', { format: 'jpeg', quality: 1, maxWidth: 32, maxHeight: 32, everyNthFrame: 4 })

  const open = (page: Page): Promise<void> => {
    page.opening ??= start(page)
      .catch((error: unknown) => fail(page, error))
      .finally(() => {
        delete page.opening
        endWhenEmpty()
      })
    return page.opening
  }

  const shoot = async (page: Page, tab: Tab, isSoft: boolean) => {
    const { columns } = page
    const measured = await tab.send<{ result: { value: { height: number; fields: { left: number; top: number; width: number; height: number }[] } } }>('Runtime.evaluate', { expression: measureScript, returnByValue: true })
    const { height, fields } = measured.result.value
    const rows = Math.min(rowsMax, Math.max(1, Math.ceil(height / cell.height)))
    if (rows !== page.rows) {
      page.rows = rows
      await size(page, tab)
    }
    const take = async (scale: number) =>
      (await tab.send<{ data: string }>('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, ...(scale === 1 ? {} : { clip: { x: 0, y: 0, width: columns * cell.width, height: rows * cell.height, scale } }) })).data
    const sharp = await take(isSoft ? 0.5 : 1)
    const png = !isSoft && sharp.length * 0.75 > pictureBytesMax ? await take(0.5) : sharp
    const placed = fields.map(({ left, top, width, height: tall }): PageField => {
      const x = Math.max(0, Math.floor(left / cell.width))
      const y = Math.max(0, Math.floor(top / cell.height))
      return { x, y, columns: Math.min(columns, Math.ceil((left + width) / cell.width)) - x, rows: Math.min(rows, Math.ceil((top + tall) / cell.height)) - y }
    })
    return { png, columns, rows, fields: placed.filter((each) => each.columns > 0 && each.rows > 0) }
  }

  const isWorkedIn = (page: Page, now: number) => now - page.workedAt < worksForMs

  const dueAt = (page: Page, held: SessionPictures, now: number): number => {
    if (page.isDragged) return tookAt(page) + dragMs
    if (page.dragEndedAt > 0) return page.dragEndedAt + sharpAgainMs
    return isWorkedIn(page, now) ? tookAt(page) + workMs : held.lastAt + readMs
  }

  const taken = new WeakMap<Page, number>()

  const tookAt = (page: Page) => taken.get(page) ?? 0

  const heldBy = (session: string): SessionPictures => {
    const held = sessions.get(session) ?? { lastAt: 0 }
    sessions.set(session, held)
    return held
  }

  const waiting = (session: string) => [...pages.values()].filter((page) => page.session === session && page.isWatched && page.isChanged && !page.isTaking && page.tab !== undefined)

  const plan = (session: string) => {
    const held = heldBy(session)
    if (held.timer !== undefined) clearTimeout(held.timer)
    delete held.timer
    const now = Date.now()
    const due = waiting(session)
      .map((page) => ({ page, at: dueAt(page, held, now) }))
      .sort((one, other) => one.at - other.at || tookAt(one.page) - tookAt(other.page))[0]
    if (due === undefined) return
    held.timer = setTimeout(() => {
      delete held.timer
      void takePicture(due.page).catch(report)
    }, Math.max(0, due.at - now))
  }

  const change = (page: Page) => {
    page.isChanged = true
    plan(page.session)
  }

  const takePicture = async (page: Page) => {
    const { tab } = page
    if (tab === undefined || !page.isWatched) return
    const held = heldBy(page.session)
    const now = Date.now()
    const isSoft = page.isDragged
    page.isTaking = true
    page.isChanged = false
    taken.set(page, now)
    if (!isWorkedIn(page, now)) held.lastAt = now
    if (!isSoft) page.dragEndedAt = 0
    plan(page.session)
    try {
      const shot = await inTurn(page, () => shoot(page, tab, isSoft))
      const before = page.picture
      if (before === undefined || before.png !== shot.png || before.columns !== shot.columns || before.rows !== shot.rows || JSON.stringify(before.fields) !== JSON.stringify(shot.fields)) {
        page.picture = { at: ++count, ...shot }
        // The browser tells no change that came while the picture was taken, so one more picture follows each that differs.
        page.isChanged = true
        settle(page)
      }
    } catch (error) {
      if (page.tab === tab) fail(page, error)
    } finally {
      page.isTaking = false
      plan(page.session)
    }
  }

  const checkSessions = () => {
    checking ??= setInterval(() => {
      const paused = [...pages.values()].filter((page) => !page.isWatched)
      if (paused.length === 0) {
        clearInterval(checking)
        checking = undefined
        return
      }
      void running([...new Set(paused.map(({ session }) => session))]).then(
        (still) => Promise.all(paused.filter((page) => !page.isWatched && !still.has(page.session)).map(close)),
        report,
      )
    }, sessionsMs)
    checking.unref()
  }

  const close = async (page: Page) => {
    pages.delete(keyOf(page))
    if (![...pages.values()].some(({ session }) => session === page.session)) {
      const held = sessions.get(page.session)
      if (held?.timer !== undefined) clearTimeout(held.timer)
      sessions.delete(page.session)
    }
    page.isUsed = false
    const { tab } = page
    delete page.tab
    await tab?.close()
    endWhenEmpty()
  }

  const left = async (page: Page) => {
    page.isWatched = false
    if (page.unasked !== undefined) clearTimeout(page.unasked)
    delete page.unasked
    page.watch?.answer(null)
    if (!page.isUsed) return close(page)
    checkSessions()
    await page.tab?.send('Page.stopScreencast').catch(() => undefined)
  }

  const watched = (page: Page, after: number | null): Promise<PageAnswer | null> =>
    new Promise((done) => {
      page.watch?.answer(null)
      if (page.unasked !== undefined) clearTimeout(page.unasked)
      delete page.unasked
      const late = setTimeout(() => watch.answer(null), answerMs)
      const watch: Watch = {
        after,
        answer(value) {
          if (page.watch !== watch) return
          clearTimeout(late)
          delete page.watch
          if (page.isWatched) page.unasked = setTimeout(() => void left(page).catch(report), unaskedMs)
          done(value)
        },
      }
      page.watch = watch
      settle(page)
    })

  const restyle = async (page: Page, { columns, theme }: PageAt) => {
    const isResized = columns !== page.columns
    const isRecolored = JSON.stringify(theme) !== JSON.stringify(page.theme)
    page.columns = columns
    page.theme = theme
    if (page.tab === undefined) return
    if (isResized) await size(page, page.tab)
    if (isRecolored) await page.tab.send('Runtime.evaluate', { expression: `((theme)=>{const style=document.documentElement.style;style.colorScheme=theme.appearance;for(const [name,value] of Object.entries(theme.colors))style.setProperty('--'+name,value)})(${JSON.stringify(theme)})` })
    if (isResized || isRecolored) change(page)
  }

  const play = async (page: Page, tab: Tab, events: readonly PageEvent[]) => {
    const moves: Promise<unknown>[] = []
    const point = (event: Extract<PageEvent, { x: number }>, type: string) => tab.send('Input.dispatchMouseEvent', { type, x: event.x * cell.width, y: event.y * cell.height, ...(event.type === 'down' && type === 'mouseMoved' ? {} : { button: 'left', buttons: event.type === 'up' ? 0 : 1, clickCount: 1 }) })
    for (const event of events) {
      if (event.type === 'move') {
        page.isDragged = true
        moves.push(point(event, 'mouseMoved'))
        continue
      }
      await Promise.all(moves.splice(0))
      if (event.type === 'key') await typeKey(tab, event)
      else if (event.type === 'blur') await tab.send('Runtime.evaluate', { expression: 'document.activeElement?.blur()' })
      else {
        if (event.type === 'up' && page.isDragged) {
          page.isDragged = false
          page.dragEndedAt = Date.now()
        }
        if (event.type === 'down') await point(event, 'mouseMoved')
        await point(event, event.type === 'down' ? 'mousePressed' : 'mouseReleased')
      }
    }
    await Promise.all(moves)
  }

  return {
    async next(at, after) {
      const known = pages.get(keyOf(at))
      const page: Page = known ?? { ...at, isWatched: true, isUsed: false, isChanged: false, isTaking: false, isDragged: false, workedAt: 0, dragEndedAt: 0, rows: firstRows, replies: [], turn: Promise.resolve() }
      pages.set(keyOf(at), page)
      const wasWatched = known !== undefined && known.isWatched
      page.isWatched = true
      await restyle(page, at)
      if (page.tab === undefined) {
        delete page.failure
        delete page.picture
        void open(page)
      } else if (!wasWatched) {
        await follow(page.tab)
        change(page)
      }
      return watched(page, after)
    },
    async use(at, events) {
      const page = pages.get(keyOf(at))
      const tab = page?.tab
      if (page === undefined || tab === undefined) return
      page.isUsed = true
      page.workedAt = Date.now()
      await inTurn(page, () => play(page, tab, events))
      change(page)
    },
    async leave(at) {
      const page = pages.get(keyOf(at))
      if (page !== undefined) await left(page)
    },
    published(artifact) {
      for (const page of pages.values()) {
        if (page.artifact !== artifact) continue
        if (page.tab === undefined) {
          if (page.isWatched) void open(page)
        } else void load(page, page.tab).catch((error: unknown) => fail(page, error))
      }
    },
    get browserPid() {
      return browserPid
    },
    async end() {
      if (checking !== undefined) clearInterval(checking)
      for (const page of [...pages.values()]) {
        page.isWatched = false
        if (page.unasked !== undefined) clearTimeout(page.unasked)
        page.watch?.answer(null)
        await close(page)
      }
      await endBrowser()
      await ending
      if (proxy !== undefined) (await proxy).close()
    },
  }
}
