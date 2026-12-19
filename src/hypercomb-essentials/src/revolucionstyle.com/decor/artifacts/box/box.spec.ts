// revolucionstyle.com/decor/artifacts/box/box.spec.ts
//
// THE BOX, AS AN ARTIFACT DIRECTORY (W3-R09). It states what the contract
// asks (a role, a schema, a still, fixtures) and conforms; it offers one
// seat per place, each a room large enough that what lies there is drawn at
// a readable size, in the rows the tile asks for or as near a square box as
// the count allows, with dividers between them; a labelled place keeps a
// band under its guest wide and deep enough for a seal's name in two lines,
// and a long place has room for the longest and thickest cigar the trade
// rolls at its own size; its places take what the tile's `takes` line says;
// its lid is shut while it is empty, left open while anything is in it,
// shut when the places that held things are gone, opened by a press
// anywhere and shut only by a press on its lid or its front, cracked under
// the pointer, and at once with less motion asked for; a lid that lifts is
// gone when it is off, a hinged one lies open flat behind and the box takes
// the room for it; its lid is bevelled and carries a brass plate, a hinged
// one turns on brass knuckles; its label is a slip under its front wall,
// clear of the lid's edge; its
// words are a sound fragment in every locale; its bee offers the word with
// its role and brings the box only when the registry is asked to; and
// nothing in the directory reaches into another artifact or holds a colour
// of its own. What it looks like, holding 3, 9 and 20 things at three
// widths, is proved by stills (the W3-R09 contact sheet), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type * as P from '@pixi/3d'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, seatTakes, type DecorContext } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { EVENING_LOOK, LOOK, MOTION } from '../../look/journal-look.js'
import { seatFrame } from '../../stage/stage-room.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import { CIGAR_VITOLAS, cigarLength, cigarRadius } from '../../../cigar/cigar-form.js'
import { BOX_LIDS, BOX_LID_MOTION, BOX_LININGS, BOX_SCHEMA, BOX_SLIP, BOX_TAKES, boxDecor, boxSlipClear, boxTakes, makeBox, type BoxInstance } from './box-decor.js'
import {
  BOX, BOX_CELLS, BOX_LINING_TOP, BOX_PLACES, BOX_PLACES_MOST, BOX_WALL_TOP,
  PLAIN_PICTURE, WOOD_PICTURE, boxLayout, boxPlace, boxPlaces, boxRoomAt, boxSlabs, lidSlab, slabsArrays,
} from './box-shape.js'
import { boxFixtures } from './box.fixtures.js'
import { BOX_KEYS, boxChoiceKey, boxWord } from './box-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/BoxDecorDrone'
const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words
const WORD_ASKED = 'box'

/** The counts the contact sheet holds. */
const SHEET = [3, 9, 20] as const

// jsdom has canvases and no WebGL: the device is asked, and has nothing
// optional, and no picture is painted (a label is sized by its letters).
beforeEach(() => {
  madeThings = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
})
afterEach(() => { vi.restoreAllMocks() })

// ── what it states ────────────────────────────────────────────────────

describe('the box', () => {
  it('states its role, its schema and its still, and conforms with its fixtures', () => {
    expect(boxDecor.name).toBe('box')
    // The contract has no holder role: a holder stands where a prop stands.
    expect(boxDecor.role).toBe('prop')
    expect(decorRole(boxDecor)).toBe('prop')
    expect(Object.keys(boxDecor.schema).sort()).toEqual(['label', 'lid', 'lining', 'place', 'places', 'rows', 'takes'])
    expect(decorDefaults(BOX_SCHEMA)).toEqual({ places: 9, place: 'labelled', rows: 0, lining: 'paper', lid: 'lift', label: '', takes: BOX_TAKES })
    expect(boxDecor.labelKey).toBe(BOX_KEYS.label)
    expect(conformDecor(boxDecor, boxFixtures)).toEqual([])
  })

  it('shows every kind of place, every lining, every lid and each count of the contact sheet in its fixtures', () => {
    const shown = boxFixtures.map(fixture => ({ ...decorDefaults(BOX_SCHEMA), ...fixture.props }))
    for (const place of BOX_PLACES) expect(shown.some(props => props.place === place), place).toBe(true)
    for (const lining of BOX_LININGS) expect(shown.some(props => props.lining === lining), lining).toBe(true)
    for (const lid of BOX_LIDS) expect(shown.some(props => props.lid === lid), lid).toBe(true)
    for (const count of SHEET) expect(shown.some(props => props.places === count), String(count)).toBe(true)
    expect(shown.some(props => props.label !== '')).toBe(true)
    expect(shown.some(props => props.rows > 0)).toBe(true)
  })
})

