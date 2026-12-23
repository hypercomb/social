// revolucionstyle.com/decor/scene/seams/entry.ts
//
// SEAM (CT11): the entry the scene is made for, and the press that starts a
// new one. Owner: W1-28.
//
// WHICH ENTRY. The tile the participant stands on, and the scene follows them
// when they walk to another (`at`, `watch`).
//
// A NEW SMOKE (`begin`). On the participant's own press, and only then:
//
//   1. the press is read first. A press is answered once and only while it
//      is fresh (journal/entry/entry-create.ts `readPress`), so the bus
//      replaying an ask to a scene that wakes late, or to a second listener,
//      makes nothing;
//   2. the journal it is made in is where the participant stands, or, when
//      they stand in an entry or one of its traits, that entry's journal
//      (`entryHome`), so a new smoke lands beside the one they are in;
//   3. the tile is made, named, marked and titled (`createEntry`);
//   4. the scene is opened on it (`open`): asked as any tile is asked to open
//      as a view, `view:open-for-tile`, stamped now. The lifecycle seam walks
//      there and brings the journal up (seams/lifecycle.ts), and the hive
//      wakes the scene for that ask if it sleeps.
//
// It answers what happened and says nothing itself: whoever wires the press
// (`journal new`, W1-27; a press in the room later) puts a refusal into words.
// Nothing here listens for an effect or runs at load, so importing this file
// makes nothing.

import { EffectBus } from '@hypercomb/core'
import type { CigarWords } from '../../../cigar/cigar-record.js'
import {
  createEntry,
  entryHome,
  liveEntryHive,
  readPress,
  type EntryCreated,
  type EntryCreateDeps,
  type EntryPress,
} from '../../../journal/entry/entry-create.js'
import { openEntries, type OpenEntryListener } from '../../../journal/entry/entry-open.js'
import { JOURNAL_VIEW } from '../../kit/decor.js'
import { sceneService } from '../scene-host.js'

type LineageShape = EventTarget & { explorerSegments?: () => readonly string[] }

const LINEAGE = '@hypercomb.social/Lineage'
/** The effect a tile is asked to open as a view on. */
const OPEN_FOR_TILE = 'view:open-for-tile'

/** A press to start a new smoke: when it was pressed, and where, and the cigar when one is chosen. The queen's `JournalSubWordAsked` is one. */
export interface SceneEntryAsk extends EntryPress {
  /** Where the participant stood when they pressed. Defaults to where they stand now. */
  readonly segments?: readonly string[]
  readonly cigar?: CigarWords
}

export interface SceneEntry {
  /** The tile the scene is made for, as segments. */
  at(): string[]
  /** Be told when that changes. Answers the way to stop being told. */
  watch(change: () => void): () => void
  /** Start a new smoke on the participant's press: make the entry tile in their journal and open the scene on it. Never throws. */
  begin(ask: SceneEntryAsk, deps?: EntryCreateDeps): Promise<EntryCreated>
  /** The entry open where the scene stands, read once from what was left open:
   *  its tile, or [] while a new one is not made (journal/entry/entry-open.ts). */
  opened(room: readonly string[]): readonly string[]
  settled(room: readonly string[]): Promise<void>
  hears(room: readonly string[], listener: OpenEntryListener): () => void
  /** Open the scene on a tile. */
  open(segments: readonly string[]): void
}

const here = (): string[] => [...(sceneService<LineageShape>(LINEAGE)?.explorerSegments?.() ?? [])]

export const sceneEntry: SceneEntry = {
  at: here,
  watch: change => {
    sceneService<LineageShape>(LINEAGE)?.addEventListener?.('change', change)
    return () => { sceneService<LineageShape>(LINEAGE)?.removeEventListener?.('change', change) }
  },
  opened: room => openEntries.at(room).entry ?? [],
  settled: room => openEntries.settle(room),
  hears: (room, listener) => openEntries.hears(room, listener),
  begin: async (ask, deps = {}) => {
    // Nothing is read for a press that will not be answered.
    if (readPress(ask, (deps.now ?? Date.now)()) !== 'fresh') return { ok: false, refusal: 'press' }
    const hive = deps.hive === undefined ? liveEntryHive() : deps.hive
    if (!hive) return { ok: false, refusal: 'hive' }
    let journal: string[]
    try {
      journal = await entryHome(ask.segments ? [...ask.segments] : here(), hive)
    } catch (error) {
      return { ok: false, refusal: 'unread', error }
    }
    const made = await createEntry({
      press: { at: ask.at },
      journal,
      ...(ask.cigar !== undefined ? { cigar: ask.cigar } : {}),
    }, { ...deps, hive })
    if (made.ok) sceneEntry.open(made.segments)
    return made
  },
  open: segments => {
    EffectBus.emit(OPEN_FOR_TILE, { view: JOURNAL_VIEW, segments: [...segments], at: Date.now() })
  },
}
