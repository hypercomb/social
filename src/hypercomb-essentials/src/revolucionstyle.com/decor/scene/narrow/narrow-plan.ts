// revolucionstyle.com/decor/scene/narrow/narrow-plan.ts
//
// THE ROOM AT PHONE WIDTH (package W2-19 of
// documentation/cigar-journal-master-plan.md). Pure: sizes in, spots out, in
// CSS pixels from the surface's top left. No page, no stage, no library.
//
// WHY. The room (stage/stage-room.ts) fits its camera to the desk by its
// width. On a surface taller than it is wide, or a narrow one, the whole desk
// is drawn small in a band across the middle: at 375 by 812 the composition
// filled 46% of the height, the seals in the box were 20 px across and 21.6
// px apart, so a finger meant for one seal pressed its neighbour (milestone
// MS1, W1-MS1.5 and W1-MS1.18). Nothing can be made larger by fitting the
// same desk again, so at phone width the room is laid out afresh, for a hand
// holding a phone:
//
//   THE HEADER LINE at the top, where the frame stands the header (its top
//   edge), centred, with the cigar lying immediately to its left, level with
//   it, its lit end toward the words, so the smoke still crosses them. The
//   cigar is drawn shorter here, never clipped (V6, D-39).
//
//   THE SHEET under it, as wide as the composition's central share lets it
//   be (V6 keeps the header and the sheet inside the middle 60% of the width
//   at every size; `NARROW.central` stays a little inside that), and the pen
//   in its tray under the sheet when there is height for both, the stamp
//   set out beside the pen in its row (W3-R10), as it is set out on the desk.
//   THE SHEET LEADS (W3-12 owed 4, 2026-12-19): the pen and the stamp lie
//   right under it, the tools at the page they write on, and what waits is
//   laid under them; at 375 by 812 the whole roster used to stand down both
//   margins, with the pen, the stamp and the photo low under them.
//
//   EVERYTHING ELSE that waits (the seals first, then whatever else came)
//   lies together under the sheet, in rows, as the seals lie together in the
//   box under the sheet on the desk: a set of things laid down in one place,
//   never two flanking columns down the margins (those read as a phone's
//   icon rail, not as wax laid in a box; W2-19 review). Two rows of four for
//   the eight seals at a phone's width; the pen over the rows, or beside
//   them, as it lies beside the box on the desk, where the width allows and
///   the height asks; as many rows as the whole roster asks for (the live
//   room waits two dozen things), as long as they fit. Each is drawn at least a finger's reach across
//   (`TOUCH_MIN_REM`, 2.75rem) and a little more, and no two are nearer than
//   that, so a press on one is a press on that one. A thing much taller
//   than it is wide is drawn no narrower than a finger's reach either,
//   where its square alone would draw it narrower (Milestone 2 at 375: the
//   stamp, in a margin, was 28 px wide, and its card's tokens lay under the
//   pad a finger's reach lays over a small thing). The rows line up: a
//   stagger of a few pixels reads as a column that failed to align, and a
//   spot carries no turn to make it read as set down by hand.
//
//   ONLY WHERE THE ROWS CANNOT FIT (a phone on its side, or more things than
//   a few rows hold) does what waits stand down the two margins beside the
//   sheet, half on each side, and what the margins cannot hold in rows under
//   the pen.
//
//   THE HEIGHT is the phone's: what is left after the sheet, the rows and the
//   pen is shared out between the header and the sheet, under the sheet,
//   under the rows, and under the pen, so the room runs down the screen
//   rather than sitting in a band across it, and the pen sits toward the
//   thumb.
//
// Nothing here knows a word: every artifact is placed by the role it states
// (kit/decor.ts `DecorRole`) and by the shape of its extent, in arrival order.
// An artifact the stage cannot measure is left out of the plan and keeps
// whatever the layout gave it. The holders (the box, the tray, the drawer)
// come last, as the layout puts them down (scene/seams/layout.ts): on a
// narrow surface nothing is seated in them, and they wait with the rest.
//
// ROWS ARE LAID BY THE ONE ROW ARITHMETIC (rows.ts), the room's shelf's and
// the page's own.

import type { DecorRole } from '../../kit/decor.js'
import { TOUCH_MIN_REM } from '../../look/journal-look.js'
import { inRun, layRows as rowsOf } from './rows.js'

/** A spot on the surface: a thing's middle and how wide it is drawn, in CSS
 *  pixels (the stage's `DecorSpot`). */
