// games/solomon/art/hero-sprite.ts
//
// Wren in a room: a short, sturdy apprentice wright in a rust hooded coat, a
// slate scarf whose tail trails behind her, a satchel on the hip, stout boots,
// and a lantern-wand held forward: a short staff topped with a small brass
// hexagon lantern. Drawn from the engine's state each frame in the house
// style: flat colour, one shade wedge low on the right, one highlight on the
// upper left, everything inside a fat ink line. Also here: her portraits for
// the look view, her plain outline (the echo wears it), and the hexagon
// fleck her wand throws. (The candles that count her lives are the HUD's.)

import { CAST_FLASH_T, MOVE_SPEED, TILE } from '../engine/constants.js'
import type { PlayerAnim } from '../engine/types.js'
import type { Cell } from '../rooms/room-format.js'
import { blink, contactShadow, easeOutBack, glow, rr, sol_hash, sol_hash2, sol_shade } from './palette.js'

// ── looks ────────────────────────────────────────────────────

/** Every colour Wren is drawn in. A look is one of these. */
export interface HeroLook {
  readonly coat: string; readonly coatShade: string; readonly lining: string
  readonly scarf: string; readonly scarfShade: string
  readonly trousers: string; readonly boot: string; readonly sole: string
  readonly skin: string; readonly cheek: string; readonly hair: string; readonly iris: string
  readonly staff: string; readonly brass: string; readonly brassShade: string
  readonly flame: string; readonly flameCore: string
  /** Brass buckles down the coat front (the Clockmaker's look). */
  readonly buckles: boolean
}

/** The house ink every outline is drawn in. */
const INK = '#1c1230'
/** The flame while she is hurt: it gutters blue. */
const FLAME_HURT = '#7fa8ff'
/** The flame when she wins: white. */
const FLAME_WIN = '#ffffff'
/** The warm light her lantern throws. */
const LANTERN_LIGHT = '#ffcf7a'
/** The cool light of a cast. */
const CAST_LIGHT = '#bfe9ff'
/** The satchel's leather and the belt's. */
const LEATHER = '#7a5330'
const BELT = '#3e2b1e'

/** Wren as she starts: rust coat, slate scarf, brass lantern. */
const WREN: HeroLook = {
  coat: '#c4572e', coatShade: '#8f3a1f', lining: '#e8b27a',
  scarf: '#4e6b7a', scarfShade: '#33505e',
  trousers: '#5a4636', boot: '#3b2a20', sole: '#d9c3a0',
  skin: '#f1c7a0', cheek: '#e89a86', hair: '#2e2a3a', iris: '#6b4a2e',
  staff: '#7a5230', brass: '#d9a441', brassShade: '#a3742a',
  flame: '#ffe08a', flameCore: '#fff6d6',
  buckles: false,
}

/** The look words a hero part may carry, each with its colours. The two
 *  besides `wren` are unlocked by whole keepsake sets. */
export const HERO_LOOKS: Readonly<Record<'wren' | 'kiln-red-scarf' | 'brass-buckled-coat', HeroLook>> = {
  'wren': WREN,
  'kiln-red-scarf': { ...WREN, scarf: '#b8432c', scarfShade: '#7e2a1b' },
  'brass-buckled-coat': { ...WREN, coat: '#5d6b3a', coatShade: '#3d4824', lining: '#d8c48a', buckles: true },
}

/** A look by its word; an unknown word draws Wren as she starts. */
export function heroLook(word: string): HeroLook {
  return (HERO_LOOKS as Readonly<Record<string, HeroLook>>)[word] ?? WREN
}

// ── timing of the beats (seconds) ────────────────────────────

/** The breath: a 2% squash on this cycle. */
const BREATH_CYCLE = 1.6
/** The flame flickers through three shapes at this rate. */
const FLICKER_RATE = 11
/** The scarf's idle sway cycle. */
const SCARF_SWAY_CYCLE = 2.3

// ── what the painter reads ──────────────────────────────────

/** What Wren is drawn from. The engine satisfies it; the look view makes
 *  one up. Every read past the body is optional. */
export interface HeroView {
  readonly player: { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly vx?: number; readonly vy?: number }
  readonly facing?: number
  readonly playerAnim?: PlayerAnim | string
  readonly ducking?: boolean
  readonly onGround?: boolean
  readonly walking?: boolean
  readonly conjureFlash?: number
  /** The cast under way lifts a stone (taps the wand down, the flame dips)
   *  instead of laying one (the lantern snaps through, the flame flares). */
  readonly castLift?: boolean
  readonly hurtFlash?: number
  readonly state?: string
  targetCell(): Cell
}

// ── Wren ─────────────────────────────────────────────────────

/** Draws Wren. `tail` is the spring her scarf tail rides on: the room's own
 *  by default, a caller's own to keep a second Wren from shaking the first,
 *  or null to hang the tail at rest (a portrait, a still). */