// ── its places ────────────────────────────────────────────────────────

describe('the box\'s places', () => {
  it('are as near a square as the count allows, or in the rows asked for, the last row centred', () => {
    for (let count = 1; count <= BOX_PLACES_MOST; count++) {
      for (const rows of [0, 1, 3, 8]) {
        const layout = boxLayout(count, rows)
        expect(layout.cells.length).toBe(count)
        expect(layout.columns * layout.rows).toBeGreaterThanOrEqual(count)
        expect(layout.columns * (layout.rows - 1)).toBeLessThan(count)
        if (rows > 0) expect(layout.rows).toBeLessThanOrEqual(rows)
        const last = layout.cells.filter(cell => cell.row === layout.rows - 1)
        expect(Math.abs(last.reduce((sum, cell) => sum + cell.x, 0))).toBeLessThan(1e-9)
      }
    }
    expect(SHEET.map(count => [boxLayout(count).columns, boxLayout(count).rows])).toEqual([[2, 2], [3, 3], [5, 4]])
    expect(SHEET.map(count => [boxLayout(count, 0, 'labelled').columns, boxLayout(count, 0, 'labelled').rows])).toEqual([[2, 2], [3, 3], [5, 4]])
    expect([boxLayout(20, 4).columns, boxLayout(20, 4).rows]).toEqual([5, 4])
    expect([boxLayout(20, 2).columns, boxLayout(20, 2).rows]).toEqual([10, 2])
    // Long places lie side by side, as cigars in a box: five in one column.
    expect([boxLayout(5, 0, 'long').columns, boxLayout(5, 0, 'long').rows]).toEqual([1, 5])
    expect([boxLayout(20, 0, 'long').columns, boxLayout(20, 0, 'long').rows]).toEqual([2, 10])
    // Asked for none, the box is as near a square as the count allows, whatever its places.
    for (const place of BOX_PLACES) {
      for (let count = 1; count <= BOX_PLACES_MOST; count++) {
        const layout = boxLayout(count, 0, place)
        const off = Math.abs(Math.log((layout.columns * layout.cell.x) / (layout.rows * layout.cell.y)))
        for (const columns of [layout.columns - 1, layout.columns + 1].filter(c => c >= 1 && c <= count)) {
          const down = Math.ceil(count / columns)
          expect(off, `${place} ${count}`).toBeLessThanOrEqual(Math.abs(Math.log((columns * layout.cell.x) / (down * layout.cell.y))) + 1e-9)
        }
      }
    }
    expect(boxPlaces(0)).toBe(1)
    expect(boxPlaces(500)).toBe(BOX_PLACES_MOST)
    expect(boxPlace('long')).toBe('long')
    expect(boxPlace('round')).toBe('labelled')
  })

  it('offers a seat for every place: named by a word, inside the walls, apart, its guest lying on the lining', () => {
    for (const [count, place] of SHEET.flatMap(count => BOX_PLACES.map(place => [count, place] as const))) {
      const box = makeBox(lent, { places: count, place })
      const seats = box.seats
      expect(seats.length).toBe(count)
      expect(new Set(seats.map(seat => seat.name)).size).toBe(count)
      const body = (box.node.children[0] as unknown as Node3D).position
      const inside = { x: box.layout.length / 2 - BOX.wall, y: box.layout.width / 2 - BOX.wall }
      for (const seat of seats) {
        expect(seat.name).toMatch(/^[a-z][a-z0-9-]*$/)
        expect(seat.by).toEqual({ z: -1 })
        expect(seat.at.z - body.z).toBeCloseTo(BOX_LINING_TOP, 9)
        expect(Math.abs(seat.at.x - body.x) + seat.room.x / 2).toBeLessThanOrEqual(inside.x + 1e-9)
        expect(Math.abs(seat.at.y - body.y) + seat.room.y / 2).toBeLessThanOrEqual(inside.y + 1e-9)
      }
      for (const a of seats) for (const b of seats) {
        if (a === b) continue
        const apart = Math.abs(a.at.x - b.at.x) >= (a.room.x + b.room.x) / 2 - 1e-9 || Math.abs(a.at.y - b.at.y) >= (a.room.y + b.room.y) / 2 - 1e-9
        expect(apart, `${a.name} ${b.name}`).toBe(true)
      }
      box.dispose()
    }
  })

  it('draws a seal in a place as large as the place allows, and its dividers stand between places, never in one', () => {
    for (const place of BOX_PLACES) {
      const box = makeBox(lent, { places: 20, place })
      const seat = box.seats[0]!
      const seal = { x: 2.2, y: 2.2, z: 0.6 }
      const frame = seatFrame(seat, seal)
      expect(Math.max(seal.x * frame.size / seat.room.x, seal.y * frame.size / seat.room.y)).toBeCloseTo(1, 9)
      // Drawn larger than its own size: what the box holds is readable.
      expect(frame.size).toBeGreaterThan(1.8)
      const slabs = boxSlabs(box.layout)
      // Between rows, and between the places of each row.
      expect(slabs.dividers.length).toBe(box.layout.rows - 1 + box.layout.cells.length - box.layout.rows)
      const half = { x: (box.layout.cell.x - BOX.gap) / 2, y: (box.layout.cell.y - BOX.gap) / 2 }
      for (const divider of slabs.dividers) {
        for (const cell of box.layout.cells) {
          const overlaps = divider.x0 < cell.x + half.x && divider.x1 > cell.x - half.x && divider.y0 < cell.y + half.y && divider.y1 > cell.y - half.y
          expect(overlaps, place).toBe(false)
        }
      }
      // One shape a material, however many places.
      expect(slabsArrays(slabs.dividers).indices.length).toBe(slabs.dividers.length * 36)
      box.dispose()
    }
  })

  it('keeps under a seal in a labelled place a band its name lies whole in, and the next seal far enough off', () => {
    const cell = BOX_CELLS.labelled
    const shift = boxRoomAt(cell)
    // In the seal's own units (2.2 across): what one centimetre of the place is.
    const unit = cell.room.x / 2.2
    // Its tag, at its widest (3.6 of a seal's units), fits across its place,
    // within the dividers (seal-tag.ts SEAL_TAG.most).
    expect(3.6 * unit).toBeLessThanOrEqual(cell.x - BOX.divider.thick)
    // Under its room, a band as deep as a two-line tag reaches below a seal
    // (0.75 of its width), within the place.
    const band = cell.y / 2 + (shift.y - cell.room.y / 2) - BOX.gap / 2
    expect(band).toBeGreaterThanOrEqual(0.75 * cell.room.y)
    // The next seal along its row and the next row down lie far enough off
    // for the seal's own judgement to let a one-line tag lie at rest
    // (seal-decor.ts: (tag + widest) / 2 and air along; a wax's reach and a
    // line below).
    expect(cell.x / unit).toBeGreaterThan((3.6 + 3.6) / 2 + 0.1)
    expect(cell.y / unit).toBeGreaterThan(4.3)
    // A square or long place keeps no band: its guest is in the middle.
    expect(boxRoomAt(BOX_CELLS.square).y).toBeCloseTo(0, 9)
    expect(boxRoomAt(BOX_CELLS.long).y).toBeCloseTo(0, 9)
  })

  it('lays the longest and the thickest cigar the trade rolls in a long place at its own size, five side by side', () => {
    const box = makeBox(lent, { places: 5, place: 'long', takes: 'cigar' })
    expect([box.layout.columns, box.layout.rows]).toEqual([1, 5])
    const longest = Math.max(...CIGAR_VITOLAS.map(vitola => cigarLength(vitola)))
    const thickest = Math.max(...CIGAR_VITOLAS.map(vitola => 2 * cigarRadius(vitola)))
    // A lancero, 7.5 in; a gordo, ring 60.
    expect(longest).toBeCloseTo(7.5 * 2.54, 6)
    expect(thickest).toBeCloseTo((60 / 64) * 2.54, 6)
    for (const seat of box.seats) {
      // The room a cigar keeps round itself (cigar-shapes.ts `cigarExtent`:
      // a centimetre along, 2.4 across), at its own size, drawn no smaller.
      const cigar = { x: longest + 1, y: thickest + 2.4, z: thickest + 1.2 }
      expect(seatFrame(seat, cigar).size).toBeGreaterThanOrEqual(1)
      expect(seat.room.x).toBeGreaterThanOrEqual(longest + 1)
      expect(seat.room.y).toBeGreaterThanOrEqual(thickest + 2.4)
      expect(seatTakes(seat, { word: 'cigar', role: 'beside-header' })).toBe(true)
    }
    box.dispose()
  })

  it('takes what its line says: the seals, as it comes; an empty line takes anything', () => {
    expect(boxTakes(BOX_TAKES)).toEqual({ roles: ['seal'] })
    const box = makeBox(lent)
    expect(seatTakes(box.seats[0]!, { word: 'flavour', role: 'seal' })).toBe(true)
    expect(seatTakes(box.seats[0]!, { word: 'pen', role: 'tool' })).toBe(false)
    box.set({ takes: 'cigar band' })
    expect(seatTakes(box.seats[0]!, { word: 'cigar', role: 'beside-header' })).toBe(true)
    expect(seatTakes(box.seats[0]!, { word: 'flavour', role: 'seal' })).toBe(false)
    box.set({ takes: '' })
    expect(seatTakes(box.seats[0]!, { word: 'pen', role: 'tool' })).toBe(true)
    box.dispose()
  })
})

