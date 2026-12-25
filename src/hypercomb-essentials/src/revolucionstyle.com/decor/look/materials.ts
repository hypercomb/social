// revolucionstyle.com/decor/look/materials.ts
//
// WHAT THINGS ARE MADE OF: the eight material presets (plan 7.2, art
// direction section 4). Leaf, paper, wood, brass, glass, ceramic, ink and
// leather. An artifact asks for a preset by name and gets one material, with
// its pictures, that reads as that stuff under any setting's light.
//
// A MATERIAL HAS NO COLOUR OF ITS OWN. Every picture here is mixed from the
// preset's tints in the look (`MATERIAL_TINT`): veins, grain, fibre, wear and
// tarnish are a tint moved toward the shadow (`deepen`) or toward the plate
// (`soften`), never a colour written here. The look's spec scans this folder
// and fails on a colour literal. A data map (relief, a metal map) is numbers,
// not colour.
//
// The tints are mixed with the BASE look's shadow and plate, never a room's:
// paint is the object's own. The evening lounge does not repaint the brass;
// its lamps make it darker.
//
// ONLY WHAT THE RENDERER HAS. The installed @pixi/3d (0.1.0) was read for
// what it does, and two things decide a preset's road:
//
//   - The float colour buffer. On WebGL 2 the library renders the split-sum
//     table every reflection of the room is weighed by (`generateBrdfLut`,
//     `rg16float`) only with EXT_color_buffer_float. Without it that table
//     is empty: a metal loses all of its ambient light, glass and a glaze
//     lose their reflection, a clear coat darkens what is under it. Image
//     lighting from a cube map needs it too (`generateIblSpecialCubemap`).
//   - The extension groups a material can carry (sheen, clearcoat,
//     specular). They are fixed when a material is made; whether this build
//     of the library has them is asked once, by making one.
//
// Sheen is worked out in the shader with no table, so it stands on every
// device: it is the leaf's soft sheen, the leather's dull one, and the rim of
// the glass.
//
// Each preset states what its FULL recipe needs. Where any of it is missing,
// or the tier is `low`, or the plain one is asked for, it is made PLAIN:
// Blinn-Phong with the same pictures, which needs nothing optional and still
// reads as the material (a moving highlight on the brass, no gloss on the
// paper, one broad soft one on the glaze, a sharp wet one on the ink).
//
// GLASS. Transmission is not used: glass that refracts samples a copy of the
// opaque picture, and the stage's canvas is clear where the page shows
// through, so the copy holds nothing of what is behind. The glass is blended
// instead, and what reads as glass on a light desk is its EDGE: nearly clear
// face on, so what is behind shows plainly, and turning toward a deeper
// shade of its rim tint, and nearly opaque, where the eye looks along its
// surface (`SEE_THROUGH`). The library weighs nothing by the angle a surface
// is seen at, so the edge is a few lines of shader added to the material by
// the library's own `extraBits` (`seeThroughBit`): the same on both roads,
// needing nothing optional. The same lines let a glint, which is far brighter
// than any lit body, show at full strength, as a reflection on glass does;
// blended at the body's faintness it would be lost on a light ground.
//
// The pictures are made as numbers, a texel at a time, and tile both ways,
// so a spec can hold every one of them without a canvas and they wrap a
// turned shape without a seam.
//
// THE LEAF THAT HAS MAPS is not one of the eight: a wrapper whose leaf the
// package ships as pictures (kit/parts/leaf) wears them (`makeLeafMaterial`,
// at the foot of this file), and the `leaf` preset stays what a leaf with no
// maps is painted with.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import { seeded } from '../kit/lathe.js'
import { whole, type Spread } from '../kit/spread.js'
import {
  LOOK, MAP_DATA, MATERIALS, MATERIAL_TINT, deepen, mapData, soften, toNumber,
  type Hex, type MaterialName, type Tier,
} from './journal-look.js'

type Pixi3D = typeof import('@pixi/3d')
type PixiLib = typeof import('pixi.js')

/** As much of what an artifact is lent as a material needs. An artifact
 *  hands over its whole context. */
export interface MaterialLent {
  readonly pixi: PixiLib
  readonly p3d: Pixi3D
  /** The renderer the stage draws with, where it lends it. What the device
   *  can do is then read off it, and no context of its own is asked. */
  readonly renderer?: MaterialRenderer
}

// ── what the renderer has ─────────────────────────────────────────────

/** Something a full recipe may need that not every device or build has. */
export type MaterialFeature = 'floatColourBuffer' | 'sheen' | 'clearcoat' | 'specular'

/** What this device and this build of the library can do for a material. */
export interface MaterialSupport {
  /** The room's reflections are weighed (WebGL 2 with EXT_color_buffer_float,
   *  or WebGPU). Without it a metal loses its ambient light. */
  readonly floatColourBuffer: boolean
  /** A material can carry a sheen lobe (analytic: no table, no float). */
  readonly sheen: boolean
  /** A material can carry a clear coat. Its reflection needs the float buffer. */
  readonly clearcoat: boolean
  /** A material's specular strength can be set (`KHR_materials_specular`). */
  readonly specular: boolean
  /** The longest side a texture may have. */
  readonly maxTextureSize: number
  /** How sharp a texture may stay seen edge on: 1 is not at all. */
  readonly anisotropy: number
}

/** A device with nothing optional: what the plain road is made for. */
export const NO_MATERIAL_FEATURES: MaterialSupport = Object.freeze({
  floatColourBuffer: false, sheen: false, clearcoat: false, specular: false, maxTextureSize: 2048, anisotropy: 1,
})

/** A WebGL context, as far as it is asked here. */
interface GlLike {
  getExtension(name: string): unknown
  getParameter(name: number): unknown
  readonly MAX_TEXTURE_SIZE: number
}

/** A Pixi renderer, as far as it is asked here. */
export interface MaterialRenderer {
  readonly name?: string
  readonly gl?: GlLike
  readonly context?: { readonly extensions?: { readonly colorBufferFloat?: unknown } }
  /** Its pictures: where it can, one is handed to the GPU when asked (`putUp`). */
  readonly texture?: { initSource?(source: unknown): void }
}

const FLOAT_COLOUR_BUFFER = 'EXT_color_buffer_float'
const ANISOTROPIC = 'EXT_texture_filter_anisotropic'
const ANISOTROPY_MAX = 34047 // MAX_TEXTURE_MAX_ANISOTROPY_EXT

/** What the device can do, read off a WebGL 2 context. */
function deviceOf(gl: GlLike, floatKnown?: boolean): Pick<MaterialSupport, 'floatColourBuffer' | 'maxTextureSize' | 'anisotropy'> {
  let floatColourBuffer = floatKnown ?? false
  let maxTextureSize = 2048
  let anisotropy = 1
  try { if (floatKnown === undefined) floatColourBuffer = !!gl.getExtension(FLOAT_COLOUR_BUFFER) } catch { floatColourBuffer = false }
  try { maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || maxTextureSize } catch { /* the default stands */ }
  try { if (gl.getExtension(ANISOTROPIC)) anisotropy = Number(gl.getParameter(ANISOTROPY_MAX)) || 1 } catch { /* none */ }
  return { floatColourBuffer, maxTextureSize, anisotropy: Math.max(1, Math.min(16, anisotropy)) }
}

const anisotropyKnown = new WeakSet<object>()

/**
 * Have a context answer how much anisotropy it has from memory. The library
 * asks the device that for EVERY new picture it puts up with any (its
 * `applyStyleParams`), and the asking is a round trip to the GPU's process:
 * 8 ms each on a slow phone, four of them in the frame a new leaf is first
 * drawn. It is one number for as long as the context lives, so it is asked
 * once and remembered. Every other question goes to the device as before.
 */
