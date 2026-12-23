// revolucionstyle.com/journal/keep/journal-keep.ts
//
// BRING PHONE POSTS HOME (W1-08 `bring`; documentation/open-entry-pools.md,
// "Bring it to my hive"; the master plan's risk "phone posts are dropped
// thirty days after the pool closes").
//
// A phone posts a words-only entry to an open entry pool on the leader's
// host. The host drops it thirty days after the pool closes. Before then the
// leader presses "Bring them" (pools/open-entries-leader.ts `bringPostsHome`)
// and the journal's entry form hands the pool's rows here. Each becomes an
// entry tile in the journal the leader is standing in, kept as its maker made
// it:
//
//   1. THE ROW. A posted member is the same row a room entry of that smoke
//      would be (journal/entry/journal-row.ts `journalRowOfPost`): its title
//      is the row's name, its content resolves to the held entry and the
//      atoms that entry names (the cigar's record, the words). A member that
//      is not a journal post is left in the pool and said.
//   2. ONCE. An entry is home when this hive holds the post's own bytes, by
//      the hash of those bytes: the same question the leader's count of what
//      is not home asks (open-entries-leader.ts `entriesNotHome`). A row home
//      already is skipped, and so is a second poster of the same entry in one
//      bringing. Those bytes are kept LAST, only once the tile names both the
//      entry and the maker's row, so a bringing that stopped anywhere before
//      is finished by the next press.
//   3. THE TILE, under the maker's signature (journal/entry/entry-create.ts
//      `keepBrought`): one press of the leader, every row in turn. The entry
//      is kept under the signature its maker's bytes hash to and named from
//      it; nothing is re-salted, re-signed or rewritten. A name already on
//      the page is refused, never renamed, UNLESS the tile holding it names
//      this same entry (read by the bytes its slot reaches: the history wraps
//      a slot's reference in a meta envelope): that is an earlier bringing of
//      this entry that did not finish, and it is finished, not refused. The
//      making reads its own `unlanded` by those bytes too; a tile it calls
//      unlanded is still looked for here.
//   4. THE MAKER'S ROW beside it: the row's bytes kept as a resource, and its
//      signature in the tile's `journal-entry` slot (JOURNAL_ENTRY_SLOT), so
//      lighting the tile re-offers the maker's own row (journal/offer/). Each
//      entry is handed to the making with its `row`, and the making keeps the
//      row and names it IN THE TILE'S OWN COMMIT (W1-FIX), so a tile it makes
//      never holds the entry without the row. A second commit is written only
//      for a tile an older build left holding the entry without its row
//      (found by `ownTile`), and only when the tile does not name the row.
//
// The press is the leader's own: `bring` is only asked from their button, and
// the press is stamped when it is asked.
//
// A visitor hive only reads and keeps nothing; the making says so. Nothing
// here throws, nothing registers: journal/offer/journal-offer.drone.ts hands
// this in as the form's `bring`, and loads it only when it is asked.

import { SignatureService } from '@hypercomb/core'
import type { EntryFormSource } from '../../../pools/open-entries-forms.js'
import type { EntryRow } from '../../../pools/open-entries.js'
import {
  entryHome,
  keepBrought,
  liveEntryHive,
  type EntryBringRequest,
  type EntryCreateDeps,
  type EntryCreateHive,
  type EntryCreateRefusal,
  type EntryCreated,
} from '../entry/entry-create.js'
import { parseCigarRecord, type CigarRecordDocument } from '../../cigar/cigar-record.js'
import { JOURNAL_SLOT, type Journal } from '../entry/journal-document.js'
import { entryName } from '../entry/entry-name.js'
import { JOURNAL_ENTRY_SLOT, journalRowOfPost } from '../entry/journal-row.js'
import { journalWord } from '../words/journal-words.js'
import { en as ENGLISH } from './words/words.json'

const STORE_KEY = '@hypercomb.social/Store'
const LINEAGE_KEY = '@hypercomb.social/Lineage'

