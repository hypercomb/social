// revolucionstyle.com/journal/kin/kin-entries.ts
//
// THE WALL'S SMOKES, AS KINDRED READS THEM (W3-07). A wall card
// (journal/wall/wall-read.ts `WallCard`) says the smoke's cigar, its writer
// and what it tasted of. Kindred and pairings also ask what moment it was and
// what was had with it, which the entry document holds and the card does not
// carry. So each card's entry document is read here, by its signature:
//
//   1. the answers the card already carries, when it carries them all
//      (`aspects`, should the wall ever keep them): nothing is read;
//   2. the bytes this device holds under the document's signature;
//   3. the hosts that offered the row, at their own origins and nowhere else
//      (journal/wall/door/door-face-read.ts `journalDoorAtom`, as the wall
//      reads it), believed only when they hash to the signature and read as a
//      journal document (journal/entry/journal-document.ts).
//
// A document that cannot be read leaves the card as the wall read it: its
// flavours under the wheel's word, and nothing else. Never dropped.
//
// HOW MANY ARE READ. Only the newest `KIN_MOST.documents` cards that do not
// carry their answers (kin.json) have their document read; every older one
// stands on what its card says. A wall of any size is read in a bounded
// number of round trips, and what is kept never thrashes.
//
// WHO WROTE IT. A smoke is yours only when the wall's `you` node names its
// writer: your own host as the domain the row is credited to, or your own
// key. Your host carrying a row someone else wrote first does not make it
// yours.
//
// WHAT IS KEPT. A document's answers, by its signature, for as long as the
// page lives and no more than `KIN_HELD` of them: content never changes under
// a signature, so a second look at the wall asks no host again. Nothing is
// written anywhere. Every read is bounded in time and size by the readers it
// stands on, a few at a time.
//
// Nothing registers, nothing throws.

import { HOST_CONCURRENCY, mapBounded } from '../../../sharing/bounded-fetch.js'
import { JOURNAL_LIMITS, parseJournalDocument } from '../entry/journal-document.js'
import { journalDoorAtom } from '../wall/door/door-face-read.js'
import type { WallCard } from '../wall/wall-read.js'
import { FLAVOUR_WORD } from '../../wheel/flavor-data.js'
import { KIN_MOST, kinAspects, type KinAspects, type KinSmoke } from './kin-read.js'

const SIG = /^[0-9a-f]{64}$/

/** Documents' answers kept by signature at once; past it the oldest is let go. Above `KIN_MOST.documents`, so one wall never thrashes it. */
export const KIN_HELD = Math.max(512, KIN_MOST.documents * 2)

/** A wall card, as far as kindred reads it; `aspects` when the wall carries them. */
export type KinCard = Pick<WallCard, 'sig' | 'journal' | 'cigar' | 'writer' | 'hosts' | 'nodes'>
  & Partial<Pick<WallCard, 'when' | 'flavours'>>
  & { readonly aspects?: KinAspects }

/** How a document is read. Every part optional: the live readers stand in. */
export interface KinReadIo {
  /** The bytes this device holds under a signature, or null. Never a host. */
  local?(sig: string): Promise<Uint8Array | null>
  /** The bytes a host serves under a signature, no larger than `limit`, or null. */
  atom?(host: string, sig: string, limit: number): Promise<Uint8Array | null>
}

const held = new Map<string, KinAspects>()

const keep = (sig: string, aspects: KinAspects): void => {
  held.delete(sig)
  held.set(sig, aspects)
  while (held.size > KIN_HELD) {
    const oldest = held.keys().next().value
    if (oldest === undefined) break
    held.delete(oldest)
  }
}

/** Let go of every document's answers kept: for a spec. */
export const forgetKinDocuments = (): void => held.clear()

const STORE_KEY = '@hypercomb.social/Store'
type HeldStore = { getResourceLocal?(sig: string): Promise<Blob | null>; getResource?(sig: string): Promise<Blob | null> }

/** The bytes this device holds under a signature: its own store, never a host. */
const liveLocal = async (sig: string): Promise<Uint8Array | null> => {
  try {
    const store = (globalThis as { ioc?: { get?<T>(key: string): T | undefined } }).ioc?.get?.<HeldStore>(STORE_KEY)
    if (!store?.getResourceLocal) return null
    const blob = await store.getResourceLocal(sig)
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null
  } catch { return null }
}

