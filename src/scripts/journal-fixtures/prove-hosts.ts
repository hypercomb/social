// scripts/journal-fixtures/prove-hosts.ts
//
// One command that proves the two fixture hosts:
//
//   1. the seat's relay and worker ports are free,
//   2. both hosts start, on loopback only,
//   3. a journal:entry row posted to the worker is read back from the relay's
//      origin (the reading is spelled out in lib/host-proof.ts),
//   4. both hosts stop, and both ports are free again.
//
//   npx tsx scripts/journal-fixtures/prove-hosts.ts               seat W0-15: relay 4401, worker 4601
//   npx tsx scripts/journal-fixtures/prove-hosts.ts --seat W1-07  another seat's ports
//   ... --json                                                    the report as JSON
//
// Exit 0 only when every check held. The report is also written to
// <repo>/.tmp/W0-15/reports/prove-hosts-<ordinal>.json.

import { writeFileSync } from 'node:fs'
import { readArgs, runMain } from './lib/args.js'
import { proveRowAcrossHosts, type ProofCheck } from './lib/host-proof.js'
import { runDir, startFixtureHosts } from './lib/hosts.js'
import { fixtureKeys } from './lib/keys.js'
import { scratchFile, shown } from './lib/paths.js'
import { loadPortTable, portsOfSeat, probePort } from './lib/ports.js'

runMain(async () => {
  const args = readArgs()
  const table = loadPortTable()
  const seat = portsOfSeat(args.value('seat', 'W0-15')!, table)
  const { keys } = fixtureKeys()
  const checks: ProofCheck[] = []
  const notes: string[] = []
  const check = (name: string, ok: boolean, detail: string): void => { checks.push({ name, ok, detail }) }
  const quiet = args.has('json')
  const say = (line: string): void => { if (!quiet) console.log(line) }

  for (const role of ['relay', 'worker'] as const) {
    const state = await probePort(seat[role], table)
    check(`port ${seat[role]} (${role}) is free before the start`, state.state === 'free', state.state === 'free' ? 'free' : state.why)
  }

  let started = false
  if (checks.every(one => one.ok)) {
    const startedAt = Date.now()
    const hosts = await startFixtureHosts({ relayPort: seat.relay, workerPort: seat.worker, keys, dir: runDir(seat.ordinal) })
    started = true
    try {
      check('the relay child started and answers', !hosts.relay.exited(), `${hosts.relay.origin} (pid ${hosts.relay.pid}), bound 127.0.0.1 only`)
      check('the worker started and answers', true, `${hosts.worker.origin} on ${hosts.worker.addresses.join(' and ')}`)
      notes.push(`both hosts were up ${Date.now() - startedAt} ms after the start`)
      notes.push(`the worker's @noble/curves came from: ${hosts.worker.bundle.curves} (${shown(hosts.worker.bundle.curvesFile)})`)
      const proof = await proveRowAcrossHosts(hosts, keys)
      checks.push(...proof.checks)
      notes.push(...proof.notes)
      check('neither host tried to leave loopback', hosts.relay.refused.length === 0 && hosts.worker.refused.length === 0,
        `refused connections: relay ${hosts.relay.refused.length}, worker ${hosts.worker.refused.length}`)
    } finally {
      let stopSaid = 'both stopped'
      try { await hosts.stop() } catch (error) { stopSaid = String((error as Error).message ?? error) }
      check('both hosts stopped', stopSaid === 'both stopped' && hosts.relay.exited(), stopSaid)
    }
  }
  if (started) {
    for (const role of ['relay', 'worker'] as const) {
      const state = await probePort(seat[role], table)
      check(`port ${seat[role]} (${role}) is free again after the stop`, state.state === 'free', state.state === 'free' ? 'free' : state.why)
    }
  }

  const ok = checks.length > 2 && checks.every(one => one.ok)
  const report = { ok, seat, at: new Date().toISOString(), checks, notes }
  const file = scratchFile('reports', `prove-hosts-${seat.ordinal}.json`)
  writeFileSync(file, JSON.stringify(report, null, 2) + '\n')

  if (quiet) console.log(JSON.stringify(report, null, 2))
  else {
    say(`Fixture hosts, seat ${seat.seat} (ordinal ${seat.ordinal}): relay http://127.0.0.1:${seat.relay}, worker http://localhost:${seat.worker}`)
    for (const one of checks) say(`  ${one.ok ? 'ok  ' : 'FAIL'} ${one.name}\n         ${one.detail}`)
    for (const note of notes) say(`  note ${note}`)
    say(`${ok ? 'PROVED' : 'NOT PROVED'}: ${checks.filter(one => one.ok).length} of ${checks.length} checks held. Report: ${shown(file)}`)
  }
  return ok ? 0 : 1
})
