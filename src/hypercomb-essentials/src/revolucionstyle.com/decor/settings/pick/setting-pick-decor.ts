// revolucionstyle.com/decor/settings/pick/setting-pick-decor.ts
//
// THE ROOM CARD — what stands in the room for the journal's `setting` trait.
//
// A small card on thick stock, like a postcard of a room propped on a desk:
// a mount with a cut edge and a gilt rule, in its window the room the journal
// stands in (setting-picture.ts: its light pooling on the wall, a desk lamp
// with its shade, the desk with a sheet lying on it), and on the mount's
// deeper foot the room's name, written in small capitals like a postcard's
// caption. Its stock is the kit's paper (look/materials.ts), so its edge
// reads as card, not as a flat slab. It is a handled object (RICH
// INTERACTION): under the pointer it rises and tips toward the hand and its
// shadow lengthens; pressed, it sinks and comes back, and the chooser comes
// up beside it (setting-chooser.ts, through the scene's setting seam) with
// every room dealt as a card of its own, carrying the same picture.
//
// WHAT A PRESS DOES. It asks for nothing the frame knows (`DecorAsk`): no
// page to write on, no aspect to set down. It says "let me choose the room"
// (`SETTING_CHOOSE`, sent transiently on the effect bus), and whichever scene
// is up answers it. A frame with no scene (a still, a harness) hears nothing,
// and the card is only a card. The same is its one named act, for the keys
// and assistive tools.
//
// WHICH ROOM IT SHOWS is its one prop, `room` (setting-word.ts): the scene
// hands it the room it stages. A room the registry does not hold is shown as
// the daylight desk, as it would be staged.
//
// EVERY COLOUR IS A LOOK'S. The card's own mount, rule, caption ink and
// shadow are the look of the room it stands in (`DecorScene.look`, the base
// look where no scene lends one); the picture in its window is the look of
// the room it shows. The picture is painted as numbers (setting-picture.ts);
// the caption is written over it where a canvas can be had, and the card
// stands without it where none can (a spec).

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import { EffectBus } from '@hypercomb/core'
import { blankCanvas, canvasTexture, refreshTexture, type Ctx2D } from '../../kit/canvas-texture.js'
import {
  DECOR_REGISTRY_KEY, type DecorArtifactV2, type DecorContext, type DecorInstance, type DecorRegistry, type DecorSetting,
} from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import { canvasMeasurer, layoutText, textFont, type TextFont } from '../../kit/text-layout.js'
import { KEY_FROM, LOOK, MAP_DATA, TYPE, lookWith, toNumber, type Look, type Tier } from '../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import { makeMaterial, materialSupport } from '../../look/materials.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { daylightDesk } from '../daylight-desk/daylight-desk.js'
import { cardLayout, paintRoomCard } from './setting-picture.js'
import {
  SETTING_CHOOSE, SETTING_KEYS, SETTING_SCHEMA, SETTING_WORD, settingEnglish, type SettingSchema,
} from './setting-word.js'

type PixiLib = typeof import('pixi.js')

/** The card, in its own units: as wide, as tall, as thick. */
export const CARD = Object.freeze({ width: 1.6, height: 2.1, depth: 0.08 })
/** The room the card takes, centred on its node: a little more than itself,
 *  for the rise under the hand. */
const EXTENT = Object.freeze({ x: 1.9, y: 2.4, z: 0.5 })

/** How finely the card's face is painted at each tier: width by height, in
 *  the card's own proportion. */
export const CARD_PIXELS: Readonly<Record<Tier, readonly [number, number]>> = Object.freeze({
  high: [160, 210],
  mid: [112, 147],
  low: [80, 105],
})

/** The caption: how large its letters start, and the least they are made,
 *  as parts of the caption's height. */
const CAPTION = Object.freeze({ size: 0.42, least: 0.22, step: 0.9 })

/** How the card stands for the hand: lifted, tipped toward it, grown, and how
 *  much of its shadow is the lifted one. */
interface CardPose { readonly lift: number; readonly tip: number; readonly grow: number; readonly shadow: number }
type CardHand = 'rest' | 'hover' | 'carried'
const POSES: Readonly<Record<CardHand, CardPose>> = Object.freeze({
  rest: { lift: 0, tip: 0, grow: 1, shadow: 0 },
  hover: { lift: 0.12, tip: 0.1, grow: 1.04, shadow: 0.55 },
  carried: { lift: 0.28, tip: 0.16, grow: 1, shadow: 1 },
})
/** How quickly it goes to a pose: the part of the way left after a second. */
const EASE_RATE = 14
/** A press: how deep it sinks, as a part of its size, and for how long. */
const PRESS_DEPTH = 0.05
const PRESS_SECONDS = 0.24
/** The most of its strength a lifted card's shadow is shown at. */
const LIFTED_STRENGTH = 0.7

// ── the room it shows ─────────────────────────────────────────────────

