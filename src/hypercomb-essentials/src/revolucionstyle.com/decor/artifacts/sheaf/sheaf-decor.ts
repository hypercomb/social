// revolucionstyle.com/decor/artifacts/sheaf/sheaf-decor.ts
//
// THE SHEAF — the participant's earlier sheets, stacked (role `stack`, plan 8,
// W2-01). One artifact (kit/decor.ts): it stands on its own, carries its own
// look, and is brought only when the registry is asked for it (sheaf.drone.ts).
// Nothing here imports another artifact.
//
// WHAT IT IS. A short stack of paper, each sheet one entry the participant
// kept, the newest on top, pinned through the foot by a brass eyelet (or a
// knot of leather cord). Each sheet shows what a glance at an old page shows:
// the day, the cigar, the first lines of the words (sheaf-face.ts). Under the
// sheets it shows lies the block of those it does not, and a paper slip hung
// on the pin says how many there are in all. The sheets are read through the
// entry store, as every reader of an entry reads one (sheaf-source.ts); the
// sheaf never writes, and never makes an entry.
//
// HOW IT IS HANDLED (sheaf-fan.ts holds the poses):
//
//   pointer over   the top sheets riffle up, as a thumb lifts a corner;
//   press          one press in, where the scene has a depth for it (the
//                  sheaf alone, already spread); where it has none, the sheaf
//                  is BROUGHT UP TO BE READ: it rises toward the viewer and
//                  grows, held facing the front, until the words on the sheet
//                  being read are drawn at reading size and the whole hand is
//                  on the screen, and the sheets fan out about the pin, the
//                  top one drawn up to be read;
//   press a sheet  in the fan: that sheet is drawn up instead;
//   press it again the lifted sheet goes on up, and its entry is opened, as
//                  the scene opens an entry it has just made
//                  (`view:open-for-tile`): the hive walks there. A sheet that
//                  is opening is never opened twice;
//   press the slip (or the pin, or the block): the sheets are gathered and
//                  the sheaf goes back to its place. The pin and the slip lie
//                  over every sheet, the one being read included, so there is
//                  always something to press to go back;
//   carry it       the sheets are gathered first.
//
// Every press has an act of the same name (`acts`), for the keys and every
// hand that has no pointer: spread, next, previous, open, gather. Where less
// motion is asked for, every change lands at once.
//
// THE PAPER IS ALWAYS PAPER (art direction 2.5): the sheets are painted in
// the base look's daylight inks on the paper's own tint whatever room they
// lie in; only their shadows are the room's.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import {
  decorProps,
  type DecorAct,
  type DecorArtifactV2,
  type DecorAsk,
  type DecorContext,
  type DecorInstance,
  type DecorPropsOf,
  type DecorPropsSchema,
  type DecorSpoken,
} from '../../kit/decor.js'
import { blankCanvas, canvasTexture, refreshTexture, type PaintCanvas } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import type { DecorScene } from '../../kit/scene.js'
import { canvasMeasurer, fontReady, textFont } from '../../kit/text-layout.js'
import { EASE, KEY_FROM, LOOK, TYPE, easeAt, motionFor, type Ease, type Look, type Tier } from '../../look/journal-look.js'
import { makeMaterial, materialPath, materialSupport, paintMaterialMaps, type MadeMaterial } from '../../look/materials.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import { flatQuad } from '../../kit/parts/flat-quad.js'
import { layoutHungTag, paintHungTag } from '../../kit/parts/tag/tag-paint.js'
import { FACE, SLIP, SLIP_PX_PER_UNIT, SLIP_SIZE, faceDatetime, faceDay, layoutFace, paintFace, type FaceLayout } from './sheaf-face.js'
import {
  SHEAF_AT_REST, SHEAF_EXTENT, SHEAF_FAN, SHEAF_FLOOR, SHEAF_HOLDS, SHEAF_PIN, SHEAF_REST_Y, SHEAF_SHEET, SHEAF_SLIP, SHEAF_SLIP_TURN,
  pressed, sheetCorners, sheetMiddle, sheetPose, slipCorners, slipMiddle, stepLifted, type SheafHandling, type SheetPose,
} from './sheaf-fan.js'
import { hiveSheaf, liveSheafHive, type SheafAsk, type SheafRead, type SheafSheet, type SheafSource } from './sheaf-source.js'
import { SHEAF_KEYS, sheafEnglish, sheafWord, type SheafSay } from './sheaf-words.js'

// ── what it varies by ─────────────────────────────────────────────────

export const SHEAF_ORDERS = Object.freeze(['newest', 'oldest'] as const)
export const SHEAF_PINS = Object.freeze(['brass', 'leather'] as const)

/** What a sheaf is set by, on its own tile: which sheets lie on top, how many
 *  are shown, and what pins them. */
export const SHEAF_SCHEMA = {
  order: { kind: 'choice', default: 'newest', options: SHEAF_ORDERS },
  shown: { kind: 'number', default: 5, min: 1, max: SHEAF_HOLDS },
  pin: { kind: 'choice', default: 'brass', options: SHEAF_PINS },
} as const satisfies DecorPropsSchema

export type SheafProps = DecorPropsOf<typeof SHEAF_SCHEMA>

/** How it rests: turned a little, so the stack's thickness shows, and near
 *  enough to face the light that its paper is as bright as the scroll's. */
export const SHEAF_REST = Object.freeze({ yaw: 0.07, pitch: 0.1, sway: 0.02 })

