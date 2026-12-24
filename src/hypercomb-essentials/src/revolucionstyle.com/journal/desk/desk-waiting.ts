// revolucionstyle.com/journal/desk/desk-waiting.ts
//
// THE OWNER'S SIDE OF THE WAITING LIST (D-52, jwize 2026-12-23: "a list of
// not yet approved cigar items that the owner can look at in the viewer and
// publish"). In the owner's own hive, where the key that opens the entries is.
//
//   take    open the list at the page this journal is published on. A pool
//           lasts 31 days at most (the host's rule), then it is begun again
//           by another press; never by itself (D-19), and never while an entry
//           waits, since beginning again lets the last list go.
//   stop    take no more. What waits stays readable for 30 days.
//   read    what waits, opened by this device's key. Nothing is kept here.
//   publish one entry: kept as a tile of the owner's journal under its
//           writer's own signature (journal/keep/), lit and published as any
//           of theirs, then taken off the list. Each step finds the one before
//           it done, so a press that stopped half way is finished by the next.
//   decline take one off the list without keeping it; it can be put back.
//
// Off the list is the pool's own hidden list, named in the owner's index, so
// every one of their devices sees the same entries waiting.

import { SignatureService, isSignature } from '@hypercomb/core'
import { changeHiveRoots } from '../../../sharing/hive-pointer.js'
import { listedKeys, publisherKeyHex } from '../../../sharing/key-list.client.js'
import { doorsOfIndex } from '../../../sharing/publish-results.js'
import { isPublishNode, zoneDoor } from '../../../sharing/zone-door.js'
import { closeEntryPool, openEntryPool, recycleEntryPool, setEntryHidden } from '../../../pools/open-entries-flows.js'
import { isOfferablePage, latestEntryUntil, newEntryNonce, readEntryAtom, readEntryPool, type EntryRow } from '../../../pools/open-entries.js'
import { liveOfferedPublishDeps } from '../../../pools/offered-pool.js'
import type { EntryCreateDeps } from '../entry/entry-create.js'
import { announceEntry } from '../entry/entry-open.js'
import { parseJournalPost, type JournalPostDocument } from '../entry/journal-document.js'
import { bringJournalPosts } from '../keep/journal-keep.js'
import { journalFormTemplates } from '../offer/journal-form.js'
import { readDesk, type DeskFound } from './desk-read.js'
import { DESK_BYTES, DESK_KEYS, DESK_ROOT, WAITING_MEANING, deskBytes, openEntry } from './desk-seal.js'

interface Signer {
  getPublicKeyHex(): Promise<string | null>
  knownPublicKeyHex?(): Promise<string | null>
  nip44Decrypt(peer: string, payload: string): Promise<string | null>
}

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}
const signer = (): Signer | undefined => live<Signer>('@diamondcoreprocessor.com/NostrSigner')

/** The owner's home host; '' where none is named or it takes no publish. */
const homeHost = (): string => {
  const sync = live<{ publicHostDomain?(): string; ownHostDomain?(): string }>('@diamondcoreprocessor.com/HostSyncService')
  const host = zoneDoor(sync?.publicHostDomain?.() || sync?.ownHostDomain?.() || '')
  return host && isPublishNode(host) ? host : ''
}

/** One entry waiting, opened. */
export interface WaitingEntry {
  readonly row: EntryRow
  /** The words-only document, as its writer's page spelled it. */
  readonly content: string
  readonly said: JournalPostDocument
}

export interface WaitingRead {
  /** `unpublished`: this journal is on no page of the owner's yet. `unreached`: the host did not answer. */
  readonly state: 'unpublished' | 'unreached' | 'off' | 'open' | 'closed'
  /** The page visitors send from. */
  readonly page: string
  /** When it stops by itself, whole seconds; 0 where it is off. */
  readonly until: number
  /** Oldest first: the one that has waited longest is decided first. */
  readonly entries: readonly WaitingEntry[]
  /** Entries no key of this device opens. */
  readonly closed: number
}

/** What a press came to: a reason in words where the pool gave one, '' where it did not. */
export type DeskDone = { readonly ok: true } | { readonly ok: false; readonly reason: string }
export type PublishDone = { readonly ok: true } | { readonly ok: false; readonly kept: boolean; readonly reason: string }

const nothing = (state: WaitingRead['state'], page = ''): WaitingRead => ({ state, page, until: 0, entries: [], closed: 0 })
const no = (reason = ''): { ok: false; reason: string } => ({ ok: false, reason })

/** Where the owner stands: their host, their key, the page of this journal, and the list as named now. */
async function standing(journal: readonly string[]): Promise<{ host: string; page: string; found: DeskFound | null } | WaitingRead> {
  const host = homeHost()
  // Looking never makes a key: a hive with none has published nothing.
  const by = host ? await publisherKeyHex({ known: true }).catch(() => '') : ''
  if (!isSignature(by)) return nothing('unpublished')
  const { manifest, found } = await readDesk(host, by)
  if (!manifest) return nothing('unreached')
  const page = doorsOfIndex(manifest, host)
    .filter(door => isOfferablePage(door.address) && door.segments.every((part, index) => part === journal[index]))
    .sort((a, b) => b.segments.length - a.segments.length)[0]?.address ?? ''
  return found || page ? { host, page: page || found!.path.page, found } : nothing('unpublished')
}

