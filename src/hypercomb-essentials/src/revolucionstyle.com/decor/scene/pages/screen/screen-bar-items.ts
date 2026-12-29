// revolucionstyle.com/decor/scene/pages/screen/screen-bar-items.ts
//
// WHAT THE BAR UNDER THE TIMELINE HOLDS, worked out with no page in sight
// (jwize 2026-12-27: "when there are items in range they can be added to an
// icon bar to view the related inputs"; "That way we can scrub and view more
// condensed journals").
//
//   AN ITEM IS ONE THING THE ENTRY KEEPS BESIDE ITS ANSWERS: the words
//   written at a point, a voice note, a video, a picture. The answers
//   themselves are never items: the text column already says them.
//
//   A PICTURE MAY LIE AT A POINT. One kept at a place (or for the whole
//   smoke) from the plus is a clip: a record among the point's clips, whose
//   kind `kindOf` answers once it is read, as it does a voice note's or a
//   video's. A photograph of the entry's flat list (`told.pictures`) is the
//   whole smoke's, and is the same kind. Nothing here tells the two apart.
//
//   AT REST THE BAR HOLDS THE WHOLE SMOKE, in the order smoked: what belongs
//   to no point first, then each point's own. AT A PLACE it holds only what
//   is in range of it: the point the reader is on, anything within the
//   rail's own snap either side, and, inside a third the entry tells,
//   everything in that third.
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
 * of its flat list, and each clip by what its own record says it is (a voice
 * note, a video, a picture: the keys of screen-bar.json `tells.clips`). Whoever
 * feeds the screen (the pages) names a kind by these, never by a word of its
 * own, so a kind renamed in the json is renamed everywhere at once.
 */
export const SCREEN_BAR_TELLS: {
  readonly words: string; readonly pictures: string; readonly clips: Readonly<Record<string, string>>
} = Object.freeze({ words: DATA.tells.words, pictures: DATA.tells.pictures, clips: Object.freeze({ ...DATA.tells.clips }) })

/** A kind by its name; a name the json does not hold answers the json's `unread` kind. */
export function screenBarKind(kind: string): ScreenBarKind {
  return BY.get(kind) ?? BY.get(UNREAD)!
}

/** The bar's numbers (screen-bar.json `sizes`): rem, but `least` and `most`, which are pixels, `noteMost`, which is letters, and `beside`, the share of the strip the rail keeps where the bar lies beside it. */
export const SCREEN_BAR_SIZES: Readonly<typeof DATA.sizes> = Object.freeze({ ...DATA.sizes })
/** The states of a clip (its own `data-state`) in which its item stays in the row though its point left range. */
export const SCREEN_BAR_STAYS: readonly string[] = Object.freeze([...DATA.stays])
/** The states a clip is wider in than its mark alone: come to one of them where it lies, it is brought whole into sight. */
export const SCREEN_BAR_SIGHTS: readonly string[] = Object.freeze([...DATA.sights])
/** The marks that are no kind's: the way back from what covers the viewport, and what makes it larger and smaller again. Svg path data, as a kind's glyph is. */
export const SCREEN_BAR_GLYPHS: Readonly<typeof DATA.glyphs> = Object.freeze({ ...DATA.glyphs })

export interface ScreenBarItem {
  /** Stable while the entry stands: a note's `${point ?? ''}/note`, anything else `${point ?? ''}/${signature}`. */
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
  /** A note's step: its block's key (`third/<id>`), or `words` for the opening words. */
  readonly go?: string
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

/** Everything the entry keeps, in the order the bar shows it at rest. */
export function screenBarItems(from: ScreenBarFrom): readonly ScreenBarItem[] {
  const { points, told } = from
  const out: ScreenBarItem[] = []
  const seen = new Set<string>()
  const clipKind = (signature: string): string => screenBarKind(from.kindOf?.(signature) ?? UNREAD).kind
  const said = (words: readonly string[]): string => words.map(one => one.trim()).find(Boolean) ?? ''

  const group = (point: string | null, at: number | null, words: readonly string[], go: string, clips: readonly string[], pictures: readonly string[]): void => {
    const made: ScreenBarItem[] = []
    const text = said(words)
    const lead = `${point ?? ''}/`
    if (text) made.push({ key: `${lead}${DATA.tells.words}`, kind: screenBarKind(DATA.tells.words).kind, point, at, text: firstWords(text, DATA.sizes.noteMost), go })
    for (const signature of clips) made.push({ key: `${lead}${signature}`, kind: clipKind(signature), point, at, signature })
    for (const signature of pictures) made.push({ key: `${lead}${signature}`, kind: screenBarKind(DATA.tells.pictures).kind, point, at, signature })
    // By rank, then the entry's own order: the sort keeps what ties as it stood.
    made.sort((a, b) => rank(a.kind) - rank(b.kind))
    for (const one of made) {
      if (seen.has(one.key)) continue
      seen.add(one.key)
      out.push(Object.freeze(one))
    }
  }

  // The whole smoke first: what belongs to no point.
  group(null, null, told.words, OPENING, told.clips, told.pictures)

  // Then every block, in the order smoked: by where its point lies; a block that is no point by where it says it lies.
  const smoked = told.thirds
    .map((block, order) => ({ block, order, at: unit(points.find(one => one.id === block.third)?.at ?? block.at ?? (block.slot + 0.5) / 3) }))
    .sort((a, b) => a.at - b.at || a.order - b.order)
  for (const { block, at } of smoked) group(block.third, at, block.words, block.key, block.clips, [])

  return Object.freeze(out)
}

/**
 * What is in range of a place. `t` null (at rest): all of it. At a place,
 * nothing of the whole smoke's, and of a point's own what any of these
 * holds for:
 *
 *   (a) it is the point in view there (screen-timeline.ts `pointInView`);
 *   (b) the place is within `snap` of its stretch, either side (the test the
 *       writer's rule uses, journal/timeline `headingFor`);
 *   (c) the place is inside a third the entry tells, and the point lies in
 *       that third, its two ends with it (`edge`).
 *
 * The order of the answer is the order of `items`.
 */
export function screenBarInRange(
  items: readonly ScreenBarItem[], points: readonly ScreenPoint[], t: number | null, snap: number = TIMELINE_SNAP,
): readonly ScreenBarItem[] {
  if (t === null) return items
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

/** The kinds kept at each point, by rank, each once. Whole-smoke items make no tick. */
export function screenBarTickKinds(items: readonly ScreenBarItem[]): ReadonlyMap<string, readonly string[]> {
  const found = new Map<string, Set<string>>()
  for (const item of items) {
    if (item.point === null) continue
    const kinds = found.get(item.point) ?? new Set<string>()
    kinds.add(screenBarKind(item.kind).kind)
    found.set(item.point, kinds)
  }
  return new Map([...found].map(([point, kinds]) => [point, Object.freeze([...kinds].sort((a, b) => rank(a) - rank(b)))] as const))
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
 * `drawBarKinds`): none is left out.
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