/**
 * HOW LARGE IT IS BROUGHT UP TO BE READ, where no depth is lent: CSS pixels
 * to one of its units on the screen. At the least, the words on a sheet are
 * drawn at 16.5 CSS pixels and its day at 15.75 (a sheet's words are 0.331
 * of a unit tall); at the most, no larger than reading needs. The whole hand
 * (the fan and the slip) is kept inside `edge` of the screen's width and
 * `tall` of its height where it fits at reading size; where it does not (a
 * phone), the sheet being read and the slip are, and the hand runs off the
 * sides. It rises toward the viewer by up to `forward` of its distance from
 * the eye, so it is drawn over whatever stands beside it.
 */
export const SHEAF_READ = Object.freeze({ least: 50, most: 64, edge: 0.97, tall: 0.9, forward: 0.25 })

/** The atlas the faces are painted into: three across, two down, one cell a
 *  sheet, each cell this big at each tier. */
const ATLAS = Object.freeze({ across: 3, down: 2 })
const CELL: Readonly<Record<Tier, { readonly w: number; readonly h: number }>> = Object.freeze({
  high: { w: FACE.wide, h: FACE.tall },
  mid: { w: 256, h: Math.round((256 * FACE.tall) / FACE.wide) },
  low: { w: 192, h: Math.round((192 * FACE.tall) / FACE.wide) },
})
/** The fibre's picture, painted once. */
const FIBRE_SEED = 1871

/** Sheets read but not yet come: how many blank ones stand in. */
const WAITING = 3
/** The block of sheets not shown: how thick each is, and the most it grows to. */
const BLOCK_EACH = 0.03
const BLOCK_MOST = 0.6
/** How much each sheet bows at its sides. */
const CURL = 0.05
/** How long an opened sheet stays up before the sheets gather, in seconds. */
const OPENED_FOR = 0.9
/**
 * A PRESS IS NEVER LOST (milestone 2: pressed in the room, the sheaf did
 * nothing). A press while it holds no sheet it can show (its sheets not
 * read yet, or the hive's services not there when it first read them) is
 * answered at once: the top sheets riffle up for `NUDGE_FOR` seconds, the
 * sheets are read again, and where they come within `WAIT_FOR_SHEETS` the
 * press is carried out. A press the scene took as a way in (`enter`) that
 * led nowhere within `ENTER_GRACE` is carried out here.
 */
const NUDGE_FOR = 0.45
const WAIT_FOR_SHEETS = 2
const ENTER_GRACE = 1.2
/** The most height a sheet's shadow is thrown from: a sheet drawn up toward
 *  the viewer still lays its shadow close beside the hand, so the shade never
 *  runs off as a second, darker sheet. */
const SHADOW_HEIGHT_MOST = 0.45
/** How dark the shadow under each sheet of the fan is, against the one
 *  under the whole stack: light, so where they overlap they never add up
 *  past the look's strongest shadow. */
const FAN_SHADE = 0.13

/** A sheaf, made: the instance the frame holds, and what a spec or a
 *  harness reads off it besides. */
export interface SheafInstance extends DecorInstance<SheafProps> {
  /** How it is being handled now. */
  readonly handling: SheafHandling
  /** What it shows: the sheets read, and how many there are; null while reading. */
  readonly showing: SheafProps
  readonly read: SheafRead | null
  /** Its pictures' memory, in bytes. */
  readonly textureBytes: number
  /** How far it is brought up to be read now: how much larger it is drawn
   *  than where it stands (1 at rest). */
  readonly reached: number
}

// ── its motion ────────────────────────────────────────────────────────

interface Tween { from: number; to: number; start: number; span: number; readonly ease: Ease }

const held = (value: number, ease: Ease = EASE.arrive): Tween => ({ from: value, to: value, start: 0, span: 0, ease })

function valueOf(tween: Tween, time: number): number {
  if (tween.span <= 0 || time >= tween.start + tween.span) return tween.to
  return tween.from + (tween.to - tween.from) * easeAt(tween.ease, Math.max(0, (time - tween.start) / tween.span))
}

function aim(tween: Tween, to: number, time: number, span: number): void {
  tween.from = valueOf(tween, time)
  tween.to = to
  tween.start = time
  tween.span = span
}

interface SheetMotion { turn: Tween; slide: Tween; rise: Tween; side: Tween; shift: Tween }

const motionAt = (pose: SheetPose): SheetMotion => ({ turn: held(pose.turn), slide: held(pose.slide), rise: held(pose.rise), side: held(pose.side), shift: held(pose.shift) })

/** Less motion was asked for where nothing hosts the sheaf to say so. */
const askedLessMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// ── its shape ─────────────────────────────────────────────────────────

interface ShapeArrays { positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array }

/** One sheet facing the viewer, its middle at the origin, bowing a little
 *  at its sides, wearing cell `cell` of the atlas. */
export function sheetArrays(cell: number): ShapeArrays {
  const across = 8, down = 10
  const cols = across + 1, rows = down + 1
  const { wide, tall } = SHEAF_SHEET
  const u0 = (cell % ATLAS.across) / ATLAS.across, v0 = Math.floor(cell / ATLAS.across) / ATLAS.down
  const positions = new Float32Array(cols * rows * 3)
  const normals = new Float32Array(cols * rows * 3)
  const uvs = new Float32Array(cols * rows * 2)
  const indices = new Uint32Array(across * down * 6)
  for (let j = 0; j < rows; j++) {
    const v = j / down
    for (let i = 0; i < cols; i++) {
      const u = i / across
      const s = u * 2 - 1
      const at = (j * cols + i) * 3
      positions[at] = (u - 0.5) * wide
      positions[at + 1] = tall / 2 - v * tall
      positions[at + 2] = CURL * s * s
      // The slope of the bow, for the light.
      const slope = (CURL * 2 * s * 2) / wide
      const length = Math.hypot(slope, 1)
      normals[at] = -slope / length
      normals[at + 1] = 0
      normals[at + 2] = 1 / length
      uvs[(j * cols + i) * 2] = u0 + u / ATLAS.across
      uvs[(j * cols + i) * 2 + 1] = v0 + v / ATLAS.down
    }
  }
  let k = 0
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * cols + i, b = a + cols
      // Counter-clockwise seen from the front.
      indices[k++] = a; indices[k++] = b; indices[k++] = a + 1
      indices[k++] = a + 1; indices[k++] = b; indices[k++] = b + 1
    }
  }
  return { positions, normals, uvs, indices }
}

