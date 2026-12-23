// revolucionstyle.com/decor/kit/parts/card/card-body.ts
//
// THE CARD, IN THE ROOM: a card on thick stock you can pick up and turn over.
//
// The page's card (card.ts) drawn in three dimensions, once, for every
// artifact that is a card: the `card` trait (card-decor.ts) and the room card
// that chooses the journal's room (settings/pick/setting-pick-decor.ts) are
// this body with their own faces painted on it. A plain part, never an
// artifact: it imports none, and an artifact that wears it is still its own
// module (D-38).
//
// WHAT IT IS. The kit's paper as a slab of stock, cut edge and all
// (look/materials.ts, its `edge` tint, so it reads as card and not a flat
// slab); a face laid on its front with the picture the wearer paints; and,
// where it has one, a back laid on its reverse. Each is the kit's one flat
// piece with a picture on it (kit/parts/flat-quad.ts), as the tag's is. Two contact shadows lie
// behind it, one touching and one lifted, both falling away from the key
// (look/light.ts); how much of each shows is how high it is held.
//
// HOW IT IS HANDLED. At rest it lies still: nothing loops for attention.
// Under the pointer it rises toward the eye, tips toward the hand and grows a
// little, its shadow longer (`hover`); picked up it rises further (`carried`);
// pressed, it sinks and comes back. Turned, it swings over on its upright to
// show its back. Every move eases toward its pose; with less motion (`calm`)
// it is in its pose at once, a press does not sink it, and a turn is made at
// once.
//
// EVERY COLOUR IS A LOOK'S: the stock's tints, and the shadow of the room it
// stands in. The faces are the wearer's.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorContext } from '../../decor.js'
import type { Owned } from '../../dispose.js'
import { KEY_FROM, MAP_DATA, toNumber, type Look, type Tier } from '../../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../../look/light.js'
import { makeMaterial, materialSupport } from '../../../look/materials.js'
import { flatQuad } from '../flat-quad.js'

/** How the card stands for the hand: lifted, tipped toward it, grown, and how
 *  much of its shadow is the lifted one. */
export interface CardPose { readonly lift: number; readonly tip: number; readonly grow: number; readonly shadow: number }
export type CardHand = 'rest' | 'hover' | 'carried'
export const CARD_POSES: Readonly<Record<CardHand, CardPose>> = Object.freeze({
  rest: { lift: 0, tip: 0, grow: 1, shadow: 0 },
  hover: { lift: 0.12, tip: 0.1, grow: 1.04, shadow: 0.55 },
  carried: { lift: 0.28, tip: 0.16, grow: 1, shadow: 1 },
})
/** How quickly it goes to a pose: the part of the way left after a second. */
export const CARD_EASE_RATE = 14
/** A press: how deep it sinks, as a part of its size, and for how long. */
export const CARD_PRESS = Object.freeze({ depth: 0.05, seconds: 0.24 })
/** The most of its strength a lifted card's shadow is shown at. */
const LIFTED_STRENGTH = 0.7
/** How far a card is turned to show its back, in radians: over on its upright. */
export const CARD_TURN = Math.PI
/** How quickly it turns: the part of the way left after a second. */
const TURN_RATE = 9

/** A card's size in its own units: as wide, as tall, as thick. */
export interface CardMeasure { readonly width: number; readonly height: number; readonly depth: number }

export interface CardBodyOptions {
  readonly size: CardMeasure
  /** The picture on its face. */
  readonly face: Texture
  /** The picture on its back, if it has one. */
  readonly back?: Texture | null
  /** What its parts are called: `<label>:card` on its node, `<label>:face`
   *  and `<label>:back` on its faces' materials. */
  readonly label: string
  /** The look of the room it stands in: its shadow. */
  readonly look: Look
  readonly tier: Tier
  /** Whether the participant asked for less motion, asked each time. */
  readonly calm: () => boolean
  /** Which cut of the paper's picture its edge shows. */
  readonly seed?: number
}

/** A card body, made. */
export interface CardBody {
  /** What the frame stands: the card and its shadows. */
  readonly node: P.Container3D
  /** What rises, tips and turns: the stock and its faces. */
  readonly body: P.Container3D
  /** Its face, and its back if it has one. */
  readonly face: P.Mesh3D
  readonly back: P.Mesh3D | null
  /** What the hand is doing with it now. */
  readonly hand: CardHand
  /** Whether it lies turned over (or is turning to). */
  readonly turned: boolean
  hovered(on: boolean): void
  carried(on: boolean): void
  /** Sink, and come back. Nothing with less motion. */
  press(): void
  /** Turn it over, or back face up. Nothing for a card with no back. */
  turn(over?: boolean): void
  /** Ease toward its pose: `seconds` since the last call, `time` the frame's clock. */
  update(seconds: number, time: number): void
  /** Release its shadows. Its meshes are the wearer's to release with its node. */
  dispose(): void
}

/** A flat piece facing away, its picture turned left for right, so it reads
 *  true once the card is turned over on its upright (`CARD_TURN`). */
export function turnedOver<T extends { readonly uvs: Float32Array }>(arrays: T): T {
  const uvs = new Float32Array(arrays.uvs)
  for (let at = 0; at < uvs.length; at += 2) uvs[at] = 1 - uvs[at]!
  return { ...arrays, uvs }
}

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

