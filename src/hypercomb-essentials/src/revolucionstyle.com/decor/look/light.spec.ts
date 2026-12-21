// revolucionstyle.com/decor/look/light.spec.ts
//
// The light is the setting's: the rig hangs exactly the lamps a record
// names, in the colours the room's look gives those names, and decides none
// of it. Contact shadows fall away from the key, stay attached to what
// casts them, and are never stronger than the look paints a shadow. The 3D
// library is stood in for by small classes that keep what they were made
// with.

import { describe, expect, it } from 'vitest'
import type { DecorSettingRecord } from '../kit/decor.js'
import { ELEVATION, EVENING_LOOK, KEY_FROM, LOOK, MAP_DATA, lookWith, toNumber } from './journal-look.js'
import {
  RIG_TONE, SETTING_LIGHT_RIG, SHADOW_MASK_SIZE, SHADOW_STRONGEST, colourOf, contactShadowLayers, lightRig, makeContactShadow,
  paintShadowMask, shadowFall, unitToward, type LightSetting,
} from './light.js'

// ── a stand-in library ────────────────────────────────────────────────

class Node {
  readonly children: Node[] = []
  readonly position = { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z } }
  looking: unknown = null
  destroyed = 0
  eventMode = 'auto'
  constructor(readonly options: Record<string, unknown> = {}) {
    const parent = options.parent as { addChild?: (child: Node) => void; children?: Node[] } | undefined
    parent?.children?.push(this)
  }
  lookAt(at: unknown): void { this.looking = at }
  addChild(child: Node): void { this.children.push(child) }
  destroy(): void { this.destroyed++ }
}
class View3D { readonly root = new Node(); constructor(readonly options: Record<string, unknown>) {} }
class DirectionalLight extends Node {}
class Thing { destroyed = 0; constructor(readonly options: Record<string, unknown>) {} destroy(): void { this.destroyed++ } }
class Texture { destroyed = 0; constructor(readonly options: { source: { options: Record<string, unknown> } }) {} destroy(): void { this.destroyed++ } }
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }

const lib = { View3D, DirectionalLight, Container3D: Node, Mesh3D: Node, PlaneGeometry: Thing, FlatMaterial: Thing } as unknown as typeof import('@pixi/3d')
const pixi = { Texture, BufferImageSource } as unknown as typeof import('pixi.js')

/** A daylight studio's record: a key from where the look says, a fill, a rim and the air. */
const STUDIO: LightSetting = {
  light: {
    key: { color: 'lightKey', intensity: 2.7, from: { x: KEY_FROM.x, y: KEY_FROM.y, z: KEY_FROM.z } },
    fill: { color: 'lightFill', intensity: 0.8, from: { x: 0.9, y: -0.2, z: 0.5 } },
    rim: { color: 'lightRim', intensity: 1.1, from: { x: 0.4, y: 0.5, z: -0.7 } },
    air: { sky: 'lightSky', ground: 'lightBounce', intensity: 0.7 },
  },
  ground: { color: 'ground' },
  exposure: 1.3,
  look: {},
}

const lamps = (view: View3D): DirectionalLight[] => view.root.children.filter((node): node is DirectionalLight => node instanceof DirectionalLight)

