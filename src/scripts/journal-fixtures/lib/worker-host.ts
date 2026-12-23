// scripts/journal-fixtures/lib/worker-host.ts
//
// THE FIXTURE WORKER: the Cloudflare worker's own code
// (hypercomb-relay/blossom-worker/worker.js) answering over node:http, with
// in-memory stand-ins for its bindings. No Cloudflare, no wrangler, no network
// beyond loopback (lib/worker-bundle.ts fences its fetch).
//
// It is NAMED `localhost:<port>` and bound as the zone `localhost`, so a
// browser and the relay see a different origin from the relay's
// `127.0.0.1:<port>`. The same shape as essentials
// recipe/recipe-sharing.hosts.integration.spec.ts.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { memoryBucket, memoryNamespace, type MemoryBucket, type MemoryNamespace } from './memory-bindings.js'
import { nativeImport } from './native-import.js'
import { loadPortTable, refusedPort } from './ports.js'
import { bundleWorker, type WorkerBundle } from './worker-bundle.js'

export const WORKER_ZONE = 'localhost'

/**
 * A fixture-only path, answered before the worker's own code is asked: who holds this fixture
 * worker (lib/holder.ts). Only a worker started with a `holder` answers it; worker.js never sees
 * it, and none of worker.js's routes lives under `/.journal-fixture/`.
 */
export const HOLDER_PATH = '/.journal-fixture/holder'

export interface WorkerOptions {
  /** The port to listen on. 0 asks the system for one (specs). */
  readonly port: number
  /** The publisher bound to the zone (hex public key). */
  readonly publisher: string
  /** Keys the operator shares the host with: they store here too. */
  readonly friends?: readonly string[]
  /** More worker vars, laid over the fixture's own (SITE_BINDINGS, HOST_FRIENDS, AUTO_GRANT). */
  readonly vars?: Readonly<Record<string, string>>
  /** A bundle made earlier; made now when absent. */
  readonly bundle?: WorkerBundle
  /** Each request as one line: method, path, status. */
  readonly log?: (line: string) => void
  /** Who holds this worker, answered as JSON at HOLDER_PATH. Absent: the path is the worker's. */
  readonly holder?: () => unknown
}

export interface WorkerHost {
  readonly kind: 'worker'
  /** `http://localhost:<port>` */
  readonly origin: string
  /** The name another host follows it by: `localhost:<port>`. */
  readonly zone: string
  readonly port: number
  /** The loopback addresses it answers on. */
  readonly addresses: readonly string[]
  readonly bundle: WorkerBundle
  /** The stand-in bindings, for a harness to look into. */
  readonly bindings: { readonly CONTENT: MemoryBucket; readonly HIVES: MemoryNamespace; readonly GRANTS: MemoryNamespace }
  /** Fetches the worker tried that left loopback (refused, never sent). */
  readonly refused: readonly { url: string; why: string }[]
  /** Close the servers and wait for work the worker left running. */
  stop(): Promise<void>
}

interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: { waitUntil(work: Promise<unknown>): void; passThroughOnException(): void }): Promise<Response> }
  __setJournalFixtureFence(fence: { self: number[]; refused: { url: string; why: string }[] }): void
}

const HEX64 = /^[0-9a-f]{64}$/
let instances = 0

const listenOn = (server: Server, port: number, host: string): Promise<number> => new Promise((resolve, reject) => {
  const failed = (error: Error): void => reject(error)
  server.once('error', failed)
  const bound = (): void => {
    server.removeListener('error', failed)
    resolve((server.address() as AddressInfo).port)
  }
  // The address is written out at each call: a listen always names its bind address (doctrine.spec.ts).
  if (host === '::1') server.listen(port, '::1', bound)
  else server.listen(port, '127.0.0.1', bound)
})

const closed = (server: Server): Promise<void> => new Promise(resolve => {
  server.close(() => resolve())
  server.closeAllConnections?.()
})

