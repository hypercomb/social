// revolucionstyle.com/decor/scene/narrow/narrow-plan.spec.ts
//
// THE ROOM AT PHONE WIDTH (W2-19). Held to what the plan asks of it: V6 at
// the narrow sizes (the header centred, the cigar immediately left of it and
// level with it, the header and the sheet inside the middle 60%, nothing off
// the surface), and every thing waiting at least a finger's reach across with
// no two near enough for one finger to press both (W1-MS1.5, W1-MS1.18);
// the stamp set out beside the pen at a finger's reach and more (W3-R10).
//
// The shapes are the ones the harness read off the real artifacts at 375 by
// 812 (.tmp/journal-harness/ms1/report.json): the header 118.7 by 34.8, the
// cigar 84.9 by 27.7, the scroll 13 by 13.6, the pen in its tray 114.9 by
// 83.5, a seal square.

import { describe, expect, it } from 'vitest'
import type { DecorRole } from '../../kit/decor.js'
import { reachOrder, reachStep } from '../reach/reach-routes.js'
import { NARROW, isNarrow, planNarrow, type NarrowPlan, type NarrowThing } from './narrow-plan.js'

const thing = (name: string, role: DecorRole | undefined, x: number, y: number): NarrowThing => ({ name, role, shape: { x, y } })
const SEALS = ['humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']
const JOURNAL: NarrowThing[] = [
  thing('header', 'header', 118.7, 34.8),
  thing('cigar', 'beside-header', 84.9, 27.7),
  thing('scroll', 'surface', 13, 13.6),
  thing('pen', 'tool', 114.9, 83.5),
  ...SEALS.map(name => thing(name, 'seal', 2.2, 2.2)),
]
/** A finger's reach in px at a rem of 16. */
const REACH = NARROW.reachRem * 16

interface Box { readonly name: string; readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

function boxesOf(plan: NarrowPlan, things: readonly NarrowThing[]): Box[] {
  return plan.spots.map(({ name, spot }) => {
    const shape = things.find(each => each.name === name)!.shape
    const tall = spot.width * (shape.y / shape.x)
    return { name, left: spot.x - spot.width / 2, top: spot.y - tall / 2, right: spot.x + spot.width / 2, bottom: spot.y + tall / 2 }
  })
}

const named = (boxes: readonly Box[], name: string): Box => boxes.find(box => box.name === name)!
const overlap = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** V6 as the harness reads it (scripts/journal-harness/composition.ts). */
function composed(boxes: readonly Box[], width: number, height: number): void {
  const header = named(boxes, 'header'), cigar = named(boxes, 'cigar'), sheet = named(boxes, 'scroll')
  expect(Math.abs((header.left + header.right) / 2 - width / 2) / width, 'header centred').toBeLessThanOrEqual(0.02)
  const from = width * 0.2, to = width * 0.8
  for (const box of [header, sheet]) {
    expect(box.left, `${box.name} inside the middle 60%`).toBeGreaterThanOrEqual(from)
    expect(box.right, `${box.name} inside the middle 60%`).toBeLessThanOrEqual(to)
  }
  expect((cigar.left + cigar.right) / 2, 'the cigar\'s middle left of the header').toBeLessThan(header.left)
  const gap = (header.left - cigar.right) / width
  expect(gap, 'the cigar close to the header').toBeLessThanOrEqual(0.06)
  expect(gap, 'the cigar not under the header').toBeGreaterThanOrEqual(-0.05)
  expect(cigar.top < header.bottom && header.top < cigar.bottom, 'the cigar level with the header').toBe(true)
  for (const box of boxes) {
    expect(box.left, `${box.name} on the surface`).toBeGreaterThanOrEqual(0)
    expect(box.top, `${box.name} on the surface`).toBeGreaterThanOrEqual(0)
    expect(box.right, `${box.name} on the surface`).toBeLessThanOrEqual(width)
    expect(box.bottom, `${box.name} on the surface`).toBeLessThanOrEqual(height)
  }
}

/** Every waiting thing a finger's reach and more across, none over another. */
function reachable(boxes: readonly Box[], waiting: readonly string[]): void {
  for (const name of waiting) {
    const box = named(boxes, name)
    expect(box, `${name} placed`).toBeDefined()
    expect(Math.min(box.right - box.left, box.bottom - box.top), `${name} a finger across`).toBeGreaterThanOrEqual(REACH)
  }
  for (let a = 0; a < boxes.length; a++) {
    for (let b = a + 1; b < boxes.length; b++) {
      const one = boxes[a]!, other = boxes[b]!
      // The cigar's box may run a little under the header's (V6 allows it).
      if (new Set([one.name, other.name]).has('cigar') && new Set([one.name, other.name]).has('header')) continue
      expect(overlap(one, other), `${one.name} over ${other.name}`).toBe(false)
    }
  }
  // No two middles nearer than a finger: one press is one thing's.
  const middles = waiting.map(name => named(boxes, name)).map(box => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }))
  for (let a = 0; a < middles.length; a++) {
    for (let b = a + 1; b < middles.length; b++) {
      expect(Math.hypot(middles[a]!.x - middles[b]!.x, middles[a]!.y - middles[b]!.y)).toBeGreaterThanOrEqual(REACH)
    }
  }
}