export interface NarrowSpot {
  readonly x: number
  readonly y: number
  readonly width: number
}

/** One thing to place: its word, the role it states, and the shape of its
 *  extent (only the ratio of its sides is read). */
export interface NarrowThing {
  readonly name: string
  readonly role: DecorRole | undefined
  readonly shape: { readonly x: number; readonly y: number }
}

/** The surface, and the header the frame stands on it. */
export interface NarrowSurface {
  readonly width: number
  readonly height: number
  /** Where the frame stands the header's top edge; unmeasured, 11% down. */
  readonly headerTop?: number
  /** How wide the frame's header is drawn; read only when no artifact
   *  stands in the header's role, when the frame's own words are the header. */
  readonly headerWidth?: number
  /** How tall the frame's header is; the same. */
  readonly headerHeight?: number
  /** One rem, in CSS pixels; 16 unless the reader chose otherwise. */
  readonly rem?: number
  /** How tall the line of a name under a thing is drawn, in CSS pixels.
   *  Given, what waits is laid in NAMED CELLS (see `planNarrow`); left out,
   *  nothing is named and the rows are the bare ones. */
  readonly nameTall?: number
}

/** Where everything goes. */
export interface NarrowPlan {
  /** The frame's header's left edge. */
  readonly headerLeft: number
  /** Every thing placed, in the order it is put down: the header, the cigar,
   *  the sheet, the pen, then what waits (the rows under the sheet, or the
   *  margins and the rows under the pen). */
  readonly spots: readonly { readonly name: string; readonly spot: NarrowSpot }[]
  /** Set where what waits lies in named cells: how large a cell is, in CSS
   *  pixels. A thing's name is drawn under its cell, half a cell below the
   *  thing's middle. */
  readonly cell?: number
}

/** The figures the arrangement is made from. Every length is a share of the
 *  surface, or of the sheet, unless it says px or rem. */
export const NARROW = Object.freeze({
  /** A surface this many times taller than it is wide is held upright. */
  upright: 1.1,
  /** A surface narrower than this, in px, is narrow whatever its height. */
  narrowerThan: 620,
  /** A surface shorter than this, in px, is a phone on its side. */
  shorterThan: 500,
  /** The share of the width the header and the sheet may take, about the
   *  middle: a little inside V6's 60%, so a box rounded up stays inside. */
  central: 0.58,
  /** The header beside the sheet: a little narrower than the sheet, as the
   *  desk has it (22 cm over 28). */
  headerOfSheet: 0.86,
  /** The header at its tallest, of the surface's height. */
  headerTallest: 0.16,
  /** The cigar beside the header, of the header's width: shorter than the
   *  desk's (0.55), as a phone asks. */
  cigarOfHeader: 0.5,
  /** Between the cigar's lit end and the header, of the surface's width
   *  (V6 allows up to 6%). */
  cigarGap: 0.012,
  /** The pen in its tray under the sheet, of the sheet's width. */
  penOfSheet: 0.72,
  /** The sheet the pen may cost: below this share of the sheet it could
   *  have alone, the pen waits in a margin instead. */
  penCostsAtMost: 0.25,
  /** The edge kept clear all round: this share of the width, in px between. */
  edge: 0.03,
  edgeLeast: 8,
  edgeMost: 24,
  /** Between the header line, the sheet, the pen and the rows: this share of
   *  the height, in px between. */
  gap: 0.022,
  gapLeast: 10,
  gapMost: 28,
  /** A thing in a margin: this share of the sheet's width, never less than a
   *  finger's reach and this much more, never more than `thingMostRem`. */
  thingOfSheet: 0.22,
  thingOverReachPx: 4,
  thingMostRem: 4,
  /** Between two things in a margin, of a thing's size; never less than the
   *  room a finger's pad needs beside its neighbour. */
  thingGap: 0.22,
  /** How far two things down a margin may be spread, of a thing's size. */
  thingSpreadMost: 2.4,
  /** The rows under the sheet: at least this many to a row (two rows of four
   *  for the eight seals), as wide as the sheet when that holds more, never
   *  more rows than this; past it, the margins. Five, so the live roster at
   *  375 by 812 (two dozen things, six to a row) lies in rows (W3-12 owed 4). */
  trayRowLeast: 4,
  trayRowsMost: 5,
  /** The sheet the rows may cost: tried at most this much smaller before
   *  the margins are taken instead (0.88 a step, two steps). */
  trayShrinkSteps: 2,
  /** The height left over, with the rows: before the sheet, under the
   *  sheet, under the pen's row (when the rows are under it); the rest
   *  after, under the rows. The pen keeps near the sheet it writes on, and
   *  what waits is laid under them toward the thumb (W3-12 owed 4). */
  trayShare: Object.freeze({ before: 0.2, underSheet: 0.2, underPen: 0.3 }),
  /** The height left over, with the margins: before the sheet and between
   *  the sheet and the pen; the rest after the pen. The sheet keeps near the
   *  header it is read under, and the pen goes down toward the thumb, where a
   *  phone is held (W2-19 rounds 1 and 2: 0.3/0.2 left half of it empty under
   *  the pen; 0.36/0.28 parted the sheet from its header). */
  share: Object.freeze({ before: 0.2, between: 0.4 }),
  /** NAMED CELLS (2026-12-21, jwize: "make the phone desk pieces bigger and
   *  labeled"). At least and at most this many to a row; a cell never larger
   *  than `cellMostRem`; between two cells, and between a thing and its
   *  name, in rem; the least of the sheet it could have alone that the sheet
   *  keeps above the cells. */
  cellRowLeast: 4,
  cellRowMost: 5,
  cellMostRem: 5,
  cellApartRem: 0.5,
  cellNameGapRem: 0.125,
  cellSheetLeast: 0.5,
  /** The spare height, with named cells: before the sheet; under it. */
  cellShare: Object.freeze({ before: 0.3, underSheet: 0.4 }),
  /** The finger's reach, in rem: the look's own. */
  reachRem: TOUCH_MIN_REM,
  /** The stamp beside the pen, of the pen's width (never narrower than a
   *  thing in a margin), and the least of its own width the pen keeps beside
   *  it; where it would keep less, the stamp waits in a margin. */
  pressOfPen: 0.3,
  penKeepsBeside: 0.55,
})