export async function startWorker(options: WorkerOptions): Promise<WorkerHost> {
  if (options.port !== 0) {
    if (!Number.isInteger(options.port) || options.port < 1024 || options.port > 65535) throw new Error(`the fixture worker needs a real port; got ${options.port}`)
    const refusal = refusedPort(options.port, loadPortTable())
    if (refusal) throw new Error(`the fixture worker: ${refusal}`)
  }
  const publisher = options.publisher.toLowerCase()
  const friends = (options.friends ?? []).map(key => key.toLowerCase())
  if (!HEX64.test(publisher) || !friends.every(key => HEX64.test(key))) throw new Error('the fixture worker needs its publisher and friends as 64-hex public keys')

  const bundle = options.bundle ?? await bundleWorker()
  // A fresh instance of the module for each fixture worker: the worker keeps module-level
  // memory (binding caches, the once-a-minute pickup), and two hosts must not share it.
  const module = await nativeImport(`${pathToFileURL(bundle.file).href}?instance=${process.pid}-${++instances}-${Date.now()}`) as WorkerModule

  const bindings = { CONTENT: memoryBucket(), HIVES: memoryNamespace(), GRANTS: memoryNamespace() }
  const env = {
    SITE_BINDINGS: JSON.stringify({
      [WORKER_ZONE]: { title: 'Journal fixtures', lineage: 'cigar-journal', publishers: [{ pubkey: publisher, label: 'ben', primary: true }] },
    }),
    HOST_FRIENDS: friends.join(','),
    AUTO_GRANT: '0',
    ...(options.vars ?? {}),
    ...bindings,
  }

  const pending = new Set<Promise<unknown>>()
  const refused: { url: string; why: string }[] = []

  const answer = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const method = req.method ?? 'GET'
    if (options.holder && method === 'GET' && (req.url ?? '').split('?')[0] === HOLDER_PATH) {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      res.end(JSON.stringify(options.holder()))
      return
    }
    try {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const headers = new Headers()
      for (const [name, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) for (const one of value) headers.append(name, one)
        else if (value !== undefined) headers.set(name, value)
      }
      const body = method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks)
      const request = new Request(`http://${req.headers.host ?? `${WORKER_ZONE}:${port}`}${req.url ?? '/'}`, { method, headers, body })
      const response = await module.default.fetch(request, env, {
        waitUntil: work => { const tracked = Promise.resolve(work).catch(() => undefined).finally(() => pending.delete(tracked)); pending.add(tracked) },
        passThroughOnException: () => undefined,
      })
      let bytes: Buffer = Buffer.from(await response.arrayBuffer())
      const out: Record<string, string | string[]> = {}
      response.headers.forEach((value, name) => { if (name !== 'content-length' && name !== 'set-cookie') out[name] = value })
      const cookies = response.headers.getSetCookie?.() ?? []
      if (cookies.length) out['set-cookie'] = cookies
      // THE RUNTIME ENCODES: the worker hands back the stored bytes with `Content-Encoding: gzip`
      // and Cloudflare gzips them on the way out (worker.js gzipBlob). So does this, for a client
      // that takes gzip; for one that does not, the header goes and the bytes leave as they are.
      if (String(out['content-encoding'] ?? '').toLowerCase() === 'gzip') {
        if (/\bgzip\b/i.test(String(req.headers['accept-encoding'] ?? '')) && method !== 'HEAD' && bytes.length) bytes = gzipSync(bytes)
        else delete out['content-encoding']
      }
      res.writeHead(response.status, out)
      res.end(method === 'HEAD' ? undefined : bytes)
      options.log?.(`${method} ${(req.url ?? '/').slice(0, 140)} ${response.status}`)
    } catch (error) {
      options.log?.(`${method} ${(req.url ?? '/').slice(0, 140)} threw: ${String((error as Error)?.message ?? error)}`)
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain' })
      res.end('the fixture worker threw')
    }
  }

  // `localhost` reads as 127.0.0.1 to one client and ::1 to another, so it answers on both.
  // A machine with no IPv6 loopback answers on the one it has.
  const servers: Server[] = []
  const addresses: string[] = []
  const first = createServer((req, res) => { void answer(req, res) })
  let port: number
  try { port = await listenOn(first, options.port, '127.0.0.1') } catch (error) {
    throw new Error(`the fixture worker could not listen on 127.0.0.1:${options.port}: ${String((error as NodeJS.ErrnoException).code ?? error)}`)
  }
  servers.push(first)
  addresses.push(`127.0.0.1:${port}`)
  const second = createServer((req, res) => { void answer(req, res) })
  try {
    await listenOn(second, port, '::1')
    servers.push(second)
    addresses.push(`[::1]:${port}`)
  } catch (error) {
    const code = String((error as NodeJS.ErrnoException).code ?? error)
    if (code !== 'EADDRNOTAVAIL' && code !== 'EAFNOSUPPORT') {
      await closed(first)
      throw new Error(`the fixture worker holds 127.0.0.1:${port} and could not take [::1]:${port} (${code}); something else is there`)
    }
  }
  module.__setJournalFixtureFence({ self: [port], refused })

  let stopped = false
  return {
    kind: 'worker',
    origin: `http://${WORKER_ZONE}:${port}`,
    zone: `${WORKER_ZONE}:${port}`,
    port,
    addresses,
    bundle,
    bindings,
    refused,
    stop: async () => {
      if (stopped) return
      stopped = true
      await Promise.all(servers.map(closed))
      await Promise.race([Promise.allSettled([...pending]), new Promise(resolve => setTimeout(resolve, 5000))])
    },
  }
}
