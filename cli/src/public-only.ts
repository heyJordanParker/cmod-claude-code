import { lookup } from 'node:dns/promises'
import { BlockList, connect, createServer, isIP, type Server, type Socket } from 'node:net'

const privateAddresses = new BlockList()

for (const [address, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) privateAddresses.addSubnet(address, bits, 'ipv4')

for (const [address, bits] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]] as const) privateAddresses.addSubnet(address, bits, 'ipv6')

export const isPrivate = (address: string): boolean => privateAddresses.check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4')

export type Addresses = (host: string) => Promise<readonly string[]>

const systemAddresses: Addresses = async (host) => (await lookup(host, { all: true })).map(({ address }) => address)

const headBytesMax = 64 * 1024

type Asked = { readonly host: string; readonly port: number; readonly isTunnel: boolean; readonly head: string }

/** What a proxy request asks for. A plain request goes on as its server expects it, and ends its connection, so the next one is checked again. */
function askedOf(head: string): Asked | undefined {
  const [first = '', ...headers] = head.split('\r\n')
  const [method = '', target = ''] = first.split(' ')
  const isTunnel = method === 'CONNECT'
  const url = URL.canParse(isTunnel ? `https://${target}` : target) ? new URL(isTunnel ? `https://${target}` : target) : undefined
  if (url === undefined || (!isTunnel && url.protocol !== 'http:')) return undefined
  const kept = headers.filter((line) => !/^(?:proxy-)?connection:/i.test(line))
  return {
    host: url.hostname.replace(/^\[|\]$/g, ''),
    port: Number(url.port) || (isTunnel ? 443 : 80),
    isTunnel,
    head: `${method} ${url.pathname}${url.search} HTTP/1.1\r\n${kept.join('\r\n')}\r\nConnection: close\r\n\r\n`,
  }
}

async function publicAddressOf(host: string, addressesOf: Addresses): Promise<string | undefined> {
  const found = isIP(host) === 0 ? await addressesOf(host).catch(() => []) : [host]
  return found.some(isPrivate) ? undefined : found[0]
}

async function answer(socket: Socket, head: string, rest: Buffer, addressesOf: Addresses): Promise<void> {
  const asked = askedOf(head)
  const address = asked === undefined ? undefined : await publicAddressOf(asked.host, addressesOf)
  if (asked === undefined || address === undefined) return void socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
  const out = connect(asked.port, address, () => {
    if (asked.isTunnel) socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    else out.write(asked.head)
    if (rest.length > 0) out.write(rest)
    socket.pipe(out)
    out.pipe(socket)
  })
  out.on('error', () => socket.destroy())
  out.on('close', () => socket.destroy())
  socket.on('close', () => out.destroy())
}

/** A proxy on this computer that connects only to public addresses, and to the very address it checked, so a name can't change to a private one in between. */
export async function publicOnly(addressesOf: Addresses = systemAddresses): Promise<{ readonly port: number; close(): void }> {
  const open = new Set<Socket>()
  const server: Server = createServer((socket) => {
    open.add(socket)
    socket.on('close', () => open.delete(socket))
    socket.on('error', () => socket.destroy())
    let held = Buffer.alloc(0)
    const read = (data: Buffer) => {
      held = Buffer.concat([held, data])
      const end = held.indexOf('\r\n\r\n')
      if (end < 0) return held.length > headBytesMax ? void socket.destroy() : undefined
      socket.off('data', read)
      socket.pause()
      void answer(socket, held.subarray(0, end).toString('latin1'), held.subarray(end + 4), addressesOf)
    }
    socket.on('data', read)
  })
  await new Promise<void>((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done))
  const at = server.address()
  if (at === null || typeof at === 'string') throw new Error('The proxy for artifact pages got no port.')
  return {
    port: at.port,
    close() {
      server.close()
      for (const socket of open) socket.destroy()
    },
  }
}
