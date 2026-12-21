// games/bubble/art/boss-ground-sprites.ts
//
// THE GROUND BOSSES: the stag beetle, the caterpillar, the bullfrog and the
// praying mantis. Original drawings, each facing right inside its body box
// and mirrored by `facing`. A hit flashes every fill white, as the wax moth
// does; dying, a boss tumbles, falls and fades.
//
// The helpers at the top are shared with the air bosses (boss-air-sprites.ts).

import { BOSS_DYING_TIME } from '../engine/constants.js'
import type { BossState, Box } from '../engine/types.js'

const TAU = Math.PI * 2
/** The part of `value` after its whole number, always 0 up to 1, even for a negative time. */
const frac = (value: number): number => value - Math.floor(value)
/** What every fill becomes during a hit's flash, and the softer outline then. */
const FLASH_FILL = '#ffffff'
const FLASH_OUTLINE = '#8e7c68'
const OUTLINE = '#22140a'
/** The dying boss turns this far, and drops this many units, by its end. */
const DYING_TURN = 1.6
const DYING_DROP = 40

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value)

/** How a boss is painted this frame: flashing white, and how far through dying (0 alive, 1 gone). */
export interface BossBrush {
  readonly flash: boolean
  readonly dying: number
  /** A fill: its own colour, or white during the flash. */
  fill(colour: string): string
  readonly outline: string
}

/** The brush for this boss: the flash and the dying share. */
export function bossBrush(boss: BossState): BossBrush {
  const flash = boss.flash > 0
  const dying = boss.phase === 'dying' ? clamp01(boss.phaseTime / BOSS_DYING_TIME) : 0
  return { flash, dying, fill: colour => (flash ? FLASH_FILL : colour), outline: flash ? FLASH_OUTLINE : OUTLINE }
}

/** Saves the context and sets it to the boss's own frame: (0, 0) at its
 *  body's middle, `width` x `height` design units across the box, facing
 *  right (mirrored when it faces left), tumbling and fading while it dies.
 *  The caller restores. */
export function enterBossFrame(ctx: CanvasRenderingContext2D, boss: BossState, brush: BossBrush, width: number, height: number): void {
  const body = boss.body
  const kx = body.w > 0 ? body.w / width : 1
  const ky = body.h > 0 ? body.h / height : 1
  ctx.save()
  ctx.translate(body.x + body.w / 2, body.y + body.h / 2)
  if (brush.dying > 0) {
    ctx.translate(0, brush.dying * brush.dying * DYING_DROP)
    ctx.rotate(brush.dying * DYING_TURN * (boss.facing < 0 ? -1 : 1))
    ctx.globalAlpha *= 1 - brush.dying
  }
  ctx.scale(kx * (boss.facing < 0 ? -1 : 1), ky)
}

/** Fills the path, then outlines it. */
export function paintPath(ctx: CanvasRenderingContext2D, fill: string, outline: string, width = 1.4): void {
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = width
  ctx.strokeStyle = outline
  ctx.stroke()
}

/** A world box's middle. */
function middleOf(box: Box): { x: number; y: number } {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 }
}

// ── the stag beetle (56 x 40) ────────────────────────────────────────────

const STAG = { shell: '#6b3a1e', sheen: '#b07a3e', seam: '#3a1c0c', head: '#4e2a14', jaw: '#7a4622', leg: '#2e180a', eye: '#ffb83a' }
const STAG_W = 56
const STAG_H = 40

