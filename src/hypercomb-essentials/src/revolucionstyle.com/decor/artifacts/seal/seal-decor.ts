// revolucionstyle.com/decor/artifacts/seal/seal-decor.ts
//
// THE ASPECTS — wax seals on the shelf beside the page.
//
// Each aspect of a cigar (its flavour, its strength, which cigar it was) is
// its own artifact (kit/decor.ts): a small seal of wax, pressed with the
// aspect's device, that is picked up and set down on the page. What it tells
// the page is the artifact's own `aspect`: the word its line opens with, and
// the answers it offers. The page and the frame know nothing about any of
// them, and a seal knows nothing about the page: its answers open through the
// choices seam (scene/seams/choices.ts, the picker panel), and the flavour
// seal's through the flavour wheel, which the seam hands its word to.
//
// This file is the seal MAKER. What each seal is (its word and what it tells)
// is its own data file under `seals/`, its words are words/words.json, and
// the maker reads them (`sealDecor`). A new aspect is one more data file
// there, offered by seal.drone.ts, or one more artifact added to the registry
// by another module (which then stands in the seal's place, kit/decor.ts).
//
// WHAT IT LOOKS LIKE (jwize, 2026-12-08: light, business-like, the name red
// for the wax). Every seal is the same wax, the room's `nameRed`, as a
// stationer's seals are: what tells one from another is the DEVICE pressed
// into it and its name on the shelf, never a colour of its own. It lies
// facing the viewer: a puddle of wax with an uneven spread edge, a raised
// rim where the die met it, and the die's face pressed into the middle. The
// face is EMBOSSED: a beaded ring and the aspect's device stand up out of
// the wax, lit from the look's key (a relief drawn as a normal map, on the
// renderers that can carry one), and the raised device is picked out in
// the plate's cream, so it reads at shelf size (plate on name red, 10.56:1:
// the look's pairing for words on wax).
//
// THE DEVICE IS A PICTURE, NEVER A LETTER, as a cigar house's seals carry an
// emblem: a chest for the cigar kept, the wheel's rosette for flavour, rising
// bars for strength, a leaf for the wrapper, a cigar over a rule for the
// vitola, a flame for the burn, a curl of smoke for the draw, a cup for the
// pairing. Each is declared in its seal's own data file (`SealDevice`). A
// letter would depend on the language: in Arabic every seal's name begins
// with the article, and in seven more languages two names share a first
// letter, so with one wax for all, a letter would leave seals alike. A
// picture says the same in every language, and the seal's name is still on
// the shelf and in its label.
//
// LYING IN THE BOX (W2-DESK, from Milestone 1: the box read as an icon
// toolbar, eight discs in a straight row, each told only by a glyph). A seal
// lies as it fell: turned a little, by its own word, so no two lie square to
// the box alike (`SEAL_FELL`); set out in its line it is laid by hand, eight
// to twelve degrees one way or the other (`SEAL_LAID`). It wears a PAPER TAG
// of its word (seal-tag.ts): in the box, a slip of card tucked under its
// lower edge; set out, a slip beside it, its near end under the wax, on the
// side away from the header's middle. The word is in the look's label type,
// in the participant's language, and NEVER SMALLER THAN THE LOOK'S SMALLEST
// TEXT (W2-DESK fix round, from its judges: words of 5 to 7 px are clutter):
// the seal shows its tag at rest only where its word is drawn at 13 px or
// more (`DecorScene.pixelsPerUnit`), where nothing near lies over it or
// under it (a box fitted to many lays them too close for tags, and its tags
// are left off), and where all of it is on the surface (seal-room.ts).
// Where it cannot lie at rest, it UNFOLDS on a hover: as the seal rises, its
// tag opens below it, in front of everything near, its word grown to the
// look's smallest text, and folds away as the seal settles. Its own shadow
// falls over a slip at rest. Carried, the tag is out of sight.
//
// MOTION SHOWS STATE (seal-pose.ts). At rest it lies still, touching the
// shelf, with a contact shadow. Under the pointer it rises and tips toward
// the hand and its shadow lengthens (W2-DESK: longer than it was, so the
// lift reads); carried, more so; pressed, it sinks and comes back. The
// contract does not yet tell an artifact that a pointer is over it or that
// it is carried (the stage scales and raises what it carries on its own,
// so a carried seal does not grow again here):
// `hovered` and `carried` are the notices the seal asks for (CT1), as the
// pen asks for `carried`.
//
// EVERY COLOUR IS THE LOOK'S, as the room has it (`DecorScene.look`): the
// wax is its `nameRed`, deepened toward its shadow and softened toward its
// plate; the initial is its plate; every shadow its shadow (look/light.ts),
// falling away from its key.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorArtifactV2, DecorAsk, DecorAspect, DecorContext, DecorInstance } from '../../kit/decor.js'
import { blankCanvas, canvasTexture, type Ctx2D } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import { lathe, ringNoise, seeded, type LatheArrays, type LatheRing } from '../../kit/lathe.js'
import {
  KEY_FROM, LOOK, MAP_DATA, TYPE_FAMILY, deepen, mix, rgba, soften, toNumber, type Look, type Tier,
} from '../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import { MATERIAL_MAP_SIZE, materialSupport, reliefToNormalMap, type MaterialSupport } from '../../look/materials.js'
import { SEAL_POSES, PRESS_DEPTH, handSpan, poseAt, pressAt, type SealHand, type SealMove, type SealPose } from './seal-pose.js'
import { roomNeighbours, roomSeen, type RoomSurface } from './seal-room.js'
import {
  SEAL_TAG, SEAL_TAG_FLOOR_PX, SEAL_TAG_ONE_LINE, SEAL_TAG_PX, paintSealTag, sealTagArrays, sealTagWord, tagMiddle,
  type SealTagLie, type SealTagPicture,
} from './seal-tag.js'

