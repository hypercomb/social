// revolucionstyle.com/decor/scene/seams/pages.ts
//
// SEAM: the journal as pages (D-47): the page, the icons, the list, and
// the community with its chat, over the room (scene/pages/journal-pages.ts).
// The scene lays them wherever the room itself is up, on a surface of any size
// (D-49, jwize 2026-12-23: "New pages everywhere"), and takes them away deeper
// than the room. The desk under them stands whole: `wanted` alone decides
// whether it is seen, and the desk's own specs answer it no.
//
// EVERYONE'S ENTRIES are the wall's own (journal/wall/): on a published door
// the door's wall, reading only its zone; anywhere else the hive's wall, with
// the stamp that posts the entry in its head. Each is put INSIDE the view, so
// neither covers the tabs nor holds the keys.

import { journalDoorRefuses } from '../../../journal/door/door-reads.js'
import { journalDoorStanding } from '../../../journal/door/door-standing.js'
import { RATING_MARKS, markOf, ratingOfDraftWord } from '../../../journal/marks/rating-marks.js'
import { JOURNAL_ENTRY_FIELDS } from '../../../journal/entry/journal-document.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { RATINGS_WORD } from '../../artifacts/ratings/ratings-marks.js'
import { markSaid, rowName } from '../../artifacts/ratings/ratings-words.js'
import { DECOR_POSTED_WORD } from '../../kit/decor.js'
import { JournalPages, type PagesKept, type PagesRoom } from '../pages/journal-pages.js'
import { pagesReader } from '../pages/pages-hear.js'
import { pagesQuestion } from '../pages/pages-words.js'
import { sceneService } from '../scene-host.js'
import { sceneEntries } from './entries.js'
import { sceneSetting } from './setting.js'

export type ScenePagesView = Pick<JournalPages, 'changed' | 'back' | 'edit' | 'rest' | 'drop'>
export type { PagesChoice as ScenePagesChoice, PagesThing as ScenePagesThing } from '../pages/journal-pages.js'
/** What the scene hands the views; the seam answers the rest itself. */
export type ScenePagesRoom = Omit<PagesRoom, 'writes' | 'everyone' | 'hear' | 'place' | 'kept' | 'picture' | 'watch' | 'entries' | 'takeOff'> & { readonly reading: () => Promise<unknown>; readonly at: readonly string[] }

export interface ScenePages {
  /** Whether a surface this size shows the pages rather than the room. */
  wanted(host: HTMLElement): boolean
  open(room: ScenePagesRoom): ScenePagesView
  /** What a thing's picker asks, in the hive's language. */
  asks(name: string, called: string): string
  /** A thing's word in the hive's language, else as its artifact wrote it. */
  said(key: string | undefined, written: string): string
}

async function everyone(parent: HTMLElement, at: readonly string[], write: () => void): Promise<() => void> {
  if (journalDoorStanding(at).door) {
    const [{ JournalDoorFace }, { journalDoorFaceDeps }] = await Promise.all([
      import('../../../journal/wall/door/door-face.js'), import('../../../journal/door/door-landing.js'),
    ])
    const face = new JournalDoorFace({ ...journalDoorFaceDeps(at), leavable: false, within: true, parent: () => parent })
    face.open()
    return () => face.close()
  }
  const { JournalWallMount } = await import('../../../journal/wall/wall-mount.js')
  const wall = new JournalWallMount({ within: true, parent: () => parent, write })
  wall.open(at)
  return () => wall.close()
}

/** The things that keep what they are told in the entry's own fields rather
 *  than in its words, each by the word it stands under. */
const PHOTO = 'photo'
const STAMP = 'stamp'
const SIGNATURE = /^[0-9a-f]{64}$/

/** What the entry holds beside its words, as the page shows it. */
function kept(room: readonly string[]): PagesKept {
  const held = sceneSetting.holds(room)
  const marks = [...held].flatMap(([word, values]) => {
    const rating = ratingOfDraftWord(word), mark = markOf(values)
    return rating && mark ? [{ word: rating, mark }] : []
  })
  const pictures = (held.get(JOURNAL_ENTRY_FIELDS.photos) ?? []).filter((one): one is string => typeof one === 'string' && SIGNATURE.test(one))
  return {
    marks: marks.length ? {
      name: RATINGS_WORD,
      of: RATING_MARKS,
      rows: marks.map(({ word, mark }) => ({ called: rowName(word, journalWord), mark, said: markSaid(word, mark, journalWord) })),
    } : null,
    pictures: { name: PHOTO, sigs: pictures },
    said: new Set([
      ...(marks.length ? [RATINGS_WORD] : []), ...(pictures.length ? [PHOTO] : []),
      ...(held.get(DECOR_POSTED_WORD)?.length ? [STAMP] : []),
    ]),
  }
}

async function picture(sig: string): Promise<Blob | null> {
  try { return (await sceneService<{ getResource?(sig: string): Promise<Blob | null> }>('@hypercomb.social/Store')?.getResource?.(sig)) ?? null } catch { return null }
}

export const scenePages: ScenePages = {
  wanted: host => host.clientWidth > 0 && host.clientHeight > 0,

  open: room => {
    const reader = pagesReader()
    return new JournalPages({
      ...room,
      place: room.at.join('/'),
      kept: () => kept(room.at),
      picture,
      watch: change => sceneSetting.hears(room.at, change),
      takeOff: sig => sceneSetting.takesOff(room.at, JOURNAL_ENTRY_FIELDS.photos, sig),
      entries: sceneEntries.at(room.at) ? {
        list: () => sceneEntries.list(room.at),
        open: async entry => { await sceneEntries.open(room.at, entry); await room.reading() },
        remove: entry => sceneEntries.remove(room.at, entry),
        restore: gone => sceneEntries.restore(gone),
        stays: () => sceneEntries.stays(),
      } : undefined,
      writes: !journalDoorRefuses('write'),
      everyone: (parent, write) => everyone(parent, room.at, write),
      hear: async typed => {
        const read = await reader
        const locale = sceneService<{ locale?: string }>('@hypercomb.social/I18n')?.locale || 'en'
        return read ? read(typed, room.words(), room.things(), locale) : null
      },
    })
  },

  asks: pagesQuestion,

  said: (key, written) => {
    if (!key) return written
    const word = journalWord(key)
    return word && word !== key ? word : written
  },
}
