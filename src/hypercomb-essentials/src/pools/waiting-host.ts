// pools/waiting-host.ts
//
// THE REPLY OF SOMEBODY WITH A HOST OF THEIR OWN (documentation/
// invite-links.md; jwize 2026-12-29: "we need to send a request as a reply or
// as a notification of your domain with the code to make sure it is not
// spoofed. Then you can follow them and get their data from the other host").
//
// An invite link says who was invited, never who they are. So the reply says
// a domain, signed by the replier's own key and for this one list, and it goes
// the way anything sent to the list goes: sealed, for its owner alone.
//
//   { "waiting:host": 1, event: <signed event, content {"host","pool"}> }
//
// WHOSE THE DOMAIN IS, THE DOMAIN SAYS. The owner's hive asks the domain
// itself which keys publish there, and the signature must be one of them. That
// question goes to an address a stranger wrote, so only a public name is asked,
// a few at a time and each once (following.ts, waiting-owner.ts).

import { parsePostCode } from '@hypercomb/core'
import { fetchWithDeadline } from '../sharing/bounded-fetch.js'
import { hostZone } from '../sharing/community-hosts.js'
import { fetchHiveIndex } from '../sharing/hive-pointer.js'
import { listedKeys } from '../sharing/key-list.client.js'
import { bareHost } from '../sharing/zone-door.js'
import { postEntryMember } from './open-entries-flows.js'
import { ENTRY_LIMITS, hostOffsetOf, newEntryPage, parseEntryRecord, readEntryAtom, readEntryListing } from './open-entries.js'
import { readWaitingDesk } from './waiting-read.js'
import { sealWaiting, type WaitingKind } from './waiting-seal.js'

/** The kind the reply is signed as. It never travels as an event of its own. */
const REPLY_KIND = 27_236
const REPLY_MARK = 'waiting:host'
const REPLY_CHARS = 2_000

type SignedEvent = { id: string; pubkey: string; created_at: number; kind: number; tags: string[][]; content: string; sig: string }
export interface ReplySigner { signEvent(event: { kind: number; created_at: number; tags: string[][]; content: string; pubkey?: string }): Promise<unknown> }

/** A domain somebody says is theirs. Said and signed, not yet shown to be true. */
export interface SaidHost { readonly host: string; readonly key: string }

/** What a sealed reply says, where it is one signed for this very list; null for anything else. Asks nobody. */
export async function readHostReply(content: string, pool: string): Promise<SaidHost | null> {
  try {
    if (content.length > REPLY_CHARS) return null
    const doc = JSON.parse(content) as Record<string, unknown> | null
    const event = doc?.[REPLY_MARK] === 1 ? doc['event'] as SignedEvent : null
    if (!event || event.kind !== REPLY_KIND) return null
    const { verifyEvent } = await import('nostr-tools/pure')
    if (!verifyEvent({ ...event })) return null
    const said = JSON.parse(event.content) as { host?: unknown; pool?: unknown } | null
    const host = hostZone(said?.host)
    return said?.pool === pool && host && host === said?.host ? { host, key: event.pubkey } : null
  } catch { return null }
}

const originOf = (host: string): string => `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}`

const asked = async (url: string): Promise<unknown> => {
  const answer = await fetchWithDeadline(url, { credentials: 'omit', cache: 'no-store' })
  return answer.ok ? await answer.json() : null
}

