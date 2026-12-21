// revolucionstyle.com/decor/kit/parts/lie.spec.ts
//
// The one "how it lies": that a drawer's card and a wall's card lie exactly
// as they did, and that a pile's card and a tag keep their range.
//
// Four files worked a small turn out of a thing's name, each its own way
// (documentation/journal-traits-and-units.md, 2.2). The drawer's and the
// wall's are written out below as their files held them at commit ef701554f,
// and the one rule gives the same numbers. The pile's and the tag's rules
// cannot be kept number for number under one rule; their ranges are.

import { describe, expect, it } from 'vitest'
import { LIE, lie } from './lie.js'

// ── the copies ────────────────────────────────────────────────────────

/** kit/picker-panel/picker-panel.ts 233-251 `pickerLie`. */
function pickerLie(key: string): { turn: number; nudge: number } {
  const LIE_TURN = { least: 2, most: 4.5 } as const
  const LIE_NUDGE = 0.4
  let hash = 2166136261
  for (let i = 0; i < key.length; i++) { hash ^= key.charCodeAt(i); hash = Math.imul(hash, 16777619) }
  const unit = (bits: number): number => ((bits >>> 0) % 2001) / 1000 - 1
  const way = unit(hash)
  const turn = Math.sign(way || 1) * (LIE_TURN.least + Math.abs(way) * (LIE_TURN.most - LIE_TURN.least))
  return { turn: Math.round(turn * 100) / 100, nudge: Math.round(unit(hash >>> 11) * LIE_NUDGE * 100) / 100 }
}

/** journal/wall/wall-view.ts 136-142 `wallLie`, which the door reads too. */
function wallLie(sig: string): { turn: number; nudge: number } {
  const at = (from: number): number => {
    const value = parseInt(String(sig ?? '').slice(from, from + 4), 16)
    return Number.isFinite(value) ? value / 0xffff * 2 - 1 : 0
  }
  return { turn: Math.round(at(0) * 240) / 100, nudge: Math.round(at(4) * 50) / 100 }
}

// ── things to lay ─────────────────────────────────────────────────────

const WORDS = [
  '', 'cedar', 'leather', 'dark-chocolate', 'espresso', 'white-pepper', 'Maduro San Andrés', 'padron-1964-anniversary',
  'robusto', 'toro', 'churchill', 'on the porch', 'after dinner', 'with Tomás', 'a', 'ab', 'abc', '葉巻', 'سيجار',
  'c0ffee00deadbeef', 'x'.repeat(200),
  ...Array.from({ length: 400 }, (_, i) => `answer-${i * 7919}`),
]

/** A signature-shaped name: sixty-four hex digits, mixed as a hash mixes. */
function signature(seed: number): string {
  let state = (seed * 2654435761) >>> 0
  let out = ''
  while (out.length < 64) {
    state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x9e3779b9) >>> 0
    out += state.toString(16).padStart(8, '0')
  }
  return out.slice(0, 64)
}
const SIGNATURES = Array.from({ length: 600 }, (_, i) => signature(i + 1))

/** The same number, a negative zero counted as zero. */
const same = (a: number, b: number): boolean => a === b

// ── the rule ──────────────────────────────────────────────────────────

describe('a card dealt into a drawer', () => {
  it('lies exactly as the drawer laid it, for every word', () => {
    for (const word of WORDS) {
      const part = lie(word), copy = pickerLie(word)
      expect(same(part.turn, copy.turn), word).toBe(true)
      expect(same(part.nudge, copy.nudge), word).toBe(true)
    }
  })

  it('the hand is the default range', () => {
    for (const word of WORDS.slice(0, 20)) expect(lie(word)).toEqual(lie(word, LIE.hand))
  })

  it('is never straight and never hard to read', () => {
    for (const word of WORDS) {
      const { turn, nudge } = lie(word, LIE.hand)
      expect(Math.abs(turn)).toBeGreaterThanOrEqual(2)
      expect(Math.abs(turn)).toBeLessThanOrEqual(4.5)
      expect(Math.abs(nudge)).toBeLessThanOrEqual(0.4)
    }
  })

  it('turns both ways about as often', () => {
    const left = WORDS.filter(word => lie(word).turn < 0).length
    expect(left).toBeGreaterThan(WORDS.length * 0.35)
    expect(left).toBeLessThan(WORDS.length * 0.65)
  })
})

