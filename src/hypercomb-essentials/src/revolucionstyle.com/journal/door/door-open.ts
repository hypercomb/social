// revolucionstyle.com/journal/door/door-open.ts
//
// A CARD ON A DOOR, OPENED WHERE IT CAN BE READ (W3-10). The door's wall shows
// the rows its zone offers, each the entry's one card (journal/wall/
// wall-card.ts, W3-R12). A card names its entry by the document's signature,
// never by a tile, so opening it is finding the tile on this door that holds
// that document: a child of the journal the visitor stands in whose own layer
// names it in its `journal` slot (directly, or through the envelope the
// history wraps a reference in: journal-store.ts `slotNames`, read by the
// bytes it reaches). Found, the tile is asked to open as the journal's view
// (`view:open-for-tile`, stamped now), as the sheaf opens an earlier sheet:
// the hive walks there, and the scene shows the entry, reading only.
//
// A card whose entry is not a tile here (a guest's post the zone hosts, kept
// in its writer's own journal) is not walked to: nothing on this door holds
// it. That is said in a sentence, on the card that was pressed and where the
// hive says what happened, never by walking somewhere empty.
//
// Is a place an ENTRY, or the journal? The entry seam's own answer
// (journal/entry/entry-create.ts `entryHome`): a place is the journal when
// neither it nor any tile above it names a journal document; otherwise it is
// an entry, or a trait of one. The layers are read the way the level roster
// reads them (core `resolveLevelLayer`: the place's own bag, else the walk
// down from the root), so a tile the visitor has not been into is read too.
//
// Reads only: nothing here writes, and every read is through the hive's own
// services, asked by key, never a private walk of the store.

import { EffectBus, childLayersOf, resolveLevelLayer, type RosterHistory, type RosterStore } from '@hypercomb/core'
import { JOURNAL_VIEW } from '../../decor/kit/decor.js'
import { entryHome } from '../entry/entry-create.js'
import { JOURNAL_SLOT } from '../entry/journal-document.js'
import { slotReach, type SlotReader, type SlotReached } from '../entry/journal-store.js'
import type { WallCard } from '../wall/wall-read.js'
import { journalWord } from '../words/journal-words.js'

/** The keys the hive's services are registered under, as their bees name them. */
export const JOURNAL_DOOR_SERVICE_KEYS = Object.freeze({
  history: '@diamondcoreprocessor.com/HistoryService',
  bytes: '@hypercomb.social/Store',
} as const)

/** The effect a tile is asked to open as a view on. */
export const JOURNAL_DOOR_OPEN = 'view:open-for-tile'

/** What finding and opening an entry reads. Left out, the live hive's. */
export interface JournalDoorOpenDeps {
  readonly history?: RosterHistory | null
  readonly bytes?: (RosterStore & SlotReader) | null
  /** Ask a tile to open as a view. */
  emit?(effect: string, payload: unknown): void
  /** Say a sentence where the hive says what happened. */
  notice?(message: string): void
  /** Say on the card itself why it cannot be opened here. */
  refused?(card: WallCard, message: string): void
  /** The journal's word for a key. */
  say?(key: string, params?: Record<string, string | number>): string
}

const live = <T>(key: string): T | null => {
  try { return (globalThis as { ioc?: { get?<V>(key: string): V | undefined } }).ioc?.get?.<T>(key) ?? null } catch { return null }
}

const historyOf = (deps: JournalDoorOpenDeps): RosterHistory | null =>
  deps.history !== undefined ? deps.history : live<RosterHistory>(JOURNAL_DOOR_SERVICE_KEYS.history)

const bytesOf = (deps: JournalDoorOpenDeps): (RosterStore & SlotReader) | null =>
  deps.bytes !== undefined ? deps.bytes : live<RosterStore & SlotReader>(JOURNAL_DOOR_SERVICE_KEYS.bytes)

const path = (at: readonly string[]): string[] => at.map(part => String(part ?? '').trim()).filter(Boolean)

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((part, index) => part === b[index])

/** The hive's history, as the entry seam asks it, each place read as the level roster reads it. */
const rosterRead = (history: RosterHistory) => {
  const places = new Map<string, string[]>()
  return {
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => {
      const place = [...lineage.explorerSegments()]
      const key = JSON.stringify(place)
      places.set(key, place)
      return key
    },
    currentLayerAt: async (key: string) => (await resolveLevelLayer(places.get(key) ?? [], history)).layer,
  }
}

