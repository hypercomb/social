// revolucionstyle.com/decor/settings/terrace/terrace-scenery.ts
//
// WHAT THE TERRACE DRAWS OF ITSELF: a low table, its top a slab of pale
// travertine framed in oiled teak, standing on the clay tiles of a terrace,
// half in the shade of a tree on the left. The camera looks straight down on
// the table, so the stone is what lies under everything; the tiles show past
// the table's ends where the screen is wide enough, and the tree's dappled
// shade lies across the table's lower left at every size, the phone's too.
//
// LIT BY THE SETTING ONLY, AND PAINTED AS IT IS SEEN. Nothing here moves and
// the setting's lamps never change, so the stone and the tiles are lit once,
// when they are painted: each texel's colour is its own times the setting's
// lamps falling on its own slope (the key, the fill and the rim from where
// the setting puts them, in the look's colours the setting names, and the
// air), developed by the setting's exposure (`bake`). So a pore or a joint
// is dark on the side the sun cannot reach and lit on the side it can, and
// every sunk thing reads sunk. They are drawn unlit (`FlatMaterial`): the
// screen-sized surfaces cost a texture read a pixel, not a lamp each. The
// teak is the materials kit's own wood, lit by the lamps as every artifact
// is. The table's shadow on the tiles is the light kit's (`paintShadowMask`,
// the look's shadow colour, thrown where the setting's sun throws it), and
// so is the shade under the table (`makeContactShadow`). The tree's shade is
// the sun shut out by leaves: the look's shadow colour, faint, its sun
// flecks drawn out along the way the setting's sun falls (`paintCanopy`).
//
// NOTHING IT DRAWS CAN HIDE ANYTHING. Each frame the whole scenery is drawn
// further away along the camera's own lines of sight (`update`): everything
// in it is moved away from the camera's eye by the same factor, so every
// point of it falls on the same pixel as before, and the stone lies
// `TERRACE_CLEAR` under the room's plane, wherever the camera stands. A
// thing that reaches below the plane (a drawer pulled out, a picker opened
// in depth, a tile's own artifact swapped in, D-38) is still in front of it.
//
// THE PICTURES ARE PAINTED AS NUMBERS (no canvas), from the look's own
// colours mixed by its helpers, so they are the same on every device and can
// be measured in a spec. The stone and the tiles tile, so a small picture
// covers the table and the terrace. Painting is never done while a room is
// made: a room made before its pictures are painted shows each surface, the
// teak too, in its own plain colour, and the pictures are painted one a step
// from the second step on (the first is the room's first lit frame), then
// kept for the page (a picture is a pure function of the look and the light;
// a still makes a room of its own and finds them kept). The tree's shade is
// drawn only where a leaf's shade can fall (`canopyStrips`).
//
// Everything is made in metres, the room's middle at the origin, in a node
// scaled to the world's unit (stage/stage-room.ts `WORLD_PER_METRE`), as the
// stage hangs scenery under its room.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorContext, DecorLight, DecorScenery, DecorSettingRecord } from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import { seeded, type LatheArrays } from '../../kit/lathe.js'
import { MAP_DATA, MATERIAL_TINT, deepen, lookWith, mix, soften, toNumber, type Look } from '../../look/journal-look.js'
import { SHADOW_MASK_SIZE, SHADOW_STRONGEST, colourOf, lightRig, makeContactShadow, paintShadowMask, unitToward, type ContactShadow } from '../../look/light.js'
import { MATERIAL_MAP_SIZE, makeMaterial, mapBytes, type MadeMaterial } from '../../look/materials.js'
import { WORLD_PER_METRE } from '../../stage/stage-room.js'

// ── the table and the terrace ─────────────────────────────────────────

/**
 * The table, in metres. Its top covers every place the setting lays out,
 * with a hand's breadth to spare all round, and runs off the top and the
 * bottom of a wide screen with room to spare, so only its two ends and the
 * terrace past them show there (terrace.spec.ts holds it to both); a narrow
 * screen sees stone alone. `top` is the stone's face, a little under the
 * room's plane where things rest; `tall` is how far the tiles lie below it:
 * a low table.
 */
export const TERRACE_TABLE = Object.freeze({
  /** The top's middle, across and up the screen. */
  x: 0,
  y: -0.16,
  /** The whole top, teak frame and all. */
  wide: 1.16,
  deep: 1.08,
  /** The teak frame round the stone, and how thick the top is. */
  frame: 0.045,
  thick: 0.05,
  /** How far the frame stands proud of the stone. */
  proud: 0.002,
  /** How far the stone runs in under the frame, so no seam shows between. */
  under: 0.005,
  /** The stone's face. */
  top: -0.06,
  /** From the stone's face down to the tiles. */
  tall: 0.42,
})

/**
 * How far under the room's plane the stone is drawn, in metres, wherever
 * the camera stands (`update`): nothing that reaches less far below the
 * plane than this can ever be hidden by the table. Forty centimetres: more
 * than any artifact's whole depth, open or shut.
 */
export const TERRACE_CLEAR = 0.4

/** The tiles: how far each way the terrace reaches round the table, how
 *  large one tile is (twenty centimetres, so a joint shows in the strip of
 *  terrace a wide screen has past each end of the table), and how many tiles
 *  one picture holds each way. */
export const TERRACE_PAVING = Object.freeze({ reach: 7.2, tile: 0.2, across: 3 })

/** How far in from the table's footprint the tiles stop: the table hides
 *  the tiles under it from any camera over it, so they are not drawn there. */
const PAVING_UNDER = 0.02

/** The table's shadow on the tiles: how strong at its middle (under the
 *  look's strongest with the shade under the table laid over it: the open
 *  sky fills it), and how soft its edge is, in metres: the sky's light
 *  reaching round the top. */
export const TERRACE_TABLE_SHADOW = Object.freeze({ alpha: SHADOW_STRONGEST * 0.65, soft: 0.05 })

