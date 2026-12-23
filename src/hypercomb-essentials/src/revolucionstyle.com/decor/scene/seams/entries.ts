// revolucionstyle.com/decor/scene/seams/entries.ts
//
// SEAM: the participant's own entries, listed and looked after (D-51): every
// entry of the journal stood in, newest first, and the four things done with
// one: open it, start another, take it off, put it back.
//
// OPENING IS NOT WALKING. At the journal, the page shows another entry in
// place (journal/entry/entry-open.ts); nothing is rebuilt. Standing on an
// entry's own tile, the hive walks to the other, as a press on it would.
//
// TAKING ONE OFF. A posted entry is taken back first, and stays if that
// fails: nothing a person took off their list stays on anyone's wall. Its
// tile then leaves the journal; its history stays, so it can be put back
// whole (`restore`).
//
// On a visitor's desk the list is what that visitor wrote, never the host's:
// it is not in the tree at all (journal/entry/visitor-desk.ts), so it is
// listed from the desk, opened at the journal, and taken off the desk.

import { hypercomb } from '@hypercomb/core'
import { resolveCurrentLayer, type PlacementHistory } from '../../../../history/layer-placement.js'
import { removeTilesAt } from '../../../../commands/remove-tiles.js'
import { journalVisitorsDesk } from '../../../journal/door/door-reads.js'
import { announceEntry, openEntries } from '../../../journal/entry/entry-open.js'
import { visitorDesk, type DeskEntry } from '../../../journal/entry/visitor-desk.js'
import { visitorEntries } from '../../../journal/entry/visitor-entries.js'
import { sceneService } from '../scene-host.js'
import { sceneEntry } from './entry.js'
import { scenePostPress } from './post-press.js'

export interface SceneEntryRow {
  readonly entry: readonly string[]
  /** The first line on its page, else its cigar; empty when it says neither. */
  readonly title: string
  /** Whole seconds since 1970; 0 where it is not known. */
  readonly when: number
  readonly posted: boolean
  /** The one on the page now. */
  readonly open: boolean
}

/** An entry taken off: what puts it back. */
export interface SceneEntryGone { readonly home: readonly string[]; readonly entry: readonly string[]; readonly sig?: string; readonly desk?: DeskEntry }

/** More than anyone keeps in one journal; every one is listed. */
const EVERY = 10_000

type History = PlacementHistory & { getLayerBySig(sig: string): Promise<{ name?: string } | null> }
type Committer = { commitChildrenDeltas(segments: readonly string[], changes: { appends?: readonly string[] }): Promise<string> }

const homeOf = (room: readonly string[]): readonly string[] => openEntries.at(room).fixed ? room.slice(0, -1) : room

async function layerSigOf(home: readonly string[], name: string): Promise<string | null> {
  const history = sceneService<History>('@diamondcoreprocessor.com/HistoryService')
  if (!history) return null
  const lineage = sceneService<{ domain?: () => string }>('@hypercomb.social/Lineage')
  const parent = await resolveCurrentLayer(history, lineage?.domain, home, undefined)
  for (const sig of Array.isArray(parent?.children) ? parent.children : []) {
    if ((await history.getLayerBySig(String(sig)))?.name === name) return String(sig)
  }
  return null
}

const firstLine = (text: string): string => text.split('\n').find(line => line.trim())?.trim() ?? ''

export const sceneEntries = {
  /** Whether entries can be managed where the scene stands: never at the root. */
  at: (room: readonly string[]): boolean => room.length > 0,

  async list(room: readonly string[]): Promise<SceneEntryRow[]> {
    await openEntries.settle(room)
    const { cigarOf, liveSheafHive, readSheaf } = await import('../../artifacts/sheaf/sheaf-source.js')
    const home = homeOf(room), live = liveSheafHive()
    if (journalVisitorsDesk()) {
      const open = openEntries.at(room).entry?.join('/'), rows: SceneEntryRow[] = [], known = new Map<string, string>()
      for (const { at } of visitorDesk.under(home)) {
        const read = await live.store?.read([...at])
        if (read?.from !== 'journal') continue
        rows.push({
          entry: at, title: firstLine(read.text) || await cigarOf(read.journal.cigar, live, known),
          when: read.journal.when, posted: false, open: at.join('/') === open,
        })
      }
      return rows.reverse().sort((a, b) => b.when - a.when)
    }
    const read = await readSheaf({
      here: () => home, history: live.history, bytes: live.bytes, store: live.store, catalog: live.catalog,
      emit: () => undefined, locale: live.locale,
    }, { order: 'newest', shown: EVERY })
    const now = openEntries.at(room).entry?.join('/')
    return Promise.all(read.sheets.map(async sheet => ({
      entry: sheet.segments,
      title: firstLine(sheet.text) || sheet.cigar,
      when: sheet.when,
      posted: await scenePostPress.lit(sheet.segments),
      open: sheet.segments.join('/') === now,
    })))
  },

  /** Open an entry; null, a new page. */
  async open(room: readonly string[], entry: readonly string[] | null): Promise<void> {
    if (!openEntries.at(room).fixed) { openEntries.turn(room, entry); return }
    if (journalVisitorsDesk()) { const home = homeOf(room); openEntries.turn(home, entry); sceneEntry.open(home); return }
    if (entry) { if (entry.join('/') !== room.join('/')) sceneEntry.open(entry); return }
    await sceneEntry.begin({ at: Date.now(), segments: room })
  },

  /** Take an entry off the journal. Null where it stayed. */
  async remove(room: readonly string[], entry: readonly string[]): Promise<SceneEntryGone | null> {
    const home = entry.slice(0, -1), name = entry.at(-1)!
    const desk = visitorDesk.take(entry)
    if (desk) {
      await visitorEntries.drop(entry)
      if (openEntries.at(room).entry?.join('/') === entry.join('/')) openEntries.turn(room, null)
      return { home, entry, desk }
    }
    if (!(await scenePostPress.takeBack(entry))) return null
    const sig = await layerSigOf(home, name)
    if (!sig || !(await removeTilesAt(home, [name], { quiet: true }))) return null
    void new hypercomb().act()
    if (openEntries.at(room).entry?.join('/') === entry.join('/')) openEntries.turn(room, null)
    return { home, entry, sig }
  },

  /** Put one taken off back where it was. */
  async restore(gone: SceneEntryGone): Promise<boolean> {
    if (gone.desk) { visitorDesk.put(gone.desk); openEntries.kept(gone.entry); return true }
    const committer = sceneService<Committer>('@diamondcoreprocessor.com/LayerCommitter')
    if (!committer || !gone.sig || !(await committer.commitChildrenDeltas(gone.home, { appends: [gone.sig] }))) return false
    announceEntry(gone.home, gone.entry.at(-1)!)
    openEntries.kept(gone.entry)
    return true
  },

  /** Where what is written stays: on this device, for the visit only (the
   *  browser keeps nothing), or in the participant's own hive. */
  stays: (): 'hive' | 'device' | 'visit' => !journalVisitorsDesk() ? 'hive' : visitorEntries.failed ? 'visit' : 'device',
}