export function actor_wren(ctx: CanvasRenderingContext2D, e: HeroView, time: number, punchLand: number, punchHurt: number, look: HeroLook = WREN, tail: ScarfTail | null = ROOM_TAIL): void {
  const p = e.player
  const f = (e.facing ?? 1) >= 0 ? 1 : -1
  const out = e.state === 'dead' || e.state === 'gameover'
  const won = e.state === 'won' || e.state === 'complete'
  const anim: string = out ? 'duck' : e.playerAnim ?? 'idle'
  const w = p.w, h = p.h
  const cx = p.x + w / 2
  const footY = p.y + h
  const top = p.y
  const duck = out || !!e.ducking
  const grounded = out || !!e.onGround
  const vx = out ? 0 : p.vx ?? 0, vy = out ? 0 : p.vy ?? 0
  let speed01 = wren_clamp(Math.abs(vx) / MOVE_SPEED, 0, 1)
  if (anim === 'run' && e.walking && speed01 < 0.35) speed01 = 0.35

  const cj = e.conjureFlash ?? 0
  const casting = cj > 0 && !out
  const kf = casting ? Math.min(1, cj / CAST_FLASH_T) : 0
  const lifting = casting && !!e.castLift
  const wince = punchHurt > 0.25 || (e.hurtFlash ?? 0) > 0.2

  // the cell the wand points at: the cast line and the idle glance
  const tc = e.targetCell()
  const txW = tc.col * TILE + TILE / 2
  const tyW = tc.row * TILE + TILE / 2

  // the cast in two beats: the lantern draws back, then snaps through
  const pullT = casting ? (kf > 0.7 ? (1 - kf) / 0.3 : 1) : 0
  const castQ = casting && kf <= 0.7 ? easeOutBack(Math.min(1, (0.7 - kf) / 0.42)) : 0

  // volume-keeping squash, anchored at the feet
  let k = 0
  switch (anim) {
    case 'jump': k = Math.min(0.10, Math.max(0, -vy) / 2600); break
    case 'fall': k = Math.min(0.08, Math.max(0, vy) / 5600); break
    case 'land': k = -0.15 * punchLand; break
    case 'apex': k = 0.03; break
    case 'idle':
    case 'duck': k = out ? -0.06 : 0.02 * Math.sin(time * Math.PI * 2 / BREATH_CYCLE); break
    default: break
  }
  if (casting) k -= 0.05 * pullT * (1 - castQ)
  if (wince) k -= 0.2 * Math.min(1, punchHurt)
  const scaleY = Math.max(0.72, 1 + k)
  const scaleX = 1 / scaleY

  let rot = 0
  switch (anim) {
    case 'run': rot = f * 0.1 * speed01; break
    case 'duckWalk': rot = f * 0.06; break
    case 'skid': rot = -f * 0.16; break
    case 'jump': rot = f * 0.05; break
    case 'fall': rot = -f * 0.03; break
    default: break
  }
  if (casting) rot += f * 0.06 * castQ

  contactShadow(ctx, cx, footY, w * (grounded ? 1 : 0.7) * (1 + (1 - scaleY) * 0.8))

  // the scarf tail lags the body on a spring and streams behind a run
  const sway = anim === 'idle' ? Math.sin(time * Math.PI * 2 / SCARF_SWAY_CYCLE) : 0
  const tailX = out ? 0 : wren_clamp(-vx * 0.05, -6, 6) + sway
  const tailY = out ? 5 : wren_clamp(-vy * 0.012, -4.5, 4.5)
  if (tail) wren_tailSpring(tail, time, tailX, tailY)
  const tdx = tail ? tail.x : tailX, tdy = tail ? tail.y : tailY

  const jx = punchHurt > 0.01 ? (sol_hash(Math.floor(time * 60) | 0) - 0.5) * 2.2 * punchHurt : 0
  ctx.save()
  ctx.translate(cx + jx, footY)
  ctx.scale(scaleX, scaleY)
  ctx.rotate(rot)
  ctx.translate(-cx, -footY)

  // ── the skeleton ──
  const ph = p.x / 7                                              // stride phase: feet plant
  const stepA = Math.sin(ph)
  const cosA = Math.cos(ph)
  const striding = anim === 'run' || anim === 'duckWalk'
  const lift = grounded && striding ? Math.abs(cosA) * 1.1 * speed01 : 0
  const swayU = anim === 'idle' ? Math.sin(time * 0.7) * 0.5 : 0
  const ux = cx + swayU + (out ? f * 1.2 : 0)

  const rH = w * 0.39
  const headY = top + h * (duck ? (out ? 0.5 : 0.44) : 0.31) - lift
  const coatTop = headY + rH * 0.78
  const shW = w * 0.3
  const beltY = top + h * (duck ? 0.72 : 0.6) - lift * 0.8
  const hipY = footY - h * (duck ? 0.18 : 0.27)

  // ── legs and boots (the coat hangs over the thighs) ──
  const amp = (anim === 'duckWalk' ? 3.2 : 4.6) * speed01
  let fAx = cx - 4, fAy = footY, fAt = 0
  let fBx = cx + 4, fBy = footY, fBt = 0
  switch (anim) {
    case 'run':
    case 'duckWalk': {
      const liftA = Math.max(0, cosA) * 3.0 * speed01
      const liftB = Math.max(0, -cosA) * 3.0 * speed01
      fAx = cx - f * 1.4 + stepA * amp; fAy = footY - liftA; fAt = f * stepA * 0.18
      fBx = cx + f * 1.4 - stepA * amp; fBy = footY - liftB; fBt = -f * stepA * 0.18
      break
    }
    case 'skid':
      fAx = cx + f * 6.0; fAy = footY; fAt = -f * 0.3
      fBx = cx - f * 3.4; fBy = footY - 0.6; fBt = f * 0.12
      break
    case 'jump':
      fAx = cx - f * 0.6 - 3.2; fAy = footY - 4.6; fAt = f * 0.28
      fBx = cx + f * 1.2 + 2.6; fBy = footY - 2.8; fBt = f * 0.16
      break
    case 'apex':
      fAx = cx - 3.8; fAy = footY - 3.4; fAt = f * 0.2
      fBx = cx + 3.8; fBy = footY - 2.4; fBt = f * 0.12
      break
    case 'fall':
      fAx = cx - f * 3.6; fAy = footY - 3.6; fAt = -f * 0.15
      fBx = cx + f * 2.6; fBy = footY - 1.4; fBt = -f * 0.05
      break
    case 'land': {
      const wide = 4 + 2.4 * Math.min(1, punchLand)
      fAx = cx - wide; fBx = cx + wide
      break
    }
    case 'duck':
      if (out) { fAx = cx + f * 3.5; fBx = cx + f * 8; fAt = -f * 0.25; fBt = -f * 0.35 }   // sat down, boots out front
      else { fAx = cx - 4.8; fBx = cx + 4.8 }
      break
    default: break
  }
  const tuck = anim === 'jump' ? 2.6 : anim === 'apex' ? 1.6 : 0
  ctx.lineCap = 'round'
  for (const pass of [0, 1]) {                                    // ink under, cloth over
    ctx.strokeStyle = pass === 0 ? INK : look.trousers
    ctx.lineWidth = pass === 0 ? 5 : 3
    for (const [sx, fx, fy] of [[-1, fAx, fAy], [1, fBx, fBy]] as const) {
      ctx.beginPath()
      ctx.moveTo(cx + sx * f * 1.9, hipY)
      ctx.quadraticCurveTo((cx + sx * f * 1.9 + fx) / 2 + f * (1.4 + tuck), (hipY + fy) / 2 - 0.6, fx, fy - 1.6)
      ctx.stroke()
    }
  }
  wren_boot(ctx, fAx, fAy, f, fAt, look)
  wren_boot(ctx, fBx, fBy, f, fBt, look)

  // ── the far arm, behind the coat ──
  const shBX = ux - f * shW * 0.85
  const shBY = coatTop + 2.4
  let obx: number, oby: number, obow = -f * 2.0, fist = false
  switch (anim) {
    case 'run':
    case 'duckWalk': {
      const swing = -stepA * 3.9 * speed01
      obx = shBX - f * 1.2 + swing; oby = beltY + 1.6 - Math.abs(swing) * 0.35
      obow = -f * (2.2 + Math.abs(swing) * 0.3); fist = true
      break
    }
    case 'skid': obx = shBX - f * 4.6; oby = coatTop - 2.6; obow = -f * 2.8; break
    case 'jump': obx = shBX - f * 2.0; oby = beltY - 0.4; obow = -f * 2.4; fist = true; break
    case 'apex': obx = ux - f * (shW + 4.6); oby = shBY + 1.2; obow = -f * 1.2; break
    case 'fall': obx = ux - f * (shW + 3.4); oby = shBY - 1.8; obow = -f * 1.0; break
    case 'land': obx = ux - f * (shW + 3.2); oby = beltY + 3.4; obow = -f * 1.6; break
    case 'duck': obx = shBX - f * 1.4; oby = beltY + 2.6; obow = -f * 2.2; break
    default: obx = shBX - f * 1.6 + Math.sin(time * 2.6) * 0.3; oby = beltY + 2.8; break
  }
  wren_arm(ctx, shBX, shBY, obx, oby, obow, -0.18, look)
  wren_hand(ctx, obx, oby, fist, look)

  // ── the coat: hip length, a little flare, the front edge on the facing side ──
  const flare = wren_clamp(vx / MOVE_SPEED, -1, 1) * 2.2 + (anim === 'skid' ? f * 2.6 : 0)
  const hemY = Math.min(footY - 4, hipY + (duck ? 1.5 : 3.2)) + (anim === 'jump' ? -1.2 : 0)
  const hemW = w * 0.42 + (anim === 'fall' ? 1.6 : 0) + (anim === 'land' ? 1.4 * Math.min(1, punchLand) : 0)
  const scoop = (striding ? Math.sin(ph * 2) * 0.8 * speed01 : 0) + (anim === 'fall' ? -1.6 : 0)

  // the hood's back hangs behind the shoulders, so it goes down before the coat
  const hoodBack = (anim === 'jump' ? 1.8 : anim === 'apex' ? 1.1 : 0) + wren_clamp(-tdx * 0.12, -0.6, 1.2)
  wren_hoodBack(ctx, ux, headY, rH, f, hoodBack, out, look)

  ctx.fillStyle = look.coat
  wren_coatPath(ctx, cx, swayU, coatTop, shW, hemW, hemY, flare, scoop)
  ctx.fill()
  ctx.save()
  wren_coatPath(ctx, cx, swayU, coatTop, shW, hemW, hemY, flare, scoop)
  ctx.clip()
  const midY = (coatTop + hemY) / 2
  ctx.fillStyle = look.coatShade                                  // the shade wedge, lower right
  ctx.globalAlpha = 0.7
  ctx.beginPath()
  ctx.ellipse(cx + hemW * 1.0 + flare * 0.5, midY + 2, hemW * 0.9, (hemY - coatTop) * 0.95, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = 'rgba(255,255,255,0.26)'                      // the highlight, upper left
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(ux - shW + 1.6, coatTop + 3)
  ctx.quadraticCurveTo(ux - shW - 0.2 + flare * 0.3, midY, cx - hemW + flare + 2.6, hemY - 1.4)
  ctx.stroke()
  // the front edge and its lining, on the side she faces
  const edgeX = cx + f * (shW * 0.35)
  ctx.strokeStyle = look.lining
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(ux + f * shW * 0.25, coatTop + 2)
  ctx.quadraticCurveTo(edgeX + f * 0.8, midY, edgeX + f * 1.6 + flare * 0.6, hemY + 1)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(28,18,48,0.55)'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(ux + f * shW * 0.25 - f * 0.9, coatTop + 2)
  ctx.quadraticCurveTo(edgeX - f * 0.1, midY, edgeX + f * 0.7 + flare * 0.6, hemY + 1)
  ctx.stroke()
  // a deep hem band
  ctx.fillStyle = look.coatShade
  ctx.globalAlpha = 0.55
  ctx.beginPath()
  ctx.moveTo(cx - hemW + flare - 1, hemY - 1.6)
  ctx.quadraticCurveTo(cx + flare * 0.5, hemY + 0.4 + scoop, cx + hemW + flare + 1, hemY - 1.6)
  ctx.lineTo(cx + hemW + flare + 1, hemY + 3)
  ctx.lineTo(cx - hemW + flare - 1, hemY + 3)
  ctx.closePath()
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.restore()
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  wren_coatPath(ctx, cx, swayU, coatTop, shW, hemW, hemY, flare, scoop)
  ctx.stroke()

  // brass buckles down the front (one look wears them)
  if (look.buckles) {
    for (let i = 0; i < 3; i++) {
      const by = coatTop + 4 + i * (beltY - coatTop - 3) / 2.4
      const bx = edgeX - f * 0.4 + (i * 0.35) * f
      ctx.fillStyle = INK
      rr(ctx, bx - 1.6, by - 1, 3.2, 2.2, 0.6); ctx.fill()
      ctx.fillStyle = look.brass
      rr(ctx, bx - 1.1, by - 0.6, 2.2, 1.4, 0.4); ctx.fill()
    }
  }

  // the belt, with a small brass buckle
  const bw = shW + (hemW - shW) * wren_clamp((beltY - coatTop) / Math.max(1, hemY - coatTop), 0, 1)
  ctx.fillStyle = BELT
  rr(ctx, cx - bw * 0.98, beltY - 1.3, bw * 1.96, 2.6, 1)
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.8
  rr(ctx, cx - bw * 0.98, beltY - 1.3, bw * 1.96, 2.6, 1)
  ctx.stroke()
  const bkx = cx + f * bw * 0.35
  ctx.fillStyle = INK
  rr(ctx, bkx - 1.9, beltY - 1.8, 3.8, 3.6, 0.8); ctx.fill()
  ctx.fillStyle = look.brass
  rr(ctx, bkx - 1.3, beltY - 1.2, 2.6, 2.4, 0.5); ctx.fill()
  ctx.fillStyle = BELT
  ctx.fillRect(bkx - 0.5, beltY - 0.6, 1, 1.2)

  // the satchel strap over the facing shoulder, the bag on the far hip
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass === 0 ? INK : LEATHER
    ctx.lineWidth = pass === 0 ? 2.4 : 1.2
    ctx.beginPath()
    ctx.moveTo(ux + f * shW * 0.55, coatTop + 2)
    ctx.quadraticCurveTo(cx + f * 0.4, (coatTop + beltY) / 2 + 1, cx - f * bw * 0.75, beltY + 0.8)
    ctx.stroke()
  }
  const sx0 = cx - f * (bw * 0.78 + 1.4)
  const satchelSwing = striding ? Math.sin(ph) * 0.9 * speed01 : 0
  wren_satchel(ctx, sx0 + satchelSwing, beltY + 0.6, f, look)

  // the scarf's tail hangs down her back over the coat and streams behind a run
  wren_scarfTail(ctx, ux - f * shW * 0.5, coatTop + 1.6, f, tdx, tdy, speed01, out, time, look)

  // ── the face: gaze, blink, mood ──
  let lookX = f * 0.62, lookY = 0.10
  if (out) { lookX = f * 0.2; lookY = 0.7 }
  else if (casting) {
    const dxT = txW - ux, dyT = tyW - headY
    const dl = Math.hypot(dxT, dyT) || 1
    lookX = dxT / dl
    lookY = (dyT / dl) * 0.8
  } else if (anim === 'idle' || anim === 'duck') {
    const gz = sol_hash(Math.floor(time / 1.9) * 13 + 5)
    if (gz > 0.62) {                                              // sizing up the next stone
      const dxT = txW - ux, dyT = tyW - headY
      const dl = Math.hypot(dxT, dyT) || 1
      lookX = dxT / dl
      lookY = (dyT / dl) * 0.85
    } else if (gz < 0.16) { lookX = f * 0.25; lookY = -0.42 }     // a look at the ceiling
  } else if (anim === 'jump' || anim === 'apex') lookY = -0.25
  else if (anim === 'fall') lookY = 0.35

  const openK = wince ? 0 : out ? 0.35 : 1 - blink(time, 11)
  let mood = 0
  if (wince || anim === 'skid' || out) mood = 1
  else if (anim === 'land') mood = 3
  else if (anim === 'apex' || won) mood = won ? 0 : 2
  else if (casting) mood = 1
  let browK = 0
  if (wince || anim === 'skid' || casting) browK = 1
  else if (out) browK = -0.8
  else if (anim === 'run') browK = 0.7
  else if (anim === 'land') browK = 0.8
  else if (anim === 'apex') browK = -1
  else if (anim === 'fall') browK = -0.6
  else if (anim === 'jump') browK = -0.4

  wren_face(ctx, ux, headY, rH, f, lookX, lookY, openK, mood, browK, look)
  wren_hoodFront(ctx, ux, headY, rH, f, hoodBack, look)
  wren_scarfWrap(ctx, ux, coatTop, shW, f, look)                  // wrapped high under the chin

  // ── the wand arm on the facing side, and the lantern ──
  const shFX = ux + f * shW * 0.85
  const shFY = coatTop + 2.4
  let hwx: number, hwy: number, wbow = f * 1.9
  let wAng = f > 0 ? -0.62 : Math.PI + 0.62
  switch (anim) {
    case 'run':
    case 'duckWalk': {
      const swing = stepA * 2.8 * speed01
      hwx = shFX + f * 3.4 + swing; hwy = beltY - 0.6 - Math.abs(swing) * 0.2
      wAng += f * stepA * 0.1
      break
    }
    case 'skid': hwx = shFX + f * 5.0; hwy = coatTop - 1.8; wAng = f > 0 ? -1.1 : Math.PI + 1.1; break
    case 'jump': hwx = shFX + f * 2.2; hwy = beltY - 1.8; wAng = f > 0 ? -0.95 : Math.PI + 0.95; break
    case 'apex': hwx = ux + f * (shW + 4.8); hwy = shFY + 1.0; wAng = f > 0 ? -0.3 : Math.PI + 0.3; break
    case 'fall': hwx = shFX + f * 4.4; hwy = shFY - 2.4; wAng = f > 0 ? -1.0 : Math.PI + 1.0; break
    case 'land': hwx = ux + f * (shW + 3.4); hwy = beltY + 3.2; wAng = f > 0 ? -0.15 : Math.PI + 0.15; break
    case 'duck':
      if (out) { hwx = shFX + f * 3.4; hwy = beltY + 0.6; wAng = f > 0 ? 0.28 : Math.PI - 0.28 }   // the lantern lowered to the floor
      else { hwx = shFX + f * 2.6; hwy = beltY + 1.6 }
      break
    default: hwx = shFX + f * 3.2 + Math.sin(time * 2.6 + 0.9) * 0.25; hwy = beltY - 0.8; break
  }
  if (won) { hwx = ux + f * 1.5; hwy = top - 1; wAng = -Math.PI / 2 - f * 0.08; wbow = f * 2.6 }   // the lantern held overhead
  if (casting) {
    const aimA = Math.atan2(tyW - shFY, txW - shFX)
    const pullX = shFX - Math.cos(aimA) * 3.4, pullY = shFY + 2.6
    const pushX = shFX + Math.cos(aimA) * 10.2, pushY = shFY + Math.sin(aimA) * 10.2
    if (castQ <= 0) {
      hwx = wren_lerp(hwx, pullX, pullT)
      hwy = wren_lerp(hwy, pullY, pullT)
    } else {
      hwx = wren_lerp(pullX, pushX, castQ)
      hwy = wren_lerp(pullY, pushY, castQ)
    }
    wbow = f * (2.8 - 2.2 * Math.max(0, castQ))
    wAng = aimA - f * 0.9 * (1 - castQ)
    if (lifting) {                                                // lift: the wand taps down at the stone
      const down = f > 0 ? Math.PI / 2 - 0.45 : Math.PI / 2 + 0.45
      let turn = down - wAng
      while (turn > Math.PI) turn -= Math.PI * 2
      while (turn < -Math.PI) turn += Math.PI * 2
      wAng += turn * 0.75 * castQ
      hwy += 2.4 * castQ
    }
  }
  wren_arm(ctx, shFX, shFY, hwx, hwy, wbow, 0.02, look)
  const flame = won ? FLAME_WIN : punchHurt > 0.05 || wince ? FLAME_HURT : look.flame
  const flameK = out ? 0.18 : lifting ? 1 - (1 - kf) * 0.45 : casting ? 1 + (1 - kf) * 0.6 : won ? 1.5 : 1
  const lantern = wren_wand(ctx, hwx, hwy, wAng, flame, flameK, time, look)
  wren_hand(ctx, hwx, hwy, true, look)

  // ── hurt: a warm whitening pressed through the silhouette ──
  if (punchHurt > 0.01) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = Math.min(1, punchHurt) * 0.45
    ctx.fillStyle = '#ffcdb8'
    wren_coatPath(ctx, cx, swayU, coatTop, shW, hemW, hemY, flare, scoop)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(ux, headY, rH * 1.15, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()

  // ── light, blitted in world space so the squash never warps it ──
  const lw = wren_world(lantern[0], lantern[1], cx, footY, jx, scaleX, scaleY, rot)
  const flick = 0.85 + 0.15 * Math.sin(time * 9.1) + 0.06 * Math.sin(time * 23.7)
  if (!out) glow(ctx, won ? FLAME_WIN : LANTERN_LIGHT, lw[0], lw[1], won ? 26 : 13, (won ? 0.42 : 0.16) * flick)
  glow(ctx, flame, lw[0], lw[1], out ? 2 : 5.5, (out ? 0.18 : 0.32) * flick)

  if (casting) {
    const sparkR = castQ > 0 ? 6.5 + (1 - kf) * 17 : 3 + pullT * 3
    const sparkA = castQ > 0 ? 0.2 + 0.6 * kf : 0.3 * pullT
    glow(ctx, CAST_LIGHT, lw[0], lw[1], sparkR, sparkA)
    if (castQ > 0) {                                              // hexagon flecks fly toward the cell (lifting: out of it)
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 3; i++) {
        const jit = sol_hash2(i * 17 + 3, Math.floor(time * 24)) - 0.5
        const q = wren_clamp((0.24 + i * 0.27 + jit * 0.08) * castQ, 0, 1)
        const from = lifting ? [txW, tyW] : lw, to = lifting ? lw : [txW, tyW]
        const mx = from[0]! + (to[0]! - from[0]!) * q
        const my = from[1]! + (to[1]! - from[1]!) * q + jit * 2.4
        ctx.globalAlpha = (0.75 - i * 0.18) * Math.min(1, kf * 1.6)
        wren_spark(ctx, mx, my, 1.7 - i * 0.25, time * 2 + i, CAST_LIGHT)
      }
      ctx.restore()
    }
  }
}

