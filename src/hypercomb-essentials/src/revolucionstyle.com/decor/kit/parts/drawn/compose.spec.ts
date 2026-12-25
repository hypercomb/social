// revolucionstyle.com/decor/kit/parts/drawn/compose.spec.ts
//
// THE SAME ASK IS THE SAME PICTURE. A plan laid on its table twice is the
// same numbers to the last one; another seed is another table. (The window
// that lights a table needs a GPU and is proved in a browser; what it is
// given is proved here.)

import { describe, expect, it } from 'vitest'
import { COMPOSERS, MOMENT_ROLL_RADIUS, leafNeeded, planOf, tableOf, vesselBox, type Leaves, type PlanAsk } from './compose.js'
import { PICTURE_FILES } from './drawn-pictures.js'
import { openLeaf } from './roll.js'
import { PictureRows } from './rows.js'
import { whole } from '../../spread.js'
import VESSELS from './vessels.json'

/** A leaf of no plant: enough numbers to roll. */
function plainLeaf(): Leaves {
  const W = 32
  const H = 16
  const bytes = (fill: (i: number) => number): Uint8ClampedArray => {
    const made = new Uint8ClampedArray(W * H * 4)
    for (let i = 0; i < made.length; i++) made[i] = fill(i)
    return made
  }
  const opened = openLeaf({
    W, H,
    colour: bytes(i => (i % 4 === 3 ? 255 : 90 + ((i * 7) % 40))),
    normal: bytes(i => (i % 4 === 2 ? 255 : 128)),
    surface: bytes(() => 160),
  })
  return { leaf: () => opened }
}

const rowsFor = (word: string): PictureRows => {
  const found = PICTURE_FILES.map(file => new PictureRows(file)).find(rows => rows.word === word)
  if (!found) throw new Error(word)
  return found
}

const same = (a: Float32Array, b: Float32Array): boolean => a.length === b.length && a.every((value, i) => Object.is(value, b[i]))

/** One answer of each kind of picture, small. */
const ONES: readonly [word: string, id: string][] = [
  ['wrapper', 'maduro'], ['vitola', 'robusto'], ['burn', 'canoed'], ['light', 'lit-at-once'], ['cut', 'v-cut'],
  ['draw', 'tight'], ['strength', 'full'], ['timepiece', 'burn-60'], ['flavour', 'cedar'], ['flavour', 'honey'], ['moment', 'morning'],
]

