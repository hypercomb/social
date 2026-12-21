// revolucionstyle.com/decor/look/light.ts
//
// THE LIGHT A ROOM IS LIT BY, BUILT FROM A SETTING (plan 7.3, art direction
// section 5).
//
// LIGHT BELONGS TO THE SETTING. This file decides no light: it reads a
// setting's light record (kit/decor.ts `DecorLight`: the key, and where
// wanted a fill, a rim and the air), its exposure and its look, and hangs
// exactly that. A lamp names a colour of the look (`lightKey`), and what the
// name comes to is the room's look: the base look with the setting's
// overrides laid over it (`lookWith`), the same look its artifacts are
// handed. So a lamp cannot disagree with the look.
//
// The one thing fixed here is how the picture is developed (`RIG_TONE`):
// straight, with no curve, the same in every room. Then what a surface
// shows is its tint times the light on it, and nothing else: a habano leaf
// stays darker than a natural one by exactly as much as the look says, and
// the blank sheet, tuned by the setting's exposure to read as paper, is the
// measure every other material is read against. A filmic curve was tried
// first (`aces`): to lift the sheet to paper it pressed the whole range
// together, so dark leaf came out as pale leaf and white went grey. What is
// brighter than the sheet (a glint, the lit crown of a white ball) clips.
//
// A COLOUR IS A NAME, AND ONLY A NAME OF THE LOOK. A setting is data that
// another participant may have written, so a lamp, the ground or the air
// that names anything but a role of the look gets the role it stands for
// (`colourOf`): never something an object inherits, never a throw.
//
// CONTACT SHADOWS. Every object that rests has one. They are painted, not
// cast: a soft mask in the look's shadow colour, laid on the surface behind
// the object and moved away from the key by how far the object stands off
// it (`fall`). That needs nothing optional from the device, so the same
// shadow stands on every renderer, and it is never black. The installed
// @pixi/3d can cast shadow maps, but those need a surface that receives
// them; that is a setting's scenery to bring (its desk), not the stage's.
// The tier only changes how fine the mask is.
//
// The stage, a setting and an artifact use this; none of them writes a lamp.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorLamp, DecorPoint, DecorSettingRecord } from '../kit/decor.js'
import { ELEVATION, MAP_DATA, lookWith, toNumber, type ElevationName, type Hex, type Look, type LookToken, type Tier } from './journal-look.js'

type Pixi3D = typeof import('@pixi/3d')
type PixiLib = typeof import('pixi.js')

/** What of a setting its light is built from. */
export type LightSetting = Pick<DecorSettingRecord, 'light' | 'ground' | 'exposure' | 'look'>

/** How every room's picture is developed: straight, the sRGB encode alone,
 *  so a material shows its own tint times the light, and exposure means the
 *  same in every setting. */
export const RIG_TONE = 'none' as const

/** The lamps hung in a room. A lamp the setting does not state is null. */
export interface HungLamps {
  readonly key: P.DirectionalLight
  readonly fill: P.DirectionalLight | null
  readonly rim: P.DirectionalLight | null
}

/** A room's light, built from a setting, to be hung in a room the stage makes. */
export interface LightRig {
  /** The room's look: the base look with the setting's overrides over it. */
  readonly look: Look
  /** The colour of the ground: the page behind everything. */
  readonly ground: Hex
  /** How much the canvas covers what is behind it: 0, the frame's own
   *  ground shows through where nothing is drawn. */
  readonly backgroundAlpha: number
  /** The way the key shines from, as a unit direction: x to the right, y
   *  up, z toward the viewer. Every shadow falls away from it. */
  readonly key: DecorPoint
  /** The view a room is: its development, its exposure, and the air. */
  room(lib: Pixi3D): P.View3D
  /** The lamps, hung in a room whose view is made. Each looks at the
   *  middle of the room from where the setting puts it. */
  lamps(lib: Pixi3D, view: P.View3D): HungLamps
  /** Where on the surface the shadow of a point `height` in front of it
   *  falls, from straight under it: right and down for a key at the upper
   *  left. In the units `height` is given in. */
  fall(height: number): { readonly x: number; readonly y: number }
}

const finite = (value: unknown, otherwise: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : otherwise)

/** The colour a setting names, in the room's look: a role of the look, or
 *  where the name is none (a word the look does not have, or one every
 *  object inherits, such as `toString`), the role it stands for. */
export const colourOf = (look: Look, token: unknown, fallback: LookToken): Hex =>
  typeof token === 'string' && Object.hasOwn(look, token) ? look[token as LookToken] : look[fallback]

