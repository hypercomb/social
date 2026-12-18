// revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel-decor.ts
//
// THE FLAVOUR WHEEL, IN THE ROOM AND ON THE SHELF (W2-13). The existing
// flavour wheel (wheel/flavor-wheel.drone.ts and its service) given a
// physical face: a paper volvelle, a printed disc turning on a brass rivet
// seated on its washer, over a backing card, with an index at three o'clock. It stands in
// the flavour seal's place by answering the seal's word in a role of its own
// (kit/decor.ts: a dedicated artifact supersedes the generic seal of its
// word), and the seal is never touched.
//
// IT IS NOT A SECOND WHEEL. It keeps no list, no choice and no picker: its
// wedges are the wheel's list (flavour-wheel-geometry.ts), the foil marks on
// it are the flavours the wheel's service holds (and the entry holds under
// the word, where the scene lends a draft), and a press on it asks to use
// it, which the scene answers by opening the wheel itself (the choices
// seam's `toWheel`, which hands the word to the wheel's bee). What the wheel
// writes to the page opens with the same word the seal's line did, in every
// language (its `part`).
//
// WHAT IT LOOKS LIKE (jwize: light, business-like, the king treatment). A
// stationer's tasting wheel: cream card, the disc printed in each family's
// hue (the look's printed colours, on paper), the chosen flavours deepened
// with a foil cap at the rim cased in ink (the one flat gold on it), a domed
// brass rivet on a darker brass washer in the middle and a darker brass index
// at the notch, the card's worn edge in the paper's edge tint. It lies facing the viewer, like the seal it replaces, and
// handles as the seal does: under the pointer it rises a little and tips
// toward the viewer, carried it rises more and its shadow lengthens, and a
// press sinks it a touch before the wheel lifts out of it. With less motion
// asked for, every move arrives at once.
//
// EVERY COLOUR IS THE LOOK'S, as the room has it (`DecorScene.look`); the
// printed face is always on the hues' paper (`huePaper`).

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorArtifactV2, DecorAsk, DecorAspect, DecorChoice, DecorContext, DecorInstance, DecorPropsOf } from '../../kit/decor.js'
import { decorProps } from '../../kit/decor.js'
import { blankCanvas, canvasTexture, refreshTexture, type Ctx2D } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import { lathe, type LatheArrays, type LatheRing } from '../../kit/lathe.js'
import {
  EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, MOTION, easeAt, flavourHue, huePaper, mix, soften, toNumber, type Look, type Tier,
} from '../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import { makeMaterial, materialSupport, type MaterialSupport } from '../../look/materials.js'
import { FLAVOR_INDEX, FLAVOUR_WORD } from '../../../wheel/flavor-data.js'
import { FAMILIES, RADII, SLICES, STEP, VIEW, familyTurn } from './flavour-wheel-geometry.js'
import { FOIL, FOIL_CASING, sliceTones } from './flavour-wheel-tones.js'
import { WHEEL_KEYS, wheelEnglish } from './flavour-wheel-words.js'


/** The wheel's service, as far as the disc reads it: what is chosen, and
 *  being told when that changes. Read from the hive's IoC; never written. */
export interface WheelReading extends EventTarget {
  isSelected(flavour: string): boolean
}

/** The key the wheel's bee registers its service under. */
export const WHEEL_SERVICE_KEY = '@revolucionstyle.com/FlavorWheelService'

// ── what it varies by ─────────────────────────────────────────────────

/** How far the disc stands turned on its rivet as it lies, in degrees
 *  clockwise (the family at its notch), and whether it shows the gilt marks
 *  of the flavours chosen. */
export const WHEEL_SCHEMA = Object.freeze({
  turn: Object.freeze({ kind: 'number' as const, default: Math.round(familyTurn(0)), min: 0, max: 359 }),
  marks: Object.freeze({ kind: 'flag' as const, default: true }),
})
export type WheelProps = DecorPropsOf<typeof WHEEL_SCHEMA>

