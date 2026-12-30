// revolucionstyle.com/decor/scene/pages/screen/screen-bar-items.ts
//
// WHAT THE BAR UNDER THE TIMELINE HOLDS, worked out with no page in sight
// (jwize 2026-12-27: "when there are items in range they can be added to an
// icon bar to view the related inputs"; "That way we can scrub and view more
// condensed journals").
//
//   AN ITEM IS ONE THING THE ENTRY KEEPS AT A POINT (the words written
//   there, a voice note, a video, a picture) OR ONE THING A POINT TELLS: each
//   line of its block, a thing with its title and its answers (jwize
//   2026-12-28: "When you scrub the timeline You should put icons underneath
//   for each of the items that was updated if it's something that you can
//   view that way you can kind of keep track in the timeline of what somebody
//   said"). A press on a thing told is a note's press: the text goes to that
//   line and highlights it.
//
//   THE WHOLE SMOKE'S OWN ANSWERS ARE NEVER ITEMS: the text column says
//   them. Only what a point tells is in the bar.
//
//   WHAT A TOLD THING WEARS IS DATA KEYED BY ITS NAME (screen-bar.json
//   `things`: where it stands among the things told at its point, the mark
//   its tick wears, its icon). A thing the json does not name wears its
//   kind's own, and stands after every one the json names. Nothing here
//   decides by which thing a thing is.
//
//   A PICTURE MAY LIE AT A POINT. One kept at a place (or for the whole
//   smoke) from the plus is a clip: a record among the point's clips, whose
//   kind `kindOf` answers once it is read, as it does a voice note's or a
//   video's. A photograph of the entry's flat list (`told.pictures`) is the
//   whole smoke's, and is the same kind. Nothing here tells the two apart.
//
//   AT REST THE BAR HOLDS WHAT THE WHOLE SMOKE KEEPS, in the order smoked:
//   what belongs to no point first, then each point's own notes, voice notes,
//   videos and pictures. WHAT A POINT TELLS IS NO PART OF IT (jwize,
//   2026-12-29: "Only while scrubbing"): an answer is an item only at a
//   place, so the row at rest is as it was before answers were items
//   (`screenBarAtRest`). AT A PLACE it holds only what is in range of it: the point the reader is
//   on, anything within the rail's own snap either side, and, inside a third
//   the entry tells, everything in that third; there each point's run is
//   whole, what it keeps and then what it tells.
//
//   ONE THING TOLD TWICE UNDER A HEADING IS ONE ITEM that says every answer
//   given for it there, in the order written: its press goes to one line of
//   the text (the step is one), and whichever line that is, the item said it.
//
//   A MARK MAY SIT ON THE TICK ITSELF (screen-bar.json `seated`): it is no
//   part of what stands over the tick, so what a tick wears for what is kept
//   is as wide and as high as it ever was, and the mark of what is told is
//   in the same place on every tick.
//
//   A KIND IS DATA (screen-bar.json): its rank, its word, the mark its tick
//   wears, its glyph, and how it opens. Nothing here decides by which kind a
//   thing is; what differs between kinds is read off the kind. Whoever feeds
//   the screen reads the kinds' names from here too (`SCREEN_BAR_TELLS`), and
//   keeps no list of its own.
//
//   A THIRD HOLDS BOTH ITS ENDS. The thirds' stretches are written to four
//   places (journal/timeline/timeline.json: 0.3333, 0.6667), so a point that
//   lies exactly where one third ends and the next begins (20 and 40 minutes
//   of an hour) is a hair off both. Within `edge` of a third's end it is in
//   that third: the one it ends and the one it starts.
//
// Every number is data too (screen-bar.json `sizes`).
//
// Pure. No page, no DOM.

import DATA from './screen-bar.json'
import RULES from './screen-rules.json'
import { TIMELINE_SNAP, pointInView, type ScreenPoint } from './screen-timeline.js'
import { thirdRowKey } from './screen-thirds.js'
import type { ScreenTold } from './screen-told.js'

/** How a kind opens: its words are read in the text column, it plays where it lies, or it opens over the viewport. */
export type ScreenBarOpens = 'words' | 'plays' | 'cover'