/** A direction of unit length; a point at the middle is straight on. */
export function unitToward(point: DecorPoint): DecorPoint {
  const x = finite(point?.x, 0), y = finite(point?.y, 0), z = finite(point?.z, 0)
  const length = Math.hypot(x, y, z)
  return length > 1e-9 ? { x: x / length, y: y / length, z: z / length } : { x: 0, y: 0, z: 1 }
}

/** A key nearly level with the surface would throw a shadow to the far
 *  edge of the room. It is held to this much height. */
const LOWEST_KEY = 0.2

/** Where the shadow of a point `height` in front of the surface falls,
 *  from straight under it, for a key shining from `key`. */
export function shadowFall(key: DecorPoint, height: number): { readonly x: number; readonly y: number } {
  const toward = unitToward(key)
  const up = Math.max(LOWEST_KEY, toward.z)
  const h = Math.max(0, finite(height, 0))
  return { x: (-toward.x * h) / up, y: (-toward.y * h) / up }
}

/** Build a room's light from a setting. Nothing here chooses a lamp. Hand
 *  it the room's look where it is already made (it must be the setting's:
 *  the base look with the setting's overrides over it); left out, it is made
 *  here the same way. */
export function lightRig(setting: LightSetting, roomLook?: Look): LightRig {
  const look = roomLook ?? lookWith(setting.look)
  const light = setting.light
  const key = unitToward(light.key.from)
  const exposure = finite(setting.exposure, 1) > 0 ? finite(setting.exposure, 1) : 1

  const hang = (lib: Pixi3D, view: P.View3D, lamp: DecorLamp | undefined): P.DirectionalLight | null => {
    if (!lamp) return null
    const made = new lib.DirectionalLight({
      color: toNumber(colourOf(look, lamp.color, 'lightKey')),
      intensity: Math.max(0, finite(lamp.intensity, 0)),
      castShadow: false,
      parent: view.root,
    })
    const from = lamp.from
    made.position.set(finite(from?.x, 0), finite(from?.y, 0), finite(from?.z, 1))
    made.lookAt({ x: 0, y: 0, z: 0 })
    return made
  }

  return {
    look,
    ground: colourOf(look, setting.ground?.color, 'ground'),
    backgroundAlpha: 0,
    key,
    room(lib: Pixi3D): P.View3D {
      const air = light.air
      return new lib.View3D({
        autoResize: true,
        toneMapping: RIG_TONE,
        exposure,
        environment: air
          ? {
            skyColor: toNumber(colourOf(look, air.sky, 'lightSky')),
            groundColor: toNumber(colourOf(look, air.ground, 'lightBounce')),
            intensity: Math.max(0, finite(air.intensity, 0)),
          }
          : null,
      })
    },
    lamps(lib: Pixi3D, view: P.View3D): HungLamps {
      return { key: hang(lib, view, light.key)!, fill: hang(lib, view, light.fill), rim: hang(lib, view, light.rim) }
    },
    fall: (height: number) => shadowFall(key, height),
  }
}

/** What the stage hands a rig (stage/decor-stage.ts `DecorStageLit`), as
 *  far as the light reads it. */
export interface LightLit {
  readonly lib: Pixi3D
  readonly setting: LightSetting
  /** The room's look, as the stage made it. */
  readonly look?: Look
}

/**
 * Any setting's light, in the shape the stage hangs a room's light by
 * (stage/decor-stage.ts `DecorStageRig`): every call builds from the
 * setting it is handed, so one rig serves every setting and no setting
 * writes a lamp. The canvas is left clear where nothing is drawn, so the
 * frame's own ground (the setting's) shows through.
 */
export const SETTING_LIGHT_RIG = Object.freeze({
  canvas(_lit: LightLit): { readonly backgroundAlpha: number } {
    return { backgroundAlpha: 0 }
  },
  view(lit: LightLit): P.View3D {
    return lightRig(lit.setting, lit.look).room(lit.lib)
  },
  lamps(lit: LightLit, view: P.View3D): void {
    lightRig(lit.setting, lit.look).lamps(lit.lib, view)
  },
})

// ── contact shadows ───────────────────────────────────────────────────