export function rememberAnisotropy(gl: GlLike): void {
  if (anisotropyKnown.has(gl)) return
  anisotropyKnown.add(gl)
  try {
    if (!gl.getExtension(ANISOTROPIC)) return
    const most = gl.getParameter(ANISOTROPY_MAX)
    const ask = gl.getParameter
    ;(gl as { getParameter(name: number): unknown }).getParameter = function (this: unknown, name: number): unknown {
      return name === ANISOTROPY_MAX ? most : ask.call(this, name)
    }
  } catch { /* asked each time, as before */ }
}

/**
 * Hand a picture to the GPU now, in this frame, and not in the frame that
 * first draws it. Something that makes several pictures over several frames
 * (a leaf's three cards) puts each up as it is made, so no one frame carries
 * all of them. Where the renderer cannot be asked, nothing is done: the
 * picture is put up when it is first drawn, as before.
 */
export function putUp(lent: Pick<MaterialLent, 'renderer'>, made: Texture | null | undefined): void {
  const source = (made as { source?: unknown } | null | undefined)?.source
  if (!source) return
  try { lent.renderer?.texture?.initSource?.(source) } catch { /* put up when it is first drawn */ }
}

let probed: Pick<MaterialSupport, 'floatColourBuffer' | 'maxTextureSize' | 'anisotropy'> | null = null

/** The device, asked of a small context of its own, once a page. A device
 *  with no WebGL 2 has nothing optional. */
function probeDevice(): Pick<MaterialSupport, 'floatColourBuffer' | 'maxTextureSize' | 'anisotropy'> {
  if (probed) return probed
  let gl: WebGL2RenderingContext | null = null
  try { gl = document.createElement('canvas').getContext('webgl2') } catch { gl = null }
  probed = gl ? deviceOf(gl) : { floatColourBuffer: false, maxTextureSize: 2048, anisotropy: 1 }
  try { gl?.getExtension('WEBGL_lose_context')?.loseContext() } catch { /* not supported */ }
  return probed
}

const groupsAsked = new WeakMap<object, Pick<MaterialSupport, 'sheen' | 'clearcoat' | 'specular'>>()

/** Which extension groups this build of the library makes, asked once by
 *  making a material with each and looking for it. */
function groupsOf(p3d: Pixi3D): Pick<MaterialSupport, 'sheen' | 'clearcoat' | 'specular'> {
  const known = groupsAsked.get(p3d)
  if (known) return known
  const has = (group: 'sheen' | 'clearcoat' | 'specular'): boolean => {
    try {
      const made = new p3d.Material3D({ [group]: {} })
      const there = (made as unknown as Record<string, unknown>)[group] !== undefined
      made.destroy()
      return there
    } catch { return false }
  }
  const groups = Object.freeze({ sheen: has('sheen'), clearcoat: has('clearcoat'), specular: has('specular') })
  groupsAsked.set(p3d, groups)
  return groups
}

/**
 * What this device and this library can do for a material, asked at run
 * time. Hand it the renderer the stage draws with (or lend it with the
 * context); with neither, a small context of its own is asked, once a page,
 * and let go at once. A WebGPU renderer draws into float textures always.
 */
export function materialSupport(lent: Pick<MaterialLent, 'p3d' | 'renderer'>, given?: MaterialRenderer | GlLike | null): MaterialSupport {
  let device: Pick<MaterialSupport, 'floatColourBuffer' | 'maxTextureSize' | 'anisotropy'>
  const from = given ?? lent.renderer ?? null
  const renderer = from && !('getParameter' in from) ? (from as MaterialRenderer) : null
  const gl = from && 'getParameter' in from ? (from as GlLike) : renderer?.gl ?? null
  if (renderer?.name === 'webgpu') device = { floatColourBuffer: true, maxTextureSize: 8192, anisotropy: 16 }
  else if (gl) {
    // The context things are drawn with: from now on it answers its anisotropy from memory.
    if (renderer) rememberAnisotropy(gl)
    device = deviceOf(gl, renderer?.context?.extensions ? !!renderer.context.extensions.colorBufferFloat : undefined)
  } else device = probeDevice()
  return Object.freeze({ ...device, ...groupsOf(lent.p3d) })
}

// ── the presets ───────────────────────────────────────────────────────

/** Which road a preset was made by. */
export type MaterialPath = 'full' | 'plain'

/** One preset: what it is painted from, what its full recipe needs, and how
 *  its picture lies on a shape. */
export interface MaterialPreset {
  readonly name: MaterialName
  /** The tint it is made in when no other is asked for (a key of its
   *  `MATERIAL_TINT` entry). */
  readonly tint: string
  /** What the full recipe needs. Missing any of it, the plain one is made. */
  readonly needs: readonly MaterialFeature[]
  /** How many times its picture repeats across a shape's UVs: around, then
   *  along. Set for a sphere, which is twice as far around as pole to pole. */
  readonly repeat: readonly [number, number]
  /** How steep its relief stands in its normal map. 0: no relief, no map. */
  readonly relief: number
  /** Whether it is painted at all. Glass and ink are one colour each. */
  readonly painted: boolean
  /** How much of the light it stops, from 0 to 1: how strong the shadow
   *  under a thing made of it is (light.ts `ContactShadowOptions.shade`). */
  readonly shade: number
  /** What it must read as, in words, for the judges (art direction 4). */
  readonly readsAs: string
}

export const MATERIAL_PRESETS: Readonly<Record<MaterialName, MaterialPreset>> = Object.freeze({
  leaf: { name: 'leaf', tint: 'habano', needs: ['sheen'], repeat: [4, 2], relief: 3, painted: true, shade: 1, readsAs: 'tobacco leaf: veining, and a soft sheen along the roll' },
  paper: { name: 'paper', tint: 'sheet', needs: ['specular'], repeat: [4, 2], relief: 1.2, painted: true, shade: 1, readsAs: 'paper: fibre, no gloss' },
  wood: { name: 'wood', tint: 'honey', needs: ['floatColourBuffer', 'clearcoat'], repeat: [2, 1], relief: 1.6, painted: true, shade: 1, readsAs: 'wood: grain along one direction' },
  brass: { name: 'brass', tint: 'base', needs: ['floatColourBuffer'], repeat: [2, 1], relief: 0.7, painted: true, shade: 1, readsAs: 'metal: a highlight that moves with the view' },
  glass: { name: 'glass', tint: 'tint', needs: ['floatColourBuffer'], repeat: [1, 1], relief: 0, painted: false, shade: 0.06, readsAs: 'glass: a rim, and a hint of what is behind it' },
  ceramic: { name: 'ceramic', tint: 'glaze', needs: ['floatColourBuffer'], repeat: [4, 2], relief: 0.15, painted: true, shade: 1, readsAs: 'glazed and heavy: one broad soft highlight' },
  ink: { name: 'ink', tint: 'sepia', needs: ['floatColourBuffer'], repeat: [1, 1], relief: 0, painted: false, shade: 1, readsAs: 'what a pen is filled with: dark and wet' },
  leather: { name: 'leather', tint: 'tan', needs: ['sheen'], repeat: [4, 2], relief: 2, painted: true, shade: 1, readsAs: 'leather: a fine grain, a dull sheen' },
} satisfies Record<MaterialName, MaterialPreset>)

/** How large a preset's pictures are made, by the stage's tier. Each repeats
 *  across its shape, so a small tile still holds its detail up close. */
export const MATERIAL_MAP_SIZE: Readonly<Record<Tier, number>> = Object.freeze({ high: 256, mid: 128, low: 64 })

export interface MaterialMakeOptions {
  /** Which of the preset's tints (a key of its `MATERIAL_TINT` entry). A
   *  word the preset does not have makes its default. */
  readonly tint?: string
  /** What the renderer can do. Left out, it is asked (`materialSupport`). */
  readonly support?: MaterialSupport
  /** The stage's tier. Left out, `high`. `low` is always the plain road. */
  readonly tier?: Tier
  /** Make the plain road whatever the device can do. */
  readonly plain?: boolean
  /** How many times the picture repeats; left out, the preset's own. */
  readonly repeat?: readonly [number, number]
  /** Which of its kind: the same seed paints the same picture. */
  readonly seed?: number
}