export interface ScreenBarKind {
  readonly kind: string
  readonly rank: number
  /** The word it is said by (a key of screen-rules.json `said`). */
  readonly said: string
  /** The shape its tick wears on the rail. */
  readonly mark: string
  readonly opens: ScreenBarOpens
  /** It can be kept at a point. False: it belongs to the whole smoke alone (no kind says so today: every one has a place). */
  readonly placed: boolean
  /** A press on its icon is also a press on its own play. */
  readonly starts: boolean
  /** Its icon is its own picture, small, where whoever shows the bar has one. */
  readonly pictured: boolean
  /** A press on its icon opens it over the whole surface at once, never first in the viewport's small room: there it is looked at, and its own press makes it smaller. */
  readonly whole: boolean
  /** Its icon: svg path data in a 20 by 20 box, stroked. */
  readonly glyph: string
}

/** Every kind, in rank order. Read from screen-bar.json. */
export const SCREEN_BAR_KINDS: readonly ScreenBarKind[] = Object.freeze(
  Object.entries(DATA.kinds as unknown as Readonly<Record<string, Omit<ScreenBarKind, 'kind'>>>)
    .map(([kind, one]) => Object.freeze({ kind, ...one }))
    .sort((a, b) => a.rank - b.rank),
)

const BY: ReadonlyMap<string, ScreenBarKind> = new Map(SCREEN_BAR_KINDS.map(one => [one.kind, one]))
const UNREAD: string = DATA.unread

/**
 * Which kind each thing an entry keeps is told as: its words, the photographs
 * of its flat list, each clip by what its own record says it is (a voice
 * note, a video, a picture: the keys of screen-bar.json `tells.clips`), and
 * each thing a point tells (`rows`: the lines of its block). Whoever
 * feeds the screen (the pages) names a kind by these, never by a word of its
 * own, so a kind renamed in the json is renamed everywhere at once.
 */
export const SCREEN_BAR_TELLS: {
  readonly words: string; readonly pictures: string; readonly clips: Readonly<Record<string, string>>; readonly rows: string
} = Object.freeze({ words: DATA.tells.words, pictures: DATA.tells.pictures, clips: Object.freeze({ ...DATA.tells.clips }), rows: DATA.tells.rows })

/** A kind by its name; a name the json does not hold answers the json's `unread` kind. */
export function screenBarKind(kind: string): ScreenBarKind {
  return BY.get(kind) ?? BY.get(UNREAD)!
}

/** What an item wears: where it stands among the things told at its point, the mark its tick wears, its icon. */
export interface ScreenBarWears { readonly rank: number; readonly mark: string; readonly glyph: string }

const THINGS: ReadonlyMap<string, Partial<ScreenBarWears>> =
  new Map(Object.entries(DATA.things as unknown as Readonly<Record<string, Partial<ScreenBarWears>>>))
/** A thing the json does not name stands after every one it does, in the entry's own order. */
const UNNAMED = Number.MAX_SAFE_INTEGER

/** What an item wears. A thing is looked up by its name (screen-bar.json `things`); what its row leaves out, a thing the json does not name, and anything that is no thing, wear the kind's own. */
export function screenBarWears(item: Pick<ScreenBarItem, 'kind' | 'thing'>): ScreenBarWears {
  const kind = screenBarKind(item.kind)
  const own = item.thing === undefined ? undefined : THINGS.get(item.thing)
  return { rank: item.thing === undefined ? 0 : own?.rank ?? UNNAMED, mark: own?.mark ?? kind.mark, glyph: own?.glyph ?? kind.glyph }
}

/** The bar's numbers (screen-bar.json `sizes`): rem, but `least` and `most`, which are pixels, `noteMost`, which is letters, and `beside`, the share of the strip the rail keeps where the bar lies beside it. */
export const SCREEN_BAR_SIZES: Readonly<typeof DATA.sizes> = Object.freeze({ ...DATA.sizes })
/** The states of a clip (its own `data-state`) in which its item stays in the row though its point left range. */
export const SCREEN_BAR_STAYS: readonly string[] = Object.freeze([...DATA.stays])
/** The states a clip is wider in than its mark alone: come to one of them where it lies, it is brought whole into sight. */
export const SCREEN_BAR_SIGHTS: readonly string[] = Object.freeze([...DATA.sights])
/** The marks that sit on the tick itself, on the rail's line, and never among those that stand over it (screen-bar.json `seated`). */
export const SCREEN_BAR_SEATED: readonly string[] = Object.freeze([...DATA.seated])
/** The marks that are no kind's: the way back from what covers the viewport, and what makes it larger and smaller again. Svg path data, as a kind's glyph is. */
export const SCREEN_BAR_GLYPHS: Readonly<typeof DATA.glyphs> = Object.freeze({ ...DATA.glyphs })

