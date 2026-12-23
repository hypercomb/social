// scripts/journal-fixtures/lib/holder.ts
//
// WHO HOLDS A SEAT'S HOSTS, PROVED, NEVER GUESSED.
//
// `hosts.ts start` runs the pair in a background process (the HOLDER) and
// leaves a state file in <scratch>/run/<n>/ naming its pid. That file outlives
// a holder that is hard-killed, and Windows hands pids out again quickly, so a
// pid read from it may belong to anything by now: jwize's browser, his dev
// shell, another session's server. A pid is therefore never trusted alone:
//
//   NONCE  the holder makes a random nonce when it starts, writes it into the
//          state file, and answers it at a fixture-only path on the seat's own
//          worker port (lib/worker-host.ts HOLDER_PATH). Only the process that
//          wrote the state can answer it there.
//   BEAT   the holder rewrites a beat file (its pid, its nonce, the time) every
//          200 ms for as long as it lives, through its own stop. A beat older
//          than a few seconds is a holder that is gone (or wedged).
//
// A holder counts as up only when it answers its nonce. It is killed only when
// it was proved by its nonce before it was asked to stop, and is still beating
// with that nonce when it is killed. Anything else is reported and left alone,
// and a state file nobody proves is removed as stale.

import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { HOLDER_PATH } from './worker-host.js'

export interface HostsState {
  readonly seat: string
  readonly ordinal: number
  /** The process that holds the pair: the worker runs in it, the relay is its child. */
  readonly pid: number
  /** Random, per run: what the holder answers at HOLDER_PATH and writes into its beat. */
  readonly nonce: string
  readonly started: string
  readonly relay: { readonly origin: string; readonly zone: string; readonly port: number; readonly pid: number; readonly writers: readonly string[] }
  readonly worker: { readonly origin: string; readonly zone: string; readonly port: number; readonly addresses: readonly string[]; readonly publisher: string; readonly friends: readonly string[]; readonly curves: string }
}

/** What the holder answers at HOLDER_PATH. */
export interface HolderAnswer {
  readonly fixture: 'journal-fixtures'
  readonly seat: string
  readonly ordinal: number
  readonly pid: number
  readonly nonce: string
}

/** How often the holder beats, and how old a beat may be before the holder counts as gone. */
export const BEAT_MS = 200
export const BEAT_STALE_MS = 5000

export const stateFile = (dir: string): string => join(dir, 'state.json')
export const stopFile = (dir: string): string => join(dir, 'stop')
export const beatFile = (dir: string): string => join(dir, 'beat')

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

export const readState = (dir: string): HostsState | null => {
  try { return JSON.parse(readFileSync(stateFile(dir), 'utf8')) as HostsState } catch { return null }
}

/** Forget a run: its state, its stop file and its beat. Never touches a process. */
export const clearRun = (dir: string): void => {
  for (const file of [stateFile(dir), stopFile(dir), beatFile(dir)]) rmSync(file, { force: true })
}

/** Is there a process with this pid at all? Says nothing about WHICH process it is. */
export const pidExists = (pid: number): boolean => {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try { process.kill(pid, 0); return true } catch (error) { return (error as NodeJS.ErrnoException).code === 'EPERM' }
}

/** Start beating for this holder; returns the call that stops the beat and removes its file. */
export function startBeat(dir: string, pid: number, nonce: string): () => void {
  const beat = (): void => { try { writeFileSync(beatFile(dir), `${pid} ${nonce} ${Date.now()}\n`) } catch { /* the next beat tries again */ } }
  beat()
  const timer = setInterval(beat, BEAT_MS)
  return () => { clearInterval(timer); rmSync(beatFile(dir), { force: true }) }
}

/** Is the holder this state names still beating, with its own pid and nonce? */
export function beating(dir: string, state: Pick<HostsState, 'pid' | 'nonce'>, now = Date.now()): boolean {
  try {
    const [pid, nonce, at] = readFileSync(beatFile(dir), 'utf8').trim().split(/\s+/)
    return Number(pid) === state.pid && nonce === state.nonce && now - Number(at) < BEAT_STALE_MS
  } catch { return false }
}

