// games/bubble/art/enemy-sprites.ts
//
// THE GARDEN PESTS. Eight kinds, each its own silhouette before its own
// colour, so they tell apart even in silhouette:
//
//   ant           red-brown, three beads in a row, elbowed feelers
//   beetle        a domed metallic-green shell with a little horn
//   hopper        leaf green, long and low, with one great folded hind leg
//   hornet        orange and black, bulky, a stinger it curls forward to aim
//   wasp          slim, yellow and black, long wings, flying
//   moth          dusty violet, soft rounded wings, feathered feelers
//   spider        black, seen from the front, eight legs, on a silk thread
//   giant hornet  big and flying: an orange head with jaws, a dark thorax,
//                 an amber abdomen with three dark bands, broad beating wings
//
// Every pest is drawn facing right with its feet at (0, 0) inside a 24 x 24
// box (x -12..12, y -24..0) and mirrored for the left; the giant hornet is
// drawn a little wider (x -13.5..13.5), to its box's height. Its state becomes a
// pose (`pose`): how far the legs swing, whether it is in the air, crouching,
// curled in a bubble, how its eyes look. One routine per kind draws a pose.

import { RAY_ANGLE, BEETLE_AIM_TIME, ENTER_TIME, ESCAPE_ALARM, ESCAPE_TIME, ESCAPE_WARN, HORNET_AIM_TIME } from '../engine/constants.js'
import { CHAIN_RAYS, hasOpening } from '../engine/pest-tactics.js'
import type { EnemyState } from '../engine/types.js'
import { escapeTimeOf, escapeWarningAt } from '../engine/world.js'
import type { EnemyKind } from '../rounds/round-format.js'
import { STIR_VIOLET } from './palette.js'

interface PestLook {
  readonly body: string
  readonly dark: string
  readonly light: string
  readonly outline: string
  readonly pupil: string
  readonly wing: string
  readonly accent: string
}

const BASE_LOOKS: Readonly<Record<EnemyKind, PestLook>> = {
  ant: { body: '#c4492b', dark: '#7f2614', light: '#f09a72', outline: '#3a110a', pupil: '#2a0c06', wing: '#ffffff', accent: '#e8664a' },
  beetle: { body: '#149797', dark: '#112950', light: '#a5ffea', outline: '#0e2618', pupil: '#0d1a12', wing: '#fff2c4', accent: '#8696ff' },
  hopper: { body: '#78c94e', dark: '#3e8c2c', light: '#d4ee82', outline: '#1b3a10', pupil: '#14240a', wing: '#e8f7d0', accent: '#5aa83a' },
  hornet: { body: '#f6821f', dark: '#33201a', light: '#ffc86a', outline: '#2b1306', pupil: '#1d0e05', wing: 'rgba(255, 244, 222, 0.86)', accent: '#ffe0a0' },
  wasp: { body: '#ffd63c', dark: '#241a10', light: '#fff4b0', outline: '#2a1c07', pupil: '#191106', wing: 'rgba(236, 246, 255, 0.86)', accent: '#ffe98a' },
  moth: { body: '#a463b9', dark: '#542e83', light: '#ede5fb', outline: '#2d2042', pupil: '#201733', wing: '#df95cd', accent: '#ffdc86' },
  spider: { body: '#2f2640', dark: '#1a1424', light: '#8c79ae', outline: '#0b0711', pupil: '#130b1b', wing: '#ffffff', accent: '#8efbe1' },
  // body: the amber abdomen; accent: the orange head; wing: smoky amber.
  'giant-hornet': { body: '#f4a823', dark: '#2b1a12', light: '#ffd98a', outline: '#22100a', pupil: '#140805', wing: 'rgba(255, 224, 168, 0.74)', accent: '#f0761a' },
}

const FLUSH = '#ff2a17'

function channel(hex: string, at: number): number {
  return parseInt(hex.slice(at, at + 2), 16)
}

/** Blend two #rrggbb colours; `amount` 0 keeps `from`, 1 gives `to`. */
function mix(from: string, to: string, amount: number): string {
  if (!from.startsWith('#') || from.length !== 7) return from
  let out = '#'
  for (let at = 1; at < 7; at += 2) {
    const value = Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * amount)
    out += value.toString(16).padStart(2, '0')
  }
  return out
}

/** An angry pest's colours: pushed hard toward red, so even a green beetle
 *  reads as furious rather than merely brown. */
function flushed(look: PestLook): PestLook {
  return {
    body: mix(look.body, FLUSH, 0.64),
    dark: mix(look.dark, FLUSH, 0.34),
    light: mix(look.light, FLUSH, 0.45),
    outline: look.outline,
    pupil: look.pupil,
    wing: mix(look.wing, FLUSH, 0.45),
    accent: mix(look.accent, FLUSH, 0.45),
  }
}

const ANGRY_LOOKS: Readonly<Record<EnemyKind, PestLook>> = {
  ant: flushed(BASE_LOOKS.ant),
  beetle: flushed(BASE_LOOKS.beetle),
  hopper: flushed(BASE_LOOKS.hopper),
  hornet: flushed(BASE_LOOKS.hornet),
  wasp: flushed(BASE_LOOKS.wasp),
  moth: flushed(BASE_LOOKS.moth),
  spider: flushed(BASE_LOOKS.spider),
  'giant-hornet': flushed(BASE_LOOKS['giant-hornet']),
}

const EYE_WHITE = '#ffffff'
const HIGHLIGHT = 'rgba(255, 255, 255, 0.62)'
const SILK_SHADE = 'rgba(30, 24, 48, 0.4)'
const SILK = 'rgba(248, 244, 255, 0.92)'
/** A pale rim round the black spider so it never vanishes into a night sky. */
const SPIDER_RIM = 'rgba(196, 178, 232, 0.5)'
const TELL = '#fffbe6'
const TELL_EYE = '#ff3b2a'
const POLLEN = '#ffd83c'
const POLLEN_LINE = '#8a5a06'
const STEAM = 'rgba(255, 255, 255, 0.9)'
const STEAM_LINE = 'rgba(60, 20, 10, 0.5)'
const DUST = 'rgba(214, 196, 168, 0.8)'
const SPEED = 'rgba(255, 255, 255, 0.75)'
const OUTLINE = 1.3
const TAU = Math.PI * 2

type PestEyes = 'open' | 'wide' | 'shut' | 'cross' | 'dizzy' | 'sleepy'

/** The pose being drawn, refilled for every pest: no allocation per frame. */
const pose = {
  time: 0,
  /** Leg cycle in radians, and how far the legs swing (0 standing). */
  step: 0,
  stride: 0,
  /** -1 rising, 1 falling, 0 on the ground. */
  air: 0,
  crouch: 0,
  lean: 0,
  bob: 0,
  /** 0..1 legs pulled in: curled inside a bubble. */
  tuck: 0,
  eyes: 'open' as PestEyes,
  brow: false,
  /** Wing beat in radians. */
  wing: 0,
  /** 0..1 how far into its aim (the tell grows with it). */
  aim: 0,
  charge: false,
  /** Spider leg poses. */
  spider: 'hang' as 'hang' | 'drop' | 'climb' | 'crawl',
  id: 0,
}

function resetPose(time: number, id: number): void {
  pose.time = time
  pose.step = 0
  pose.stride = 0
  pose.air = 0
  pose.crouch = 0
  pose.lean = 0
  pose.bob = 0
  pose.tuck = 0
  pose.eyes = 'open'
  pose.brow = false
  pose.wing = time * 30 + id * 1.3
  pose.aim = 0
  pose.charge = false
  pose.spider = 'hang'
  pose.id = id
}

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value)
const isFlier = (kind: EnemyKind): boolean => kind === 'wasp' || kind === 'moth' || kind === 'giant-hornet'

// ── shared bits ──────────────────────────────────────────────────────────

function fillStroke(ctx: CanvasRenderingContext2D, fill: string | CanvasGradient, outline: string, width = OUTLINE): void {
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = width
  ctx.strokeStyle = outline
  ctx.stroke()
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rotation = 0): void {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, rotation, 0, TAU)
}

/** Light from the canopy. Keep a dark lower edge against pale terrain. */
function shell(ctx: CanvasRenderingContext2D, look: PestLook, top: number, bottom: number, colour = look.body): CanvasGradient {
  const enamel = ctx.createLinearGradient(-2, top, 0, bottom)
  enamel.addColorStop(0, look.light)
  enamel.addColorStop(0.38, colour)
  enamel.addColorStop(0.82, look.dark)
  enamel.addColorStop(1, look.outline)
  return enamel
}