export interface ScreenBarItem {
  /** Stable while the entry stands: a note's `${point ?? ''}/note`, a thing a point tells `${point}/${kind}/${thing}`, anything else `${point ?? ''}/${signature}`. */
  readonly key: string
  /** A key of screen-bar.json `kinds`. */
  readonly kind: string
  /** The timeline point's id (`first`, `halfway`, `min-25`, `pct-40`); null: the whole smoke. */
  readonly point: string | null
  /** The point's place along the cigar, 0..1 (its ScreenPoint.at); null with `point` null. */
  readonly at: number | null
  /** A clip's record signature (a picture kept at a place is a clip), or a flat photograph's signature. Never on a note. */
  readonly signature?: string
  /** A note's first words, ended on a whole word at sizes.noteMost letters. Never on a clip. */
  readonly text?: string
  /** A note's step: its block's key (`third/<id>`), or `words` for the opening words; or the step of one thing a point tells (`thirdRowKey`). */
  readonly go?: string
  /** One thing a point tells: the thing's name, by which the json says what it wears. Never on anything kept. */
  readonly thing?: string
  /** One thing a point tells: its line's own title, as the entry writes it. */
  readonly title?: string
  /** One thing a point tells: its answers, as its lines say them (every line of that thing under the heading, each answer once). */
  readonly answers?: readonly string[]
}

export interface ScreenBarFrom {
  readonly points: readonly ScreenPoint[]
  readonly told: Pick<ScreenTold, 'thirds' | 'words' | 'pictures' | 'clips'>
  /** A clip's kind once its record is read: one of screen-bar.json `tells.clips` (a voice note, a video, a picture). Undefined: not read yet. */
  readonly kindOf?: (signature: string) => string | undefined
}

/** Never told apart by less than this: a place worked out by a sum is still the place it was meant to be. */
const SAME = 1e-9
/** How near a third's end still counts as in it: the last place its stretch is written to (screen-bar.json `edge`). */
const EDGE: number = DATA.edge
const unit = (value: number): number => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0)
const rank = (kind: string): number => screenBarKind(kind).rank
/** The step the entry's opening words are read at (screen-told.ts). */
const OPENING = 'words'

/** A note's first words: all of them where they are few, else as many whole words as fit, and "…". */
function firstWords(text: string, most: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const letters = [...flat]
  if (letters.length <= most) return flat
  const head = letters.slice(0, most).join('')
  const space = head.lastIndexOf(' ')
  // Ended between two words already, or on the last space before; words with no room between them end where the room does.
  const whole = letters[most] === ' ' || space <= 0 ? head : head.slice(0, space)
  return `${whole.replace(/[\s,;:.\u3001\u3002\uff0c\u060c]+$/u, '')}\u2026`
}

