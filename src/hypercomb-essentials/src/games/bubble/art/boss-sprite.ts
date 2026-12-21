// games/bubble/art/boss-sprite.ts
//
// THE WAX MOTH. A great pale moth seen from the front, wings spread the width
// of its body box: cream forewings dusted with tan, each with an amber
// eye-spot; smaller tan hindwings; a fuzzy ivory body; big dark eyes under a
// scowl; feathered feelers; and on its head a crest of golden tufts that
// stands up like a crown. The beat is slow and heavy.
//
// It flashes white when hit (every fill swaps to white for the flash), and
// before a storm of scales it stops, raises its wings and shudders, its
// eye-spots burning red. Dying, it falls apart: the wings drift away, the
// crest is knocked off, and what is left fades as it falls.
//
// Drawn around the middle of its 64 x 52 body box, facing right, mirrored
// only in the head (the wings are the same from either side).
//
// drawBoss also draws every other boss, through the ground bosses' file and
// the air bosses' file, and posedBoss poses any boss for a picture.

import { BOSS_BOXES, BOSS_DYING_TIME, BOSS_HP_OF, BOSS_TELEGRAPH, CATERPILLAR_SEGMENT, CATERPILLAR_SPACING } from '../engine/constants.js'
import type { BossMove, BossState } from '../engine/types.js'
import type { BossKind } from '../rounds/round-format.js'
import { drawAirBoss } from './boss-air-sprites.js'
import { drawGroundBoss } from './boss-ground-sprites.js'

interface MothLook {
  readonly wing: string
  readonly wingShade: string
  readonly fleck: string
  readonly spotRing: string
  readonly spotCore: string
  readonly body: string
  readonly band: string
  readonly fuzz: string
  readonly crest: string
  readonly crestShade: string
  readonly jewel: string
  readonly eye: string
  readonly outline: string
}

const NORMAL: MothLook = {
  wing: '#f3e8d0',
  wingShade: '#d8c39c',
  fleck: '#a88c62',
  spotRing: '#eaa53a',
  spotCore: '#5c2c12',
  body: '#f1e6cc',
  band: '#c9ad78',
  fuzz: '#fdf8ea',
  crest: '#f6c640',
  crestShade: '#d6961a',
  jewel: '#d4502c',
  eye: '#3a1d3c',
  outline: '#3b2818',
}

/** The white flash after a hit: every fill swaps, the outline softens. */
const FLASH: MothLook = {
  wing: '#ffffff',
  wingShade: '#fff8ec',
  fleck: '#f2e8d8',
  spotRing: '#ffffff',
  spotCore: '#f4ead8',
  body: '#ffffff',
  band: '#f6eedc',
  fuzz: '#ffffff',
  crest: '#fffdf2',
  crestShade: '#f6ecd4',
  jewel: '#ffffff',
  eye: '#e8dcd8',
  outline: '#8e7c68',
}

const STORM_RING = '#ff5a2a'
const STORM_CORE = '#7a0c04'
const GLINT = '#ffffff'
const HIGHLIGHT = 'rgba(255, 255, 255, 0.7)'
const DUST = 'rgba(244, 232, 206, 0.9)'
const DUST_LINE = 'rgba(80, 56, 32, 0.6)'
const OUTLINE = 1.6
const TAU = Math.PI * 2

const DESIGN_WIDTH = 64
const DESIGN_HEIGHT = 52

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value)

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, outline: string, width = OUTLINE): void {
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = width
  ctx.strokeStyle = outline
  ctx.stroke()
}

