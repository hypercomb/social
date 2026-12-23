// @vitest-environment node
//
// scripts/journal-harness/measures.spec.ts
//
// Every measure, on images made by hand whose answer is known before the
// function runs: V1 (light), V2 (legible), V7 (smoke), V12 (frame budget) and
// the static counts.

import { describe, expect, it } from 'vitest'
import {
  changedBox, contrastRatio, countsUnread, frameBudget, legible, light, luminanceOf, luminances, relativeBudget,
  sceneCounts, smoke, staticCounts,
} from './measures.js'
import { blank, fillBox, type Raster, type Rgba } from './raster.js'
import type { ArtifactTally } from './wire.js'

const grey = (value: number): Rgba => [value, value, value, 255]
const L = (value: number): number => luminanceOf(value, value, value)

/** A flat picture with one flat patch on it. */
function patched(width: number, height: number, ground: Rgba, patch?: { x: number; y: number; width: number; height: number; fill: Rgba }): Raster {
  const raster = blank(width, height, ground)
  if (patch) fillBox(raster, patch, patch.fill)
  return raster
}

describe('luminance', () => {
  it('is WCAG relative luminance: 0 for black, 1 for white, linear in between', () => {
    expect(luminanceOf(0, 0, 0)).toBe(0)
    expect(luminanceOf(255, 255, 255)).toBeCloseTo(1, 6)
    expect(luminanceOf(255, 0, 0)).toBeCloseTo(0.2126, 6)
    expect(luminanceOf(0, 255, 0)).toBeCloseTo(0.7152, 6)
    expect(luminanceOf(0, 0, 255)).toBeCloseTo(0.0722, 6)
    // Half-way grey is far darker than half: sRGB is not linear.
    expect(L(128)).toBeCloseTo(0.2159, 3)
  })

  it('gives WCAG contrast: 21 to 1 for black on white, 1 to 1 for a colour on itself', () => {
    expect(contrastRatio(0, 1)).toBeCloseTo(21, 6)
    expect(contrastRatio(1, 0)).toBeCloseTo(21, 6)
    expect(contrastRatio(0.3, 0.3)).toBe(1)
    // The plan's loud ink on its plate: #31241a on #fffdf7.
    expect(contrastRatio(luminanceOf(0x31, 0x24, 0x1a), luminanceOf(0xff, 0xfd, 0xf7))).toBeGreaterThan(14)
  })

  it('reads a box of a picture, row by row, cut to the picture', () => {
    const picture = patched(4, 4, grey(0), { x: 2, y: 2, width: 2, height: 2, fill: grey(255) })
    expect(luminances(picture).length).toBe(16)
    const inside = luminances(picture, { x: 1, y: 2, width: 10, height: 1 })
    expect(inside.length).toBe(3)
    expect([...inside].map(v => Math.round(v))).toEqual([0, 1, 1])
  })
})

describe('V1 light', () => {
  it('reports the median luminance and the share of near-black pixels', () => {
    // Three quarters light, one quarter black.
    const picture = patched(8, 8, grey(200), { x: 0, y: 0, width: 8, height: 2, fill: grey(0) })
    const measure = light(picture)
    expect(measure.median).toBeCloseTo(L(200), 6)
    expect(measure.darkShare).toBe(0.25)
    expect(measure.pixels).toBe(64)
    expect(measure.darkUnder).toBe(0.05)
  })

  it('counts as dark only what is under the line', () => {
    // sRGB 63 is just under 0.05; sRGB 64 is just over.
    expect(L(63)).toBeLessThan(0.05)
    expect(L(64)).toBeGreaterThan(0.05)
    expect(light(blank(4, 4, grey(63))).darkShare).toBe(1)
    expect(light(blank(4, 4, grey(64))).darkShare).toBe(0)
  })

  it('reads today\'s dim room as dim, and a daylight desk as light', () => {
    const dim = light(patched(10, 10, [18, 11, 7, 255], { x: 3, y: 3, width: 3, height: 3, fill: [230, 200, 150, 255] }))
    expect(dim.median).toBeLessThan(0.01)
    expect(dim.darkShare).toBe(0.91)
    const day = light(patched(10, 10, [248, 243, 232, 255], { x: 3, y: 3, width: 2, height: 2, fill: [49, 36, 26, 255] }))
    expect(day.median).toBeGreaterThan(0.55)
    expect(day.darkShare).toBe(0.04)
  })

  it('has nothing to say about an empty picture', () => {
    expect(light(blank(0, 0)).pixels).toBe(0)
    expect(Number.isNaN(light(blank(0, 0)).median)).toBe(true)
  })
})

