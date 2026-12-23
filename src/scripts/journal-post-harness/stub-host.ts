// scripts/journal-post-harness/stub-host.ts
//
// A STUB HOST FOR THE PHONE POST PAGE, on 127.0.0.1 only. It answers what
// the page asks of its own origin, the way the open-entries protocol says
// (documentation/open-entry-pools.md), and keeps the rest out:
//
//   GET  /                      the page: the bundle, and the room's code in `#hc-code`
//   GET  /post.js               the bundle
//   GET  /<sig>                 the opening record and the journal's form
//   GET  /<A>/?by=<P>&until=<T> the listing: 200, `X-Entries-State: open`, `X-Host-Time`
//   GET  /<A>/<name>            a member
//   PUT  /<A>/<name>            201 for a member of this pool by that name, kept;
//                               200 for one already kept; 400 for anything else
//
// Everything else is 404. The real host's rules (the stamp window, the 8 per
// key, the size) are not stood in for here: post-worker.integration.spec.ts
// runs the page against the real worker for those.

import { createServer, type Server } from 'node:http'
import { pathToFileURL } from 'node:url'
import { bundlePage, bundleRoom } from './bundle-post.js'

type RoomModule = typeof import('./room-seed.js')

export interface StubHost {
  readonly origin: string
  /** What was asked, in order: `METHOD path status`. */
  readonly log: readonly string[]
  stop(): Promise<void>
}

const SIG = /^[0-9a-f]{64}$/

export async function startStub(port: number): Promise<StubHost> {
  const script = await bundlePage()
  const room = await import(pathToFileURL(await bundleRoom()).href) as RoomModule
  const nowSeconds = (): number => Math.floor(Date.now() / 1000)
  const made = await room.makeRoom(nowSeconds())
  const code = JSON.stringify({ record: made.record, nonce: made.nonce }).replace(/</g, '\\u003c')
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Post</title></head>'
    + `<body><script id="hc-code" type="application/json">${code}</script><script src="/post.js"></script></body></html>`
  const log: string[] = []

  const server: Server = createServer((req, res) => {
    void (async () => {
      const method = req.method ?? 'GET'
      const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`)
      const send = (status: number, body: string | Uint8Array, headers: Record<string, string> = {}): void => {
        log.push(`${method} ${url.pathname}${url.search} ${status}`)
        res.writeHead(status, { 'cache-control': 'no-store', ...headers })
        res.end(body)
      }
      const parts = url.pathname.split('/')
      if (method === 'GET' && url.pathname === '/') return send(200, html, { 'content-type': 'text/html; charset=utf-8' })
      if (method === 'GET' && url.pathname === '/post.js') return send(200, script, { 'content-type': 'text/javascript; charset=utf-8' })
      if (parts[1] === made.address && parts.length === 3) {
        const name = parts[2] ?? ''
        if (method === 'GET' && name === '') {
          if (url.searchParams.get('by') !== made.by || url.searchParams.get('until') !== String(made.until)) return send(404, 'not here')
          return send(200, [...made.members.keys()].join('\n'), {
            'content-type': 'text/plain; charset=utf-8', 'X-Entries-State': 'open', 'X-Host-Time': String(nowSeconds()),
          })
        }
        if (method === 'GET' && made.members.has(name)) return send(200, made.members.get(name)!, { 'content-type': 'application/json' })
        if (method === 'PUT' && SIG.test(name)) {
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const body = new Uint8Array(Buffer.concat(chunks))
          if (made.members.has(name)) return send(200, `member ${name}`, { 'X-Reason': `member ${name}` })
          if (!await room.isMemberOf(body, made.pool, name)) return send(400, 'not a member of this pool', { 'X-Reason': 'not a member of this pool' })
          made.members.set(name, body)
          return send(201, `member ${name}`, { 'X-Reason': `member ${name}` })
        }
      }
      if (method === 'GET' && SIG.test(parts[1] ?? '') && parts.length === 2 && made.atoms.has(parts[1]!)) {
        return send(200, made.atoms.get(parts[1]!)!, { 'content-type': 'application/json' })
      }
      send(404, 'not here')
    })().catch(error => { if (!res.headersSent) { res.writeHead(500); res.end(String(error)) } })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve())
  })
  return {
    origin: `http://127.0.0.1:${port}`,
    log,
    stop: () => new Promise(resolve => { server.close(() => resolve()); server.closeAllConnections?.() }),
  }
}