function star(ctx: CanvasRenderingContext2D, y: number): void {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5
    const r = i % 2 ? 2.15 : 4.9
    ctx.lineTo(Math.sin(a) * r, y - Math.cos(a) * r)
  }
  ctx.closePath()
  fillStroke(ctx, '#ffdf45', '#502708', 1.25)
  ctx.fillStyle = '#fffac5'
  oval(ctx, -0.7, y - 1, 1, 0.65, -0.4)
  ctx.fill()
}

/** An eye looking forward (+x), in the pose's look. `dark` eyes are all pupil. */
function drawEye(ctx: CanvasRenderingContext2D, look: PestLook, x: number, y: number, rx: number, ry: number, dark: boolean): void {
  const eyes = pose.eyes
  ctx.lineCap = 'round'
  ctx.strokeStyle = look.outline
  if (eyes === 'shut') {
    // Squeezed shut: a chevron pointing forward.
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(x - rx * 0.7, y - ry * 0.6)
    ctx.lineTo(x + rx * 0.6, y)
    ctx.lineTo(x - rx * 0.7, y + ry * 0.6)
    ctx.stroke()
  } else if (eyes === 'cross') {
    ctx.lineWidth = 1.3
    const s = Math.min(rx, ry) * 0.95
    ctx.beginPath()
    ctx.moveTo(x - s, y - s)
    ctx.lineTo(x + s, y + s)
    ctx.moveTo(x + s, y - s)
    ctx.lineTo(x - s, y + s)
    ctx.stroke()
  } else if (eyes === 'dizzy') {
    oval(ctx, x, y, rx, ry)
    fillStroke(ctx, EYE_WHITE, look.outline, 1)
    ctx.lineWidth = 0.8
    ctx.beginPath()
    const turn = pose.time * 9
    for (let i = 0; i <= 14; i++) {
      const a = turn + i * 0.7
      const r = (i / 14) * Math.min(rx, ry) * 0.85
      const px = x + Math.cos(a) * r
      const py = y + Math.sin(a) * r
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  } else {
    oval(ctx, x, y, rx, ry)
    const lens = ctx.createRadialGradient(x - rx * 0.4, y - ry * 0.6, 0, x, y, ry * 1.2)
    lens.addColorStop(0, dark ? '#87acbe' : '#fffef2')
    lens.addColorStop(0.65, dark ? look.pupil : '#fff4cf')
    lens.addColorStop(1, dark ? look.outline : '#caad82')
    fillStroke(ctx, lens, look.outline, 0.88)
    if (!dark) {
      const small = eyes === 'wide' ? 0.62 : 1
      ctx.fillStyle = pose.aim > 0 ? TELL_EYE : look.pupil
      oval(ctx, x + rx * 0.22, y + ry * 0.04, rx * 0.72 * small, ry * 0.78 * small)
      ctx.fill()
    } else if (pose.aim > 0) {
      ctx.fillStyle = TELL_EYE
      oval(ctx, x + rx * 0.2, y, rx * 0.55, ry * 0.55)
      ctx.fill()
    }
    ctx.fillStyle = EYE_WHITE
    ctx.beginPath()
    ctx.arc(x + rx * 0.45, y - ry * 0.4, Math.max(0.45, Math.min(rx, ry) * 0.3), 0, TAU)
    ctx.fill()
    if (eyes === 'sleepy') {
      // A heavy lid over the top half.
      ctx.fillStyle = look.body
      ctx.beginPath()
      ctx.ellipse(x, y, rx + 0.2, ry + 0.2, 0, Math.PI, TAU)
      ctx.closePath()
      ctx.fill()
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x - rx, y)
      ctx.lineTo(x + rx, y)
      ctx.stroke()
    }
  }
  if (pose.brow && eyes !== 'cross' && eyes !== 'shut') {
    // Brows slanting down to the front: cross.
    ctx.lineWidth = 1.3
    ctx.strokeStyle = look.outline
    ctx.beginPath()
    ctx.moveTo(x - rx * 1.1, y - ry - 1.4)
    ctx.lineTo(x + rx * 1.1, y - ry * 0.55)
    ctx.stroke()
  }
  ctx.lineCap = 'butt'
}

/** Legs from a table of [hipX, hipY, footX, footY, kneeX, kneeY, phase]
 *  (the knee as an offset from the middle of hip and foot), moved by the pose. */
function drawLegs(ctx: CanvasRenderingContext2D, table: readonly number[], colour: string, width: number, far: boolean): void {
  ctx.strokeStyle = colour
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (let i = 0; i < table.length; i += 7) {
    let hx = table[i]
    const hy = table[i + 1]
    let fx = table[i + 2]
    let fy = table[i + 3]
    let bx = table[i + 4]
    let by = table[i + 5]
    const phase = table[i + 6] + (far ? Math.PI : 0)
    if (far) { hx += 0.7; fx += 1.7 }
    if (pose.stride > 0) {
      fx += Math.cos(pose.step + phase) * 2.1 * pose.stride
      fy -= Math.max(0, Math.sin(pose.step + phase)) * 1.9 * pose.stride
    }
    if (pose.air !== 0) {
      // Off the ground the legs hang loose and splay.
      fx = hx + (fx - hx) * 1.12
      fy += 1.8
      by += 0.8
    }
    if (pose.crouch > 0) by -= pose.crouch * 1.4
    if (pose.tuck > 0) {
      const t = pose.tuck * 0.62
      fx += (hx - fx) * t
      fy += (hy - fy) * t
      bx *= 1 - t * 0.5
      by *= 1 - t * 0.5
    }
    ctx.moveTo(hx, hy)
    ctx.lineTo((hx + fx) / 2 + bx, (hy + fy) / 2 + by)
    ctx.lineTo(fx, fy)
  }
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
}

/** A four-pointed glint: the tell that a pest is about to strike. */
function drawGlint(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.fillStyle = TELL
  ctx.strokeStyle = 'rgba(120, 30, 0, 0.7)'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.quadraticCurveTo(x + size * 0.18, y - size * 0.18, x + size, y)
  ctx.quadraticCurveTo(x + size * 0.18, y + size * 0.18, x, y + size)
  ctx.quadraticCurveTo(x - size * 0.18, y + size * 0.18, x - size, y)
  ctx.quadraticCurveTo(x - size * 0.18, y - size * 0.18, x, y - size)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
}

function tellSize(): number {
  return 1.6 + pose.aim * 2.6 + Math.sin(pose.time * 30) * 0.5
}

/** A thin flat wing from (x, y), `length` long, rotated by `angle` (0 points back). */
function drawFlatWing(ctx: CanvasRenderingContext2D, look: PestLook, x: number, y: number, angle: number, length: number, width: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.PI - angle)
  ctx.beginPath()
  ctx.ellipse(-length / 2, 0, length / 2, width / 2, 0, 0, TAU)
  ctx.fillStyle = look.wing
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = look.outline
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-1, 0)
  ctx.quadraticCurveTo(-length * 0.45, -width * 0.4, -length * 0.91, 0)
  ctx.moveTo(-length * 0.42, -width * 0.2)
  ctx.lineTo(-length * 0.65, width * 0.37)
  ctx.lineWidth = 0.6
  ctx.stroke()
  ctx.restore()
}

function wingFlick(): number {
  return pose.tuck ? 0.5 : 0.14 + 0.34 * Math.sin(pose.wing * 1.35)
}

// ── the ant ──────────────────────────────────────────────────────────────

const ANT_LEGS = [
  1.0, -8.4, -4.8, 0, -0.6, -2.8, 0,
  2.4, -8.2, 1.6, 0, 1.4, -2.2, Math.PI,
  3.8, -8.6, 8.0, 0, 0.6, -3.2, 0,
]