// ── words ───────────────────────────────────────────────────────────────────

/** Every word this directory says, by its key. */
export type KeepWordKey = keyof typeof ENGLISH

/** The keep's word for a key; its English from this directory's fragment where no language service answers. */
export function keepWord(key: KeepWordKey): string {
  const said = journalWord(key)
  return said !== key ? said : ENGLISH[key]
}

/** The sentence for a making's refusal code. */
export const keepRefusalWords = (code: EntryCreateRefusal): string =>
  keepWord(`journal.keep.refusal.${code}` as KeepWordKey)

// ── what it is handed ───────────────────────────────────────────────────────

/** Everything bringing reaches for, each with the hive's own as its default. */
export interface JournalKeepDeps {
  /** History, store and committer: the hive the entries are kept in. */
  readonly hive?: EntryCreateHive | null
  /** Does this hive hold these bytes, by their signature? The leader's own count asks the same. */
  readonly held?: (sig: string) => Promise<boolean>
  /** Where the leader stands. */
  readonly standing?: () => readonly string[]
  /** The clock, in milliseconds: the press is stamped with it. */
  readonly now?: () => number
  /** The making (entry-create.ts `keepBrought`), and what it is handed. */
  readonly keep?: (request: EntryBringRequest, deps: EntryCreateDeps) => Promise<EntryCreated[]>
  readonly create?: Omit<EntryCreateDeps, 'hive' | 'now'>
}

/** One entry's tile this bringing made or finished: the tile, the entry's signature, the maker's row, and how far it got. */
export interface JournalKept {
  readonly segments: readonly string[]
  readonly entry: string
  readonly row: string
  /** The tile names the maker's row in its `journal-entry` slot. */
  readonly rowed: boolean
  /** The post's own bytes are kept: it is home, and no later press brings it again. */
  readonly home: boolean
}

export interface JournalBrought {
  /** Rows this bringing brought home: a tile made, or an earlier one finished. */
  readonly brought: number
  /** The first refusal, in words. Absent when nothing was refused. */
  readonly reason?: string
  readonly kept: readonly JournalKept[]
  /** Rows home already, or a second poster of an entry brought in this bringing. */
  readonly home: number
  /** Members that are not journal posts, left in the pool. */
  readonly strangers: number
}

// ── the hive's own ──────────────────────────────────────────────────────────

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

const liveHeld = async (sig: string): Promise<boolean> => {
  try { return !!(await live<{ getResourceLocal?(sig: string): Promise<Blob | null> }>(STORE_KEY)?.getResourceLocal?.(sig)) } catch { return false }
}

const liveStanding = (): readonly string[] =>
  (live<{ explorerSegments?(): readonly string[] }>(LINEAGE_KEY)?.explorerSegments?.() ?? [])
    .map(part => String(part ?? '').trim()).filter(Boolean)

// ── small things ────────────────────────────────────────────────────────────

const utf8 = new TextEncoder()
const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const signatureOf = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))

/** Keep bytes, and answer whether the store kept them under `sig`. */
const keepBytes = async (hive: EntryCreateHive, bytes: Uint8Array, sig: string): Promise<boolean> =>
  await hive.store.putResource(new Blob([exact(bytes)], { type: 'application/json' })).catch(() => '') === sig

/** The layer at a route, or null; throws where it could not be read. */
const layerAt = async (hive: EntryCreateHive, segments: readonly string[]): Promise<Record<string, unknown> | null> =>
  (await hive.history.currentLayerAt(await hive.history.sign({ explorerSegments: () => [...segments] }))) ?? null

