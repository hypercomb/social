// scripts/journal-harness/measures.ts
//
// THE MEASURES (documentation/cigar-journal-master-plan.md 7.8 and CT10).
// Each is a pure function over a still, or over numbers the page reported:
// no browser, no file, no clock. The thresholds they are held to are data in
// rubric.ts; nothing here passes or fails anything.
//
// ONE LUMINANCE. Every figure is WCAG relative luminance: sRGB made linear,
// then 0.2126 R + 0.7152 G + 0.0722 B, from 0 (black) to 1 (white). The
// contrast ratio is WCAG's too. The rubric's thresholds are tuned once, at
// G1, against these very functions, so the unit must not change under them.
//
// A still is measured as the participant sees it: laid over its ground first
// (raster.ts `flatten`). A clear pixel has no luminance of its own.

import { clampBox, type Box, type Raster } from './raster.js'
import type { ArtifactTally } from './wire.js'

const LINEAR = (() => {
  const table = new Float32Array(256)
  for (let i = 0; i < 256; i++) {
    const c = i / 255
    table[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return table
})()

/** WCAG relative luminance of one sRGB colour, 0..1. */
export const luminanceOf = (r: number, g: number, b: number): number =>
  0.2126 * LINEAR[r & 0xff]! + 0.7152 * LINEAR[g & 0xff]! + 0.0722 * LINEAR[b & 0xff]!

/** WCAG contrast ratio of two luminances, 1..21. */
export const contrastRatio = (a: number, b: number): number =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/** The luminance of every pixel of a raster, or of a box of it, row by row. */
export function luminances(still: Raster, box?: Box): Float32Array {
  const cut = clampBox(still, box ?? { x: 0, y: 0, width: still.width, height: still.height })
  const out = new Float32Array(cut.width * cut.height)
  let o = 0
  for (let y = cut.y; y < cut.y + cut.height; y++) {
    let i = (y * still.width + cut.x) * 4
    for (let x = 0; x < cut.width; x++, i += 4) out[o++] = luminanceOf(still.data[i]!, still.data[i + 1]!, still.data[i + 2]!)
  }
  return out
}

const sorted = (values: ArrayLike<number>): Float64Array => Float64Array.from(values).sort()

/** The value a given share of the list lies at or below (nearest rank). */
function rank(ordered: ArrayLike<number>, share: number): number {
  if (!ordered.length) return NaN
  const at = Math.min(ordered.length - 1, Math.max(0, Math.ceil(share * ordered.length) - 1))
  return ordered[at]!
}

// ── V1 light ──────────────────────────────────────────────────────────

export interface LightMeasure {
  /** The median luminance of the frame. */
  readonly median: number
  /** The share of pixels darker than `darkUnder`. */
  readonly darkShare: number
  readonly darkUnder: number
  readonly pixels: number
}

/** V1: how light the frame is, and how much of it is nearly black. */
export function light(still: Raster, darkUnder = 0.05): LightMeasure {
  const all = luminances(still)
  let dark = 0
  for (let i = 0; i < all.length; i++) if (all[i]! < darkUnder) dark++
  return {
    median: all.length ? rank(sorted(all), 0.5) : NaN,
    darkShare: all.length ? dark / all.length : NaN,
    darkUnder,
    pixels: all.length,
  }
}

// ── V2 legible ────────────────────────────────────────────────────────

export interface LegibleMeasure {
  /** WCAG contrast of the ink against its ground. */
  readonly ratio: number
  /** The ground: the median luminance in the box. */
  readonly ground: number
  /** The ink: the mean of the `inkShare` of pixels farthest from the ground. */
  readonly ink: number
  readonly polarity: 'dark-on-light' | 'light-on-dark'
  readonly inkShare: number
  readonly pixels: number
}

/**
 * V2: the contrast of text against its ground inside a box.
 *
 * The box must hold the text and the surface it lies on, and little else.
 * The ground is the median luminance (text covers less than half of a line of
 * writing). The ink is the tail of the box farthest from the ground, darker
 * or lighter, averaged over `inkShare` of the pixels: the cores of the
 * strokes, not their softened edges. A box with no text in it answers the
 * contrast of its own grain, which is close to 1.
 */
export function legible(still: Raster, box: Box, inkShare = 0.02): LegibleMeasure {
  const ordered = sorted(luminances(still, box))
  const n = ordered.length
  if (!n) return { ratio: NaN, ground: NaN, ink: NaN, polarity: 'dark-on-light', inkShare, pixels: 0 }
  const ground = rank(ordered, 0.5)
  const tail = Math.max(1, Math.round(n * inkShare))
  let dark = 0, bright = 0
  for (let i = 0; i < tail; i++) { dark += ordered[i]!; bright += ordered[n - 1 - i]! }
  dark /= tail
  bright /= tail
  const darkOnLight = ground - dark >= bright - ground
  const ink = darkOnLight ? dark : bright
  return {
    ratio: contrastRatio(ink, ground),
    ground,
    ink,
    polarity: darkOnLight ? 'dark-on-light' : 'light-on-dark',
    inkShare,
    pixels: n,
  }
}

// ── V7 smoke ──────────────────────────────────────────────────────────

export interface SmokeMeasure {
  /** The mean absolute luminance difference inside the box. */
  readonly mean: number
  /** The mean signed difference: above zero, the smoke lightens. */
  readonly signed: number
  /** The share of the box the smoke changes by more than `changedOver`. */
  readonly changedShare: number
  /** The mean absolute difference over only those changed pixels. */
  readonly meanWhereChanged: number
  readonly changedOver: number
  readonly pixels: number
}

function sameSize(a: Raster, b: Raster): void {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`the two stills differ in size: ${a.width}x${a.height} and ${b.width}x${b.height}`)
  }
}

