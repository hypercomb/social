// revolucionstyle.com/decor/scene/seams/still.ts
//
// SEAM (CT11): an entry's cover, taken. Owner: W3-R08
// (documentation/journal-traits-and-units.md 3.8 and 6).
//
// THE STILL-TAKER HAS A CALLER. kit/still.ts draws any artifact, or a whole
// entry, once to a picture. This seam is the one place that asks it for an
// ENTRY's picture: it says what is on the card, takes the still, keeps the
// picture as a resource of its own and, when asked by a post, names it on
// the entry by signature (journal/entry/journal-cover.ts, kept through the
// journal's one store). This seam makes no row. The row format has room for
// a cover (journal/entry/journal-row.ts `cover`), and the cover a tile names
// is read by `coverOfLayer` (journal/entry/journal-store.ts); whether a row
// carries it, so the wall, the door, the flat page and the phone can show
// the artifacts themselves where no stage stands, is the row-maker's rule
// (journal/offer/journal-offer.ts), not this seam's.
//
// WHEN IT IS TAKEN.
//   · KEPT (`kept`). An entry that was kept is owed its picture. The entry's
//     own bee says so after every keep that changed it
//     (journal/entry/entry-slot.drone.ts). ONE PICTURE A VISIT, never one a
//     pause: the picture stays owed for as long as the participant stands on
//     the entry's tile, or any journal surface is up, and is taken once they
//     have walked on, nothing has been kept for a moment and the page is
//     idle. So a participant who is writing never pays for it, a still's
//     WebGL context never stands beside a scene's (W1-01, kit/still.ts "one
//     context at a time"), and however many times a visit kept the entry it
//     owes one picture, of what the entry says last. THE PICTURE IS ONLY
//     HELD: kept as a resource and remembered for the session against the
//     version of the entry it is of, and NAMED ON NOTHING. The next post of
//     that version names it at once, and draws nothing.
//     NOT FROM THE FLAT PAGE. A keep made while the flat page is up
//     (journal/flat/, the page of whoever cannot or will not use the room: a
//     screen reader, a small device, a shell with no WebGL) owes nothing:
//     the stage is never loaded behind that page's back. Nor is a picture
//     taken in the background where the room's own setup answers the low
//     tier.
//   · POSTED (`cover`). What a post is to ask before it makes the entry's
//     row (the post's press, seams/post-press.ts, is the one place meant to
//     ask; the seam answers whoever does): it waits, at most as long as it says
//     (`within`), and names the picture of what is being posted now. This
//     one is asked for at once, on the participant's own press: one frame on
//     a context that is let go as soon as it is drawn (the one extra context
//     an open scene allows, W1-01). Where a scene holds the stills
//     (kit/still.ts `holdStills`) it waits its turn as every still does.
// Either way an entry that already carries the cover of what it says now is
// answered at once, and nothing is drawn.
//
// ONLY A POST NAMES A COVER. Naming one is a commit on the entry's tile (one
// step in its history, naming only the `journal-cover` slot:
// journal/entry/journal-store.ts `keepCover`), and where a row carries its
// cover, naming one changes the row's signature, by which a host is asked
// for it (seams/post-press.ts `holds`). So it is made only on the participant's own
// press, as part of it, and never from the background: an idle pass mints no
// layer and no history step (CLAUDE.md, the optimize phase), a page's head
// never moves while nobody is editing, and an undo never steps over a change
// the participant did not make. Therefore:
//   · A post that went on without its cover (out of time, or the still could
//     not be taken) leaves that version of the entry WITHOUT one: a picture
//     that lands after the post gave up is held and NOT named. The next post
//     names it before its own row is made (the held picture, at once).
//   · A row that is out never changes behind its post: nothing but a post
//     names a cover.
// What the session holds is forgotten with the session: a post after it
// takes its picture again, on its own press.
//
// WHAT IS ON THE CARD. Nothing here picks an artifact (D-38): the words are
// the view's own (seams/traits.ts, whatever the registry answers to, by
// role), and each is resolved on the entry's tile by the scene's own rule
// (kit/still.ts `stillParts`: the module the filling tile names, else the
// package's, with the tile's settings). Of those words the card takes the
// header, the thing beside it and the sheet (the first word in each of those
// roles), and then the artifacts the ENTRY ANSWERS UNDER: a word the entry
// holds answers for (`aspects`, keyed by the artifact's own word), in the
// view's order, a handful at the most so each stays readable in the row at
// the card's foot. No word is named in this file. The entry's own photo is
// not on the card. Whether a row prefers that photo to the still is the
// row-maker's choice (journal/offer/journal-offer.ts), not this seam's.
//
// WHAT EACH PART IS GIVEN. The sheet carries the entry's words. The header is
// handed the entry's title and its time, as the scene's frame hands them
// (seams/chrome.ts): the title the writer gave the tile; where the title is
// the one an entry is made with (the cigar and the day,
// journal/entry/entry-create.ts `entryTitle`), the cigar alone, since the
// header says the day on its own line. THAT RULE IS THE FRAME'S, and the
// frame does not hand it out yet: `coverHeading` below says it a second
// time, and goes the day seams/chrome.ts exports the rule it heads a tile
// by. Every part reads the entry through the draft a still lends, read only
// (`entryDraft`): its answers by aspect word, its marks under
// `rating:<word>`, and its own fields (the cigar, the minutes, the photos)
// under their own names.
//
// THE ROOM is the one the journal keeps (settings/pick/, as seams/setting.ts
// stages it), so an entry written in the evening lounge is pictured there.
//
// NEVER LOAD-BEARING. A cover that cannot be taken (no WebGL, a renderer that
// fails, a visitor's shell, an entry whose words are not here yet) is simply
// not there: every way this can fail answers `{ ok: false }` with a reason,
// says nothing to the participant, and leaves the entry exactly as it was.
// Where the page cannot draw at all, it stops trying for the session.
//
// Importing this file makes nothing and listens to nothing.

