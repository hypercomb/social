// games/solomon/art/effects.ts
//
// Shots, embers and the room's effects: secrets glinting, the resonance hum,
// a find appearing, the wand's target, a stone laid or lifted, and the duel's
// strikes and spells.

import { Engine } from '../engine/engine.js'
import { TILE } from '../engine/constants.js'
import type { Fireball, Shot } from '../engine/types.js'
import { WALL, type Cell } from '../rooms/room-format.js'
import { C, glow, glowSprite, sol_hash, sol_hash2, tileHexPath } from './palette.js'
import { paintFlame } from './tower-look.js'

// ── projectiles ─────────────────────────────────────────────

let FIRE_CORE: HTMLCanvasElement | null = null
let FIRE_CORE_SUPER: HTMLCanvasElement | null = null
let SHOT_CORE: HTMLCanvasElement | null = null

function projCore(kind: 'fire' | 'super' | 'shot'): HTMLCanvasElement {
  const build = (stops: [number, string][]): HTMLCanvasElement => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 48
    const x = cv.getContext('2d')!
    const g = x.createRadialGradient(24, 24, 0, 24, 24, 24)
    for (const [o, c] of stops) g.addColorStop(o, c)
    x.fillStyle = g; x.fillRect(0, 0, 48, 48)
    return cv
  }
  if (kind === 'super') return FIRE_CORE_SUPER ??= build([[0, '#ffffff'], [0.3, '#fff4c2'], [0.6, '#ffd36b'], [1, 'rgba(255,170,60,0)']])
  if (kind === 'fire') return FIRE_CORE ??= build([[0, '#fff6d6'], [0.35, '#ffd36b'], [0.65, '#ff8f4d'], [1, 'rgba(255,110,40,0)']])
  return SHOT_CORE ??= build([[0, '#ffffff'], [0.4, '#ff5a2a'], [1, 'rgba(120,20,0,0)']])
}

export function proj_fireball(ctx: CanvasRenderingContext2D, f: Fireball, time: number, pulse: number): void {
  const dir = Math.sign(f.vx) || 1
  const r = f.super ? 9 : 8
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  // trail: gradient streak + three fading ghost dabs
  ctx.fillStyle = f.super ? 'rgba(255,214,107,0.32)' : 'rgba(255,143,77,0.3)'
  ctx.beginPath()
  ctx.moveTo(f.x - dir * 4, f.y - 4)
  ctx.lineTo(f.x - dir * 18, f.y)
  ctx.lineTo(f.x - dir * 4, f.y + 4)
  ctx.closePath(); ctx.fill()
  const core = projCore(f.super ? 'super' : 'fire')
  for (let i = 3; i >= 1; i--) {
    ctx.globalAlpha = 0.12 * i
    const gr = r * (0.5 + i * 0.14)
    ctx.drawImage(core, f.x - dir * i * 6 - gr, f.y - gr, gr * 2, gr * 2)
  }
  ctx.globalAlpha = 0.85 + 0.15 * pulse
  ctx.drawImage(core, f.x - r, f.y - r, r * 2, r * 2)
  // two spark flecks
  for (let i = 0; i < 2; i++) {
    const a = time * 14 + i * Math.PI
    ctx.globalAlpha = 0.5
    ctx.fillStyle = '#fff'
    ctx.fillRect(f.x + Math.cos(a) * r * 0.7 - 1, f.y + Math.sin(a) * r * 0.7 - 1, 2, 2)
  }
  ctx.restore()
}

