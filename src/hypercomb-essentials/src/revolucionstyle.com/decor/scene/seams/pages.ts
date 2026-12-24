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

import { journalDoorRefuses, journalReadsOnly, journalVisitorsDesk } from '../../../journal/door/door-reads.js'
import { journalDoorStanding } from '../../../journal/door/door-standing.js'
import { RATING_MARKS, markOf, ratingOfDraftWord } from '../../../journal/marks/rating-marks.js'
import { JOURNAL_ENTRY_FIELDS } from '../../../journal/entry/journal-document.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import type { WaitingEntry } from '../../../journal/desk/desk-waiting.js'
import { isJournalRowName } from '../../../journal/entry/journal-row.js'
import { RATINGS_WORD } from '../../artifacts/ratings/ratings-marks.js'
import { markSaid, rowName } from '../../artifacts/ratings/ratings-words.js'
import { DECOR_POSTED_WORD } from '../../kit/decor.js'
import { JournalPages, type PagesKept, type PagesRoom, type PagesWaiting, type PagesWaitingEntry } from '../pages/journal-pages.js'
import { pagesReader } from '../pages/pages-hear.js'
import { pagesQuestion, pagesWord } from '../pages/pages-words.js'
import { sceneService } from '../scene-host.js'
import { sceneEntries } from './entries.js'
import { scenePostPress } from './post-press.js'
import { sceneSetting } from './setting.js'

export type ScenePagesView = Pick<JournalPages, 'changed' | 'back' | 'edit' | 'rest' | 'drop'>
export type { PagesChoice as ScenePagesChoice, PagesThing as ScenePagesThing } from '../pages/journal-pages.js'
/** What the scene hands the views; the seam answers the rest itself. */
export type ScenePagesRoom = Omit<PagesRoom, 'writes' | 'everyone' | 'hear' | 'place' | 'kept' | 'picture' | 'watch' | 'entries' | 'sends' | 'waiting' | 'takeOff'> & { readonly reading: () => Promise<unknown>; readonly at: readonly string[] }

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

const marksOf = (marks: readonly { word: string; mark: number }[]): PagesKept['marks'] => marks.length ? {
  name: RATINGS_WORD,
  of: RATING_MARKS,
  rows: marks.map(({ word, mark }) => ({ called: rowName(word, journalWord), mark, said: markSaid(word, mark, journalWord) })),
} : null

/** What the entry holds beside its words, as the page shows it. */
function kept(room: readonly string[]): PagesKept {
  const held = sceneSetting.holds(room)
  const marks = [...held].flatMap(([word, values]) => {
    const rating = ratingOfDraftWord(word), mark = markOf(values)
    return rating && mark ? [{ word: rating, mark }] : []
  })
  const pictures = (held.get(JOURNAL_ENTRY_FIELDS.photos) ?? []).filter((one): one is string => typeof one === 'string' && SIGNATURE.test(one))
  return {
    marks: marksOf(marks),
    pictures: { name: PHOTO, sigs: pictures },
    said: new Set([
      ...(marks.length ? [RATINGS_WORD] : []), ...(pictures.length ? [PHOTO] : []),
      ...(held.get(DECOR_POSTED_WORD)?.length ? [STAMP] : []),
    ]),
  }
}

// ── the owner's waiting list (D-52) ──────────────────────────────────

const flat = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-_\s]+/g, ' ')

/** One waiting entry, whole: whatever would be published is read first, so
 *  an answer its words leave out is written under them. */
function waitingEntry(one: WaitingEntry): PagesWaitingEntry & { readonly one: WaitingEntry } {
  const { said } = one, text = said.words?.text ?? ''
  const cigar = said.cigar ? [said.cigar.brand, said.cigar.line, said.cigar.vitola, said.cigar.wrapper, said.cigar.origin].filter((word): word is string => !!word) : []
  const has = flat(text), unsaid = (word: string): boolean => !has.includes(flat(word))
  const more = Object.entries(said.aspects ?? {}).flatMap(([word, answers]) => {
    const left = answers.filter(unsaid)
    return left.length ? [`${word}: ${left.join(', ')}`] : []
  })
  if (said.setting) more.push(said.setting)
  if (said.minutes) more.push(pagesWord('waiting.minutes', { count: said.minutes }))
  const named = cigar.some(unsaid) ? cigar.join(' ') : ''
  const first = text.split('\n').find(line => line.trim())?.trim() || cigar.join(' ')
  const title = Array.from(first).slice(0, 60).join('')
  return {
    one, when: said.when,
    title: isJournalRowName(title) ? title : pagesWord('untitled'),
    words: [text, [named, ...more].filter(Boolean).join('\n')].filter(Boolean).join('\n\n'),
    marks: marksOf(Object.entries(said.ratings ?? {}).map(([word, mark]) => ({ word, mark }))),
  }
}

function waiting(room: readonly string[]): PagesWaiting<ReturnType<typeof waitingEntry>> {
  const desk = import('../../../journal/desk/desk-waiting.js')
  // At an entry's own tile the journal is the page above it.
  const journal = (): readonly string[] => sceneEntries.homeOf(room)
  return {
    read: async () => {
      const read = await (await desk).readWaiting(journal())
      return { ...read, entries: read.entries.map(waitingEntry) }
    },
    take: async () => (await desk).takeEntries(journal(), pagesWord('waiting.title')),
    stop: async () => (await desk).stopEntries(journal()),
    publish: async ({ one, title }) => (await desk).publishWaiting(journal(), one, title, scenePostPress.publish),
    waits: async ({ one }, on) => (await desk).setWaiting(journal(), one.row, on),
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
      sends: journalVisitorsDesk() ? { at: () => sceneEntries.sending(room.at), send: () => sceneEntries.send(room.at) } : undefined,
      waiting: room.at.length && !journalReadsOnly() ? waiting(room.at) : undefined,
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
