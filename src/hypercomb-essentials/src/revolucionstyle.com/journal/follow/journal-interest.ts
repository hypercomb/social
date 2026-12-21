// revolucionstyle.com/journal/follow/journal-interest.ts
//
// RECOMMEND AND FOLLOW, AS SIGNED INTERESTS (W3-09; plan section 10, "Follow
// and recommend": a signed interest that travels with the entry).
//
// The journal adds no primitive for this. An interest is a PHEROMONE DEPOSIT
// (pheromones/pheromone-deposits.ts; documentation/pheromones.md): a record
// one key signs about one signature, saying "this is worth your attention".
// It is never a category and never a label: what an entry IS stays in the
// entry (CLAUDE.md, "Pheromones are not a categorization tool").
//
//   recommend  deposited on an ENTRY, by the entry document's signature (the
//              `journal` field of a row, journal/entry/journal-row.ts): the
//              smoke itself, whichever row, cover or host shows it.
//   follow     deposited on a WRITER, by the key that wrote: the same key a
//              wall card names as its writer (journal/wall/wall-read.ts).
//
// THE KINDS are the journal's own words in the journal's own namespace, as
// documentation/pheromones.md asks of every kind (`domain:word`). A deposit
// is never rewritten or deleted, so TAKING ONE BACK is a later deposit of the
// word's `-off` kind by the same key: the newest of the pair is what stands.
//
// WHO COUNTS (the sybil rule, documentation/pheromones.md: "a thousand fresh
// pubkeys shouting = one stranger whispering"). A recommendation is counted
// and named only when it comes from a key the reader follows. Anyone else's is
// a whisper: said to exist, never counted, never named. Following is therefore
// the reader's own receptor as much as it is a signal: it decides whose
// interests reach them.
//
// WHOSE INTEREST A RECORD IS. A device may publish for an ANCHOR
// (sharing/key-list.client.ts): it signs with its own key and leaves what it
// signs in the anchor's index, and the anchor's key is the one a wall card
// names as the writer. So a record carries, beside the key that signed it,
// the PERSON it is said for when that is another key: the anchor whose index
// offered it and whose key list names the signer. Everything that groups,
// counts or follows goes by the person (`interestPerson`), so a follow of the
// key the wall shows meets the recommendations that writer's devices signed,
// and two devices of one participant are one reader. Who the person is is
// never read from the record: the reader works it out (journal-interest-read.ts)
// or, for this device's own, the device knows it (journal-interest-keep.ts).
//
// A RECORD IS READ STRICTLY. It arrives from a stranger's host: the event
// kind, the two tags, the preimage the depositor signed (spelled by the
// deposit module's own `depositPreimage`, never by a copy here) and the
// signature are all checked, and the bytes must hash to the name they were
// asked by. Nothing is mended.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers.

import { SignatureService } from '@hypercomb/core'
import { verifyEvent } from 'nostr-tools/pure'
import { PHEROMONE_DEPOSIT_KIND, depositPreimage } from '../../../pheromones/pheromone-deposits.js'

/**
 * The pool a signed interest is kept in on this device, and the offered pool it is left in on a
 * host: the deposits' own (pheromones/pheromone-deposits.ts). Read and offered here, written only there.
 */
export const JOURNAL_INTEREST_POOL_MEANING = 'pheromones:deposits'

/** The namespace the journal's interest kinds are said in (documentation/pheromones.md: namespace = domain). */
export const JOURNAL_INTEREST_NAMESPACE = 'revolucionstyle.com'

/**
 * The journal's interests: each word, the kind that says it, the kind that
 * takes it back, and what it is deposited on. Data: nothing below switches on
 * a word, and a word added here is read, kept, offered and said with no other
 * change (its sentences are keys in this directory's fragment).
 */
export const JOURNAL_INTERESTS = Object.freeze({
  recommend: Object.freeze({ kind: `${JOURNAL_INTEREST_NAMESPACE}:recommend`, off: `${JOURNAL_INTEREST_NAMESPACE}:recommend-off`, on: 'entry' }),
  follow: Object.freeze({ kind: `${JOURNAL_INTEREST_NAMESPACE}:follow`, off: `${JOURNAL_INTEREST_NAMESPACE}:follow-off`, on: 'writer' }),
} as const)

/** One of the journal's interest words. */
export type JournalInterestWord = keyof typeof JOURNAL_INTERESTS

/** The words, in the order they are declared. */
export const JOURNAL_INTEREST_WORDS = Object.freeze(Object.keys(JOURNAL_INTERESTS) as JournalInterestWord[])

export const JOURNAL_INTEREST_LIMITS = Object.freeze({
  /** One signed record, in bytes. A deposit is a few hundred; nothing larger is one. */
  recordBytes: 2 * 1024,
})

/** The kind a word is deposited as: said, or taken back. */
export const interestKind = (word: JournalInterestWord, on = true): string =>
  on ? JOURNAL_INTERESTS[word].kind : JOURNAL_INTERESTS[word].off

type KindSaid = { readonly word: JournalInterestWord; readonly off: boolean }