/** Whether the domain itself names the key that signed for it. `unreached`: it said nothing either way. Never rejects. */
export async function hostVouches({ host, key }: SaidHost): Promise<'theirs' | 'not' | 'unreached'> {
  const from = originOf(host)
  const [ledger, names] = await Promise.all([
    asked(`${from}/publications.json`).catch(() => null) as Promise<{ sites?: { host?: string; hosts?: { host?: string }[]; publishers?: { pubkey?: string }[] }[] } | null>,
    asked(`${from}/.well-known/nostr.json?name=_`).catch(() => null) as Promise<{ names?: Record<string, unknown> } | null>,
  ])
  if (!ledger && !names) return 'unreached'
  const publishers = new Set<string>()
  try {
    // Only what it says of this very domain: a ledger may list many others.
    for (const site of Array.isArray(ledger?.sites) ? ledger.sites : []) {
      if (bareHost(site?.host) !== host && !site?.hosts?.some(door => bareHost(door?.host) === host)) continue
      for (const one of site.publishers ?? []) publishers.add(String(one?.pubkey ?? '').toLowerCase())
    }
  } catch { /* a ledger that does not read names nobody */ }
  if (names?.names && Object.hasOwn(names.names, '_')) publishers.add(String(names.names['_']).toLowerCase())
  if (publishers.has(key)) return 'theirs'
  // Another device of a publisher's, as the publisher's own signed list says.
  for (const one of [...publishers].filter(each => /^[0-9a-f]{64}$/.test(each)).slice(0, 4)) {
    if ((await listedKeys(host, one).catch(() => null))?.has(key)) return 'theirs'
  }
  return 'not'
}

/** An invite link, taken apart; null for any other text. */
export function readInvite(text: unknown): { readonly origin: string; readonly host: string; readonly record: string; readonly nonce: string } | null {
  try {
    const url = new URL(String(text ?? '').trim())
    const code = parsePostCode(url.hash), host = hostZone(url.host)
    if (!code || !host || url.origin !== originOf(url.host)) return null
    return { origin: url.origin, host, record: code.record, nonce: code.nonce }
  } catch { return null }
}

/** Tell whoever gave this link the domain of this participant's own host. Only ever by their press. Never rejects. */
export async function replyWithHost(link: string, own: string, signer: ReplySigner): Promise<'sent' | 'closed' | 'unreached'> {
  try {
    const invite = readInvite(link), host = hostZone(own)
    if (!invite || !host) return 'closed'
    const bytes = await readEntryAtom(invite.origin, invite.record, ENTRY_LIMITS.recordBytes)
    const opening = bytes ? await parseEntryRecord(bytes, invite.record) : null
    if (!opening?.ok) return 'unreached'
    const { by, meaning } = opening.record
    const index = await fetchHiveIndex(bareHost(invite.origin), by, undefined, { fresh: true })
    if (!index.ok) return 'unreached'
    // Which feature's list it is, the owner's own signed index says.
    for (const root of Object.keys(index.manifest.roots)) {
      const desk = /^([a-z][a-z-]*:desk)(?::|$)/.exec(root)?.[1]
      if (!desk) continue
      const kind: WaitingKind = { desk, meaning, openBytes: REPLY_CHARS }
      const { found } = await readWaitingDesk(kind, root, bareHost(invite.origin), by, invite.origin, one => one.record === invite.record ? invite.nonce : '')
      if (found?.desk.record !== invite.record) continue
      const listing = await readEntryListing(found.path)
      if (!listing.reached) return 'unreached'
      if (listing.state !== 'open') return 'closed'
      const offset = hostOffsetOf(listing, Date.now())
      const event = await signer.signEvent({
        kind: REPLY_KIND, created_at: Math.floor(Date.now() / 1000) + offset, tags: [], content: JSON.stringify({ host, pool: found.pool }),
      })
      const { generateSecretKey } = await import('nostr-tools/pure')
      const secret = generateSecretKey()
      const answer = await postEntryMember({
        path: found.path, pool: found.pool, secretKey: secret, offset,
        entry: { page: newEntryPage(), name: 'Visitor', title: 'Reply', content: await sealWaiting(kind, JSON.stringify({ [REPLY_MARK]: 1, event }), found.desk.sealTo, secret) },
      })
      return answer.ok ? 'sent' : answer.status === 403 || answer.status === 404 ? 'closed' : 'unreached'
    }
    return 'closed'
  } catch { return 'unreached' }
}
