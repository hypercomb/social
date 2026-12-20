// games/solomon/art/boss-sprites.ts
//
// The Tower's five bosses, one at the top of each world, each drawn to fill
// its own box in the house style (flat colour, a shade wedge low on the
// right, a fat ink line): Old Taproot, Mother Kiln, Saltjaw, the Mainspring
// and the Weathercock. Every one shows the same three beats the same way:
// its weak spot OPENS with a warm light when a stone or an ember can reach
// it, it flashes white while it cannot be hurt again, and at half its hits
// (phase 2) it shows wear and moves angrier. Also here: what a boss throws,
// and the look view's boss portraits.

import { TILE } from '../engine/constants.js'
import { blink, contactShadow, glow, rr, sol_hash, sol_shade } from './palette.js'
import { portraitBackdrop } from './hero-sprite.js'

/** A cell of the room, by column and row. */
interface BossCell { readonly col: number; readonly row: number }

/** Structural view of a boss: the engine's running boss satisfies it, and
 *  every read past the word and the box stays optional so a portrait or a
 *  designer can make one up. */
export interface BossView {
  readonly word: string
  readonly body: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly facing?: number
  readonly hp?: number
  readonly maxHp?: number
  readonly phase?: number
  /** Seconds it cannot be hurt again; it flashes white meanwhile. */
  readonly mercy?: number
  /** The step it is in (each boss its own words) and seconds in it. */
  readonly mode?: string
  readonly t?: number
  /** The weak spot a stone or an ember can reach now; null while shut. */
  readonly crushCell?: BossCell | null
  readonly emberCell?: BossCell | null
  readonly armoured?: boolean
  readonly flying?: boolean
  /** Its own wind, signed (the Weathercock's gusts). */
  readonly wind?: number
  /** Seconds left lying where it fell after a drop. */
  readonly rest?: number
  readonly down?: boolean
}

/** What a boss throws, as the engine keeps it. */
export interface BossBoltView { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number; readonly life: number; readonly kind: string }

const INK = '#1c1230'
const LIGHT = 'rgba(255,255,255,0.28)'
/** The warm light every open weak spot shows. */
const WEAK = '#ffd36b'
const WEAK_HEART = '#fff4d0'

const TAPROOT = { bulb: '#8c4a6b', bulbShade: '#5e2f48', ring: '#b0688c', bramble: '#3b4a1e', thorn: '#26300f', tuft: '#7cc46a', tuftShade: '#4f8a40', root: '#7a5a36', eye: '#ffcf4a', heart: '#f2d7b0' }
const KILN_MOTHER = { clay: '#b5613a', clayShade: '#7d3f24', mortar: 'rgba(60,24,12,0.35)', soot: '#3a2420', door: '#4a4a52', rivet: '#9aa0a8', cap: '#2e2a2a', tongs: '#5b6068', fire: '#ff9a3c', core: '#fff2c0', smoke: '#5a4a48' }
const SALTJAW = { jar: '#c98a5a', jarShade: '#8f5a36', paint: '#5a3524', barnacle: '#e8e0d0', crab: '#d0563c', crabShade: '#94341f', claw: '#e86a48', belly: '#f2c9a8', eyeRing: '#fff4d6', water: '#9fd8ff' }
const MAINSPRING = { brass: '#d9a441', brassShade: '#9c7424', dial: '#efe6d2', dialGlow: '#fff4c2', key: '#b88a3a', piston: '#5b6068', steel: '#9aa3ad', hand: INK }
const WEATHERCOCK = { tin: '#c7cdd6', tinShade: '#8a93a1', comb: '#d0453a', tail: '#e2b84a', tailShade: '#a8842a', spindle: '#3a3a44' }

// ── a boss in its room ───────────────────────────────────────

/** Draws the boss, its open weak spot and its flashes. */
export function actor_boss(ctx: CanvasRenderingContext2D, boss: BossView, time: number, pulse: number): void {
  const { x, y, w, h } = boss.body
  const f = (boss.facing ?? 1) >= 0 ? 1 : -1
  const open = !boss.down && !!(boss.crushCell || boss.emberCell)
  const phase2 = (boss.phase ?? 1) >= 2
  const mercy = (boss.mercy ?? 0) > 0
  const flash = mercy && Math.floor(time * 16) % 2 === 0
  if (!boss.flying || boss.down) contactShadow(ctx, x + w / 2, y + h, w * 0.9)
  ctx.save()
  if (boss.down) {                                                  // beaten: tipped over, sinking
    ctx.translate(x + w / 2, y + h)
    ctx.rotate(f * -0.35)
    ctx.scale(1, 0.92)
    ctx.translate(-(x + w / 2), -(y + h))
  } else if (phase2 && !mercy) {                                    // angrier: a small hard tremble
    ctx.translate(((sol_hash(Math.floor(time * 30)) - 0.5) * 1.2), 0)
  }
  if (flash) ctx.globalAlpha = 0.55
  const pose: BossPose = { f, open, phase2, down: !!boss.down, mode: boss.mode ?? '', t: boss.t ?? 0, armoured: !!boss.armoured, flying: !!boss.flying, wind: boss.wind ?? 0 }
  paintBoss(ctx, boss.word, x, y, w, h, pose, time, pulse)
  ctx.restore()
  if (mercy) glow(ctx, '#ffffff', x + w / 2, y + h / 2, Math.max(w, h) * 0.7, (flash ? 0.55 : 0.2) * pulse)
  for (const cell of [boss.crushCell, boss.emberCell]) if (cell && !boss.down) weakMark(ctx, cell, time, pulse)
}

/** What the painters read off a boss. */
interface BossPose { f: number; open: boolean; phase2: boolean; down: boolean; mode: string; t: number; armoured: boolean; flying: boolean; wind: number }

function paintBoss(ctx: CanvasRenderingContext2D, word: string, x: number, y: number, w: number, h: number, p: BossPose, time: number, pulse: number): void {
  switch (word) {
    case 'kiln-mother': boss_kilnMother(ctx, x, y, w, h, p, time, pulse); break
    case 'saltjaw': boss_saltjaw(ctx, x, y, w, h, p, time, pulse); break
    case 'mainspring': boss_mainspring(ctx, x, y, w, h, p, time, pulse); break
    case 'weathercock': boss_weathercock(ctx, x, y, w, h, p, time, pulse); break
    default: boss_taproot(ctx, x, y, w, h, p, time, pulse); break
  }
}

/** A pulsing ring of light on the cell a stone or an ember can reach. */
function weakMark(ctx: CanvasRenderingContext2D, cell: BossCell, time: number, pulse: number): void {
  const cx = cell.col * TILE + TILE / 2, cy = cell.row * TILE + TILE / 2
  const k = 0.5 + 0.5 * Math.sin(time * 6)
  glow(ctx, WEAK, cx, cy, TILE * 0.6, (0.18 + 0.2 * k) * pulse)
  ctx.save()
  ctx.globalAlpha = 0.5 + 0.4 * k
  hexPath(ctx, cx, cy, TILE * (0.36 + 0.04 * k), time * 0.6)
  ctx.strokeStyle = WEAK
  ctx.lineWidth = 1.4
  ctx.setLineDash([3, 3])
  ctx.stroke()
  ctx.restore()
}

// ── Old Taproot ──────────────────────────────────────────────

/** A fat beet-purple root bulb on four short walking roots, crowned with a
 *  thorny bramble that sprouts bright leaf tufts, and two knot-hole eyes that
 *  glow like a lamp left on in a cellar. A pale heart-knot sits hidden in the
 *  bramble: open, the canes part and it glows. Worn (phase 2), the tufts
 *  brown at the tips and the skin splits. */