// ── its size, in its own units (the disc is 2 across) ─────────────────

/** The printed disc's radius, and the backing card's. */
const DISC = 1
const CARD = 1.1
/** The card's and the disc's thickness: card stock, a little proud. */
const CARD_THICK = 0.06
const DISC_THICK = 0.035
/** What it takes on a shelf or a desk, each way: its card and its notch. */
export const WHEEL_EXTENT = Object.freeze({ x: 2.45, y: 2.3, z: 0.4 })
/** How finely its face is printed, by the stage's tier: never so coarse
 *  that its sixty-three wedges run together at shelf size. */
export const FACE_SIZE: Readonly<Record<Tier, number>> = Object.freeze({ high: 512, mid: 256, low: 128 })
/** How many steps round its turned shapes are, by tier. */
const SEGMENTS: Readonly<Record<Tier, number>> = Object.freeze({ high: 72, mid: 48, low: 32 })
/** Its footprint, for the shadow it lays. */
const SHADOW_FOOT = 2.25

// ── how it is handled ─────────────────────────────────────────────────

export type WheelHand = 'rest' | 'hover' | 'carried'

export interface WheelPose {
  /** How far it stands off the surface, toward the viewer. */
  readonly lift: number
  /** How far its top edge tips toward the viewer, in radians. */
  readonly tip: number
  /** How large it is held. */
  readonly grow: number
  /** Its shadow, from touching (0) to lifted (1). */
  readonly shadow: number
}

export const WHEEL_POSES: Readonly<Record<WheelHand, WheelPose>> = Object.freeze({
  rest: Object.freeze({ lift: 0, tip: 0, grow: 1, shadow: 0 }),
  hover: Object.freeze({ lift: 0.16, tip: 0.12, grow: 1.04, shadow: 0.4 }),
  carried: Object.freeze({ lift: 0.42, tip: 0.22, grow: 1, shadow: 1 }),
})

/** How deep a press sinks it, and how long the press takes each way. */
const PRESS_DEPTH = 0.06
const PRESS_DOWN = MOTION.state / 1000
const PRESS_UP = MOTION.settle / 1000

/** How far into a press it is (0 none, 1 all the way down), `since` seconds after. */
export function wheelPressAt(since: number, calm: boolean): number {
  if (calm || !(since >= 0)) return 0
  if (since < PRESS_DOWN) return easeAt(EASE.arrive, since / PRESS_DOWN)
  const back = (since - PRESS_DOWN) / PRESS_UP
  return back >= 1 ? 0 : 1 - easeAt(EASE.arrive, back)
}

interface Move { readonly from: WheelPose; readonly to: WheelPose; readonly start: number; readonly span: number }

const between = (a: number, b: number, t: number): number => a + (b - a) * t

/** Where a move between two poses stands at `time`. Arrivals ease out. */
export function wheelPoseAt(move: Move, time: number): WheelPose {
  if (move.span <= 0 || time >= move.start + move.span) return move.to
  const t = easeAt(EASE.arrive, Math.max(0, (time - move.start) / move.span))
  return {
    lift: between(move.from.lift, move.to.lift, t),
    tip: between(move.from.tip, move.to.tip, t),
    grow: between(move.from.grow, move.to.grow, t),
    shadow: between(move.from.shadow, move.to.shadow, t),
  }
}

// ── the printed face ──────────────────────────────────────────────────

/** Canvas angle (radians from three o'clock, clockwise) of a wheel angle
 *  (degrees clockwise from twelve). */
const canvasAngle = (degrees: number): number => ((degrees - 90) * Math.PI) / 180

function ringShare(ctx: Ctx2D, middle: number, inner: number, outer: number, from: number, to: number): void {
  ctx.beginPath()
  ctx.arc(middle, middle, outer, canvasAngle(from), canvasAngle(to))
  ctx.arc(middle, middle, inner, canvasAngle(to), canvasAngle(from), true)
  ctx.closePath()
}

