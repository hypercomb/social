// games/bubble/art/bubble-sprite.ts
//
// HONEY BUBBLES. A bubble is a film of honey you can see through: a golden
// tint that thickens toward the rim, a dark brown hairline so it reads on a
// pale sky, a cream inner rim so it reads on a dark one, and one curved
// highlight. Whatever it carries shows through it (the renderer draws a
// trapped pest first and the bubble over it), so the film stays light. A
// trapped pest's bubble darkens to orange, then to red and shakes, as the
// pest nears breaking free (at the same share of its own escape time, so a
// giant hornet, which breaks out sooner, warns sooner); every bubble flashes
// in its last seconds; a burst leaves a ring of honey drops.
//
// Everything is drawn around the bubble's own centre with the context moved
// there, so the film's gradient is made once per canvas and reused.

import { BUBBLE_FLASH, BUBBLE_RADIUS, ESCAPE_ALARM, ESCAPE_TIME, ESCAPE_WARN, LETTER_WORD, POP_TIME } from '../engine/constants.js'
import type { BubbleState } from '../engine/types.js'
import { escapeWarningAt } from '../engine/world.js'
import { drawSceneText, SCENE_INK, sceneFont } from './palette.js'
import type { SpecialKind } from '../rounds/round-format.js'

type Tone = 'honey' | 'orange' | 'red' | 'gold' | 'flash'

/** The film's colour for each tone: the tint that thickens toward the rim.
 *  The warnings go darker and redder than honey, so they never read as it. */
const TONE_RGB: Readonly<Record<Tone, string>> = {
  honey: '255, 186, 36',
  orange: '255, 112, 18',
  red: '235, 36, 36',
  // A boss-round shot: paler than honey, and it carries a star.
  gold: '255, 232, 128',
  // A bubble about to burst flashes pink: it shows on a pale sky and a dark
  // one, and is never mistaken for a trapped pest's red alarm.
  flash: '255, 128, 226',
}
/** How strongly each tone fills: honey is a thick film, and a warning one
 *  thicker still. */
const TONE_STRENGTH: Readonly<Record<Tone, number>> = { honey: 1.8, orange: 1.95, red: 2.05, gold: 1.2, flash: 1.7 }
const RIM_OUTER: Readonly<Record<Tone, string>> = {
  honey: 'rgba(112, 60, 0, 0.66)',
  orange: 'rgba(128, 44, 0, 0.8)',
  red: 'rgba(120, 12, 8, 0.8)',
  gold: 'rgba(110, 70, 0, 0.7)',
  flash: 'rgba(132, 16, 104, 0.85)',
}
/** The rim is drawn heavier while it flashes. */
const RIM_WIDTH: Readonly<Record<Tone, number>> = { honey: 1.3, orange: 1.4, red: 1.5, gold: 1.4, flash: 1.9 }
const RIM_INNER = 'rgba(255, 246, 214, 0.82)'
const SHEEN = 'rgba(255, 255, 255, 0.95)'
const GLINT_PALE = 'rgba(255, 244, 186, 0.6)'
const GLINT_DEEP = 'rgba(232, 120, 10, 0.5)'
const LETTER_OUTLINE = '#2a1a33'
/** One colour per letter of the word, so the letters tell apart at a glance. */
const LETTER_COLOURS = ['#ff6f5e', '#ffad33', '#7fd650', '#4fb6ff', '#c784ff']
const SPECIAL_OUTLINE: Readonly<Record<SpecialKind, string>> = { stinger: '#2a1608', honey: '#6e3b00', pollen: '#7a4c00' }
/** The stinger inside a stinger bubble: an amber barb banded in black, a dark point. */
const STINGER_AMBER = '#ffb21e'
const STINGER_BAND = '#24150b'
const STINGER_SHINE = 'rgba(255, 246, 214, 0.9)'
const DROPLET_FILL = 'rgba(255, 196, 64, 0.95)'
const DROPLET_LINE = 'rgba(112, 60, 0, 0.7)'