type Pixi3D = typeof import('@pixi/3d')
type PixiLib = typeof import('pixi.js')

/** The die's face, as a part of the puddle's radius. */
const FACE = 0.74
/** How thick the wax lies. */
const THICK = 0.14
/** The room a seal takes, centred on its node. */
const EXTENT = Object.freeze({ x: 2.2, y: 2.2, z: 0.6 })
/** Where a shadow lies: a breath behind the wax's back, on the shelf. */
const ON_SHELF = THICK + 0.01
/** The footprint a shadow is cast from: a little inside the puddle's spread
 *  edge, which is thin and casts almost nothing. */
const SHADOW_FOOT = 1.8
/** The most of its strength a lifted seal's shadow is shown at. */
const LIFTED_STRENGTH = 0.7
/** How far the lifted shadow is thrown: from the height it is carried at,
 *  all of it (it was four tenths, and a hover barely moved its shadow). */
const LIFTED_LIFT = THICK * 2 + 0.5

/** How far a seal lying in the box is turned as it fell, at the most, in
 *  radians, by its word. */
export const SEAL_FELL = 0.3
/** How far a seal set out is turned, by its word, one way or the other: laid
 *  by hand, eight to twelve degrees (W2-DESK fix round, from its judges: a
 *  set-out line turned half as much as the box read as a column of icons). */
export const SEAL_LAID = Object.freeze({ least: 0.14, most: 0.21 })
/** How a seal rests: square to the viewer, its top tipped back a little. */
const REST_PITCH = 0.1
/** How far behind the seal's middle its tag lies (seal-tag.ts), flat on the
 *  shelf as the seal is tipped: behind the seal's shadows, so its shadow
 *  falls over the slip and the stage, drawing what is clear from the back,
 *  draws the slip first; and in front of the shelf, which lies about 0.3 of
 *  a seal's unit behind its middle where the box holds it at full size. */
const TAG_DEPTH = ON_SHELF + 0.08
/** How far in front of a seal its tag unfolds when hovered: in front of the
 *  seal raised, and of everything lying near it. */
const UNFOLD_FORWARD = 0.9
/** How far a neighbour's wax reaches from its middle, its uneven edge and
 *  all: what a tag keeps clear of. */
const WAX_REACH = 1.1
/** How often, in seconds, a seal asks again whether its tag can lie at rest
 *  (`judge` in `makeSeal`): the room can change round it without its
 *  being told. */
const REJUDGE = 0.25

/** A number from -1 to 1, the same each time, from a seal's seed: how it
 *  fell, and how its tag lies. */
