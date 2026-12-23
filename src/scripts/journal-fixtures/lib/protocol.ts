// scripts/journal-fixtures/lib/protocol.ts
//
// The few HTTP conventions a fixture proof speaks to a host, written out
// plainly so a proof can be read against the hosts' own code:
//
//   PUT  /<sig>                         bytes that hash to <sig>, NIP-98 signed (kind 27235,
//                                       tags u, method, payload = sha256 of the body)
//   PUT  /<sign('hive:indexes')>/<key>  the key's signed index (kind 30564), NIP-98 signed
//   GET  /<sign('pool:<meaning>')>/     the keys that offer the pool, one per line
//   GET  /<sign('hive:indexes')>/<key>  a key's signed index
//   GET  /<sig>                         the bytes
//
// These are what the hive's own client does (essentials pools/offered-pool.ts,
// sharing/hive-pointer.ts, sharing/host-sync.service.ts) and what the relay's
// and the worker's own tests do. Nothing here is a second protocol.

import { createHash } from 'node:crypto'
import { verifyEvent } from 'nostr-tools/pure'
import { signAs, type SignedEvent, type Signer } from './keys.js'

export const NIP98_KIND = 27235
export const HIVE_INDEX_KIND = 30564
const HEX64 = /^[0-9a-f]{64}$/

export const sha256Hex = (bytes: Uint8Array | string): string => createHash('sha256').update(bytes).digest('hex')

/** The address of a pool of meaning: sha256 of the UTF-8 meaning. */
export const meaningAddress = (meaning: string): string => sha256Hex(Buffer.from(meaning, 'utf8'))

export const HIVE_INDEXES = meaningAddress('hive:indexes')

/** The key a signed index names an offered pool under (offered-pool.ts `offeredRootKey`). */
export const offeredRootKey = (meaning: string): string => `pool:${meaning}`

/** The list document an offered pool's root names (offered-pool.ts `offeredListBytes`). */
export const offeredListBytes = (meaning: string, members: readonly string[]): Uint8Array =>
  new TextEncoder().encode(JSON.stringify({ meaning, members: [...new Set(members)] }))

/** The NIP-98 Authorization header: who is asking, bound to this URL, method and body. */
export function nip98(key: Signer, url: string, method: string, body?: Uint8Array): string {
  const tags = [['u', url], ['method', method]]
  if (body) tags.push(['payload', sha256Hex(body)])
  const event = signAs(key, { kind: NIP98_KIND, created_at: Math.floor(Date.now() / 1000), tags, content: '' })
  return `Nostr ${Buffer.from(JSON.stringify(event)).toString('base64')}`
}

export interface PutAnswer { readonly ok: boolean; readonly status: number; readonly reason: string }

const answerOf = async (res: Response): Promise<PutAnswer> => {
  const reason = res.ok ? '' : (res.headers.get('x-reason') ?? (await res.text().catch(() => '')).slice(0, 200))
  if (res.ok) await res.arrayBuffer().catch(() => undefined)
  return { ok: res.ok, status: res.status, reason }
}

/** Send bytes to a host under the signature they hash to. */
export async function putAtom(base: string, key: Signer, bytes: Uint8Array): Promise<PutAnswer & { sig: string }> {
  const sig = sha256Hex(bytes)
  const url = `${base}/${sig}`
  const res = await fetch(url, { method: 'PUT', body: bytes as Uint8Array<ArrayBuffer>, headers: { Authorization: nip98(key, url, 'PUT', bytes), 'Content-Type': 'application/octet-stream' } })
  return { ...await answerOf(res), sig }
}

/** Sign and send a key's index to a host. `content` is the index's content: `{ roots, listed?, ... }`. */
export async function putIndex(base: string, key: Signer, content: Record<string, unknown>, createdAt = Math.floor(Date.now() / 1000)): Promise<PutAnswer & { event: SignedEvent }> {
  const event = signAs(key, { kind: HIVE_INDEX_KIND, created_at: createdAt, tags: [], content: JSON.stringify(content) })
  const url = `${base}/${HIVE_INDEXES}/${key.pubkey}`
  const body = new TextEncoder().encode(JSON.stringify(event))
  const res = await fetch(url, { method: 'PUT', body, headers: { Authorization: nip98(key, url, 'PUT', body), 'Content-Type': 'application/json' } })
  return { ...await answerOf(res), event }
}

/** A key's signed index as a host serves it: verified, and that key's own. Null otherwise. */
export async function readIndex(base: string, pubkey: string): Promise<SignedEvent | null> {
  const res = await fetch(`${base}/${HIVE_INDEXES}/${pubkey}?held`, { cache: 'no-store' })
  if (res.status !== 200) { await res.arrayBuffer().catch(() => undefined); return null }
  try {
    const event = await res.json() as SignedEvent
    if (event.kind !== HIVE_INDEX_KIND || event.pubkey !== pubkey) return null
    return verifyEvent(event as never) ? event : null
  } catch { return null }
}