function drawAnt(ctx: CanvasRenderingContext2D, look: PestLook): void {
  drawLegs(ctx, ANT_LEGS, look.dark, 1.4, true)
  oval(ctx, -6.3, -10, 5.7, 4.8, -0.22)
  fillStroke(ctx, shell(ctx, look, -15, -5), look.outline)
  ctx.strokeStyle = look.dark
  ctx.lineWidth = 0.85
  ctx.beginPath()
  for (const x of [-8.6, -5.9]) {
    ctx.moveTo(x, -14)
    ctx.quadraticCurveTo(x - 2.2, -10, x + 0.6, -5.6)
  }
  ctx.stroke()
  oval(ctx, -0.6, -9.2, 1.7, 1.35)
  fillStroke(ctx, look.body, look.outline, 1.2)
  oval(ctx, 2.5, -9.9, 3.3, 2.6, -0.25)
  fillStroke(ctx, look.body, look.outline)
  drawLegs(ctx, ANT_LEGS, look.outline, 1.6, false)
  // Elbowed feelers with little clubs.
  const sway = pose.air < 0 ? 1.5 : pose.tuck > 0 ? 2.5 : Math.sin(pose.time * 3 + pose.id) * 0.5
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(6.0, -16.4)
  ctx.lineTo(5.4, -20.6 + sway * 0.4)
  ctx.lineTo(8.6 - sway, -22.4 + sway)
  ctx.moveTo(8.0, -16.4)
  ctx.lineTo(8.6, -20.4 + sway * 0.4)
  ctx.lineTo(11.8 - sway, -21.2 + sway)
  ctx.stroke()
  ctx.fillStyle = look.outline
  ctx.beginPath()
  ctx.arc(8.6 - sway, -22.4 + sway, 0.95, 0, TAU)
  ctx.moveTo(11.8 - sway + 0.95, -21.2 + sway)
  ctx.arc(11.8 - sway, -21.2 + sway, 0.95, 0, TAU)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(7.0, -12.6, 5.1, 0, TAU)
  fillStroke(ctx, shell(ctx, look, -18, -6), look.outline)
  // Mandibles.
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(11.4, -11.1)
  ctx.quadraticCurveTo(14.4, -10.6, 12.2, -8.2)
  ctx.moveTo(10, -8.7)
  ctx.quadraticCurveTo(11.5, -6.3, 13.3, -8)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.fillStyle = HIGHLIGHT
  oval(ctx, -7.8, -12.7, 2.4, 1.1, -0.35)
  ctx.fill()
  oval(ctx, 5.9, -15.3, 1.5, 0.8, -0.3)
  ctx.fill()
  drawEye(ctx, look, 8.2, -13.1, 2.55, 2.95, false)
}

// ── the beetle ───────────────────────────────────────────────────────────

const BEETLE_LEGS = [
  -5.2, -5.4, -9.4, 0, -1.5, -1.8, 0,
  -1.2, -5.2, -2.0, 0, 1.1, -1.6, Math.PI,
  2.6, -5.6, 6.6, 0, 1.5, -2.0, 0,
]

function drawBeetle(ctx: CanvasRenderingContext2D, look: PestLook): void {
  drawLegs(ctx, BEETLE_LEGS, look.dark, 1.5, true)
  if (pose.charge) {
    // Dust kicked up behind a charge.
    ctx.fillStyle = DUST
    const puff = (((pose.time * 6) % 1) + 1) % 1
    for (let i = 0; i < 3; i++) {
      const p = (puff + i / 3) % 1
      ctx.beginPath()
      ctx.arc(-11.5 - p * 6, -1.6 - p * 3.4, 1.2 + p * 1.8, 0, TAU)
      ctx.fill()
    }
  }
  // The underside, peeking below the wing cases.
  oval(ctx, -2.4, -6.3, 7.4, 2.3)
  fillStroke(ctx, look.dark, look.outline, 1.2)

  // The wing cases: an oval shell hinged at the front. Aiming, they lift at
  // the back and the pale wings show beneath: about to charge.
  ctx.save()
  if (pose.aim > 0) {
    ctx.translate(4.2, -15.4)
    ctx.rotate(-0.26 * pose.aim)
    ctx.translate(-4.2, 15.4)
    ctx.beginPath()
    ctx.moveTo(2.4, -14.6)
    ctx.quadraticCurveTo(-8, -19.4, -14.2, -14.2)
    ctx.quadraticCurveTo(-9, -12.4, -10.6, -7.4)
    ctx.quadraticCurveTo(-4, -9.4, 2.4, -14.6)
    ctx.closePath()
    fillStroke(ctx, look.wing, look.outline, 1)
  }
  oval(ctx, -2.6, -11.6, 9.4, 7.4, -0.05)
  fillStroke(ctx, shell(ctx, look, -19, -4), look.outline)
  ctx.lineCap = 'round'
  ctx.strokeStyle = look.dark
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(-11.7, -11)
  ctx.quadraticCurveTo(-5, -10, 3.6, -15.6)
  ctx.stroke()
  // The lower rim of the case, the sheen across its top and a violet glint.
  ctx.strokeStyle = look.dark
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(-2.6, -11.6, 7.2, 4.4, -0.05, Math.PI * 0.12, Math.PI * 0.88)
  ctx.stroke()
  ctx.strokeStyle = look.accent
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.ellipse(-2.6, -11.6, 7.2, 4.5, -0.05, Math.PI * 1.62, Math.PI * 1.86)
  ctx.stroke()
  ctx.strokeStyle = look.light
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.ellipse(-2.6, -11.6, 6.0, 3.6, -0.05, Math.PI * 1.12, Math.PI * 1.5)
  ctx.stroke()
  ctx.fillStyle = EYE_WHITE
  ctx.beginPath()
  ctx.arc(-6.2, -15.0, 0.85, 0, TAU)
  ctx.fill()
  ctx.lineCap = 'butt'
  ctx.restore()

  drawLegs(ctx, BEETLE_LEGS, look.outline, 1.6, false)
  // The head: a short clubbed feeler, then the horn, its own silhouette and its aim.
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 1.1
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(11.2, -8.6)
  ctx.lineTo(13.2, -8.4)
  ctx.lineTo(13.8, -6.6)
  ctx.stroke()
  ctx.fillStyle = look.outline
  ctx.beginPath()
  ctx.arc(13.8, -6.4, 0.95, 0, TAU)
  ctx.fill()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.beginPath()
  ctx.arc(9.6, -9.8, 2.9, 0, TAU)
  fillStroke(ctx, look.dark, look.outline)
  ctx.beginPath()
  ctx.moveTo(8.4, -12.2)
  ctx.quadraticCurveTo(12, -14, 11.8, -19.6)
  ctx.lineTo(13.4, -17.2)
  ctx.lineTo(15.4, -19.1)
  ctx.quadraticCurveTo(15, -12.8, 12.2, -10.4)
  ctx.closePath()
  fillStroke(ctx, pose.charge ? look.light : look.dark, look.outline, 1.2)
  // The shield behind the head.
  oval(ctx, 5.6, -11.4, 3.7, 4.4, 0.12)
  fillStroke(ctx, shell(ctx, look, -16, -6), look.outline)
  ctx.strokeStyle = look.light
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.ellipse(5.6, -11.4, 2.4, 3.0, 0.12, Math.PI * 1.15, Math.PI * 1.5)
  ctx.stroke()
  ctx.lineCap = 'butt'
  drawEye(ctx, look, 10.1, -9.9, 1.94, 1.85, false)
  if (pose.aim > 0) drawGlint(ctx, 14.4, -17.2, tellSize())
}

// ── the hopper ───────────────────────────────────────────────────────────

const HOPPER_FRONT_LEGS = [
  3.4, -6.6, 5.0, 0, 1.1, -1.2, 0,
  0.8, -5.8, 0.2, 0, -0.7, -1.2, Math.PI,
]

/** The great hind leg: a thick thigh from the hip up to the knee, then a thin
 *  shin down to the foot. Where knee and foot sit is the hopper's whole pose. */
const hopperLeg = { kx: 0, ky: 0, fx: 0, fy: 0 }

function placeHopperLeg(kx: number, ky: number, fx: number, fy: number): void {
  hopperLeg.kx = kx
  hopperLeg.ky = ky
  hopperLeg.fx = fx
  hopperLeg.fy = fy
}

function poseHopperLeg(): void {
  if (pose.tuck > 0) placeHopperLeg(-7.2, -14.2, -8.6, -6.4)
  else if (pose.air < 0) placeHopperLeg(-8.4, -10.6, -14.6, -4.6)
  else if (pose.air > 0) placeHopperLeg(-8.2, -14.6, -6.0, -2.2)
  else placeHopperLeg(-9.4 - pose.crouch * 0.6, -16.4 + pose.crouch * 1.2, -7.6 - pose.crouch * 0.8, -0.2)
}

