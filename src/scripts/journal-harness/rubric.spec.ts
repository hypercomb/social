// @vitest-environment node
//
// scripts/journal-harness/rubric.spec.ts
//
// The rubric's numbers are the plan's (documentation/cigar-journal-master-plan.md
// 7.8 and CT10), as frozen at gate G1, and each verdict turns exactly at its
// line.

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { HARNESS } from './paths.js'
import type { FrameBudget, LegibleMeasure, LightMeasure, RelativeBudget, SmokeMeasure, StaticCounts } from './measures.js'
import {
  BUDGETS, CIGAR, RUBRIC, THRESHOLDS, budgetFor, judgeBench, judgeBudget, judgeFrame, judgeLegible, judgeLight, judgeSmoke,
} from './rubric.js'

const lit = (median: number, darkShare: number): LightMeasure => ({ median, darkShare, darkUnder: 0.05, pixels: 100 })
const text = (ratio: number): LegibleMeasure => ({ ratio, ground: 0.8, ink: 0.05, polarity: 'dark-on-light', inkShare: 0.02, pixels: 100 })
const plume = (mean: number): SmokeMeasure => ({ mean, signed: mean, changedShare: 1, meanWhereChanged: mean, changedOver: 0.01, pixels: 100 })
const frames = (medianFps: number, p95FrameMs: number, firstLitMs: number | null): FrameBudget => ({ medianFps, p95FrameMs, firstLitMs, frames: 120 })
const against = (p95FrameMs: number): RelativeBudget => ({ p95FrameMs, medianFps: 1, firstLitMs: 1, frames: 600, baselineFrames: 600 })
const counts = (over: Partial<StaticCounts>): StaticCounts => ({ name: 'thing', textureMegabytes: 1, triangles: 100, makeMs: 10, textures: 1, meshes: 1, ...over })

describe('the rubric as data', () => {
  it('carries the plan\'s thresholds, kept as they were at G1', () => {
    expect(THRESHOLDS.light).toEqual({ medianAtLeast: 0.55, darkShareAtMost: 0.08, darkUnder: 0.05 })
    expect(THRESHOLDS.legible).toEqual({ body: 4.5, large: 3 })
    expect(THRESHOLDS.smoke).toEqual({ atLeast: 0.04, atMost: 0.18 })
    expect(THRESHOLDS.frame).toEqual({ medianFpsAtLeast: 55, p95FrameMsAtMost: 22, firstLitMsAtMost: 1500, lowTierFpsAtLeast: 30 })
    expect(THRESHOLDS.bench).toEqual({ p95WorseByAtMost: 1.1 })
  })

  it('carries CT10\'s budgets as G1 froze them: the starting ones, but an artifact\'s textures raised to the sheet\'s measured 9.83 MB', () => {
    expect(BUDGETS.artifact).toEqual({ textureMegabytes: 10, triangles: 20_000, makeMs: 120 })
    expect(BUDGETS.cigar).toEqual({ textureMegabytes: 16, triangles: 40_000, makeMs: 250 })
    expect(BUDGETS.scene).toEqual({ textureMegabytes: 48, triangles: 150_000, makeMs: 1500 })
  })

  it('has the twelve lines, in order, each said once', () => {
    expect(RUBRIC.map(line => line.id)).toEqual(Array.from({ length: 12 }, (_, i) => `V${i + 1}`))
    expect(new Set(RUBRIC.map(line => line.name)).size).toBe(12)
    for (const line of RUBRIC) expect(line.passesWhen.length, line.id).toBeGreaterThan(20)
  })

  it('says which lines it measures, which a judge decides and which only the bench may pass', () => {
    const by = (kind: string): string[] => RUBRIC.filter(line => line.by === kind).map(line => line.id)
    expect(by('measure')).toEqual(['V1', 'V2', 'V7'])
    expect(by('bench')).toEqual(['V12'])
    expect(by('judge')).toEqual(['V3', 'V4', 'V5', 'V6', 'V8', 'V9', 'V10', 'V11'])
  })
})

