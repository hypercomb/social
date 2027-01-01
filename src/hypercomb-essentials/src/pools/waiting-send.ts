// pools/waiting-send.ts
//
// THE VISITOR'S SIDE OF A WAITING LIST: one thing a visitor wrote, sent to the
// published place they wrote it on (jwize 2026-12-23: "saves to your own
// domain or a preview for the hosts domain"; 2026-12-24: "We can send a link
// as an invite to post information and then share our view which is dependent
// on the host to moderate and then therefor make live").
//
// Nothing is sent but by the visitor's own press, one at a time, and only
// where the place's owner takes them (the desk named in their index,
// pools/waiting-read.ts) and the page was opened by the owner's invite link,
// whose code the shell announces (core post-code.ts). It goes sealed: the host carries it and cannot read
// it. The page's own origin is the only one asked.
//
// EACH THING SENT HAS A KEY OF ITS OWN, drawn when it is first sent and handed
// back for the feature to hold on the device (`WaitingSent`). It names nobody,
// and two things by one person cannot be told to be. Held, because only that
// key can send it again after a change, or take it back.
//
// WORDS ONLY. A pool takes no pictures (a member is 4096 bytes, and a
// signature in it would name something the owner cannot fetch).

import { EffectBus, POST_CODE_EFFECT, isSignature, type PostCode } from '@hypercomb/core'
import { bareHost } from '../sharing/zone-door.js'
import { fetchWithDeadline } from '../sharing/bounded-fetch.js'
import { postEntryMember, type PostEntryResult } from './open-entries-flows.js'
import {
  entryCodeLink, hostOffsetOf, isHidden, newEntryPage, parseHiddenList, readEntryAtom, readEntryListing, ENTRY_LIMITS,
  type EntryHiddenList, type EntryPoolPath,
} from './open-entries.js'
import { readWaitingDesk, type WaitingFound } from './waiting-read.js'
import { sealWaiting, type WaitingKind } from './waiting-seal.js'

/** How one thing was sent to a waiting list: where, by which key, and as what. */
export interface WaitingSent {
  readonly pool: string
  readonly address: string
  readonly by: string
  readonly until: number
  /** Which one of that key's it is. */
  readonly page: string
  /** The secret drawn for this one, and the key it signs as. */
  readonly key: string
  readonly signer: string
  /** The document as it was sent. */
  readonly sig: string
}

/** Where a sent thing stands: with the owner; with them, but changed here since; or looked at by them. */
export type SentStanding = 'waiting' | 'changed' | 'seen'
export type SendOutcome = 'sent' | 'long' | 'full' | 'closed' | 'unreached'
/** `left`: the place takes no more changes, so what it has stays with it. */
export type TakeBackOutcome = 'back' | 'left' | 'unreached'

/** One feature's list, as its visitors' pages send to it. */
export interface WaitingSendPlace {
  readonly kind: WaitingKind
  /** The key of the publisher's index that names the desk. */
  readonly root: string
  /** What the public sees of a member: the same on every one. */
  readonly plain: { readonly name: string; readonly title: string }
}

/** What is sent: its document's signature, and the words-only text. `content` null: it is too long to send. */
export interface WaitingMade { readonly sig: string; readonly content: string | null }

interface Site { readonly host: string; readonly found: WaitingFound; readonly open: boolean; readonly offset: number; readonly hidden: EntryHiddenList | null }

/** How long what the site said, or its silence, stands before it is asked again: a page asks at every redraw. */
const FRESH_MS = 30_000

const hex = (bytes: Uint8Array): string => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
const unhex = (text: string): Uint8Array => Uint8Array.from(text.match(/../g) ?? [], pair => parseInt(pair, 16))

/** Whose site a page is, as the host's own ledger says: this one, or the one at `origin`. */
export async function sitePublishers(origin = location.origin): Promise<string[]> {
  const answer = await fetchWithDeadline(`${origin}/publications.json`, { credentials: 'omit' })
  const { sites } = await answer.json() as { sites?: { host?: string; hosts?: { host?: string }[]; publishers?: { pubkey?: string; primary?: boolean }[] }[] }
  const here = bareHost(origin)
  const mine = sites?.find(one => one.host === here || one.hosts?.some(door => door.host === here))
  return [...mine?.publishers ?? []].sort((a, b) => Number(!!b.primary) - Number(!!a.primary))
    .map(one => String(one.pubkey ?? '').toLowerCase()).filter(isSignature)
}

const pathOf = (sent: WaitingSent): EntryPoolPath => ({ page: location.origin, address: sent.address, by: sent.by, until: sent.until })

/** The host's refusal as one of the few things a person can act on. */
function outcomeOf(answer: Extract<PostEntryResult, { ok: false }>): Exclude<SendOutcome, 'sent'> {
  if (answer.why === 'sign' || answer.status === 413) return 'long'
  if (answer.status === 507 || answer.status === 429) return 'full'
  return answer.status === 403 || answer.status === 404 || answer.status === 410 ? 'closed' : 'unreached'
}