/** One material, made. Its pictures are its own: `destroy` releases both,
 *  so an artifact keeps it as it keeps a shape (kit/dispose.ts `Owned.thing`). */
export interface MadeMaterial {
  readonly name: MaterialName
  readonly tint: string
  readonly path: MaterialPath
  readonly material: P.BaseMaterial3D
  /** What it took from the device, of what its full recipe asks. */
  readonly uses: readonly MaterialFeature[]
  readonly textures: readonly Texture[]
  /** Its pictures' memory, with a third more for their smaller copies. */
  readonly textureBytes: number
  /** Release the material and every picture it made. A second call does nothing. */
  destroy(): void
}

const isTier = (tier: unknown): tier is Tier => tier === 'low' || tier === 'mid' || tier === 'high'

/** The tint a preset is made in: the one asked for where the preset has it,
 *  its own otherwise. */
export function materialTint(name: MaterialName, tint?: string): string {
  const tints: Record<string, string> = MATERIAL_TINT[name]
  return tint !== undefined && Object.hasOwn(tints, tint) ? tint : MATERIAL_PRESETS[name].tint
}

/** The road a preset is made by on this device. */
export function materialPath(name: MaterialName, support: MaterialSupport, options: Pick<MaterialMakeOptions, 'tier' | 'plain'> = {}): MaterialPath {
  if (options.plain || options.tier === 'low') return 'plain'
  return MATERIAL_PRESETS[name].needs.every(feature => !!support[feature]) ? 'full' : 'plain'
}

// ── pictures, as numbers ──────────────────────────────────────────────

/** A preset's pictures before they are textures: RGBA colour (sRGB, as the
 *  look writes it), relief from 0 to 1, and where it varies, roughness. */
export interface MaterialMaps {
  readonly size: number
  readonly albedo: Uint8Array
  readonly relief: Float32Array
  readonly rough?: Float32Array
}

type Rgb = readonly [number, number, number]
const rgbOf = (hex: string): Rgb => {
  const n = toNumber(hex)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t)
const smooth = (from: number, to: number, t: number): number => {
  const k = clamp01((t - from) / (to - from))
  return k * k * (3 - 2 * k)
}

/**
 * Smooth noise on a tile that wraps both ways: a `cellsX` by `cellsY`
 * lattice of random levels, eased between. Levels from 0 to 1. A lattice
 * long one way and short the other draws streaks: grain, brushing, fibre.
 */
function wrapNoise(size: number, cellsX: number, cellsY: number, random: () => number): Float32Array {
  const lattice = new Float32Array(cellsX * cellsY)
  for (let i = 0; i < lattice.length; i++) lattice[i] = random()
  const ix0 = new Int32Array(size), ix1 = new Int32Array(size), tx = new Float32Array(size)
  const iy0 = new Int32Array(size), iy1 = new Int32Array(size), ty = new Float32Array(size)
  for (let i = 0; i < size; i++) {
    const fx = (i / size) * cellsX, fy = (i / size) * cellsY
    const cx = Math.floor(fx), cy = Math.floor(fy)
    ix0[i] = cx % cellsX; ix1[i] = (cx + 1) % cellsX
    iy0[i] = (cy % cellsY) * cellsX; iy1[i] = ((cy + 1) % cellsY) * cellsX
    const sx = fx - cx, sy = fy - cy
    tx[i] = sx * sx * (3 - 2 * sx)
    ty[i] = sy * sy * (3 - 2 * sy)
  }
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    const r0 = iy0[y], r1 = iy1[y], v = ty[y]
    for (let x = 0; x < size; x++) {
      const a = lattice[r0 + ix0[x]], b = lattice[r0 + ix1[x]]
      const c = lattice[r1 + ix0[x]], d = lattice[r1 + ix1[x]]
      const u = tx[x]
      const top = a + (b - a) * u, bottom = c + (d - c) * u
      out[y * size + x] = top + (bottom - top) * v
    }
  }
  return out
}

/** Noise at several scales, each finer one half as strong: a cloud, a
 *  mottle, the lie of a sheet. Levels from 0 to 1. */
const wrapCloud = (size: number, cells: number, octaves: number, random: () => number, stretch?: readonly [number, number]): Float32Array =>
  whole(spreadCloud(size, cells, octaves, random, stretch))

function* spreadCloud(size: number, cells: number, octaves: number, random: () => number, stretch: readonly [number, number] = [1, 1]): Spread<Float32Array> {
  const out = new Float32Array(size * size)
  let weight = 1, total = 0
  for (let octave = 0; octave < octaves; octave++) {
    const scale = 2 ** octave
    const layer = wrapNoise(size, Math.max(1, Math.round(cells * scale * stretch[0])), Math.max(1, Math.round(cells * scale * stretch[1])), random)
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * weight
    total += weight
    weight /= 2
    yield
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}

/**
 * Cells on a tile that wraps both ways: one point thrown into each of
 * `cells` by `cells` squares, and for every texel how far the nearest
 * (`near`) and the next nearest (`next`) are, in cell widths. Leather's
 * pebbles are the cells; the creases are where `next - near` is small.
 */
function wrapCells(size: number, cells: number, random: () => number): { near: Float32Array; next: Float32Array } {
  const px = new Float32Array(cells * cells), py = new Float32Array(cells * cells)
  for (let i = 0; i < px.length; i++) { px[i] = random(); py[i] = random() }
  const near = new Float32Array(size * size), next = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells, cy = Math.floor(fy)
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, cx = Math.floor(fx)
      let first = 9, second = 9
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const gx = cx + i, gy = cy + j
          const at = ((gy + cells) % cells) * cells + ((gx + cells) % cells)
          const d = Math.hypot(gx + px[at] - fx, gy + py[at] - fy)
          if (d < first) { second = first; first = d } else if (d < second) second = d
        }
      }
      near[y * size + x] = first
      next[y * size + x] = second
    }
  }
  return { near, next }
}

/** How close a texel is to a line of the family `around * u + along * v`
 *  (whole numbers, so the family closes on the tile), `wobble` pushing it
 *  about: 1 on the line, 0 beyond `width`. */
const onLine = (u: number, v: number, around: number, along: number, wobble: number, width: number): number => {
  const s = around * u + along * v + wobble
  const p = s - Math.floor(s)
  return 1 - smooth(0, width, Math.min(p, 1 - p))
}

/** A painter writes one tile's colour, relief and roughness. */
type Painter = (size: number, tint: string, random: () => number) => MaterialMaps

/** A channel as a byte: rounded, and held to 0..255 (a byte array would
 *  wrap it round instead). */
const byte = (channel: number): number => (channel <= 0 ? 0 : channel >= 255 ? 255 : Math.round(channel))

/** Write a colour into `albedo` at texel `i`, opaque. */
const put = (albedo: Uint8Array, i: number, r: number, g: number, b: number): void => {
  const at = i * 4
  albedo[at] = byte(r); albedo[at + 1] = byte(g); albedo[at + 2] = byte(b); albedo[at + 3] = 255
}

/** `a` moved `t` of the way to `b`, a channel at a time. */
const lerp = (a: Rgb, b: Rgb, t: number, out: number[]): number[] => {
  out[0] = a[0] + (b[0] - a[0]) * t
  out[1] = a[1] + (b[1] - a[1]) * t
  out[2] = a[2] + (b[2] - a[2]) * t
  return out
}

const tintsOf = (name: MaterialName): Record<string, string> => MATERIAL_TINT[name]

