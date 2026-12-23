// games/bubble/art/maze-art.ts
//
// THE HIVE MAZE AND ITS GATE. A maze room is drawn in place of the terrain
// and the world's ambience: a warm dark hive inside, then every hex of the
// map (wax floor, doors in their letters' colours, landing pads, drifting
// doors), the nectar and the Sun Cell; in a dark maze only what the bees
// see now or have seen. The bees walk it hex to hex and sink through doors.
// In a cleared normal round the gate to the world's maze stands glowing on
// its spot, its ring emptying as it closes. Everything is in playfield units,
// and everything moves with `time` alone: no random draw.

import { MAZE_GATE_TIME, MAZE_HEX_RADIUS, WORLD_HEIGHT, WORLD_WIDTH } from '../engine/constants.js'
import { doorScale, driftTarget, hexCenter, mazeLight, walkerHex } from '../engine/maze-geometry.js'
import type { MazeGateState, MazeState, MazeWalker, PlayerState, World } from '../engine/types.js'
import { hexKey, mazeHexAt } from '../rounds/maze-format.js'
import type { HexPoint, ParsedMaze } from '../rounds/maze-format.js'
import { drawBee } from './bee-sprite.js'
import { SCENE_INK } from './palette.js'

const TAU = Math.PI * 2

/** Each door letter's colour: the two ends of a pair, or a one-way door and its pad, share it. */
export const MAZE_DOOR_COLOURS: Readonly<Record<string, string>> = Object.freeze({
  a: '#ff6b5a', b: '#4fb8ff', c: '#6fd35a', d: '#b07cff', e: '#ffa23a', f: '#ff7ad9', g: '#35d0c0', h: '#f2e14a',
})

/** The wax floor, its rim and its highlight. */
const WAX = '#f3cd6a'
const WAX_RIM = '#a8641a'
/** A hex a dark maze has never shown. */
const DARK_HEX = '#140b04'
/** The wash over a hex seen before but not in sight now. */
const SEEN_WASH = 'rgba(12, 7, 2, 0.55)'
/** How far two bees on one hex stand apart. */
const SHARED_HEX_GAP = 4
/** Seconds a drifting door's hue takes to go round. */
const DRIFT_HUE_PERIOD = 6

/** A door letter's colour, lower or upper case; gold for anything else. */
export function mazeDoorColour(letter: string): string {
  return MAZE_DOOR_COLOURS[letter.toLowerCase()] ?? '#ffd640'
}

/** A drifting door's colour now: a hue that goes round with time. */
export function driftColour(time: number, index: number): string {
  const hue = (((time / DRIFT_HUE_PERIOD + index * 0.17) % 1) + 1) % 1
  return `hsl(${Math.round(hue * 360)}, 85%, 62%)`
}

/** A small fixed tint per hex, from its place (never a random draw): -1..1. */
function hexTint(col: number, row: number): number {
  let h = Math.imul(col + 1, 374761393) ^ Math.imul(row + 1, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (((h ^ (h >>> 16)) >>> 0) % 1000) / 500 - 1
}

/** A pointy-top hex as a fresh path. */
function hexPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    const px = x + Math.cos(a) * r
    const py = y + Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/** The wax a hex is made of: fill, darker rim, a soft highlight top left. */
function drawWax(ctx: CanvasRenderingContext2D, x: number, y: number, col: number, row: number): void {
  const r = MAZE_HEX_RADIUS - 0.6
  hexPath(ctx, x, y, r)
  const tint = hexTint(col, row)
  const light = 62 + tint * 4
  ctx.fillStyle = `hsl(${Math.round(42 + tint * 4)}, 82%, ${light.toFixed(1)}%)`
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = WAX_RIM
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x - r * 0.3, y - r * 0.32, r * 0.34, 0, TAU)
  ctx.fillStyle = 'rgba(255, 250, 224, 0.35)'
  ctx.fill()
}

