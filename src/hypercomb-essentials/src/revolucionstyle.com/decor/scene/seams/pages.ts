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
//
// ITS CLIPS (D-55: videos, voice notes, and the pictures added from the
// plus) are handed over by place: the entry in
// progress holds each place's clips under a word of their own beside its
// other fields (`clipsWord(place)`), and one that is read names them in its
// document. What reads, keeps and lets go of a clip is the journal's own
// (journal/clips/clip-store.ts), and the entry is asked to name one through
// the setting (`keepsClips`), which answers only once that is written.

import type { ClipRecord } from '../../../journal/clips/clip-record.js'
import { clipMediaRead, clipStill, keepClip, readClip } from '../../../journal/clips/clip-store.js'
import { journalDoorRefuses, journalReadsOnly, journalVisitorsDesk } from '../../../journal/door/door-reads.js'
import { journalDoorStanding } from '../../../journal/door/door-standing.js'
import { markOf, ratingOfDraftWord } from '../../../journal/marks/rating-marks.js'
import { JOURNAL_ENTRY_FIELDS, placeOfClipsWord } from '../../../journal/entry/journal-document.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import type { WaitingEntry } from '../../../journal/desk/desk-waiting.js'
import { openEntries } from '../../../journal/entry/entry-open.js'
import type { WallCard } from '../../../journal/wall/wall-read.js'
import { JOURNAL_STORE_KEY, type JournalStore } from '../../../journal/entry/journal-store.js'
import { isJournalRowName } from '../../../journal/entry/journal-row.js'
import { cigarMeasure, type CigarMeasure } from '../../artifacts/cigar/cigar-shapes.js'
import { cigarTold } from '../../artifacts/cigar/cigar-told.js'
import { GLASS_NAME, pairingHeld } from '../../artifacts/glass/glass-words.js'
import { RATINGS_WORD } from '../../artifacts/ratings/ratings-marks.js'
import { DECOR_POSTED_WORD } from '../../kit/decor.js'
import { luminance } from '../../look/journal-look.js'
import { JournalPages, type PagesFollowing, type PagesKept, type PagesOthers, type PagesRead, type PagesRoom, type PagesWaiting, type PagesWaitingEntry } from '../pages/journal-pages.js'
import { pagesReader } from '../pages/pages-hear.js'
import type { PagesSmokeMaking } from '../pages/pages-smoke.js'
import { throughLies, type ThroughLies } from '../pages/pages-through.js'
import { TOLD_WHEN, heldBy } from '../pages/pages-told.js'
import { marksOf, pageOf } from '../pages/pages-whole.js'
import { pagesQuestion, pagesWord } from '../pages/pages-words.js'
import { sceneService } from '../scene-host.js'
import { sceneEntries } from './entries.js'
import { scenePostPress } from './post-press.js'
import { sceneResolve, type SceneRegistry } from './resolve.js'
import { sceneSetting, type SceneDepth, type SceneStage } from './setting.js'

export type ScenePagesView = Pick<JournalPages, 'changed' | 'back' | 'edit' | 'rest' | 'drop' | 'near' | 'about' | 'tries'>
export type { PagesChoice as ScenePagesChoice, PagesThing as ScenePagesThing } from '../pages/journal-pages.js'
/** What the scene hands the views; the seam answers the rest itself. */
export type ScenePagesRoom = Omit<PagesRoom, 'writes' | 'others' | 'fixed' | 'hear' | 'reads' | 'kept' | 'picture' | 'watch' | 'entries' | 'sends' | 'waiting' | 'takeOff' | 'clips' | 'smoke' | 'evening'> & {
  readonly reading: () => Promise<unknown>
  readonly at: readonly string[]
  /** The room under the pages: where it stands, and what stands in it. */
  readonly room: { readonly depth: SceneDepth; readonly registry: SceneRegistry | null; readonly names: readonly string[] }
}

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

