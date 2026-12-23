// games/bubble/art/bee-sprite.ts
//
// THE TWO BEES. A round, striped body with a big-eyed face on its front,
// stubby feet, two little wings that buzz and two bobbled antennae. Yellow is
// slot 0, blue is slot 1; nothing else about them differs, so a player reads
// their bee by its colour alone.
//
// A bee is drawn facing right with its feet at (0, 0) and mirrored for the
// left: the figure spans x -11..11 and y -26..0, its body box. Every pose is
// a handful of numbers (`pose`) filled from the bee's state, then one figure
// routine draws them, so walking, jumping, blowing, tumbling and riding a
// bubble are all the same bee. The perks show on it too: running leans it
// forward with lines of speed behind, wings beat big while it flies, a petal
// parasol opens over it while it glides, and the shoe puts red clogs on its
// feet. As it shoots its stinger it flicks its tail: it tips nose-down and
// the stinger swings up and out, easing back as the flick the renderer hands
// it runs out. As it beats a pest in its wax shield, the shield flares: its
// wax glows warmer, its whole rim lights, and a wax-gold halo swells from it.
//
// Over a bee with wings, a small bar shows the flight it has left while it is
// not full, and blinks red while it is spent. A perk taken again in a round
// (stage II or III) and a held waggle compass each put a chip on a ring
// round the bee, in the perk's own colour. In a flourish the bee strikes a
// bold pose inside a rim in its item's family colour.

import { BLOW_POSE_TIME, DEATH_TIME, PERK_STAGES, WING_TIME } from '../engine/constants.js'
import type { PlayerSlot, PlayerState, StagedPerk } from '../engine/types.js'
import { STAGED_PERKS } from '../engine/types.js'
import { perkOn, perkStageOf } from '../engine/world.js'
import { drawBubbleShell } from './bubble-sprite.js'
import { BEE_TEXT_COLORS, POWER_GOLD, SCENE_INK } from './palette.js'

/** Each staged perk's chip on the ring round a bee at stage II and III, in
 *  its icon's colour: nectar amber, shoe leather, wings sky, umbrella pink,
 *  clover green, mint, thistle violet, rose red, the reed's green. The
 *  closest two (clover and the reed) are 35.9 apart (ΔE76). */
export const STAGE_CHIP_COLOURS: Readonly<Record<StagedPerk, string>> = Object.freeze({
  nectar: '#ee8a12',
  shoe: '#8a5230',
  wings: '#4aa0f0',
  umbrella: '#ff8fc8',
  clover: '#3fae3a',
  mint: '#4fe0c0',
  thistle: '#a46cff',
  rose: '#c8102e',
  'reed-pipe': '#a8b82a',
})
/** A held compass's chip: the cream of its face. */
const COMPASS_CHIP = '#efe0b8'

/** A flourish on a bee: how far into it (0..1) and its family's rim colour. */
export interface BeeFlourish {
  readonly amount: number
  readonly colour: string
}

/** The wing bar over the bee (§1.59): its size, its gap over the head, and its blink while spent. */
const WING_BAR_WIDTH = 20
const WING_BAR_HEIGHT = 3
const WING_BAR_GAP = 12
const WING_BAR_EDGE = '#ffffff'

/** The ring of stage chips (§1.127): its radius, a chip's size, its turn. */
const ORBIT_RADIUS = 20
const CHIP_RADIUS = 3
const ORBIT_TURN_TIME = 2.4

interface BeeLook {
  readonly body: string
  readonly stripe: string
  readonly outline: string
  readonly cheek: string
  readonly pupil: string
}

const LOOKS: readonly [BeeLook, BeeLook] = [
  { body: '#ffc83a', stripe: '#43291a', outline: '#2a180b', cheek: '#ff8c6e', pupil: '#24150b' },
  { body: '#6ec3f6', stripe: '#1f3168', outline: '#121b3e', cheek: '#ff9dbb', pupil: '#131a33' },
]
const WING_FILL = 'rgba(244, 251, 255, 0.9)'
const WING_VEIN = 'rgba(112, 152, 194, 0.8)'
const EYE_WHITE = '#ffffff'
const HIGHLIGHT = 'rgba(255, 255, 255, 0.8)'
const AIR = 'rgba(255, 255, 255, 0.92)'
const SHIELD_FILL = 'rgba(255, 210, 84, 0.2)'
const SHIELD_EDGE = '#ffd24a'
const SHIELD_SHADE = 'rgba(122, 72, 0, 0.6)'
const SHIELD_LIT = '#fffbe2'
/** The shield's flare: its wax glowing warmer, and the halo round it. */
const SHIELD_FLARE_FILL = 'rgba(255, 214, 92, 0.5)'
const SHIELD_FLARE_HALO = '#ffc93a'
const STAR_FILL = '#fff3a0'
const STAR_LINE = '#8a5a00'
const SPEED_SHADE = 'rgba(40, 24, 10, 0.35)'
const CLOG = '#d8342c'
const CLOG_CAP = '#fff6ea'
const PARASOL = '#ff8fc8'
const PARASOL_SHADE = '#e0559c'
const PARASOL_STEM = '#6a4a22'
const OUTLINE = 1.5
const TAU = Math.PI * 2