describe('V2 legible', () => {
  // A page: paper, with strokes of ink on one row in twenty.
  const page = (paper: number, ink: number): Raster => {
    const raster = blank(40, 40, grey(paper))
    for (const y of [5, 25]) fillBox(raster, { x: 4, y, width: 32, height: 1 }, grey(ink))
    return raster
  }
  const whole = { x: 0, y: 0, width: 40, height: 40 }

  it('measures dark ink on a light ground', () => {
    const measure = legible(page(240, 30), whole)
    expect(measure.polarity).toBe('dark-on-light')
    expect(measure.ground).toBeCloseTo(L(240), 6)
    expect(measure.ink).toBeCloseTo(L(30), 6)
    expect(measure.ratio).toBeCloseTo(contrastRatio(L(30), L(240)), 6)
    expect(measure.ratio).toBeGreaterThan(4.5)
  })

  it('measures light ink on a dark ground', () => {
    const measure = legible(page(20, 230), whole)
    expect(measure.polarity).toBe('light-on-dark')
    expect(measure.ratio).toBeCloseTo(contrastRatio(L(230), L(20)), 6)
  })

  it('finds faint writing faint', () => {
    // An invitation at half strength: mid-brown on parchment.
    const measure = legible(page(225, 170), whole)
    expect(measure.ratio).toBeLessThan(3)
    expect(measure.ratio).toBeGreaterThan(1.2)
  })

  it('answers 1 for a page with nothing written on it', () => {
    expect(legible(blank(10, 10, grey(200)), { x: 0, y: 0, width: 10, height: 10 }).ratio).toBe(1)
  })

  it('looks only inside its box', () => {
    const picture = blank(60, 60, grey(0))
    // The page sits in the middle of a black frame.
    const inner = page(240, 30)
    for (let y = 0; y < 40; y++) picture.data.set(inner.data.subarray(y * 160, (y + 1) * 160), ((y + 10) * 60 + 10) * 4)
    const measure = legible(picture, { x: 10, y: 10, width: 40, height: 40 })
    expect(measure.ratio).toBeCloseTo(contrastRatio(L(30), L(240)), 6)
    expect(measure.pixels).toBe(1600)
  })

  it('takes the ink from the cores of the strokes, not their soft edges', () => {
    const raster = page(240, 30)
    // Softened edges: a row of mid-grey above and below each stroke.
    for (const y of [4, 6, 24, 26]) fillBox(raster, { x: 4, y, width: 32, height: 1 }, grey(140))
    const measure = legible(raster, whole)
    expect(measure.ink).toBeCloseTo(L(30), 6)
  })

  it('has nothing to say about a box that is off the picture', () => {
    const measure = legible(blank(4, 4, grey(9)), { x: 10, y: 10, width: 2, height: 2 })
    expect(measure.pixels).toBe(0)
    expect(Number.isNaN(measure.ratio)).toBe(true)
  })
})