// ── its lid ───────────────────────────────────────────────────────────

/** What the lid hangs from. */
const hingeOf = (box: BoxInstance): Node3D | undefined =>
  (box.node.children[0] as unknown as Node3D).children.find(child => child.label === 'journal:box:hinge')
const lidMesh = (box: BoxInstance): Mesh3D => meshesOf(box.node).find(mesh => mesh.label === 'journal:box:lid')!

describe('the box\'s lid', () => {
  it('is shut while it is empty, opened when something is stood in it, and shut again when the last is taken out', () => {
    const box = makeBox(lent)
    expect(box.opened).toBe(false)
    box.seated!('place-1', 'flavour')
    expect(box.opened).toBe(true)
    box.seated!('place-2', 'strength')
    box.seated!('place-1', null)
    expect(box.opened).toBe(true)
    box.seated!('place-2', null)
    expect(box.opened).toBe(false)
    box.dispose()
  })

  it('opens at a press anywhere on it shut, shuts only at a press on its lid or its front, and by its act, named for what it will do', () => {
    const box = makeBox(lent, { label: 'Seals' })
    const part = (label: string) => meshesOf(box.node).find(mesh => mesh.label === `journal:box:${label}`) as unknown as P.Container3D
    expect(box.acts!.map(act => act.key)).toEqual([BOX_KEYS.open])
    expect(box.acts![0]!.label).toBe('Open the box')
    box.tap!(lidMesh(box) as unknown as P.Container3D)
    expect(box.opened).toBe(true)
    expect(box.acts!.map(act => act.key)).toEqual([BOX_KEYS.shut])
    box.acts![0]!.run()
    expect(box.opened).toBe(false)
    box.tap!(part('wood'))
    expect(box.opened).toBe(true)
    // Open, a press beside what lies in it is nothing: the lining, a divider, a side wall.
    for (const label of ['lining', 'dividers', 'wood']) {
      box.tap!(part(label))
      expect(box.opened, label).toBe(true)
    }
    // Its front wall shuts it, and its label, which lies against it.
    box.tap!(part('front'))
    expect(box.opened).toBe(false)
    box.tap!(part('slip'))
    expect(box.opened).toBe(true)
    box.tap!(part('slip'))
    expect(box.opened).toBe(false)
    // A press on nothing of it is nothing; a press on the whole, as a route
    // with no pointer presses it, is a press on its lid.
    box.tap!(new Node3D() as unknown as P.Container3D)
    expect(box.opened).toBe(false)
    box.tap!(box.node)
    expect(box.opened).toBe(true)
    box.tap!(box.node)
    expect(box.opened).toBe(false)
    box.dispose()
  })

  it('is shut when the places that held things are gone, as when the last is taken out', () => {
    const box = makeBox(lent)
    box.seated!('place-9', 'flavour')
    expect(box.opened).toBe(true)
    box.set({ places: 3 })
    expect(box.holding.size).toBe(0)
    expect(box.opened).toBe(false)
    // A change that keeps what it holds keeps it open.
    box.seated!('place-1', 'strength')
    box.set({ lining: 'cedar', places: 4 })
    expect(box.opened).toBe(true)
    box.dispose()
  })

  it('travels over the depth time, lifts and is gone when it lifts off, cracks under the pointer, and is at once when less motion is asked', () => {
    const box = makeBox({ ...lent, scene: standInScene().scene })
    const hinge = hingeOf(box)!
    box.update(0, 1)
    box.hovered!(true)
    box.update(0.016, 1)
    expect(hinge.position.z).toBeCloseTo(BOX_WALL_TOP + BOX_LID_MOTION.ajarLift, 9)
    box.hovered!(false)
    box.open(true)
    box.update(0.016, 1 + MOTION.depth / 4000)
    expect(box.openness).toBeGreaterThan(0)
    expect(box.openness).toBeLessThan(1)
    box.update(0.016, 1 + MOTION.depth / 1000 + 0.01)
    expect(box.openness).toBe(1)
    expect(hinge.visible).toBe(false)
    box.open(false)
    box.update(0.016, 3)
    expect(hinge.visible).toBe(true)
    expect(hinge.position.z).toBeCloseTo(BOX_WALL_TOP, 9)
    box.dispose()

    const calm = makeBox({ ...lent, scene: standInScene({ calm: true }).scene })
    calm.update(0, 1)
    calm.open(true)
    expect(calm.openness).toBe(1)
    calm.dispose()
  })

  it('swung open, lies flat behind the box with its lined inside up, and the box takes the room for it', () => {
    const lifting = makeBox(lent, { lid: 'lift' })
    const swinging = makeBox(lent, { lid: 'swing' })
    expect(swinging.extent.y).toBeGreaterThan(lifting.extent.y + swinging.layout.width * 0.9)
    expect(meshesOf(swinging.node).some(mesh => mesh.label === 'journal:box:lid-inside')).toBe(true)
    swinging.update(0, 1)
    swinging.open(true)
    swinging.update(0.016, 5)
    const hinge = hingeOf(swinging)!
    expect(hinge.rotation.x).toBeCloseTo(-BOX_LID_MOTION.swing, 9)
    expect(hinge.visible).toBe(true)
    // Swung over, its front edge lies behind the box, near the height it was hung at.
    const reach = swinging.layout.width + 2 * BOX.lid.over
    expect(-reach * Math.cos(hinge.rotation.x)).toBeGreaterThan(reach * 0.99)
    expect(Math.abs(reach * Math.sin(hinge.rotation.x))).toBeLessThan(reach * 0.06)
    // It turns on brass knuckles; a lid that lifts off has none.
    expect(meshesOf(swinging.node).some(mesh => mesh.label === 'journal:box:knuckles')).toBe(true)
    expect(meshesOf(lifting.node).some(mesh => mesh.label === 'journal:box:knuckles')).toBe(false)
    lifting.dispose()
    swinging.dispose()
  })

  it('is cut wood: its lid and its walls\' tops bevelled, a brass plate on the lid\'s front edge', () => {
    const box = makeBox(lent)
    const lid = lidMesh(box)
    // Bevelled, a slab is ten faces; square, six.
    expect((lid.geometry.arrays as { indices: Uint32Array }).indices.length).toBe(60)
    expect(lidSlab(box.layout).bevel).toBeGreaterThan(0)
    const clasp = meshesOf(box.node).find(mesh => mesh.label === 'journal:box:clasp')!
    expect(clasp.parent).toBe(lid.parent)
    expect(clasp.material.label).toMatch(/^journal:brass:bright:/)
    // A bevel's faces lean out and up: lit as the key comes over them.
    const { normals } = slabsArrays([{ x0: 0, x1: 4, y0: 0, y1: 2, z0: 0, z1: 1, bevel: 0.3 }])
    const leaning = [] as number[]
    for (let k = 0; k < normals.length; k += 3) if (normals[k + 2]! > 0.5 && normals[k + 2]! < 0.9) leaning.push(k)
    expect(leaning.length).toBe(16)
    box.dispose()
  })

  it('draws its wood\'s grain fine, its paper and leather drawn out no way, and its swing lid\'s inside as fine as its floor', () => {
    // Wood: three rings to the centimetre, long along the grain; paper and leather: as far one way as the other.
    expect(WOOD_PICTURE.along / WOOD_PICTURE.across).toBeGreaterThan(4)
    // The look's wood is six rings to a picture (look/materials.ts).
    expect(6 / WOOD_PICTURE.across).toBeGreaterThanOrEqual(2.5)
    expect(PLAIN_PICTURE.along).toBe(PLAIN_PICTURE.across)
    // How far the picture runs over the faces that look one way (up, or down).
    const spanOf = (arrays: { uvs: Float32Array; normals: Float32Array }, facing: 1 | -1): { u: number; v: number } => {
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
      for (let k = 0; k < arrays.uvs.length / 2; k++) {
        if (arrays.normals[k * 3 + 2] !== facing) continue
        u0 = Math.min(u0, arrays.uvs[2 * k]!); u1 = Math.max(u1, arrays.uvs[2 * k]!)
        v0 = Math.min(v0, arrays.uvs[2 * k + 1]!); v1 = Math.max(v1, arrays.uvs[2 * k + 1]!)
      }
      return { u: u1 - u0, v: v1 - v0 }
    }
    for (const lining of ['paper', 'leather', 'cedar'] as const) {
      const box = makeBox(lent, { lid: 'swing', lining, places: 9 })
      const arrays = (label: string) => meshesOf(box.node).find(mesh => mesh.label === `journal:box:${label}`)!.geometry.arrays as { uvs: Float32Array; normals: Float32Array; indices: Uint32Array }
      const picture = lining === 'cedar' ? WOOD_PICTURE : PLAIN_PICTURE
      // The lid's inside is a slab, its picture repeating as the floor's does, never one picture across the whole lid.
      expect(arrays('lid-inside').indices.length).toBe(36)
      const inside = spanOf(arrays('lid-inside'), -1), floor = spanOf(arrays('lining'), 1)
      expect(inside.u, lining).toBeGreaterThan(1)
      const lid = lidSlab(box.layout)
      expect(inside.u * picture.along).toBeCloseTo(lid.x1 - lid.x0 - 2 * BOX.wall, 5)
      expect(floor.u * picture.along / (floor.v * picture.across)).toBeGreaterThan(0.5)
      box.dispose()
    }
  })

  it('with no lid, is always open and has nothing to press', () => {
    const box = makeBox(lent, { lid: 'none' })
    expect(box.opened).toBe(true)
    expect(hingeOf(box)).toBeUndefined()
    expect(box.acts).toEqual([])
    box.seated!('place-1', 'flavour')
    box.seated!('place-1', null)
    expect(box.opened).toBe(true)
    box.set({ lid: 'swing' })
    expect(box.opened).toBe(false)
    box.set({ lid: 'none' })
    expect(box.opened).toBe(true)
    box.dispose()
  })
})