/** A forewing spreading right from its root at (0, 0). */
function drawForewing(ctx: CanvasRenderingContext2D, look: MothLook, storm: boolean): void {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(2, -8, 13, -17, 25, -16.4)
  ctx.bezierCurveTo(30.6, -16, 30.4, -9.4, 28.6, -5.2)
  // A scalloped trailing edge, soft as felt.
  ctx.quadraticCurveTo(27.6, -1.2, 24.4, 0.4)
  ctx.quadraticCurveTo(21.6, 3.6, 17.4, 3)
  ctx.quadraticCurveTo(12.6, 5.6, 8.4, 4)
  ctx.quadraticCurveTo(3.6, 4.8, 0, 2.2)
  ctx.closePath()
  fillStroke(ctx, look.wing, look.outline)
  // A dusty band, then the eye-spot, then flecks along the leading edge.
  ctx.lineCap = 'round'
  ctx.strokeStyle = look.wingShade
  ctx.lineWidth = 2.6
  ctx.beginPath()
  ctx.moveTo(5, -3.4)
  ctx.quadraticCurveTo(12, -10.6, 23.4, -10.4)
  ctx.moveTo(8.6, 1.6)
  ctx.quadraticCurveTo(16, -1, 25.6, -3.2)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.beginPath()
  ctx.arc(17.2, -5.8, 4.3, 0, TAU)
  fillStroke(ctx, storm ? STORM_RING : look.spotRing, look.outline, 1.2)
  ctx.fillStyle = storm ? STORM_CORE : look.spotCore
  ctx.beginPath()
  ctx.arc(17.6, -5.8, 2.1, 0, TAU)
  ctx.fill()
  ctx.fillStyle = GLINT
  ctx.beginPath()
  ctx.arc(18.5, -6.9, 0.75, 0, TAU)
  ctx.fill()
  ctx.fillStyle = look.fleck
  ctx.beginPath()
  ctx.arc(8.2, -8.4, 0.95, 0, TAU)
  ctx.moveTo(14.2, -12.2)
  ctx.arc(13.2, -12.2, 0.95, 0, TAU)
  ctx.moveTo(20.6, -14.6)
  ctx.arc(19.6, -14.6, 0.95, 0, TAU)
  ctx.moveTo(27.2, -12.6)
  ctx.arc(26.2, -12.6, 0.95, 0, TAU)
  ctx.fill()
}

/** A hindwing spreading right and down from its root at (0, 0). */
function drawHindwing(ctx: CanvasRenderingContext2D, look: MothLook, storm: boolean): void {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(6, -1.2, 18, -0.4, 22, 5.6)
  ctx.bezierCurveTo(24.6, 9.8, 20.4, 16, 14.4, 16.8)
  ctx.quadraticCurveTo(9.4, 17.8, 6.4, 14)
  ctx.quadraticCurveTo(2, 9, 0, 4)
  ctx.closePath()
  fillStroke(ctx, look.wingShade, look.outline)
  ctx.beginPath()
  ctx.arc(14, 8.4, 2.5, 0, TAU)
  fillStroke(ctx, storm ? STORM_RING : look.spotRing, look.outline, 1)
}

/** The crest: five golden tufts standing up from the head like a crown. */
function drawCrest(ctx: CanvasRenderingContext2D, look: MothLook): void {
  ctx.beginPath()
  ctx.moveTo(-8.6, -17.4)
  ctx.quadraticCurveTo(-11.8, -21, -11.2, -25)
  ctx.quadraticCurveTo(-8.4, -22.4, -6.2, -21.4)
  ctx.quadraticCurveTo(-7.4, -26.6, -5.2, -29.4)
  ctx.quadraticCurveTo(-3.6, -25.4, -2.2, -22.4)
  ctx.quadraticCurveTo(-1.6, -28.6, 0, -31.6)
  ctx.quadraticCurveTo(1.6, -28.6, 2.2, -22.4)
  ctx.quadraticCurveTo(3.6, -25.4, 5.2, -29.4)
  ctx.quadraticCurveTo(7.4, -26.6, 6.2, -21.4)
  ctx.quadraticCurveTo(8.4, -22.4, 11.2, -25)
  ctx.quadraticCurveTo(11.8, -21, 8.6, -17.4)
  ctx.closePath()
  fillStroke(ctx, look.crest, look.outline)
  ctx.strokeStyle = look.crestShade
  ctx.lineWidth = 1
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-5.2, -26.6)
  ctx.lineTo(-4.4, -22)
  ctx.moveTo(0, -28.6)
  ctx.lineTo(0, -22.6)
  ctx.moveTo(5.2, -26.6)
  ctx.lineTo(4.4, -22)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.fillStyle = look.jewel
  ctx.beginPath()
  ctx.arc(-4.6, -19.6, 1.1, 0, TAU)
  ctx.moveTo(1.3, -20.4)
  ctx.arc(0, -20.4, 1.3, 0, TAU)
  ctx.moveTo(5.7, -19.6)
  ctx.arc(4.6, -19.6, 1.1, 0, TAU)
  ctx.fill()
}

