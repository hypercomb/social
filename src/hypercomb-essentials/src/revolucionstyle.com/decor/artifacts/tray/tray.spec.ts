// revolucionstyle.com/decor/artifacts/tray/tray.spec.ts
//
// THE TRAY, AS AN ARTIFACT DIRECTORY (W3-R09). It states what the contract
// asks (a role, a schema, a still, fixtures) and conforms; it offers one
// seat per place, each a room large enough that what lies there is drawn at
// a readable size, laid as a grid that grows with the count; a tray of pen
// places is the pen's own tray, a pen lying straight in each, side by side
// in one column, its lip the pen tray's own; its places take
// what the tile's `takes` line says, by word and by role, and anything when
// the line is empty; it is told its seats are filled and emptied, and a seat
// it no longer has is no longer held; its label is a slip under its lip; its
// words are a sound fragment in every locale; its bee offers the word with
// its role and brings the tray only when the registry is asked to; and
// nothing in the directory reaches into another artifact or holds a colour
// of its own.
//
// It is the pen's tray made its own artifact: the pen's spec proves the pen
// lies bare. What it looks like, holding 3, 9 and 20 things at three widths,
// is proved by stills (the W3-R09 contact sheet), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, seatTakes, type DecorContext } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { EVENING_LOOK, LOOK } from '../../look/journal-look.js'
import { anchorWidth, seatFrame } from '../../stage/stage-room.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import { TRAY_LININGS, TRAY_SCHEMA, TRAY_SLIP, TRAY_TAKES, makeTray, trayDecor, trayTakes } from './tray-decor.js'
import { TRAY, TRAY_LIP, TRAY_MEASURES, TRAY_PLACE_KINDS, TRAY_PLACES_MOST, trayArrays, trayLayout, trayLip, trayPlace, trayPlaces } from './tray-shape.js'
import { trayFixtures } from './tray.fixtures.js'
import { TRAY_KEYS, trayChoiceKey, trayWord } from './tray-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/TrayDecorDrone'
const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words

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

describe('the tray', () => {
  it('states its role, its schema and its still, and conforms with its fixtures', () => {
    expect(trayDecor.name).toBe('tray')
    // The contract has no holder role: a holder stands where a prop stands.
    expect(trayDecor.role).toBe('prop')
    expect(decorRole(trayDecor)).toBe('prop')
    expect(Object.keys(trayDecor.schema).sort()).toEqual(['label', 'lining', 'place', 'places', 'takes'])
    expect(decorDefaults(TRAY_SCHEMA)).toEqual({ places: 4, place: 'tool', lining: 'leather', label: '', takes: TRAY_TAKES })
    expect(trayDecor.still.at).toBeGreaterThanOrEqual(0)
    expect(trayDecor.labelKey).toBe(TRAY_KEYS.label)
    expect(conformDecor(trayDecor, trayFixtures)).toEqual([])
  })

  it('shows every lining and each count of the contact sheet in its fixtures', () => {
    const shown = trayFixtures.map(fixture => ({ ...decorDefaults(TRAY_SCHEMA), ...fixture.props }))
    for (const lining of TRAY_LININGS) expect(shown.some(props => props.lining === lining), lining).toBe(true)
    for (const place of TRAY_PLACE_KINDS) expect(shown.some(props => props.place === place), place).toBe(true)
    // The pen's own tray: one pen place.
    expect(shown.some(props => props.place === 'pen' && props.places === 1)).toBe(true)
    for (const count of SHEET) expect(shown.some(props => props.places === count), String(count)).toBe(true)
    expect(shown.some(props => props.label !== '')).toBe(true)
  })
})

// ── its places ────────────────────────────────────────────────────────