// ── its label ─────────────────────────────────────────────────────────

describe('the box\'s label', () => {
  it('is written on a slip tucked under its front wall, and the box takes the room for it; with none, no slip', () => {
    const bare = makeBox(lent)
    const labelled = makeBox(lent, { label: 'Seals' })
    expect(meshesOf(bare.node).some(mesh => mesh.label === 'journal:box:slip')).toBe(false)
    const slip = meshesOf(labelled.node).find(mesh => mesh.label === 'journal:box:slip')!
    expect(slip.position.y).toBeLessThan(-labelled.layout.width / 2)
    expect(labelled.extent.y).toBeGreaterThan(bare.extent.y)
    bare.dispose()
    labelled.dispose()
  })

  it('lies clear of a shut lid\'s edge, so the whole word shows shut or open', () => {
    for (const lid of BOX_LIDS) {
      const box = makeBox(lent, { label: 'Seals', lid })
      const slip = meshesOf(box.node).find(mesh => mesh.label === 'journal:box:slip')!
      const tall = Math.max(BOX_SLIP.least, Math.min(BOX_SLIP.most, box.layout.length * BOX_SLIP.share))
      // What shows of it starts below what is tucked under the front wall …
      const shows = slip.position.y + tall / 2 - tall * BOX_SLIP.tuck
      expect(shows).toBeCloseTo(-box.layout.width / 2 - boxSlipClear(lid), 9)
      // … and, with a lid, below the lid's edge and more.
      if (lid !== 'none') expect(shows).toBeLessThan(-box.layout.width / 2 - BOX.lid.over - 0.3)
      box.dispose()
    }
  })
})

