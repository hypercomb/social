// @vitest-environment node
//
// scripts/journal-harness/report.spec.ts
//
// From a still to a line of the report: the still is laid over the ground the
// page reported, then measured where the page said the page of words is and
// where the smoke changed the frame. Stills here are made by hand.

import { describe, expect, it } from 'vitest'
import { contrastRatio, luminanceOf } from './measures.js'
import { blank, fillBox, type Raster, type Rgba } from './raster.js'
import { counted, measured, noteFor, seen, sheetOf, type CaptureRecord, type RunReport } from './report.js'
import type { ArtifactTally, Boxes } from './wire.js'

const grey = (value: number): Rgba => [value, value, value, 255]
const L = (value: number): number => luminanceOf(value, value, value)

const DAY = 'rgb(248, 243, 232)'
const ROOM = 'radial-gradient(at 50% 55%, rgb(42, 28, 18) 0%, rgb(18, 11, 7) 60%, rgb(7, 4, 3) 100%)'

const boxes = (over: Partial<Boxes> = {}): Boxes => ({
  surface: { width: 200, height: 100 },
  scale: 1,
  artifacts: {},
  pages: {},
  header: null,
  ground: { color: DAY, image: 'none' },
  ...over,
})

/** A clear still with a sheet of paper on it, ruled with ink. */
function stillWithSheet(paper: number, ink: number): Raster {
  const still = blank(200, 100)
  fillBox(still, { x: 50, y: 10, width: 100, height: 80 }, grey(paper))
  for (let y = 20; y < 80; y += 10) fillBox(still, { x: 60, y, width: 80, height: 2 }, grey(ink))
  return still
}

const SHEET = { x: 50, y: 10, width: 100, height: 80 }

describe('a still as it is seen', () => {
  it('is the canvas over the ground the page reported', () => {
    const still = blank(4, 4)
    fillBox(still, { x: 0, y: 0, width: 1, height: 1 }, grey(10))
    const { picture, exact } = seen(still, boxes())
    expect(exact).toBe(true)
    expect([...picture.data.subarray(0, 4)]).toEqual([10, 10, 10, 255])
    expect([...picture.data.subarray(4, 8)]).toEqual([248, 243, 232, 255])
  })

  it('is over white when the page reported nothing', () => {
    const { picture } = seen(blank(2, 2), null)
    expect([...picture.data.subarray(0, 4)]).toEqual([255, 255, 255, 255])
  })
})