import { I18N_IOC_KEY, moleculeKey, type I18nProvider } from '@hypercomb/core'
import { entryTitle } from '../../../journal/entry/entry-create.js'
import type { JournalCover, JournalCoverDocument } from '../../../journal/entry/journal-cover.js'
import type { JournalDocument } from '../../../journal/entry/journal-document.js'
import { JOURNAL_STORE_KEY, type EntryCoverKept, type EntryRead } from '../../../journal/entry/journal-store.js'
import { DECOR_REGISTRY_KEY, decorRole, type DecorRegistry, type DecorRole, type DecorValue } from '../../kit/decor.js'
import { PICTURE_HELD_BYTES } from '../../kit/pictures.js'
import type { DecorDraft } from '../../kit/scene.js'
import { keepStill, stillParts, stillsHeld, takeStill, type StillOptions, type StillPart, type StillWanted, type WallStill, type WallStillResult } from '../../kit/still.js'
import { settingChoice } from '../../settings/pick/setting-choice.js'
import { settingRoom } from '../../settings/pick/setting-rooms.js'
import type { DecorStageSetup } from '../../stage/decor-stage.js'
import { JOURNAL_FRAME_ID } from '../chrome/chrome-sheet.js'
import { sceneService } from '../scene-host.js'
import { sceneTraits } from './traits.js'

// ── what it answers ───────────────────────────────────────────────────

/**
 * Why an entry has no cover from this asking:
 *   visitor   a shell that only reads takes and keeps nothing
 *   entry     the tile holds no entry this hive can read whole (no entry, an
 *             unread one, or words whose bytes are not here yet)
 *   parts     nothing the registry answers to could stand on the card
 *   webgl, renderer, empty, capture   the still could not be taken
 *             (kit/still.ts `WallStillResult`)
 *   large     the picture is larger than a held picture may be
 *   store     the picture or its record could not be kept
 *   stale     the entry changed while its picture was being taken: it is
 *             owed another, of what it says now
 *   late      it did not come within the time the asker gave. Its picture
 *             is held when it lands and NOT named: the post went on, and
 *             its row says no cover. The next post names it.
 *   held      (the background only) the picture of what the entry says now
 *             is taken and held, and named on nothing: only a post names a
 *             cover, and the next one names this, at once
 *   tier      (the background only) the room answers the low tier here: no
 *             still is taken behind the participant's back
 */
