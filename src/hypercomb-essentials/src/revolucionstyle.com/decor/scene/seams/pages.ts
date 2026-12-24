// revolucionstyle.com/decor/scene/seams/pages.ts
//
// SEAM: the journal as pages (D-47): the page, the icons, the list, and
// everyone's, over the room (scene/pages/journal-pages.ts).
// The scene lays them wherever the room itself is up, on a surface of any size
// (D-49, jwize 2026-12-23: "New pages everywhere"), and takes them away deeper
// than the room. The desk under them stands whole: `wanted` alone decides
// whether it is seen, and the desk's own specs answer it no.
//
// EVERYONE'S ENTRIES are the wall's own (journal/wall/), each read whole as a
// page of its own: on a published door what its zone offers, and no other
// host is asked; anywhere else what the sources the participant left on
// offer, and what was posted to them. The wall itself, with its sources and
// its Hide, is said by its word (`journal wall`).

import { journalDoorRefuses, journalReadsOnly, journalVisitorsDesk } from '../../../journal/door/door-reads.js'
import { journalDoorStanding } from '../../../journal/door/door-standing.js'
import { RATING_MARKS, markOf, ratingOfDraftWord } from '../../../journal/marks/rating-marks.js'
import { JOURNAL_ENTRY_FIELDS } from '../../../journal/entry/journal-document.js'
import { choiceLabelKey } from '../../../journal/choices/choice-list.js'
import { journalWord, journalWordsEverywhere } from '../../../journal/words/journal-words.js'
import type { WaitingEntry } from '../../../journal/desk/desk-waiting.js'
import type { JournalPostDocument } from '../../../journal/entry/journal-document.js'
import { openEntries } from '../../../journal/entry/entry-open.js'
import type { WallCard } from '../../../journal/wall/wall-read.js'
import { JOURNAL_STORE_KEY, type JournalStore } from '../../../journal/entry/journal-store.js'
import { isJournalRowName } from '../../../journal/entry/journal-row.js'
import { RATINGS_WORD } from '../../artifacts/ratings/ratings-marks.js'
import { markSaid, rowName } from '../../artifacts/ratings/ratings-words.js'
import { DECOR_POSTED_WORD } from '../../kit/decor.js'
import { JournalPages, type PagesKept, type PagesOthers, type PagesRead, type PagesRoom, type PagesWaiting, type PagesWaitingEntry } from '../pages/journal-pages.js'
import { pagesReader } from '../pages/pages-hear.js'
import { pagesQuestion, pagesWord } from '../pages/pages-words.js'
import { sceneService } from '../scene-host.js'
import { sceneEntries } from './entries.js'
import { scenePostPress } from './post-press.js'
import { sceneSetting } from './setting.js'

export type ScenePagesView = Pick<JournalPages, 'changed' | 'back' | 'edit' | 'rest' | 'drop'>
export type { PagesChoice as ScenePagesChoice, PagesThing as ScenePagesThing } from '../pages/journal-pages.js'
/** What the scene hands the views; the seam answers the rest itself. */
export type ScenePagesRoom = Omit<PagesRoom, 'writes' | 'others' | 'fixed' | 'hear' | 'kept' | 'picture' | 'watch' | 'entries' | 'sends' | 'waiting' | 'takeOff'> & { readonly reading: () => Promise<unknown>; readonly at: readonly string[] }

export interface ScenePages {
  /** Whether a surface this size shows the pages rather than the room. */
  wanted(host: HTMLElement): boolean
  open(room: ScenePagesRoom): ScenePagesView
  /** What a thing's picker asks, in the hive's language. */
  asks(name: string, called: string): string
  /** A thing's word in the hive's language, else as its artifact wrote it. */
  said(key: string | undefined, written: string): string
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

// ── an entry, whole ───────────────────────────────────────────────────

const flat = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-_\s]+/g, ' ')

const everyWay = (key: string): string[] => key ? journalWordsEverywhere(key) : []
/** What a key says in the hive's language, else what was written. */
const inWords = (key: string, written: string): string => (key && journalWord(key) !== key && journalWord(key)) || written

/** Everything an entry says, as a page: an answer its words leave out is
 *  written under them, so nothing it holds goes unseen. */
export function pageOf(said: Omit<JournalPostDocument, 'salt'>, called = ''): { readonly title: string; readonly words: string; readonly marks: PagesKept['marks'] } {
  const text = said.words?.text ?? ''
  const cigar = said.cigar ? [said.cigar.brand, said.cigar.line, said.cigar.vitola, said.cigar.wrapper, said.cigar.origin].filter((word): word is string => !!word) : called ? called.split(' ') : []
  const has = flat(text), unsaid = (word: string): boolean => !has.includes(flat(word))
  const more = Object.entries(said.aspects ?? {}).flatMap(([word, answers]) => {
    // An answer is kept by its id and written by its name, in whatever language it was written in.
    const left = answers.filter(id => [id, ...everyWay(choiceLabelKey(word, id as never))].every(unsaid))
    return left.length ? [`${inWords(`journal.post.aspect.${word}`, word)}: ${left.map(id => inWords(choiceLabelKey(word, id as never), id)).join(', ')}`] : []
  })
  if (said.setting) more.push(said.setting)
  if (said.minutes && !new RegExp(`(?<!\\d)${said.minutes}(?!\\d)`).test(text)) more.push(pagesWord('waiting.minutes', { count: said.minutes }))
  const named = cigar.some(unsaid) ? cigar.join(' ') : ''
  const first = text.split('\n').find(line => line.trim())?.trim() || cigar.join(' ')
  return {
    title: Array.from(first).slice(0, 60).join(''),
    words: [text, [named, ...more].filter(Boolean).join('\n')].filter(Boolean).join('\n\n'),
    marks: marksOf(Object.entries(said.ratings ?? {}).map(([word, mark]) => ({ word, mark }))),
  }
}

