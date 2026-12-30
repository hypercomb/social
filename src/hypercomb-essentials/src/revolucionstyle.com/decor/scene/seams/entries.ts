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
//
// AN ENTRY THIS BUILD CANNOT READ IS LISTED, NOT LEFT OUT. One written by a
// newer version of the journal (a field this build does not know) would
// otherwise be a journal with an entry missing. Its row is marked `newer`,
// and its title is the sentence that says so. Nothing here changes it: it is
// opened as any entry this hive cannot read is, a visitor's own is not
// opened at all (it has no tile), and it is never written over.
//
// WHAT A VISITOR'S ENTRY NAMED GOES WITH IT, BUT ONLY FOR GOOD (D-55). Taking
// an entry off can be undone, so the videos and voice notes it named stay on
// the device. `forget` is for when that undo has passed: each clip goes only
// when no entry held on the device still names it.
//
// A TAKE TAKEN OFF, OR RECORDED AGAIN, GOES THE SAME WAY (`forgetClips`).
// The entry stays and one of its clips does not: taken off and its "Undo"
// has passed, or another take was kept in its place. The clip sheet and the
// page say which (`gone`, decor/scene/pages/clips), and this lets them go,
// each only when no entry held on the device still names it.

import { hypercomb } from '@hypercomb/core'
import { resolveCurrentLayer, type PlacementHistory } from '../../../../history/layer-placement.js'
import { removeTilesAt } from '../../../../commands/remove-tiles.js'
import { journalVisitorsDesk } from '../../../journal/door/door-reads.js'
import { announceEntry, openEntries } from '../../../journal/entry/entry-open.js'
import { journalClips } from '../../../journal/entry/journal-document.js'
import { JOURNAL_STORE_KEY, type JournalStore } from '../../../journal/entry/journal-store.js'
import { visitorDesk, type DeskEntry } from '../../../journal/entry/visitor-desk.js'
import { deskSend, type SendOutcome, type SentStanding } from '../../../journal/desk/desk-send.js'
import { visitorEntries } from '../../../journal/entry/visitor-entries.js'
import { clipWord } from '../../../journal/clips/clip-words.js'
import { titleOf } from '../../../journal/thirds/page-thirds.js'
import { sceneService } from '../scene-host.js'
import { sceneEntry } from './entry.js'
import { scenePostPress } from './post-press.js'

export interface SceneEntryRow {
  readonly entry: readonly string[]
  /** The first line on its page that is not a third's heading (journal/thirds `titleOf`), else its cigar; empty when it says neither. */
  readonly title: string
  /** Whole seconds since 1970; 0 where it is not known. */
  readonly when: number
  readonly posted: boolean
  /** The one on the page now. */
  readonly open: boolean
  /** Its document. */
  readonly sig: string
  /** Where a visitor's stands with the site they sent it to. */
  readonly sent?: SentStanding
  /** This build cannot read it: it needs a newer version of the journal. Its title says so. */
  readonly newer?: true
}

/** An entry taken off: what puts it back. `clips`: the videos and voice notes a visitor's entry named, for `forget`. */
export interface SceneEntryGone { readonly home: readonly string[]; readonly entry: readonly string[]; readonly sig?: string; readonly desk?: DeskEntry; readonly left?: boolean; readonly clips?: readonly string[] }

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

/** What a row says of an entry this build cannot read. */
const newerSaid = (): string => clipWord('journal.entries.newer')
/** A visitor's entries this build cannot read, as last listed: each has no tile, and is never opened. */
const untiled = new Set<string>()