/** A two-way door: its colour and an iris of three rings turning slowly. */
function drawTwoWayDoor(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string, time: number): void {
  const r = MAZE_HEX_RADIUS - 0.6
  hexPath(ctx, x, y, r)
  ctx.fillStyle = colour
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)'
  for (let ring = 0; ring < 3; ring++) {
    const turn = time * (0.8 + ring * 0.35) * (ring % 2 === 0 ? 1 : -1)
    ctx.beginPath()
    ctx.arc(x, y, r * (0.28 + ring * 0.2), turn, turn + Math.PI * 1.4)
    ctx.stroke()
  }
}

/** A one-way door: its colour and a white chevron pointing at its pad on screen. */
function drawOneWayDoor(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string, angle: number): void {
  const r = MAZE_HEX_RADIUS - 0.6
  hexPath(ctx, x, y, r)
  ctx.fillStyle = colour
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(-r * 0.2, -r * 0.42)
  ctx.lineTo(r * 0.32, 0)
  ctx.lineTo(-r * 0.2, r * 0.42)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.lineWidth = 3
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.restore()
}

/** A landing pad: wax with a ring of its door's colour and a dot in the middle. */
function drawPad(ctx: CanvasRenderingContext2D, x: number, y: number, col: number, row: number, colour: string): void {
  drawWax(ctx, x, y, col, row)
  ctx.beginPath()
  ctx.arc(x, y, MAZE_HEX_RADIUS * 0.5, 0, TAU)
  ctx.lineWidth = 2.4
  ctx.strokeStyle = colour
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, 2.2, 0, TAU)
  ctx.fillStyle = colour
  ctx.fill()
}

/** A drifting door: a hue that cycles, and a band of shimmer sweeping across it. */
function drawDriftDoor(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string, time: number): void {
  const r = MAZE_HEX_RADIUS - 0.6
  hexPath(ctx, x, y, r)
  ctx.fillStyle = colour
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.save()
  hexPath(ctx, x, y, r)
  ctx.clip()
  const sweep = ((time * 0.9) % 1) * r * 3 - r * 1.5
  ctx.beginPath()
  ctx.moveTo(x + sweep - r * 0.3, y - r)
  ctx.lineTo(x + sweep + r * 0.1, y - r)
  ctx.lineTo(x + sweep - r * 0.3, y + r)
  ctx.lineTo(x + sweep - r * 0.7, y + r)
  ctx.closePath()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
  ctx.fill()
  ctx.restore()
}

/** A drop of nectar: amber, with a highlight, wobbling. */
function drawNectar(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, phase: number): void {
  const wobble = Math.sin(time * 4 + phase) * 0.08
  ctx.save()
  ctx.translate(x, y + 1)
  ctx.scale(1 + wobble, 1 - wobble)
  ctx.beginPath()
  ctx.moveTo(0, -7)
  ctx.bezierCurveTo(4.5, -2, 5.5, 1, 5.5, 2.5)
  ctx.arc(0, 2.5, 5.5, 0, Math.PI)
  ctx.bezierCurveTo(-5.5, 1, -4.5, -2, 0, -7)
  ctx.closePath()
  ctx.fillStyle = '#ff9f1a'
  ctx.fill()
  ctx.lineWidth = 1.2
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(-1.8, 1.2, 1.4, 0, TAU)
  ctx.fillStyle = '#fff4c8'
  ctx.fill()
  ctx.restore()
}

