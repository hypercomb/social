// pools/waiting-owner.ts
//
// THE OWNER'S SIDE OF A WAITING LIST (pools/waiting-seal.ts): what visitors
// sent to a published place, read and decided in the owner's own hive, where
// the key that opens them is.
//
//   take    open the list at the page the place is published on. A pool lasts
//           31 days at most (the host's rule), then it is begun again by
//           another press; never by itself, and never while something waits,
//           since beginning again lets the last list go.
//           What it makes is a link, and only who has it may send.
//   ai      let that link open the host's AI chat too, or no more.
//   stop    take no more. What waits stays readable for 30 days.
//   read    what waits, opened by this device's key. Nothing is kept here.
//           Somebody who replied with a host of their own (waiting-host.ts)
//           is followed while it is read, without a word, once that domain
//           says that it is theirs (following.ts).
//   decline take one off the list without keeping it; it can be put back.
//
// Publishing one is the feature's own (it knows what keeping one means); when
// it is done the feature takes it off the list with `setWaitingOne`.
//
// Off the list is the pool's own hidden list, named in the owner's index, so
// every one of their devices sees the same things waiting.

import { SignatureService, isSignature } from '@hypercomb/core'
import { changeHiveRoots } from '../sharing/hive-pointer.js'
import { listedKeys, publisherKeyHex } from '../sharing/key-list.client.js'
import { doorsOfIndex } from '../sharing/publish-results.js'
import { isPublishNode, zoneDoor } from '../sharing/zone-door.js'
import { closeEntryPool, openEntryPool, recycleEntryPool, setEntryHidden } from './open-entries-flows.js'
import { entryCodeLink, entryIndexKeys, isOfferablePage, latestEntryUntil, newEntryNonce, readEntryAtom, readEntryPool, type EntryRow } from './open-entries.js'
import { liveOfferedPublishDeps } from './offered-pool.js'
import { readWaitingDesk, type WaitingFound } from './waiting-read.js'
import { hostSharesAi } from './waiting-ask.js'
import { welcomeHost } from './following.js'
import { readHostReply, type SaidHost } from './waiting-host.js'
import { WAITING_DESK_BYTES, WAITING_DESK_KEYS, openDeskNonce, openWaiting, waitingDeskBytes, type WaitingKind } from './waiting-seal.js'

