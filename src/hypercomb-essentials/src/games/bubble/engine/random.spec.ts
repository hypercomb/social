// games/bubble/engine/random.spec.ts
//
// The engine's only chance. It must be mulberry32 exactly (a replay depends
// on it), never stick on a bad seed, and keep every helper inside its range.

import { describe, expect, it } from 'vitest'
import { Random } from './random.js'

/** The published mulberry32, written out independently to pin the generator. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const draws = (random: Random, count: number): number[] => Array.from({ length: count }, () => random.next())

describe('Random', () => {
  it('is mulberry32, draw for draw', () => {
    for (const seed of [1, 42, 123456789, 0xdeadbeef]) {
      const reference = mulberry32(seed)
      const random = new Random(seed)
      for (let i = 0; i < 200; i++) expect(random.next(), `seed ${seed}, draw ${i}`).toBe(reference())
    }
  })

  it('repeats itself for the same seed and differs for another', () => {
    expect(draws(new Random(7), 50)).toEqual(draws(new Random(7), 50))
    expect(draws(new Random(7), 50)).not.toEqual(draws(new Random(8), 50))
  })

  it('stays in [0, 1) and spreads evenly', () => {
    const values = draws(new Random(99), 20000)
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...values)).toBeLessThan(1)
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    expect(mean).toBeGreaterThan(0.49)
    expect(mean).toBeLessThan(0.51)
  })

  it('never sticks on a seed of 0, NaN or Infinity, and reads other seeds as whole 32-bit numbers', () => {
    const fallback = draws(new Random(0x9e3779b9), 10)
    expect(draws(new Random(0), 10)).toEqual(fallback)
    expect(draws(new Random(Number.NaN), 10)).toEqual(fallback)
    expect(draws(new Random(Infinity), 10)).toEqual(fallback)
    expect(new Set(fallback).size).toBe(10)
    expect(draws(new Random(5.9), 10)).toEqual(draws(new Random(5), 10))
    expect(draws(new Random(-1), 10)).toEqual(draws(new Random(4294967295), 10))
    expect(draws(new Random(2 ** 32 + 3), 10)).toEqual(draws(new Random(3), 10))
  })

  it('draws a range within [low, high)', () => {
    const random = new Random(3)
    for (let i = 0; i < 5000; i++) {
      const value = random.range(-2.5, 4)
      expect(value).toBeGreaterThanOrEqual(-2.5)
      expect(value).toBeLessThan(4)
    }
    expect(new Random(3).range(6, 6)).toBe(6)
  })

  it('draws whole numbers with both ends included', () => {
    const random = new Random(11)
    const seen = new Set<number>()
    for (let i = 0; i < 5000; i++) {
      const value = random.integer(-2, 3)
      expect(Number.isInteger(value)).toBe(true)
      seen.add(value)
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2, 3])
    expect(new Random(11).integer(4, 4)).toBe(4)
  })

  it('keeps chance honest at its ends and near its middle', () => {
    const random = new Random(5)
    let never = 0
    let always = 0
    let quarter = 0
    const n = 20000
    for (let i = 0; i < n; i++) {
      if (random.chance(0)) never++
      if (random.chance(1)) always++
      if (random.chance(0.25)) quarter++
    }
    expect(never).toBe(0)
    expect(always).toBe(n)
    expect(quarter / n).toBeGreaterThan(0.23)
    expect(quarter / n).toBeLessThan(0.27)
  })

  it('faces left or right, about evenly', () => {
    const random = new Random(17)
    let right = 0
    for (let i = 0; i < 10000; i++) {
      const facing = random.facing()
      expect(facing === 1 || facing === -1).toBe(true)
      if (facing === 1) right++
    }
    expect(right).toBeGreaterThan(4800)
    expect(right).toBeLessThan(5200)
  })

  it('picks every element of a list and refuses an empty one', () => {
    const random = new Random(23)
    const seen = new Set<string>()
    for (let i = 0; i < 500; i++) seen.add(random.pick(['a', 'b', 'c', 'd']))
    expect([...seen].sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(random.pick(['only'])).toBe('only')
    expect(() => random.pick([])).toThrow(/at least one item/)
  })

  it('forks a whole 32-bit seed that replays the same way', () => {
    const a = new Random(31)
    const b = new Random(31)
    const seed = a.fork()
    expect(Number.isInteger(seed)).toBe(true)
    expect(seed).toBeGreaterThanOrEqual(0)
    expect(seed).toBeLessThan(2 ** 32)
    expect(b.fork()).toBe(seed)
    expect(a.fork()).not.toBe(seed) // the parent moved on
    expect(draws(new Random(seed), 5)).toEqual(draws(new Random(seed), 5))
  })
})