function drawHopperLeg(ctx: CanvasRenderingContext2D, look: PestLook, fill: string, hipX: number, hipY: number): void {
  poseHopperLeg()
  const { kx, ky, fx, fy } = hopperLeg
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 1.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(kx, ky)
  ctx.lineTo(fx, fy)
  ctx.lineTo(fx + 1.8, fy + 0.1)
  ctx.stroke()
  // The thigh: a drumstick, thick at the hip.
  const angle = Math.atan2(ky - hipY, kx - hipX)
  const length = Math.hypot(kx - hipX, ky - hipY)
  ctx.save()
  ctx.translate(hipX, hipY)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(0, -2.4)
  ctx.bezierCurveTo(length * 0.45, -2.8, length * 0.85, -1.2, length, -0.8)
  ctx.arc(length, 0, 0.8, -Math.PI / 2, Math.PI / 2)
  ctx.bezierCurveTo(length * 0.85, 1.2, length * 0.45, 2.8, 0, 2.4)
  ctx.arc(0, 0, 2.4, Math.PI / 2, Math.PI * 1.5)
  ctx.closePath()
  fillStroke(ctx, fill, look.outline, 1.3)
  ctx.strokeStyle = look.light
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(1.6, 0.2)
  ctx.lineTo(length * 0.7, 0.1)
  ctx.stroke()
  ctx.restore()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
}

function drawHopper(ctx: CanvasRenderingContext2D, look: PestLook): void {
  const shiver = pose.crouch > 0.85 ? Math.sin(pose.time * 70) * 0.35 : 0
  ctx.translate(shiver, 0)
  ctx.scale(1 + pose.crouch * 0.07, 1 - pose.crouch * 0.22)
  if (pose.air < 0) {
    ctx.translate(0, -9)
    ctx.rotate(-0.3)
    ctx.translate(0, 9)
  } else if (pose.air > 0) {
    ctx.translate(0, -9)
    ctx.rotate(0.12)
    ctx.translate(0, 9)
  }
  drawHopperLeg(ctx, look, look.dark, -1.2, -9.6)
  drawLegs(ctx, HOPPER_FRONT_LEGS, look.dark, 1.3, true)
  // A long low body, a pale belly, faint segment lines.
  oval(ctx, -1.6, -9, 8.7, 4.3, -0.08)
  ctx.fillStyle = look.body
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = look.light
  oval(ctx, -1.6, -5.4, 9, 2.4)
  ctx.fill()
  ctx.strokeStyle = look.dark
  ctx.lineWidth = 0.8
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    const x = -4.2 - i * 2.6
    ctx.moveTo(x, -13.4)
    ctx.quadraticCurveTo(x - 1.2, -9, x, -4.8)
  }
  ctx.stroke()
  ctx.restore()
  oval(ctx, -1.6, -9, 8.7, 4.3, -0.08)
  ctx.lineWidth = OUTLINE
  ctx.strokeStyle = look.outline
  ctx.stroke()
  drawLegs(ctx, HOPPER_FRONT_LEGS, look.outline, 1.4, false)
  // A tall head and long swept-back feelers.
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 1
  ctx.lineCap = 'round'
  const sway = Math.sin(pose.time * 2.4 + pose.id) * 0.8 + (pose.air < 0 ? 1.5 : 0)
  ctx.beginPath()
  ctx.moveTo(6.0, -15.0)
  ctx.quadraticCurveTo(2.4, -20.6 - sway * 0.3, -5.6, -21.4 + sway)
  ctx.moveTo(7.4, -15.2)
  ctx.quadraticCurveTo(4.6, -22.4 - sway * 0.3, -2.4, -23.4 + sway)
  ctx.stroke()
  ctx.lineCap = 'butt'
  oval(ctx, 6.6, -11.4, 4.6, 5.6, 0.25)
  fillStroke(ctx, shell(ctx, look, -17, -5), look.outline)
  ctx.fillStyle = HIGHLIGHT
  oval(ctx, -3.4, -11.8, 3.2, 1.1, -0.12)
  ctx.fill()
  ctx.fillStyle = look.outline
  ctx.beginPath()
  ctx.arc(10.0, -8.2, 0.7, 0, TAU)
  ctx.fill()
  drawEye(ctx, look, 7.2, -13.5, 2.85, 3.45, false)
  drawHopperLeg(ctx, look, look.body, -1.8, -9.2)
}

// ── the hornet ───────────────────────────────────────────────────────────

const HORNET_LEGS = [
  0.2, -8.8, -4.6, 0, -0.8, -2.6, 0,
  1.8, -8.6, 1.0, 0, 1.2, -2.0, Math.PI,
  3.4, -9.0, 7.4, 0, 0.6, -3.0, 0,
]

function drawStingerTail(ctx: CanvasRenderingContext2D, look: PestLook, x: number, y: number, length: number): void {
  ctx.beginPath()
  ctx.moveTo(x + 0.4, y - 1.2)
  ctx.lineTo(x - length, y + 0.15)
  ctx.lineTo(x + 0.4, y + 1.3)
  ctx.closePath()
  ctx.fillStyle = look.dark
  ctx.fill()
}

/** A banded abdomen in its own frame: pivot at (0, 0), pointing back (-x). */
function drawBandedAbdomen(
  ctx: CanvasRenderingContext2D, look: PestLook, cx: number, rx: number, ry: number, bands: readonly number[], bandWidth: number,
): void {
  oval(ctx, cx, 0.4, rx, ry)
  ctx.fillStyle = shell(ctx, look, -ry, ry * 1.35)
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = look.dark
  ctx.beginPath()
  for (const x of bands) {
    ctx.moveTo(x, -ry - 1)
    ctx.quadraticCurveTo(x - 1.2, 0.4, x, ry + 1.8)
    ctx.lineTo(x - bandWidth, ry + 1.8)
    ctx.quadraticCurveTo(x - bandWidth - 1.2, 0.4, x - bandWidth, -ry - 1)
    ctx.closePath()
  }
  ctx.fill()
  ctx.restore()
  oval(ctx, cx, 0.4, rx, ry)
  ctx.lineWidth = OUTLINE
  ctx.strokeStyle = look.outline
  ctx.stroke()
  ctx.fillStyle = HIGHLIGHT
  oval(ctx, cx + rx * 0.15, -ry * 0.5, rx * 0.4, ry * 0.2, 0)
  ctx.fill()
}

const HORNET_BANDS = [-3.4, -7.6]
const WASP_BANDS = [-2.4, -5.2, -8.0]

function drawHornet(ctx: CanvasRenderingContext2D, look: PestLook): void {
  const flick = wingFlick() * 0.4
  drawFlatWing(ctx, look, -0.2, -16.4, 2.62 + flick, 11, 3.6)
  drawLegs(ctx, HORNET_LEGS, look.dark, 1.4, true)
  // The abdomen hangs back; aiming, it curls under to point the sting forward.
  const curl = -0.28 - 1.75 * pose.aim
  ctx.save()
  ctx.translate(-1.0, -10.6)
  ctx.rotate(curl)
  drawStingerTail(ctx, look, -12.4, 0.6, 3.4)
  drawBandedAbdomen(ctx, look, -6.4, 6.6, 5.2, HORNET_BANDS, 1.9)
  ctx.restore()
  oval(ctx, 1.6, -12, 4.4, 4.3)
  fillStroke(ctx, look.dark, look.outline)
  ctx.fillStyle = look.body
  oval(ctx, 2.6, -14.4, 2.2, 1.1, -0.3)
  ctx.fill()
  drawLegs(ctx, HORNET_LEGS, look.outline, 1.6, false)
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(5.8, -16.8)
  ctx.lineTo(5.4, -20.8)
  ctx.lineTo(8.2, -22.6)
  ctx.moveTo(7.6, -17.2)
  ctx.lineTo(8.6, -21.0)
  ctx.lineTo(11.4, -21.8)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(7.6, -13.4, 4.7, 0, TAU)
  fillStroke(ctx, shell(ctx, look, -18, -6), look.outline)
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(11.0, -11.6)
  ctx.quadraticCurveTo(12.8, -10.8, 11.8, -9.2)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  pose.brow = true
  drawEye(ctx, look, 8.6, -14.0, 2.35, 2.95, true)
  drawFlatWing(ctx, look, 0.6, -16.0, 2.42 + flick, 12, 3.8)
  if (pose.aim > 0) {
    // Where the curled sting points: the tell.
    const angle = curl
    const tipX = -1.0 + Math.cos(angle) * -15.4 - Math.sin(angle) * 0.75
    const tipY = -10.6 + Math.sin(angle) * -15.4 + Math.cos(angle) * 0.75
    drawGlint(ctx, tipX, tipY, tellSize())
  }
}