function boss_taproot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: BossPose, time: number, pulse: number): void {
  const f = p.f
  const cx = x + w / 2, footY = y + h
  const walking = p.mode === 'walk' || p.mode === ''
  const planting = p.mode === 'plant' || p.mode === 'sprout'
  const step = walking ? Math.sin(time * 6) : 0
  const sink = planting ? Math.min(1, p.t / 0.6) * h * 0.05 : 0
  const bob = Math.abs(step) * h * 0.02
  const bcx = cx, bcy = y + h * 0.47 + sink - bob, R = w * 0.33
  // the roots it walks on: four short tapering roots, two planted while two step
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1
    const k = i % 2 === 0 ? 0.55 : 0.25
    const lift = walking ? Math.max(0, Math.sin(time * 6 + i * Math.PI / 2)) * h * 0.05 : 0
    const fx = cx + side * w * (0.14 + k * 0.42) + (planting ? side * 2 : 0)
    ctx.lineCap = 'round'
    ctx.strokeStyle = INK
    ctx.lineWidth = 6.4
    ctx.beginPath()
    ctx.moveTo(cx + side * R * 0.3 * (1 - k), bcy + R * 0.7)
    ctx.quadraticCurveTo(fx - side * 3, footY - h * 0.14, fx, footY - 1.5 - lift)
    ctx.stroke()
    ctx.strokeStyle = i % 2 === 0 ? TAPROOT.root : sol_shade(TAPROOT.root, -0.25)
    ctx.lineWidth = 3.8
    ctx.stroke()
    if (planting) {                                                 // rootlets dig in
      ctx.strokeStyle = INK
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(fx, footY - 1.5); ctx.lineTo(fx + side * 3, footY); ctx.moveTo(fx, footY - 1.5); ctx.lineTo(fx - side * 2, footY); ctx.stroke()
    }
  }
  // the bulb: round, narrowing to the tail root
  const bulb = (): void => {
    ctx.beginPath()
    ctx.moveTo(bcx, bcy - R)
    ctx.bezierCurveTo(bcx + R * 1.3, bcy - R, bcx + R * 1.2, bcy + R * 0.6, bcx + R * 0.2, bcy + R * 1.05)
    ctx.quadraticCurveTo(bcx + f * R * 0.2, bcy + R * 1.5, bcx - f * R * 0.15, bcy + R * 1.55)
    ctx.quadraticCurveTo(bcx - R * 0.15, bcy + R * 1.2, bcx - R * 0.2, bcy + R * 1.05)
    ctx.bezierCurveTo(bcx - R * 1.2, bcy + R * 0.6, bcx - R * 1.3, bcy - R, bcx, bcy - R)
    ctx.closePath()
  }
  cel(ctx, bulb, TAPROOT.bulb, TAPROOT.bulbShade, bcx + R * 0.8, bcy + R * 0.8, R, R * 0.9)
  ctx.save()
  bulb()
  ctx.clip()
  ctx.strokeStyle = TAPROOT.ring                                    // the root's growth rings
  ctx.lineWidth = 1.1
  ctx.globalAlpha = 0.5
  for (const k of [0.25, 0.6, 0.95]) {
    ctx.beginPath(); ctx.ellipse(bcx, bcy + R * 0.1, R * (1.15 - k * 0.3), R * k * 0.4 + 2, 0, 0.15, Math.PI - 0.15); ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.strokeStyle = LIGHT
  ctx.lineWidth = 2.2
  ctx.beginPath(); ctx.arc(bcx - R * 0.1, bcy + R * 0.1, R * 0.88, -Math.PI * 0.95, -Math.PI * 0.62); ctx.stroke()
  if (p.phase2) {                                                   // the skin split by wear
    ctx.strokeStyle = TAPROOT.bulbShade
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(bcx - R * 0.7, bcy - R * 0.3); ctx.lineTo(bcx - R * 0.5, bcy - R * 0.05); ctx.lineTo(bcx - R * 0.62, bcy + R * 0.2)
    ctx.moveTo(bcx + R * 0.5, bcy + R * 0.5); ctx.lineTo(bcx + R * 0.7, bcy + R * 0.35)
    ctx.stroke()
  }
  ctx.restore()
  // the heart-knot, sitting in the bramble: shut, a small knot under the
  // leaning canes; open, the canes part and it swells and glows
  const hy = bcy - R * 1.02
  if (p.open) glow(ctx, WEAK, bcx, hy, R * 0.95, 0.55 * pulse)
  ctx.beginPath(); ctx.ellipse(bcx, hy, R * (p.open ? 0.3 : 0.22), R * (p.open ? 0.2 : 0.14), 0, 0, Math.PI * 2)
  ctx.fillStyle = TAPROOT.heart; ctx.fill(); ink(ctx, 1.2)
  ctx.strokeStyle = sol_shade(TAPROOT.heart, -0.45)                 // the knot's own whorl
  ctx.lineWidth = 0.8
  ctx.beginPath(); ctx.ellipse(bcx, hy, R * 0.12, R * 0.07, 0.3, 0, Math.PI * 2); ctx.stroke()
  if (p.open) { ctx.beginPath(); ctx.ellipse(bcx, hy, R * 0.12, R * 0.06, 0, 0, Math.PI * 2); ctx.fillStyle = WEAK_HEART; ctx.fill() }
  // the bramble crown: five thorny canes arching out of the crown, a leaf
  // tuft at each tip; shut they lean in over the heart, open they splay
  const splay = p.open ? 1 : 0.3 + 0.06 * Math.sin(time * 1.4)
  for (let i = 0; i < 5; i++) {
    const s = i - 2
    const a = -Math.PI / 2 + s * (0.34 + 0.28 * splay) + Math.sin(time * 1.8 + i) * 0.04
    const length = h * (0.25 - Math.abs(s) * 0.02)
    const bx = bcx + s * R * 0.24, by = bcy - R * 0.84
    bramble(ctx, bx, by, a, length, s, splay, p.phase2, time + i)
  }
  // the knot-hole eyes and a crooked knot of a mouth, turned the way it walks
  const ex0 = bcx + f * R * 0.2, ey = bcy - R * 0.06
  for (const s of [-1, 1]) {
    const ex = ex0 + s * R * 0.34
    const rx = R * 0.17, ry = R * (p.phase2 ? 0.14 : 0.19)
    const tilt = p.phase2 ? s * 0.35 : s * 0.12
    ctx.beginPath(); ctx.ellipse(ex, ey, rx + 1.6, ry + 1.6, tilt, 0, Math.PI * 2)
    ctx.fillStyle = sol_shade(TAPROOT.root, -0.2); ctx.fill(); ink(ctx, 1.1)  // the bark rim
    ctx.beginPath(); ctx.ellipse(ex, ey, rx, ry, tilt, 0, Math.PI * 2)
    ctx.fillStyle = '#1a0c10'; ctx.fill()                         // the hollow
    if (p.down) {
      ctx.strokeStyle = sol_shade(TAPROOT.eye, -0.5); ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(ex - rx * 0.6, ey); ctx.lineTo(ex + rx * 0.6, ey); ctx.stroke()
      continue
    }
    const lit = blink(time, 17 + (s > 0 ? 3 : 0)) < 0.5 ? 1 : 0.25
    glow(ctx, TAPROOT.eye, ex + f * 0.6, ey, rx * 2.4, 0.4 * lit * pulse)
    ctx.beginPath(); ctx.ellipse(ex + f * rx * 0.25, ey + ry * 0.1, rx * 0.55, ry * 0.55 * (lit < 1 ? 0.35 : 1), tilt, 0, Math.PI * 2)
    ctx.fillStyle = TAPROOT.eye; ctx.globalAlpha = 0.4 + 0.6 * lit; ctx.fill(); ctx.globalAlpha = 1
    ctx.fillStyle = WEAK_HEART
    ctx.fillRect(ex + f * rx * 0.25 - 0.6, ey - ry * 0.2, 1.2, 1.2)
  }
  const my = ey + R * 0.42
  ctx.beginPath()
  if (p.open || p.down) {
    ctx.moveTo(ex0 - R * 0.22, my); ctx.quadraticCurveTo(ex0, my - R * 0.1, ex0 + R * 0.22, my + 1)
    ctx.quadraticCurveTo(ex0, my + R * 0.24, ex0 - R * 0.22, my); ctx.closePath()
    ctx.fillStyle = '#1a0c10'; ctx.fill(); ink(ctx, 1.2)
  } else {
    ctx.moveTo(ex0 - R * 0.26, my + 1); ctx.lineTo(ex0 - R * 0.08, my - 1); ctx.lineTo(ex0 + R * 0.06, my + 1.2); ctx.lineTo(ex0 + R * 0.24, my - 0.4)
    ink(ctx, 1.5)
  }
}