describe('a card laid on the table', () => {
  it('lies exactly as the wall laid it, for every signature', () => {
    for (const sig of SIGNATURES) {
      const part = lie(sig, LIE.table), copy = wallLie(sig)
      expect(same(part.turn, copy.turn), sig).toBe(true)
      expect(same(part.nudge, copy.nudge), sig).toBe(true)
    }
  })

  it('agrees with the wall on every value four digits can hold', () => {
    for (let value = 0; value <= 0xffff; value++) {
      const digits = value.toString(16).padStart(4, '0')
      const turned = lie(`${digits}8000`, LIE.table), nudged = lie(`8000${digits}`, LIE.table)
      if (!same(turned.turn, wallLie(`${digits}8000`).turn) || !same(nudged.nudge, wallLie(`8000${digits}`).nudge)) {
        expect.fail(`digits ${digits} lie differently`)
      }
    }
  })

  it('a name that is no signature lies square, as it did on the wall', () => {
    for (const name of ['', 'zz', 'no such thing']) {
      expect(lie(name, LIE.table)).toEqual({ turn: 0, nudge: 0 })
      expect(wallLie(name)).toEqual({ turn: 0, nudge: 0 })
    }
    // And whatever the wall made of any other name, the rule makes the same.
    for (const name of WORDS) {
      expect(same(lie(name, LIE.table).turn, wallLie(name).turn), name).toBe(true)
      expect(same(lie(name, LIE.table).nudge, wallLie(name).nudge), name).toBe(true)
    }
  })

  it('stays within the table\'s range', () => {
    for (const sig of SIGNATURES) {
      const { turn, nudge } = lie(sig, LIE.table)
      expect(Math.abs(turn)).toBeLessThanOrEqual(2.4)
      expect(Math.abs(nudge)).toBeLessThanOrEqual(0.5)
    }
  })
})

describe('a card in a pile, and a tag on its string', () => {
  it('a piled card keeps the pile\'s range: within 1.2 degrees and 0.12 rem', () => {
    // seams/post-press.ts 505-513 turned a card by ((seed % 9) - 4) * 0.3
    // degrees and nudged it by (((seed >>> 4) % 7) - 3) * 0.04 rem.
    expect(4 * 0.3).toBeCloseTo(LIE.pile.most, 10)
    expect(3 * 0.04).toBeCloseTo(LIE.pile.nudge, 10)
    for (const sig of SIGNATURES) {
      const { turn, nudge } = lie(sig, LIE.pile)
      expect(Math.abs(turn)).toBeLessThanOrEqual(1.2)
      expect(Math.abs(nudge)).toBeLessThanOrEqual(0.12)
    }
  })

  it('a piled card turns the way the same card turns on the wall, half as far', () => {
    for (const sig of SIGNATURES.slice(0, 200)) {
      const piled = lie(sig, LIE.pile).turn, laid = lie(sig, LIE.table).turn
      expect(Math.sign(piled) * Math.sign(laid)).toBeGreaterThanOrEqual(0)
      expect(Math.abs(piled - laid / 2)).toBeLessThanOrEqual(0.011)
    }
  })

  it('a tag keeps the tag\'s range: within 4 degrees, never nudged', () => {
    // choices/offer/offer-tag.ts 351-356 `lieOf` hung a tag between -4 and 4.
    for (const word of WORDS) {
      const { turn, nudge } = lie(word, LIE.tag)
      expect(Math.abs(turn)).toBeLessThanOrEqual(4)
      expect(nudge).toBe(0)
    }
  })

  it('a tag swings the way its card lies in the drawer', () => {
    for (const word of WORDS.slice(1, 60)) expect(Math.sign(lie(word, LIE.tag).turn || 1)).toBe(Math.sign(lie(word, LIE.hand).turn))
  })
})

describe('the rule itself', () => {
  it('the same thing lies the same way every time', () => {
    for (const word of WORDS.slice(0, 40)) expect(lie(word)).toEqual(lie(word))
    for (const sig of SIGNATURES.slice(0, 40)) expect(lie(sig, LIE.table)).toEqual(lie(sig, LIE.table))
  })

  it('different things lie differently', () => {
    const turns = new Set(WORDS.map(word => lie(word).turn))
    expect(turns.size).toBeGreaterThan(150)
  })

  it('answers in hundredths, and never a negative zero', () => {
    for (const range of Object.values(LIE)) {
      for (const key of [...WORDS.slice(0, 60), ...SIGNATURES.slice(0, 60)]) {
        const { turn, nudge } = lie(key, range)
        expect(Object.is(turn, -0) || Object.is(nudge, -0)).toBe(false)
        expect(Math.abs(turn * 100 - Math.round(turn * 100))).toBeLessThan(1e-9)
        expect(Math.abs(nudge * 100 - Math.round(nudge * 100))).toBeLessThan(1e-9)
      }
    }
  })

  it('a range of the caller\'s own is kept', () => {
    for (const word of WORDS) {
      const { turn, nudge } = lie(word, { least: 1, most: 1.5, nudge: 2 })
      expect(Math.abs(turn)).toBeGreaterThanOrEqual(1)
      expect(Math.abs(turn)).toBeLessThanOrEqual(1.5)
      expect(Math.abs(nudge)).toBeLessThanOrEqual(2)
    }
  })

  it('the ranges are closed', () => {
    expect(Object.isFrozen(LIE)).toBe(true)
    for (const range of Object.values(LIE)) {
      expect(Object.isFrozen(range)).toBe(true)
      expect(range.least).toBeLessThanOrEqual(range.most)
    }
  })
})