const filmCache = new WeakMap<CanvasRenderingContext2D, Map<Tone, CanvasGradient>>()

/** The film's radial gradient for a tone, in a unit circle around (0, 0):
 *  the caller scales the context to the bubble's radii before filling. */
function filmGradient(ctx: CanvasRenderingContext2D, tone: Tone): CanvasGradient {
  let byTone = filmCache.get(ctx)
  if (!byTone) { byTone = new Map(); filmCache.set(ctx, byTone) }
  let gradient = byTone.get(tone)
  if (!gradient) {
    const rgb = TONE_RGB[tone]
    const k = TONE_STRENGTH[tone]
    gradient = ctx.createRadialGradient(-0.28, -0.32, 0.05, 0, 0, 1)
    gradient.addColorStop(0, `rgba(255, 255, 255, ${0.12 * k})`)
    gradient.addColorStop(0.55, `rgba(${rgb}, ${0.08 * k})`)
    gradient.addColorStop(0.84, `rgba(${rgb}, ${0.2 * k})`)
    gradient.addColorStop(1, `rgba(${rgb}, ${Math.min(0.85, 0.46 * k)})`)
    byTone.set(tone, gradient)
  }
  return gradient
}

/** A soap film of radii rx, ry around (0, 0): tint, hairline, inner rim, highlight. */
function film(ctx: CanvasRenderingContext2D, rx: number, ry: number, tone: Tone, shimmer: number): void {
  ctx.save()
  ctx.scale(rx, ry)
  ctx.beginPath()
  ctx.arc(0, 0, 1, 0, Math.PI * 2)
  ctx.fillStyle = filmGradient(ctx, tone)
  ctx.fill()
  ctx.restore()

  ctx.lineWidth = RIM_WIDTH[tone]
  ctx.strokeStyle = RIM_OUTER[tone]
  ctx.beginPath()
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  ctx.stroke()

  ctx.lineWidth = 0.9
  ctx.strokeStyle = RIM_INNER
  ctx.beginPath()
  ctx.ellipse(0, 0, Math.max(0.5, rx - 1.15), Math.max(0.5, ry - 1.15), 0, 0, Math.PI * 2)
  ctx.stroke()

  // Light sliding through the lower rim, pale then deep: what makes it honey,
  // not glass.
  ctx.lineCap = 'round'
  ctx.lineWidth = 1.1
  ctx.strokeStyle = GLINT_PALE
  ctx.beginPath()
  ctx.ellipse(0, 0, rx * 0.8, ry * 0.8, 0, 0.15 + shimmer, 0.85 + shimmer)
  ctx.stroke()
  ctx.strokeStyle = GLINT_DEEP
  ctx.beginPath()
  ctx.ellipse(0, 0, rx * 0.8, ry * 0.8, 0, 0.95 + shimmer, 1.55 + shimmer)
  ctx.stroke()

  // The one highlight: a crescent at the upper left and a fleck beside it.
  ctx.strokeStyle = SHEEN
  ctx.lineWidth = Math.max(1, Math.min(rx, ry) * 0.13)
  ctx.beginPath()
  ctx.ellipse(0, 0, rx * 0.7, ry * 0.7, 0, Math.PI * 1.1, Math.PI * 1.4)
  ctx.stroke()
  ctx.fillStyle = SHEEN
  ctx.beginPath()
  ctx.arc(rx * -0.1, ry * -0.62, Math.max(0.6, Math.min(rx, ry) * 0.085), 0, Math.PI * 2)
  ctx.fill()
  ctx.lineCap = 'butt'
}

// ── cargo ────────────────────────────────────────────────────────────────

/** Strokes of the word's letters in a 8 x 10 box around (0, 0); an empty
 *  stroke means an oval (the O). Other letters fall back to type. */
