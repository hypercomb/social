// revolucionstyle.com/decor/settings/traits/setting-traits.ts
//
// A SETTING'S OWN TRAITS: WHAT STANDS WHERE, PER TILE (W3-05).
//
// jwize, 2026-12-08: "The Cigar Journal should allow you to choose a 3D
// setting as well which can have its own traits and host the different
// artifacts." A room hosts the journal's artifacts at its anchors and in its
// holders (W3-R01 seats, W3-R10 the arranged room, W3-01 the kept room). It
// may also ask for things of ITS OWN: words it stands beyond the view's,
// stated on its record (kit/decor.ts `DecorSettingRecord.traits`). This
// file is the one reading of that list. It keeps no list of rooms and no
// list of words: both are the registry's and each record's to say.
//
// WHAT STANDS. The contract's meaning, unchanged: a room's own words are
// ASKED FOR BEYOND the view's. They only ever add. No room takes a word
// away, neither its own nor another room's: a room is not told what other
// rooms keep, so a room a module or the community registers can never
// remove the header, the cigar, the stamp or anything else from the desk or
// the lounge. Keeping a holder out of a room stays with that room's own
// `setOut` and arrangement (W3-R10), as before. Today every record states
// an empty list, so what stands is what stood (`wordsInRoom` answers the
// view's words unchanged).
//
// WHERE IT STANDS: ON WHICH TILE. The journal keeps its room on its
// `setting` tile (settings/pick/setting-word.ts: `room`, and the fields
// W3-R10 and W3-01 add, `arrangement`, `out`, `in`). That tile is the
// room's own tile for this journal, so the room's own traits are filled
// THERE: a child of the `setting` tile named the word fills it, carrying
// the settings document W1-29 reads (typed fields only) and, where it names
// one, the artifact module the tile runs (D-38: a trait is replaced by
// swapping the tile's code). So two journals in the same room can hold two
// boxes, a cedar one and a leather one, and swapping the desk's drawer for
// this journal is a commit on this journal's `setting/drawer` tile.
//
// It is read through the trait provider, by `fillerAt`'s own rule (core's
// `resolveTrait`, asked through `resolveAt` because the route is wanted
// too), once at the `setting` tile and once at the journal. The `setting`
// tile opens as its nearest marked ancestor does, the journal
// (commands/decoration-kind-index.ts `defaultViewWithinSegments`), so it
// has the journal view's traits, which are every registered word, and a
// child of it resolves as that word's filler with no list written here.
// The answer, per word, in order:
//   1. the `setting` tile fills it itself (a child, or a filler chosen on
//      it with `fill`): the `setting` tile;
//   2. the journal fills it itself: the journal. DATA NEVER HEALS: a
//      journal that kept `journal/box` before the box became a room's keeps
//      it; nothing is moved and nothing is deleted;
//   3. neither does (the view's own version, a tile elsewhere in the hive,
//      several offered, nothing): the `setting` tile, so the first keep of a
//      room's own word is born there (the keep path makes the child on
//      'no-tile'). Reading does not change: neither tile has a version of
//      its own, so either reads the same defaults or the same tile found
//      elsewhere.
// Where either read cannot be made, every word stands on the journal, as
// every word did before: what is not read is never decided.
//
// Pure where it can be; the one read never rejects. It registers nothing
// and draws nothing: whoever lays the room asks it (integration: the scene's
// setting seam, `standsAt`, and the trait list the scene brings).

import { sameTraitWord, type TraitProvider, type TraitResolution } from '@hypercomb/core'
import type { DecorSettingRecord } from '../../kit/decor.js'
import { SETTING_WORD } from '../pick/setting-word.js'

/** What this file reads of a room: its word and its own traits. */
export type RoomTraitsRecord = Pick<DecorSettingRecord, 'name' | 'traits'>