function drawFeelers(ctx: CanvasRenderingContext2D, look: MothLook, sway: number): void {
  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath()
    ctx.moveTo(side * 3.4, -19.6)
    ctx.quadraticCurveTo(side * 9, -26.6 - sway, side * 16.4, -26.4 - sway)
    ctx.quadraticCurveTo(side * 10.6, -24.2, side * 5.4, -18.6)
    ctx.closePath()
    fillStroke(ctx, look.band, look.outline, 1.2)
    ctx.strokeStyle = look.outline
    ctx.lineWidth = 0.7
    ctx.beginPath()
    for (let i = 1; i <= 3; i++) {
      const x = side * (5.6 + i * 2.6)
      const y = -22 - i * 1.4 - sway * (i / 3)
      ctx.moveTo(x, y)
      ctx.lineTo(x + side * 0.6, y + 2.2)
    }
    ctx.stroke()
  }
}

function drawBody(ctx: CanvasRenderingContext2D, look: MothLook): void {
  // The banded abdomen hanging below.
  ctx.beginPath()
  ctx.ellipse(0, 9.4, 7.2, 12.4, 0, 0, TAU)
  ctx.fillStyle = look.body
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = look.band
  ctx.lineWidth = 2.2
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    const y = 6 + i * 5
    ctx.moveTo(-8, y - 1.2)
    ctx.quadraticCurveTo(0, y + 2, 8, y - 1.2)
  }
  ctx.stroke()
  ctx.restore()
  ctx.beginPath()
  ctx.ellipse(0, 9.4, 7.2, 12.4, 0, 0, TAU)
  ctx.lineWidth = OUTLINE
  ctx.strokeStyle = look.outline
  ctx.stroke()
  // The fuzzy thorax: a ring of tufts round a soft disc.
  ctx.beginPath()
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    const x = Math.cos(a) * 8.4
    const y = -3 + Math.sin(a) * 7.6
    ctx.moveTo(x + 2.7, y)
    ctx.arc(x, y, 2.7, 0, TAU)
  }
  ctx.fillStyle = look.fuzz
  ctx.lineWidth = OUTLINE
  ctx.strokeStyle = look.outline
  ctx.stroke()
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(0, -3, 8.6, 7.8, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-3.4, 2.4, 1.6, 4.4, 0.25, 0, TAU)
  ctx.fill()
}

function drawHead(ctx: CanvasRenderingContext2D, look: MothLook, turn: number, dying: boolean, glare: boolean): void {
  ctx.beginPath()
  ctx.arc(turn, -12.6, 8.2, 0, TAU)
  fillStroke(ctx, look.body, look.outline)
  const ex = 3.9
  if (dying) {
    ctx.strokeStyle = look.eye
    ctx.lineWidth = 1.8
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let side = -1; side <= 1; side += 2) {
      const x = turn + side * ex
      ctx.moveTo(x - 2.2, -15.2)
      ctx.lineTo(x + 2.2, -10.8)
      ctx.moveTo(x + 2.2, -15.2)
      ctx.lineTo(x - 2.2, -10.8)
    }
    ctx.stroke()
    ctx.lineCap = 'butt'
  } else {
    ctx.fillStyle = look.eye
    ctx.beginPath()
    ctx.ellipse(turn - ex, -13, 3.3, 3.8, 0.12, 0, TAU)
    ctx.moveTo(turn + ex + 3.3, -13)
    ctx.ellipse(turn + ex, -13, 3.3, 3.8, -0.12, 0, TAU)
    ctx.fill()
    ctx.fillStyle = glare ? STORM_RING : GLINT
    const look2 = turn * 0.25
    ctx.beginPath()
    ctx.arc(turn - ex + 1 + look2, -14.4, 1.1, 0, TAU)
    ctx.moveTo(turn + ex + 2.1 + look2, -14.4)
    ctx.arc(turn + ex + 1 + look2, -14.4, 1.1, 0, TAU)
    ctx.fill()
    // The scowl that makes it a villain.
    ctx.strokeStyle = look.outline
    ctx.lineWidth = 1.7
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(turn - ex - 3.4, -18.6)
    ctx.lineTo(turn - 1.2, -16.6)
    ctx.moveTo(turn + ex + 3.4, -18.6)
    ctx.lineTo(turn + 1.2, -16.6)
    ctx.stroke()
    ctx.lineCap = 'butt'
  }
  // A small mouth with two pale fangs.
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.moveTo(turn - 2.2, -7.6)
  ctx.quadraticCurveTo(turn, -8.6, turn + 2.2, -7.6)
  ctx.stroke()
  ctx.fillStyle = look.fuzz
  ctx.beginPath()
  ctx.moveTo(turn - 1.8, -7.8)
  ctx.lineTo(turn - 1.1, -5.9)
  ctx.lineTo(turn - 0.5, -8.1)
  ctx.moveTo(turn + 1.8, -7.8)
  ctx.lineTo(turn + 1.1, -5.9)
  ctx.lineTo(turn + 0.5, -8.1)
  ctx.fill()
}