export type SceneCoverRefusal =
  | 'visitor' | 'entry' | 'parts' | 'webgl' | 'renderer' | 'empty' | 'capture' | 'large' | 'store' | 'stale' | 'late' | 'held' | 'tier'

export type SceneCover =
  | {
    readonly ok: true
    /** The cover's picture, by signature: a resource this hive holds. */
    readonly picture: string
    /** False when the entry already carried the cover of what it says now. */
    readonly taken: boolean
  }
  | { readonly ok: false; readonly reason: SceneCoverRefusal }

export interface SceneCoverOptions {
  /** How long the asker waits, in milliseconds. Left out, until it is done. */
  readonly within?: number
}

/** The entry's store, as far as a cover asks of it (journal/entry/journal-store.ts). */
export interface SceneStillStore {
  read(at: readonly string[]): Promise<EntryRead>
  cover(at: readonly string[]): Promise<JournalCover | null>
  keepCover(at: readonly string[], cover: JournalCoverDocument): Promise<EntryCoverKept>
}

/** The registry, as far as a cover asks of it. */
export type SceneStillRegistry = Pick<DecorRegistry, 'names' | 'roleOf' | 'load' | 'named' | 'module' | 'setting'>

/** Everything the seam does its work with. The hive's own stands in for any
 *  part a spec or a fixture leaves out. */
export interface SceneStillIo {
  /** A shell that only reads takes nothing. */
  visitor(): Promise<boolean>
  /** The journal's one store, once its bee has registered it. */
  store(): SceneStillStore | undefined
  /** The decoration registry, once its bee has registered it. */
  registry(): SceneStillRegistry | undefined
  /** The tile's title in the hive's language; '' for none. */
  title(at: readonly string[]): Promise<string>
  /** The language the hive speaks, as the platform keys it. */
  locale(): string
  /** The words resolved on the entry's tile (kit/still.ts `stillParts`). */
  parts(registry: SceneStillRegistry, at: readonly string[], wanted: readonly StillWanted[]): Promise<StillPart[]>
  /** What a stage is made with in the room the journal at `at` keeps. */
  setup(at: readonly string[], registry: SceneStillRegistry, parts: readonly StillPart[]): Promise<DecorStageSetup>
  /** Take the still (kit/still.ts `takeStill`). */
  take(setup: DecorStageSetup, parts: readonly StillPart[], options: StillOptions): Promise<WallStillResult>
  /** Keep the picture as a resource, and answer its signature (kit/still.ts `keepStill`). */
  hold(still: WallStill): Promise<string | null>
  /** Whether the flat page is up now: what is kept on it owes no picture. */
  flatUp(): boolean
  /** Whether any journal surface is up now (the room's frame, the flat
   *  page), or a scene holds the stills. */
  surfaceUp(): boolean
  /** Whether the participant stands on this tile now. */
  standing(at: readonly string[]): boolean
  /** The participant has walked, or a moment has passed: look again. */
  moved(): Promise<void>
  /** Wait until an owed picture may be taken: nothing owed for a moment
   *  (`since` is when one last was), no journal surface up, the page idle. */
  quiet(since: () => number): Promise<void>
}

export interface SceneStill {
  /** A POST'S ASKING. Make sure the entry at `at` carries the cover of what
   *  it says now: answered at once where it does, else its still is taken,
   *  kept and named on it. Asked twice for one entry at once, it is taken
   *  once. Whoever asks is about to make the entry's row: where they go on
   *  without the cover (`late`, or any refusal), that version is left
   *  without one until a post asks again. Never rejects. */
  cover(at: readonly string[], options?: SceneCoverOptions): Promise<SceneCover>
  /** The entry at `at` was kept: it is owed its picture, taken and held once
   *  the participant has walked on and the page is quiet, and named on
   *  nothing (the next post names it). Answers at once. */
  kept(at: readonly string[]): void
  /** Everything owed has been taken, or given up on. */
  settled(): Promise<void>
  /** Work with other means (a spec, a fixture); null puts the hive's own
   *  back, and forgets what the session learned. */
  using(io: Partial<SceneStillIo> | null): void
}

/** How long a post waits for its cover before it goes on without one. */
export const STILL_PRESS_WAIT_MS = 6_000
/** How long nothing must have been kept, and no journal surface been up,
 *  before an owed picture is taken. */
