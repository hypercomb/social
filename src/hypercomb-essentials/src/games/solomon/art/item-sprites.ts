// games/solomon/art/item-sprites.ts
//
// The door and every pickup in a room, one painter per item kind, and the
// icon painter every held item, charm, offer and keepsake is drawn with.

import { TILE } from '../engine/constants.js'
import type { CombatSkillId } from '../rooms/room-format.js'
import { drawSkill } from './island-treasure.js'
import { C, easeOutBack, glow, paintHexSigil, rr, sol_shade, tileHexCorners, tileHexPath } from './palette.js'
import { drawGlint, paintFlame } from './tower-look.js'

// ── props ───────────────────────────────────────────────────

export function prop_door(ctx: CanvasRenderingContext2D, col: number, row: number, anim: number, time: number, pulse: number): void {
  const x = col * TILE, y = row * TILE
  // stone arch: jambs + keystone
  ctx.fillStyle = sol_shade(C.rock, -0.05)
  ctx.fillRect(x - 2, y - TILE * 0.16, TILE + 4, TILE * 1.16)
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.4
  ctx.strokeRect(x - 1.3, y - TILE * 0.16 + 0.7, TILE + 2.6, TILE * 1.16 - 1.4)
  ctx.fillStyle = sol_shade(C.rockLite, -0.05)
  ctx.beginPath()
  ctx.moveTo(x + TILE / 2 - 5, y - TILE * 0.16)
  ctx.lineTo(x + TILE / 2, y - TILE * 0.28)
  ctx.lineTo(x + TILE / 2 + 5, y - TILE * 0.16)
  ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke()
  if (anim > 0) {
    // opening: gold spill + planks swinging away
    const g = ctx.createLinearGradient(x, y, x, y + TILE)
    g.addColorStop(0, `rgba(255,230,120,${0.5 + 0.3 * pulse})`)
    g.addColorStop(1, `rgba(255,170,40,${0.4 + 0.3 * pulse})`)
    ctx.fillStyle = g
    ctx.fillRect(x + 3, y + 1, TILE - 6, TILE - 2)
    ctx.fillStyle = 'rgba(255,255,255,0.5)'
    ctx.fillRect(x + TILE / 2 - 1, y + 2, 2, TILE - 4)
    if (anim < 1) {
      ctx.save()
      ctx.globalAlpha = 1 - anim
      ctx.translate(x + 3, y)
      ctx.scale(1 - anim * 0.85, 1)
      door_planks(ctx, 0, 1, TILE - 6, TILE - 2)
      ctx.restore()
    }
    // rising spark motes in the doorway
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 3; i++) {
      const ph = (time * (0.6 + i * 0.2) + i * 0.37) % 1
      ctx.globalAlpha = (1 - ph) * 0.6 * anim
      ctx.fillStyle = C.DOOR_GOLD
      ctx.fillRect(x + 6 + i * 7 + Math.sin(ph * 6 + i) * 2, y + TILE - 4 - ph * (TILE - 8), 2, 2)
    }
    ctx.restore()
  } else {
    door_planks(ctx, x + 3, y + 1, TILE - 6, TILE - 2)
    // keyhole (glints faintly with the torch pulse)
    ctx.fillStyle = `rgba(255,215,106,${0.25 * pulse})`
    ctx.beginPath(); ctx.arc(x + TILE / 2, y + TILE * 0.55, 1.6, 0, Math.PI * 2); ctx.fill()
  }
}

function door_planks(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = '#241a0d'
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'   // lower-right wedge
  ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w * 0.35, y + h); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = '#3c2c16'; ctx.lineWidth = 2
  for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + i * w / 3, y); ctx.lineTo(x + i * w / 3, y + h); ctx.stroke() }
  // iron bands + rivets
  ctx.fillStyle = '#151312'
  ctx.fillRect(x, y + h * 0.22, w, 2.4)
  ctx.fillRect(x, y + h * 0.68, w, 2.4)
  ctx.fillStyle = '#4c4640'
  for (const by of [y + h * 0.22, y + h * 0.68]) {
    for (let i = 0; i < 3; i++) { ctx.fillRect(x + 2 + i * (w - 6) / 2, by + 0.5, 1.6, 1.6) }
  }
}

// ── items ───────────────────────────────────────────────────

const ITEM_GLOW: Record<string, string> = {
  key: C.DOOR_GOLD, bell: '#fff4c2', jewel: '#5fe0cf', treasure: C.DOOR_GOLD,
  jar: C.EMBER, superjar: '#ffb24a', scroll: '#efe2c0', hourglass: '#fff6d6',
  hourglassHalf: '#f3e2c0', fairy: C.WISP, life: C.flame, seal: '#ffd36b',
  zodiac: '#ffd76a', wings: '#ffcf9a', pageTime: '#ffe08a', pageSpace: C.WARD,
  princess: '#ffd36b',
  // The Hush's own interactables (§5.3): a generic prop per kind. WHICH skill
  // a stele or chest grants (or a barrier needs) is never painted here, only
  // named beside it in the room's own prompt. The six per-skill icons live in
  // island-treasure.ts's drawSkill.
  stele: C.MAGIC, chest: '#e8902c', barrier: C.EMBER,
}

export function item_draw(ctx: CanvasRenderingContext2D, kind: string, col: number, row: number, time: number, pulse: number, reveal: number, hiddenGhost: boolean): void {
  const cx = col * TILE + TILE / 2
  const cy = row * TILE + TILE / 2 + Math.sin(time * 3 + col) * 1.5
  ctx.save()
  if (hiddenGhost) ctx.globalAlpha = 0.35
  // reveal pop: easeOutBack scale-in as `reveal` decays 0.4 → 0
  if (reveal > 0) {
    const pr = 1 - reveal / 0.4
    const s = 0.4 + 0.6 * easeOutBack(Math.max(0, Math.min(1, pr)))
    ctx.translate(cx, cy)
    ctx.scale(s, s)
    ctx.translate(-cx, -cy)
    glow(ctx, '#fff6d0', cx, cy, 16 * (1 - pr) + 8, (1 - pr) * 0.8)
  }
  glow(ctx, ITEM_GLOW[kind] ?? C.DOOR_GOLD, cx, cy, 12, (0.22 + 0.14 * pulse) * (hiddenGhost ? 0.4 : 1))
  paintItem(ctx, kind, cx, cy, time, pulse)
  ctx.restore()
}

/** One item kind at (cx, cy), one tile across. */
function paintItem(ctx: CanvasRenderingContext2D, kind: string, cx: number, cy: number, time: number, pulse: number): void {
  switch (kind) {
    case 'key': item_key(ctx, cx, cy, time); break
    case 'bell': item_chime(ctx, cx, cy, time); break
    case 'jewel': item_hexGem(ctx, cx, cy, time); break
    case 'treasure': item_purse(ctx, cx, cy, time); break
    case 'jar': item_emberJar(ctx, cx, cy, time, false); break
    case 'superjar': item_emberJar(ctx, cx, cy, time, true); break
    case 'scroll': item_tinderRoll(ctx, cx, cy); break
    case 'hourglass': item_waxDrop(ctx, cx, cy, time, 1, C.wax); break
    case 'hourglassHalf': item_waxDrop(ctx, cx, cy, time, 0.72, '#e8d9b8'); break
    case 'fairy': item_fairy(ctx, cx, cy, time, pulse); break
    case 'life': item_spareCandle(ctx, cx, cy, time); break
    case 'seal': item_glyph(ctx, cx, cy, time); break
    case 'zodiac': item_starChart(ctx, cx, cy, time); break
    case 'wings': item_kite(ctx, cx, cy, time); break
    case 'pageTime': item_dial(ctx, cx, cy, time, true); break
    case 'pageSpace': item_dial(ctx, cx, cy, time, false); break
    case 'princess': item_keeper(ctx, cx, cy, time, pulse); break
    case 'stele': item_stele(ctx, cx, cy, time); break
    case 'chest': item_chest(ctx, cx, cy); break
    case 'barrier': item_barrier(ctx, cx, cy, time); break
  }
}