/**
 * The tree's shade on the table: where it stops (a line across the table
 * through `through`, falling `slope` to the right, so it reaches higher on
 * the left, and bending down past `bend.at` by `bend.by` a metre squared,
 * the crown's far side, so it leaves the table by its near edge and never
 * ends in a line), how ragged its edge is and how soft (the sun's own width,
 * at a canopy two metres up), how strong at its deepest (the look's shadow
 * colour, faint: the open sky still lights it), and the corner of the table
 * its picture reaches to (the other is the table's own lower left). It lies
 * well under the header and the smoke on every screen (terrace.spec.ts).
 */
export const TERRACE_CANOPY = Object.freeze({
  through: Object.freeze({ x: -0.11, y: -0.05 }),
  slope: -0.3,
  bend: Object.freeze({ at: 0.05, by: 8.4 }),
  ragged: 0.05,
  soft: 0.02,
  alpha: 0.08,
  right: 0.36,
  top: 0.22,
  /** The sun flecks: how many gaps in the leaves there are (more toward
   *  the crown's edge, where the leaves are thin: `thin` metres in, half as
   *  many), how many flecks each lets through at most and how far apart they
   *  lie, how large each is (its short half, in metres), and how much longer
   *  than wide at the most. */
  gaps: 34,
  thin: 0.1,
  perGap: 6,
  spread: 0.07,
  fleck: Object.freeze({ least: 0.004, most: 0.016 }),
  longest: 1.7,
})

/** How far above the stone the shade is laid: clear of the frame's face,
 *  and kept in from the table's edge by as much, so seen from over the
 *  table it ends where the table does. */
const CANOPY_LIFT = 0.012

/** How much of the stone one picture covers, each way, and how large it is painted. */
const STONE_SPAN = 0.6
export const TERRACE_STONE_SIZE = 512
/** How large the tiles' picture and the shade's are painted, a side. */
export const TERRACE_PICTURE_SIZE = 256

/** The seeds the pictures are painted with: the same terrace each time. */
const STONE_SEED = 41
const PAVING_SEED = 73
const CANOPY_SEED = 97
const TEAK_SEED = 29

/** How deep the relief is, in metres for its full range: the stone's pits
 *  shallow, the joints between tiles deep. */
const STONE_DEPTH = 0.0015
const PAVING_DEPTH = 0.004

/** Which wood the frame is (look/journal-look.ts `MATERIAL_TINT.wood`):
 *  teak, oiled and weathered dark, so the pale stone is framed. */
export const TERRACE_TEAK = 'walnut'

/** The step of a room's clock the first picture is painted on: the first
 *  step is its first lit frame. One picture a step after it. */
export const TERRACE_PAINT_STEP = 2

// ── numbers ───────────────────────────────────────────────────────────

/** A picture as numbers: its colour (sRGB, opaque) and its relief, 0 to 1. */
export interface TerracePicture {
  readonly size: number
  readonly albedo: Uint8Array
  readonly relief: Float32Array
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
const byte = (channel: number): number => (channel <= 0 ? 0 : channel >= 255 ? 255 : Math.round(channel))
/** `a` moved `t` of the way to `b`, into `out`. */
const toward = (a: Rgb | number[], b: Rgb, t: number, out: number[]): number[] => {
  out[0] = a[0]! + (b[0] - a[0]!) * t
  out[1] = a[1]! + (b[1] - a[1]!) * t
  out[2] = a[2]! + (b[2] - a[2]!) * t
  return out
}
const put = (albedo: Uint8Array, i: number, c: readonly number[], scale = 1): void => {
  const at = i * 4
  albedo[at] = byte(c[0]! * scale); albedo[at + 1] = byte(c[1]! * scale); albedo[at + 2] = byte(c[2]! * scale); albedo[at + 3] = 255
}

/** Smooth noise that wraps both ways: a `cellsX` by `cellsY` lattice of
 *  random levels, eased between, where each column and row falls among them
 *  worked out once. Long one way and short the other, it draws streaks.
 *  (look/materials.ts keeps the same noise to itself.) */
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
    tx[i] = sx * sx * (3 - 2 * sx); ty[i] = sy * sy * (3 - 2 * sy)
  }
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    const r0 = iy0[y]!, r1 = iy1[y]!, v = ty[y]!, row = y * size
    for (let x = 0; x < size; x++) {
      const a = lattice[r0 + ix0[x]!]!, b = lattice[r0 + ix1[x]!]!, c = lattice[r1 + ix0[x]!]!, d = lattice[r1 + ix1[x]!]!
      const u = tx[x]!
      const top = a + (b - a) * u
      out[row + x] = top + (c + (d - c) * u - top) * v
    }
  }
  return out
}

