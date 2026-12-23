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
  MATERIAL_MAP_SIZE, MATERIAL_PRESETS, NO_MATERIAL_FEATURES, SEE_THROUGH, makeMaterial, mapBytes, materialPath, materialSupport,
  materialTint, paintMaterialMaps, reliefToNormalMap, seeThroughBit, type MaterialFeature, type MaterialLent, type MaterialSupport,
} from './materials.js'

// ── a stand-in library ────────────────────────────────────────────────

class Made {
  destroyed = 0
  label = ''
  constructor(readonly options: Record<string, unknown> = {}) {
    for (const group of ['sheen', 'clearcoat', 'specular']) {
      if (options[group] !== undefined) (this as unknown as Record<string, unknown>)[group] = options[group]
    }
  }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class Texture { destroyed = 0; constructor(readonly options: { source: { options: Record<string, unknown> } }) {} destroy(): void { this.destroyed++ } }
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix { a = 1; d = 1; scale(x: number, y: number): this { this.a *= x; this.d *= y; return this } }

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