/** The body box every pose is drawn in: 22 x 26, feet at the bottom. */
const DESIGN_WIDTH = 22
const DESIGN_HEIGHT = 26

/** Where the stinger meets the body, the point it swings about. */
const STINGER_ROOT_X = -9.5
const STINGER_ROOT_Y = -10.5
/** A full tail flick: the body tips this far nose-down (radians), and the
 *  stinger swings this far up (radians) and juts this far out (units). */
const FLICK_LEAN = 0.12
const FLICK_LIFT = 0.7
const FLICK_REACH = 3

type Eyes = 'open' | 'happy' | 'cross' | 'wide' | 'squint'
type Mouth = 'smile' | 'blow' | 'open' | 'flat'

/** The pose being drawn, refilled for every bee: no allocation per frame. */
const pose = {
  bob: 0,
  sx: 1,
  sy: 1,
  lean: 0,
  frontLift: 0,
  backLift: 0,
  frontShift: 0,
  backShift: 0,
  feetDrop: 0,
  wingAngle: 0,
  buzz: true,
  antenna: 0,
  eyes: 'open' as Eyes,
  mouth: 'smile' as Mouth,
  blow: 0,
  look: 0,
  /** How long the wings are, 1 for their plain size. */
  wingScale: 1,
  /** 0..1 lines of speed behind a running bee. */
  speed: 0,
  /** Whether a petal parasol is held up, and how far it sways. */
  parasol: false,
  sway: 0,
  /** Red clogs on the feet: the shoe. */
  clogs: false,
  /** 0..1 how far the tail is flicked: 1 as the bee shoots its stinger. */
  flick: 0,
  /** The wings' alpha: half on the spent bar's dim beat. */
  wingAlpha: 1,
}

function resetPose(): void {
  pose.bob = 0
  pose.sx = 1
  pose.sy = 1
  pose.lean = 0
  pose.frontLift = 0
  pose.backLift = 0
  pose.frontShift = 0
  pose.backShift = 0
  pose.feetDrop = 0
  pose.wingAngle = 0
  pose.buzz = true
  pose.antenna = 0
  pose.eyes = 'open'
  pose.mouth = 'smile'
  pose.blow = 0
  pose.look = 0
  pose.wingScale = 1
  pose.speed = 0
  pose.parasol = false
  pose.sway = 0
  pose.clogs = false
  pose.flick = 0
  pose.wingAlpha = 1
}

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value)

/** Fill the pose from a bee in play: walk, idle, rise, fall, blow. */
function posePlaying(player: PlayerState, time: number): void {
  resetPose()
  if (player.grounded) {
    if (Math.abs(player.vx) > 4) {
      // Two steps every 18 units walked: the feet keep pace with the ground.
      const phase = player.stride * ((Math.PI * 2) / 18)
      const s = Math.sin(phase)
      pose.bob = Math.abs(s) * 1.2
      pose.frontLift = Math.max(0, s) * 2.1
      pose.backLift = Math.max(0, -s) * 2.1
      pose.frontShift = Math.cos(phase) * 1.6
      pose.backShift = -Math.cos(phase) * 1.6
      pose.lean = 0.07
      pose.antenna = 0.8 + Math.abs(s) * 0.6
      if (player.running) {
        // Running: a deeper lean and longer strides.
        pose.lean = 0.16
        pose.frontLift *= 1.3
        pose.backLift *= 1.3
        pose.frontShift *= 1.5
        pose.backShift *= 1.5
      }
    } else {
      // Breathing while it stands.
      const breath = Math.sin(time * 2.6 + player.slot)
      pose.bob = 0.2 + breath * 0.25
      pose.sy = 1 + breath * 0.012
      pose.antenna = breath * 0.4
    }
  } else if (player.flying) {
    // Flying: big wings beating on time, legs hanging, nose up.
    pose.wingScale = 1.45
    pose.buzz = false
    pose.wingAngle = Math.sin(time * 22 + player.slot) * 0.55 - 0.15
    pose.feetDrop = 2.2
    pose.frontShift = 0.6
    pose.backShift = -1.4
    pose.antenna = 1.6
    pose.lean = -0.1
  } else if (player.gliding) {
    // Gliding: the parasol open overhead, wings at rest, a slow sway.
    pose.parasol = true
    pose.sway = Math.sin(time * 2.2 + player.slot) * 0.09
    pose.buzz = false
    pose.wingAngle = 0.2
    pose.feetDrop = 2.6
    pose.frontShift = 1.2
    pose.backShift = -1.6
    pose.antenna = -0.6
    pose.look = 0.5
  } else if (player.vy < 0) {
    pose.sx = 0.94
    pose.sy = 1.07
    pose.feetDrop = 2.4
    pose.frontShift = -1.2
    pose.backShift = -2.2
    pose.wingAngle = -0.35
    pose.antenna = 2.2
    pose.lean = -0.06
  } else {
    pose.sx = 1.05
    pose.sy = 0.96
    pose.feetDrop = 2.8
    pose.frontShift = 1.6
    pose.backShift = -2.4
    pose.frontLift = -0.4
    pose.wingAngle = 0.5
    pose.antenna = -1.4
    pose.eyes = 'wide'
    pose.mouth = 'open'
    pose.look = -0.5
  }
  if (player.running && Math.abs(player.vx) > 4) pose.speed = 1
  pose.clogs = perkOn(player, 'shoe')
  if (player.blowPose > 0) {
    const t = clamp01(player.blowPose / BLOW_POSE_TIME)
    pose.blow = t
    pose.eyes = 'squint'
    pose.mouth = 'blow'
    pose.sx *= 1 + 0.06 * t
    pose.sy *= 1 - 0.04 * t
    pose.lean += 0.1 * t
  }
}