/** How much of each family's hue the printed card carries (the rest is the
 *  paper): stronger than the lifted face's tints, which carry names, because
 *  the card carries none and is seen across the room, a hand's width wide,
 *  where a lighter print reads as a pastel sheen rather than ink on card. */
export const PRINTED = Object.freeze({ wedge: 0.5, band: 0.78 })

/** A family's printed tint on the card. */
export const printedTint = (family: string, look: Look, part: keyof typeof PRINTED): string =>
  mix(flavourHue(family), huePaper(look), 1 - PRINTED[part])

/**
 * Print the wheel's face, unturned, on a square canvas `size` across: the
 * paper disc, each family's ring in its deep hue and its band round the rim,
 * each flavour's wedge in its printed tint (its deep hue with a foil cap
 * cased in ink where `chosen`), hairlines of paper between them, the disc's
 * worn edge in the paper's edge tint, and a clear centre where the rivet's
 * washer stands. Outside the disc is clear.
 */
export function paintWheelFace(ctx: Ctx2D, size: number, look: Look, chosen: (flavour: string) => boolean): void {
  const scale = size / VIEW
  const middle = size / 2
  const paper = huePaper(look)
  const r = (units: number): number => units * scale
  ctx.clearRect(0, 0, size, size)
  ctx.fillStyle = paper
  ctx.beginPath()
  ctx.arc(middle, middle, r(RADII.paper), 0, Math.PI * 2)
  ctx.fill()
  const hairline = Math.max(1, r(2))
  ctx.lineWidth = hairline
  ctx.strokeStyle = paper
  for (const family of FAMILIES) {
    const tones = sliceTones(family.id, look)
    ringShare(ctx, middle, r(RADII.hub + 4), r(RADII.family), family.start, family.end)
    ctx.fillStyle = tones.deep
    ctx.fill()
    ctx.stroke()
    ringShare(ctx, middle, r(RADII.flavour + 2), r(RADII.rim), family.start, family.end)
    ctx.fillStyle = printedTint(family.id, look, 'band')
    ctx.fill()
    ctx.stroke()
  }
  for (const slice of SLICES) {
    const tones = sliceTones(slice.family, look)
    const from = slice.middle - STEP / 2, to = slice.middle + STEP / 2
    const on = chosen(slice.id)
    ringShare(ctx, middle, r(RADII.family + 2), r(RADII.flavour), from, to)
    ctx.fillStyle = on ? tones.deep : printedTint(slice.family, look, 'wedge')
    ctx.fill()
    ctx.stroke()
    if (on) {
      ringShare(ctx, middle, r(RADII.flavour - 14), r(RADII.flavour - 1), from + 0.6, to - 0.6)
      ctx.fillStyle = FOIL
      ctx.fill()
      ctx.lineWidth = Math.max(1, r(2.5))
      ctx.strokeStyle = FOIL_CASING(look)
      ctx.stroke()
      ctx.lineWidth = hairline
      ctx.strokeStyle = paper
    }
  }
  // The paper's own worn edge, a little darker than the paper.
  ctx.lineWidth = Math.max(1, r(5))
  ctx.strokeStyle = MATERIAL_TINT.paper.edge
  ctx.beginPath()
  ctx.arc(middle, middle, r(RADII.paper) - ctx.lineWidth / 2, 0, Math.PI * 2)
  ctx.stroke()
}

// ── the shapes ────────────────────────────────────────────────────────

/** The backing card: a thin round card, its edge softened. */
export const cardProfile = (): LatheRing[] => [
  { x: -CARD_THICK, r: 0 },
  { x: -CARD_THICK, r: CARD - 0.02 },
  { x: -CARD_THICK + 0.01, r: CARD },
  { x: -0.01, r: CARD },
  { x: 0, r: CARD - 0.02 },
  { x: 0, r: 0 },
]