interface Signer {
  getPublicKeyHex(): Promise<string | null>
  knownPublicKeyHex?(): Promise<string | null>
  nip44Decrypt(peer: string, payload: string): Promise<string | null>
  nip44Encrypt(peer: string, text: string): Promise<string | null>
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

/** One feature's list at one place, as its owner's hive works it. `D`: what one opened document says. */
export interface WaitingOwnerPlace<D> {
  readonly kind: WaitingKind
  /** The key of the owner's index that names the desk. */
  readonly root: string
  /** The place visitors send from, as a route in the owner's hive: its published page is where the list is opened. */
  readonly route: readonly string[]
  /** Whoever opens the published page may send, with no link: the code is in the desk for all to read, and the owner's word on the AI is then for every visitor. */
  readonly open?: boolean
  /** What one opened document says; null where it is not one of the feature's. */
  parse(content: string): Promise<D | null>
  /** The template the pool is opened for: an open entry pool names one. Null where none is held. */
  template(): Promise<{ readonly sig: string; readonly bytes: Uint8Array } | null>
}

/** One thing waiting, opened. */
export interface WaitingOne<D> {
  readonly row: EntryRow
  /** The words-only document, as its writer's page spelled it. */
  readonly content: string
  readonly said: D
}

export interface WaitingListRead<D> {
  /** `unpublished`: this place is on no page of the owner's yet. `unreached`: the host did not answer. */
  readonly state: 'unpublished' | 'unreached' | 'off' | 'open' | 'closed'
  /** The page visitors send from. */
  readonly page: string
  /** The link that lets people send; '' where every visitor of the page may, or none. */
  readonly link: string
  /** The host's AI, by that link: `none`, the host has none to share. */
  readonly ai: 'none' | 'off' | 'on'
  /** When it stops by itself, whole seconds; 0 where it is off. */
  readonly until: number
  /** Oldest first: the one that has waited longest is decided first. */
  readonly entries: readonly WaitingOne<D>[]
  /** How many no key of this device opens. */
  readonly closed: number
}

/** What a press came to: a reason in words where the pool gave one, '' where it did not. */
export type WaitingDone = { readonly ok: true } | { readonly ok: false; readonly reason: string }

const nothing = <D>(state: WaitingListRead<D>['state'], page = ''): WaitingListRead<D> => ({ state, page, link: '', ai: 'none', until: 0, entries: [], closed: 0 })
const no = (reason = ''): { ok: false; reason: string } => ({ ok: false, reason })

/** Where the owner stands: their host, their key, the page of this place, and the list as named now. */
async function standing<D>(place: WaitingOwnerPlace<D>): Promise<{ host: string; page: string; found: WaitingFound | null } | WaitingListRead<D>> {
  const host = homeHost()
  // Looking never makes a key: a hive with none has published nothing.
  const by = host ? await publisherKeyHex({ known: true }).catch(() => '') : ''
  if (!isSignature(by)) return nothing('unpublished')
  const mine = signer()
  const { manifest, found, shut } = await readWaitingDesk(place.kind, place.root, host, by, undefined,
    async desk => mine ? openDeskNonce(desk, String(await mine.getPublicKeyHex() ?? ''), mine.nip44Decrypt.bind(mine)) : '')
  // A list this device cannot open is not one that is not there: beginning another would let it go.
  if (!manifest || shut) return nothing('unreached')
  const page = doorsOfIndex(manifest, host)
    .filter(door => isOfferablePage(door.address) && door.segments.every((part, index) => part === place.route[index]))
    .sort((a, b) => b.segments.length - a.segments.length)[0]?.address ?? ''
  return found || page ? { host, page: page || found!.path.page, found } : nothing('unpublished')
}

/** What waits; the list as it stands. Never rejects. */
export async function readWaitingList<D>(place: WaitingOwnerPlace<D>): Promise<WaitingListRead<D>> {
  try {
    const at = await standing(place)
    if ('state' in at) return at
    const { found, page } = at
    if (!found) return nothing('off', page)
    const link = found.desk.sealed ? entryCodeLink(found.path.page, found.desk.record, found.nonce) : ''
    const [read, shares] = await Promise.all([readEntryPool(found.path, found.pool), link || place.open ? hostSharesAi(found.path.page) : false])
    if (!read.reached || read.why) return nothing('unreached', page)
    if (read.state !== 'open' && read.state !== 'closed') return nothing('off', page)
    const mine = signer(), index = found.desk.sealTo.indexOf(String(await mine?.getPublicKeyHex() ?? ''))
    const hosts = new Map<string, SaidHost & { rows: EntryRow[] }>()
    let replies = 0
    const entries = await Promise.all(read.rows.map(async (row): Promise<WaitingOne<D> | null> => {
      const content = index < 0 ? null : await openWaiting(place.kind, row.content, index, payload => mine!.nip44Decrypt(row.signer, payload))
      const host = content === null ? null : await readHostReply(content, found.pool)
      if (host) {
        replies++
        const key = `${host.host} ${host.key}`, held = hosts.get(key)
        if (held) held.rows.push(row)
        else hosts.set(key, { ...host, rows: [row] })
        return null
      }
      const said = content === null ? null : await place.parse(content)
      return said ? { row, content: content!, said } : null
    }))
    const opened = entries.filter((one): one is WaitingOne<D> => !!one).sort((a, b) => a.row.at - b.row.at)
    void welcomeReplies(place, found.pool, hosts.values()).catch(() => undefined)
    const open = read.state === 'open'
    return { state: read.state, page: found.path.page, link: open ? link : '', ai: !open || !shares ? 'none' : found.ai ? 'on' : 'off', until: found.path.until, entries: opened, closed: entries.length - opened.length - replies }
  } catch { return nothing('unreached') }
}

/** Take what visitors send, from now for 31 days. */
export async function takeWaiting<D>(place: WaitingOwnerPlace<D>, title: string): Promise<WaitingDone> {
  try {
    const at = await standing(place)
    if ('state' in at) return no()
    const { host, page, found } = at
    const waiting = found ? await readWaitingList(place) : null
    // Beginning again lets the last list go, and with it what waits there: one that did not answer may hold some.
    if (waiting && (waiting.state === 'unreached' || waiting.entries.length)) return no()
    const own = String(await signer()?.getPublicKeyHex() ?? ''), by = await publisherKeyHex()
    if (!isSignature(own) || !isSignature(by)) return no()
    const listed = own === by ? [] : [...await listedKeys(host, by).catch(() => null) ?? []]
    const sealTo = [...new Set([own, by, ...listed])].filter(isSignature).slice(0, WAITING_DESK_KEYS)
    const nonce = newEntryNonce()
    const sealed = place.open ? [] : await Promise.all(sealTo.map(key => signer()?.nip44Encrypt(key, nonce)))
    if (!sealed.every((one): one is string => !!one)) return no()
    const template = await place.template()
    const publishing = liveOfferedPublishDeps()
    if (!template || !publishing) return no()
    const opened = await openEntryPool({
      host, page, title, meaning: place.kind.meaning, template: template.sig, until: latestEntryUntil(Math.floor(Date.now() / 1000)),
      ...(found ? { replaces: { record: found.desk.record, pool: found.pool, host, page: found.path.page, title: found.record.title, until: found.path.until } } : {}),
    }, { newNonce: () => nonce, bytesOf: async sig => sig === template.sig ? template.bytes : publishing.bytesOf(sig) })
    if (!opened.ok) return no(opened.reason)
    // Named only now that the host says the list is open. The code is in it closed to the owner's devices alone.
    const bytes = waitingDeskBytes(place.kind, { record: opened.pool.record, sealTo, ...(place.open ? { nonce } : { nonce: '', sealed }) })
    const sig = await SignatureService.sign(bytes.slice().buffer)
    const sent = await publishing.publish(host, [sig], async asked => asked === sig ? bytes : null)
    if (sent.ok && await readEntryAtom(page, sig, WAITING_DESK_BYTES)) {
      const named = await changeHiveRoots(host, { set: { [place.root]: sig } })
      if (named.ok) return { ok: true }
    }
    // A list nobody can find is not left standing.
    await recycleEntryPool(opened.pool)
    return no()
  } catch { return no() }
}

/** Take no more. */
export async function stopWaiting<D>(place: WaitingOwnerPlace<D>): Promise<WaitingDone> {
  try {
    const at = await standing(place)
    if ('state' in at || !at.found) return no()
    const { host, found } = at
    const done = await closeEntryPool({ pool: found.pool, record: found.desk.record, host, page: found.path.page, until: found.path.until, title: found.record.title })
    return done.ok ? { ok: true } : no(done.reason)
  } catch { return no() }
}

/** Let the link open the host's AI chat, or no more. */
export async function setWaitingAi<D>(place: WaitingOwnerPlace<D>, on: boolean): Promise<WaitingDone> {
  try {
    const at = await standing(place)
    if ('state' in at || !at.found || (on && !at.found.desk.sealed && !place.open)) return no()
    const key = entryIndexKeys(at.found.pool).ai
    const done = await changeHiveRoots(at.host, on ? { set: { [key]: at.found.desk.record } } : { drop: [key] })
    return done.ok ? { ok: true } : no()
  } catch { return no() }
}

/** The replies already seen to since this page was opened. */
const welcomed = new Set<string>()
/** How many domains one look at the list may ask. */
const WELCOMES = 8

/** Follow whoever replied with a host of their own, and take the reply off the list. Nobody is asked or told: whoever has the link was invited. */
async function welcomeReplies<D>(place: WaitingOwnerPlace<D>, pool: string, replies: Iterable<SaidHost & { readonly rows: readonly EntryRow[] }>): Promise<void> {
  const next = [...replies].filter(one => !welcomed.has(`${pool} ${one.host} ${one.key}`)).slice(0, WELCOMES)
  for (const one of next) welcomed.add(`${pool} ${one.host} ${one.key}`)
  for (const one of next) {
    if (await welcomeHost(one)) for (const row of one.rows) await setWaitingOne(place, row, false)
  }
}

/** Take one off the list, or put it back on. */
export async function setWaitingOne<D>(place: WaitingOwnerPlace<D>, row: Pick<EntryRow, 'signer' | 'page'>, waits: boolean): Promise<WaitingDone> {
  try {
    const at = await standing(place)
    if ('state' in at || !at.found) return no()
    const done = await setEntryHidden({ host: at.host, pool: at.found.pool, line: { key: row.signer, page: row.page }, hide: !waits, page: at.found.path.page })
    return done.ok ? { ok: true } : no(done.reason)
  } catch { return no() }
}