/** Fills a shape flat, puts the house shade wedge on its lower right (around
 *  a body centred at (sx, sy) of radius r), and inks its edge. */
function cel(ctx: CanvasRenderingContext2D, base: string, path: () => void, sx: number, sy: number, r: number, ink = 1, rule: CanvasFillRule = 'nonzero'): void {
  ctx.fillStyle = base
  ctx.beginPath(); path(); ctx.fill(rule)
  ctx.save()
  ctx.beginPath(); path(); ctx.clip(rule)
  ctx.fillStyle = C.shade
  ctx.beginPath(); ctx.ellipse(sx + r * 0.6, sy + r * 0.65, r * 0.95, r * 0.95, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  if (ink > 0) {
    ctx.strokeStyle = C.ink
    ctx.lineWidth = ink
    ctx.lineJoin = 'round'
    ctx.beginPath(); path(); ctx.stroke()
  }
}

/** A short white highlight arc on a body's upper left. */
function shine(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, from = 0.75, to = 1.45): void {
  ctx.strokeStyle = C.lit
  ctx.lineWidth = 1
  ctx.lineCap = 'round'
  ctx.beginPath(); ctx.arc(x, y, r, Math.PI * from, Math.PI * to); ctx.stroke()
}

/** The key: brass, its bow a hexagon ring; a glint sweeps across it every two seconds. */
function item_key(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  glow(ctx, C.DOOR_GOLD, cx, cy, 15, 0.35)
  const bowY = cy - 5
  const body = (): void => {
    tileHexPath(ctx, cx, bowY, 5.6)
    tileHexPath(ctx, cx, bowY, 2.8)
    ctx.rect(cx - 1.5, bowY + 4.6, 3, 10)
    ctx.rect(cx + 1.5, cy + 6, 4, 2.6)
    ctx.rect(cx + 1.5, cy + 2.2, 3, 2.4)
  }
  cel(ctx, C.brass, body, cx, cy, 7, 1, 'evenodd')
  ctx.fillStyle = C.brassShade
  ctx.fillRect(cx - 1.5, bowY + 7, 3, 1)
  shine(ctx, cx, bowY, 4.2, 1.05, 1.5)
  // the sweep: a thin bright bar crossing the key on a two-second beat
  const p = (time % 2) / 0.4
  if (p < 1) {
    ctx.save()
    ctx.beginPath(); body(); ctx.clip('evenodd')
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = 'rgba(255,250,220,0.75)'
    const sx = cx - 10 + p * 20
    ctx.beginPath(); ctx.moveTo(sx, cy - 12); ctx.lineTo(sx + 3, cy - 12); ctx.lineTo(sx - 5, cy + 12); ctx.lineTo(sx - 8, cy + 12); ctx.closePath(); ctx.fill()
    ctx.restore()
  }
}

/** The chime: three brass tubes hanging from a bar, swaying. */
function item_chime(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const bar = cy - 8
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1
  ctx.fillStyle = '#7a5230'
  ctx.fillRect(cx - 8, bar - 2, 16, 2.6); ctx.strokeRect(cx - 8, bar - 2, 16, 2.6)
  ctx.beginPath(); ctx.moveTo(cx, bar - 2); ctx.lineTo(cx, bar - 5); ctx.stroke()
  for (let i = 0; i < 3; i++) {
    const tx = cx - 5 + i * 5, len = 13 - i * 2.5
    const sway = Math.sin(time * 2.2 + i * 1.3) * 0.12
    ctx.save()
    ctx.translate(tx, bar + 0.6)
    ctx.rotate(sway)
    ctx.strokeStyle = 'rgba(40,30,20,0.8)'; ctx.lineWidth = 0.6
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 2); ctx.stroke()
    cel(ctx, C.brass, () => ctx.rect(-1.6, 2, 3.2, len), 0, 2 + len / 2, 2.4, 0.9)
    ctx.fillStyle = 'rgba(255,255,255,0.4)'
    ctx.fillRect(-1.2, 2.6, 0.8, len - 1.2)
    ctx.restore()
  }
  // the rings it gives off now and then
  const p = (time % 2.4) / 0.9
  if (p < 1) {
    ctx.strokeStyle = `rgba(255,244,194,${(0.6 * (1 - p)).toFixed(3)})`
    ctx.lineWidth = 1
    for (let k = 0; k < 3; k++) {
      const r = 6 + p * 8 + k * 3
      ctx.beginPath(); ctx.arc(cx, cy, r, -0.6, 0.6); ctx.stroke()
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI - 0.6, Math.PI + 0.6); ctx.stroke()
    }
  }
}

/** The hex gem: a teal hexagonal cut that turns a sixth of a turn every 0.8 s. */
function item_hexGem(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const beat = time / 0.8
  const turn = (Math.floor(beat) + Math.min(1, (beat % 1) * 5)) * Math.PI / 3
  const r = 7.5
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(turn)
  ctx.fillStyle = '#3fb8a8'
  ctx.beginPath(); tileHexPath(ctx, 0, 0, r); ctx.fill()
  // facets: three darker, two lighter, around a table
  const pts = tileHexCorners(0, 0, r), table = tileHexCorners(0, 0, r * 0.5)
  const facet = (k: number, color: string): void => {
    const n = (k + 1) % 6
    ctx.fillStyle = color
    ctx.beginPath(); ctx.moveTo(pts[k][0], pts[k][1]); ctx.lineTo(pts[n][0], pts[n][1]); ctx.lineTo(table[n][0], table[n][1]); ctx.lineTo(table[k][0], table[k][1]); ctx.closePath(); ctx.fill()
  }
  facet(1, '#2a8f84'); facet(2, '#21766d'); facet(3, '#2a8f84'); facet(5, '#7fdccf'); facet(4, '#5cc9bb')
  ctx.fillStyle = '#c9fff6'
  ctx.beginPath(); tileHexPath(ctx, 0, 0, r * 0.5); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.1; ctx.lineJoin = 'round'
  ctx.beginPath(); tileHexPath(ctx, 0, 0, r); ctx.stroke()
  ctx.restore()
  const tw = Math.max(0, Math.sin(time * 2.4 + cx))
  if (tw > 0.92) {
    ctx.strokeStyle = `rgba(255,255,255,${((tw - 0.92) * 10).toFixed(3)})`
    ctx.lineWidth = 0.8
    ctx.beginPath(); ctx.moveTo(cx - 6, cy - 3); ctx.lineTo(cx, cy - 3); ctx.moveTo(cx - 3, cy - 6); ctx.lineTo(cx - 3, cy); ctx.stroke()
  }
}

