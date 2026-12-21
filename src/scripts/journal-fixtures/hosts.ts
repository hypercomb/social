// scripts/journal-fixtures/hosts.ts
//
// Start and stop the two fixture hosts of a seat.
//
//   npx tsx scripts/journal-fixtures/hosts.ts start  --seat W0-15   start both in the background, return when both answer
//   npx tsx scripts/journal-fixtures/hosts.ts status --seat W0-15   are they up, where, since when
//   npx tsx scripts/journal-fixtures/hosts.ts stop   --seat W0-15   stop both, return when both ports are free
//   npx tsx scripts/journal-fixtures/hosts.ts run    --seat W0-15   the same pair in the foreground, until Ctrl+C
//
// A seat is a package id or an ordinal of ports.json; its relay answers on
// http://127.0.0.1:<4400+n>, its worker on http://localhost:<4600+n>. `start`
// begins with nothing held: the relay's content dir is emptied and the worker
// keeps everything in memory. `--keep` starts the relay on the content it had.
//
// Files (state, beat, logs, the relay's content) live in <repo>/.tmp/W0-15/run/<n>/.
//
// WHO IS UP IS PROVED, NEVER GUESSED FROM A PID (lib/holder.ts). The state file
// can outlive its holder and Windows reuses pids quickly, so the holder is
// counted as up only when the seat's own worker port answers with the nonce it
// wrote, and it is killed only when it was so proved and is still beating with
// that nonce. A state nobody proves is removed as stale; no process is killed
// on a pid alone, and the relay child is never killed by its pid at all (it
// ends when its holder goes).

import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readArgs, runMain, type Args } from './lib/args.js'
import {
  clearRun, holderAnswers, proveHolder, readState, startBeat, stateFile, stopFile, stopHolder,
  type HolderAnswer, type HostsState,
} from './lib/holder.js'
import { runDir, startFixtureHosts } from './lib/hosts.js'
import { fixtureKeys } from './lib/keys.js'
import { FIXTURES, ROOT, shown } from './lib/paths.js'
import { loadPortTable, portsOfSeat, probePort, type SeatPorts } from './lib/ports.js'

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

const portsFree = async (seat: SeatPorts): Promise<{ relay: boolean; worker: boolean }> => {
  const table = loadPortTable()
  return {
    relay: (await probePort(seat.relay, table)).state === 'free',
    worker: (await probePort(seat.worker, table)).state === 'free',
  }
}

const describe = (state: HostsState): string[] => [
  `  relay   ${state.relay.origin}   (follow it as ${state.relay.zone}; writer: ana; child pid ${state.relay.pid})`,
  `  worker  ${state.worker.origin}   (follow it as ${state.worker.zone}; zone localhost, publisher: ben, friends: ana, cleo)`,
  `  held by pid ${state.pid} since ${state.started}`,
]

