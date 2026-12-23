// scripts/journal-fixtures/lib/stand-in-shell.ts
//
// NOT A DEV SHELL. A one-page server on 127.0.0.1 whose page answers the calls
// the seeding makes (lib/stand-in-page.js), so the seeding itself can be run
// end to end in a real browser while no dev shell exists: the launch, the
// fence, the helper put into the page, each step waited for, the reload.
//
// What a run against it proves: the seeding's own machinery.
// What it does not prove: anything about the real shell. That proof is a
// seeding of a real dev shell (seed-hive.ts --origin ...).

import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { JOURNAL_MARK_TODAY, JOURNAL_TRAITS_TODAY, JOURNAL_VIEW } from '../fixture.js'
import { FIXTURES } from './paths.js'

/**
 * How the stand-in's journal is loaded (lib/stand-in-page.js):
 *   awake         today: the view and its word are there from the start
 *   asleep        after the carve: the word wakes when said, the view when the loader wakes it or it is entered
 *   asleep-enter  the same, with a loader that cannot wake a view: only entering it does
 *   absent        a shell without the journal
 */
export type StandInJournal = 'awake' | 'asleep' | 'asleep-enter' | 'absent'

export interface StandInShell {
  /** `http://127.0.0.1:<port>` */
  readonly origin: string
  readonly port: number
  /** Every request it was sent, as `METHOD path`. */
  readonly requests: readonly string[]
  stop(): Promise<void>
}

export interface StandInOptions {
  /** The traits its journal view declares. Default: today's ten. */
  readonly traits?: readonly string[]
  /** Other origins its page asks for, to be refused by the fence. Default: two on 127.0.0.2. */
  readonly strays?: readonly string[]
  /** How its journal is loaded. Default: awake, as today. */
  readonly journal?: StandInJournal
}

/** Loopback addresses that are not the shell's own origin and can never leave this machine. */
export const STAND_IN_STRAYS = ['http://127.0.0.2:49151/stray.png', 'ws://127.0.0.2:49151/socket'] as const

export async function startStandInShell(options: StandInOptions = {}): Promise<StandInShell> {
  const settings = {
    view: JOURNAL_VIEW,
    kind: JOURNAL_MARK_TODAY,
    traits: [...(options.traits ?? JOURNAL_TRAITS_TODAY)],
    strays: [...(options.strays ?? STAND_IN_STRAYS)],
    journal: options.journal ?? 'awake',
  }
  const source = readFileSync(join(FIXTURES, 'lib', 'stand-in-page.js'), 'utf8')
  if (source.split('__STAND_IN__').length !== 2) throw new Error('lib/stand-in-page.js must name its settings token exactly once')
  const script = source.replace('__STAND_IN__', () => JSON.stringify(settings))
  const page = `<!doctype html><meta charset="utf-8"><title>stand-in shell (not a hive)</title><body><script>${script}</script></body>`
  const requests: string[] = []
  const server = createServer((req, res) => {
    requests.push(`${req.method} ${req.url}`)
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      res.end(page)
      return
    }
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('the stand-in shell has one page')
  })
  const port = await new Promise<number>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port))
  })
  return {
    origin: `http://127.0.0.1:${port}`,
    port,
    requests,
    stop: () => new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections() }),
  }
}
