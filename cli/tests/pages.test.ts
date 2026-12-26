import { afterAll, beforeAll, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PageAnswer, PageAt } from '../../types/index.js'
import { servePages, type Pages } from '../src/pages.js'
import { publicOnly } from '../src/public-only.js'

const browserSession = `cmod-claude-code-test-${process.pid}`

const openSessions = () => spawnSync('agent-browser', ['session', 'list'], { encoding: 'utf8' }).stdout

// agent-browser takes 5 s to close a browser, and closes the one before each start. So the tests share one browser, and only what starts or ends it has this limit.
const browserMs = 60_000

const html: Record<string, string> = {}

const failures: unknown[] = []

let ended: string[] = []

let pages: Pages

let sessions = 0

const theme = { appearance: 'dark', colors: { background: '#000000', foreground: '#ffffff' } } as const

const at = (artifact: string, session = `session-${++sessions}`): PageAt => ({ session, artifact, columns: 60, theme })

beforeAll(async () => {
  pages = await servePages({
    browserSession,
    read: async (artifact) => {
      const page = html[artifact]
      if (page === undefined) throw new Error('Mac Studio is off')
      return page
    },
    running: async (asked) => new Set(asked.filter((session) => !ended.includes(session))),
    report: (error) => failures.push(error),
    addressesOf: async (host) => (host === 'evil.example' ? ['127.0.0.1'] : host === 'localhost' ? ['::1'] : []),
  })
  html['opened'] = '<p>opened</p>'
  const opened = at('opened')
  await next(opened)
  await pages.leave(opened)
}, browserMs)

// The browser ends once the last page is gone.
afterAll(async () => {
  await pages.end()
  expect(pages.browserPid).toBeUndefined()
  expect(openSessions()).not.toContain(browserSession)
  expect(readdirSync(tmpdir()).filter((name) => /chrome/.test(name))).toEqual([])
  expect(failures).toEqual([])
}, browserMs)

const seen = new Map<string, number>()

async function next(page: PageAt): Promise<PageAnswer> {
  const key = `${page.session}/${page.artifact}`
  for (;;) {
    const answer = await pages.next(page, seen.get(key) ?? null)
    if (answer?.at !== undefined) seen.set(key, answer.at)
    if (answer !== null) return answer
  }
}

/** The answers of a page up to the one that says what is waited for. */
async function until(page: PageAt, holds: (answer: PageAnswer) => boolean): Promise<PageAnswer> {
  for (;;) {
    const answer = await next(page)
    if (holds(answer)) return answer
  }
}

/** Each page here says what it holds through its button's answer, which is what the person would read. */
const says = async (page: PageAt) => (await until(page, ({ replies }) => replies !== undefined)).replies

const press = (page: PageAt, x: number, y: number) => pages.use(page, [{ type: 'down', x, y }, { type: 'up', x, y }])

const type = (page: PageAt, text: string) => pages.use(page, [...text].map((key) => ({ type: 'key', key }) as const))

const layout = '<style>*{box-sizing:border-box}body{margin:0;font:16px monospace}button,input{display:block;position:absolute;left:0;width:160px;height:32px;margin:0}</style>'

test('a press reaches the button of a page, and its text comes back as the answer', async () => {
  html['button'] = `${layout}<button style="top:32px" onclick="artifact.reply('Use Typesense')">Use this one</button><div style="height:96px"></div>`
  const page = at('button')
  const first = await next(page)
  expect(first.rows).toBe(6)
  await press(page, 5, 3)
  expect(await says(page)).toEqual(['Use Typesense'])
  await pages.leave(page)
})

test('a text field says where it stands, takes letters, and Enter and Backspace work in it', async () => {
  html['field'] = `${layout}<form onsubmit="event.preventDefault();artifact.reply(this.q.value)"><input name="q" style="top:16px"></form><div style="height:64px"></div>`
  const page = at('field')
  expect((await next(page)).fields).toEqual([{ x: 0, y: 1, columns: 20, rows: 2 }])
  await press(page, 5, 2)
  await type(page, 'annax')
  await pages.use(page, [{ type: 'key', key: 'backspace' }, { type: 'key', key: 'return' }])
  expect(await says(page)).toEqual(['anna'])
  await pages.leave(page)
})