function hashed(seed: number, salt: number): number {
  const s = Math.sin((seed + 1) * salt) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}

/** One part of a device, drawn on a square 100 across with the die's middle
 *  at (50, 50); everything stays within `DEVICE_REACH` of the middle, inside
 *  the beads. A `path` is absolute M, L, C, Q and Z steps: filled (a subpath
 *  inside another is a hole) or, with `line`, drawn as a line that wide with
 *  round ends. A `dot` is a filled circle: its middle and its radius. */
export type SealDevicePart =
  | { readonly path: string; readonly line?: number }
  | { readonly dot: readonly [number, number, number] }

/** What the die presses into a seal: a small picture of its aspect. */
export type SealDevice = readonly SealDevicePart[]

/** How far from the die's middle a device may reach, on its square of 100:
 *  short of the beads (at 37), so the two never run together. */
export const DEVICE_REACH = 34

/** What one seal is: its word, how it is called and what a press does (each
 *  with its key, words/words.json), the device its die presses, and what it
 *  tells the page. */
export interface SealSpec {
  readonly name: string
  readonly label: string
  readonly labelKey: string
  readonly hint: string
  readonly hintKey: string
  readonly device: SealDevice
  readonly aspect: DecorAspect
}

/** One seal, made: a decoration, and the two notices it asks a frame for. */
export interface SealInstance extends DecorInstance {
  /** What the hand is doing with it now. */
  readonly hand: SealHand
  /** A pointer came over it, or left it. */
  hovered(on: boolean): void
  /** It was picked up, or set down. */
  carried(on: boolean): void
}

// ── the face ──────────────────────────────────────────────────────────

/** Draw a device on `ctx`, whose square of 100 is `S` across. A part that
 *  cannot be drawn here (no Path2D) is left out, never half drawn. */
function drawDevice(ctx: Ctx2D, S: number, device: SealDevice): void {
  const Path = (globalThis as { Path2D?: typeof Path2D }).Path2D
  ctx.save()
  ctx.scale(S / 100, S / 100)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const part of device) {
    if ('dot' in part) {
      const [x, y, r] = part.dot
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      continue
    }
    if (!Path) continue
    const shape = new Path(part.path)
    if (part.line) {
      ctx.lineWidth = part.line
      ctx.stroke(shape)
    } else ctx.fill(shape, 'evenodd')
  }
  ctx.restore()
}

/** What the die pressed, drawn in `ink` on whatever is under it: the rim's
 *  ring, the beads inside it and the device (or `only` the ring and beads,
 *  or only the device). Called for the picture and for the relief alike, so
 *  the two cannot disagree. */
function dieMarks(ctx: Ctx2D, S: number, device: SealDevice, ink: string, shift = 0, only?: 'ring' | 'device'): void {
  const c = S / 2
  ctx.save()
  ctx.translate(shift, shift)
  ctx.fillStyle = ink
  ctx.strokeStyle = ink
  if (only !== 'device') dieRing(ctx, S, c)
  if (only !== 'ring') drawDevice(ctx, S, device)
  ctx.restore()
}

