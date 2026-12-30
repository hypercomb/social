// celebration/celebration-network.ts
//
// A NETWORK OF CELEBRATIONS IS A REGISTRY, AND KEEPS NONE OF THEM (jwize
// 2026-12-30: "the network is like a registry and the pages are the
// memorials", "it only makes sense to allow people to host their own
// memorials", "you can't add unless you are a signer", "you can respond and
// you make contributions to someone elses but you can't add your own").
//
// It is a celebration document whose one type of page is a LISTING
// (`life:listing`): a name, a few words, and the address the celebration
// stands at, on a host of its family's own. What is on it:
//
//   ITS OWN HOST'S   every celebration that host already publishes at an
//                    address of its own, found by its public list. Nothing
//                    is added by hand.
//   OTHER HOSTS'     a listing each, asked for by that host's own key and
//                    approved by whoever keeps the network.
//
// ASKING. From their own hive a keeper sends the listing, SIGNED BY THEIR KEY,
// to the network's waiting list. It is sealed like anything sent there. A
// request nobody signed is not read at all, and before one is listed its
// DOMAIN is asked whose key that is (pools/waiting-host.ts `hostVouches`): a
// typed name proves nothing.
//
// A visitor's browser asks only the page it is on.

import { get, isSignature } from '@hypercomb/core'
import { fetchWithDeadline } from '../sharing/bounded-fetch.js'
import { bareHost } from '../sharing/zone-door.js'
import { fetchHiveIndex } from '../sharing/hive-pointer.js'
import { hostZone } from '../sharing/community-hosts.js'
import { postEntryMember } from '../pools/open-entries-flows.js'
import { hostOffsetOf, newEntryPage, readEntryAtom, readEntryListing } from '../pools/open-entries.js'
import { isPublicName } from '../pools/following.js'
import type { ReplySigner } from '../pools/waiting-host.js'
import { readWaitingDesk } from '../pools/waiting-read.js'
import { sealWaiting } from '../pools/waiting-seal.js'
import { sitePublishers } from '../pools/waiting-send.js'
import {
  CELEBRATION_LIMITS, CELEBRATION_SLOT, CELEBRATION_VIEW, makeCelebrationPage, newCelebrationId, newPageSalt, pageFits, parseCelebration, parseCelebrationPage,
  type CelebrationDocument, type CelebrationTemplate,
} from './celebration-document.js'
import { LIFE_LISTING_MEANING, celebrationKind } from './celebration-kinds.js'
import { celebrationDoor, celebrationOwnHost, readSharedPages } from './celebration-pool.js'
import { liveCelebrationHive, readCelebrationTile, saveCelebration, type CelebrationSaved } from './celebration-store.js'
import { writeDefaultView } from '../commands/view-default.js'
import { CELEBRATION_WAITING, celebrationDeskRoot, type WaitingPage } from './celebration-waiting.js'
import { say } from './celebration-words.js'

/** Whether these are a network's types of page. */
export const isNetwork = (templates: readonly Pick<CelebrationTemplate, 'meaning'>[]): boolean =>
  templates.some(one => one.meaning === LIFE_LISTING_MEANING)

/** The most of its words a listing carries: a line or two under the name. */
const LISTING_WORDS = 400

const originOf = (host: string): string => `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}`

/** One celebration on a network, and where it stands. */
export interface NetworkRow {
  /** Its listing's signature, or its own document's. */
  readonly sig: string
  readonly title: string
  readonly says: string
  readonly when: number
  readonly picture?: string
  readonly host: string
  /** It is here by a listing, which its network's keeper may take off. */
  readonly listed: boolean
}

export const networkAddress = (row: Pick<NetworkRow, 'host'>): string => `${originOf(row.host)}/`

/** The host a listing names; '' where it names none that anybody can look up. */
export const listingHost = (values: Readonly<Record<string, unknown>>): string => {
  const host = hostZone(values['address'])
  return isPublicName(host) ? host : ''
}

/** Every celebration on a network, by name. `missing`: its host did not answer. Never rejects. */
export async function readNetwork(
  network: Pick<CelebrationDocument, 'id'>, templates: readonly CelebrationTemplate[],
): Promise<{ readonly rows: readonly NetworkRow[]; readonly missing: boolean }> {
  const door = celebrationDoor(), own = door || await celebrationOwnHost()
  let missing = false
  const [listings, published] = await Promise.all([
    // Only what this network's own host lists: another host's approvals are its own.
    own ? readSharedPages(network, templates, [own]) : [],
    publishedCelebrations(door ? location.origin : own ? originOf(own) : '').catch(() => { missing = true; return [] }),
  ])
  const rows = new Map<string, NetworkRow>()
  for (const { sig, doc, host } of published) {
    if (doc.id !== network.id) rows.set(host, { sig, title: doc.title, says: doc.words, when: 0, host, listed: false, ...(doc.picture ? { picture: doc.picture } : {}) })
  }
  // Newest first: a host listed again says what it says now.
  for (const { sig, page } of listings) {
    const host = listingHost(page.values)
    if (host && !rows.has(host)) rows.set(host, { sig, title: String(page.values['person']), says: String(page.values['words']), when: page.when, host, listed: true })
  }
  return { rows: [...rows.values()].sort((a, b) => a.title.localeCompare(b.title)), missing }
}