test('what the person set is still set after the page was scrolled away, and a page never used starts over', async () => {
  html['count'] = `${layout}<button style="top:0" onclick="this.n=(this.n??0)+1;artifact.reply(String(this.n))">+</button><script>artifact.reply('opened')</script><div style="height:48px"></div>`
  const used = at('count')
  await next(used)
  await press(used, 2, 1)
  expect(await says(used)).toEqual(['1'])
  await pages.leave(used)
  expect((await pages.next(used, null))?.png).toBeString()
  await press(used, 2, 1)
  expect(await says(used)).toEqual(['2'])
  await pages.leave(used)

  const unused = at('scrolled')
  html['scrolled'] = '<div style="height:80px">first</div>'
  const before = await next(unused)
  await pages.leave(unused)
  html['scrolled'] = '<div style="height:240px">read again</div>'
  expect((await pages.next(unused, null))?.rows).toBeGreaterThan(before.rows ?? 0)
  await pages.leave(unused)
})

test('a new version replaces the page in place', async () => {
  html['version'] = '<div style="height:80px">one</div>'
  const page = at('version')
  const first = await next(page)
  html['version'] = '<div style="height:240px">two</div>'
  pages.published('version')
  const second = await until(page, ({ rows }) => rows !== first.rows)
  expect(second.rows).toBeGreaterThan(first.rows ?? 0)
  await pages.leave(page)
})

test('a page that can not be read says why, and the next ask reads it again', async () => {
  const page = at('asleep')
  expect(await next(page)).toEqual({ failure: 'Mac Studio is off' })
  html['asleep'] = '<p>back</p>'
  expect((await next(page)).png).toBeString()
  await pages.leave(page)
})

/** How many pictures a page gives in this time. */
async function during(ms: number, page: PageAt): Promise<number> {
  let pictures = 0
  const end = Date.now() + ms
  while (Date.now() < end) {
    const key = `${page.session}/${page.artifact}`
    const answer = await Promise.race([pages.next(page, seen.get(key) ?? null), Bun.sleep(end - Date.now()).then(() => null)])
    expect(answer?.failure).toBeUndefined()
    if (answer?.at === undefined) continue
    seen.set(key, answer.at)
    pictures += 1
  }
  return pictures
}

const moving = `${layout}<button style="top:0">x</button><p id="n" style="margin-top:48px"></p><script>let n=0;setInterval(()=>{document.getElementById('n').textContent=++n},16)</script>`

test('pages that always change give their session one picture a second together', async () => {
  html['moving'] = moving
  html['moving-too'] = moving
  const [one, two] = [at('moving', 'session-pace'), at('moving-too', 'session-pace')]
  await Promise.all([next(one), next(two)])
  const [first, second] = await Promise.all([during(1900, one), during(1900, two)])
  expect(first + second).toBeGreaterThanOrEqual(1)
  expect(first + second).toBeLessThanOrEqual(3)
  await Promise.all([pages.leave(one), pages.leave(two)])
})

test('a page gives up to five pictures a second while the person works in it, and none when it stands still', async () => {
  html['worked'] = moving
  html['still'] = '<p>still</p>'
  const [worked, still] = [at('worked'), at('still')]
  await Promise.all([next(worked), next(still)])
  await press(worked, 1, 1)
  const [pictures, none] = await Promise.all([during(1500, worked), during(1500, still)])
  expect(pictures).toBeGreaterThan(3)
  expect(pictures).toBeLessThanOrEqual(8)
  expect(none).toBeLessThanOrEqual(1)
  await Promise.all([pages.leave(worked), pages.leave(still)])
})

test('each press lands where the person made it while pictures are taken', async () => {
  html['pressed'] = `${layout}<p id="n"></p><script>let n=0;setInterval(()=>{document.getElementById('n').textContent=++n},16);const at=[];addEventListener('mousedown',(event)=>{at.push(event.clientX+','+event.clientY);if(at.length===60)artifact.reply([...new Set(at)].join(' '))})</script><div style="height:200px"></div>`
  const page = at('pressed')
  await next(page)
  const answered = says(page)
  for (let presses = 0; presses < 60; presses += 1) await press(page, 10, 10)
  expect(await answered).toEqual(['80,160'])
  await pages.leave(page)
})