/** The printed disc on it. */
export const discProfile = (): LatheRing[] => [
  { x: 0, r: 0 },
  { x: 0, r: DISC - 0.01 },
  { x: 0.004, r: DISC },
  { x: DISC_THICK - 0.004, r: DISC },
  { x: DISC_THICK, r: DISC - 0.01 },
  { x: DISC_THICK, r: 0 },
]

/** The washer the rivet is seated on: a thin brass ring a little wider than
 *  the clear centre, so the families' ring runs right up to it. */
export const WASHER = (RADII.hub + 8) / RADII.paper * DISC
export const washerProfile = (): LatheRing[] => [
  { x: DISC_THICK, r: 0 },
  { x: DISC_THICK, r: WASHER },
  { x: DISC_THICK + 0.008, r: WASHER },
  { x: DISC_THICK + 0.01, r: WASHER - 0.006 },
  { x: DISC_THICK + 0.01, r: 0 },
]

/** The rivet: a low brass dome on its washer. */
export const rivetProfile = (): LatheRing[] => {
  const hub = (RADII.hub / RADII.paper) * DISC * 0.86
  const seat = DISC_THICK + 0.01
  return [
    { x: seat, r: 0 },
    { x: seat, r: hub },
    { x: seat + 0.022, r: hub * 0.95 },
    { x: seat + 0.044, r: hub * 0.76 },
    { x: seat + 0.056, r: hub * 0.44 },
    { x: seat + 0.06, r: 0 },
  ]
}

