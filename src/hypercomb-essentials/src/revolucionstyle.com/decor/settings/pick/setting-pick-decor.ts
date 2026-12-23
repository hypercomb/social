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
// reads as card, not as a flat slab. It is the journal's one card in the
// room (kit/parts/card/card-body.ts), with this face painted on it: a handled
// object (RICH INTERACTION), under the pointer it rises and tips toward the
// hand and its shadow lengthens; pressed, it sinks and comes back, and the
// chooser comes up beside it (setting-chooser.ts, through the scene's setting
// seam) with every room dealt as a card of its own, carrying the same
// picture.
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

import type { Texture } from 'pixi.js'
import { EffectBus } from '@hypercomb/core'
import { blankCanvas, canvasTexture, refreshTexture, type Ctx2D } from '../../kit/canvas-texture.js'
import {
  DECOR_REGISTRY_KEY, type DecorArtifactV2, type DecorContext, type DecorInstance, type DecorRegistry, type DecorSetting,
} from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import { makeCardBody, type CardHand } from '../../kit/parts/card/card-body.js'
import { canvasMeasurer, layoutText, textFont, type TextFont } from '../../kit/text-layout.js'
import { LOOK, TYPE, lookWith, type Look, type Tier } from '../../look/journal-look.js'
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
  const { pixi, scene } = context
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

  // The journal's card, with the room painted on its face.
  const card = makeCardBody(context, owned, {
    size: CARD, face: picture, label: `journal:${SETTING_WORD}`, look: stock, tier, calm, seed: 29,
  })
  const { node } = card
  let gone = false
  const press = (): void => { if (!gone) card.press() }
  /** "Let me choose the room": whichever scene is up answers it. */
  const choose = (): void => {
    if (gone) return
    EffectBus.emitTransient(SETTING_CHOOSE, { word: SETTING_WORD })
  }

  return {
    node,
    extent: EXTENT,
    // It stands still: nothing loops for attention (look, motion).
    rest: { yaw: 0, pitch: 0.1, sway: 0 },
    get hand() { return card.hand },
    get room() { return room },
    get caption() { return caption },
    acts: [{
      key: SETTING_KEYS.choose,
      label: settingEnglish(SETTING_KEYS.choose),
      run: (): void => { press(); choose() },
    }],
    hovered: (on: boolean): void => card.hovered(on),
    carried: (on: boolean): void => card.carried(on),
    update: (seconds: number, time: number): void => card.update(seconds, time),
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
      card.dispose()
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
