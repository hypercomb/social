// scripts/journal-fixtures/lib/ports.ts
//
// The port table (ports.json) and the check that a port is free.
//
// A seat's ordinal n gives it three loopback ports: dev shell 4250 + n,
// fixture relay 4400 + n, fixture worker 4600 + n. Some ports are NEVER
// used by this build (4250, 7777, 4297 and whatever else ports.json lists
// under `never`): they are not opened, not bound and not even probed here.

import { existsSync, readFileSync, readdirSync, type Dirent } from 'node:fs'
import { createConnection, createServer } from 'node:net'
import { join, relative, sep } from 'node:path'
import { FIXTURES, ROOT } from './paths.js'

export type PortRole = 'dev' | 'relay' | 'worker'
export const PORT_ROLES: readonly PortRole[] = ['dev', 'relay', 'worker']

/** A fixed port one of the repo's own scripts binds, kept by the one seat that sits on it. */
export interface ScriptPort {
  readonly port: number
  /** The script that binds it: `<package.json> <script name>`. */
  readonly script: string
  /** The seat that keeps the port anyway. It must never run beside the script. */
  readonly seat: string
  readonly why: string
}

export interface PortTable {
  readonly bases: Readonly<Record<PortRole, number>>
  readonly never: readonly { readonly port: number; readonly why: string }[]
  /** Ports a repo script binds that a seat keeps (every other such port is under `never`). */
  readonly scriptPorts?: readonly ScriptPort[]
  readonly holes: readonly number[]
  readonly maxDevShells: number
  readonly retired: readonly string[]
  readonly seats: Readonly<Record<string, number>>
}

export interface SeatPorts {
  readonly seat: string
  readonly ordinal: number
  readonly dev: number
  readonly relay: number
  readonly worker: number
}

export const PORTS_FILE = join(FIXTURES, 'ports.json')

export function loadPortTable(file: string = PORTS_FILE): PortTable {
  return JSON.parse(readFileSync(file, 'utf8')) as PortTable
}

/** The ports nothing in this build may touch. */
export const neverPorts = (table: PortTable): ReadonlySet<number> => new Set(table.never.map(entry => entry.port))

/** Why a port may not be used, or '' when it may. */
export function refusedPort(port: number, table: PortTable = loadPortTable()): string {
  const hit = table.never.find(entry => entry.port === port)
  return hit ? `port ${port} is never used: ${hit.why}` : ''
}

/** The three ports of an ordinal. Throws for an ordinal that is no seat's. */
export function portsOfOrdinal(ordinal: number, table: PortTable = loadPortTable(), seat = ''): SeatPorts {
  if (!Number.isInteger(ordinal) || ordinal < 1) throw new Error(`an ordinal is a whole number from 1; got ${ordinal}`)
  if (table.holes.includes(ordinal)) throw new Error(`ordinal ${ordinal} is a hole in the table: one of its ports is never used`)
  const ports = { dev: table.bases.dev + ordinal, relay: table.bases.relay + ordinal, worker: table.bases.worker + ordinal }
  for (const role of PORT_ROLES) {
    const refused = refusedPort(ports[role], table)
    if (refused) throw new Error(`ordinal ${ordinal}: ${refused}`)
  }
  const named = seat || Object.entries(table.seats).find(([, n]) => n === ordinal)?.[0] || `ordinal-${ordinal}`
  return { seat: named, ordinal, ...ports }
}

/** The three ports of a seat, by its package id (`W0-15`) or its ordinal (`1`). */
export function portsOfSeat(seat: string, table: PortTable = loadPortTable()): SeatPorts {
  const asked = String(seat).trim()
  if (/^\d+$/.test(asked)) return portsOfOrdinal(Number(asked), table)
  const ordinal = table.seats[asked]
  if (ordinal === undefined) throw new Error(`no seat "${asked}" in ports.json`)
  return portsOfOrdinal(ordinal, table, asked)
}