export const STILL_QUIET_MS = 1_500
/** How often the page is looked at again for what it does not say: a
 *  surface that left, a participant who walked on. */
export const STILL_LOOK_MS = 1_000
/** How many pictures owed may fail to be drawn in a row before the session
 *  stops owing. Only a still that could not be drawn or held counts: an
 *  entry that is not here yet, or a registry that has not come, is no sign
 *  that the page cannot draw. */
export const STILL_GIVE_UP = 2
/** The most artifacts the entry answers under that the card carries: more,
 *  and each would be a speck in the row at its foot. */
export const COVER_TOKENS = 5
/** The flat page's surface, by the id it wears in the page
 *  (journal/flat/flat-journal-mount.ts `FLAT_JOURNAL_HOST_ID`). Said here
 *  and not imported: that file is the whole flat page, and this seam would
 *  bring it into every session that keeps an entry. still.spec.ts holds the
 *  two to the same word. */
export const STILL_FLAT_PAGE_ID = 'hc-journal-flat-host'
/** The longest a header's title is handed (kit/decor.ts: words on one line). */
const TITLE_MAX = 240
/** What a mark is held under, beside its word (kit/scene.ts `DecorDraft`;
 *  the ratings board states the same convention for itself). */
const RATING_PREFIX = 'rating:'
/** The fields of an entry document a part does not read under their own
 *  name: its answers and its marks (held by word), the sheet's words (handed
 *  to the sheet as text), and what only names the document. */
const NOT_ITS_OWN: ReadonlySet<string> = new Set(['aspects', 'ratings', 'words', 'salt', 'sig'])
/** The answers that say the page tried to draw a still and could not. */
const NOT_DRAWN: ReadonlySet<SceneCoverRefusal> = new Set<SceneCoverRefusal>(['webgl', 'renderer', 'empty', 'capture', 'large'])

// ── what is on the card ───────────────────────────────────────────────

/**
 * THE WORDS A COVER STANDS, of the view's own `words` (in the view's order):
 * the first that stands as the header, the first beside it and the first
 * sheet, then the words the entry holds answers under (its `aspects` are
 * keyed by the artifact's word, folded as a tile's name folds), `COVER_TOKENS`
 * at the most. `roleOf` is the registry's. Pure.
 */
export function coverWords(
  words: readonly string[],
  roleOf: (word: string) => DecorRole | undefined,
  journal: Pick<JournalDocument, 'aspects'>,
): string[] {
  const out: string[] = []
  for (const role of ['header', 'beside-header', 'surface'] as const) {
    const word = words.find(one => roleOf(one) === role)
    if (word !== undefined) out.push(word)
  }
  const aspects = journal.aspects ?? {}
  const answered = (word: string): boolean => {
    const key = moleculeKey(word)
    return Object.hasOwn(aspects, key) && (aspects[key]?.length ?? 0) > 0
  }
  let tokens = 0
  for (const word of words) {
    if (tokens >= COVER_TOKENS) break
    if (out.includes(word) || !answered(word)) continue
    out.push(word)
    tokens++
  }
  return out
}

const oneLine = (text: string): string => {
  const said = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (said.length <= TITLE_MAX) return said
  const cut = said.slice(0, TITLE_MAX - 1)
  const at = cut.lastIndexOf(' ')
  return `${(at > TITLE_MAX / 2 ? cut.slice(0, at) : cut).trimEnd()}…`
}

/**
 * WHAT THE HEADER OF A COVER SAYS: the entry's title and its time. The header
 * writes the day on a line of its own, so a title that is the one an entry is
 * made with (`entryTitle`: the cigar and the day, joined as the language
 * joins two things, with the time of day where a sibling had the same) is
 * handed as the cigar alone, and one that is only the day as no title (the
 * header then says the journal's own name). The test is the title made
 * again: what stands before the day, made into a title with that day, must
 * be the title itself. Any other title is the writer's own, and is said as
 * it is, on one line. Pure but for the platform's date formats.
 *
 * THE FRAME'S RULE, SAID A SECOND TIME (seams/chrome.ts heads a tile in the
 * room by its own `headerPropsFor`, which it does not export). The two can
 * differ: the frame reads the day from the entry's name and, with no title
 * in this language, the cigar from the name. This goes, with its spec, once
 * the frame hands its rule out.
 */