/** Pale scales shaken loose from the wings: the storm about to fall. */
function drawDust(ctx: CanvasRenderingContext2D, time: number, amount: number): void {
  ctx.fillStyle = DUST
  ctx.strokeStyle = DUST_LINE
  ctx.lineWidth = 0.6
  for (let i = 0; i < 8; i++) {
    const p = (time * 1.8 + i * 0.37) % 1
    const x = Math.sin(i * 12.9) * 24
    const y = 4 + p * 22
    const r = 1.4 * amount * (1 - p * 0.5)
    if (r <= 0.1) continue
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * 0.65, time * 4 + i, 0, TAU)
    ctx.fill()
    ctx.stroke()
  }
}

/** The wax moth at boss.body: wings, flash, telegraph shudder, dying fall. */
function drawWaxMoth(ctx: CanvasRenderingContext2D, boss: BossState, time: number): void {
  const body = boss.body
  const kx = body.w > 0 ? body.w / DESIGN_WIDTH : 1
  const ky = body.h > 0 ? body.h / DESIGN_HEIGHT : 1
  const look = boss.flash > 0 ? FLASH : NORMAL
  const facing = boss.facing < 0 ? -1 : 1
  const dying = boss.phase === 'dying'
  const telegraph = boss.phase === 'telegraph'
  const p = dying ? clamp01(boss.phaseTime / BOSS_DYING_TIME) : 0
  const q = telegraph ? clamp01(boss.phaseTime / BOSS_TELEGRAPH) : 0

  ctx.save()
  ctx.translate(body.x + body.w / 2, body.y + body.h / 2)
  ctx.scale(kx, ky)
  // The whole drawing sits a little low in its box so the crest fits.
  ctx.translate(0, 2.6)
  if (telegraph || dying) {
    const amount = telegraph ? 0.6 + q * 1.2 : 1.6 * (1 - p)
    ctx.translate(Math.sin(time * 71) * amount, Math.cos(time * 57) * amount * 0.5)
  }
  if (dying && p > 0.65) ctx.globalAlpha *= clamp01(1 - (p - 0.65) / 0.35)

  // A slow, heavy beat; held high and trembling before a storm.
  const beat = time * 5.2
  const open = telegraph ? 0.18 + Math.sin(time * 40) * 0.04 : dying ? 0.9 : 0.5 + 0.5 * Math.cos(beat)
  const span = 0.6 + 0.4 * open
  const raise = (1 - open) * 0.22
  const storm = telegraph && q > 0.25

  for (let side = -1; side <= 1; side += 2) {
    ctx.save()
    ctx.translate(side * 3, 3)
    if (dying) {
      // Falling apart: the wings come loose and drift away.
      ctx.translate(side * p * 16, p * p * 34)
      ctx.rotate(side * p * 1.1)
      ctx.globalAlpha *= 1 - p * 0.7
    }
    ctx.rotate(-side * raise * 0.6)
    ctx.scale(side * span, 1)
    drawHindwing(ctx, look, storm)
    ctx.restore()
  }
  for (let side = -1; side <= 1; side += 2) {
    ctx.save()
    ctx.translate(side * 3, -5)
    if (dying) {
      ctx.translate(side * p * 20, p * p * 26)
      ctx.rotate(side * p * 0.8)
      ctx.globalAlpha *= 1 - p * 0.7
    }
    ctx.rotate(-side * raise)
    ctx.scale(side * span, 1)
    drawForewing(ctx, look, storm)
    ctx.restore()
  }

  ctx.save()
  if (dying) ctx.rotate(Math.sin(time * 19) * 0.12 * (1 - p))
  drawBody(ctx, look)
  const turn = facing * 2.2
  ctx.save()
  if (dying) {
    // The crest is knocked off and tumbles away.
    ctx.translate(facing * -p * 10, -p * 20)
    ctx.rotate(-facing * p * 2.6)
    ctx.globalAlpha *= 1 - p
  }
  ctx.translate(turn * 0.6, 0)
  drawCrest(ctx, look)
  ctx.restore()
  drawFeelers(ctx, look, telegraph ? 1.6 : Math.sin(time * 2.2) * 0.8)
  drawHead(ctx, look, turn, dying, storm)
  ctx.restore()

  if (telegraph) drawDust(ctx, time, 0.6 + q)
  ctx.restore()
}

