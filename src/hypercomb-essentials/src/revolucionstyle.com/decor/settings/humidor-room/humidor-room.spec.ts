// revolucionstyle.com/decor/settings/humidor-room/humidor-room.spec.ts
//
// THE HUMIDOR ROOM (W3-03). It conforms (CT1 `conformSetting`), with and
// without the libraries lent to draw its furniture; it is called by a word
// said in every locale the shell ships; it holds no colour of its own; its
// look is the base look with two colours warmed toward the cedar, every
// pairing the look measures still holding, so its picture in the chooser is
// its own; its light is the look's window from the upper left, a warm fill
// well under it, a faint rim, the desk's air, every lamp a colour of the
// look by name; the composition is jwize's (the header in the middle, the
// cigar on its left on the line of its words, the sheet below, the pen and
// the stamp on the right), with the seals' box and the tools' tray on the
// table and the drawer in the cabinet's bay, and what no holder takes in
// the pigeonholes, one to a hole; who sits where is the layout's own rule
// (scene/seams/layout.ts), measured here on the room; the camera fitted to
// it keeps the header in the middle and the cabinet whole; and its
// furniture (the walk-in's boards, the table, the cabinet) is made, drawn at
// every size from its first step, its shadows soft and under all of what
// throws them, inside its budget, and let go twice with nothing left
// behind. The stills (.tmp/W3-03/) show it drawn.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_ANCHORS, DECOR_REGISTRY_KEY, DECOR_ROLES, DECOR_SHELF, DecorRegistry, conformSetting,
  type DecorAnchor, type DecorContext, type DecorRole, type DecorSeat,
} from '../../kit/decor.js'
import {
  KEY_FROM, LOOK, LOOK_PAIRS, MATERIAL_TINT, SHEET_FLOOR, contrast, isHex, luminance as luminanceOf, lookWith, toNumber, type LookToken,
} from '../../look/journal-look.js'
import { lightRig } from '../../look/light.js'
import { STAGE_FOV, WORLD_PER_METRE, anchorPoint, anchorWidth, onSurface, pageLens, roomLens, type StageArrival, type StageBox } from '../../stage/stage-room.js'
import { penRoom } from '../../artifacts/pen/pen-shape.js'
import { CIGAR_DEFAULT_VITOLA, cigarExtent, cigarMeasure } from '../../artifacts/cigar/cigar-shapes.js'
import { HUMIDOR_EXTENT, inchesOf } from '../../artifacts/humidor/humidor-decor.js'
import { sceneLayout, type RoomPlacesAsked } from '../../scene/seams/layout.js'
import { arrangedRoom, settingRoom } from '../pick/setting-rooms.js'
import { roomColours } from '../pick/setting-picture.js'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import {
  HUMIDOR_EXPOSURE, HUMIDOR_HELD, HUMIDOR_HOLDER_ROOM, HUMIDOR_HOLDS, HUMIDOR_LIGHT, HUMIDOR_LOOK, HUMIDOR_PILE, HUMIDOR_ROOM_LABEL_KEY, HUMIDOR_ROOM_NAME,
  humidorRoom,
} from './humidor-room.js'
import { HUMIDOR_ROSTER_IN_DRAWER, HUMIDOR_ROSTER_UNHELD, HUMIDOR_SHEET_READING, humidorRoomFixtures } from './humidor-room.fixtures.js'
import {
  BOARD_OFF_BACK, CABINET_WOOD, FURNITURE_SHADOW, HUMIDOR_CABINET, HUMIDOR_FLOOR, HUMIDOR_TABLE, TABLE_WOOD, cabinetHoles, cabinetPieces, cabinetShades,
  furnitureReach, furnitureShadow, makeHumidorScenery, paintFloor, paintTableTop, tablePieces, tableTop, type BoardsPicture, type FurniturePiece,
} from './humidor-scenery.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

/** The source files of this directory, specs left out. */
const sourcesHere = (): string[] => readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts')).map(name => join(here, name))
/** Code with its comments taken out. */
const code = (path: string): string => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const u = WORLD_PER_METRE
const room = humidorRoom
const anchors = room.anchors
const holes = cabinetHoles(HUMIDOR_CABINET)

/** The shapes the artifacts state for themselves (`extent`), in centimetres,
 *  as the daylight desk's spec measures them: the header, the default
 *  cigar lying down, the scroll, a seal, the pen bare, the stamp with its
 *  card, the box of nine seals with its lid's room, the tray of four tools,
 *  and the drawer of twelve shut with the room it is pulled out into
 *  (measured on the drawer as it comes, .tmp/W3-03/drawer-extent.mts). */
const EXTENT = {
  header: { x: 17, y: 5 },
  cigar: cigarExtent(cigarMeasure(CIGAR_DEFAULT_VITOLA)),
  scroll: { x: 13, y: 13.6 },
  seal: { x: 2.2, y: 2.2 },
  pen: penRoom().extent,
  stamp: { x: 6.6, y: 11.4 },
  box: { x: 27.3, y: 31 },
  tray: { x: 35.4, y: 25 },
  drawer: { x: 32.75, y: 43.5 },
}
/** A seal's room in a labelled place of the box, in centimetres. */
const BOX_SEAL_ROOM = 4.2
/** How much of the drawer's height its case takes, shut: the rest is the
 *  room it is pulled out into. */
const DRAWER_CASE = 0.54

