import { TILE } from '../engine/constants.js'
import { boxCenterX, boxCenterY, clamp } from '../engine/geometry.js'
import type { Box, World } from '../engine/types.js'
import { ROUND_ROWS } from '../rounds/round-format.js'
import { POWER_GOLD, SCENE_INK } from './palette.js'

export type ClimbIconKind = 'key' | 'lever' | 'jar' | 'door' | 'tide'

const WAX_LIGHT = '#fff0a3'
const WAX_EDGE = '#c17b24'
const HONEY_DARK = '#754020'
const LEAF = '#81b461'
const PETAL = '#efa5a5'
const GATE_OPEN_TIME = 0.4
const FORMS: Record<ClimbIconKind, (ctx: CanvasRenderingContext2D, lit: boolean) => void> = {
  key: keyShape,
  lever: leverShape,
  jar: jarShape,
  door: doorShape,
  tide: tideIcon,
}

function fillLine(ctx: CanvasRenderingContext2D, colour: string): void {
  ctx.fillStyle = colour
  ctx.strokeStyle = SCENE_INK
  ctx.lineWidth = 0.065
  ctx.lineJoin = 'round'
  ctx.fill()
  ctx.stroke()
}

function polygon(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[]): void {
  ctx.beginPath()
  const [first, ...rest] = points
  ctx.moveTo(first[0], first[1])
  for (const [x, y] of rest) ctx.lineTo(x, y)
  ctx.closePath()
}

function hex(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  polygon(ctx, [[x - rx, y], [x - rx / 2, y - ry], [x + rx / 2, y - ry],
    [x + rx, y], [x + rx / 2, y + ry], [x - rx / 2, y + ry]])
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string): void {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  fillLine(ctx, colour)
}

function keyShape(ctx: CanvasRenderingContext2D, lit: boolean): void {
  ctx.rotate(-Math.PI / 5)
  polygon(ctx, [[-0.15, -0.075], [0.42, -0.075], [0.42, 0.17], [0.31, 0.17],
    [0.31, 0.08], [0.19, 0.08], [0.19, 0.2], [0.08, 0.2], [0.08, 0.08], [-0.15, 0.08]])
  fillLine(ctx, lit ? WAX_LIGHT : POWER_GOLD)
  circle(ctx, -0.23, 0, 0.19, POWER_GOLD)
  circle(ctx, -0.26, -0.047, 0.072, WAX_LIGHT)
}

function leverShape(ctx: CanvasRenderingContext2D, pulled: boolean): void {
  polygon(ctx, [[-0.29, 0.44], [-0.21, 0.27], [0.21, 0.27], [0.3, 0.44]])
  fillLine(ctx, WAX_EDGE)
  ctx.translate(0, 0.29)
  ctx.rotate(pulled ? 0.85 : -0.26)
  ctx.beginPath()
  ctx.moveTo(-0.04, 0)
  ctx.quadraticCurveTo(0.05, -0.23, -0.02, -0.51)
  ctx.lineTo(0.08, -0.54)
  ctx.quadraticCurveTo(0.16, -0.28, 0.07, 0)
  ctx.closePath()
  fillLine(ctx, LEAF)
  for (let lobe = 0; lobe < 5; lobe++) {
    const a = lobe * Math.PI * 2 / 5
    circle(ctx, 0.04 + Math.cos(a) * 0.125, -0.53 + Math.sin(a) * 0.125, 0.108, PETAL)
  }
  circle(ctx, 0.04, -0.53, 0.101, WAX_LIGHT)
}

function jarShape(ctx: CanvasRenderingContext2D, lit: boolean): void {
  ctx.beginPath()
  ctx.moveTo(-0.22, -0.3)
  ctx.bezierCurveTo(-0.49, -0.13, -0.5, 0.44, 0, 0.44)
  ctx.bezierCurveTo(0.5, 0.44, 0.49, -0.13, 0.22, -0.3)
  ctx.closePath()
  fillLine(ctx, lit ? WAX_LIGHT : '#e6b854')
  polygon(ctx, [[-0.25, -0.31], [-0.22, -0.45], [0.22, -0.45], [0.25, -0.31]])
  fillLine(ctx, WAX_EDGE)
  polygon(ctx, [[-0.19, -0.02], [-0.09, 0.07], [0, -0.065], [0.09, 0.07],
    [0.19, -0.02], [0.15, 0.23], [-0.15, 0.23]])
  fillLine(ctx, POWER_GOLD)
}

function doorShape(ctx: CanvasRenderingContext2D, open: boolean): void {
  hex(ctx, 0, 0, 0.49, 0.46)
  fillLine(ctx, POWER_GOLD)
  hex(ctx, 0, 0, 0.39, 0.36)
  fillLine(ctx, open ? HONEY_DARK : WAX_EDGE)
  if (!open) return
  for (const [x, y] of [[-0.15, -0.09], [0.15, -0.09], [0, 0.14]]) {
    hex(ctx, x, y, 0.16, 0.14)
    fillLine(ctx, WAX_LIGHT)
  }
}