/** The Sun Cell: a capped royal cell glowing gold, slow rays behind it. */
function drawSunCell(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.save()
  const glow = ctx.createRadialGradient(x, y, 2, x, y, MAZE_HEX_RADIUS * 1.6)
  glow.addColorStop(0, 'rgba(255, 236, 140, 0.75)')
  glow.addColorStop(1, 'rgba(255, 236, 140, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, MAZE_HEX_RADIUS * 1.6, 0, TAU)
  ctx.fill()
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = time * 0.35 + (i / 8) * TAU
    ctx.moveTo(x, y)
    ctx.arc(x, y, MAZE_HEX_RADIUS * 1.4, a, a + 0.18)
    ctx.closePath()
  }
  ctx.fillStyle = 'rgba(255, 248, 200, 0.4)'
  ctx.fill()
  // The cell, longer than wide, with its domed cap.
  ctx.beginPath()
  ctx.moveTo(x - 6, y + 8)
  ctx.lineTo(x - 6, y - 3)
  ctx.arc(x, y - 3, 6, Math.PI, 0)
  ctx.lineTo(x + 6, y + 8)
  ctx.closePath()
  ctx.fillStyle = '#ffd640'
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x - 2, y - 4, 1.8, 0, TAU)
  ctx.fillStyle = '#fffbe0'
  ctx.fill()
  ctx.restore()
}

/** The Sun Cell as a small icon, `size` across, centred at (x, y) (the maze clock's). */
export function drawSunCellIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, time: number): void {
  if (!(size > 0)) return
  const scale = size / (MAZE_HEX_RADIUS * 2)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  drawSunCell(ctx, 0, 0, time)
  ctx.restore()
}

/** The hive's inside behind the map: an amber-brown fall of light and a faint large comb. */
function drawHiveInside(ctx: CanvasRenderingContext2D): void {
  const fall = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT)
  fall.addColorStop(0, '#5a3210')
  fall.addColorStop(1, '#22120a')
  ctx.fillStyle = fall
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
  const big = 42
  const across = big * Math.sqrt(3)
  ctx.lineWidth = 1.2
  ctx.strokeStyle = 'rgba(255, 200, 110, 0.07)'
  for (let row = 0; row * big * 1.5 < WORLD_HEIGHT + big; row++) {
    for (let col = -1; col * across < WORLD_WIDTH + across; col++) {
      hexPath(ctx, col * across + (row % 2) * (across / 2), row * big * 1.5, big - 2)
      ctx.stroke()
    }
  }
}

/** Is any neighbour of a gap hex a hex a bee walks on? Then its rim shows the wall. */
function bordersFloor(parsed: ParsedMaze, col: number, row: number): boolean {
  const s = ((row % 2) + 2) % 2
  const around: readonly HexPoint[] = [
    { col: col + 1, row }, { col: col - 1, row },
    { col: col + s, row: row - 1 }, { col: col - 1 + s, row: row - 1 },
    { col: col + s, row: row + 1 }, { col: col - 1 + s, row: row + 1 },
  ]
  return around.some(point => mazeHexAt(parsed, point) !== 'none')
}

/** Where a drifting door sends a bee now, for each drift door's index. */
function driftTargets(parsed: ParsedMaze, time: number): HexPoint[] {
  if (parsed.drifts.length < 2) return []
  return parsed.drifts.map((_, index) => driftTarget(parsed, index, time))
}

/** One hex of the map, drawn as it is (never washed or hidden). */
function drawHex(ctx: CanvasRenderingContext2D, maze: MazeState, col: number, row: number, time: number): void {
  const parsed = maze.parsed
  const kind = mazeHexAt(parsed, { col, row })
  const { x, y } = hexCenter(parsed, col, row)
  const key = hexKey(parsed.columns, col, row)
  switch (kind) {
    case 'none':
      if (bordersFloor(parsed, col, row)) {
        hexPath(ctx, x, y, MAZE_HEX_RADIUS - 2)
        ctx.lineWidth = 2
        ctx.strokeStyle = 'rgba(8, 4, 0, 0.45)'
        ctx.stroke()
      }
      return
    case 'floor':
      drawWax(ctx, x, y, col, row)
      return
    case 'door': {
      const door = parsed.doors.get(key)
      const colour = mazeDoorColour(door?.letter ?? '')
      if (door && door.kind === 'one-way') {
        const to = hexCenter(parsed, door.to.col, door.to.row)
        drawOneWayDoor(ctx, x, y, colour, Math.atan2(to.y - y, to.x - x))
      } else drawTwoWayDoor(ctx, x, y, colour, time)
      return
    }
    case 'pad':
      drawPad(ctx, x, y, col, row, mazeDoorColour(parsed.pads.get(key) ?? ''))
      return
    case 'drift': {
      const index = parsed.drifts.findIndex(point => point.col === col && point.row === row)
      drawDriftDoor(ctx, x, y, driftColour(time, index), time)
      return
    }
    default: {
      const unhandled: never = kind
      void unhandled
    }
  }
}

