// revolucionstyle.com/journal/desk/desk-send.ts
//
// A VISITOR'S ENTRY, SENT TO THE SITE THEY WROTE IT ON (D-52, jwize
// 2026-12-23: "saves to your own domain or a preview for the hosts domain").
//
// Nothing is sent but by the visitor's own press, one entry at a time, and
// only where the site's owner takes entries (desk-seal.ts DESK_ROOT in their
// index). It goes sealed: the host carries it and cannot read it. The site's
// own origin is the only one asked.
//
// EACH ENTRY HAS A KEY OF ITS OWN, drawn when it is first sent and held with
// it on the device (entry/visitor-entries.ts). It names nobody, and two
// entries by one person cannot be told to be. Held, because only that key can
// send the entry again after a change, or take it back.
//
// WORDS AND ANSWERS ONLY. A pool takes no pictures, and a signature in an
// entry would name something the owner cannot fetch: photos and a kept room
// setting stay on the device, and the page says so.

import { isSignature } from '@hypercomb/core'
import { bareHost } from '../../../sharing/zone-door.js'
import { fetchWithDeadline } from '../../../sharing/bounded-fetch.js'
import { postEntryMember, type PostEntryResult } from '../../../pools/open-entries-flows.js'
import {
  hostOffsetOf, isHidden, newEntryPage, parseHiddenList, readEntryAtom, readEntryListing, ENTRY_LIMITS,
  type EntryHiddenList, type EntryPoolPath,
} from '../../../pools/open-entries.js'
import { parseCigarRecord } from '../../cigar/cigar-record.js'
import { liveEntryHive } from '../entry/entry-create.js'
import { makeJournalPost, type MadeJournalPost } from '../entry/journal-document.js'
import { JOURNAL_STORE_KEY, type JournalStore } from '../entry/journal-store.js'
import { visitorEntries, type VisitorSent } from '../entry/visitor-entries.js'
import { readDesk, type DeskFound } from './desk-read.js'
import { sealEntry } from './desk-seal.js'

/** Where a sent entry stands: with the owner; with them, but changed here since; or looked at by them. */
export type SentStanding = 'waiting' | 'changed' | 'seen'
export type SendOutcome = 'sent' | 'long' | 'full' | 'closed' | 'unreached'
/** `left`: the site takes no more changes, so what it has stays with it. */
export type TakeBackOutcome = 'back' | 'left' | 'unreached'

interface Site { readonly host: string; readonly found: DeskFound; readonly open: boolean; readonly offset: number; readonly hidden: EntryHiddenList | null }

/** How long what the site said, or its silence, stands before it is asked again: the page asks at every redraw. */
const FRESH_MS = 30_000
let asked: { at: number; site: Promise<Site | null> } | null = null

const hex = (bytes: Uint8Array): string => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
const unhex = (text: string): Uint8Array => Uint8Array.from(text.match(/../g) ?? [], pair => parseInt(pair, 16))

/** Whose site this page is, as the host's own ledger says. */
async function publishers(): Promise<string[]> {
  const answer = await fetchWithDeadline(`${location.origin}/publications.json`, { credentials: 'omit' })
  const { sites } = await answer.json() as { sites?: { host?: string; hosts?: { host?: string }[]; publishers?: { pubkey?: string; primary?: boolean }[] }[] }
  const here = bareHost(location.host)
  const mine = sites?.find(one => one.host === here || one.hosts?.some(door => door.host === here))
  return [...mine?.publishers ?? []].sort((a, b) => Number(!!b.primary) - Number(!!a.primary))
    .map(one => String(one.pubkey ?? '').toLowerCase()).filter(isSignature)
}

async function readSite(): Promise<Site | null> {
  for (const by of await publishers()) {
    const { found } = await readDesk(location.host, by, location.origin)
    if (!found) continue
    const listing = await readEntryListing(found.path)
    if (!listing.reached || !listing.state) continue
    const bytes = listing.hidden ? await readEntryAtom(location.origin, listing.hidden, ENTRY_LIMITS.hiddenBytes) : null
    return {
      host: bareHost(location.host), found, open: listing.state === 'open', offset: hostOffsetOf(listing, Date.now()),
      hidden: bytes && await parseHiddenList(bytes, listing.hidden!),
    }
  }
  return null
}

function site(fresh = false): Promise<Site | null> {
  if (fresh || !asked || Date.now() - asked.at > FRESH_MS) {
    asked = { at: Date.now(), site: readSite().catch(() => null) }
  }
  return asked.site
}