/** Flick the tail as the bee shoots its stinger, `amount` 0..1: it tips
 *  nose-down so the tail kicks up, and the stinger swings up and out. */
function poseFlick(amount: number): void {
  pose.flick = amount
  pose.lean += FLICK_LEAN * amount
}

// ── parts, in the right-facing frame ────────────────────────────────────

function drawWing(ctx: CanvasRenderingContext2D, look: BeeLook, x: number, y: number, angle: number, length: number, width: number): void {
  ctx.save()
  if (pose.wingAlpha < 1) ctx.globalAlpha *= pose.wingAlpha
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(-width, -length * 0.22, -width * 0.92, -length, 0, -length)
  ctx.bezierCurveTo(width * 0.92, -length, width, -length * 0.22, 0, 0)
  ctx.closePath()
  ctx.fillStyle = WING_FILL
  ctx.fill()
  ctx.lineWidth = 1.1
  ctx.strokeStyle = look.outline
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(0, -1.6)
  ctx.quadraticCurveTo(width * 0.28, -length * 0.55, 0, -length * 0.8)
  ctx.lineWidth = 0.7
  ctx.strokeStyle = WING_VEIN
  ctx.stroke()
  ctx.restore()
}

function drawAntennae(ctx: CanvasRenderingContext2D, look: BeeLook): void {
  const sway = pose.antenna
  ctx.lineWidth = 1.25
  ctx.lineCap = 'round'
  ctx.strokeStyle = look.outline
  ctx.beginPath()
  ctx.moveTo(1.6, -18.6)
  ctx.quadraticCurveTo(1.3 - sway * 0.5, -23, 2.9 - sway, -25)
  ctx.moveTo(4.8, -18.2)
  ctx.quadraticCurveTo(5.8 - sway * 0.5, -22.4, 8.2 - sway, -23.7)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.fillStyle = look.stripe
  ctx.beginPath()
  ctx.arc(2.9 - sway, -25, 1.35, 0, TAU)
  ctx.moveTo(8.2 - sway + 1.35, -23.7)
  ctx.arc(8.2 - sway, -23.7, 1.35, 0, TAU)
  ctx.fill()
  ctx.lineWidth = 0.9
  ctx.stroke()
}

function drawStinger(ctx: CanvasRenderingContext2D, look: BeeLook): void {
  const flick = pose.flick
  if (flick > 0) {
    // Flicked: swung up about its root and pushed out along itself.
    ctx.save()
    ctx.translate(STINGER_ROOT_X, STINGER_ROOT_Y)
    ctx.rotate(FLICK_LIFT * flick)
    ctx.translate(-STINGER_ROOT_X - FLICK_REACH * flick, -STINGER_ROOT_Y)
  }
  ctx.beginPath()
  ctx.moveTo(-9.4, -12.4)
  ctx.lineTo(-13.4, -10.5)
  ctx.lineTo(-9.6, -8.7)
  ctx.closePath()
  ctx.fillStyle = look.outline
  ctx.fill()
  if (flick > 0) ctx.restore()
}

function drawFeet(ctx: CanvasRenderingContext2D, look: BeeLook): void {
  const backX = -4.2 + pose.backShift
  const frontX = 3.4 + pose.frontShift
  const backY = -1.4 - pose.backLift + pose.feetDrop
  const frontY = -1.4 - pose.frontLift + pose.feetDrop
  // Stubby legs, visible once the feet hang below the body.
  ctx.lineWidth = 1.5
  ctx.lineCap = 'round'
  ctx.strokeStyle = look.outline
  ctx.beginPath()
  ctx.moveTo(-3.2, -4)
  ctx.lineTo(backX, backY)
  ctx.moveTo(2.6, -4)
  ctx.lineTo(frontX, frontY)
  ctx.stroke()
  ctx.lineCap = 'butt'
  if (pose.clogs) {
    drawClog(ctx, look, backX, backY, false)
    drawClog(ctx, look, frontX, frontY, true)
    return
  }
  ctx.fillStyle = look.stripe
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.ellipse(backX, backY, 2.7, 1.6, 0, 0, TAU)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(frontX, frontY, 2.7, 1.6, 0, 0, TAU)
  ctx.fill()
  ctx.stroke()
}

/** A little red clog on a foot at (x, y), longer toward the toe, with a white
 *  toe-cap; the near one has a tiny wing at its heel. */
