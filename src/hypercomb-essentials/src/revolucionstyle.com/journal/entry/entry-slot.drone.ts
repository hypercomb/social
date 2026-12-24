// revolucionstyle.com/journal/entry/entry-slot.drone.ts
//
// THE ENTRY'S BEE (W1-03). The one bee of journal/entry/: it declares the
// layer slot an entry is kept in, and registers the store every caller keeps
// and reads an entry through.
//
//   · THE SLOT. `journal` (journal-document.ts `JOURNAL_SLOT`): the signature
//     of the entry's document, newest last. No trigger: the store commits it
//     itself, through LayerCommitter.update, naming only that slot.
//   · THE STORE. journal-store.ts, bound to the hive's HistoryService, Store
//     and LayerCommitter (and NotesService, for the oldest place an entry's
//     words were kept: a tile's first note), each asked for when it is used,
//     so one that arrives after this bee is still found. Registered under
//     `JOURNAL_STORE_KEY`. It binds no aspect words: a caller reading an old
//     page names them (`known`), or no line of the page is read as an answer.
//
//   · THE COVER (W3-R08). It declares the `journal-cover` slot beside the
//     entry's (journal-cover.ts `JOURNAL_COVER_SLOT`; the store commits it
//     itself, so no trigger either), and it is where a kept entry comes to
//     be owed its picture: when a keep through the store changed the entry,
//     the one that takes an entry's still is told (decor/scene/seams/
//     still.ts `sceneStill.kept`), which takes and holds it once the page is
//     quiet and no scene is up, and names it on nothing: only a post names a
//     cover, on the participant's own press. That seam is brought only then, never as this bee
//     loads, and a keep never waits for it or fails for it: an entry with
//     no cover is still an entry.
//
// It stays awake: it declares no `renders` and no `wakesOn`, so the startup
// barrel loads it, and a scene that sleeps until its view is entered never
// finds the slot undeclared. It does nothing when pulsed.
//
// The old `journal:entries` records are read through the store's `legacy()`
// only when the participant presses to see them (D-35). The retired
// `hc:journal-index` key is READ for that and nothing else; this bee writes
// no storage of its own.

import { Drone } from '@hypercomb/core'
import { JOURNAL_COVER_SLOT } from './journal-cover.js'
import { JOURNAL_SLOT } from './journal-document.js'
import { JOURNAL_STORE_KEY, JournalStore, type EntryChange, type EntryHive, type EntryKept } from './journal-store.js'
import { LEGACY_INDEX_STORAGE_KEY } from './legacy-entries.js'
import type { LegacyEntriesRead } from './legacy-entries.js'
import { overVisitorsDesk } from './visitor-desk.js'

const ENTRY_SLOT_DRONE_KEY = '@revolucionstyle.com/EntrySlotDrone'
const SLOT_REGISTRY_KEY = '@diamondcoreprocessor.com/LayerSlotRegistry'
const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'
const STORE_KEY = '@hypercomb.social/Store'
const COMMITTER_KEY = '@diamondcoreprocessor.com/LayerCommitter'
const NOTES_KEY = '@diamondcoreprocessor.com/NotesService'

type SlotRegistryShape = { register(slot: { slot: string; triggers: readonly string[] }): void }

/** The slot an entry document is named in, with no trigger: the store commits it itself. */
export const JOURNAL_SLOT_DECLARATION = Object.freeze({ slot: JOURNAL_SLOT, triggers: [] as string[] })

/** The slot an entry's cover record is named in, with no trigger: the store commits it itself. */
export const JOURNAL_COVER_SLOT_DECLARATION = Object.freeze({ slot: JOURNAL_COVER_SLOT, triggers: [] as string[] })

/** The hive's services, asked for each time: undefined until the three it writes through are there; the notes when they are. */
const hive = (): EntryHive | undefined => {
  const history = window.ioc.get<EntryHive['history']>(HISTORY_KEY)
  const store = window.ioc.get<EntryHive['store']>(STORE_KEY)
  const committer = window.ioc.get<EntryHive['committer']>(COMMITTER_KEY)
  const notes = window.ioc.get<NonNullable<EntryHive['notes']>>(NOTES_KEY)
  return history && store && committer ? overVisitorsDesk({ history, store, committer, ...(notes ? { notes } : {}) }) : undefined
}

/** What the retired key held, parsed; undefined when it holds nothing readable. Read only. */
const retiredIndex = (): unknown => {
  try {
    const raw = globalThis.localStorage?.getItem(LEGACY_INDEX_STORAGE_KEY)
    return raw ? JSON.parse(raw) : undefined
  } catch { return undefined }
}

/**
 * A kept entry is owed its cover. The one that takes an entry's still is
 * brought now, not as the bee loads, and told the tile; it takes and holds
 * the picture when the page is quiet, and the next post names it. Nothing waits for it and nothing fails for it.
 */
const oweCover = (at: readonly string[]): void => {
  void import('../../decor/scene/seams/still.js')
    .then(seam => { seam.sceneStill.kept(at) })
    .catch(() => undefined)
}

/**
 * The store, with the old records read the way the participant's old list
 * was kept, and with every keep that changed an entry owing it its cover.
 */
class EntryStore extends JournalStore {
  override legacy(fallbackIndex: unknown = retiredIndex()): Promise<LegacyEntriesRead> {
    return super.legacy(fallbackIndex)
  }

  override keep(at: readonly string[], change: EntryChange): Promise<EntryKept> {
    const route = [...at]
    const kept = super.keep(route, change)
    void kept.then(answer => { if (answer.ok && answer.changed) oweCover(route) }, () => undefined)
    return kept
  }
}

export class EntrySlotDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Declares the layer slots a journal entry and its cover are kept in, and keeps the store every entry is read and written through.'

  protected override sense = (): boolean => false
}

window.ioc.register(JOURNAL_STORE_KEY, new EntryStore(hive))
window.ioc.whenReady<SlotRegistryShape>(SLOT_REGISTRY_KEY, slots => {
  slots.register(JOURNAL_SLOT_DECLARATION)
  slots.register(JOURNAL_COVER_SLOT_DECLARATION)
})

window.ioc.register(ENTRY_SLOT_DRONE_KEY, new EntrySlotDrone())