export const sceneEntries = {
  /** The journal of the place stood in. */
  homeOf,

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
        const sent = await deskSend.standing(at, read.sig)
        rows.push({
          ...(sent ? { sent } : {}), sig: read.sig, entry: at, title: titleOf(read.text) || await cigarOf(read.journal.cigar, live, known),
          when: read.journal.when, posted: false, open: at.join('/') === open,
        })
      }
      // Held on this device and written by a newer version: listed by its document, which is all this build knows of it.
      for (const one of visitorEntries.newer(home)) {
        const entry = [...home, one.sig]
        untiled.add(entry.join('/'))
        rows.push({ sig: one.sig, entry, title: newerSaid(), when: Math.floor(one.at / 1000), posted: false, open: false, newer: true })
      }
      return rows.reverse().sort((a, b) => b.when - a.when)
    }
    const read = await readSheaf({
      here: () => home, history: live.history, bytes: live.bytes, store: live.store, catalog: live.catalog,
      emit: () => undefined, locale: live.locale,
    }, { order: 'newest', shown: EVERY, newer: true })
    const now = openEntries.at(room).entry?.join('/')
    return Promise.all(read.sheets.map(async sheet => ({
      entry: sheet.segments,
      sig: sheet.sig,
      title: sheet.newer ? newerSaid() : titleOf(sheet.text) || sheet.cigar,
      when: sheet.when,
      posted: await scenePostPress.lit(sheet.segments),
      open: sheet.segments.join('/') === now,
      ...(sheet.newer ? { newer: true as const } : {}),
    })))
  },

  /** Open an entry; null, a new page. */
  async open(room: readonly string[], entry: readonly string[] | null): Promise<void> {
    // A visitor's entry this build cannot read has no tile to open.
    if (entry && untiled.has(entry.join('/'))) return
    if (!openEntries.at(room).fixed) { openEntries.turn(room, entry); return }
    if (journalVisitorsDesk()) { const home = homeOf(room); openEntries.turn(home, entry); sceneEntry.open(home); return }
    if (entry) { if (entry.join('/') !== room.join('/')) sceneEntry.open(entry); return }
    await sceneEntry.begin({ at: Date.now(), segments: room })
  },

  /** A page written before entries were lies on the journal's own tile: it is
   *  made an entry, so it stays in the list when another is opened. */
  async carry(room: readonly string[], words: string): Promise<void> {
    const now = openEntries.at(room)
    if (!now.fixed && words.trim() && !journalVisitorsDesk() && now.entry?.join('/') === room.join('/')) await openEntries.make(now)
  },

  /** Told when the page is first kept as an entry. */
  made: (room: readonly string[], change: () => void): (() => void) => openEntries.hears(room, { made: change }),

  /** Take an entry off the journal. Null where it stayed. */
  async remove(room: readonly string[], entry: readonly string[]): Promise<SceneEntryGone | null> {
    const home = entry.slice(0, -1), name = entry.at(-1)!
    if (visitorDesk.has(entry)) {
      const taken = await deskSend.takeBack(entry)
      // What it names is read while it is still on the desk: `forget` lets go of it once the undo has passed.
      const read = taken === 'unreached' ? undefined : await sceneService<Pick<JournalStore, 'read'>>(JOURNAL_STORE_KEY)?.read([...entry]).catch(() => undefined)
      const clips = read?.from === 'journal' ? journalClips(read.journal) : []
      const desk = taken === 'unreached' ? null : visitorDesk.take(entry)
      if (!desk) return null
      await visitorEntries.drop(entry)
      if (openEntries.at(room).entry?.join('/') === entry.join('/')) openEntries.turn(room, null)
      return { home, entry, desk, ...(taken === 'left' ? { left: true } : {}), ...(clips.length ? { clips } : {}) }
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

  /** An entry taken off will not be put back (its undo has passed): the
   *  videos and voice notes a visitor's entry named are let go from the
   *  device, each only when no entry held there still names it. Never rejects. */
  async forget(gone: SceneEntryGone): Promise<void> {
    if (!gone.desk || !gone.clips?.length || visitorDesk.has(gone.entry)) return
    const { forgetClip } = await import('../../../journal/clips/clip-store.js')
    for (const sig of await visitorEntries.dropClips(gone.clips).catch(() => [] as string[])) forgetClip(sig)
  },

  /** Videos and voice notes that were taken off an entry, or recorded again,
   *  and will not be put back: on a visitor's desk each is let go from the
   *  device, only when no entry held there still names it. A hive keeps its
   *  own. Never rejects. */
  async forgetClips(sigs: readonly string[]): Promise<void> {
    try {
      if (!sigs.length || !journalVisitorsDesk()) return
      const { forgetClip } = await import('../../../journal/clips/clip-store.js')
      for (const sig of await visitorEntries.dropClips(sigs).catch(() => [] as string[])) forgetClip(sig)
    } catch { /* what could not be let go stays */ }
  },

  /** Where the visitor's open entry stands with the site, or that it can be
   *  sent there; null where there is nothing to say. */
  async sending(room: readonly string[]): Promise<{ readonly host: string; readonly standing: SentStanding | null } | null> {
    if (!journalVisitorsDesk()) return null
    const entry = openEntries.at(room).entry
    if (!entry || !visitorDesk.has(entry)) return null
    const [host, read] = await Promise.all([deskSend.takes(), sceneService<Pick<JournalStore, 'read'>>(JOURNAL_STORE_KEY)?.read([...entry])])
    const standing = read?.from === 'journal' ? await deskSend.standing(entry, read.sig) : null
    return standing || host ? { host: host ?? location.host, standing: host || standing !== 'changed' ? standing : 'waiting' } : null
  },

  /** Where the link this page was opened by lets the chat ask the site's AI; null where it does not. */
  asks: () => deskSend.asks(),
  /** The invite link the page was opened by; '' where by none. */
  link: () => deskSend.link(),

  /** Send the visitor's open entry to the site. */
  async send(room: readonly string[]): Promise<SendOutcome> {
    const entry = openEntries.at(room).entry
    return entry && visitorDesk.has(entry) ? deskSend.send(entry) : 'unreached'
  },

  /** Where what is written stays: on this device, for the visit only (the
   *  browser keeps nothing), or in the participant's own hive. */
  stays: (): 'hive' | 'device' | 'visit' => !journalVisitorsDesk() ? 'hive' : visitorEntries.failed ? 'visit' : 'device',
}