function drawClog(ctx: CanvasRenderingContext2D, look: BeeLook, x: number, y: number, near: boolean): void {
  ctx.lineWidth = 1.1
  ctx.strokeStyle = look.outline
  ctx.beginPath()
  ctx.ellipse(x + 0.5, y - 0.2, 3.3, 1.9, 0, 0, TAU)
  ctx.fillStyle = CLOG
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = CLOG_CAP
  ctx.beginPath()
  ctx.ellipse(x + 2.3, y - 0.2, 1.2, 1.25, 0, 0, TAU)
  ctx.fill()
  if (!near) return
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(x - 2.2, y - 1.2)
  ctx.quadraticCurveTo(x - 4.6, y - 3.6, x - 3.4, y - 0.6)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

function bodyPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.ellipse(0, -11, 10.4, 9.4, 0, 0, TAU)
}

function drawBody(ctx: CanvasRenderingContext2D, look: BeeLook): void {
  bodyPath(ctx)
  ctx.fillStyle = look.body
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = look.stripe
  ctx.beginPath()
  ctx.moveTo(-0.4, -22)
  ctx.quadraticCurveTo(-3.6, -11, -0.4, 0)
  ctx.lineTo(2.7, 0)
  ctx.quadraticCurveTo(-0.5, -11, 2.7, -22)
  ctx.closePath()
  ctx.moveTo(-6.6, -22)
  ctx.quadraticCurveTo(-9.4, -11, -6.6, 0)
  ctx.lineTo(-3.7, 0)
  ctx.quadraticCurveTo(-6.6, -11, -3.7, -22)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  bodyPath(ctx)
  ctx.lineWidth = OUTLINE
  ctx.strokeStyle = look.outline
  ctx.stroke()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-3.4, -17.3, 3.3, 1.35, -0.3, 0, TAU)
  ctx.fill()
}

function drawCross(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.moveTo(x - size, y - size)
  ctx.lineTo(x + size, y + size)
  ctx.moveTo(x + size, y - size)
  ctx.lineTo(x - size, y + size)
}

function drawFace(ctx: CanvasRenderingContext2D, look: BeeLook): void {
  const eyes = pose.eyes
  ctx.strokeStyle = look.outline
  ctx.lineCap = 'round'
  if (eyes === 'happy') {
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(4.7, -12.4, 2.3, Math.PI * 1.12, Math.PI * 1.88)
    ctx.moveTo(10.2, -12.9)
    ctx.arc(9.1, -12.6, 1.4, Math.PI * 1.15, Math.PI * 1.85)
    ctx.stroke()
  } else if (eyes === 'cross') {
    ctx.lineWidth = 1.4
    ctx.beginPath()
    drawCross(ctx, 4.7, -13.4, 2)
    drawCross(ctx, 9.1, -13.6, 1.3)
    ctx.stroke()
  } else {
    const squint = eyes === 'squint' ? 0.62 : 1
    const pupil = eyes === 'wide' ? 0.72 : 1
    const look2 = pose.look
    ctx.fillStyle = EYE_WHITE
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.ellipse(9.0, -13.9, 2.0, 3.5 * squint, 0, 0, TAU)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(4.6, -13.6, 3.2, 3.9 * squint, 0, 0, TAU)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = look.pupil
    ctx.beginPath()
    ctx.ellipse(9.55, -13.5 + look2, 1.1 * pupil, 2.1 * squint * pupil, 0, 0, TAU)
    ctx.moveTo(5.7 + 1.75 * pupil, -13.2 + look2)
    ctx.ellipse(5.7, -13.2 + look2, 1.75 * pupil, 2.45 * squint * pupil, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = EYE_WHITE
    ctx.beginPath()
    ctx.arc(6.3, -14.5 + look2 * 0.5, 0.85, 0, TAU)
    ctx.moveTo(10.45, -14.8 + look2 * 0.5)
    ctx.arc(9.9, -14.8 + look2 * 0.5, 0.55, 0, TAU)
    ctx.fill()
  }

  ctx.fillStyle = look.cheek
  ctx.beginPath()
  if (pose.mouth === 'blow') ctx.ellipse(5.4, -8.6, 2.9, 1.9, 0, 0, TAU)
  else ctx.ellipse(4.9, -8.5, 2.1, 1.2, 0, 0, TAU)
  ctx.fill()

  ctx.lineWidth = 1.1
  ctx.strokeStyle = look.outline
  if (pose.mouth === 'smile') {
    ctx.beginPath()
    ctx.arc(8.5, -10.2, 1.5, Math.PI * 0.2, Math.PI * 0.85)
    ctx.stroke()
  } else if (pose.mouth === 'blow') {
    ctx.fillStyle = look.outline
    ctx.beginPath()
    ctx.arc(9.6, -9.6, 1.55, 0, TAU)
    ctx.fill()
  } else if (pose.mouth === 'open') {
    ctx.fillStyle = look.outline
    ctx.beginPath()
    ctx.ellipse(8.7, -9.3, 1.05, 1.45, 0, 0, TAU)
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.moveTo(7.6, -9.4)
    ctx.lineTo(9.6, -9.6)
    ctx.stroke()
  }
  ctx.lineCap = 'butt'
}

/** Rings of breath leaving the mouth while the bee blows. */
function drawPuff(ctx: CanvasRenderingContext2D, look: BeeLook): void {
  const t = 1 - pose.blow
  ctx.strokeStyle = look.outline
  ctx.fillStyle = AIR
  ctx.lineWidth = 0.8
  for (let i = 0; i < 3; i++) {
    const r = 1.1 + t * 1.4 - i * 0.25
    const x = 12.4 + t * 4.5 + i * 2.2
    const y = -9.6 + (i === 1 ? -2.4 : i === 2 ? 2.2 : 0) * (0.4 + t)
    if (r <= 0.2) continue
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.fill()
    ctx.stroke()
  }
}

/** Lines of speed streaming behind a running bee; they flicker as it goes. */
function drawSpeedLines(ctx: CanvasRenderingContext2D, time: number): void {
  const flicker = Math.floor(time * 20) % 2 === 0 ? 1 : 0.7
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    const y = -6 - i * 5
    const start = -12.5 - (i === 1 ? 1.5 : 0)
    ctx.moveTo(start, y)
    ctx.lineTo(start - (4 + (i === 1 ? 3 : 1.5)) * pose.speed * flicker, y)
  }
  ctx.strokeStyle = SPEED_SHADE
  ctx.lineWidth = 2.2
  ctx.stroke()
  ctx.strokeStyle = AIR
  ctx.lineWidth = 1.1
  ctx.stroke()
  ctx.lineCap = 'butt'
}