describe('the tray\'s places', () => {
  it('are a grid that grows with the count, near the tray\'s proportion, the last row centred', () => {
    for (let count = 1; count <= TRAY_PLACES_MOST; count++) {
      const layout = trayLayout(count)
      expect(layout.cells.length).toBe(count)
      expect(layout.columns * layout.rows).toBeGreaterThanOrEqual(count)
      expect(layout.columns * (layout.rows - 1)).toBeLessThan(count)
      // The last row is centred: its places balance about the middle.
      const last = layout.cells.slice(layout.columns * (layout.rows - 1))
      expect(Math.abs(last.reduce((sum, cell) => sum + cell.x, 0))).toBeLessThan(1e-9)
    }
    expect([trayLayout(3), trayLayout(9), trayLayout(20)].map(layout => [layout.columns, layout.rows])).toEqual([[2, 2], [3, 3], [4, 5]])
    // Never wider than it is long by much, nor much longer than it is wide.
    for (const count of SHEET) {
      const { length, width } = trayLayout(count)
      expect(length / width).toBeGreaterThan(0.9)
      expect(length / width).toBeLessThan(2.4)
    }
    // A count it cannot be made with is brought within bounds.
    expect(trayPlaces(0)).toBe(1)
    expect(trayPlaces(99)).toBe(TRAY_PLACES_MOST)
    expect(trayPlaces(Number.NaN)).toBe(1)
    expect([trayPlace('pen'), trayPlace('tool'), trayPlace('box'), trayPlace(undefined)]).toEqual(['pen', 'tool', 'tool', 'tool'])
  })

  it('of pens, is the pen\'s own tray: a pen lying straight with its cap beside it in each place, side by side, at the pen tray\'s own lip', () => {
    for (let count = 1; count <= TRAY_PLACES_MOST; count++) {
      const layout = trayLayout(count, 'pen')
      expect(layout.place).toBe('pen')
      expect([layout.columns, layout.rows]).toEqual([1, count])
      expect(layout.cells.every(cell => cell.x === 0)).toBe(true)
    }
    const pen = TRAY_MEASURES.pen
    // Its place's room is the pen's room lying straight in a seat with its
    // cap beside it (pen-shape.ts `penRoom(…, true)`: 15.32 by 3.965), so
    // the pen lies in it at its own size, a hundredth either way.
    const room = { x: pen.cell.x - pen.gap, y: pen.cell.y - pen.gap }
    expect(room.x).toBeCloseTo(15.32, 2)
    expect(room.y).toBeCloseTo(3.965, 1)
    const frame = seatFrame({ at: { x: 0, y: 0, z: 0 }, room, by: { z: -1 } }, { x: 15.32, y: 3.965, z: 1.75 })
    expect(frame.size).toBeGreaterThan(0.99)
    expect(frame.size).toBeLessThanOrEqual(1 + 1e-9)
    // Round it as much as the pen's own tray left (0.55 inside its rim) and
    // its rim, its corner, its lip and its grain are that tray's.
    expect((pen.gap / 2 + pen.margin + 0.3)).toBeCloseTo(0.55, 9)
    expect([pen.rim, pen.below, pen.above, pen.corner, pen.picture]).toEqual([0.4, 0.34, 0.4, 1.3, 3])
    expect(trayLip('pen')).toEqual([
      { inward: 0, z: -0.34 }, { inward: 0, z: 0.22 }, { inward: 0.03, z: 0.34 }, { inward: 0.12, z: 0.4 },
      { inward: 0.24, z: 0.37 }, { inward: 0.31, z: 0.26 }, { inward: 0.34, z: 0.06 }, { inward: 0.4, z: 0 },
    ])
    // A slim tray: one pen, a little more than four times as long as it is wide.
    const one = trayLayout(1, 'pen')
    expect(one.length / one.width).toBeGreaterThan(3)
    expect(one.length).toBeLessThan(trayLayout(1).length + 2)
    expect(one.width).toBeLessThan(trayLayout(1).width / 2)
  })

  it('offers a seat for every place: named by a word, inside the lip, apart from each other, its guest lying on the floor', () => {
    for (const place of TRAY_PLACE_KINDS) for (const count of SHEET) {
      const tray = makeTray(lent, { places: count, place })
      const seats = tray.seats
      expect(seats.length).toBe(count)
      expect(new Set(seats.map(seat => seat.name)).size).toBe(count)
      expect(conformDecor(trayDecor, [{ name: `${count}`, props: { places: count, place } }], { context: lent })).toEqual([])
      const inside = { x: tray.layout.length / 2 - TRAY_MEASURES[place].rim, y: tray.layout.width / 2 - TRAY_MEASURES[place].rim }
      const floor = seats[0]!.at.z
      for (const seat of seats) {
        expect(seat.name).toMatch(/^[a-z][a-z0-9-]*$/)
        expect(seat.by).toEqual({ z: -1 })
        expect(seat.at.z).toBeCloseTo(floor, 9)
        // Within the lip, in the tray's own frame: the seat is said from the
        // node, and what it draws hangs from the node moved by its middle.
        const body = (tray.node.children[0] as unknown as Node3D).position
        const x = seat.at.x - body.x, y = seat.at.y - body.y
        expect(Math.abs(x) + seat.room.x / 2).toBeLessThanOrEqual(inside.x + 1e-9)
        expect(Math.abs(y) + seat.room.y / 2).toBeLessThanOrEqual(inside.y + 1e-9)
      }
      // No two rooms overlap.
      for (const a of seats) for (const b of seats) {
        if (a === b) continue
        const apart = Math.abs(a.at.x - b.at.x) >= (a.room.x + b.room.x) / 2 - 1e-9 || Math.abs(a.at.y - b.at.y) >= (a.room.y + b.room.y) / 2 - 1e-9
        expect(apart, `${a.name} ${b.name}`).toBe(true)
      }
      tray.dispose()
    }
  })

  it('draws what lies in a place as large as the place allows, whatever its own size: a pen, a lighter, a seal', () => {
    const tray = makeTray(lent, { places: 9 })
    const seat = tray.seats[0]!
    // A guest's own room, each in its own units, from long and thin to round.
    for (const guest of [{ x: 15.2, y: 8.1, z: 1.9 }, { x: 4.2, y: 6.4, z: 1.6 }, { x: 2.2, y: 2.2, z: 0.6 }]) {
      const frame = seatFrame(seat, guest)
      const drawn = { x: guest.x * frame.size, y: guest.y * frame.size }
      expect(drawn.x).toBeLessThanOrEqual(seat.room.x + 1e-9)
      expect(drawn.y).toBeLessThanOrEqual(seat.room.y + 1e-9)
      // It fills the place one way or the other: never left small.
      expect(Math.max(drawn.x / seat.room.x, drawn.y / seat.room.y)).toBeCloseTo(1, 9)
      expect(anchorWidth(seat, guest)).toBeCloseTo(drawn.x, 9)
      // Its underside lies on the floor.
      expect(frame.at.z - (guest.z / 2) * frame.size).toBeCloseTo(seat.at.z, 9)
    }
    tray.dispose()
  })

  it('takes what its line says, by word and by role; an empty line takes anything', () => {
    expect(trayTakes(TRAY_TAKES)).toEqual({ words: ['cut', 'light', 'ashtray', 'pairing'], roles: ['tool'] })
    expect(trayTakes('')).toEqual({})
    expect(trayTakes('  Seal, cigar ;;  %%% ')).toEqual({ words: ['cigar'], roles: ['seal'] })
    const tray = makeTray(lent)
    const seat = tray.seats[0]!
    expect(seatTakes(seat, { word: 'pen', role: 'tool' })).toBe(true)
    for (const word of ['cut', 'light', 'ashtray', 'pairing']) expect(seatTakes(seat, { word, role: 'prop' }), word).toBe(true)
    expect(seatTakes(seat, { word: 'cutter', role: 'prop' })).toBe(false)
    expect(seatTakes(seat, { word: 'flavour', role: 'seal' })).toBe(false)
    expect(seatTakes(seat, { word: 'header', role: 'header' })).toBe(false)
    // Told to take anything, it takes anything, and the node is not made again for it.
    const node = tray.node.children[0]
    tray.set({ takes: '' })
    expect(tray.node.children[0]).toBe(node)
    expect(seatTakes(tray.seats[0]!, { word: 'flavour', role: 'seal' })).toBe(true)
    expect(tray.seats[0]!.words).toBeUndefined()
    expect(tray.seats[0]!.roles).toBeUndefined()
    tray.dispose()
  })

  it('is told its places are filled and emptied; a place it no longer has is no longer held', () => {
    const tray = makeTray(lent, { places: 9 })
    tray.seated!('place-1', 'pen')
    tray.seated!('place-9', 'cutter')
    tray.seated!('nowhere', 'lighter')
    expect([...tray.holding.entries()]).toEqual([['place-1', 'pen'], ['place-9', 'cutter']])
    tray.seated!('place-1', null)
    expect([...tray.holding.keys()]).toEqual(['place-9'])
    // Set to fewer places, the ninth is gone, and so is what it held.
    const was = tray.extent
    tray.set({ places: 3 })
    expect(tray.seats.map(seat => seat.name)).toEqual(['place-1', 'place-2', 'place-3'])
    expect(tray.holding.size).toBe(0)
    expect(tray.extent.x * tray.extent.y).toBeLessThan(was.x * was.y)
    // Set to pen places, it is made again slim, and keeps what its places still hold.
    tray.seated!('place-2', 'pen')
    const wide = tray.extent
    tray.set({ place: 'pen' })
    expect(tray.layout.place).toBe('pen')
    expect(tray.extent.y).toBeLessThan(wide.y)
    expect([...tray.holding.keys()]).toEqual(['place-2'])
    tray.dispose()
  })
})