// ── craft helpers ───────────────────────────────────────────

function wren_clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function wren_lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** Where a scarf tail hangs and how it is moving, and when it last moved
 *  (t < 0: not yet). One Wren on screen keeps one. */
export interface ScarfTail { x: number; y: number; vx: number; vy: number; t: number }

/** A scarf tail at rest, never yet moved. */
export function scarfTail(): ScarfTail { return { x: 0, y: 0, vx: 0, vy: 0, t: -1 } }

/** The room's Wren's scarf tail. */
const ROOM_TAIL: ScarfTail = scarfTail()

/** The scarf tail's spring: it follows its target a beat late. */
function wren_tailSpring(tail: ScarfTail, time: number, tx: number, ty: number): void {
  let dt = tail.t < 0 ? 0.016 : time - tail.t
  tail.t = time
  dt = wren_clamp(dt, 0.001, 0.05)
  const stiffness = 90, damping = 10
  tail.vx += (stiffness * (tx - tail.x) - damping * tail.vx) * dt
  tail.vy += (stiffness * (ty - tail.y) - damping * tail.vy) * dt
  tail.x = wren_clamp(tail.x + tail.vx * dt, -8, 8)
  tail.y = wren_clamp(tail.y + tail.vy * dt, -6, 7)
}

/** A point drawn inside the squash and lean, mapped back to world space, so
 *  the additive lights are blitted unsquashed. */
