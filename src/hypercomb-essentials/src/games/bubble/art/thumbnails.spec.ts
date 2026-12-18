// games/bubble/art/thumbnails.spec.ts

import { describe, expect, it, vi } from 'vitest'

// The goal icon is lane R's drawing: here only who is asked to draw what, and where.
const climbIcons = vi.hoisted(() => [] as { kind: string; x: number; y: number; size: number; lit: boolean }[])
vi.mock('./climb-sprites.js', () => ({
  drawClimbIcon: (_ctx: unknown, kind: string, x: number, y: number, size: number, lit: boolean) => { climbIcons.push({ kind, x, y, size, lit }) },
}))

import { CAMPAIGN } from '../rounds/campaign.js'
import { GOAL_KINDS, parseRound, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import type { GoalKind, MazeDefinition, RoundDefinition } from '../rounds/round-format.js'
import { BEE_TEXT_COLORS, lookOfWorld, SCENE_INK } from './palette.js'
import { drawMazeThumbnail, drawRoundThumbnail, GOAL_ICONS, THUMBNAIL_DOOR, THUMBNAIL_PEST, THUMBNAIL_TREAT } from './thumbnails.js'

// A stand-in context that keeps each filled rectangle with its colour, counts
// the paints, and checks every save has its restore.
interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly fill: string }
interface Recording { ctx: CanvasRenderingContext2D; readonly rects: Rect[]; paints: number; depth: number }

function recording(): Recording {
  const rec: Recording = { ctx: null as unknown as CanvasRenderingContext2D, rects: [], paints: 0, depth: 0 }
  const state = { fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1 }
  const answers: Record<string, (...args: number[]) => void> = {
    save: () => { rec.depth++ },
    restore: () => { rec.depth-- },
    fillRect: (x, y, w, h) => {
      rec.paints++
      rec.rects.push({ x, y, w, h, fill: state.fillStyle })
    },
    stroke: () => { rec.paints++ },
    beginPath: () => {}, moveTo: () => {}, lineTo: () => {},
  }
  rec.ctx = new Proxy(state, {
    get: (target, key: string) => answers[key] ?? (target as Record<string, unknown>)[key],
    set: (target, key: string, value) => { (target as Record<string, unknown>)[key] = value; return true },
  }) as unknown as CanvasRenderingContext2D
  return rec
}

const row = (text: string): string => text.padEnd(ROUND_COLUMNS, '.')
const floor = '#'.repeat(ROUND_COLUMNS)

/** A one-screen test map: a full floor, one ledge, an ant, a treat, the yellow bee. */
function testRound(rows = ROUND_ROWS): RoundDefinition {
  const map = Array.from({ length: rows }, () => row(''))
  map[rows - 1] = floor
  map[rows - 6] = row('....======')
  map[rows - 2] = row('..1....a......*')
  return { id: 'thumb-test', name: 'Thumb test', world: 'meadow', kind: 'normal', map, gather: { col: 15, row: 3 } }
}

const inside = (rect: Rect, w: number, h: number): boolean =>
  rect.x >= -1e-9 && rect.y >= -1e-9 && rect.x + rect.w <= w + 1e-9 && rect.y + rect.h <= h + 1e-9