/** Noise at several scales, each finer one half as strong. */
function wrapCloud(size: number, cells: number, octaves: number, random: () => number, stretch: readonly [number, number] = [1, 1]): Float32Array {
  const out = new Float32Array(size * size)
  let weight = 1, total = 0
  for (let octave = 0; octave < octaves; octave++) {
    const scale = 2 ** octave
    const layer = wrapNoise(size, Math.max(1, Math.round(cells * scale * stretch[0])), Math.max(1, Math.round(cells * scale * stretch[1])), random)
    for (let i = 0; i < out.length; i++) out[i]! += layer[i]! * weight
    total += weight
    weight /= 2
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total
  return out
}

/** A fine grain, one level a texel, from where it is and a seed. */
function grainAt(i: number, seed: number): number {
  let t = Math.imul(i ^ seed, 0x2c1b3c6d) >>> 0
  t = Math.imul(t ^ (t >>> 12), 0x297a2d39) >>> 0
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296
}

// ── the setting's light, as a surface takes it ───────────────────────

/** How the screen's encoding is undone and done: the two-point-two curve
 *  the 3D library develops an unlit picture by. */
const GAMMA = 2.2
const DECODE = Float32Array.from({ length: 256 }, (_, n) => (n / 255) ** GAMMA)
const ENCODE_STEPS = 4096
const ENCODE = Float32Array.from({ length: ENCODE_STEPS + 1 }, (_, n) => 255 * (n / ENCODE_STEPS) ** (1 / GAMMA))
const encode = (linear: number): number => ENCODE[Math.round(clamp01(linear) * ENCODE_STEPS)]!

/**
 * The setting's light as a surface facing the viewer takes it: each lamp's
 * way and colour times its strength, and the air's colour (the sky and the
 * ground below it, even from every side). `norm` brings a surface lying flat
 * to its own brightness, so a picture's colours are what is seen where the
 * surface is flat, tinted by the light; `develop` undoes the room's exposure,
 * which the screen applies to an unlit picture too.
 */
export interface TerraceBake {
  readonly lamps: readonly { readonly x: number; readonly y: number; readonly z: number; readonly r: number; readonly g: number; readonly b: number }[]
  readonly air: Rgb
  readonly norm: number
  readonly develop: number
}

export function bakeOf(light: DecorLight, look: Look, exposure: number): TerraceBake {
  const linear = (hex: string): Rgb => { const [r, g, b] = rgbOf(hex); return [DECODE[r]!, DECODE[g]!, DECODE[b]!] }
  const lamps = [light.key, light.fill, light.rim].filter(lamp => !!lamp).map(lamp => {
    const way = unitToward(lamp!.from)
    const [r, g, b] = linear(colourOf(look, lamp!.color, 'lightKey'))
    const strength = Math.max(0, Number.isFinite(lamp!.intensity) ? lamp!.intensity : 0)
    return Object.freeze({ x: way.x, y: way.y, z: way.z, r: r * strength, g: g * strength, b: b * strength })
  })
  const air = light.air
  const sky = linear(colourOf(look, air?.sky, 'lightSky')), ground = linear(colourOf(look, air?.ground, 'lightBounce'))
  const amount = air ? Math.max(0, Number.isFinite(air.intensity) ? air.intensity : 0) : 0
  const airRgb: Rgb = [(sky[0] + ground[0]) / 2 * amount, (sky[1] + ground[1]) / 2 * amount, (sky[2] + ground[2]) / 2 * amount]
  // A flat surface, facing the viewer: what it takes, and its brightness.
  let r = airRgb[0], g = airRgb[1], b = airRgb[2]
  for (const lamp of lamps) { const on = Math.max(0, lamp.z); r += lamp.r * on; g += lamp.g * on; b += lamp.b * on }
  const flat = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const shown = Number.isFinite(exposure) && exposure > 0 ? exposure : 1
  return Object.freeze({ lamps: Object.freeze(lamps), air: airRgb, norm: flat > 1e-6 ? 1 / flat : 1, develop: 1 / shown })
}

/**
 * A picture lit by the setting: each texel's colour times the light falling
 * on its slope, the slope read from the relief (`depth` metres for its full
 * range, a texel `texel` metres across, the picture's top row up the room),
 * as the screen will show it. It wraps, as the picture does.
 */
export function bake(picture: TerracePicture, texel: number, depth: number, light: TerraceBake): Uint8Array {
  const { size, albedo, relief } = picture
  const out = new Uint8Array(size * size * 4)
  const k = depth / (2 * texel)
  const { lamps, air, norm, develop } = light
  for (let y = 0; y < size; y++) {
    const up = ((y + size - 1) % size) * size, down = ((y + 1) % size) * size, row = y * size
    for (let x = 0; x < size; x++) {
      const i = row + x
      // The slope: rising to the right, and rising up the room (the row above is up).
      const sx = (relief[row + ((x + 1) % size)]! - relief[row + ((x + size - 1) % size)]!) * k
      const sy = (relief[up + x]! - relief[down + x]!) * k
      const length = Math.sqrt(sx * sx + sy * sy + 1)
      const nx = -sx / length, ny = -sy / length, nz = 1 / length
      let r = air[0], g = air[1], b = air[2]
      for (const lamp of lamps) {
        const on = nx * lamp.x + ny * lamp.y + nz * lamp.z
        if (on > 0) { r += lamp.r * on; g += lamp.g * on; b += lamp.b * on }
      }
      const at = i * 4
      const scale = norm * develop
      out[at] = byte(encode(DECODE[albedo[at]!]! * r * scale))
      out[at + 1] = byte(encode(DECODE[albedo[at + 1]!]! * g * scale))
      out[at + 2] = byte(encode(DECODE[albedo[at + 2]!]! * b * scale))
      out[at + 3] = 255
    }
  }
  return out
}

/** One colour lit as a flat stretch of the surface is: a surface's own
 *  colour before its picture is painted. */
export function bakeFlat(hex: string, light: TerraceBake): number {
  const [r0, g0, b0] = rgbOf(hex)
  let r = light.air[0], g = light.air[1], b = light.air[2]
  for (const lamp of light.lamps) { const on = Math.max(0, lamp.z); r += lamp.r * on; g += lamp.g * on; b += lamp.b * on }
  const scale = light.norm * light.develop
  return (byte(encode(DECODE[r0]! * r * scale)) << 16) | (byte(encode(DECODE[g0]! * g * scale)) << 8) | byte(encode(DECODE[b0]! * b * scale))
}

// ── the stone ─────────────────────────────────────────────────────────

/** The colours the stone is painted in, from the look: a pale warm
 *  travertine about as light as the page's ground, a little nearer the
 *  plate and warmed toward pale wood, its lighter beds toward the plate, its
 *  veins toward the beige of paper's worn edge, and its pits deeper still. */
export function stoneColours(look: Look): { readonly base: string; readonly light: string; readonly vein: string; readonly pit: string } {
  const base = mix(look.plate, MATERIAL_TINT.wood.pale, 0.16)
  return Object.freeze({
    base,
    light: soften(base, 0.55, look),
    vein: mix(base, MATERIAL_TINT.paper.edge, 0.42),
    pit: mix(base, MATERIAL_TINT.paper.edge, 0.95),
  })
}

/**
 * The stone's picture: travertine, honed. Its beds run the whole width of
 * the table in broad soft bands, gently waved, a little paler or a little
 * more beige by turns; through them run broken veins, long and thin, never
 * the whole way across; a soft mottle lies over it all; and in the veins lie
 * the long thin pits travertine is known by, drawn out along the beds, each
 * a little sunk.
 */
export function paintStone(look: Look, size = TERRACE_STONE_SIZE, seed = STONE_SEED): TerracePicture {
  const random = seeded(seed)
  const colours = stoneColours(look)
  const [br, bg, bb] = rgbOf(colours.base), [lr, lg, lb] = rgbOf(colours.light), [vr, vg, vb] = rgbOf(colours.vein), [pr, pg, pb] = rgbOf(colours.pit)
  // The beds: one lattice cell across, so each runs the whole width.
  const beds = wrapNoise(size, 1, 9, random), finer = wrapNoise(size, 2, 26, random)
  // The veins: long and thin, and broken.
  const veins = wrapNoise(size, 3, 60, random), breaks = wrapNoise(size, 5, 10, random)
  const wave = wrapNoise(size, 2, 2, random), mottle = wrapCloud(size, 3, 2, random)
  const pits = wrapNoise(size, 20, 220, random)
  const albedo = new Uint8Array(size * size * 4), relief = new Float32Array(size * size)
  const lift = size * 0.06
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      // Read along a waved line.
      let at = y + (wave[i]! - 0.5) * lift
      at = at < 0 ? at + size : at >= size ? at - size : at
      const y0 = at | 0, t = at - y0, y1 = y0 + 1 === size ? 0 : y0 + 1
      const a = y0 * size + x, b = y1 * size + x
      const bed = (beds[a]! * 0.7 + finer[a]! * 0.3) * (1 - t) + (beds[b]! * 0.7 + finer[b]! * 0.3) * t
      const vein = (veins[a]! * (1 - t) + veins[b]! * t) * smooth(0.35, 0.6, breaks[i]!)
      // The bands: paler one way, more beige the other, never sharp.
      const pale = clamp01((0.5 - bed) * 1.6) * 0.6 + smooth(0.55, 0.9, mottle[i]!) * 0.2
      let r = br + (lr - br) * pale, g = bg + (lg - bg) * pale, bl = bb + (lb - bb) * pale
      const beige = clamp01((bed - 0.5) * 1.4) * 0.45 + smooth(0.62, 0.82, vein) * 0.55
      r += (vr - r) * beige; g += (vg - g) * beige; bl += (vb - bl) * beige
      const pit = smooth(0.84, 0.93, pits[i]!) * smooth(0.6, 0.8, vein)
      const into = pit * 0.75
      r += (pr - r) * into; g += (pg - g) * into; bl += (pb - bl) * into
      const grain = 1 + (grainAt(i, seed) - 0.5) * 0.02
      const o = i * 4
      albedo[o] = byte(r * grain); albedo[o + 1] = byte(g * grain); albedo[o + 2] = byte(bl * grain); albedo[o + 3] = 255
      relief[i] = 0.65 - pit * 0.6 + (grain - 1)
    }
  }
  return { size, albedo, relief }
}