const BY_KIND: ReadonlyMap<string, KindSaid> = new Map<string, KindSaid>(
  JOURNAL_INTEREST_WORDS.flatMap((word): [string, KindSaid][] => [
    [JOURNAL_INTERESTS[word].kind, { word, off: false }],
    [JOURNAL_INTERESTS[word].off, { word, off: true }],
  ]),
)

/** The word a kind says and whether it takes the word back, or null for a kind that is not the journal's. */
export const interestOfKind = (kind: unknown): KindSaid | null =>
  (typeof kind === 'string' && BY_KIND.get(kind)) || null

// ── a record ────────────────────────────────────────────────────────────────

/** One signed interest, read and verified. */
export interface JournalInterestRecord {
  /** The record's own signature: the name its bytes are held under, and the member an offer names. */
  readonly sig: string
  readonly word: JournalInterestWord
  /** True when this record takes the word back. */
  readonly off: boolean
  /** What it is about: an entry document's signature, or a writer's key. */
  readonly target: string
  /** The key that signed it. */
  readonly depositor: string
  /** When it was signed, whole seconds. */
  readonly at: number
  /**
   * Whose interest it is, when that is not the key that signed it: the anchor
   * a device publishes for (sharing/key-list.client.ts), which is the key a
   * wall card names. Left out, it is the signer's own. Never read from the
   * bytes: whoever hands the record on has checked it.
   */
  readonly person?: string
}

/** Whose interest a record is: the anchor it was said for, else the key that signed it. */
export const interestPerson = (record: JournalInterestRecord): string => record.person ?? record.depositor

/** A record as this device said it: its place in the depositor's own bucket settles two said in one second. */
export interface SaidInterest extends JournalInterestRecord {
  readonly seq?: number
}

/**
 * What some bytes are.
 *   read     one of the journal's interests, verified
 *   other    not the journal's: another deposit kind, or not a deposit
 *   refused  it claims a journal kind and fails a check, or it does not read at all
 */
export type OpenedInterest =
  | { readonly state: 'read'; readonly record: JournalInterestRecord }
  | { readonly state: 'other' }
  | { readonly state: 'refused' }

const HEX64 = /^[0-9a-f]{64}$/
const REFUSED: OpenedInterest = Object.freeze({ state: 'refused' })
const OTHER: OpenedInterest = Object.freeze({ state: 'other' })

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** The first value of a tag, or null. */
const tagOf = (tags: unknown, key: string): string | null => {
  if (!Array.isArray(tags)) return null
  for (const tag of tags) if (Array.isArray(tag) && tag[0] === key && typeof tag[1] === 'string') return tag[1]
  return null
}

/**
 * Open some bytes as one of the journal's interests. Cheapest check first and
 * the curve last, as the deposit module reads its own: size, JSON, the event
 * kind, the journal's kind, the key, the target, the time, the preimage the
 * depositor signed, the name the bytes were asked by, then the signature.
 * Never throws.
 */
export async function openInterestRecord(bytes: Uint8Array, expectedSig?: string): Promise<OpenedInterest> {
  try {
    // Asked of the bytes themselves, never of a constructor: a view made in another realm is still a view.
    if (!ArrayBuffer.isView(bytes) || bytes.byteLength === 0 || bytes.byteLength > JOURNAL_INTEREST_LIMITS.recordBytes) return REFUSED
    let event: Record<string, unknown>
    try {
      const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return REFUSED
      event = parsed as Record<string, unknown>
    } catch { return REFUSED }

    if (event['kind'] !== PHEROMONE_DEPOSIT_KIND) return OTHER
    const kind = tagOf(event['tags'], 'k')
    const said = interestOfKind(kind)
    if (!said || kind === null) return OTHER

    // From here the bytes claim to be the journal's: anything wrong is a refusal, never "something else".
    const depositor = event['pubkey']
    if (typeof depositor !== 'string' || !HEX64.test(depositor)) return REFUSED
    const target = tagOf(event['tags'], 'd')
    if (target === null || !HEX64.test(target)) return REFUSED
    const at = event['created_at']
    if (typeof at !== 'number' || !Number.isSafeInteger(at) || at < 0) return REFUSED
    if (event['content'] !== depositPreimage(target, kind, depositor, at)) return REFUSED

    const sig = await SignatureService.sign(exact(bytes))
    if (expectedSig !== undefined && expectedSig !== sig) return REFUSED
    try { if (!verifyEvent(event as never)) return REFUSED } catch { return REFUSED }

    return { state: 'read', record: Object.freeze({ sig, word: said.word, off: said.off, target, depositor, at }) }
  } catch { return REFUSED }
}

/** One of the journal's interests read from its bytes, or null for anything else. Never throws. */
export async function readInterestRecord(bytes: Uint8Array, expectedSig?: string): Promise<JournalInterestRecord | null> {
  const opened = await openInterestRecord(bytes, expectedSig)
  return opened.state === 'read' ? opened.record : null
}

// ── what stands ─────────────────────────────────────────────────────────────