function wren_world(x: number, y: number, cx: number, footY: number, jx: number, sx: number, sy: number, rot: number): [number, number] {
  const lx = x - cx, ly = y - footY
  const c = Math.cos(rot), s = Math.sin(rot)
  return [cx + jx + (lx * c - ly * s) * sx, footY + (lx * s + ly * c) * sy]
}

/** A regular hexagon path, pointy side up, centred on (x, y). */
function wren_hexPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number): void {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = rot - Math.PI / 2 + i * Math.PI / 3
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/** A small hexagon fleck: the wand's cast sparks and the ward's mark.
 *  `outline` draws the ink edge under the fill. */
export function wren_spark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, color: string, outline = false): void {
  wren_hexPath(ctx, x, y, r, rot)
  if (outline) {
    ctx.strokeStyle = INK
    ctx.lineWidth = 1.4
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
  ctx.fillStyle = color
  ctx.fill()
  if (r > 2.2) {                                                   // the heart cell shows on a big one
    wren_hexPath(ctx, x, y, r * 0.45, rot)
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.fill()
  }
}

/** A stout boot: a rounded toe-forward shape, a pale sole, a gleam on the
 *  toe, inside the ink. Drawn facing +x, mirrored by `f`. */
function wren_boot(ctx: CanvasRenderingContext2D, x: number, y: number, f: number, tilt: number, look: HeroLook): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.scale(f, 1)
  const path = (): void => {
    ctx.beginPath()
    ctx.moveTo(-3.2, -5.2)
    ctx.lineTo(1.2, -5.2)
    ctx.quadraticCurveTo(1.6, -3.6, 3, -3.4)
    ctx.quadraticCurveTo(5.6, -3.2, 5.6, -1.4)
    ctx.quadraticCurveTo(5.6, 0, 4, 0)
    ctx.lineTo(-3.2, 0)
    ctx.quadraticCurveTo(-4.4, 0, -4.4, -1.2)
    ctx.lineTo(-4.4, -4.2)
    ctx.quadraticCurveTo(-4.4, -5.2, -3.2, -5.2)
    ctx.closePath()
  }
  path()
  ctx.fillStyle = look.boot
  ctx.fill()
  ctx.save()
  path()
  ctx.clip()
  ctx.fillStyle = look.sole
  ctx.fillRect(-5, -1.3, 11, 2)
  ctx.fillStyle = sol_shade(look.boot, 0.25)                       // the cuff fold
  ctx.fillRect(-5, -5.4, 7, 1.2)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.beginPath()
  ctx.ellipse(3, -2.6, 1.4, 0.7, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  path()
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.3
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}

/** A mitten hand: ink under, skin over, the thumb a bump on top. */
function wren_hand(ctx: CanvasRenderingContext2D, x: number, y: number, fist: boolean, look: HeroLook): void {
  const r = fist ? 2.4 : 2.2
  const tx = x - 1.3, ty = y - 1.7, tr = fist ? 1.0 : 1.2
  ctx.fillStyle = INK
  ctx.beginPath()
  ctx.arc(x, y, r + 1.1, 0, Math.PI * 2)
  ctx.arc(tx, ty, tr + 1.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = look.skin
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(tx, ty, tr, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(120,60,50,0.28)'
  ctx.beginPath()
  ctx.arc(x + 0.5, y + 0.7, r * 0.7, 0, Math.PI * 2)
  ctx.fill()
}

/** A sleeve from shoulder to hand, bowed at the elbow, with a turned-back
 *  cuff in the lining colour. */
function wren_arm(ctx: CanvasRenderingContext2D, sx0: number, sy0: number, hx: number, hy: number, bow: number, tone: number, look: HeroLook): void {
  const mx = (sx0 + hx) / 2, my = (sy0 + hy) / 2
  const dx = hx - sx0, dy = hy - sy0
  const length = Math.hypot(dx, dy) || 1
  const px = -dy / length, py = dx / length
  const ex = mx + px * bow, ey = my + py * bow
  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = INK
  ctx.lineWidth = 5.8
  ctx.beginPath()
  ctx.moveTo(sx0, sy0)
  ctx.quadraticCurveTo(ex, ey, hx, hy)
  ctx.stroke()
  ctx.strokeStyle = sol_shade(look.coat, tone)
  ctx.lineWidth = 3.6
  ctx.beginPath()
  ctx.moveTo(sx0, sy0)
  ctx.quadraticCurveTo(ex, ey, hx, hy)
  ctx.stroke()
  const t = 0.78, u = 1 - t
  const cxp = u * u * sx0 + 2 * u * t * ex + t * t * hx
  const cyp = u * u * sy0 + 2 * u * t * ey + t * t * hy
  ctx.strokeStyle = sol_shade(look.lining, tone)
  ctx.lineWidth = 3.8
  ctx.beginPath()
  ctx.moveTo(cxp, cyp)
  ctx.lineTo(cxp + (hx - cxp) * 0.5, cyp + (hy - cyp) * 0.5)
  ctx.stroke()
  ctx.restore()
}

/** The coat's outline: rounded shoulders, sides that flare a little to a hip
 *  hem. `shx` moves only the shoulders, so the hem stays over the feet. */
function wren_coatPath(ctx: CanvasRenderingContext2D, cx: number, shx: number, coatTop: number, shW: number, hemW: number, hemY: number, flare: number, scoop: number): void {
  const midY = (coatTop + hemY) / 2
  ctx.beginPath()
  ctx.moveTo(cx + shx - shW, coatTop + 2)
  ctx.quadraticCurveTo(cx + shx, coatTop - 1.8, cx + shx + shW, coatTop + 2)
  ctx.quadraticCurveTo(cx + shx + shW + 0.8 + flare * 0.3, midY, cx + hemW + flare, hemY)
  ctx.quadraticCurveTo(cx + flare * 0.5, hemY + 1.8 + scoop, cx - hemW + flare, hemY)
  ctx.quadraticCurveTo(cx + shx - shW - 0.8 + flare * 0.3, midY, cx + shx - shW, coatTop + 2)
  ctx.closePath()
}

/** The satchel on the far hip: a flap bag with a brass stud. */
function wren_satchel(ctx: CanvasRenderingContext2D, x: number, y: number, f: number, look: HeroLook): void {
  const w = 6.2, h = 5
  ctx.fillStyle = LEATHER
  rr(ctx, x - w / 2, y, w, h, 1.6); ctx.fill()
  ctx.fillStyle = sol_shade(LEATHER, -0.3)
  rr(ctx, x - w / 2 + (f > 0 ? 0 : w * 0.45), y + 0.4, w * 0.55, h - 0.4, 1.4); ctx.fill()
  ctx.fillStyle = sol_shade(LEATHER, 0.18)                         // the flap
  ctx.beginPath()
  ctx.moveTo(x - w / 2, y + 0.4)
  ctx.lineTo(x + w / 2, y + 0.4)
  ctx.quadraticCurveTo(x + w / 2, y + 2.8, x, y + 2.9)
  ctx.quadraticCurveTo(x - w / 2, y + 2.8, x - w / 2, y + 0.4)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.9
  ctx.stroke()
  rr(ctx, x - w / 2, y, w, h, 1.6)
  ctx.stroke()
  ctx.fillStyle = look.brass
  ctx.beginPath(); ctx.arc(x, y + 2.6, 0.75, 0, Math.PI * 2); ctx.fill()
}

/** The scarf where it wraps the neck: a thick band over the collar. */
function wren_scarfWrap(ctx: CanvasRenderingContext2D, ux: number, coatTop: number, shW: number, f: number, look: HeroLook): void {
  const path = (): void => {
    ctx.beginPath()
    ctx.moveTo(ux - shW * 0.95, coatTop + 0.6)
    ctx.quadraticCurveTo(ux, coatTop - 1.8, ux + shW * 0.95, coatTop + 0.6)
    ctx.quadraticCurveTo(ux + shW * 1.0, coatTop + 3.2, ux + shW * 0.7, coatTop + 3.6)
    ctx.quadraticCurveTo(ux, coatTop + 4.8, ux - shW * 0.7, coatTop + 3.6)
    ctx.quadraticCurveTo(ux - shW * 1.0, coatTop + 3.2, ux - shW * 0.95, coatTop + 0.6)
    ctx.closePath()
  }
  path()
  ctx.fillStyle = look.scarf
  ctx.fill()
  ctx.save()
  path()
  ctx.clip()
  ctx.fillStyle = look.scarfShade                                 // shade on the lower right
  ctx.beginPath()
  ctx.ellipse(ux + shW * 0.7, coatTop + 4.6, shW * 0.9, 2.6, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'                       // a knit ridge in the light
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(ux - shW * 0.75, coatTop + 1.1)
  ctx.quadraticCurveTo(ux - f * 0.5, coatTop - 0.6, ux + shW * 0.2, coatTop + 0.4)
  ctx.stroke()
  ctx.restore()
  path()
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.2
  ctx.lineJoin = 'round'
  ctx.stroke()
}

/** The scarf's long tail: two lengths that trail behind her on the spring,
 *  ending in a short fringe. It hangs straight down when her candle is out. */
function wren_scarfTail(ctx: CanvasRenderingContext2D, x: number, y: number, f: number, tdx: number, tdy: number, speed01: number, out: boolean, time: number, look: HeroLook): void {
  // sitting, the tail slumps down her back and comes to rest on the floor behind her
  const reach = out ? 3.5 : 5.5 + speed01 * 5
  const ripple = out ? 0 : Math.sin(time * 7.3) * (0.4 + speed01 * 0.8)
  const dx = out ? 0 : tdx, dy = out ? 0 : tdy
  const midX = x - f * reach * 0.55 + dx * 0.45
  const midY = y + (out ? 4 : 4.5) + dy * 0.4 + ripple * 0.5
  const tipX = x - f * reach + dx
  const tipY = y + (out ? 6.5 : 8.5 - speed01 * 3) + dy + ripple
  const width = 3.8
  // a ribbon: one edge along the curve, the other offset beneath it
  const edge = (off: number): [number, number][] => [
    [x, y - width / 2 + off],
    [midX, midY - width / 2 + off * 0.9],
    [tipX, tipY - width / 2 + off * 0.8],
  ]
  const a = edge(0), b = edge(width)
  const path = (): void => {
    ctx.beginPath()
    ctx.moveTo(a[0][0], a[0][1])
    ctx.quadraticCurveTo(a[1][0], a[1][1], a[2][0], a[2][1])
    ctx.lineTo(b[2][0], b[2][1])
    ctx.quadraticCurveTo(b[1][0], b[1][1], b[0][0], b[0][1])
    ctx.closePath()
  }
  path()
  ctx.fillStyle = look.scarf
  ctx.fill()
  ctx.save()
  path()
  ctx.clip()
  ctx.strokeStyle = look.scarfShade                               // the underside
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(b[0][0], b[0][1])
  ctx.quadraticCurveTo(b[1][0], b[1][1], b[2][0], b[2][1])
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'                      // two knit bands across it
  ctx.lineWidth = 0.8
  for (const t of [0.45, 0.75]) {
    const qx = (1 - t) * (1 - t) * a[0][0] + 2 * (1 - t) * t * a[1][0] + t * t * a[2][0]
    const qy = (1 - t) * (1 - t) * a[0][1] + 2 * (1 - t) * t * a[1][1] + t * t * a[2][1]
    ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx + f * 0.4, qy + width); ctx.stroke()
  }
  ctx.restore()
  path()
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.2
  ctx.lineJoin = 'round'
  ctx.stroke()
  // the fringe
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.6
  ctx.lineCap = 'round'
  const fx = a[2][0], fy = a[2][1]
  for (let i = 0; i < 3; i++) {
    const oy = fy + 0.6 + i * (width / 2.6)
    ctx.beginPath(); ctx.moveTo(fx, oy); ctx.lineTo(fx - f * 1.8 + tdx * 0.05, oy + 0.8); ctx.stroke()
  }
  ctx.strokeStyle = look.scarf
  ctx.lineWidth = 0.7
  for (let i = 0; i < 3; i++) {
    const oy = fy + 0.6 + i * (width / 2.6)
    ctx.beginPath(); ctx.moveTo(fx, oy); ctx.lineTo(fx - f * 1.6 + tdx * 0.05, oy + 0.7); ctx.stroke()
  }
}

/** The hood seen from behind the face: a round cowl with no brim and no
 *  point, falling to the shoulders. `back` blows it back on a jump. Drawn
 *  facing +x and mirrored by `f`. */
function wren_hoodBack(ctx: CanvasRenderingContext2D, ux: number, headY: number, rH: number, f: number, back: number, out: boolean, look: HeroLook): void {
  ctx.save()
  ctx.translate(ux, headY)
  ctx.scale(f, 1)
  const r = rH * 1.16
  const sag = out ? rH * 0.25 : 0
  const path = (): void => {
    ctx.beginPath()
    ctx.moveTo(rH * 0.55, -r * 0.86 + sag)
    ctx.bezierCurveTo(rH * 0.1, -r * 1.12 + sag, -r * 0.8 - back, -r * 1.05 + sag, -r * 1.06 - back, -r * 0.2 + sag)
    ctx.bezierCurveTo(-r * 1.22 - back * 1.2, r * 0.5, -rH * 1.1 - back, rH * 1.15, -rH * 0.55, rH * 1.08)
    ctx.lineTo(rH * 0.3, rH * 0.95)
    ctx.closePath()
  }
  path()
  ctx.fillStyle = look.coat
  ctx.fill()
  ctx.save()
  path()
  ctx.clip()
  ctx.fillStyle = look.coatShade                                  // the cowl's shade, low behind
  ctx.globalAlpha = 0.75
  ctx.beginPath()
  ctx.ellipse(-rH * 0.2, rH * 1.05, rH * 1.3, rH * 0.7, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'                      // light along the crown
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(rH * 0.2, -r * 0.92 + sag)
  ctx.quadraticCurveTo(-r * 0.5 - back * 0.5, -r * 1.02 + sag, -r * 0.88 - back, -r * 0.4 + sag)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(28,18,48,0.35)'                         // one seam down the back
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(-r * 0.3, -r * 1.0 + sag)
  ctx.quadraticCurveTo(-r * 0.9 - back, -r * 0.1, -rH * 0.9 - back * 0.6, rH * 0.9)
  ctx.stroke()
  ctx.restore()
  path()
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}

/** The hood over the head, drawn after the face: it covers the crown, the
 *  ear and the back of the head, and leaves a round opening for the face,
 *  edged with the warm lining. A short dark fringe shows under the brow. */
function wren_hoodFront(ctx: CanvasRenderingContext2D, ux: number, headY: number, rH: number, f: number, back: number, look: HeroLook): void {
  ctx.save()
  ctx.translate(ux, headY)
  ctx.scale(f, 1)
  const ox = -rH * 0.14 - back * 0.5, oy = -rH * 0.12, R = rH * 1.2
  const fx = rH * 0.3, fy = rH * 0.16, fr = rH * 0.84
  // the fringe, under the brow edge of the opening
  ctx.save()
  ctx.beginPath(); ctx.arc(fx, fy, fr, 0, Math.PI * 2); ctx.clip()
  ctx.fillStyle = look.hair
  ctx.beginPath()
  ctx.moveTo(-rH * 0.7, -rH * 0.9)
  ctx.lineTo(rH * 1.2, -rH * 0.9)
  ctx.lineTo(rH * 1.2, -rH * 0.8)
  ctx.lineTo(rH * 0.86, -rH * 0.74)
  ctx.lineTo(rH * 0.68, -rH * 0.62)
  ctx.lineTo(rH * 0.5, -rH * 0.76)
  ctx.lineTo(rH * 0.3, -rH * 0.6)
  ctx.lineTo(rH * 0.1, -rH * 0.74)
  ctx.lineTo(-rH * 0.12, -rH * 0.64)
  ctx.lineTo(-rH * 0.7, -rH * 0.72)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.8
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
  // the hood: the big round shell, less the face opening
  const shell = (): void => {
    ctx.beginPath()
    ctx.arc(ox, oy, R, 0, Math.PI * 2)
  }
  const around = (grow: number): void => {
    ctx.beginPath()
    ctx.rect(-R * 3, -R * 3, R * 6, R * 6)
    ctx.moveTo(fx + fr + grow, fy)
    ctx.arc(fx, fy, fr + grow, 0, Math.PI * 2, true)
  }
  ctx.save()
  shell()
  ctx.clip()
  around(0)
  ctx.clip('evenodd')
  ctx.fillStyle = look.coat
  ctx.fillRect(-R * 3, -R * 3, R * 6, R * 6)
  ctx.fillStyle = look.coatShade                                  // shade low behind the face
  ctx.globalAlpha = 0.7
  ctx.beginPath()
  ctx.ellipse(ox - R * 0.15, oy + R * 0.95, R * 0.95, R * 0.55, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'                       // light on the crown
  ctx.lineWidth = 1.5
  ctx.beginPath(); ctx.arc(ox, oy, R - 1.4, -Math.PI * 0.55, -Math.PI * 0.92, true); ctx.stroke()
  ctx.strokeStyle = 'rgba(28,18,48,0.35)'                         // the seam over the crown
  ctx.lineWidth = 0.8
  ctx.beginPath(); ctx.arc(fx - rH * 0.35, fy + rH * 0.1, fr + rH * 0.55, -Math.PI * 0.62, -Math.PI * 0.95, true); ctx.stroke()
  ctx.restore()
  // the lining round the opening, inside the shell
  ctx.save()
  shell()
  ctx.clip()
  ctx.strokeStyle = INK
  ctx.lineWidth = 3.2
  ctx.beginPath(); ctx.arc(fx, fy, fr + 0.4, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = look.lining
  ctx.lineWidth = 1.6
  ctx.beginPath(); ctx.arc(fx, fy, fr + 0.4, 0, Math.PI * 2); ctx.stroke()
  ctx.restore()
  // the shell's own ink edge, only where it is not the face opening
  ctx.save()
  around(1.2)
  ctx.clip('evenodd')
  shell()
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.restore()
  ctx.restore()
}

/** Head and face: flat skin, a shade crescent low on the right, rosy
 *  cheeks, two big eyes in three-quarter view, brows, a button nose, and a
 *  mouth by mood (0 soft, 1 grim, 2 "oh", 3 gritted). */
function wren_face(ctx: CanvasRenderingContext2D, cx: number, hy: number, rH: number, f: number, lookX: number, lookY: number, openK: number, mood: number, browK: number, look: HeroLook): void {
  ctx.fillStyle = look.skin
  ctx.beginPath()
  ctx.arc(cx, hy, rH, 0, Math.PI * 2)
  ctx.fill()
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, hy, rH, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = 'rgba(150,70,60,0.22)'
  ctx.beginPath()
  ctx.arc(cx + rH * 0.55, hy + rH * 0.45, rH * 1.0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.20)'
  ctx.beginPath()
  ctx.ellipse(cx - rH * 0.42, hy - rH * 0.5, rH * 0.32, rH * 0.18, -0.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(cx, hy, rH, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = look.cheek
  ctx.globalAlpha = 0.6
  ctx.beginPath()
  ctx.ellipse(cx + f * rH * 0.62, hy + rH * 0.36, 1.9, 1.3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(cx - f * rH * 0.18, hy + rH * 0.42, 1.5, 1.1, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  const ey = hy - rH * 0.02
  const eyes: [number, number, number][] = [
    [cx + f * rH * 0.46, 2.4, 2.9],                                // the near eye: x, rx, ry
    [cx - f * rH * 0.08, 1.8, 2.5],                                // the far eye
  ]
  for (const [ex, rx, ry] of eyes) {
    const near = ex === eyes[0][0]
    if (openK > 0.18) {
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.ellipse(ex, ey, rx, ry * openK, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(28,18,48,0.45)'
      ctx.lineWidth = 0.6
      ctx.beginPath()
      ctx.ellipse(ex, ey, rx, ry * openK, 0, Math.PI * 0.1, Math.PI * 0.9)
      ctx.stroke()
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(ex, ey, rx, ry * openK, 0, 0, Math.PI * 2)
      ctx.clip()
      const ix = ex + lookX * rx * 0.42, iy = ey + lookY * ry * 0.4
      const ir = rx * 0.64
      ctx.fillStyle = look.iris
      ctx.beginPath()
      ctx.arc(ix, iy, ir, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = INK
      ctx.beginPath()
      ctx.arc(ix + lookX * 0.15, iy + lookY * 0.15, ir * 0.56, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'                                    // a big catchlight and a pin
      ctx.beginPath()
      ctx.arc(ix - ir * 0.38, iy - ir * 0.42, ir * 0.36, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(ix + ir * 0.34, iy + ir * 0.36, ir * 0.14, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      ctx.strokeStyle = INK                                        // the upper lid's weight
      ctx.lineWidth = 1.5
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.ellipse(ex, ey, rx, ry * openK, 0, Math.PI * 1.02, Math.PI * 1.98)
      ctx.stroke()
      if (near) {                                                  // a lash flick at the outer corner
        ctx.lineWidth = 0.9
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(ex + f * rx * 0.9, ey - ry * openK * 0.45)
        ctx.lineTo(ex + f * (rx + 1.1), ey - ry * openK * 0.75)
        ctx.stroke()
      }
    } else {
      ctx.strokeStyle = INK
      ctx.lineWidth = 1.3
      ctx.lineCap = 'round'
      ctx.beginPath()
      if (mood === 1) {                                            // screwed shut
        ctx.moveTo(ex - rx, ey + 0.9)
        ctx.quadraticCurveTo(ex, ey - 1.4, ex + rx, ey + 0.9)
      } else {                                                     // a happy blink
        ctx.moveTo(ex - rx, ey - 0.2)
        ctx.quadraticCurveTo(ex, ey + 1.6, ex + rx, ey - 0.2)
      }
      ctx.stroke()
    }
  }
  const raise = Math.max(0, -browK) * 1.2
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  for (const [ex, rx] of eyes) {
    const inner = ex + f * rx * 0.9, outer = ex - f * rx * 0.9
    const by = ey - 3.4 - raise
    ctx.beginPath()
    ctx.moveTo(outer, by - browK * 0.4)
    ctx.quadraticCurveTo(ex, by - 1.1 + browK * 0.6, inner, by + browK * 1.2)
    ctx.stroke()
  }
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.1
  const nx = cx + f * rH * 0.72, ny = hy + rH * 0.14
  ctx.beginPath()
  ctx.moveTo(nx, ny)
  ctx.quadraticCurveTo(nx + f * 2.2, ny + 0.6, nx + f * 0.5, ny + 2.2)
  ctx.stroke()
  const mxp = cx + f * rH * 0.3
  const myp = hy + rH * 0.56
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.2
  if (mood === 1) {
    ctx.beginPath()
    ctx.moveTo(mxp - 2.4, myp + 0.6)
    ctx.quadraticCurveTo(mxp + f * 0.2, myp - 1.0, mxp + 2.4, myp + 0.6)
    ctx.stroke()
  } else if (mood === 2) {
    ctx.fillStyle = '#4a1a1c'
    ctx.beginPath()
    ctx.ellipse(mxp, myp + 0.3, 1.5, 2.0, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  } else if (mood === 3) {
    ctx.fillStyle = '#4a1a1c'
    rr(ctx, mxp - 2.6, myp - 0.9, 5.2, 2.1, 0.8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fff4e0'
    ctx.fillRect(mxp - 2.0, myp - 0.4, 4.0, 1.0)
  } else {
    ctx.beginPath()
    ctx.moveTo(mxp - 2.4, myp - 0.5)
    ctx.quadraticCurveTo(mxp + f * 0.3, myp + 1.7, mxp + 2.5, myp - 0.7)
    ctx.stroke()
  }
}

/** The lantern-wand: a worn wooden staff held from the hand, with a small
 *  brass hexagon lantern at its head that always hangs level. Returns the
 *  flame's centre, where the light is blitted. */
function wren_wand(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, flame: string, flameK: number, time: number, look: HeroLook): [number, number] {
  const length = 10.5
  const dx = Math.cos(ang), dy = Math.sin(ang)
  const tx = x + dx * length, ty = y + dy * length
  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = INK
  ctx.lineWidth = 3.6
  ctx.beginPath()
  ctx.moveTo(x - dx * 3.2, y - dy * 3.2)                           // the butt shows past the grip
  ctx.lineTo(tx, ty)
  ctx.stroke()
  ctx.strokeStyle = look.staff
  ctx.lineWidth = 2.0
  ctx.beginPath()
  ctx.moveTo(x - dx * 3.2, y - dy * 3.2)
  ctx.lineTo(tx, ty)
  ctx.stroke()
  ctx.strokeStyle = sol_shade(look.staff, 0.35)                    // the worn bright edge
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(x + dx * length * 0.3 - dy * 0.5, y + dy * length * 0.3 + dx * 0.5 - 0.5)
  ctx.lineTo(tx - dy * 0.5, ty + dx * 0.5 - 0.5)
  ctx.stroke()
  ctx.restore()
  return wren_lantern(ctx, tx, ty, flame, flameK, time, look)
}

/** The brass hexagon lantern itself, its hook on (x, y): a ring and cap on
 *  top, a cage of six sides with two bars, the flame inside. */
function wren_lantern(ctx: CanvasRenderingContext2D, x: number, y: number, flame: string, flameK: number, time: number, look: HeroLook): [number, number] {
  const r = 3.3
  const cy = y + r * 0.9
  ctx.save()
  // the ring it hangs by
  ctx.strokeStyle = INK
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(x, y - 0.6, 1.2, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = look.brass
  ctx.lineWidth = 0.9
  ctx.beginPath(); ctx.arc(x, y - 0.6, 1.2, 0, Math.PI * 2); ctx.stroke()
  // the glass behind the bars: warm when lit
  wren_hexPath(ctx, x, cy, r, 0)
  ctx.fillStyle = 'rgba(255,214,140,0.35)'
  ctx.fill()
  // the flame: three shapes in turn
  const frame = Math.floor(time * FLICKER_RATE) % 3
  const fh = (2.6 + frame * 0.45) * flameK
  const lean = (frame - 1) * 0.35
  ctx.fillStyle = flame
  ctx.beginPath()
  ctx.moveTo(x - 1.3 * Math.min(1.3, flameK), cy + 1.4)
  ctx.quadraticCurveTo(x - 1.4 * Math.min(1.3, flameK), cy - fh * 0.3, x + lean, cy + 1.4 - fh - 0.6)
  ctx.quadraticCurveTo(x + 1.4 * Math.min(1.3, flameK), cy - fh * 0.3, x + 1.3 * Math.min(1.3, flameK), cy + 1.4)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = flame === look.flame ? look.flameCore : '#ffffff'
  ctx.beginPath()
  ctx.ellipse(x + lean * 0.4, cy + 0.6, 0.6 * Math.min(1.3, flameK), Math.max(0.3, fh * 0.32), 0, 0, Math.PI * 2)
  ctx.fill()
  // the cage: six sides, a dark shade side, two bars, the cap
  wren_hexPath(ctx, x, cy, r, 0)
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.2
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.strokeStyle = look.brass
  ctx.lineWidth = 1.1
  ctx.stroke()
  ctx.strokeStyle = look.brassShade
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(x - r * 0.42, cy - r * 0.78); ctx.lineTo(x - r * 0.42, cy + r * 0.78)
  ctx.moveTo(x + r * 0.42, cy - r * 0.78); ctx.lineTo(x + r * 0.42, cy + r * 0.78)
  ctx.stroke()
  ctx.fillStyle = INK
  rr(ctx, x - 2.1, cy - r - 1.5, 4.2, 1.9, 0.8); ctx.fill()
  ctx.fillStyle = look.brass
  rr(ctx, x - 1.5, cy - r - 1.1, 3, 1.1, 0.5); ctx.fill()
  ctx.fillStyle = look.brassShade
  ctx.fillRect(x - 1.2, cy + r - 0.2, 2.4, 0.9)
  ctx.fillStyle = 'rgba(255,255,255,0.7)'                         // one glint on the brass
  ctx.fillRect(x - r * 0.75, cy - r * 0.35, 0.8, 0.8)
  ctx.restore()
  return [x, cy]
}

// ── her outline, for the echo ────────────────────────────────

/** Wren's plain outline as one path, standing in a `w` × `h` box with her
 *  feet at (cx, footY), facing `f`: hood, coat, boots and the lantern held
 *  forward. `stride` (-1..1) parts the boots. The echo fills it pale. */
export function wren_outline(ctx: CanvasRenderingContext2D, cx: number, footY: number, w: number, h: number, f: number, stride: number): void {
  const sx = w / 22.4, sy = h / 32
  const X = (u: number): number => cx + f * u * sx
  const Y = (v: number): number => footY - v * sy
  ctx.beginPath()
  // the hood and head, a round cowl
  ctx.moveTo(X(5.2), Y(23.5))
  ctx.bezierCurveTo(X(6.4), Y(31.6), X(-6.6), Y(33.4), X(-8.6), Y(24.6))
  ctx.bezierCurveTo(X(-9.4), Y(21), X(-8.2), Y(18.8), X(-6.8), Y(18.4))
  // the scarf tail behind
  ctx.lineTo(X(-11.6), Y(14.6))
  ctx.lineTo(X(-10.4), Y(13.2))
  ctx.lineTo(X(-6.4), Y(15.4))
  // the coat's back and hem
  ctx.quadraticCurveTo(X(-8), Y(12), X(-8.6), Y(8.6))
  ctx.lineTo(X(-4.4 - stride * 2), Y(8.2))
  // the back boot
  ctx.lineTo(X(-4.6 - stride * 3), Y(0))
  ctx.lineTo(X(0.8 - stride * 3), Y(0))
  ctx.lineTo(X(0.4 - stride * 2), Y(7.6))
  // the front boot
  ctx.lineTo(X(1.2 + stride * 2), Y(7.6))
  ctx.lineTo(X(1 + stride * 3), Y(0))
  ctx.lineTo(X(7.6 + stride * 3), Y(0))
  ctx.lineTo(X(6.4 + stride * 2), Y(8.4))
  // the coat's front, then the arm out to the lantern
  ctx.lineTo(X(8.4), Y(8.8))
  ctx.quadraticCurveTo(X(8), Y(12), X(9.6), Y(13.4))
  ctx.lineTo(X(13.2), Y(19.2))
  ctx.lineTo(X(12.2), Y(20.4))
  ctx.lineTo(X(15.6), Y(21.6))
  ctx.lineTo(X(16.4), Y(16.4))
  ctx.lineTo(X(13.4), Y(15.6))
  ctx.lineTo(X(13.8), Y(17.4))
  ctx.lineTo(X(9.2), Y(16.2))
  ctx.quadraticCurveTo(X(7.6), Y(17.6), X(5.2), Y(18.4))
  ctx.closePath()
}

// ── portraits for the look view ──────────────────────────────

/** A made-up room cell for a portrait's glance: just ahead and below. */
const PORTRAIT_CELL: Cell = { col: 1, row: 1 }

/** The stand-in body a portrait draws Wren in, in the engine's own units. */
const PORTRAIT_BODY = { w: TILE * 0.7, h: TILE }

/** The hero in one of her looks, filling a `size` square: the look view's
 *  picture. She stands at ease, lantern forward, on a little pool of her
 *  own light, breathing and blinking on `time`. */
export function drawHeroPortrait(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void {
  const colours = heroLook(look)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, size, size)
  ctx.clip()
  portraitBackdrop(ctx, size, '#2a1e2e', '#120c16')
  const scale = size / (TILE * 1.5)
  ctx.translate(size / 2, size * 0.86)
  ctx.scale(scale, scale)
  const view: HeroView = {
    player: { x: -PORTRAIT_BODY.w / 2 - 2, y: -PORTRAIT_BODY.h, w: PORTRAIT_BODY.w, h: PORTRAIT_BODY.h, vx: 0, vy: 0 },
    facing: 1, playerAnim: 'idle', onGround: true, state: 'playing',
    targetCell: () => ({ col: PORTRAIT_CELL.col + 4, row: PORTRAIT_CELL.row + 4 }),
  }
  actor_wren(ctx, view, time, 0, 0, colours, null)
  ctx.restore()
}

/** The soft round backdrop every portrait sits on: a dark vignette disc
 *  inside the square, lit a little from above. */
export function portraitBackdrop(ctx: CanvasRenderingContext2D, size: number, inner: string, outer: string): void {
  const g = ctx.createRadialGradient(size * 0.5, size * 0.42, size * 0.05, size * 0.5, size * 0.5, size * 0.72)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = 'rgba(0,0,0,0.28)'                              // a floor shadow under the figure
  ctx.beginPath(); ctx.ellipse(size / 2, size * 0.87, size * 0.3, size * 0.05, 0, 0, Math.PI * 2); ctx.fill()
}