/** A maze room, in place of the terrain and the ambience (playfield units). */
export function drawMazeRoom(ctx: CanvasRenderingContext2D, world: World, time: number): void {
  const maze = world.maze
  ctx.save()
  drawHiveInside(ctx)
  if (!maze) {
    ctx.restore()
    return
  }
  const parsed = maze.parsed
  const targets = driftTargets(parsed, maze.time)
  for (let row = 0; row < parsed.rows; row++) {
    for (let col = 0; col < parsed.columns; col++) {
      const light = mazeLight(maze, col, row)
      const { x, y } = hexCenter(parsed, col, row)
      if (light === 'dark') {
        if (mazeHexAt(parsed, { col, row }) === 'none') continue
        hexPath(ctx, x, y, MAZE_HEX_RADIUS - 0.6)
        ctx.fillStyle = DARK_HEX
        ctx.fill()
        continue
      }
      drawHex(ctx, maze, col, row, time)
      const key = hexKey(parsed.columns, col, row)
      if (maze.nectar[key]) drawNectar(ctx, x, y, time, col * 1.7 + row)
      if (maze.finder === -1 && parsed.treasure.col === col && parsed.treasure.row === row) drawSunCell(ctx, x, y, time)
      // The hex a drifting door leads to now pulses faintly in its hue.
      targets.forEach((target, index) => {
        if (target.col !== col || target.row !== row) return
        hexPath(ctx, x, y, MAZE_HEX_RADIUS - 3)
        ctx.globalAlpha = 0.35 + 0.3 * Math.sin(time * 5)
        ctx.lineWidth = 2.4
        ctx.strokeStyle = driftColour(time, index)
        ctx.stroke()
        ctx.globalAlpha = 1
      })
      if (light === 'seen' && mazeHexAt(parsed, { col, row }) !== 'none') {
        hexPath(ctx, x, y, MAZE_HEX_RADIUS)
        ctx.fillStyle = SEEN_WASH
        ctx.fill()
      }
    }
  }
  ctx.restore()
}

/** The colour of the door a walker is passing through. */
function walkerDoorColour(maze: MazeState, walker: MazeWalker, time: number): string {
  const parsed = maze.parsed
  const key = hexKey(parsed.columns, walker.col, walker.row)
  const door = parsed.doors.get(key)
  if (door) return mazeDoorColour(door.letter)
  const pad = parsed.pads.get(key)
  if (pad) return mazeDoorColour(pad)
  const drift = parsed.drifts.findIndex(point => point.col === walker.col && point.row === walker.row)
  return drift >= 0 ? driftColour(time, drift) : mazeDoorColour('')
}

/** The bees at their walkers. Inside a door a bee shrinks and grows back about
 *  its middle, in a swirl of the door's colour; two bees on one hex stand a
 *  little apart. `draw` draws one bee (the renderer's, with its flick and flare). */