export function coverHeading(title: string, when: number, locale: string): { readonly title: string; readonly when: number } {
  const said = oneLine(title)
  if (!said) return { title: '', when }
  for (const timed of [false, true]) {
    let day: string
    try { day = entryTitle('', when, locale, timed) } catch { continue }
    if (!day) continue
    if (said === day) return { title: '', when }
    if (!said.endsWith(day)) continue
    // The joiner between the cigar and the day is a character or a few.
    const before = said.length - day.length
    for (let end = before; end > 0 && before - end <= 6; end--) {
      const cigar = said.slice(0, end)
      if (cigar !== cigar.trim()) continue
      if (entryTitle(cigar, when, locale, timed) === said) return { title: cigar, when }
    }
  }
  return { title: said, when }
}

/**
 * THE ENTRY AS A STILL'S PARTS READ IT (kit/scene.ts `DecorDraft`, read
 * only): its answers under each aspect word, each mark under
 * `rating:<word>`, and its own fields (the cigar, the minutes, the photos,
 * its time, its room) under their own names, which no aspect word stands in
 * for. Nothing held is an empty list. Pure.
 */
export function entryDraft(journal: JournalDocument): Pick<DecorDraft, 'read'> {
  const held = new Map<string, readonly DecorValue[]>()
  for (const [word, answers] of Object.entries(journal.aspects ?? {})) held.set(word, Object.freeze([...answers]))
  for (const [word, mark] of Object.entries(journal.ratings ?? {})) held.set(`${RATING_PREFIX}${word}`, Object.freeze([mark]))
  for (const [field, value] of Object.entries(journal)) {
    if (NOT_ITS_OWN.has(field) || value === undefined) continue
    const values = (Array.isArray(value) ? value : [value]).filter((one): one is DecorValue =>
      typeof one === 'string' || typeof one === 'number' || typeof one === 'boolean')
    if (values.length) held.set(field, Object.freeze(values))
  }
  return Object.freeze({ read: (word: string): readonly DecorValue[] => held.get(word) ?? [] })
}

/** The parts, with the header handed the entry's title and time. Its other
 *  props stay the tile's own. */
function headed(parts: readonly StillPart[], heading: { readonly title: string; readonly when: number }): StillPart[] {
  return parts.map(part => {
    if (decorRole(part.artifact) !== 'header') return part
    const own = part.props && typeof part.props === 'object' && !Array.isArray(part.props) ? part.props as Record<string, unknown> : {}
    return { ...part, props: { ...own, title: heading.title, when: heading.when } }
  })
}

// ── the hive's own means ───────────────────────────────────────────────

const DECORATIONS = '@diamondcoreprocessor.com/DecorationService'
const LINEAGE = '@hypercomb.social/Lineage'

type LineageShape = Partial<Pick<EventTarget, 'addEventListener' | 'removeEventListener'>> & { explorerSegments?: () => readonly string[] }

const sleep = (ms: number): Promise<void> => new Promise(done => setTimeout(done, Math.max(0, ms)))

const inPage = (id: string): boolean => {
  try { return typeof document !== 'undefined' && !!document.getElementById(id) } catch { return false }
}

/** A journal surface is in the page: the room's frame, or the flat page. */
const surfaceInPage = (): boolean => inPage(JOURNAL_FRAME_ID) || inPage(STILL_FLAT_PAGE_ID)

/** Every journal surface has gone from the page. Looked for again every
 *  second as well, so one that left some way the page did not say (or that
 *  was not laid on the page's own body) is noticed. */
function surfaceGone(): Promise<void> {
  return new Promise(done => {
    if (!surfaceInPage()) { done(); return }
    let watcher: MutationObserver | null = null
    const timer = setInterval(() => look(), STILL_LOOK_MS)
    const look = (): void => {
      if (surfaceInPage()) return
      clearInterval(timer)
      watcher?.disconnect()
      done()
    }
    try {
      if (typeof MutationObserver === 'function' && document.body) {
        watcher = new MutationObserver(look)
        watcher.observe(document.body, { childList: true })
      }
    } catch { /* the timer looks */ }
  })
}