/** Everything the entry keeps and everything its points tell, in the order smoked. */
export function screenBarItems(from: ScreenBarFrom): readonly ScreenBarItem[] {
  const { points, told } = from
  const out: ScreenBarItem[] = []
  const seen = new Set<string>()
  const clipKind = (signature: string): string => screenBarKind(from.kindOf?.(signature) ?? UNREAD).kind
  const said = (words: readonly string[]): string => words.map(one => one.trim()).find(Boolean) ?? ''

  const group = (point: string | null, at: number | null, words: readonly string[], go: string, clips: readonly string[], pictures: readonly string[], tells: readonly ScreenBarItem[] = []): void => {
    const made: ScreenBarItem[] = []
    const text = said(words)
    const lead = `${point ?? ''}/`
    if (text) made.push({ key: `${lead}${DATA.tells.words}`, kind: screenBarKind(DATA.tells.words).kind, point, at, text: firstWords(text, DATA.sizes.noteMost), go })
    for (const signature of clips) made.push({ key: `${lead}${signature}`, kind: clipKind(signature), point, at, signature })
    for (const signature of pictures) made.push({ key: `${lead}${signature}`, kind: screenBarKind(DATA.tells.pictures).kind, point, at, signature })
    made.push(...tells)
    // By rank, what a point tells then by where its thing stands (the json's), then the entry's own order: the sort keeps what ties as it stood.
    made.sort((a, b) => rank(a.kind) - rank(b.kind) || screenBarWears(a).rank - screenBarWears(b).rank)
    for (const one of made) {
      if (seen.has(one.key)) continue
      seen.add(one.key)
      out.push(Object.freeze(one))
    }
  }

  // The whole smoke first: what belongs to no point. Its own answers are never items.
  group(null, null, told.words, OPENING, told.clips, told.pictures)

  // Then every block, in the order smoked: by where its point lies; a block that is no point by where it says it lies.
  const smoked = told.thirds
    .map((block, order) => ({ block, order, at: unit(points.find(one => one.id === block.third)?.at ?? block.at ?? (block.slot + 0.5) / 3) }))
    .sort((a, b) => a.at - b.at || a.order - b.order)
  // Each thing a block tells is an item after what the block keeps. One told twice under a heading is one item (as it is one step, and one line of the text is where its press goes): it says every answer given for it there, so it says what that line says whichever of them it is.
  const tells = screenBarKind(DATA.tells.rows).kind
  for (const { block, at } of smoked) {
    const things = new Map<string, { title: string; answers: string[]; go: string }>()
    for (const row of block.rows) {
      const one = things.get(row.name) ?? { title: '', answers: [], go: thirdRowKey(block, row) }
      one.title ||= row.title
      for (const answer of row.answers) if (!one.answers.includes(answer)) one.answers.push(answer)
      things.set(row.name, one)
    }
    group(block.third, at, block.words, block.key, block.clips, [], [...things].map(([thing, one]) => ({
      key: `${block.third}/${tells}/${thing}`, kind: tells, point: block.third, at,
      thing, title: one.title, answers: Object.freeze(one.answers), go: one.go,
    })))
  }

  return Object.freeze(out)
}

/**
 * The row at rest: everything kept, as it stands (the whole smoke's, then
 * each point's, in the order smoked). Nothing a point tells: an answer is an
 * item only at a place (`screenBarInRange`), where the reader scrubbed to
 * it; at rest a smoke told at many points would be a long row of things each
 * much like the next.
 */
export function screenBarAtRest(items: readonly ScreenBarItem[]): readonly ScreenBarItem[] {
  return Object.freeze(items.filter(item => item.thing === undefined))
}

/** What an item says in the row beside its mark. Nothing where the mark is its own (a kind's, or a thing's the json draws); a thing the json draws no mark for wears its kind's, as every other such thing does, and is told apart by its line's own title. */
export function screenBarSaid(item: Pick<ScreenBarItem, 'thing' | 'title'>): string {
  return item.thing !== undefined && THINGS.get(item.thing)?.glyph === undefined ? (item.title ?? '').trim() : ''
}

/**
 * What is in range of a place. `t` null (at rest): everything
 * kept and nothing told (`screenBarAtRest`). At a place,
 * nothing of the whole smoke's, and of a point's own what any of these
 * holds for:
 *
 *   (a) it is the point in view there (screen-timeline.ts `pointInView`);
 *   (b) the place is within `snap` of its stretch, either side (the test the
 *       writer's rule uses, journal/timeline `headingFor`);
 *   (c) the place is inside a third the entry tells, and the point lies in
 *       that third, its two ends with it (`edge`).
 *
 * At a place the order of the answer is the order of `items`.
 */