describe('a room\'s light, built from a setting', () => {
  it('hangs the lamps the record names, in the colours its look gives them', () => {
    const rig = lightRig(STUDIO)
    const view = rig.room(lib) as unknown as View3D
    const hung = rig.lamps(lib, view as unknown as import('@pixi/3d').View3D)
    expect(lamps(view)).toHaveLength(3)
    const key = hung.key as unknown as DirectionalLight
    expect(key.options.color).toBe(toNumber(LOOK.lightKey))
    expect(key.options.intensity).toBe(2.7)
    expect(key.options.castShadow).toBe(false)
    expect(key.position).toMatchObject({ x: KEY_FROM.x, y: KEY_FROM.y, z: KEY_FROM.z })
    expect(key.looking).toEqual({ x: 0, y: 0, z: 0 })
    expect((hung.fill as unknown as DirectionalLight).options.color).toBe(toNumber(LOOK.lightFill))
    expect((hung.rim as unknown as DirectionalLight).options.color).toBe(toNumber(LOOK.lightRim))
  })

  it('develops every room the same way, at the setting\'s exposure, in the setting\'s air', () => {
    const view = lightRig(STUDIO).room(lib) as unknown as View3D
    expect(view.options.toneMapping).toBe(RIG_TONE)
    expect(view.options.exposure).toBe(1.3)
    expect(view.options.environment).toEqual({ skyColor: toNumber(LOOK.lightSky), groundColor: toNumber(LOOK.lightBounce), intensity: 0.7 })
  })

  it('a lamp the record leaves out is not hung, and no air is no air', () => {
    const bare: LightSetting = { ...STUDIO, light: { key: STUDIO.light.key } }
    const rig = lightRig(bare)
    const view = rig.room(lib) as unknown as View3D
    const hung = rig.lamps(lib, view as unknown as import('@pixi/3d').View3D)
    expect(hung.fill).toBeNull()
    expect(hung.rim).toBeNull()
    expect(lamps(view)).toHaveLength(1)
    expect(view.options.environment).toBeNull()
  })

  it('decides nothing: the setting\'s overrides relight it, and a key from elsewhere is hung there', () => {
    const evening: LightSetting = { ...STUDIO, look: { lightKey: EVENING_LOOK.lightKey, ground: EVENING_LOOK.ground } }
    const rig = lightRig(evening)
    const hung = rig.lamps(lib, rig.room(lib))
    expect((hung.key as unknown as DirectionalLight).options.color).toBe(toNumber(EVENING_LOOK.lightKey))
    expect(rig.ground).toBe(EVENING_LOOK.ground)
    expect(rig.look).toEqual(lookWith(evening.look))

    const fromRight: LightSetting = { ...STUDIO, light: { key: { ...STUDIO.light.key, from: { x: 3, y: 1, z: 1 } } } }
    const right = lightRig(fromRight)
    expect((right.lamps(lib, right.room(lib)).key as unknown as DirectionalLight).position.x).toBe(3)
    expect(right.fall(1).x).toBeLessThan(0)
  })

  it('develops straight, with no curve, so a dark leaf stays as dark as its tint', () => {
    expect(RIG_TONE).toBe('none')
  })

  it('a name that is no role of the look gets the role it stands for, never what an object inherits', () => {
    const odd = {
      ...STUDIO,
      light: {
        key: { ...STUDIO.light.key, color: 'toString' },
        fill: { ...STUDIO.light.fill!, color: 'constructor' },
        rim: { ...STUDIO.light.rim!, color: 'velvet' },
        air: { sky: '__proto__', ground: 'hasOwnProperty', intensity: 0.7 },
      },
      ground: { color: 'toString' },
    } as unknown as LightSetting
    const rig = lightRig(odd)
    expect(rig.ground).toBe(LOOK.ground)
    const view = rig.room(lib) as unknown as View3D
    expect(view.options.environment).toEqual({ skyColor: toNumber(LOOK.lightSky), groundColor: toNumber(LOOK.lightBounce), intensity: 0.7 })
    const hung = rig.lamps(lib, view as unknown as import('@pixi/3d').View3D)
    for (const lamp of [hung.key, hung.fill, hung.rim]) {
      expect((lamp as unknown as DirectionalLight).options.color).toBe(toNumber(LOOK.lightKey))
    }
    expect(colourOf(LOOK, 'gilt', 'ground')).toBe(LOOK.gilt)
    expect(colourOf(LOOK, 7, 'ground')).toBe(LOOK.ground)
    expect(colourOf(LOOK, undefined, 'shadow')).toBe(LOOK.shadow)
  })

  it('a record with no ground at all is stood on the look\'s ground', () => {
    const bare = { ...STUDIO, ground: undefined } as unknown as LightSetting
    expect(lightRig(bare).ground).toBe(LOOK.ground)
  })

  it('takes the room\'s look the stage made where it is handed one', () => {
    const look = lookWith({ lightKey: EVENING_LOOK.lightKey })
    const hung = lightRig(STUDIO, look).lamps(lib, lightRig(STUDIO, look).room(lib))
    expect((hung.key as unknown as DirectionalLight).options.color).toBe(toNumber(EVENING_LOOK.lightKey))
  })

  it('in the stage\'s shape: one rig that builds every setting\'s light from the setting it is handed', () => {
    const setting = STUDIO as unknown as DecorSettingRecord
    expect(SETTING_LIGHT_RIG.canvas({ lib, setting }).backgroundAlpha).toBe(0)
    const view = SETTING_LIGHT_RIG.view({ lib, setting, look: LOOK }) as unknown as View3D
    expect(view.options.exposure).toBe(1.3)
    SETTING_LIGHT_RIG.lamps({ lib, setting, look: LOOK }, view as unknown as import('@pixi/3d').View3D)
    expect(lamps(view)).toHaveLength(3)
  })
})