/** The umbrella perk's petal parasol, held up on its stem over the head. */
function drawParasol(ctx: CanvasRenderingContext2D, look: BeeLook): void {
  ctx.save()
  ctx.translate(0.5, -14)
  ctx.rotate(pose.sway)
  // The stem, curled at its foot.
  ctx.strokeStyle = PARASOL_STEM
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(1.6, 2.4)
  ctx.quadraticCurveTo(-0.6, 3.4, -0.4, 1)
  ctx.lineTo(0, -20)
  ctx.stroke()
  ctx.lineCap = 'butt'
  // Five petals make the canopy: a dome with a scalloped rim.
  ctx.beginPath()
  ctx.moveTo(-10.5, -17)
  ctx.bezierCurveTo(-10, -24.5, 10, -24.5, 10.5, -17)
  for (let i = 0; i < 5; i++) {
    const from = 10.5 - i * 4.2
    ctx.quadraticCurveTo(from - 2.1, -15, from - 4.2, -17)
  }
  ctx.closePath()
  ctx.fillStyle = PARASOL
  ctx.fill()
  ctx.lineWidth = 1.2
  ctx.strokeStyle = look.outline
  ctx.stroke()
  ctx.strokeStyle = PARASOL_SHADE
  ctx.lineWidth = 0.8
  ctx.beginPath()
  for (let i = 1; i < 5; i++) {
    ctx.moveTo(0, -22.6)
    ctx.quadraticCurveTo((10.5 - i * 4.2) * 0.7, -20.5, 10.5 - i * 4.2, -17.2)
  }
  ctx.stroke()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-4.6, -21, 2.4, 0.9, -0.35, 0, TAU)
  ctx.fill()
  ctx.fillStyle = PARASOL_SHADE
  ctx.beginPath()
  ctx.arc(0, -23.4, 1.1, 0, TAU)
  ctx.fill()
  ctx.restore()
}

/** The whole bee in the current pose, right-facing, feet at (0, 0). */
function drawFigure(ctx: CanvasRenderingContext2D, look: BeeLook, time: number): void {
  ctx.save()
  ctx.translate(0, -pose.bob)
  ctx.scale(pose.sx, pose.sy)
  if (pose.lean !== 0) {
    ctx.translate(0, -11)
    ctx.rotate(pose.lean)
    ctx.translate(0, 11)
  }
  if (pose.speed > 0) drawSpeedLines(ctx, time)
  if (pose.parasol) drawParasol(ctx, look)
  // The wings flick between two angles every frame or two: a buzz.
  const flick = pose.buzz ? (Math.floor(time * 28) % 2 === 0 ? 0.3 : -0.12) : 0
  const wing = pose.wingScale
  drawWing(ctx, look, -0.8, -18.6, -0.4 + pose.wingAngle + flick * 0.8, 8.6 * wing, 3.8 * wing)
  drawAntennae(ctx, look)
  drawStinger(ctx, look)
  drawFeet(ctx, look)
  drawBody(ctx, look)
  drawFace(ctx, look)
  drawWing(ctx, look, -2.8, -17.8, -0.85 + pose.wingAngle + flick, 9.6 * wing, 4.4 * wing)
  if (pose.blow > 0) drawPuff(ctx, look)
  ctx.restore()
}

// ── the wax shield ───────────────────────────────────────────────────────