export function proj_shot(ctx: CanvasRenderingContext2D, s: Shot, time: number, pulse: number): void {
  const dir = Math.sign(s.vx) || 1
  // smoke dabs (non-additive, behind)
  ctx.save()
  ctx.fillStyle = 'rgba(60,50,45,0.35)'
  for (let i = 1; i <= 2; i++) {
    ctx.beginPath()
    ctx.arc(s.x - dir * i * 6, s.y - i, 2.4 - i * 0.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'lighter'
  const flick = 0.9 + sol_hash(Math.floor(time * 30) + ((s.x | 0) & 63)) * 0.3
  const r = 6 * flick
  ctx.globalAlpha = 0.85 + 0.15 * pulse
  ctx.drawImage(projCore('shot'), s.x - r, s.y - r, r * 2, r * 2)
  ctx.restore()
}

/** The Tideglass Sling's thrown disc — teal glass, homing back to Wren once
 *  its range runs out (Engine's own #stepSling owns the physics; this only
 *  paints the live `sling` state — one disc in flight at a time). */
export function proj_sling(ctx: CanvasRenderingContext2D, s: NonNullable<Engine['sling']>, time: number, pulse: number): void {
  ctx.save()
  glow(ctx, '#58c5c5', s.x, s.y, 10, 0.3 + 0.2 * pulse)
  ctx.translate(s.x, s.y)
  ctx.rotate(time * 10)
  ctx.fillStyle = '#58c5c5'
  ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.beginPath(); ctx.arc(-1.6, -1.6, 1.8, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

// ── fx ──────────────────────────────────────────────────────

/** The sleeping-SECRET ambience — deliberately denatured: nothing ever marks the
 *  cell itself. A couple of dust motes rise through the surrounding tiles on slow
 *  offset cycles (they read as torch-dust unless you watch), and every ~8s one
 *  micro-glint winks NEAR the secret, jittered to a fresh offset each cycle so a
 *  single blink never pinpoints it. The wand's resonance hum (fx_resonance) is
 *  the real dowsing tool; this is just the "did I see something?" itch. */
export function fx_secretAura(ctx: CanvasRenderingContext2D, col: number, row: number, time: number): void {
  const cx = col * TILE + TILE / 2, cy = row * TILE + TILE / 2
  const seed = col * 31 + row * 17
  ctx.save()
  // two ambient motes drifting up through the neighbourhood (±1.3 tiles wide)
  for (let i = 0; i < 2; i++) {
    const cyc = 4.5 + sol_hash(seed + i * 7) * 2.5
    const raw = (time + sol_hash(seed + i * 13) * cyc) / cyc
    const ph = raw % 1
    const ox = (sol_hash2(seed + i * 29, Math.floor(raw)) - 0.5) * TILE * 2.6
    const a = Math.sin(ph * Math.PI) * 0.1
    ctx.fillStyle = `rgba(214,196,255,${a})`
    ctx.fillRect(cx + ox + Math.sin(ph * 7 + i) * 3, cy + TILE * 0.8 - ph * TILE * 2.2, 1.3, 1.3)
  }
  // the rare micro-glint — a 0.35s wink on an ~8s cycle, offset anew each time
  const GLINT = 8.2
  const graw = (time + sol_hash(seed) * GLINT) / GLINT
  if (graw % 1 < 0.043) {
    const n = Math.floor(graw)
    const gx = cx + (sol_hash2(seed, n * 101) - 0.5) * TILE * 2.2
    const gy = cy + (sol_hash2(seed, n * 137) - 0.5) * TILE * 1.6
    const k = Math.sin(((graw % 1) / 0.043) * Math.PI)
    ctx.strokeStyle = `rgba(232,222,255,${k * 0.35})`
    ctx.lineWidth = 0.7
    const r = 1.5 + k * 1.8
    ctx.beginPath(); ctx.moveTo(gx - r, gy); ctx.lineTo(gx + r, gy); ctx.moveTo(gx, gy - r); ctx.lineTo(gx, gy + r); ctx.stroke()
  }
  ctx.restore()
}

/** The wand's dowsing hum made visible — a soft ring swelling from the CAST cell
 *  (not the secret!) while the resonance sounds. Hot casts (within a cell) bloom
 *  wider and brighter than cold ones (two out). */
export function fx_resonance(ctx: CanvasRenderingContext2D, e: Engine): void {
  if (e.resonanceT <= 0 || !e.resonanceCell) return
  const max = e.resonanceHot ? 0.6 : 0.35
  const k = 1 - e.resonanceT / max
  const cx = e.resonanceCell.col * TILE + TILE / 2
  const cy = e.resonanceCell.row * TILE + TILE / 2
  const r = TILE * (0.3 + k * (e.resonanceHot ? 1.15 : 0.7))
  const a = (1 - k) * (e.resonanceHot ? 0.34 : 0.2)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = `rgba(206,184,255,${a})`
  ctx.lineWidth = e.resonanceHot ? 1.6 : 1.1
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = `rgba(232,222,255,${a * 0.5})`
  ctx.lineWidth = 0.7
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2); ctx.stroke()
  ctx.restore()
}

/** The materialise flourish — the payoff for a found secret. A golden ring, a
 *  violet afterglow and six rays bloom around the item while its reveal pop
 *  plays out (reveal 0.4 → 0). */
export function fx_materialize(ctx: CanvasRenderingContext2D, col: number, row: number, reveal: number): void {
  const k = Math.min(1, Math.max(0, 1 - reveal / 0.4))
  const cx = col * TILE + TILE / 2, cy = row * TILE + TILE / 2
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const gr = TILE * (0.6 + k * 0.5)
  ctx.globalAlpha = (1 - k) * 0.5
  ctx.drawImage(glowSprite('#ceb8ff'), cx - gr, cy - gr, gr * 2, gr * 2)
  ctx.globalAlpha = 1
  const r = TILE * (0.25 + k * 0.9)
  ctx.strokeStyle = `rgba(255,214,120,${(1 - k) * 0.55})`
  ctx.lineWidth = 2 - k
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = `rgba(255,240,200,${(1 - k) * 0.4})`
  ctx.lineWidth = 1
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.35
    const r0 = TILE * (0.3 + k * 0.55), r1 = r0 + TILE * 0.35 * (1 - k)
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
    ctx.stroke()
  }
  ctx.restore()
}

export function fx_wandTarget(ctx: CanvasRenderingContext2D, e: Engine, pulse: number): void {
  if (e.state !== 'playing') return
  const { col, row } = e.targetCell()
  if (!e.inBounds(col, row)) return
  if (e.tileAt(col, row) === WALL) return
  const breakable = e.breakableAt(col, row)
  const x = col * TILE, y = row * TILE
  ctx.save()
  ctx.strokeStyle = breakable ? 'rgba(255,140,120,0.5)' : 'rgba(150,255,200,0.45)'
  ctx.lineWidth = 1.5
  ctx.setLineDash([4, 3])
  ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4)
  ctx.setLineDash([])
  // corner ticks breathe with the room's pulse
  ctx.globalAlpha = 0.25 + 0.45 * pulse
  ctx.lineWidth = 2
  const t = 5
  ctx.beginPath()
  ctx.moveTo(x + 2, y + 2 + t); ctx.lineTo(x + 2, y + 2); ctx.lineTo(x + 2 + t, y + 2)
  ctx.moveTo(x + TILE - 2 - t, y + 2); ctx.lineTo(x + TILE - 2, y + 2); ctx.lineTo(x + TILE - 2, y + 2 + t)
  ctx.moveTo(x + TILE - 2, y + TILE - 2 - t); ctx.lineTo(x + TILE - 2, y + TILE - 2); ctx.lineTo(x + TILE - 2 - t, y + TILE - 2)
  ctx.moveTo(x + 2 + t, y + TILE - 2); ctx.lineTo(x + 2, y + TILE - 2); ctx.lineTo(x + 2, y + TILE - 2 - t)
  ctx.stroke()
  ctx.restore()
}

// ── the Hush's own fx (§5.3) ──────────────────────────────────
//
// strikeFlash/wardFlash/emberFlash are bare edge-counters (Engine never times
// them — every other consumer in this codebase reads them the same way, see
// overlay.ts's #senseJuice), so the Renderer keeps its own decaying `t: 1→0`
// envelope per effect (see #strikeT/#wardT/#emberT, driven from #actors()),
// exactly the pattern #punchLand/#punchHurt already use for landing/hurt.

/** The Sickle/Sling strike — a short ink arc swept from Wren's blade side. */
export function fx_strike(ctx: CanvasRenderingContext2D, e: Engine, t: number): void {
  const p = e.player
  const cx = p.x + p.w / 2 + e.facing * p.w * 0.6, cy = p.y + p.h * 0.42
  const a0 = e.facing > 0 ? -0.9 : Math.PI - 0.9
  const a1 = e.facing > 0 ? 0.9 : Math.PI + 0.9
  ctx.save()
  ctx.globalAlpha = t
  ctx.strokeStyle = '#fff6d0'
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.beginPath(); ctx.arc(cx, cy, 9 + (1 - t) * 7, a0, a1); ctx.stroke()
  ctx.restore()
}

/** The Ward of the Wright — a hexagonal shield of cool light flaring in front
 *  of Wren on cast or parry, widening as it fades. */
export function fx_ward(ctx: CanvasRenderingContext2D, e: Engine, t: number): void {
  const p = e.player
  const cx = p.x + p.w / 2 + e.facing * 4, cy = p.y + p.h * 0.45
  const r = 10 + (1 - t) * 6
  ctx.save()
  ctx.globalAlpha = 0.85 * t
  glow(ctx, C.WARD, cx, cy, r * 1.6, 0.5)
  ctx.fillStyle = 'rgba(189,227,255,0.18)'
  ctx.beginPath(); tileHexPath(ctx, cx, cy, r); ctx.fill()
  ctx.strokeStyle = C.WARD
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.beginPath(); tileHexPath(ctx, cx, cy, r); ctx.stroke()
  ctx.strokeStyle = 'rgba(238,248,255,0.8)'
  ctx.lineWidth = 1
  ctx.beginPath(); tileHexPath(ctx, cx, cy, r * 0.55); ctx.stroke()
  ctx.restore()
}

/** The Kindle Ring — six small flames flaring in a ring round the struck
 *  cell, then guttering out; purely offense. */
export function fx_ember(ctx: CanvasRenderingContext2D, t: number, cell: Cell | null): void {
  if (!cell) return
  const cx = cell.col * TILE + TILE / 2, cy = cell.row * TILE + TILE / 2
  const ring = 7 + (1 - t) * 5
  ctx.save()
  ctx.globalAlpha = t
  glow(ctx, C.EMBER, cx, cy, 14 * (1.3 - t), 0.55)
  ctx.strokeStyle = 'rgba(255,143,77,0.7)'
  ctx.lineWidth = 1.2
  ctx.beginPath(); tileHexPath(ctx, cx, cy, ring * 0.55); ctx.stroke()
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + k * Math.PI / 3
    const fx = cx + Math.cos(a) * ring, fy = cy + Math.sin(a) * ring
    paintFlame(ctx, fx, fy + 2, 2.2, 4 + 3 * t + Math.sin(k * 2.1 + t * 20) * 0.6, '#ff8f4d', '#ffe08a')
  }
  ctx.restore()
}