describe('where a shadow falls', () => {
  it('a direction is made unit length; nowhere is straight on', () => {
    const toward = unitToward({ x: 3, y: 0, z: 4 })
    expect(toward.x).toBeCloseTo(0.6)
    expect(toward.z).toBeCloseTo(0.8)
    expect(unitToward({ x: 0, y: 0, z: 0 })).toEqual({ x: 0, y: 0, z: 1 })
  })

  it('away from a key at the upper left: to the right and down, further the higher', () => {
    const near = shadowFall(KEY_FROM, 1), far = shadowFall(KEY_FROM, 2)
    expect(near.x).toBeGreaterThan(0)
    expect(near.y).toBeLessThan(0)
    expect(far.x).toBeCloseTo(near.x * 2)
    const none = shadowFall(KEY_FROM, 0)
    expect(Math.hypot(none.x, none.y)).toBe(0)
  })

  it('a key nearly level with the surface does not throw a shadow across the room', () => {
    const skim = shadowFall({ x: -1, y: 0, z: 0.001 }, 1)
    expect(skim.x).toBeLessThanOrEqual(5.01)
  })
})

describe('a contact shadow', () => {
  const rig = lightRig(STUDIO)
  const ball = { width: 2, depth: 2, lift: 1 }

  it('is a core and a penumbra, never stronger than the look paints a shadow', () => {
    for (const level of ['contact', 'rest', 'lifted'] as const) {
      const layers = contactShadowLayers(rig, { ...ball, level })
      expect(layers).toHaveLength(2)
      for (const layer of layers) expect(layer.alpha).toBeLessThanOrEqual(SHADOW_STRONGEST)
      expect(layers[0].alpha).toBeCloseTo(Math.min(SHADOW_STRONGEST, ELEVATION[level][0].alpha * 2))
      expect(layers[1].alpha).toBeCloseTo(ELEVATION[level][ELEVATION[level].length - 1].alpha)
    }
  })

  it('falls away from the key and stays attached: the penumbra reaches back under the thing', () => {
    const [core, penumbra] = contactShadowLayers(rig, ball)
    const toward = rig.fall(1)
    expect(core.x * toward.x + core.y * toward.y).toBeGreaterThan(0)
    expect(penumbra.x * toward.x + penumbra.y * toward.y).toBeGreaterThan(core.x * toward.x + core.y * toward.y)
    // Its full-strength middle still covers the point under the thing's middle.
    expect(Math.abs(penumbra.x)).toBeLessThan((penumbra.width * penumbra.plateau.x) / 2)
    expect(Math.abs(penumbra.y)).toBeLessThan((penumbra.depth * penumbra.plateau.y) / 2)
  })

  it('reaches further the higher the thing is held', () => {
    const reach = (level: 'contact' | 'rest' | 'lifted'): number => {
      const penumbra = contactShadowLayers(rig, { ...ball, level })[1]
      return Math.hypot(penumbra.x, penumbra.y)
    }
    expect(reach('lifted')).toBeGreaterThan(reach('rest'))
    expect(reach('rest')).toBeGreaterThan(reach('contact'))
  })

  it('is as strong as the thing stops light: glass throws a faint one, nothing throws none', () => {
    const solid = contactShadowLayers(rig, ball)
    const glass = contactShadowLayers(rig, { ...ball, shade: 0.35 })
    expect(glass[0].alpha).toBeCloseTo(solid[0].alpha * 0.35)
    expect(contactShadowLayers(rig, { ...ball, shade: 0 })).toEqual([])
    expect(contactShadowLayers(rig, { ...ball, width: 0 })).toEqual([])
  })

  it('a card\'s is square, a ball\'s round', () => {
    expect(contactShadowLayers(rig, { ...ball, round: false })[0].round).toBe(false)
    expect(contactShadowLayers(rig, ball)[0].round).toBe(true)
  })
})