function tideIcon(ctx: CanvasRenderingContext2D, lit: boolean): void {
  ctx.beginPath()
  ctx.moveTo(-0.47, 0.02)
  ctx.quadraticCurveTo(-0.35, -0.25, -0.18, -0.08)
  ctx.quadraticCurveTo(0, 0.09, 0.18, -0.08)
  ctx.quadraticCurveTo(0.35, -0.25, 0.47, 0.02)
  ctx.lineTo(0.44, 0.32)
  ctx.lineTo(-0.44, 0.32)
  ctx.closePath()
  fillLine(ctx, lit ? WAX_LIGHT : POWER_GOLD)
}

function at(
  ctx: CanvasRenderingContext2D, x: number, y: number, size: number, draw: () => void,
): void {
  ctx.save()
  try {
    ctx.translate(x, y)
    ctx.scale(size, size)
    draw()
  } finally {
    ctx.restore()
  }
}

export function drawClimbIcon(
  ctx: CanvasRenderingContext2D, kind: ClimbIconKind, x: number, y: number, size: number, lit: boolean, time: number,
): void {
  if (!(size > 0)) return
  const bob = kind === 'key' && lit ? Math.sin(time * 4) * size * 0.06 : 0
  at(ctx, x, y + bob, size, () => FORMS[kind](ctx, lit))
}

function drawDoor(ctx: CanvasRenderingContext2D, world: World, door: Box, open: boolean, time: number): void {
  const climb = world.climb!
  const size = 2 * TILE
  const x = boxCenterX(door)
  const y = door.y + door.h - size / 2
  at(ctx, x, y, size, () => {
    if (open) {
      ctx.shadowColor = POWER_GOLD
      ctx.shadowBlur = 7 + Math.sin(time * 3) * 3
    }
    doorShape(ctx, open)
    ctx.shadowBlur = 0
    if (open) return
    for (const [index, taken] of climb.keysTaken.entries()) {
      if (taken) continue
      const angle = index / climb.keys.length * Math.PI * 2 - Math.PI / 2
      circle(ctx, Math.cos(angle) * 0.22, Math.sin(angle) * 0.22, 0.072, WAX_LIGHT)
    }
  })
}

function drawGates(ctx: CanvasRenderingContext2D, world: World): void {
  const climb = world.climb!
  for (const { row, col } of world.round.climb?.gates ?? []) {
    const band = Math.floor(row / ROUND_ROWS)
    const openedAt = climb.bandOpenedAt[band]
    const progress = openedAt === null ? 0 : clamp((world.time - openedAt) / GATE_OPEN_TIME, 0, 1)
    if (progress >= 1) continue
    at(ctx, (col + 0.5) * TILE, (row + 0.5) * TILE, TILE, () => {
      ctx.globalAlpha *= 1 - progress
      for (const offset of [-0.33, 0, 0.33]) {
        const y = offset * (1 + progress * 2)
        polygon(ctx, [[-0.49, y], [-0.37, y - 0.14], [0.37, y - 0.14],
          [0.49, y], [0.37, y + 0.14], [-0.37, y + 0.14]])
        fillLine(ctx, offset === 0 ? WAX_LIGHT : POWER_GOLD)
      }
    })
  }
}

/** The climb objects behind the actors. */
export function drawClimbBack(ctx: CanvasRenderingContext2D, world: World, time: number): void {
  const climb = world.climb
  if (!climb) return
  drawGates(ctx, world)
  drawDoor(ctx, world, climb.door, climb.doorOpen, time)
  for (const [index, key] of climb.keys.entries()) {
    if (!climb.keysTaken[index]) drawClimbIcon(ctx, 'key', boxCenterX(key), boxCenterY(key), TILE, true, time)
  }
  for (const [index, lever] of climb.levers.entries()) {
    drawClimbIcon(ctx, 'lever', boxCenterX(lever), boxCenterY(lever), TILE, climb.leversPulled[index], time)
  }
  const jar = climb.jar
  if (jar && !jar.home && jar.holder === -1) {
    drawClimbIcon(ctx, 'jar', boxCenterX(jar.body), boxCenterY(jar.body), TILE, false, time)
  }
}

/** A carried jar and the tide over the actors. The tide follows world coordinates. */
export function drawClimbFront(ctx: CanvasRenderingContext2D, world: World, time: number): void {
  const climb = world.climb
  if (!climb) return
  const jar = climb.jar
  const holder = jar && !jar.home && world.players.find(player => player.slot === jar.holder)
  if (holder) drawClimbIcon(ctx, 'jar', boxCenterX(holder.body), holder.body.y - TILE / 3, TILE * 0.75, true, time)
  if (climb.goal !== 'tide' || climb.tide >= world.terrain.height) return

  const width = world.terrain.columns * TILE
  const rim: [number, number][] = []
  for (let x = 0; x <= width; x += TILE / 2) {
    rim.push([x, climb.tide + 1.8 * Math.sin(x / 21 - time * 2.3) + Math.sin(x / 13 + time)])
  }
  ctx.save()
  try {
    const shade = ctx.createLinearGradient(0, climb.tide, 0, climb.tide + TILE * 4)
    shade.addColorStop(0, '#f7a742a6')
    shade.addColorStop(1, '#945023db')
    polygon(ctx, [...rim, [width, world.terrain.height + TILE], [0, world.terrain.height + TILE]])
    ctx.fillStyle = shade
    ctx.fill()
    ctx.beginPath()
    for (const [index, [x, y]] of rim.entries()) {
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.lineWidth = 2
    ctx.strokeStyle = WAX_LIGHT
    ctx.stroke()
  } finally {
    ctx.restore()
  }
}