const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const wordsIn = (text: string): string[] => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** The celebrations somebody typing a name may mean: those with the most of its words in theirs. */
export function namedIn(typed: string, rows: readonly NetworkRow[]): NetworkRow[] {
  const said = wordsIn(typed)
  const scored = rows.map(row => ({ row, score: wordsIn(row.title).filter(word => said.some(one => one === word || (one.length > 2 && word.startsWith(one)))).length }))
  const best = Math.max(0, ...scored.map(one => one.score))
  return best ? scored.filter(one => one.score === best).map(one => one.row) : []
}

// ── the celebrations a host publishes ───────────────────────────────────────

interface Published { readonly sig: string; readonly doc: CelebrationDocument; readonly host: string }
interface Site { readonly host: string; readonly lineage: string; readonly keys: readonly string[] }

/** How many are read at once: a long list of addresses never floods a phone. */
const AT_ONCE = 8
/** The most one tile's own layer may weigh. */
const LAYER_BYTES = 256 * 1024

async function sitesOf(origin: string): Promise<Site[]> {
  const answer = await fetchWithDeadline(`${origin}/publications.json`, { credentials: 'omit', cache: 'no-store' })
  if (!answer.ok) throw new Error('unread')
  const { sites } = await answer.json() as { sites?: { host?: unknown; lineage?: unknown; hosts?: { host?: unknown }[]; publishers?: { pubkey?: unknown }[] }[] }
  return (Array.isArray(sites) ? sites : []).flatMap(site => {
    const lineage = String(site?.lineage ?? '')
    const keys = (site?.publishers ?? []).map(one => String(one?.pubkey ?? '').toLowerCase()).filter(key => isSignature(key))
    const hosts = [site?.host, ...(site?.hosts ?? []).map(one => one?.host)].map(host => String(host ?? '')).filter(host => /^[a-z0-9.-]+(:\d+)?$/.test(host))
    return lineage && keys.length ? [...new Set(hosts)].map(host => ({ host, lineage, keys })) : []
  })
}

/** The celebration a tile's layer holds, by the layer's signature; null where it holds none. */
async function celebrationOfLayer(origin: string, sig: string): Promise<{ sig: string; doc: CelebrationDocument } | null> {
  const json = async (at: unknown): Promise<Record<string, unknown> | null> => {
    const bytes = isSignature(at) ? await readEntryAtom(origin, at as string, LAYER_BYTES) : null
    try { return bytes ? JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown> : null } catch { return null }
  }
  const slot = (await json(sig))?.[CELEBRATION_SLOT]
  // What a slot names is a reference of one hop (celebration-store.ts `newest`).
  const named = Array.isArray(slot) ? (await json(slot[slot.length - 1]))?.['resource'] : null
  const bytes = isSignature(named) ? await readEntryAtom(origin, named as string, CELEBRATION_LIMITS.documentBytes) : null
  const read = bytes ? await parseCelebration(bytes, named as string) : null
  return read?.ok ? { sig: read.sig, doc: read.celebration } : null
}

/** The celebrations a host already publishes, each at an address of its own; `only`: at this address. */
async function publishedCelebrations(origin: string, only?: string): Promise<(Published & { readonly by: string })[]> {
  if (!origin) return []
  const here = bareHost(origin)
  const sites = (await sitesOf(origin)).filter(site => only === undefined || site.host === only)
  const roots = new Map<string, Readonly<Record<string, string>>>()
  await Promise.all([...new Set(sites.flatMap(one => one.keys))].slice(0, AT_ONCE).map(async key => {
    const read = await fetchHiveIndex(here, key)
    if (read.ok) roots.set(key, read.manifest.roots)
  }))
  const tiles = new Map<string, { host: string; by: string }>()
  for (const { host, lineage, keys } of sites) {
    const by = keys.find(key => isSignature(roots.get(key)?.[lineage]))
    const sig = by && roots.get(by)![lineage]!
    if (sig && !tiles.has(sig)) tiles.set(sig, { host, by })
  }
  const out: (Published & { by: string })[] = [], waits = [...tiles]
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = waits.shift(); next; next = waits.shift()) {
      const read = await celebrationOfLayer(origin, next[0]).catch(() => null)
      if (read) out.push({ ...read, ...next[1] })
    }
  }))
  return out
}

// ── asking to be listed ─────────────────────────────────────────────────────

const JOIN_MARK = 'celebration:join'
/** The kind a request is signed as. It never travels as an event of its own. */
const JOIN_KIND = 27_237

type SignedEvent = { id: string; pubkey: string; created_at: number; kind: number; tags: string[][]; content: string; sig: string }

/** A request as the network's keeper opens it: the listing, and the key that asks. */
export interface WaitingListing extends WaitingPage { readonly host: string; readonly key: string }