/** Is `a` said after `b`? Later time; in one second, the later place in one bucket; else a taking back; else by name, so it is settled. */
const after = (a: SaidInterest, b: SaidInterest): boolean => {
  if (a.at !== b.at) return a.at > b.at
  if (a.seq !== undefined && b.seq !== undefined && a.seq !== b.seq) return a.seq > b.seq
  if (a.off !== b.off) return a.off
  return a.sig > b.sig
}

/**
 * What stands of everything said: for each person, word and target, the newest
 * record, kept only when it does not take the word back. The same record
 * heard twice (this device's own, and the copy a host carries) is one record,
 * and the copy that knows its place in the bucket is the one kept. Sorted
 * newest first, then by name.
 */
export function standingInterests(said: readonly SaidInterest[]): JournalInterestRecord[] {
  const once = new Map<string, SaidInterest>()
  for (const record of said) {
    const held = once.get(record.sig)
    if (!held || (held.seq === undefined && record.seq !== undefined)) once.set(record.sig, record)
  }
  const newest = new Map<string, SaidInterest>()
  for (const record of once.values()) {
    const key = `${interestPerson(record)}\n${record.word}\n${record.target}`
    const held = newest.get(key)
    if (!held || after(record, held)) newest.set(key, record)
  }
  return [...newest.values()]
    .filter(record => !record.off)
    .sort((a, b) => b.at - a.at || (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0))
    .map(({ sig, word, off, target, depositor, at, person }) =>
      Object.freeze({ sig, word, off, target, depositor, at, ...(person && person !== depositor ? { person } : {}) }))
}

// ── the reader's view ───────────────────────────────────────────────────────

/** Everything that stands, as one reader sees it. */
export interface InterestView {
  /** The key the reader is read as: the anchor their device publishes for, else its own key. '' for none. */
  readonly own: string
  /** For each word: what it was said about, and the people (`interestPerson`) who say it. */
  readonly said: ReadonlyMap<JournalInterestWord, ReadonlyMap<string, ReadonlySet<string>>>
  /** The writers the reader follows. */
  readonly following: ReadonlySet<string>
}

/**
 * The view over everything heard: this device's own records and the ones the
 * hosts carry, in any order. What stands is worked out here, so a taking back
 * that was heard cancels the record it answers wherever that record came from.
 * `own` is the key the reader is read as (journal-interest-keep.ts
 * `OwnInterests.publisher`), so what a second device of theirs left on a host
 * is theirs here too.
 */
export function interestView(own: string, said: readonly SaidInterest[]): InterestView {
  const key = HEX64.test(String(own ?? '')) ? own : ''
  const words = new Map<JournalInterestWord, Map<string, Set<string>>>()
  for (const word of JOURNAL_INTEREST_WORDS) words.set(word, new Map())
  for (const record of standingInterests(said)) {
    const about = words.get(record.word)
    if (!about) continue
    const keys = about.get(record.target) ?? new Set<string>()
    keys.add(interestPerson(record))
    about.set(record.target, keys)
  }
  const following = new Set<string>()
  if (key) for (const [writer, keys] of words.get('follow') ?? []) if (keys.has(key)) following.add(writer)
  return Object.freeze({ own: key, said: words, following })
}

/** How one word stands on one thing, for one reader. */
export interface InterestSaid {
  /** The reader says it. */
  readonly you: boolean
  /** The keys the reader follows who say it, sorted. Never the reader. */
  readonly by: readonly string[]
  /** Someone the reader does not follow says it: said to exist, never counted, never named. */
  readonly whisper: boolean
}

const NOTHING_SAID: InterestSaid = Object.freeze({ you: false, by: Object.freeze([]) as readonly string[], whisper: false })

/** How a word stands on a target: an entry document's signature for `recommend`, a writer's key for `follow`. */
export function interestSaid(view: InterestView, word: JournalInterestWord, target: string): InterestSaid {
  const keys = view.said.get(word)?.get(target)
  if (!keys?.size) return NOTHING_SAID
  const by: string[] = []
  let whisper = false
  for (const key of keys) {
    if (key === view.own) continue
    if (view.following.has(key)) by.push(key)
    else whisper = true
  }
  return Object.freeze({ you: !!view.own && keys.has(view.own), by: Object.freeze(by.sort()), whisper })
}

/** What a reader would want first: 2 when someone they follow recommends it, 1 when someone they follow wrote it, else 0. */
export function interestRank(view: InterestView, entry: { readonly journal: string; readonly writer: { readonly key: string } }): 0 | 1 | 2 {
  if (interestSaid(view, 'recommend', entry.journal).by.length) return 2
  return view.following.has(entry.writer.key) ? 1 : 0
}

/**
 * Entries in the order a reader's interests give them: recommended by someone
 * they follow, then written by someone they follow, then the rest. Within
 * each, the order they came in is kept (the wall's own newest-first).
 */
export function byInterest<T extends { readonly journal: string; readonly writer: { readonly key: string } }>(view: InterestView, entries: readonly T[]): T[] {
  return entries
    .map((entry, place) => ({ entry, place, rank: interestRank(view, entry) }))
    .sort((a, b) => b.rank - a.rank || a.place - b.place)
    .map(ranked => ranked.entry)
}
