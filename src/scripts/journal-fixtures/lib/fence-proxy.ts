// scripts/journal-fixtures/lib/fence-proxy.ts
//
// THE SEEDING BROWSER'S ONLY WAY OUT. The browser the seeding launches is
// given this proxy for everything, loopback included, and the proxy lets
// through exactly one origin: the dev shell it was told to seed. Anything
// else the page, a worker or the browser itself asks for (a font, a relay,
// another port on this machine, jwize's own hive on 4250) is answered 403
// here, on 127.0.0.1, and written down. It never leaves this process.
//
// A rule in the page (a route) would not be enough: a service worker's
// fetches and a WebSocket do not pass through it. The network does.
//
// ONE ORIGIN IS NOT ALWAYS ONE PLACE. The dev shell's own server forwards a
// few paths onward (hypercomb-dev/proxy.conf.cjs): `/anthropic` to
// api.anthropic.com, and `/claude-bridge-health*` to a probe of the claude
// bridge broker on 127.0.0.1:2401 / 2411, the broker that drives a live hive.
// A page asking its own origin for those would reach past the fence through
// the shell. So the fence refuses those paths on the one origin too
// (`refusePaths`), before the shell ever sees them.

import { createServer, request as httpRequest, type IncomingMessage, type Server } from 'node:http'
import { connect, type AddressInfo, type Socket } from 'node:net'
import type { Duplex } from 'node:stream'

export interface FenceTarget { readonly host: string; readonly port: number }

/** The paths the dev shell's server forwards past this machine or to the bridge broker
 *  (hypercomb-dev/proxy.conf.cjs). Refused on the seeded origin itself. */
export const DEV_SHELL_FORWARDED_PATHS: readonly string[] = ['/anthropic', '/claude-bridge-health']

export interface FenceOptions {
  /** Path prefixes refused on the allowed origin. A prefix matches the path itself, the path
   *  followed by `/`, `?` or `-` (so `/claude-bridge-health` covers `/claude-bridge-health-2411`). */
  readonly refusePaths?: readonly string[]
}

/** Is this path one of the refused prefixes? */
export function refusedPath(path: string, prefixes: readonly string[]): string {
  for (const prefix of prefixes) {
    if (path === prefix) return prefix
    if (path.startsWith(prefix) && /^[/?-]/.test(path.slice(prefix.length))) return prefix
  }
  return ''
}

export interface FenceProxy {
  /** `http://127.0.0.1:<port>`, as the browser's proxy setting takes it. */
  readonly server: string
  readonly port: number
  /** What was let through, counted. */
  readonly passed: { requests: number; tunnels: number }
  /** What was refused, each once: the origin asked for, and how. */
  readonly refused: readonly { readonly target: string; readonly how: 'request' | 'tunnel'; readonly times: number }[]
  stop(): Promise<void>
}

const sameHost = (a: string, b: string): boolean => a.toLowerCase().replace(/^\[|\]$/g, '') === b.toLowerCase().replace(/^\[|\]$/g, '')

/** `host:port` of a CONNECT line or a Host header. */
function hostPort(text: string, fallbackPort: number): FenceTarget {
  const value = text.trim()
  const bracket = /^\[([^\]]+)\](?::(\d+))?$/.exec(value)
  if (bracket) return { host: bracket[1] ?? '', port: Number(bracket[2] ?? fallbackPort) }
  const at = value.lastIndexOf(':')
  if (at > 0 && /^\d+$/.test(value.slice(at + 1))) return { host: value.slice(0, at), port: Number(value.slice(at + 1)) }
  return { host: value, port: fallbackPort }
}

export async function startFenceProxy(allowed: FenceTarget, options: FenceOptions = {}): Promise<FenceProxy> {
  const refusePaths = [...(options.refusePaths ?? [])]
  const passed = { requests: 0, tunnels: 0 }
  const refusals = new Map<string, { target: string; how: 'request' | 'tunnel'; times: number }>()
  const sockets = new Set<Socket | Duplex>()
  const allows = (target: FenceTarget): boolean => sameHost(target.host, allowed.host) && target.port === allowed.port
  const refuse = (target: string, how: 'request' | 'tunnel'): void => {
    const key = `${how} ${target}`
    const seen = refusals.get(key)
    if (seen) seen.times++
    else refusals.set(key, { target, how, times: 1 })
  }

  const server: Server = createServer((req: IncomingMessage, res) => {
    let url: URL
    try { url = new URL(req.url ?? '', `http://${req.headers.host ?? ''}`) } catch {
      res.writeHead(400, { 'content-type': 'text/plain' })
      res.end('[journal-fixtures] not a request this fence understands')
      return
    }
    const target: FenceTarget = { host: url.hostname, port: Number(url.port || (url.protocol === 'https:' ? 443 : 80)) }
    if (url.protocol !== 'http:' || !allows(target)) {
      refuse(url.origin, 'request')
      res.writeHead(403, { 'content-type': 'text/plain', connection: 'close' })
      res.end(`[journal-fixtures] the seeding reaches ${allowed.host}:${allowed.port} only; refused ${url.origin}`)
      return
    }
    const forwarded = refusedPath(url.pathname, refusePaths)
    if (forwarded) {
      refuse(`${url.origin}${forwarded}`, 'request')
      res.writeHead(403, { 'content-type': 'text/plain', connection: 'close' })
      res.end(`[journal-fixtures] ${url.origin}${forwarded} is forwarded by the shell past this machine; refused`)
      return
    }
    passed.requests++
    const headers = { ...req.headers }
    delete headers['proxy-connection']
    delete headers['proxy-authorization']
    const upstream = httpRequest({ host: allowed.host, port: allowed.port, method: req.method, path: `${url.pathname}${url.search}`, headers }, answer => {
      res.writeHead(answer.statusCode ?? 502, answer.headers)
      answer.pipe(res)
    })
    upstream.on('error', error => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' })
      res.end(`[journal-fixtures] ${allowed.host}:${allowed.port} did not answer: ${String((error as NodeJS.ErrnoException).code ?? error.message)}`)
    })
    req.pipe(upstream)
  })

  // A tunnel (CONNECT): how the browser reaches a WebSocket, or anything over TLS, through a proxy.
  // A tunnel to the one origin is passed whole (its bytes are not read): the forwarded paths
  // above are plain fetches, which never travel in a tunnel to an http origin.
  server.on('connect', (req: IncomingMessage, client: Duplex, head: Buffer) => {
    const target = hostPort(req.url ?? '', 443)
    if (!allows(target)) {
      refuse(`${target.host}:${target.port}`, 'tunnel')
      client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    passed.tunnels++
    const upstream = connect({ host: allowed.host, port: allowed.port }, () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (head.length) upstream.write(head)
      upstream.pipe(client)
      client.pipe(upstream)
    })
    sockets.add(upstream)
    const end = (): void => { upstream.destroy(); client.destroy(); sockets.delete(upstream) }
    upstream.on('error', end)
    client.on('error', end)
    upstream.on('close', end)
    client.on('close', end)
  })

  server.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)) })

  const port = await new Promise<number>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port))
  })

  return {
    server: `http://127.0.0.1:${port}`,
    port,
    passed,
    get refused() { return [...refusals.values()] },
    stop: () => new Promise<void>(resolve => {
      for (const socket of sockets) socket.destroy()
      server.close(() => resolve())
    }),
  }
}
