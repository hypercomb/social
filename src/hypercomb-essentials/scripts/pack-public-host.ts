// pack-public-host — leave a revision's transfer pack on the public install host.
//
//   npm run pack:revision -- --sig <root>
//
// A first visit installs a package. File by file that is thousands of requests
// and most of a minute; as ONE file, the transfer pack every build mints
// (hypercomb-runtime/src/transfer-pack.ts), it is a few seconds. The host has
// to be told which pack is a root's: a member of its own `transfer:packs`
// pool, named by the root and holding the pack's signature. The worker answers
// it for the root a name serves and for no other (worker.js answerPackage).
//
// Written with the operator's own Cloudflare sign-in, as publish-content.ts
// writes, because the member is the HOST'S note and nobody's statement: it is
// in no signed index, and a reader hashes every file it unpacks before keeping
// it. A DERIVED RECORD, so failing here costs an install nothing but time and
// never stops a publish.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TRANSFER_PACKS_MEANING } from '../../hypercomb-runtime/src/transfer-pack.js'
import { poolAddress } from './pool-address.js'
import { localContentDirs, publicInstallHost } from './replicate-public-host.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const WORKER_DIR = resolve(HERE, '..', '..', 'hypercomb-relay', 'blossom-worker')
const WRANGLER = join(WORKER_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js')
/** The bucket the public install host serves from (wrangler.pluginthematrix.toml). */
const BUCKET = 'hypercomb-content'
const SIG_RE = /^[a-f0-9]{64}$/

export const PACK_STEP = 'npm run pack:revision'

export interface PackDeps {
  readonly dirs?: readonly string[]
  /** Does the host hold these bytes already? */
  readonly has?: (sig: string) => Promise<boolean>
  /** Put one file under a key. Throws where it did not land. */
  readonly put?: (key: string, bytes: Uint8Array, type: string) => void | Promise<void>
  readonly log?: (line: string) => void
}

/** The pack a build named for `root`, its bytes hashed to that name; null where there is none here. */
export function packOf(root: string, dirs: readonly string[]): { sig: string; bytes: Uint8Array } | null {
  const pool = poolAddress(TRANSFER_PACKS_MEANING)
  for (const dir of dirs) {
    try {
      const sig = readFileSync(join(dir, pool, root), 'utf8').trim().toLowerCase()
      if (!SIG_RE.test(sig)) continue
      const bytes = readFileSync(join(dir, sig))
      if (createHash('sha256').update(bytes).digest('hex') === sig) return { sig, bytes }
    } catch { /* the next place */ }
  }
  return null
}

const putWithWrangler = (key: string, bytes: Uint8Array, type: string): void => {
  if (!existsSync(WRANGLER)) throw new Error(`no wrangler in ${WORKER_DIR} — run npm ci there`)
  const dir = mkdtempSync(join(tmpdir(), 'hypercomb-pack-'))
  try {
    const file = join(dir, 'body')
    writeFileSync(file, bytes)
    execFileSync(process.execPath, [WRANGLER, 'r2', 'object', 'put', `${BUCKET}/${key}`, '--file', file, '--content-type', type, '--remote'],
      { cwd: WORKER_DIR, stdio: 'pipe', timeout: 120_000 })
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

const heldAt = (host: string) => async (sig: string): Promise<boolean> => {
  try { return (await fetch(`https://${host}/${sig}`, { method: 'HEAD', signal: AbortSignal.timeout(15_000) })).status === 200 } catch { return false }
}

/** Leave the pack, then the note that names it: a note never names bytes that are not there. */
export async function packToPublicHost(root: string, deps: PackDeps = {}): Promise<boolean> {
  const log = deps.log ?? ((line: string) => console.log(line))
  const host = publicInstallHost()
  if (!deps.put && !host) { log('[pack] no public install host — nothing to leave a pack on'); return false }
  const pack = packOf(root, deps.dirs ?? localContentDirs())
  if (!pack) { log(`[pack] no transfer pack of ${root.slice(0, 12)}… on this machine — a first visit installs file by file`); return false }
  try {
    const put = deps.put ?? putWithWrangler
    if (!await (deps.has ?? heldAt(host!))(pack.sig)) await put(pack.sig, pack.bytes, 'application/octet-stream')
    await put(`${poolAddress(TRANSFER_PACKS_MEANING)}/${root}`, new TextEncoder().encode(pack.sig), 'text/plain; charset=utf-8')
    log(`[pack] ${host ?? 'the host'} gives ${root.slice(0, 12)}… as one file, ${pack.sig.slice(0, 12)}… (${(pack.bytes.byteLength / 1024 / 1024).toFixed(1)} MB)`)
    return true
  } catch (error) {
    log(`[pack] the pack was not left (${String((error as Error).message ?? error).split('\n')[0]}) — a first visit installs file by file. Again: ${PACK_STEP} -- --sig ${root}`)
    return false
  }
}

const entry = process.argv[1]
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  const root = (process.argv[process.argv.indexOf('--sig') + 1] ?? '').toLowerCase()
  if (!process.argv.includes('--sig') || !SIG_RE.test(root)) { console.error('[pack] --sig takes a 64-hex package signature'); process.exit(1) }
  process.exit(await packToPublicHost(root) ? 0 : 1)
}