/** The keys a host lists as offering a pool. An empty list when it lists none or has no such pool. */
export async function readOfferers(base: string, meaning: string): Promise<string[]> {
  const res = await fetch(`${base}/${meaningAddress(offeredRootKey(meaning))}/?held`, { cache: 'no-store' })
  if (res.status !== 200) { await res.arrayBuffer().catch(() => undefined); return [] }
  return (await res.text()).split('\n').map(line => line.trim().toLowerCase()).filter(line => HEX64.test(line))
}

/** Bytes a host serves under a signature, kept only when they hash to it. */
export async function readAtom(base: string, sig: string): Promise<Uint8Array | null> {
  const res = await fetch(`${base}/${sig}`, { cache: 'no-store' })
  if (res.status !== 200) { await res.arrayBuffer().catch(() => undefined); return null }
  const bytes = new Uint8Array(await res.arrayBuffer())
  return sha256Hex(bytes) === sig ? bytes : null
}

export interface OfferedRow { readonly sig: string; readonly pubkey: string; readonly bytes: Uint8Array }

/**
 * Every row one host offers of a pool, read the way a reader does: the host's listing of who
 * offers it, each key's verified index, the list that index names, then each member, every one
 * kept only when its bytes hash to its name. `keys` reads those keys without asking the listing.
 */
export async function readOffered(base: string, meaning: string, keys?: readonly string[]): Promise<OfferedRow[]> {
  const rows: OfferedRow[] = []
  for (const pubkey of keys ?? await readOfferers(base, meaning)) {
    const index = await readIndex(base, pubkey)
    let roots: Record<string, unknown> = {}
    try { roots = (JSON.parse(index?.content ?? '{}') as { roots?: Record<string, unknown> }).roots ?? {} } catch { roots = {} }
    const listSig = String(roots[offeredRootKey(meaning)] ?? '')
    if (!HEX64.test(listSig)) continue
    const listBytes = await readAtom(base, listSig)
    if (!listBytes) continue
    let list: { meaning?: unknown; members?: unknown }
    try { list = JSON.parse(new TextDecoder().decode(listBytes)) as typeof list } catch { continue }
    if (list.meaning !== meaning || !Array.isArray(list.members)) continue
    for (const member of list.members) {
      const sig = String(member)
      if (!HEX64.test(sig)) continue
      const bytes = await readAtom(base, sig)
      if (bytes) rows.push({ sig, pubkey, bytes })
    }
  }
  return rows
}

/**
 * Leave rows in an offered pool on a host, as `publishOfferedPool` does: the parts first (what
 * the rows name, then the rows, then the list), the index that names the list last.
 * `index` is merged into the index content beside the root.
 */
export async function offerRows(base: string, key: Signer, meaning: string, rows: readonly Uint8Array[], options: { closure?: readonly Uint8Array[]; index?: Record<string, unknown>; createdAt?: number } = {}): Promise<{ ok: boolean; said: string; members: string[]; list: string }> {
  for (const bytes of options.closure ?? []) {
    const put = await putAtom(base, key, bytes)
    if (!put.ok) return { ok: false, said: `closure ${put.sig.slice(0, 8)}: ${put.status} ${put.reason}`, members: [], list: '' }
  }
  const members: string[] = []
  for (const bytes of rows) {
    const put = await putAtom(base, key, bytes)
    if (!put.ok) return { ok: false, said: `row ${put.sig.slice(0, 8)}: ${put.status} ${put.reason}`, members, list: '' }
    members.push(put.sig)
  }
  const list = await putAtom(base, key, offeredListBytes(meaning, members))
  if (!list.ok) return { ok: false, said: `list: ${list.status} ${list.reason}`, members, list: list.sig }
  const extra = options.index ?? {}
  const roots = { ...(extra['roots'] as Record<string, string> | undefined ?? {}), [offeredRootKey(meaning)]: list.sig }
  const index = await putIndex(base, key, { ...extra, roots }, options.createdAt)
  if (!index.ok) return { ok: false, said: `index: ${index.status} ${index.reason}`, members, list: list.sig }
  return { ok: true, said: `${members.length} row(s) offered`, members, list: list.sig }
}

// ── the journal's row, as the plan freezes it (CT4) ─────────────────────────
//
// `{ "journal:entry": 1, name, journal: <sig>, cover?: <sig> }`, under 2 KB. The contract's own
// canonical form is W0-02's (REV/journal/entry/journal-row.ts); until a proof imports that, this
// is the plan's shape written out, used only to have a real row to post.

export const JOURNAL_ENTRY_MEANING = 'journal:entry'

export const fixtureJournalRow = (row: { name: string; journal: string; cover?: string }): Uint8Array =>
  new TextEncoder().encode(JSON.stringify({ [JOURNAL_ENTRY_MEANING]: 1, name: row.name, journal: row.journal, ...(row.cover ? { cover: row.cover } : {}) }))