/** Everything wrong with the table itself, as sentences. An empty list is a sound table. */
export function tableProblems(table: PortTable): string[] {
  const problems: string[] = []
  const never = neverPorts(table)
  const byOrdinal = new Map<number, string>()
  const byPort = new Map<number, string>()
  for (const [seat, ordinal] of Object.entries(table.seats)) {
    if (!Number.isInteger(ordinal) || ordinal < 1) { problems.push(`${seat}: ordinal ${ordinal} is not a whole number from 1`); continue }
    const taken = byOrdinal.get(ordinal)
    if (taken) problems.push(`${seat} and ${taken} share ordinal ${ordinal}`)
    byOrdinal.set(ordinal, seat)
    if (table.holes.includes(ordinal)) problems.push(`${seat} sits on ordinal ${ordinal}, which is a hole`)
    for (const role of PORT_ROLES) {
      const port = table.bases[role] + ordinal
      if (never.has(port)) problems.push(`${seat}: its ${role} port ${port} is never used`)
      const other = byPort.get(port)
      if (other) problems.push(`${seat}: its ${role} port ${port} is also ${other}`)
      byPort.set(port, `${seat}'s ${role} port`)
      if (port < 1024 || port > 65535) problems.push(`${seat}: ${role} port ${port} is out of range`)
    }
  }
  // An ordinal that would land on a never-used port has to be a hole, so nobody is ever handed it.
  const highest = Math.max(0, ...byOrdinal.keys())
  for (let ordinal = 1; ordinal <= highest; ordinal++) {
    const lands = PORT_ROLES.some(role => never.has(table.bases[role] + ordinal))
    if (lands && !table.holes.includes(ordinal)) problems.push(`ordinal ${ordinal} lands on a never-used port and is not listed as a hole`)
  }
  for (const id of table.retired) if (!(id in table.seats)) problems.push(`retired id ${id} has no ordinal (a retired id keeps its seat and is never reused)`)
  // A script-bound port is kept by the one seat it names, and nobody else sits on it.
  for (const kept of table.scriptPorts ?? []) {
    if (never.has(kept.port)) problems.push(`scriptPorts: ${kept.port} is under never too; a port is one or the other`)
    const ordinal = table.seats[kept.seat]
    if (ordinal === undefined) { problems.push(`scriptPorts: ${kept.port} names seat ${kept.seat}, which is not in the table; a port no seat keeps goes under never`); continue }
    if (!PORT_ROLES.some(role => table.bases[role] + ordinal === kept.port)) problems.push(`scriptPorts: ${kept.port} names ${kept.seat}, whose ports do not include it`)
  }
  return problems
}

// ── the repo's own scripts ──────────────────────────────────────────────────

/** A port a package.json script binds, as written in the script. */
export interface ScriptBinding {
  /** The package.json, relative to ROOT, with forward slashes. */
  readonly file: string
  readonly script: string
  readonly port: number
  readonly command: string
}

const SKIP_DIRS = new Set(['node_modules', 'dist', 'out', 'build', 'coverage'])

/** Every package.json at ROOT and up to two folders below it (node_modules, builds and dot folders skipped). */
function packageFiles(root: string): string[] {
  const found: string[] = []
  const visit = (dir: string, depth: number): void => {
    const file = join(dir, 'package.json')
    if (existsSync(file)) found.push(file)
    if (depth === 2) return
    let entries: Dirent[]
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue
      visit(join(dir, entry.name), depth + 1)
    }
  }
  visit(root, 0)
  return found
}

/** Every port number a package.json script names: a whole number from 1024 to 65535 standing alone. */
export function scriptBindings(root: string = ROOT): ScriptBinding[] {
  const out: ScriptBinding[] = []
  for (const file of packageFiles(root)) {
    let scripts: Record<string, unknown> = {}
    try { scripts = (JSON.parse(readFileSync(file, 'utf8')) as { scripts?: Record<string, unknown> }).scripts ?? {} } catch { continue }
    const shown = relative(root, file).split(sep).join('/')
    for (const [script, value] of Object.entries(scripts)) {
      const command = String(value)
      for (const match of command.matchAll(/(?<![\w.:/-])(\d{4,5})(?![\w.])/g)) {
        const port = Number(match[1])
        if (port >= 1024 && port <= 65535) out.push({ file: shown, script, port, command })
      }
    }
  }
  return out
}

/** Is this binding a dev shell served on a dev port: what a seat runs on its own dev port? */
const isDevShell = (binding: ScriptBinding): boolean =>
  binding.file === 'hypercomb-dev/package.json' && /\bng serve\b/.test(binding.command) && new RegExp(`--port[ =]${binding.port}\\b`).test(binding.command)

/**
 * Every seat port a repo script also binds, as sentences. A seat may share a port with a script
 * only when the script is that seat's own dev shell (hypercomb-dev's `ng serve` on a dev port), or
 * when ports.json keeps the port for that seat under `scriptPorts`. Any other script port must be
 * under `never`, which makes its ordinal a hole (tableProblems).
 */