describe('a picture\'s plan', () => {
  const leaves = plainLeaf()
  const vessels = (VESSELS as unknown as { vessels: Record<string, never> }).vessels

  it.each(ONES)('%s/%s is the same table for the same ask, and another for another seed', (word, id) => {
    const rows = rowsFor(word)
    const ask: PlanAsk = { id, seed: 20260101, width: Math.round(rows.room[0] / 2), height: Math.round(rows.room[1] / 2) }
    const once = whole(tableOf(planOf(rows, ask, leaves, vessels)!))
    const again = whole(tableOf(planOf(rows, { ...ask }, leaves, vessels)!))
    const other = whole(tableOf(planOf(rows, { ...ask, seed: 20260102 }, leaves, vessels)!))
    for (const map of ['shape', 'stuff', 'glow', 'more', 'cover'] as const) expect(same(once[map], again[map]), map).toBe(true)
    expect(same(once.shape, other.shape) && same(once.stuff, other.stuff)).toBe(false)
    // something lies on it
    expect(once.cover.some(value => value > 0.5)).toBe(true)
  }, 20_000)

  it('is the canvas it was asked for, at the scale of its room', () => {
    const rows = rowsFor('flavour')
    const plan = planOf(rows, { id: 'cedar', seed: 1, width: 396, height: 154 }, leaves)!
    expect([plan.W, plan.H, plan.D]).toEqual([396, 154, 2])
    const small = planOf(rows, { id: 'cedar', seed: 1, width: 198, height: 77 }, leaves)!
    expect(small.S * 2).toBeCloseTo(plan.S, 9)
  })

  it('is nothing for an answer nobody described, and the picture of the one it is like', () => {
    const rows = rowsFor('flavour')
    expect(planOf(rows, { id: 'nobody wrote this', seed: 1, width: 198, height: 77 }, leaves)).toBeNull()
    expect(planOf(rows, { id: 'nobody wrote this', like: 'cedar', seed: 1, width: 198, height: 77 }, leaves)).not.toBeNull()
  })

  it('is nothing without the leaf it wears, and says which leaf that is', () => {
    const none: Leaves = { leaf: () => null }
    const wrapper = rowsFor('wrapper')
    expect(planOf(wrapper, { id: 'maduro', seed: 1, width: 198, height: 58 }, none)).toBeNull()
    expect(leafNeeded(wrapper, { id: 'maduro' })).toBe(wrapper.row('maduro')!['leaf'])
    // a burn is drawn on the leaf the entry wears, or the plain one
    const burn = rowsFor('burn')
    expect(leafNeeded(burn, { id: 'even', wears: 'claro' })).toBe('claro')
    expect(leafNeeded(burn, { id: 'even' })).toBe(burn.leaf)
    expect(leafNeeded(rowsFor('flavour'), { id: 'cedar' })).toBe('')
    expect(leafNeeded(burn, { id: 'nobody wrote this' })).toBeNull()
  })

  it('leaves a drink to be shipped drawn: its plan holds a vessel', () => {
    const plan = planOf(rowsFor('pairing'), { id: 'whiskey', seed: 1, width: 198, height: 77 }, leaves, vessels)!
    expect(plan.vessel).not.toBeNull()
    expect(plan.lay.length).toBe(0)
  })

  it('stands a moment\'s drink beside the cigar, never over it: every vessel clear of the leaf and inside the picture', () => {
    const moment = rowsFor('moment')
    const drinks = moment.ids().filter(id => moment.row(id)?.['drink'])
    expect(drinks.sort()).toEqual(['beer', 'coffee', 'espresso', 'hot-chocolate', 'rum', 'scotch', 'tea', 'water', 'whiskey', 'wine'])
    for (const id of drinks) {
      // The size the stills are baked at, and a row's own.
      for (const [width, height] of [[690, 495], [230, 165], [198, 77]] as const) {
        const plan = planOf(moment, { id, seed: 20261224, width, height }, leaves, vessels)!
        expect(plan.vessel, id).not.toBeNull()
        expect(plan.lay, id).toHaveLength(1)
        const box = vesselBox(plan.vessel!)
        // The roll's near side: its middle and half a ring-50 across, in the picture's pixels.
        const under = plan.lay[0]![2] + MOMENT_ROLL_RADIUS * plan.S
        expect(box.top, `${id} at ${width}x${height}: its lip under the leaf`).toBeGreaterThanOrEqual(under + 1)
        expect(box.bottom, `${id} at ${width}x${height}`).toBeLessThanOrEqual(height)
        expect(box.left, `${id} at ${width}x${height}`).toBeGreaterThanOrEqual(0)
        expect(box.right, `${id} at ${width}x${height}`).toBeLessThanOrEqual(width)
        // And it is something to see: a tenth of the picture tall at the least.
        expect(box.bottom - box.top, `${id} at ${width}x${height}`).toBeGreaterThan(height * 0.1)
      }
    }
    // A moment with no drink lies where it lay.
    const plain = planOf(moment, { id: 'morning', seed: 1, width: 230, height: 165 }, leaves, vessels)!
    expect(plain.vessel).toBeNull()
    expect(plain.lay[0]![2]).toBeCloseTo((178 / 330) * 165, 6)
  })

  it('has a composer for every way a file draws', () => {
    for (const file of PICTURE_FILES) expect(COMPOSERS[new PictureRows(file).draws]).toBeDefined()
  })
})