/** The page has nothing better to do, or a couple of seconds have passed. */
function idle(): Promise<void> {
  return new Promise(done => {
    const page = globalThis as { requestIdleCallback?: (then: () => void, options?: { timeout: number }) => unknown }
    if (typeof page.requestIdleCallback === 'function') page.requestIdleCallback(() => done(), { timeout: 2_000 })
    else setTimeout(done, 0)
  })
}

/** A place as it is compared: its names, trimmed, none empty. */
const placed = (segments: readonly unknown[] | undefined): string =>
  (segments ?? []).map(part => String(part ?? '').trim()).filter(Boolean).join('/')

const HIVE: SceneStillIo = {
  visitor: async () => {
    try {
      if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true) return true
      return (await import('../../../../sharing/behavior-enablement.js')).isPublishedVisitorShell()
    } catch { return true }
  },
  store: () => sceneService<SceneStillStore>(JOURNAL_STORE_KEY),
  registry: () => sceneService<SceneStillRegistry>(DECOR_REGISTRY_KEY),
  title: async at => {
    try {
      const decorations = sceneService<{ titleOf?(segments: readonly string[]): Promise<string> }>(DECORATIONS)
      return String(await decorations?.titleOf?.(at) ?? '')
    } catch { return '' }
  },
  locale: () => {
    const said = sceneService<I18nProvider>(I18N_IOC_KEY)?.locale
    if (typeof said === 'string' && said.trim()) return said
    return (typeof document !== 'undefined' && document.documentElement?.lang) || 'en'
  },
  parts: (registry, at, wanted) => stillParts(registry, at, wanted),
  setup: async (at, registry, parts) => {
    const room = settingRoom(registry.setting(await settingChoice.read(at)), await settingChoice.arrangement(at))
    return room.setup(await import('@pixi/3d'), parts.map(part => part.artifact))
  },
  take: (setup, parts, options) => takeStill(setup, parts, options),
  hold: still => keepStill(still),
  flatUp: () => inPage(STILL_FLAT_PAGE_ID),
  surfaceUp: () => surfaceInPage() || stillsHeld(),
  standing: at => {
    try { return placed(sceneService<LineageShape>(LINEAGE)?.explorerSegments?.()) === placed(at) } catch { return false }
  },
  moved: () => new Promise(done => {
    const lineage = sceneService<LineageShape>(LINEAGE)
    const go = (): void => {
      clearTimeout(timer)
      try { lineage?.removeEventListener?.('change', go) } catch { /* it was never heard */ }
      done()
    }
    const timer = setTimeout(go, STILL_LOOK_MS)
    try { lineage?.addEventListener?.('change', go) } catch { /* the timer looks */ }
  }),
  quiet: async since => {
    for (;;) {
      const wait = since() + STILL_QUIET_MS - Date.now()
      if (wait > 0) { await sleep(wait); continue }
      if (surfaceInPage() || stillsHeld()) {
        await surfaceGone()
        // The surface has only just gone: the hive behind it is coming back up.
        await sleep(STILL_QUIET_MS)
        continue
      }
      await idle()
      if (!surfaceInPage() && !stillsHeld() && Date.now() - since() >= STILL_QUIET_MS) return
    }
  },
}

let io: SceneStillIo = HIVE

// ── what the session knows ─────────────────────────────────────────────

/** The page cannot draw a still at all: nothing more is tried. */
let cannot = false
/** How many owed pictures failed in a row. */
let failures = 0
/** The pictures being taken now, by entry: asked twice, taken once. */
const taking = new Map<string, Promise<SceneCover>>()
/** The entries whose picture being taken now a post has asked for. */
const pressed = new Set<string>()
/** How many posts are waiting, by entry, for the picture being taken now. */
const waiting = new Map<string, number>()
/** The pictures taken and held but named on nothing, by the signature of the
 *  entry document each is of: the background's, and those that landed after
 *  their post went on. The next post of that version names it, at once. */
const held = new Map<string, string>()
/** The entries owed a picture, by entry, in the order they came to be owed. */
const owed = new Map<string, string[]>()
/** When an entry last came to be owed. */
let owedAt = 0
/** The owed pictures being worked through, while any is. */
let draining: Promise<void> | null = null