/** Where the hive says what happened. */
export const journalDoorNotice = (message: string): void => { EffectBus.emit('activity:log', { message, icon: '◇' }) }

/**
 * Is the place an entry, or a trait of one: it or a tile above it names a
 * journal document (the entry seam's `entryHome`). False for the journal, and
 * where the hive cannot be asked at all (then nothing is known to be an
 * entry, and the door's face may stand). A layer on the way that cannot be
 * read rejects: the landing takes that as an entry and lays nothing.
 */
export async function journalDoorIsEntry(at: readonly string[], deps: JournalDoorOpenDeps = {}): Promise<boolean> {
  const history = historyOf(deps)
  const place = path(at)
  if (!history || !place.length) return false
  return !same(await entryHome(place, { history: rosterRead(history) }), place)
}

/** What a slot names, as the entry seam reads it (journal-store.ts `slotNames`): its last signature, and the document the bytes it reaches hash to. */
async function slotHolds(bytes: RosterStore & SlotReader, slot: unknown): Promise<string[]> {
  const read = bytes.getResourceResolvedLocal ?? bytes.getResource
  const none = async (): Promise<null> => null
  let reached: SlotReached | null = null
  try { reached = await slotReach(read ? held => read.call(bytes, held) : none, slot) } catch {
    // A read that fails still names what the slot holds last.
    reached = await slotReach(none, slot).catch(() => null)
  }
  return [reached?.held, reached?.sig].filter((sig): sig is string => !!sig)
}

/**
 * The entries this door holds under `journal`: each document a child of the
 * journal names in its own `journal` slot (directly, or through the
 * history's envelope), by signature, to that child's tile. The first child
 * naming a document holds it. Empty when the journal cannot be read, or the
 * hive cannot be asked. Read once, it tells every card on the wall whether it
 * can be opened here (the landing's `openable`).
 */
export async function journalDoorHeld(journal: readonly string[], deps: JournalDoorOpenDeps = {}): Promise<ReadonlyMap<string, readonly string[]>> {
  const held = new Map<string, readonly string[]>()
  const history = historyOf(deps)
  const bytes = bytesOf(deps)
  if (!history || !bytes) return held
  const home = path(journal)
  let children: Array<{ name: string; layer: Record<string, unknown> }> = []
  try {
    const layer = (await resolveLevelLayer(home, history)).layer
    if (!layer) return held
    children = await childLayersOf(layer, history, bytes)
  } catch { return held }
  for (const child of children) {
    for (const sig of await slotHolds(bytes, child.layer?.[JOURNAL_SLOT])) {
      if (!held.has(sig)) held.set(sig, Object.freeze([...home, child.name]))
    }
  }
  return held
}

/**
 * The tile on this door that holds a card's entry: a child of `journal`
 * whose own layer names the card's document. Null when none does, or the
 * journal cannot be read.
 */
export async function journalDoorEntryTile(journal: readonly string[], card: Pick<WallCard, 'journal'>, deps: JournalDoorOpenDeps = {}): Promise<string[] | null> {
  const wanted = String(card?.journal ?? '')
  if (!/^[0-9a-f]{64}$/.test(wanted)) return null
  const tile = (await journalDoorHeld(journal, deps)).get(wanted)
  return tile ? [...tile] : null
}

/**
 * Open a card's entry where it can be read: walk to its tile on this door as
 * the journal's view. Answers true when it was asked to open; false, with the
 * reason said on the card and where the hive says what happened, when nothing
 * on this door holds it.
 */
export async function openJournalDoorCard(journal: readonly string[], card: WallCard, deps: JournalDoorOpenDeps = {}): Promise<boolean> {
  const tile = await journalDoorEntryTile(journal, card, deps)
  if (tile) {
    ;(deps.emit ?? ((effect, payload) => EffectBus.emit(effect, payload)))(JOURNAL_DOOR_OPEN, { view: JOURNAL_VIEW, segments: tile, at: Date.now() })
    return true
  }
  const message = (deps.say ?? journalWord)('journal.door.elsewhere')
  try { deps.refused?.(card, message) } catch { /* the card is gone; the hive still says it */ }
  ;(deps.notice ?? journalDoorNotice)(message)
  return false
}