/**
 * Does the seat's own worker port answer as the holder this state names: its nonce, its pid, its
 * seat? `port` is the seat's worker port from the port table, never a port read from the state.
 */
export async function holderAnswers(state: HostsState, port: number, timeoutMs = 1500): Promise<boolean> {
  if (!state.nonce || state.worker?.port !== port) return false
  try {
    const res = await fetch(`http://127.0.0.1:${port}${HOLDER_PATH}`, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) { await res.arrayBuffer().catch(() => undefined); return false }
    const answer = await res.json() as Partial<HolderAnswer>
    return answer.fixture === 'journal-fixtures' && answer.nonce === state.nonce && answer.pid === state.pid && answer.ordinal === state.ordinal
  } catch { return false }
}

/** Prove the holder: it answers its nonce. A holder still beating is given a few tries (it may be
 *  starting, or busy); one that is not beating is asked once. */
export async function proveHolder(dir: string, state: HostsState, port: number, triesMs = 3000): Promise<boolean> {
  const deadline = Date.now() + triesMs
  for (;;) {
    if (await holderAnswers(state, port)) return true
    if (!beating(dir, state) || Date.now() >= deadline) return false
    await sleep(250)
  }
}

export interface StopOutcome {
  /** The holder is gone (or there was none) and nothing of it is left. */
  readonly stopped: boolean
  /** A process was killed: only ever the proved holder. */
  readonly killed: boolean
  /** What happened, as sentences. */
  readonly said: readonly string[]
}

export interface StopOptions {
  /** The seat's worker port, from the port table. */
  readonly port: number
  /** How long the holder has to stop on its own after the stop file, in ms. */
  readonly gentleMs?: number
  /** How long a killed holder has to go, in ms. */
  readonly hardMs?: number
}

/**
 * Stop the holder a state names, proving it first. Never kills on a pid alone:
 *   - not proved by its nonce: the state is stale; it is removed and nothing is killed;
 *   - proved: asked to stop (the stop file), and waited for;
 *   - still there after that: killed only if it is still beating with its nonce. A pid that is
 *     there but no longer beats as the holder is reported and left alone.
 * The relay child is never killed by its pid: it ends when its holder goes (loopback-only.mjs).
 */
export async function stopHolder(dir: string, state: HostsState, options: StopOptions): Promise<StopOutcome> {
  const said: string[] = []
  if (!(await proveHolder(dir, state, options.port))) {
    clearRun(dir)
    said.push(`the state file named pid ${state.pid} as the holder, and nothing on port ${options.port} answered with its nonce: the state was stale (its holder ended without clearing it). It was removed; no process was killed.`)
    return { stopped: true, killed: false, said }
  }
  writeFileSync(stopFile(dir), new Date().toISOString())
  const gentle = Date.now() + (options.gentleMs ?? 15_000)
  while (Date.now() < gentle && pidExists(state.pid) && (beating(dir, state) || readState(dir)?.nonce === state.nonce)) await sleep(150)
  let killed = false
  if (pidExists(state.pid)) {
    if (beating(dir, state)) {
      // Proved by its nonce before the stop, and beating with that nonce now: it is the holder.
      try { process.kill(state.pid); killed = true } catch { /* gone */ }
      const hard = Date.now() + (options.hardMs ?? 10_000)
      while (Date.now() < hard && pidExists(state.pid)) await sleep(150)
      said.push(killed ? `the holder (pid ${state.pid}) did not stop on its own; it was proved by its nonce and still beating, so it was ended.` : `the holder (pid ${state.pid}) went as it was being ended.`)
    } else if (readState(dir)?.nonce === state.nonce || beating(dir, state)) {
      said.push(`the holder (pid ${state.pid}) was asked to stop and is still there; nothing was killed.`)
    }
    // Otherwise the holder cleared its state and stopped beating: it has finished, and a pid that
    // still exists now is no longer provably it. It is left alone.
  }
  const gone = !pidExists(state.pid) || (!beating(dir, state) && readState(dir)?.nonce !== state.nonce)
  if (gone) {
    clearRun(dir)
    said.push(killed ? 'its state was removed.' : `the holder (pid ${state.pid}) stopped.`)
  }
  return { stopped: gone, killed, said }
}