/** What waits; the list as it stands. Never rejects. */
export async function readWaiting(journal: readonly string[]): Promise<WaitingRead> {
  try {
    const at = await standing(journal)
    if ('state' in at) return at
    const { found, page } = at
    if (!found) return nothing('off', page)
    const read = await readEntryPool(found.path, found.pool)
    if (!read.reached || read.why) return nothing('unreached', page)
    if (read.state !== 'open' && read.state !== 'closed') return nothing('off', page)
    const mine = signer(), index = found.desk.sealTo.indexOf(String(await mine?.getPublicKeyHex() ?? ''))
    const entries = await Promise.all(read.rows.map(async (row): Promise<WaitingEntry | null> => {
      const content = index < 0 ? null : await openEntry(row.content, index, payload => mine!.nip44Decrypt(row.signer, payload))
      const post = content === null ? null : await parseJournalPost(content)
      return post?.ok ? { row, content: content!, said: post.said } : null
    }))
    const opened = entries.filter((one): one is WaitingEntry => !!one).sort((a, b) => a.row.at - b.row.at)
    return { state: read.state, page: found.path.page, until: found.path.until, entries: opened, closed: entries.length - opened.length }
  } catch { return nothing('unreached') }
}

/** Take entries from visitors, from now for 31 days. */
export async function takeEntries(journal: readonly string[], title: string): Promise<DeskDone> {
  try {
    const at = await standing(journal)
    if ('state' in at) return no()
    const { host, page, found } = at
    const waiting = found ? await readWaiting(journal) : null
    // Beginning again lets the last list go, and with it what waits there: one that did not answer may hold some.
    if (waiting && (waiting.state === 'unreached' || waiting.entries.length)) return no()
    const own = String(await signer()?.getPublicKeyHex() ?? ''), by = await publisherKeyHex()
    if (!isSignature(own) || !isSignature(by)) return no()
    const listed = own === by ? [] : [...await listedKeys(host, by).catch(() => null) ?? []]
    const sealTo = [...new Set([own, by, ...listed])].filter(isSignature).slice(0, DESK_KEYS)
    const template = (await journalFormTemplates())[0]
    const publishing = liveOfferedPublishDeps()
    if (!template || !publishing) return no()
    const nonce = newEntryNonce()
    const opened = await openEntryPool({
      host, page, title, meaning: WAITING_MEANING, template: template.sig, until: latestEntryUntil(Math.floor(Date.now() / 1000)),
      ...(found ? { replaces: { record: found.desk.record, pool: found.pool, host, page: found.path.page, title: found.record.title, until: found.path.until } } : {}),
    }, { newNonce: () => nonce, bytesOf: async sig => sig === template.sig ? template.bytes : publishing.bytesOf(sig) })
    if (!opened.ok) return no(opened.reason)
    // Named in the open only now that the host says the list is open. Sent, never kept here: a code enters no pool of this hive.
    const bytes = deskBytes({ record: opened.pool.record, nonce, sealTo })
    const sig = await SignatureService.sign(bytes.slice().buffer)
    const sent = await publishing.publish(host, [sig], async asked => asked === sig ? bytes : null)
    if (sent.ok && await readEntryAtom(page, sig, DESK_BYTES)) {
      const named = await changeHiveRoots(host, { set: { [DESK_ROOT]: sig } })
      if (named.ok) return { ok: true }
    }
    // A list nobody can find is not left standing.
    await recycleEntryPool(opened.pool)
    return no()
  } catch { return no() }
}

/** Take no more. */
export async function stopEntries(journal: readonly string[]): Promise<DeskDone> {
  try {
    const at = await standing(journal)
    if ('state' in at || !at.found) return no()
    const { host, found } = at
    const done = await closeEntryPool({ pool: found.pool, record: found.desk.record, host, page: found.path.page, until: found.path.until, title: found.record.title })
    return done.ok ? { ok: true } : no(done.reason)
  } catch { return no() }
}

/** Take an entry off the list, or put it back on. */
export async function setWaiting(journal: readonly string[], row: Pick<EntryRow, 'signer' | 'page'>, waits: boolean): Promise<DeskDone> {
  try {
    const at = await standing(journal)
    if ('state' in at || !at.found) return no()
    const done = await setEntryHidden({ host: at.host, pool: at.found.pool, line: { key: row.signer, page: row.page }, hide: !waits, page: at.found.path.page })
    return done.ok ? { ok: true } : no(done.reason)
  } catch { return no() }
}

/** Keep one in the owner's journal and publish it. `post`: light and publish the tile, as the stamp does. */
export async function publishWaiting(
  journal: readonly string[], one: WaitingEntry, title: string,
  post: (entry: readonly string[]) => Promise<boolean>,
  create: EntryCreateDeps = {},
): Promise<PublishDone> {
  const kept = await bringJournalPosts([{ ...one.row, title, content: one.content }], undefined, {
    standing: () => journal,
    // One kept by an earlier press is found again by its tile, so it is asked for as if it were not here.
    held: async () => false,
    create: { announce: announceEntry, ...create },
  })
  const tile = kept.kept.find(each => each.home)
  if (!tile) return { ok: false, kept: false, reason: kept.reason ?? '' }
  if (!(await post(tile.segments).catch(() => false))) return { ok: false, kept: true, reason: '' }
  const off = await setWaiting(journal, one.row, false)
  return off.ok ? { ok: true } : { ok: false, kept: true, reason: off.reason }
}