describe('a shadow\'s mask', () => {
  const alpha = (mask: Uint8Array, size: number, x: number, y: number): number => mask[(y * size + x) * 4 + 3]

  it('is full in the middle and nothing at the edge, and changes no colour', () => {
    const mask = paintShadowMask(32)
    expect(alpha(mask, 32, 16, 16)).toBeGreaterThan(240)
    expect(alpha(mask, 32, 0, 0)).toBe(0)
    expect(alpha(mask, 32, 0, 16)).toBeLessThan(10)
    const full = toNumber(MAP_DATA.full)
    expect([mask[0], mask[1], mask[2]]).toEqual([(full >> 16) & 255, (full >> 8) & 255, full & 255])
  })

  it('a plateau keeps it full further out; a square one keeps its corners', () => {
    const soft = paintShadowMask(32), wide = paintShadowMask(32, { x: 0.7, y: 0.7 })
    expect(alpha(wide, 32, 6, 16)).toBeGreaterThan(alpha(soft, 32, 6, 16))
    const box = paintShadowMask(32, { x: 0.7, y: 0.7 }, false), round = paintShadowMask(32, { x: 0.7, y: 0.7 }, true)
    expect(alpha(box, 32, 6, 6)).toBeGreaterThan(alpha(round, 32, 6, 6))
  })
})

describe('a contact shadow, made', () => {
  it('is a quad for each layer in the look\'s shadow colour, unlit and blended', () => {
    const rig = lightRig(STUDIO)
    const made = makeContactShadow({ pixi, p3d: lib }, rig, { width: 2, depth: 2, lift: 1 })
    const quads = (made.node as unknown as Node).children
    expect(quads).toHaveLength(2)
    quads.forEach((quad, index) => {
      const material = quad.options.material as Thing
      expect(material.options.baseColor).toBe(toNumber(LOOK.shadow))
      expect(material.options.alphaMode).toBe('blend')
      expect(material.options.alpha).toBe(made.layers[index].alpha)
      expect(quad.options.castShadow).toBe(false)
      expect(quad.eventMode).toBe('none')
    })
    expect(made.textureBytes).toBe(2 * Math.round(SHADOW_MASK_SIZE.high ** 2 * 4 * (4 / 3)))
  })

  it('is in the room\'s shadow colour: an evening room\'s is the evening\'s', () => {
    const rig = lightRig({ ...STUDIO, look: { shadow: EVENING_LOOK.shadow } })
    const made = makeContactShadow({ pixi, p3d: lib }, rig, { width: 1, depth: 1, lift: 0.5 })
    const quad = (made.node as unknown as Node).children[0]
    expect((quad.options.material as Thing).options.baseColor).toBe(toNumber(EVENING_LOOK.shadow))
  })

  it('lets go of everything once', () => {
    const made = makeContactShadow({ pixi, p3d: lib }, lightRig(STUDIO), { width: 1, depth: 1, lift: 0.5, tier: 'low' })
    const quads = (made.node as unknown as Node).children
    made.destroy()
    made.destroy()
    expect((made.node as unknown as Node).destroyed).toBe(1)
    for (const quad of quads) {
      expect((quad.options.geometry as Thing).destroyed).toBe(1)
      expect((quad.options.material as Thing).destroyed).toBe(1)
      expect(((quad.options.material as Thing).options.baseColorTexture as Texture).destroyed).toBe(1)
    }
  })
})
