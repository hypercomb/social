// games/bubble/art/chaser-sprite.ts
//
// THE SMOKE. A churning puff of soot: lobes that roll slowly round its middle
// under one dark outline, a lighter crown where the light catches it, wisps
// trailing behind it, and a face that means it: narrowed yellow eyes that
// follow its bee and a fanged grin. It swells and darkens as it arrives and
// thins away as it leaves (its presence).

import { CHASER_RADIUS } from '../engine/constants.js'
import type { ChaserState } from '../engine/types.js'

const BODY = '#5f566e'
const LIGHT = '#8b819c'
const OUTLINE = '#1e1827'
const WISP = 'rgba(110, 100, 126, 0.55)'
const EYE = '#ffe25a'
const PUPIL = '#1a0f08'
const MOUTH = '#170f1e'
const FANG = '#f4eefa'
const TAU = Math.PI * 2

/** The lobes of the puff: [angle, distance, radius], turned slowly as it churns. */
const LOBES = [
  0.0, 7.4, 6.0,
  0.95, 7.8, 5.4,
  1.9, 7.0, 6.2,
  2.85, 7.8, 5.6,
  3.8, 7.2, 6.0,
  4.75, 7.6, 5.4,
  5.6, 7.0, 5.8,
]

function lobesPath(ctx: CanvasRenderingContext2D, turn: number, time: number, grow: number): void {
  ctx.beginPath()
  for (let i = 0; i < LOBES.length; i += 3) {
    const a = LOBES[i] + turn
    const d = LOBES[i + 1]
    const r = LOBES[i + 2] + Math.sin(time * 3.1 + i) * 0.6 + grow
    const x = Math.cos(a) * d
    const y = Math.sin(a) * d * 0.86
    ctx.moveTo(x + r, y)
    ctx.arc(x, y, r, 0, TAU)
  }
  ctx.moveTo(9, 0)
  ctx.arc(0, 0, 9 + grow, 0, TAU)
}

/** A puff of smoke centred at (chaser.x, chaser.y), faded by its presence. */
export function drawChaser(ctx: CanvasRenderingContext2D, chaser: ChaserState, time: number): void {
  if (!(chaser.presence > 0)) return
  const presence = chaser.presence > 1 ? 1 : chaser.presence
  const size = (CHASER_RADIUS / 14) * (0.6 + 0.4 * presence)
  const turn = time * 0.7 + chaser.id
  const speed = Math.hypot(chaser.vx, chaser.vy)
  const look = speed > 1 ? chaser.vx / speed : 0
  const lookY = speed > 1 ? chaser.vy / speed : 0

  ctx.save()
  ctx.translate(chaser.x, chaser.y)
  ctx.globalAlpha *= presence
  ctx.scale(size, size)

  // Wisps left behind, the way it came.
  if (speed > 1) {
    const backX = -chaser.vx / speed
    const backY = -chaser.vy / speed
    ctx.fillStyle = WISP
    for (let i = 1; i <= 3; i++) {
      const sway = Math.sin(time * 4 + i * 1.7) * 1.6
      const d = 9 + i * 5
      ctx.beginPath()
      ctx.arc(backX * d - backY * sway, backY * d + backX * sway, 5 - i * 1.2, 0, TAU)
      ctx.fill()
    }
  }

  // One outline round every lobe: stroke them all, then fill them all over it.
  lobesPath(ctx, turn, time, 0)
  ctx.lineWidth = 3
  ctx.strokeStyle = OUTLINE
  ctx.stroke()
  ctx.fillStyle = BODY
  ctx.fill()
  // The lighter crown where the light catches the top of the puff.
  ctx.fillStyle = LIGHT
  ctx.beginPath()
  ctx.arc(-4.2, -6.6, 4.2, 0, TAU)
  ctx.moveTo(4.6, -6.4)
  ctx.arc(1.4, -7.4, 3.2, 0, TAU)
  ctx.moveTo(-6.4, -2.4)
  ctx.arc(-8.6, -2.4, 2.2, 0, TAU)
  ctx.fill()

  // Narrowed eyes, slanting in, that watch where it is going.
  const px = look * 0.8
  const py = lookY * 0.5
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath()
    ctx.moveTo(side * 1.6, -1.6)
    ctx.lineTo(side * 7.2, -4.4)
    ctx.quadraticCurveTo(side * 7.6, 0.6, side * 3.6, 0.8)
    ctx.quadraticCurveTo(side * 1.6, 0.6, side * 1.6, -1.6)
    ctx.closePath()
    ctx.fillStyle = EYE
    ctx.fill()
    ctx.lineWidth = 1.2
    ctx.strokeStyle = OUTLINE
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.lineJoin = 'miter'
    ctx.fillStyle = PUPIL
    ctx.beginPath()
    ctx.ellipse(side * 4.4 + px, -1.0 + py, 0.95, 1.5, 0, 0, TAU)
    ctx.fill()
  }
  // A fanged grin.
  ctx.beginPath()
  ctx.moveTo(-5, 3.4)
  ctx.quadraticCurveTo(0, 8.8, 5, 3.4)
  ctx.quadraticCurveTo(0, 5.6, -5, 3.4)
  ctx.closePath()
  ctx.fillStyle = MOUTH
  ctx.fill()
  ctx.fillStyle = FANG
  ctx.beginPath()
  ctx.moveTo(-2.6, 4.6)
  ctx.lineTo(-1.8, 6.4)
  ctx.lineTo(-1.1, 4.9)
  ctx.moveTo(2.6, 4.6)
  ctx.lineTo(1.8, 6.4)
  ctx.lineTo(1.1, 4.9)
  ctx.fill()
  ctx.restore()
}