describe('drawRoundThumbnail', () => {
  it('paints every campaign round inside its box, saves and restores, within one paint a run', () => {
    for (const definition of CAMPAIGN) {
      const rec = recording()
      drawRoundThumbnail(rec.ctx, definition, 64, 52)
      expect(rec.depth, definition.id).toBe(0)
      expect(rec.rects.every(rect => inside(rect, 64, 52)), definition.id).toBe(true)
      const parsed = parseRound(definition)
      let runs = 0
      for (const line of parsed.cells) line.forEach((kind, col) => { if (kind !== 'air' && line[col - 1] !== kind) runs++ })
      const dots = parsed.enemies.length + parsed.treats.length + (parsed.boss ? 1 : 0) + 2
      expect(rec.paints, definition.id).toBe(1 + runs + dots)
    }
  })

  it('paints the sky, a whole floor as one rectangle in the world\'s solid colour, and the ledge in its own', () => {
    const look = lookOfWorld('meadow')
    const rec = recording()
    drawRoundThumbnail(rec.ctx, testRound(), 64, 52)
    expect(rec.rects[0]).toEqual({ x: 0, y: 0, w: 64, h: 52, fill: look.sky[1] })
    expect(rec.rects).toContainEqual({ x: 0, y: 50, w: 64, h: 2, fill: look.solid.fill })
    expect(rec.rects).toContainEqual({ x: 8, y: 40, w: 12, h: 2, fill: look.ledge.fill })
  })

  it('marks the pest and the bee at their cells', () => {
    const rec = recording()
    drawRoundThumbnail(rec.ctx, testRound(), 64, 52)
    expect(rec.rects).toContainEqual({ x: 14, y: 48, w: 2, h: 2, fill: THUMBNAIL_PEST })
    expect(rec.rects).toContainEqual({ x: 4, y: 48, w: 2, h: 2, fill: BEE_TEXT_COLORS[0] })
  })

  it('keeps a tall round\'s shape: in a box twice as tall it fills it, in a one-screen box it is centred and narrow', () => {
    const tall = testRound(ROUND_ROWS * 3)
    const twice = recording()
    drawRoundThumbnail(twice.ctx, tall, 64, 156)
    expect(twice.rects[0]).toEqual({ x: 0, y: 0, w: 64, h: 156, fill: lookOfWorld('meadow').sky[1] })
    const narrow = recording()
    drawRoundThumbnail(narrow.ctx, tall, 64, 52)
    const sky = narrow.rects[0]
    expect(sky.h).toBe(52)
    expect(sky.w).toBeCloseTo(64 / 3)
    expect(sky.x).toBeCloseTo((64 - 64 / 3) / 2)
    expect(narrow.rects.every(rect => inside(rect, 64, 52))).toBe(true)
  })

  it('paints a crossed box for a map the game cannot read, and never throws', () => {
    const broken: RoundDefinition = { ...testRound(), map: ['#'] }
    const rec = recording()
    expect(() => drawRoundThumbnail(rec.ctx, broken, 40, 30)).not.toThrow()
    expect(rec.rects).toHaveLength(1)
    expect(rec.rects[0]).toMatchObject({ x: 0, y: 0, w: 40, h: 30 })
    expect(rec.depth).toBe(0)
  })

  it('gives a goal climb its goal\'s icon in the map\'s top corner, inside the box, and a plain round none', () => {
    for (const goal of GOAL_KINDS) {
      climbIcons.length = 0
      const rows = ROUND_ROWS * 3
      const map = testRound(rows).map.slice()
      map[3] = row('......D')
      const climb: RoundDefinition = { ...testRound(rows), map, goal }
      expect(parseRound(climb).climb?.goal, goal).toBe(goal)
      drawRoundThumbnail(recording().ctx, climb, 64, 156)
      expect(climbIcons, goal).toHaveLength(1)
      const icon = climbIcons[0]
      expect(icon.kind).toBe(GOAL_ICONS[goal])
      expect(icon.lit).toBe(true)
      expect(icon.size).toBeGreaterThan(0)
      expect(icon.x - icon.size / 2).toBeGreaterThanOrEqual(0)
      expect(icon.y - icon.size / 2).toBeGreaterThanOrEqual(0)
      expect(icon.x + icon.size / 2).toBeLessThanOrEqual(64)
    }
    climbIcons.length = 0
    drawRoundThumbnail(recording().ctx, testRound(), 64, 52)
    expect(climbIcons).toEqual([])
  })

  it('names a different icon for each goal', () => {
    const icons = GOAL_KINDS.map((goal: GoalKind) => GOAL_ICONS[goal])
    expect(new Set(icons).size).toBe(GOAL_KINDS.length)
  })

  it('paints nothing into an empty box', () => {
    const rec = recording()
    drawRoundThumbnail(rec.ctx, testRound(), 0, 52)
    expect(rec.paints).toBe(0)
  })
})

/** A small maze: a start, a treasure, two-way doors and a gap. */
function testMaze(dark = false): MazeDefinition {
  return { id: 'meadow-maze', name: 'Test maze', world: 'meadow', clock: 40, dark, map: ['@.a..', '.. .a', '...$.'] }
}

describe('drawMazeThumbnail', () => {
  it('paints the sky, a square a hex with odd rows half a hex right, the doors, the treasure and the start, inside its box', () => {
    const look = lookOfWorld('meadow')
    const rec = recording()
    drawMazeThumbnail(rec.ctx, testMaze(), 55, 30)
    expect(rec.depth).toBe(0)
    expect(rec.rects.every(rect => inside(rect, 55, 30))).toBe(true)
    // 5.5 hexes across 55 units: 10 a hex; 3 rows of 10 fill the height.
    expect(rec.rects[0]).toEqual({ x: 0, y: 0, w: 55, h: 30, fill: look.sky[1] })
    expect(rec.rects).toContainEqual({ x: 10, y: 0, w: 10, h: 10, fill: look.ledge.fill })
    expect(rec.rects).toContainEqual({ x: 5, y: 10, w: 10, h: 10, fill: look.ledge.fill })
    expect(rec.rects).toContainEqual({ x: 20, y: 0, w: 10, h: 10, fill: THUMBNAIL_DOOR })
    expect(rec.rects).toContainEqual({ x: 45, y: 10, w: 10, h: 10, fill: THUMBNAIL_DOOR })
    expect(rec.rects).toContainEqual({ x: 30, y: 20, w: 10, h: 10, fill: THUMBNAIL_TREAT })
    expect(rec.rects.at(-1)).toEqual({ x: 0, y: 0, w: 10, h: 10, fill: BEE_TEXT_COLORS[0] })
    // The gap is never painted.
    expect(rec.rects.some(rect => rect.x === 25 && rect.y === 10)).toBe(false)
  })

  it('keeps a dark maze\'s sky in the scene ink', () => {
    const rec = recording()
    drawMazeThumbnail(rec.ctx, testMaze(true), 55, 30)
    expect(rec.rects[0].fill).toBe(SCENE_INK)
  })

  it('paints a crossed box for a maze the game cannot read, and nothing into an empty box', () => {
    const rec = recording()
    expect(() => drawMazeThumbnail(rec.ctx, { ...testMaze(), map: ['...'] }, 40, 30)).not.toThrow()
    expect(rec.rects).toEqual([{ x: 0, y: 0, w: 40, h: 30, fill: expect.any(String) }])
    const empty = recording()
    drawMazeThumbnail(empty.ctx, testMaze(), 40, 0)
    expect(empty.paints).toBe(0)
  })
})