// ── the tiles ─────────────────────────────────────────────────────────

/** The colours the terrace's tiles are painted in, from the look: fired
 *  clay, each tile its own shade between a deeper and a paler firing, a
 *  little bloom where it weathered, and the mortar between them a pale sand. */
export function pavingColours(look: Look): { readonly clay: string; readonly fired: string; readonly bloom: string; readonly mortar: string } {
  const clay = mix(MATERIAL_TINT.leather.tan, MATERIAL_TINT.wood.honey, 0.35)
  return Object.freeze({
    clay,
    fired: deepen(mix(MATERIAL_TINT.leather.tan, MATERIAL_TINT.leaf.sumatra, 0.4), 0.08, look),
    bloom: mix(clay, MATERIAL_TINT.paper.edge, 0.45),
    mortar: mix(MATERIAL_TINT.paper.edge, look.groundFar, 0.35),
  })
}

/** A joint's width, as a part of one tile: about nine millimetres. */
const JOINT = 0.045

/**
 * The terrace's picture: square tiles of fired clay laid in a grid, each a
 * shade of its own with a fine grain, mottled where it weathered and a
 * little worn and paler toward its edges, the mortar joints between them
 * sunk and a pale sand.
 */
export function paintPaving(look: Look, size = TERRACE_PICTURE_SIZE, seed = PAVING_SEED): TerracePicture {
  const random = seeded(seed)
  const across = TERRACE_PAVING.across
  const colours = pavingColours(look)
  const clay = rgbOf(colours.clay), fired = rgbOf(colours.fired), bloom = rgbOf(colours.bloom), mortar = rgbOf(colours.mortar)
  const shades = Array.from({ length: across * across }, () => random())
  const weather = wrapCloud(size, 6, 3, random)
  const albedo = new Uint8Array(size * size * 4), relief = new Float32Array(size * size)
  const c: number[] = [0, 0, 0]
  for (let y = 0; y < size; y++) {
    const v = ((y + 0.5) / size) * across
    const row = Math.min(across - 1, Math.floor(v)), inRow = v - row
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const u = ((x + 0.5) / size) * across
      const column = Math.min(across - 1, Math.floor(u)), inColumn = u - column
      // How far from the nearest joint, as a part of a tile.
      const near = Math.min(inRow, 1 - inRow, inColumn, 1 - inColumn)
      const inJoint = 1 - smooth(JOINT * 0.4, JOINT * 0.6, near)
      const edge = 1 - smooth(JOINT * 0.6, JOINT * 2.5, near)
      toward(clay, fired, shades[row * across + column]! * 0.85, c)
      toward(c, bloom, clamp01(smooth(0.55, 0.9, weather[i]!) * 0.45 + edge * 0.25), c)
      toward(c, mortar, inJoint, c)
      const grain = grainAt(i, seed)
      put(albedo, i, c, 1 + (grain - 0.5) * 0.08)
      relief[i] = clamp01(0.7 - inJoint * 0.6 - edge * 0.08 + (grain - 0.5) * 0.1)
    }
  }
  return { size, albedo, relief }
}

