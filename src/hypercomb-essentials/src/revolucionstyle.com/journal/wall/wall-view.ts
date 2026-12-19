// revolucionstyle.com/journal/wall/wall-view.ts
//
// THE WALL, DRAWN (W1-10, a table since W1-RICH, one card since W3-R12). The
// wall is the journal's table of entries (wall-table.ts): the cards of one
// cigar in a pile under its band, each the entry's own card (wall-card.ts),
// turned over by a press. What this file says is only what the WALL shows on
// that table:
//
//   - its words: the wall's title and lead, how many entries are on it
//     (above zero only), what did not answer and the invitation to be the
//     first when nothing is on it, and only when every source answered;
//   - its acts: Close, Choose sources (a quiet mark, never a row of chips),
//     Try again, and on a row of a pool this reader opened, Hide, which lays
//     the card face down for every reader of the pool, and Undo;
//   - the card just hidden lies face down where it lay, counted nowhere;
//   - each card's cover still, as the door shows it: asked for when its card
//     comes near the window (`want`), shown in place when it arrives
//     (`picture`), and the card left as words when it never does (`missing`).
//
// It reads nothing and registers nothing; wall-mount.ts hands it what to show.

import { flavourOf } from '../../wheel/flavor-data.js'
import { journalWord } from '../words/journal-words.js'
import { wallCountWords, wallList, type WallSay } from './wall-card.js'
import type { WallCard, WallGroup } from './wall-read.js'
import { entryTable } from './wall-table.js'

/** What the wall shows. */
export interface WallViewState {
  readonly groups: readonly WallGroup[]
  /** True while a source is still being read, or the sources are not yet known. */
  readonly loading: boolean
  /** No domain is on and no pool was opened for posts: the invitation says how to get some. */
  readonly unsourced: boolean
  /** The cards a Hide is running for, by signature. */
  readonly hiding?: ReadonlySet<string>
  /** One sentence after an act, '' for none. */
  readonly said?: string
  /** The sources that did not answer, as zones. */
  readonly unreached?: readonly string[]
  /** The read failed as a whole. */
  readonly failed?: boolean
  /** The last Hide can be taken back. */
  readonly undoable?: boolean
  /** The card just hidden, by signature: it lies face down in its pile (it
   *  is in `groups`, and counted nowhere) until the next read. */
  readonly facedown?: string
  /** The cover stills known, by cover signature. */
  readonly pictures?: ReadonlyMap<string, string>
  /** The flavours chosen on the wheel as the wall's filter, as stored. */
  readonly flavours?: readonly string[]
  /** A wheel is there to choose them on. */
  readonly flavourable?: boolean
}

export interface WallViewActions {
  close(): void
  /** Hide a row of a pool this device opened. Offered only on such a row. */
  hide?(card: WallCard): void
  /** Take the last Hide back. */
  undo?(): void
  /** Read every source again. */
  retry?(): void
  /** Put the domain shelf up, to choose sources. */
  sources?(): void
  /** Begin an entry: the empty table's invitation. */
  write?(): void
  /** A card with a cover came near the window: ask for its still. */
  want?(card: WallCard): void
  /** Open the one flavour wheel as the wall's filter, rising from the press. */
  flavour?(from: HTMLElement): void
  /** Take one flavour out of the filter. */
  unflavour?(stored: string): void
}

export interface WallViewHandle {
  readonly element: HTMLElement
  update(state: WallViewState): void
  /** A cover's still arrived: every card naming it shows it, in place. */
  picture(cover: string, url: string): void
  /** A cover's still did not come: every card naming it lies as a card of words. */
  missing(cover: string): void
  /** Set the stamp out in the table's head (journal/post/stamp-page.ts, W3-R17), or take it away (null). */
  stamp(element: HTMLElement | null): void
  dispose(): void
}

/** The words a participant types, named in the invitation as they are typed: never translated. */
export const WALL_WORDS = Object.freeze({ new: 'journal new', follow: 'follow <domain>', posts: 'journal posts' })

/**
 * The wall as an element. `update` draws it again from what it is handed;
 * `dispose` takes its listeners off. Escape, or the close mark, asks to close.
 */
export function journalWall(actions: WallViewActions, say: WallSay = journalWord): WallViewHandle {
  const table = entryTable({ title: say('journal.wall.title'), label: say('journal.wall.label') }, {
    close: () => actions.close(),
    ...(actions.sources ? { sources: () => actions.sources?.() } : {}),
    ...(actions.retry ? { retry: () => actions.retry?.() } : {}),
    ...(actions.undo ? { undo: () => actions.undo?.() } : {}),
    ...(actions.write ? { write: () => actions.write?.() } : {}),
    ...(actions.hide ? { hide: (card: WallCard) => actions.hide?.(card) } : {}),
    ...(actions.want ? { want: (card: WallCard) => actions.want?.(card) } : {}),
    ...(actions.flavour ? { flavour: (from: HTMLElement) => actions.flavour?.(from) } : {}),
    ...(actions.unflavour ? { unflavour: (stored: string) => actions.unflavour?.(stored) } : {}),
  }, say)

  const update = (state: WallViewState): void => {
    const facedown = state.facedown ?? ''
    const count = (state.groups ?? []).reduce((sum, one) => sum + one.cards.filter(row => row.sig !== facedown).length, 0)
    const unreached = state.unreached ?? []
    // Empty only when every source answered: then the table invites the first entry. Under the
    // wheel's filter, nothing shown is not an empty wall: it says which flavours found nothing.
    const answered = !state.loading && !state.failed && !unreached.length
    const flavours = state.flavours ?? []
    const tasted = wallList(flavours.map(one => flavourOf(one).label))
    table.update({
      groups: state.groups ?? [],
      loading: state.loading,
      lead: say('journal.wall.lead'),
      total: wallCountWords(say, 'journal.wall.count.entries', count),
      trouble: state.failed
        ? say('journal.wall.error.failed')
        : unreached.length ? say('journal.wall.error.unreached', { hosts: wallList(unreached) }) : '',
      note: answered && flavours.length
        ? { title: say('journal.wall.flavour.none.title'), body: say('journal.wall.flavour.none', { flavours: tasted }), invite: false }
        : answered
          ? { title: say('journal.wall.empty.title'), body: state.unsourced ? say('journal.wall.empty.unsourced', { ...WALL_WORDS }) : say('journal.wall.empty.body') }
          : null,
      flavours,
      flavourable: state.flavourable === true,
      tasted: flavours.length ? say('journal.wall.flavour.tasted', { flavours: tasted }) : '',
      said: state.said ?? '',
      undoable: state.undoable === true,
      ...(state.hiding ? { hiding: state.hiding } : {}),
      ...(facedown ? { facedown } : {}),
      ...(state.pictures ? { pictures: state.pictures } : {}),
    })
  }

  return { element: table.element, update, picture: table.picture, missing: table.missing, stamp: table.stamp, dispose: () => table.dispose() }
}