/** What the entry holds beside its words, as the page shows it. */
function kept(room: readonly string[], words: string): PagesKept {
  const holds = sceneSetting.holds(room)
  // Told in words alone so far: it is already the one begun then.
  const begun = !holds.has(TOLD_WHEN) && words.trim() ? openEntries.begun(openEntries.at(room), true) : null
  const held = begun ? new Map([...holds, [TOLD_WHEN, [begun]] as const]) : holds
  const marks = [...held].flatMap(([word, values]) => {
    const rating = ratingOfDraftWord(word), mark = markOf(values)
    return rating && mark ? [{ word: rating, mark }] : []
  })
  const pictures = (held.get(JOURNAL_ENTRY_FIELDS.photos) ?? []).filter((one): one is string => typeof one === 'string' && SIGNATURE.test(one))
  // Its clips (videos, voice notes, pictures added from the plus), by the place each word of theirs is for.
  const clips: Record<string, string[]> = {}
  for (const [word, values] of held) {
    const place = placeOfClipsWord(word)
    const named = place === null ? [] : values.filter((one): one is string => typeof one === 'string' && SIGNATURE.test(one))
    if (place !== null && named.length) clips[place] = named
  }
  return {
    marks: marksOf(marks),
    pictures: { name: PHOTO, sigs: pictures },
    said: new Set([
      ...(marks.length ? [RATINGS_WORD] : []), ...(pictures.length ? [PHOTO] : []),
      ...(held.get(DECOR_POSTED_WORD)?.length ? [STAMP] : []),
    ]),
    held,
    ...(Object.keys(clips).length ? { clips } : {}),
  }
}

/**
 * How a clip is read: its record when it is drawn, its media only when it is
 * pressed, a video's picture or a picture's small copy. `hosts`: the ones an entry was read from, each
 * asked directly where this device does not hold the clip; left out, as the
 * journal reads its own. The media is read so that one never sent is told
 * from one not reached.
 */
const clipReads = (hosts?: readonly string[]): Pick<NonNullable<PagesRoom['clips']>, 'read' | 'media' | 'still'> => ({
  read: sig => readClip(sig, hosts),
  media: (record: ClipRecord, { signal }) => clipMediaRead(record, { ...(hosts ? { hosts } : {}), ...(signal ? { signal } : {}) }),
  still: record => clipStill(record, hosts ? { hosts } : {}),
})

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
    words, marks, pictures: entry.photos, held: heldBy(entry.said),
    // Its clips are the hosts' it was read from: each is asked for there.
    ...(entry.clips ? { clips: entry.clips, clip: clipReads(card.hosts) } : {}),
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
  const { when, aspects, ratings, setting, minutes, photos, clips } = read.journal
  return {
    ...pageOf({
      when, ...(read.text ? { words: { text: read.text } } : {}), ...(aspects ? { aspects } : {}), ...(ratings ? { ratings } : {}),
      ...(setting ? { setting } : {}), ...(minutes ? { minutes } : {}),
    }),
    pictures: photos ?? [], picture, held: heldBy(read.journal),
    ...(clips ? { clips } : {}),
  }
}

// ── the owner's waiting list (D-52) ──────────────────────────────────

/** One waiting entry, whole: whatever would be published is read first. */
function waitingEntry(one: WaitingEntry): PagesWaitingEntry & { readonly one: WaitingEntry } {
  const { title, words, marks } = pageOf(one.said)
  return { one, when: one.said.when, title: isJournalRowName(title) ? title : pagesWord('untitled'), words, marks, held: heldBy(one.said) }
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
    ai: async on => (await desk).letEntriesAsk(journal(), on),
    publish: async ({ one, title }) => (await desk).publishWaiting(journal(), one, title, scenePostPress.publish),
    waits: async ({ one }, on) => (await desk).setWaiting(journal(), one.row, on),
  }
}

/** Whom the owner follows, and who follows them. */
function following(): PagesFollowing {
  const kept = import('../../../../pools/following.js')
  return {
    read: async () => (await kept).readFollowing(),
    follow: async typed => (await kept).followByText(typed),
    unfollow: async host => (await kept).unfollowHost(host),
  }
}

async function picture(sig: string): Promise<Blob | null> {
  try { return (await sceneService<{ getResource?(sig: string): Promise<Blob | null> }>('@hypercomb.social/Store')?.getResource?.(sig)) ?? null } catch { return null }
}

// ── the cigar over the pages (D-54) ──────────────────────────────────

/**
 * How what stands in the band lies, for the journal screen's viewport (D-59,
 * pages/pages-through.ts): read from the stage each time, since it changes as
 * the entry tells more. A cigar tells its own measure (where its head is,
 * where it ends, its gauge), and how long it was whole is its vitola unlit.
 * Whatever else a room stands there says no measure: it is taken as lying
 * along its own room, whole.
 *
 * What is made behind the loading wrapper tells the same measure: the wrapper
 * passes it on (kit/progressive.ts `measure`), as it passes its places.
 */
