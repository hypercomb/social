// games/bubble/art/boss-air-sprites.ts
//
// THE AIR BOSSES: the orb spider, the storm cloud and the giant Japanese
// hornet. Original drawings, each facing right inside its body box and
// mirrored by `facing`. A hit flashes every fill white; dying, a boss
// tumbles, falls and fades (the storm cloud thins and breaks into drops).

import type { BossState, Box } from '../engine/types.js'
import type { BossBrush } from './boss-ground-sprites.js'
import { bossBrush, enterBossFrame, paintPath } from './boss-ground-sprites.js'

const TAU = Math.PI * 2
/** The part of `value` after its whole number, always 0 up to 1, even for a negative time. */
const frac = (value: number): number => value - Math.floor(value)

// ── the orb spider (52 x 44) ─────────────────────────────────────────────

const ORB = { abdomen: '#6a2c5c', cross: '#f4e8c8', head: '#2a1424', leg: '#3a1e34', band: '#c99ab8', eye: '#ff5a6a', silk: 'rgba(240, 240, 255, 0.85)', puff: 'rgba(240, 236, 255, 0.8)' }
const ORB_W = 52
const ORB_H = 44

function drawOrbSpider(ctx: CanvasRenderingContext2D, boss: BossState, brush: BossBrush, time: number): void {
  const body = boss.body
  const splayed = boss.move === 'hang' || boss.move === 'drop'
  // The silk line from its point on the lid to its back.
  ctx.save()
  if (brush.dying > 0) ctx.globalAlpha *= 1 - brush.dying
  ctx.strokeStyle = brush.fill(ORB.silk)
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(boss.anchor.x, 0)
  ctx.lineTo(body.x + body.w / 2, body.y + body.h * 0.3)
  ctx.stroke()
  ctx.restore()
  enterBossFrame(ctx, boss, brush, ORB_W, ORB_H)
  // Eight banded legs, four a side; splayed wide while it hangs and spits.
  const reach = splayed ? 1.25 : 1
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 4; i++) {
      const wave = Math.sin(time * 6 + i * 1.3 + side) * 1.5
      const a = -0.9 + i * 0.6
      const kneeX = side * (9 + Math.cos(a) * 9) * reach
      const kneeY = -4 + Math.sin(a) * 9 - 6
      const footX = side * (13 + Math.cos(a) * 12) * reach
      const footY = Math.sin(a) * 12 + 8 + wave
      ctx.strokeStyle = brush.fill(ORB.leg)
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(side * 4, 2)
      ctx.lineTo(kneeX, kneeY)
      ctx.lineTo(footX, footY)
      ctx.stroke()
      ctx.fillStyle = brush.fill(ORB.band)
      ctx.beginPath()
      ctx.arc(kneeX, kneeY, 1.2, 0, TAU)
      ctx.fill()
    }
  }
  // The round plum abdomen with its cream cross and dots.
  ctx.beginPath()
  ctx.arc(-6, -2, 13, 0, TAU)
  paintPath(ctx, brush.fill(ORB.abdomen), brush.outline, 1.6)
  ctx.strokeStyle = brush.fill(ORB.cross)
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-6, -10)
  ctx.lineTo(-6, 6)
  ctx.moveTo(-13, -3)
  ctx.lineTo(1, -3)
  ctx.stroke()
  ctx.fillStyle = brush.fill(ORB.cross)
  ctx.beginPath()
  for (const [dx, dy] of [[-12, -9], [0, -9], [-12, 4], [0, 4]] as const) {
    ctx.moveTo(dx + 1.3, dy)
    ctx.arc(dx, dy, 1.3, 0, TAU)
  }
  ctx.fill()
  // The dark head and eight beady eyes.
  ctx.beginPath()
  ctx.arc(9, 4, 7, 0, TAU)
  paintPath(ctx, brush.fill(ORB.head), brush.outline, 1.3)
  ctx.fillStyle = brush.fill(ORB.eye)
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const ex = 7 + (i % 4) * 2.2
    const ey = 1 + Math.floor(i / 4) * 2.4
    ctx.moveTo(ex + 0.8, ey)
    ctx.arc(ex, ey, 0.8, 0, TAU)
  }
  ctx.fill()
  // Its mouth puffs while it spits.
  if (splayed) {
    const puff = 1.5 + Math.abs(Math.sin(time * 10)) * 1.5
    ctx.fillStyle = brush.fill(ORB.puff)
    ctx.beginPath()
    ctx.arc(16, 8, puff, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

// ── the storm cloud (80 x 40) ────────────────────────────────────────────

const CLOUD = { body: '#5c6878', billow: '#8e9aac', fringe: '#38404c', eye: '#f6eca0', pupil: '#2a2a34', wind: 'rgba(230, 240, 255, 0.85)', rain: 'rgba(160, 200, 255, 0.85)', flicker: 'rgba(255, 250, 200, 0.55)', marker: 'rgba(255, 250, 210, 0.45)', bolt: '#fff6a8', ring: 'rgba(255, 250, 220, 0.8)' }
const CLOUD_W = 80
const CLOUD_H = 40
/** The heap: circles across the cloud's body, then the paler billows on top. */
const CLOUD_PUFFS: readonly (readonly [number, number, number])[] = [[-26, 4, 12], [-12, -2, 15], [6, -4, 16], [24, 2, 13], [0, 8, 16]]
const CLOUD_BILLOWS: readonly (readonly [number, number, number])[] = [[-14, -8, 8], [4, -11, 9], [20, -6, 7]]

/** A white-yellow zig-zag down `strike`, with a flash ring where it lands. */
function drawBolt(ctx: CanvasRenderingContext2D, strike: Box, brush: BossBrush, time: number): void {
  const x = strike.x + strike.w / 2
  const zig = Math.max(2, strike.w * 0.35)
  const steps = 6
  ctx.save()
  if (brush.dying > 0) ctx.globalAlpha *= 1 - brush.dying
  ctx.strokeStyle = brush.fill(CLOUD.bolt)
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(x, strike.y)
  for (let i = 1; i <= steps; i++) {
    const side = i % 2 === 0 ? -1 : 1
    ctx.lineTo(i === steps ? x : x + side * zig * (0.6 + 0.4 * Math.sin(time * 40 + i)), strike.y + (strike.h * i) / steps)
  }
  ctx.stroke()
  ctx.strokeStyle = brush.fill(CLOUD.ring)
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(x, strike.y + strike.h, zig * 2, zig * 0.7, 0, 0, TAU)
  ctx.stroke()
  ctx.restore()
}

/** The aim's pale column marker on the ground under the target. */
function drawColumnMarker(ctx: CanvasRenderingContext2D, boss: BossState, brush: BossBrush, time: number): void {
  ctx.save()
  if (brush.dying > 0) ctx.globalAlpha *= 1 - brush.dying
  ctx.globalAlpha *= 0.6 + 0.4 * Math.abs(Math.sin(time * 10))
  ctx.fillStyle = brush.fill(CLOUD.marker)
  ctx.beginPath()
  ctx.ellipse(boss.target.x, boss.target.y + 10, 9, 3, 0, 0, TAU)
  ctx.fill()
  ctx.restore()
}

function drawStormCloud(ctx: CanvasRenderingContext2D, boss: BossState, brush: BossBrush, time: number): void {
  if (boss.move === 'bolt' && boss.strike) drawBolt(ctx, boss.strike, brush, time)
  if (boss.move === 'aim') drawColumnMarker(ctx, boss, brush, time)
  enterBossFrame(ctx, boss, brush, CLOUD_W, CLOUD_H)
  // Dying, it thins.
  if (brush.dying > 0) ctx.scale(1 + brush.dying * 0.3, 1 - brush.dying * 0.6)
  const puffing = boss.move === 'puff'
  // The ragged dark fringe underneath.
  ctx.beginPath()
  ctx.moveTo(-34, 10)
  for (let i = 0; i <= 8; i++) ctx.lineTo(-34 + i * 8.5, 16 + (i % 2 === 0 ? 0 : 4))
  ctx.lineTo(34, 10)
  ctx.closePath()
  paintPath(ctx, brush.fill(CLOUD.fringe), brush.outline, 1.2)
  // The heaped slate body, cheeks bulging in a puff.
  ctx.beginPath()
  for (const [px, py, r] of CLOUD_PUFFS) {
    const bulge = puffing && Math.abs(px) > 20 ? 1.18 : 1
    ctx.moveTo(px + r * bulge, py)
    ctx.arc(px, py, r * bulge, 0, TAU)
  }
  paintPath(ctx, brush.fill(CLOUD.body), brush.outline, 1.6)
  ctx.beginPath()
  for (const [px, py, r] of CLOUD_PUFFS) {
    const bulge = puffing && Math.abs(px) > 20 ? 1.18 : 1
    ctx.moveTo(px + r * bulge - 1.5, py)
    ctx.arc(px, py, r * bulge - 1.5, 0, TAU)
  }
  ctx.fillStyle = brush.fill(CLOUD.body)
  ctx.fill()
  ctx.fillStyle = brush.fill(CLOUD.billow)
  ctx.beginPath()
  for (const [px, py, r] of CLOUD_BILLOWS) {
    ctx.moveTo(px + r, py)
    ctx.arc(px, py, r, 0, TAU)
  }
  ctx.fill()
  // An inner flicker while it aims a bolt.
  if (boss.move === 'aim') {
    ctx.save()
    ctx.fillStyle = brush.fill(CLOUD.flicker)
    ctx.globalAlpha *= 0.5 + 0.5 * Math.abs(Math.sin(time * 23))
    ctx.beginPath()
    ctx.ellipse(0, 2, 18, 9, 0, 0, TAU)
    ctx.fill()
    ctx.restore()
  }
  // Two stern pale-yellow eyes under a frowning fold.
  ctx.fillStyle = brush.fill(CLOUD.eye)
  ctx.beginPath()
  ctx.ellipse(6, 2, 4, 2.8, 0, 0, TAU)
  ctx.moveTo(22, 2)
  ctx.ellipse(18, 2, 4, 2.8, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = brush.fill(CLOUD.pupil)
  ctx.beginPath()
  ctx.arc(7.5, 2.5, 1.4, 0, TAU)
  ctx.moveTo(20.9, 2.5)
  ctx.arc(19.5, 2.5, 1.4, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = brush.outline
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(1, -3)
  ctx.quadraticCurveTo(7, -4, 11, -1)
  ctx.moveTo(23, -3)
  ctx.quadraticCurveTo(17, -4, 13, -1)
  ctx.stroke()
  // A puff: three curved wind lines leave it.
  if (puffing) {
    ctx.strokeStyle = brush.fill(CLOUD.wind)
    ctx.lineWidth = 1.5
    ctx.beginPath()
    for (let i = 0; i < 3; i++) {
      const p = frac(time * 1.5 + i / 3)
      const x0 = 36 + p * 14
      const y0 = -8 + i * 8
      ctx.moveTo(x0, y0)
      ctx.quadraticCurveTo(x0 + 6, y0 - 3, x0 + 10, y0)
    }
    ctx.stroke()
  }
  // Rain: streaks fall from the fringe; dying, it falls apart into drops.
  if (boss.move === 'rain' || brush.dying > 0) {
    ctx.strokeStyle = brush.fill(CLOUD.rain)
    ctx.lineWidth = 1.2
    ctx.beginPath()
    for (let i = 0; i < 7; i++) {
      const p = frac(time * 2.2 + i * 0.37)
      const x = -30 + i * 10
      const y = 20 + p * 14
      ctx.moveTo(x, y)
      ctx.lineTo(x - 1.5, y + 5)
    }
    ctx.stroke()
  }
  ctx.restore()
}

// ── the giant Japanese hornet (80 x 56) ──────────────────────────────────

const HORNET = { head: '#f2a922', face: '#ffd25a', eye: '#24140c', jaw: '#5a2c0c', thorax: '#4a2a14', amber: '#e89a1c', brown: '#3a1a08', glow: '#ffe066', wing: 'rgba(230, 180, 90, 0.45)', wingRage: 'rgba(240, 110, 60, 0.5)', vein: 'rgba(120, 70, 20, 0.6)', streak: 'rgba(255, 240, 200, 0.75)', ring: 'rgba(255, 200, 80, 0.8)', sting: '#2a1206' }
const HORNET_W = 80
const HORNET_H = 56
/** How far the abdomen swings forward under the body in a volley (radians). */
const HORNET_CURL = 1.1

/** The hornet's abdomen curl: full through its whole 'volley', its warning (§1.84); none otherwise. */
export function hornetCurlOf(boss: BossState): number {
  return boss.kind === 'japanese-hornet' && boss.move === 'volley' ? HORNET_CURL : 0
}

function drawJapaneseHornet(ctx: CanvasRenderingContext2D, boss: BossState, brush: BossBrush, time: number): void {
  const stage = boss.stage
  const calling = boss.move === 'call'
  enterBossFrame(ctx, boss, brush, HORNET_W, HORNET_H)
  // A rally: a pulse ring.
  if (boss.move === 'rally') {
    const p = frac(time * 1.6)
    ctx.save()
    ctx.strokeStyle = brush.fill(HORNET.ring)
    ctx.lineWidth = 2
    ctx.globalAlpha *= 1 - p
    ctx.beginPath()
    ctx.arc(0, 0, 18 + p * 22, 0, TAU)
    ctx.stroke()
    ctx.restore()
  }
  // A dive: speed streaks above it.
  if (boss.move === 'dive') {
    ctx.strokeStyle = brush.fill(HORNET.streak)
    ctx.lineWidth = 1.4
    ctx.beginPath()
    for (let i = 0; i < 4; i++) {
      const x = -24 + i * 14
      ctx.moveTo(x, -26)
      ctx.lineTo(x - 4, -36 - (i % 2) * 4)
    }
    ctx.stroke()
  }
  // Smoky amber wings: stage 3 tints them red-amber and beats them faster.
  const beat = time * (stage >= 3 ? 46 : 30)
  const lift = Math.sin(beat) * 0.35
  ctx.fillStyle = brush.fill(stage >= 3 ? HORNET.wingRage : HORNET.wing)
  ctx.strokeStyle = brush.fill(HORNET.vein)
  ctx.lineWidth = 1
  for (let i = 0; i < 2; i++) {
    ctx.save()
    ctx.translate(-2 - i * 4, -12)
    ctx.rotate(-0.5 - lift - i * 0.25)
    ctx.beginPath()
    ctx.ellipse(-14, 0, 16 - i * 3, 5.5 - i, 0, 0, TAU)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  // The banded abdomen, behind; it curls forward through a volley.
  ctx.save()
  ctx.translate(-8, 4)
  ctx.rotate(hornetCurlOf(boss))
  ctx.beginPath()
  ctx.ellipse(-14, 4, 17, 11, 0.15, 0, TAU)
  paintPath(ctx, brush.fill(HORNET.amber), brush.outline, 1.6)
  const glowing = calling && stage >= 2
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(-14, 4, 17, 11, 0.15, 0, TAU)
  ctx.clip()
  ctx.fillStyle = brush.fill(glowing && Math.sin(time * 14) > 0 ? HORNET.glow : HORNET.brown)
  for (let i = 0; i < 3; i++) ctx.fillRect(-26 + i * 9, -8, 3.5, 24)
  ctx.restore()
  ctx.beginPath()
  ctx.moveTo(-31, 6)
  ctx.lineTo(-37, 8)
  ctx.lineTo(-31, 9)
  ctx.closePath()
  paintPath(ctx, brush.fill(HORNET.sting), brush.outline, 1)
  ctx.restore()
  // The dark brown thorax.
  ctx.beginPath()
  ctx.ellipse(4, 0, 11, 10, 0, 0, TAU)
  paintPath(ctx, brush.fill(HORNET.thorax), brush.outline, 1.6)
  // Legs.
  ctx.strokeStyle = brush.fill(HORNET.brown)
  ctx.lineWidth = 1.6
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    ctx.moveTo(i * 5, 8)
    ctx.lineTo(-2 + i * 5, 16 + Math.sin(time * 5 + i) * 1.2)
  }
  ctx.stroke()
  // The broad orange-yellow head, large dark eyes and heavy mandibles; open while it aims.
  ctx.beginPath()
  ctx.ellipse(21, -2, 12, 11, 0, 0, TAU)
  paintPath(ctx, brush.fill(HORNET.head), brush.outline, 1.6)
  ctx.fillStyle = brush.fill(HORNET.face)
  ctx.beginPath()
  ctx.ellipse(26, 2, 6, 5, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = brush.fill(HORNET.eye)
  ctx.beginPath()
  ctx.ellipse(19, -5, 4, 6, -0.2, 0, TAU)
  ctx.moveTo(30, -4)
  ctx.ellipse(27.5, -4, 2.5, 4.5, 0.2, 0, TAU)
  ctx.fill()
  const open = boss.move === 'aim' ? 0.5 : 0.1
  for (let side = -1; side <= 1; side += 2) {
    ctx.save()
    ctx.translate(29, 7)
    ctx.rotate(side * open)
    ctx.beginPath()
    ctx.moveTo(0, -1.5)
    ctx.quadraticCurveTo(6, -1, 7, 2)
    ctx.lineTo(1, 2)
    ctx.closePath()
    paintPath(ctx, brush.fill(HORNET.jaw), brush.outline, 1)
    ctx.restore()
  }
  ctx.restore()
}

/** An air boss (orb spider, storm cloud, Japanese hornet) at its body. Any
 *  other kind draws nothing here. */
export function drawAirBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number): void {
  const brush = bossBrush(boss)
  switch (boss.kind) {
    case 'orb-spider': drawOrbSpider(ctx, boss, brush, time); break
    case 'storm-cloud': drawStormCloud(ctx, boss, brush, time); break
    case 'japanese-hornet': drawJapaneseHornet(ctx, boss, brush, time); break
    default: break
  }
}
