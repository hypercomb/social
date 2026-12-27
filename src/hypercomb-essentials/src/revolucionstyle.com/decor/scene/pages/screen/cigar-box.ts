// revolucionstyle.com/decor/scene/pages/screen/cigar-box.ts
//
// THE VIEWPORT THE CIGAR IS SEEN THROUGH, AND THE CIGAR'S BOX IN IT
// (journal-screen.md, the ruling of 2026-12-24, points 38 to 46; section 3
// for surfaces with two columns and more). It is the one thing on the journal
// screen that is computed: everything else flows round it.
//
//   ONE VIEWPORT. With nothing highlighted the whole cigar lies in it, foot
//   leading, in the vitola's true proportion. When a told thing is
//   highlighted, what stands there closes in on that thing's place INSIDE
//   THE SAME BOX, like a magnifier. The box does not move for it.
//
//   ON A SURFACE WITH ONE COLUMN it lies across the top: at most 11rem high
//   and at most 24 percent of the height (34 percent on a phone on its
//   side). The cigar never stands beside the text.
//
//   UNDER IT, A STRIP FOR THE KEY: a hairline outline of the whole cigar, at
//   most 1rem high, with one tick at the place shown. The strip is not part
//   of the box, so nothing is ever drawn over what the cigar is seen through.
//   Its two halves are the steps' presses, and they are the strip and no
//   more: under a finger the strip is what a press needs (44 pixels), and
//   nothing of a press hangs over the page.
//
//   THE HEAD STAYS AT ITS MARGIN. A shorter cigar leaves room at the foot,
//   and the smoke uses it (section 3).
//
//   A TOLD THING WITH PICTURES (a flavour) keeps the whole cigar and lays
//   its pictures off the foot where the cigar leaves room there, over it
//   where it does not: in the air the box keeps above it, and only where
//   that is too low for a picture does the cigar step back. It is never
//   covered.
//
//   OPENED TO THE WHOLE SURFACE the cigar is as large as the room allows:
//   across where the room is wide, foot up where it is tall. What is told
//   beneath it gives way first: it keeps the room the cigar needs to cover
//   its share of the surface (`openedLeast`), and scrolls in what is left.
//
// Thickness and length always keep the true ratio of the ring and the
// length; what has burned away and fallen is taken off at the foot, so a box
// is what is LEFT of it and `long` still says the whole.
//
// What stands in the box (the live stage, or a flat stand-in) is handed these
// and draws into them; nothing here draws.
//
// Pure.

import RULES from './screen-rules.json'
import { screenLayout, stripOf, type ScreenLayout, type ScreenSurface } from './screen-columns.js'

/** A cigar as it lies: its true length and thickness in one unit, and what part of the length is gone. */
export interface CigarShape {
  readonly long: number
  readonly across: number
  /** What has burned away and fallen, as a part of its length; 0 to under 1. */
  readonly gone?: number
}

/** A cigar by the trade's measures: inches long, and a ring in 64ths of an inch. */
export const cigarOf = (inches: number, ring: number, gone = 0): CigarShape => ({ long: inches, across: ring / 64, gone })

/** How many times as long as thick it is, whole. */
export const cigarRatio = (cigar: CigarShape): number => cigar.long / cigar.across

const left = (cigar: CigarShape): number => 1 - Math.min(0.95, Math.max(0, cigar.gone ?? 0))