// ── its shape and its label ───────────────────────────────────────────

describe('the tray\'s shape', () => {
  it('is a shallow dish whose lip rolls up over its floor and stands on the desk below it', () => {
    expect(TRAY_LIP[0]!.z).toBe(-TRAY.below)
    expect(Math.max(...TRAY_LIP.map(point => point.z))).toBe(TRAY.above)
    expect(TRAY_LIP[TRAY_LIP.length - 1]).toEqual({ inward: TRAY.rim, z: 0 })
    const { rim, floor } = trayArrays(40, 25, 6)
    expect(rim.indices.length % 3).toBe(0)
    expect(floor.indices.length % 3).toBe(0)
    // The floor is flat at z = 0 and faces up.
    for (let k = 2; k < floor.positions.length; k += 3) expect(floor.positions[k]).toBe(0)
    for (let k = 2; k < floor.normals.length; k += 3) expect(floor.normals[k]).toBe(1)
    // Nothing of it reaches past its outline.
    for (let k = 0; k < rim.positions.length; k += 3) {
      expect(Math.abs(rim.positions[k]!)).toBeLessThanOrEqual(20 + 1e-6)
      expect(Math.abs(rim.positions[k + 1]!)).toBeLessThanOrEqual(12.5 + 1e-6)
    }
  })

  it('writes its label on a slip tucked under its lip, and takes the room for it; with none, no slip', () => {
    const bare = makeTray(lent, { places: 4 })
    const labelled = makeTray(lent, { places: 4, label: 'Tools' })
    expect(meshesOf(bare.node).some(mesh => mesh.label === 'journal:tray:slip')).toBe(false)
    const slip = meshesOf(labelled.node).find(mesh => mesh.label === 'journal:tray:slip')!
    expect(slip).toBeDefined()
    expect(labelled.extent.y).toBeGreaterThan(bare.extent.y)
    expect(labelled.extent.x).toBe(bare.extent.x)
    // It lies in front of the tray, partly under its lip.
    const layout = labelled.layout
    const tall = Math.max(TRAY_SLIP.least, Math.min(TRAY_SLIP.most, layout.length * TRAY_SLIP.share))
    expect(slip.position.y + tall / 2).toBeGreaterThan(-layout.width / 2)
    expect(slip.position.y - tall / 2).toBeLessThan(-layout.width / 2)
    // A label set later makes the slip; a label cleared takes it away.
    bare.set({ label: 'Pens' })
    expect(meshesOf(bare.node).some(mesh => mesh.label === 'journal:tray:slip')).toBe(true)
    bare.set({ label: '' })
    expect(meshesOf(bare.node).some(mesh => mesh.label === 'journal:tray:slip')).toBe(false)
    bare.dispose()
    labelled.dispose()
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

/** The scene handle as far as the tray asks: the tier, the look, and being told of a change. */
function standInScene(over: Partial<Record<'anchor' | 'level' | 'tier' | 'calm' | 'look', unknown>> = {}) {
  const listeners = new Set<() => void>()
  const fields: Record<string, unknown> = { anchor: 'tool', level: 0, tier: 'low', calm: false, look: LOOK, ...over }
  const scene = {
    version: 5,
    word: 'tray',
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

describe('the tray, made', () => {
  it('is made, stepped, set to every fixture and back, and let go twice, when lent the libraries', () => {
    expect(conformDecor(trayDecor, trayFixtures, { context: lent })).toEqual([])
    expect(conformDecor(trayDecor, trayFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(trayDecor, trayFixtures, { context: { ...lent, scene: standInScene({ tier: 'high', look: EVENING_LOOK }).scene } })).toEqual([])
  }, 120_000)

  it('is lined as the tile says: its floor is leather, cedar or paper; its lip is always leather', () => {
    for (const lining of TRAY_LININGS) {
      const tray = makeTray(lent, { lining })
      const meshes = meshesOf(tray.node)
      const lip = meshes.find(mesh => mesh.label === 'journal:tray:lip')!.material
      const floor = meshes.find(mesh => mesh.label === 'journal:tray:floor')!.material
      expect(lip.label).toMatch(/^journal:leather:tan:/)
      expect(floor.label).toMatch(lining === 'leather' ? /^journal:leather:tan:/ : lining === 'cedar' ? /^journal:wood:pale:/ : /^journal:paper:fibre:/)
      tray.dispose()
    }
  })

  it('is made again when its tier or its look changes, and its seats stay where they were', () => {
    const { scene, change, listeners } = standInScene()
    const tray = makeTray({ ...lent, scene }, { places: 9 })
    const body = tray.node.children[0]
    const seats = tray.seats
    change({ anchor: 'shelf' })
    expect(tray.node.children[0]).toBe(body)
    change({ tier: 'mid' })
    expect(tray.node.children[0]).not.toBe(body)
    expect((body as unknown as Node3D).destroyed).toBeGreaterThan(0)
    expect(tray.seats).toEqual(seats)
    change({ look: EVENING_LOOK })
    expect(tray.node.children.length).toBe(1)
    tray.dispose()
    expect(listeners.size).toBe(0)
  })

  it('is not a control: no acts, not carried off, and a press is only the press', () => {
    const tray = makeTray(lent)
    expect(tray.acts).toEqual([])
    expect(tray.portable).toBe(false)
    expect(tray.tap).toBeUndefined()
    expect(tray.rest).toEqual({ yaw: 0, pitch: 0, sway: 0 })
    tray.dispose()
  })

  it('lets go of everything it made, once, however often it is told to', () => {
    const tray = makeTray(lent, { places: 20, label: 'Tools', lining: 'cedar' })
    tray.set({ places: 9 })
    const node = tray.node as unknown as Node3D
    tray.dispose()
    tray.dispose()
    expect(node.destroyed).toBe(1)
    expect(madeThings.filter(thing => thing.destroyed === 0)).toEqual([])
    // Gone, it does nothing.
    tray.seated!('place-1', 'pen')
    tray.set({ places: 3 })
    expect(tray.holding.size).toBe(0)
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('the tray\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the tray uses, every lining and kind of place, and nothing more, all under journal.tray', () => {
    const used = [
      TRAY_KEYS.label, TRAY_KEYS.hint,
      ...TRAY_LININGS.map(lining => trayChoiceKey('lining', lining)),
      ...TRAY_PLACE_KINDS.map(place => trayChoiceKey('place', place)),
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.tray.')).toBe(true)
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of used) expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
    }
    // Never a bare key.
    expect(trayWord(TRAY_KEYS.label, key => key)).toBe('Tray')
    expect(trayWord(TRAY_KEYS.label, key => WORDS['ja']![key] ?? key)).toBe(WORDS['ja']![TRAY_KEYS.label])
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

describe('the tray\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>
  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('offers the word with its role, and brings the tray only when the registry is asked to', async () => {
    await import('./tray.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['tray'])
    expect(registry.roleOf('tray')).toBe('prop')
    expect(registry.named('tray')).toBeUndefined()
    const [brought] = await registry.load(['tray'])
    expect(brought?.name).toBe('tray')
    expect(registry.named('tray')).toBe(brought)
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./tray.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.TrayDecorDrone)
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

describe('the tray\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['tray.drone.ts', 'tray-decor.ts', 'tray.fixtures.ts', 'tray.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the tray\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'tray.drone.ts'), 'utf8')
    expect(loadedAtLoad(bee).sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./tray-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact, and no renderer at load', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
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