function hexPath(ctx: CanvasRenderingContext2D, radius: number, turn: number): void {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const angle = turn + (i * Math.PI) / 3
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

const SHIELD_RADIUS = 17
const SHIELD_CENTRE = -13
/** How far the flare's halo swells out past the shield's rim as it fades. */
const SHIELD_FLARE_SWELL = 4

/** The shield's wax behind the bee; `flare` (0..1) warms and brightens it. */
function drawShieldBack(ctx: CanvasRenderingContext2D, time: number, flare: number): void {
  ctx.save()
  ctx.translate(0, SHIELD_CENTRE)
  hexPath(ctx, SHIELD_RADIUS, time * 0.7)
  ctx.fillStyle = SHIELD_FILL
  ctx.fill()
  if (flare > 0) {
    ctx.globalAlpha *= flare
    ctx.fillStyle = SHIELD_FLARE_FILL
    ctx.fill()
  }
  ctx.restore()
}

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.quadraticCurveTo(x, y, x + size, y)
  ctx.quadraticCurveTo(x, y, x, y + size)
  ctx.quadraticCurveTo(x, y, x - size, y)
  ctx.quadraticCurveTo(x, y, x, y - size)
  ctx.closePath()
  ctx.fill()
}

/** The shield's rim over the bee; `flare` (0..1) lights all of it and swells a wax-gold halo out from it. */
function drawShieldFront(ctx: CanvasRenderingContext2D, time: number, flare: number): void {
  const turn = time * 0.7
  ctx.save()
  ctx.translate(0, SHIELD_CENTRE)
  ctx.lineJoin = 'round'
  hexPath(ctx, SHIELD_RADIUS, turn)
  ctx.lineWidth = 2.7
  ctx.strokeStyle = SHIELD_SHADE
  ctx.stroke()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = SHIELD_EDGE
  ctx.stroke()
  // The shimmer: a lit edge running round the hexagon.
  const edge = Math.floor(time * 9) % 6
  const a0 = turn + (edge * Math.PI) / 3
  const a1 = a0 + Math.PI / 3
  ctx.beginPath()
  ctx.moveTo(Math.cos(a0) * SHIELD_RADIUS, Math.sin(a0) * SHIELD_RADIUS)
  ctx.lineTo(Math.cos(a1) * SHIELD_RADIUS, Math.sin(a1) * SHIELD_RADIUS)
  ctx.lineWidth = 1.7
  ctx.strokeStyle = SHIELD_LIT
  ctx.stroke()
  ctx.fillStyle = SHIELD_LIT
  const twinkle = 1.6 + Math.sin(time * 11) * 0.8
  drawSparkle(ctx, Math.cos(a1) * SHIELD_RADIUS, Math.sin(a1) * SHIELD_RADIUS, twinkle + 0.6)
  if (flare > 0) {
    ctx.globalAlpha *= flare
    hexPath(ctx, SHIELD_RADIUS, turn)
    ctx.lineWidth = 1.7
    ctx.strokeStyle = SHIELD_LIT
    ctx.stroke()
    hexPath(ctx, SHIELD_RADIUS + 1.5 + SHIELD_FLARE_SWELL * (1 - flare), turn)
    ctx.lineWidth = 2.4
    ctx.strokeStyle = SHIELD_FLARE_HALO
    ctx.stroke()
  }
  ctx.restore()
}

// ── the wing bar, the stage chips, the flourish ──────────────────────────

/** A partly used tank is visible while Wings are switched on. */
function showsWingBar(player: PlayerState): boolean {
  return player.phase === 'playing' && perkOn(player, 'wings') && (player.wing > 0 && player.wing < 1)
}

/** The bar over the bee, sized to the tank it is using. */
function drawWingBar(ctx: CanvasRenderingContext2D, player: PlayerState): void {
  const stage = perkStageOf(player, 'wings')
  const width = WING_BAR_WIDTH * (player.wingCapacity / WING_TIME)
  const share = Math.max(0, Math.min(1, Number.isFinite(player.wing) ? player.wing : 0))
  const left = player.body.x + player.body.w / 2 - width / 2
  const top = Math.max(0, player.body.y - WING_BAR_GAP - WING_BAR_HEIGHT)
  ctx.save()
  ctx.globalAlpha *= 0.6
  ctx.fillStyle = SCENE_INK
  ctx.fillRect(left, top, width, WING_BAR_HEIGHT)
  ctx.restore()
  ctx.save()
  const gold = stage >= PERK_STAGES
  ctx.fillStyle = gold ? POWER_GOLD : BEE_TEXT_COLORS[player.slot === 1 ? 1 : 0]
  ctx.fillRect(left, top, share * width, WING_BAR_HEIGHT)
  if (gold && share < 1 && share * width >= 1) {
    ctx.fillStyle = WING_BAR_EDGE
    ctx.fillRect(left + share * width - 1, top, 1, WING_BAR_HEIGHT)
  }
  ctx.restore()
}

/** One chip on the ring: a small hexagon in its colour, inked; a stage-III
 *  chip is rimmed in gold instead, with a white sparkle. */
function drawChip(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string, third: boolean): void {
  ctx.save()
  ctx.translate(x, y)
  hexPath(ctx, CHIP_RADIUS, 0)
  ctx.fillStyle = colour
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = third ? POWER_GOLD : SCENE_INK
  ctx.stroke()
  if (third) {
    ctx.fillStyle = '#ffffff'
    drawSparkle(ctx, -1, -1, 1.4)
  }
  ctx.restore()
}

/** The ring round a bee holding a perk at II or III, or the compass: an
 *  inked ring in the bee's colour, one chip a staged perk and one for the
 *  compass, the set turning once every ORBIT_TURN_TIME. Nothing when there
 *  is no chip. Drawn round the shield's centre, outside its radius. */