// ── the tree's shade ──────────────────────────────────────────────────

/** Where the shade's picture lies on the table, in metres: from the
 *  table's lower left, kept in by the shade's lift, to the canopy's corner. */
export function canopyBounds(): { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number } {
  const t = TERRACE_TABLE
  return Object.freeze({ left: t.x - t.wide / 2 + CANOPY_LIFT, right: TERRACE_CANOPY.right, bottom: t.y - t.deep / 2 + CANOPY_LIFT, top: TERRACE_CANOPY.top })
}

/** How far into the shade a point of the table is, in metres across the
 *  edge, before the edge is made ragged: under zero, out of it. */
export function canopyDepth(x: number, y: number): number {
  const { through, slope, bend } = TERRACE_CANOPY
  const past = Math.max(0, x - bend.at)
  const edge = through.y + slope * (x - through.x) - bend.by * past * past
  const steep = slope - 2 * bend.by * past
  return (edge - y) / Math.sqrt(1 + steep * steep)
}

/**
 * The tree's shade as a mask (white, its strength in alpha, the picture's
 * top row at the bounds' top): the leaves' mass below a ragged line across
 * the table, thinner and broken toward its edge, with sun flecks through it,
 * each drawn out along the way the sun falls, as long as the sun is low
 * (`fall`, a unit way across the table; `long`, how much longer than wide).
 */
export function paintCanopy(fall: { readonly x: number; readonly y: number }, long: number, size = TERRACE_PICTURE_SIZE, seed = CANOPY_SEED): Uint8Array {
  const random = seeded(seed)
  const box = canopyBounds()
  const wide = box.right - box.left, tall = box.top - box.bottom
  const { ragged, soft } = TERRACE_CANOPY
  const lobes = wrapNoise(size, 5, 5, random), leaves = wrapNoise(size, 16, 16, random), body = wrapCloud(size, 6, 2, random)
  const mass = new Float32Array(size * size)
  const xAt = (i: number): number => box.left + ((i + 0.5) / size) * wide
  const yAt = (j: number): number => box.top - ((j + 0.5) / size) * tall
  for (let j = 0; j < size; j++) {
    const y = yAt(j)
    for (let i = 0; i < size; i++) {
      const n = j * size + i, x = xAt(i)
      const into = canopyDepth(x, y) + (lobes[n]! - 0.5) * 2 * ragged + (leaves[n]! - 0.5) * ragged * 0.5
      // Clear of the picture's own top and right, so it never ends in a line.
      const kept = smooth(0, 0.05, box.top - y) * smooth(0, 0.05, box.right - x)
      mass[n] = smooth(-soft, soft, into) * (0.78 + 0.22 * body[n]!) * kept
    }
  }
  // The flecks: small images of the sun through gaps in the leaves, a few
  // together where the leaves part, each a little longer the way the sun
  // falls, never so long it reads as a streak.
  const lit = new Float32Array(size * size)
  const length = Math.hypot(fall.x, fall.y)
  const way = length > 1e-9 ? { x: fall.x / length, y: fall.y / length } : { x: 0, y: -1 }
  const stretch = Math.max(1, Math.min(TERRACE_CANOPY.longest, long))
  const { least, most } = TERRACE_CANOPY.fleck
  const spot = (cx: number, cy: number, r: number): void => {
    const reach = r * stretch
    const i0 = Math.max(0, Math.floor(((cx - reach - box.left) / wide) * size)), i1 = Math.min(size - 1, Math.ceil(((cx + reach - box.left) / wide) * size))
    const j0 = Math.max(0, Math.floor(((box.top - cy - reach) / tall) * size)), j1 = Math.min(size - 1, Math.ceil(((box.top - cy + reach) / tall) * size))
    for (let j = j0; j <= j1; j++) {
      const dy = yAt(j) - cy
      for (let i = i0; i <= i1; i++) {
        const dx = xAt(i) - cx
        const along = (dx * way.x + dy * way.y) / reach, aside = (dx * -way.y + dy * way.x) / r
        const q = Math.sqrt(along * along + aside * aside)
        if (q >= 1) continue
        const n = j * size + i
        lit[n] = Math.max(lit[n]!, 1 - smooth(0.5, 1, q))
      }
    }
  }
  for (let gap = 0, tries = 0; gap < TERRACE_CANOPY.gaps && tries < TERRACE_CANOPY.gaps * 40; tries++) {
    const gx = box.left + random() * wide, gy = box.bottom + random() * tall
    const deep = canopyDepth(gx, gy)
    if (deep < 0 || random() > 2 ** (-deep / TERRACE_CANOPY.thin)) continue
    gap++
    const many = 1 + Math.floor(random() * TERRACE_CANOPY.perGap)
    for (let f = 0; f < many; f++) {
      const cx = gx + (random() - 0.5) * TERRACE_CANOPY.spread, cy = gy + (random() - 0.5) * TERRACE_CANOPY.spread
      if (canopyDepth(cx, cy) < 0.03) continue
      spot(cx, cy, least + (most - least) * random() ** 1.6)
    }
  }
  const full = toNumber(MAP_DATA.full)
  const out = new Uint8Array(size * size * 4)
  for (let n = 0; n < size * size; n++) {
    const at = n * 4
    out[at] = (full >> 16) & 255; out[at + 1] = (full >> 8) & 255; out[at + 2] = full & 255
    out[at + 3] = byte(mass[n]! * (1 - lit[n]! * 0.92) * 255)
  }
  return out
}

// ── kept for the page ─────────────────────────────────────────────────

type Kind = 'stone' | 'paving' | 'canopy'
/** The pictures painted so far, as the screen shows them, by what they are
 *  and what they were painted for; and the stone's and the tiles' own
 *  colours and relief, painted a step before they are lit. */