// ── made, with a lent library that only writes down what it was asked ─

class Point3 {
  x = 0; y = 0; z = 0
  set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this }
}
class Node3D {
  label = ''
  eventMode = 'auto'
  visible = true
  parent: Node3D | null = null
  readonly children: Node3D[] = []
  readonly position = new Point3()
  readonly rotation = new Point3()
  readonly scale = new Point3().set(1, 1, 1)
  destroyed = 0
  constructor(options: { parent?: Node3D } = {}) { options.parent?.addChild(this) }
  addChild(child: Node3D): Node3D { child.removeFromParent(); child.parent = this; this.children.push(child); return child }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    this.destroyed++
    this.removeFromParent()
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
let madeThings: { destroyed: number }[] = []
class Geometry3D {
  destroyed = 0
  constructor(readonly arrays: unknown) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class PlaneGeometry extends Geometry3D {}
class CubeGeometry extends Geometry3D {}
class Made {
  destroyed = 0
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) {
    this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1
    madeThings.push(this)
  }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class Mesh3D extends Node3D {
  geometry: Geometry3D
  material: Made
  constructor(options: { geometry: Geometry3D; material: Made; parent?: Node3D; eventMode?: string }) {
    super(options)
    this.geometry = options.geometry
    this.material = options.material
    this.eventMode = options.eventMode ?? 'auto'
  }
}
class Texture {
  destroyed = 0
  constructor(readonly options: { source: unknown }) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class CanvasSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, BufferImageSource, CanvasSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, CubeGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

/** The scene handle as far as a holder asks: how deep, calm, the tier, the look, and being told of a change. */
function standInScene(over: Partial<Record<'anchor' | 'level' | 'tier' | 'calm' | 'look', unknown>> = {}) {
  const listeners = new Set<() => void>()
  const fields: Record<string, unknown> = { anchor: 'tool', level: 0, tier: 'low', calm: false, look: LOOK, ...over }
  const scene = {
    version: 5,
    word: WORD_ASKED,
    get anchor() { return fields['anchor'] },
    get level() { return fields['level'] },
    get tier() { return fields['tier'] },
    get calm() { return fields['calm'] },
    get look() { return fields['look'] },
    t: (key: string) => key,
    ask: () => undefined,
    hold: () => undefined,
    enter: () => false,
    back: () => undefined,
    draft: { read: () => [], add: () => undefined, remove: () => undefined, set: () => undefined, watch: () => () => undefined },
    keep: vi.fn(),
    resource: async () => null,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as unknown as DecorScene
  return {
    scene,
    listeners,
    change(next: Partial<Record<'anchor' | 'level' | 'tier' | 'calm' | 'look', unknown>>) { Object.assign(fields, next); for (const listener of [...listeners]) listener() },
  }
}

/** Every mesh under a node, depth first. */
const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}


describe('the box, made', () => {
  it('is made, stepped, set to every fixture and back, and let go twice, when lent the libraries', () => {
    expect(conformDecor(boxDecor, boxFixtures, { context: lent })).toEqual([])
    expect(conformDecor(boxDecor, boxFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(boxDecor, boxFixtures, { context: { ...lent, scene: standInScene({ tier: 'high', look: EVENING_LOOK, calm: true }).scene } })).toEqual([])
  }, 120_000)

  it('is honey wood lined as the tile says', () => {
    for (const lining of BOX_LININGS) {
      const box = makeBox(lent, { lining })
      const meshes = meshesOf(box.node)
      expect(meshes.find(mesh => mesh.label === 'journal:box:wood')!.material.label).toMatch(/^journal:wood:honey:/)
      expect(meshes.find(mesh => mesh.label === 'journal:box:front')!.material.label).toMatch(/^journal:wood:honey:/)
      expect(meshes.find(mesh => mesh.label === 'journal:box:lining')!.material.label)
        .toMatch(lining === 'leather' ? /^journal:leather:tan:/ : lining === 'cedar' ? /^journal:wood:pale:/ : /^journal:paper:fibre:/)
      box.dispose()
    }
  })

  it('is made again when its tier or its look changes, keeping what it holds and whether it is open', () => {
    const { scene, change, listeners } = standInScene()
    const box = makeBox({ ...lent, scene })
    box.seated!('place-3', 'flavour')
    const body = box.node.children[0]
    change({ tier: 'mid' })
    expect(box.node.children[0]).not.toBe(body)
    expect(box.node.children.length).toBe(1)
    expect(box.opened).toBe(true)
    expect([...box.holding.keys()]).toEqual(['place-3'])
    box.set({ places: 2 })
    expect(box.holding.size).toBe(0)
    box.dispose()
    expect(listeners.size).toBe(0)
  })

  it('is not carried off, and looks straight down as the desk does', () => {
    const box = makeBox(lent)
    expect(box.portable).toBe(false)
    expect(box.rest).toEqual({ yaw: 0, pitch: 0, sway: 0 })
    box.dispose()
  })

  it('lets go of everything it made, once, however often it is told to', () => {
    const box = makeBox(lent, { places: 20, label: 'Seals', lining: 'cedar', lid: 'swing' })
    box.set({ places: 9, lid: 'lift' })
    const node = box.node as unknown as Node3D
    box.dispose()
    box.dispose()
    expect(node.destroyed).toBe(1)
    expect(madeThings.filter(thing => thing.destroyed === 0)).toEqual([])
    box.seated!('place-1', 'flavour')
    box.tap!(node as unknown as P.Container3D)
    expect(box.acts).toEqual([])
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('the box\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the box uses, every kind of place, lining and lid, and nothing more, all under journal.box', () => {
    const used = [
      BOX_KEYS.label, BOX_KEYS.hint, BOX_KEYS.open, BOX_KEYS.shut,
      ...BOX_PLACES.map(place => boxChoiceKey('place', place)),
      ...BOX_LININGS.map(lining => boxChoiceKey('lining', lining)),
      ...BOX_LIDS.map(lid => boxChoiceKey('lid', lid)),
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.box.')).toBe(true)
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of used) expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
    }
    expect(boxWord(BOX_KEYS.open, key => key)).toBe('Open the box')
    expect(boxWord(BOX_KEYS.open, key => WORDS['ja']![key] ?? key)).toBe(WORDS['ja']![BOX_KEYS.open])
  })
})

// ── its bee ───────────────────────────────────────────────────────────

/** The hive's IoC as far as a bee asks of it. */
function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    services,
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      const ready = waiting.get(key) ?? []
      waiting.delete(key)
      for (const then of ready) then(value)
    },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

describe('the box\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>
  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('offers the word with its role, and brings the box only when the registry is asked to', async () => {
    await import('./box.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['box'])
    expect(registry.roleOf('box')).toBe('prop')
    expect(registry.named('box')).toBeUndefined()
    const [brought] = await registry.load(['box'])
    expect(brought?.name).toBe('box')
    expect(registry.named('box')).toBe(brought)
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./box.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.BoxDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its directory ─────────────────────────────────────────────────────

/** The modules a source runs at load. Type-only imports are erased and left out. */
function loadedAtLoad(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const out: string[] = []
  for (const m of code.matchAll(/^\s*(import|export)\s+(type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    if (m[2]) continue
    const named = /^\{([^}]*)\}$/.exec(m[3]!.trim())
    const typesOnly = m[1] === 'import' && !!named
      && named[1]!.split(',').map(part => part.trim()).filter(Boolean).every(part => part.startsWith('type '))
    if (!typesOnly) out.push(m[4]!)
  }
  for (const m of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) out.push(m[1]!)
  return out
}
const named = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)
const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

describe('the box\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['box.drone.ts', 'box-decor.ts', 'box.fixtures.ts', 'box.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the box\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'box.drone.ts'), 'utf8')
    expect(loadedAtLoad(bee).sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./box-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact, and no renderer at load', () => {
    const sboxs = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(sboxs).toEqual([])
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      const loads = loadedAtLoad(readFileSync(path, 'utf8'))
      expect(loads.filter(spec => spec === 'pixi.js' || spec.startsWith('@pixi/')), path).toEqual([])
    }
  })

  it('holds no colour of its own: every colour is the look\'s', () => {
    const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const holders = sourcesHere().filter(path => !path.endsWith('.spec.ts')).filter(path => LITERAL.test(readFileSync(path, 'utf8')))
    expect(holders).toEqual([])
  })
})