/** Stillflame — the world (and, mid-Hush, the marked foe) stands still; a cool
 *  wash and a candle with a frozen pale flame over Wren, in a brass hexagon
 *  frame, never a full-screen flash. Reacts to the running `stillT` directly. */
export function fx_hold(ctx: CanvasRenderingContext2D, e: Engine, time: number): void {
  const cx = e.player.x + e.player.w / 2, cy = e.player.y - 14
  ctx.save()
  ctx.globalAlpha = 0.6 + 0.2 * Math.sin(time * 4)
  glow(ctx, C.WARD, cx, cy, 10, 0.5)
  ctx.fillStyle = 'rgba(32,24,44,0.75)'
  ctx.beginPath(); tileHexPath(ctx, cx, cy, 7); ctx.fill()
  ctx.strokeStyle = C.brass; ctx.lineWidth = 1.2; ctx.lineJoin = 'round'
  ctx.beginPath(); tileHexPath(ctx, cx, cy, 7); ctx.stroke()
  ctx.fillStyle = C.wax
  ctx.fillRect(cx - 1.5, cy, 3, 4.5)
  paintFlame(ctx, cx, cy, 2, 5, C.WARD, '#f2fbff')
  ctx.restore()
}

/** A stone being laid: its hexagon is drawn first as an outline, then fills
 *  as the stone forms. `t` runs 1 → 0. */
