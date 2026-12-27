// revolucionstyle.com/decor/look/materials.spec.ts
//
// The eight presets: which road each takes on which device, that their
// pictures are the look's tints and tile without a seam, and that what is
// made is released. The 3D library is stood in for by a few small classes
// that keep what they were made with: the presets are checked as recipes,
// and the material-ball sheet (scripts/journal-harness/material-balls/)
// shows them drawn.

import { describe, expect, it } from 'vitest'
import { LOOK, MATERIALS, MATERIAL_TINT, SHEET_FLOOR, deepen, luminance, toNumber, type MaterialName } from './journal-look.js'
import {
  LEAF_EDGE_MOST, LEAF_PLAIN, MATERIAL_MAP_SIZE, MATERIAL_PRESETS, NO_MATERIAL_FEATURES, SEE_THROUGH, leafBit, leafPath, leafSkinTexture, makeLeafMaterial,
  makeMaterial, mapBytes, materialPath, materialSupport, materialTint, paintMaterialMaps, pictureBytes, putUp, reliefToNormalMap, rememberAnisotropy, seeThroughBit,
  type LeafWorn, type MaterialFeature, type MaterialLent, type MaterialSupport,
} from './materials.js'

// ── a stand-in library ────────────────────────────────────────────────

class Made {
  destroyed = 0
  label = ''
  /** A number for every field its extra bits declare, as the library keeps them. */
  data: Record<string, unknown> = {}
  /** Its pictures by slot: its own two, and its extra bits'. */
  textures: Record<string, unknown> = {}
  uvTransform: unknown
  baseColor: unknown
  shininess: unknown
  constructor(readonly options: Record<string, unknown> = {}) {
    for (const group of ['sheen', 'clearcoat', 'specular']) {
      if (options[group] !== undefined) (this as unknown as Record<string, unknown>)[group] = options[group]
    }
    for (const bit of (options['extraBits'] as { bindings?: { material?: Record<string, string> } }[] | undefined) ?? []) {
      for (const field of Object.keys(bit.bindings?.material ?? {})) this.data[field] = new Float32Array(4)
    }
    Object.assign(this.textures, { baseColor: options['baseColorTexture'], normal: options['normalTexture'] }, options['textures'])
    this.uvTransform = options['uvTransform']
    this.baseColor = options['baseColor']
    this.shininess = options['shininess']
  }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class Texture {
  static WHITE = new Texture({ source: { options: { white: true } } })
  destroyed = 0
  constructor(readonly options: { source: { options: Record<string, unknown> } }) {}
  destroy(): void { this.destroyed++ }
}
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix {
  a: number; d: number
  constructor(a = 1, readonly b = 0, readonly c = 0, d = 1, readonly tx = 0, readonly ty = 0) { this.a = a; this.d = d }
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

/** A library whose materials carry only the groups named. */
function lent(groups: readonly string[] = ['sheen', 'clearcoat', 'specular']): MaterialLent {
  class Limited extends Material3D {
    constructor(options: Record<string, unknown> = {}) {
      super(Object.fromEntries(Object.entries(options).filter(([key]) => !['sheen', 'clearcoat', 'specular'].includes(key) || groups.includes(key))))
    }
  }
  return {
    pixi: { Texture, BufferImageSource, Matrix } as unknown as MaterialLent['pixi'],
    p3d: { Material3D: Limited, PhongMaterial } as unknown as MaterialLent['p3d'],
  }
}

const EVERYTHING: MaterialSupport = { floatColourBuffer: true, sheen: true, clearcoat: true, specular: true, maxTextureSize: 4096, anisotropy: 16 }

/** A WebGL context that has, or lacks, the float colour buffer. */
const gl = (float: boolean, maxTextureSize = 4096) => ({
  MAX_TEXTURE_SIZE: 3379,
  getExtension: (name: string) => (name === 'EXT_color_buffer_float' ? (float ? {} : null) : null),
  getParameter: (name: number) => (name === 3379 ? maxTextureSize : 0),
})

// ── the presets ───────────────────────────────────────────────────────

describe('the presets', () => {
  it('there is one for each material of the look, made in one of its own tints', () => {
    expect(Object.keys(MATERIAL_PRESETS).sort()).toEqual([...MATERIALS].sort())
    for (const name of MATERIALS) {
      const preset = MATERIAL_PRESETS[name]
      expect(preset.name).toBe(name)
      expect(Object.keys(MATERIAL_TINT[name])).toContain(preset.tint)
      expect(preset.shade).toBeGreaterThan(0)
      expect(preset.shade).toBeLessThanOrEqual(1)
      expect(preset.readsAs.length).toBeGreaterThan(0)
    }
  })

  it('glass lets light through; everything else stops it', () => {
    // Its shadow is a faint one: no darker than a glass would cast.
    expect(MATERIAL_PRESETS.glass.shade).toBeLessThanOrEqual(0.15)
    for (const name of MATERIALS.filter(name => name !== 'glass')) expect(MATERIAL_PRESETS[name].shade).toBe(1)
  })

  it('a tint the preset does not have is its own; one it has is kept', () => {
    expect(materialTint('leaf', 'maduro')).toBe('maduro')
    expect(materialTint('leaf', 'cordovan')).toBe('habano')
    expect(materialTint('leaf')).toBe('habano')
    expect(materialTint('ink', 'toString')).toBe('sepia')
  })
})

describe('the road a preset takes', () => {
  it('is the full recipe where the device has all it needs', () => {
    for (const name of MATERIALS) expect(materialPath(name, EVERYTHING)).toBe('full')
  })

  it('is plain wherever one thing it needs is missing', () => {
    for (const name of MATERIALS) {
      for (const feature of MATERIAL_PRESETS[name].needs) {
        expect(materialPath(name, { ...EVERYTHING, [feature]: false }), `${name} without ${feature}`).toBe('plain')
      }
      expect(materialPath(name, NO_MATERIAL_FEATURES)).toBe('plain')
    }
  })

  it('without the float colour buffer, every preset that reflects the room is plain', () => {
    const noFloat = { ...EVERYTHING, floatColourBuffer: false }
    const plain = MATERIALS.filter(name => materialPath(name, noFloat) === 'plain')
    expect(plain.sort()).toEqual(['brass', 'ceramic', 'glass', 'ink', 'wood'])
  })

  it('is plain on the low tier, and when the plain one is asked for', () => {
    for (const name of MATERIALS) {
      expect(materialPath(name, EVERYTHING, { tier: 'low' })).toBe('plain')
      expect(materialPath(name, EVERYTHING, { plain: true })).toBe('plain')
      expect(materialPath(name, EVERYTHING, { tier: 'mid' })).toBe('full')
    }
  })
})

describe('what the device can do', () => {
  it('is read off a context: the float colour buffer and the largest texture', () => {
    expect(materialSupport(lent(), gl(true, 8192))).toMatchObject({ floatColourBuffer: true, maxTextureSize: 8192 })
    expect(materialSupport(lent(), gl(false))).toMatchObject({ floatColourBuffer: false })
  })

  it('is read off a renderer, which says whether it has the float colour buffer', () => {
    expect(materialSupport(lent(), { gl: gl(true), context: { extensions: { colorBufferFloat: false } } }).floatColourBuffer).toBe(false)
    expect(materialSupport(lent(), { gl: gl(false), context: { extensions: { colorBufferFloat: {} } } }).floatColourBuffer).toBe(true)
    expect(materialSupport({ ...lent(), renderer: { gl: gl(true) } }).floatColourBuffer).toBe(true)
    expect(materialSupport(lent(), { name: 'webgpu' }).floatColourBuffer).toBe(true)
  })

  it('asks the drawing context its anisotropy once: the library asks it for every new picture, and is answered from memory', () => {
    /** A device that counts what it is asked. */
    const device = () => {
      const asked: number[] = []
      const made = {
        MAX_TEXTURE_SIZE: 3379,
        tag: 'the device',
        getExtension: (name: string) => (name === 'EXT_texture_filter_anisotropic' ? {} : null),
        getParameter(this: { tag: string }, name: number) { asked.push(name); return name === 34047 ? 16 : name === 3379 ? 4096 : this.tag },
      }
      return { made, asked }
    }
    const { made, asked } = device()
    expect(materialSupport({ ...lent(), renderer: { gl: made } }).anisotropy).toBe(16)
    asked.length = 0
    // What the library does for each new picture with any anisotropy.
    for (let i = 0; i < 12; i++) expect(made.getParameter(34047)).toBe(16)
    expect(asked).toEqual([])
    // Every other question still goes to the device, as itself.
    expect(made.getParameter(3379)).toBe(4096)
    expect(made.getParameter(7)).toBe('the device')
    expect(asked).toEqual([3379, 7])
    // Remembered once: a second artifact on the same context wraps nothing again.
    const answering = made.getParameter
    materialSupport({ ...lent(), renderer: { gl: made } })
    expect(made.getParameter).toBe(answering)

    // A context only asked what it can do (no renderer draws with it) is left as it is.
    const probe = device(), plain = probe.made.getParameter
    materialSupport(lent(), probe.made)
    expect(probe.made.getParameter).toBe(plain)
    // A device with no anisotropy is left as it is too.
    const none = { ...device().made, getExtension: () => null }
    const asIs = none.getParameter
    rememberAnisotropy(none)
    expect(none.getParameter).toBe(asIs)
  })

  it('hands a picture to the GPU when asked, where the renderer can; else it goes up when it is first drawn', () => {
    const put: unknown[] = []
    const source = { of: 'a card' }
    const texture = { source } as never
    putUp({ renderer: { texture: { initSource: (given: unknown) => { put.push(given) } } } }, texture)
    expect(put).toEqual([source])
    // No renderer lent, one that cannot be asked, one that fails, no picture: nothing, and no error.
    expect(() => putUp({}, texture)).not.toThrow()
    expect(() => putUp({ renderer: {} }, texture)).not.toThrow()
    expect(() => putUp({ renderer: { texture: { initSource: () => { throw new Error('lost') } } } }, texture)).not.toThrow()
    expect(() => putUp({ renderer: { texture: { initSource: (given: unknown) => { put.push(given) } } } }, null)).not.toThrow()
    expect(put).toHaveLength(1)
  })

  it('asks the library which groups a material can carry, by making one', () => {
    expect(materialSupport(lent(['sheen']), gl(true))).toMatchObject({ sheen: true, clearcoat: false, specular: false })
    expect(materialSupport(lent([]), gl(true))).toMatchObject({ sheen: false, clearcoat: false, specular: false })
  })

  it('a device with no WebGL 2 has nothing optional', () => {
    // jsdom draws nothing: the probe finds no context.
    expect(materialSupport(lent([])).floatColourBuffer).toBe(false)
  })
})

// ── the pictures ──────────────────────────────────────────────────────

const PAINTED = MATERIALS.filter(name => MATERIAL_PRESETS[name].painted)

/** How much two columns (or rows) of a picture differ, on average, per channel. */
function seam(colours: Uint8Array, size: number, along: 'x' | 'y', a: number, b: number): number {
  let sum = 0
  for (let i = 0; i < size; i++) {
    const p = along === 'x' ? (i * size + a) * 4 : (a * size + i) * 4
    const q = along === 'x' ? (i * size + b) * 4 : (b * size + i) * 4
    for (let c = 0; c < 3; c++) sum += Math.abs(colours[p + c] - colours[q + c])
  }
  return sum / (size * 3)
}

describe('the pictures', () => {
  it('glass and ink are one colour each, and paint none', () => {
    expect(paintMaterialMaps('glass')).toBeNull()
    expect(paintMaterialMaps('ink')).toBeNull()
  })

  it('are square, a power of two, opaque, with a relief for every texel', () => {
    for (const name of PAINTED) {
      const maps = paintMaterialMaps(name, { size: 64 })!
      expect(maps.size).toBe(64)
      expect(maps.albedo.length).toBe(64 * 64 * 4)
      expect(maps.relief.length).toBe(64 * 64)
      for (let i = 3; i < maps.albedo.length; i += 4) expect(maps.albedo[i]).toBe(255)
      for (const level of maps.relief) {
        expect(level).toBeGreaterThanOrEqual(0)
        expect(level).toBeLessThanOrEqual(1)
      }
    }
    expect(paintMaterialMaps('leaf', { size: 100 })!.size).toBe(128)
  })

  it('the same seed paints the same picture, another seed another', () => {
    for (const name of PAINTED) {
      const one = paintMaterialMaps(name, { size: 32, seed: 7 })!.albedo
      expect(paintMaterialMaps(name, { size: 32, seed: 7 })!.albedo).toEqual(one)
      expect(paintMaterialMaps(name, { size: 32, seed: 8 })!.albedo).not.toEqual(one)
    }
  })

  it('tile both ways: across the edge they differ no more than anywhere else', () => {
    for (const name of PAINTED) {
      const { albedo, size } = paintMaterialMaps(name, { size: 128 })!
      for (const along of ['x', 'y'] as const) {
        let inside = 0
        for (let at = 0; at < size - 1; at++) inside += seam(albedo, size, along, at, at + 1)
        inside /= size - 1
        expect(seam(albedo, size, along, size - 1, 0), `${name} across ${along}`).toBeLessThanOrEqual(inside * 3 + 1)
      }
    }
  })

  it('are mixed from the tint asked for: a darker wrapper paints a darker leaf', () => {
    const mean = (name: MaterialName, tint: string): number => {
      const { albedo } = paintMaterialMaps(name, { size: 32, tint })!
      let sum = 0
      for (let i = 0; i < albedo.length; i += 4) sum += albedo[i] + albedo[i + 1] + albedo[i + 2]
      return sum / (albedo.length / 4)
    }
    expect(mean('leaf', 'claro')).toBeGreaterThan(mean('leaf', 'habano'))
    expect(mean('leaf', 'habano')).toBeGreaterThan(mean('leaf', 'oscuro'))
    expect(mean('wood', 'pale')).toBeGreaterThan(mean('wood', 'walnut'))
    expect(mean('leather', 'tan')).toBeGreaterThan(mean('leather', 'cordovan'))
  })

  it('paper is never darker than the sheet\'s floor, so words on it stay legible', () => {
    const floor = luminance(SHEET_FLOOR)
    const { albedo } = paintMaterialMaps('paper', { size: 128 })!
    for (let i = 0; i < albedo.length; i += 4) {
      const hex = `#${[albedo[i], albedo[i + 1], albedo[i + 2]].map(c => c.toString(16).padStart(2, '0')).join('')}`
      expect(luminance(hex)).toBeGreaterThanOrEqual(floor - 0.005)
    }
  })

  it('leather has a fine grain: many small pebbles to a row, not a few large ones', () => {
    const size = MATERIAL_MAP_SIZE.high
    const { relief } = paintMaterialMaps('leather', { size })!
    let tops = 0
    for (let y = 0; y < size; y += size / 8) {
      for (let x = 0; x < size; x++) {
        const here = relief[y * size + x]
        if (here > relief[y * size + ((x + size - 1) % size)] && here >= relief[y * size + ((x + 1) % size)]) tops++
      }
    }
    // Over forty pebbles to a row of the picture (it repeats four times
    // round the ball); the grain the first sheet showed had about twenty.
    expect(tops / 8).toBeGreaterThan(40)
    expect(MATERIAL_PRESETS.leather.relief).toBeLessThanOrEqual(2)
  })

  it('ceramic is a glaze, with no more than faint flecks of the clay', () => {
    const { albedo } = paintMaterialMaps('ceramic', { size: 128 })!
    const glaze = luminance(MATERIAL_TINT.ceramic.glaze)
    for (let i = 0; i < albedo.length; i += 4) {
      const hex = `#${[albedo[i], albedo[i + 1], albedo[i + 2]].map(c => c.toString(16).padStart(2, '0')).join('')}`
      expect(glaze - luminance(hex)).toBeLessThan(0.25)
    }
  })

  it('brass is rougher where it is tarnished, and smooth where it is drawn bright', () => {
    const { rough } = paintMaterialMaps('brass', { size: 64 })!
    expect(rough).toBeDefined()
    expect(Math.min(...rough!)).toBeGreaterThan(0.1)
    expect(Math.max(...rough!)).toBeLessThan(0.6)
  })
})

describe('a relief as a normal map', () => {
  it('a flat relief points straight out', () => {
    const normals = reliefToNormalMap(new Float32Array(16).fill(0.5), 4, 3)
    for (let i = 0; i < normals.length; i += 4) expect([...normals.subarray(i, i + 4)]).toEqual([128, 128, 255, 255])
  })

  it('leans away from where the relief rises, and wraps at the edges', () => {
    const size = 8
    const relief = new Float32Array(size * size)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) relief[y * size + x] = x / size
    const normals = reliefToNormalMap(relief, size, 2)
    // Rising to the right: the normal leans left.
    expect(normals[(3 * size + 3) * 4]).toBeLessThan(128)
    // Across the wrap the relief falls: there it leans right.
    expect(normals[(3 * size + 0) * 4]).toBeGreaterThan(128)
    expect(normals[(3 * size + 3) * 4 + 1]).toBe(128)
  })
})

// ── making ────────────────────────────────────────────────────────────

describe('making a preset', () => {
  it('takes the full recipe where it can: the leaf has its sheen', () => {
    const made = makeMaterial(lent(), 'leaf', { support: EVERYTHING })
    expect(made.path).toBe('full')
    expect(made.material).toBeInstanceOf(Material3D)
    expect(made.uses).toEqual(['sheen'])
    expect((made.material as unknown as Made).options.sheen).toBeDefined()
    expect(made.material.label).toBe('journal:leaf:habano:full')
  })

  it('takes the plain one where it cannot: Phong, with the same pictures', () => {
    const made = makeMaterial(lent(), 'brass', { support: { ...EVERYTHING, floatColourBuffer: false } })
    expect(made.path).toBe('plain')
    expect(made.material).toBeInstanceOf(PhongMaterial)
    expect(made.uses).toEqual([])
    const options = (made.material as unknown as Made).options
    expect(options.baseColorTexture).toBe(made.textures[0])
    expect(options.normalTexture).toBe(made.textures[1])
    expect(options.specularColor).toBe(toNumber(MATERIAL_TINT.brass.bright))
  })

  it('a painted preset wears its pictures under a tint that changes nothing; a plain colour wears its tint', () => {
    const paper = (makeMaterial(lent(), 'paper', { support: EVERYTHING }).material as unknown as Made).options
    expect(paper.baseColorTexture).toBeDefined()
    const ink = (makeMaterial(lent(), 'ink', { support: EVERYTHING, tint: 'blueBlack' }).material as unknown as Made).options
    expect(ink.baseColor).toBe(toNumber(MATERIAL_TINT.ink.blueBlack))
    expect(ink.baseColorTexture).toBeUndefined()
  })

  it('glass is blended, so what is behind it shows', () => {
    for (const support of [EVERYTHING, NO_MATERIAL_FEATURES, { ...EVERYTHING, floatColourBuffer: false }]) {
      const options = (makeMaterial(lent(), 'glass', { support }).material as unknown as Made).options
      expect(options.alphaMode).toBe('blend')
      expect(options.alpha).toBeGreaterThan(0)
      expect(options.alpha).toBeLessThan(0.5)
      expect(options.transmission).toBeUndefined()
    }
  })

  it('glass carries its edge on both roads, and is nearly clear face on', () => {
    for (const support of [EVERYTHING, NO_MATERIAL_FEATURES, { ...EVERYTHING, floatColourBuffer: false }]) {
      const options = (makeMaterial(lent(), 'glass', { support }).material as unknown as Made).options
      expect(options.extraBits).toEqual([seeThroughBit()])
      expect(options.alpha).toBe(SEE_THROUGH.face)
    }
    expect(SEE_THROUGH.face).toBeGreaterThanOrEqual(0.05)
    expect(SEE_THROUGH.face).toBeLessThanOrEqual(0.18)
    expect(SEE_THROUGH.graze).toBeGreaterThanOrEqual(0.6)
    // The edge is the glass's own rim, deepened: darker than the body.
    expect(luminance(SEE_THROUGH.edge)).toBeLessThan(luminance(MATERIAL_TINT.glass.rim))
    expect(luminance(SEE_THROUGH.edge)).toBeLessThan(luminance(MATERIAL_TINT.glass.tint))
  })

  it('every plain road that shines names the colour it shines in; none is left to the library', () => {
    for (const name of MATERIALS) {
      const options = (makeMaterial(lent(), name, { support: NO_MATERIAL_FEATURES }).material as unknown as Made).options
      if ((options.specularStrength as number) > 0) expect(options.specularColor, name).toBeTypeOf('number')
    }
  })

  it('ceramic shines in one broad soft highlight; paper does not shine', () => {
    const ceramic = (makeMaterial(lent(), 'ceramic', { support: EVERYTHING }).material as unknown as Made).options
    const paper = (makeMaterial(lent(), 'paper', { support: EVERYTHING }).material as unknown as Made).options
    expect(ceramic.roughness).toBeGreaterThanOrEqual(0.1)
    expect(ceramic.roughness).toBeLessThanOrEqual(0.22)
    expect(paper.roughness).toBe(1)
  })

  it('weighs its pictures: colour, relief and (brass, in full) its metal map, each with its smaller copies', () => {
    const size = MATERIAL_MAP_SIZE.high
    expect(makeMaterial(lent(), 'wood', { support: EVERYTHING }).textureBytes).toBe(2 * mapBytes(size))
    expect(makeMaterial(lent(), 'brass', { support: EVERYTHING }).textureBytes).toBe(3 * mapBytes(size))
    expect(makeMaterial(lent(), 'glass', { support: EVERYTHING }).textureBytes).toBe(0)
  })

  it('paints smaller pictures on lower tiers, and none larger than the device takes', () => {
    const at = (tier: 'low' | 'mid' | 'high', maxTextureSize = 4096): number => {
      const made = makeMaterial(lent(), 'leather', { support: { ...EVERYTHING, maxTextureSize }, tier })
      return (made.textures[0] as unknown as Texture).options.source.options.width as number
    }
    expect(at('high')).toBe(MATERIAL_MAP_SIZE.high)
    expect(at('mid')).toBe(MATERIAL_MAP_SIZE.mid)
    expect(at('low')).toBe(MATERIAL_MAP_SIZE.low)
    expect(at('high', 64)).toBe(64)
    // The low tier keeps the colour and drops the relief.
    expect(makeMaterial(lent(), 'leather', { support: EVERYTHING, tier: 'low' }).textures).toHaveLength(1)
  })

  it('every picture tiles and repeats as its preset says', () => {
    const made = makeMaterial(lent(), 'paper', { support: EVERYTHING })
    const source = (made.textures[0] as unknown as Texture).options.source.options
    expect(source.addressMode).toBe('repeat')
    expect(source.autoGenerateMipmaps).toBe(true)
    const uv = (made.material as unknown as Made).options.uvTransform as Matrix
    expect([uv.a, uv.d]).toEqual(MATERIAL_PRESETS.paper.repeat)
    const again = makeMaterial(lent(), 'paper', { support: EVERYTHING, repeat: [1, 3] })
    const other = (again.material as unknown as Made).options.uvTransform as Matrix
    expect([other.a, other.d]).toEqual([1, 3])
  })

  it('releases the material and every picture once, however often it is asked', () => {
    const made = makeMaterial(lent(), 'ceramic', { support: EVERYTHING })
    made.destroy()
    made.destroy()
    expect((made.material as unknown as Made).destroyed).toBe(1)
    for (const texture of made.textures) expect((texture as unknown as Texture).destroyed).toBe(1)
  })

  it('a word that is not a preset is refused', () => {
    expect(() => makeMaterial(lent(), 'velvet' as MaterialName, { support: EVERYTHING })).toThrow(/velvet/)
  })

  it('what each full recipe uses is what it says it needs, of the groups', () => {
    for (const name of MATERIALS) {
      const made = makeMaterial(lent(), name, { support: EVERYTHING })
      const needs: readonly MaterialFeature[] = MATERIAL_PRESETS[name].needs
      for (const feature of made.uses) expect(needs, `${name} uses ${feature}`).toContain(feature)
    }
  })
})

// ── seen through ──────────────────────────────────────────────────────

describe('the see-through bit', () => {
  it('is made once for each edge: the same edge is the same bit, another edge another name', () => {
    expect(seeThroughBit()).toBe(seeThroughBit(SEE_THROUGH))
    const other = seeThroughBit({ ...SEE_THROUGH, turn: SEE_THROUGH.turn + 1 })
    expect(other).not.toBe(seeThroughBit())
    expect(other.name).not.toBe(seeThroughBit().name)
    expect(seeThroughBit({ ...SEE_THROUGH })).toBe(seeThroughBit())
  })

  it('is named as a shader may name it', () => {
    expect(seeThroughBit().name).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/)
  })

  it('writes the same thing for WebGL 2 and for WebGPU, in the material and the lighting slots', () => {
    const bit = seeThroughBit() as unknown as {
      gl: { fragment: { material: string; lighting: string } }
      gpu: { fragment: { material: string; lighting: string } }
    }
    for (const road of [bit.gl, bit.gpu]) {
      expect(road.fragment.material).toContain('dot(normal, viewDir)')
      expect(road.fragment.material).toContain('albedo = mix(albedo')
      expect(road.fragment.material).toContain('alpha = mix(alpha')
      expect(road.fragment.lighting).toContain('finalColor *=')
      expect(road.fragment.lighting).toContain('alpha = max(alpha')
    }
    expect(bit.gpu.fragment.material).toContain('vec3<f32>')
    expect(bit.gl.fragment.material).not.toContain('vec3<f32>')
  })

  it('paints its edge in a tint of the look, decoded to linear as the library decodes every colour', () => {
    const edge = deepen(MATERIAL_TINT.glass.rim, 0.45, LOOK)
    expect(SEE_THROUGH.edge).toBe(edge)
    const n = parseInt(edge.slice(1), 16)
    const red = (((n >> 16) & 255) / 255) ** 2.2
    expect((seeThroughBit() as unknown as { gl: { fragment: { material: string } } }).gl.fragment.material).toContain(red.toFixed(4))
  })

  it('holds whatever it is given to what a shader can take', () => {
    const odd = seeThroughBit({ ...SEE_THROUGH, turn: Number.NaN, graze: 4, edgeLight: -1, glint: [3, 1] }) as unknown as { name: string; gl: { fragment: { material: string; lighting: string } } }
    expect(odd.gl.fragment.material).not.toContain('NaN')
    expect(odd.gl.fragment.material).toContain('alpha = mix(alpha, 1.0000')
    expect(odd.gl.fragment.lighting).toContain('mix(1.0, 0.0000')
    expect(odd.gl.fragment.lighting).toMatch(/smoothstep\(3\.0000, 3\.0010/)
  })
})

// ── a leaf worn from its maps ─────────────────────────────────────────

describe('the leaf\'s lines of shader', () => {
  type Bit = { name: string; bindings: { material: Record<string, string> }; textures: string[]; gl: { fragment: { material: string } }; gpu: { fragment: { material: string } } }
  const full = leafBit('full') as unknown as Bit, plain = leafBit('plain') as unknown as Bit

  it('are one bit for each road, made once, named as a shader may name it', () => {
    expect(leafBit('full')).toBe(leafBit('full'))
    expect(leafBit('plain')).toBe(leafBit('plain'))
    expect(full.name).not.toBe(plain.name)
    for (const bit of [full, plain]) expect(bit.name).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/)
  })

  it('declare the leaf\'s numbers and its two pictures, the same on both roads', () => {
    for (const bit of [full, plain]) {
      expect(bit.bindings.material).toEqual({ leafTint: 'vec4<f32>', leafLook: 'vec4<f32>', leafSkinLie: 'vec4<f32>' })
      expect(bit.textures).toEqual(['leafSurface', 'leafSkin'])
    }
  })

  it('write the same thing for WebGL 2 and for WebGPU', () => {
    // The two differ only in how a shader language spells a type and a place.
    const plainly = (source: string): string => source
      .replace(/input\.vUV/g, 'vUV')
      .replace(/let (\w+): vec([234])<f32>/g, 'vec$2 $1').replace(/let (\w+): f32/g, 'float $1')
      .replace(/vec([234])<f32>/g, 'vec$1')
    for (const bit of [full, plain]) expect(plainly(bit.gpu.fragment.material)).toBe(bit.gl.fragment.material)
  })

  it('on the full road the map is the roughness, the shade of the room\'s light and the reflection face on', () => {
    const source = full.gl.fragment.material
    expect(source).toContain('albedo *= material.leafTint.rgb')
    expect(source).toMatch(/roughness = clamp\(journalLeafSurface\.g \+ material\.leafLook\.x/)
    expect(source).toContain('occlusion *= journalLeafSurface.r')
    expect(source).toContain('fresnelF0 *= journalLeafShine')
    // Edge on it gives back no more than face on, and never more than everything.
    // An oily leaf's edge gives the room back no more than a plain leaf's: with its edge following its shine
    // (clamped at 1), the oily stops wore the pale room as a milky streak and a dark leaf went grey.
    expect(source).toContain('f90 *= clamp(journalLeafShine, 0.0, 0.400)')
    expect(source).not.toContain('f90 *= clamp(journalLeafShine, 0.0, 1.0)')
    expect(LEAF_EDGE_MOST).toBeLessThanOrEqual(0.4)
    expect(source).not.toContain('specularStrength')
  })

  it('on the plain road it is the strength of the highlight, and it names nothing Phong does not have', () => {
    const source = plain.gl.fragment.material
    expect(source).toContain('albedo *= material.leafTint.rgb')
    expect(source).toContain('specularStrength *= journalLeafShine')
    for (const word of ['roughness', 'occlusion', 'fresnelF0', 'f90', 'metallic']) expect(source).not.toContain(word)
  })

  it('reads each picture once, and the grain where the leaf\'s own place says', () => {
    for (const bit of [full, plain]) {
      const source = bit.gl.fragment.material
      expect(source.match(/sampleLeafSurface\(/g)).toHaveLength(1)
      expect(source.match(/sampleLeafSkin\(/g)).toHaveLength(1)
      expect(source).toContain('sampleLeafSkin(vUV * material.leafSkinLie.xy + material.leafSkinLie.zw)')
      // The tile is about a middle grey: that grey changes nothing.
      expect(source).toContain('0.50196')
    }
  })
})

describe('a leaf worn from its maps', () => {
  const picture = (name: string): Texture => new Texture({ source: { options: { name } } })
  const worn = (more: Partial<LeafWorn> = {}): LeafWorn => ({
    colour: picture('colour') as unknown as LeafWorn['colour'],
    normal: picture('normal') as unknown as LeafWorn['normal'],
    surface: picture('surface') as unknown as LeafWorn['surface'],
    ...more,
  })
  const near = (more: Partial<NonNullable<LeafWorn['near']>> = {}): NonNullable<LeafWorn['near']> => ({
    tile: picture('skin') as unknown as LeafWorn['colour'], repeat: [3, 9.4], shift: [0.2, 0.7], grain: 0.17, glint: 0.22, ...more,
  })
  const made = (material: unknown): Made => material as Made

  it('takes the full road unless the tier is low or the plain one is asked: it needs nothing optional', () => {
    expect(leafPath()).toBe('full')
    expect(leafPath({ tier: 'mid' })).toBe('full')
    expect(leafPath({ tier: 'low' })).toBe('plain')
    expect(leafPath({ plain: true })).toBe('plain')
    // A library with no extension group at all still makes the full leaf.
    expect(makeLeafMaterial(lent([]), worn()).path).toBe('full')
  })

  it('in full is the lit material with its three maps, no metal, and the leaf\'s bit', () => {
    const wearing = worn()
    const leaf = makeLeafMaterial(lent(), wearing)
    expect(leaf.path).toBe('full')
    expect(leaf.bits).toBe(true)
    expect(leaf.material).toBeInstanceOf(Material3D)
    const { options, textures } = made(leaf.material)
    expect(options['baseColorTexture']).toBe(wearing.colour)
    expect(options['normalTexture']).toBe(wearing.normal)
    expect(options['metallic']).toBe(0)
    // Its roughness is the map's, added in the bit: the material's own adds none.
    expect(options['roughness']).toBe(0)
    expect(options['baseColor']).toBe(toNumber('#ffffff'))
    expect(options['extraBits']).toEqual([leafBit('full')])
    expect(textures['leafSurface']).toBe(wearing.surface)
    for (const group of ['sheen', 'clearcoat', 'specular']) expect(options[group]).toBeUndefined()
    expect(leaf.material.label).toBe('journal:leaf:worn:full')
  })

  it('plain is Phong with the same pictures and the plain road\'s bit', () => {
    const wearing = worn()
    for (const leaf of [makeLeafMaterial(lent(), wearing, { tier: 'low' }), makeLeafMaterial(lent(), wearing, { plain: true })]) {
      expect(leaf.path).toBe('plain')
      expect(leaf.material).toBeInstanceOf(PhongMaterial)
      const { options, textures } = made(leaf.material)
      expect(options['baseColorTexture']).toBe(wearing.colour)
      expect(options['normalTexture']).toBe(wearing.normal)
      expect(options['extraBits']).toEqual([leafBit('plain')])
      expect(options['specularColor']).toBe(toNumber('#ffffff'))
      expect(textures['leafSurface']).toBe(wearing.surface)
    }
  })

  it('wears its numbers: the tint, how much rougher, how much it shines', () => {
    const leaf = makeLeafMaterial(lent(), worn({ tint: [1.13, 1.24, 1.45], rougher: -0.1, shine: 1.2 }))
    const { data } = made(leaf.material)
    // A tint may brighten: it is a number in the shader, not the material's colour.
    expect(data['leafTint']).toEqual([1.13, 1.24, 1.45, 1])
    expect(data['leafLook']).toEqual([-0.1, 1.2, 0, 0])
    expect(made(leaf.material).options['baseColor']).toBe(toNumber('#ffffff'))
  })

  it('a leaf under no numbers is its pictures as they are', () => {
    const { data } = made(makeLeafMaterial(lent(), worn()).material)
    expect(data['leafTint']).toEqual([1, 1, 1, 1])
    expect(data['leafLook']).toEqual([0, 1, 0, 0])
    expect(data['leafSkinLie']).toEqual([1, 1, 0, 0])
  })

  it('wears the grain finer than a texel where it is given, and a middle grey where it is not', () => {
    const tile = near()
    const leaf = makeLeafMaterial(lent(), worn({ near: tile }))
    expect(made(leaf.material).textures['leafSkin']).toBe(tile.tile)
    expect(made(leaf.material).data['leafSkinLie']).toEqual([3, 9.4, 0.2, 0.7])
    expect(made(leaf.material).data['leafLook']).toEqual([0, 1, 0.17, 0.22])

    const none = made(makeLeafMaterial(lent(), worn()).material)
    const blank = (none.textures['leafSkin'] as Texture).options.source.options
    expect(blank['width']).toBe(1)
    expect([...(blank['resource'] as Uint8Array)]).toEqual([128, 128, 128, 255])
  })

  it('a leaf with no surface map is an even one: no shade, the plain roughness, the plain shine', () => {
    const none = made(makeLeafMaterial(lent(), worn({ surface: undefined })).material)
    const blank = (none.textures['leafSurface'] as Texture).options.source.options
    expect(blank['width']).toBe(1)
    expect([...(blank['resource'] as Uint8Array)]).toEqual([255, Math.round(LEAF_PLAIN.rough * 255), 128, 255])
    // One texel each for a library, made once.
    expect(made(makeLeafMaterial(lent(), worn({ surface: undefined })).material).textures['leafSurface']).not.toBe(undefined)
  })

  it('lies where it is told: the six numbers of how the leaf lies, or as the shape\'s UVs are', () => {
    const lie = made(makeLeafMaterial(lent(), worn({ uv: [-1, 0, 0, 0.64, 0.3, 0] })).material).uvTransform as Matrix
    expect([lie.a, lie.b, lie.c, lie.d, lie.tx, lie.ty]).toEqual([-1, 0, 0, 0.64, 0.3, 0])
    const still = made(makeLeafMaterial(lent(), worn()).material).uvTransform as Matrix
    expect([still.a, still.b, still.c, still.d, still.tx, still.ty]).toEqual([1, 0, 0, 1, 0, 0])
  })

  it('a ruler moves its numbers on the leaf already worn; what is left out stays', () => {
    const leaf = makeLeafMaterial(lent(), worn({ tint: [0.6, 0.6, 0.6], rougher: -0.1, near: near() }))
    const before = leaf.material
    leaf.tune({ rougher: 0.05 })
    expect(leaf.material).toBe(before)
    expect(made(leaf.material).data['leafTint']).toEqual([0.6, 0.6, 0.6, 1])
    expect(made(leaf.material).data['leafLook']).toEqual([0.05, 1, 0.17, 0.22])
    leaf.tune({ tint: [0.9, 0.8, 0.7], shine: 1.5, grain: 0.1 })
    expect(made(leaf.material).data['leafTint']).toEqual([0.9, 0.8, 0.7, 1])
    expect(made(leaf.material).data['leafLook']).toEqual([0.05, 1.5, 0.1, 0.22])
    // What is not a number is not followed; a tint is never less than nothing.
    leaf.tune({ rougher: Number.NaN, shine: Number.POSITIVE_INFINITY, tint: [-1, Number.NaN, 2] })
    expect(made(leaf.material).data['leafLook']).toEqual([0.05, 1.5, 0.1, 0.22])
    expect(made(leaf.material).data['leafTint']).toEqual([0, 1, 2, 1])
  })

  it('on the plain road an oilier leaf has a tighter highlight, a drier one a broader', () => {
    const leaf = makeLeafMaterial(lent(), worn(), { plain: true })
    expect(made(leaf.material).shininess).toBe(LEAF_PLAIN.shininess)
    leaf.tune({ rougher: -0.1 })
    const oily = made(leaf.material).shininess as number
    leaf.tune({ rougher: 0.1 })
    const dry = made(leaf.material).shininess as number
    expect(oily).toBeGreaterThan(LEAF_PLAIN.shininess)
    expect(dry).toBeLessThan(LEAF_PLAIN.shininess)
    // The full road has no such number: its roughness is in the shader.
    const full = makeLeafMaterial(lent(), worn({ rougher: -0.1 }))
    expect(made(full.material).shininess).toBeUndefined()
  })

  it('wears another leaf on the same material: its pictures, its numbers, where it lies', () => {
    const leaf = makeLeafMaterial(lent(), worn({ tint: [0.6, 0.6, 0.6], near: near() }))
    const before = leaf.material
    const next = worn({ rougher: 0.04, uv: [1, 0, 0, 0.5, 0.1, 0] })
    leaf.wear(next)
    expect(leaf.material).toBe(before)
    const now = made(leaf.material)
    expect(now.textures['baseColor']).toBe(next.colour)
    expect(now.textures['normal']).toBe(next.normal)
    expect(now.textures['leafSurface']).toBe(next.surface)
    expect((now.textures['leafSkin'] as Texture).options.source.options['width']).toBe(1)
    expect(now.data['leafTint']).toEqual([1, 1, 1, 1])
    expect(now.data['leafLook']).toEqual([0.04, 1, 0, 0])
    expect(now.data['leafSkinLie']).toEqual([1, 1, 0, 0])
    expect((now.uvTransform as Matrix).d).toBe(0.5)
    // A leaf with no normal map after one that had one: the library's own default stands in.
    leaf.wear(worn({ normal: undefined }))
    expect(made(leaf.material).textures['normal']).toBe(Texture.WHITE)
  })

  it('releases the material once, and none of the wearer\'s pictures', () => {
    const wearing = worn({ near: near() })
    const leaf = makeLeafMaterial(lent(), wearing)
    leaf.destroy()
    leaf.destroy()
    expect(made(leaf.material).destroyed).toBe(1)
    for (const each of [wearing.colour, wearing.normal, wearing.surface, wearing.near!.tile]) expect((each as unknown as Texture).destroyed).toBe(0)
    // Let go, it follows nothing.
    leaf.tune({ rougher: 0.3 })
    leaf.wear(worn())
    expect(made(leaf.material).data['leafLook']).toEqual([0, 1, 0.17, 0.22])
  })

  it('a library that takes none of its lines still makes a leaf: its colour and normal, under a tint that only darkens', () => {
    // One that refuses the bit outright, and one that makes the material but gives its lines no numbers.
    class Refuses extends Material3D { constructor(options: Record<string, unknown> = {}) { if (options['extraBits']) throw new Error('no extra bits here'); super(options) } }
    class Forgets extends Material3D { constructor(options: Record<string, unknown> = {}) { super(options); this.data = {} } }
    for (const Lib of [Refuses, Forgets]) {
      const lib = { ...lent(), p3d: { Material3D: Lib, PhongMaterial } as unknown as MaterialLent['p3d'] }
      const wearing = worn({ tint: [0.5, 2, 1], rougher: -0.1 })
      const leaf = makeLeafMaterial(lib, wearing)
      expect(leaf.bits).toBe(false)
      const { options } = made(leaf.material)
      expect(options['extraBits']).toBeUndefined()
      expect(options['baseColorTexture']).toBe(wearing.colour)
      expect(options['normalTexture']).toBe(wearing.normal)
      expect(options['roughness']).toBe(LEAF_PLAIN.rough)
      // Half as much red in linear light; green cannot brighten, so it stays whole.
      const shown = made(leaf.material).baseColor as number
      expect((shown >> 16) & 255).toBe(Math.round(0.5 ** (1 / 2.2) * 255))
      expect((shown >> 8) & 255).toBe(255)
      expect(shown & 255).toBe(255)
    }
  })

  it('the grain\'s tile is a texture that repeats, with smaller copies', () => {
    const bytes = new Uint8Array(8 * 8 * 4)
    const tile = leafSkinTexture(lent(), bytes, 8, EVERYTHING) as unknown as Texture
    expect(tile.options.source.options).toMatchObject({ resource: bytes, width: 8, height: 8, addressMode: 'repeat', autoGenerateMipmaps: true, maxAnisotropy: 8 })
    expect((leafSkinTexture(lent(), bytes, 8, NO_MATERIAL_FEATURES) as unknown as Texture).options.source.options['maxAnisotropy']).toBe(1)
  })

  it('weighs a picture of any shape, with a third more for its smaller copies', () => {
    expect(pictureBytes(256, 256)).toBe(mapBytes(256))
    expect(pictureBytes(1024, 3188)).toBe(Math.round(1024 * 3188 * 4 * (4 / 3)))
  })
})