/** A flat square facing +Z, `half` each way from its middle. */
function faceArrays(half: number): LatheArrays {
  return {
    positions: new Float32Array([-half, half, 0, half, half, 0, -half, -half, 0, half, -half, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

/** The index at three o'clock, in the darker brass of the washer: a flat
 *  wedge pointing in over the disc's edge, its top and its three sides. */
export function notchArrays(): LatheArrays {
  const z0 = DISC_THICK + 0.002, z1 = DISC_THICK + 0.022
  const tip = { x: DISC - 0.12, y: 0 }, top = { x: CARD + 0.03, y: 0.075 }, bottom = { x: CARD + 0.03, y: -0.075 }
  const corners = [tip, top, bottom]
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = []
  const add = (x: number, y: number, z: number, n: readonly number[], u: number, v: number): number => {
    positions.push(x, y, z); normals.push(n[0]!, n[1]!, n[2]!); uvs.push(u, v)
    return positions.length / 3 - 1
  }
  // The top, facing the viewer.
  const t = corners.map((c, i) => add(c.x, c.y, z1, [0, 0, 1], i / 2, 0))
  indices.push(t[0]!, t[2]!, t[1]!)
  // The three sides.
  for (let i = 0; i < 3; i++) {
    const a = corners[i]!, b = corners[(i + 1) % 3]!
    const nx = b.y - a.y, ny = a.x - b.x, length = Math.hypot(nx, ny) || 1
    const n = [nx / length, ny / length, 0]
    const p = add(a.x, a.y, z1, n, 0, 0), q = add(b.x, b.y, z1, n, 1, 0)
    const s = add(b.x, b.y, z0, n, 1, 1), w = add(a.x, a.y, z0, n, 0, 1)
    indices.push(p, w, q, q, w, s)
  }
  return {
    positions: new Float32Array(positions), normals: new Float32Array(normals),
    uvs: new Float32Array(uvs), indices: new Uint32Array(indices),
  }
}

// ── its aspect ────────────────────────────────────────────────────────

/** The wheel's own answers, read live from the wheel's list: the same the
 *  flavour seal offered, so the scene's answers seam finds the word answered
 *  (its line, and the wheel opening through the choices seam). */
export const wheelAnswers = (): DecorChoice[] =>
  [...FLAVOR_INDEX.values()].map(({ category, note }) => ({ label: note.label, group: category.label, id: note.id }))

const WHEEL_ASPECT: DecorAspect = Object.freeze({
  part: wheelEnglish(WHEEL_KEYS.part),
  partKey: WHEEL_KEYS.part,
  choices: wheelAnswers,
})

// ── the artifact ──────────────────────────────────────────────────────

/** One wheel, made, with the notices a frame may give it. */
export interface WheelInstance extends DecorInstance<WheelProps> {
  readonly hand: WheelHand
  hovered(on: boolean): void
  carried(on: boolean): void
  set(props: Partial<WheelProps>): void
  /** The flavours its face shows chosen now. */
  readonly marked: readonly string[]
  /** What its pictures weigh, for the harness's tally. */
  readonly textureBytes: number
}

/** A shadow that fades in and out with the pose. */
interface Fade { readonly made: ContactShadow; readonly alphas: readonly { readonly material: P.BaseMaterial3D; readonly alpha: number }[]; weight: number }

function fadeOf(made: ContactShadow): Fade {
  const alphas = made.node.children.map(child => {
    const material = (child as unknown as P.Mesh3D).material
    return { material, alpha: material.alpha }
  })
  return { made, alphas, weight: 1 }
}

function fadeTo(fade: Fade, weight: number): void {
  if (Math.abs(fade.weight - weight) < 1e-4) return
  fade.weight = weight
  fade.made.node.visible = weight > 1e-3
  for (const one of fade.alphas) one.material.alpha = one.alpha * weight
}

const isTier = (tier: unknown): tier is Tier => tier === 'low' || tier === 'mid' || tier === 'high'

/** The wheel's service, where the hive has one up. */
const wheelService = (): WheelReading | undefined => {
  try {
    const found = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(WHEEL_SERVICE_KEY) as WheelReading | undefined
    return found && typeof found.isSelected === 'function' && typeof found.addEventListener === 'function' ? found : undefined
  } catch { return undefined }
}

/** Make one wheel. */
export function makeFlavourWheel(context: DecorContext, given?: Partial<WheelProps>): WheelInstance {
  const { pixi, p3d, scene } = context
  const look = scene?.look ?? LOOK
  const tier: Tier = isTier(scene?.tier) ? scene!.tier : 'high'
  const calm = (): boolean => !!scene?.calm
  const support: MaterialSupport = materialSupport(context)
  const full = support.floatColourBuffer && tier !== 'low'
  const owned = new Owned()
  let props: WheelProps = { ...decorProps(WHEEL_SCHEMA, given).props }
  const word = scene?.word ?? FLAVOUR_WORD

  // ── what it shows chosen ──
  const service = wheelService()
  const drafted = (): readonly unknown[] => {
    try { return scene?.draft?.read(word) ?? [] } catch { return [] }
  }
  const chosenNow = (): string[] => {
    if (!props.marks) return []
    const said = new Set(drafted().map(value => String(value)))
    return SLICES.filter(slice => said.has(slice.id) || !!service?.isSelected(slice.id)).map(slice => slice.id)
  }
  let marked = chosenNow()

  // ── its printed face ──
  const S = Math.min(FACE_SIZE[tier], Math.max(64, support.maxTextureSize))
  const surface = blankCanvas(S, S)
  const paint = (): void => {
    if (!surface.ctx) return
    const set = new Set(marked)
    paintWheelFace(surface.ctx, S, look, flavour => set.has(flavour))
  }
  paint()
  const picture: Texture = owned.texture(canvasTexture({ pixi }, surface.canvas, { repeat: false, anisotropy: Math.min(4, support.anisotropy) }))
  const textureBytes = Math.round(S * S * 4 * (4 / 3))

  // ── its shapes ──
  const node = new p3d.Container3D()
  node.label = 'journal:flavour-wheel'
  const body = new p3d.Container3D({ parent: node })
  const segments = SEGMENTS[tier]
  const mesh = (arrays: LatheArrays, material: P.BaseMaterial3D, parent: P.Container3D, label: string): P.Mesh3D => {
    const shape = owned.thing(new p3d.Geometry3D(arrays))
    const made = new p3d.Mesh3D({
      geometry: shape, material, parent,
      castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
    })
    made.label = `journal:flavour-wheel:${label}`
    return made
  }
  // The backing card is the paper's worn edge tint: a card a shade darker
  // than the printed disc on it, so the disc's own edge reads against it.
  const card = owned.thing(makeMaterial(context, 'paper', { tint: 'edge', support, tier: tier === 'high' ? 'mid' : tier, repeat: [2, 1] }))
  const cardMesh = mesh(lathe(cardProfile(), segments), card.material, body, 'card')
  cardMesh.rotation.y = -Math.PI / 2
  // The disc turns on its rivet: its own node, turned about the view axis.
  const disc = new p3d.Container3D({ parent: body })
  const discMaterial = owned.thing(full
    ? new p3d.Material3D({ label: 'journal:flavour-wheel:disc:full', baseColor: toNumber(soften(huePaper(look), 0.2, look)), roughness: 0.9, metallic: 0 })
    : new p3d.PhongMaterial({
      label: 'journal:flavour-wheel:disc:plain', baseColor: toNumber(soften(huePaper(look), 0.2, look)),
      specularColor: toNumber(MAP_DATA.full), shininess: 6, specularStrength: 0.05,
    }))
  mesh(lathe(discProfile(), segments), discMaterial, disc, 'disc').rotation.y = -Math.PI / 2
  const faceCommon = { baseColor: toNumber(MAP_DATA.full), baseColorTexture: picture, alphaMode: 'mask' as const, alphaCutoff: 0.5 }
  const faceMaterial = owned.thing(full
    ? new p3d.Material3D({ ...faceCommon, label: 'journal:flavour-wheel:face:full', roughness: 0.85, metallic: 0 })
    : new p3d.PhongMaterial({ ...faceCommon, label: 'journal:flavour-wheel:face:plain', specularColor: toNumber(MAP_DATA.full), shininess: 6, specularStrength: 0.05 }))
  const printed = mesh(faceArrays(DISC), faceMaterial, disc, 'face')
  printed.position.set(0, 0, DISC_THICK + 0.001)
  // The rivet's dome catches the light in the brass's bright tint; its
  // washer and the index are the brass's shade, so nothing on the card but
  // a chosen flavour's foil is a flat bright gold.
  const brass = owned.thing(makeMaterial(context, 'brass', { tint: 'bright', support, tier: tier === 'high' ? 'mid' : tier }))
  const darkBrass = owned.thing(makeMaterial(context, 'brass', { tint: 'shade', support, tier: 'low' }))
  mesh(lathe(washerProfile(), Math.max(24, segments / 2)), darkBrass.material, body, 'washer').rotation.y = -Math.PI / 2
  mesh(lathe(rivetProfile(), Math.max(24, segments / 2)), brass.material, body, 'rivet').rotation.y = -Math.PI / 2
  mesh(notchArrays(), darkBrass.material, body, 'notch')

  // ── its shadows: touching, and lifted; the pose weighs them ──
  const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
  const shadows: Fade[] = []
  const shadowOf = (level: 'contact' | 'rest', lift: number): Fade => {
    const made = makeContactShadow(context, { look, fall }, { width: SHADOW_FOOT, depth: SHADOW_FOOT, lift, level, round: true, tier })
    made.node.position.z = -CARD_THICK - 0.01 - shadows.length * 0.002
    node.addChildAt(made.node, 0)
    const fade = fadeOf(made)
    shadows.push(fade)
    return fade
  }
  const touching = shadowOf('contact', CARD_THICK * 2)
  const lifted = shadowOf('rest', CARD_THICK * 2 + WHEEL_POSES.carried.lift * 0.4)

  // ── handling ──
  let now = 0
  let hand: WheelHand = 'rest'
  let move: Move = { from: WHEEL_POSES.rest, to: WHEEL_POSES.rest, start: 0, span: 0 }
  let pressed = -1
  let dirty = false
  let gone = false

  const turnTo = (): void => { disc.rotation.z = -(props.turn * Math.PI) / 180 }
  const stand = (pose: WheelPose, sunk: number): void => {
    const s = pose.grow * (1 - sunk * PRESS_DEPTH)
    body.scale.set(s, s, s)
    body.position.set(0, 0, pose.lift - sunk * DISC_THICK)
    body.rotation.x = -pose.tip
    fadeTo(touching, 1 - pose.shadow)
    fadeTo(lifted, pose.shadow * 0.7)
  }
  const show = (): void => { stand(wheelPoseAt(move, now), pressed < 0 ? 0 : wheelPressAt(now - pressed, calm())) }
  const handTo = (next: WheelHand): void => {
    if (gone || next === hand) return
    const span = calm() ? 0 : (hand === 'carried' || next === 'carried' ? MOTION.settle : MOTION.state) / 1000
    move = { from: wheelPoseAt(move, now), to: WHEEL_POSES[next], start: now, span }
    hand = next
    show()
  }
  /** What is chosen changed: printed again on the next step. */
  const reread = (): void => {
    const next = chosenNow()
    if (next.length === marked.length && next.every((id, i) => id === marked[i])) return
    marked = next
    dirty = true
  }
  service?.addEventListener('change', reread)
  let unwatch: (() => void) | undefined
  try { unwatch = scene?.draft?.watch(changed => { if (changed === word) reread() }) } catch { unwatch = undefined }

  turnTo()
  show()

  return {
    node,
    extent: WHEEL_EXTENT,
    // It lies still facing the viewer: nothing loops for attention.
    rest: { yaw: 0, pitch: 0.1, sway: 0 },
    portable: true,
    get hand() { return hand },
    get marked() { return [...marked] },
    textureBytes,
    hovered(on: boolean): void {
      if (hand === 'carried') return
      handTo(on ? 'hover' : 'rest')
    },
    carried(on: boolean): void {
      handTo(on ? 'carried' : 'rest')
    },
    set(next: Partial<WheelProps>): void {
      if (gone) return
      const read = decorProps(WHEEL_SCHEMA, { ...props, ...next })
      const marks = read.props.marks !== props.marks
      props = { ...read.props }
      turnTo()
      if (marks) reread()
    },
    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      if (dirty) {
        dirty = false
        paint()
        try { refreshTexture(picture) } catch { /* not uploaded yet */ }
      }
      show()
    },
    tap: (): DecorAsk => {
      if (!gone) {
        pressed = now
        show()
      }
      // The scene answers by opening the wheel itself.
      return 'use'
    },
    dispose(): void {
      if (gone) return
      gone = true
      service?.removeEventListener('change', reread)
      try { unwatch?.() } catch { /* already gone */ }
      for (const fade of shadows.splice(0)) fade.made.destroy()
      owned.release(node)
    },
  }
}

/** The flavour wheel, as an artifact: it answers the flavour seal's word in
 *  the role of a prop, so it stands in the seal's place, set out where the
 *  room sets props out and in the box beside the seals where it does not. */
export const flavourWheelDecor: DecorArtifactV2<typeof WHEEL_SCHEMA> = Object.freeze({
  name: FLAVOUR_WORD,
  label: wheelEnglish(WHEEL_KEYS.label),
  labelKey: WHEEL_KEYS.label,
  hint: wheelEnglish(WHEEL_KEYS.hint),
  hintKey: WHEEL_KEYS.hint,
  aspect: WHEEL_ASPECT,
  role: 'prop',
  schema: WHEEL_SCHEMA,
  // It lies still until it is pressed.
  still: { at: 0 },
  make: (context: DecorContext, props?: WheelProps) => makeFlavourWheel(context, props),
})