/** The purse: a tied leather pouch, two glints peeking over the cord. */
function item_purse(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const body = (): void => {
    ctx.moveTo(cx - 3, cy - 4)
    ctx.quadraticCurveTo(cx - 10, cy + 1, cx - 7, cy + 7)
    ctx.quadraticCurveTo(cx, cy + 10, cx + 7, cy + 7)
    ctx.quadraticCurveTo(cx + 10, cy + 1, cx + 3, cy - 4)
    ctx.closePath()
  }
  // the glints sit in the mouth, behind the leather
  for (const [gx, gy, k] of [[cx - 2.5, cy - 6, 0], [cx + 2.2, cy - 7, 1]] as const) {
    ctx.save()
    ctx.translate(gx, gy); ctx.rotate(time * 1.2 + k)
    ctx.fillStyle = '#ffd166'
    ctx.beginPath(); tileHexPath(ctx, 0, 0, 2.6); ctx.fill()
    ctx.strokeStyle = C.ink; ctx.lineWidth = 0.7; ctx.stroke()
    ctx.restore()
  }
  cel(ctx, '#8a5a34', body, cx, cy + 2, 7, 1.1)
  // the neck gathers above the cord
  ctx.fillStyle = '#7a4c2a'
  ctx.beginPath(); ctx.moveTo(cx - 4, cy - 4); ctx.lineTo(cx - 5, cy - 7); ctx.lineTo(cx + 5, cy - 7); ctx.lineTo(cx + 4, cy - 4); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.stroke()
  ctx.strokeStyle = C.brass; ctx.lineWidth = 1.6
  ctx.beginPath(); ctx.moveTo(cx - 4.5, cy - 4); ctx.lineTo(cx + 4.5, cy - 4); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(cx + 3, cy - 4); ctx.quadraticCurveTo(cx + 6, cy - 1, cx + 5, cy + 2); ctx.stroke()
  shine(ctx, cx - 1, cy + 2, 5, 0.9, 1.3)
}

/** The ember jar: a squat clay pot with a cork, embers glowing at its rim.
 *  Brimming, a tall flame stands over the rim and sparks rise. */
function item_emberJar(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, brimming: boolean): void {
  const pot = (): void => {
    ctx.moveTo(cx - 4, cy - 3)
    ctx.quadraticCurveTo(cx - 9, cy + 1, cx - 6, cy + 7)
    ctx.lineTo(cx + 6, cy + 7)
    ctx.quadraticCurveTo(cx + 9, cy + 1, cx + 4, cy - 3)
    ctx.closePath()
  }
  if (brimming) {
    const flick = Math.sin(time * 13) * 1.2
    glow(ctx, '#ffb24a', cx, cy - 8, 12, 0.5)
    paintFlame(ctx, cx, cy - 4, 4.5, 13 + flick, '#ffd36b', '#fff6d6')
    ctx.fillStyle = '#ffe08a'
    for (let i = 0; i < 3; i++) {
      const p = (time * 0.9 + i * 0.33) % 1
      ctx.globalAlpha = 1 - p
      ctx.fillRect(cx - 3 + i * 3 + Math.sin(p * 9 + i) * 2, cy - 8 - p * 12, 1.2, 1.2)
    }
    ctx.globalAlpha = 1
  }
  cel(ctx, '#b5613a', pot, cx, cy + 2, 7, 1.1)
  ctx.fillStyle = 'rgba(255,220,170,0.35)'
  ctx.fillRect(cx - 6, cy + 1, 12, 1.2)
  ctx.fillStyle = '#c9a27a'
  rr(ctx, cx - 3.5, cy - 6, 7, 3.2, 1); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9
  rr(ctx, cx - 3.5, cy - 6, 7, 3.2, 1); ctx.stroke()
  if (!brimming) {
    for (const [ex, k] of [[cx - 4.5, 0], [cx + 4.2, 1]] as const) {
      const a = 0.6 + 0.4 * Math.sin(time * 5 + k * 2)
      glow(ctx, C.EMBER, ex, cy - 3, 4, 0.5 * a)
      ctx.fillStyle = `rgba(255,143,77,${a.toFixed(3)})`
      ctx.beginPath(); ctx.arc(ex, cy - 3, 1.1, 0, Math.PI * 2); ctx.fill()
    }
  }
  shine(ctx, cx - 1, cy + 1, 5, 0.9, 1.3)
}

