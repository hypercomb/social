// games/bubble/art/foundation-wave3-art.spec.ts
//
// The foundation's shared art reads: the passive looks, the z clock on a
// hushed bubble, and a goal climb's gates painted as air.

import { describe, expect, it } from 'vitest'
import { ESCAPE_TIME, HUSHBELL_ROUNDS } from '../engine/constants.js'
import type { BubbleState } from '../engine/types.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { FLOOR_ROW, ROUND_COLUMNS, ROUND_ROWS, parseRound } from '../rounds/round-format.js'
import { napMarksOf } from './bubble-sprite.js'
import { BEE_TEXT_COLORS, HUSHBELL_COLOURS, PASSIVE_DISC, PASSIVE_LOOKS, POWER_GOLD } from './palette.js'
import { paintedCells } from './terrain-art.js'

function trappedBubble(trapHold: number, trapped: number): BubbleState {
  return {
    cargo: { type: 'enemy', enemyId: 1 }, trapHold, trapped, escapeAt: ESCAPE_TIME * trapHold, bossShot: false,
  } as unknown as BubbleState
}

// The measure colours.py takes (§1.108): Machado 2009 full-severity vision
// simulations, CIELAB ΔE76 and WCAG contrast, written out so the floor holds.
const VISIONS: readonly (readonly (readonly number[])[])[] = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
]
const linear = (hex: string): number[] => [1, 3, 5].map(at => {
  const c = parseInt(hex.slice(at, at + 2), 16) / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})
function labOf(hex: string, vision: readonly (readonly number[])[]): number[] {
  const l = linear(hex)
  const [r, g, b] = vision.map(row => Math.max(0, Math.min(1, row[0] * l[0] + row[1] * l[1] + row[2] * l[2])))
  const f = (t: number): number => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116
  const fx = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047)
  const fy = f(0.2126 * r + 0.7152 * g + 0.0722 * b)
  const fz = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}
const leastDelta = (a: string, b: string): number => Math.min(...VISIONS.map(vision => {
  const [p, q] = [labOf(a, vision), labOf(b, vision)]
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}))
const luminance = (hex: string): number => { const [r, g, b] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a: string, b: string): number => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

describe('the passive looks', () => {
  it('the hushbell\'s colour is the largest HUSHBELL_ROUNDS entry not past its rounds', () => {
    expect(HUSHBELL_ROUNDS).toEqual([1, 3, 5])
    expect([1, 2, 3, 4, 5].map(rounds => PASSIVE_LOOKS.hushbell.colour(rounds))).toEqual([
      HUSHBELL_COLOURS[0], HUSHBELL_COLOURS[0], HUSHBELL_COLOURS[1], HUSHBELL_COLOURS[1], HUSHBELL_COLOURS[2],
    ])
  })

  it('the bells are measured: at least 3:1 on the disc, darker lasts longer, and ΔE 20 from the close item colours under every vision', () => {
    // §1.108's close colours: the thunder flower's petal and centre, the
    // parasol, the mint leaf, the thistle's tuft and the letter violet.
    const close = ['#7a6cff', '#2f2690', '#ff8fc8', '#7fe3b4', '#a64ad8', '#c784ff']
    for (const bell of HUSHBELL_COLOURS) {
      expect(contrast(bell, PASSIVE_DISC)).toBeGreaterThanOrEqual(3)
      for (const other of close) expect(leastDelta(bell, other)).toBeGreaterThanOrEqual(20)
    }
    expect(luminance(HUSHBELL_COLOURS[0])).toBeGreaterThan(luminance(HUSHBELL_COLOURS[1]))
    expect(luminance(HUSHBELL_COLOURS[1])).toBeGreaterThan(luminance(HUSHBELL_COLOURS[2]))
  })

  it('power gold is never a bee\'s own colour', () => {
    expect(POWER_GOLD).toBe('#ffb32e')
    expect(BEE_TEXT_COLORS).not.toContain(POWER_GOLD)
  })
})

describe('the z clock', () => {
  it('a plain hold wears no z\'s', () => {
    expect(napMarksOf(trappedBubble(1, 0))).toBe(0)
  })

  it('a hushed bubble wears three, one fewer a third of the way to orange, none from orange on', () => {
    const escape = ESCAPE_TIME * 3
    const orange = Math.max((6 * escape) / ESCAPE_TIME, escape - (ESCAPE_TIME - 6))
    expect(napMarksOf(trappedBubble(3, 0))).toBe(3)
    expect(napMarksOf(trappedBubble(3, orange / 2))).toBe(2)
    expect(napMarksOf(trappedBubble(3, orange * 0.9))).toBe(1)
    expect(napMarksOf(trappedBubble(3, orange))).toBe(0)
  })
})

describe('the scenery', () => {
  it('paints a goal climb\'s wax gates as air', () => {
    const rows = ROUND_ROWS * 2
    const grid: string[][] = Array.from({ length: rows }, (_, row) =>
      Array.from({ length: ROUND_COLUMNS }, (_, col) => (col === 0 || col === ROUND_COLUMNS - 1 || row === rows - 1 ? '#' : '.')))
    grid[FLOOR_ROW][10] = '%'
    grid[FLOOR_ROW][12] = '!'
    grid[2][16] = 'D'
    const definition = {
      id: 'climb-1', name: 'Climb', world: 'orchard', kind: 'normal', map: grid.map(line => line.join('')),
      gather: { col: 16, row: 5 }, goal: 'levers',
    } as RoundDefinition
    const round = parseRound(definition)
    expect(round.cells[FLOOR_ROW][10]).toBe('solid')
    expect(round.climb?.gates).toEqual([{ col: 10, row: FLOOR_ROW }])
    expect(paintedCells(round)[FLOOR_ROW][10]).toBe('air')
    expect(round.cells[FLOOR_ROW][10]).toBe('solid')
  })
})