describe('what a still measures', () => {
  it('V1: a clear still over daylight is light; over today\'s room it is dark', () => {
    const still = stillWithSheet(240, 30)
    const day = measured(still, null, boxes())
    expect(day.light.median).toBeGreaterThan(0.55)
    expect(day.light.verdict).toBe('pass')
    const room = measured(still, null, boxes({ ground: { color: 'rgba(0, 0, 0, 0)', image: ROOM } }))
    expect(room.light.median).toBeLessThan(0.05)
    expect(room.light.darkShare).toBeGreaterThan(0.5)
    expect(room.light.verdict).toBe('fail')
    expect(room.groundExact).toBe(true)
  })

  it('V2: reads the words inside each page the scene reported, the whole of it', () => {
    const still = stillWithSheet(240, 30)
    const m = measured(still, null, boxes({ pages: { scroll: SHEET } }))
    expect(Object.keys(m.legible)).toEqual(['scroll'])
    const text = m.legible.scroll!
    expect(text.box).toEqual(SHEET)
    expect(text.ratio).toBeCloseTo(contrastRatio(L(30), L(240)), 6)
    expect(text.verdict).toBe('pass')
  })

  it('V2: fails faint ink, and has no line for a scene with no page', () => {
    const faint = measured(stillWithSheet(225, 170), null, boxes({ pages: { scroll: SHEET } }))
    expect(faint.legible.scroll!.verdict).toBe('fail')
    expect(measured(stillWithSheet(240, 30), null, boxes()).legible).toEqual({})
  })

  it('V2: follows the page when a still has more pixels than the scene has CSS pixels', () => {
    const still = blank(400, 200)
    fillBox(still, { x: 100, y: 20, width: 200, height: 160 }, grey(240))
    for (let y = 40; y < 160; y += 20) fillBox(still, { x: 120, y, width: 160, height: 4 }, grey(30))
    const m = measured(still, null, boxes({ scale: 2, pages: { scroll: SHEET } }))
    expect(m.legible.scroll!.box).toEqual({ x: 100, y: 20, width: 200, height: 160 })
    expect(m.legible.scroll!.ratio).toBeCloseTo(contrastRatio(L(30), L(240)), 6)
  })

  it('V2: drops a page that is off the still', () => {
    const m = measured(stillWithSheet(240, 30), null, boxes({ pages: { scroll: { x: 500, y: 500, width: 50, height: 50 } } }))
    expect(m.legible).toEqual({})
  })

  it('V7: finds the plume from the smoke-off still and measures inside it', () => {
    const off = stillWithSheet(240, 30)
    const on = stillWithSheet(240, 30)
    // A plume over clear canvas: half-strength grey, so the ground shows through.
    fillBox(on, { x: 10, y: 5, width: 20, height: 40 }, [128, 128, 128, 128])
    const m = measured(on, off, boxes())
    expect(m.smoke).not.toBeNull()
    expect(m.smoke!.box).toEqual({ x: 10, y: 5, width: 20, height: 40 })
    expect(m.smoke!.changedShare).toBe(1)
    // Over daylight a grey plume darkens.
    expect(m.smoke!.signed).toBeLessThan(0)
    expect(m.smoke!.mean).toBeGreaterThan(0.18)
    expect(m.smoke!.verdict).toBe('fail')
  })

  it('V7: says nothing where there is no smoke-off still, or the two are the same', () => {
    const still = stillWithSheet(240, 30)
    expect(measured(still, null, boxes()).smoke).toBeNull()
    expect(measured(still, stillWithSheet(240, 30), boxes()).smoke).toBeNull()
  })

  it('says how much of the canvas is drawn on, and a blank still as blank', () => {
    expect(measured(stillWithSheet(240, 30), null, boxes()).coverage).toBe(0.4)
    expect(measured(blank(20, 10), null, boxes()).coverage).toBe(0)
  })

  it('says when the ground is one it does not paint, unless no ground shows', () => {
    const odd = boxes({ ground: { color: 'rgb(1, 2, 3)', image: 'linear-gradient(rgb(0, 0, 0), rgb(9, 9, 9))' } })
    expect(measured(stillWithSheet(240, 30), null, odd).groundExact).toBe(false)
    expect(measured(blank(20, 10, grey(200)), null, odd).groundExact).toBe(true)
  })
})

describe('what a scene weighs', () => {
  const tallies: ArtifactTally[] = [
    {
      name: 'cigar', makeMs: 600,
      meshes: [{ indices: 30_000, vertices: 0 }],
      textures: [{ id: 1, width: 2048, height: 1024, mipmapped: false }, { id: 2, width: 1024, height: 1024, mipmapped: false }],
    },
    {
      name: 'scroll', makeMs: 80,
      meshes: [{ indices: 90_000, vertices: 0 }],
      textures: [{ id: 2, width: 1024, height: 1024, mipmapped: false }, { id: 3, width: 2048, height: 2048, mipmapped: false }],
    },
  ]

  it('holds each artifact to its own budget and the scene to the scene\'s', () => {
    const c = counted(tallies)
    const cigar = c.artifacts[0]!, scroll = c.artifacts[1]!
    expect([cigar.name, cigar.triangles, cigar.textureMegabytes]).toEqual(['cigar', 10_000, 12])
    expect(cigar.budget.verdict).toBe('pass')
    // The scroll is over an artifact's 20,000 triangles and 10 MB.
    expect([scroll.triangles, scroll.textureMegabytes]).toEqual([30_000, 20])
    expect(scroll.budget).toEqual({ name: 'scroll', verdict: 'fail', over: ['textures 20.0 MB over 10', 'triangles 30000 over 20000'] })
    // The scene counts the texture the two share once: 8 + 4 + 16.
    expect([c.scene.triangles, c.scene.textureMegabytes]).toEqual([40_000, 28])
    expect(c.scene.budget.verdict).toBe('pass')
  })

  it('does not judge make time: that counts only on the bench machine', () => {
    expect(counted(tallies).artifacts[0]!.makeMs).toBe(600)
    expect(counted(tallies).artifacts[0]!.budget.over).toEqual([])
  })
})

