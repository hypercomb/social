// revolucionstyle.com/decor/artifacts/drawer/drawer.spec.ts
//
// THE DRAWER, AS AN ARTIFACT DIRECTORY (W3-R09). It states what the contract
// asks (a role, a schema, a depth, a still, fixtures) and conforms; it
// offers one seat per place, each a room large enough that what lies there
// is drawn at a readable size, rows deep and up to `across` (three as it
// comes) across, the rest on later pages; shut, its places lie inside the
// case under its top, where nothing of them shows, and pulled out they lie
// in the drawer, which comes out over the depth time (at once with less
// motion asked for), the case giving way behind so the whole keeps to its
// room; a press on its front pulls it out or pushes it in, a press on its
// case pulls it out and never shuts it, a press beside what it holds is
// nothing; a brass tab a page, each a finger's press on a phone, turns to
// its page, and its acts turn forward and back; a turn asked for when its
// pages are cut short lands on a page it has; it reports the page that
// shows, so a second making shows it too; with no label it has no card;
// one press in from the room it stands pulled out; its
// words are a sound fragment in every locale; its bee offers the word with
// its role and brings the drawer only when the registry is asked to; and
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
import { DRAWER_CRACK, DRAWER_SCHEMA, drawerAt, drawerDecor, drawerLeaf, drawerTakes, makeDrawer, type DrawerInstance } from './drawer-decor.js'
import {
  DRAWER, DRAWER_ACROSS, DRAWER_CASE_TOP, DRAWER_COLUMNS_MOST, DRAWER_LINING_TOP, DRAWER_PLACES_MOST, DRAWER_WALL_TOP,
  drawerLayout, frameSlabs, tabSlabs,
} from './drawer-shape.js'
import { drawerFixtures } from './drawer.fixtures.js'
import { DRAWER_KEYS, drawerWord } from './drawer-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/DrawerDecorDrone'
const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words
const WORD_ASKED = 'drawer'

/** The counts the contact sheet holds. */
const SHEET = [3, 9, 20] as const

// jsdom has canvases and no WebGL: the device is asked, and has nothing
// optional, and no picture is painted.
beforeEach(() => {
  madeThings = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
})
afterEach(() => { vi.restoreAllMocks() })

// ── what it states ────────────────────────────────────────────────────

describe('the drawer', () => {
  it('states its role, its schema, its depth and its still, and conforms with its fixtures', () => {
    expect(drawerDecor.name).toBe('drawer')
    // The contract has no holder role: a holder stands where a prop stands.
    expect(drawerDecor.role).toBe('prop')
    expect(decorRole(drawerDecor)).toBe('prop')
    expect(drawerDecor.depth).toBe('drawer')
    expect(Object.keys(drawerDecor.schema).sort()).toEqual(['across', 'label', 'leaf', 'open', 'places', 'rows', 'takes'])
    expect(decorDefaults(DRAWER_SCHEMA)).toEqual({ places: 12, rows: 2, across: DRAWER_ACROSS, label: '', open: false, leaf: 0, takes: '' })
    expect(DRAWER_ACROSS).toBe(3)
    expect(conformDecor(drawerDecor, drawerFixtures)).toEqual([])
  })

  it('shows a label, pulled out, more than one page and each count of the contact sheet in its fixtures', () => {
    const shown = drawerFixtures.map(fixture => ({ ...decorDefaults(DRAWER_SCHEMA), ...fixture.props }))
    for (const count of SHEET) expect(shown.some(props => props.places === count), String(count)).toBe(true)
    expect(shown.some(props => props.label !== '')).toBe(true)
    expect(shown.some(props => props.open)).toBe(true)
    expect(shown.some(props => drawerLayout(props.places, props.rows, props.across).pages > 1)).toBe(true)
    expect(shown.some(props => props.across !== DRAWER_ACROSS)).toBe(true)
  })
})

// ── its places and its pages ──────────────────────────────────────────