function lying(stage: SceneStage, name: string): ThroughLies | null {
  const lies = stage.lies(name)
  if (!lies) return null
  const vitola = (lies.measure as Partial<CigarMeasure> | null | undefined)?.vitola
  if (vitola) {
    const whole = cigarMeasure(vitola, false)
    return throughLies(lies, whole.end - whole.head)
  }
  return throughLies(lies)
}

/**
 * What stands beside the room's header, on a stage of its own in the band,
 * and by it the glass, each through the door every artifact comes through
 * (a tile that swapped its code shows its own, D-38). The first is found by
 * its role, so whatever a room stands there is what the band shows.
 */
const smoke = ({ depth, registry, names }: ScenePagesRoom['room']): PagesSmokeMaking => async (band, draft) => {
  const name = names.find(word => registry?.roleOf(word) === 'beside-header')
  if (!name) return null
  const artifacts = await sceneResolve.bring(registry, [name, ...(names.includes(GLASS_NAME) ? [GLASS_NAME] : [])], sceneSetting.standsAt(depth, name))
  const main = artifacts.find(one => one.name === name)
  const stage = main ? await sceneSetting.apart(band, depth, artifacts, draft) : null
  if (!main || !stage) return null
  // Its smoke goes up, there being no header for it to cross.
  stage.set(name, { smoke: 'up' })
  return {
    stage, name, called: scenePages.said(main.labelKey, main.label),
    light: told => cigarTold(word => told.get(word) ?? []),
    lies: () => lying(stage, name),
    // Only a drink the glass knows how to show: an empty one says nothing.
    ...(stage.names.includes(GLASS_NAME) ? { beside: { name: GLASS_NAME, told: told => pairingHeld(told.get(GLASS_NAME) ?? []) !== undefined } } : {}),
  }
}

export const scenePages: ScenePages = {
  wanted: host => host.clientWidth > 0 && host.clientHeight > 0,

  open: room => {
    const reader = pagesReader({ link: journalVisitorsDesk() ? () => sceneEntries.asks() : undefined })
    return new JournalPages({
      ...room,
      smoke: smoke(room.room),
      // An evening room is one whose ground is darker than what is written on it: read off the room's own look, never by its word.
      evening: () => { const look = sceneSetting.look(); return luminance(look.ground) < luminance(look.inkLoud) },
      fixed: () => openEntries.at(room.at).fixed,
      kept: () => kept(room.at, room.words()),
      picture,
      watch: change => sceneSetting.hears(room.at, change),
      takeOff: sig => sceneSetting.takesOff(room.at, JOURNAL_ENTRY_FIELDS.photos, sig),
      clips: {
        ...clipReads(),
        keep: (clip, media) => keepClip(clip, media),
        // True only once the entry's document that names them is written.
        keeps: (place, sigs) => sceneSetting.keepsClips(room.at, place, sigs),
        // On a visitor's desk they are let go from the device; a hive keeps its own.
        // Answered when they are gone: the pages keep no clip while one is still being let go.
        forget: sigs => sceneEntries.forgetClips(sigs),
        stays: journalVisitorsDesk() ? 'device' : 'hive',
      },
      entries: sceneEntries.at(room.at) ? {
        list: () => sceneEntries.list(room.at),
        read: ownEntry,
        made: change => sceneEntries.made(room.at, change),
        open: async entry => { await sceneEntries.carry(room.at, room.words()); await sceneEntries.open(room.at, entry); await room.reading() },
        remove: entry => sceneEntries.remove(room.at, entry),
        restore: gone => sceneEntries.restore(gone),
        stays: () => sceneEntries.stays(),
      } : undefined,
      sends: journalVisitorsDesk() ? { at: () => sceneEntries.sending(room.at), send: () => sceneEntries.send(room.at), link: () => sceneEntries.link() } : undefined,
      waiting: room.at.length && !journalReadsOnly() ? waiting(room.at) : undefined,
      following: journalReadsOnly() ? undefined : following(),
      writes: !journalDoorRefuses('write'),
      others: others(room.at),
      reads: async () => (await reader)?.by() ?? '',
      hear: async (typed, asks, words, asked) => {
        const locale = sceneService<{ locale?: string }>('@hypercomb.social/I18n')?.locale || 'en'
        return (await reader)?.read(typed, words, room.things(), asks, asked, locale) ?? null
      },
      hearsByLink: async () => !!(await reader)?.byLink,
    })
  },

  asks: pagesQuestion,

  said: (key, written) => {
    if (!key) return written
    const word = journalWord(key)
    return word && word !== key ? word : written
  },
}
