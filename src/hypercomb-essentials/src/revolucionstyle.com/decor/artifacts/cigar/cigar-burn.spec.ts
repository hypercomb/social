// revolucionstyle.com/decor/artifacts/cigar/cigar-burn.spec.ts
//
// The line a cigar burns along (D-56): brittle, never a wave; this entry's
// own, the same everywhere; and along an answer's stops the same teeth only
// grow and shrink.

import { describe, expect, it } from 'vitest'
import { tuningOf } from '../../../journal/choices/choice-tuning.js'
import TUNING from '../../../journal/choices/choice-tuning.json'
import { lathe } from '../../kit/lathe.js'
import { BURN_PROUD, CHAR_ROWS, CIGAR_NEAR, TurnedSurface, burnBack, burnLine, charStrip, deadLine, layChar, layLeaf, leafStrip, lineRound, worn } from './cigar-burn.js'
import { CIGAR_VITOLAS, bodyProfile, cigarMeasure } from './cigar-shapes.js'
import { cigarTold, type CigarTold } from './cigar-told.js'

const COLUMNS = 768
const FREE = 6
const told = (id: string, when: number | null = 1766500000): CigarTold =>
  cigarTold(word => (word === 'burn' ? [id] : word === 'when' && when !== null ? [when] : []))
const round = (id: string, when: number | null = 1766500000, free = FREE): Float32Array => lineRound(burnLine(free, told(id, when)), COLUMNS)
const spread = (line: Float32Array): number => Math.max(...line) - Math.min(...line)
const ANSWERS = Object.keys(TUNING.burn)
const STOPS = ANSWERS.flatMap(answer => tuningOf('burn', answer)!.stops.map(stop => [answer, stop] as const))
/** How alike two lines are once their own means are taken off, -1 to 1. */
const alike = (a: Float32Array, b: Float32Array): number => {
  const mean = (list: Float32Array): number => list.reduce((sum, n) => sum + n, 0) / list.length
  const ma = mean(a), mb = mean(b)
  let ab = 0, aa = 0, bb = 0
  a.forEach((n, i) => { ab += (n - ma) * (b[i]! - mb); aa += (n - ma) ** 2; bb += (b[i]! - mb) ** 2 })
  return ab / Math.sqrt(aa * bb)
}
/** Its teeth alone: the line without what is slow in it. */
const teeth = (line: Float32Array): Float32Array => { const slow = worn(line, 10); return line.map((n, i) => n - slow[i]!) }

describe('the line it burns along', () => {
  it('is brittle, not a wave: most of its rise and fall is in a few sudden breaks', () => {
    for (const [, stop] of STOPS) {
      const line = round(stop)
      const moves = Array.from(line, (n, i) => Math.abs(line[(i + 1) % COLUMNS]! - n)).sort((a, b) => b - a)
      const all = moves.reduce((sum, n) => sum + n, 0)
      const sudden = moves.slice(0, COLUMNS / 8).reduce((sum, n) => sum + n, 0)
      // A sine has a fifth of its way in its steepest eighth.
      expect(sudden / all, stop).toBeGreaterThan(0.42)
    }
  })

  it('is one entry\'s own: the same every time it is asked, another entry\'s another, and one line for all with no when', () => {
    for (const [, stop] of STOPS) {
      expect(round(stop), stop).toEqual(round(stop))
      expect(Math.abs(alike(teeth(round(stop)), teeth(round(stop, 1766583211)))), stop).toBeLessThan(0.5)
      expect(round(stop, null), stop).toEqual(round(stop, null))
    }
    // Two answers of one entry are not one line made bigger.
    expect(Math.abs(alike(teeth(round('canoed')), teeth(round('even'))))).toBeLessThan(0.5)
  })

  it('keeps its teeth along an answer\'s stops: they only grow and shrink', () => {
    for (const answer of ANSWERS) {
      const { stops } = tuningOf('burn', answer)!
      for (const stop of stops) {
        expect(told(stop).seed, stop).toBe(told(answer).seed)
      }
    }
    for (const [a, b] of [['even', 'a-little-ragged'], ['even', 'slow-and-steady'], ['razor-even', 'a-darker-broad-line'], ['a-little-wavy', 'deep-waves'], ['needed-relighting', 'kept-going-out']] as const) {
      expect(alike(teeth(round(a)), teeth(round(b))), `${a} ${b}`).toBeGreaterThan(0.6)
    }
  })

  it('says each kind as itself: razor nearly straight, a canoe back on one side, and each stop further than the last', () => {
    for (const when of [1766500000, 1766583211, 1766671903]) {
      expect(spread(round('razor-even', when)), 'razor').toBeLessThan(0.05)
      expect(spread(round('even', when)), 'even').toBeLessThan(0.3)
      const deepest = (id: string): number => -Math.min(...round(id, when))
      const canoes = tuningOf('burn', 'canoed')!.stops.map(deepest)
      for (let i = 1; i < canoes.length; i++) expect(canoes[i]!, `canoe ${i}`).toBeGreaterThan(canoes[i - 1]! + 0.3)
      const waves = tuningOf('burn', 'a-little-wavy')!.stops.map(stop => {
        const line = round(stop, when)
        return line.reduce((sum, n) => sum + Math.abs(n), 0) / COLUMNS
      })
      for (let i = 1; i < waves.length; i++) expect(waves[i]!, `wave ${i}`).toBeGreaterThan(waves[i - 1]!)
      expect(spread(round('a-little-ragged', when))).toBeGreaterThan(spread(round('slow-and-steady', when)) * 1.5)
      // The canoe's deepest is on the side that is seen (the reader's is a quarter turn round).
      const canoe = round('canoed', when), at = canoe.indexOf(Math.min(...canoe)) / COLUMNS * Math.PI * 2
      expect(Math.sin(at), 'seen').toBeGreaterThan(0.3)
      // The far side stood.
      expect(canoe[Math.round(COLUMNS * 0.8)]!).toBeGreaterThan(0)
    }
  })

  it('is wavy where it is seen: it turns back on itself there, so nobody reads it as a canoe', () => {
    /** How often a line turns, by at least so much, over the half that is seen. */
    const turns = (id: string, when: number): number => {
      const line = worn(round(id, when), 8), middle = Math.round((CIGAR_NEAR / (Math.PI * 2)) * COLUMNS)
      let count = 0, way = 0, held = line[(middle - 190 + COLUMNS) % COLUMNS]!
      for (let i = -190; i <= 190; i++) {
        const n = line[(middle + i + COLUMNS) % COLUMNS]!
        if (way >= 0 ? n > held : n < held) held = n
        else if (Math.abs(n - held) > 0.1) { count++; way = n < held ? -1 : 1; held = n }
      }
      return count
    }
    for (let when = 1766500000; when < 1766500000 + 40 * 7919; when += 7919) {
      expect(turns('a-little-wavy', when), `wavy ${when}`).toBeGreaterThanOrEqual(2)
      expect(turns('waves-all-round', when), `all round ${when}`).toBeGreaterThanOrEqual(3)
    }
  })

  it('never burns back into the bands, on any vitola at any age, nor stands far past the line', () => {
    for (const vitola of CIGAR_VITOLAS) {
      for (const minutes of [0, 45, 150]) {
        const burnt = cigarTold(word => (word === 'minutes' ? [minutes] : [])).burnt ?? 0
        const measure = cigarMeasure(vitola, true, burnt), free = measure.burn - measure.second.to
        for (const [, stop] of STOPS) {
          const line = round(stop, 1766500000, free)
          expect(-Math.min(...line), `${vitola} ${minutes} ${stop}`).toBeLessThanOrEqual(burnBack(free) + 1e-6)
          expect(Math.max(...line), `${vitola} ${minutes} ${stop}`).toBeLessThanOrEqual(BURN_PROUD)
          expect(line.every(Number.isFinite)).toBe(true)
        }
      }
    }
  })

  it('goes out where it says: each line behind the last, none into the bands', () => {
    const one = told('kept-going-out'), smooth = worn(lineRound(burnLine(FREE, one), 256), 9)
    const mean = (line: Float32Array): number => line.reduce((sum, n) => sum + n, 0) / line.length
    let last = mean(smooth), before = smooth
    for (let nth = 1; nth <= one.relit; nth++) {
      const dead = deadLine(FREE, one, smooth, nth)
      expect(dead.every((at, j) => at < before[j]! - 0.05), 'and never meets it').toBe(true)
      before = dead
      expect(mean(dead)).toBeLessThan(last - 0.15)
      expect(Math.min(...dead)).toBeGreaterThanOrEqual(-burnBack(FREE) - 1e-6)
      last = mean(dead)
    }
  })
})