describe('the drawer\'s places', () => {
  it('lie rows deep and up to as many across as it is told (three as it comes), the rest on later pages, each page\'s last row centred', () => {
    for (let count = 1; count <= DRAWER_PLACES_MOST; count++) for (let across = 1; across <= DRAWER_COLUMNS_MOST; across++) {
      for (let rows = 1; rows <= 6; rows++) {
        const layout = drawerLayout(count, rows, across)
        expect(layout.cells.length).toBe(count)
        expect(layout.columns).toBeLessThanOrEqual(across)
        expect(layout.rows).toBeLessThanOrEqual(rows)
        expect(layout.pages).toBe(Math.ceil(count / layout.perPage))
        for (let page = 0; page < layout.pages; page++) {
          const on = layout.cells.filter(cell => cell.page === page)
          expect(on.length).toBeGreaterThan(0)
          expect(on.length).toBeLessThanOrEqual(layout.perPage)
          for (const cell of on) {
            expect(Math.abs(cell.x) + DRAWER.cell / 2).toBeLessThanOrEqual(layout.inside.x / 2 + 1e-9)
            expect(Math.abs(cell.y) + DRAWER.cell / 2).toBeLessThanOrEqual(layout.inside.y / 2 + 1e-9)
          }
          const last = Math.min(...on.map(cell => cell.y))
          expect(Math.abs(on.filter(cell => cell.y === last).reduce((sum, cell) => sum + cell.x, 0))).toBeLessThan(1e-9)
        }
      }
    }
    expect(SHEET.map(count => drawerLayout(count, 2)).map(layout => [layout.columns, layout.rows, layout.pages])).toEqual([[2, 2, 1], [3, 2, 2], [3, 2, 4]])
    expect(SHEET.map(count => drawerLayout(count, 2, 5)).map(layout => [layout.columns, layout.rows, layout.pages])).toEqual([[2, 2, 1], [5, 2, 1], [5, 2, 2]])
    expect([drawerLayout(9, 3).columns, drawerLayout(9, 3).rows, drawerLayout(9, 3).pages]).toEqual([3, 3, 1])
    // A page asked for is a page it has.
    expect([-2, 0, 3, 9, Number.NaN].map(leaf => drawerLeaf(drawerLayout(20, 2), leaf))).toEqual([0, 0, 3, 3, 0])
  })

  it('offers a seat for every place, named by a word, its guest lying on the lining, drawn larger than itself', () => {
    for (const count of SHEET) {
      const drawer = makeDrawer(lent, { places: count, open: true })
      const seats = drawer.seats
      expect(seats.length).toBe(count)
      expect(new Set(seats.map(seat => seat.name)).size).toBe(count)
      const body = (drawer.node.children[0] as unknown as Node3D).position
      for (const seat of seats) {
        expect(seat.name).toMatch(/^[a-z][a-z0-9-]*$/)
        expect(seat.by).toEqual({ z: -1 })
        expect(seat.at.z - body.z).toBeCloseTo(DRAWER_LINING_TOP, 9)
      }
      drawer.dispose()
    }
    const drawer = makeDrawer(lent)
    const card = { x: 6, y: 4, z: 0.1 }
    const frame = seatFrame(drawer.seats[0]!, card)
    expect(card.x * frame.size).toBeCloseTo(DRAWER.cell - DRAWER.gap, 9)
    expect(frame.size).toBeGreaterThan(1)
    drawer.dispose()
  })

  it('keeps the page that shows in the drawer, out with it, and every other page inside the case, under its top', () => {
    const drawer = makeDrawer(lent, { places: 20, rows: 2, open: true })
    const body = (drawer.node.children[0] as unknown as Node3D).position
    const layout = drawer.layout
    // The case's top, from the front of where it stands, said from the node.
    const caseFront = drawerAt(layout, 1).caseY + body.y
    const showing = drawer.seats.slice(0, layout.perPage), hidden = drawer.seats.slice(layout.perPage)
    for (const seat of showing) expect(seat.at.y + seat.room.y / 2, seat.name).toBeLessThanOrEqual(caseFront + 1e-9)
    // What lies on a page that does not show is stowed: held, drawn nowhere,
    // so the second page's places never stand over the first's (W3-R10).
    expect(showing.every(seat => !seat.stowed)).toBe(true)
    expect(hidden.every(seat => seat.stowed === true)).toBe(true)
    for (const seat of hidden) {
      expect(seat.at.y - seat.room.y / 2, seat.name).toBeGreaterThanOrEqual(caseFront - 1e-9)
      expect(seat.at.z - body.z).toBeLessThan(DRAWER_CASE_TOP - DRAWER.case.top)
    }
    drawer.dispose()
  })

  it('takes anything as it comes, and what its line says when it says something', () => {
    expect(drawerTakes('')).toEqual({})
    const drawer = makeDrawer(lent)
    expect(seatTakes(drawer.seats[0]!, { word: 'flavour', role: 'seal' })).toBe(true)
    drawer.set({ takes: 'card seal' })
    expect(seatTakes(drawer.seats[0]!, { word: 'card', role: 'prop' })).toBe(true)
    expect(seatTakes(drawer.seats[0]!, { word: 'flavour', role: 'seal' })).toBe(true)
    expect(seatTakes(drawer.seats[0]!, { word: 'pen', role: 'tool' })).toBe(false)
    drawer.dispose()
  })
})