const LETTER_STROKES: Readonly<Record<string, readonly (readonly number[])[]>> = {
  H: [[-3.3, -5, -3.3, 5], [3.3, -5, 3.3, 5], [-3.3, 0, 3.3, 0]],
  O: [[]],
  N: [[-3.3, 5, -3.3, -5, 3.3, 5, 3.3, -5]],
  E: [[3.1, -5, -3.1, -5, -3.1, 5, 3.1, 5], [-3.1, 0, 2.1, 0]],
  Y: [[-3.7, -5, 0, 0.3, 3.7, -5], [0, 0.3, 0, 5]],
}

function letterPath(ctx: CanvasRenderingContext2D, strokes: readonly (readonly number[])[]): void {
  ctx.beginPath()
  for (const stroke of strokes) {
    if (stroke.length === 0) {
      ctx.moveTo(3.9, 0)
      ctx.ellipse(0, 0, 3.9, 5.1, 0, 0, Math.PI * 2)
      continue
    }
    ctx.moveTo(stroke[0], stroke[1])
    for (let i = 2; i < stroke.length; i += 2) ctx.lineTo(stroke[i], stroke[i + 1])
  }
}

function drawLetter(ctx: CanvasRenderingContext2D, index: number): void {
  const letter = LETTER_WORD.charAt(index) || '?'
  const colour = LETTER_COLOURS[((index % LETTER_COLOURS.length) + LETTER_COLOURS.length) % LETTER_COLOURS.length]
  const strokes = LETTER_STROKES[letter]
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (strokes) {
    letterPath(ctx, strokes)
    ctx.strokeStyle = LETTER_OUTLINE
    ctx.lineWidth = 4.6
    ctx.stroke()
    ctx.strokeStyle = colour
    ctx.lineWidth = 2.5
    ctx.stroke()
  } else {
    ctx.font = 'bold 13px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.strokeStyle = LETTER_OUTLINE
    ctx.lineWidth = 2.6
    ctx.strokeText(letter, 0, 0.5)
    ctx.fillStyle = colour
    ctx.fillText(letter, 0, 0.5)
  }
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
}