describe('the leaf and the char laid along it', () => {
  it('ends the leaf on the line, on the leaf\'s own surface, and squeezes none of it', () => {
    const measure = cigarMeasure('robusto'), free = measure.burn - measure.second.to
    const leaf = new TurnedSurface(lathe(bodyProfile(measure, undefined, BURN_PROUD), 64), 64, 4)
    const line = lineRound(burnLine(free, told('a-long-run')), 256)
    const edge = Float32Array.from(line, n => measure.burn + n)
    const strip = layedLeaf(leaf, line, measure)
    const last = strip.positions.length / 3 - 257
    for (let j = 0; j < 256; j++) {
      const x = strip.positions[(last + j) * 3]!
      expect(x, String(j)).toBeCloseTo(edge[j]!, 4)
      const { y, z } = leaf.read(x, j)
      expect(Math.hypot(strip.positions[(last + j) * 3 + 1]! - y, strip.positions[(last + j) * 3 + 2]! - z)).toBeLessThan(0.02)
    }
    expect(strip.positions.every(Number.isFinite) && strip.normals.every(Number.isFinite)).toBe(true)
  })

  it('lays the char over the line\'s own edge, never into the bands, however far the burn ran', () => {
    const measure = cigarMeasure('petit-corona', true, 1), free = measure.burn - measure.second.to
    const leaf = new TurnedSurface(lathe(bodyProfile(measure, undefined, BURN_PROUD), 48), 48, 2)
    for (const [, stop] of STOPS) {
      const one = told(stop), line = lineRound(burnLine(free, one), 96), strip = charStrip(96)
      layChar(strip, leaf, (x, column) => leaf.read(x, column), line, worn(line, 4), measure.burn, measure.radius, measure.second.to + 0.02, { char: one.char, sear: one.sear, flare: one.flare }, one.seed)
      const { positions: p, normals: n } = strip
      expect(p.length / 3).toBe(CHAR_ROWS.length * 97)
      expect(p.every(Number.isFinite) && n.every(Number.isFinite), stop).toBe(true)
      for (let i = 0; i < p.length; i += 3) expect(p[i]!, stop).toBeGreaterThan(measure.second.to)
      // Its rim reaches the leaf's very edge.
      for (let j = 0; j < 96; j++) expect(p[(4 * 97 + j) * 3]!, stop).toBeCloseTo(measure.burn + line[j]!, 4)
    }
  })
})

function layedLeaf(leaf: TurnedSurface, line: Float32Array, measure: ReturnType<typeof cigarMeasure>) {
  const strip = leafStrip(256)
  layLeaf(strip, leaf, line, measure.burn - burnBack(measure.burn - measure.second.to) - 0.05, measure.burn)
  return strip
}