/** One document's answers, from what this device holds, then the hosts that offered it. Null when none reads. */
async function answersOf(journal: string, hosts: readonly string[], io: KinReadIo): Promise<KinAspects | null> {
  if (!SIG.test(journal)) return null
  const kept = held.get(journal)
  if (kept) return kept
  const limit = JOURNAL_LIMITS.documentBytes
  const tries: (() => Promise<Uint8Array | null>)[] = [
    () => (io.local ?? liveLocal)(journal),
    ...hosts.map(host => () => (io.atom ?? journalDoorAtom)(host, journal, limit)),
  ]
  for (const one of tries) {
    const bytes = await one().catch(() => null)
    if (!bytes?.byteLength || bytes.byteLength > limit) continue
    // The reader believes bytes only when they hash to the signature it was asked for.
    const read = await parseJournalDocument(bytes, journal).catch(() => null)
    if (!read?.ok) continue
    const aspects = Object.freeze(kinAspects(read.journal.aspects))
    keep(journal, aspects)
    return aspects
  }
  return null
}

/** The answers a card says without its document: what it tasted of, under the wheel's word. */
const cardAspects = (card: KinCard): KinAspects =>
  card.flavours?.length ? kinAspects({ [FLAVOUR_WORD]: card.flavours }) : {}

/**
 * True when the reader wrote the card: a node the wall marks as yours names
 * its writer, as the domain the row is credited to (its host) or as the key
 * that signed it. A `you` node for another of the hosts that carry the row
 * says only that your host carries it.
 */
export const writtenByYou = (card: Pick<KinCard, 'writer' | 'nodes'>): boolean => {
  const writer = card.writer
  if (!writer) return false
  return (card.nodes ?? []).some(node => node?.you === true && (
    (node.kind === 'domain' && !!writer.host && node.id === writer.host)
    || (node.kind === 'participant' && !!writer.key && node.id === writer.key)))
}

/** One card as kindred reads it, with the answers given. */
export const kinSmokeOf = (card: KinCard, aspects: KinAspects): KinSmoke => ({
  sig: card.sig,
  cigar: SIG.test(card.cigar ?? '') ? card.cigar : '',
  by: String(card.writer?.key ?? ''),
  ...(card.writer ? { writer: card.writer } : {}),
  hosts: card.hosts ?? [],
  ...(Number.isSafeInteger(card.when) ? { when: card.when } : {}),
  ...(writtenByYou(card) ? { you: true } : {}),
  aspects,
})

const carries = (card: KinCard): boolean => !!card.aspects && typeof card.aspects === 'object'

/**
 * The cards whose document is read: the newest `most` of those that do not
 * carry their answers, newest first by their time, a card with no time after
 * every card with one, and the wall's own order breaking ties.
 */
export function kinCardsToRead(cards: readonly KinCard[], most: number = KIN_MOST.documents): Set<KinCard> {
  const bound = Number.isSafeInteger(most) && most > 0 ? most : 0
  const time = (card: KinCard): number => (Number.isSafeInteger(card.when) ? card.when as number : -1)
  const wanting = cards.map((card, at) => ({ card, at })).filter(one => !carries(one.card))
  wanting.sort((a, b) => time(b.card) - time(a.card) || a.at - b.at)
  return new Set(wanting.slice(0, bound).map(one => one.card))
}

/**
 * The wall's cards as kindred reads them, in their order: each card's own
 * answers where it carries them, else its document's (for the newest
 * `KIN_MOST.documents` only, `kinCardsToRead`), else what the card says. A
 * few documents at a time. Never throws.
 */
export async function kinSmokesOf(cards: readonly KinCard[], io: KinReadIo = {}, most: number = KIN_MOST.documents): Promise<KinSmoke[]> {
  const list = Array.isArray(cards) ? cards.filter(card => card && typeof card === 'object') : []
  const toRead = kinCardsToRead(list, most)
  const smokes = await mapBounded(list, HOST_CONCURRENCY, async card => {
    if (carries(card)) return kinSmokeOf(card, kinAspects(card.aspects))
    if (!toRead.has(card)) return kinSmokeOf(card, cardAspects(card))
    const read = await answersOf(String(card.journal ?? ''), card.hosts ?? [], io).catch(() => null)
    // The document says what was answered; the card's flavours stand in only where it could not be read.
    return kinSmokeOf(card, read ?? cardAspects(card))
  }).catch((): (KinSmoke | undefined)[] => list.map(card => kinSmokeOf(card, cardAspects(card))))
  return smokes.filter((smoke): smoke is KinSmoke => !!smoke)
}