/** One bramble cane from (x, y) along angle `a`: an inked, curling stem with
 *  thorns along its outer side and a three-leaf tuft at its tip. */
function bramble(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, length: number, side: number, splay: number, worn: boolean, seed: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  const curl = (side === 0 ? 0.18 : Math.sign(side) * 0.32) * (1.3 - splay * 0.6)
  const tipX = length, tipY = curl * length
  const cane = (): void => {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(length * 0.35, -curl * length * 0.5, length * 0.7, curl * length * 0.2, tipX, tipY)
  }
  ctx.lineCap = 'round'
  cane(); ctx.strokeStyle = INK; ctx.lineWidth = 4.4; ctx.stroke()
  cane(); ctx.strokeStyle = TAPROOT.bramble; ctx.lineWidth = 2.4; ctx.stroke()
  for (const k of [0.3, 0.55, 0.78]) {                              // thorns, hooked back toward the root
    const px = length * k, py = curl * length * (k < 0.5 ? -0.25 * k * 2 : (k - 0.5) * 0.8)
    const out = (k * 10 | 0) % 2 === 0 ? -1 : 1
    ctx.beginPath()
    ctx.moveTo(px - 1.6, py); ctx.lineTo(px - 2.4, py + out * 3.2); ctx.lineTo(px + 1.2, py)
    ctx.closePath()
    ctx.fillStyle = TAPROOT.thorn; ctx.fill()
    ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.stroke()
  }
  // the leaf tuft at the tip: three small leaves fanned, each with a shade wedge
  ctx.translate(tipX, tipY)
  for (const t of [-0.75, 0, 0.75]) {
    const lw = length * (t === 0 ? 0.52 : 0.42), lh = lw * 0.44
    ctx.save()
    ctx.rotate(t + Math.sin(seed * 1.7) * 0.08)
    const blade = (): void => {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(lw * 0.3, -lh, lw * 0.8, -lh * 0.8, lw, 0)
      ctx.bezierCurveTo(lw * 0.8, lh * 0.8, lw * 0.3, lh, 0, 0)
      ctx.closePath()
    }
    blade(); ctx.fillStyle = TAPROOT.tuft; ctx.fill()
    ctx.save()
    blade(); ctx.clip()
    ctx.fillStyle = TAPROOT.tuftShade; ctx.fillRect(0, lh * 0.05, lw, lh)
    if (worn) { ctx.fillStyle = '#8a6a3a'; ctx.fillRect(lw * 0.72, -lh, lw * 0.4, lh * 2) }
    ctx.restore()
    blade(); ink(ctx, 1.1)
    ctx.strokeStyle = TAPROOT.tuftShade; ctx.lineWidth = 0.7
    ctx.beginPath(); ctx.moveTo(lw * 0.1, 0); ctx.lineTo(lw * 0.85, 0); ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}

// ── Mother Kiln ──────────────────────────────────────────────

/** A tall bottle kiln of terracotta brick ringed with soot bands, a capped
 *  chimney that smokes, two vent eyes and two iron tong arms. She swells and
 *  lifts her tongs as she breathes in; open, her riveted iron firebox door
 *  swings aside on a white-hot core. */
function boss_kilnMother(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: BossPose, time: number, pulse: number): void {
  const cx = x + w / 2, footY = y + h
  const inhale = p.mode === 'inhale' ? Math.min(1, p.t / 0.8) : 0
  const exhale = p.mode === 'exhale' || p.mode === 'vent'
  const breathe = 1 + 0.06 * inhale + 0.015 * Math.sin(time * 2)
  const neckY = y + h * 0.3, neckW = w * 0.19
  const bellyW = w * 0.5 * breathe
  const kiln = (): void => {
    ctx.beginPath()
    ctx.moveTo(cx - neckW - 2, y + 5)
    ctx.lineTo(cx + neckW + 2, y + 5)
    ctx.lineTo(cx + neckW, neckY)
    ctx.bezierCurveTo(cx + neckW + w * 0.08, neckY + h * 0.18, cx + bellyW, footY - h * 0.32, cx + bellyW * 0.96, footY - 1)
    ctx.lineTo(cx - bellyW * 0.96, footY - 1)
    ctx.bezierCurveTo(cx - bellyW, footY - h * 0.32, cx - neckW - w * 0.08, neckY + h * 0.18, cx - neckW, neckY)
    ctx.closePath()
  }
  // smoke from the neck, thicker as she breathes out and when worn
  ctx.save()
  const puffs = p.phase2 ? 5 : 3
  for (let i = 0; i < puffs; i++) {
    const k = (time * (exhale ? 1.4 : 0.6) + i / puffs) % 1
    ctx.globalAlpha = (1 - k) * (exhale ? 0.6 : 0.35)
    ctx.fillStyle = KILN_MOTHER.smoke
    ctx.beginPath(); ctx.arc(cx + Math.sin(time + i * 2) * 4 + k * 6, y + 3 - k * h * 0.3, 3 + k * 7, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
  cel(ctx, kiln, KILN_MOTHER.clay, KILN_MOTHER.clayShade, cx + bellyW * 0.8, footY - h * 0.15, bellyW * 0.7, h * 0.45)
  ctx.save()
  kiln()
  ctx.clip()
  ctx.strokeStyle = KILN_MOTHER.mortar                              // brick courses
  ctx.lineWidth = 0.9
  const course = 5
  for (let r = 0, yy = footY - course; yy > y + 6; r++, yy -= course) {
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke()
    for (let xx = x + (r % 2 ? 4 : 0); xx < x + w; xx += 8) { ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + course); ctx.stroke() }
  }
  ctx.strokeStyle = LIGHT
  ctx.lineWidth = 2.4
  ctx.beginPath(); ctx.moveTo(cx - neckW * 0.5, neckY + 4); ctx.quadraticCurveTo(cx - bellyW * 0.7, footY - h * 0.4, cx - bellyW * 0.72, footY - h * 0.12); ctx.stroke()
  for (const k of [0.4, 0.68]) {                                    // two soot bands, smudged at the edges
    const by = y + h * k
    ctx.fillStyle = KILN_MOTHER.soot
    ctx.fillRect(x, by, w, 3.2)
    ctx.globalAlpha = 0.45
    ctx.fillRect(x, by - 1.6, w, 1.6)
    ctx.fillRect(x, by + 3.2, w, 1.2)
    ctx.globalAlpha = 1
  }
  if (p.phase2) {                                                   // a hot crack up her side
    ctx.strokeStyle = KILN_MOTHER.fire
    ctx.globalAlpha = 0.6 + 0.4 * pulse
    ctx.lineWidth = 1.3
    ctx.beginPath(); ctx.moveTo(cx + bellyW * 0.5, footY - h * 0.08); ctx.lineTo(cx + bellyW * 0.38, footY - h * 0.2); ctx.lineTo(cx + bellyW * 0.46, footY - h * 0.3); ctx.lineTo(cx + bellyW * 0.3, footY - h * 0.4); ctx.stroke()
    ctx.globalAlpha = 1
  }
  ctx.restore()
  ctx.fillStyle = KILN_MOTHER.cap                                   // the chimney cap, rattling when she vents
  const rattle = p.mode === 'vent' ? Math.sin(time * 40) * 0.8 : 0
  rr(ctx, cx - neckW - 3.5 + rattle, y + 1, neckW * 2 + 7, 5, 1.4)
  ctx.fill()
  ink(ctx, 1.3)
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  ctx.fillRect(cx - neckW - 2 + rattle, y + 2, neckW * 2 + 4, 1)
  // the tong arms, out of her shoulders: they lift and gape as she breathes in
  for (const s of [-1, 1]) {
    const sx = cx + s * (neckW + w * 0.08), sy = y + h * 0.42
    const raise = inhale * 0.5 + (exhale ? 0.25 : 0) + 0.04 * Math.sin(time * 2 + s)
    const ex = cx + s * w * 0.47, ey = sy + h * (0.16 - raise * 0.2)
    const gape = 0.25 + inhale * 0.55
    ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(cx + s * w * 0.46, sy - h * 0.06, ex, ey)
    ctx.strokeStyle = INK; ctx.lineWidth = 4.6; ctx.stroke()
    ctx.strokeStyle = KILN_MOTHER.tongs; ctx.lineWidth = 2.4; ctx.stroke()
    for (const j of [-1, 1]) {                                      // the two jaws of the tongs
      const ja = Math.PI / 2 + j * gape * 0.6 - s * 0.15
      const jx = ex + Math.cos(ja) * h * 0.09, jy = ey + Math.sin(ja) * h * 0.09
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(jx, jy); ctx.lineTo(jx - j * 1.6, jy - 1)
      ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke()
      ctx.strokeStyle = KILN_MOTHER.tongs; ctx.lineWidth = 1.5; ctx.stroke()
    }
    ctx.beginPath(); ctx.arc(ex, ey, 1.8, 0, Math.PI * 2); ctx.fillStyle = KILN_MOTHER.rivet; ctx.fill(); ink(ctx, 0.9)
    ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fillStyle = KILN_MOTHER.tongs; ctx.fill(); ink(ctx, 1)
  }
  // the vent eyes: arched slits, hot while she breathes
  const heat = Math.max(inhale, exhale ? 1 : 0.35)
  const ey = y + h * 0.56
  for (const s of [-1, 1]) {
    const ex = cx + s * bellyW * 0.36 + p.f * 1.5
    ctx.beginPath()
    ctx.moveTo(ex - 4, ey + 2); ctx.quadraticCurveTo(ex, ey - 5 - (p.phase2 ? -1.5 * s * p.f : 0), ex + 4, ey + 2); ctx.closePath()
    ctx.fillStyle = INK; ctx.fill()
    if (blink(time, 23 + (s > 0 ? 5 : 0)) < 0.5) {
      ctx.beginPath()
      ctx.moveTo(ex - 2.6, ey + 1.4); ctx.quadraticCurveTo(ex, ey - 2.8, ex + 2.6, ey + 1.4); ctx.closePath()
      ctx.fillStyle = heat > 0.6 ? KILN_MOTHER.core : KILN_MOTHER.fire; ctx.fill()
    }
  }
  glow(ctx, KILN_MOTHER.fire, cx, ey, bellyW * 0.7, 0.15 * heat * pulse)
  // the firebox: an arch at the foot, its iron door shut or swung aside
  const aw = w * 0.36, ah = h * 0.2, ax = cx - aw / 2, ay = footY - ah
  const arch = (): void => {
    ctx.beginPath()
    ctx.moveTo(ax, footY - 1)
    ctx.lineTo(ax, ay + aw / 2)
    ctx.arc(cx, ay + aw / 2, aw / 2, Math.PI, 0)
    ctx.lineTo(ax + aw, footY - 1)
    ctx.closePath()
  }
  arch()
  ctx.fillStyle = '#24140c'
  ctx.fill()
  const fire = p.open ? 1 : 0.4 + 0.25 * Math.sin(time * 7) * 0.5 + 0.3 * heat
  ctx.save()
  arch()
  ctx.clip()
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = p.open ? KILN_MOTHER.core : KILN_MOTHER.fire
  ctx.globalAlpha = Math.min(1, fire)
  for (let i = 0; i < 4; i++) {
    const fx2 = ax + aw * (0.2 + i * 0.2), fl = ah * (0.4 + 0.25 * sol_hash(Math.floor(time * 12) + i * 7))
    ctx.beginPath(); ctx.moveTo(fx2 - 3, footY); ctx.quadraticCurveTo(fx2, footY - fl * 1.6, fx2 + 3, footY); ctx.fill()
  }
  ctx.restore()
  arch()
  ink(ctx, 1.4)
  if (p.open) {
    glow(ctx, WEAK, cx, footY - ah * 0.4, aw * 1.3, 0.7 * pulse)
    glow(ctx, KILN_MOTHER.core, cx, footY - ah * 0.4, aw * 0.6, 0.6 * pulse)
    rr(ctx, ax + aw + 1, ay + 2, aw * 0.4, ah - 3, 1.5)            // the door, swung aside
  } else {
    rr(ctx, ax + 2.5, ay + aw * 0.2, aw - 5, ah - aw * 0.2 - 2, 1.5)
  }
  ctx.fillStyle = KILN_MOTHER.door
  ctx.fill()
  ink(ctx, 1.2)
  {                                                                 // the door's rivets, at its corners
    const dx = p.open ? ax + aw + 1 : ax + 2.5, dw = p.open ? aw * 0.4 : aw - 5
    const dy0 = p.open ? ay + 2 : ay + aw * 0.2, dh = p.open ? ah - 3 : ah - aw * 0.2 - 2
    ctx.fillStyle = KILN_MOTHER.rivet
    for (const [u, v] of [[0.2, 0.15], [0.8, 0.15], [0.2, 0.85], [0.8, 0.85]] as const) {
      ctx.beginPath(); ctx.arc(dx + dw * u, dy0 + dh * v, 0.95, 0, Math.PI * 2); ctx.fill()
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.fillRect(dx + 1, dy0 + 1, Math.max(1, dw - 2), 0.8)
  }
  if (!p.open) {                                                    // the door's draught holes
    ctx.fillStyle = KILN_MOTHER.fire
    ctx.globalAlpha = 0.5 + 0.5 * heat
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(ax + aw * (0.3 + i * 0.2), footY - ah * 0.35, 1.2, 0, Math.PI * 2); ctx.fill() }
    ctx.globalAlpha = 1
  }
}

// ── Saltjaw ──────────────────────────────────────────────────

/** A great red hermit crab living in a cracked clay amphora crusted with
 *  barnacles, the jar's mouth turned toward the room; its claws are a
 *  brighter coral with ink-black tips, its eyes black and ringed pale.
 *  Armoured, it hides with only its eye stalks out; open, it leans far out
 *  of the jar and shows its pale belly. */
function boss_saltjaw(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: BossPose, time: number, pulse: number): void {
  const f = p.f
  const cx = x + w / 2, footY = y + h
  const swimming = p.flying
  const bob = swimming ? Math.sin(time * 3) * 2 : 0
  // hiding it pulls in to the jar; peeking only its eye stalks come out, tall and lit
  const peek = p.mode === 'peek'
  const out = p.armoured || p.mode === 'hide' || peek ? 0 : p.open ? 1 : 0.55
  const tilt = f * (0.95 + (swimming ? 0.1 : 0))
  // the amphora, lying on its side with its mouth toward the room
  const jx = cx - f * w * 0.16, jy = footY - h * 0.36 + bob
  const jr = h * 0.29
  if (swimming) {
    ctx.save()
    ctx.globalAlpha = 0.5
    for (let i = 0; i < 4; i++) {
      const k = (time * 0.8 + i / 4) % 1
      ctx.strokeStyle = SALTJAW.water
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.arc(jx - f * jr + Math.sin(i * 3) * 6, jy - k * h * 0.8, 1.5 + i % 2, 0, Math.PI * 2); ctx.stroke()
    }
    ctx.restore()
  }
  ctx.save()
  ctx.translate(jx, jy)
  ctx.rotate(tilt * Math.PI / 2 * 0.98)
  // jar local frame: the mouth points up (-y), the foot points down (+y)
  const jar = (): void => {
    ctx.beginPath()
    ctx.moveTo(-jr * 0.32, -jr * 1.15)
    ctx.quadraticCurveTo(-jr * 0.3, -jr * 0.8, -jr * 0.6, -jr * 0.55)
    ctx.bezierCurveTo(-jr * 1.15, -jr * 0.2, -jr * 1.05, jr * 0.75, -jr * 0.2, jr * 1.25)
    ctx.lineTo(jr * 0.2, jr * 1.25)
    ctx.bezierCurveTo(jr * 1.05, jr * 0.75, jr * 1.15, -jr * 0.2, jr * 0.6, -jr * 0.55)
    ctx.quadraticCurveTo(jr * 0.3, -jr * 0.8, jr * 0.32, -jr * 1.15)
    ctx.closePath()
  }
  for (const s of [-1, 1]) {                                        // the handles
    ctx.beginPath()
    ctx.moveTo(s * jr * 0.32, -jr * 0.95)
    ctx.bezierCurveTo(s * jr * 0.95, -jr * 1.05, s * jr * 1.0, -jr * 0.55, s * jr * 0.78, -jr * 0.35)
    ctx.strokeStyle = INK; ctx.lineWidth = 4.4; ctx.stroke()
    ctx.strokeStyle = SALTJAW.jarShade; ctx.lineWidth = 2.4; ctx.stroke()
  }
  cel(ctx, jar, SALTJAW.jar, SALTJAW.jarShade, jr * 0.8, jr * 0.4, jr * 0.8, jr * 1.2)
  ctx.save()
  jar()
  ctx.clip()
  ctx.fillStyle = SALTJAW.paint                                     // painted bands and a wave
  ctx.fillRect(-jr * 1.2, -jr * 0.32, jr * 2.4, 2.2)
  ctx.fillRect(-jr * 1.2, jr * 0.62, jr * 2.4, 2.2)
  ctx.strokeStyle = SALTJAW.paint
  ctx.lineWidth = 1.3
  ctx.beginPath()
  for (let i = 0; i <= 8; i++) {
    const px = -jr * 1.1 + i * jr * 0.275, py = jr * 0.15 + (i % 2 === 0 ? -2.2 : 2.2)
    if (i === 0) ctx.moveTo(px, py); else ctx.quadraticCurveTo(px - jr * 0.14, py * -1 + jr * 0.3, px, py)
  }
  ctx.stroke()
  ctx.strokeStyle = LIGHT
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(0, jr * 0.2, jr * 0.85, Math.PI * 1.05, Math.PI * 1.4); ctx.stroke()
  ctx.strokeStyle = INK; ctx.lineWidth = 0.9                        // the old crack it lives with
  ctx.beginPath(); ctx.moveTo(-jr * 0.7, jr * 0.95); ctx.lineTo(-jr * 0.45, jr * 0.7); ctx.lineTo(-jr * 0.55, jr * 0.45); ctx.stroke()
  if (p.phase2) {                                                   // a chip and a fresh crack in the clay
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(jr * 0.5, -jr * 0.5); ctx.lineTo(jr * 0.3, -jr * 0.1); ctx.lineTo(jr * 0.45, jr * 0.2); ctx.stroke()
  }
  for (const [bx, by, br] of [[-0.55, 0.95, 0.15], [-0.32, 1.08, 0.11], [0.62, 0.5, 0.13], [0.45, 0.82, 0.1], [-0.7, 0.2, 0.09]] as const) {
    const r = jr * br                                               // barnacles: pale cones, each with a dark slit
    ctx.beginPath(); ctx.arc(jr * bx, jr * by, r, 0, Math.PI * 2)
    ctx.fillStyle = SALTJAW.barnacle; ctx.fill(); ink(ctx, 0.9)
    ctx.beginPath(); ctx.arc(jr * bx + r * 0.25, jr * by + r * 0.25, r * 0.7, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(20,16,70,0.18)'; ctx.fill()
    ctx.beginPath(); ctx.ellipse(jr * bx, jr * by, r * 0.42, r * 0.2, 0.4, 0, Math.PI * 2)
    ctx.fillStyle = INK; ctx.fill()
  }
  ctx.restore()
  ctx.fillStyle = SALTJAW.jarShade                                  // the lip and the dark mouth
  rr(ctx, -jr * 0.42, -jr * 1.24, jr * 0.84, jr * 0.18, 1.2)
  ctx.fill(); ink(ctx, 1.2)
  ctx.beginPath(); ctx.ellipse(0, -jr * 1.22, jr * 0.3, jr * 0.07, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#24140c'; ctx.fill()
  ctx.restore()
  // the crab, out of the mouth by `out`
  const mx = jx + f * jr * 1.2, my = jy + bob * 0
  const bodyX = mx + f * jr * 0.4 * out, bodyY = my + jr * 0.05
  if (out > 0.1) {
    for (let i = 0; i < 3; i++) {                                   // walking legs
      const lx = bodyX - f * jr * 0.1 + f * i * 3, wig = Math.sin(time * 9 + i) * (swimming ? 2 : 0.6)
      ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(lx, bodyY + 2); ctx.lineTo(lx + f * 4, bodyY + jr * 0.5 + wig); ctx.lineTo(lx + f * 6, footY - 1 + bob); ctx.stroke()
      ctx.strokeStyle = SALTJAW.crabShade; ctx.lineWidth = 1.8; ctx.stroke()
    }
    const shell = (): void => {
      ctx.beginPath()
      ctx.ellipse(bodyX, bodyY, jr * 0.5 * (0.7 + 0.3 * out), jr * 0.42, 0, 0, Math.PI * 2)
    }
    cel(ctx, shell, SALTJAW.crab, SALTJAW.crabShade, bodyX + f * jr * 0.3, bodyY + jr * 0.3, jr * 0.4, jr * 0.3)
    if (p.open) {                                                   // the soft pale belly, glowing
      glow(ctx, WEAK, bodyX, bodyY + jr * 0.2, jr * 0.8, 0.5 * pulse)
      ctx.beginPath(); ctx.ellipse(bodyX + f * 1, bodyY + jr * 0.16, jr * 0.3, jr * 0.2, 0, 0, Math.PI * 2)
      ctx.fillStyle = SALTJAW.belly; ctx.fill(); ink(ctx, 1)
      ctx.strokeStyle = 'rgba(148,52,31,0.5)'; ctx.lineWidth = 0.8
      for (const k of [-0.1, 0.1]) { ctx.beginPath(); ctx.moveTo(bodyX - jr * 0.22, bodyY + jr * (0.16 + k)); ctx.lineTo(bodyX + jr * 0.24, bodyY + jr * (0.16 + k)); ctx.stroke() }
    }
    // the claws: a great one forward, a small one tucked
    const snap = p.mode === 'snapped' || p.mode === 'snap' ? 1 : p.mode === 'raise' ? 0.6 : 0
    claw(ctx, bodyX + f * jr * 0.35, bodyY - jr * 0.15 - snap * jr * 0.5, f, jr * (0.42 + 0.08 * out), 0.35 + 0.35 * Math.sin(time * 2) * (1 - snap) - snap * 0.3)
    claw(ctx, bodyX + f * jr * 0.25, bodyY + jr * 0.2, f, jr * 0.3, 0.2)
  }
  // the eye stalks: always out, even hiding in the jar
  const sx = out > 0.1 ? bodyX : mx + f * 2, sy = out > 0.1 ? bodyY - jr * 0.3 : my - jr * 0.15
  for (const s of [0, 1]) {
    const ex = sx + f * (s * 4 - 1), ey = sy - jr * (peek ? 0.75 : 0.45) - s * 1.5 + Math.sin(time * 2.5 + s) * 0.8
    if (peek) glow(ctx, WEAK, ex, ey, 6, 0.5 * pulse)
    ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(sx + f * s * 2, sy); ctx.lineTo(ex, ey); ctx.stroke()
    ctx.strokeStyle = SALTJAW.crab; ctx.lineWidth = 1.6; ctx.stroke()
    const opn = blink(time, 41 + s * 3) < 0.5 && !p.down
    ctx.beginPath(); ctx.arc(ex, ey, 2.8, 0, Math.PI * 2); ctx.fillStyle = opn ? SALTJAW.eyeRing : SALTJAW.crab; ctx.fill(); ink(ctx, 1)
    if (opn) {                                                      // a black eye in its pale ring
      ctx.fillStyle = INK
      ctx.beginPath(); ctx.arc(ex + f * 0.5, ey + (p.open ? 0.5 : 0), 1.9, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#ffffff'; ctx.fillRect(ex + f * 0.5 - 1, ey - 1.2, 0.9, 0.9)
    }
  }
}

/** One crab claw: an upper and lower pincer, open by `gape`. */
function claw(ctx: CanvasRenderingContext2D, x: number, y: number, f: number, size: number, gape: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(f, 1)
  const upper = (): void => {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(size * 0.3, -size * 0.6, size * 1.0, -size * (0.55 + gape * 0.4), size * 1.15, -size * gape * 0.4)
    ctx.quadraticCurveTo(size * 0.6, -size * 0.1, 0, size * 0.25)
    ctx.closePath()
  }
  const lower = (): void => {
    ctx.beginPath()
    ctx.moveTo(size * 0.1, size * 0.15)
    ctx.quadraticCurveTo(size * 0.6, size * 0.4, size * 0.95, size * gape * 0.25)
    ctx.quadraticCurveTo(size * 0.5, size * 0.05, size * 0.1, size * 0.15)
    ctx.closePath()
  }
  /** Paints a pincer with its tip dipped in ink. */
  const pincer = (path: () => void, color: string, line: number, tipX: number): void => {
    path(); ctx.fillStyle = color; ctx.fill()
    ctx.save(); path(); ctx.clip()
    ctx.fillStyle = INK; ctx.fillRect(tipX, -size * 2, size * 2, size * 4)
    ctx.restore()
    path(); ink(ctx, line)
  }
  pincer(lower, sol_shade(SALTJAW.claw, -0.2), 1.1, size * 0.78)
  pincer(upper, SALTJAW.claw, 1.3, size * 0.9)
  ctx.fillStyle = 'rgba(255,255,255,0.3)'
  ctx.beginPath(); ctx.ellipse(size * 0.4, -size * 0.3, size * 0.18, size * 0.07, -0.4, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

// ── the Mainspring ───────────────────────────────────────────

/** A coiled steel spring in a brass cage on two piston feet, a glowing clock
 *  dial on its front whose one ink hand sweeps before every hop, and a
 *  winding key on its back. It squashes to hop; open, it unwinds and the key
 *  glows and turns. */
function boss_mainspring(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: BossPose, time: number, pulse: number): void {
  const cx = x + w / 2, footY = y + h
  const hop = p.mode === 'hop' || p.mode === 'return'
  const sweeping = p.mode === 'sweep' || p.mode === ''
  const squash = hop ? 0.92 + 0.08 * Math.cos(p.t * 8) : 1 + 0.02 * Math.sin(time * 4)
  ctx.save()
  ctx.translate(cx, footY)
  ctx.scale(2 - squash, squash)
  ctx.translate(-cx, -footY)
  // the winding key on its back, above and behind: drawn first so the cage hides its stem
  const keyTurn = p.open ? time * 6 : 0
  const kx = cx - p.f * w * 0.3, ky = y + h * 0.06
  ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(cx - p.f * w * 0.12, y + h * 0.26); ctx.lineTo(kx, ky + 4); ctx.stroke()
  ctx.strokeStyle = sol_shade(MAINSPRING.key, -0.25); ctx.lineWidth = 2; ctx.stroke()
  if (p.open) glow(ctx, WEAK, kx, ky, w * 0.5, 0.6 * pulse)
  const wingW = w * 0.2 * Math.abs(Math.cos(keyTurn))
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(kx + s * wingW * 0.6, ky, Math.max(0.8, wingW * 0.55), 4, 0, 0, Math.PI * 2)
    ctx.fillStyle = p.open ? WEAK : MAINSPRING.key; ctx.fill(); ink(ctx, 1.2)
    if (wingW > 2) { ctx.beginPath(); ctx.arc(kx + s * wingW * 0.6, ky, 1.2, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill() }
  }
  // the piston feet: a steel rod into a pad, pressed short as it squashes
  for (const s of [-1, 1]) {
    const fx = cx + s * w * 0.26, rodTop = footY - 9, padY = footY - 3.2
    ctx.strokeStyle = INK; ctx.lineWidth = 4.2; ctx.lineCap = 'butt'
    ctx.beginPath(); ctx.moveTo(fx, rodTop); ctx.lineTo(fx, padY); ctx.stroke()
    ctx.strokeStyle = MAINSPRING.steel; ctx.lineWidth = 2.2; ctx.stroke()
    rr(ctx, fx - w * 0.13, padY - 1.4, w * 0.26, 4.4, 1.4)
    ctx.fillStyle = MAINSPRING.piston; ctx.fill(); ink(ctx, 1.2)
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(fx - w * 0.11, padY - 0.6, w * 0.22, 0.8)
  }
  // the cage: plates top and bottom, bars between
  const top = y + h * 0.16, base = footY - 6, cw = w * 0.86
  ctx.fillStyle = sol_shade(MAINSPRING.steel, -0.55)
  ctx.fillRect(cx - cw / 2 + 2, top + 3, cw - 4, base - top - 6)
  // the spring coiled inside, winding tighter as it charges
  const coils = 6
  const wind = p.open ? 1 - Math.min(1, p.t / 2) * 0.5 : 1
  ctx.lineCap = 'round'
  for (let i = 0; i < coils; i++) {
    const yy = top + 5 + (i + 0.5) * ((base - top - 10) / coils) * wind + (1 - wind) * (base - top - 10) * 0.5 * (i / coils)
    ctx.beginPath(); ctx.ellipse(cx, yy, cw * 0.36, 2.6, 0, 0, Math.PI)
    ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke()
    ctx.strokeStyle = MAINSPRING.steel; ctx.lineWidth = 1.8; ctx.stroke()
  }
  for (const k of [0, 1]) {
    const py = k === 0 ? top : base - 4
    rr(ctx, cx - cw / 2, py, cw, 4.4, 1.6)
    ctx.fillStyle = k === 0 ? MAINSPRING.brass : MAINSPRING.brassShade; ctx.fill(); ink(ctx, 1.3)
  }
  for (let i = 0; i < 4; i++) {
    const bx = cx - cw / 2 + 2.5 + i * (cw - 5) / 3
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx, top + 4); ctx.lineTo(bx, base - 4); ctx.stroke()
    ctx.strokeStyle = i < 2 ? MAINSPRING.brass : MAINSPRING.brassShade; ctx.lineWidth = 1.6; ctx.stroke()
  }
  // the dial on its front, glowing so it can always be read in the dark
  const dy = top + (base - top) * 0.42, dr = w * 0.3
  glow(ctx, MAINSPRING.dialGlow, cx, dy, dr * 2.1, 0.5 * pulse)
  ctx.beginPath(); ctx.arc(cx, dy, dr + 2, 0, Math.PI * 2); ctx.fillStyle = MAINSPRING.brass; ctx.fill(); ink(ctx, 1.4)
  ctx.beginPath(); ctx.arc(cx, dy, dr, 0, Math.PI * 2); ctx.fillStyle = MAINSPRING.dial; ctx.fill(); ink(ctx, 0.9)
  ctx.beginPath(); ctx.arc(cx - dr * 0.1, dy - dr * 0.1, dr * 0.62, 0, Math.PI * 2); ctx.fillStyle = MAINSPRING.dialGlow; ctx.fill()
  ctx.save()
  ctx.beginPath(); ctx.arc(cx, dy, dr, 0, Math.PI * 2); ctx.clip()
  ctx.fillStyle = 'rgba(20,16,70,0.18)'
  ctx.beginPath(); ctx.arc(cx + dr * 0.5, dy + dr * 0.5, dr, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.fillStyle = INK
  for (let i = 0; i < 12; i++) {                                    // ticks
    const a = i * Math.PI / 6
    const r0 = dr * (i % 3 === 0 ? 0.72 : 0.8)
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r0, dy + Math.sin(a) * r0, i % 3 === 0 ? 1.1 : 0.6, 0, Math.PI * 2); ctx.fill()
  }
  if (p.phase2) {                                                   // the glass cracked
    ctx.strokeStyle = 'rgba(28,18,48,0.6)'; ctx.lineWidth = 0.8
    ctx.beginPath(); ctx.moveTo(cx - dr * 0.7, dy - dr * 0.5); ctx.lineTo(cx - dr * 0.1, dy - dr * 0.1); ctx.lineTo(cx - dr * 0.3, dy + dr * 0.6); ctx.stroke()
  }
  // two eyes above the hub, looking the way it means to hop
  const eyeOpen = blink(time, 59) < 0.5
  for (const s of [-1, 1]) {
    const ex = cx + s * dr * 0.32 + p.f * 1, ey = dy - dr * 0.28
    if (eyeOpen) { ctx.beginPath(); ctx.ellipse(ex, ey, 1.6, 2.2, 0, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.fillRect(ex - 0.9, ey - 1.4, 0.8, 0.8) }
    else { ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ex - 1.6, ey); ctx.lineTo(ex + 1.6, ey); ctx.stroke() }
  }
  // the sweeping hand
  const sweepT = sweeping ? (p.t / (p.phase2 ? 2.2 : 3.0)) : time * 0.1
  const ha = -Math.PI / 2 + sweepT * Math.PI * 2
  ctx.strokeStyle = MAINSPRING.hand; ctx.lineWidth = 1.5; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(cx, dy); ctx.lineTo(cx + Math.cos(ha) * dr * 0.78, dy + Math.sin(ha) * dr * 0.78); ctx.stroke()
  ctx.beginPath(); ctx.arc(cx, dy, 1.6, 0, Math.PI * 2); ctx.fillStyle = MAINSPRING.brassShade; ctx.fill(); ink(ctx, 0.8)
  ctx.restore()
}

// ── the Weathercock ──────────────────────────────────────────

/** A tin weather-vane cockerel on an iron spindle with a cross of arms, a
 *  red comb and wattle, an ink eye and a tail of four golden arrow-feathers.
 *  It creaks round before each gust; open, it crows with its comb raised and
 *  its beak wide. */
function boss_weathercock(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: BossPose, time: number, pulse: number): void {
  const cx = x + w / 2, footY = y + h
  const turning = p.mode === 'turn'
  const strut = p.mode === 'strut'
  const turnK = turning ? Math.cos(Math.min(1, p.t / 0.8) * Math.PI) : 1
  const sx = p.f * (Math.abs(turnK) < 0.15 ? 0.15 * Math.sign(turnK || 1) : turnK)
  const rock = Math.sin(time * 3) * 0.04 + (p.wind !== 0 ? Math.sign(p.wind) * 0.06 : 0)
  // the spindle and its cross of arms
  if (!strut) {
    ctx.strokeStyle = INK; ctx.lineWidth = 4.4; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(cx, footY); ctx.lineTo(cx, y + h * 0.5); ctx.stroke()
    ctx.strokeStyle = WEATHERCOCK.spindle; ctx.lineWidth = 2.4; ctx.stroke()
    const ay = footY - h * 0.2
    ctx.strokeStyle = INK; ctx.lineWidth = 3.4
    ctx.beginPath(); ctx.moveTo(cx - w * 0.42, ay); ctx.lineTo(cx + w * 0.42, ay); ctx.stroke()
    ctx.strokeStyle = WEATHERCOCK.spindle; ctx.lineWidth = 1.6; ctx.stroke()
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * w * 0.42, ay, 2.2, 0, Math.PI * 2); ctx.fillStyle = WEATHERCOCK.tail; ctx.fill(); ink(ctx, 1) }
    ctx.beginPath(); ctx.arc(cx, ay, 2.6, 0, Math.PI * 2); ctx.fillStyle = WEATHERCOCK.spindle; ctx.fill(); ink(ctx, 1)
  }
  if (p.wind !== 0) {                                               // gust streaks
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = 'rgba(220,235,255,0.35)'
    ctx.lineWidth = 1.2
    for (let i = 0; i < 4; i++) {
      const k = (time * 1.8 + i / 4) % 1
      const gx = cx + Math.sign(p.wind) * (k - 0.5) * w * 1.6, gy = y + h * (0.2 + i * 0.15)
      ctx.beginPath(); ctx.moveTo(gx - Math.sign(p.wind) * 8, gy); ctx.quadraticCurveTo(gx, gy - 2, gx + Math.sign(p.wind) * 6, gy); ctx.stroke()
    }
    ctx.restore()
  }
  // the bird, turned by `sx`
  const by = strut ? footY - h * 0.42 : y + h * 0.34
  ctx.save()
  ctx.translate(cx, by)
  ctx.rotate(rock)
  ctx.scale(sx, 1)
  const S = w / 64
  if (strut) {                                                      // two tin legs to strut on
    const st = Math.sin(time * 9)
    for (const s of [-1, 1]) {
      ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(s * 3 * S, 8 * S); ctx.lineTo((s * 3 + st * s * 4) * S, h * 0.42); ctx.stroke()
      ctx.strokeStyle = WEATHERCOCK.tail; ctx.lineWidth = 1.6; ctx.stroke()
    }
  } else {                                                          // the bird's own short post
    ctx.strokeStyle = INK; ctx.lineWidth = 3.4
    ctx.beginPath(); ctx.moveTo(0, 6 * S); ctx.lineTo(0, 18 * S); ctx.stroke()
    ctx.strokeStyle = WEATHERCOCK.spindle; ctx.lineWidth = 1.8; ctx.stroke()
  }
  // the tail fan behind: four arrow-feathers, each a shaft ending in a barbed head
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI * (0.55 + i * 0.12) + (p.wind !== 0 ? Math.sin(time * 14 + i) * 0.05 : 0)
    const length = (24 - i * 2) * S
    ctx.save()
    ctx.translate(-10 * S, 0)
    ctx.rotate(a)
    ctx.beginPath()
    ctx.moveTo(0, -1.6 * S)
    ctx.lineTo(length * 0.62, -1.6 * S)
    ctx.lineTo(length * 0.55, -5.2 * S)
    ctx.lineTo(length, 0)
    ctx.lineTo(length * 0.55, 5.2 * S)
    ctx.lineTo(length * 0.62, 1.6 * S)
    ctx.lineTo(0, 1.6 * S)
    ctx.closePath()
    ctx.fillStyle = i % 2 === 0 ? WEATHERCOCK.tail : WEATHERCOCK.tailShade
    ctx.fill()
    ink(ctx, 1.2)
    ctx.fillStyle = 'rgba(255,255,255,0.3)'                         // a glint along the shaft
    ctx.fillRect(length * 0.1, -1 * S, length * 0.45, 0.8 * S)
    ctx.restore()
  }
  // the body: a plump tin breast, rivets along the seam
  const body = (): void => {
    ctx.beginPath()
    ctx.moveTo(-14 * S, -2 * S)
    ctx.bezierCurveTo(-14 * S, 10 * S, 10 * S, 12 * S, 14 * S, -2 * S)
    ctx.quadraticCurveTo(16 * S, -10 * S, 11 * S, -14 * S)
    ctx.quadraticCurveTo(4 * S, -6 * S, -4 * S, -6 * S)
    ctx.quadraticCurveTo(-12 * S, -6 * S, -14 * S, -2 * S)
    ctx.closePath()
  }
  cel(ctx, body, WEATHERCOCK.tin, WEATHERCOCK.tinShade, 8 * S, 8 * S, 12 * S, 8 * S)
  ctx.fillStyle = WEATHERCOCK.tinShade
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc((-10 + i * 5) * S, (3 + Math.sin(i) * 0.5) * S, 0.8, 0, Math.PI * 2); ctx.fill() }
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'                        // the tin's glint
  ctx.lineWidth = 1.5
  ctx.beginPath(); ctx.moveTo(-8 * S, -3 * S); ctx.quadraticCurveTo(0, -4 * S, 6 * S, -9 * S); ctx.stroke()
  if (p.phase2) {                                                   // a dent and a missing rivet
    ctx.strokeStyle = WEATHERCOCK.tinShade; ctx.lineWidth = 1.2
    ctx.beginPath(); ctx.arc(-2 * S, 6 * S, 3 * S, Math.PI * 1.1, Math.PI * 1.8); ctx.stroke()
  }
  // the head and neck
  const hx = 13 * S, hy = -17 * S
  ctx.beginPath(); ctx.arc(hx, hy, 5.2 * S, 0, Math.PI * 2)
  ctx.fillStyle = WEATHERCOCK.tin; ctx.fill(); ink(ctx, 1.3)
  // the comb: serrated, raised high when open
  const lift = p.open ? 1.6 : 1
  ctx.beginPath()
  ctx.moveTo(hx - 4 * S, hy - 3 * S)
  for (let i = 0; i < 4; i++) {
    ctx.lineTo(hx + (-3.5 + i * 2.6) * S, hy - (8 + (i === 1 ? 1.5 : 0)) * S * lift)
    ctx.lineTo(hx + (-2.2 + i * 2.6) * S, hy - 4.6 * S)
  }
  ctx.lineTo(hx + 4 * S, hy - 3 * S)
  ctx.closePath()
  if (p.open) glow(ctx, WEAK, hx, hy - 7 * S, 10 * S, 0.65 * pulse)
  ctx.fillStyle = p.open ? '#ff6a52' : WEATHERCOCK.comb
  ctx.fill(); ink(ctx, 1.2)
  // the beak, wide to crow
  const gape = p.open ? 0.5 + 0.2 * Math.sin(time * 12) : 0
  ctx.beginPath(); ctx.moveTo(hx + 4.4 * S, hy - 1.4 * S); ctx.lineTo(hx + 10 * S, hy - gape * 3 * S); ctx.lineTo(hx + 4.6 * S, hy + 0.6 * S); ctx.closePath()
  ctx.fillStyle = WEATHERCOCK.tail; ctx.fill(); ink(ctx, 1)
  if (gape > 0) {
    ctx.beginPath(); ctx.moveTo(hx + 4.6 * S, hy + 0.6 * S); ctx.lineTo(hx + 9 * S, hy + (1 + gape * 3) * S); ctx.lineTo(hx + 4.2 * S, hy + 2.2 * S); ctx.closePath()
    ctx.fillStyle = WEATHERCOCK.tailShade; ctx.fill(); ink(ctx, 1)
    ctx.save()                                                      // the crow: rings of sound
    ctx.strokeStyle = `rgba(255,236,180,${0.5 * pulse})`
    ctx.lineWidth = 1.2
    for (let i = 0; i < 2; i++) {
      const r = (6 + ((time * 14 + i * 5) % 10)) * S
      ctx.beginPath(); ctx.arc(hx + 10 * S, hy, r, -0.5, 0.5); ctx.stroke()
    }
    ctx.restore()
  }
  // the wattle and the eye
  ctx.beginPath(); ctx.ellipse(hx + 3.4 * S, hy + 4 * S, 1.6 * S, 2.6 * S, 0, 0, Math.PI * 2)
  ctx.fillStyle = WEATHERCOCK.comb; ctx.fill(); ink(ctx, 1)
  if (blink(time, 71) < 0.5 && !p.down) {                          // an ink eye with a tin glint
    ctx.beginPath(); ctx.arc(hx + 1.8 * S, hy - 1.4 * S, 1.4 * S, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill()
    ctx.fillStyle = '#ffffff'; ctx.fillRect(hx + 1.4 * S, hy - 2.2 * S, 0.9, 0.9)
  } else {
    ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx, hy - 1.4 * S); ctx.lineTo(hx + 3 * S, hy - 1.4 * S); ctx.stroke()
  }
  // a wing, folded or spread to rise
  const spread = p.mode === 'spread' || p.mode === 'rise' || p.flying ? 1 : 0
  ctx.save()
  ctx.translate(-2 * S, 0)
  ctx.rotate(-spread * 0.9)
  ctx.beginPath()
  ctx.moveTo(-6 * S, -2 * S)
  ctx.quadraticCurveTo(4 * S, -6 * S, 8 * S, 0)
  ctx.lineTo(4 * S, 2 * S); ctx.lineTo(6 * S, 4 * S); ctx.lineTo(0, 4 * S)
  ctx.quadraticCurveTo(-5 * S, 3 * S, -6 * S, -2 * S)
  ctx.closePath()
  ctx.fillStyle = WEATHERCOCK.tinShade; ctx.fill(); ink(ctx, 1.1)
  ctx.restore()
  ctx.restore()
}

// ── what a boss throws ───────────────────────────────────────

/** A coal, a spark or a tin feather in flight. */
export function actor_bossBolt(ctx: CanvasRenderingContext2D, bolt: BossBoltView, time: number, pulse: number): void {
  const { x, y } = bolt
  if (bolt.kind === 'coal') {
    glow(ctx, KILN_MOTHER.fire, x, y, 10, 0.5 * pulse)
    ctx.beginPath()
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + time * 4
      const r = 4.6 + (sol_hash(i * 5) - 0.5) * 1.8
      if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    }
    ctx.closePath()
    ctx.fillStyle = '#2a1a14'; ctx.fill(); ink(ctx, 1.1)
    ctx.fillStyle = KILN_MOTHER.fire
    ctx.beginPath(); ctx.arc(x - 1, y - 0.5, 1.8, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = KILN_MOTHER.core
    ctx.beginPath(); ctx.arc(x - 1.2, y - 0.8, 0.8, 0, Math.PI * 2); ctx.fill()
    return
  }
  if (bolt.kind === 'spark') {
    glow(ctx, '#fff2a8', x, y, 9, 0.6 * pulse)
    hexPath(ctx, x, y, 3.2, time * 12)
    ctx.fillStyle = '#fff6c0'; ctx.fill()
    ctx.strokeStyle = MAINSPRING.brass; ctx.lineWidth = 1; ctx.stroke()
    ctx.fillStyle = MAINSPRING.brass
    for (let i = 0; i < 3; i++) { const a = sol_hash(Math.floor(time * 30) + i) * Math.PI * 2; ctx.fillRect(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 1, 1) }
    return
  }
  // the feather, pointing along its flight
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.atan2(bolt.vy, bolt.vx) + Math.sin(time * 10) * 0.12)
  ctx.beginPath()
  ctx.moveTo(-6, 0)
  ctx.quadraticCurveTo(0, -3.4, 6, 0)
  ctx.quadraticCurveTo(0, 3.4, -6, 0)
  ctx.closePath()
  ctx.fillStyle = WEATHERCOCK.tin; ctx.fill(); ink(ctx, 1)
  ctx.strokeStyle = WEATHERCOCK.tinShade; ctx.lineWidth = 0.8
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(5, 0); ctx.stroke()
  ctx.fillStyle = WEATHERCOCK.tail
  ctx.beginPath(); ctx.arc(5, 0, 1.2, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

// ── portraits for the look view ──────────────────────────────

/** The look words a boss part may carry, each naming the boss it draws.
 *  The boss words themselves draw too. */
export const BOSS_LOOKS: Readonly<Record<string, string>> = {
  'old-taproot': 'taproot', 'mother-kiln': 'kiln-mother', 'saltjaw': 'saltjaw', 'mainspring': 'mainspring', 'weathercock': 'weathercock',
}

/** Each boss's box, in tiles (the engine's own sizes). */
const BOSS_BOX: Readonly<Record<string, readonly [number, number]>> = {
  'taproot': [2, 2], 'kiln-mother': [2, 3], 'saltjaw': [2, 2], 'mainspring': [1.5, 2], 'weathercock': [2, 2],
}

/** A boss in one of its looks, filling a `size` square: the look view's
 *  picture, its weak spot opening and shutting on `time`. An unknown look
 *  draws Old Taproot. */
export function drawBossPortrait(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void {
  const word = BOSS_LOOKS[look] ?? (look in BOSS_BOX ? look : 'taproot')
  const [bw, bh] = BOSS_BOX[word]!
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, size, size)
  ctx.clip()
  portraitBackdrop(ctx, size, '#3a2b30', '#140f16')
  const scale = size / (TILE * 3.6)
  ctx.translate(size / 2, size * 0.9)
  ctx.scale(scale, scale)
  const w = TILE * bw, h = TILE * bh
  const pose: BossPose = { f: 1, open: Math.sin(time * 1.2) > 0.3, phase2: false, down: false, mode: 'portrait', t: time % 3, armoured: false, flying: false, wind: 0 }
  contactShadow(ctx, 0, 0, w * 0.9)
  paintBoss(ctx, word, -w / 2, -h, w, h, pose, time, 1)
  ctx.restore()
}

// ── craft helpers ───────────────────────────────────────────

/** Ink the current path. */
function ink(ctx: CanvasRenderingContext2D, lw: number): void {
  ctx.strokeStyle = INK
  ctx.lineWidth = lw
  ctx.lineJoin = 'round'
  ctx.stroke()
}

/** The house body: a flat fill, one shade ellipse clipped inside, the ink line. */
function cel(ctx: CanvasRenderingContext2D, path: () => void, base: string, shade: string, sx: number, sy: number, srx: number, sry: number): void {
  path()
  ctx.fillStyle = base
  ctx.fill()
  ctx.save()
  path()
  ctx.clip()
  ctx.fillStyle = shade
  ctx.globalAlpha = 0.75
  ctx.beginPath(); ctx.ellipse(sx, sy, srx, sry, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  path()
  ink(ctx, 1.5)
}

/** A regular hexagon path. */
function hexPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number): void {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = rot - Math.PI / 2 + i * Math.PI / 3
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  ctx.closePath()
}