// ── brought up to be read ─────────────────────────────────────────────

/** A box in the artifact's units. */
interface UnitBox { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

const boxOf = (points: readonly { readonly x: number; readonly y: number }[]): UnitBox => ({
  x0: Math.min(...points.map(at => at.x)), y0: Math.min(...points.map(at => at.y)),
  x1: Math.max(...points.map(at => at.x)), y1: Math.max(...points.map(at => at.y)),
})

/** How the sheaf is drawn while it is brought up: how much larger, and how
 *  far it is moved in its own units (toward the viewer in z). */
export interface SheafReach { readonly scale: number; readonly x: number; readonly y: number; readonly z: number }

/** Where the sheaf stands on the screen, as far as reaching needs: CSS
 *  pixels of a point of its own (its node's units, before it is brought up). */
export interface SheafSight {
  readonly width: number
  readonly height: number
  project(x: number, y: number, z: number): { readonly x: number; readonly y: number } | null
}

/**
 * How far to bring the sheaf up so the hand `fan` and the part being read
 * `read` (each a box in its units) are read on a screen seen through `sight`.
 * Never smaller than where it stands; null where it cannot be seen.
 */
export function reachFor(sight: SheafSight, fan: UnitBox, read: UnitBox): SheafReach | null {
  const { width: W, height: H } = sight
  const at = (z: number) => {
    const o = sight.project(0, 0, z), a = sight.project(1, 0, z)
    if (!o || !a) return null
    const unit = Math.hypot(a.x - o.x, a.y - o.y)
    return unit > 0 && Number.isFinite(unit) ? { o, unit } : null
  }
  const flat = at(0)
  if (!flat || !(W > 0 && H > 0)) return null
  const size = (box: UnitBox) => ({ w: Math.max(1e-6, box.x1 - box.x0), h: Math.max(1e-6, box.y1 - box.y0) })
  const fanSize = size(fan), readSize = size(read)
  const fanFits = Math.min((SHEAF_READ.edge * W) / fanSize.w, (SHEAF_READ.tall * H) / fanSize.h)
  const readFits = Math.min((SHEAF_READ.edge * W) / readSize.w, (SHEAF_READ.tall * H) / readSize.h)
  // Reading size, as large as the hand allows up to the most; never larger
  // than the part being read fits; never smaller than it already is.
  let unit = Math.min(Math.max(fanFits, SHEAF_READ.least), SHEAF_READ.most, readFits)
  unit = Math.max(unit, flat.unit)
  const whole = unit <= fanFits + 1e-6
  const box = whole ? fan : read
  // Toward the viewer: far enough that the larger fan's back is in front of
  // where it stood, never more than `forward` of the way to the eye.
  const roughly = unit / flat.unit
  const behind = Math.max(0, roughly - 1) * Math.abs(SHEAF_FLOOR) + 1
  const ahead = (() => {
    // How many of its units lie between it and the eye: from how quickly it
    // grows as it comes forward.
    const near = at(1)
    if (!near) return 0
    const distance = near.unit / (near.unit - flat.unit) // in units, from z=0
    return Number.isFinite(distance) && distance > 1 ? distance : 0
  })()
  const z = roughly > 1 ? Math.min(behind, ahead * SHEAF_READ.forward) : 0
  const raised = at(z) ?? flat
  const scale = Math.max(1, unit / raised.unit)
  // Kept on the screen: as near where it stood as it can be.
  const within = (middle: number, half: number, span: number, share: number): number => {
    const least = (span * (1 - share)) / 2 + half, most = span - least
    return least > most ? span / 2 : Math.min(most, Math.max(least, middle))
  }
  const cx = raised.o.x + ((box.x0 + box.x1) / 2) * scale * raised.unit
  const cy = raised.o.y - ((box.y0 + box.y1) / 2) * scale * raised.unit
  const halfW = ((box.x1 - box.x0) / 2) * scale * raised.unit
  const halfH = ((box.y1 - box.y0) / 2) * scale * raised.unit
  const x = (within(cx, halfW, W, SHEAF_READ.edge) - cx) / raised.unit
  const y = -(within(cy, halfH, H, SHEAF_READ.tall) - cy) / raised.unit
  return { scale, x, y, z }
}

// ── the sheaf ─────────────────────────────────────────────────────────

/** The sheets shown for what was read: the ones read, one empty sheet when
 *  there are none, or blank ones while they are read. */
function facesFor(read: SheafRead | null, shown: number): (SheafSheet | null | 'blank')[] {
  if (!read) return Array.from({ length: Math.min(WAITING, shown) }, () => 'blank' as const)
  if (read.sheets.length === 0) return [null]
  return [...read.sheets]
}

/** A count as the participant's language writes a number. */
const countIn = (count: number, locale: string): string => {
  try { return new Intl.NumberFormat(locale).format(count) } catch { return String(count) }
}

/**
 * What a sheaf says it painted (version 4), for the page's mirror: what it is
 * while its sheets are being read; the invitation while it holds none; how
 * many it holds, at rest; the sheet drawn up to be read, its day, and that a
 * second press opens it; the sheet being opened.
 */
export function sheafSpoken(
  read: SheafRead | null, handling: SheafHandling,
  word: (key: string, params?: Record<string, string | number>) => string, locale: string,
): DecorSpoken {
  if (!read) return { title: word(SHEAF_KEYS.label) }
  if (read.count === 0 || read.sheets.length === 0) return { title: word(SHEAF_KEYS.empty) }
  const at = handling.opening ?? handling.lifted
  const sheet = handling.fanned && at !== null ? read.sheets[at] : undefined
  if (!sheet) return { title: word(SHEAF_KEYS.holds, { count: countIn(read.count, locale) }) }
  const cigar = sheet.cigar || word(SHEAF_KEYS.unnamed)
  const day = faceDay(sheet.when, locale)
  const title = word(handling.opening !== null ? SHEAF_KEYS.opening : SHEAF_KEYS.reading, { cigar })
  return day ? { title, date: day, datetime: faceDatetime(sheet.when) } : { title }
}

/** Make one sheaf. `sourceOf` is where its sheets come from: the hive's own
 *  by default, the cigar's record asked of the scene where one hosts it; a
 *  spec or a harness hands in its own. */
export function makeSheaf(
  context: DecorContext,
  given?: Partial<SheafProps>,
  sourceOf: () => SheafSource = () => hiveSheaf(liveSheafHive(context.scene ? signature => context.scene!.resource(signature) : undefined)),
): SheafInstance {
  const { pixi, p3d } = context
  const scene: DecorScene | undefined = context.scene
  const support = materialSupport(context)
  const source = sourceOf()
  let props: SheafProps = decorProps(SHEAF_SCHEMA, given).props
  const ask = (): SheafAsk => ({ order: props.order, shown: Math.max(1, Math.min(SHEAF_HOLDS, Math.floor(props.shown))) })
  const say: SheafSay | undefined = scene ? (key, params) => scene.t(key, params) : undefined
  const word = (key: string, params?: Record<string, string | number>): string => sheafWord(key, params, say)
  const locale = (): string => scene?.locale || source.locale() || globalThis.document?.documentElement?.lang || 'en'
  const lookNow = (): Look => scene?.look ?? LOOK
  const tierNow = (): Tier => scene?.tier ?? 'high'
  const calm = (): boolean => scene?.calm ?? askedLessMotion()

  const owned = new Owned()
  const node = new p3d.Container3D()
  node.label = 'journal:sheaf:node'
  // Everything it shows hangs from here, so it can be brought up to be read
  // as one thing while the frame stands its node where it belongs.
  const lifted = new p3d.Container3D()
  lifted.label = 'journal:sheaf:held'
  node.addChild(lifted)
  let gone = false
  let now = 0
  let read: SheafRead | null = source.held(ask())
  let handling: SheafHandling = (scene?.level ?? 0) > 0 && read && read.sheets.length > 0
    ? pressed(SHEAF_AT_REST, 0, read.sheets.length).next
    : SHEAF_AT_REST
  let openedAt = -1
  let reading = 0
  /** When a press waiting for sheets came, when its riffle settles, when a
   *  press was handed to the scene as a way in: scene seconds, or -1. */
  let waitingSince = -1
  let nudgedUntil = -1
  let enteredAt = -1
  /** Whether a pointer is over it, so a riffle a press made settles only where none is. */
  let pointed = false

  const mesh = (geometry: P.Geometry3D, material: P.BaseMaterial3D, parent: P.Container3D, label: string): P.Mesh3D => {
    const made = new p3d.Mesh3D({ geometry, material, parent, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
    made.label = label
    return made
  }
  const shape = (arrays: ShapeArrays): P.Geometry3D => owned.thing(new p3d.Geometry3D(arrays))

  // ── what it is made of ──
  const tier = tierNow()
  const cell = CELL[tier]
  const atlas: PaintCanvas = blankCanvas(cell.w * ATLAS.across, cell.h * ATLAS.down)
  const atlasTexture: Texture = owned.texture(canvasTexture({ pixi }, atlas.canvas, { repeat: false }))
  const maps = tier === 'low' ? null : paintMaterialMaps('paper', { tint: 'sheet', size: 128, seed: FIBRE_SEED })
  const measurer = canvasMeasurer(blankCanvas(1, 1).ctx)
  // Paper as the kit makes it and the scroll wears it (no gloss), its
  // deckled edge cut out of each sheet.
  const faceShows = { baseColorTexture: atlasTexture, doubleSided: true, alphaMode: 'mask' as const, alphaCutoff: 0.5 }
  const sheetMat: P.BaseMaterial3D = owned.thing(materialPath('paper', support, { tier }) === 'full'
    ? new p3d.Material3D({ ...faceShows, roughness: 1, metallic: 0, specular: { factor: 0.18 } })
    : new p3d.PhongMaterial({ ...faceShows, shininess: 4, specularStrength: 0 }))

  // The block of sheets not shown: paper seen at its edge. Only an edge is
  // seen, so its picture is the smallest the kit paints.
  const edgeMat = owned.thing(makeMaterial({ pixi, p3d }, 'paper', { tint: 'edge', support, tier: 'low', seed: 733 }))
  const block = mesh(owned.thing(new p3d.CubeGeometry({ width: SHEAF_SHEET.wide * 0.99, height: SHEAF_SHEET.tall * 0.99, depth: 1 })), edgeMat.material, lifted, 'journal:sheaf:block')

  // The sheets, one cell each, the top one in front.
  const sheets: P.Mesh3D[] = []
  for (let i = 0; i < SHEAF_HOLDS; i++) sheets.push(mesh(shape(sheetArrays(i)), sheetMat, lifted, `journal:sheaf:sheet:${i}`))

  // The pin: a brass eyelet, or a knot of leather cord (a thin loop through
  // the hole, a knot over it and two short tails lying up across the foot of
  // the sheet, never down across the slip and its count). Only the one shown
  // is made, and the other when it is chosen.
  const pin = new p3d.Container3D()
  pin.label = 'journal:sheaf:pin'
  lifted.addChild(pin)
  const pinParts: Partial<Record<SheafProps['pin'], { group: P.Container3D; made: MadeMaterial }>> = {}
  const pinOf = (kind: SheafProps['pin']): { group: P.Container3D; made: MadeMaterial } => {
    const had = pinParts[kind]
    if (had) return had
    const group = new p3d.Container3D()
    group.label = `journal:sheaf:pin:${kind}`
    pin.addChild(group)
    let made: MadeMaterial
    if (kind === 'brass') {
      made = owned.thing(makeMaterial({ pixi, p3d }, 'brass', { support, tier: tier === 'low' ? 'low' : 'mid', seed: 1618 }))
      mesh(owned.thing(new p3d.TorusGeometry({ radius: 0.23, tube: 0.085, radialSegments: 10, tubularSegments: 28 })), made.material, group, 'journal:sheaf:pin:eyelet')
    } else {
      made = owned.thing(makeMaterial({ pixi, p3d }, 'leather', { tint: 'cordovan', support, tier: tier === 'low' ? 'low' : 'mid', seed: 52 }))
      mesh(owned.thing(new p3d.TorusGeometry({ radius: 0.2, tube: 0.042, radialSegments: 8, tubularSegments: 28 })), made.material, group, 'journal:sheaf:pin:loop')
      const knot = mesh(owned.thing(new p3d.SphereGeometry({ radius: 0.085, widthSegments: 12, heightSegments: 8 })), made.material, group, 'journal:sheaf:pin:knot')
      knot.position.set(0, 0.22, 0.03)
      const tail = owned.thing(new p3d.CapsuleGeometry({ radius: 0.04, height: 0.78 }))
      for (const [turn, x, y] of [[0.62, -0.26, 0.52], [-0.5, 0.24, 0.55]] as const) {
        const one = mesh(tail, made.material, group, 'journal:sheaf:pin:tail')
        one.rotation.z = turn
        one.position.set(x, y, 0.02)
      }
    }
    return (pinParts[kind] = { group, made })
  }
  const showPin = (kind: SheafProps['pin']): void => {
    pinOf(kind)
    for (const [name, part] of Object.entries(pinParts)) if (part) part.group.visible = name === kind
  }
  showPin(props.pin)

  // The slip hung on the pin, the kit's paper tag: its hole lies under the eyelet.
  const tagCanvas = blankCanvas(SLIP.wide, SLIP.tall)
  const tagTexture: Texture = owned.texture(canvasTexture({ pixi }, tagCanvas.canvas, { repeat: false }))
  const tagShows = { baseColorTexture: tagTexture, doubleSided: true, alphaMode: 'mask' as const, alphaCutoff: 0.5 }
  const tagMat = owned.thing(materialPath('paper', support, { tier }) === 'full'
    ? new p3d.Material3D({ ...tagShows, roughness: 1, metallic: 0, specular: { factor: 0.18 } })
    : new p3d.PhongMaterial({ ...tagShows, shininess: 4, specularStrength: 0 }))
  const tag = mesh(shape(flatQuad(SHEAF_SLIP.wide, SHEAF_SLIP.tall)), tagMat, lifted, 'journal:sheaf:tag')

  // Shadows. The bottom sheet's lies on the desk under the stack; in the fan
  // each sheet over it throws a light one of its own. Those are one shadow,
  // made once and laid under each sheet: its masks are painted once.
  const shadowOf = (): ContactShadow => makeContactShadow({ pixi, p3d }, { fall: height => shadowFall(KEY_FROM, height), look: lookNow() }, {
    width: SHEAF_SHEET.wide, depth: SHEAF_SHEET.tall, lift: 0.05, level: 'rest', round: false, tier,
  })
  const alphasOf = (made: ContactShadow): { material: P.BaseMaterial3D; alpha: number }[] => made.node.children.map(child => {
    const material = (child as unknown as P.Mesh3D).material
    return { material, alpha: material.alpha }
  })
  const under = shadowOf()
  lifted.addChildAt(under.node, 0)
  const underAlphas = alphasOf(under)
  const over = shadowOf()
  const overAlphas = alphasOf(over)
  const overs = sheets.map(() => {
    const laid = new p3d.Container3D()
    for (const child of over.node.children) {
      const quad = child as unknown as P.Mesh3D
      const copy = new p3d.Mesh3D({ geometry: quad.geometry, material: quad.material, parent: laid, castShadow: false, receiveShadow: false })
      copy.eventMode = 'none'
      copy.position.set(quad.position.x, quad.position.y, quad.position.z)
    }
    lifted.addChildAt(laid, 1)
    return laid
  })
  let overWeight = -1

  const textureBytes = (): number => {
    const page = atlas.canvas.width * atlas.canvas.height * 4 * (4 / 3)
    const slip = SLIP.wide * SLIP.tall * 4 * (4 / 3)
    return Math.round(page + slip + edgeMat.textureBytes + (pinParts.brass?.made.textureBytes ?? 0) + (pinParts.leather?.made.textureBytes ?? 0)
      + under.textureBytes + over.textureBytes)
  }

  // ── what it shows ──
  let faces = facesFor(read, ask().shown)
  const paint = (): void => {
    if (gone) return
    const look = lookNow()
    const lang = locale()
    const sayFace = (key: string, params?: Record<string, string | number>): string => word(key, params)
    atlas.ctx.clearRect(0, 0, atlas.canvas.width, atlas.canvas.height)
    faces.forEach((face, i) => {
      const layout: FaceLayout | null = face === 'blank' ? null : layoutFace(face, measurer, sayFace, lang)
      paintFace(atlas.ctx, { x: (i % ATLAS.across) * cell.w, y: Math.floor(i / ATLAS.across) * cell.h, w: cell.w, h: cell.h }, layout, maps, look, i + 1, tierNow() === 'low')
    })
    refreshTexture(atlasTexture)
    paintHungTag(tagCanvas.ctx, layoutHungTag(countIn(read?.count ?? 0, lang), word(SHEAF_KEYS.slip), measurer, SLIP_PX_PER_UNIT, SLIP_SIZE), { mark: 'hole', cut: 'round' }, look, SLIP_SIZE)
    refreshTexture(tagTexture)
  }
  // Paint again once the hands are in: a measure taken while a fallback
  // face stands in breaks the lines elsewhere.
  for (const style of [TYPE.hand, TYPE.caption, TYPE.number, TYPE.label]) {
    void fontReady(textFont(style, 18).font).then(ready => { if (ready && !gone) paint() })
  }

  // ── where each thing lies ──
  const count = (): number => faces.length
  const blockThick = (): number => {
    const extra = read ? Math.max(0, read.count - read.sheets.length) : 0
    return extra > 0 ? Math.min(BLOCK_MOST, extra * BLOCK_EACH) : 0
  }
  const motion = sheets.map((_, i) => motionAt(sheetPose(i, Math.max(1, count()), handling, blockThick())))
  const fan = held(handling.fanned ? 1 : 0)
  const reach = held(handling.fanned ? 1 : 0)
  let goal: SheafReach = { scale: 1, x: 0, y: 0, z: 0 }
  const travel = (): number => {
    const pace = motionFor(calm())
    return pace.moves ? pace.depth / 1000 : 0
  }
  const poseAll = (span = travel()): void => {
    const n = Math.max(1, count())
    const base = blockThick()
    motion.forEach((tweens, i) => {
      const pose = sheetPose(i, n, handling, base)
      // Fanning out, the top sheets go first; gathering, the bottom ones.
      const delay = span > 0 ? (handling.fanned ? i : n - 1 - i) * 0.025 : 0
      aim(tweens.turn, pose.turn, now + delay, span)
      aim(tweens.slide, pose.slide, now + delay, span)
      aim(tweens.rise, pose.rise, now + delay, span)
      aim(tweens.side, pose.side, now + delay, span)
      aim(tweens.shift, pose.shift, now + delay, span)
    })
    aim(fan, handling.fanned ? 1 : 0, now, span)
    aim(reach, handling.fanned ? 1 : 0, now, span)
  }
  // `aim` from a start in the future holds the old value until then.
  const tweenAt = (tween: Tween): number => (now < tween.start ? tween.from : valueOf(tween, now))

  // ── brought up to be read ──
  /** The camera the frame draws with: the one that stands in the scene the
   *  sheaf stands in. None in a spec or before it is seated. */
  const cameraOf = (): P.Camera3D | null => {
    let top: P.Container3D = node
    while (top.parent) top = top.parent as P.Container3D
    if (top === node) return null
    for (const child of top.children) if (child instanceof p3d.Camera3D) return child
    return null
  }
  const sight = (): SheafSight | null => {
    const camera = cameraOf()
    if (!camera || camera.mode !== 'perspective') return null
    const screen = (context.renderer as { screen?: { width: number; height: number } } | undefined)?.screen
    const width = screen?.width || globalThis.innerWidth || 0
    const height = screen?.height || globalThis.innerHeight || 0
    if (!(width > 0 && height > 0)) return null
    const focal = height / 2 / Math.tan((camera.fov * Math.PI) / 360)
    return {
      width, height,
      project: (x, y, z) => {
        const seen = camera.toLocal({ x, y, z }, node)
        if (!(seen.z < -1e-6)) return null
        return { x: width / 2 + (seen.x / -seen.z) * focal, y: height / 2 - (seen.y / -seen.z) * focal }
      },
    }
  }
  /** Where it is brought to for the way it is handled now: the hand and the
   *  part being read, as their poses put them. */
  const reachNow = (): SheafReach | null => {
    const seen = sight()
    if (!seen) return null
    const n = Math.max(1, count())
    const base = blockThick()
    const poses = Array.from({ length: n }, (_, i) => sheetPose(i, n, handling, base))
    const slip = (read?.count ?? 0) > 0 ? slipCorners(handling.fanned ? SHEAF_FAN.shift : 0) : []
    const handFan = boxOf([...poses.flatMap(pose => sheetCorners(pose)), ...slip])
    const readNow = handling.opening ?? handling.lifted ?? 0
    const readBox = boxOf([...sheetCorners(poses[Math.min(readNow, n - 1)]!), ...slip])
    return reachFor(seen, handFan, readBox)
  }

  const show = (): void => {
    if (gone) return
    // Brought up while it is spread, put back as it is gathered.
    if (handling.fanned) goal = reachNow() ?? goal
    const r = valueOf(reach, now)
    const scale = 1 + (goal.scale - 1) * r
    lifted.scale.set(scale, scale, scale)
    lifted.position.set(goal.x * r, goal.y * r, goal.z * r)

    const n = count()
    const base = blockThick()
    const fanned = valueOf(fan, now)
    let top = SHEAF_FLOOR + base
    let bottom: { x: number; y: number; turn: number } = { x: 0, y: SHEAF_REST_Y, turn: 0 }
    for (let i = 0; i < SHEAF_HOLDS; i++) {
      const sheet = sheets[i]!
      const visible = i < n
      sheet.visible = visible
      const shadeNode = overs[i]!
      shadeNode.visible = visible && i < n - 1 && fanned > 1e-3
      if (!visible) continue
      const tweens = motion[i]!
      const pose: SheetPose = { turn: tweenAt(tweens.turn), slide: tweenAt(tweens.slide), rise: tweenAt(tweens.rise), side: tweenAt(tweens.side), shift: tweenAt(tweens.shift) }
      const middle = sheetMiddle(pose)
      const z = SHEAF_FLOOR + pose.rise
      sheet.position.set(middle.x, middle.y, z)
      sheet.rotation.z = pose.turn
      top = Math.max(top, z)
      // Its shadow: thrown further from it the higher it is; the fan lies
      // near the desk, so only the sheet drawn up throws one far.
      const fall = shadowFall(KEY_FROM, Math.min(SHADOW_HEIGHT_MOST, pose.rise - base))
      if (i === n - 1) bottom = { x: middle.x, y: middle.y, turn: pose.turn }
      const lies = i === n - 1 ? under.node : shadeNode
      lies.position.set(middle.x + fall.x, middle.y + fall.y, SHEAF_FLOOR + base + 0.01 + (n - i) * 0.002)
      lies.rotation.z = pose.turn
      if (i === n - 1) {
        const weight = 1 / (1 + Math.max(0, pose.rise - base) * 0.5)
        for (const one of underAlphas) one.material.alpha = one.alpha * weight
      }
    }
    // The sheets over the bottom one throw light shadows, and only spread.
    const weight = fanned * FAN_SHADE
    if (Math.abs(weight - overWeight) > 1e-4) {
      overWeight = weight
      for (const one of overAlphas) one.material.alpha = one.alpha * weight
    }
    // The block lies on the desk under them all, under the back of the hand
    // when they are spread, so it is never seen as a card of its own.
    block.visible = base > 0
    if (base > 0) {
      block.scale.set(1, 1, base)
      block.position.set(bottom.x, bottom.y, SHEAF_FLOOR + base / 2)
      block.rotation.z = bottom.turn
    }
    // The pin and the slip lie over every sheet, the one being read too: the
    // way back is always in front.
    const shift = SHEAF_FAN.shift * fanned
    pin.position.set(SHEAF_PIN.x + shift, SHEAF_PIN.y, top + 0.08)
    tag.visible = (read?.count ?? 0) > 0
    const middle = slipMiddle(shift)
    tag.position.set(middle.x, middle.y, top + 0.04)
    tag.rotation.z = SHEAF_SLIP_TURN
  }

  const handle = (next: SheafHandling, span?: number): void => {
    if (gone) return
    const was = handling.fanned
    handling = next
    // Held facing the front while it is spread, let go as it is gathered.
    if (next.fanned !== was) { try { scene?.hold(next.fanned) } catch { /* a scene that cannot hold it */ } }
    poseAll(span)
    show()
  }

  const sheetOf = (part: P.Container3D | null | undefined): number | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const index = sheets.indexOf(at as P.Mesh3D)
      if (index >= 0) return index
    }
    return null
  }
  const readable = (): number => read?.sheets.length ?? 0

  /** A press with no sheet to show: a riffle at once, the sheets read again,
   *  and the press carried out if they come in time. */
  const nudge = (): void => {
    waitingSince = now
    nudgedUntil = now + NUDGE_FOR
    if (!handling.fanned && !handling.riffled) handle({ ...handling, riffled: true }, calm() ? 0 : motionFor(false).state / 1000)
    reread()
  }

  /** A press on sheet `index` (null: on anything else), as `pressed` reads it. */
  const press = (index: number | null): void => {
    const n = readable()
    if (n === 0) { nudge(); return }
    waitingSince = -1
    const { next, open } = pressed(handling, index, n)
    if (next === handling) return
    handle(next)
    if (open !== null && read) {
      openedAt = now
      source.open(read.sheets[open]!)
    }
  }

  // ── reading ──
  const apply = (next: SheafRead): void => {
    if (gone) return
    read = next
    faces = facesFor(read, ask().shown)
    // A sheet that is gone cannot stay lifted.
    if (handling.fanned && (readable() === 0 || (handling.lifted ?? 0) >= readable())) handle(readable() ? pressed(SHEAF_AT_REST, 0, readable()).next : SHEAF_AT_REST, 0)
    else if (!handling.fanned && (scene?.level ?? 0) > 0 && readable() > 0) handle(pressed(SHEAF_AT_REST, 0, readable()).next, 0)
    // A press that waited for these sheets is carried out now.
    const waited = waitingSince >= 0 && now - waitingSince <= WAIT_FOR_SHEETS
    waitingSince = -1
    if (waited && !handling.fanned && readable() > 0) press(null)
    paint()
    poseAll(0)
    show()
  }
  const reread = (): void => {
    const asked = ask()
    const mine = ++reading
    void source.read(asked).then(next => { if (mine === reading) apply(next) }, () => undefined)
  }

  const stopSource = source.watch(() => { if (!gone) reread() })
  let seen = { look: lookNow(), tier, locale: locale() }
  const stopScene = scene?.watch(() => {
    if (gone) return
    const next = { look: lookNow(), tier: tierNow(), locale: locale() }
    if (next.look !== seen.look || next.locale !== seen.locale) paint()
    seen = { ...next, tier: seen.tier }
  })

  const acts: readonly DecorAct[] = Object.freeze([
    {
      key: SHEAF_KEYS.spread, label: sheafEnglish(SHEAF_KEYS.spread),
      ready: () => !gone && !handling.fanned && readable() > 0,
      run: (): void => { if (!handling.fanned) press(null) },
    },
    {
      key: SHEAF_KEYS.next, label: sheafEnglish(SHEAF_KEYS.next),
      ready: () => !gone && readable() > 0 && handling.opening === null,
      run: (): void => { if (readable() > 0 && handling.opening === null) handle(stepLifted(handling, readable(), 1)) },
    },
    {
      key: SHEAF_KEYS.previous, label: sheafEnglish(SHEAF_KEYS.previous),
      ready: () => !gone && readable() > 0 && handling.opening === null,
      run: (): void => { if (readable() > 0 && handling.opening === null) handle(stepLifted(handling, readable(), -1)) },
    },
    {
      key: SHEAF_KEYS.open, label: sheafEnglish(SHEAF_KEYS.open),
      ready: () => !gone && handling.fanned && handling.lifted !== null && handling.opening === null,
      run: (): void => { if (handling.fanned && handling.lifted !== null) press(handling.lifted) },
    },
    {
      key: SHEAF_KEYS.gather, label: sheafEnglish(SHEAF_KEYS.gather),
      ready: () => !gone && handling.fanned,
      run: (): void => { handle(SHEAF_AT_REST) },
    },
  ])

  const instance: SheafInstance = {
    node,
    extent: SHEAF_EXTENT,
    rest: SHEAF_REST,
    portable: true,
    acts,
    get handling() { return handling },
    get showing() { return props },
    get read() { return read },
    get spoken() { return sheafSpoken(read, handling, word, locale()) },
    get textureBytes() { return textureBytes() },
    get reached() { return lifted.scale.x },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      // A riffle a press made settles back, unless a pointer is over it.
      if (nudgedUntil >= 0 && now >= nudgedUntil) {
        nudgedUntil = -1
        if (!pointed && !handling.fanned && handling.riffled) handle({ ...handling, riffled: false }, calm() ? 0 : motionFor(false).state / 1000 * 1.6)
      }
      // A press the scene took as a way in that led nowhere: it is spread here.
      if (enteredAt >= 0 && now - enteredAt >= ENTER_GRACE) {
        enteredAt = -1
        if (!handling.fanned) press(null)
      }
      // An opened sheet has gone where it was opened: the rest are gathered.
      if (handling.opening !== null && openedAt >= 0 && now - openedAt >= travel() + OPENED_FOR) {
        openedAt = -1
        handle(SHEAF_AT_REST)
      }
      show()
    },

    tap(part: P.Container3D): DecorAsk | void {
      if (gone) return
      const index = sheetOf(part)
      if (!handling.fanned) {
        // One press in, where the scene has a depth for it; else it is
        // brought up and spread here.
        if ((scene?.level ?? 0) === 0 && scene?.enter?.()) { enteredAt = now; return }
        press(index)
        return
      }
      press(index)
    },

    hovered(on: boolean): void {
      pointed = on
      // A sheaf that read nothing reads again when a hand comes near: the
      // hive's services may have come since (milestone 2).
      if (on && !gone && readable() === 0) reread()
      if (gone || handling.fanned || handling.riffled === on) return
      handle({ ...handling, riffled: on }, calm() ? 0 : motionFor(false).state / 1000 * 1.6)
    },

    carried(on: boolean): void {
      if (gone || !on) return
      if (handling.fanned || handling.riffled) handle(SHEAF_AT_REST)
    },

    set(next: Partial<SheafProps>): void {
      if (gone) return
      const was = props
      const checked = decorProps(SHEAF_SCHEMA, next)
      const refused = new Set(checked.refused.map(refusal => refusal.field))
      const given: object = next && typeof next === 'object' ? next : {}
      const pick = <K extends keyof SheafProps>(field: K): SheafProps[K] =>
        Object.hasOwn(given, field) && !refused.has(field) && !refused.has('') ? checked.props[field] : was[field]
      props = { order: pick('order'), shown: pick('shown'), pin: pick('pin') }
      if (props.pin !== was.pin) showPin(props.pin)
      if (props.order !== was.order || Math.floor(props.shown) !== Math.floor(was.shown)) {
        const had = source.held(ask())
        if (had) apply(had)
        reread()
      }
      show()
    },

    dispose(): void {
      if (gone) return
      gone = true
      reading++
      stopSource()
      stopScene?.()
      if (handling.fanned) { try { scene?.hold(false) } catch { /* the scene is gone first */ } }
      try {
        owned.release(node)
      } finally {
        under.destroy()
        over.destroy()
      }
    },
  }

  paint()
  poseAll(0)
  show()
  if (handling.fanned) { try { scene?.hold(true) } catch { /* a scene that cannot hold it */ } }
  reread()
  return instance
}

// ── the artifact ──────────────────────────────────────────────────────

export const sheafDecor: DecorArtifactV2<typeof SHEAF_SCHEMA> = {
  name: 'sheaf',
  label: sheafEnglish(SHEAF_KEYS.label),
  labelKey: SHEAF_KEYS.label,
  shortKey: SHEAF_KEYS.short,
  hint: sheafEnglish(SHEAF_KEYS.hint),
  hintKey: SHEAF_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M34 22 L76 22 L76 68 L70 68 L70 28 L34 28 Z' },
    { path: 'M24 32 L66 32 L66 78 L24 78 Z M32 44 L32 48 L58 48 L58 44 Z M32 56 L32 60 L58 60 L58 56 Z' },
  ],
  role: 'stack',
  schema: SHEAF_SCHEMA,
  // One press deeper it is shown alone, already spread.
  depth: 'sheaf',
  // Its picture for the wall: at rest, long after it was made.
  still: { at: 2 },
  make: (context, props) => makeSheaf(context, props),
}