function drawOrbit(ctx: CanvasRenderingContext2D, player: PlayerState, time: number): void {
  let count = player.compass !== null ? 1 : 0
  for (const perk of STAGED_PERKS) if (perkStageOf(player, perk) >= 2) count++
  if (count === 0) return
  const t = Number.isFinite(time) ? time : 0
  ctx.save()
  ctx.translate(0, SHIELD_CENTRE)
  ctx.beginPath()
  ctx.arc(0, 0, ORBIT_RADIUS, 0, TAU)
  ctx.lineWidth = 3
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = BEE_TEXT_COLORS[player.slot === 1 ? 1 : 0]
  ctx.stroke()
  const turn = (t / ORBIT_TURN_TIME) * TAU
  let index = 0
  const place = (colour: string, third: boolean): void => {
    const a = turn + (index * TAU) / count - Math.PI / 2
    drawChip(ctx, Math.cos(a) * ORBIT_RADIUS, Math.sin(a) * ORBIT_RADIUS, colour, third)
    index++
  }
  for (const perk of STAGED_PERKS) {
    const stage = perkStageOf(player, perk)
    if (stage >= 2) place(STAGE_CHIP_COLOURS[perk], stage >= PERK_STAGES)
  }
  if (player.compass !== null) place(COMPASS_CHIP, false)
  ctx.restore()
}

/** The flourish's bold pose: wings spread wide and still, eyes wide, nose up. */
function poseFlourish(amount: number): void {
  pose.wingScale = 1 + 0.6 * amount
  pose.buzz = false
  pose.wingAngle = -0.35
  pose.eyes = 'wide'
  pose.mouth = 'open'
  pose.lean = -0.14 * amount
  pose.antenna = 2.4
}

/** The flourish's rim behind the bee, in its family colour over ink. */
function drawFlourishRim(ctx: CanvasRenderingContext2D, flourish: BeeFlourish): void {
  ctx.save()
  ctx.globalAlpha *= Math.min(1, Math.max(0, flourish.amount))
  ctx.beginPath()
  ctx.ellipse(0, SHIELD_CENTRE, 15, 17, 0, 0, TAU)
  ctx.lineWidth = 4.5
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.lineWidth = 2.6
  ctx.strokeStyle = flourish.colour
  ctx.stroke()
  ctx.restore()
}

// ── whole bees ───────────────────────────────────────────────────────────