// ── pulled out and pushed in ──────────────────────────────────────────

/** Where its drawer and its case stand. */
const nodesOf = (drawer: DrawerInstance): { readonly case: Node3D; readonly drawer: Node3D } => {
  const body = drawer.node.children[0] as unknown as Node3D
  const caseNode = body.children.find(child => child.label === 'journal:drawer:case-node')!
  return { case: caseNode, drawer: caseNode.children.find(child => child.label === 'journal:drawer:drawer-node')! }
}
const part = (drawer: DrawerInstance, label: string): P.Container3D =>
  meshesOf(drawer.node).find(mesh => mesh.label === `journal:drawer:${label}`) as unknown as P.Container3D

describe('the drawer, pulled out and pushed in', () => {
  it('slides out over the depth time, the case giving way behind, and in again; under the pointer it opens a crack', () => {
    const drawer = makeDrawer({ ...lent, scene: standInScene().scene })
    const nodes = nodesOf(drawer)
    drawer.update(0, 1)
    expect(drawer.out).toBe(0)
    drawer.hovered!(true)
    drawer.update(0.016, 1)
    expect(drawer.out).toBeCloseTo(DRAWER_CRACK, 9)
    drawer.hovered!(false)
    drawer.open(true)
    drawer.update(0.016, 1 + MOTION.depth / 4000)
    expect(drawer.out).toBeGreaterThan(0)
    expect(drawer.out).toBeLessThan(1)
    drawer.update(0.016, 2)
    expect(drawer.out).toBe(1)
    expect(nodes.drawer.position.y).toBeCloseTo(-drawer.layout.pull, 9)
    expect(nodes.case.position.y).toBeCloseTo(drawer.layout.pull / 2, 9)
    // The whole keeps to the room it takes, shut or out.
    const extent = drawer.extent
    drawer.open(false)
    drawer.update(0.016, 3)
    expect(drawer.out).toBe(0)
    expect(drawer.extent).toBe(extent)
    drawer.dispose()

    const calm = makeDrawer({ ...lent, scene: standInScene({ calm: true }).scene })
    calm.update(0, 1)
    calm.open(true)
    expect(calm.out).toBe(1)
    calm.dispose()
  })

  it('is pulled out and pushed in at a press on its front or its pull; its case only pulls it out; beside what it holds, a press is nothing', () => {
    const drawer = makeDrawer(lent, { places: 6 })
    for (const label of ['pull', 'front']) {
      drawer.tap!(part(drawer, label))
      expect(drawer.opened, label).toBe(true)
      drawer.tap!(part(drawer, label))
      expect(drawer.opened, label).toBe(false)
    }
    drawer.tap!(part(drawer, 'case'))
    expect(drawer.opened).toBe(true)
    // Out, a press on its case, its lining or its walls never shuts it: a
    // finger that just misses what it holds hides nothing.
    for (const label of ['case', 'lining', 'inside']) {
      drawer.tap!(part(drawer, label))
      expect(drawer.opened, label).toBe(true)
    }
    // A press on the whole, as a route with no pointer presses it, is a press on its pull.
    drawer.tap!(drawer.node)
    expect(drawer.opened).toBe(false)
    drawer.tap!(drawer.node)
    expect(drawer.opened).toBe(true)
    drawer.tap!(new Node3D() as unknown as P.Container3D)
    expect(drawer.opened).toBe(true)
    drawer.dispose()
  })

  it('turns to a page at a press on its tab, sliding in and out again, and says which page shows by its bright tab', () => {
    const drawer = makeDrawer({ ...lent, scene: standInScene().scene }, { places: 20, rows: 2, open: true })
    expect(drawer.layout.pages).toBe(4)
    expect(tabSlabs(drawer.layout).length).toBe(4)
    const tabs = meshesOf(drawer.node).filter(mesh => /^journal:drawer:tab-/.test(mesh.label))
    expect(tabs.length).toBe(4)
    const bright = tabs[0]!.material
    for (const tab of tabs.slice(1)) expect(tab.material).not.toBe(bright)
    drawer.update(0, 1)
    drawer.tap!(tabs[2] as unknown as P.Container3D)
    drawer.update(0.016, 1 + MOTION.depth / 2000 + 0.001)
    expect(drawer.out).toBe(0)
    drawer.update(0.016, 1 + MOTION.depth / 2000 + 0.002)
    expect(drawer.leaf).toBe(2)
    drawer.update(0.016, 3)
    expect(drawer.out).toBe(1)
    expect(drawer.opened).toBe(true)
    expect(tabs[2]!.material).toBe(bright)
    expect(tabs[0]!.material).not.toBe(bright)
    // The third page's places are out in the drawer now, the first's inside.
    const front = drawer.seats[2 * drawer.layout.perPage]!, back = drawer.seats[0]!
    expect(front.at.y).toBeLessThan(back.at.y)
    // Forward and back, and round.
    drawer.next()
    drawer.update(0.016, 5)
    drawer.update(0.016, 7)
    expect(drawer.leaf).toBe(3)
    drawer.next()
    drawer.update(0.016, 9)
    drawer.update(0.016, 11)
    expect(drawer.leaf).toBe(0)
    drawer.previous()
    drawer.update(0.016, 13)
    drawer.update(0.016, 15)
    expect(drawer.leaf).toBe(3)
    // Its tab pressed while it is shut: it comes out at that page.
    drawer.open(false)
    drawer.update(0.016, 17)
    drawer.tap!(tabs[1] as unknown as P.Container3D)
    expect(drawer.opened).toBe(true)
    expect(drawer.leaf).toBe(1)
    drawer.dispose()
  })

  it('has a tab a finger can press on a phone: 2.75rem each way where the drawer is drawn across a 375 px screen', () => {
    // Laid across a phone as a holder is (W3-R09's contact sheet): nine tenths of 375 px.
    for (const places of [12, 20, 30]) {
      const drawer = makeDrawer(lent, { places, rows: 2 })
      const pxPerCm = (375 * 0.92) / drawer.extent.x
      const tabs = tabSlabs(drawer.layout)
      expect(drawer.layout.pages).toBeLessThanOrEqual(5)
      for (const tab of tabs) {
        expect((tab.x1 - tab.x0) * pxPerCm, `${places}`).toBeGreaterThanOrEqual(44)
        expect((tab.y1 - tab.y0) * pxPerCm, `${places}`).toBeGreaterThanOrEqual(44)
      }
      // Tabs, and the label's frame behind them, lie on the case's top, inside it.
      const frame = frameSlabs(drawer.layout)
      for (const slab of [...tabs, ...frame.edges]) {
        expect(Math.abs(slab.x0)).toBeLessThanOrEqual(drawer.layout.caseLength / 2 - DRAWER.case.side)
        expect(slab.y1).toBeLessThanOrEqual(drawer.layout.caseDepth - DRAWER.case.back)
        if (tabs.length) expect(frame.edges[0]!.y0).toBeGreaterThanOrEqual(Math.max(...tabs.map(tab => tab.y1)))
      }
      drawer.dispose()
    }
  })

  it('offers its acts by name: pull out or push in, and the page before and the next where it has more than one, ready only when out', () => {
    const one = makeDrawer(lent, { places: 3 })
    expect(one.acts!.map(act => act.key)).toEqual([DRAWER_KEYS.open])
    one.acts![0]!.run()
    expect(one.opened).toBe(true)
    expect(one.acts!.map(act => act.key)).toEqual([DRAWER_KEYS.shut])
    one.dispose()
    const many = makeDrawer(lent, { places: 30, rows: 1 })
    const acts = many.acts!
    expect(acts.map(act => act.key)).toEqual([DRAWER_KEYS.open, DRAWER_KEYS.previous, DRAWER_KEYS.next])
    expect(acts[1]!.ready!()).toBe(false)
    expect(acts[2]!.ready!()).toBe(false)
    acts[0]!.run()
    expect(many.acts![2]!.ready!()).toBe(true)
    many.acts![2]!.run()
    many.update(0.016, 5)
    many.update(0.016, 7)
    expect(many.leaf).toBe(1)
    many.acts![1]!.run()
    many.update(0.016, 9)
    many.update(0.016, 11)
    expect(many.leaf).toBe(0)
    many.dispose()
  })

  it('lands a turn on a page it still has when its pages are cut short while it turns', () => {
    const drawer = makeDrawer({ ...lent, scene: standInScene().scene }, { places: 20, rows: 2, open: true })
    drawer.update(0, 1)
    drawer.turnTo(3)
    drawer.update(0.016, 1 + MOTION.depth / 4000)
    drawer.set({ places: 4 })
    expect(drawer.layout.pages).toBe(1)
    drawer.update(0.016, 3)
    drawer.update(0.016, 5)
    expect(drawer.leaf).toBe(0)
    expect(drawer.out).toBe(1)
    // Every place it has lies out in the drawer, none left inside the case.
    const caseFront = drawerAt(drawer.layout, 1).caseY + (drawer.node.children[0] as unknown as Node3D).position.y
    for (const seat of drawer.seats) expect(seat.at.y + seat.room.y / 2, seat.name).toBeLessThanOrEqual(caseFront + 1e-9)
    // Cut to fewer pages, but not one: it lands on the last it has.
    const many = makeDrawer({ ...lent, scene: standInScene().scene }, { places: 20, rows: 2, open: true })
    many.update(0, 1)
    many.turnTo(3)
    many.update(0.016, 1 + MOTION.depth / 4000)
    many.set({ places: 14 })
    many.update(0.016, 3)
    many.update(0.016, 5)
    expect(many.layout.pages).toBe(3)
    expect(many.leaf).toBe(2)
    drawer.dispose()
    many.dispose()
  })

  it('reports what it shows now: pulled out, and the page that shows, so a second making shows the same', () => {
    const drawer = makeDrawer(lent, { places: 20, rows: 2 })
    expect(drawer.showing).toMatchObject({ open: false, leaf: 0 })
    drawer.tap!(part(drawer, 'pull'))
    drawer.turnTo(2)
    expect(drawer.showing).toMatchObject({ open: true, leaf: 2, places: 20 })
    const again = makeDrawer(lent, drawer.showing as never)
    expect(again.opened).toBe(true)
    expect(again.leaf).toBe(2)
    // Its tile may say where it opens; past its last page, its last.
    expect(makeDrawer(lent, { places: 20, rows: 2, leaf: 9 }).leaf).toBe(3)
    again.set({ leaf: 1 })
    expect(again.showing).toMatchObject({ leaf: 1 })
    again.update(0.016, 5)
    again.update(0.016, 7)
    expect(again.leaf).toBe(1)
    // Pushed in while it turns, it lands where it was going.
    again.turnTo(3)
    again.open(false)
    expect(again.leaf).toBe(3)
    drawer.dispose()
    again.dispose()
  })

  it('stands pulled out one press in from the room, and as its tile says', () => {
    const { scene, change } = standInScene({ level: 1 })
    const deep = makeDrawer({ ...lent, scene })
    expect(deep.opened).toBe(true)
    change({ level: 0 })
    expect(deep.opened).toBe(false)
    deep.set({ open: true })
    expect(deep.opened).toBe(true)
    deep.dispose()
    expect(makeDrawer(lent, { open: true }).opened).toBe(true)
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


describe('the drawer, made', () => {
  it('is made, stepped, set to every fixture and back, and let go twice, when lent the libraries', () => {
    expect(conformDecor(drawerDecor, drawerFixtures, { context: lent })).toEqual([])
    expect(conformDecor(drawerDecor, drawerFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(drawerDecor, drawerFixtures, { context: { ...lent, scene: standInScene({ tier: 'high', look: EVENING_LOOK, calm: true, level: 1 }).scene } })).toEqual([])
  }, 120_000)

  it('has no card with no label: nothing on it waits to be written in', () => {
    const bare = makeDrawer(lent, { places: 20, rows: 2 })
    expect(meshesOf(bare.node).some(mesh => mesh.label === 'journal:drawer:card' || mesh.label === 'journal:drawer:frame')).toBe(false)
    bare.set({ label: 'Moments' })
    expect(meshesOf(bare.node).some(mesh => mesh.label === 'journal:drawer:card')).toBe(true)
    bare.set({ label: '  ' })
    expect(meshesOf(bare.node).some(mesh => mesh.label === 'journal:drawer:card')).toBe(false)
    bare.dispose()
  })

  it('is cut wood: its case\'s top bevelled with a moulded lip along its front, its front bevelled', () => {
    const drawer = makeDrawer(lent)
    const arrays = (label: string) => (meshesOf(drawer.node).find(mesh => mesh.label === `journal:drawer:${label}`)!.geometry.arrays as { indices: Uint32Array; positions: Float32Array })
    // Bevelled, a slab is ten faces: its two sides and its lip are, its back and top are not.
    expect(arrays('case').indices.length).toBe(3 * 60 + 2 * 36)
    expect(arrays('front').indices.length).toBe(60)
    // The lip stands proud of the top and reaches past the front.
    const z = [] as number[], y = [] as number[]
    for (let k = 0; k < arrays('case').positions.length; k += 3) { y.push(arrays('case').positions[k + 1]!); z.push(arrays('case').positions[k + 2]!) }
    expect(Math.max(...z)).toBeCloseTo(DRAWER_CASE_TOP + DRAWER.lip.rise, 5)
    expect(Math.min(...y)).toBeCloseTo(-DRAWER.lip.over, 5)
    drawer.dispose()
  })

  it('is a honey case over a pale drawer lined with paper, its pull, frame and tabs brass', () => {
    const drawer = makeDrawer(lent, { places: 20, rows: 2, label: 'Moments' })
    const material = (label: string): string => meshesOf(drawer.node).find(mesh => mesh.label === `journal:drawer:${label}`)!.material.label
    expect(material('case')).toMatch(/^journal:wood:honey:/)
    expect(material('front')).toMatch(/^journal:wood:honey:/)
    expect(material('inside')).toMatch(/^journal:wood:pale:/)
    expect(material('lining')).toMatch(/^journal:paper:fibre:/)
    expect(material('pull')).toMatch(/^journal:brass:bright:/)
    expect(material('frame')).toMatch(/^journal:brass:bright:/)
    expect((meshesOf(drawer.node).find(mesh => mesh.label === 'journal:drawer:card')!.material as unknown as Made).options['label']).toBe('journal:drawer:card')
    expect(material('tab-1')).toMatch(/^journal:brass:bright:/)
    expect(material('tab-2')).toMatch(/^journal:brass:shade:/)
    // Its case stands over its drawer's walls; its front stands over its case's top-less foot.
    expect(DRAWER_CASE_TOP - DRAWER.case.top).toBeGreaterThan(DRAWER_WALL_TOP)
    drawer.dispose()
  })

  it('is made again when its tier or its look changes, keeping what it holds, how far out it is and its page', () => {
    const { scene, change, listeners } = standInScene()
    const drawer = makeDrawer({ ...lent, scene }, { places: 20, rows: 2, open: true })
    drawer.seated!('place-3', 'flavour')
    drawer.next()
    drawer.update(0.016, 5)
    drawer.update(0.016, 7)
    const body = drawer.node.children[0]
    change({ tier: 'mid' })
    expect(drawer.node.children[0]).not.toBe(body)
    expect(drawer.node.children.length).toBe(1)
    expect(drawer.opened).toBe(true)
    expect(drawer.leaf).toBe(1)
    expect([...drawer.holding.keys()]).toEqual(['place-3'])
    expect(drawer.layout.columns).toBe(DRAWER_ACROSS)
    drawer.set({ across: 5 })
    expect(drawer.layout.columns).toBe(5)
    expect(drawer.leaf).toBe(1)
    drawer.set({ places: 2 })
    expect(drawer.holding.size).toBe(0)
    expect(drawer.leaf).toBe(0)
    drawer.dispose()
    expect(listeners.size).toBe(0)
  })

  it('is not carried off, and looks straight down as the desk does', () => {
    const drawer = makeDrawer(lent)
    expect(drawer.portable).toBe(false)
    expect(drawer.rest).toEqual({ yaw: 0, pitch: 0, sway: 0 })
    drawer.dispose()
  })

  it('lets go of everything it made, once, however often it is told to', () => {
    const drawer = makeDrawer(lent, { places: 20, label: 'Kept', open: true })
    drawer.set({ places: 9, rows: 3 })
    const node = drawer.node as unknown as Node3D
    drawer.dispose()
    drawer.dispose()
    expect(node.destroyed).toBe(1)
    expect(madeThings.filter(thing => thing.destroyed === 0)).toEqual([])
    drawer.seated!('place-1', 'flavour')
    drawer.tap!(node as unknown as P.Container3D)
    expect(drawer.acts).toEqual([])
    expect(drawer.seats).toEqual([])
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('the drawer\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the drawer uses and nothing more, all under journal.drawer', () => {
    const used = Object.values(DRAWER_KEYS).sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.drawer.')).toBe(true)
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of used) expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
    }
    expect(drawerWord(DRAWER_KEYS.open, key => key)).toBe('Pull the drawer out')
    expect(drawerWord(DRAWER_KEYS.next, key => WORDS['de']![key] ?? key)).toBe(WORDS['de']![DRAWER_KEYS.next])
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

describe('the drawer\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>
  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('offers the word with its role, and brings the drawer only when the registry is asked to', async () => {
    await import('./drawer.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['drawer'])
    expect(registry.roleOf('drawer')).toBe('prop')
    expect(registry.named('drawer')).toBeUndefined()
    const [brought] = await registry.load(['drawer'])
    expect(brought?.name).toBe('drawer')
    expect(registry.named('drawer')).toBe(brought)
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./drawer.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.DrawerDecorDrone)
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

describe('the drawer\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['drawer.drone.ts', 'drawer-decor.ts', 'drawer.fixtures.ts', 'drawer.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the drawer\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'drawer.drone.ts'), 'utf8')
    expect(loadedAtLoad(bee).sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./drawer-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact, and no renderer at load', () => {
    const sdrawers = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(sdrawers).toEqual([])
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