/** The tinder roll: a curl of birch bark tied with red thread. */
function item_tinderRoll(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  cel(ctx, '#e9dcc0', () => rr(ctx, cx - 8, cy - 4, 16, 8, 3.8), cx, cy, 6, 1.1)
  // the bark's dark flecks and the curl at its end
  ctx.fillStyle = '#4a3a2a'
  for (const [fx, fy, fw] of [[-5, -2, 2.4], [-1, 1.5, 3], [3, -1.6, 1.8], [-6, 2, 1.4]] as const) ctx.fillRect(cx + fx, cy + fy, fw, 0.8)
  ctx.fillStyle = '#d9c8a0'
  ctx.beginPath(); ctx.ellipse(cx + 8, cy, 2.2, 4, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.stroke()
  ctx.strokeStyle = '#b89a6a'; ctx.lineWidth = 0.7
  ctx.beginPath(); ctx.ellipse(cx + 8, cy, 1.1, 2.2, 0, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 1.6
  ctx.beginPath(); ctx.moveTo(cx - 1, cy - 4.2); ctx.lineTo(cx - 1, cy + 4.2); ctx.stroke()
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(cx - 1, cy + 4); ctx.quadraticCurveTo(cx + 1, cy + 7, cx + 3, cy + 6.5); ctx.stroke()
}

/** A wax drop: a fat drop of wax that wobbles like jelly, lit gold on its rim. */
function item_waxDrop(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, size: number, wax: string): void {
  const wob = Math.sin(time * Math.PI * 2 / 0.8)
  const sx = size * (1 + wob * 0.06), sy = size * (1 - wob * 0.06)
  ctx.save()
  ctx.translate(cx, cy + 7 * size)
  ctx.scale(sx, sy)
  const drop = (): void => {
    ctx.moveTo(0, -17)
    ctx.bezierCurveTo(3, -11, 8, -6, 8, -2)
    ctx.bezierCurveTo(8, 3, 4, 0.5, 0, 0.5)
    ctx.bezierCurveTo(-4, 0.5, -8, 3, -8, -2)
    ctx.bezierCurveTo(-8, -6, -3, -11, 0, -17)
    ctx.closePath()
  }
  cel(ctx, wax, drop, 0, -6, 7, 1.2)
  ctx.strokeStyle = 'rgba(255,211,107,0.9)'
  ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.moveTo(6.5, -6); ctx.bezierCurveTo(7.6, -3, 6.6, -0.6, 4, 0); ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.beginPath(); ctx.ellipse(-3, -6, 1.5, 2.6, -0.4, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

/** A wisp: a soft flame with no wings and no body, wobbling in a figure-eight. */
export function item_fairy(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, pulse: number): void {
  const a = time * Math.PI * 2 / 1.4
  const x = cx + Math.sin(a) * 2, y = cy + Math.sin(a * 2) * 1.2
  glow(ctx, C.WISP, x, y, 12, 0.4 * pulse)
  ctx.save()
  ctx.globalAlpha *= 0.85
  const lean = Math.sin(a) * 1.5
  ctx.fillStyle = 'rgba(255,211,107,0.75)'
  ctx.beginPath()
  ctx.moveTo(x + lean, y - 9)
  ctx.quadraticCurveTo(x + 6, y - 1, x, y + 5)
  ctx.quadraticCurveTo(x - 6, y - 1, x + lean, y - 9)
  ctx.fill()
  ctx.globalAlpha /= 0.85
  ctx.fillStyle = C.flameCore
  ctx.beginPath()
  ctx.moveTo(x + lean * 0.6, y - 4)
  ctx.quadraticCurveTo(x + 3, y + 0.5, x, y + 3.5)
  ctx.quadraticCurveTo(x - 3, y + 0.5, x + lean * 0.6, y - 4)
  ctx.fill()
  ctx.restore()
}

/** A spare candle: white wax on a brass dish, its flame lit. */
function item_spareCandle(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const flick = Math.sin(time * 10) * 0.7
  glow(ctx, C.flame, cx, cy - 8, 9, 0.4)
  cel(ctx, C.wax, () => ctx.rect(cx - 3, cy - 5, 6, 11), cx, cy, 4, 1)
  ctx.fillStyle = C.waxShade
  ctx.beginPath(); ctx.ellipse(cx - 1, cy - 5, 1.4, 2.4, 0, 0, Math.PI); ctx.fill()
  cel(ctx, C.brass, () => ctx.ellipse(cx, cy + 7, 7.5, 2.4, 0, 0, Math.PI * 2), cx, cy + 7, 5, 1)
  ctx.strokeStyle = '#2e2a3a'; ctx.lineWidth = 0.8
  ctx.beginPath(); ctx.moveTo(cx, cy - 5); ctx.lineTo(cx, cy - 6.6); ctx.stroke()
  paintFlame(ctx, cx, cy - 6, 2.6, 6 + flick)
}

/** A glyph: a carved slate disc with one gold wedge, spinning on its edge. */
function item_glyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const spin = Math.cos(time * 2.2)
  const w = Math.max(0.12, Math.abs(spin))
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(w, 1)
  cel(ctx, spin >= 0 ? '#5d6178' : '#4a4e63', () => ctx.arc(0, 0, 8, 0, Math.PI * 2), 0, 0, 6, 1.2 / w)
  if (spin >= 0) {
    // one wedge of the Hexagon, carved in gold
    const outer = tileHexCorners(0, 0, 6.4), inner = tileHexCorners(0, 0, 3.2)
    ctx.fillStyle = '#ffd36b'
    ctx.beginPath(); ctx.moveTo(outer[5][0], outer[5][1]); ctx.lineTo(outer[0][0], outer[0][1]); ctx.lineTo(inner[0][0], inner[0][1]); ctx.lineTo(inner[5][0], inner[5][1]); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = 'rgba(28,18,48,0.6)'; ctx.lineWidth = 0.7 / w
    ctx.beginPath(); tileHexPath(ctx, 0, 0, 6.4); ctx.stroke()
  }
  ctx.restore()
}

/** A star chart: a rolled sky map that unrolls a little while it idles. */
function item_starChart(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const open = 0.3 * (0.5 - 0.5 * Math.cos(time * 1.3))
  const w = 6 + 12 * open
  const left = cx - 9
  cel(ctx, '#1f2550', () => ctx.rect(left + 3, cy - 6, w, 12), left + 3 + w / 2, cy, 6, 1)
  ctx.fillStyle = '#ffd36b'
  const dots = [[2, -3], [5, 2], [9, -1], [12, 3], [15, -4]] as const
  for (const [dx, dy] of dots) {
    if (dx > w) continue
    ctx.beginPath(); ctx.arc(left + 3 + dx, cy + dy, 0.9, 0, Math.PI * 2); ctx.fill()
  }
  ctx.strokeStyle = 'rgba(255,211,107,0.45)'; ctx.lineWidth = 0.5
  ctx.beginPath()
  let first = true
  for (const [dx, dy] of dots) { if (dx > w) break; if (first) ctx.moveTo(left + 3 + dx, cy + dy); else ctx.lineTo(left + 3 + dx, cy + dy); first = false }
  ctx.stroke()
  // the rolled part
  cel(ctx, '#2a3266', () => rr(ctx, left + 3 + w - 1, cy - 7, 6, 14, 2.8), left + w + 5, cy, 4, 1)
  cel(ctx, '#2a3266', () => rr(ctx, left - 1, cy - 7, 5, 14, 2.4), left + 1.5, cy, 4, 1)
  ctx.fillStyle = '#ffd36b'
  ctx.fillRect(left, cy - 7.5, 3, 1.4)
}

/** A kite: a diamond of rust and cream paper, its ribbon tail waving. */
function item_kite(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const sway = Math.sin(time * 2.1) * 0.12
  ctx.save()
  ctx.translate(cx, cy - 2)
  ctx.rotate(sway)
  // the tail first, behind
  ctx.strokeStyle = C.coat; ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.moveTo(0, 9)
  for (let i = 1; i <= 4; i++) ctx.lineTo(Math.sin(time * 6 - i) * 2.4, 9 + i * 2.6)
  ctx.stroke()
  for (let i = 1; i <= 3; i++) {
    ctx.fillStyle = i % 2 ? C.wax : C.coat
    const bx = Math.sin(time * 6 - i - 0.5) * 2.4, by = 9 + i * 2.6 + 1.3
    ctx.beginPath(); ctx.moveTo(bx - 1.6, by - 1); ctx.lineTo(bx + 1.6, by + 1); ctx.lineTo(bx + 1.6, by - 1); ctx.lineTo(bx - 1.6, by + 1); ctx.closePath(); ctx.fill()
  }
  const quads: [number, number, number, number, string][] = [
    [0, -10, -7, 0, C.coat], [0, -10, 7, 0, C.wax], [0, 9, -7, 0, C.wax], [0, 9, 7, 0, C.coat],
  ]
  for (const [tx, ty, sx, sy, color] of quads) {
    ctx.fillStyle = color
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tx, ty); ctx.lineTo(sx, sy); ctx.closePath(); ctx.fill()
  }
  ctx.fillStyle = C.shade
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(7, 0); ctx.lineTo(0, 9); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.1; ctx.lineJoin = 'round'
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 0); ctx.lineTo(0, 9); ctx.lineTo(-7, 0); ctx.closePath(); ctx.stroke()
  ctx.strokeStyle = 'rgba(90,60,40,0.7)'; ctx.lineWidth = 0.6
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 9); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke()
  ctx.restore()
}

/** The dials: a brass sun dial with its gnomon and a sweep of light, or a
 *  pewter moon dial with a crescent and a cool glow. */
function item_dial(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, sun: boolean): void {
  if (!sun) glow(ctx, C.WARD, cx, cy, 13, 0.4)
  cel(ctx, sun ? C.brass : '#9aa3ad', () => ctx.arc(cx, cy, 8.5, 0, Math.PI * 2), cx, cy, 7, 1.2)
  ctx.strokeStyle = sun ? 'rgba(90,60,20,0.6)' : 'rgba(40,50,70,0.5)'
  ctx.lineWidth = 0.7
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 6.2, cy + Math.sin(a) * 6.2); ctx.lineTo(cx + Math.cos(a) * 7.6, cy + Math.sin(a) * 7.6); ctx.stroke()
  }
  if (sun) {
    const a = time * 1.6
    ctx.save()
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.clip()
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = 'rgba(255,240,180,0.35)'
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 8, a, a + 0.5); ctx.closePath(); ctx.fill()
    ctx.restore()
    ctx.fillStyle = '#7a5230'
    ctx.beginPath(); ctx.moveTo(cx - 1, cy + 3); ctx.lineTo(cx - 1, cy - 6); ctx.lineTo(cx + 4, cy + 3); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.stroke()
  } else {
    ctx.fillStyle = '#eef6ff'
    ctx.beginPath(); ctx.arc(cx, cy, 4.6, 0, Math.PI * 2); ctx.arc(cx + 2.2, cy - 1.2, 4, 0, Math.PI * 2, true); ctx.fill('evenodd')
    const tw = 0.5 + 0.5 * Math.sin(time * 3)
    ctx.fillStyle = `rgba(189,227,255,${tw.toFixed(3)})`
    ctx.fillRect(cx + 3.5, cy + 2.5, 1, 1)
  }
}

/** The Keeper: tall and thin in a long green oilskin coat, a white braid
 *  over one shoulder, round spectacles, and a lighting pole taller than she
 *  is. Every three seconds she trims its wick and the tip flares. */