describe('which surfaces are narrow', () => {
  it('a phone held upright, a tablet held upright, a phone on its side, and a narrow window', () => {
    expect(isNarrow(375, 812)).toBe(true)
    expect(isNarrow(768, 1024)).toBe(true)
    expect(isNarrow(812, 375)).toBe(true)
    expect(isNarrow(600, 560)).toBe(true)
  })

  it('never the desk at a desk: wide surfaces keep the room as it is fitted', () => {
    expect(isNarrow(1440, 900)).toBe(false)
    expect(isNarrow(1920, 1080)).toBe(false)
    expect(isNarrow(1024, 768)).toBe(false)
    expect(isNarrow(0, 812)).toBe(false)
  })
})

describe('the room at phone width', () => {
  for (const [width, height] of [[375, 812], [768, 1024], [320, 568], [812, 375], [414, 896]] as const) {
    it(`at ${width} by ${height}: V6 holds and every seal is a finger's own`, () => {
      const plan = planNarrow({ width, height, headerTop: Math.round(height * 0.11), headerWidth: 281, headerHeight: 55 }, JOURNAL)!
      expect(plan.spots.map(each => each.name).sort()).toEqual(JOURNAL.map(each => each.name).sort())
      const boxes = boxesOf(plan, JOURNAL)
      composed(boxes, width, height)
      reachable(boxes, SEALS)
    })
  }

  it('lays the header at the frame\'s header line, the sheet under it and the pen under the sheet', () => {
    const plan = planNarrow({ width: 375, height: 812, headerTop: 89, headerWidth: 281, headerHeight: 55 }, JOURNAL)!
    const boxes = boxesOf(plan, JOURNAL)
    expect(named(boxes, 'header').top).toBeCloseTo(89, 6)
    expect(named(boxes, 'scroll').top).toBeGreaterThan(named(boxes, 'header').bottom)
    expect(named(boxes, 'pen').top).toBeGreaterThan(named(boxes, 'scroll').bottom)
    // The frame's own words are centred over the header.
    expect(plan.headerLeft).toBeCloseTo((375 - 281) / 2, 6)
    expect(plan.spots.slice(0, 4).map(each => each.name)).toEqual(['header', 'cigar', 'scroll', 'pen'])
  })

  it('runs down the phone: the room fills most of an upright phone\'s height', () => {
    const plan = planNarrow({ width: 375, height: 812, headerTop: 89 }, JOURNAL)!
    const boxes = boxesOf(plan, JOURNAL)
    const top = Math.min(...boxes.map(box => box.top)), foot = Math.max(...boxes.map(box => box.bottom))
    // The fitted desk filled 46% (W1-MS1.18).
    expect((foot - top) / 812).toBeGreaterThan(0.6)
  })

  it('lays the seals together under the sheet and its pen, two rows of four, lined up, the margins empty', () => {
    const plan = planNarrow({ width: 375, height: 812, headerTop: 89, headerWidth: 281, headerHeight: 55 }, JOURNAL)!
    const boxes = boxesOf(plan, JOURNAL)
    const sheet = named(boxes, 'scroll'), pen = named(boxes, 'pen')
    const seals = SEALS.map(name => named(boxes, name))
    // The sheet leads: the pen right under it, the seals under the pen (W3-12 owed 4).
    expect(pen.top).toBeGreaterThan(sheet.bottom)
    for (const seal of seals) {
      expect(seal.top, `${seal.name} under the sheet`).toBeGreaterThan(sheet.bottom)
      expect(seal.top, `${seal.name} under the pen`).toBeGreaterThan(pen.bottom)
    }
    // Two rows of four, in the order they came, each row on one line and
    // each column on one line: no stagger.
    const rows = [seals.slice(0, 4), seals.slice(4)]
    for (const row of rows) for (const seal of row) expect(seal.top).toBeCloseTo(row[0]!.top, 6)
    for (let column = 0; column < 4; column++) expect(rows[1]![column]!.left).toBeCloseTo(rows[0]![column]!.left, 6)
    expect(rows[1]![0]!.top).toBeGreaterThan(rows[0]![0]!.bottom)
    // A set in one place, centred under the sheet: nothing in the margins.
    const left = Math.min(...seals.map(seal => seal.left)), right = Math.max(...seals.map(seal => seal.right))
    expect(Math.abs((left + right) / 2 - 375 / 2)).toBeLessThan(0.5)
    expect(right - left).toBeLessThan((sheet.right - sheet.left) * 1.1)
    reachable(boxes, SEALS)
  })

  it('lays the pen beside the rows on a tablet held upright, as it lies beside the box on the desk, keeping the sheet its size', () => {
    const plan = planNarrow({ width: 768, height: 1024, headerTop: 113, headerWidth: 281, headerHeight: 55 }, JOURNAL)!
    const boxes = boxesOf(plan, JOURNAL)
    const sheet = named(boxes, 'scroll'), pen = named(boxes, 'pen')
    const seals = SEALS.map(name => named(boxes, name))
    expect(sheet.right - sheet.left).toBeCloseTo(768 * NARROW.central, 6)
    for (const seal of seals) {
      expect(seal.top).toBeGreaterThan(sheet.bottom)
      expect(seal.right, `${seal.name} left of the pen`).toBeLessThan(pen.left)
    }
    expect(pen.top).toBeGreaterThan(sheet.bottom)
    expect(new Set(seals.map(seal => seal.top.toFixed(3))).size).toBe(2)
    reachable(boxes, SEALS)
  })

  it('lays whatever else waits after the seals in the same rows, seals first', () => {
    const things = [...JOURNAL, thing('ashtray', 'prop', 6, 6), thing('stamp', 'press', 5, 5)]
    const plan = planNarrow({ width: 375, height: 812, headerTop: 89 }, things)!
    const boxes = boxesOf(plan, things)
    const sheet = named(boxes, 'scroll')
    const waiting = [...SEALS, 'ashtray', 'stamp'].map(name => named(boxes, name))
    for (const box of waiting) {
      expect(box.top, `${box.name} under the sheet`).toBeGreaterThan(sheet.bottom)
      expect(box.left >= sheet.left - 10 && box.right <= sheet.right + 10, `${box.name} under the sheet, not in a margin`).toBe(true)
    }
    // Read in rows: the seals before the others. The stamp lies beside the pen, over the rows (W3-R10, W3-12 owed 4).
    const stamp = named(boxes, 'stamp'), pen = named(boxes, 'pen')
    expect(stamp.top < pen.bottom && pen.top < stamp.bottom, 'the stamp in the pen\'s row').toBe(true)
    const order = [...waiting.filter(box => box.name !== 'stamp')].sort((a, b) => (Math.abs(a.top - b.top) > 1 ? a.top - b.top : a.left - b.left)).map(box => box.name)
    expect(order).toEqual([...SEALS, 'ashtray'])
    reachable(boxes, [...SEALS, 'ashtray', 'stamp'])
  })

  it('stands them down the margins, lined up, only where rows cannot fit: a phone on its side', () => {
    const plan = planNarrow({ width: 812, height: 375, headerTop: 41 }, JOURNAL)!
    const boxes = boxesOf(plan, JOURNAL)
    const sheet = named(boxes, 'scroll')
    const seals = SEALS.map(name => named(boxes, name))
    for (const seal of seals) expect(seal.right <= sheet.left || seal.left >= sheet.right, `${seal.name} in a margin`).toBe(true)
    // A column is one line: no seal a few pixels off it.
    const columns = new Map<string, number>()
    for (const seal of seals) columns.set(((seal.left + seal.right) / 2).toFixed(3), 1)
    expect(columns.size).toBeLessThanOrEqual(4)
  })

  it('reaches the rows by the keys in the order they are seen: along a row, then the next; Down to the seal under it', () => {
    const plan = planNarrow({ width: 375, height: 812, headerTop: 89, headerWidth: 281, headerHeight: 55 }, JOURNAL)!
    const places = plan.spots.map(({ name, spot }) => ({ name, role: JOURNAL.find(each => each.name === name)!.role, x: spot.x, y: spot.y }))
    const ordered = reachOrder(places)
    expect(ordered.map(place => place.name)).toEqual(['header', 'cigar', 'scroll', 'pen', ...SEALS])
    const at = (name: string): number => ordered.findIndex(place => place.name === name)
    expect(ordered[reachStep(ordered, at('humidor'), 'ArrowDown')]!.name).toBe('vitola')
    expect(ordered[reachStep(ordered, at('vitola'), 'ArrowUp')]!.name).toBe('humidor')
    expect(ordered[reachStep(ordered, at('humidor'), 'ArrowRight')]!.name).toBe('flavour')
    expect(ordered[reachStep(ordered, at('wrapper'), 'ArrowDown')]!.name).toBe('pairing')
    // The pen lies over the rows, under the sheet it writes on (W3-12 owed 4).
    expect(ordered[reachStep(ordered, at('humidor'), 'ArrowUp')]!.name).toBe('pen')
    expect(ordered[reachStep(ordered, at('humidor'), 'Home')]!.name).toBe('header')
    expect(ordered[reachStep(ordered, at('humidor'), 'End')]!.name).toBe('pairing')
  })

  it('holds many more than the margins can: the rest lie in rows under the pen, still a finger\'s own each', () => {
    const many = Array.from({ length: 34 }, (_, index) => thing(`seal-${index}`, 'seal', 2.2, 2.2))
    const things = [...JOURNAL.slice(0, 4), ...many]
    const plan = planNarrow({ width: 375, height: 812, headerTop: 89 }, things)!
    const boxes = boxesOf(plan, things)
    expect(boxes).toHaveLength(things.length)
    composed(boxes, 375, 812)
    reachable(boxes, many.map(each => each.name))
  })

  it('puts the pen in a margin when there is no height for it under the sheet', () => {
    const plan = planNarrow({ width: 812, height: 375, headerTop: 41 }, JOURNAL)!
    const boxes = boxesOf(plan, JOURNAL)
    const pen = named(boxes, 'pen'), sheet = named(boxes, 'scroll')
    expect(pen.left >= sheet.right || pen.right <= sheet.left).toBe(true)
    reachable(boxes, [...SEALS, 'pen'])
  })

  it('sets the stamp out beside the pen, its narrow side a finger\'s reach and more, with no pad laid over its card (W3-R10)', () => {
    // The live roster at a phone's width (Milestone 2): the stamp's own shape
    // at its place (6.6 by 11.4 cm), the holders, and the props.
    const props = ['ashtray', 'brand', 'cut', 'light', 'moment', 'ratings', 'timepiece', 'box', 'tray', 'drawer'].map(name => thing(name, 'prop', 6, 6))
    const things = [...JOURNAL, ...props, thing('sheaf', 'stack', 8, 10), thing('photo', 'frame', 6, 7), thing('stamp', 'press', 6.6, 11.4)]
    for (const surface of [{ width: 375, height: 812, headerTop: 89 }, { width: 768, height: 1024, headerTop: 120 }]) {
      const plan = planNarrow(surface, things)!
      const boxes = boxesOf(plan, things)
      const stamp = named(boxes, 'stamp'), pen = named(boxes, 'pen'), sheet = named(boxes, 'scroll')
      expect(Math.min(stamp.right - stamp.left, stamp.bottom - stamp.top), `${surface.width} the stamp a finger across`).toBeGreaterThanOrEqual(REACH)
      expect(stamp.left, `${surface.width} the stamp right of the pen`).toBeGreaterThanOrEqual(pen.right)
      expect(stamp.top < pen.bottom && pen.top < stamp.bottom, `${surface.width} the stamp in the pen\'s row`).toBe(true)
      expect(stamp.top, `${surface.width} the stamp under the sheet`).toBeGreaterThan(sheet.bottom)
      composed(boxes, surface.width, surface.height)
      for (const box of boxes) if (box.name !== 'stamp') expect(overlap(box, stamp), `${surface.width} ${box.name} over the stamp`).toBe(false)
    }
  })

  it('lays the whole live roster at 375 by 812 with the sheet leading: the pen and the stamp under it, the rest in rows under them, none in a margin, none over another (W3-12 owed 4)', () => {
    // The room as the harness reads it at a phone's width on 2026-12-20: five seals, the
    // wheel, the glass and the humidor standing for their words, the holders and the props.
    const seals = ['strength', 'wrapper', 'vitola', 'burn', 'draw'].map(name => thing(name, 'seal', 2.2, 2.2))
    const props = ['humidor', 'flavour', 'pairing', 'ashtray', 'brand', 'cut', 'light', 'moment', 'ratings', 'timepiece', 'setting', 'card', 'box', 'tray', 'drawer']
      .map(name => thing(name, 'prop', 6, 6))
    const things = [...JOURNAL.slice(0, 4), ...seals, ...props, thing('sheaf', 'stack', 8, 10), thing('photo', 'frame', 6, 7), thing('stamp', 'press', 6.6, 11.4)]
    const plan = planNarrow({ width: 375, height: 812, headerTop: 89, headerWidth: 281, headerHeight: 55 }, things)!
    const boxes = boxesOf(plan, things)
    expect(boxes).toHaveLength(things.length)
    composed(boxes, 375, 812)
    const sheet = named(boxes, 'scroll'), pen = named(boxes, 'pen'), stamp = named(boxes, 'stamp')
    expect(pen.top, 'the pen right under the sheet').toBeGreaterThan(sheet.bottom)
    expect(stamp.top < pen.bottom && pen.top < stamp.bottom, 'the stamp in the pen\'s row').toBe(true)
    const rest = boxes.filter(box => !['header', 'cigar', 'scroll', 'pen', 'stamp'].includes(box.name))
    for (const box of rest) {
      expect(box.top, `${box.name} under the pen's row`).toBeGreaterThan(Math.max(pen.bottom, stamp.bottom))
      expect(box.left >= sheet.left - 80 && box.right <= sheet.right + 80, `${box.name} in the rows, not down a margin`).toBe(true)
    }
    for (let a = 0; a < boxes.length; a++) {
      for (let b = a + 1; b < boxes.length; b++) expect(overlap(boxes[a]!, boxes[b]!), `${boxes[a]!.name} over ${boxes[b]!.name}`).toBe(false)
    }
    reachable(boxes, rest.map(box => box.name))
  })

  it('never squeezes the pen beside the stamp: it keeps its share of its width, or the stamp waits with the rest (W3-R10 fix round)', () => {
    const stamp = thing('stamp', 'press', 6.6, 11.4)
    // Rows beside the pen at phones of every size, with more and more beside
    // them: at 360 by 640 the pen was left 38 px of its 83 (the old row).
    for (const extra of [0, 2, 10, 14]) {
      const props = Array.from({ length: extra }, (_, index) => thing(`prop-${index}`, 'prop', 6, 6))
      const things = [...JOURNAL, ...props, stamp]
      for (const surface of [{ width: 360, height: 640, headerTop: 70 }, { width: 375, height: 812, headerTop: 89 }, { width: 414, height: 700, headerTop: 77 }, { width: 500, height: 812, headerTop: 89 }, { width: 768, height: 1024, headerTop: 120 }, { width: 812, height: 375, headerTop: 41 }]) {
        const plan = planNarrow(surface, things)!
        const boxes = boxesOf(plan, things)
        const pen = named(boxes, 'pen'), sheet = named(boxes, 'scroll'), pressed = named(boxes, 'stamp')
        expect(pressed, `${surface.width} ${extra} the stamp placed`).toBeDefined()
        const inRow = pressed.top < pen.bottom && pen.top < pressed.bottom && pressed.left >= pen.right
        if (!inRow) continue
        const penAt = (sheet.right - sheet.left) * NARROW.penOfSheet
        expect(pen.right - pen.left, `${surface.width} ${extra} the pen keeps its share`).toBeGreaterThanOrEqual(penAt * NARROW.penKeepsBeside - 0.5)
        for (const box of boxes) if (box.name !== 'stamp') expect(overlap(box, pressed), `${surface.width} ${extra} ${box.name} over the stamp`).toBe(false)
      }
    }
  })

  it('stands the cigar beside the frame\'s own words when no artifact is the header, moving the words over if it must', () => {
    const things = JOURNAL.filter(each => each.role !== 'header')
    const plan = planNarrow({ width: 375, height: 812, headerTop: 89, headerWidth: 324, headerHeight: 44 }, things)!
    const cigar = boxesOf(plan, things).find(box => box.name === 'cigar')!
    expect(cigar.right).toBeLessThanOrEqual(plan.headerLeft)
    expect(cigar.left).toBeGreaterThanOrEqual(0)
    expect(cigar.right - cigar.left).toBeGreaterThanOrEqual(REACH)
    // Level with the words.
    expect(cigar.top).toBeLessThan(89 + 44)
    expect(cigar.bottom).toBeGreaterThan(89)
  })

  it('places by role, never by word: the same roles under other words lie in the same places', () => {
    const renamed = JOURNAL.map((each, index) => ({ ...each, name: `thing-${index}` }))
    const surface = { width: 375, height: 812, headerTop: 89 }
    const a = planNarrow(surface, JOURNAL)!.spots.map(each => each.spot)
    const b = planNarrow(surface, renamed)!.spots.map(each => each.spot)
    expect(b).toEqual(a)
  })

  it('arranges nothing that cannot be arranged', () => {
    expect(planNarrow({ width: 375, height: 812 }, JOURNAL.slice(0, 1))).toBeNull()
    expect(planNarrow({ width: 0, height: 812 }, JOURNAL)).toBeNull()
    // An unmeasured thing is left out of the plan, not laid at a guess.
    const plan = planNarrow({ width: 375, height: 812 }, [...JOURNAL, thing('broken', 'seal', 0, 0)])!
    expect(plan.spots.some(each => each.name === 'broken')).toBe(false)
  })

  it('grows with the reader\'s own type: a larger rem gives a larger reach', () => {
    const plan = planNarrow({ width: 414, height: 896, headerTop: 98, rem: 20 }, JOURNAL)!
    const boxes = boxesOf(plan, JOURNAL)
    for (const name of SEALS) {
      const box = named(boxes, name)
      expect(box.right - box.left).toBeGreaterThanOrEqual(NARROW.reachRem * 20)
    }
  })
})

