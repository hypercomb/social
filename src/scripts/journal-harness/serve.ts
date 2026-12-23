// scripts/journal-harness/serve.ts
//
// THE BUNDLE, SERVED ON LOOPBACK. A static server over the bundle folder,
// bound to 127.0.0.1 and nothing else, on port 4352.
//
// The no-eval page is served under the content security policy the visitor
// hosts serve (hypercomb-relay/blossom-worker/worker.js `serveVisitorAsset`):
// no 'unsafe-eval', so a Pixi that tried to write code at run time would be
// refused there exactly as it is on a real host. The eval page has no policy,
// like the dev shell.
//
// To look at the scene by hand:
//   npx tsx scripts/journal-harness/serve.ts          (from src/)
//   http://127.0.0.1:4352/eval.html?fixture=default

import { createServer, type Server } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { pageOf, writeBundles } from './bundle-journal.js'
import { BUNDLE_DIR, HOST, PORT } from './paths.js'

/** What a published host sends with a visitor's page. Kept word for word. */
export const VISITOR_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; "
  + "img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; "
  + "worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'"

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
}

export interface Served {
  readonly url: string
  close(): Promise<void>
}

/** Serve a bundle folder. Rejects when the port is taken: the harness never
 *  moves to another port by itself. */
export function serveBundle(dir: string = BUNDLE_DIR, port: number = PORT): Promise<Served> {
  const server: Server = createServer((request, response) => {
    const name = decodeURIComponent((request.url ?? '/').split('?')[0]!).replace(/^\/+/, '')
    // Flat folder: a name with a slash, or one that climbs, is not ours.
    const file = /^[\w.-]+$/.test(name) && !name.startsWith('.') ? resolve(dir, name) : ''
    if (request.method !== 'GET' || !file || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end('not found')
      return
    }
    const headers: Record<string, string> = {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    }
    if (name === pageOf('noeval')) headers['Content-Security-Policy'] = VISITOR_POLICY
    response.writeHead(200, headers)
    response.end(readFileSync(file))
  })
  return new Promise((done, fail) => {
    server.once('error', error => {
      fail(new Error(`journal-harness: could not serve on ${HOST}:${port} (${(error as NodeJS.ErrnoException).code ?? error.message}); is another run still up?`))
    })
    // The bind address is written out here, not read from a name: the
    // doctrine ratchet "no listener binds every interface by default" reads
    // this call as text and passes only a literal (serve.spec.ts holds it to
    // HOST, which the addresses below are made with).
    server.listen(port, '127.0.0.1', () => {
      const bound = server.address()
      done({
        // The port actually bound: the spec asks for any free one (0).
        url: `http://${HOST}:${typeof bound === 'object' && bound ? bound.port : port}`,
        close: () => new Promise<void>(closed => {
          server.closeAllConnections()
          server.close(() => closed())
        }),
      })
    })
  })
}

// Run by itself: build, serve, and stay up until interrupted.
if (process.argv[1] && /[\\/]serve\.ts$/.test(process.argv[1])) {
  void (async () => {
    await writeBundles()
    const served = await serveBundle()
    console.log(`journal harness: ${served.url}/${pageOf('eval')}?fixture=default`)
    console.log(`                 ${served.url}/${pageOf('noeval')}?fixture=default   (no eval allowed)`)
    console.log('Ctrl+C stops it.')
    const stop = (): void => { void served.close().then(() => process.exit(0)) }
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)
  })().catch(error => { console.error(error instanceof Error ? error.message : error); process.exit(1) })
}