function drawStars(ctx: CanvasRenderingContext2D, spin: number): void {
  ctx.fillStyle = STAR_FILL
  ctx.strokeStyle = STAR_LINE
  ctx.lineWidth = 0.8
  for (let i = 0; i < 3; i++) {
    const angle = spin + (i * TAU) / 3
    const x = Math.cos(angle) * 12
    const y = -14 + Math.sin(angle) * 4
    ctx.beginPath()
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? 2.3 : 1
      const a = -Math.PI / 2 + (k * Math.PI) / 5
      if (k === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    }
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
}

/** A bee at player.body, in whatever phase it is in (nothing when out).
 *  `flick` (0..1) is how far a bee in play flicks its tail, from the stinger
 *  it just shot, and `flare` (0..1) how brightly its wax shield flares, from
 *  a pest it just beat in it, and `flourish` the flourish it is in (the
 *  renderer has all three from the effects); 0 and null draw it as ever. */
export function drawBee(
  ctx: CanvasRenderingContext2D, player: PlayerState, time: number, flick = 0, flare = 0, flourish: BeeFlourish | null = null,
): void {
  if (player.phase === 'out') return
  const look = LOOKS[player.slot === 1 ? 1 : 0]
  const body = player.body
  const kx = body.w > 0 ? body.w / DESIGN_WIDTH : 1
  const ky = body.h > 0 ? body.h / DESIGN_HEIGHT : 1
  const centreX = body.x + body.w / 2
  const bottom = body.y + body.h
  const facing = player.facing < 0 ? -1 : 1

  ctx.save()
  if (player.phase === 'carried') {
    // Riding a bubble to the next round: eyes closed and smiling, wings still.
    const centreY = body.y + body.h / 2
    const radius = Math.max(body.w, body.h) * 0.7
    resetPose()
    pose.eyes = 'happy'
    pose.buzz = false
    pose.wingAngle = -0.2
    pose.feetDrop = 1
    pose.frontShift = 0.8
    pose.backShift = -0.8
    pose.clogs = perkOn(player, 'shoe')
    ctx.save()
    ctx.translate(centreX, centreY)
    ctx.rotate(Math.sin(time * 1.8 + player.slot * 2) * 0.12)
    ctx.scale(kx * 0.8, ky * 0.8)
    ctx.translate(0, 12.5)
    ctx.scale(facing, 1)
    drawFigure(ctx, look, time)
    ctx.restore()
    drawBubbleShell(ctx, centreX, centreY, radius, time)
    ctx.restore()
    return
  }

  if (player.phase === 'dying') {
    // The tumble: knocked up, then spinning down out of sight.
    const p = clamp01(player.phaseTime / DEATH_TIME)
    const rise = p < 0.28 ? 1 - (1 - p / 0.28) ** 2 : 1
    const drop = p < 0.28 ? 0 : ((p - 0.28) / 0.72) ** 2
    const lift = -16 * rise + 46 * drop
    if (p > 0.78) ctx.globalAlpha *= clamp01(1 - (p - 0.78) / 0.22)
    resetPose()
    pose.eyes = 'cross'
    pose.mouth = 'open'
    pose.buzz = false
    pose.wingAngle = 0.6
    pose.feetDrop = 2.6
    pose.frontShift = 2
    pose.backShift = -3
    pose.antenna = -1.8
    ctx.translate(centreX, bottom - 13 * ky + lift)
    ctx.scale(kx, ky)
    ctx.save()
    ctx.rotate(player.phaseTime * 9 * -facing)
    ctx.translate(0, 13)
    ctx.scale(facing, 1)
    drawFigure(ctx, look, time)
    ctx.restore()
    ctx.translate(0, 13)
    drawStars(ctx, player.phaseTime * 7)
    ctx.restore()
    return
  }

  // Blinking while safe after a respawn: faint every other beat, never gone.
  if (player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2 === 1) ctx.globalAlpha *= 0.3
  // The shield flickers in its last moments so its end is no surprise.
  const shielded = player.shield > 0 && (player.shield > 1.5 || Math.floor(player.shield * 10) % 2 === 0)
  const glow = flare > 0 ? Math.min(1, flare) : 0
  const bar = showsWingBar(player)
  const bold = flourish !== null && flourish.amount > 0 ? flourish : null
  ctx.translate(centreX, bottom)
  ctx.scale(kx, ky)
  if (bold) drawFlourishRim(ctx, bold)
  if (shielded) drawShieldBack(ctx, time, glow)
  posePlaying(player, time)
  if (flick > 0) poseFlick(Math.min(1, flick))
  if (bold) poseFlourish(Math.min(1, bold.amount))
  ctx.save()
  ctx.scale(facing, 1)
  drawFigure(ctx, look, time)
  ctx.restore()
  if (shielded) drawShieldFront(ctx, time, glow)
  drawOrbit(ctx, player, time)
  ctx.restore()
  if (bar) drawWingBar(ctx, player)
}

/** A bee's head-and-wings icon, `size` across, centred at (x, y): the score bar's lives. */
export function drawBeeIcon(ctx: CanvasRenderingContext2D, slot: PlayerSlot, x: number, y: number, size: number): void {
  if (!(size > 0)) return
  const look = LOOKS[slot === 1 ? 1 : 0]
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 18, size / 18)
  // Designed in an 18-unit square around (0, 0), seen from the front.
  ctx.lineWidth = 1.1
  ctx.strokeStyle = look.outline
  ctx.fillStyle = WING_FILL
  ctx.beginPath()
  ctx.ellipse(-5.6, -3.4, 3.7, 2.5, -0.6, 0, TAU)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(5.6, -3.4, 3.7, 2.5, 0.6, 0, TAU)
  ctx.fill()
  ctx.stroke()
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-1.9, -4.6)
  ctx.quadraticCurveTo(-2.6, -7.2, -3.8, -8)
  ctx.moveTo(1.9, -4.6)
  ctx.quadraticCurveTo(2.6, -7.2, 3.8, -8)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.fillStyle = look.stripe
  ctx.beginPath()
  ctx.arc(-3.8, -8, 1.15, 0, TAU)
  ctx.moveTo(4.95, -8)
  ctx.arc(3.8, -8, 1.15, 0, TAU)
  ctx.fill()
  ctx.fillStyle = look.body
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.arc(0, 1.6, 6.4, 0, TAU)
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = look.stripe
  ctx.fillRect(-7, 5.4, 14, 3)
  ctx.restore()
  ctx.beginPath()
  ctx.arc(0, 1.6, 6.4, 0, TAU)
  ctx.stroke()
  ctx.fillStyle = EYE_WHITE
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.ellipse(-2.3, 0.6, 1.9, 2.3, 0, 0, TAU)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(2.3, 0.6, 1.9, 2.3, 0, 0, TAU)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = look.pupil
  ctx.beginPath()
  ctx.arc(-2.1, 0.9, 1.15, 0, TAU)
  ctx.moveTo(3.65, 0.9)
  ctx.arc(2.5, 0.9, 1.15, 0, TAU)
  ctx.fill()
  ctx.fillStyle = EYE_WHITE
  ctx.beginPath()
  ctx.arc(-1.7, 0.3, 0.45, 0, TAU)
  ctx.moveTo(3.35, 0.3)
  ctx.arc(2.9, 0.3, 0.45, 0, TAU)
  ctx.fill()
  ctx.fillStyle = look.cheek
  ctx.beginPath()
  ctx.ellipse(-4.1, 3.3, 1.2, 0.8, 0, 0, TAU)
  ctx.moveTo(5.3, 3.3)
  ctx.ellipse(4.1, 3.3, 1.2, 0.8, 0, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 0.9
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(0, 3, 1.3, Math.PI * 0.2, Math.PI * 0.8)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.restore()
}