/** The pair in this process, until asked to stop. */
async function run(seat: SeatPorts, args: Args): Promise<number> {
  const dir = runDir(seat.ordinal)
  const log = (line: string): void => {
    const stamped = `${new Date().toISOString()} ${line}`
    if (args.has('background')) { try { appendFileSync(join(dir, 'hosts.log'), stamped + '\n') } catch { /* a log is a convenience */ } }
    else console.log(line)
  }
  const held = readState(dir)
  if (held && await proveHolder(dir, held, seat.worker)) throw new Error(`seat ${seat.seat}'s hosts are already held by pid ${held.pid}; stop them first: npx tsx scripts/journal-fixtures/hosts.ts stop --seat ${seat.seat}`)
  if (held) log(`a stale state file named pid ${held.pid}; no holder answered for it. It was removed; nothing was killed.`)
  clearRun(dir)

  // Who this holder is: a nonce of its own, answered on the seat's worker port and beaten into
  // the beat file until the very end (lib/holder.ts).
  const nonce = randomBytes(16).toString('hex')
  const identity: HolderAnswer = { fixture: 'journal-fixtures', seat: seat.seat, ordinal: seat.ordinal, pid: process.pid, nonce }
  const stopBeat = startBeat(dir, process.pid, nonce)
  const { keys } = fixtureKeys()
  let hosts: Awaited<ReturnType<typeof startFixtureHosts>>
  try {
    hosts = await startFixtureHosts({
      relayPort: seat.relay,
      workerPort: seat.worker,
      keys,
      dir,
      fresh: !args.has('keep'),
      log: args.has('verbose') ? log : undefined,
      holder: () => identity,
    })
  } catch (error) {
    stopBeat()
    throw error
  }
  const pub = (name: string): string => keys.find(key => key.name === name)?.pubkey ?? ''
  const state: HostsState = {
    seat: seat.seat,
    ordinal: seat.ordinal,
    pid: process.pid,
    nonce,
    started: new Date().toISOString(),
    relay: { origin: hosts.relay.origin, zone: hosts.relay.zone, port: hosts.relay.port, pid: hosts.relay.pid, writers: [pub('ana')] },
    worker: { origin: hosts.worker.origin, zone: hosts.worker.zone, port: hosts.worker.port, addresses: hosts.worker.addresses, publisher: pub('ben'), friends: [pub('ana'), pub('cleo')], curves: hosts.worker.bundle.curves },
  }
  writeFileSync(stateFile(dir), JSON.stringify(state, null, 2) + '\n')
  log(`fixture hosts up, seat ${seat.seat}`)
  for (const line of describe(state)) log(line)
  if (!args.has('background')) log('Ctrl+C stops both.')

  let why = ''
  const asked = (reason: string) => (): void => { why ||= reason }
  process.once('SIGINT', asked('interrupted'))
  process.once('SIGTERM', asked('terminated'))
  process.once('SIGBREAK', asked('terminated'))
  while (!why) {
    if (existsSync(stopFile(dir))) why = 'asked to stop'
    else if (hosts.relay.exited()) why = 'the relay child went away'
    else await sleep(200)
  }
  log(`stopping: ${why}`)
  let code = why === 'the relay child went away' ? 1 : 0
  try { await hosts.stop() } catch (error) { log(`stop: ${String((error as Error).message ?? error)}`); code = 1 }
  // The state goes first, the beat last: until the beat stops, this is still the holder.
  clearRun(dir)
  stopBeat()
  log('stopped')
  return code
}

/** The pair in a background process of its own; returns when both answer. */
async function start(seat: SeatPorts, args: Args): Promise<number> {
  const dir = runDir(seat.ordinal)
  const held = readState(dir)
  if (held && await proveHolder(dir, held, seat.worker)) {
    console.log(`Seat ${seat.seat}'s fixture hosts are already up:`)
    for (const line of describe(held)) console.log(line)
    return 0
  }
  if (held) {
    clearRun(dir)
    console.log(`Seat ${seat.seat}: a state file named pid ${held.pid} as the holder, and nothing on port ${seat.worker} answered with its nonce. The state was stale and is removed; nothing was killed.`)
  }
  const free = await portsFree(seat)
  if (!free.relay || !free.worker) {
    throw new Error(`seat ${seat.seat}: ${[!free.relay && `relay port ${seat.relay}`, !free.worker && `worker port ${seat.worker}`].filter(Boolean).join(' and ')} not free, and no fixture hosts of this seat answer there. That is something else's; nothing was stopped. Run check-ports.ts --seat ${seat.seat}.`)
  }
  clearRun(dir)
  fixtureKeys()  // made here, where a failure is seen, never first in the background

  const logPath = join(dir, 'hosts.log')
  const out = openSync(logPath, 'a')
  // One process, not tsx's command (which starts another under it): node with tsx's loader.
  const child = spawn(process.execPath, [
    '--import', pathToFileURL(join(ROOT, 'node_modules', 'tsx', 'dist', 'loader.mjs')).href,
    join(FIXTURES, 'hosts.ts'), 'run', '--seat', String(seat.ordinal), '--background',
    ...(args.has('keep') ? ['--keep'] : []),
    ...(args.has('verbose') ? ['--verbose'] : []),
  ], { cwd: ROOT, detached: true, stdio: ['ignore', out, out], windowsHide: true })
  child.unref()

  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    const state = readState(dir)
    if (state && state.pid === child.pid && await holderAnswers(state, seat.worker)) {
      console.log(`Fixture hosts up, seat ${seat.seat}:`)
      for (const line of describe(state)) console.log(line)
      console.log(`  log     ${shown(logPath)}`)
      console.log(`Stop them: npx tsx scripts/journal-fixtures/hosts.ts stop --seat ${seat.seat}`)
      return 0
    }
    if (child.exitCode !== null) break
    await sleep(150)
  }
  let tail = ''
  try { tail = readFileSync(logPath, 'utf8').split(/\r?\n/).slice(-15).join('\n') } catch { tail = '' }
  throw new Error(`seat ${seat.seat}'s fixture hosts did not come up${child.exitCode !== null ? ` (the background process exited ${child.exitCode})` : ''}.\n${tail}`)
}