/** Does the slot name `sig` last? Directly, or through the envelope the history wraps a reference in (read by its bytes). */
const slotNames = async (hive: EntryCreateHive, held: unknown, sig: string): Promise<boolean> => {
  const last = Array.isArray(held) ? held[held.length - 1] : held
  if (last === sig) return true
  if (typeof last !== 'string') return false
  const store = hive.store as EntryCreateHive['store'] & {
    getResourceResolvedLocal?(sig: string): Promise<Blob | null | undefined>
    getResource?(sig: string): Promise<Blob | null | undefined>
  }
  try {
    const blob = store.getResourceResolvedLocal ? await store.getResourceResolvedLocal(last) : await store.getResource?.(last)
    return !!blob && await signatureOf(new Uint8Array(await blob.arrayBuffer())) === sig
  } catch { return false }
}

const said = (brought: number, reason: string | undefined, kept: JournalKept[], home: number, strangers: number): JournalBrought =>
  ({ brought, ...(reason !== undefined ? { reason } : {}), kept, home, strangers })

/** A posted row, read as the journal reads one. */
interface Posted {
  /** The post's own bytes, each poster's spelling once: kept, they say the entry is home. */
  readonly contents: { readonly bytes: Uint8Array; readonly sig: string }[]
  readonly row: { readonly sig: string; readonly bytes: Uint8Array }
  /** What the making is handed: the entry under its maker's signature, what it names, and the maker's row to keep in the same commit once the making takes one. */
  readonly entry: EntryBringRequest['entries'][number] & {
    readonly closure: EntryBringRequest['entries'][number]['closure']
    readonly row: { readonly sig: string; readonly bytes: Uint8Array }
  }
  /** The held document, for the name the making gives it. */
  readonly journal: Journal
}

/** The name the making gives a brought entry (entry-create.ts `make`): the cigar's record when the post carried it, the day, the signature. */
const broughtName = async (one: Posted): Promise<string | null> => {
  let cigar: CigarRecordDocument | null = null
  for (const atom of one.entry.closure ?? []) {
    if (atom.of !== 'cigar' || atom.sig !== one.journal.cigar) continue
    const parsed = await parseCigarRecord(atom.bytes, atom.sig)
    if (parsed.ok) { cigar = parsed.record; break }
  }
  const named = entryName({ cigar, when: one.journal.when, sig: one.entry.sig })
  return named.ok ? named.name : null
}

/**
 * The tile under `journal` that already holds this entry, or null: the route
 * the making names it at, when that tile's `journal` slot reaches the entry's
 * own bytes. An earlier bringing that did not finish left it; a tile of the
 * same name holding anything else is not it.
 */
const ownTile = async (hive: EntryCreateHive, journal: readonly string[], one: Posted): Promise<string[] | null> => {
  const name = await broughtName(one)
  if (!name) return null
  const route = [...journal, name]
  try {
    return await slotNames(hive, (await layerAt(hive, route))?.[JOURNAL_SLOT], one.entry.sig) ? route : null
  } catch { return null }
}

/** The maker's row in the tile's `journal-entry` slot: there already (the making kept it), or kept and committed now, then read back. */
const rowBeside = async (hive: EntryCreateHive, segments: readonly string[], row: Posted['row']): Promise<boolean> => {
  try {
    if (await slotNames(hive, (await layerAt(hive, segments))?.[JOURNAL_ENTRY_SLOT], row.sig)) return true
    if (!(await keepBytes(hive, row.bytes, row.sig))) return false
    await hive.committer.importTree([{ segments, layer: { name: segments[segments.length - 1], [JOURNAL_ENTRY_SLOT]: [row.sig] } }])
    return await slotNames(hive, (await layerAt(hive, segments))?.[JOURNAL_ENTRY_SLOT], row.sig)
  } catch { return false }
}

// ── bringing ────────────────────────────────────────────────────────────────

/**
 * Bring an open entry pool's journal posts home as entry tiles, in the
 * journal the leader stands in (an entry's parent when they stand in one).
 * Answers how many came, the first refusal in words, and what was kept.
 * `source` is the pool the rows were read from; the rows carry all that is
 * kept. Never throws.
 */