// ── the wasp ─────────────────────────────────────────────────────────────

const WASP_LEGS = [
  0.8, -10.8, -2.6, -4.8, -1.0, -0.4, 0,
  2.2, -10.4, 1.4, -4.4, 0.8, -0.2, 1.4,
  3.4, -10.8, 5.4, -5.0, 1.2, -0.6, 2.6,
]

function drawWasp(ctx: CanvasRenderingContext2D, look: PestLook): void {
  const flick = wingFlick()
  drawFlatWing(ctx, look, 0.4, -15.6, 2.55 + flick * 0.8, 10.5, 3)
  // Legs dangle in flight and trail a little.
  const swing = Math.sin(pose.time * 5 + pose.id) * 0.25
  ctx.save()
  ctx.translate(0, -10.8)
  ctx.rotate(swing)
  ctx.translate(0, 10.8)
  drawLegs(ctx, WASP_LEGS, look.dark, 1.2, true)
  ctx.restore()
  ctx.save()
  ctx.translate(-0.6, -12.4)
  ctx.rotate(-0.2)
  drawStingerTail(ctx, look, -11.6, 0.4, 3)
  drawBandedAbdomen(ctx, look, -5.8, 6.0, 3.3, WASP_BANDS, 1.25)
  ctx.restore()
  oval(ctx, -0.4, -12.4, 1.1, 0.8)
  fillStroke(ctx, look.dark, look.outline, 1)
  oval(ctx, 2.2, -13.1, 3.0, 2.8)
  fillStroke(ctx, look.dark, look.outline)
  ctx.fillStyle = look.body
  ctx.beginPath()
  ctx.arc(2.6, -14.4, 0.95, 0, TAU)
  ctx.fill()
  ctx.save()
  ctx.translate(0, -10.8)
  ctx.rotate(-swing)
  ctx.translate(0, 10.8)
  drawLegs(ctx, WASP_LEGS, look.outline, 1.3, false)
  ctx.restore()
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 1.1
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(6.6, -17.0)
  ctx.lineTo(7.8, -20.6)
  ctx.lineTo(10.4, -21.2)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.beginPath()
  ctx.ellipse(6.5, -14.3, 3.8, 3.3, -0.52, 0, TAU)
  fillStroke(ctx, look.body, look.outline)
  ctx.fillStyle = look.dark
  ctx.beginPath()
  ctx.arc(9.3, -12.6, 0.7, 0, TAU)
  ctx.fill()
  drawEye(ctx, look, 7.2, -14.8, 1.95, 2.45, true)
  drawFlatWing(ctx, look, 0, -15.4, 2.35 + flick, 11.5, 3.2)
}

// ── the moth ─────────────────────────────────────────────────────────────

/** One forewing spreading right from its root at (0, 0): broad, rounded,
 *  an eye-spot in the middle and dusty flecks along its edge. */
function drawMothForewing(ctx: CanvasRenderingContext2D, look: PestLook): void {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(1.4, -4.4, 6, -9.8, 10.8, -9.6)
  ctx.bezierCurveTo(13.4, -9.4, 13.2, -4.6, 12, -1.4)
  ctx.bezierCurveTo(10.6, 2.4, 4.4, 3.6, 0, 1.6)
  ctx.closePath()
  fillStroke(ctx, shell(ctx, look, -10, 4, look.wing), look.outline, 1.3)
  ctx.beginPath()
  ctx.moveTo(1, 0)
  ctx.quadraticCurveTo(6, -1.2, 10, -8.8)
  ctx.moveTo(2, 0.8)
  ctx.quadraticCurveTo(7, 1.1, 11.7, -2)
  ctx.strokeStyle = look.light
  ctx.lineWidth = 0.8
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(6.8, -3.6, 2.75, 0, TAU)
  fillStroke(ctx, look.accent, look.outline, 0.9)
  ctx.fillStyle = look.dark
  ctx.beginPath()
  ctx.arc(7.1, -3.6, 1.62, 0, TAU)
  ctx.moveTo(11.9, -7.6)
  ctx.arc(11.2, -7.6, 0.7, 0, TAU)
  ctx.moveTo(12.6, -4.6)
  ctx.arc(11.9, -4.6, 0.7, 0, TAU)
  ctx.moveTo(11.8, -1.6)
  ctx.arc(11.1, -1.6, 0.7, 0, TAU)
  ctx.fill()
}

/** One hindwing below the forewing: a smaller soft lobe. */
function drawMothHindwing(ctx: CanvasRenderingContext2D, look: PestLook): void {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(3.4, -1.2, 8.8, -1.2, 9.4, 2.8)
  ctx.bezierCurveTo(9.8, 6.6, 6.4, 6.4, 6.6, 10.4)
  ctx.quadraticCurveTo(4.4, 6.6, 1.6, 5.6)
  ctx.bezierCurveTo(0.6, 4.2, 0, 2.2, 0, 0)
  ctx.closePath()
  fillStroke(ctx, look.dark, look.outline, 1.3)
  ctx.fillStyle = look.accent
  ctx.beginPath()
  ctx.arc(5.4, 2.8, 1.2, 0, TAU)
  ctx.fill()
}

/** The moth seen from the front, both wings spread: they sweep up and in
 *  (narrowing) and back out, a slow soft beat. It looks the way it flies. */
function drawMoth(ctx: CanvasRenderingContext2D, look: PestLook): void {
  const beat = pose.time * 5.4 + pose.id * 0.9
  const open = pose.tuck > 0 ? 0.08 : pose.eyes === 'cross' ? 0.7 : 0.5 + 0.5 * Math.cos(beat)
  const span = 0.3 + 0.7 * open
  const lift = (1 - open) * 2.6
  for (let side = -1; side <= 1; side += 2) {
    ctx.save()
    ctx.translate(side * 1.4, -10.4 - lift * 0.4)
    ctx.scale(side * span, 1)
    drawMothHindwing(ctx, look)
    ctx.restore()
  }
  for (let side = -1; side <= 1; side += 2) {
    ctx.save()
    ctx.translate(side * 1.4, -13.2 - lift)
    ctx.scale(side * span, 1)
    drawMothForewing(ctx, look)
    ctx.restore()
  }
  // A plump, fuzzy, banded body down the middle.
  oval(ctx, 0, -10.6, 2.9, 6.2)
  fillStroke(ctx, look.body, look.outline)
  ctx.strokeStyle = look.light
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(-2.2, -8.6)
  ctx.quadraticCurveTo(0, -7.6, 2.2, -8.6)
  ctx.moveTo(-1.9, -6.2)
  ctx.quadraticCurveTo(0, -5.3, 1.9, -6.2)
  ctx.stroke()
  // The fluffy collar.
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (i / 5) * Math.PI
    const x = Math.cos(a) * 2.9
    const y = -14.4 + Math.sin(a) * 1.4
    ctx.moveTo(x + 1.5, y)
    ctx.arc(x, y, 1.5, 0, TAU)
  }
  ctx.fillStyle = look.light
  ctx.lineWidth = 1.1
  ctx.strokeStyle = look.outline
  ctx.stroke()
  ctx.fill()
  oval(ctx, 0, -14.2, 3.2, 1.6)
  ctx.fill()
  // Feathered feelers curling outward.
  ctx.beginPath()
  ctx.moveTo(1.2, -20.4)
  ctx.quadraticCurveTo(3.4, -24.6, 7.2, -24.4)
  ctx.quadraticCurveTo(4.6, -23.2, 2.2, -19.6)
  ctx.closePath()
  ctx.moveTo(-0.6, -20.4)
  ctx.quadraticCurveTo(-2.8, -24.6, -6.4, -24.6)
  ctx.quadraticCurveTo(-3.8, -23.2, -1.6, -19.6)
  ctx.closePath()
  fillStroke(ctx, look.dark, look.outline, 1)
  ctx.beginPath()
  ctx.arc(0.5, -17.8, 3.1, 0, TAU)
  fillStroke(ctx, look.body, look.outline)
  drawEye(ctx, look, 2.2, -18.1, 1.35, 1.6, true)
  drawEye(ctx, look, -1.3, -18.1, 1.15, 1.5, true)
}