/** The leaf, some rows at a time. */
function* spreadLeaf(size: number, tint: string, random: () => number): Spread<MaterialMaps> {
  const base = tintsOf('leaf')[tint]
  const dark = rgbOf(deepen(base, 0.3, LOOK)), light = rgbOf(soften(base, 0.1, LOOK)), vein = rgbOf(soften(base, 0.26, LOOK))
  const patches = yield* spreadCloud(size, 3, 4, random)
  const fibre = wrapNoise(size, 5, 64, random)
  yield
  const net = yield* spreadCloud(size, 9, 2, random)
  const warp = yield* spreadCloud(size, 2, 3, random)
  const albedo = new Uint8Array(size * size * 4), relief = new Float32Array(size * size)
  const c: number[] = [0, 0, 0]
  for (let y = 0; y < size; y++) {
    if (!(y % 8)) yield
    for (let x = 0; x < size; x++) {
      const i = y * size + x, u = x / size, v = y / size
      const wobble = 0.14 * (warp[i] - 0.5)
      const main = onLine(u, v, 2, 1, wobble, 0.018)
      const fine = onLine(u, v, 5, 3, wobble * 2, 0.008)
      const walls = 1 - smooth(0, 0.06, Math.abs(net[i] - 0.5))
      lerp(dark, light, smooth(0.2, 0.8, patches[i]), c)
      const grain = (fibre[i] - 0.5) * 0.22
      const towardVein = clamp01(main * 0.6 + fine * 0.3 + walls * 0.14)
      put(albedo, i,
        (c[0] + (vein[0] - c[0]) * towardVein) * (1 + grain),
        (c[1] + (vein[1] - c[1]) * towardVein) * (1 + grain),
        (c[2] + (vein[2] - c[2]) * towardVein) * (1 + grain))
      relief[i] = clamp01(0.42 + main * 0.4 + fine * 0.16 + walls * 0.1 + grain * 0.5 + (patches[i] - 0.5) * 0.12)
    }
  }
  return { size, albedo, relief }
}

const PAINTERS: Readonly<Partial<Record<MaterialName, Painter>>> = {
  // A cured leaf: patches darker where the oil sits and lighter where it
  // dried, fibre leaning one way, a net of fine cells between the veins, and
  // the veins themselves raised and paler. Taken all together it is the
  // wrapper's own shade: the dark patches weigh as much as the light ones
  // and the veins, so a habano reads as a habano and not as the next lighter.
  leaf: (size, tint, random) => whole(spreadLeaf(size, tint, random)),

  // A sheet: its fibre unevenly laid, a few long strands, and the tooth of
  // its surface. Mixed only toward the fibre tint, so nothing on it is
  // darker than the sheet's floor (journal-look `SHEET_FLOOR`).
  paper(size, tint, random) {
    const tints = tintsOf('paper')
    const sheet = rgbOf(tints[tint] ?? tints['sheet']), fibre = rgbOf(tints['fibre'])
    const cloud = wrapCloud(size, 4, 4, random)
    const across = wrapNoise(size, 3, 36, random), down = wrapNoise(size, 36, 3, random)
    const tooth = wrapCloud(size, 32, 2, random)
    const albedo = new Uint8Array(size * size * 4), relief = new Float32Array(size * size)
    const c: number[] = [0, 0, 0]
    for (let i = 0; i < size * size; i++) {
      const strands = Math.max(1 - smooth(0, 0.018, Math.abs(across[i] - 0.5)), 1 - smooth(0, 0.018, Math.abs(down[i] - 0.5)))
      const toward = clamp01(0.08 * cloud[i] + 0.3 * strands + 0.1 * tooth[i])
      lerp(sheet, fibre, toward, c)
      put(albedo, i, c[0], c[1], c[2])
      relief[i] = clamp01(0.5 * tooth[i] + 0.3 * strands + 0.2 * cloud[i])
    }
    return { size, albedo, relief }
  },

  // Wood cut along the grain: the year's rings as bands running one way,
  // bent by the figure, with pores drawn out along them.
  wood(size, tint, random) {
    const base = tintsOf('wood')[tint]
    const ring = rgbOf(deepen(base, 0.3, LOOK)), early = rgbOf(soften(base, 0.1, LOOK)), pore = rgbOf(deepen(base, 0.42, LOOK))
    const figure = wrapCloud(size, 2, 3, random, [1, 3])
    const pores = wrapNoise(size, 3, 120, random)
    const albedo = new Uint8Array(size * size * 4), relief = new Float32Array(size * size)
    const c: number[] = [0, 0, 0]
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x
        const s = (y / size) * 6 + 1.4 * figure[i]
        const p = s - Math.floor(s)
        const late = smooth(0.55, 0.95, p) * (1 - smooth(0.95, 1, p))
        lerp(early, ring, late * 0.85, c)
        const poreLine = smooth(0.82, 0.9, pores[i]) * 0.55
        put(albedo, i, c[0] + (pore[0] - c[0]) * poreLine, c[1] + (pore[1] - c[1]) * poreLine, c[2] + (pore[2] - c[2]) * poreLine)
        relief[i] = clamp01(0.6 - late * 0.25 - poreLine * 0.4)
      }
    }
    return { size, albedo, relief }
  },

  // Brass: drawn bright and brushed one way, tarnished toward its shade in
  // patches, and rougher where it is tarnished.
  brass(size, tint, random) {
    const tints = tintsOf('brass')
    const base = rgbOf(tints[tint] ?? tints['base']), bright = rgbOf(tints['bright']), shade = rgbOf(tints['shade'])
    const brush = wrapNoise(size, 2, 160, random)
    const tarnish = wrapCloud(size, 3, 3, random)
    const albedo = new Uint8Array(size * size * 4), relief = new Float32Array(size * size), rough = new Float32Array(size * size)
    const c: number[] = [0, 0, 0]
    for (let i = 0; i < size * size; i++) {
      const worn = smooth(0.58, 0.86, tarnish[i])
      lerp(base, bright, clamp01(0.4 + (brush[i] - 0.5) * 0.5), c)
      put(albedo, i, c[0] + (shade[0] - c[0]) * worn * 0.55, c[1] + (shade[1] - c[1]) * worn * 0.55, c[2] + (shade[2] - c[2]) * worn * 0.55)
      rough[i] = clamp01(0.24 + worn * 0.24 + (brush[i] - 0.5) * 0.08)
      relief[i] = brush[i]
    }
    return { size, albedo, relief, rough }
  },

  // A glaze: a little mottled where it ran, a few faint flecks where the
  // clay shows, with the faint unevenness of a fired surface. The flecks
  // stay faint: strong ones read as dust, not glaze.
  ceramic(size, tint, random) {
    const tints = tintsOf('ceramic')
    const glaze = rgbOf(tints[tint] ?? tints['glaze']), shade = rgbOf(tints['shade'])
    const mottle = wrapCloud(size, 4, 3, random)
    const flecks = wrapNoise(size, 48, 48, random)
    const peel = wrapCloud(size, 24, 2, random)
    const albedo = new Uint8Array(size * size * 4), relief = new Float32Array(size * size)
    const c: number[] = [0, 0, 0]
    for (let i = 0; i < size * size; i++) {
      lerp(glaze, shade, clamp01(0.12 * mottle[i] + 0.35 * smooth(0.85, 0.9, flecks[i])), c)
      put(albedo, i, c[0], c[1], c[2])
      relief[i] = peel[i]
    }
    return { size, albedo, relief }
  },

  // Leather: a fine grain of pebbles, uneven in size (two nets of cells of
  // different sizes laid over each other, the larger one's creases fainter),
  // shallow creases between, and the mottle of a hide. Fine and shallow, or
  // it reads as fruit rind.
  leather(size, tint, random) {
    const base = tintsOf('leather')[tint]
    const crease = rgbOf(deepen(base, 0.22, LOOK)), bloom = rgbOf(soften(base, 0.1, LOOK)), hide = rgbOf(base)
    // As fine as the tile allows: never less than four texels to a cell.
    const cells = Math.max(4, Math.min(56, size >> 2))
    const fine = wrapCells(size, cells, random)
    const broad = wrapCells(size, Math.max(3, Math.round(cells * 0.6)), random)
    const mottle = wrapCloud(size, 3, 3, random)
    const albedo = new Uint8Array(size * size * 4), relief = new Float32Array(size * size)
    const c: number[] = [0, 0, 0]
    for (let i = 0; i < size * size; i++) {
      const valley = Math.max(1 - smooth(0, 0.16, fine.next[i] - fine.near[i]), 0.6 * (1 - smooth(0, 0.1, broad.next[i] - broad.near[i])))
      lerp(hide, bloom, smooth(0.4, 0.9, mottle[i]) * 0.6, c)
      const k = valley * 0.35
      put(albedo, i, c[0] + (crease[0] - c[0]) * k, c[1] + (crease[1] - c[1]) * k, c[2] + (crease[2] - c[2]) * k)
      relief[i] = clamp01(0.75 - fine.near[i] * 0.3 - valley * 0.35)
    }
    return { size, albedo, relief }
  },
}