export function drawMazeBees(
  ctx: CanvasRenderingContext2D, world: World, players: readonly PlayerState[], time: number,
  draw: (ctx: CanvasRenderingContext2D, player: PlayerState, time: number) => void = drawBee,
): void {
  const maze = world.maze
  if (!maze) return
  const walkers = maze.walkers
  const shared = walkers.length > 1 && walkers.every(walker => {
    const at = walkerHex(walker)
    const first = walkerHex(walkers[0])
    return at.col === first.col && at.row === first.row
  })
  for (const player of players) {
    const walker = walkers.find(candidate => candidate.slot === player.slot)
    if (!walker || player.phase === 'out') continue
    const cx = player.body.x + player.body.w / 2
    const cy = player.body.y + player.body.h / 2
    const scale = doorScale(walker)
    const apart = shared ? (player.slot === 0 ? -SHARED_HEX_GAP / 2 : SHARED_HEX_GAP / 2) : 0
    ctx.save()
    try {
      if (walker.doorTime > 0) {
        // The swirl the bee sinks into.
        ctx.lineWidth = 2
        ctx.strokeStyle = walkerDoorColour(maze, walker, time)
        for (let arm = 0; arm < 3; arm++) {
          const a = time * 9 + (arm * TAU) / 3
          ctx.beginPath()
          ctx.arc(cx + apart, cy, MAZE_HEX_RADIUS * (0.45 + 0.2 * (1 - scale)), a, a + 1.6)
          ctx.stroke()
        }
      }
      ctx.translate(cx + apart, cy)
      ctx.scale(Math.max(0.01, scale), Math.max(0.01, scale))
      ctx.translate(-cx, -cy)
      draw(ctx, player, time)
    } finally {
      ctx.restore()
    }
  }
}

/** The gate to the world's hive maze: a large glowing hex standing on its
 *  spot, a gold rim, a violet-to-gold iris turning inside, sparkles rising,
 *  and a thin ring round it that empties as its time runs out. */
export function drawMazeGate(ctx: CanvasRenderingContext2D, gate: MazeGateState, time: number): void {
  const body = gate.body
  const x = body.x + body.w / 2
  const y = body.y + body.h / 2
  const r = Math.max(1, Math.min(body.w, body.h) / 2)
  ctx.save()
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.7)
  glow.addColorStop(0, 'rgba(255, 226, 140, 0.55)')
  glow.addColorStop(1, 'rgba(255, 226, 140, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, r * 1.7, 0, TAU)
  ctx.fill()
  hexPath(ctx, x, y, r)
  const iris = ctx.createRadialGradient(x, y, 1, x, y, r)
  iris.addColorStop(0, '#ffe680')
  iris.addColorStop(1, '#7a3cc8')
  ctx.fillStyle = iris
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#ffc83a'
  ctx.stroke()
  ctx.lineWidth = 1.2
  ctx.strokeStyle = SCENE_INK
  hexPath(ctx, x, y, r + 1.8)
  ctx.stroke()
  // The swirl inside.
  ctx.lineWidth = 1.8
  ctx.strokeStyle = 'rgba(255, 250, 220, 0.8)'
  for (let arm = 0; arm < 3; arm++) {
    const a = time * 2.4 + (arm * TAU) / 3
    ctx.beginPath()
    ctx.arc(x, y, r * 0.55, a, a + 1.9)
    ctx.stroke()
  }
  // Sparkles rising from it.
  ctx.fillStyle = '#fff6c8'
  for (let i = 0; i < 5; i++) {
    const rise = ((time * 0.7 + i / 5) % 1)
    const sx = x + Math.sin(i * 2.3 + time) * r * 0.7
    const sy = y - r * 0.4 - rise * r * 1.4
    ctx.globalAlpha = 1 - rise
    ctx.beginPath()
    ctx.arc(sx, sy, 1.4, 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  // The ring that empties with the gate's time.
  const share = Math.max(0, Math.min(1, gate.timer / MAZE_GATE_TIME))
  if (share > 0) {
    ctx.beginPath()
    ctx.arc(x, y, r + 5, -Math.PI / 2, -Math.PI / 2 + share * TAU)
    ctx.lineWidth = 2
    ctx.strokeStyle = '#ffe680'
    ctx.stroke()
  }
  ctx.restore()
}