/** Whether a surface this size gets the narrow arrangement: held upright,
 *  narrow, or a phone on its side. */
export function isNarrow(width: number, height: number): boolean {
  if (!(width > 0) || !(height > 0)) return false
  return height > width * NARROW.upright || width < NARROW.narrowerThan || height < NARROW.shorterThan
}

const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value))

/** How tall a thing is drawn when it is drawn this wide. */
const tallAt = (thing: NarrowThing, width: number): number => width * (thing.shape.y / thing.shape.x)

/** How wide a thing is drawn to fit a square this large: as large as fits,
 *  no wider and no taller (stage-room.ts `anchorWidth`, in px). */
const fitWidth = (thing: NarrowThing, room: number): number => Math.min(room, room * (thing.shape.x / thing.shape.y))

const measurable = (thing: NarrowThing): boolean =>
  thing.shape.x > 0 && thing.shape.y > 0 && Number.isFinite(thing.shape.x) && Number.isFinite(thing.shape.y)

/** The first thing in a role, taken out of the ones left. */
function takeFirst(left: NarrowThing[], role: DecorRole): NarrowThing | null {
  const at = left.findIndex(thing => thing.role === role)
  return at < 0 ? null : left.splice(at, 1)[0]!
}

/** What one margin holds and how it is laid. */
interface Margin {
  /** How many it can hold. */
  readonly holds: number
  /** How many columns it has room for. */
  readonly columns: number
  /** How many rows a column has room for. */
  readonly rows: number
}

/**
 * The narrow arrangement for these things on this surface, or null when
 * there is nothing to arrange (fewer than two things that can be measured).
 */