/** A part of the surface, in CSS pixels. */
export interface ScreenBox { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

/** Where the whole cigar is drawn, and how it lies there. */
export interface CigarPlace {
  /** What is left of it lies in this box, and fills it. */
  readonly box: ScreenBox
  readonly lies: 'across' | 'up'
  /** The end of the box its foot is at. */
  readonly foot: 'left' | 'right' | 'top'
  /** Its thickness, in pixels. */
  readonly across: number
  /** Its whole length at that thickness, burned or not, in pixels. */
  readonly long: number
}

export interface CigarFit {
  readonly lies: 'across' | 'up'
  readonly rtl?: boolean
  /** The most it may be thick, in pixels. */
  readonly most?: number
  /** Nothing of it is taken off: the room is for all of it (thirds beside their parts of its length). */
  readonly whole?: boolean
  /** Where in the room's spare thickness it lies: 0 at its head (top), 0.5 in the middle, 1 at its foot. */
  readonly at?: number
  /** In the middle of the room's length too; without it the head is at the room's far end. */
  readonly middle?: boolean
  /** The foot is at the room's near end, where reading starts; without it the head is at the far end. */
  readonly lead?: boolean
}

/** The cigar in a room: as thick as it may be, no longer than the room, its head at the room's far end (its foot at the near end where `lead` is asked). */
export function fitCigar(room: ScreenBox, cigar: CigarShape, how: CigarFit): CigarPlace {
  const up = how.lies === 'up'
  const along = up ? room.height : room.width, thick = up ? room.width : room.height
  const ratio = cigarRatio(cigar), part = how.whole ? 1 : left(cigar)
  const across = Math.max(0, Math.min(how.most ?? Infinity, thick, along / (ratio * part)))
  const shown = across * ratio * part
  const at = how.at ?? 0.5
  const spare = along - shown
  const box: ScreenBox = up
    ? { x: room.x + (room.width - across) * 0.5, y: room.y + (how.middle ? spare / 2 : how.lead ? 0 : spare), width: across, height: shown }
    : { x: room.x + (how.middle ? spare / 2 : !how.rtl === !how.lead ? spare : 0), y: room.y + (room.height - across) * at, width: shown, height: across }
  return { box, lies: how.lies, foot: up ? 'top' : how.rtl ? 'right' : 'left', across, long: across * ratio }
}

// ── across the top of a surface with one column ─────────────────────────

/** The viewport: all of it, the box the cigar is seen through, and the strip under that for the key. */
export interface ViewportBoxes {
  readonly view: ScreenBox
  readonly box: ScreenBox
  readonly strip: ScreenBox
}

/** How high the viewport across the top is, in pixels: at most 11rem, and at most its share of the height. */
export function topViewportHeight(surface: ScreenSurface, layout: ScreenLayout = screenLayout(surface)): number {
  const share = layout.low ? RULES.viewport.low : RULES.viewport.share
  return Math.min(RULES.viewport.most * surface.rem, share * surface.height)
}

/** The viewport across the top of a surface with one column. */
export function topViewport(surface: ScreenSurface, layout: ScreenLayout = screenLayout(surface)): ViewportBoxes {
  const height = topViewportHeight(surface, layout)
  // The strip is the key's and the steps': under a finger what a press needs, and never more of the viewport than its share.
  const strip = Math.min(stripOf(surface), height * RULES.viewport.stripShare)
  return viewportOf({ x: 0, y: 0, width: surface.width, height }, strip)
}

/** A viewport cut into its box and its strip. */
export function viewportOf(view: ScreenBox, strip: number): ViewportBoxes {
  return {
    view,
    box: { x: view.x, y: view.y, width: view.width, height: Math.max(0, view.height - strip) },
    strip: { x: view.x, y: view.y + view.height - strip, width: view.width, height: strip },
  }
}

export interface WholeHow {
  readonly rem: number
  readonly rtl?: boolean
  /** The margin the cigar keeps from the sides of the box, in pixels. */
  readonly margin: number
  /** How many pictures are laid by it; none, 0. */
  readonly pictures?: number
  /** Nothing of its length is taken off. */
  readonly whole?: boolean
  /** The most it may be thick, in pixels. */
  readonly most?: number
}

/** The whole cigar in a viewport's box, and where its pictures lie. */
export interface WholeIn { readonly place: CigarPlace; readonly beside: ScreenBox | null }

/**
 * The whole cigar in a viewport's box: low in it, so the smoke has the room
 * above, its head at the far margin (a cigar shorter than the room leaves its
 * spare at the foot, where the smoke rises). With pictures it keeps its size
 * where it leaves room for them off its foot, or in the air above it; only
 * where that air is too low for a picture does it step back under them.
 */
export function wholeIn(box: ScreenBox, cigar: CigarShape, how: WholeHow): WholeIn {
  const { rem, rtl } = how
  const air = RULES.viewport.air * rem, gap = RULES.viewport.gap * rem
  const room: ScreenBox = { x: box.x + how.margin, y: box.y + air, width: Math.max(0, box.width - 2 * how.margin), height: Math.max(0, box.height - 2 * air) }
  const fit = (within: ScreenBox, most?: number): CigarPlace =>
    fitCigar(within, cigar, { lies: 'across', rtl: !!rtl, whole: !!how.whole, at: 1, ...(most === undefined ? {} : { most }) })
  const rest = fit(room, how.most)
  const count = how.pictures ?? 0
  if (!count) return { place: rest, beside: null }
  // Off the foot, in the room a shorter cigar leaves there, where that is at least 3rem a picture.
  const spare = room.width - rest.box.width - gap
  if (spare >= count * RULES.viewport.picturesLeast * rem) {
    const beside: ScreenBox = { x: rtl ? rest.box.x + rest.box.width + gap : room.x, y: room.y, width: spare, height: room.height }
    return { place: rest, beside }
  }
  // Over it: the pictures have the air it leaves above, up to 4.5rem; where that is under 2rem they have 2rem (half the room at most), and the cigar the rest.
  const high = Math.min(RULES.viewport.pictures * rem, Math.max(room.height - gap - rest.across, Math.min(RULES.viewport.picturesLow * rem, room.height / 2)))
  const under: ScreenBox = { x: room.x, y: room.y + high + gap, width: room.width, height: Math.max(0, room.height - high - gap) }
  return { place: fit(under, Math.min(how.most ?? Infinity, rest.across)), beside: { x: room.x, y: room.y, width: room.width, height: high } }
}

// ── across the head of a surface with two columns or three ──────────────

export interface RestHow {
  /** Three answers or fewer and hardly a word: it may be thicker. */
  readonly bare?: boolean
  /** Told in thirds side by side: all of its length is shown. */
  readonly thirds?: boolean
}

/** The most and the least it may be thick across the head, in pixels. */
export function restThick(surface: ScreenSurface, cigar: CigarShape, how: RestHow = {}, layout: ScreenLayout = screenLayout(surface)): { readonly most: number; readonly least: number } {
  const part = how.thirds ? 1 : left(cigar)
  const fits = layout.room / (cigarRatio(cigar) * part)
  const most = Math.min((how.bare ? RULES.wide.bare : how.thirds ? RULES.wide.thirds : RULES.wide.most) * surface.height, fits)
  // Over thirds side by side it gives way further before they are taken apart: they are the larger part of what is told there.
  return { most, least: Math.min(most, (how.thirds ? RULES.wide.thirdsLeast : RULES.wide.least) * surface.height) }
}

/** The cigar across the head: in the row the flow keeps for it (`row`, measured), margin to margin, its head at the trailing margin. */
export function headPlace(row: ScreenBox, cigar: CigarShape, how: RestHow & { readonly rtl?: boolean; readonly most?: number } = {}): CigarPlace {
  return fitCigar(row, cigar, { lies: 'across', rtl: !!how.rtl, whole: !!how.thirds, at: 1, ...(how.most === undefined ? {} : { most: how.most }) })
}

// ── opened to the whole surface ─────────────────────────────────────────

/**
 * The whole cigar in the room an opened viewport has: as large as the room
 * allows, in its middle. Across where that is larger, foot up where a tall
 * room makes it larger that way.
 */
export function openedPlace(box: ScreenBox, cigar: CigarShape, how: { readonly rem: number; readonly rtl?: boolean }): CigarPlace {
  const side = RULES.opened.side * how.rem, top = RULES.opened.top * how.rem
  const room: ScreenBox = { x: box.x + side, y: box.y + top, width: Math.max(0, box.width - 2 * side), height: Math.max(0, box.height - 2 * top) }
  const across = fitCigar(room, cigar, { lies: 'across', rtl: !!how.rtl, middle: true })
  const up = fitCigar(room, cigar, { lies: 'up', most: RULES.opened.upMost * room.width, middle: true })
  return up.across > across.across ? up : across
}

/**
 * The least height an opened viewport's box may have for the whole cigar to
 * cover `share` of the surface, in pixels; null where no height brings it to
 * that (a room too narrow for it lying across, and too low for it standing).
 */
export function openedLeast(surface: ScreenSurface, cigar: CigarShape, share: number = RULES.opened.share): number | null {
  const side = RULES.opened.side * surface.rem, top = RULES.opened.top * surface.rem
  const wide = Math.max(0, surface.width - 2 * side)
  const ratio = cigarRatio(cigar) * left(cigar)
  const area = share * surface.width * surface.height
  // Its thickness for that share; its length follows.
  const across = Math.sqrt(area / ratio)
  const long = across * ratio
  // Lying across, it is as long as the room is wide at most; standing, as thick as half the room.
  const lying = long <= wide ? across + 2 * top : null
  const standing = across <= RULES.opened.upMost * wide ? long + 2 * top : null
  if (lying === null) return standing
  return standing === null ? lying : Math.min(lying, standing)
}

// ── the key ─────────────────────────────────────────────────────────────

/**
 * The key: the whole cigar's outline in its strip, in true proportion, at
 * most 1rem thick, in the strip's middle. With a line said over it (`over`,
 * in pixels off the strip's head) it has what that leaves, and is in the
 * middle of that.
 */
export function keyBox(strip: ScreenBox, cigar: CigarShape, rem: number, over = 0): ScreenBox {
  const ratio = cigarRatio(cigar)
  const room = Math.max(0, strip.height - over)
  const thick = Math.max(0, Math.min(RULES.viewport.key * rem, room, (strip.width * RULES.viewport.keyAcross) / ratio))
  const long = thick * ratio
  // Its tick hangs under it: it keeps the tick's room under itself where there is any to keep.
  const under = Math.max((room - thick) / 2, Math.min(RULES.viewport.tickUnder * rem, room - thick))
  return { x: strip.x + (strip.width - long) / 2, y: strip.y + over + room - thick - under, width: long, height: thick }
}

/** Whether the tick has its room under the key in the strip. Where it has not, it lies on the key's own foot edge. */
export function tickHangs(strip: ScreenBox, key: ScreenBox, rem: number): boolean {
  return strip.y + strip.height - (key.y + key.height) >= RULES.viewport.tickUnder * rem - 1e-6
}

/** Whether a strip holds a line said over the key and the key under it: the line whole, the key no thinner than its least share of itself. */
export function keyUnder(strip: ScreenBox, cigar: CigarShape, rem: number, over: number): boolean {
  return strip.height - over >= RULES.viewport.keyLeast * keyBox(strip, cigar, rem).height - 1e-6
}

/** A place along the cigar: from where to where, as parts of its whole length, 0 at the foot and 1 at the head. */
export interface AlongCigar { readonly from: number; readonly to: number }

/** Where the tick lies on the key for a place along the cigar; the whole of it where there is none. The foot leads: from the right where reading runs that way. */
export function keyTick(key: ScreenBox, where: AlongCigar | null | undefined, rtl = false): { readonly x: number; readonly width: number } {
  const from = Math.max(0, Math.min(1, where ? Math.min(where.from, where.to) : 0))
  const to = Math.max(from, Math.min(1, where ? Math.max(where.from, where.to) : 1))
  const width = (to - from) * key.width
  return { x: rtl ? key.x + (1 - to) * key.width : key.x + from * key.width, width }
}

/** What part of a surface a box covers, 0 to 1. */
export const shareOf = (box: ScreenBox, surface: { readonly width: number; readonly height: number }): number =>
  (box.width * box.height) / (surface.width * surface.height)

/** Whether two boxes share a pixel. */
export const boxesMeet = (a: ScreenBox, b: ScreenBox, slack = 0.5): boolean =>
  a.x < b.x + b.width - slack && b.x < a.x + a.width - slack && a.y < b.y + b.height - slack && b.y < a.y + a.height - slack