async function stop(seat: SeatPorts): Promise<number> {
  const dir = runDir(seat.ordinal)
  const state = readState(dir)
  const busy = (free: { relay: boolean; worker: boolean }): string => [!free.relay && seat.relay, !free.worker && seat.worker].filter(Boolean).join(' and ')
  if (!state) {
    clearRun(dir)
    const free = await portsFree(seat)
    if (free.relay && free.worker) { console.log(`Seat ${seat.seat}: no fixture hosts are up; ports ${seat.relay} and ${seat.worker} are free.`); return 0 }
    console.log(`Seat ${seat.seat}: no fixture hosts of this seat are known, yet ${busy(free)} is busy. That is something else's; nothing was stopped.`)
    return 1
  }
  const outcome = await stopHolder(dir, state, { port: seat.worker })
  for (const line of outcome.said) console.log(`Seat ${seat.seat}: ${line}`)
  if (!outcome.stopped) return 1
  let free = await portsFree(seat)
  for (let tries = 0; tries < 20 && !(free.relay && free.worker); tries++) { await sleep(250); free = await portsFree(seat) }
  if (free.relay && free.worker) { console.log(`Seat ${seat.seat}: ports ${seat.relay} and ${seat.worker} are free.`); return 0 }
  console.log(`Seat ${seat.seat}: ${busy(free)} is still busy. ${!free.relay ? `The relay child the state named (pid ${state.relay.pid}) ends when its holder goes; it was not killed by its pid. ` : ''}Nothing else was stopped.`)
  return 1
}

async function status(seat: SeatPorts, args: Args): Promise<number> {
  const dir = runDir(seat.ordinal)
  const state = readState(dir)
  const up = !!state && await proveHolder(dir, state, seat.worker)
  const answers = async (origin: string): Promise<boolean> => {
    try { const res = await fetch(origin, { cache: 'no-store' }); await res.arrayBuffer().catch(() => undefined); return true } catch { return false }
  }
  const relayAnswers = up ? await answers(state.relay.origin) : false
  const workerAnswers = up ? await answers(state.worker.origin) : false
  if (args.has('json')) {
    console.log(JSON.stringify({ seat, up, relayAnswers, workerAnswers, state: up ? state : null }, null, 2))
    return up && relayAnswers && workerAnswers ? 0 : 1
  }
  if (!up) {
    console.log(`Seat ${seat.seat}: no fixture hosts are up.${state ? ` A stale state file names pid ${state.pid}, which no holder answers for; \`stop\` removes it and kills nothing.` : ''}`)
    return 1
  }
  console.log(`Seat ${seat.seat}: fixture hosts are up.`)
  for (const line of describe(state)) console.log(line)
  console.log(`  relay ${relayAnswers ? 'answers' : 'DOES NOT ANSWER'}; worker ${workerAnswers ? 'answers' : 'DOES NOT ANSWER'}`)
  return relayAnswers && workerAnswers ? 0 : 1
}

runMain(async () => {
  const args = readArgs()
  const command = args.rest[0] ?? ''
  const seat = portsOfSeat(args.value('seat', 'W0-15')!, loadPortTable())
  if (command === 'run') {
    // The pair is gone when run returns; nothing left open may keep this process alive.
    const code = await run(seat, args)
    setTimeout(() => process.exit(code), 100).unref()
    return code
  }
  if (command === 'start') return start(seat, args)
  if (command === 'stop') return stop(seat)
  if (command === 'status') return status(seat, args)
  console.log('Say one of: start, status, stop, run. Such as: npx tsx scripts/journal-fixtures/hosts.ts start --seat W0-15')
  return 1
})