const kept = new Map<string, Uint8Array>()
const unlit = new Map<string, TerracePicture>()

/** What a picture is painted for: the look's colours and the setting's light. */
function keyOf(kind: Kind, look: Look, room: DecorSettingRecord): string {
  return `${kind}|${JSON.stringify(look)}|${JSON.stringify(room.light)}|${room.exposure}`
}

/** The stone's or the tiles' own colours and relief, painted once. */
function unlitOf(kind: 'stone' | 'paving', look: Look): TerracePicture {
  const key = `${kind}|${JSON.stringify(look)}`
  const found = unlit.get(key)
  if (found) return found
  const made = kind === 'stone' ? paintStone(look) : paintPaving(look)
  unlit.set(key, made)
  return made
}

/** A picture as the screen shows it, painted once for a look and a light. */
function paint(kind: Kind, look: Look, room: DecorSettingRecord): Uint8Array {
  const key = keyOf(kind, look, room)
  const found = kept.get(key)
  if (found) return found
  let made: Uint8Array
  if (kind === 'canopy') {
    // The sun's flecks are as much longer than wide as the sun is low.
    const sun = unitToward(room.light.key.from)
    made = paintCanopy(lightRig(room, look).fall(1), 1 / Math.max(0.2, sun.z))
  } else {
    const light = bakeOf(room.light, look, room.exposure)
    made = kind === 'stone'
      ? bake(unlitOf('stone', look), STONE_SPAN / TERRACE_STONE_SIZE, STONE_DEPTH, light)
      : bake(unlitOf('paving', look), (TERRACE_PAVING.tile * TERRACE_PAVING.across) / TERRACE_PICTURE_SIZE, PAVING_DEPTH, light)
  }
  kept.set(key, made)
  // Lit, its own colours are not needed again.
  if (kind !== 'canopy') unlit.delete(`${kind}|${JSON.stringify(look)}`)
  return made
}

/** Whether a picture is already painted for this look and light. */
export const terracePainted = (kind: Kind, look: Look, room: DecorSettingRecord): boolean => kept.has(keyOf(kind, look, room))

// ── shapes ────────────────────────────────────────────────────────────