// ── everyone's entries ────────────────────────────────────────────────

const newest = (a: WallCard, b: WallCard): number => (b.when ?? 0) - (a.when ?? 0)

/** The wall's cards, as the page's leaves. */
function others(at: readonly string[]): PagesOthers {
  const door = journalDoorStanding(at).door
  const cards = async (): Promise<{ readonly cards: readonly WallCard[]; readonly missing: boolean }> => {
    if (door) {
      const { journalDoorZone, readJournalDoor } = await import('../../../journal/wall/door/door-face-read.js')
      const read = await readJournalDoor(journalDoorZone())
      return { cards: read.groups.flatMap(group => group.cards), missing: !!read.failed || !!read.unreached?.length }
    }
    const [{ liveSources }, { readJournalWall, wallOffKeys, wallShown, wallZones }] = await Promise.all([
      import('../../../journal/wall/wall-mount.js'), import('../../../journal/wall/wall-read.js'),
    ])
    const state = await liveSources()
    const read = await readJournalWall({ zones: wallZones(state), posted: !journalReadsOnly() })
    return { cards: wallShown(read.cards, { off: wallOffKeys(state) }), missing: !!read.failed || !!read.unreached?.length }
  }
  return {
    near: door,
    read: async () => {
      const read = await cards(), seen = new Set<string>()
      return {
        missing: read.missing,
        entries: [...read.cards].sort(newest).filter(card => !seen.has(card.journal) && seen.add(card.journal)).map(card => ({
          sig: card.journal, title: card.name, when: card.when ?? 0,
          ...(card.nodes.some(node => 'you' in node && node.you) ? { mine: true } : {}),
          by: card.writer.name ?? card.writer.typed ?? card.writer.host,
          read: () => wallEntry(card),
        })),
      }
    },
  }
}

async function wallEntry(card: WallCard): Promise<PagesRead | null> {
  const [{ readWallEntry }, { journalDoorCover }] = await Promise.all([
    import('../../../journal/wall/wall-read.js'), import('../../../journal/wall/door/door-face-read.js'),
  ])
  const entry = await readWallEntry(card)
  if (!entry) return null
  const { words, marks } = pageOf(entry.said, card.cigarSaid || (entry.said.words ? '' : card.name))
  return {
    words, marks, pictures: entry.photos,
    picture: async sig => {
      const read = await journalDoorCover({ cover: sig, hosts: card.hosts })
      return read ? new Blob([read.bytes as Uint8Array<ArrayBuffer>], { type: read.kind }) : null
    },
  }
}

/** One of the participant's own, as its store holds it. */
async function ownEntry(entry: readonly string[]): Promise<PagesRead | null> {
  const read = await sceneService<Pick<JournalStore, 'read'>>(JOURNAL_STORE_KEY)?.read([...entry])
  if (read?.from !== 'journal') return null
  const { when, aspects, ratings, setting, minutes, photos } = read.journal
  return {
    ...pageOf({
      when, ...(read.text ? { words: { text: read.text } } : {}), ...(aspects ? { aspects } : {}), ...(ratings ? { ratings } : {}),
      ...(setting ? { setting } : {}), ...(minutes ? { minutes } : {}),
    }),
    pictures: photos ?? [], picture,
  }
}

// ── the owner's waiting list (D-52) ──────────────────────────────────

/** One waiting entry, whole: whatever would be published is read first. */
function waitingEntry(one: WaitingEntry): PagesWaitingEntry & { readonly one: WaitingEntry } {
  const { title, words, marks } = pageOf(one.said)
  return { one, when: one.said.when, title: isJournalRowName(title) ? title : pagesWord('untitled'), words, marks }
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
      fixed: () => openEntries.at(room.at).fixed,
      kept: () => kept(room.at),
      picture,
      watch: change => sceneSetting.hears(room.at, change),
      takeOff: sig => sceneSetting.takesOff(room.at, JOURNAL_ENTRY_FIELDS.photos, sig),
      entries: sceneEntries.at(room.at) ? {
        list: () => sceneEntries.list(room.at),
        read: ownEntry,
        made: change => sceneEntries.made(room.at, change),
        open: async entry => { await sceneEntries.carry(room.at, room.words()); await sceneEntries.open(room.at, entry); await room.reading() },
        remove: entry => sceneEntries.remove(room.at, entry),
        restore: gone => sceneEntries.restore(gone),
        stays: () => sceneEntries.stays(),
      } : undefined,
      sends: journalVisitorsDesk() ? { at: () => sceneEntries.sending(room.at), send: () => sceneEntries.send(room.at) } : undefined,
      waiting: room.at.length && !journalReadsOnly() ? waiting(room.at) : undefined,
      writes: !journalDoorRefuses('write'),
      others: others(room.at),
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