function item_keeper(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, pulse: number): void {
  const foot = cy + 15
  const trim = (time % 3) / 3
  const flare = trim > 0.82 ? Math.sin((trim - 0.82) / 0.18 * Math.PI) : 0
  // the pole, behind her on the right, with its hooked brass tip
  const px = cx + 6, tipY = foot - 30
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6
  ctx.beginPath(); ctx.moveTo(px, foot); ctx.lineTo(px, tipY); ctx.stroke()
  ctx.strokeStyle = '#5a4636'; ctx.lineWidth = 1.4; ctx.stroke()
  ctx.strokeStyle = C.brass; ctx.lineWidth = 1.4
  ctx.beginPath(); ctx.moveTo(px, tipY); ctx.quadraticCurveTo(px + 4, tipY - 1, px + 3, tipY + 3); ctx.stroke()
  glow(ctx, C.flame, px, tipY - 1, 6 + flare * 6, (0.4 + flare * 0.5) * pulse)
  paintFlame(ctx, px, tipY, 1.6 + flare, 3.5 + flare * 3)
  // the coat, flaring at the hem
  const coat = (): void => {
    ctx.moveTo(cx - 3, foot - 21)
    ctx.lineTo(cx + 3, foot - 21)
    ctx.lineTo(cx + 5.5, foot - 1)
    ctx.quadraticCurveTo(cx, foot + 1, cx - 5.5, foot - 1)
    ctx.closePath()
  }
  cel(ctx, '#3f5b4a', coat, cx, foot - 9, 6, 1.1)
  ctx.fillStyle = C.brass
  for (const by of [foot - 17, foot - 13, foot - 9]) { ctx.beginPath(); ctx.arc(cx + 0.6, by, 0.7, 0, Math.PI * 2); ctx.fill() }
  // the arm reaching to the pole
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6
  ctx.beginPath(); ctx.moveTo(cx + 2, foot - 18); ctx.lineTo(px, foot - 15 + flare * -2); ctx.stroke()
  ctx.strokeStyle = '#2a3f33'; ctx.lineWidth = 1.4; ctx.stroke()
  // head, braid, spectacles
  const hy = foot - 24.5
  ctx.fillStyle = '#d9a07a'
  ctx.beginPath(); ctx.arc(cx, hy, 3.6, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke()
  ctx.fillStyle = '#ecebe4'
  ctx.beginPath(); ctx.arc(cx - 0.6, hy - 2, 3.4, Math.PI, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = '#ecebe4'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(cx - 3, hy); ctx.quadraticCurveTo(cx - 4.5, hy + 4, cx - 2.5, hy + 7.5); ctx.stroke()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.6
  ctx.beginPath(); ctx.arc(cx - 1.2, hy + 0.4, 1.1, 0, Math.PI * 2); ctx.moveTo(cx + 2.6, hy + 0.4); ctx.arc(cx + 1.5, hy + 0.4, 1.1, 0, Math.PI * 2); ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(cx - 1.6, hy - 0.2, 0.6, 0.6); ctx.fillRect(cx + 1.1, hy - 0.2, 0.6, 0.6)
}

// ── part icons: every look a held item, charm, offer or keepsake wears ──

/** A painter for one icon look, drawn one tile across around (16, 16). */
type IconPainter = (ctx: CanvasRenderingContext2D, time: number) => void
const MID = TILE / 2

const ICONS: Readonly<Record<string, IconPainter>> = {
  // what Wren carries
  'glint-purse': (ctx, time) => { item_purse(ctx, MID, MID + 2, time); drawGlint(ctx, MID + 7, MID - 6, time, 0.8) },
  glint: (ctx, time) => drawGlint(ctx, MID, MID, time, 1.6),
  wand: (ctx, time) => {
    ctx.save(); ctx.translate(MID, MID); ctx.rotate(0.5)
    cel(ctx, '#7a5230', () => ctx.rect(-1.3, -4, 2.6, 18), 0, 5, 2, 1)
    cel(ctx, C.brass, () => tileHexPath(ctx, 0, -8, 5), 0, -8, 4, 1.1)
    ctx.fillStyle = '#2e2008'; ctx.beginPath(); tileHexPath(ctx, 0, -8, 3); ctx.fill()
    glow(ctx, C.flame, 0, -8, 7, 0.45)
    paintFlame(ctx, 0, -6.4, 1.6, 4 + Math.sin(time * 10) * 0.5)
    ctx.restore()
  },
  'ember-shot': (ctx, time) => {
    glow(ctx, C.EMBER, MID, MID, 13, 0.55)
    paintFlame(ctx, MID, MID + 7, 6, 15 + Math.sin(time * 9), '#ff8f4d', '#ffe08a')
  },
  // charms
  'masons-thimble': (ctx) => {
    cel(ctx, '#c99a3c', () => { ctx.moveTo(MID - 7, MID + 8); ctx.lineTo(MID - 6, MID - 4); ctx.quadraticCurveTo(MID, MID - 11, MID + 6, MID - 4); ctx.lineTo(MID + 7, MID + 8); ctx.closePath() }, MID, MID, 7, 1.2)
    ctx.fillStyle = '#8e6a24'
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - (r === 0 ? 1 : 0); k++) { ctx.beginPath(); tileHexPath(ctx, MID - 4 + k * 2.8 + (r % 2) * 1.4, MID - 3 + r * 3.4, 0.9); ctx.fill() }
    ctx.fillStyle = '#b3862f'; ctx.fillRect(MID - 7, MID + 6, 14, 2)
  },
  'plumb-bob': (ctx, time) => {
    const a = Math.sin(time * 2.4) * 0.3
    ctx.save(); ctx.translate(MID, MID - 11); ctx.rotate(a)
    ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 9); ctx.stroke()
    cel(ctx, '#6f7a86', () => { ctx.moveTo(0, 9); ctx.lineTo(5, 13); ctx.lineTo(0, 23); ctx.lineTo(-5, 13); ctx.closePath() }, 0, 14, 5, 1.1)
    ctx.restore()
  },
  'hazel-fork': (ctx, time) => {
    const dip = Math.max(0, Math.sin(time * 1.5)) * 0.25
    ctx.save(); ctx.translate(MID, MID + 2); ctx.rotate(dip)
    ctx.lineCap = 'round'
    for (const [w, c] of [[4, C.ink], [2.2, '#8a6a3e']] as const) {
      ctx.strokeStyle = c; ctx.lineWidth = w
      ctx.beginPath(); ctx.moveTo(0, 11); ctx.lineTo(0, 1); ctx.lineTo(-7, -9); ctx.moveTo(0, 1); ctx.lineTo(7, -9); ctx.stroke()
    }
    ctx.fillStyle = '#7cc46a'; ctx.beginPath(); ctx.ellipse(0, 12, 2.2, 1.6, 0, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.stroke()
    ctx.restore()
  },
  'unsinged-glove': (ctx) => {
    cel(ctx, '#d8b07a', () => {
      ctx.moveTo(MID - 6, MID + 6); ctx.lineTo(MID - 7, MID - 3); ctx.quadraticCurveTo(MID - 9, MID - 7, MID - 6, MID - 6)
      ctx.lineTo(MID - 5, MID - 9); ctx.quadraticCurveTo(MID - 3, MID - 12, MID - 1, MID - 9)
      ctx.quadraticCurveTo(MID + 1, MID - 12, MID + 3, MID - 9); ctx.quadraticCurveTo(MID + 5, MID - 11, MID + 6, MID - 7)
      ctx.lineTo(MID + 6, MID + 6); ctx.closePath()
    }, MID, MID, 7, 1.2)
    cel(ctx, '#9c6b3a', () => ctx.rect(MID - 7, MID + 5, 14, 5), MID, MID + 7, 5, 1.1)
  },
  'slow-wick': (ctx, time) => {
    cel(ctx, '#9aa3ad', () => { ctx.moveTo(MID - 7, MID + 2); ctx.lineTo(MID + 7, MID + 2); ctx.lineTo(MID + 5, MID + 9); ctx.lineTo(MID - 5, MID + 9); ctx.closePath() }, MID, MID + 5, 6, 1.1)
    ctx.strokeStyle = '#f3e6c4'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(MID, MID + 2); ctx.bezierCurveTo(MID - 3, MID - 2, MID + 3, MID - 4, MID, MID - 7); ctx.stroke()
    ctx.strokeStyle = 'rgba(150,120,80,0.8)'; ctx.lineWidth = 0.6
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(MID - 1.2, MID + 1 - k * 2.2); ctx.lineTo(MID + 1.2, MID - k * 2.2); ctx.stroke() }
    paintFlame(ctx, MID, MID - 7, 1.4, 3.5 + Math.sin(time * 4) * 0.3, C.flame, C.flameCore)
  },
  'key-whistle': (ctx) => {
    cel(ctx, '#efe6d2', () => { tileHexPath(ctx, MID - 5, MID, 5.4); tileHexPath(ctx, MID - 5, MID, 2.4); ctx.rect(MID - 1, MID - 2.5, 11, 5) }, MID, MID, 7, 1.1, 'evenodd')
    ctx.fillStyle = C.ink; ctx.fillRect(MID + 5, MID - 2.5, 1.6, 2)
  },
  'ward-stone': (ctx, time) => {
    cel(ctx, '#7b8c99', () => ctx.ellipse(MID, MID + 1, 10, 8, -0.2, 0, Math.PI * 2), MID, MID, 8, 1.2)
    const k = 0.6 + 0.4 * Math.sin(time * 2)
    glow(ctx, C.WARD, MID, MID + 1, 9, 0.35 * k)
    ctx.strokeStyle = `rgba(189,227,255,${k.toFixed(3)})`; ctx.lineWidth = 1.3
    ctx.beginPath(); tileHexPath(ctx, MID, MID + 1, 4.4); ctx.stroke()
  },
  'damp-wick': (ctx) => {
    cel(ctx, '#9aa3ad', () => { ctx.moveTo(MID - 7, MID + 2); ctx.lineTo(MID + 7, MID + 2); ctx.lineTo(MID + 5, MID + 9); ctx.lineTo(MID - 5, MID + 9); ctx.closePath() }, MID, MID + 5, 6, 1.1)
    ctx.strokeStyle = '#c9bea0'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(MID, MID + 2); ctx.bezierCurveTo(MID - 3, MID - 2, MID + 3, MID - 4, MID, MID - 7); ctx.stroke()
    ctx.fillStyle = '#7fc3e8'
    ctx.beginPath(); ctx.moveTo(MID + 5, MID - 9); ctx.quadraticCurveTo(MID + 8, MID - 4, MID + 5, MID - 3); ctx.quadraticCurveTo(MID + 2, MID - 4, MID + 5, MID - 9); ctx.fill()
    ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.stroke()
  },
  // keepsakes: the Gardener's set
  'copper-trowel': (ctx) => {
    cel(ctx, '#7a5230', () => rr(ctx, MID - 1.6, MID + 2, 3.2, 10, 1.4), MID, MID + 7, 2, 1)
    cel(ctx, '#c07a4a', () => { ctx.moveTo(MID, MID - 11); ctx.quadraticCurveTo(MID + 7, MID - 4, MID + 4, MID + 2); ctx.lineTo(MID - 4, MID + 2); ctx.quadraticCurveTo(MID - 7, MID - 4, MID, MID - 11); ctx.closePath() }, MID, MID - 4, 6, 1.2)
    shine(ctx, MID - 1, MID - 3, 3.5)
  },
  'seed-tin': (ctx) => {
    cel(ctx, '#9aa3ad', () => rr(ctx, MID - 8, MID - 5, 16, 13, 3), MID, MID + 1, 8, 1.2)
    ctx.fillStyle = '#c3c9d0'; ctx.fillRect(MID - 8, MID - 5, 16, 3)
    ctx.strokeStyle = '#3f7d30'; ctx.lineWidth = 1.2
    ctx.beginPath(); ctx.moveTo(MID, MID + 6); ctx.lineTo(MID, MID + 1); ctx.stroke()
    ctx.fillStyle = '#7cc46a'
    ctx.beginPath(); ctx.ellipse(MID - 2, MID + 0.5, 2.4, 1.2, -0.5, 0, Math.PI * 2); ctx.ellipse(MID + 2, MID, 2.4, 1.2, 0.5, 0, Math.PI * 2); ctx.fill()
  },
  'twine-ball': (ctx) => {
    cel(ctx, '#c9a27a', () => ctx.arc(MID, MID, 9, 0, Math.PI * 2), MID, MID, 7, 1.2)
    ctx.strokeStyle = 'rgba(122,82,48,0.75)'; ctx.lineWidth = 0.8
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.ellipse(MID, MID, 8.4, 3 + k * 1.2, k * 0.6, 0, Math.PI * 2); ctx.stroke() }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4
    ctx.beginPath(); ctx.moveTo(MID + 7, MID + 5); ctx.quadraticCurveTo(MID + 12, MID + 8, MID + 10, MID + 13); ctx.stroke()
    ctx.strokeStyle = '#c9a27a'; ctx.lineWidth = 0.8; ctx.stroke()
  },
  // the Potter's set
  'glazed-cup': (ctx) => {
    cel(ctx, '#3f9c8f', () => { ctx.moveTo(MID - 7, MID - 7); ctx.lineTo(MID + 7, MID - 7); ctx.lineTo(MID + 5, MID + 8); ctx.lineTo(MID - 5, MID + 8); ctx.closePath() }, MID, MID, 7, 1.2)
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.4
    ctx.beginPath(); ctx.arc(MID + 7.5, MID, 3, -1.2, 1.2); ctx.stroke()
    ctx.strokeStyle = '#3f9c8f'; ctx.lineWidth = 1.2; ctx.stroke()
    ctx.fillStyle = '#7fd8ca'
    ctx.beginPath(); ctx.moveTo(MID - 6.6, MID - 5); ctx.lineTo(MID + 6.6, MID - 5); ctx.lineTo(MID + 6.4, MID - 3); ctx.quadraticCurveTo(MID + 2, MID - 1, MID + 1.6, MID + 2); ctx.quadraticCurveTo(MID + 1, MID - 2, MID - 6.4, MID - 3); ctx.closePath(); ctx.fill()
  },
  'kiln-cone': (ctx) => {
    cel(ctx, '#e8d9b8', () => { ctx.moveTo(MID - 6, MID + 9); ctx.lineTo(MID + 6, MID + 9); ctx.lineTo(MID + 1, MID - 4); ctx.quadraticCurveTo(MID + 5, MID - 9, MID + 8, MID - 8); ctx.quadraticCurveTo(MID + 2, MID - 12, MID - 1, MID - 5); ctx.closePath() }, MID, MID + 2, 6, 1.2)
    cel(ctx, '#9c7a5a', () => ctx.rect(MID - 8, MID + 9, 16, 2.4), MID, MID + 10, 5, 0.9)
  },
  'potters-rib': (ctx) => {
    cel(ctx, '#7a5230', () => { ctx.moveTo(MID - 9, MID); ctx.bezierCurveTo(MID - 9, MID - 9, MID + 3, MID - 8, MID + 9, MID - 2); ctx.bezierCurveTo(MID + 7, MID + 7, MID - 9, MID + 9, MID - 9, MID); ctx.closePath() }, MID, MID, 8, 1.2)
    ctx.fillStyle = '#2e2008'; ctx.beginPath(); ctx.ellipse(MID - 1, MID, 2.6, 1.6, -0.2, 0, Math.PI * 2); ctx.fill()
    shine(ctx, MID - 2, MID - 1, 5, 1, 1.5)
  },
  // the Beachcomber's set
  'sea-glass': (ctx) => {
    cel(ctx, '#9fd8c0', () => { ctx.moveTo(MID - 8, MID + 2); ctx.quadraticCurveTo(MID - 7, MID - 7, MID + 1, MID - 7); ctx.quadraticCurveTo(MID + 9, MID - 5, MID + 8, MID + 3); ctx.quadraticCurveTo(MID + 4, MID + 8, MID - 2, MID + 7); ctx.quadraticCurveTo(MID - 8, MID + 6, MID - 8, MID + 2); ctx.closePath() }, MID, MID, 7, 1.1)
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(MID - 3, MID - 3, 2.6, 1.3, -0.5, 0, Math.PI * 2); ctx.fill()
  },
  'cork-float': (ctx) => {
    cel(ctx, '#c9a27a', () => ctx.ellipse(MID, MID, 6, 9, 0, 0, Math.PI * 2), MID, MID, 6, 1.2)
    ctx.save(); ctx.beginPath(); ctx.ellipse(MID, MID, 6, 9, 0, 0, Math.PI * 2); ctx.clip()
    ctx.fillStyle = '#c0392b'; ctx.fillRect(MID - 6, MID - 2, 12, 4); ctx.restore()
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(MID, MID - 9); ctx.lineTo(MID, MID - 13); ctx.stroke()
  },
  'whelk-horn': (ctx) => {
    cel(ctx, '#f0d9c8', () => { ctx.moveTo(MID - 9, MID + 2); ctx.quadraticCurveTo(MID - 2, MID - 10, MID + 8, MID - 4); ctx.quadraticCurveTo(MID + 9, MID + 4, MID + 1, MID + 7); ctx.quadraticCurveTo(MID - 5, MID + 8, MID - 9, MID + 2); ctx.closePath() }, MID, MID, 7, 1.2)
    ctx.strokeStyle = 'rgba(160,110,90,0.7)'; ctx.lineWidth = 0.8
    ctx.beginPath(); ctx.arc(MID + 3, MID, 4, 0, Math.PI * 1.6); ctx.stroke()
    ctx.beginPath(); ctx.arc(MID + 3.5, MID - 0.5, 2, 0, Math.PI * 1.6); ctx.stroke()
    cel(ctx, C.brass, () => rr(ctx, MID - 12, MID, 4, 3, 1), MID - 10, MID + 1.5, 2, 0.9)
  },
  // the Clockmaker's set
  'brass-cog': (ctx, time) => {
    ctx.save(); ctx.translate(MID, MID); ctx.rotate(time * 0.4)
    cel(ctx, C.brass, () => {
      for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r = k % 2 === 0 ? 10 : 7.6; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) }
      ctx.closePath(); ctx.arc(0, 0, 3, 0, Math.PI * 2, true)
    }, 0, 0, 8, 1.1, 'evenodd')
    ctx.restore()
  },
  'winding-crank': (ctx) => {
    ctx.lineCap = 'round'
    for (const [w, c] of [[4.2, C.ink], [2.4, '#b88a3a']] as const) {
      ctx.strokeStyle = c; ctx.lineWidth = w
      ctx.beginPath(); ctx.moveTo(MID - 8, MID + 6); ctx.lineTo(MID - 8, MID - 2); ctx.lineTo(MID + 6, MID - 2); ctx.lineTo(MID + 6, MID - 7); ctx.stroke()
    }
    cel(ctx, '#7a5230', () => rr(ctx, MID + 3.5, MID - 13, 5, 7, 2.2), MID + 6, MID - 9.5, 3, 1)
    cel(ctx, C.brass, () => ctx.arc(MID - 8, MID + 7, 2.6, 0, Math.PI * 2), MID - 8, MID + 7, 2, 1)
  },
  'jewellers-loupe': (ctx, time) => {
    cel(ctx, '#2e2a3a', () => { ctx.moveTo(MID - 7, MID - 6); ctx.lineTo(MID + 7, MID - 6); ctx.lineTo(MID + 5, MID + 7); ctx.lineTo(MID - 5, MID + 7); ctx.closePath() }, MID, MID, 7, 1.2)
    ctx.fillStyle = '#bde3ff'; ctx.beginPath(); ctx.ellipse(MID, MID - 6, 7, 2.2, 0, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke()
    const tw = Math.max(0, Math.sin(time * 2))
    ctx.fillStyle = `rgba(255,255,255,${(0.5 + 0.5 * tw).toFixed(3)})`; ctx.fillRect(MID - 3, MID - 7, 2, 1)
  },
  // the Lamplighter's set
  'wick-spool': (ctx) => {
    cel(ctx, '#a07a4a', () => { ctx.rect(MID - 8, MID - 9, 16, 3); ctx.rect(MID - 8, MID + 6, 16, 3) }, MID, MID, 8, 1.1)
    cel(ctx, '#f3ead8', () => ctx.rect(MID - 6, MID - 6, 12, 12), MID, MID, 6, 1)
    ctx.strokeStyle = 'rgba(190,170,130,0.8)'; ctx.lineWidth = 0.6
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(MID - 6, MID - 4 + k * 2.4); ctx.lineTo(MID + 6, MID - 5 + k * 2.4); ctx.stroke() }
  },
  'brass-snuffer': (ctx) => {
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(MID - 10, MID + 10); ctx.lineTo(MID + 2, MID - 2); ctx.stroke()
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 1.6; ctx.stroke()
    cel(ctx, C.brass, () => { ctx.moveTo(MID + 1, MID - 1); ctx.quadraticCurveTo(MID + 2, MID - 10, MID + 7, MID - 10); ctx.quadraticCurveTo(MID + 11, MID - 6, MID + 10, MID + 2); ctx.closePath() }, MID + 6, MID - 4, 5, 1.1)
  },
  'flint-striker': (ctx) => {
    ctx.lineCap = 'round'
    for (const [w, c] of [[5, C.ink], [3, '#6f7a86']] as const) {
      ctx.strokeStyle = c; ctx.lineWidth = w
      ctx.beginPath(); ctx.arc(MID - 1, MID + 1, 7, Math.PI * 0.3, Math.PI * 1.7); ctx.stroke()
    }
    cel(ctx, '#8d8478', () => { ctx.moveTo(MID + 3, MID - 3); ctx.lineTo(MID + 10, MID - 6); ctx.lineTo(MID + 9, MID + 3); ctx.lineTo(MID + 4, MID + 4); ctx.closePath() }, MID + 6, MID, 4, 1)
    ctx.fillStyle = '#ffe27a'; ctx.fillRect(MID + 2, MID - 7, 1.4, 1.4); ctx.fillRect(MID + 5, MID - 9, 1, 1)
  },
  // something the game has no picture for yet: a slate marked with the Hexagon
  unknown: (ctx) => {
    cel(ctx, '#5d6178', () => rr(ctx, MID - 9, MID - 10, 18, 20, 3), MID, MID, 9, 1.2)
    paintHexSigil(ctx, MID, MID, 6, '#fff1c9', 1)
  },
}