/**
 * A preset's pictures as numbers, before any texture is made: what
 * `makeMaterial` uploads. Glass and ink are not painted and answer null.
 */
export function paintMaterialMaps(name: MaterialName, options: { readonly tint?: string; readonly size?: number; readonly seed?: number } = {}): MaterialMaps | null {
  return PAINTERS[name]?.(mapSize(options.size), materialTint(name, options.tint), seeded(options.seed ?? 1959)) ?? null
}

const mapSize = (size: number = MATERIAL_MAP_SIZE.high): number => Math.max(4, 2 ** Math.round(Math.log2(Math.max(4, size))))

/** The leaf's pictures as `paintMaterialMaps` has them, some rows at a time (kit/spread.ts). */
export const spreadLeafMaps = (tint: string, size: number): Spread<MaterialMaps> => spreadLeaf(mapSize(size), materialTint('leaf', tint), seeded(1959))

/**
 * A relief as a normal map, tiling as the relief does: the slope each way,
 * `strength` steep, pointing out of the surface. Green is up, as glTF
 * reads it. These are numbers, not colour.
 */
export const reliefToNormalMap = (relief: Float32Array, size: number, strength: number): Uint8Array => whole(spreadNormalMap(relief, size, strength))

/** The same, some rows at a time (kit/spread.ts). */
export function* spreadNormalMap(relief: Float32Array, size: number, strength: number): Spread<Uint8Array> {
  const out = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    if (!(y % 16)) yield
    const up = ((y + size - 1) % size) * size, down = ((y + 1) % size) * size
    for (let x = 0; x < size; x++) {
      const left = (x + size - 1) % size, right = (x + 1) % size
      const dx = (relief[y * size + right] - relief[y * size + left]) * strength
      const dy = (relief[down + x] - relief[up + x]) * strength
      const length = Math.sqrt(dx * dx + dy * dy + 1)
      const at = (y * size + x) * 4
      out[at] = Math.round((-dx / length * 0.5 + 0.5) * 255)
      out[at + 1] = Math.round((-dy / length * 0.5 + 0.5) * 255)
      out[at + 2] = Math.round((1 / length * 0.5 + 0.5) * 255)
      out[at + 3] = 255
    }
  }
  return out
}

/** A roughness map as glTF packs it: roughness in green, metal in blue. */
function metalMap(rough: Float32Array, metal: number): Uint8Array {
  const out = new Uint8Array(rough.length * 4)
  const blue = Math.round(clamp01(metal) * 255)
  for (let i = 0; i < rough.length; i++) {
    const at = i * 4
    out[at] = 0
    out[at + 1] = Math.round(clamp01(rough[i]) * 255)
    out[at + 2] = blue
    out[at + 3] = 255
  }
  return out
}

/** The memory a square picture takes, with a third more for its smaller copies. */
export const mapBytes = (size: number): number => Math.round(size * size * 4 * (4 / 3))

// ── seen through ──────────────────────────────────────────────────────

/** How a see-through preset shows itself: nearly clear face on, and toward
 *  its edge colour, and nearly opaque, where it is seen at a graze. */
export interface SeeThrough {
  /** What the edge turns to: a tint of the look. */
  readonly edge: Hex
  /** How opaque it is seen face on. */
  readonly face: number
  /** How opaque at its silhouette. */
  readonly graze: number
  /** How quickly face on turns to edge: the higher, the thinner the rim. */
  readonly turn: number
  /** How much of the light that falls on it the edge keeps: an edge is
   *  where glass bends the dark around it into view, so it reads as a line
   *  on the lit side as well as on the shaded one. */
  readonly edgeLight: number
  /** How bright a glint is (in the light's own measure, before the room's
   *  exposure) where it starts to show at full strength, and where it fully
   *  does. Every lit body is below the first: a glint is many times brighter. */
  readonly glint: readonly [number, number]
}

/** The glass: its body its own cool tint and nearly clear, so the bar
 *  behind it reads plainly; its edge its rim tint, deepened, nearly opaque
 *  where the eye looks along it, so the ball draws a line round itself on a
 *  light desk. */
export const SEE_THROUGH: SeeThrough = Object.freeze({
  edge: deepen(MATERIAL_TINT.glass.rim, 0.45, LOOK),
  face: 0.07,
  graze: 0.86,
  turn: 2,
  edgeLight: 0.5,
  glint: Object.freeze([1.5, 3]) as readonly [number, number],
})

const seeThroughBits = new Map<string, P.ShaderBit>()

/**
 * The few lines of shader that make a blended material see-through as glass
 * is: in the material slot, where the surface is seen at a graze (by how far
 * its normal turns from the eye, raised to `turn`) its colour turns to the
 * edge's and its opacity to `graze`; in the lighting slot, the edge keeps
 * only `edgeLight` of the light on it, and where the surface is lit
 * brighter than `glint` (a reflection of a lamp) it is shown at full
 * strength. The library's own `extraBits` (BaseMaterial3D), on WebGL 2 and
 * WebGPU alike, on Phong and on the full material alike: it reads only what
 * both declare there (`normal`, `viewDir`, `albedo`, `alpha`,
 * `finalColor`). The colour is decoded to linear as the library decodes
 * every colour. A bit's name is its identity to the library's shader
 * cache, so each different edge is its own bit, made once.
 */
export function seeThroughBit(see: SeeThrough = SEE_THROUGH): P.ShaderBit {
  const n = (value: number): string => (Number.isFinite(value) ? value : 0).toFixed(4)
  const [r, g, b] = rgbOf(see.edge).map(channel => n((channel / 255) ** 2.2))
  const turn = n(Math.max(0.5, see.turn)), graze = n(clamp01(see.graze)), kept = n(clamp01(see.edgeLight))
  const from = Math.max(0, see.glint[0]), to = Math.max(from + 1e-3, see.glint[1])
  const key = [r, g, b, turn, graze, kept, n(from), n(to)].join('_')
  const known = seeThroughBits.get(key)
  if (known) return known
  const made: P.ShaderBit = {
    name: `journalSeeThrough_${key.replace(/\./g, 'p')}`,
    gpu: {
      fragment: {
        material: `
  let journalFacing = clamp(abs(dot(normal, viewDir)), 0.0, 1.0);
  let journalEdge = pow(1.0 - journalFacing, ${turn});
  albedo = mix(albedo, vec3<f32>(${r}, ${g}, ${b}), journalEdge);
  alpha = mix(alpha, ${graze}, journalEdge);
`,
        lighting: `
  finalColor *= mix(1.0, ${kept}, journalEdge);
  let journalGlint = dot(finalColor, vec3<f32>(0.2126, 0.7152, 0.0722));
  alpha = max(alpha, smoothstep(${n(from)}, ${n(to)}, journalGlint));
`,
      },
    },
    gl: {
      fragment: {
        material: `
  float journalFacing = clamp(abs(dot(normal, viewDir)), 0.0, 1.0);
  float journalEdge = pow(1.0 - journalFacing, ${turn});
  albedo = mix(albedo, vec3(${r}, ${g}, ${b}), journalEdge);
  alpha = mix(alpha, ${graze}, journalEdge);
`,
        lighting: `
  finalColor *= mix(1.0, ${kept}, journalEdge);
  float journalGlint = dot(finalColor, vec3(0.2126, 0.7152, 0.0722));
  alpha = max(alpha, smoothstep(${n(from)}, ${n(to)}, journalGlint));
`,
      },
    },
  }
  seeThroughBits.set(key, made)
  return made
}

// ── making ────────────────────────────────────────────────────────────