export interface WaitingSender {
  /** The site's address, where it takes what visitors send now; null anywhere else. Never rejects. */
  takes(): Promise<string | null>
  /** Where the link lets this page ask the host's AI (pools/waiting-ask.ts); null where it does not. Never rejects. */
  asks(): Promise<EntryPoolPath | null>
  /** The link this page was opened by; '' where it was opened by none. */
  link(): string
  /** Where one stands with the site; null, never sent. `sig`: its document as it is now. Never rejects. */
  standing(sent: WaitingSent | undefined, sig?: string): Promise<SentStanding | null>
  /** Send one, or send it again in place of what was sent. `sent` is for the feature to hold. Never rejects. */
  send(make: () => Promise<WaitingMade | null>, before: WaitingSent | undefined): Promise<{ readonly outcome: SendOutcome; readonly sent?: WaitingSent }>
  /** Take a sent one back. One never sent is back already. Never rejects. */
  takeBack(sent: WaitingSent | undefined): Promise<TakeBackOutcome>
  /** Forget what the site said (a spec). */
  forget(): void
}

export function waitingSender(place: WaitingSendPlace): WaitingSender {
  // The code this page was opened with. Announced once and held by the bus, so it is heard whenever this is made.
  let code: PostCode | null = null
  EffectBus.on<PostCode>(POST_CODE_EFFECT, one => { if (one?.record !== code?.record || one?.nonce !== code?.nonce) { code = one ?? null; asked = null } })
  let asked: { at: number; site: Promise<Site | null> } | null = null

  async function readSite(): Promise<Site | null> {
    for (const by of await sitePublishers()) {
      const { found } = await readWaitingDesk(place.kind, place.root, location.host, by, location.origin,
        desk => code?.record === desk.record ? code.nonce : '')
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

  const site = (fresh = false): Promise<Site | null> => {
    if (fresh || !asked || Date.now() - asked.at > FRESH_MS) {
      asked = { at: Date.now(), site: readSite().catch(() => null) }
    }
    return asked.site
  }

  return {
    async takes() {
      const at = await site()
      return at?.open ? at.host : null
    },

    link: () => code ? entryCodeLink(`${location.origin}${location.pathname}`, code.record, code.nonce) : '',

    async asks() {
      const at = await site()
      return at?.open && at.found.ai ? at.found.path : null
    },

    async standing(sent, sig) {
      if (!sent) return null
      const at = await site()
      if (at?.found.pool === sent.pool && isHidden(at.hidden, sent.signer, sent.page)) return 'seen'
      return !sig || sig === sent.sig ? 'waiting' : 'changed'
    },

    async send(make, before) {
      try {
        const [at, made] = await Promise.all([site(true), make()])
        if (!at || !made) return { outcome: 'unreached' }
        if (!at.open) return { outcome: 'closed' }
        if (made.content === null) return { outcome: 'long' }
        const { found } = at
        const { generateSecretKey, getPublicKey } = await import('nostr-tools/pure')
        // The same list still: this takes the place of what was sent.
        const again = before?.pool === found.pool ? before : null
        const secret = again ? unhex(again.key) : generateSecretKey()
        const sent: WaitingSent = {
          pool: found.pool, address: found.path.address, by: found.path.by, until: found.path.until,
          page: again?.page ?? newEntryPage(), key: again?.key ?? hex(secret), signer: again?.signer ?? getPublicKey(secret), sig: made.sig,
        }
        const answer = await postEntryMember({
          path: pathOf(sent), pool: found.pool, secretKey: secret, offset: at.offset,
          entry: { page: sent.page, ...place.plain, content: await sealWaiting(place.kind, made.content, found.desk.sealTo, secret) },
        })
        return answer.ok ? { outcome: 'sent', sent } : { outcome: outcomeOf(answer) }
      } catch { return { outcome: 'unreached' } }
    },

    async takeBack(sent) {
      if (!sent) return 'back'
      try {
        const listing = await readEntryListing(pathOf(sent))
        if (!listing.reached) return 'unreached'
        let left = listing.state === 'closed'
        if (listing.state === 'open') {
          const answer = await postEntryMember({
            path: pathOf(sent), pool: sent.pool, secretKey: unhex(sent.key), offset: hostOffsetOf(listing, Date.now()),
            entry: { page: sent.page, ...place.plain, content: '', gone: true },
          })
          if (!answer.ok) {
            const why = outcomeOf(answer)
            if (why === 'unreached') return 'unreached'
            left = true
          }
        }
        return left ? 'left' : 'back'
      } catch { return 'unreached' }
    },

    forget() { asked = null },
  }
}