/** V7: what the smoke does to the picture inside the plume's box, from one
 *  still with the smoke and one without, otherwise the same. */
export function smoke(on: Raster, off: Raster, box: Box, changedOver = 0.01): SmokeMeasure {
  sameSize(on, off)
  const a = luminances(on, box), b = luminances(off, box)
  let sum = 0, signed = 0, changed = 0, changedSum = 0
  for (let i = 0; i < a.length; i++) {
    const d = a[i]! - b[i]!, m = Math.abs(d)
    sum += m
    signed += d
    if (m > changedOver) { changed++; changedSum += m }
  }
  const n = a.length
  return {
    mean: n ? sum / n : NaN,
    signed: n ? signed / n : NaN,
    changedShare: n ? changed / n : NaN,
    meanWhereChanged: changed ? changedSum / changed : 0,
    changedOver,
    pixels: n,
  }
}

/**
 * The plume's box, found from the two stills: the smallest box holding every
 * pixel the smoke changes by more than `changedOver`. Used until an artifact
 * says where its own plume is. Null when the smoke changes nothing.
 */
export function changedBox(on: Raster, off: Raster, changedOver = 0.02): Box | null {
  sameSize(on, off)
  let x0 = on.width, y0 = on.height, x1 = -1, y1 = -1
  for (let y = 0; y < on.height; y++) {
    for (let x = 0; x < on.width; x++) {
      const i = (y * on.width + x) * 4
      const d = luminanceOf(on.data[i]!, on.data[i + 1]!, on.data[i + 2]!) - luminanceOf(off.data[i]!, off.data[i + 1]!, off.data[i + 2]!)
      if (Math.abs(d) <= changedOver) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }
}

// ── V12 frame budget ──────────────────────────────────────────────────

export interface FrameBudget {
  /** Frames a second at the median frame time. */
  readonly medianFps: number
  /** The frame time 95 in 100 frames come in under, in milliseconds. */
  readonly p95FrameMs: number
  /** Milliseconds to the first frame with anything drawn; null if none came. */
  readonly firstLitMs: number | null
  readonly frames: number
}

/** V12's three numbers, from the gaps between animation frames. */
export function frameBudget(frameMs: readonly number[], firstLitMs: number | null): FrameBudget {
  const ordered = sorted(frameMs.filter(ms => Number.isFinite(ms) && ms > 0))
  const median = rank(ordered, 0.5)
  return {
    medianFps: ordered.length ? 1000 / median : NaN,
    p95FrameMs: ordered.length ? rank(ordered, 0.95) : NaN,
    firstLitMs,
    frames: ordered.length,
  }
}

export interface RelativeBudget {
  /** This run's 95th-percentile frame time over the baseline's: above 1 is slower. */
  readonly p95FrameMs: number
  /** This run's median frames a second over the baseline's: under 1 is slower. */
  readonly medianFps: number
  /** This run's first lit frame over the baseline's; null when either is missing. */
  readonly firstLitMs: number | null
  /** How many frames this run timed, and how many the baseline did. With a
   *  few dozen the 95th percentile is nearly the one slowest frame, and its
   *  ratio moves by half between two runs of the same code. */
  readonly frames: number
  readonly baselineFrames: number
}

/**
 * A run against a baseline taken back to back in the same place. This is all
 * a builder's own run is good for: about a hundred agents share the machine
 * and a headless browser has no GPU, so the frame times themselves mean
 * nothing outside the Integrator's bench lane (plan 5.3). It is a ratio to be
 * read beside its frame counts, never a verdict: BENCH is passed or failed
 * only in that lane.
 */
export function relativeBudget(now: FrameBudget, baseline: FrameBudget): RelativeBudget {
  return {
    p95FrameMs: now.p95FrameMs / baseline.p95FrameMs,
    medianFps: now.medianFps / baseline.medianFps,
    firstLitMs: now.firstLitMs !== null && baseline.firstLitMs ? now.firstLitMs / baseline.firstLitMs : null,
    frames: now.frames,
    baselineFrames: baseline.frames,
  }
}

// ── static counts ─────────────────────────────────────────────────────

export interface StaticCounts {
  readonly name: string
  /** Texture memory at full size, with a third more where there are mipmaps. */
  readonly textureMegabytes: number
  readonly triangles: number
  /** Milliseconds its `make` took, where it was made. Relative, like V12. */
  readonly makeMs: number
  readonly textures: number
  readonly meshes: number
}

type Texture = ArtifactTally['textures'][number]

const textureBytes = (texture: Texture): number =>
  texture.width * texture.height * 4 * (texture.mipmapped ? 4 / 3 : 1)

/** One texture source counted once, however many surfaces wear it. */
const distinct = (textures: readonly Texture[]): Texture[] =>
  [...new Map(textures.map(texture => [texture.id, texture])).values()]

/** An indexed mesh draws a triangle for every three indices; one with no
 *  index draws one for every three vertices. */
const trianglesOf = (mesh: ArtifactTally['meshes'][number]): number =>
  Math.floor((mesh.indices > 0 ? mesh.indices : mesh.vertices) / 3)

/** One artifact's texture megabytes, triangles and make time. */
export function staticCounts(tally: ArtifactTally): StaticCounts {
  const textures = distinct(tally.textures)
  return {
    name: tally.name,
    textureMegabytes: textures.reduce((sum, texture) => sum + textureBytes(texture), 0) / (1024 * 1024),
    triangles: tally.meshes.reduce((sum, mesh) => sum + trianglesOf(mesh), 0),
    makeMs: tally.makeMs,
    textures: textures.length,
    meshes: tally.meshes.length,
  }
}

/** The whole scene: a texture two artifacts share is counted once. */
export function sceneCounts(tallies: readonly ArtifactTally[]): StaticCounts {
  return staticCounts({
    name: 'scene',
    makeMs: tallies.reduce((sum, tally) => sum + tally.makeMs, 0),
    meshes: tallies.flatMap(tally => tally.meshes),
    textures: tallies.flatMap(tally => tally.textures),
  })
}

/**
 * The signs that the tallies were not read, in words; empty when they were.
 *
 * A tally is read off the 3D library's own fields from outside
 * (scene-walk.ts), and a field that is not there reads as nothing. So if the
 * library renames one, an artifact weighs nothing and is inside every budget.
 * A scene that came up and weighs nothing is not light: it is unread. These
 * are told apart here, and the driver reports each as a problem with the
 * capture, so the budget check cannot go green that way.
 */
export function countsUnread(tallies: readonly ArtifactTally[]): string[] {
  if (!tallies.length) return []
  const signs: string[] = []
  const meshes = tallies.reduce((sum, tally) => sum + tally.meshes.length, 0)
  if (!meshes) return [`no mesh was found under any of the ${tallies.length} artifacts on show`]
  for (const tally of tallies) {
    if (tally.meshes.length && staticCounts(tally).triangles === 0) {
      signs.push(`${tally.name} has ${tally.meshes.length} mesh${tally.meshes.length === 1 ? '' : 'es'} and no triangle`)
    }
  }
  const textures = distinct(tallies.flatMap(tally => tally.textures))
  if (!textures.length) signs.push(`the scene has ${meshes} mesh${meshes === 1 ? '' : 'es'} and no texture`)
  else {
    const sizeless = textures.filter(texture => !(texture.width > 0 && texture.height > 0)).length
    if (sizeless) signs.push(`${sizeless} of the scene's ${textures.length} textures have no size`)
  }
  return signs
}