interface Ingredients {
  readonly p3d: Pixi3D
  readonly base: string
  readonly tints: Record<string, string>
  readonly support: MaterialSupport
  readonly albedo?: Texture
  readonly normal?: Texture
  readonly metal?: Texture
  readonly uv: InstanceType<PixiLib['Matrix']>
}

type Recipe = (made: Ingredients) => { material: P.BaseMaterial3D; uses: MaterialFeature[] }

/** A tint that changes nothing: a highlight takes the lamps' colour alone. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

/** Blinn-Phong with the preset's pictures: what every plain road is. */
const phong = (made: Ingredients, options: P.PhongMaterialOptions): { material: P.BaseMaterial3D; uses: MaterialFeature[] } => ({
  material: new made.p3d.PhongMaterial({
    baseColor: made.albedo ? NEUTRAL() : toNumber(made.base),
    baseColorTexture: made.albedo,
    normalTexture: made.normal,
    uvTransform: made.uv,
    ...options,
  }),
  uses: [],
})

const pbr = (made: Ingredients, options: P.Material3DOptions, uses: MaterialFeature[]): { material: P.BaseMaterial3D; uses: MaterialFeature[] } => ({
  material: new made.p3d.Material3D({
    baseColor: made.albedo ? NEUTRAL() : toNumber(made.base),
    baseColorTexture: made.albedo,
    normalTexture: made.normal,
    uvTransform: made.uv,
    metallic: 0,
    ...options,
  }),
  uses,
})

const RECIPES: Readonly<Record<MaterialName, { readonly full: Recipe; readonly plain: Recipe }>> = {
  leaf: {
    full: made => pbr(made, { roughness: 0.6, sheen: { color: toNumber(soften(made.base, 0.5, LOOK)), roughness: 0.42 } }, ['sheen']),
    plain: made => phong(made, { shininess: 12, specularStrength: 0.25, specularColor: toNumber(soften(made.base, 0.6, LOOK)) }),
  },
  paper: {
    full: made => pbr(made, { roughness: 1, specular: { factor: 0.18 } }, ['specular']),
    plain: made => phong(made, { shininess: 4, specularStrength: 0 }),
  },
  wood: {
    full: made => pbr(made, { roughness: 0.56, clearcoat: { factor: 0.4, roughness: 0.32 } }, ['floatColourBuffer', 'clearcoat']),
    // A soft sheen of its finish, in the lamps' colour.
    plain: made => phong(made, { specularColor: NEUTRAL(), shininess: 30, specularStrength: 0.06 }),
  },
  brass: {
    full: made => pbr(made, { metallic: 1, roughness: 1, metallicRoughnessTexture: made.metal }, ['floatColourBuffer']),
    plain: made => phong(made, { specularColor: toNumber(made.tints['bright']), shininess: 70, specularStrength: 1.1 }),
  },
  // Its own cool tint, nearly clear, its edge drawn by `seeThroughBit`. In
  // full it also reflects the room, which needs the float colour buffer; plain,
  // it has the lamps' glints alone.
  glass: {
    full: made => pbr(made, {
      alphaMode: 'blend', alpha: SEE_THROUGH.face, roughness: 0.06, ior: 1.5, extraBits: [seeThroughBit()],
    }, ['floatColourBuffer']),
    plain: made => phong(made, {
      alphaMode: 'blend', alpha: SEE_THROUGH.face, specularColor: NEUTRAL(), shininess: 160, specularStrength: 0.3, extraBits: [seeThroughBit()],
    }),
  },
  // Glazed: one broad soft highlight of the window, and the room in the glaze.
  ceramic: {
    full: made => pbr(made, { roughness: 0.16 }, ['floatColourBuffer']),
    plain: made => phong(made, { specularColor: NEUTRAL(), shininess: 24, specularStrength: 0.2 }),
  },
  ink: {
    full: made => pbr(made, { roughness: 0.06 }, ['floatColourBuffer']),
    plain: made => phong(made, { specularColor: NEUTRAL(), shininess: 300, specularStrength: 0.12 }),
  },
  leather: {
    full: made => pbr(made, { roughness: 0.72, sheen: { color: toNumber(soften(made.base, 0.4, LOOK)), roughness: 0.55 } }, ['sheen']),
    plain: made => phong(made, { specularColor: toNumber(soften(made.base, 0.4, LOOK)), shininess: 9, specularStrength: 0.2 }),
  },
}

/** A picture held as numbers, as a texture that tiles, smoothed, with smaller copies. */
function bufferTexture(pixi: PixiLib, bytes: Uint8Array, size: number, anisotropy: number): Texture {
  return new pixi.Texture({
    source: new pixi.BufferImageSource({
      resource: bytes,
      width: size,
      height: size,
      format: 'rgba8unorm',
      autoGenerateMipmaps: true,
      scaleMode: 'linear',
      mipmapFilter: 'linear',
      maxAnisotropy: anisotropy,
      addressMode: 'repeat',
    }),
  })
}

/**
 * Make one preset. The road is chosen by what the device can do
 * (`materialPath`); the pictures are painted at the tier's size, no larger
 * than the device takes.
 */
export function makeMaterial(lent: MaterialLent, name: MaterialName, options: MaterialMakeOptions = {}): MadeMaterial {
  if (!(MATERIALS as readonly string[]).includes(name)) throw new Error(`[materials] no preset is called "${String(name)}"`)
  const preset = MATERIAL_PRESETS[name]
  const support = options.support ?? materialSupport(lent)
  const tier: Tier = isTier(options.tier) ? options.tier : 'high'
  const path = materialPath(name, support, { tier, plain: options.plain })
  const tint = materialTint(name, options.tint)
  const tints: Record<string, string> = MATERIAL_TINT[name]
  const textures: Texture[] = []
  let textureBytes = 0

  const size = Math.min(MATERIAL_MAP_SIZE[tier], support.maxTextureSize)
  const maps = preset.painted ? paintMaterialMaps(name, { tint, size, seed: options.seed }) : null
  const texture = (bytes: Uint8Array): Texture => {
    const made = bufferTexture(lent.pixi, bytes, maps!.size, Math.min(8, support.anisotropy))
    textures.push(made)
    textureBytes += mapBytes(maps!.size)
    return made
  }
  const albedo = maps ? texture(maps.albedo) : undefined
  const normal = maps && preset.relief > 0 && tier !== 'low' ? texture(reliefToNormalMap(maps.relief, maps.size, preset.relief)) : undefined
  const metal = maps?.rough && path === 'full' ? texture(metalMap(maps.rough, 1)) : undefined
  const [around, along] = options.repeat ?? preset.repeat
  const uv = new lent.pixi.Matrix().scale(around, along)

  let made: { material: P.BaseMaterial3D; uses: MaterialFeature[] }
  try {
    made = RECIPES[name][path]({ p3d: lent.p3d, base: tints[tint], tints, support, albedo, normal, metal, uv })
  } catch (error) {
    for (const each of textures) { try { each.destroy(true) } catch { /* never uploaded */ } }
    throw error
  }
  made.material.label = `journal:${name}:${tint}:${path}`

  let gone = false
  return {
    name, tint, path,
    material: made.material,
    uses: Object.freeze([...made.uses]),
    textures: Object.freeze([...textures]),
    textureBytes,
    destroy(): void {
      if (gone) return
      gone = true
      try { made.material.destroy() } catch { /* already gone */ }
      for (const each of textures) { try { each.destroy(true) } catch { /* already gone */ } }
    },
  }
}