/**
 * Make a card body. Its shapes and materials are kept by `owned`, and given
 * back when the wearer releases its node (`owned.release(body.node)`); its
 * shadows are given back by `dispose`.
 */
export function makeCardBody(context: DecorContext, owned: Owned, options: CardBodyOptions): CardBody {
  const { p3d } = context
  const { size, label, look, tier, calm } = options

  const node = new p3d.Container3D()
  node.label = `${label}:card`
  const body = new p3d.Container3D({ parent: node })
  const mesh = (geometry: P.Geometry3D, material: P.BaseMaterial3D): P.Mesh3D => {
    owned.thing(geometry)
    return new p3d.Mesh3D({
      geometry, material, parent: body,
      castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
    })
  }
  // The stock, edge on: the kit's paper at its cut edge, fibre and all.
  const paper = owned.thing(makeMaterial(context, 'paper', {
    tint: 'edge', support: materialSupport(context), tier: tier === 'high' ? 'mid' : tier, seed: options.seed ?? 29,
  }))
  mesh(new p3d.CubeGeometry({ width: size.width, height: size.height, depth: size.depth }), paper.material)
  // A face is the kit's flat piece, laid just off the stock; the back faces
  // away and is read from behind, so it is the face's picture turned the way
  // a card turns over on its upright (`turnedOver`).
  const off = size.depth / 2 + 0.002
  const side = (which: 'face' | 'back', picture: Texture): P.Mesh3D => {
    const material = owned.thing(new p3d.PhongMaterial({
      label: `${label}:${which}`, baseColor: toNumber(MAP_DATA.full), baseColorTexture: picture,
      shininess: 14, specularStrength: 0.06,
    }))
    const arrays = which === 'face'
      ? flatQuad(size.width, size.height, { at: [0, 0, off] })
      : turnedOver(flatQuad(size.width, size.height, { facing: -1, at: [0, 0, -off] }))
    return mesh(new p3d.Geometry3D(arrays), material)
  }
  const face = side('face', options.face)
  const back = options.back ? side('back', options.back) : null

  // Two shadows behind it, one touching and one lifted; the pose weighs
  // them. Both fall away from the key.
  const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
  const shadows: Fade[] = []
  const shadowOf = (level: 'contact' | 'rest', lift: number): Fade => {
    const made = makeContactShadow(context, { look, fall }, {
      width: size.width * 0.96, depth: size.height * 0.96, lift, level, round: false, tier,
    })
    made.node.position.z = -(size.depth / 2 + 0.01) - shadows.length * 0.002
    node.addChildAt(made.node, 0)
    const fade = fadeOf(made)
    shadows.push(fade)
    return fade
  }
  const touching = shadowOf('contact', size.depth * 2)
  const lifted = shadowOf('rest', size.depth * 2 + CARD_POSES.carried.lift * 0.5)

  let hand: CardHand = 'rest'
  const shown = { ...CARD_POSES.rest }
  let turned = false
  let turnedBy = 0
  let pressed = -1
  let now = 0
  let gone = false

  const stand = (): void => {
    const dip = pressed < 0 || calm() ? 0 : Math.sin(Math.min(1, (now - pressed) / CARD_PRESS.seconds) * Math.PI)
    if (pressed >= 0 && now - pressed >= CARD_PRESS.seconds) pressed = -1
    const s = shown.grow * (1 - dip * CARD_PRESS.depth)
    body.scale.set(s, s, s)
    body.position.set(0, 0, shown.lift - dip * size.depth)
    body.rotation.x = -shown.tip
    body.rotation.y = turnedBy
    fadeTo(touching, 1 - shown.shadow)
    fadeTo(lifted, shown.shadow * LIFTED_STRENGTH)
  }
  const toward = (seconds: number): void => {
    const target = CARD_POSES[hand]
    const k = calm() ? 1 : 1 - Math.exp(-Math.max(0, seconds) * CARD_EASE_RATE)
    shown.lift += (target.lift - shown.lift) * k
    shown.tip += (target.tip - shown.tip) * k
    shown.grow += (target.grow - shown.grow) * k
    shown.shadow += (target.shadow - shown.shadow) * k
    const turn = calm() ? 1 : 1 - Math.exp(-Math.max(0, seconds) * TURN_RATE)
    const goal = turned ? CARD_TURN : 0
    turnedBy += (goal - turnedBy) * turn
    if (Math.abs(goal - turnedBy) < 1e-4) turnedBy = goal
  }
  const handTo = (next: CardHand): void => {
    if (gone || next === hand) return
    hand = next
    if (calm()) toward(1)
    stand()
  }
  stand()

  return {
    node,
    body,
    face,
    back,
    get hand() { return hand },
    get turned() { return turned },
    hovered(on: boolean): void {
      if (hand === 'carried') return
      handTo(on ? 'hover' : 'rest')
    },
    carried(on: boolean): void {
      handTo(on ? 'carried' : 'rest')
    },
    press(): void {
      if (gone) return
      pressed = now
      stand()
    },
    turn(over?: boolean): void {
      if (gone || !back) return
      turned = over ?? !turned
      if (calm()) toward(1)
      stand()
    },
    update(seconds: number, time: number): void {
      if (gone) return
      now = time
      toward(seconds)
      stand()
    },
    dispose(): void {
      if (gone) return
      gone = true
      for (const fade of shadows.splice(0)) fade.made.destroy()
    },
  }
}