export interface ContactShadowOptions {
  /** How wide the thing is where it meets the surface, in its own units. */
  readonly width: number
  /** How tall, on the surface (up the screen), in its own units. */
  readonly depth: number
  /** How far its bulk stands off the surface: a ball's radius, a card's
   *  thickness. Its shadow reaches further from the key the higher it is. */
  readonly lift: number
  /** Touching (`contact`, a thing resting), `rest` (a card), or `lifted`
   *  (picked up: higher, so its shadow is longer and falls further). */
  readonly level?: ElevationName
  /** Its footprint is round (a ball, a cup, a cigar's end) or square (a
   *  card, a book). Left out, round. */
  readonly round?: boolean
  /** How much of the light it stops, from 0 to 1: its material's
   *  (materials.ts `MaterialPreset.shade`). Glass lets most through. Left
   *  out, 1: all of it. */
  readonly shade?: number
  /** How fine the mask is. */
  readonly tier?: Tier
}

/** One layer of a contact shadow, laid on the surface. */
export interface ContactShadowLayer {
  /** Its middle, from straight under the thing's middle. */
  readonly x: number
  readonly y: number
  /** The whole layer, soft edge and all. */
  readonly width: number
  readonly depth: number
  /** Of the layer each way, how much is its full-strength middle; the rest
   *  is the soft edge, fading to nothing. */
  readonly plateau: { readonly x: number; readonly y: number }
  readonly round: boolean
  /** How strong at its darkest. Never above 0.4, the strongest shadow the look paints. */
  readonly alpha: number
}

/** The strongest a painted shadow is (journal-look ELEVATION). */
export const SHADOW_STRONGEST = 0.4

/** How much further a shadow reaches at each height off the surface. */
const REACH: Readonly<Record<ElevationName, number>> = { contact: 1, rest: 1.6, lifted: 2.6 }

/** How far toward its reach each layer is moved: the core barely, so it
 *  shows as a dark edge where the thing meets the surface; the penumbra
 *  half way, so it trails off from under the thing and never comes loose. */
const CORE_REACH = 0.14
const PENUMBRA_REACH = 0.55

/**
 * The layers of a contact shadow: a CORE about the size of the footprint,
 * moved a little away from the key, so a soft dark edge shows where the
 * thing meets the surface; and a wider, softer PENUMBRA that starts under the thing
 * and trails away from the key as far as its height throws it. Both are
 * attached to the thing: neither is ever a separate blob. Their strengths
 * are the look's own (`ELEVATION`): the core twice the nearest layer's, the
 * penumbra the farthest layer's, never above `SHADOW_STRONGEST`.
 */
export function contactShadowLayers(rig: Pick<LightRig, 'fall'>, options: ContactShadowOptions): ContactShadowLayer[] {
  const level: ElevationName = options.level && Object.hasOwn(ELEVATION, options.level) ? options.level : 'contact'
  const layers = ELEVATION[level]
  const round = options.round !== false
  const width = Math.max(0, finite(options.width, 0)), depth = Math.max(0, finite(options.depth, 0))
  const reach = Math.max(0, finite(options.lift, 0)) * REACH[level]
  const small = Math.min(width, depth)
  const shade = Math.max(0, Math.min(1, finite(options.shade, 1)))
  if (small <= 0 || shade <= 0) return []

  const layer = (x: number, y: number, middleWide: number, middleTall: number, soft: number, alpha: number): ContactShadowLayer => {
    const wide = middleWide + 2 * soft, tall = middleTall + 2 * soft
    return { x, y, width: wide, depth: tall, plateau: { x: middleWide / wide, y: middleTall / tall }, round, alpha: Math.min(SHADOW_STRONGEST, alpha * shade) }
  }
  const core = rig.fall(reach * CORE_REACH)
  const trail = rig.fall(reach * PENUMBRA_REACH)
  return [
    layer(core.x, core.y, width * 0.72, depth * 0.72, small * 0.2, layers[0].alpha * 2),
    // The penumbra's middle covers the footprint and the way to its trail,
    // so it reaches from under the thing to where its shadow ends.
    layer(trail.x / 2, trail.y / 2, width * 0.8 + Math.abs(trail.x), depth * 0.8 + Math.abs(trail.y), small * 0.3 + Math.hypot(trail.x, trail.y) * 0.3, layers[layers.length - 1].alpha),
  ]
}

/** How fine a contact shadow's masks are, by tier. A shadow is soft; it
 *  needs few texels. */
export const SHADOW_MASK_SIZE: Readonly<Record<Tier, number>> = Object.freeze({ high: 64, mid: 32, low: 16 })

