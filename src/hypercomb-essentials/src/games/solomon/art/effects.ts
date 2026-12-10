// games/solomon/art/effects.ts
//
// Shots, embers and the room's effects: secrets glinting, the resonance hum,
// a find appearing, the wand's target, and the duel's strikes and spells.

import { Engine } from '../engine/engine.js'
import { TILE } from '../engine/constants.js'
import type { Fireball, Shot } from '../engine/types.js'
import { WALL, type Cell } from '../rooms/room-format.js'
import { C, glow, glowSprite, sol_hash, sol_hash2, sol_shade } from './palette.js'
import { dana_star } from './hero-sprite.js'
import { item_hourglass } from './item-sprites.js'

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
  if (kind === 'super') return FIRE_CORE_SUPER ??= build([[0, '#ffffff'], [0.35, '#ffd08a'], [0.65, '#ff8f3a'], [1, 'rgba(255,100,20,0)']])
  if (kind === 'fire') return FIRE_CORE ??= build([[0, '#ffffff'], [0.35, '#bfe0ff'], [0.65, '#4aa0ff'], [1, 'rgba(40,100,255,0)']])
  return SHOT_CORE ??= build([[0, '#ffffff'], [0.4, '#ff5a2a'], [1, 'rgba(120,20,0,0)']])
}

export function proj_fireball(ctx: CanvasRenderingContext2D, f: Fireball, time: number, pulse: number): void {
  const dir = Math.sign(f.vx) || 1
  const r = f.super ? 9 : 8
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  // trail: gradient streak + three fading ghost dabs
  ctx.fillStyle = f.super ? 'rgba(255,140,40,0.3)' : 'rgba(80,160,255,0.3)'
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

/** The Tideglass Sling's thrown disc — teal glass, homing back to Dana once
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

/** The Sickle/Sling strike — a short ink arc swept from Dana's blade side. */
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

/** Ward of Solomon — a pale-blue eight-point sigil flaring in front of Dana on
 *  cast or parry ("a pale-blue glass disc with a six-point star," (3) §3 —
 *  reusing dana_star's own eight-point shape rather than a second star path). */
export function fx_ward(ctx: CanvasRenderingContext2D, e: Engine, t: number): void {
  const p = e.player
  const cx = p.x + p.w / 2, cy = p.y + p.h * 0.4
  ctx.save()
  ctx.globalAlpha = 0.8 * t
  glow(ctx, C.MAGIC, cx, cy, 16 * (1.4 - t), 0.5)
  dana_star(ctx, cx, cy, 9 + (1 - t) * 5, t * 3, 'rgba(191,233,255,0.85)', true)
  ctx.restore()
}

/** Ember Sigil — an ink-circle sigil with a two-tone flame at the struck
 *  cell(s); "no brazier, no barrier interaction" (§5.3) — purely offense. */
export function fx_ember(ctx: CanvasRenderingContext2D, t: number, cell: Cell | null): void {
  if (!cell) return
  const cx = cell.col * TILE + TILE / 2, cy = cell.row * TILE + TILE / 2
  ctx.save()
  ctx.globalAlpha = t
  glow(ctx, C.EMBER, cx, cy, 14 * (1.3 - t), 0.55)
  ctx.strokeStyle = 'rgba(28,18,48,0.8)'
  ctx.lineWidth = 1.6
  ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.stroke()
  ctx.fillStyle = sol_shade(C.EMBER, 0.25)
  ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx - 4, cy + 4); ctx.lineTo(cx + 4, cy + 4); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.7; ctx.lineJoin = 'round'
  ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx - 4, cy + 4); ctx.lineTo(cx + 4, cy + 4); ctx.closePath(); ctx.stroke()
  ctx.restore()
}

/** Hourglass Hold — the world (and, mid-Hush, the marked foe) freezes; a cool
 *  wash and a suspended hourglass over Dana, never a full-screen flash (that
 *  would fight drawHud's own hurt tint). Reacts to the persistent `stillT`
 *  duration directly — no counter/envelope needed, unlike the one-shots above. */
export function fx_hold(ctx: CanvasRenderingContext2D, e: Engine, time: number): void {
  const cx = e.player.x + e.player.w / 2, cy = e.player.y - 14
  ctx.save()
  ctx.globalAlpha = 0.55 + 0.2 * Math.sin(time * 4)
  glow(ctx, '#96d2ff', cx, cy, 9, 0.5)
  item_hourglass(ctx, cx, cy, '#bfe9ff')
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
