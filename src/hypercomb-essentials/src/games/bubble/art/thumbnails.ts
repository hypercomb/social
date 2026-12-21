// games/bubble/art/thumbnails.ts
//
// Small pictures of a round for the look (the parts view): the map's blocks in
// its world's colours over its sky, the pests and bee starts as dots. Painted
// live into a small canvas; nothing is kept. A tall round keeps its shape, so
// a caller that wants it twice as tall gives it a box twice as tall.

import { parseMaze } from '../rounds/maze-format.js'
import type { HexKind, ParsedMaze } from '../rounds/maze-format.js'
import { parseRound, ROUND_COLUMNS } from '../rounds/round-format.js'
import type { CellKind, GoalKind, MazeDefinition, ParsedRound, RoundDefinition } from '../rounds/round-format.js'
import { drawClimbIcon } from './climb-sprites.js'
import type { ClimbIconKind } from './climb-sprites.js'
import { BEE_TEXT_COLORS, lookOfWorld, SCENE_INK } from './palette.js'
import type { WorldLook } from './palette.js'

/** The dot a pest leaves on a thumbnail: a warm red that reads on every sky. */
export const THUMBNAIL_PEST = '#e0553a'
/** The dot a treat or the boss leaves. */
export const THUMBNAIL_TREAT = '#ffd23f'
/** A maze door's dot: the colour every door letter shares on a thumbnail. */
export const THUMBNAIL_DOOR = '#7fd6ff'
/** The icon each climb goal wears on its thumbnail (and on the look's goal card). */
export const GOAL_ICONS: Readonly<Record<GoalKind, ClimbIconKind>> = Object.freeze({
  keys: 'key', levers: 'lever', tide: 'tide', carry: 'jar',
})
/** A goal's icon is this share of the drawn map's width. */
const GOAL_ICON_SHARE = 0.3
/** A map the game cannot read: a dim box with a cross. */
const THUMBNAIL_BROKEN = '#3a2a1c'

const blockFill = (look: WorldLook, kind: CellKind): string | null => {
  if (kind === 'solid') return look.solid.fill
  if (kind === 'ledge') return look.ledge.fill
  if (kind === 'trampoline') return look.trampoline.pad
  if (kind === 'air') return null
  const unhandled: never = kind
  return unhandled
}

/** Paints `definition` into the box (0, 0, w, h), fitted and centred. Blocks
 *  of one kind side by side in a row paint as one rectangle, so a whole map
 *  costs about one paint a run. A map the game cannot read paints a crossed
 *  box and never throws. */
export function drawRoundThumbnail(ctx: CanvasRenderingContext2D, definition: RoundDefinition, w: number, h: number): void {
  if (!(w > 0 && h > 0)) return
  let parsed: ParsedRound
  try {
    parsed = parseRound(definition)
  } catch {
    drawBrokenThumbnail(ctx, w, h)
    return
  }
  const look = lookOfWorld(definition.world)
  const rows = parsed.cells.length
  const cell = Math.min(w / ROUND_COLUMNS, h / rows)
  const left = (w - cell * ROUND_COLUMNS) / 2
  const top = (h - cell * rows) / 2
  ctx.save()
  ctx.fillStyle = look.sky[1]
  ctx.fillRect(left, top, cell * ROUND_COLUMNS, cell * rows)
  parsed.cells.forEach((line, row) => {
    let col = 0
    while (col < line.length) {
      const kind = line[col]
      let end = col + 1
      while (end < line.length && line[end] === kind) end++
      const fill = blockFill(look, kind)
      if (fill) {
        ctx.fillStyle = fill
        ctx.fillRect(left + col * cell, top + row * cell, (end - col) * cell, cell)
      }
      col = end
    }
  })
  const dot = (col: number, row: number, colour: string): void => {
    ctx.fillStyle = colour
    ctx.fillRect(left + col * cell, top + row * cell, cell, cell)
  }
  for (const treat of parsed.treats) dot(treat.col, treat.row, THUMBNAIL_TREAT)
  if (parsed.boss) dot(parsed.boss.col, parsed.boss.row, THUMBNAIL_TREAT)
  for (const enemy of parsed.enemies) dot(enemy.col, enemy.row, THUMBNAIL_PEST)
  parsed.starts.forEach((start, bee) => dot(start.col, start.row, BEE_TEXT_COLORS[bee]))
  ctx.restore()
  if (parsed.climb) {
    // A goal climb wears its goal's icon in its top corner, inside the map.
    const size = cell * ROUND_COLUMNS * GOAL_ICON_SHARE
    drawClimbIcon(ctx, GOAL_ICONS[parsed.climb.goal], left + size / 2, top + size / 2, size, true, 0)
  }
}

const hexFill = (look: WorldLook, kind: HexKind): string | null => {
  if (kind === 'floor') return look.ledge.fill
  if (kind === 'door' || kind === 'pad' || kind === 'drift') return THUMBNAIL_DOOR
  if (kind === 'none') return null
  const unhandled: never = kind
  return unhandled
}

/** Paints a hive maze into the box (0, 0, w, h), fitted and centred: one
 *  square a hex, odd rows half a hex to the right, the doors in one colour,
 *  the bees' start and the treasure as dots. A dark maze keeps its sky in the
 *  scene ink. A maze the game cannot read paints a crossed box. */
export function drawMazeThumbnail(ctx: CanvasRenderingContext2D, maze: MazeDefinition, w: number, h: number): void {
  if (!(w > 0 && h > 0)) return
  let parsed: ParsedMaze
  try {
    parsed = parseMaze(maze)
  } catch {
    drawBrokenThumbnail(ctx, w, h)
    return
  }
  const look = lookOfWorld(maze.world)
  // Half a hex more across, for the odd rows' shift.
  const across = parsed.columns + 0.5
  const cell = Math.min(w / across, h / parsed.rows)
  const left = (w - cell * across) / 2
  const top = (h - cell * parsed.rows) / 2
  const x = (col: number, row: number): number => left + (col + (row % 2) / 2) * cell
  ctx.save()
  ctx.fillStyle = maze.dark === true ? SCENE_INK : look.sky[1]
  ctx.fillRect(left, top, cell * across, cell * parsed.rows)
  parsed.hexes.forEach((line, row) => line.forEach((kind, col) => {
    const fill = hexFill(look, kind)
    if (!fill) return
    ctx.fillStyle = fill
    ctx.fillRect(x(col, row), top + row * cell, cell, cell)
  }))
  ctx.fillStyle = THUMBNAIL_TREAT
  ctx.fillRect(x(parsed.treasure.col, parsed.treasure.row), top + parsed.treasure.row * cell, cell, cell)
  ctx.fillStyle = BEE_TEXT_COLORS[0]
  ctx.fillRect(x(parsed.start.col, parsed.start.row), top + parsed.start.row * cell, cell, cell)
  ctx.restore()
}

function drawBrokenThumbnail(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save()
  ctx.fillStyle = THUMBNAIL_BROKEN
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = SCENE_INK
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(w, h)
  ctx.moveTo(w, 0)
  ctx.lineTo(0, h)
  ctx.stroke()
  ctx.restore()
}