/** A part of a plane: its left, bottom, right and top. */
interface Rect { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

/**
 * Flat rectangles facing the viewer, as one shape. With a `span`, each
 * corner's picture coordinate is where it lies on the plane (a picture
 * `span` across, its top row up the room), so a repeating picture runs on
 * unbroken from one to the next; with a `frame` instead, the picture lies
 * once over the frame and each rectangle shows its own part of it; with
 * neither, each holds its picture once.
 */
function plates(rects: readonly Rect[], span?: number, frame?: Rect): LatheArrays {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = []
  for (const { x0, y0, x1, y1 } of rects) {
    const at = positions.length / 3
    const corners = [[x0, y1], [x1, y1], [x0, y0], [x1, y0]] as const
    for (const [x, y] of corners) {
      positions.push(x, y, 0)
      normals.push(0, 0, 1)
      if (span) uvs.push(x / span, -y / span)
      else if (frame) uvs.push((x - frame.x0) / (frame.x1 - frame.x0), (frame.y1 - y) / (frame.y1 - frame.y0))
      else uvs.push((x - x0) / (x1 - x0), (y1 - y) / (y1 - y0))
    }
    indices.push(at, at + 2, at + 1, at + 1, at + 2, at + 3)
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}

/** The terrace's tiles round the table: four strips framing its footprint,
 *  so nothing is drawn where the table hides it. */
export function pavingStrips(): readonly Rect[] {
  const t = TERRACE_TABLE, reach = TERRACE_PAVING.reach / 2
  const left = t.x - t.wide / 2 + PAVING_UNDER, right = t.x + t.wide / 2 - PAVING_UNDER
  const bottom = t.y - t.deep / 2 + PAVING_UNDER, top = t.y + t.deep / 2 - PAVING_UNDER
  const x0 = t.x - reach, x1 = t.x + reach, y0 = t.y - reach, y1 = t.y + reach
  return Object.freeze([
    { x0, y0, x1: left, y1 },
    { x0: right, y0, x1, y1 },
    { x0: left, y0: top, x1: right, y1 },
    { x0: left, y0, x1: right, y1: bottom },
  ])
}

/** How many strips the shade is drawn in: each reaches only as high as the
 *  shade can, so nothing is laid over the stone where no leaf falls. */
const CANOPY_STRIPS = 12

/** The tree's shade on the table, as strips side by side across its
 *  picture, each from the picture's foot to as high as the shade reaches
 *  over it at its most ragged, and a centimetre more. */
export function canopyStrips(): readonly Rect[] {
  const box = canopyBounds()
  const reach = TERRACE_CANOPY.soft + 1.25 * TERRACE_CANOPY.ragged
  const wide = (box.right - box.left) / CANOPY_STRIPS
  /** The highest the shade may reach at `x`: where its depth, at its most ragged, runs out. */
  const highest = (x: number): number => {
    let low = box.bottom, high = box.top + 1
    for (let n = 0; n < 40; n++) { const mid = (low + high) / 2; if (canopyDepth(x, mid) > -reach) low = mid; else high = mid }
    return low
  }
  const strips: Rect[] = []
  for (let n = 0; n < CANOPY_STRIPS; n++) {
    const x0 = box.left + n * wide, x1 = n === CANOPY_STRIPS - 1 ? box.right : x0 + wide
    let top = box.bottom
    for (let k = 0; k <= 8; k++) top = Math.max(top, highest(x0 + ((x1 - x0) * k) / 8))
    top = Math.min(box.top, top + 0.01)
    if (top > box.bottom) strips.push({ x0, y0: box.bottom, x1, y1: top })
  }
  return Object.freeze(strips)
}

// ── making ────────────────────────────────────────────────────────────

/** A picture as a texture: repeating, or (a mask) not. Seen from straight
 *  above, it needs no anisotropic filtering. */
function pictureTexture(pixi: DecorContext['pixi'], bytes: Uint8Array, size: number, repeat = true): Texture {
  return new pixi.Texture({
    source: new pixi.BufferImageSource({
      resource: bytes,
      width: size,
      height: size,
      format: 'rgba8unorm',
      autoGenerateMipmaps: true,
      scaleMode: 'linear',
      mipmapFilter: 'linear',
      addressMode: repeat ? 'repeat' : 'clamp-to-edge',
    }),
  })
}

/** The terrace, made: a scenery, what its pictures will hold in memory once
 *  painted, and how many triangles it draws, for the bench's counts. */
export type TerraceScenery = DecorScenery & {
  readonly textureBytes: number
  readonly triangles: number
  update(seconds?: number, time?: number): void
}

/** The camera of the room a node hangs in: the room's own, a child of its root. */
function cameraOf(node: P.Container3D, p3d: DecorContext['p3d']): (P.Container3D & { far?: number }) | null {
  const Camera = (p3d as { Camera3D?: abstract new (...args: never[]) => unknown }).Camera3D
  if (!Camera) return null
  const found = (node.parent?.children ?? []).find(child => child instanceof Camera)
  return (found as (P.Container3D & { far?: number }) | undefined) ?? null
}

/**
 * How far the scenery is drawn from the camera's eye, as a factor: the stone
 * then lies `TERRACE_CLEAR` under the room's plane, the eye `eye` world units
 * over it, never nearer than it was made and never past the camera's far
 * plane (`far`, when it has one).
 */
export function terraceAway(eye: number, far?: number): number {
  const u = WORLD_PER_METRE, t = TERRACE_TABLE
  if (!(eye > 0)) return 1
  const stone = eye - t.top * u
  let k = Math.max(1, (eye + TERRACE_CLEAR * u) / stone)
  const floor = eye - (t.top - t.tall) * u
  if (far !== undefined && Number.isFinite(far) && far > 0) k = Math.min(k, Math.max(1, (far * 0.95) / floor))
  return k
}

/**
 * Make the table and the terrace for a room lit as `room` is. The node
 * holds the tiles, the table's shadow on them, and the table with the tree's
 * shade on it; `update` paints what is not yet painted, a picture a step,
 * and draws it all away from the camera's eye; `dispose` lets every
 * geometry, material, picture and mask go, and a second call does nothing.
 */
export function makeTerraceScenery(context: DecorContext, room: DecorSettingRecord): TerraceScenery {
  const { pixi, p3d } = context
  const look = lookWith(room.look)
  const light = bakeOf(room.light, look, room.exposure)
  const owned = new Owned()
  const made: MadeMaterial[] = []
  const shadows: ContactShadow[] = []
  const later: (() => void)[] = []
  const standIns = new Set<P.BaseMaterial3D>()
  const node = new p3d.Container3D()
  node.label = 'terrace'
  node.eventMode = 'none'
  node.scale.set(WORLD_PER_METRE, WORLD_PER_METRE, WORLD_PER_METRE)
  let gone = false
  let textureBytes = 0
  let triangles = 0
  let steps = 0

  const dispose = (): void => {
    if (gone) return
    gone = true
    later.length = 0
    try { owned.release(node) } catch { /* already gone */ }
    for (const standIn of standIns) { try { standIn.destroy() } catch { /* already gone */ } }
    standIns.clear()
    for (const material of made.splice(0)) { try { material.destroy() } catch { /* already gone */ } }
    for (const shadow of shadows.splice(0)) { try { shadow.destroy() } catch { /* already gone */ } }
  }

  /** A mesh in the scenery, drawn and never picked. */
  const mesh = (geometry: P.Geometry3D, material: P.BaseMaterial3D, parent: P.Container3D = node): P.Mesh3D => {
    const one = new p3d.Mesh3D({ geometry, material, parent, castShadow: false, receiveShadow: false })
    one.eventMode = 'none'
    return one
  }
  /** A surface lit as it was painted: its picture once it is painted, its
   *  own colour lit flat until then. */
  const surface = (kind: 'stone' | 'paving', arrays: LatheArrays, plain: string, size: number, parent: P.Container3D): P.Mesh3D => {
    const geometry = owned.thing(new p3d.Geometry3D(arrays))
    triangles += arrays.indices.length / 3
    textureBytes += mapBytes(size)
    const pictured = (): P.BaseMaterial3D => {
      const picture = owned.texture(pictureTexture(pixi, paint(kind, look, room), size))
      return owned.thing(new p3d.FlatMaterial({ baseColor: toNumber(MAP_DATA.full), baseColorTexture: picture, fog: false }))
    }
    if (terracePainted(kind, look, room)) return mesh(geometry, pictured(), parent)
    const standIn = new p3d.FlatMaterial({ baseColor: bakeFlat(plain, light), fog: false })
    standIns.add(standIn)
    const one = mesh(geometry, standIn, parent)
    // Its own colours on one step, lit and shown on the next: no step paints for long.
    later.push(() => { if (!terracePainted(kind, look, room)) unlitOf(kind, look) })
    later.push(() => {
      one.material = pictured()
      standIns.delete(standIn)
      try { standIn.destroy() } catch { /* already gone */ }
    })
    return one
  }

  /** Draw it all away from the camera's eye, so it lies under anything in the room. */
  const stand = (): void => {
    const camera = cameraOf(node, p3d)
    if (!camera) return
    const eye = camera.position
    const k = terraceAway(eye.z, camera.far)
    const scale = WORLD_PER_METRE * k
    node.scale.set(scale, scale, scale)
    node.position.set(eye.x * (1 - k), eye.y * (1 - k), eye.z * (1 - k))
  }

  try {
    const table = TERRACE_TABLE
    const floor = table.top - table.tall

    // The tiles, all round and far beyond the table, and none under it.
    const tiles = surface('paving', plates(pavingStrips(), TERRACE_PAVING.tile * TERRACE_PAVING.across), pavingColours(look).clay, TERRACE_PICTURE_SIZE, node)
    tiles.label = 'terrace:paving'
    tiles.position.set(0, 0, floor)

    // Under the table the sky is shut out: the kit's contact shadow of its
    // footprint, soft and faint, darkens the tiles round its foot and leans
    // the way the sun throws everything.
    const rig = lightRig(room, look)
    const under = makeContactShadow(context, rig, { width: table.wide, depth: table.deep, lift: table.tall, level: 'contact', round: false })
    shadows.push(under)
    textureBytes += under.textureBytes
    triangles += 2 * under.layers.length
    under.node.position.set(table.x, table.y, floor + 0.01)
    node.addChild(under.node)

    // The table's shadow on the tiles: its top's, carried off by its height
    // the way the setting's sun throws it, soft at the edge.
    const fall = rig.fall(table.tall)
    const soft = TERRACE_TABLE_SHADOW.soft
    const shadowWide = table.wide + 2 * soft, shadowDeep = table.deep + 2 * soft
    const maskSize = SHADOW_MASK_SIZE.high
    const mask = owned.texture(pictureTexture(pixi, paintShadowMask(maskSize, { x: table.wide / shadowWide, y: table.deep / shadowDeep }, false), maskSize, false))
    textureBytes += mapBytes(maskSize)
    const shade = owned.thing(new p3d.FlatMaterial({
      baseColor: toNumber(look.shadow), baseColorTexture: mask, alphaMode: 'blend', alpha: TERRACE_TABLE_SHADOW.alpha, fog: false,
    }))
    const cast = mesh(owned.thing(new p3d.Geometry3D(plates([{ x0: -shadowWide / 2, y0: -shadowDeep / 2, x1: shadowWide / 2, y1: shadowDeep / 2 }]))), shade)
    triangles += 2
    cast.label = 'terrace:shadow'
    cast.position.set(table.x + fall.x, table.y + fall.y, floor + 0.02)

    // The table: the stone, the teak frame round it, and the tree's shade on both.
    const top = new p3d.Container3D()
    top.label = 'terrace:table'
    top.eventMode = 'none'
    top.position.set(0, 0, table.top)
    node.addChild(top)

    const innerWide = table.wide - 2 * table.frame, innerDeep = table.deep - 2 * table.frame
    const stoneWide = innerWide + 2 * table.under, stoneDeep = innerDeep + 2 * table.under
    const stone = surface('stone', plates([{ x0: table.x - stoneWide / 2, y0: table.y - stoneDeep / 2, x1: table.x + stoneWide / 2, y1: table.y + stoneDeep / 2 }], STONE_SPAN), stoneColours(look).base, TERRACE_STONE_SIZE, top)
    stone.label = 'terrace:stone'

    // The teak: its own colour lit flat until its grain is painted, a step
    // after the stone's (the materials kit paints a wood when it is made).
    const plainTeak = new p3d.FlatMaterial({ baseColor: bakeFlat(MATERIAL_TINT.wood[TERRACE_TEAK], light), fog: false })
    standIns.add(plainTeak)
    // At most a picture of its colour, its relief and its sheen.
    textureBytes += 3 * mapBytes(MATERIAL_MAP_SIZE.high)
    const teakBoards: P.Mesh3D[] = []
    // Four boards, each laid along its own side, its grain along it: the
    // long ones across the whole top, the short ones between them.
    const z = table.proud - table.thick / 2
    const boards: readonly { long: number; x: number; y: number; turned: boolean }[] = [
      { long: table.wide, x: 0, y: table.deep / 2 - table.frame / 2, turned: false },
      { long: table.wide, x: 0, y: -(table.deep / 2 - table.frame / 2), turned: false },
      { long: innerDeep, x: table.wide / 2 - table.frame / 2, y: 0, turned: true },
      { long: innerDeep, x: -(table.wide / 2 - table.frame / 2), y: 0, turned: true },
    ]
    for (const board of boards) {
      const geometry = owned.thing(new p3d.CubeGeometry({ width: board.long, height: table.frame, depth: table.thick }))
      triangles += 12
      const one = mesh(geometry, plainTeak, top)
      one.position.set(table.x + board.x, table.y + board.y, z)
      if (board.turned) one.rotation.z = Math.PI / 2
      teakBoards.push(one)
    }
    later.push(() => {
      const teak = makeMaterial(context, 'wood', { tint: TERRACE_TEAK, repeat: [4, 1], seed: TEAK_SEED })
      made.push(teak)
      for (const one of teakBoards) one.material = teak.material
      standIns.delete(plainTeak)
      try { plainTeak.destroy() } catch { /* already gone */ }
    })

    // The tree's shade, laid over the stone and the frame once its picture is painted.
    const box = canopyBounds()
    const canopy = (): void => {
      const leaves = owned.texture(pictureTexture(pixi, paint('canopy', look, room), TERRACE_PICTURE_SIZE, false))
      const material = owned.thing(new p3d.FlatMaterial({
        baseColor: toNumber(look.shadow), baseColorTexture: leaves, alphaMode: 'blend', alpha: TERRACE_CANOPY.alpha, fog: false,
      }))
      const strips = canopyStrips()
      const one = mesh(owned.thing(new p3d.Geometry3D(plates(strips, undefined, { x0: box.left, y0: box.bottom, x1: box.right, y1: box.top }))), material, top)
      one.label = 'terrace:canopy'
      one.position.set(0, 0, CANOPY_LIFT)
    }
    textureBytes += mapBytes(TERRACE_PICTURE_SIZE)
    triangles += 2 * canopyStrips().length
    if (terracePainted('canopy', look, room)) canopy()
    else later.push(canopy)
  } catch (error) {
    dispose()
    throw error
  }

  return {
    node,
    textureBytes,
    triangles,
    update(): void {
      if (gone) return
      steps++
      if (steps >= TERRACE_PAINT_STEP && later.length) later.shift()!()
      stand()
    },
    dispose,
  }
}