export function fx_lay(ctx: CanvasRenderingContext2D, cell: Cell, t: number): void {
  const cx = cell.col * TILE + TILE / 2, cy = cell.row * TILE + TILE / 2
  const k = 1 - t
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  glow(ctx, '#fff1c9', cx, cy, TILE * (0.5 + k * 0.4), 0.45 * t)
  ctx.strokeStyle = `rgba(255,241,201,${(0.9 * t).toFixed(3)})`
  ctx.lineWidth = 1.6
  ctx.lineJoin = 'round'
  const pts: [number, number][] = []
  for (let n = 0; n < 6; n++) { const a = -Math.PI / 2 + n * Math.PI / 3; pts.push([cx + Math.cos(a) * TILE * 0.42, cy + Math.sin(a) * TILE * 0.42]) }
  // the outline traces itself round in the first half, the fill swells in the second
  const trace = Math.min(1, k * 2) * 6
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1])
  for (let n = 1; n <= Math.floor(trace); n++) ctx.lineTo(pts[n % 6][0], pts[n % 6][1])
  const part = trace - Math.floor(trace)
  if (part > 0 && trace < 6) {
    const a = pts[Math.floor(trace) % 6], b = pts[(Math.floor(trace) + 1) % 6]
    ctx.lineTo(a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part)
  }
  ctx.stroke()
  if (k > 0.5) {
    ctx.fillStyle = `rgba(255,235,190,${((k - 0.5) * 0.7 * t * 2).toFixed(3)})`
    ctx.beginPath(); tileHexPath(ctx, cx, cy, TILE * 0.42 * (k - 0.5) * 2); ctx.fill()
  }
  ctx.restore()
}

