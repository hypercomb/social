// scripts/journal-fixtures/lib/relay-host.ts
//
// THE FIXTURE RELAY: hypercomb-relay/relay.js itself, run as a child process.
//
//   node --import loopback-only.mjs relay.js --port <n> --memory
//        --content-dir <scratch>/…/relay-content --writers <ana>
//        --allow-private-sources [--allow-participants]
//
// relay.js is unchanged. Its events live in memory; its content heap and the
// signed indexes it keeps are files in the content dir, which is under the
// scratch root and nowhere else. The preload binds it to 127.0.0.1 and lets it
// connect to loopback only (loopback-only.mjs). Its environment is a fresh
// one: none of the launcher's PORT / WRITERS / CONTENT_DIR / DOMAINS can
// reach it, so the fixture relay is exactly what this file says and can never
// fall back to relay.js's own default port.

import { spawn, type ChildProcess } from 'node:child_process'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { FIXTURES, ROOT, isScratch } from './paths.js'
import { loadPortTable, refusedPort } from './ports.js'

export const RELAY_DIR = join(ROOT, 'hypercomb-relay')
export const RELAY_ENTRY = join(RELAY_DIR, 'relay.js')
export const LOOPBACK_PRELOAD = join(FIXTURES, 'loopback-only.mjs')

export interface RelayOptions {
  /** The port to bind on 127.0.0.1. Always given; relay.js's default is never reached. */
  readonly port: number
  /** The relay's content dir. Must be inside the ignored scratch root. */
  readonly contentDir: string
  /** The keys that may write here (hex public keys). The fixture relay has one: its operator. */
  readonly writers: readonly string[]
  /** Admit any key live on this relay's WebSocket to upload. Default true. */
  readonly allowParticipants?: boolean
  /** How often a carried pool is picked up again. relay.js keeps a minute; a fixture keeps one second. */
  readonly carryTtlMs?: number
  /** A file the child's output is appended to. */
  readonly logFile?: string
  readonly startTimeoutMs?: number
}

export interface RelayHost {
  readonly kind: 'relay'
  /** `http://127.0.0.1:<port>`: the relay is named by address, the worker by `localhost`. */
  readonly origin: string
  /** The name another host follows it by: `127.0.0.1:<port>`. */
  readonly zone: string
  readonly port: number
  readonly pid: number
  readonly contentDir: string
  /** Connections the child was refused because they left loopback. */
  readonly refused: readonly { host: string; port: number; why: string }[]
  /** The last lines the child printed. */
  tail(lines?: number): string
  /** Has the child gone? */
  exited(): boolean
  /** End the child and wait until it is gone. */
  stop(): Promise<void>
}

const HEX64 = /^[0-9a-f]{64}$/
const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

/** The little of the launcher's environment a Node child needs to run at all on this system. */
function cleanEnv(extra: Record<string, string>): NodeJS.ProcessEnv {
  const keep = ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'windir', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'COMSPEC', 'PATHEXT', 'LANG']
  const env: NodeJS.ProcessEnv = {}
  for (const name of keep) if (process.env[name] !== undefined) env[name] = process.env[name]
  return { ...env, ...extra }
}

export async function startRelay(options: RelayOptions): Promise<RelayHost> {
  const table = loadPortTable()
  const { port } = options
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error(`the fixture relay needs a real port; got ${port}`)
  const refusal = refusedPort(port, table)
  if (refusal) throw new Error(`the fixture relay: ${refusal}`)
  if (!isScratch(options.contentDir)) throw new Error(`the fixture relay keeps its content only under the ignored scratch root; ${options.contentDir} is not there`)
  const writers = options.writers.map(key => key.toLowerCase())
  if (!writers.length || !writers.every(key => HEX64.test(key))) throw new Error('the fixture relay needs its writers as 64-hex public keys')
  mkdirSync(options.contentDir, { recursive: true })

  const args = [
    '--import', pathToFileURL(LOOPBACK_PRELOAD).href,
    RELAY_ENTRY,
    '--port', String(port),
    '--memory',
    '--content-dir', options.contentDir,
    '--writers', writers.join(','),
    '--allow-private-sources',
    ...(options.allowParticipants === false ? [] : ['--allow-participants']),
  ]
  const child: ChildProcess = spawn(process.execPath, args, {
    cwd: RELAY_DIR,
    env: cleanEnv({
      HYPERCOMB_CARRY_TTL_MS: String(options.carryTtlMs ?? 1000),
      JOURNAL_FIXTURES_NEVER_PORTS: table.never.map(entry => entry.port).join(','),
    }),
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    windowsHide: true,
  })

  const lines: string[] = []
  const refused: { host: string; port: number; why: string }[] = []
  let bound = 0
  let gone = false
  let exitCode: number | null = null
  const note = (chunk: Buffer): void => {
    const text = chunk.toString('utf8')
    if (options.logFile) { try { appendFileSync(options.logFile, text) } catch { /* the log is a convenience */ } }
    for (const line of text.split(/\r?\n/)) if (line) lines.push(line)
    if (lines.length > 400) lines.splice(0, lines.length - 400)
  }
  child.stdout?.on('data', note)
  child.stderr?.on('data', note)
  child.on('message', (message: unknown) => {
    const said = message as { fixture?: string; address?: string; port?: number; host?: string; why?: string }
    if (said?.fixture === 'listening' && said.address === '127.0.0.1') bound = Number(said.port)
    if (said?.fixture === 'refused') refused.push({ host: String(said.host), port: Number(said.port), why: String(said.why) })
  })
  const exit = new Promise<void>(resolve => child.once('exit', code => { gone = true; exitCode = code; resolve() }))
  child.once('error', () => { gone = true })

  const tail = (count = 20): string => lines.slice(-count).join('\n')
  const stop = async (): Promise<void> => {
    if (gone) return
    // Closing the channel is the gentle way: the preload exits the child at once.
    try { if (child.connected) child.disconnect() } catch { /* already closed */ }
    await Promise.race([exit, sleep(3000)])
    if (!gone) { try { child.kill() } catch { /* gone */ } ; await Promise.race([exit, sleep(3000)]) }
    if (!gone) { try { child.kill('SIGKILL') } catch { /* gone */ } ; await Promise.race([exit, sleep(3000)]) }
    if (!gone) throw new Error(`the fixture relay (pid ${child.pid}) would not stop`)
  }

  const origin = `http://127.0.0.1:${port}`
  const deadline = Date.now() + (options.startTimeoutMs ?? 20_000)
  let answered = false
  while (Date.now() < deadline && !gone) {
    if (bound === port) {
      try {
        const res = await fetch(origin, { cache: 'no-store' })
        await res.arrayBuffer().catch(() => undefined)
        if (res.ok) { answered = true; break }
      } catch { /* not yet */ }
    }
    await sleep(50)
  }
  if (!answered) {
    const why = gone ? `it exited (code ${exitCode})` : bound ? `it bound ${bound} and never answered` : 'it never bound its port'
    await stop().catch(() => undefined)
    throw new Error(`the fixture relay did not start on 127.0.0.1:${port}: ${why}\n${tail()}`)
  }

  return {
    kind: 'relay',
    origin,
    zone: `127.0.0.1:${port}`,
    port,
    pid: child.pid ?? 0,
    contentDir: options.contentDir,
    refused,
    tail,
    exited: () => gone,
    stop,
  }
}