// NAMED CELLS (2026-12-21, jwize: "make the phone desk pieces bigger and
// labeled"). Given the height of a name's line, what waits lies in cells
// larger than the bare rows drew it, each with room for its name under it.
describe('the room at phone width, with names', () => {
  const ROSTER: NarrowThing[] = [
    ...JOURNAL.slice(0, 4),
    thing('stamp', 'press', 4.8, 8.3),
    ...Array.from({ length: 22 }, (_, index) => thing(`thing${index}`, index < 5 ? 'seal' : 'prop', 2.2, 2.2)),
  ]
  const surface = { width: 375, height: 812, headerTop: 100, headerWidth: 200, headerHeight: 46 }
  const NAME = 16.25

  it('lays the live roster in cells larger than the bare rows, V6 kept and all on the surface', () => {
    const bare = planNarrow(surface, ROSTER)!
    const plan = planNarrow({ ...surface, nameTall: NAME }, ROSTER)!
    expect(bare.cell).toBeUndefined()
    expect(plan.cell).toBeGreaterThanOrEqual(60)
    const wide = (from: NarrowPlan, name: string): number => from.spots.find(spot => spot.name === name)!.spot.width
    expect(wide(plan, 'thing0')).toBeGreaterThan(wide(bare, 'thing0') * 1.25)
    expect(plan.spots.map(spot => spot.name).sort()).toEqual(ROSTER.map(each => each.name).sort())
    composed(boxesOf(plan, ROSTER), surface.width, surface.height)
  })

  it('leaves room for a name under every cell, and under the pen and the stamp beside the sheet', () => {
    const plan = planNarrow({ ...surface, nameTall: NAME }, ROSTER)!
    const boxes = boxesOf(plan, ROSTER), cell = plan.cell!
    const tagged = boxes.filter(box => !['header', 'cigar', 'scroll'].includes(box.name))
    // A name's line: from the lower of the thing's foot and its cell's foot.
    const lines = tagged.map(box => {
      const middle = (box.top + box.bottom) / 2
      const top = Math.max(box.bottom, middle + cell / 2)
      return { name: `${box.name}'s name`, left: box.left, right: box.right, top, bottom: top + NAME }
    })
    for (const line of lines) {
      expect(line.bottom, `${line.name} on the surface`).toBeLessThanOrEqual(surface.height)
      for (const box of boxes) expect(overlap(line, box), `${line.name} under ${box.name}`).toBe(false)
    }
    const sheet = named(boxes, 'scroll'), pen = named(boxes, 'pen'), stamp = named(boxes, 'stamp')
    expect(pen.right).toBeLessThan(sheet.left)
    expect(stamp.left).toBeGreaterThan(sheet.right)
    for (const box of tagged) {
      expect(box.right - box.left, `${box.name} a finger's reach across`).toBeGreaterThanOrEqual(REACH - 0.01)
    }
  })

  it('falls back to the bare rows where cells cannot fit (a phone on its side)', () => {
    const plan = planNarrow({ width: 812, height: 375, headerTop: 30, headerWidth: 200, headerHeight: 46, nameTall: NAME }, ROSTER)!
    expect(plan.cell).toBeUndefined()
  })
})
