// revolucionstyle.com/journal/wall/door/door-face-view.ts
//
// THE WALL AS A DOOR'S FACE, DRAWN (W2-22; the wall's own table since
// W3-R12). What a visitor sees at a published door of the journal is the
// journal's table of entries (../wall-table.ts), the same cards as the wall
// (../wall-card.ts), never the wall written again. What this file says is
// only what a DOOR shows on that table:
//
//   - its words: the door's title, the zone it reads, how many entries and
//     cigars it holds (above zero only), and, empty, an invitation to be the
//     first where the door can begin an entry, else a word to come back;
//   - each card's cover still, laid in its window when it arrives
//     (`picture`), asked for only when the card comes near the window
//     (`want`; door-face.ts asks a few at a time), and a card of words where
//     it never comes (`missing`);
//   - its one act: "Open the entry", on the slip under a turned card, only
//     where the door can open entries.
//
// Read only: a visitor has no Hide, no sources and no shelf, and no Close
// unless the wall was opened over something it can go back to.
//
// It reads nothing and registers nothing; door-face.ts hands it what to show.

import { journalWord } from '../../words/journal-words.js'
import { wallCountWords, wallList, type WallSay } from '../wall-card.js'
import type { WallCard, WallGroup } from '../wall-read.js'
import { entryTable } from '../wall-table.js'
import { journalDoorTally } from './door-face-read.js'

/** What the door's wall shows. */
export interface JournalDoorViewState {
  readonly groups: readonly WallGroup[]
  /** The zone the door reads, '' when it is not known. */
  readonly zone: string
  /** True while the zone is being read. */
  readonly loading: boolean
  /** The zones that did not answer. */
  readonly unreached?: readonly string[]
  /** The read failed as a whole. */
  readonly failed?: boolean
  /** The pictures known so far, by cover signature: an object URL each. */
  readonly pictures?: ReadonlyMap<string, string>
}

export interface JournalDoorViewActions {
  /** Leave the wall. Absent on a door whose face it is: there is nowhere to go back to. */
  close?(): void
  /** Read the zone again. */
  retry?(): void
  /** Open an entry where it can be read (the read-only scene). Offered only when given. */
  open?(card: WallCard): void
  /** Can this card's entry be opened here: `open` is offered only on those. Left out, on every card. */
  openable?(card: WallCard): boolean
  /** Begin an entry: the empty table's one press. Offered only when given. */
  write?(): void
  /** A card with a cover came near the window: its still is wanted. */
  want?(card: WallCard): void
}

export interface JournalDoorViewHandle {
  readonly element: HTMLElement
  update(state: JournalDoorViewState): void
  /** A cover's picture arrived: every card naming it shows it, in place. */
  picture(cover: string, url: string): void
  /** A cover's picture did not come: every card naming it lies as a card of words. */
  missing(cover: string): void
  dispose(): void
}

/** The words a door's wall says in its head: its lead, and its tally above zero only. */
export function journalDoorHeadWords(say: WallSay, zone: string, groups: readonly WallGroup[]): { lead: string; total: string } {
  const tally = journalDoorTally(groups)
  const total = [
    wallCountWords(say, 'journal.wall.count.entries', tally.entries),
    wallCountWords(say, 'journal.wall.door.count.cigars', tally.cigars),
  ].filter(Boolean).join(' · ')
  return { lead: zone ? say('journal.wall.door.lead', { zone }) : say('journal.wall.door.lead-here'), total }
}

/**
 * The door's wall as an element. `update` draws it again from what it is
 * handed; `picture` shows a cover that arrived, in place; `missing` lays the
 * cards of a cover that did not come as cards of words; `dispose` takes its
 * listeners off.
 */
export function journalDoorWall(actions: JournalDoorViewActions = {}, say: WallSay = journalWord): JournalDoorViewHandle {
  const table = entryTable({ title: say('journal.wall.door.title'), label: say('journal.wall.label'), door: true }, {
    ...(actions.close ? { close: () => actions.close?.() } : {}),
    ...(actions.retry ? { retry: () => actions.retry?.() } : {}),
    ...(actions.open ? { open: (card: WallCard) => actions.open?.(card) } : {}),
    ...(actions.openable ? { openable: (card: WallCard) => actions.openable?.(card) !== false } : {}),
    ...(actions.write ? { write: () => actions.write?.() } : {}),
    ...(actions.want ? { want: (card: WallCard) => actions.want?.(card) } : {}),
  }, say)

  const update = (state: JournalDoorViewState): void => {
    const groups = (state.groups ?? []).filter(one => one.cards.length > 0)
    const zone = state.zone ?? ''
    const words = journalDoorHeadWords(say, zone, groups)
    const unreached = state.unreached ?? []
    const trouble = state.loading ? '' : state.failed
      ? say('journal.wall.error.failed')
      : unreached.length ? say('journal.wall.error.unreached', { hosts: wallList(unreached) }) : ''
    // Empty only when the zone answered. Where the door can begin an entry it invites the first; where it cannot, it invites nothing it cannot do.
    const can = !!actions.write
    const note = !state.loading && !state.failed && !unreached.length
      ? {
        title: say(can ? 'journal.wall.door.empty.title' : 'journal.wall.door.quiet.title'),
        body: can
          ? (zone ? say('journal.wall.door.empty.body', { zone }) : say('journal.wall.door.empty.body-here'))
          : (zone ? say('journal.wall.door.quiet.body', { zone }) : say('journal.wall.door.quiet.body-here')),
      }
      : null
    table.update({
      groups, loading: state.loading, lead: words.lead, total: words.total, trouble, note,
      ...(state.pictures ? { pictures: state.pictures } : {}),
    })
  }

  return { element: table.element, update, picture: table.picture, missing: table.missing, dispose: () => table.dispose() }
}