const keyOf = (at: readonly string[]): string | null =>
  Array.isArray(at) && at.length > 0 && at.every(part => typeof part === 'string' && part.trim() !== '') ? at.join('/') : null

const refused = (reason: SceneCoverRefusal): SceneCover => Object.freeze({ ok: false, reason })

/** The background has stopped owing for the session. */
const stopped = (): boolean => cannot || failures >= STILL_GIVE_UP

// ── taking one ─────────────────────────────────────────────────────────

/**
 * Take and hold the cover of the entry at `at`, where it may be, and name it
 * on the entry when a post is waiting for it. A post is behind this taking
 * while `pressed` holds its entry, and still waiting for it while `waiting`
 * does; with no post behind it, it is the background's, which names nothing.
 */
async function coverOf(key: string, at: readonly string[]): Promise<SceneCover> {
  if (cannot) return refused('webgl')
  if (await io.visitor()) return refused('visitor')
  const store = io.store()
  if (!store) return refused('store')
  const entry = await store.read(at)
  // Half an entry is not pictured: its words are on their way.
  if (entry.from !== 'journal' || !entry.wordsHeld) return refused('entry')
  const journal = entry.sig
  const named = await store.cover(at)
  if (named?.journal === journal) {
    held.delete(journal)
    return Object.freeze({ ok: true, picture: named.picture, taken: false })
  }

  /** Only a post names a cover: one commit, on the participant's own press. */
  const name = async (picture: string): Promise<SceneCover> => {
    const kept = await store.keepCover(at, { journal, picture })
    if (!kept.ok) return refused('unkept' in kept && kept.unkept === 'stale' ? 'stale' : 'store')
    held.delete(journal)
    return Object.freeze({ ok: true, picture, taken: true })
  }

  // A picture of this version is held already: the background has nothing
  // to do, and a post names it now, before its row is made.
  const ready = held.get(journal)
  if (ready) {
    if (!pressed.has(key)) return refused('held')
    const answer = await name(ready)
    if (answer.ok || answer.reason === 'stale') return answer
    // It is held no longer, or could not be named: taken again.
    held.delete(journal)
  }

  const registry = io.registry()
  if (!registry) return refused('parts')
  const roleOf = (word: string): DecorRole | undefined => registry.roleOf(word)
  const words = coverWords(sceneTraits.of(registry), roleOf, entry.journal)
  if (!words.length) return refused('parts')
  const wanted: StillWanted[] = words.map(word =>
    roleOf(word) === 'surface' && entry.text ? { word, words: entry.text } : { word })
  const resolved = await io.parts(registry, at, wanted)
  if (!resolved.length) return refused('parts')
  const parts = headed(resolved, coverHeading(await io.title(at), entry.journal.when, io.locale()))

  const setup = await io.setup(at, registry, parts)
  // A small, slow device draws the room at the low tier: no still behind its back.
  if (!pressed.has(key) && setup.tier === 'low') return refused('tier')
  const taken = await io.take(setup, parts, { draft: entryDraft(entry.journal) })
  if (!taken.ok) {
    if (taken.reason === 'webgl') cannot = true
    return refused(taken.reason)
  }
  if (taken.still.bytes.byteLength > PICTURE_HELD_BYTES) return refused('large')
  const picture = await io.hold(taken.still)
  if (!picture) return refused('store')
  // A post is waiting: the picture is named now, as part of its press.
  if (waiting.has(key)) return name(picture)
  // No post is waiting: the background's, or every post that asked has gone
  // on (its row is out, and says no cover). Held, named on nothing, for the
  // next post. The background holds only a picture of what the entry still
  // says: where it changed while it was drawn, it is owed again.
  const late = pressed.has(key)
  if (!late) {
    const now = await store.read(at).catch(() => null)
    if (now && now.from !== 'unread' && (now.from !== 'journal' || now.sig !== journal)) return refused('stale')
  }
  // A post came while the version was read again: it is theirs to name.
  if (waiting.has(key)) return name(picture)
  held.set(journal, picture)
  return refused(late ? 'late' : 'held')
}

async function coverNow(key: string, at: readonly string[]): Promise<SceneCover> {
  try {
    return await coverOf(key, at)
  } catch (error) {
    console.warn('[journal-still] an entry\'s cover could not be taken:', error)
    return refused('capture')
  }
}