/** The rim of the die, and the beads inside it. */
function dieRing(ctx: Ctx2D, S: number, c: number): void {
  ctx.lineWidth = S * 0.03
  ctx.beginPath()
  ctx.arc(c, c, c * 0.86, 0, Math.PI * 2)
  ctx.stroke()
  const beads = 30
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(c + Math.cos(a) * c * 0.74, c + Math.sin(a) * c * 0.74, S * 0.016, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** The face's picture: the wax lit from the key, the die's marks raised, the
 *  device picked out in the plate. Outside the circle it is clear. Exported
 *  for the spec, which reads what it draws. */
export function paintFace(ctx: Ctx2D, S: number, device: SealDevice, look: Look, seed: number): void {
  const c = S / 2
  const wax = look.nameRed
  ctx.clearRect(0, 0, S, S)
  ctx.save()
  ctx.beginPath()
  ctx.arc(c, c, c - 1, 0, Math.PI * 2)
  ctx.clip()
  // Lit from the upper left, as the key falls.
  const lit = ctx.createRadialGradient(c * 0.62, c * 0.55, S * 0.04, c, c, c * 1.05)
  lit.addColorStop(0, soften(wax, 0.14, look))
  lit.addColorStop(0.55, wax)
  lit.addColorStop(1, deepen(wax, 0.32, look))
  ctx.fillStyle = lit
  ctx.fillRect(0, 0, S, S)
  // Wax is never one tone: a few soft clouds where it cooled unevenly.
  const random = seeded(seed + 7)
  for (let i = 0; i < 9; i++) {
    const x = random() * S, y = random() * S, r = S * (0.08 + random() * 0.16)
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, r)
    cloud.addColorStop(0, rgba(random() < 0.5 ? deepen(wax, 0.2, look) : soften(wax, 0.1, look), 0.35))
    cloud.addColorStop(1, rgba(wax, 0))
    ctx.fillStyle = cloud
    ctx.fillRect(0, 0, S, S)
  }
  // The die's marks: a shade below and to the right of each (away from the
  // key), a light edge above and to the left, then the mark itself.
  const step = Math.max(1, S * 0.008)
  dieMarks(ctx, S, device, rgba(deepen(wax, 0.55, look), 0.75), step)
  dieMarks(ctx, S, device, rgba(soften(wax, 0.45, look), 0.7), -step)
  // The ring and the beads are wax; only the device is picked out, in the
  // plate, so it reads at shelf size.
  dieMarks(ctx, S, device, soften(wax, 0.16, look), 0, 'ring')
  dieMarks(ctx, S, device, look.plate, 0, 'device')
  // The wax's own dark edge where it meets the rim.
  ctx.strokeStyle = rgba(deepen(wax, 0.5, look), 0.5)
  ctx.lineWidth = S * 0.02
  ctx.beginPath()
  ctx.arc(c, c, c - S * 0.012, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

/** The face's relief, 0 (the wax) to 1 (a raised mark), softened at its
 *  edges so the marks have a bevel to catch the light. Null where a canvas
 *  cannot be read back. */
function paintRelief(S: number, device: SealDevice): Float32Array | null {
  const surface = blankCanvas(S, S)
  const ctx = surface.ctx
  if (!ctx) return null
  ctx.fillStyle = MAP_DATA.none
  ctx.fillRect(0, 0, S, S)
  ctx.filter = `blur(${Math.max(1, Math.round(S / 180))}px)`
  dieMarks(ctx, S, device, MAP_DATA.full)
  ctx.filter = 'none'
  let pixels: Uint8ClampedArray
  try { pixels = ctx.getImageData(0, 0, S, S).data } catch { return null }
  const relief = new Float32Array(S * S)
  for (let i = 0; i < relief.length; i++) relief[i] = pixels[i * 4]! / 255
  return relief
}

// ── the shape ─────────────────────────────────────────────────────────

/** The puddle of wax, turned about X: a soft back, a wide uneven edge, a
 *  raised rim, and a recess where the die pressed. */
function waxProfile(): LatheRing[] {
  return [
    { x: -THICK, r: 0 },
    { x: -THICK, r: 0.8 },
    { x: -THICK * 0.6, r: 0.97 },
    { x: 0, r: 1 },
    { x: THICK * 0.6, r: 0.95 },
    { x: THICK, r: 0.88 },
    { x: THICK, r: FACE + 0.05 },
    { x: THICK * 0.55, r: FACE },
    { x: THICK * 0.55, r: 0 },
  ]
}

/** A flat square facing +Z, for the pressed face's picture. */
function faceArrays(): LatheArrays {
  const h = FACE
  return {
    positions: new Float32Array([-h, h, 0, h, h, 0, -h, -h, 0, h, -h, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

/** A picture held as numbers, as a texture, smoothed, with smaller copies. */
function bytesTexture(pixi: PixiLib, bytes: Uint8Array, size: number): Texture {
  return new pixi.Texture({
    source: new pixi.BufferImageSource({
      resource: bytes,
      width: size,
      height: size,
      format: 'rgba8unorm',
      autoGenerateMipmaps: true,
      scaleMode: 'linear',
      mipmapFilter: 'linear',
      addressMode: 'clamp-to-edge',
    }),
  })
}

/** A tint that changes nothing: what a textured material is tinted with. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

/** The wax: a soft sheen where the device can weigh it, a plain shine where not. */
function waxMaterial(p3d: Pixi3D, look: Look, full: boolean): P.BaseMaterial3D {
  return full
    ? new p3d.Material3D({ label: 'journal:seal:wax:full', baseColor: toNumber(look.nameRed), roughness: 0.42, metallic: 0 })
    : new p3d.PhongMaterial({
      label: 'journal:seal:wax:plain', baseColor: toNumber(look.nameRed),
      specularColor: toNumber(soften(look.nameRed, 0.7, look)), shininess: 36, specularStrength: 0.35,
    })
}

/** The pressed face: its picture, its relief where there is one. */
function faceMaterial(p3d: Pixi3D, picture: Texture, relief: Texture | undefined, look: Look, full: boolean): P.BaseMaterial3D {
  const common = { baseColor: NEUTRAL(), baseColorTexture: picture, normalTexture: relief, alphaMode: 'mask' as const, alphaCutoff: 0.5 }
  return full
    ? new p3d.Material3D({ ...common, label: 'journal:seal:face:full', roughness: 0.5, metallic: 0 })
    : new p3d.PhongMaterial({
      ...common, label: 'journal:seal:face:plain',
      specularColor: toNumber(soften(look.nameRed, 0.7, look)), shininess: 30, specularStrength: 0.3,
    })
}

// ── shadows ───────────────────────────────────────────────────────────

/** A shadow that fades in and out with the pose. */
interface Fade {
  readonly made: ContactShadow
  readonly alphas: readonly { readonly material: P.BaseMaterial3D; readonly alpha: number }[]
  weight: number
}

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

// ── the artifact ──────────────────────────────────────────────────────

/** How finely a seal's face is painted at a tier: never so coarse that its
 *  device blurs at shelf size. */
const faceSize = (tier: Tier): number => Math.max(128, MATERIAL_MAP_SIZE[tier])

/** Make one seal. Exported for the frames and harnesses that ask more of it
 *  than a decoration is asked (`SealInstance.hovered`, `carried`). */
export function makeSeal(spec: SealSpec, context: DecorContext): SealInstance {
  const { pixi, p3d, scene } = context
  const look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = (): boolean => !!scene?.calm
  const support: MaterialSupport = materialSupport(context)
  const full = support.floatColourBuffer && tier !== 'low'
  const owned = new Owned()

  // No two puddles of wax run the same: the edge wanders by the seal's name.
  let seed = 0
  for (const sign of spec.name) seed = (seed * 31 + sign.charCodeAt(0)) % 997

  const S = faceSize(tier)
  const surface = blankCanvas(S, S)
  paintFace(surface.ctx, S, spec.device, look, seed)
  // A face with an edge of its own.
  const picture = owned.texture(canvasTexture({ pixi }, surface.canvas, { repeat: false, anisotropy: Math.min(4, support.anisotropy) }))
  const relief = tier === 'low' ? null : paintRelief(S, spec.device)
  const normal = relief ? owned.texture(bytesTexture(pixi, reliefToNormalMap(relief, S, 2.6), S)) : undefined

  const node = new p3d.Container3D()
  node.label = `journal:seal:${spec.name}`
  // What rises and sinks: the wax and its face. The shadows stay on the shelf.
  const body = new p3d.Container3D({ parent: node })
  body.label = 'journal:seal:body'
  const mesh = (arrays: LatheArrays, material: P.BaseMaterial3D): P.Mesh3D => {
    const shape = owned.thing(new p3d.Geometry3D(arrays))
    owned.thing(material)
    return new p3d.Mesh3D({
      geometry: shape, material, parent: body,
      castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
    })
  }
  const wax = mesh(
    lathe(waxProfile(), 40, (x, angle, r) => r > FACE + 0.06 ? r * (1 + ringNoise(x, angle, seed) * 0.07) : r),
    waxMaterial(p3d, look, full),
  )
  // Turned on a lathe about X; a seal faces the viewer.
  wax.rotation.y = -Math.PI / 2
  const face = mesh(faceArrays(), faceMaterial(p3d, picture, normal, look, full))
  face.position.set(0, 0, THICK * 0.56)

  // Two shadows on the shelf, one touching and one lifted; the pose weighs
  // them. Both fall away from the key. A seal is a few millimetres of wax,
  // so even held its shadow stays close and light: the footprint of the
  // puddle, thrown a little way (the 'rest' reach, not the 'lifted' one),
  // and never stronger than LIFTED_STRENGTH of what the look paints.
  const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
  const shadows: Fade[] = []
  const shadowOf = (level: 'contact' | 'rest', lift: number): Fade => {
    const made = makeContactShadow(context, { look, fall }, { width: SHADOW_FOOT, depth: SHADOW_FOOT, lift, level, round: true, tier })
    made.node.position.z = -ON_SHELF - shadows.length * 0.002
    node.addChildAt(made.node, 0)
    const fade = fadeOf(made)
    shadows.push(fade)
    return fade
  }
  const touching = shadowOf('contact', THICK * 2)
  const lifted = shadowOf('rest', LIFTED_LIFT)

  // As it fell: turned a little by its word. Set out in its line it is
  // laid by hand, each turned eight to twelve degrees, one way or the other
  // by its word, so the line never reads as a column of icons.
  const fellBy = hashed(seed, 12.9898)
  const fell = (): number => scene?.anchor === 'shelf' || !scene
    ? fellBy * SEAL_FELL
    : Math.sign(fellBy || 1) * (SEAL_LAID.least + (SEAL_LAID.most - SEAL_LAID.least) * Math.abs(fellBy))
  // Its tag's own way of lying, by its word too.
  const tagBy = hashed(seed, 78.233)

  // ── its tag ──
  // Laid behind the seal, flat on the shelf however the seal rests tipped,
  // at its depth behind the seal's middle; or, unfolding on a hover, in
  // front of it and everything near it.
  const tagNode = new p3d.Container3D()
  tagNode.label = 'journal:seal:tag'
  node.addChildAt(tagNode, 0)
  tagNode.eventMode = 'none'
  tagNode.visible = false
  interface Laid {
    readonly word: string
    readonly lie: SealTagLie
    readonly picture: SealTagPicture
    readonly parts: readonly { destroy(): void }[]
  }
  let laid: Laid | null = null
  const dropTag = (): void => {
    if (!laid) return
    for (const part of laid.parts) { try { part.destroy() } catch { /* already gone */ } }
    laid = null
  }
  /** The tag for its word, lying as `lie` says: painted again only when
   *  the word or the way it lies changes. */
  const lay = (lie: SealTagLie): Laid | null => {
    if (laid && laid.word === word && laid.lie === lie) return laid
    dropTag()
    const picture = paintSealTag(word, look, {
      px: SEAL_TAG_PX[tier], lie, most: lie === 'tucked' ? SEAL_TAG.most : SEAL_TAG.beside, seed: seed + 1,
    })
    if (!picture) return null
    const texture = canvasTexture({ pixi }, picture.canvas, { repeat: false })
    const geometry = new p3d.Geometry3D(sealTagArrays(picture.width, picture.height))
    const material = new p3d.FlatMaterial({ baseColor: NEUTRAL(), baseColorTexture: texture, alphaMode: 'blend', fog: false })
    const mesh = new p3d.Mesh3D({ geometry, material, parent: tagNode, castShadow: false, receiveShadow: false })
    mesh.eventMode = 'none'
    const middle = tagMiddle(lie, picture.slip, picture.tall, tagOff(lie))
    mesh.position.set(middle.x + picture.offset.x, middle.y + picture.offset.y, 0)
    laid = {
      word, lie, picture,
      parts: [{ destroy: () => mesh.removeFromParent() }, geometry, material, { destroy: () => texture.destroy(true) }],
    }
    return laid
  }
  /** How far its tag lies off the line the others lie on (seal-tag.ts
   *  `tagMiddle`), by its word. */
  const tagOff = (lie: SealTagLie): number =>
    lie === 'tucked' ? SEAL_TAG.drop * (tagBy * 0.5 + 0.5) : lie === 'loose' ? 0 : SEAL_TAG.shift * tagBy
  /** How its tag is turned: in the box with some of its seal's turn and a
   *  little of its own; beside it, a little of its own. */
  const tagTurn = (lie: SealTagLie): number =>
    lie === 'tucked' ? fell() * SEAL_TAG.follow + tagBy * SEAL_TAG.turn : tagBy * SEAL_TAG.turn * 0.5

  // Its word as the scene says it now, and the way its tag lies where it
  // stands: in the box, under it; set out, beside it, on the side away from
  // the header's middle (left of it, on the left).
  let word = ''
  let standing = ''
  const hear = (): void => {
    standing = scene?.anchor ?? ''
    word = scene && (standing === 'shelf' || standing === 'seal')
      ? sealTagWord(scene.t(spec.labelKey), spec.labelKey, spec.label)
      : ''
    judged = -Infinity
  }
  const restLie = (): SealTagLie | null => {
    if (!word) return null
    // In a holder (its seat) as on the shelf, its tag is the slip tucked
    // under it: it still names the seal anchor there (kit/scene.ts `anchor`),
    // but nothing stands beside it in a row to lie left or right of.
    if (standing === 'shelf' || scene?.seat) return 'tucked'
    if (standing !== 'seal') return null
    const span = scene?.headerSpan
    if (!span) return 'left'
    return node.toGlobal({ x: 0, y: 0, z: 0 }, scratch).x <= span.x ? 'left' : 'right'
  }
  const scratch = new p3d.Vector3()

  // Whether its tag can lie at rest where it stands (W2-DESK fix round): its
  // word drawn at the look's smallest text or larger, nothing near lying
  // over it or under it, and all of it on the surface. Judged again a few
  // times a second, and every step until the frame has placed it.
  let restsAs: SealTagLie | null = null
  let judged = -Infinity
  const drawnOn: RoomSurface = () => {
    const screen = (context.renderer as { screen?: { width: number; height: number } } | null | undefined)?.screen
    return screen ? { width: screen.width, height: screen.height } : null
  }
  const judge = (): void => {
    const drawn = scene?.pixelsPerUnit
    judged = drawn === 0 ? -Infinity : now
    restsAs = null
    const lie = restLie()
    if (!lie) return
    if (drawn !== undefined && !(SEAL_TAG.font * drawn >= SEAL_TAG_FLOOR_PX)) return
    const tag = lay(lie)
    if (!tag) return
    const { slip, tall } = tag.picture
    const middle = tagMiddle(lie, slip, tall, tagOff(lie))
    const lean = Math.abs(Math.sin(tagTurn(lie))) * slip / 2
    const box = {
      left: middle.x - slip / 2, right: middle.x + slip / 2,
      bottom: middle.y - tall / 2 - lean, top: middle.y + tall / 2 + lean,
    }
    for (const near of roomNeighbours(node, p3d)) {
      if (lie === 'tucked') {
        // Along its row, the next lies far enough for two tags and air.
        if (Math.abs(near.y) < WAX_REACH) {
          if (Math.abs(near.x) < (slip + SEAL_TAG.most) / 2 + SEAL_TAG.air) return
          continue
        }
        // Below, the next row's wax keeps a tag's height clear under it.
        if (near.y < 0 && Math.abs(near.x) < slip / 2 + WAX_REACH && near.y + WAX_REACH > box.bottom - SEAL_TAG_ONE_LINE) return
        continue
      }
      // Beside it: no wax over the slip, and no tag of the same size beside
      // the next one over it.
      const overWax = near.x > box.left - WAX_REACH - SEAL_TAG.air && near.x < box.right + WAX_REACH + SEAL_TAG.air
        && near.y > box.bottom - WAX_REACH - SEAL_TAG.air && near.y < box.top + WAX_REACH + SEAL_TAG.air
      if (overWax) return
      if (Math.abs(near.y) < tall + 2 * lean + SEAL_TAG.air && Math.abs(near.x) < slip + SEAL_TAG.air) return
    }
    const corners = [
      { x: box.left, y: box.top }, { x: box.right, y: box.top },
      { x: box.left, y: box.bottom }, { x: box.right, y: box.bottom },
    ]
    if (!roomSeen(node, corners, drawnOn, p3d)) return
    restsAs = lie
  }
  hear()

  let now = 0
  let hand: SealHand = 'rest'
  let move: SealMove = { from: SEAL_POSES.rest, to: SEAL_POSES.rest, start: 0, span: 0 }
  let pressed = -1
  let gone = false
  // A tag that cannot lie at rest unfolds while the seal is hovered, and
  // folds away as it settles again.
  let unfolds = false

  /** Its tag, as the seal stands now: at rest where it can lie; unfolding,
   *  as large as the look's smallest text and in front of everything near,
   *  as far as the seal has risen toward its hovered pose; carried, away. */
  const showTag = (pose: SealPose): void => {
    const rise = unfolds ? Math.max(0, Math.min(1, pose.lift / SEAL_POSES.hover.lift)) : 0
    if (unfolds && hand === 'rest' && rise < 1e-3) unfolds = false
    if (hand === 'carried' || !word) { tagNode.visible = false; return }
    if (restsAs && lay(restsAs)) {
      tagNode.position.set(0, -TAG_DEPTH * Math.sin(REST_PITCH), -TAG_DEPTH * Math.cos(REST_PITCH))
      tagNode.rotation.set(-REST_PITCH, 0, tagTurn(restsAs))
      tagNode.scale.set(1, 1, 1)
      tagNode.visible = true
      return
    }
    if (rise > 1e-3 && lay('loose')) {
      const drawn = scene?.pixelsPerUnit
      const grow = drawn ? Math.max(1, SEAL_TAG_FLOOR_PX / (SEAL_TAG.font * drawn)) : 1
      const k = grow * (0.6 + 0.4 * rise)
      tagNode.position.set(0, 0, THICK + UNFOLD_FORWARD)
      tagNode.rotation.set(-REST_PITCH, 0, tagTurn('loose'))
      tagNode.scale.set(k, k, k)
      tagNode.visible = true
      return
    }
    tagNode.visible = false
  }

  const stand = (pose: SealPose, sunk: number): void => {
    const s = pose.grow * (1 - sunk * PRESS_DEPTH)
    body.scale.set(s, s, s)
    body.position.set(0, 0, pose.lift - sunk * THICK * 0.5)
    // The top edge tips toward the viewer; it lies turned as it fell.
    body.rotation.x = -pose.tip
    body.rotation.z = fell()
    fadeTo(touching, 1 - pose.shadow)
    fadeTo(lifted, pose.shadow * LIFTED_STRENGTH)
    showTag(pose)
  }
  const show = (): void => {
    stand(poseAt(move, now), pressed < 0 ? 0 : pressAt(now - pressed, calm()))
  }
  const handTo = (next: SealHand): void => {
    if (gone || next === hand) return
    move = { from: poseAt(move, now), to: SEAL_POSES[next], start: now, span: handSpan(hand, next, calm()) }
    if (next === 'hover') unfolds = true
    if (next === 'carried') unfolds = false
    hand = next
    show()
  }
  show()

  // Stood elsewhere, or spoken to in another language: its tag follows.
  const unwatch = scene?.watch?.(() => {
    if (gone) return
    hear()
    show()
  })

  return {
    node,
    extent: EXTENT,
    // It lies still: nothing loops for attention (look, motion).
    rest: { yaw: 0, pitch: REST_PITCH, sway: 0 },
    portable: true,
    get hand() { return hand },
    hovered(on: boolean): void {
      if (hand === 'carried') return
      handTo(on ? 'hover' : 'rest')
    },
    carried(on: boolean): void {
      handTo(on ? 'carried' : 'rest')
    },
    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      if (scene && scene.anchor !== standing) hear()
      if (now - judged >= REJUDGE || now < judged) judge()
      show()
    },
    tap: (): DecorAsk => {
      if (!gone) {
        pressed = now
        show()
      }
      return 'use'
    },
    dispose(): void {
      if (gone) return
      gone = true
      unwatch?.()
      dropTag()
      for (const fade of shadows.splice(0)) fade.made.destroy()
      owned.release(node)
    },
  }
}

/** The seal one data file describes, as an artifact: it stands in the seal's
 *  place of its word, has nothing to set, and is pictured as it rests. */
export function sealDecor(spec: SealSpec): DecorArtifactV2<Record<string, never>> {
  return {
    name: spec.name,
    label: spec.label,
    labelKey: spec.labelKey,
    hint: spec.hint,
    hintKey: spec.hintKey,
    aspect: spec.aspect,
    role: 'seal',
    schema: {},
    // A seal stands still until it is pressed.
    still: { at: 0 },
    make: context => makeSeal(spec, context),
  }
}