/** Any boss at boss.body: the wax moth here, the rest by their own files. */
export function drawBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number): void {
  switch (boss.kind) {
    case 'wax-moth':
      drawWaxMoth(ctx, boss, time)
      break
    case 'stag-beetle': case 'caterpillar': case 'bullfrog': case 'mantis':
      drawGroundBoss(ctx, boss, time)
      break
    case 'orb-spider': case 'storm-cloud': case 'japanese-hornet':
      drawAirBoss(ctx, boss, time)
      break
    default: {
      const unhandled: never = boss.kind
      void unhandled
    }
  }
}

/** The moves a posed boss shows, one after another: its calm move first. */
const POSE_MOVES: Readonly<Record<BossKind, readonly BossMove[]>> = Object.freeze({
  'wax-moth': ['fly'],
  'stag-beetle': ['walk', 'aim'],
  caterpillar: ['crawl'],
  bullfrog: ['wait', 'aim'],
  mantis: ['walk', 'aim'],
  'orb-spider': ['hang', 'climb'],
  'storm-cloud': ['drift', 'puff'],
  'japanese-hornet': ['fly', 'call'],
})
/** Seconds a posed boss holds each move. */
const POSE_HOLD = 1.6
/** Body segments a posed caterpillar shows behind its head. */
const POSE_SEGMENTS = 3

/** A boss posed for a picture (the resource view's cards): alive, full of
 *  health, facing right, its box at its own size with its top-left at
 *  (0, 0), cycling through its calm moves on `time`. A caterpillar's head
 *  sits far enough right that its segments trail inside x >= 0. */
export function posedBoss(kind: BossKind, time: number): BossState {
  const size = BOSS_BOXES[kind]
  const moves = POSE_MOVES[kind]
  const turn = Number.isFinite(time) ? Math.floor(Math.max(0, time) / POSE_HOLD) : 0
  const move = moves[turn % moves.length]
  const caterpillar = kind === 'caterpillar'
  const x = caterpillar ? CATERPILLAR_SPACING * POSE_SEGMENTS : 0
  const middleY = size.h / 2
  const parts = caterpillar
    ? Array.from({ length: POSE_SEGMENTS }, (_, i) => ({
      x: x + size.w / 2 - CATERPILLAR_SPACING * (i + 1) - CATERPILLAR_SEGMENT / 2,
      y: middleY - CATERPILLAR_SEGMENT / 2,
      w: CATERPILLAR_SEGMENT,
      h: CATERPILLAR_SEGMENT,
    }))
    : []
  const health = BOSS_HP_OF[kind]
  return {
    kind,
    body: { x, y: 0, w: size.w, h: size.h },
    vx: 0,
    vy: 0,
    hp: health,
    maxHp: health,
    phase: kind === 'wax-moth' ? 'flying' : 'active',
    phaseTime: Number.isFinite(time) ? Math.max(0, time) : 0,
    stormTimer: 0,
    spawnTimer: 0,
    flash: 0,
    facing: 1,
    defeated: false,
    move,
    moveTime: 0,
    cooldown: 0,
    grounded: true,
    parts,
    trail: [],
    strike: null,
    anchor: { x: x + size.w / 2, y: 0 },
    target: { x: x + size.w / 2, y: size.h },
    stage: 1,
    wandering: false,
  }
}