/** The one taking for an entry: asked again while it is being taken, the
 *  same answer. */
function takingOf(key: string, at: readonly string[]): Promise<SceneCover> {
  const going = taking.get(key)
  if (going) return going
  const work = coverNow(key, [...at]).finally(() => {
    if (taking.get(key) !== work) return
    taking.delete(key)
    pressed.delete(key)
  })
  taking.set(key, work)
  return work
}

/** Work through what is owed, one entry at a time, each when the page is
 *  quiet and the participant has walked on from it. */
async function drain(): Promise<void> {
  /** The entries owed again from here, once each. */
  const again = new Set<string>()
  while (owed.size) {
    try { await io.quiet(() => owedAt) } catch { /* taken anyway */ }
    // One the participant still stands on is still being written.
    const next = [...owed].find(([, at]) => !io.standing(at))
    if (!next) {
      if (!owed.size) break
      try { await io.moved() } catch { await sleep(STILL_LOOK_MS) }
      continue
    }
    const [key, at] = next
    owed.delete(key)
    // A surface came up while this one waited its turn: it is owed still.
    if (io.surfaceUp()) { owed.set(key, at); owedAt = Date.now(); continue }
    const answer = await takingOf(key, at)
    if (answer.ok || answer.reason === 'held') failures = 0
    else if (NOT_DRAWN.has(answer.reason)) failures++
    // It changed while its picture was taken. A keep made here owes it again
    // itself (the entry's bee says so); a change that came some other way
    // (another tab, a turn that only joined a picture begun on what the
    // entry said before) does not, so it is owed again from here, once.
    if (!answer.ok && answer.reason === 'stale' && !again.has(key) && !owed.has(key)) {
      again.add(key)
      owed.set(key, at)
      owedAt = Date.now()
    }
    if (stopped() || (!answer.ok && answer.reason === 'visitor')) { owed.clear(); break }
  }
}

/** Work through what is owed, unless that is being done. One that came to
 *  be owed just as the last was finished starts it again. */
function drainSoon(): void {
  if (draining) return
  const work: Promise<void> = drain().catch(() => undefined).then(() => {
    if (draining === work) draining = null
    if (owed.size && !stopped()) drainSoon()
  })
  draining = work
}

export const sceneStill: SceneStill = {
  cover: (at, options = {}) => {
    const key = keyOf(at)
    if (!key) return Promise.resolve(refused('entry'))
    waiting.set(key, (waiting.get(key) ?? 0) + 1)
    let here = true
    /** This post waits no longer: it has its answer, or has gone on. */
    const leave = (): void => {
      if (!here) return
      here = false
      const left = (waiting.get(key) ?? 1) - 1
      if (left > 0) waiting.set(key, left)
      else waiting.delete(key)
    }
    const ask = (): Promise<SceneCover> => {
      pressed.add(key)
      return takingOf(key, at)
    }
    // Joined the background's taking just as it held its picture: asked
    // again while this post still waits, the held picture is named at once.
    const work = ask().then(answer => !answer.ok && answer.reason === 'held' && here ? ask() : answer)
    const within = options.within
    if (typeof within !== 'number' || !Number.isFinite(within)) return work.finally(leave)
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<SceneCover>(done => {
      timer = setTimeout(() => { leave(); done(refused('late')) }, Math.max(0, within))
    })
    return Promise.race([work, late]).finally(() => { clearTimeout(timer); leave() })
  },

  kept: at => {
    const key = keyOf(at)
    if (!key || stopped()) return
    // Kept on the flat page: the stage is not loaded behind it.
    try { if (io.flatUp()) return } catch { return }
    // Owed last: a keep after the picture was owed is a picture of what it says now.
    owed.delete(key)
    owed.set(key, [...at])
    owedAt = Date.now()
    drainSoon()
  },

  settled: async () => {
    while (draining || taking.size) {
      await (draining ?? Promise.allSettled([...taking.values()]))
    }
  },

  using: given => {
    io = given ? { ...HIVE, ...given } : HIVE
    cannot = false
    failures = 0
    owed.clear()
    held.clear()
  },
}