function drawSpecialIcon(ctx: CanvasRenderingContext2D, special: SpecialKind, time: number): void {
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1.3
  ctx.strokeStyle = SPECIAL_OUTLINE[special]
  if (special === 'stinger') {
    // A bee's stinger: a plump amber barb with two black bands and a dark
    // point, aimed up and out (the bubble sways it).
    ctx.save()
    ctx.rotate(-0.6)
    ctx.beginPath()
    ctx.moveTo(7, 0)
    ctx.quadraticCurveTo(1.6, -1.4, -3.6, -3.4)
    ctx.quadraticCurveTo(-7.4, 0, -3.6, 3.4)
    ctx.quadraticCurveTo(1.6, 1.4, 7, 0)
    ctx.closePath()
    ctx.fillStyle = STINGER_AMBER
    ctx.fill()
    ctx.strokeStyle = STINGER_BAND
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(-2.4, -2.9)
    ctx.lineTo(-2.4, 2.9)
    ctx.moveTo(0.6, -1.8)
    ctx.lineTo(0.6, 1.8)
    ctx.stroke()
    ctx.fillStyle = STINGER_BAND
    ctx.beginPath()
    ctx.moveTo(7.4, 0)
    ctx.lineTo(3.4, -1)
    ctx.lineTo(3.4, 1)
    ctx.closePath()
    ctx.fill()
    // The outline over the bands, then a glint along the top.
    ctx.strokeStyle = SPECIAL_OUTLINE.stinger
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(7, 0)
    ctx.quadraticCurveTo(1.6, -1.4, -3.6, -3.4)
    ctx.quadraticCurveTo(-7.4, 0, -3.6, 3.4)
    ctx.quadraticCurveTo(1.6, 1.4, 7, 0)
    ctx.closePath()
    ctx.stroke()
    ctx.strokeStyle = STINGER_SHINE
    ctx.lineWidth = 0.8
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(-4.9, -0.9)
    ctx.quadraticCurveTo(-4.6, -2.2, -3.6, -2.6)
    ctx.stroke()
    ctx.restore()
  } else if (special === 'honey') {
    ctx.beginPath()
    ctx.moveTo(0, -7)
    ctx.bezierCurveTo(1.8, -3.8, 4.9, -0.8, 4.9, 2.1)
    ctx.bezierCurveTo(4.9, 5, 2.7, 6.9, 0, 6.9)
    ctx.bezierCurveTo(-2.7, 6.9, -4.9, 5, -4.9, 2.1)
    ctx.bezierCurveTo(-4.9, -0.8, -1.8, -3.8, 0, -7)
    ctx.closePath()
    ctx.fillStyle = '#ffb320'
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffe9a8'
    ctx.beginPath()
    ctx.ellipse(-1.9, 2.2, 1.05, 2, 0.2, 0, Math.PI * 2)
    ctx.fill()
  } else {
    // A pollen grain: a round, knobbly ball.
    const spin = time * 0.8
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const angle = spin + (i / 10) * Math.PI * 2
      const x = Math.cos(angle) * 4.7
      const y = Math.sin(angle) * 4.7
      ctx.moveTo(x + 1.55, y)
      ctx.arc(x, y, 1.55, 0, Math.PI * 2)
    }
    ctx.fillStyle = '#ffd23c'
    ctx.stroke()
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 0, 4.9, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#e39a12'
    ctx.beginPath()
    ctx.arc(-1.6, 1.2, 0.9, 0, Math.PI * 2)
    ctx.moveTo(2.6, 0.2)
    ctx.arc(1.7, 0.2, 0.9, 0, Math.PI * 2)
    ctx.moveTo(0.9, 2.9)
    ctx.arc(0, 2.9, 0.75, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff4c4'
    ctx.beginPath()
    ctx.ellipse(-1.5, -2.2, 1.4, 0.8, -0.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.lineJoin = 'miter'
}

// ── the burst ────────────────────────────────────────────────────────────

/** White at each tenth of opacity, made once rather than every frame. */
const WHITES: readonly string[] = Array.from({ length: 11 }, (_, i) => `rgba(255, 255, 255, ${i / 10})`)

function white(alpha: number): string {
  return WHITES[Math.max(0, Math.min(10, Math.round(alpha * 10)))]
}

function drawBurst(ctx: CanvasRenderingContext2D, bubble: BubbleState, radius: number): void {
  const p = Math.min(1, Math.max(0, bubble.phaseTime / POP_TIME))
  const fade = 1 - p
  // The torn film: four short arcs flung outward.
  ctx.lineCap = 'round'
  ctx.strokeStyle = white(0.9 * fade)
  ctx.lineWidth = 1.4 * fade + 0.3
  const ring = radius * (1 + 0.45 * p)
  const turn = bubble.id * 0.7
  for (let i = 0; i < 4; i++) {
    const start = turn + (i / 4) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(0, 0, ring, start, start + 0.7 - 0.4 * p)
    ctx.stroke()
  }
  // Droplets thrown clear of the rim.
  ctx.fillStyle = DROPLET_FILL
  ctx.strokeStyle = DROPLET_LINE
  ctx.lineWidth = 0.7
  const reach = radius * (0.85 + 0.85 * p)
  const size = 2 * fade + 0.45
  for (let i = 0; i < 8; i++) {
    const angle = turn + 0.39 + (i / 8) * Math.PI * 2
    const x = Math.cos(angle) * reach
    const y = Math.sin(angle) * reach + 3 * p * p
    ctx.beginPath()
    ctx.arc(x, y, size, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.lineCap = 'butt'
}

// ── public ───────────────────────────────────────────────────────────────

/** Seconds trapped until this bubble's pest breaks out (ESCAPE_TIME for a plain pest). */
function escapeTimeIn(bubble: BubbleState): number {
  return bubble.escapeAt > 0 ? bubble.escapeAt : ESCAPE_TIME
}

/** When a warning that comes `at` seconds into a plain pest's escape comes for
 *  a pest that breaks out after `escape` seconds (the engine's escapeWarningAt). */
const warningAt = escapeWarningAt

/** The z's a hushed bubble wears at the start of its nap. */
const NAP_MARKS = 3

/** How many z's a bubble wears now: while it holds a pest on a hold above 1,
 *  in honey or gold, NAP_MARKS dropping one a third of the way to orange;
 *  none from orange on, and none at a plain hold. */
export function napMarksOf(bubble: BubbleState): number {
  // A bubble holding a pest never flashes, so its tone is its warning's.
  const tone = toneOf(bubble, false)
  if (bubble.cargo.type !== 'enemy' || !(bubble.trapHold > 1) || (tone !== 'honey' && tone !== 'gold')) return 0
  const orangeAt = warningAt(ESCAPE_WARN, escapeTimeIn(bubble))
  if (!(orangeAt > 0)) return 0
  return Math.max(0, NAP_MARKS - Math.floor((NAP_MARKS * bubble.trapped) / orangeAt))
}

/** The z clock, stacked up and to the right from the bubble's upper right. */
function drawNapMarks(ctx: CanvasRenderingContext2D, marks: number, radius: number, time: number, id: number): void {
  if (marks <= 0) return
  ctx.save()
  ctx.font = sceneFont(7)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < marks; i++) {
    const bob = Math.sin(time * 2.4 + id + i) * 0.8
    drawSceneText(ctx, 'z', radius * 0.75 + i * 4, -radius * 0.75 - i * 5 + bob, '#eef6ff', SCENE_INK, 2)
  }
  ctx.restore()
}

function toneOf(bubble: BubbleState, flashing: boolean): Tone {
  if (flashing) return 'flash'
  if (bubble.cargo.type === 'enemy') {
    const escape = escapeTimeIn(bubble)
    if (bubble.trapped >= warningAt(ESCAPE_ALARM, escape)) return 'red'
    if (bubble.trapped >= warningAt(ESCAPE_WARN, escape)) return 'orange'
  }
  return bubble.bossShot ? 'gold' : 'honey'
}

/** A bubble at its centre: shot, float or popping; its letter or special
 *  icon; orange then red as a trapped pest nears escape; flashing near the
 *  end of its life; squashed when bounced on. */
export function drawBubble(ctx: CanvasRenderingContext2D, bubble: BubbleState, time: number): void {
  const radius = BUBBLE_RADIUS
  ctx.save()
  ctx.translate(bubble.x, bubble.y)
  if (bubble.phase === 'popping') {
    drawBurst(ctx, bubble, radius)
    ctx.restore()
    return
  }

  const remaining = bubble.life - bubble.age
  // Faster as the end nears, so the last second reads as urgent. A bubble
  // holding a pest never runs out (the pest escapes instead), so it never
  // flashes: its orange and red say how long is left.
  const flashing = bubble.cargo.type !== 'enemy' && remaining < BUBBLE_FLASH &&
    Math.floor(remaining * (remaining < 1 ? 14 : 7)) % 2 === 0
  const tone = toneOf(bubble, flashing)
  const wobble = Math.sin(time * 4.6 + bubble.id * 1.7)
  let rx = radius * (1 + 0.03 * wobble)
  let ry = radius * (1 - 0.03 * wobble)

  // A pest about to break free makes its bubble tremble, harder at the end.
  if (bubble.cargo.type === 'enemy') {
    const escape = escapeTimeIn(bubble)
    const alarm = warningAt(ESCAPE_ALARM, escape)
    if (bubble.trapped >= alarm) {
      const urgency = Math.min(1, (bubble.trapped - alarm) / Math.max(0.01, escape - alarm))
      const amount = 0.9 + 0.9 * urgency
      ctx.translate(Math.sin(time * 47 + bubble.id) * amount, Math.cos(time * 53 + bubble.id * 2) * amount * 0.6)
    }
  }

  if (bubble.squash > 0) {
    const s = Math.min(1, bubble.squash)
    rx *= 1 + 0.24 * s
    ry *= 1 - 0.3 * s
    ctx.translate(0, radius * 0.3 * s * 0.5)
  }

  let angle = 0
  if (bubble.phase === 'shot') {
    // Blown: it swells to full size in a blink, stretched along its flight.
    const grow = Math.min(1, 0.45 + bubble.age / 0.09 * 0.55)
    rx *= grow
    ry *= grow
    const speed = Math.hypot(bubble.vx, bubble.vy)
    if (speed > 1) {
      angle = Math.atan2(bubble.vy, bubble.vx)
      const stretch = Math.min(0.16, speed / 2400)
      rx *= 1 + stretch
      ry *= 1 - stretch * 0.6
      // Air streaks trailing behind the flight.
      ctx.save()
      ctx.rotate(angle)
      ctx.lineCap = 'round'
      ctx.strokeStyle = white(Math.min(0.7, speed / 500))
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(-rx - 2, -ry * 0.45)
      ctx.lineTo(-rx - 2 - speed / 40, -ry * 0.45)
      ctx.moveTo(-rx - 4, ry * 0.3)
      ctx.lineTo(-rx - 4 - speed / 55, ry * 0.3)
      ctx.stroke()
      ctx.restore()
    }
  }

  const shimmer = Math.sin(time * 1.3 + bubble.id) * 0.5
  if (angle !== 0) {
    ctx.save()
    ctx.rotate(angle)
    film(ctx, rx, ry, tone, shimmer)
    ctx.restore()
  } else {
    film(ctx, rx, ry, tone, shimmer)
  }

  const cargo = bubble.cargo
  if (cargo.type === 'letter') {
    ctx.save()
    ctx.translate(0, 0.3)
    drawLetter(ctx, cargo.letter)
    ctx.restore()
  } else if (cargo.type === 'special') {
    ctx.save()
    ctx.rotate(Math.sin(time * 2 + bubble.id) * 0.12)
    drawSpecialIcon(ctx, cargo.special, time)
    ctx.restore()
  }
  drawNapMarks(ctx, napMarksOf(bubble), radius, time, bubble.id)
  if (bubble.bossShot && bubble.phase === 'shot') {
    // A boss-round shot carries a little gold star: it is the one that hurts.
    const twinkle = 0.75 + 0.25 * Math.sin(time * 20 + bubble.id)
    ctx.fillStyle = '#fff1a8'
    ctx.beginPath()
    const s = 2.6 * twinkle
    ctx.moveTo(rx * 0.45, -ry * 0.45 - s)
    ctx.lineTo(rx * 0.45 + s * 0.3, -ry * 0.45 - s * 0.3)
    ctx.lineTo(rx * 0.45 + s, -ry * 0.45)
    ctx.lineTo(rx * 0.45 + s * 0.3, -ry * 0.45 + s * 0.3)
    ctx.lineTo(rx * 0.45, -ry * 0.45 + s)
    ctx.lineTo(rx * 0.45 - s * 0.3, -ry * 0.45 + s * 0.3)
    ctx.lineTo(rx * 0.45 - s, -ry * 0.45)
    ctx.lineTo(rx * 0.45 - s * 0.3, -ry * 0.45 - s * 0.3)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

/** A plain bubble shell of `radius` centred at (x, y): carried bees, the title's wordmark. */
export function drawBubbleShell(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, time: number): void {
  if (!(radius > 0)) return
  const wobble = Math.sin(time * 3.1 + x * 0.05)
  ctx.save()
  ctx.translate(x, y)
  film(ctx, radius * (1 + 0.025 * wobble), radius * (1 - 0.025 * wobble), 'honey', Math.sin(time * 1.1) * 0.5)
  ctx.restore()
}