// ── the spider ───────────────────────────────────────────────────────────

/** One side's legs, [hipX, hipY, kneeX, kneeY, footX, footY]; the other side mirrors. */
const SPIDER_LEGS = [
  4.4, -15.4, 10.0, -20.6, 12.6, -14.6,
  5.4, -13.4, 11.6, -16.8, 13.4, -10.4,
  5.4, -11.2, 11.4, -12.4, 12.8, -6.4,
  4.4, -9.0, 9.6, -7.8, 10.4, -2.4,
]

function spiderLegsPath(ctx: CanvasRenderingContext2D, side: number): void {
  const t = pose.time
  for (let i = 0; i < SPIDER_LEGS.length; i += 6) {
    const leg = i / 6
    const hx = SPIDER_LEGS[i] * side
    const hy = SPIDER_LEGS[i + 1]
    let kx = SPIDER_LEGS[i + 2]
    let ky = SPIDER_LEGS[i + 3]
    let fx = SPIDER_LEGS[i + 4]
    let fy = SPIDER_LEGS[i + 5]
    const mode = pose.tuck > 0 ? 'tuck' : pose.spider
    if (mode === 'tuck') {
      kx = 8.4 - leg * 0.4
      ky = -16 + leg * 3
      fx = 6.2
      fy = -12.6 + leg * 2.6
    } else if (mode === 'drop') {
      // Legs flung up as it falls.
      ky -= 2.6
      fy -= 4.2 - leg * 0.4
      fx -= 0.8
    } else if (mode === 'climb') {
      if (leg === 0) {
        const reach = Math.sin(t * 9 + (side > 0 ? 0 : Math.PI))
        kx = 6.4
        ky = -22.4
        fx = 2.2
        fy = -26 + reach * 1.6
      } else {
        ky -= 1
      }
    } else if (mode === 'crawl') {
      const s = Math.sin(pose.step + leg * 1.6 + (side > 0 ? 0 : Math.PI))
      fx += s * 1.4
      fy -= Math.max(0, s) * 1.6
      ky -= Math.max(0, s) * 1
    } else {
      ky += Math.sin(t * 3 + leg + side) * 0.6
      fy += Math.sin(t * 3 + leg + side + 0.6) * 0.5
    }
    ctx.moveTo(hx, hy)
    ctx.lineTo(kx * side, ky)
    ctx.lineTo(fx * side, fy)
  }
}

function drawSpider(ctx: CanvasRenderingContext2D, look: PestLook): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  spiderLegsPath(ctx, 1)
  spiderLegsPath(ctx, -1)
  ctx.strokeStyle = SPIDER_RIM
  ctx.lineWidth = 3.2
  ctx.stroke()
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 1.8
  ctx.stroke()
  ctx.strokeStyle = look.dark
  ctx.lineWidth = 0.7
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'

  // The round abdomen behind, with a pale marking, and the head in front.
  ctx.beginPath()
  ctx.arc(0, -14.2, 6.9, 0, TAU)
  ctx.lineWidth = 3.4
  ctx.strokeStyle = SPIDER_RIM
  ctx.stroke()
  fillStroke(ctx, shell(ctx, look, -21, -8), look.outline)
  ctx.fillStyle = look.light
  ctx.beginPath()
  ctx.fillStyle = look.accent
  ctx.moveTo(-4, -18.8)
  ctx.lineTo(0, -17.2)
  ctx.lineTo(4, -18.8)
  ctx.lineTo(0, -13.9)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = HIGHLIGHT
  oval(ctx, -3.2, -17.8, 2.3, 1.1, -0.5)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(0, -8.6, 5.8, 5.1, 0, 0, TAU)
  ctx.lineWidth = 3.4
  ctx.strokeStyle = SPIDER_RIM
  ctx.stroke()
  fillStroke(ctx, look.body, look.outline)
  // Fangs.
  ctx.fillStyle = look.accent
  ctx.beginPath()
  ctx.moveTo(-2.0, -4.4)
  ctx.quadraticCurveTo(-1.4, -2.2, -0.6, -4.0)
  ctx.moveTo(2.0, -4.4)
  ctx.quadraticCurveTo(1.4, -2.2, 0.6, -4.0)
  ctx.fill()
  // Two little eyes above two big ones.
  ctx.fillStyle = look.accent
  ctx.beginPath()
  ctx.arc(-1.5, -11.6, 0.7, 0, TAU)
  ctx.moveTo(2.2, -11.6)
  ctx.arc(1.5, -11.6, 0.7, 0, TAU)
  ctx.fill()
  drawEye(ctx, look, -2.3, -8.2, 2.16, 2.45, false)
  drawEye(ctx, look, 2.3, -8.2, 2.16, 2.45, false)
}

// ── the giant hornet ─────────────────────────────────────────────────────

/** Its legs hang below it in flight, knees bent. */
const GIANT_HORNET_LEGS = [
  -0.6, -9.6, -4.8, -3.4, -1.4, 0.6, 0,
  1.2, -9.2, 0.4, -2.6, 1.4, 0.4, 1.4,
  3.0, -9.6, 5.8, -3.8, 0.8, 1.0, 2.6,
]
const GIANT_HORNET_BANDS = [-2.4, -5.4, -8.4]
const GIANT_HORNET_VEIN = 'rgba(96, 46, 8, 0.55)'

/** A broad wing from (x, y), `length` long, rotated by `angle` (0 points
 *  back, larger lifts it): a rounded blade with a vein along its front edge
 *  and two across. */
function drawGiantWing(ctx: CanvasRenderingContext2D, look: PestLook, x: number, y: number, angle: number, length: number, width: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(-length * 0.3, -width * 0.9, -length * 0.85, -width * 0.75, -length, -width * 0.1)
  ctx.bezierCurveTo(-length * 0.92, width * 0.5, -length * 0.4, width * 0.6, 0, 0)
  ctx.closePath()
  fillStroke(ctx, look.wing, look.outline, 1)
  ctx.beginPath()
  ctx.moveTo(-1, -0.6)
  ctx.quadraticCurveTo(-length * 0.45, -width * 0.62, -length * 0.8, -width * 0.42)
  ctx.moveTo(-length * 0.35, -width * 0.5)
  ctx.lineTo(-length * 0.5, width * 0.28)
  ctx.moveTo(-length * 0.62, -width * 0.5)
  ctx.lineTo(-length * 0.74, width * 0.2)
  ctx.strokeStyle = GIANT_HORNET_VEIN
  ctx.lineWidth = 0.6
  ctx.stroke()
  ctx.restore()
}