function drawStagBeetle(ctx: CanvasRenderingContext2D, boss: BossState, brush: BossBrush, time: number): void {
  const aiming = boss.move === 'aim'
  const charging = boss.move === 'charge'
  const hopping = boss.move === 'hop' || !boss.grounded
  const resting = boss.move === 'rest'
  enterBossFrame(ctx, boss, brush, STAG_W, STAG_H)
  if (charging) ctx.rotate(0.12)
  // Six jointed legs, three a side seen as one row; dangling in a hop.
  ctx.strokeStyle = brush.fill(STAG.leg)
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    const x = -14 + i * 10
    const scrape = aiming && i === 2 ? Math.sin(time * 20) * 2 : 0
    const step = boss.move === 'walk' || charging ? Math.sin(time * 14 + i * 2) * 2.5 : 0
    ctx.moveTo(x, 10)
    if (hopping) {
      ctx.lineTo(x + 1, 18)
      ctx.lineTo(x + 2, 20)
    } else {
      ctx.lineTo(x - 4 + step + scrape, 15)
      ctx.lineTo(x - 6 + step + scrape, 20)
    }
  }
  ctx.stroke()
  ctx.lineCap = 'butt'
  // The domed wing case, split by its seam.
  ctx.beginPath()
  ctx.ellipse(-6, 2, 18, 12, 0, 0, TAU)
  paintPath(ctx, brush.fill(STAG.shell), brush.outline, 1.6)
  ctx.fillStyle = brush.fill(STAG.sheen)
  ctx.beginPath()
  ctx.ellipse(-10, -4, 9, 3.2, -0.2, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = brush.fill(STAG.seam)
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(-23, 2)
  ctx.quadraticCurveTo(-6, -2, 11, 2)
  ctx.stroke()
  // The head and its small amber eye.
  ctx.beginPath()
  ctx.arc(14, 2, 7, 0, TAU)
  paintPath(ctx, brush.fill(STAG.head), brush.outline, 1.4)
  ctx.fillStyle = brush.fill(STAG.eye)
  ctx.beginPath()
  ctx.arc(16, -1, 1.6, 0, TAU)
  ctx.fill()
  // The huge forked mandibles: wide open while it aims.
  const spread = aiming ? 0.45 + Math.sin(time * 30) * 0.05 : 0.12
  for (let side = -1; side <= 1; side += 2) {
    ctx.save()
    ctx.translate(19, 1)
    ctx.rotate(side * spread - 0.25)
    ctx.beginPath()
    ctx.moveTo(0, -1.5)
    ctx.quadraticCurveTo(5, -4, 9, -2.5)
    ctx.lineTo(8, -5.5)
    ctx.lineTo(10, -2)
    ctx.quadraticCurveTo(5, 1, 0, 1.5)
    ctx.closePath()
    paintPath(ctx, brush.fill(STAG.jaw), brush.outline, 1.1)
    ctx.restore()
  }
  // Charging: dust kicked up behind.
  if (charging) {
    ctx.fillStyle = brush.fill('rgba(214, 190, 150, 0.7)')
    ctx.beginPath()
    for (let i = 0; i < 3; i++) {
      const p = frac(time * 3 + i / 3)
      const r = 2 + p * 3
      ctx.moveTo(-24 - p * 10 + r, 18 - p * 4)
      ctx.arc(-24 - p * 10, 18 - p * 4, r, 0, TAU)
    }
    ctx.fill()
  }
  // Dazed: three little stars circle its head.
  if (resting) {
    ctx.fillStyle = brush.fill('#fff2a0')
    ctx.beginPath()
    for (let i = 0; i < 3; i++) {
      const a = time * 4 + (i * TAU) / 3
      const sx = 14 + Math.cos(a) * 9
      const sy = -12 + Math.sin(a) * 3
      for (let k = 0; k < 5; k++) {
        const b = (k * TAU) / 5 - Math.PI / 2
        const r = k % 2 === 0 ? 2.2 : 0.9
        if (k === 0) ctx.moveTo(sx + Math.cos(b) * r, sy + Math.sin(b) * r)
        ctx.lineTo(sx + Math.cos(b) * r, sy + Math.sin(b) * r)
        const c = b + TAU / 10
        ctx.lineTo(sx + Math.cos(c) * 0.9, sy + Math.sin(c) * 0.9)
      }
      ctx.closePath()
    }
    ctx.fill()
  }
  ctx.restore()
}

// ── the caterpillar (a 28 x 24 head, 16 x 16 segments) ───────────────────

const CATERPILLAR = { bead: '#7cc63a', shade: '#4f9424', band: '#f3ecc8', dot: '#7fd0ff', head: '#b6e64a', face: '#f4f6d2', eye: '#151515', horn: '#f08a2a', leg: '#3e7a1c' }
const CATERPILLAR_W = 28
const CATERPILLAR_H = 24