/** What a sealed request says, where it is a listing for this very network, signed; null for anything else. Asks nobody. */
export async function readJoin(content: string, network: Pick<CelebrationDocument, 'id'>, templates: readonly CelebrationTemplate[]): Promise<WaitingListing | null> {
  try {
    const doc = JSON.parse(content) as Record<string, unknown> | null
    const event = doc?.[JOIN_MARK] === 1 ? doc['event'] as SignedEvent : null
    if (!event || event.kind !== JOIN_KIND || typeof event.content !== 'string') return null
    const { verifyEvent } = await import('nostr-tools/pure')
    if (!verifyEvent({ ...event })) return null
    const read = await parseCelebrationPage(new TextEncoder().encode(event.content))
    if (!read.ok || read.page.of !== network.id || read.page.pictures || !templates.some(template => pageFits(read.page, template))) return null
    const host = listingHost(read.page.values)
    return host && host === read.page.values['address'] ? { sig: read.sig, bytes: read.bytes, page: read.page, host, key: event.pubkey } : null
  } catch { return null }
}

export type Joined = 'sent' | 'first' | 'bad' | 'none' | 'closed' | 'key' | 'unreached'

/**
 * Ask the network at `typed` to list this celebration, which stands at
 * `address` on a host of this participant's own. Only ever by their press.
 * `first`: it does not stand there by itself. `none`: no network stands there. `key`: this hive has no key to sign with.
 * Never rejects.
 */
export async function askToJoin(typed: string, address: string, celebration: Pick<CelebrationDocument, 'id' | 'title' | 'words'>): Promise<{ readonly came: Joined; readonly host: string }> {
  const host = hostZone(typed), at = hostZone(address)
  try {
    if (!host || !at) return { came: 'bad', host }
    let signer: ReplySigner | undefined
    try { signer = get<ReplySigner>('@diamondcoreprocessor.com/NostrSigner') } catch { /* said below */ }
    if (!signer) return { came: 'key', host }
    // The address is to open this very celebration, as anybody would find it there.
    if (!(await publishedCelebrations(originOf(at), at).catch(() => [])).some(one => one.doc.id === celebration.id)) return { came: 'first', host }
    const origin = originOf(host)
    const [network] = await publishedCelebrations(origin, host)
    const listing = (await celebrationKind('network')).templates[0]!
    if (!network || !network.doc.templates.includes(listing.sig)) return { came: 'none', host }
    for (const by of new Set([network.by, ...await sitePublishers(origin)])) {
      const { found } = await readWaitingDesk(CELEBRATION_WAITING, celebrationDeskRoot(network.doc.id), host, by, origin)
      if (!found) continue
      const pool = await readEntryListing(found.path)
      if (!pool.reached) return { came: 'unreached', host }
      if (pool.state !== 'open') return { came: 'closed', host }
      const offset = hostOffsetOf(pool, Date.now()), now = Math.floor(Date.now() / 1000) + offset
      const words = [...celebration.words.trim()].slice(0, LISTING_WORDS).join('').trim() || celebration.title
      const page = await makeCelebrationPage({
        of: network.doc.id, meaning: LIFE_LISTING_MEANING, values: { person: celebration.title, words, address: at }, when: now, salt: newPageSalt(),
      })
      if (!page.ok) return { came: 'bad', host }
      const event = await signer.signEvent({ kind: JOIN_KIND, created_at: now, tags: [], content: new TextDecoder().decode(page.bytes) })
      if (!event) return { came: 'key', host }
      const { generateSecretKey } = await import('nostr-tools/pure')
      const secret = generateSecretKey()
      const answer = await postEntryMember({
        path: found.path, pool: found.pool, secretKey: secret, offset,
        entry: { page: newEntryPage(), name: 'Visitor', title: 'A request', content: await sealWaiting(CELEBRATION_WAITING, JSON.stringify({ [JOIN_MARK]: 1, event }), found.desk.sealTo, secret) },
      })
      return { came: answer.ok ? 'sent' : answer.status === 403 || answer.status === 404 ? 'closed' : 'unreached', host }
    }
    return { came: 'closed', host }
  } catch { return { came: 'unreached', host } }
}

// ── beginning one ───────────────────────────────────────────────────────────

/** Make the tile a network, where it holds no celebration yet. One that is there already is left as it is. */
export async function beginNetwork(route: readonly string[]): Promise<CelebrationSaved | null> {
  if (!liveCelebrationHive() || (await readCelebrationTile(route)).state !== 'none') return null
  const { templates, look } = await celebrationKind('network')
  const saved = await saveCelebration(route, {
    id: newCelebrationId(), title: say('celebration.network.title'), words: say('celebration.network.words'),
    ...(look ? { look: look.sig } : {}), templates: templates.map(one => one.sig),
  }, [...templates, ...(look ? [look] : [])].map(one => ({ sig: one.sig, bytes: one.bytes })))
  // What the word made of the tile is what it opens as, over whatever it opened as before.
  if (saved.ok) await writeDefaultView(route, CELEBRATION_VIEW).catch(() => undefined)
  return saved
}