function drawGiantHornet(ctx: CanvasRenderingContext2D, look: PestLook): void {
  // The wings beat slow and wide; curled in a bubble or dizzy, they fold flat.
  const folded = pose.tuck > 0 || pose.eyes === 'dizzy'
  const beat = folded ? 0.15 : 0.7 + 0.42 * Math.sin(pose.wing * 0.8)
  drawGiantWing(ctx, look, -0.4, -16.8, beat + 0.12, 12.5, 5.2)
  // Legs dangle and trail a little as it flies.
  const swing = Math.sin(pose.time * 4 + pose.id) * 0.2
  ctx.save()
  ctx.translate(0, -9.6)
  ctx.rotate(swing)
  ctx.translate(0, 9.6)
  drawLegs(ctx, GIANT_HORNET_LEGS, look.dark, 1.4, true)
  ctx.restore()
  // The abdomen hangs back and a little down, banded and stinging.
  ctx.save()
  ctx.translate(-2.6, -12.4)
  ctx.rotate(-0.32)
  drawStingerTail(ctx, look, -11.0, 0.6, 2.4)
  drawBandedAbdomen(ctx, look, -5.2, 6.0, 5.0, GIANT_HORNET_BANDS, 1.6)
  ctx.restore()
  oval(ctx, -2.8, -12.3, 1.2, 0.9)
  fillStroke(ctx, look.dark, look.outline, 1)
  // The dark thorax with an amber mark at the shoulder.
  oval(ctx, 1.0, -12.8, 4.8, 4.6)
  fillStroke(ctx, look.dark, look.outline)
  ctx.fillStyle = look.body
  oval(ctx, 1.8, -15.6, 1.8, 0.9, -0.2)
  ctx.fill()
  ctx.save()
  ctx.translate(0, -9.6)
  ctx.rotate(-swing)
  ctx.translate(0, 9.6)
  drawLegs(ctx, GIANT_HORNET_LEGS, look.outline, 1.5, false)
  ctx.restore()
  // Feelers, elbowed.
  ctx.strokeStyle = look.outline
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(9.2, -17.6)
  ctx.lineTo(8.8, -21.0)
  ctx.lineTo(12.2, -22.6)
  ctx.moveTo(10.6, -17.0)
  ctx.lineTo(11.2, -20.4)
  ctx.lineTo(14.0, -21.0)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  // The big orange head, its jaws, and three small eyes on its crown.
  oval(ctx, 8.0, -13.2, 5.0, 5.2)
  fillStroke(ctx, shell(ctx, look, -18, -6, look.accent), look.outline)
  ctx.fillStyle = look.light
  oval(ctx, 6.6, -16.2, 1.8, 0.9, -0.3)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(8.6, -9.6)
  ctx.quadraticCurveTo(8.8, -5.6, 13.6, -6.4)
  ctx.lineTo(10.7, -9.8)
  ctx.closePath()
  ctx.moveTo(11.2, -10.8)
  ctx.quadraticCurveTo(14.2, -10.4, 13.8, -8.2)
  ctx.quadraticCurveTo(12.6, -9.4, 10.8, -9.0)
  ctx.closePath()
  fillStroke(ctx, look.dark, look.outline, 1)
  ctx.fillStyle = look.dark
  ctx.beginPath()
  ctx.arc(5.8, -17.4, 0.5, 0, TAU)
  ctx.moveTo(7.4, -18.0)
  ctx.arc(6.9, -18.0, 0.5, 0, TAU)
  ctx.moveTo(7.3, -17.0)
  ctx.arc(6.8, -17.0, 0.5, 0, TAU)
  ctx.fill()
  pose.brow = true
  drawEye(ctx, look, 9.2, -14.0, 2.0, 3.0, true)
  drawGiantWing(ctx, look, 0.6, -16.4, beat, 13.5, 5.6)
}

// ── poses and phases ─────────────────────────────────────────────────────

function drawKind(ctx: CanvasRenderingContext2D, kind: EnemyKind, look: PestLook): void {
  switch (kind) {
    case 'ant': drawAnt(ctx, look); break
    case 'beetle': drawBeetle(ctx, look); break
    case 'hopper': drawHopper(ctx, look); break
    case 'hornet': drawHornet(ctx, look); break
    case 'wasp': drawWasp(ctx, look); break
    case 'moth': drawMoth(ctx, look); break
    case 'spider': drawSpider(ctx, look); break
    case 'giant-hornet': drawGiantHornet(ctx, look); break
  }
}

/** Fill the pose from an active pest's action. */
function poseActive(enemy: EnemyState): void {
  const kind = enemy.kind
  // Legs keep pace with the ground: the cycle follows how far it has walked.
  const walked = enemy.body.x * 0.5
  switch (enemy.action) {
    case 'walk':
    case 'crawl':
      pose.step = walked
      pose.stride = Math.abs(enemy.vx) > 1 ? 1 : 0
      pose.spider = 'crawl'
      break
    case 'jump':
    case 'hop':
      pose.air = enemy.vy > 0 ? 1 : -1
      pose.lean = pose.air < 0 ? -0.14 : 0.1
      break
    case 'fall':
    case 'drop':
      pose.air = 1
      pose.lean = 0.08
      pose.eyes = 'wide'
      pose.spider = 'drop'
      break
    case 'aim': {
      const total = kind === 'hornet' ? HORNET_AIM_TIME : BEETLE_AIM_TIME
      pose.aim = clamp01(1 - enemy.actionTime / Math.max(0.01, total)) * 0.7 + 0.3
      pose.brow = true
      break
    }
    case 'charge':
      pose.step = pose.time * 30
      pose.stride = 1.3
      pose.lean = 0.1
      pose.charge = true
      pose.brow = true
      break
    case 'rest':
      pose.eyes = 'sleepy'
      pose.bob = -0.4
      break
    case 'wait':
      pose.crouch = clamp01(1 - enemy.actionTime / 0.5)
      break
    case 'hang':
      pose.spider = 'hang'
      break
    case 'climb':
      pose.spider = 'climb'
      break
    case 'fly':
      break
  }
  if (!enemy.grounded && (kind === 'ant' || kind === 'beetle' || kind === 'hornet' || kind === 'hopper') && pose.air === 0
    && enemy.action !== 'aim') {
    pose.air = enemy.vy < 0 ? -1 : 1
  }
  if (isFlier(kind)) {
    pose.bob = Math.sin(pose.time * 6.5 + enemy.id) * 0.9
    // Rotation happens before mirroring, so diving left needs the opposite tilt.
    const tilt = kind === 'wasp' ? Math.sign(enemy.vy) * 0.46
      : kind === 'giant-hornet' ? Math.atan2(enemy.vy, Math.abs(enemy.vx)) * 0.46
      : Math.sin(enemy.wave) * 0.14
    pose.lean = enemy.facing * tilt
    if (kind === 'wasp') pose.bob *= 0.15
    if (kind === 'moth') pose.bob *= 0.4
  }
  if (kind === 'ant' && enemy.action === 'walk') pose.bob = Math.abs(Math.sin(walked)) * 0.95
  if (kind === 'spider' && enemy.action === 'hang') pose.lean = Math.sin(pose.time * 7) * 0.12
  if (kind === 'beetle' && pose.charge) pose.lean = enemy.facing * 0.26
  if (enemy.angry) pose.brow = true
}

function drawSilk(ctx: CanvasRenderingContext2D, fromX: number, fromY: number, toX: number, toY: number): void {
  if (toY <= fromY + 0.5) return
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(fromX, fromY)
  ctx.lineTo(toX, toY)
  ctx.strokeStyle = SILK_SHADE
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.strokeStyle = SILK
  ctx.lineWidth = 0.7
  ctx.stroke()
  ctx.lineCap = 'butt'
}

/** Pollen circling over a stunned pest's head. */
function drawPollenRing(ctx: CanvasRenderingContext2D, top: number, time: number): void {
  ctx.lineWidth = 0.8
  ctx.strokeStyle = POLLEN_LINE
  ctx.fillStyle = POLLEN
  for (let i = 0; i < 4; i++) {
    const a = time * 4.4 + (i * TAU) / 4
    const x = Math.cos(a) * 7.5
    const y = top + Math.sin(a) * 2.2
    const r = 1.25 + Math.sin(a) * 0.35
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.fill()
    ctx.stroke()
  }
}

const SWEAT = '#8fd4ff'
const SWEAT_LINE = '#1d4f7a'

/** A bead of sweat sliding down beside the head: winded after a charge. */
function drawSweat(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, id: number): void {
  const p = (((time * 1.6 + id * 0.37) % 1) + 1) % 1
  ctx.save()
  ctx.translate(x, y + p * 3)
  if (p > 0.75) ctx.globalAlpha *= (1 - p) / 0.25
  ctx.beginPath()
  ctx.moveTo(0, -2.4)
  ctx.bezierCurveTo(0.6, -1.2, 1.4, -0.2, 1.4, 0.7)
  ctx.arc(0, 0.7, 1.4, 0, Math.PI)
  ctx.bezierCurveTo(-1.4, -0.2, -0.6, -1.2, 0, -2.4)
  ctx.closePath()
  ctx.fillStyle = SWEAT
  ctx.fill()
  ctx.lineWidth = 0.7
  ctx.strokeStyle = SWEAT_LINE
  ctx.stroke()
  ctx.restore()
}