/** An entry as the site is sent it. Null where the tile holds none. */
export async function postOf(entry: readonly string[]): Promise<{ readonly sig: string; readonly post: MadeJournalPost } | null> {
  const store = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(JOURNAL_STORE_KEY) as Pick<JournalStore, 'read'> | undefined
  const read = await store?.read([...entry])
  if (read?.from !== 'journal' || !read.wordsHeld) return null
  const { when, cigar, setting, aspects, ratings, minutes, salt } = read.journal
  let words = null
  if (cigar) {
    const blob = await liveEntryHive()?.store.getResource?.(cigar)
    const record = blob ? await parseCigarRecord(new Uint8Array(await blob.arrayBuffer()), cigar) : null
    if (record?.ok) {
      const { brand, line, vitola, wrapper, origin } = record.record
      words = { brand, ...(line ? { line } : {}), ...(vitola ? { vitola } : {}), ...(wrapper ? { wrapper } : {}), ...(origin ? { origin } : {}) }
    }
  }
  const post = await makeJournalPost({
    when, salt,
    ...(words ? { cigar: words } : {}),
    ...(setting && !isSignature(setting) ? { setting } : {}),
    ...(read.text ? { words: { text: read.text } } : {}),
    ...(aspects ? { aspects } : {}), ...(ratings ? { ratings } : {}), ...(minutes ? { minutes } : {}),
  })
  return { sig: read.sig, post }
}

const pathOf = (sent: VisitorSent): EntryPoolPath => ({ page: location.origin, address: sent.address, by: sent.by, until: sent.until })

/** What the public sees of a member: the same on every one. */
const PLAIN = { name: 'Visitor', title: 'Journal entry' }

export const deskSend = {
  /** The site's address, where it takes entries now; null anywhere else. Never rejects. */
  async takes(): Promise<string | null> {
    const at = await site()
    return at?.open ? at.host : null
  },

  /** Where an entry stands with the site; null, never sent. Never rejects. */
  async standing(entry: readonly string[], sig?: string): Promise<SentStanding | null> {
    const sent = visitorEntries.sent(entry)
    if (!sent) return null
    const at = await site()
    if (at?.found.pool === sent.pool && isHidden(at.hidden, sent.signer, sent.page)) return 'seen'
    return !sig || sig === sent.sig ? 'waiting' : 'changed'
  },

  async send(entry: readonly string[]): Promise<SendOutcome> {
    try {
      const [at, made] = await Promise.all([site(true), postOf(entry)])
      if (!at || !made) return 'unreached'
      if (!at.open) return 'closed'
      if (!made.post.ok) return 'long'
      const { found } = at
      const { generateSecretKey, getPublicKey } = await import('nostr-tools/pure')
      const before = visitorEntries.sent(entry)
      // The same list still: this takes the place of what was sent.
      const again = before?.pool === found.pool ? before : null
      const secret = again ? unhex(again.key) : generateSecretKey()
      const sent: VisitorSent = {
        pool: found.pool, address: found.path.address, by: found.path.by, until: found.path.until,
        page: again?.page ?? newEntryPage(), key: again?.key ?? hex(secret), signer: again?.signer ?? getPublicKey(secret), sig: made.sig,
      }
      const answer = await postEntryMember({
        path: pathOf(sent), pool: found.pool, secretKey: secret, offset: at.offset,
        entry: { page: sent.page, ...PLAIN, content: await sealEntry(made.post.content, found.desk.sealTo, secret) },
      })
      if (!answer.ok) return outcomeOf(answer)
      await visitorEntries.keepSent(entry, sent)
      return 'sent'
    } catch { return 'unreached' }
  },

  /** Take a sent entry back. One never sent is back already. */
  async takeBack(entry: readonly string[]): Promise<TakeBackOutcome> {
    const sent = visitorEntries.sent(entry)
    if (!sent) return 'back'
    try {
      const listing = await readEntryListing(pathOf(sent))
      if (!listing.reached) return 'unreached'
      let left = listing.state === 'closed'
      if (listing.state === 'open') {
        const answer = await postEntryMember({
          path: pathOf(sent), pool: sent.pool, secretKey: unhex(sent.key), offset: hostOffsetOf(listing, Date.now()),
          entry: { page: sent.page, ...PLAIN, content: '', gone: true },
        })
        if (!answer.ok) {
          const why = outcomeOf(answer)
          if (why === 'unreached') return 'unreached'
          left = true
        }
      }
      await visitorEntries.keepSent(entry, null)
      return left ? 'left' : 'back'
    } catch { return 'unreached' }
  },

  /** Forget what the site said (a spec). */
  forget(): void { asked = null },
}

/** The host's refusal as one of the few things a person can act on. */
function outcomeOf(answer: Extract<PostEntryResult, { ok: false }>): Exclude<SendOutcome, 'sent'> {
  if (answer.why === 'sign' || answer.status === 413) return 'long'
  if (answer.status === 507 || answer.status === 429) return 'full'
  return answer.status === 403 || answer.status === 404 || answer.status === 410 ? 'closed' : 'unreached'
}