describe('the line under a still', () => {
  const record = (over: Partial<CaptureRecord>): CaptureRecord => ({
    fixture: 'default', viewport: '1440x900', build: 'eval', ok: true, problems: [], still: null, smokeOff: null, smokeHidden: null,
    hook: true, at: 4, policy: null, open: null, boxes: null, measures: null, counts: null,
    frame: null, relative: null, errors: [], blocked: [], violations: [],
    ...over,
  })

  it('gives the measures a judge reads first', () => {
    const smoky = stillWithSheet(240, 30)
    fillBox(smoky, { x: 10, y: 5, width: 20, height: 40 }, [128, 128, 128, 128])
    const measures = measured(smoky, stillWithSheet(240, 30), boxes({ pages: { scroll: SHEET } }))
    const note = noteFor(record({ measures }))
    expect(note).toMatch(/^L 0\.\d{3}  dark \d+%  text 1\d\.\d:1  smoke 0\.\d{3}$/)
  })

  it('marks a still an earlier run took without the hook, before anything else', () => {
    const measures = measured(stillWithSheet(240, 30), null, boxes())
    expect(noteFor(record({ measures, hook: false }))).toMatch(/^provisional  L 0\.\d{3}  dark \d+%$/)
  })

  it('says why a still is missing', () => {
    expect(noteFor(undefined)).toBe('not captured')
    expect(noteFor(record({ ok: false, problems: ['the scene did not come up: no journal here'] }))).toBe('the scene did not come up: no journal here')
    expect(noteFor(record({ ok: false }))).toBe('failed')
  })

  const run = (label: string, captures: CaptureRecord[] = []): RunReport => ({
    label, takenAt: '2026-12-08T00:00:00.000Z', at: 4, lane: 'builder', baseline: null,
    browser: 'chromium', renderer: 'software', hook: true, captures,
  })
  /** Every still of the default fixture, tried and not taken. */
  const eight = (): CaptureRecord[] => ['375x812', '768x1024', '1440x900', '1920x1080'].flatMap(viewport =>
    (['eval', 'noeval'] as const).map(build => record({ viewport, build, ok: false, problems: ['the scene did not come up'] })))

  it('lays a fixture out as a column for each run', () => {
    const one = sheetOf('default', [run('before', eight())])
    const two = sheetOf('default', [run('before', eight()), run('after', eight())])
    // Two columns of 560 with a gap of 16, inside margins of 20.
    expect(two.width).toBe(20 * 2 + 2 * 560 + 16)
    expect(one.width).toBe(20 * 2 + 560)
    expect(two.height).toBe(one.height)
  })

  it('has a row for each still any of the runs tried: eight for a whole fixture', () => {
    const none = sheetOf('default', [run('before')])
    const one = sheetOf('default', [run('before', [record({ ok: false })])])
    const whole = sheetOf('default', [run('before', eight())])
    const row = one.height - none.height
    expect(row).toBeGreaterThan(140)
    // Rows are a gap apart: the first has none above it.
    expect(whole.height - none.height).toBe(8 * row + 7 * 16)
    // A still only the other run tried is a row all the same.
    const other = sheetOf('default', [run('before'), run('after', [record({ ok: false })])])
    expect(other.height).toBe(one.height)
    // Another fixture's stills are not this one's.
    expect(sheetOf('sheet', [run('before', eight())]).height).toBe(none.height)
  })
})