/** The room a word names, as the registry holds it. A room the registry does
 *  not hold is the daylight desk, as the scene would stage it. */
function roomOf(word: string): DecorSetting {
  const registry = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(DECOR_REGISTRY_KEY) as DecorRegistry | undefined
  return registry?.setting?.(word) ?? daylightDesk
}

/** What a room is called, in the participant's language. */
function roomName(setting: DecorSetting, t?: (key: string) => string): string {
  const key = setting.labelKey
  const said = key ? (t ?? journalWord)(key) : ''
  return said && said !== key ? said : setting.label
}

// ── the face ──────────────────────────────────────────────────────────

/** The caption's letters: the look's label face, in small capitals, `px` high. */
function captionFont(px: number): TextFont {
  const made = textFont(TYPE.label, px / TYPE.label.size)
  return { ...made, font: `small-caps ${made.font}` }
}

/**
 * Write the room's name on the card's foot, in the stock's loud ink: one
 * line, or two, made smaller until it fits whole (the text layout engine
 * breaks it as the sheet's words are broken, for every locale).
 */
function writeCaption(ctx: Ctx2D, name: string, stock: Look, width: number, height: number): void {
  const { caption } = cardLayout(width, height)
  if (caption.w <= 0 || caption.h <= 0) return
  const measurer = canvasMeasurer(ctx)
  let px = caption.h * CAPTION.size
  let font = captionFont(px)
  let laid = layoutText(name, font, caption.w, measurer)
  const fits = (): boolean => laid.lines.length <= 2 && laid.height <= caption.h && !laid.lines.some(line => line.broken)
  while (!fits() && px * CAPTION.step >= caption.h * CAPTION.least) {
    px *= CAPTION.step
    font = captionFont(px)
    laid = layoutText(name, font, caption.w, measurer)
  }
  ctx.save()
  ctx.font = font.font
  ctx.fillStyle = stock.inkLoud
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${laid.tracking}px`
  const top = caption.y + (caption.h - laid.height) / 2
  laid.lines.forEach((line, index) => {
    ctx.direction = line.direction
    ctx.fillText(line.text, caption.x + caption.w / 2, top + font.line * (index + 0.5))
  })
  ctx.restore()
}

/** A picture held as numbers, as a texture, smoothed, with smaller copies. */
function bytesTexture(pixi: PixiLib, bytes: Uint8Array, width: number, height: number): Texture {
  return new pixi.Texture({
    source: new pixi.BufferImageSource({
      resource: bytes,
      width,
      height,
      format: 'rgba8unorm',
      autoGenerateMipmaps: true,
      scaleMode: 'linear',
      mipmapFilter: 'linear',
      addressMode: 'clamp-to-edge',
    }),
  })
}

/** A canvas to write the caption on, where the page has one. */
function captionCanvas(width: number, height: number): { readonly canvas: HTMLCanvasElement; readonly ctx: Ctx2D } | null {
  if (typeof document === 'undefined') return null
  try {
    const made = blankCanvas(width, height)
    return made.ctx ? made : null
  } catch {
    return null
  }
}

// ── shadows ───────────────────────────────────────────────────────────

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

/** One room card, made: a decoration, its hand and its room. */
export interface RoomCardInstance extends DecorInstance<{ readonly room: string }> {
  /** What the hand is doing with it now. */
  readonly hand: CardHand
  /** The room it shows. */
  readonly room: string
  /** The name written on it; empty where no canvas could be had. */
  readonly caption: string
  hovered(on: boolean): void
  carried(on: boolean): void
}

/** Make one room card. Exported for the spec and harnesses. */
export function makeRoomCard(context: DecorContext, props?: { readonly room?: string }): RoomCardInstance {
  const { pixi, p3d, scene } = context
  const stock = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = (): boolean => !!scene?.calm
  const t = scene ? (key: string): string => scene.t(key) : undefined
  const owned = new Owned()

  let room = typeof props?.room === 'string' && props.room ? props.room : SETTING_SCHEMA.room.default
  const [W, H] = CARD_PIXELS[tier]
  const sheet = captionCanvas(W, H)
  let caption = ''
  let bytes: Uint8Array | undefined
  const paint = (): void => {
    const shown = roomOf(room)
    bytes = paintRoomCard(W, H, lookWith(shown.look), stock, bytes)
    if (!sheet) return
    const image = sheet.ctx.createImageData(W, H)
    image.data.set(bytes)
    sheet.ctx.putImageData(image, 0, 0)
    caption = roomName(shown, t)
    writeCaption(sheet.ctx, caption, stock, W, H)
  }
  paint()
  const picture = owned.texture(sheet
    ? canvasTexture(context, sheet.canvas, { repeat: false, anisotropy: 4 })
    : bytesTexture(pixi, bytes!, W, H))

  const node = new p3d.Container3D()
  node.label = `journal:${SETTING_WORD}:card`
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
    tint: 'edge', support: materialSupport(context), tier: tier === 'high' ? 'mid' : tier, seed: 29,
  }))
  mesh(new p3d.CubeGeometry({ width: CARD.width, height: CARD.height, depth: CARD.depth }), paper.material)
  const faceMaterial = owned.thing(new p3d.PhongMaterial({
    label: 'journal:setting:face', baseColor: toNumber(MAP_DATA.full), baseColorTexture: picture,
    shininess: 14, specularStrength: 0.06,
  }))
  const face = mesh(new p3d.PlaneGeometry({ width: CARD.width, height: CARD.height, flipV: true }), faceMaterial)
  face.position.set(0, 0, CARD.depth / 2 + 0.002)

  // Two shadows behind it, one touching and one lifted; the pose weighs
  // them. Both fall away from the key.
  const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
  const shadows: Fade[] = []
  const shadowOf = (level: 'contact' | 'rest', lift: number): Fade => {
    const made = makeContactShadow(context, { look: stock, fall }, {
      width: CARD.width * 0.96, depth: CARD.height * 0.96, lift, level, round: false, tier,
    })
    made.node.position.z = -(CARD.depth / 2 + 0.01) - shadows.length * 0.002
    node.addChildAt(made.node, 0)
    const fade = fadeOf(made)
    shadows.push(fade)
    return fade
  }
  const touching = shadowOf('contact', CARD.depth * 2)
  const lifted = shadowOf('rest', CARD.depth * 2 + POSES.carried.lift * 0.5)

  let hand: CardHand = 'rest'
  const shown = { ...POSES.rest }
  let pressed = -1
  let now = 0
  let gone = false

  const stand = (): void => {
    const dip = pressed < 0 || calm() ? 0 : Math.sin(Math.min(1, (now - pressed) / PRESS_SECONDS) * Math.PI)
    if (pressed >= 0 && now - pressed >= PRESS_SECONDS) pressed = -1
    const s = shown.grow * (1 - dip * PRESS_DEPTH)
    body.scale.set(s, s, s)
    body.position.set(0, 0, shown.lift - dip * CARD.depth)
    body.rotation.x = -shown.tip
    fadeTo(touching, 1 - shown.shadow)
    fadeTo(lifted, shown.shadow * LIFTED_STRENGTH)
  }
  const toward = (seconds: number): void => {
    const target = POSES[hand]
    const k = calm() ? 1 : 1 - Math.exp(-Math.max(0, seconds) * EASE_RATE)
    shown.lift += (target.lift - shown.lift) * k
    shown.tip += (target.tip - shown.tip) * k
    shown.grow += (target.grow - shown.grow) * k
    shown.shadow += (target.shadow - shown.shadow) * k
  }
  const handTo = (next: CardHand): void => {
    if (gone || next === hand) return
    hand = next
    if (calm()) toward(1)
    stand()
  }
  const press = (): void => {
    if (gone) return
    pressed = now
    stand()
  }
  /** "Let me choose the room": whichever scene is up answers it. */
  const choose = (): void => {
    if (gone) return
    EffectBus.emitTransient(SETTING_CHOOSE, { word: SETTING_WORD })
  }
  stand()

  return {
    node,
    extent: EXTENT,
    // It stands still: nothing loops for attention (look, motion).
    rest: { yaw: 0, pitch: 0.1, sway: 0 },
    get hand() { return hand },
    get room() { return room },
    get caption() { return caption },
    acts: [{
      key: SETTING_KEYS.choose,
      label: settingEnglish(SETTING_KEYS.choose),
      run: (): void => { press(); choose() },
    }],
    hovered(on: boolean): void {
      if (hand === 'carried') return
      handTo(on ? 'hover' : 'rest')
    },
    carried(on: boolean): void {
      handTo(on ? 'carried' : 'rest')
    },
    update(seconds: number, time: number): void {
      if (gone) return
      now = time
      toward(seconds)
      stand()
    },
    tap: (): void => { press(); choose() },
    set(next): void {
      if (gone || typeof next.room !== 'string' || !next.room || next.room === room) return
      room = next.room
      paint()
      if (sheet) refreshTexture(picture)
      else (picture as { source?: { update?: () => void } }).source?.update?.()
    },
    dispose(): void {
      if (gone) return
      gone = true
      for (const fade of shadows.splice(0)) fade.made.destroy()
      owned.release(node)
    },
  }
}

/** The room card, as an artifact: it stands in a prop's place, shows the
 *  room it is handed, and is pictured as it rests. */
export const settingPickDecor: DecorArtifactV2<SettingSchema> = Object.freeze({
  name: SETTING_WORD,
  label: settingEnglish(SETTING_KEYS.label),
  labelKey: SETTING_KEYS.label,
  hint: settingEnglish(SETTING_KEYS.hint),
  hintKey: SETTING_KEYS.hint,
  role: 'prop',
  schema: SETTING_SCHEMA,
  still: { at: 0 },
  make: (context: DecorContext, props?: { readonly room: string }) => makeRoomCard(context, props),
})