export function planNarrow(surface: NarrowSurface, things: readonly NarrowThing[]): NarrowPlan | null {
  const width = surface.width, height = surface.height
  if (!(width > 0) || !(height > 0)) return null
  const left = things.filter(measurable)
  if (left.length < 2) return null

  const rem = surface.rem && surface.rem > 0 ? surface.rem : 16
  const reach = NARROW.reachRem * rem
  const edge = clamp(width * NARROW.edge, NARROW.edgeLeast, NARROW.edgeMost)
  const gap = clamp(height * NARROW.gap, NARROW.gapLeast, NARROW.gapMost)
  const central = width * NARROW.central
  /** How wide a thing is drawn in a square `room` across: as large as fits,
   *  and never so narrow, nor so short, that a side of it is under a
   *  finger's reach, as far as `most` allows it each way. */
  const reachWidth = (thing: NarrowThing, room: number, most = Infinity): number => {
    const ratio = thing.shape.y / thing.shape.x
    let wide = Math.max(fitWidth(thing, room), reach, reach / ratio)
    wide = Math.min(wide, most, most / ratio)
    return Math.max(fitWidth(thing, room), wide)
  }

  const header = takeFirst(left, 'header')
  const cigar = takeFirst(left, 'beside-header')
  const sheet = takeFirst(left, 'surface')
  let pen = takeFirst(left, 'tool')
  // The stamp lies beside the pen when there is a pen (below).
  let press = pen ? takeFirst(left, 'press') : null
  // The seals first, the rest as they came: the seals go to the left margin.
  const waiting = [...left.filter(thing => thing.role === 'seal'), ...left.filter(thing => thing.role !== 'seal')]

  // ── the header line ────────────────────────────────────────────────
  const headerTop = Math.max(edge, Number.isFinite(surface.headerTop) ? surface.headerTop! : height * 0.11)
  const spots: { name: string; spot: NarrowSpot }[] = []
  // The header's box: the artifact standing in its role, or the frame's own
  // words where none does.
  let headerBox: { left: number; width: number; top: number; height: number }
  let headerLeft: number
  const sheetAlone = sheet ? Math.min(central, (height - headerTop - edge) / (sheet.shape.y / sheet.shape.x)) : central
  if (header) {
    let wide = Math.min(central, sheetAlone * NARROW.headerOfSheet)
    const tall = tallAt(header, wide)
    if (tall > height * NARROW.headerTallest) wide *= (height * NARROW.headerTallest) / tall
    const boxLeft = (width - wide) / 2
    headerBox = { left: boxLeft, width: wide, top: headerTop, height: tallAt(header, wide) }
    spots.push({ name: header.name, spot: { x: width / 2, y: headerTop + headerBox.height / 2, width: wide } })
    headerLeft = Math.max(edge, (width - (surface.headerWidth ?? 0)) / 2)
  } else {
    const wide = Math.max(0, surface.headerWidth ?? 0), tall = Math.max(0, surface.headerHeight ?? 0)
    headerLeft = Math.max(edge, (width - wide) / 2)
    headerBox = { left: headerLeft, width: wide, top: headerTop, height: tall }
  }

  // The cigar immediately left of the header, level with it, its right end
  // a little short of the header's left edge.
  let lineFoot = headerBox.top + headerBox.height
  if (cigar) {
    const cigarGap = width * NARROW.cigarGap
    const least = reach
    let room = headerBox.left - cigarGap - edge
    // A frame's header too wide to leave the cigar a finger's room moves
    // over, as the page moves its words (the frame wraps them within its
    // own measure); an artifact header never does, it is held to the middle.
    if (!header && room < least) {
      headerLeft = edge + least + cigarGap
      headerBox = { ...headerBox, left: headerLeft }
      room = headerBox.left - cigarGap - edge
    }
    const wide = Math.max(1, Math.min(room, (header ? headerBox.width : central) * NARROW.cigarOfHeader))
    const tall = tallAt(cigar, wide)
    const middle = headerBox.top + Math.max(headerBox.height, 1) / 2
    // Never above the edge: a header line shorter than the cigar's box
    // lowers it until it is on the surface.
    const y = Math.max(edge + tall / 2, middle)
    spots.push({ name: cigar.name, spot: { x: headerBox.left - cigarGap - wide / 2, y, width: wide } })
    lineFoot = Math.max(lineFoot, y + tall / 2)
  }

  // ── the body: the sheet, the pen, the margins ──────────────────────
  const bodyTop = lineFoot + gap
  const bodyFoot = height - edge
  const body = Math.max(0, bodyFoot - bodyTop)

  // ── named cells ────────────────────────────────────────────────────
  // What waits lies in cells, as few to a row as leaves the sheet its least,
  // each thing as large as its cell and its name under it. The sheet keeps
  // the middle, smaller than alone (a press on it fills the screen with the
  // page), the pen at its left and the stamp at its right, each in a cell's
  // height with its name under it.
  const named = ((): NarrowPlan | null => {
    const nameTall = surface.nameTall ?? 0
    if (!(nameTall > 0) || !sheet || !waiting.length) return null
    const ratio = sheet.shape.y / sheet.shape.x
    const alone = Math.max(0, Math.min(central, body / ratio))
    const across = width - 2 * edge
    const apart = NARROW.cellApartRem * rem
    const under = NARROW.cellNameGapRem * rem + nameTall
    for (let perRow = NARROW.cellRowLeast; perRow <= NARROW.cellRowMost; perRow++) {
      const cell = Math.min(NARROW.cellMostRem * rem, (across - (perRow - 1) * apart) / perRow)
      if (cell < reach) return null
      const laid = rowsOf({ count: waiting.length, thing: cell, pitch: cell + apart, rowPitch: cell + under + apart, across: across + 1e-6, perRowMost: perRow })
      if (!laid) continue
      const rowsTall = laid.tall + under
      // Beside the sheet, the pen at its left and the stamp at its right: as
      // wide as the margin allows, no taller than a cell unless that would
      // draw it narrower than a finger's reach.
      const fit = (sheetAt: number): { wide: number; side: number; tools: { thing: NarrowThing; at: -1 | 1; wide: number; tall: number }[] } | null => {
        const side = (width - sheetAt) / 2 - edge - apart
        const tools: { thing: NarrowThing; at: -1 | 1; wide: number; tall: number }[] = []
        for (const [thing, at] of [[pen, -1], [press, 1]] as const) {
          if (!thing) continue
          if (side < reach) return null
          const shape = thing.shape.y / thing.shape.x
          const wide = Math.min(side, Math.max(reach, cell / shape))
          tools.push({ thing, at, wide, tall: wide * shape })
        }
        return { wide: sheetAt, side, tools }
      }
      let sheetWide = Math.min(central, (body - gap - rowsTall) / ratio)
      let band = fit(sheetWide)
      // A tool taller than the sheet takes its height from the sheet.
      const toolsTall = band ? Math.max(0, ...band.tools.map(tool => tool.tall + under)) : 0
      if (band && toolsTall > sheetWide * ratio) {
        sheetWide = Math.min(sheetWide, Math.max(0, (body - gap - rowsTall - (toolsTall - sheetWide * ratio)) / ratio))
        band = fit(sheetWide)
      }
      if (!band || !(sheetWide >= alone * NARROW.cellSheetLeast)) continue
      const sheetTall = sheetWide * ratio
      const bandTall = Math.max(sheetTall, ...band.tools.map(tool => tool.tall + under))
      const spare = body - bandTall - gap - rowsTall
      if (spare < -0.5) continue
      const placed: { name: string; spot: NarrowSpot }[] = []
      const bandTop = bodyTop + Math.max(0, spare) * NARROW.cellShare.before
      const middle = bandTop + bandTall / 2
      placed.push({ name: sheet.name, spot: { x: width / 2, y: middle, width: sheetWide } })
      for (const tool of band.tools) {
        placed.push({ name: tool.thing.name, spot: { x: width / 2 + tool.at * (sheetWide / 2 + apart + band.side / 2), y: middle - under / 2, width: tool.wide } })
      }
      const list = waiting
      const rowsTop = bandTop + bandTall + gap + Math.max(0, spare) * NARROW.cellShare.underSheet
      list.forEach((each, index) => {
        const at = laid.places[index]!
        placed.push({ name: each.name, spot: { x: width / 2 + at.x, y: rowsTop + laid.tall / 2 + at.down, width: reachWidth(each, cell, cell) } })
      })
      return { headerLeft, spots: [...spots, ...placed], cell }
    }
    return null
  })()
  if (named) return named

  // The sheet alone, as large as the central share and the height allow;
  // with the pen under it when that costs the sheet little.
  const sheetRatio = sheet ? sheet.shape.y / sheet.shape.x : 0
  const penRatio = pen ? pen.shape.y / pen.shape.x : 0
  let sheetWide = sheet ? Math.max(0, Math.min(central, body / sheetRatio)) : 0
  let penWide = 0
  if (pen && sheet) {
    const shared = Math.min(central, (body - gap) / (sheetRatio + NARROW.penOfSheet * penRatio))
    if (shared >= sheetWide * (1 - NARROW.penCostsAtMost)) {
      sheetWide = Math.max(0, shared)
      penWide = sheetWide * NARROW.penOfSheet
    }
  } else if (pen && !sheet) {
    penWide = Math.max(0, Math.min(central * NARROW.penOfSheet, body / penRatio))
  }
  if (pen && !penWide) {
    // No height for it under the sheet: it waits in a margin, after the rest.
    waiting.push(pen)
    pen = null
  }

  // A thing in a margin: a finger's reach and a little more, larger beside a
  // larger sheet, never past the most.
  const thingLeast = reach + NARROW.thingOverReachPx

  // THE STAMP BESIDE THE PEN (W3-R10): where the pen lies under the sheet,
  // the stamp lies at its right in the same row, set out at its own place as
  // it is on the desk, its narrow side a finger's reach and more. In a margin
  // it was drawn 28 px wide at 375 by 812, and the tokens of the card it
  // turns up lay under the pad a finger's reach lays over a thing that small
  // (MS2), so a press on a token was a press of the whole stamp. The pen gives
  // up what width the row lacks, never more than it keeps: a row that would
  // leave the pen less than its share (`penKeepsBeside`) does not hold both,
  // whatever lies beside it or however far the sheet was made smaller, and
  // the stamp waits with the rest (W3-R10 fix round: the pen could be
  // squeezed to a few pixels beside wide rows).
  const pressRatio = press ? press.shape.y / press.shape.x : 0
  const pressAtOf = (penAt: number): number => Math.max(thingLeast, penAt * NARROW.pressOfPen)
  if (press && !(pen && Math.max(sheetWide, penWide) - gap - pressAtOf(penWide) >= penWide * NARROW.penKeepsBeside)) {
    waiting.push(press)
    press = null
  }
  /** The pen's row, at most `room` wide: the pen, and the stamp beside it
   *  (`withPress`, where there is one). Null where the pen would keep less
   *  than its share beside the stamp. */
  type PenRow = { readonly pen: number; readonly press: number; readonly wide: number; readonly tall: number }
  const penRow = (penAt: number, room: number, withPress = true): PenRow | null => {
    if (!press || !withPress) return { pen: penAt, press: 0, wide: penAt, tall: penAt * penRatio }
    const pressAt = pressAtOf(penAt)
    const penFits = Math.min(penAt, room - gap - pressAt)
    if (!(penFits >= penAt * NARROW.penKeepsBeside)) return null
    return { pen: penFits, press: pressAt, wide: penFits + gap + pressAt, tall: Math.max(penFits * penRatio, pressAt * pressRatio) }
  }
  /** Lay the pen's row with its middle at (x, y). */
  const placeRow = (placed: { name: string; spot: NarrowSpot }[], row: PenRow, x: number, y: number): void => {
    if (!pen) return
    if (!press || !row.press) { placed.push({ name: pen.name, spot: { x, y, width: row.pen } }); return }
    const from = x - row.wide / 2
    placed.push({ name: pen.name, spot: { x: from + row.pen / 2, y, width: row.pen } })
    placed.push({ name: press.name, spot: { x: from + row.pen + gap + row.press / 2, y, width: row.press } })
  }
  const sized = (columnWide: number): number => clamp(
    Math.min(Math.max(sheetWide, central) * NARROW.thingOfSheet, NARROW.thingMostRem * rem, columnWide),
    thingLeast, NARROW.thingMostRem * rem,
  )
  // THE MARGINS, where the rows under the sheet cannot fit: lay it out at a
  // sheet this wide; the rows under the pen may cost the
  // sheet some of its height, so it is tried smaller until all of it fits.
  const lay = (sheetAt: number, penAt: number): {
    readonly fits: boolean
    readonly placed: { name: string; spot: NarrowSpot }[]
  } => {
    const centreWide = Math.max(sheetAt, penAt)
    const sideWide = Math.max(0, (width - centreWide) / 2 - edge - gap * 0.6)
    const thing = sized(sideWide)
    const pitch = thing + Math.max(thing * NARROW.thingGap, rem * 0.5)
    const columnsIn = (wide: number): number => inRun(wide, thing, pitch)
    const rowsIn = (tall: number): number => inRun(tall, thing, pitch)
    const sheetTall = sheet ? sheetAt * sheetRatio : 0
    // The stamp beside the pen where the row holds both; else it waits in a
    // margin with the rest, and the pen lies alone.
    const beside = penRow(penAt, centreWide)
    const row = beside ?? penRow(penAt, centreWide, false)!
    const list = beside || !press ? waiting : [...waiting, press]
    const penTall = pen ? row.tall : 0
    const stacked = sheetTall + (pen ? (sheet ? gap : 0) + penTall : 0)
    const margin: Margin = (() => {
      const columns = columnsIn(sideWide), rows = rowsIn(body)
      return { holds: columns * rows, columns, rows }
    })()
    // Half each side, the left taking the odd one; what a side cannot hold
    // goes to the other, then to rows under the pen.
    const count = list.length
    let onLeft = Math.min(margin.holds, Math.ceil(count / 2))
    const onRight = Math.min(margin.holds, count - onLeft)
    onLeft = Math.min(margin.holds, count - onRight)
    const under = list.slice(onLeft + onRight)
    // Under the pen, within the sheet's width: the margins keep theirs.
    const underLaid = rowsOf({ count: under.length, thing, pitch, across: Math.max(thing, centreWide) })
    const underTall = underLaid?.rows ? (stacked ? gap : 0) + underLaid.tall : 0
    const centreTall = stacked + underTall
    const fits = centreTall <= body + 0.5

    // The height left over is shared out: before the sheet, between the
    // sheet and the pen, after.
    const spare = Math.max(0, body - centreTall)
    const twoParts = !!(sheet && pen)
    const before = spare * NARROW.share.before
    const between = twoParts ? spare * NARROW.share.between : 0
    const placed: { name: string; spot: NarrowSpot }[] = []
    let y = bodyTop + before
    const stackTop = y
    if (sheet) {
      placed.push({ name: sheet.name, spot: { x: width / 2, y: y + sheetTall / 2, width: sheetAt } })
      y += sheetTall
    }
    if (pen) {
      if (sheet) y += gap + between
      placeRow(placed, row, width / 2, y + penTall / 2)
      y += penTall
    }
    const stackFoot = y

    // Down a margin: from the sheet's top to the pen's foot where that is
    // room enough, spread no further apart than the most, centred on it.
    const margins = (list: readonly NarrowThing[], side: -1 | 1): void => {
      if (!list.length) return
      const columns = Math.max(1, Math.min(margin.columns, Math.ceil(list.length / Math.max(1, margin.rows))))
      const rows = Math.ceil(list.length / columns)
      const reachTall = Math.max(stackFoot - stackTop, 0)
      const step = rows > 1
        ? clamp((Math.max(reachTall, (rows - 1) * pitch + thing) - thing) / (rows - 1), pitch, thing * NARROW.thingSpreadMost)
        : 0
      const tall = (rows - 1) * step
      const middle = stacked ? (stackTop + stackFoot) / 2 : bodyTop + body / 2
      const first = clamp(middle - tall / 2, bodyTop + thing / 2, bodyFoot - thing / 2 - tall)
      // The columns sit close to the sheet, a little in from the margin's
      // middle when the margin is wider than they need.
      const groupWide = thing + (columns - 1) * pitch
      const inner = (width - centreWide) / 2 - gap * 0.6
      const ease = Math.min(Math.max(0, (sideWide - groupWide) / 2), thing * 0.75)
      list.forEach((each, index) => {
        const column = Math.floor(index / rows), row = index % rows
        // From the sheet outward: the first column is the nearest.
        const fromSheet = inner - ease - thing / 2 - column * pitch
        const x = side < 0 ? fromSheet : width - fromSheet
        placed.push({ name: each.name, spot: { x, y: first + row * step, width: reachWidth(each, thing, Math.min(pitch, step || pitch)) } })
      })
    }
    margins(list.slice(0, onLeft), -1)
    margins(list.slice(onLeft, onLeft + onRight), 1)

    // Rows under the pen, centred, each row as full as the width allows.
    if (under.length && underLaid) {
      const rowsTop = stackFoot + (stacked ? gap : 0)
      under.forEach((each, index) => {
        const at = underLaid.places[index]!
        placed.push({ name: each.name, spot: { x: width / 2 + at.x, y: rowsTop + underLaid.tall / 2 + at.down, width: reachWidth(each, thing, pitch) } })
      })
    }
    return { fits, placed }
  }

  // Lay what waits in rows under the sheet, at a sheet this wide: the pen
  // between the sheet and the rows, or (`penBeside`) beside them, as it lies beside the box
  // on the desk. Fits only when the rows are few and everything is on the
  // surface.
  const layRows = (sheetAt: number, penAt: number, penBeside: boolean): {
    readonly fits: boolean
    readonly placed: { name: string; spot: NarrowSpot }[]
  } => {
    const none = { fits: false, placed: [] }
    const count = waiting.length
    const thing = sized(Infinity)
    const pitch = thing + Math.max(thing * NARROW.thingGap, rem * 0.5)
    const across = width - 2 * edge
    const rowLeast = thing + (NARROW.trayRowLeast - 1) * pitch
    const rowsWide = Math.min(across, Math.max(sheetAt, rowLeast))
    // As even as the rows can be: eight in two rows is four and four. A
    // roster too long for rows the sheet's width takes the surface's width
    // before it takes the margins (W3-12 owed 4).
    let laid = rowsOf({ count, thing, pitch, across: rowsWide })
    if (laid && laid.rows > NARROW.trayRowsMost && rowsWide < across) laid = rowsOf({ count, thing, pitch, across })
    if (!laid) return none
    const rows = laid.rows
    if (rows > NARROW.trayRowsMost) return none
    const groupWide = laid.wide
    const rowsTall = laid.tall
    const sheetTall = sheet ? sheetAt * sheetRatio : 0
    const row = penRow(penAt, penBeside ? Math.max(0, across - groupWide - gap) : Math.max(sheetAt, penAt))
    // A row that leaves the pen less than its share beside the stamp is
    // refused here, and tried again smaller or in the margins.
    if (!row) return none
    const penTall = pen ? row.tall : 0
    if (penBeside && (!pen || !rows || groupWide + gap + row.wide > across)) return none
    const band = penBeside ? Math.max(rowsTall, penTall) : rowsTall
    // The parts down the screen, in order, each with the share of the
    // spare height laid under it.
    const parts: { tall: number; under: number; lay: (top: number) => void }[] = []
    const placed: { name: string; spot: NarrowSpot }[] = []
    const rowsAt: { name: string; spot: NarrowSpot }[] = []
    const layRowsFrom = (left: number, top: number): void => {
      waiting.forEach((each, index) => {
        // A shorter last row is centred under the full ones.
        const at = laid.places[index]!
        rowsAt.push({ name: each.name, spot: { x: left + groupWide / 2 + at.x, y: top + rowsTall / 2 + at.down, width: reachWidth(each, thing, pitch) } })
      })
    }
    if (sheet) parts.push({
      tall: sheetTall, under: NARROW.trayShare.underSheet,
      lay: top => placed.push({ name: sheet.name, spot: { x: width / 2, y: top + sheetTall / 2, width: sheetAt } }),
    })
    if (rows && penBeside) parts.push({
      tall: band, under: 0,
      lay: top => {
        const left = (width - (groupWide + gap + row.wide)) / 2
        placeRow(placed, row, left + groupWide + gap + row.wide / 2, top + band / 2)
        layRowsFrom(left, top + (band - rowsTall) / 2)
      },
    })
    // The sheet leads: the pen's row right under it, what waits under that (W3-12 owed 4).
    if (pen && !penBeside) parts.push({
      tall: penTall, under: rows ? NARROW.trayShare.underPen : 0,
      lay: top => placeRow(placed, row, width / 2, top + penTall / 2),
    })
    if (rows && !penBeside) parts.push({ tall: rowsTall, under: 0, lay: top => layRowsFrom((width - groupWide) / 2, top) })
    const centreTall = parts.reduce((sum, part) => sum + part.tall, 0) + gap * Math.max(0, parts.length - 1)
    if (centreTall > body + 0.5) return none
    const spare = body - centreTall
    let y = bodyTop + spare * NARROW.trayShare.before
    parts.forEach((part, index) => {
      part.lay(y)
      y += part.tall
      if (index < parts.length - 1) y += gap + spare * part.under
    })
    // The sheet and the pen first, then the rows, as the plan lists them.
    return { fits: true, placed: [...placed, ...rowsAt] }
  }

  // The rows under the sheet, at the sheet's own size, the pen under them,
  // then beside them; then at a sheet a step smaller; past that, the margins.
  for (let step = 0; step <= NARROW.trayShrinkSteps; step++) {
    const scale = 0.88 ** step
    for (const penBeside of [false, true]) {
      const rows = layRows(sheetWide * scale, penWide * scale, penBeside)
      if (rows.fits) return { headerLeft, spots: [...spots, ...rows.placed] }
    }
  }

  let tried = lay(sheetWide, penWide)
  for (let shrink = 0; !tried.fits && shrink < 8 && (sheetWide > 0 || penWide > 0); shrink++) {
    sheetWide *= 0.88
    penWide *= 0.88
    tried = lay(sheetWide, penWide)
  }
  return { headerLeft, spots: [...spots, ...tried.placed] }
}