/** Other spellings a look may arrive in, and the icon each one wears. */
const ICON_ALIASES: Readonly<Record<string, string>> = {
  'offer-life': 'life', 'spare-candle': 'life', 'offer-embers': 'jar', 'ember-jar': 'jar', 'brimming-jar': 'superjar',
  'offer-wax-drop': 'hourglass', 'wax-drop': 'hourglass', 'half-drop': 'hourglassHalf',
  'offer-ward': 'ward-stone', 'offer-key-finder': 'key-whistle', 'offer-slow-sand': 'damp-wick', 'offer-chime': 'bell',
  chime: 'bell', wisp: 'fairy', 'hex-gem': 'jewel', gem: 'jewel', purse: 'treasure', 'tinder-roll': 'scroll',
  'glyph': 'seal', 'star-chart': 'zodiac', kite: 'wings', 'sun-dial': 'pageTime', 'moon-dial': 'pageSpace',
  keeper: 'princess', 'the-keeper': 'princess', embers: 'ember-shot', ammo: 'ember-shot', lantern: 'wand',
  thimble: 'masons-thimble', 'mason-thimble': 'masons-thimble', glove: 'unsinged-glove', fork: 'hazel-fork',
  'jewelers-loupe': 'jewellers-loupe', loupe: 'jewellers-loupe', 'potter-rib': 'potters-rib', cog: 'brass-cog',
  crank: 'winding-crank', spool: 'wick-spool', snuffer: 'brass-snuffer', striker: 'flint-striker', trowel: 'copper-trowel',
  'stillflame': 'hold', 'kindle-ring': 'ember', 'ward-of-the-wright': 'ward', 'the-stand': 'stand',
  'sickle-of-the-sun': 'sickle', 'tideglass-sling': 'sling',
}