/** One fuzzy body segment, centred on its box, rippling in a travelling wave. */
function drawSegment(ctx: CanvasRenderingContext2D, part: Box, index: number, brush: BossBrush, time: number): void {
  const { x, y } = middleOf(part)
  const r = Math.max(1, Math.min(part.w, part.h) * 0.48)
  const lift = Math.sin(time * 6 - index * 0.9) * r * 0.12
  ctx.strokeStyle = brush.fill(CATERPILLAR.leg)
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(x - r * 0.4, y + r * 0.7)
  ctx.lineTo(x - r * 0.45, y + r)
  ctx.moveTo(x + r * 0.4, y + r * 0.7)
  ctx.lineTo(x + r * 0.45, y + r)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y + lift, r, 0, TAU)
  paintPath(ctx, brush.fill(index % 2 === 0 ? CATERPILLAR.bead : CATERPILLAR.shade), brush.outline, 1.2)
  ctx.strokeStyle = brush.fill(CATERPILLAR.band)
  ctx.lineWidth = r * 0.28
  ctx.beginPath()
  ctx.arc(x, y + lift, r * 0.62, Math.PI * 1.15, Math.PI * 1.85)
  ctx.stroke()
  ctx.fillStyle = brush.fill(CATERPILLAR.dot)
  ctx.beginPath()
  ctx.arc(x - r * 0.3, y + lift + r * 0.2, r * 0.14, 0, TAU)
  ctx.moveTo(x + r * 0.44, y + lift + r * 0.2)
  ctx.arc(x + r * 0.3, y + lift + r * 0.2, r * 0.14, 0, TAU)
  ctx.fill()
}

function drawCaterpillar(ctx: CanvasRenderingContext2D, boss: BossState, brush: BossBrush, time: number): void {
  // The segments first, tail first, so the nearer ones lie over the farther.
  ctx.save()
  if (brush.dying > 0) ctx.globalAlpha *= 1 - brush.dying
  for (let i = boss.parts.length - 1; i >= 0; i--) drawSegment(ctx, boss.parts[i], i + 1, brush, time)
  ctx.restore()
  enterBossFrame(ctx, boss, brush, CATERPILLAR_W, CATERPILLAR_H)
  // Climbing, the head rears up.
  if (boss.move === 'climb') ctx.rotate(-0.5)
  ctx.beginPath()
  ctx.arc(0, 0, 11, 0, TAU)
  paintPath(ctx, brush.fill(CATERPILLAR.head), brush.outline, 1.5)
  ctx.beginPath()
  ctx.ellipse(4, 2, 6.5, 6, 0, 0, TAU)
  ctx.fillStyle = brush.fill(CATERPILLAR.face)
  ctx.fill()
  // Two stubby orange horn nubs.
  ctx.beginPath()
  ctx.ellipse(-3, -10.5, 2, 3, -0.3, 0, TAU)
  ctx.moveTo(6, -10.5)
  ctx.ellipse(4, -10.5, 2, 3, 0.3, 0, TAU)
  paintPath(ctx, brush.fill(CATERPILLAR.horn), brush.outline, 1)
  // Round black eyes, a glint each.
  ctx.fillStyle = brush.fill(CATERPILLAR.eye)
  ctx.beginPath()
  ctx.arc(2, -1, 2.2, 0, TAU)
  ctx.moveTo(9.2, -1)
  ctx.arc(7, -1, 2.2, 0, TAU)
  ctx.fill()
  ctx.fillStyle = brush.fill('#ffffff')
  ctx.beginPath()
  ctx.arc(2.6, -1.8, 0.7, 0, TAU)
  ctx.moveTo(8.3, -1.8)
  ctx.arc(7.6, -1.8, 0.7, 0, TAU)
  ctx.fill()
  // Busy mouthparts.
  const chew = Math.sin(time * 16) * 0.8
  ctx.strokeStyle = brush.outline
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(3, 5 + chew)
  ctx.lineTo(5, 6.5)
  ctx.lineTo(7, 5 - chew)
  ctx.stroke()
  ctx.restore()
}

// ── the bullfrog (64 x 44) ───────────────────────────────────────────────

const FROG = { skin: '#6f8a2c', dark: '#4a5e1c', belly: '#efe6b8', spot: '#3c4c16', eye: '#f2c234', lid: '#5c7424', pupil: '#1a1206', sac: '#f6ea8a', tongue: '#f27a9a', tip: '#d84a72' }
const FROG_W = 64
const FROG_H = 44

/** The tongue along `strike`: a pink band from the mouth with a round sticky tip. */
function drawTongue(ctx: CanvasRenderingContext2D, strike: Box, brush: BossBrush): void {
  ctx.save()
  if (brush.dying > 0) ctx.globalAlpha *= 1 - brush.dying
  const h = Math.max(1, strike.h)
  ctx.beginPath()
  ctx.rect(strike.x, strike.y + h * 0.2, strike.w, h * 0.6)
  paintPath(ctx, brush.fill(FROG.tongue), brush.outline, 1)
  ctx.beginPath()
  ctx.arc(strike.x + strike.w, strike.y + h / 2, h * 0.55, 0, TAU)
  ctx.moveTo(strike.x + h * 0.55, strike.y + h / 2)
  ctx.arc(strike.x, strike.y + h / 2, h * 0.55, 0, TAU)
  paintPath(ctx, brush.fill(FROG.tip), brush.outline, 1)
  ctx.restore()
}