describe('V7 smoke', () => {
  const room: Rgba = [18, 11, 7, 255]
  const plume = { x: 6, y: 2, width: 4, height: 8 }
  const off = blank(20, 20, room)
  const on = patched(20, 20, room, { ...plume, fill: [120, 124, 130, 255] })
  const lift = luminanceOf(120, 124, 130) - luminanceOf(18, 11, 7)

  it('finds the plume\'s box from the two stills', () => {
    expect(changedBox(on, off)).toEqual(plume)
  })

  it('measures what the smoke does to the luminance inside the box', () => {
    const measure = smoke(on, off, plume)
    expect(measure.mean).toBeCloseTo(lift, 6)
    expect(measure.signed).toBeCloseTo(lift, 6)
    expect(measure.changedShare).toBe(1)
    expect(measure.meanWhereChanged).toBeCloseTo(lift, 6)
    expect(measure.pixels).toBe(32)
  })

  it('thins out over a box larger than the plume', () => {
    // The plume covers 32 of the 400 pixels.
    const measure = smoke(on, off, { x: 0, y: 0, width: 20, height: 20 })
    expect(measure.mean).toBeCloseTo((lift * 32) / 400, 6)
    expect(measure.changedShare).toBeCloseTo(0.08, 6)
    expect(measure.meanWhereChanged).toBeCloseTo(lift, 6)
  })

  it('says a smoke that darkens darkens', () => {
    const day = blank(8, 8, [248, 243, 232, 255])
    const smoky = patched(8, 8, [248, 243, 232, 255], { x: 0, y: 0, width: 8, height: 8, fill: [205, 205, 205, 255] })
    const measure = smoke(smoky, day, { x: 0, y: 0, width: 8, height: 8 })
    expect(measure.signed).toBeLessThan(0)
    expect(measure.mean).toBeCloseTo(-measure.signed, 6)
  })

  it('finds no box and no difference where the smoke changes nothing', () => {
    expect(changedBox(off, off)).toBeNull()
    const measure = smoke(off, off, plume)
    expect(measure.mean).toBe(0)
    expect(measure.changedShare).toBe(0)
    expect(measure.meanWhereChanged).toBe(0)
  })

  it('ignores a change too slight to be smoke when it looks for the box', () => {
    const nearly = patched(20, 20, room, { x: 0, y: 0, width: 1, height: 1, fill: [20, 13, 9, 255] })
    expect(changedBox(nearly, off)).toBeNull()
  })

  it('refuses two stills of different sizes', () => {
    expect(() => smoke(on, blank(10, 10), plume)).toThrow(/differ in size/)
    expect(() => changedBox(on, blank(10, 10))).toThrow(/differ in size/)
  })
})

describe('V12 frame budget', () => {
  it('gives frames a second at the median and the 95th-percentile frame time', () => {
    const steady = frameBudget(Array.from({ length: 120 }, () => 1000 / 60), 900)
    expect(steady.medianFps).toBeCloseTo(60, 6)
    expect(steady.p95FrameMs).toBeCloseTo(1000 / 60, 6)
    expect(steady.firstLitMs).toBe(900)
    expect(steady.frames).toBe(120)
  })

  it('lets one frame in twenty be slow before the 95th percentile moves', () => {
    const fiveSlow = [...Array.from({ length: 95 }, () => 16), ...Array.from({ length: 5 }, () => 40)]
    expect(frameBudget(fiveSlow, null).p95FrameMs).toBe(16)
    const sixSlow = [...Array.from({ length: 94 }, () => 16), ...Array.from({ length: 6 }, () => 40)]
    expect(frameBudget(sixSlow, null).p95FrameMs).toBe(40)
    expect(frameBudget(sixSlow, null).medianFps).toBe(62.5)
  })

  it('drops gaps that are not frames', () => {
    const budget = frameBudget([16, 0, Number.NaN, -3, 16, Infinity], null)
    expect(budget.frames).toBe(2)
    expect(budget.p95FrameMs).toBe(16)
  })

  it('has no numbers for no frames', () => {
    const none = frameBudget([], null)
    expect(none.frames).toBe(0)
    expect(Number.isNaN(none.medianFps)).toBe(true)
    expect(none.firstLitMs).toBeNull()
  })

  it('sets a run against its baseline', () => {
    const before = frameBudget(Array.from({ length: 50 }, () => 20), 1000)
    const after = frameBudget(Array.from({ length: 50 }, () => 25), 1500)
    const relative = relativeBudget(after, before)
    expect(relative.p95FrameMs).toBeCloseTo(1.25, 6)
    expect(relative.medianFps).toBeCloseTo(0.8, 6)
    expect(relative.firstLitMs).toBeCloseTo(1.5, 6)
    expect(relativeBudget(after, frameBudget([20], null)).firstLitMs).toBeNull()
  })

  it('carries the frame counts a ratio rests on, and no verdict', () => {
    const before = frameBudget(Array.from({ length: 40 }, () => 20), 1000)
    const after = frameBudget(Array.from({ length: 16 }, () => 25), 1000)
    const relative = relativeBudget(after, before)
    expect([relative.frames, relative.baselineFrames]).toEqual([16, 40])
    expect(Object.keys(relative).sort()).toEqual(['baselineFrames', 'firstLitMs', 'frames', 'medianFps', 'p95FrameMs'])
  })
})

