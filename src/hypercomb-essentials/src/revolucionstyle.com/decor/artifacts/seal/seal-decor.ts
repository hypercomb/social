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
// MOTION SHOWS STATE (seal-pose.ts). At rest it lies still, touching the
// shelf, with a contact shadow. Under the pointer it rises and tips toward
// the hand and its shadow lengthens a little; carried, more so; pressed, it
// sinks and comes back. The contract does not yet tell an artifact that a
// pointer is over it or that it is carried (the stage scales and raises what
// it carries on its own, so a carried seal does not grow again here):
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
  const lifted = shadowOf('rest', THICK * 2 + SEAL_POSES.carried.lift * 0.4)

  let now = 0
  let hand: SealHand = 'rest'
  let move: SealMove = { from: SEAL_POSES.rest, to: SEAL_POSES.rest, start: 0, span: 0 }
  let pressed = -1
  let gone = false

  const stand = (pose: SealPose, sunk: number): void => {
    const s = pose.grow * (1 - sunk * PRESS_DEPTH)
    body.scale.set(s, s, s)
    body.position.set(0, 0, pose.lift - sunk * THICK * 0.5)
    // The top edge tips toward the viewer.
    body.rotation.x = -pose.tip
    fadeTo(touching, 1 - pose.shadow)
    fadeTo(lifted, pose.shadow * LIFTED_STRENGTH)
  }
  const show = (): void => {
    stand(poseAt(move, now), pressed < 0 ? 0 : pressAt(now - pressed, calm()))
  }
  const handTo = (next: SealHand): void => {
    if (gone || next === hand) return
    move = { from: poseAt(move, now), to: SEAL_POSES[next], start: now, span: handSpan(hand, next, calm()) }
    hand = next
    show()
  }
  show()

  return {
    node,
    extent: EXTENT,
    // It lies still: nothing loops for attention (look, motion).
    rest: { yaw: 0, pitch: 0.1, sway: 0 },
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