function drawBullfrog(ctx: CanvasRenderingContext2D, boss: BossState, brush: BossBrush, time: number): void {
  const hopping = boss.move === 'hop' || !boss.grounded
  if (boss.move === 'tongue' && boss.strike) drawTongue(ctx, boss.strike, brush)
  enterBossFrame(ctx, boss, brush, FROG_W, FROG_H)
  // Hind legs: stretched out behind in a hop, tucked while it sits.
  ctx.beginPath()
  if (hopping) {
    ctx.moveTo(-18, 8)
    ctx.quadraticCurveTo(-30, 14, -31, 21)
    ctx.lineTo(-25, 21)
    ctx.quadraticCurveTo(-22, 14, -12, 12)
  } else {
    ctx.ellipse(-20, 12, 11, 8, 0.2, 0, TAU)
  }
  paintPath(ctx, brush.fill(FROG.dark), brush.outline, 1.4)
  // The wide body and its cream belly.
  ctx.beginPath()
  ctx.ellipse(0, 4, 28, 16, 0, 0, TAU)
  paintPath(ctx, brush.fill(FROG.skin), brush.outline, 1.6)
  ctx.beginPath()
  ctx.ellipse(8, 11, 17, 8, 0, 0, TAU)
  ctx.fillStyle = brush.fill(FROG.belly)
  ctx.fill()
  // Dark mottled spots.
  ctx.fillStyle = brush.fill(FROG.spot)
  ctx.beginPath()
  for (const [sx, sy, r] of [[-12, -2, 3], [-4, -7, 2.2], [-18, 4, 2], [4, -4, 1.8]] as const) {
    ctx.moveTo(sx + r, sy)
    ctx.arc(sx, sy, r, 0, TAU)
  }
  ctx.fill()
  // The throat sac swells pale yellow while it aims.
  if (boss.move === 'aim') {
    const swell = 5 + Math.abs(Math.sin(time * 9)) * 3
    ctx.beginPath()
    ctx.arc(20, 12, swell, 0, TAU)
    paintPath(ctx, brush.fill(FROG.sac), brush.outline, 1.1)
  }
  // Front legs.
  ctx.strokeStyle = brush.fill(FROG.dark)
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(12, 14)
  ctx.lineTo(16, hopping ? 22 : 20)
  ctx.stroke()
  ctx.lineCap = 'butt'
  // The mouth line.
  ctx.strokeStyle = brush.outline
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(6, 3)
  ctx.quadraticCurveTo(18, 7, 27, 2)
  ctx.stroke()
  // Heavy-lidded golden eyes on top.
  for (const ex of [6, 17]) {
    ctx.beginPath()
    ctx.arc(ex, -12, 5, 0, TAU)
    paintPath(ctx, brush.fill(FROG.eye), brush.outline, 1.3)
    ctx.fillStyle = brush.fill(FROG.pupil)
    ctx.beginPath()
    ctx.ellipse(ex + 1, -11.5, 2.6, 1.4, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = brush.fill(FROG.lid)
    ctx.beginPath()
    ctx.arc(ex, -12, 5, Math.PI * 1.05, Math.PI * 1.95)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

// ── the praying mantis (44 x 56) ─────────────────────────────────────────

const MANTIS = { body: '#4fbf7a', dark: '#2f8a52', eye: '#e8f6c8', pupil: '#1c3a24', claw: '#7ad89a', slash: 'rgba(236, 255, 240, 0.85)', glint: '#ffffff' }
const MANTIS_W = 44
const MANTIS_H = 56

/** The slash: a pale crescent swept across `strike`. */
function drawSlash(ctx: CanvasRenderingContext2D, strike: Box, brush: BossBrush, facing: number): void {
  const { x, y } = middleOf(strike)
  const r = Math.max(2, Math.max(strike.w, strike.h) / 2)
  ctx.save()
  if (brush.dying > 0) ctx.globalAlpha *= 1 - brush.dying
  ctx.translate(x, y)
  ctx.scale(facing < 0 ? -1 : 1, 1)
  ctx.beginPath()
  ctx.arc(0, 0, r, -1.1, 1.1)
  ctx.arc(-r * 0.25, 0, r * 0.8, 1, -1, true)
  ctx.closePath()
  ctx.fillStyle = brush.fill(MANTIS.slash)
  ctx.fill()
  ctx.restore()
}

function drawMantis(ctx: CanvasRenderingContext2D, boss: BossState, brush: BossBrush, time: number): void {
  const aiming = boss.move === 'aim'
  const leaping = boss.move === 'leap'
  if (boss.move === 'slash' && boss.strike) drawSlash(ctx, boss.strike, brush, boss.facing)
  enterBossFrame(ctx, boss, brush, MANTIS_W, MANTIS_H)
  // Leaping, it is stretched long.
  if (leaping) {
    ctx.rotate(0.35)
    ctx.scale(0.9, 1.12)
  }
  // Four thin legs.
  ctx.strokeStyle = brush.fill(MANTIS.dark)
  ctx.lineWidth = 1.4
  ctx.beginPath()
  for (let i = 0; i < 2; i++) {
    const x = -10 + i * 8
    const step = boss.move === 'walk' ? Math.sin(time * 10 + i * 2) * 2 : 0
    ctx.moveTo(x, 12)
    ctx.lineTo(x - 5 + step, 20)
    ctx.lineTo(x - 7 + step, 28)
  }
  ctx.stroke()
  // The long abdomen and the thorax rising to the neck.
  ctx.beginPath()
  ctx.ellipse(-8, 12, 13, 6, -0.25, 0, TAU)
  paintPath(ctx, brush.fill(MANTIS.body), brush.outline, 1.4)
  ctx.beginPath()
  ctx.moveTo(2, 10)
  ctx.quadraticCurveTo(6, -4, 8, -16)
  ctx.lineTo(12, -16)
  ctx.quadraticCurveTo(10, -2, 7, 12)
  ctx.closePath()
  paintPath(ctx, brush.fill(MANTIS.body), brush.outline, 1.3)
  // The folded spiny forelegs, held up like a boxer's; raised high while it aims.
  const raise = aiming ? -0.6 : 0
  ctx.save()
  ctx.translate(10, -8)
  ctx.rotate(raise)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(9, -3)
  ctx.lineTo(11, -12)
  ctx.lineTo(8, -12)
  ctx.lineTo(6, -5)
  ctx.lineTo(0, 3)
  ctx.closePath()
  paintPath(ctx, brush.fill(MANTIS.claw), brush.outline, 1.2)
  ctx.strokeStyle = brush.outline
  ctx.lineWidth = 0.8
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    ctx.moveTo(9.5 + i * 0.3, -5 - i * 2.4)
    ctx.lineTo(12 + i * 0.3, -5.5 - i * 2.4)
  }
  ctx.stroke()
  if (aiming) {
    // The claws glint.
    const glint = 0.6 + 0.4 * Math.sin(time * 18)
    ctx.fillStyle = brush.fill(MANTIS.glint)
    ctx.beginPath()
    ctx.arc(10.5, -11, 1.4 * glint + 0.4, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
  // The triangular head with big pale eyes and thin feelers.
  ctx.beginPath()
  ctx.moveTo(4, -22)
  ctx.lineTo(18, -22)
  ctx.lineTo(12, -13)
  ctx.closePath()
  paintPath(ctx, brush.fill(MANTIS.body), brush.outline, 1.3)
  ctx.fillStyle = brush.fill(MANTIS.eye)
  ctx.beginPath()
  ctx.arc(6, -22, 3, 0, TAU)
  ctx.moveTo(19, -22)
  ctx.arc(16, -22, 3, 0, TAU)
  ctx.fill()
  ctx.fillStyle = brush.fill(MANTIS.pupil)
  ctx.beginPath()
  ctx.arc(7, -22, 1.1, 0, TAU)
  ctx.moveTo(18.1, -22)
  ctx.arc(17, -22, 1.1, 0, TAU)
  ctx.fill()
  const sway = Math.sin(time * 3) * 1.5
  ctx.strokeStyle = brush.fill(MANTIS.dark)
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(9, -24)
  ctx.quadraticCurveTo(6, -30, 2 + sway, -27.5)
  ctx.moveTo(13, -24)
  ctx.quadraticCurveTo(16, -30, 20 + sway, -27.5)
  ctx.stroke()
  ctx.restore()
}

/** A ground boss (stag beetle, caterpillar, bullfrog, mantis) at its body.
 *  Any other kind draws nothing here. */
export function drawGroundBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number): void {
  const brush = bossBrush(boss)
  switch (boss.kind) {
    case 'stag-beetle': drawStagBeetle(ctx, boss, brush, time); break
    case 'caterpillar': drawCaterpillar(ctx, boss, brush, time); break
    case 'bullfrog': drawBullfrog(ctx, boss, brush, time); break
    case 'mantis': drawMantis(ctx, boss, brush, time); break
    default: break
  }
}