/** The skills keep their own pictures, drawn by `drawSkill`. */
const SKILL_LOOKS: ReadonlySet<string> = new Set(['stand', 'ward', 'sickle', 'ember', 'sling', 'hold'])

/** Every look word the icon painter draws by name; any other word, after its
 *  spelling is folded, gets the plain marked slate. */
export const ITEM_ICON_LOOKS: readonly string[] = Object.freeze([
  ...Object.keys(ITEM_GLOW), ...SKILL_LOOKS, ...Object.keys(ICONS).filter(k => k !== 'unknown'), ...Object.keys(ICON_ALIASES),
].sort())

/** The icon a look word wears: an item kind, a skill, a named icon, or null
 *  when the game has no picture for it. Spelling is folded: case, spaces,
 *  apostrophes and a leading `charm-`, `keepsake-` or `item-` do not matter. */
export function itemIconFor(look: string): string | null {
  if (Object.hasOwn(ITEM_GLOW, look)) return look
  const folded = look.trim().toLowerCase().replace(/['’]/g, '').replace(/[\s_]+/g, '-').replace(/^(charm|keepsake|item|look)-/, '')
  // own keys only: a word like `constructor` is a look the game has no picture for
  const word = Object.hasOwn(ICON_ALIASES, folded) ? ICON_ALIASES[folded] : folded
  if (Object.hasOwn(ITEM_GLOW, word) || SKILL_LOOKS.has(word) || (Object.hasOwn(ICONS, word) && word !== 'unknown')) return word
  const kind = Object.keys(ITEM_GLOW).find(k => k.toLowerCase() === word)
  return kind ?? null
}

/** An item, charm, keepsake, offer or held thing in one of its looks,
 *  filling a `size` square: the held strip's and the look view's picture. */
export function drawItemIcon(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void {
  const word = itemIconFor(look) ?? 'unknown'
  ctx.save()
  ctx.scale(size / TILE, size / TILE)
  ctx.lineJoin = 'round'
  if (Object.hasOwn(ITEM_GLOW, word)) {
    glow(ctx, ITEM_GLOW[word], MID, MID, 13, 0.25)
    paintItem(ctx, word, MID, MID, time, 1)
  } else if (SKILL_LOOKS.has(word)) {
    ctx.translate(MID, MID)
    ctx.scale(0.95, 0.95)
    drawSkill(ctx, word as CombatSkillId, time)
  } else {
    (Object.hasOwn(ICONS, word) ? ICONS[word] : ICONS['unknown'])(ctx, time)
  }
  ctx.restore()
}

// ── the Hush's own props (§5.3) ──────────────────────────────
//
// A stele/chest/barrier paints ONE generic prop per kind — never one of the
// six per-skill icons. Which skill a stele/chest grants (or a barrier needs)
// is named beside it in the room's own beside-prompt (labyrinth-view.ts, M9);
// the per-skill art (planted wand, glass disc, gold crescent…) lives in
// island-treasure.ts's drawSkill, for the gain screen alone (M2/M7).

function item_stele(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const w = 11, h = 20, x = cx - w / 2, y = cy + 8 - h
  const body = new Path2D()
  body.moveTo(x, y + h); body.lineTo(x, y + 4)
  body.quadraticCurveTo(x, y, x + w / 2, y)
  body.quadraticCurveTo(x + w, y, x + w, y + 4)
  body.lineTo(x + w, y + h); body.closePath()
  ctx.fillStyle = '#8a92b8'
  ctx.fill(body)
  ctx.save()
  ctx.clip(body)
  ctx.fillStyle = sol_shade('#8a92b8', -0.32)   // lower-right wedge
  ctx.beginPath(); ctx.ellipse(x + w * 0.72, y + h * 0.7, w * 0.75, h * 0.42, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1
  ctx.stroke(body)
  // a slow-pulsing carved rune — deliberately generic, never a per-skill glyph
  const k = 0.5 + 0.5 * Math.sin(time * 1.6)
  ctx.strokeStyle = `rgba(191,233,255,${(0.4 + 0.4 * k).toFixed(2)})`
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx, y + 5); ctx.lineTo(cx, y + h - 4)
  ctx.moveTo(cx - 3, y + 8); ctx.lineTo(cx + 3, y + 11)
  ctx.moveTo(cx + 3, y + 8); ctx.lineTo(cx - 3, y + 11)
  ctx.stroke()
}

function item_chest(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const w = 16, h = 11, x = cx - w / 2, y = cy + 6 - h
  ctx.fillStyle = '#8a4a12'
  rr(ctx, x, y, w, h, 2); ctx.fill()
  ctx.save()
  rr(ctx, x, y, w, h, 2); ctx.clip()
  ctx.fillStyle = sol_shade('#8a4a12', -0.3)   // lower-right wedge
  ctx.beginPath(); ctx.ellipse(x + w * 0.72, y + h * 0.72, w * 0.6, h * 0.5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#e8902c'
  ctx.fillRect(x, y, w, 3)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1
  rr(ctx, x, y, w, h, 2); ctx.stroke()
  ctx.fillStyle = C.gold
  ctx.fillRect(cx - 1.6, y + 2, 3.2, 5)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8
  ctx.strokeRect(cx - 1.6, y + 2, 3.2, 5)
}

/** Only ever drawn while sealed (the caller in #actors() skips it the instant
 *  it opens) — an ember-lit ward-sigil on plain stone, no brazier, no prop
 *  that survives its own unlock. */
function item_barrier(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const s = 22
  ctx.fillStyle = C.rockDark
  ctx.fillRect(cx - s / 2, cy - s / 2, s, s)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2
  ctx.strokeRect(cx - s / 2, cy - s / 2, s, s)
  const k = 0.5 + 0.5 * Math.sin(time * 2.2)
  glow(ctx, C.EMBER, cx, cy, 9, 0.22 + 0.18 * k)
  ctx.strokeStyle = `rgba(255,143,77,${(0.5 + 0.3 * k).toFixed(2)})`
  ctx.lineWidth = 1.4
  ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx - 4, cy - 4); ctx.lineTo(cx + 4, cy + 4)
  ctx.moveTo(cx + 4, cy - 4); ctx.lineTo(cx - 4, cy + 4)
  ctx.stroke()
}
