import { spawn } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Writable } from 'node:stream'
import { capture, inLoginShell } from './cmod/process.js'

export type Params = Readonly<Record<string, unknown>>

export type Tab = {
  send<Answer = unknown>(method: string, params?: Params): Promise<Answer>
  on(method: string, listener: (params: never) => void): void
  close(): Promise<void>
}

export type Browser = { readonly pid: number; open(): Promise<Tab>; end(): Promise<void> }

const commandNotFound = 127

/** Chrome on a Mac makes a folder here for each start, and leaves it. So it gets one place, deleted with the browser and before the next. */
const chromeFolder = (session: string) => join(tmpdir(), `${session}-chrome`)

/**
 * The person's own shell finds agent-browser, because this program's PATH leaves out the folders npm and Bun install into.
 * agent-browser gives the running browser the idle limit of each call, and that shell may set one, so every call turns it off: pages are drawn over CDP, which agent-browser never counts, and the last page ends the browser.
 */
async function agentBrowser(session: string, ...args: string[]): Promise<string> {
  const { exitCode, stdout, stderr } = await capture(await inLoginShell(['agent-browser', '--session', session, '--idle-timeout', '0', ...args]), { env: { ...process.env, MAC_CHROMIUM_TMPDIR: chromeFolder(session) } })
  if (exitCode === commandNotFound) throw new Error('needs agent-browser on this computer')
  if (exitCode !== 0) throw new Error(`agent-browser failed: ${(stderr.trim() || stdout.trim()).split('\n')[0] ?? ''}`)
  return stdout.trim()
}

/** agent-browser keeps a session when the program that asked for it is killed. So a shell of its own holds a pipe from this program, and closes the session once the pipe ends with no word. */
async function closeWithProgram(session: string): Promise<{ letGo(): void }> {
  const closing = await inLoginShell(['agent-browser', '--session', session, 'close'])
  const shell = spawn('/bin/sh', ['-c', '(read -r word || exec "$@") <&3 &', 'cmod', ...closing], { detached: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe'] })
  const pipe = shell.stdio[3] as Writable
  pipe.on('error', () => undefined)
  return { letGo: () => void pipe.end('ended\n') }
}

/** agent-browser's browser for `session` alone. It sends everything through the proxy on `proxyPort`, and `ended` hears an end nobody asked for. */
export async function startBrowser(session: string, proxyPort: number, ended: () => void): Promise<Browser> {
  const close = () => agentBrowser(session, 'close')
  await close()
  rmSync(chromeFolder(session), { recursive: true, force: true })
  mkdirSync(chromeFolder(session))
  const held = await closeWithProgram(session)
  const waiting = new Map<number, { done(value: never): void; fail(error: Error): void }>()
  const heard = new Map<string, (method: string, params: Params) => void>()
  let calls = 0
  let isEnding = false
  let socket: WebSocket

  const end = async () => {
    isEnding = true
    await close()
    held.letGo()
    rmSync(chromeFolder(session), { recursive: true, force: true })
  }

  const send = <Answer>(method: string, params: Params = {}, sessionId?: string): Promise<Answer> => {
    if (socket.readyState !== WebSocket.OPEN) return Promise.reject(new Error('The browser ended'))
    const id = ++calls
    return new Promise<Answer>((done, fail) => {
      waiting.set(id, { done: done as never, fail })
      socket.send(JSON.stringify({ id, method, params, ...(sessionId === undefined ? {} : { sessionId }) }))
    })
  }

  const read = (text: string) => {
    const message = JSON.parse(text) as { id?: number; result?: never; error?: { message: string }; method?: string; params?: Params; sessionId?: string }
    if (message.id === undefined) return heard.get(message.sessionId ?? '')?.(message.method ?? '', message.params ?? {})
    const call = waiting.get(message.id)
    waiting.delete(message.id)
    if (message.error === undefined) call?.done(message.result as never)
    else call?.fail(new Error(`The browser refused ${message.error.message}`))
  }

  try {
    await agentBrowser(session, '--headed', 'false', '--proxy', `http://127.0.0.1:${proxyPort}`, '--proxy-bypass', '<-loopback>', '--args', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp,--disable-quic,--disable-background-timer-throttling,--disable-extensions,--mute-audio', 'open', 'about:blank')
    socket = new WebSocket(await agentBrowser(session, 'get', 'cdp-url'))
    await new Promise<void>((done, fail) => {
      socket.onopen = () => done()
      socket.onerror = () => fail(new Error('The browser did not answer'))
    })
    socket.onmessage = ({ data }) => read(String(data))
    socket.onclose = () => {
      held.letGo()
      for (const { fail } of waiting.values()) fail(new Error('The browser ended'))
      waiting.clear()
      if (!isEnding) ended()
    }
  } catch (error) {
    await end()
    throw error
  }

  const { processInfo } = await send<{ processInfo: { type: string; id: number }[] }>('SystemInfo.getProcessInfo')

  return {
    pid: processInfo.find(({ type }) => type === 'browser')?.id ?? 0,
    end,
    async open() {
      const { browserContextId } = await send<{ browserContextId: string }>('Target.createBrowserContext', { disposeOnDetach: true })
      // On a Mac, agent-browser does nothing else for 5 s for each tab it sees, and it sees no hidden one. On Linux, Chrome never draws a hidden tab, and a tab costs agent-browser no time.
      const { targetId } = await send<{ targetId: string }>('Target.createTarget', { url: 'about:blank', browserContextId, hidden: process.platform === 'darwin' })
      const { sessionId } = await send<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true })
      const listeners = new Map<string, (params: never) => void>()
      heard.set(sessionId, (method, params) => listeners.get(method)?.(params as never))
      return {
        send: (method, params) => send(method, params, sessionId),
        on: (method, listener) => void listeners.set(method, listener),
        async close() {
          heard.delete(sessionId)
          // Chrome crashes a minute after a context ends with a hidden tab still in it.
          await send('Target.closeTarget', { targetId }).catch(() => undefined)
          await send('Target.disposeBrowserContext', { browserContextId }).catch(() => undefined)
        },
      }
    },
  }
}