// ── the leaf, from its maps ───────────────────────────────────────────
//
// A wrapper leaf that has maps (kit/parts/leaf) is not painted here: it is
// WORN. Its colour, its normal and its surface map (green roughness, blue
// shine about a middle of 128, red shade) lie on the roll, and a few numbers
// stand over them:
//
//   tint      what its colour is multiplied by, in linear light: a stop that
//             is its answer's pictures in another shade (it may brighten)
//   rougher   added to the map's roughness: less than nothing is oilier
//   shine     how much of the light it gives back, over what the map says
//   grain, glint   how strongly the grain finer than a texel shows, in its
//             brown and in its shine
//
// They are NUMBERS IN THE SHADER, not pictures, so a ruler that moves them
// is followed every frame on the leaf already worn (`MadeLeaf.tune`), and an
// oily leaf and a dry one take the light differently as the roll turns: the
// oily one a narrower, brighter streak.
//
// The few lines that do it are added by the library's own `extraBits`
// (`leafBit`), as the glass's edge is, for WebGL 2 and WebGPU alike. On the
// full road the leaf is the library's physically lit material with nothing
// optional: its roughness and shade are the map's, its reflection at face on
// (4% for a leaf's wax) is scaled by its shine. On the plain road (a `low`
// tier, or asked for) it is Blinn-Phong: the same colour, normal, tint and
// grain, its highlight weighed by the same map.
//
// THE GRAIN FINER THAN A TEXEL (`LeafWornNear`). The maps hold the leaf as
// fine as their texels. Nearer than that, a tile of photographed grain is
// laid over them: it holds only what is finer than four of its own pixels,
// about a middle grey, so it adds nothing the maps already have, and its
// smaller copies are that grey, so it fades out by itself as the roll draws
// away. It is sampled once, where the leaf's own place on the roll says, a
// whole number of times round so it closes. This is plainer than the drawing
// crew's first (leaf/skin-near.mjs laid three turned copies over each other
// so no repeat could show, and cut the tile to the leaf's own fineness in
// the shader): the library's bits are given a picture to sample, not its
// sampler, so the two calls that needs are not to be had. The tile is 24 mm
// of leaf; on a roll 62 mm round it repeats three times.

/** The grain finer than a texel, as a roll wears it. */
export interface LeafWornNear {
  /** The tile: red how much brown, green how it gives the light back, each
   *  about a middle of 128; it repeats (`leafSkinTexture`). */
  readonly tile: Texture
  /** How many times the tile lies across the leaf's pictures, and down them.
   *  Round the roll it must come to a whole number. */
  readonly repeat: readonly [number, number]
  /** Where it starts, in tiles. Left out, at the pictures' corner. */
  readonly shift?: readonly [number, number]
  /** How strongly it specks the leaf's brown. */
  readonly grain: number
  /** How unevenly it makes the leaf shine. */
  readonly glint: number
}

/** The numbers a leaf's row says over its pictures (kit/parts/leaf `Leaf`). */
export interface LeafNumbers {
  /** What its colour is multiplied by, red, green and blue in linear light.
   *  Left out, nothing: the pictures are its own colour. */
  readonly tint?: readonly [number, number, number]
  /** Added to its roughness. Left out, nothing. */
  readonly rougher?: number
  /** How much more of the light it gives back than its maps say. Left out, 1. */
  readonly shine?: number
}

/** The numbers over a worn leaf: what a ruler moves. */
export interface LeafTune extends LeafNumbers {
  /** How strongly the grain finer than a texel specks its brown. */
  readonly grain?: number
  /** How unevenly that grain makes it shine. */
  readonly glint?: number
}

/** A leaf as a roll wears it. The textures are the wearer's: a material
 *  made of them releases none of them. */
export interface LeafWorn extends LeafNumbers {
  /** Its colour, as the look writes colour (sRGB). */
  readonly colour: Texture
  /** How its surface leans, green up the picture. Left out, it is flat. */
  readonly normal?: Texture
  /** Green roughness, blue shine about 128, red shade. Left out, an even
   *  leaf (`LEAF_PLAIN`). */
  readonly surface?: Texture
  /** Where the pictures lie over the shape's UVs, as a matrix's six numbers
   *  (kit/parts/leaf `leafLie(…).uv`). Left out, as the UVs are. */
  readonly uv?: readonly [number, number, number, number, number, number]
  /** The grain finer than a texel. Left out or null, none. */
  readonly near?: LeafWornNear | null
}

/** A leaf with no surface map: how rough it is, and how it shines when it
 *  is the plain road's turn. */
export const LEAF_PLAIN = Object.freeze({
  rough: 0.6,
  /** The plain road's highlight: how tight, and how strong, at no `rougher`. */
  shininess: 14,
  specular: 0.22,
  /** How many times tighter the plain road's highlight is for a leaf one
   *  whole step less rough. */
  tighten: 64,
})

/** One leaf's material. */
export interface MadeLeaf {
  readonly path: MaterialPath
  readonly material: P.BaseMaterial3D
  /** Whether the leaf's own lines of shader are in it. False where this
   *  build of the library took none: the leaf is then its colour and normal
   *  under its tint (no brighter than the pictures), and `tune` moves the
   *  tint alone. */
  readonly bits: boolean
  /** Other pictures and numbers on the same material: no shader is made
   *  again, unless a normal map comes or goes. */
  wear(worn: LeafWorn): void
  /** Move the numbers on the leaf already worn. What is left out stays. */
  tune(numbers: LeafTune): void
  /** Release the material. Its pictures are the wearer's. A second call does nothing. */
  destroy(): void
}

/** The most of the room a leaf gives back along its skin, however oily it
 *  is. An oily leaf is a SMOOTHER one (its row is less rough, so the lamp's
 *  streak on it is narrower and brighter), not a mirror at its edge: with
 *  its edge following its shine, the oily stops wore the pale room as a
 *  milky streak down the roll and round the cap, and a dark leaf went grey.
 *  A plain leaf's shine is under this already, so it is as it was. */
export const LEAF_EDGE_MOST = 0.4

const leafBits = new Map<MaterialPath, P.ShaderBit>()

/**
 * The leaf's lines of shader, one bit for each road, made once. In the
 * material slot, after the library has read the colour and the normal: the
 * colour takes the tint and the grain's specks (each of red, green and blue
 * by its own measure, as a leaf's brown thins), and the surface map is read
 * once for its three parts. On the full road they become the roughness
 * (with `rougher`, and the library's own steadying of a far highlight kept),
 * the shade of the room's light, and the reflection at face on and edge on
 * alike (a dry leaf seen along its skin gives the room back no more than
 * it does face on: left whole, the roll's edges went grey with the room;
 * and an oily one no more than `LEAF_EDGE_MOST`);
 * on the plain road, half the shade in the colour and the strength of the
 * highlight. It reads only what the library's own material bits declare
 * there.
 */
export function leafBit(path: MaterialPath): P.ShaderBit {
  const known = leafBits.get(path)
  if (known) return known
  const each = (uv: string, vec2: string, vec3: string, declare: (type: string, name: string) => string): string => {
    const read = `
  ${declare('vec4', 'journalLeafSurface')} = sampleLeafSurface(${uv});
  ${declare('vec2', 'journalLeafFine')} = (sampleLeafSkin(${uv} * material.leafSkinLie.xy + material.leafSkinLie.zw).rg - ${vec2}(0.50196)) * 8.0;
  ${declare('float', 'journalLeafShine')} = clamp(journalLeafSurface.b * 2.0 + journalLeafFine.y * material.leafLook.w, 0.05, 3.0) * material.leafLook.y;
  ${declare('vec3', 'journalLeafSpeck')} = exp(journalLeafFine.x * material.leafLook.z * ${vec3}(0.80, 1.20, 1.45));
`
    return path === 'full'
      ? `${read}
  albedo *= material.leafTint.rgb * journalLeafSpeck;
  roughness = clamp(journalLeafSurface.g + material.leafLook.x + roughness - 0.045, 0.045, 1.0);
  occlusion *= journalLeafSurface.r;
  fresnelF0 *= journalLeafShine;
  f90 *= clamp(journalLeafShine, 0.0, ${LEAF_EDGE_MOST.toFixed(3)});
`
      : `${read}
  albedo *= material.leafTint.rgb * journalLeafSpeck * mix(1.0, journalLeafSurface.r, 0.5);
  specularStrength *= journalLeafShine * clamp(2.0 - 2.0 * (journalLeafSurface.g + material.leafLook.x), 0.0, 2.0);
`
  }
  const wgsl: Record<string, string> = { float: 'f32', vec2: 'vec2<f32>', vec3: 'vec3<f32>', vec4: 'vec4<f32>' }
  const made: P.ShaderBit = {
    name: `journalLeaf_${path}`,
    bindings: { material: { leafTint: 'vec4<f32>', leafLook: 'vec4<f32>', leafSkinLie: 'vec4<f32>' } },
    textures: ['leafSurface', 'leafSkin'],
    gpu: { fragment: { material: each('input.vUV', wgsl['vec2']!, wgsl['vec3']!, (type, name) => `let ${name}: ${wgsl[type]}`) } },
    gl: { fragment: { material: each('vUV', 'vec2', 'vec3', (type, name) => `${type} ${name}`) } },
  }
  leafBits.set(path, made)
  return made
}