describe('static counts', () => {
  const tally = (over: Partial<ArtifactTally>): ArtifactTally => ({ name: 'thing', makeMs: 10, meshes: [], textures: [], ...over })

  it('weighs a texture at four bytes a pixel, and a third more with mipmaps', () => {
    const plain = staticCounts(tally({ textures: [{ id: 1, width: 1024, height: 1024, mipmapped: false }] }))
    expect(plain.textureMegabytes).toBe(4)
    const mipped = staticCounts(tally({ textures: [{ id: 1, width: 1024, height: 1024, mipmapped: true }] }))
    expect(mipped.textureMegabytes).toBeCloseTo(16 / 3, 6)
  })

  it('counts a texture once however many surfaces wear it', () => {
    const counts = staticCounts(tally({
      textures: [
        { id: 7, width: 512, height: 512, mipmapped: false },
        { id: 7, width: 512, height: 512, mipmapped: false },
        { id: 8, width: 512, height: 512, mipmapped: false },
      ],
    }))
    expect(counts.textures).toBe(2)
    expect(counts.textureMegabytes).toBe(2)
  })

  it('counts a triangle for every three indices, or every three vertices with no index', () => {
    const counts = staticCounts(tally({
      meshes: [{ indices: 36, vertices: 24 }, { indices: 0, vertices: 9 }, { indices: 7, vertices: 100 }],
    }))
    expect(counts.triangles).toBe(12 + 3 + 2)
    expect(counts.meshes).toBe(3)
    expect(counts.makeMs).toBe(10)
    expect(counts.name).toBe('thing')
  })

  it('adds a scene up, counting a shared texture once', () => {
    const shared = { id: 1, width: 1024, height: 1024, mipmapped: false }
    const scene = sceneCounts([
      tally({ name: 'cigar', makeMs: 200, meshes: [{ indices: 300, vertices: 0 }], textures: [shared, { id: 2, width: 1024, height: 512, mipmapped: false }] }),
      tally({ name: 'scroll', makeMs: 50, meshes: [{ indices: 600, vertices: 0 }], textures: [shared] }),
    ])
    expect(scene.name).toBe('scene')
    expect(scene.triangles).toBe(300)
    expect(scene.textureMegabytes).toBe(6)
    expect(scene.makeMs).toBe(250)
  })
})

describe('tallies that were not read', () => {
  const tally = (over: Partial<ArtifactTally>): ArtifactTally => ({ name: 'thing', makeMs: 10, meshes: [], textures: [], ...over })
  const paper = { id: 1, width: 512, height: 512, mipmapped: false }

  it('says nothing of a scene that weighs what it should', () => {
    expect(countsUnread([
      tally({ name: 'cigar', meshes: [{ indices: 300, vertices: 120 }], textures: [paper] }),
      tally({ name: 'seal', meshes: [{ indices: 0, vertices: 9 }] }),
    ])).toEqual([])
    // Nothing on show: nothing to have read.
    expect(countsUnread([])).toEqual([])
  })

  it('notices meshes with no triangle: the index and vertex counts were not read', () => {
    const signs = countsUnread([
      tally({ name: 'cigar', meshes: [{ indices: 0, vertices: 0 }, { indices: 0, vertices: 0 }], textures: [paper] }),
      tally({ name: 'scroll', meshes: [{ indices: 36, vertices: 24 }], textures: [paper] }),
    ])
    expect(signs).toEqual(['cigar has 2 meshes and no triangle'])
  })

  it('notices a scene with meshes and no texture, or textures with no size', () => {
    expect(countsUnread([tally({ name: 'cigar', meshes: [{ indices: 36, vertices: 24 }] })]))
      .toEqual(['the scene has 1 mesh and no texture'])
    expect(countsUnread([tally({ meshes: [{ indices: 36, vertices: 24 }], textures: [{ id: 4, width: 0, height: 0, mipmapped: false }, paper] })]))
      .toEqual(['1 of the scene\'s 2 textures have no size'])
  })

  it('notices artifacts on show with no mesh under any of them', () => {
    expect(countsUnread([tally({ name: 'cigar' }), tally({ name: 'scroll' })]))
      .toEqual(['no mesh was found under any of the 2 artifacts on show'])
  })
})