/** A stone lifting away: six chips of cream stone fly out and fall. `t` runs 1 → 0. */
export function fx_lift(ctx: CanvasRenderingContext2D, cell: Cell, t: number): void {
  const cx = cell.col * TILE + TILE / 2, cy = cell.row * TILE + TILE / 2
  const k = 1 - t
  ctx.save()
  ctx.globalAlpha = t
  for (let n = 0; n < 6; n++) {
    const a = -Math.PI / 2 + n * Math.PI / 3 + sol_hash2(cell.col + n, cell.row) * 0.5
    const speed = TILE * (0.5 + sol_hash(n + cell.col * 7) * 0.4)
    const x = cx + Math.cos(a) * speed * k, y = cy + Math.sin(a) * speed * k + k * k * TILE * 0.8
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(k * 6 + n)
    ctx.fillStyle = n % 2 ? C.stone : C.stoneShade
    ctx.beginPath(); tileHexPath(ctx, 0, 0, 2.6); ctx.fill()
    ctx.strokeStyle = C.ink; ctx.lineWidth = 0.7; ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}

/** The Hush's world-space tell: a slow-breathing ring locked on the marked
 *  foe while time bends around it (§5.3) — amber mid-exchange, cool blue while
 *  closing/parting. The HUD's own phase readout is hud_duel, just below. */
export function fx_hush(ctx: CanvasRenderingContext2D, e: Engine, time: number): void {
  const b = e.battle
  if (!b) return
  const cx = b.foe.x + b.foe.w / 2, cy = b.foe.y + b.foe.h / 2
  const r = 14 + b.k * 10 + Math.sin(time * 5) * 1.5
  ctx.save()
  ctx.globalAlpha = 0.35 + 0.25 * b.k
  ctx.strokeStyle = b.phase === 'exchange' ? 'rgba(255,214,106,0.85)' : 'rgba(191,233,255,0.7)'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
  ctx.restore()
}