/** A picture of one texel, as numbers. */
const oneTexel = (pixi: PixiLib, red: number, green: number, blue: number): Texture =>
  bufferTexture(pixi, new Uint8Array([byte(red * 255), byte(green * 255), byte(blue * 255), 255]), 1, 1)

const leafBlanks = new WeakMap<object, { readonly surface: Texture; readonly skin: Texture }>()

/** What stands in for a surface map and a tile of grain a leaf does not
 *  have: one texel each, made once for a library and kept. */
function leafBlank(pixi: PixiLib): { readonly surface: Texture; readonly skin: Texture } {
  let made = leafBlanks.get(pixi)
  if (!made) {
    made = { surface: oneTexel(pixi, 1, LEAF_PLAIN.rough, 128 / 255), skin: oneTexel(pixi, 128 / 255, 128 / 255, 128 / 255) }
    leafBlanks.set(pixi, made)
  }
  return made
}

/** The grain's tile (kit/parts/leaf `leafSkin`) as a texture that repeats,
 *  with smaller copies. The wearer's to release. */
export function leafSkinTexture(lent: Pick<MaterialLent, 'pixi'>, bytes: Uint8Array, side: number, support?: MaterialSupport): Texture {
  return bufferTexture(lent.pixi, bytes, side, Math.min(8, support?.anisotropy ?? 8))
}

/** The memory a picture of this size takes, with a third more for its smaller copies. */
export const pictureBytes = (width: number, height: number): number => Math.round(width * height * 4 * (4 / 3))

const finite = (value: number | undefined, otherwise: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : otherwise)

/** The road a worn leaf is made by: the full one needs nothing optional. */
export const leafPath = (options: Pick<MaterialMakeOptions, 'tier' | 'plain'> = {}): MaterialPath =>
  (options.plain || options.tier === 'low' ? 'plain' : 'full')

/**
 * The material of a leaf that has maps. `worn` is its pictures (the
 * wearer's textures, made of what kit/parts/leaf fetched) and its numbers;
 * the road is `leafPath`. Put `material` on the roll.
 *
 * A leaf with no maps is not made here: its wearer keeps the painter
 * (`makeMaterial(lent, 'leaf', …)` over `paintMaterialMaps`).
 */
export function makeLeafMaterial(lent: MaterialLent, worn: LeafWorn, options: Pick<MaterialMakeOptions, 'tier' | 'plain'> = {}): MadeLeaf {
  const path = leafPath(options)
  const blank = leafBlank(lent.pixi)
  const lie = (uv: LeafWorn['uv']): InstanceType<PixiLib['Matrix']> => new lent.pixi.Matrix(...(uv ?? [1, 0, 0, 1, 0, 0]))
  const pictures = (wearing: LeafWorn, bits: boolean): Record<string, unknown> => ({
    baseColorTexture: wearing.colour,
    normalTexture: wearing.normal,
    uvTransform: lie(wearing.uv),
    ...(bits ? { extraBits: [leafBit(path)], textures: { leafSurface: wearing.surface ?? blank.surface, leafSkin: wearing.near?.tile ?? blank.skin } } : {}),
  })
  const make = (bits: boolean): P.BaseMaterial3D => (path === 'full'
    // No roughness of its own: the map's is added in the leaf's bit.
    ? new lent.p3d.Material3D({ baseColor: NEUTRAL(), metallic: 0, roughness: bits ? 0 : LEAF_PLAIN.rough, ...pictures(worn, bits) })
    : new lent.p3d.PhongMaterial({ baseColor: NEUTRAL(), specularColor: NEUTRAL(), shininess: LEAF_PLAIN.shininess, specularStrength: LEAF_PLAIN.specular, ...pictures(worn, bits) }))

  let material: P.BaseMaterial3D
  let bits = true
  try {
    material = make(true)
    // A build of the library that made it but gave its lines no numbers has not taken them.
    if ((material as { data?: Record<string, unknown> }).data?.['leafTint'] === undefined) throw new Error('the leaf bit was not taken')
  } catch {
    bits = false
    material = make(false)
  }
  material.label = `journal:leaf:worn:${path}`

  const now = { tint: [1, 1, 1] as [number, number, number], rougher: 0, shine: 1, grain: 0, glint: 0 }
  let gone = false

  const tune = (numbers: LeafTune): void => {
    if (gone) return
    if (numbers.tint) now.tint = [finite(numbers.tint[0], 1), finite(numbers.tint[1], 1), finite(numbers.tint[2], 1)].map(part => Math.max(0, part)) as [number, number, number]
    now.rougher = finite(numbers.rougher, now.rougher)
    now.shine = Math.max(0, finite(numbers.shine, now.shine))
    now.grain = finite(numbers.grain, now.grain)
    now.glint = finite(numbers.glint, now.glint)
    if (bits) {
      const data = material.data as Record<string, unknown>
      data['leafTint'] = [now.tint[0], now.tint[1], now.tint[2], 1]
      data['leafLook'] = [now.rougher, now.shine, now.grain, now.glint]
    } else {
      // Without its lines the tint is the material's own colour, which only darkens.
      const shown = now.tint.map(part => clamp01(part) ** (1 / 2.2))
      ;(material as unknown as { baseColor: number }).baseColor = toNumber(mapData(shown[0]!, shown[1]!, shown[2]!))
    }
    // The plain road's highlight is one number for the whole leaf: tighter the oilier.
    if (path === 'plain') (material as unknown as { shininess: number }).shininess = LEAF_PLAIN.shininess * LEAF_PLAIN.tighten ** -now.rougher
  }

  const numbersOf = (wearing: LeafWorn): Required<LeafTune> => ({
    tint: wearing.tint ?? [1, 1, 1],
    rougher: wearing.rougher ?? 0,
    shine: wearing.shine ?? 1,
    grain: wearing.near?.grain ?? 0,
    glint: wearing.near?.glint ?? 0,
  })
  const skinLie = (wearing: LeafWorn): void => {
    if (!bits) return
    const near = wearing.near
    ;(material.data as Record<string, unknown>)['leafSkinLie'] = near
      ? [finite(near.repeat[0], 1), finite(near.repeat[1], 1), finite(near.shift?.[0], 0), finite(near.shift?.[1], 0)]
      : [1, 1, 0, 0]
  }

  skinLie(worn)
  tune(numbersOf(worn))

  return {
    path,
    material,
    get bits() { return bits },
    wear(wearing: LeafWorn): void {
      if (gone) return
      const slots = material.textures as Record<string, Texture | undefined>
      slots['baseColor'] = wearing.colour
      // The library's own default stands for no normal map; it switches the mapping off.
      if (wearing.normal) slots['normal'] = wearing.normal
      else if (worn.normal) slots['normal'] = lent.pixi.Texture.WHITE
      if (bits) {
        slots['leafSurface'] = wearing.surface ?? blank.surface
        slots['leafSkin'] = wearing.near?.tile ?? blank.skin
      }
      material.uvTransform = lie(wearing.uv)
      worn = wearing
      skinLie(wearing)
      tune(numbersOf(wearing))
    },
    tune,
    destroy(): void {
      if (gone) return
      gone = true
      try { material.destroy() } catch { /* already gone */ }
    },
  }
}