export function screenBarInRange(
  items: readonly ScreenBarItem[], points: readonly ScreenPoint[], t: number | null, snap: number = TIMELINE_SNAP,
): readonly ScreenBarItem[] {
  if (t === null) return screenBarAtRest(items)
  if (!Number.isFinite(t)) return Object.freeze([])
  const by = new Map<string, ScreenPoint>()
  for (const one of points) if (!by.has(one.id)) by.set(one.id, one)
  const inView = pointInView(points, t)?.id ?? null
  const thirds = points.filter(one => one.third !== null && one.from - EDGE <= t && t <= one.to + EDGE)
  const near = new Map<string, boolean>()
  const inRange = (item: ScreenBarItem): boolean => {
    if (item.point === null || item.at === null) return false
    const known = near.get(item.point)
    if (known !== undefined) return known
    const point = by.get(item.point)
    const from = point?.from ?? item.at, to = point?.to ?? item.at, at = point?.at ?? item.at
    const answer = item.point === inView
      || (t >= from - snap - SAME && t <= to + snap + SAME)
      || thirds.some(third => at >= third.from - EDGE && at <= third.to + EDGE)
    near.set(item.point, answer)
    return answer
  }
  return Object.freeze(items.filter(inRange))
}

/**
 * The marks one drawn tick wears for the points it stands for. What is kept there: each kind's mark once, by rank
 * (a voice note and a clip not read yet are two dots, as ever). What those points TELL: each mark once however many
 * things wear it, after everything kept. Whole-smoke items make no tick.
 */
export function screenBarTickMarks(
  items: readonly ScreenBarItem[], points: readonly string[], wears: (item: ScreenBarItem) => ScreenBarWears = screenBarWears,
): readonly string[] {
  const at = new Set(points), seen = new Set<string>()
  return Object.freeze(items
    .filter(item => item.point !== null && at.has(item.point))
    .map(item => ({ item, kind: screenBarKind(item.kind), worn: wears(item) }))
    .sort((a, b) => a.kind.rank - b.kind.rank || a.worn.rank - b.worn.rank)
    .flatMap(({ item, kind, worn }) => {
      const key = item.thing === undefined ? kind.kind : `${kind.kind}/${worn.mark}`
      if (seen.has(key)) return []
      seen.add(key)
      return [worn.mark]
    }))
}

/** The items in runs of one point each, in order. */
export function screenBarGroups(items: readonly ScreenBarItem[]): readonly { readonly point: string | null; readonly items: readonly ScreenBarItem[] }[] {
  const out: { point: string | null; items: ScreenBarItem[] }[] = []
  for (const item of items) {
    const last = out[out.length - 1]
    if (last && last.point === item.point) last.items.push(item)
    else out.push({ point: item.point, items: [item] })
  }
  return out
}

const remOf = (rem: number): number => (Number.isFinite(rem) && rem > 0 ? rem : 16)

/** How high the bar is, in pixels. Coarse: max(least, min(highCoarse rem, most)). Fine: min(high rem, most). */
export function screenBarHigh(surface: { readonly coarse: boolean; readonly rem: number }): number {
  const rem = remOf(surface.rem)
  const { high, highCoarse, least, most } = DATA.sizes
  return surface.coarse ? Math.max(least, Math.min(highCoarse * rem, most)) : Math.min(high * rem, most)
}

/**
 * How many tick marks stand one over another above a tick in a strip
 * `strip` pixels high, at least 1. The rail's line lies along the middle of
 * the strip and a tick stands half over it; the marks are stacked on the
 * tick's head, each `mark` rem with `markGap` rem under it: a fine pointer's
 * 1.5rem strip has room for one, a 44 pixel strip for two. A tick that
 * wears more than fit sets the rest beside them (screen-bar.ts
 * `drawBarMarks`): none is left out.
 */
export function screenBarFits(strip: number, rem: number): number {
  const one = remOf(rem)
  const { mark, markGap } = DATA.sizes
  const room = (Number.isFinite(strip) ? strip : 0) / 2 - (RULES.timeline.tick / 2 + markGap) * one
  return Math.max(1, Math.floor((room + SAME) / ((mark + markGap) * one)))
}

/** What the plus offers at a place: json `takes` that are also in `offered`, in json order, without the unplaced kinds when `at` is not null (none is unplaced today, so a place is offered what the whole smoke is). */
export function screenBarTakes(offered: readonly string[], at: number | null): readonly string[] {
  return Object.freeze((DATA.takes as readonly string[]).filter(kind => offered.includes(kind) && BY.has(kind) && (at === null || BY.get(kind)!.placed)))
}