/**
 * A soft mask: full across its plateau (a part of it each way), falling
 * smoothly to nothing at its edge. Round (an ellipse) or square (a box with
 * softly rounded corners). White where it covers (a tint that changes
 * nothing), so the shadow colour it is drawn in is all the colour there is.
 * These are numbers.
 */
export function paintShadowMask(size: number, plateau: { readonly x: number; readonly y: number } = { x: 0, y: 0 }, round = true): Uint8Array {
  const out = new Uint8Array(size * size * 4)
  const full = toNumber(MAP_DATA.full)
  const r = (full >> 16) & 255, g = (full >> 8) & 255, b = full & 255
  const px = Math.max(0, Math.min(0.98, finite(plateau.x, 0))), py = Math.max(0, Math.min(0.98, finite(plateau.y, 0)))
  const middle = (px + py) / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = Math.abs(((x + 0.5) / size) * 2 - 1), v = Math.abs(((y + 0.5) / size) * 2 - 1)
      // How far into the soft edge, from its inner side (0) to the layer's edge (1).
      const edge = round
        ? Math.max(0, (Math.hypot(u, v) - middle) / (1 - middle))
        : Math.hypot(Math.max(0, (u - px) / (1 - px)), Math.max(0, (v - py) / (1 - py)))
      const t = Math.min(1, edge)
      const fade = 1 - t * t * (3 - 2 * t)
      const at = (y * size + x) * 4
      out[at] = r; out[at + 1] = g; out[at + 2] = b
      out[at + 3] = Math.round(fade * fade * 255)
    }
  }
  return out
}

/** A contact shadow, made: a node to lay on the surface behind the thing. */
export interface ContactShadow {
  /** Lay it on the surface: its middle straight under the thing's middle,
   *  at the surface's depth. It faces the viewer, as the surface does. */
  readonly node: P.Container3D
  readonly layers: readonly ContactShadowLayer[]
  /** Its masks' memory, with a third more for their smaller copies. */
  readonly textureBytes: number
  /** Release it all. A second call does nothing. */
  destroy(): void
}

/**
 * Make a contact shadow for a thing of this footprint, in the room `rig`
 * lights: the layers of `contactShadowLayers`, each a quad in the look's
 * shadow colour through its own soft mask, unlit, laid over the surface.
 */
export function makeContactShadow(
  lent: { readonly pixi: PixiLib; readonly p3d: Pixi3D },
  rig: Pick<LightRig, 'fall' | 'look'>,
  options: ContactShadowOptions,
): ContactShadow {
  const { pixi, p3d } = lent
  const tier: Tier = options.tier === 'low' || options.tier === 'mid' ? options.tier : 'high'
  const size = SHADOW_MASK_SIZE[tier]
  const layers = contactShadowLayers(rig, options)
  const node = new p3d.Container3D()
  const things: { destroy(): void }[] = []
  const masks: Texture[] = []
  const shade = toNumber(rig.look.shadow)
  // The later layer a hair in front, so the two are drawn in a fixed order.
  const apart = Math.max(finite(options.width, 0), finite(options.depth, 0)) * 1e-3
  layers.forEach((layer, index) => {
    if (layer.width <= 0 || layer.depth <= 0 || layer.alpha <= 0) return
    const mask: Texture = new pixi.Texture({
      source: new pixi.BufferImageSource({
        resource: paintShadowMask(size, layer.plateau, layer.round),
        width: size,
        height: size,
        format: 'rgba8unorm',
        autoGenerateMipmaps: true,
        scaleMode: 'linear',
        mipmapFilter: 'linear',
        addressMode: 'clamp-to-edge',
      }),
    })
    masks.push(mask)
    const geometry = new p3d.PlaneGeometry({ width: layer.width, height: layer.depth })
    const material = new p3d.FlatMaterial({ baseColor: shade, baseColorTexture: mask, alphaMode: 'blend', alpha: layer.alpha, fog: false })
    things.push(geometry, material)
    const quad = new p3d.Mesh3D({ geometry, material, parent: node, castShadow: false, receiveShadow: false })
    quad.eventMode = 'none'
    quad.position.set(layer.x, layer.y, index * apart)
  })
  let gone = false
  return {
    node,
    layers,
    textureBytes: masks.length * Math.round(size * size * 4 * (4 / 3)),
    destroy(): void {
      if (gone) return
      gone = true
      try { node.destroy({ children: true }) } catch { /* already gone */ }
      for (const thing of things) { try { thing.destroy() } catch { /* already gone */ } }
      for (const mask of masks) { try { mask.destroy(true) } catch { /* already gone */ } }
    },
  }
}