export async function bringJournalPosts(rows: readonly EntryRow[], _source?: EntryFormSource, deps: JournalKeepDeps = {}): Promise<JournalBrought> {
  try {
    // 1. The rows that are journal posts, each entry once.
    const posted: Posted[] = []
    const byEntry = new Map<string, Posted>()
    let strangers = 0
    let home = 0
    for (const row of Array.isArray(rows) ? rows : []) {
      const made = await journalRowOfPost({ title: row?.title, content: String(row?.content ?? '') })
      if (!made.ok) { strangers++; continue }
      const bytes = utf8.encode(String(row.content))
      const content = { bytes, sig: await signatureOf(bytes) }
      const again = byEntry.get(made.entry.sig)
      if (again) {
        // A second poster of the same entry: brought once, and either spelling then says it is home.
        if (!again.contents.some(one => one.sig === content.sig)) again.contents.push(content)
        home++
        continue
      }
      const makers = { sig: made.sig, bytes: made.bytes }
      const one: Posted = {
        contents: [content],
        row: makers,
        entry: { sig: made.entry.sig, bytes: made.entry.bytes, closure: made.entry.closure, row: makers },
        journal: made.entry.journal,
      }
      byEntry.set(made.entry.sig, one)
      posted.push(one)
    }
    const strangerWords = strangers ? keepWord('journal.keep.not-entry') : undefined

    // 2. Those not home yet.
    const held = deps.held ?? liveHeld
    const wanted: Posted[] = []
    for (const one of posted) {
      let isHome = false
      for (const content of one.contents) if (await held(content.sig).catch(() => false)) { isHome = true; break }
      if (isHome) home++
      else wanted.push(one)
    }
    if (!wanted.length) return said(0, strangerWords, [], home, strangers)

    // 3. The journal they come home to.
    const hive = deps.hive === undefined ? liveEntryHive() : deps.hive
    if (!hive) return said(0, keepRefusalWords('hive'), [], home, strangers)
    let journal: string[]
    try { journal = await entryHome((deps.standing ?? liveStanding)(), hive) } catch { return said(0, keepRefusalWords('unread'), [], home, strangers) }
    if (!journal.length) return said(0, keepWord('journal.keep.root'), [], home, strangers)

    // 4. The tiles, on the leader's one press, each under its maker's signature.
    const now = deps.now ?? Date.now
    const keep = deps.keep ?? keepBrought
    const answers = await keep(
      { press: { at: now() }, journal, entries: wanted.map(one => one.entry) },
      { ...deps.create, hive, now },
    )

    // 5. Each tile that holds its entry, made now or left by an earlier bringing:
    //    the maker's row beside it, then, LAST, the post's own bytes, which say it is home.
    let brought = 0
    let reason: string | undefined
    const kept: JournalKept[] = []
    for (const [at, one] of wanted.entries()) {
      const answer = answers[at]
      let segments: readonly string[] | null = answer?.ok ? answer.segments : null
      if (!answer?.ok) {
        const code = answer?.refusal ?? 'commit'
        // `taken`: the name may be this entry's own unfinished tile. `unlanded`: the
        // making could not read the tile back by its bytes; it may still be there.
        if (code === 'taken' || code === 'unlanded') segments = await ownTile(hive, journal, one)
        if (!segments) { reason ??= keepRefusalWords(code); continue }
      }
      const rowed = await rowBeside(hive, segments!, one.row)
      let landed = rowed
      if (rowed) for (const content of one.contents) if (!(await keepBytes(hive, content.bytes, content.sig))) landed = false
      if (landed) brought++
      else reason ??= keepWord('journal.keep.unfinished')
      kept.push({ segments: segments!, entry: one.entry.sig, row: one.row.sig, rowed, home: landed })
    }
    return said(brought, reason ?? strangerWords, kept, home, strangers)
  } catch {
    return said(0, keepWord('journal.keep.failed'), [], 0, 0)
  }
}