describe('verdicts', () => {
  it('V1 passes at 0.55 median with 8% dark, and not a hair under either', () => {
    expect(judgeLight(lit(0.55, 0.08))).toBe('pass')
    expect(judgeLight(lit(0.549, 0.08))).toBe('fail')
    expect(judgeLight(lit(0.55, 0.081))).toBe('fail')
    // Today's dim room.
    expect(judgeLight(lit(0.004, 0.93))).toBe('fail')
    expect(judgeLight(lit(Number.NaN, 0))).toBe('fail')
  })

  it('V2 holds body text to 4.5 to 1 and large text to 3 to 1', () => {
    expect(judgeLegible(text(4.5))).toBe('pass')
    expect(judgeLegible(text(4.49))).toBe('fail')
    expect(judgeLegible(text(3), 'large')).toBe('pass')
    expect(judgeLegible(text(2.99), 'large')).toBe('fail')
    expect(judgeLegible(text(3.2))).toBe('fail')
    expect(judgeLegible(text(Number.NaN))).toBe('fail')
  })

  it('V7 wants the smoke seen and not a fog: 0.04 to 0.18', () => {
    expect(judgeSmoke(plume(0.04))).toBe('pass')
    expect(judgeSmoke(plume(0.18))).toBe('pass')
    expect(judgeSmoke(plume(0.039))).toBe('fail')
    expect(judgeSmoke(plume(0.181))).toBe('fail')
    expect(judgeSmoke(plume(0))).toBe('fail')
  })

  it('V12 needs all three numbers, and a first lit frame that was seen', () => {
    expect(judgeFrame(frames(55, 22, 1500))).toBe('pass')
    expect(judgeFrame(frames(54.9, 22, 1500))).toBe('fail')
    expect(judgeFrame(frames(60, 22.1, 900))).toBe('fail')
    expect(judgeFrame(frames(60, 16, 1501))).toBe('fail')
    expect(judgeFrame(frames(60, 16, null))).toBe('fail')
  })

  it('BENCH allows a tenth worse than the baseline and no more', () => {
    expect(judgeBench(against(1.1))).toBe('pass')
    expect(judgeBench(against(0.7))).toBe('pass')
    expect(judgeBench(against(1.11))).toBe('fail')
  })

  it('leaves V12 and BENCH to the bench lane: a builder\'s run calls neither', () => {
    // The driver is a builder's lane (plan 5.3). It reports frame times and
    // their ratios to a baseline, with the frame counts they rest on, and
    // passes or fails nothing on them.
    const driver = readFileSync(resolve(HARNESS, 'drive-journal.ts'), 'utf8')
    expect(driver).not.toMatch(/\bjudge(Bench|Frame)\b/)
    expect(driver).not.toMatch(/verdict:\s*judge/)
  })
})

describe('budgets', () => {
  it('holds the cigar to its own budget, the scene to the scene\'s, and the rest to the artifact\'s', () => {
    expect(budgetFor(CIGAR)).toBe(BUDGETS.cigar)
    expect(budgetFor('scene')).toBe(BUDGETS.scene)
    expect(budgetFor('scroll')).toBe(BUDGETS.artifact)
    expect(budgetFor('flavour')).toBe(BUDGETS.artifact)
  })

  it('passes what is inside its budget, at the line itself too', () => {
    expect(judgeBudget(counts({ textureMegabytes: 10, triangles: 20_000 }), BUDGETS.artifact)).toEqual({ name: 'thing', verdict: 'pass', over: [] })
    expect(judgeBudget(counts({ textureMegabytes: 10.01 }), BUDGETS.artifact).over).toEqual(['textures 10.0 MB over 10'])
  })

  it('names each figure that is over', () => {
    const verdict = judgeBudget(counts({ name: 'cigar', textureMegabytes: 21.3, triangles: 52_000 }), BUDGETS.cigar)
    expect(verdict.verdict).toBe('fail')
    expect(verdict.over).toEqual(['textures 21.3 MB over 16', 'triangles 52000 over 40000'])
  })

  it('counts make time only where it was timed on the bench machine', () => {
    const slow = counts({ makeMs: 600 })
    expect(judgeBudget(slow, BUDGETS.cigar).verdict).toBe('pass')
    const timed = judgeBudget(slow, BUDGETS.cigar, true)
    expect(timed.verdict).toBe('fail')
    expect(timed.over).toEqual(['make 600 ms over 250'])
  })
})