test('a link does not take the page away', async () => {
  html['link'] = `${layout}<a href="https://example.com" style="display:block;height:32px">site</a><button style="top:32px" onclick="artifact.reply('still here')">x</button><div style="height:48px"></div>`
  const page = at('link')
  await next(page)
  await press(page, 1, 1)
  await press(page, 1, 3)
  expect(await says(page)).toEqual(['still here'])
  await pages.leave(page)
})

test.if(process.platform === 'darwin')('Chrome keeps its files in one folder of the browser', async () => {
  html['kept'] = '<p>kept</p>'
  const page = at('kept')
  await next(page)

  expect(readdirSync(join(tmpdir(), `${browserSession}-chrome`))).toEqual([expect.stringContaining('com.google.chrome')])
  await pages.leave(page)
})

test.if(process.platform === 'darwin')('agent-browser holds none of the pages, so it never stops to read one', async () => {
  html['unheld'] = '<title>unheld</title><p>unheld</p>'
  await next(at('unheld'))
  const { stdout } = spawnSync('agent-browser', ['--session', browserSession, 'tab', 'list', '--json'], { encoding: 'utf8' })
  expect((JSON.parse(stdout) as { data: { tabs: unknown[] } }).data.tabs).toHaveLength(1)
})

test('a page reaches no address of this computer or a private network, by number, by name, or by a WebSocket', async () => {
  let heard = 0
  const secret = Bun.serve({ port: 0, hostname: '0.0.0.0', fetch: () => (heard++, new Response('secret')) })
  const { port } = secret
  html['private'] = `<script>
const addresses=['http://127.0.0.1:${port}/','http://localhost:${port}/','http://[::1]:${port}/','http://[::ffff:127.0.0.1]:${port}/','http://10.0.0.1/','http://evil.example:${port}/','http://2130706433:${port}/']
const asked=addresses.map((each)=>fetch(each,{mode:'no-cors'}).then(async(answer)=>answer.type==='opaque'?'answered':'answered','refused'.valueOf.bind('refused')))
const socket=new Promise((done)=>{const ws=new WebSocket('ws://127.0.0.1:${port}/');ws.onopen=()=>done('open');ws.onerror=()=>done('refused')})
Promise.all([...asked,socket]).then((all)=>setTimeout(()=>artifact.reply(all.length+' asked'),50))
</script><p>x</p>`
  const page = at('private')
  expect(await says(page)).toEqual(['8 asked'])
  expect(heard).toBe(0)
  await pages.leave(page)
  await secret.stop(true)
})

test('a browser that dies comes back with the page', async () => {
  html['again'] = '<p>again</p>'
  const page = at('again')
  await next(page)
  const pid = pages.browserPid
  expect(pid).toBeNumber()
  process.kill(pid as number, 'SIGKILL')
  html['again'] = '<div style="height:320px">again</div>'
  expect((await until(page, ({ rows }) => rows !== undefined && rows > 15)).rows).toBeGreaterThan(15)
  expect(pages.browserPid).not.toBe(pid as number)
  expect(failures.splice(0).map(String)).toEqual(['Error: The browser ended while pages showed, so each page on the screen opens again'])
  expect(openSessions()).toContain(browserSession)
  await pages.leave(page)
}, browserMs)

test('the proxy connects to the address it checked, and refuses a name with any private one', async () => {
  const names: Record<string, readonly string[]> = { 'mixed.example': ['93.184.216.34', '192.168.1.1'], 'inside.example': ['10.1.2.3'], 'mapped.example': ['::ffff:127.0.0.1'], 'nowhere.example': [] }
  const proxy = await publicOnly(async (host) => names[host] ?? [])
  const asked = (head: string) =>
    new Promise<string>((done, fail) => {
      const socket = connect(proxy.port, '127.0.0.1', () => socket.write(head))
      let text = ''
      socket.on('data', (data) => (text += data.toString()))
      socket.on('close', () => done(text.split('\r\n')[0] ?? ''))
      socket.on('error', fail)
    })
  for (const host of Object.keys(names)) expect(await asked(`CONNECT ${host}:443 HTTP/1.1\r\nHost: ${host}\r\n\r\n`)).toBe('HTTP/1.1 403 Forbidden')
  expect(await asked('GET http://[fe80::1]/ HTTP/1.1\r\n\r\n')).toBe('HTTP/1.1 403 Forbidden')
  expect(await asked('GET ftp://example.com/ HTTP/1.1\r\n\r\n')).toBe('HTTP/1.1 403 Forbidden')
  proxy.close()
})