/** A place in the room, in metres. */
interface Place { readonly what: string; readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
const placeOf = (what: string, anchor: DecorAnchor, index = 0): Place => {
  const at = anchorPoint(anchor, index)
  return { what, left: at.x - anchor.room.x / 2, right: at.x + anchor.room.x / 2, bottom: at.y - anchor.room.y / 2, top: at.y + anchor.room.y / 2 }
}
/** Where a thing of this shape is drawn at an anchor's place. */
const drawnAt = (what: string, anchor: DecorAnchor, extent: { x: number; y: number }, index = 0): Place => {
  const at = anchorPoint(anchor, index)
  const wide = anchorWidth(anchor, extent), tall = wide * (extent.y / extent.x)
  return { what, left: at.x - wide / 2, right: at.x + wide / 2, bottom: at.y - tall / 2, top: at.y + tall / 2 }
}
/** The drawer's case, shut, where it stands. */
const drawerCase = (): Place => {
  const whole = drawnAt('drawer', anchors.prop, EXTENT.drawer, 2)
  const middle = (whole.bottom + whole.top) / 2, half = ((whole.top - whole.bottom) * DRAWER_CASE) / 2
  return { ...whole, bottom: middle - half, top: middle + half }
}
const over = (a: Place, b: Place): boolean => a.left < b.right - 1e-9 && b.left < a.right - 1e-9 && a.bottom < b.top - 1e-9 && b.bottom < a.top - 1e-9
const inside = (a: Place, b: { left: number; right: number; bottom: number; top: number }): boolean =>
  a.left >= b.left - 1e-9 && a.right <= b.right + 1e-9 && a.bottom >= b.bottom - 1e-9 && a.top <= b.top + 1e-9
const plan = (what: string, p: { x0: number; x1: number; y0: number; y1: number }): Place => ({ what, left: p.x0, right: p.x1, bottom: p.y0, top: p.y1 })

/** What is drawn in the composition as it opens: the header, the cigar, the
 *  sheet, the pen, the stamp, the box, the tray and the drawer shut. */
const shown = (): Place[] => [
  drawnAt('header', anchors.header, EXTENT.header),
  drawnAt('cigar', anchors['beside-header'], EXTENT.cigar),
  drawnAt('scroll', anchors.surface, EXTENT.scroll),
  drawnAt('pen', anchors.tool, EXTENT.pen),
  drawnAt('stamp', anchors.press, EXTENT.stamp),
  drawnAt('box', anchors.prop, EXTENT.box, 0),
  drawnAt('tray', anchors.prop, EXTENT.tray, 1),
  drawerCase(),
]

/** Seats, as a holder offers them. */
const seats = (count: number, take: Pick<DecorSeat, 'words' | 'roles'>): DecorSeat[] =>
  Array.from({ length: count }, (_, index) => ({ name: `place-${index + 1}`, at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, ...take }))
/** The three holders as they come (W3-R09), and the ashtray's rest. */
const HOLDER_SEATS: Record<string, DecorSeat[]> = {
  box: seats(9, { roles: ['seal'] }),
  tray: seats(4, { words: ['cut', 'light', 'ashtray', 'pairing'], roles: ['tool'] }),
  drawer: seats(12, {}),
  ashtray: seats(2, { words: ['cigar'] }),
}
const seatsOf = (name: string): readonly DecorSeat[] => HOLDER_SEATS[name] ?? []

/** The live roster with its holders, in the order the registry lists them by role. */
const ROSTER: StageArrival[] = [
  { name: 'header', role: 'header' },
  { name: 'cigar', role: 'beside-header' },
  { name: 'scroll', role: 'surface' },
  { name: 'pen', role: 'tool' },
  ...['strength', 'wrapper', 'vitola', 'burn', 'draw'].map(name => ({ name, role: 'seal' as DecorRole })),
  ...['ashtray', 'box', 'brand', 'cut', 'drawer', 'flavour', 'pairing', 'humidor', 'light', 'moment', 'ratings', 'timepiece', 'tray'].map(name => ({ name, role: 'prop' as DecorRole })),
  { name: 'sheaf', role: 'stack' },
  { name: 'stamp', role: 'press' },
  { name: 'photo', role: 'frame' },
]
const placed = (input: Partial<RoomPlacesAsked> = {}) => sceneLayout.places({ arrivals: ROSTER, anchors, holding: room, seatsOf, ...input })

/** A picture's pixels' luminances, least first. */
const luminances = (picture: BoardsPicture): number[] => {
  const out: number[] = []
  const hex = (at: number): string => `#${[0, 1, 2].map(c => picture.albedo[at + c]!.toString(16).padStart(2, '0')).join('')}`
  for (let i = 0; i < picture.size * picture.size; i++) out.push(luminanceOf(hex(i * 4)))
  return out.sort((a, b) => a - b)
}
const quantile = (sorted: number[], share: number): number => sorted[Math.floor(share * (sorted.length - 1))]!

// ── stand-in libraries, as far as the furniture asks ──────────────────

let made: { destroyed: number }[] = []
class Point3 {
  x = 0; y = 0; z = 0
  set(x: number, y = x, z = x): this { this.x = x; this.y = y; this.z = z; return this }
}
class Node3D {
  parent: Node3D | null = null
  label = ''
  visible = true
  eventMode = 'auto'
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
class Camera3D extends Node3D { fov = STAGE_FOV }
class Geometry3D {
  destroyed = 0
  constructor(readonly options: unknown) { made.push(this) }
  destroy(): void { this.destroyed++ }
}
class PlaneGeometry extends Geometry3D {}
class CubeGeometry extends Geometry3D {}
class Made {
  destroyed = 0
  label = ''
  constructor(readonly options: Record<string, unknown> = {}) { made.push(this) }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class Mesh3D extends Node3D {
  constructor(readonly options: { geometry: Geometry3D; material: Made; parent?: Node3D }) { super(options) }
}
class Texture {
  destroyed = 0
  constructor(readonly options: { source: unknown }) { made.push(this) }
  destroy(): void { this.destroyed++ }
}
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class CanvasSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}
/** The libraries as the stage lends them. No capsule is lent: a board of
 *  this room is square, and asking for one would throw. */
const lent = (screen?: { width: number; height: number }): DecorContext => ({
  pixi: { Texture, BufferImageSource, CanvasSource, Matrix },
  p3d: { Container3D: Node3D, Camera3D, Mesh3D, Geometry3D, PlaneGeometry, CubeGeometry, Material3D, PhongMaterial, FlatMaterial },
  renderer: screen ? { screen } : undefined,
}) as unknown as DecorContext

beforeEach(() => {
  made = []
  // jsdom has canvases and no WebGL: the device is asked, and has nothing optional.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
})
afterEach(() => { vi.restoreAllMocks() })

// ── the setting ───────────────────────────────────────────────────────

describe('the humidor room, as a setting', () => {
  it('conforms through its fixtures (CT1), with and without the libraries lent to draw its furniture', () => {
    expect(conformSetting(room, humidorRoomFixtures)).toEqual([])
    expect(conformSetting(room, humidorRoomFixtures, { context: lent({ width: 1440, height: 900 }) })).toEqual([])
    expect(made.length).toBeGreaterThan(0)
    expect(made.filter(thing => thing.destroyed === 0)).toEqual([])
  })

  it('is called by a word, and said through the journal\'s words in every locale the shell ships', () => {
    expect(room.name).toBe(HUMIDOR_ROOM_NAME)
    expect(room.labelKey).toBe(HUMIDOR_ROOM_LABEL_KEY)
    expect(room.label).toBe(FRAGMENT['en']?.[HUMIDOR_ROOM_LABEL_KEY])
    expect(fragmentProblems(FRAGMENT, shippedLocales(paths.catalogs))).toEqual([])
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      if (locale === 'en') continue
      for (const key of Object.keys(FRAGMENT['en']!)) expect(words[key], `${locale} ${key}`).not.toBe(FRAGMENT['en']![key])
    }
  })

  it('holds no colour of its own in any of its files', () => {
    // The look's own test for a colour literal (look/journal-look.spec.ts).
    const COLOUR = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    for (const path of sourcesHere()) expect(code(path).match(COLOUR)?.[0], path).toBeUndefined()
  })

  it('reaches into no artifact: it holds, draws and imports none', () => {
    for (const path of sourcesHere()) expect(code(path), path).not.toMatch(/from\s+['"][^'"]*\/artifacts\//)
  })

  it('has an anchor for every role of CT1 and the shelf, and no other; the room the stage is handed keeps them all', () => {
    expect(Object.keys(anchors).sort()).toEqual([...DECOR_ANCHORS].sort())
    expect(room.setOut).toEqual([...DECOR_ROLES])
    expect(Object.keys(arrangedRoom(room).anchors).sort()).toEqual([...DECOR_ANCHORS].sort())
    // Staged by the kit's light (no rig of its own), fitted to what stands.
    expect(settingRoom(room).name).toBe(HUMIDOR_ROOM_NAME)
  })

  it('keeps the sheet it was tuned on inside the bounds it is held to: paper, light, warmer than the desk and never cream', () => {
    const { luminance, warmth, bounds } = HUMIDOR_SHEET_READING
    expect(bounds.luminance.least).toBeGreaterThan(luminanceOf(SHEET_FLOOR))
    expect(luminance).toBeGreaterThanOrEqual(bounds.luminance.least)
    expect(luminance).toBeLessThanOrEqual(bounds.luminance.most)
    expect(warmth).toBeGreaterThanOrEqual(bounds.warmth.least)
    expect(warmth).toBeLessThanOrEqual(bounds.warmth.most)
    expect(room.exposure).toBe(HUMIDOR_EXPOSURE)
  })
})

describe('the humidor room\'s look', () => {
  const look = lookWith(room.look)

  it('is the base look with the far ground and the bounce warmed toward the cedar, each a colour the look would take', () => {
    expect(room.look).toBe(HUMIDOR_LOOK)
    expect(Object.keys(room.look).sort()).toEqual(['groundFar', 'lightBounce'])
    for (const [token, colour] of Object.entries(room.look)) {
      expect(isHex(colour), token).toBe(true)
      expect(look[token as LookToken], token).toBe(colour)
      expect(colour, token).not.toBe(LOOK[token as LookToken])
    }
    // Warmer: more red than blue than the base's, toward the cedar.
    const warmth = (hex: string): number => { const n = toNumber(hex); return ((n >> 16) & 255) - (n & 255) }
    expect(warmth(look.groundFar)).toBeGreaterThan(warmth(LOOK.groundFar))
    expect(warmth(look.lightBounce)).toBeGreaterThan(warmth(LOOK.lightBounce))
    // Every other colour, the ground, the plate and every ink among them, stays.
    for (const token of Object.keys(LOOK) as LookToken[]) if (!(token in room.look)) expect(look[token], token).toBe(LOOK[token])
    expect(room.ground.color).toBe('ground')
    expect(room.traits).toEqual([])
  })

  it('holds every pairing the look measures', () => {
    for (const pair of LOOK_PAIRS) expect(contrast(look[pair.ink], look[pair.on]), `${pair.ink} on ${pair.on}`).toBeGreaterThanOrEqual(pair.least)
  })

  it('is its own picture in the chooser, never the desk\'s: its desk a warmer cedar', () => {
    const desk = roomColours(LOOK), humidor = roomColours(look)
    expect(humidor.desk).not.toBe(desk.desk)
    expect(humidor.far).not.toBe(desk.far)
    const warmth = (hex: string): number => { const n = toNumber(hex); return ((n >> 16) & 255) - (n & 255) }
    expect(warmth(humidor.desk)).toBeGreaterThan(warmth(desk.desk) + 10)
  })
})

describe('the humidor room\'s light', () => {
  const light = HUMIDOR_LIGHT
  const look = lookWith(room.look)
  const rgb = (token: LookToken): [number, number, number] => {
    const n = toNumber(look[token])
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }

  it('has one key, from where the look says every key comes from, so the artifacts\' own shadows fall its way', () => {
    expect(light.key.color).toBe('lightKey')
    expect(light.key.from).toEqual({ x: KEY_FROM.x, y: KEY_FROM.y, z: KEY_FROM.z })
  })

  it('fills warm from the other side, well under the key', () => {
    const fill = light.fill!
    expect(fill.color).toBe('lightFill')
    const [r, , b] = rgb('lightFill')
    expect(r).toBeGreaterThan(b)
    expect(fill.intensity).toBeLessThan(light.key.intensity / 3)
    expect(Math.sign(fill.from.x)).toBe(-Math.sign(KEY_FROM.x))
    expect(Math.sign(fill.from.y)).toBe(-Math.sign(KEY_FROM.y))
  })

  it('has a faint rim from behind, and the desk\'s air: the window\'s sky over the page\'s ground, as its words say', () => {
    expect(light.rim!.from.z).toBeLessThan(0)
    expect(light.rim!.intensity).toBeLessThan(light.fill!.intensity)
    expect(light.air).toEqual({ sky: 'lightRim', ground: 'ground', intensity: 0.55 })
    for (const token of [light.air!.sky, light.air!.ground]) expect(Object.hasOwn(LOOK, token), token).toBe(true)
    const words = readFileSync(join(here, 'humidor-room.ts'), 'utf8')
    expect(words).toMatch(/cool window sky \(`lightRim`\) over the page's ground \(`ground`\)/)
  })
})

// ── the composition ───────────────────────────────────────────────────

describe('the humidor room\'s composition', () => {
  it('centres the header; the cigar lies immediately on its left, on the line of its words; the sheet below', () => {
    const [header, cigar, scroll] = shown()
    expect(anchors.header.at.x).toBe(0)
    expect(cigar!.right).toBeLessThanOrEqual(header!.left + 0.03)
    expect(cigar!.right).toBeGreaterThan(header!.left - 0.06)
    expect(Math.abs(anchors['beside-header'].at.y - anchors.header.at.y)).toBeLessThan(0.01)
    expect(scroll!.top).toBeLessThan(Math.min(header!.bottom, cigar!.bottom))
    expect(anchors.surface.at.x).toBe(0)
  })

  it('keeps the seals and the tools in holders on the table, the box left of the sheet and the tray right, reaching as far each way; the drawer in the cabinet\'s bay', () => {
    expect(HUMIDOR_HOLDS).toEqual(['seal', 'tool', null])
    expect(HUMIDOR_HELD).toEqual(['seal', 'prop', 'stack', 'frame'])
    expect(anchors.prop.room).toEqual(HUMIDOR_HOLDER_ROOM)
    expect(anchors.prop.places).toHaveLength(HUMIDOR_HOLDS.length)
    const box = drawnAt('box', anchors.prop, EXTENT.box, 0), tray = drawnAt('tray', anchors.prop, EXTENT.tray, 1)
    const scroll = drawnAt('scroll', anchors.surface, EXTENT.scroll)
    expect(box.right).toBeLessThan(scroll.left)
    expect(tray.left).toBeGreaterThan(scroll.right)
    expect(Math.abs(box.left + tray.right)).toBeLessThan(0.005)
    expect(anchors.prop.places![2]).toEqual(holes.bayAt)
    expect(inside(drawerCase(), plan('bay', holes.bay)), 'the drawer\'s case in the bay').toBe(true)
  })

  it('stands nothing it shows over anything else, and nothing over a place a hand may set a thing out at', () => {
    const things = shown()
    for (const a of things) for (const b of things) if (a.what < b.what) expect(over(a, b), `${a.what} ${b.what}`).toBe(false)
    const outs = [
      ...Array.from({ length: anchors.seal.places!.length }, (_, index) => placeOf(`seal#${index}`, anchors.seal, index)),
      placeOf('stack', anchors.stack), placeOf('frame', anchors.frame),
    ]
    for (const a of things) for (const b of outs) expect(over(a, b), `${a.what} ${b.what}`).toBe(false)
  })

  it('lays the table under everything on it: the header, the cigar, the sheet, the holders, the pen, the stamp and the seals\' row', () => {
    const table = plan('table', HUMIDOR_TABLE)
    for (const thing of shown()) if (thing.what !== 'drawer') expect(inside(thing, table), thing.what).toBe(true)
    for (let index = 0; index < anchors.seal.places!.length; index++) expect(inside(placeOf(`seal#${index}`, anchors.seal, index), table), `seal#${index}`).toBe(true)
  })

  it('makes the pigeonholes the shelf: a hole for each place, one thing to a hole, inside the cabinet, under the table, none in the bay', () => {
    const shelf = anchors.shelf
    expect(holes.places).toHaveLength(8)
    expect(shelf.places).toEqual(holes.places)
    expect(shelf.room).toEqual(holes.room)
    const cabinet = plan('cabinet', HUMIDOR_CABINET), table = plan('table', HUMIDOR_TABLE)
    expect(cabinet.top).toBeLessThan(table.bottom)
    const inHoles = holes.places.map((_, index) => placeOf(`hole#${index}`, shelf, index))
    inHoles.forEach((one, index) => {
      expect(inside(one, cabinet), one.what).toBe(true)
      expect(inside(one, plan('opening', holes.holes[index]!)), one.what).toBe(true)
      expect(over(one, plan('bay', holes.bay)), one.what).toBe(false)
    })
    for (const a of inHoles) for (const b of inHoles) if (a.what < b.what) expect(over(a, b), `${a.what} ${b.what}`).toBe(false)
    expect(shelf.room.x).toBeGreaterThan(0.12)
    expect(shelf.room.y).toBeGreaterThan(0.05)
  })

  it('fills the holes beside the drawer first, lower before upper, then the outer ones', () => {
    const places = anchors.shelf.places!
    // The two beside the bay, either side of it, on one row; then above them.
    expect(places[0]!.x).toBeCloseTo(-places[1]!.x, 12)
    expect(places[0]!.y).toBeCloseTo(places[1]!.y, 12)
    expect(places[2]!.y).toBeGreaterThan(places[0]!.y)
    expect(places[2]!.x).toBeCloseTo(places[0]!.x, 12)
    // The outer ones further from the middle than the inner.
    for (const index of [4, 5, 6, 7]) expect(Math.abs(places[index]!.x)).toBeGreaterThan(Math.abs(places[0]!.x))
    expect(Math.abs(places[0]!.x)).toBeLessThan(holes.bay.x1 + 0.1)
  })

  it('piles what more waits than there are holes in the last hole, toward the drawer, never outside the cabinet', () => {
    const shelf = anchors.shelf
    const count = shelf.places!.length
    expect(shelf.step).toEqual(HUMIDOR_PILE)
    const cabinet = plan('cabinet', HUMIDOR_CABINET)
    for (let extra = 0; extra < HUMIDOR_ROSTER_UNHELD - count; extra++) {
      expect(inside(placeOf('extra', shelf, count + extra), cabinet), `${extra}`).toBe(true)
    }
  })
})

// ── who sits where, by the layout's own rule ─────────────────────────

describe('the humidor room, laid out', () => {
  it('seats the seals in the box, the tools in the tray and the rest in the drawer; stands the box and the tray on the table and the drawer in the bay', () => {
    const { standings, seated, hosts } = placed()
    expect([...hosts].sort()).toEqual(['box', 'drawer', 'tray'])
    expect(standings.get('box')).toEqual({ anchor: 'prop', index: 0 })
    expect(standings.get('tray')).toEqual({ anchor: 'prop', index: 1 })
    expect(standings.get('drawer')).toEqual({ anchor: 'prop', index: 2 })
    for (const [name, role] of [['header', 'header'], ['cigar', 'beside-header'], ['scroll', 'surface'], ['pen', 'tool'], ['stamp', 'press']] as const) {
      expect(standings.get(name), name).toEqual({ anchor: role, index: 0 })
    }
    for (const seal of ['strength', 'wrapper', 'vitola', 'burn', 'draw']) expect(seated.get(seal)?.host, seal).toBe('box')
    for (const tool of ['ashtray', 'cut', 'light', 'pairing']) expect(seated.get(tool)?.host, tool).toBe('tray')
    const inDrawer = [...seated].filter(([, sits]) => sits.host === 'drawer').map(([name]) => name).sort()
    expect(inDrawer).toEqual(['brand', 'flavour', 'humidor', 'moment', 'photo', 'ratings', 'sheaf', 'timepiece'])
    expect(inDrawer).toHaveLength(HUMIDOR_ROSTER_IN_DRAWER)
    // Nothing waits: the pigeonholes are empty, and every place of the drawer is its own.
    expect([...standings].filter(([, stand]) => stand.anchor === DECOR_SHELF)).toEqual([])
    const drawerSeats = [...seated].filter(([, sits]) => sits.host === 'drawer').map(([, sits]) => sits.seat)
    expect(new Set(drawerSeats).size).toBe(drawerSeats.length)
  })

  it('where no holder has come, keeps all of it in the pigeonholes, in the order it came', () => {
    const arrivals = ROSTER.filter(one => !['box', 'tray', 'drawer'].includes(one.name))
    const { standings, seated } = placed({ arrivals, seatsOf: () => [] })
    expect(seated.size).toBe(0)
    const waiting = arrivals.filter(one => HUMIDOR_HELD.includes(one.role!)).map(one => one.name)
    expect(waiting).toHaveLength(HUMIDOR_ROSTER_UNHELD)
    expect(waiting.map(name => standings.get(name))).toEqual(waiting.map((_, index) => ({ anchor: DECOR_SHELF, index })))
  })

  it('stands a thing a hand set out at its own place: a seal at the table\'s edge; the rest sit as they sat', () => {
    const { seated: before } = placed()
    const { standings, seated } = placed({ out: new Set(['wrapper']), sitting: name => before.get(name) ?? null })
    expect(standings.get('wrapper')).toEqual({ anchor: 'seal', index: 0 })
    for (const [name, sits] of seated) expect(sits, name).toEqual(before.get(name))
  })

  it('seats nothing on a narrow surface: everything stands', () => {
    const { seated, standings } = placed({ unseated: true })
    expect(seated.size).toBe(0)
    expect(standings.size).toBe(ROSTER.length)
  })
})

// ── the camera ────────────────────────────────────────────────────────

describe('the humidor room, seen', () => {
  /** The boxes the camera is fitted to, as the roster stands: the drawer
   *  with the room it is pulled out into, the most it takes. */
  const standingBoxes = (input: Partial<RoomPlacesAsked> = {}): StageBox[] => {
    const { standings } = placed(input)
    const extents: Record<string, { x: number; y: number }> = {
      header: EXTENT.header, cigar: EXTENT.cigar, scroll: EXTENT.scroll, pen: EXTENT.pen, stamp: EXTENT.stamp, box: EXTENT.box, tray: EXTENT.tray, drawer: EXTENT.drawer,
    }
    const boxes: StageBox[] = []
    for (const [name, stand] of standings) {
      const anchor = anchors[stand.anchor]
      const extent = extents[name] ?? { x: anchor.room.x, y: anchor.room.y }
      const at = anchorPoint(anchor, stand.index)
      const width = anchorWidth(anchor, extent) * u
      boxes.push({ x: at.x * u, y: at.y * u, width, height: width * (extent.y / extent.x) })
    }
    return boxes
  }
  const WIDE = [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }]
  const perMetreAt = (boxes: StageBox[], surface: { width: number; height: number }): number => {
    const lens = roomLens(boxes, surface)
    const a = onSurface(lens, surface, { x: 0, y: 0, z: 0 }), b = onSurface(lens, surface, { x: u, y: 0, z: 0 })
    return Math.abs(b.x - a.x)
  }

  it('keeps the header in the middle of the surface, and the header and the sheet in its central 60%', () => {
    const boxes = standingBoxes()
    for (const surface of WIDE) {
      const lens = roomLens(boxes, surface)
      const middle = onSurface(lens, surface, { x: anchors.header.at.x * u, y: anchors.header.at.y * u, z: 0 })
      expect(Math.abs(middle.x - surface.width / 2) / surface.width, `${surface.width}`).toBeLessThan(0.02)
      for (const [anchor, extent] of [[anchors.header, EXTENT.header], [anchors.surface, EXTENT.scroll]] as const) {
        const half = (anchorWidth(anchor, extent) * u) / 2
        const left = onSurface(lens, surface, { x: anchor.at.x * u - half, y: anchor.at.y * u, z: 0 }).x
        const right = onSurface(lens, surface, { x: anchor.at.x * u + half, y: anchor.at.y * u, z: 0 }).x
        expect(left / surface.width).toBeGreaterThanOrEqual(0.2)
        expect(right / surface.width).toBeLessThanOrEqual(0.8)
      }
    }
  })

  it('draws a seal in the box a finger\'s reach across at 1440 by 900 (2.75rem, 44 px), the drawer standing in the bay', () => {
    const perMetre = perMetreAt(standingBoxes(), { width: 1440, height: 900 })
    const share = anchorWidth(anchors.prop, EXTENT.box) / (EXTENT.box.x / 100)
    expect(share * (BOX_SEAL_ROOM / 100) * perMetre).toBeGreaterThanOrEqual(44)
    expect(anchorWidth(anchors.seal, EXTENT.seal) * perMetre).toBeGreaterThanOrEqual(44)
  })

  it('sees the cabinet whole, the table running on past the top, as the room opens and where no holder has come', () => {
    const arrivals = ROSTER.filter(one => !['box', 'tray', 'drawer'].includes(one.name))
    for (const boxes of [standingBoxes(), standingBoxes({ arrivals, seatsOf: () => [] })]) {
      for (const surface of [...WIDE, { width: 1024, height: 768 }, { width: 1280, height: 720 }]) {
        const lens = roomLens(boxes, surface)
        const half = Math.tan((STAGE_FOV * Math.PI) / 360) * lens.distance
        const aspect = surface.width / surface.height
        for (const x of [HUMIDOR_CABINET.x0, HUMIDOR_CABINET.x1]) expect(Math.abs(x * u - lens.x), `${surface.width} x ${x}`).toBeLessThanOrEqual(half * aspect)
        expect(Math.abs(HUMIDOR_CABINET.y0 * u - lens.y), `${surface.width} cabinet`).toBeLessThanOrEqual(half)
        // The table fills the top: no strip of the walk-in above it.
        expect(HUMIDOR_TABLE.y1 * u, `${surface.width} table`).toBeGreaterThanOrEqual(lens.y + half)
      }
    }
  })

  it('would draw a humidor standing in a pigeonhole with its cigars too small to read (the room is no seat for them: the integrator\'s)', () => {
    // A setting offers no seat (CT1): what the humidor holds is its own. In
    // a pigeonhole it is drawn at the hole's room, so its robusto is about
    // 2.5 cm, under 44 px at 1440 by 900; in the drawer, one press in, it is
    // drawn at full size. Measured, so the gap is reported, never met.
    const perMetre = perMetreAt(standingBoxes(), { width: 1440, height: 900 })
    const humidor = anchorWidth(anchors.shelf, HUMIDOR_EXTENT)
    const robusto = humidor * (inchesOf('robusto') / HUMIDOR_EXTENT.x)
    expect(robusto * perMetre).toBeLessThan(44)
    expect(robusto * perMetre).toBeGreaterThan(20)
  })
})

// ── the furniture ─────────────────────────────────────────────────────

describe('the humidor room\'s furniture', () => {
  const PLAN = { floor: HUMIDOR_FLOOR, table: HUMIDOR_TABLE, cabinet: HUMIDOR_CABINET, room }
  /** A room as the stage hangs one: its camera, and the furniture. */
  const hung = (screen: { width: number; height: number }, distance?: number) => {
    const scenery = makeHumidorScenery(lent(screen), PLAN)
    const root = new Node3D()
    const camera = new Camera3D()
    root.addChild(camera)
    root.addChild(scenery.node as unknown as Node3D)
    const reach = furnitureReach(PLAN)
    const tall = (reach.y1 - reach.y0) * u * 1.2
    camera.position.set(0, ((reach.y0 + reach.y1) / 2) * u, distance ?? tall / (2 * Math.tan((STAGE_FOV * Math.PI) / 360)))
    return { scenery, camera, node: scenery.node as unknown as Node3D }
  }
  const meshes = (node: Node3D): Mesh3D[] => {
    const out: Mesh3D[] = []
    const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
    walk(node)
    return out
  }
  /** A board's footprint on the room's plane. */
  const footprint = (piece: FurniturePiece): Place => {
    const wide = piece.upright ? piece.across : piece.long, tall = piece.upright ? piece.long : piece.across
    return { what: `${piece.of} ${piece.kind} ${piece.x.toFixed(3)},${piece.y.toFixed(3)}`, left: piece.x - wide / 2, right: piece.x + wide / 2, bottom: piece.y - tall / 2, top: piece.y + tall / 2 }
  }

  it('is the walk-in\'s boards, the table and the cabinet: every piece of wood square, two shadows on the boards, a shade in each opening, nothing pressed', () => {
    const { scenery, node } = hung({ width: 1440, height: 900 })
    const all = meshes(node)
    const wood = all.filter(mesh => !(mesh.options.material instanceof FlatMaterial))
    // The boards, the table's top, and every piece.
    expect(wood).toHaveLength(2 + tablePieces(HUMIDOR_TABLE).length + cabinetPieces(HUMIDOR_CABINET).length)
    expect(all.filter(mesh => mesh.label.endsWith(':shadow')).map(mesh => mesh.label).sort()).toEqual(['humidor-room:cabinet:shadow', 'humidor-room:table:shadow'])
    expect(all.filter(mesh => mesh.label.includes(':shade:'))).toHaveLength(cabinetShades(HUMIDOR_CABINET).length)
    expect(made.filter(thing => thing instanceof CubeGeometry)).toHaveLength(tablePieces(HUMIDOR_TABLE).length + cabinetPieces(HUMIDOR_CABINET).length)
    for (const mesh of all) expect(mesh.eventMode, mesh.label).toBe('none')
    scenery.dispose()
  })

  it('stands within its budget: under 8 MB of pictures and 20 000 triangles', () => {
    const { scenery } = hung({ width: 1440, height: 900 })
    expect(scenery.textureBytes).toBeGreaterThan(0)
    expect(scenery.textureBytes).toBeLessThanOrEqual(8 * 1024 * 1024)
    expect(scenery.triangles).toBeGreaterThan(0)
    expect(scenery.triangles).toBeLessThanOrEqual(20_000)
    scenery.dispose()
  })

  it('lays the table pale and light, as light as the sheet\'s floor where words fall; the walk-in a shade darker, lighter than the cabinet\'s warm cedar', () => {
    expect(TABLE_WOOD).toBe('pale')
    expect(CABINET_WOOD).toBe('honey')
    const look = lookWith(room.look)
    const table = luminances(paintTableTop(look)), floor = luminances(paintFloor(look))
    expect(quantile(table, 0.02)).toBeGreaterThanOrEqual(luminanceOf(SHEET_FLOOR))
    expect(quantile(floor, 0.5)).toBeLessThan(quantile(table, 0.5))
    expect(quantile(floor, 0.5)).toBeGreaterThan(luminanceOf(MATERIAL_TINT.wood.honey) + 0.2)
  })

  it('lies behind every thing that stands: the walk-in under the table, the table under the cabinet\'s front; each drawn where the anchors\' plane shows it', () => {
    for (const piece of [...tablePieces(HUMIDOR_TABLE), ...cabinetPieces(HUMIDOR_CABINET)]) {
      expect(piece.z + piece.tall / 2, `${piece.of} ${piece.kind}`).toBeLessThanOrEqual(-(HUMIDOR_CABINET.deep - HUMIDOR_CABINET.depth) + 1e-9)
    }
    expect(HUMIDOR_FLOOR.deep).toBeGreaterThan(HUMIDOR_TABLE.deep + HUMIDOR_TABLE.thick)
    expect(HUMIDOR_FLOOR.deep).toBeGreaterThan(HUMIDOR_CABINET.deep)
    const { scenery, camera, node } = hung({ width: 1440, height: 900 })
    scenery.update?.(0, 0)
    expect(node.visible).toBe(true)
    const byLabel = (name: string): Node3D => node.children.find(child => child.label === `humidor-room:${name}`)!
    const floor = byLabel('floor'), table = byLabel('table'), cabinet = byLabel('cabinet')
    // A point of the cabinet's front, drawn at the group's scale about the
    // camera's foot, falls where the same point of the anchors' plane falls.
    const deep = (HUMIDOR_CABINET.deep - HUMIDOR_CABINET.depth) * u
    const away = camera.position.z
    const x = 0.4 * u, y = -0.5 * u
    const seenAt = (px: number, py: number, pz: number) => ({ x: (px - camera.position.x) / (away - pz), y: (py - camera.position.y) / (away - pz) })
    const front = seenAt(cabinet.position.x + cabinet.scale.x * x, cabinet.position.y + cabinet.scale.y * y, -deep)
    const plane = seenAt(x, y, 0)
    expect(front.x).toBeCloseTo(plane.x, 9)
    expect(front.y).toBeCloseTo(plane.y, 9)
    expect(floor.scale.x).toBeGreaterThan(table.scale.x)
    expect(table.scale.x).toBeGreaterThan(cabinet.scale.x)
    scenery.dispose()
  })

  it('throws one soft shadow under the table and one under the cabinet, its full-strength middle under the whole of each, its edge a hand\'s width', () => {
    const rig = lightRig(room, lookWith(room.look))
    expect(FURNITURE_SHADOW.soft).toBeGreaterThan(0.02)
    expect(FURNITURE_SHADOW.soft).toBeLessThan(0.08)
    for (const piece of [HUMIDOR_TABLE, { ...HUMIDOR_CABINET }]) {
      const wide = piece.x1 - piece.x0, tall = piece.y1 - piece.y0, lift = HUMIDOR_FLOOR.deep - piece.deep
      const one = furnitureShadow(rig, wide, tall, lift)
      // The middle at full strength is the footprint itself, never short of an end.
      expect(one.plateau.x * one.wide).toBeCloseTo(wide, 12)
      expect(one.plateau.y * one.tall).toBeCloseTo(tall, 12)
      expect(one.wide - wide).toBeCloseTo(2 * FURNITURE_SHADOW.soft, 12)
      // Thrown the way the room's key throws: right and down for a key at the upper left.
      expect(one).toMatchObject(rig.fall(lift))
      expect(Math.sign(one.x)).toBe(-Math.sign(KEY_FROM.x))
      expect(Math.sign(one.y)).toBe(-Math.sign(KEY_FROM.y))
    }
  })

  it('shades each opening once on the back, behind every board, its edges under the boards round it and never in a hole', () => {
    const c = HUMIDOR_CABINET
    const shades = cabinetShades(c)
    const openings = [...holes.holes, holes.bay]
    expect(shades).toHaveLength(openings.length)
    const boards = cabinetPieces(c).filter(piece => piece.kind === 'board')
    const boardsBack = Math.min(...boards.map(piece => piece.z - piece.tall / 2))
    expect(boardsBack).toBeCloseTo(-c.deep + BOARD_OFF_BACK, 12)
    shades.forEach((one, index) => {
      const opening = openings[index]!
      expect(one.z).toBeGreaterThan(-c.deep)
      expect(one.z).toBeLessThan(boardsBack)
      const under = { x: (one.wide - (opening.x1 - opening.x0)) / 2, y: (one.tall - (opening.y1 - opening.y0)) / 2 }
      for (const reach of [under.x, under.y]) {
        expect(reach).toBeGreaterThan(0)
        expect(reach).toBeLessThan(c.board)
      }
    })
  })

  it('makes every board square, its grain along it, no two overlapping, and the table\'s top inside its frame', () => {
    const boards = [...tablePieces(HUMIDOR_TABLE), ...cabinetPieces(HUMIDOR_CABINET)].filter(piece => piece.kind !== 'back')
    for (const piece of boards) expect(piece.long, `${piece.of} ${piece.kind}`).toBeGreaterThan(piece.across)
    const prints = boards.map(footprint)
    for (let a = 0; a < prints.length; a++) for (let b = a + 1; b < prints.length; b++) expect(over(prints[a]!, prints[b]!), `${prints[a]!.what} / ${prints[b]!.what}`).toBe(false)
    const top = tableTop(HUMIDOR_TABLE)
    expect(top.wide).toBeLessThan(HUMIDOR_TABLE.x1 - HUMIDOR_TABLE.x0)
    expect(top.tall).toBeLessThan(HUMIDOR_TABLE.y1 - HUMIDOR_TABLE.y0)
  })

  it('fills every view a narrow screen has of it with the table\'s top, as a wide one sees the walk-in past its ends', () => {
    const top = tableTop(HUMIDOR_TABLE)
    for (const screen of [{ width: 375, height: 812 }, { width: 768, height: 1024 }]) {
      const lens = pageLens(screen.height)
      const leftTop = onSurface(lens, screen, { x: (top.x - top.wide / 2) * u, y: (top.y + top.tall / 2) * u, z: 0 })
      const rightBottom = onSurface(lens, screen, { x: (top.x + top.wide / 2) * u, y: (top.y - top.tall / 2) * u, z: 0 })
      expect(leftTop.x, `${screen.width}`).toBeLessThan(0)
      expect(leftTop.y, `${screen.width}`).toBeLessThan(0)
      expect(rightBottom.x, `${screen.width}`).toBeGreaterThan(screen.width)
      expect(rightBottom.y, `${screen.width}`).toBeGreaterThan(screen.height)
    }
    // The walk-in reaches past every edge a wide view has.
    const reach = HUMIDOR_FLOOR.reach / 2
    for (const surface of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
      const lens = roomLens([{ x: 0, y: 0, width: 1.1 * u, height: 0.8 * u }], surface)
      const half = Math.tan((STAGE_FOV * Math.PI) / 360) * lens.distance
      expect(reach * u).toBeGreaterThan(half * (surface.width / surface.height) * 2)
    }
  })

  it('is drawn at every size of screen from its first step, and not before one, nor without a camera', () => {
    for (const screen of [{ width: 375, height: 812 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
      const one = hung(screen)
      expect(one.node.visible, `${screen.width}`).toBe(false)
      one.scenery.update?.(0, 0)
      expect(one.node.visible, `${screen.width}`).toBe(true)
      one.scenery.dispose()
    }
    const alone = makeHumidorScenery(lent({ width: 1440, height: 900 }), PLAN)
    alone.update?.(0, 0)
    expect((alone.node as unknown as Node3D).visible).toBe(false)
    alone.dispose()
  })

  it('lets everything it made go, and a second call does nothing', () => {
    const { scenery } = hung({ width: 1440, height: 900 })
    scenery.update?.(1 / 60, 1)
    scenery.dispose()
    scenery.dispose()
    expect(made.filter(thing => thing.destroyed === 0)).toEqual([])
    expect(made.filter(thing => thing.destroyed > 1)).toEqual([])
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

describe('the humidor room\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>
  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('adds the room to the registry under its word, and does nothing when pulsed', async () => {
    const bee = await import('./humidor-room.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.settings()).toContain(HUMIDOR_ROOM_NAME)
    expect(registry.setting(HUMIDOR_ROOM_NAME)?.name).toBe(HUMIDOR_ROOM_NAME)
    const drone = ioc.get('@revolucionstyle.com/HumidorRoomSettingDrone') as { pulse(grammar: string): Promise<void> }
    expect(drone).toBeInstanceOf(bee.HumidorRoomSettingDrone)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})