/** A trait word as the contract writes one (kit/decor.ts, `conformSetting`). */
const WORD = /^[a-z][a-z0-9-]*$/
const fold = (word: unknown): string => String(word ?? '').trim().toLowerCase()

/**
 * The words a room keeps as its own, folded, each once, in the room's order.
 * What is not a word is left out, and so is the journal's own `setting`
 * word: the room is chosen on that tile, it never stands in itself. No room,
 * or a record that states none, keeps nothing.
 */
export function roomTraitWords(room: Pick<DecorSettingRecord, 'traits'> | null | undefined): string[] {
  const listed: readonly unknown[] = Array.isArray(room?.traits) ? room.traits : []
  const out: string[] = []
  for (const item of listed) {
    const word = fold(item)
    if (WORD.test(word) && word !== SETTING_WORD && !out.includes(word)) out.push(word)
  }
  return out
}

/**
 * The words that stand in a room: the view's words in the view's order,
 * each once, then the room's own words that something answers to (`known`,
 * the registry's `has`) in the room's order. A room's own words only add
 * (the contract: "beyond the view's"); no word of the view is ever left
 * out, and no other room is asked.
 */
export function wordsInRoom(
  view: readonly string[],
  room: Pick<DecorSettingRecord, 'traits'> | null | undefined,
  known: (word: string) => boolean,
): string[] {
  const out: string[] = []
  for (const word of view) {
    const said = fold(word)
    if (said && !out.includes(said)) out.push(said)
  }
  for (const word of roomTraitWords(room)) if (!out.includes(word) && known(word)) out.push(word)
  return out
}

/** The room's own tile for a journal: its `setting` tile, where the room is
 *  kept and its own traits are filled. */
export const roomTile = (journal: readonly string[]): string[] => [...journal, SETTING_WORD]

/** Whether a resolution says the tile fills the word itself: a child of its
 *  own, or a filler chosen on it. A tile elsewhere in the hive, the view's
 *  own version, or nothing at all is not the tile's own. */
const ownFill = (resolution: TraitResolution | undefined): boolean =>
  resolution?.rung === 'child' || resolution?.rung === 'fill'

/** A tile's resolutions, or null where they cannot be read. Never rejects. */
async function resolutionsAt(
  provider: Pick<TraitProvider, 'resolveAt'>,
  tile: readonly string[],
): Promise<readonly TraitResolution[] | null> {
  try {
    const resolved = await provider.resolveAt(tile)
    return Array.isArray(resolved) ? resolved : null
  } catch { return null }
}

/**
 * Which tile each of a room's own words stands on, for one journal (the
 * order is the file's header): the `setting` tile where it fills the word
 * itself; else the journal where it does; else the `setting` tile. Read
 * through the trait provider at both tiles, once each, for all the words.
 * Every word asked is answered; the `setting` word itself always stands on
 * the journal. Where the provider is missing or either answer cannot be
 * read, every word stands on the journal. Never rejects.
 */
export async function roomTraitTiles(
  journal: readonly string[],
  words: readonly string[],
  provider: Pick<TraitProvider, 'resolveAt'> | null | undefined,
): Promise<Map<string, readonly string[]>> {
  const tiles = new Map<string, readonly string[]>()
  const asked = words.map(fold).filter(word => WORD.test(word))
  for (const word of asked) tiles.set(word, [...journal])
  const room = asked.filter(word => word !== SETTING_WORD)
  if (!room.length || typeof provider?.resolveAt !== 'function') return tiles
  const tile = roomTile(journal)
  const [atRoom, atJournal] = await Promise.all([resolutionsAt(provider, tile), resolutionsAt(provider, journal)])
  if (!atRoom || !atJournal) return tiles
  const fills = (resolved: readonly TraitResolution[], word: string): boolean =>
    ownFill(resolved.find(resolution => sameTraitWord(resolution?.word, word)))
  for (const word of room) {
    if (fills(atRoom, word) || !fills(atJournal, word)) tiles.set(word, [...tile])
  }
  return tiles
}
