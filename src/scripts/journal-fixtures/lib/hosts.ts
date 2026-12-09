// scripts/journal-fixtures/lib/hosts.ts
//
// THE TWO FIXTURE HOSTS, started and stopped together.
//
//   relay   hypercomb-relay/relay.js as a child, on http://127.0.0.1:<relay port>
//           writer (its operator): ana.  Participants live on its socket may upload.
//   worker  blossom-worker/worker.js over node:http, on http://localhost:<worker port>
//           zone `localhost`, bound publisher: ben.  Friends: ana and cleo.
//
// Two origins, two kinds of host, the same three keys every run. Nothing of
// either survives outside the scratch root; the worker holds everything in
// memory and forgets it when it stops.

import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { keyNamed, type FixtureKey } from './keys.js'
import { isScratch, scratch } from './paths.js'
import { requireFree } from './ports.js'
import { startRelay, type RelayHost } from './relay-host.js'
import { startWorker, type WorkerHost } from './worker-host.js'
import type { WorkerBundle } from './worker-bundle.js'

export interface HostsOptions {
  readonly relayPort: number
  readonly workerPort: number
  /** The three fixture keys. */
  readonly keys: readonly FixtureKey[]
  /** A folder under the scratch root for this pair: the relay's content dir and logs go here. */
  readonly dir: string
  /** Start the relay's content dir empty. Default true: a fixture starts from nothing. */
  readonly fresh?: boolean
  readonly carryTtlMs?: number
  readonly bundle?: WorkerBundle
  readonly log?: (line: string) => void
  /** Who holds the pair, answered by the worker at HOLDER_PATH (lib/holder.ts). */
  readonly holder?: () => unknown
}

export interface FixtureHosts {
  readonly relay: RelayHost
  readonly worker: WorkerHost
  /** Stop both, then confirm both ports are free again. Throws when one is not. */
  stop(): Promise<void>
}

/** A port the system is not using right now, for a spec. Outside every range of the table. */
export const freePort = (): Promise<number> => new Promise((resolve, reject) => {
  const server = createServer()
  server.once('error', reject)
  server.listen(0, '127.0.0.1', () => {
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    server.close(() => resolve(port))
  })
})

export async function startFixtureHosts(options: HostsOptions): Promise<FixtureHosts> {
  if (!isScratch(options.dir)) throw new Error(`fixture hosts keep their files only under the ignored scratch root; ${options.dir} is not there`)
  const ana = keyNamed(options.keys, 'ana')
  const ben = keyNamed(options.keys, 'ben')
  const cleo = keyNamed(options.keys, 'cleo')

  await requireFree(options.relayPort, 'the fixture relay')
  await requireFree(options.workerPort, 'the fixture worker')

  const contentDir = join(options.dir, 'relay-content')
  if (options.fresh !== false) {
    rmSync(contentDir, { recursive: true, force: true })
    rmSync(join(options.dir, 'relay.log'), { force: true })
  }

  const worker = await startWorker({
    port: options.workerPort,
    publisher: ben.pubkey,
    friends: [ana.pubkey, cleo.pubkey],
    bundle: options.bundle,
    log: options.log ? line => options.log?.(`worker  ${line}`) : undefined,
    holder: options.holder,
  })
  let relay: RelayHost
  try {
    relay = await startRelay({
      port: options.relayPort,
      contentDir,
      writers: [ana.pubkey],
      carryTtlMs: options.carryTtlMs,
      logFile: join(options.dir, 'relay.log'),
    })
  } catch (error) {
    await worker.stop().catch(() => undefined)
    throw error
  }

  let stopped = false
  return {
    relay,
    worker,
    stop: async () => {
      if (stopped) return
      stopped = true
      const failures: string[] = []
      await relay.stop().catch(error => failures.push(String((error as Error).message ?? error)))
      await worker.stop().catch(error => failures.push(String((error as Error).message ?? error)))
      // A port is free again only when nothing answers on it and it can be bound.
      for (const [what, port] of [['the fixture relay', relay.port], ['the fixture worker', worker.port]] as const) {
        await requireFree(port, `${what} after its stop`).catch(error => failures.push(String((error as Error).message ?? error)))
      }
      if (failures.length) throw new Error(failures.join('; '))
    },
  }
}

/** The folder a seat's pair of hosts keeps its files in: `<scratch>/run/<ordinal>/`. */
export const runDir = (ordinal: number): string => scratch('run', String(ordinal))