export function scriptPortProblems(table: PortTable, bindings: readonly ScriptBinding[] = scriptBindings()): string[] {
  const problems: string[] = []
  const owners = new Map<number, { seat: string; role: PortRole }>()
  for (const [seat, ordinal] of Object.entries(table.seats)) for (const role of PORT_ROLES) owners.set(table.bases[role] + ordinal, { seat, role })
  for (const binding of bindings) {
    const owner = owners.get(binding.port)
    if (!owner) continue
    if (owner.role === 'dev' && isDevShell(binding)) continue
    if ((table.scriptPorts ?? []).some(kept => kept.port === binding.port && kept.seat === owner.seat)) continue
    problems.push(`${binding.file} "${binding.script}" binds ${binding.port}, which is ${owner.seat}'s ${owner.role} port: list it under never and move the seat, or keep it for the seat under scriptPorts`)
  }
  return problems
}

export type PortState =
  | { readonly port: number; readonly state: 'free' }
  | { readonly port: number; readonly state: 'busy'; readonly why: string }
  | { readonly port: number; readonly state: 'never'; readonly why: string }

const LOOPBACKS = ['127.0.0.1', '::1'] as const

/** Does anything answer a TCP connect on this loopback address? */
const answers = (port: number, host: string, timeoutMs: number): Promise<boolean> => new Promise(resolve => {
  const socket = createConnection({ port, host })
  const done = (answer: boolean): void => { socket.removeAllListeners(); socket.destroy(); resolve(answer) }
  socket.setTimeout(timeoutMs, () => done(false))
  socket.once('connect', () => done(true))
  socket.once('error', () => done(false))
})

/** Can a server be bound here right now? '' when it can, else the refusal. An address family this
 *  machine does not have (no IPv6 loopback) is not a refusal. */
const bindRefusal = (port: number, host: string): Promise<string> => new Promise(resolve => {
  const server = createServer()
  server.once('error', (error: NodeJS.ErrnoException) => {
    const code = String(error.code ?? error.message)
    resolve(code === 'EADDRNOTAVAIL' || code === 'EAFNOSUPPORT' ? '' : code)
  })
  const bound = (): void => { server.close(() => resolve('')) }
  // The address is written out at each call: a listen always names its bind address (doctrine.spec.ts).
  if (host === '::1') server.listen(port, '::1', bound)
  else server.listen(port, '127.0.0.1', bound)
})

/**
 * Is this port free on loopback? A never-used port is answered `never` WITHOUT being touched.
 * Otherwise: a listener that answers on 127.0.0.1 or ::1 makes it busy; with none, a bind is tried
 * on each (a port the system holds back refuses the bind though nothing listens).
 */
export async function probePort(port: number, table: PortTable = loadPortTable()): Promise<PortState> {
  const refused = table.never.find(entry => entry.port === port)
  if (refused) return { port, state: 'never', why: refused.why }
  for (const host of LOOPBACKS) {
    if (await answers(port, host, 400)) return { port, state: 'busy', why: `something is listening on ${host.includes(':') ? `[${host}]` : host}:${port}` }
  }
  for (const host of LOOPBACKS) {
    const refusal = await bindRefusal(port, host)
    if (refusal) return { port, state: 'busy', why: `cannot bind ${host.includes(':') ? `[${host}]` : host}:${port} (${refusal})` }
  }
  return { port, state: 'free' }
}

export interface SeatCheck { readonly seat: SeatPorts; readonly states: Readonly<Record<PortRole, PortState>> }

export async function checkSeat(seat: SeatPorts, table: PortTable = loadPortTable()): Promise<SeatCheck> {
  const states = {} as Record<PortRole, PortState>
  for (const role of PORT_ROLES) states[role] = await probePort(seat[role], table)
  return { seat, states }
}

/** Every seat of the table, in ordinal order. */
export const allSeats = (table: PortTable = loadPortTable()): SeatPorts[] =>
  Object.entries(table.seats).sort((a, b) => a[1] - b[1]).map(([seat, ordinal]) => portsOfOrdinal(ordinal, table, seat))

/** Throw unless the port may be used and is free. For a script about to start a server. */
export async function requireFree(port: number, what: string, table: PortTable = loadPortTable()): Promise<void> {
  const state = await probePort(port, table)
  if (state.state === 'never') throw new Error(`${what}: port ${port} is never used (${state.why})`)
  if (state.state === 'busy') throw new Error(`${what}: port ${port} is not free: ${state.why}`)
}