/** Puffs of temper rising off an angry pest's head. */
function drawSteam(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, id: number): void {
  ctx.fillStyle = STEAM
  ctx.strokeStyle = STEAM_LINE
  ctx.lineWidth = 0.6
  for (let i = 0; i < 2; i++) {
    const p = (((time * 1.7 + id * 0.37 + i * 0.5) % 1) + 1) % 1
    const r = 0.7 + p * 1.5
    ctx.save()
    ctx.globalAlpha *= 1 - p * 0.8
    ctx.beginPath()
    ctx.arc(x + (i === 0 ? 1.5 : -1) + p * 2.4 * (i === 0 ? 1 : -1), y - p * 5, r, 0, TAU)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
}

/** Where the top of each kind's head is, for the steam (right-facing frame). */
const HEAD_TOP: Readonly<Record<EnemyKind, readonly [number, number]>> = {
  ant: [7.4, -17.6],
  beetle: [6.6, -16.4],
  hopper: [6.6, -16.4],
  hornet: [7.6, -18.0],
  wasp: [6.5, -17.8],
  moth: [3.6, -21.4],
  spider: [3.6, -21.6],
  'giant-hornet': [8.4, -18.6],
}

/** The middle of each kind's drawing (how far above its feet), so a curled
 *  pest sits in the middle of its bubble. */
const TRAP_CENTRE: Readonly<Record<EnemyKind, number>> = {
  ant: 11.5,
  beetle: 11,
  hopper: 11.5,
  hornet: 12,
  wasp: 13,
  moth: 14.5,
  spider: 12.5,
  'giant-hornet': 13,
}

/** A pest at enemy.body in its phase and action. A trapped pest is drawn
 *  curled small at its centre; the renderer draws its bubble over it. */
/** The stir's rim: a STIR_VIOLET ring 1.5 units outside an 'active' or
 *  'stunned' pest's body, pulsing at 1 + stir times a second. The renderer
 *  draws it under each such pest while the round is stirred. */
export function drawStirGlow(ctx: CanvasRenderingContext2D, enemy: EnemyState, stir: number, time: number): void {
  if (!(stir > 0) || (enemy.phase !== 'active' && enemy.phase !== 'stunned')) return
  const body = enemy.body
  const pulse = 0.5 + 0.5 * Math.sin(time * Math.PI * 2 * (1 + stir))
  ctx.save()
  ctx.globalAlpha = 0.45 + 0.4 * pulse
  ctx.strokeStyle = STIR_VIOLET
  ctx.lineWidth = 1.5 + pulse
  ctx.beginPath()
  ctx.ellipse(body.x + body.w / 2, body.y + body.h / 2, body.w / 2 + 1.5, body.h / 2 + 1.5, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

/** A pest. `escape` is a trapped pest's nap, its bubble's escapeAt (a
 *  stirred nap is shorter than escapeTimeOf); its struggle quickens at the
 *  same share of it. */
export function drawEnemy(ctx: CanvasRenderingContext2D, enemy: EnemyState, time: number, escape = escapeTimeOf(enemy.kind)): void {
  const kind = enemy.kind
  if (!BASE_LOOKS[kind]) return
  const body = enemy.body
  const ky = body.h > 0 ? body.h / 24 : 1
  // The giant hornet is drawn to its box's height, never stretched to its width.
  const kx = kind === 'giant-hornet' ? ky : body.w > 0 ? body.w / 24 : 1
  const centreX = body.x + body.w / 2
  const bottom = body.y + body.h
  const facing = enemy.facing < 0 ? -1 : 1
  const phase = enemy.phase
  const look = enemy.angry && phase !== 'defeated' ? ANGRY_LOOKS[kind] : BASE_LOOKS[kind]
  resetPose(time, enemy.id)

  ctx.save()
  if (kind === 'spider' && (phase === 'active' || phase === 'stunned' || phase === 'entering')) {
    drawSilk(ctx, enemy.anchor.x, enemy.anchor.y, centreX, body.y + 3 * ky)
  }
  ctx.translate(centreX, bottom)
  ctx.scale(kx, ky)
  if (phase === 'trapped' && enemy.timedCatch) {
    for (const ray of CHAIN_RAYS[kind]) {
      ctx.save()
      ctx.translate(0, -12)
      ctx.rotate(ray * RAY_ANGLE)
      ctx.beginPath()
      ctx.moveTo(21, 0)
      ctx.lineTo(15, -3.5)
      ctx.lineTo(16, 0)
      ctx.lineTo(15, 3.5)
      ctx.closePath()
      fillStroke(ctx, '#ffdf45', '#502708', 1.1)
      ctx.restore()
    }
  }

  if (phase === 'trapped') {
    // Curled up small in the middle of its bubble, struggling harder as it
    // nears breaking free.
    const t = enemy.phaseTime
    // The warnings come at the same share of its own nap as a plain pest's,
    // never closer to the end than a plain pest's (a hushed nap warns as late).
    const urgency = t >= escapeWarningAt(ESCAPE_ALARM, escape) ? 1 : t >= escapeWarningAt(ESCAPE_WARN, escape) ? 0.5 : 0
    pose.tuck = 1
    pose.eyes = urgency > 0 ? 'open' : 'shut'
    pose.brow = urgency > 0 || enemy.angry
    pose.step = time * (8 + urgency * 14)
    pose.stride = urgency * 0.6
    pose.spider = 'hang'
    const wiggle = Math.sin(time * (5 + urgency * 11) + enemy.id) * (0.1 + urgency * 0.22)
    ctx.translate(0, -12)
    ctx.rotate(wiggle)
    ctx.scale(0.62, 0.62)
    ctx.translate(0, TRAP_CENTRE[kind])
  } else if (phase === 'defeated') {
    // Thrown up spinning, upside down, seeing stars.
    pose.eyes = 'cross'
    pose.air = 1
    pose.spider = 'drop'
    ctx.translate(0, -12)
    ctx.rotate(enemy.phaseTime * 13 * facing)
    ctx.scale(1, -1)
    ctx.translate(0, 12)
  } else if (phase === 'stunned') {
    pose.eyes = 'dizzy'
    pose.spider = 'hang'
    if (!enemy.grounded && !isFlier(kind) && kind !== 'spider') pose.air = 1
  } else if (phase === 'entering') {
    pose.air = 1
    pose.eyes = 'wide'
    pose.spider = 'drop'
    if (isFlier(kind)) pose.bob = Math.sin(time * 6.5 + enemy.id) * 0.9
  } else {
    poseActive(enemy)
    if (enemy.action === 'aim') {
      // The shudder before a strike.
      ctx.translate(Math.sin(time * 75 + enemy.id) * 0.8, Math.cos(time * 61) * 0.3)
    }
  }

  ctx.save()
  ctx.translate(0, -pose.bob)
  if (pose.lean !== 0) {
    ctx.translate(0, -10)
    ctx.rotate(pose.lean)
    ctx.translate(0, 10)
  }
  ctx.scale(facing, 1)
  drawKind(ctx, kind, look)
  const head = HEAD_TOP[kind]
  if (enemy.angry && phase !== 'defeated' && phase !== 'trapped') drawSteam(ctx, head[0], head[1], time, enemy.id)
  if (phase === 'active' && enemy.action === 'rest') drawSweat(ctx, head[0] - 3.6, head[1] + 1.0, time, enemy.id)
  ctx.restore()

  if (hasOpening(enemy)) star(ctx, -29 + Math.sin(time * 9) * 0.7)
  if (phase === 'stunned') drawPollenRing(ctx, -23.5, time)
  if (phase === 'entering' && enemy.phaseTime < ENTER_TIME) {
    // Speed lines above a pest dropping in.
    const fade = 1 - clamp01(enemy.phaseTime / ENTER_TIME)
    ctx.strokeStyle = SPEED
    ctx.lineWidth = 1.1
    ctx.lineCap = 'round'
    ctx.globalAlpha *= fade
    ctx.beginPath()
    ctx.moveTo(-6, -25)
    ctx.lineTo(-6, -31)
    ctx.moveTo(0, -27)
    ctx.lineTo(0, -35)
    ctx.moveTo(6, -25)
    ctx.lineTo(6, -31)
    ctx.stroke()
    ctx.lineCap = 'butt'
  }
  ctx.restore()
}

/** A pest standing, `size` across, centred at (x, y): the title screen and the ending's parade. */
export function drawEnemyPortrait(ctx: CanvasRenderingContext2D, kind: EnemyKind, x: number, y: number, size: number, time: number): void {
  if (!BASE_LOOKS[kind] || !(size > 0)) return
  const scale = size / 24
  resetPose(time, 0)
  if (kind === 'spider') pose.spider = 'hang'
  else if (isFlier(kind)) pose.bob = Math.sin(time * 6.5) * 0.9
  else {
    // Marching on the spot.
    pose.step = time * 9
    pose.stride = 0.7
  }
  ctx.save()
  ctx.translate(x, y + size / 2)
  ctx.scale(scale, scale)
  if (kind === 'spider') drawSilk(ctx, 0, -24, 0, -20)
  ctx.translate(0, -pose.bob)
  drawKind(ctx, kind, BASE_LOOKS[kind])
  ctx.restore()
}
