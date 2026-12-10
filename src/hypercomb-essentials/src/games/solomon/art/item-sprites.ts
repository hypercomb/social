// games/solomon/art/item-sprites.ts
//
// The door and every pickup in a room, one painter per item kind.

import { TILE } from '../engine/constants.js'
import { C, cel_disc, easeOutBack, glow, rr, sol_shade } from './palette.js'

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
  key: C.DOOR_GOLD, bell: C.DOOR_GOLD, jewel: '#5fd6ff', treasure: C.DOOR_GOLD,
  jar: '#3a86ff', superjar: '#ff7a2a', scroll: '#efe2c0', hourglass: '#5fd6ff',
  hourglassHalf: '#ffb24d', fairy: C.FAIRY, life: '#78b4ff', seal: C.SEAL,
  zodiac: '#ffd76a', wings: C.DOOR_GOLD, pageTime: '#78dcff', pageSpace: '#c8a0ff',
  princess: C.FAIRY,
  // The Hush's own interactables (§5.3) — a generic prop per kind; WHICH skill
  // a stele/chest grants (or a barrier needs) is never painted here, only
  // named beside it in the room's own prompt (labyrinth-view.ts, M9). The six
  // per-skill icons live in island-treasure.ts's drawSkill, for the gain
  // screen alone (M2/M7) — this file never imports it.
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
  switch (kind) {
    case 'key': item_key(ctx, cx, cy, time); break
    case 'bell': item_bell(ctx, cx, cy); break
    case 'jewel': item_jewel(ctx, cx, cy, '#5fd6ff', time); break
    case 'treasure': item_treasure(ctx, cx, cy); break
    case 'jar': item_jar(ctx, cx, cy, '#3a86ff', '#bfe0ff'); break
    case 'superjar': item_jar(ctx, cx, cy, '#ff7a2a', '#ffd08a'); break
    case 'scroll': item_scroll(ctx, cx, cy); break
    case 'hourglass': item_hourglass(ctx, cx, cy, '#5fd6ff'); break
    case 'hourglassHalf': item_hourglass(ctx, cx, cy, '#ffb24d'); break
    case 'fairy': item_fairy(ctx, cx, cy, time, pulse); break
    case 'life': item_life(ctx, cx, cy); break
    case 'seal': item_seal(ctx, cx, cy, time, pulse); break
    case 'zodiac': item_zodiac(ctx, cx, cy, time); break
    case 'wings': item_wings(ctx, cx, cy, time); break
    case 'pageTime': item_page(ctx, cx, cy, time, true); break
    case 'pageSpace': item_page(ctx, cx, cy, time, false); break
    case 'princess': item_princess(ctx, cx, cy, time, pulse); break
    case 'stele': item_stele(ctx, cx, cy, time); break
    case 'chest': item_chest(ctx, cx, cy); break
    case 'barrier': item_barrier(ctx, cx, cy, time); break
  }
  ctx.restore()
}

function item_key(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  // the objective — brighter aura + one orbiting glint
  glow(ctx, C.DOOR_GOLD, cx, cy, 15, 0.35)
  const a = time * 2.2
  glow(ctx, '#fff6d0', cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 3.4, 0.7)
  const ringY = cy - 5, rOut = 5, rIn = 3.2
  // ring, shaft and teeth are now a flat filled silhouette, not bare strokes
  ctx.fillStyle = C.gold
  ctx.beginPath()
  ctx.arc(cx, ringY, rOut, 0, Math.PI * 2)
  ctx.arc(cx, ringY, rIn, 0, Math.PI * 2, true)
  ctx.fill('evenodd')
  ctx.fillRect(cx - 1.5, cy, 3, 9)
  ctx.fillRect(cx, cy + 7.5, 5, 3)
  ctx.fillRect(cx, cy + 3.5, 4, 3)
  ctx.save()   // lower-right wedge on the ring
  ctx.beginPath()
  ctx.arc(cx, ringY, rOut, 0, Math.PI * 2)
  ctx.arc(cx, ringY, rIn, 0, Math.PI * 2, true)
  ctx.clip('evenodd')
  ctx.fillStyle = sol_shade(C.gold, -0.3)
  ctx.beginPath(); ctx.ellipse(cx + rOut * 0.5, ringY + rOut * 0.55, rOut * 0.9, rOut * 0.9, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink   // ink outline tracing the whole silhouette
  ctx.lineWidth = 1.0
  ctx.beginPath(); ctx.arc(cx, ringY, rOut, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath(); ctx.arc(cx, ringY, rIn, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeRect(cx - 1.5, cy, 3, 9)
  ctx.strokeRect(cx, cy + 7.5, 5, 3)
  ctx.strokeRect(cx, cy + 3.5, 4, 3)
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'   // upper-left highlight on the ring
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.arc(cx - 1, ringY - 1, rIn + 0.7, Math.PI * 0.7, Math.PI * 1.5); ctx.stroke()
}

function item_bell(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const bellPath = new Path2D()
  bellPath.moveTo(cx, cy - 7)
  bellPath.quadraticCurveTo(cx + 7, cy - 4, cx + 6, cy + 4)
  bellPath.lineTo(cx - 6, cy + 4)
  bellPath.quadraticCurveTo(cx - 7, cy - 4, cx, cy - 7)
  bellPath.closePath()
  ctx.fillStyle = C.gold
  ctx.fill(bellPath)
  ctx.save()
  ctx.clip(bellPath)
  ctx.fillStyle = sol_shade(C.gold, -0.35)   // lower-right wedge near the mouth
  ctx.beginPath(); ctx.ellipse(cx + 3, cy + 2.5, 5, 4, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.1
  ctx.stroke(bellPath)
  ctx.fillStyle = '#b8860b'; ctx.fillRect(Math.round(cx - 7), Math.round(cy + 4), 14, 2)
  ctx.beginPath(); ctx.arc(cx, cy + 7, 1.6, 0, Math.PI * 2); ctx.fill()
}

function item_jewel(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string, time: number): void {
  const r = 6
  ctx.fillStyle = color
  ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0; ctx.lineJoin = 'round'; ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.4, cy - r * 0.2); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill()
  // deterministic twinkle glint
  const tw = Math.max(0, Math.sin(time * 2.4 + cx))
  if (tw > 0.9) {
    ctx.strokeStyle = `rgba(255,255,255,${(tw - 0.9) * 8})`
    ctx.lineWidth = 0.8
    ctx.beginPath(); ctx.moveTo(cx - 4, cy - 3); ctx.lineTo(cx + 2, cy - 3); ctx.moveTo(cx - 1, cy - 6); ctx.lineTo(cx - 1, cy); ctx.stroke()
  }
}

function item_jar(ctx: CanvasRenderingContext2D, cx: number, cy: number, body: string, flame: string): void {
  ctx.fillStyle = body
  rr(ctx, cx - 5, cy - 3, 10, 9, 3); ctx.fill()
  ctx.save()
  rr(ctx, cx - 5, cy - 3, 10, 9, 3); ctx.clip()
  ctx.fillStyle = sol_shade(body, -0.3)
  ctx.beginPath(); ctx.ellipse(cx + 3, cy + 4, 5, 4, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0
  rr(ctx, cx - 5, cy - 3, 10, 9, 3); ctx.stroke()
  ctx.fillStyle = '#2a2a40'; ctx.fillRect(Math.round(cx - 3), Math.round(cy - 6), 6, 3)
  ctx.fillStyle = flame   // two-tone cartoon flame, outer only gets the ink edge
  ctx.beginPath(); ctx.moveTo(cx, cy - 11); ctx.lineTo(cx - 3, cy - 6); ctx.lineTo(cx + 3, cy - 6); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.7; ctx.lineJoin = 'round'; ctx.stroke()
  ctx.fillStyle = sol_shade(flame, 0.3)
  ctx.beginPath(); ctx.moveTo(cx, cy - 9); ctx.lineTo(cx - 1.6, cy - 6); ctx.lineTo(cx + 1.6, cy - 6); ctx.closePath(); ctx.fill()
}

export function item_hourglass(ctx: CanvasRenderingContext2D, cx: number, cy: number, sand: string): void {
  ctx.fillStyle = '#caa86a'
  ctx.fillRect(Math.round(cx - 6), Math.round(cy - 8), 12, 2); ctx.fillRect(Math.round(cx - 6), Math.round(cy + 6), 12, 2)
  ctx.fillStyle = sand
  ctx.beginPath(); ctx.moveTo(cx - 5, cy - 6); ctx.lineTo(cx + 5, cy - 6); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill()
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 5, cy + 6); ctx.lineTo(cx + 5, cy + 6); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink   // ink outline around the whole hourglass silhouette
  ctx.lineWidth = 0.9
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - 6, cy - 8); ctx.lineTo(cx + 6, cy - 8); ctx.lineTo(cx + 6, cy - 6)
  ctx.lineTo(cx, cy); ctx.lineTo(cx + 6, cy + 6); ctx.lineTo(cx + 6, cy + 8)
  ctx.lineTo(cx - 6, cy + 8); ctx.lineTo(cx - 6, cy + 6)
  ctx.lineTo(cx, cy); ctx.lineTo(cx - 6, cy - 6)
  ctx.closePath()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'   // highlight tick, upper cap's left edge
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(cx - 6, cy - 8); ctx.lineTo(cx - 6, cy - 6.4); ctx.stroke()
}

export function item_fairy(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, pulse: number): void {
  const flap = Math.sin(time * 18) * 3
  glow(ctx, C.FAIRY, cx, cy, 10, 0.4 * pulse)
  ctx.fillStyle = 'rgba(220,200,255,0.85)'
  ctx.beginPath(); ctx.ellipse(cx - 4, cy, 3, 5 + flap, -0.4, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.stroke()
  ctx.beginPath(); ctx.ellipse(cx + 4, cy, 3, 5 + flap, 0.4, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.stroke()
  cel_disc(ctx, cx, cy, 2.6, '#ffd6f0')
}

function item_life(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const hatPath = new Path2D()
  hatPath.moveTo(cx, cy - 7); hatPath.lineTo(cx - 6, cy - 1); hatPath.lineTo(cx + 6, cy - 1); hatPath.closePath()
  ctx.fillStyle = C.hat
  ctx.fill(hatPath)
  ctx.save()
  ctx.clip(hatPath)
  ctx.fillStyle = sol_shade(C.hat, -0.3)   // tiny lower-right wedge
  ctx.beginPath(); ctx.ellipse(cx + 3, cy - 1.5, 3.5, 2.5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 0.8
  ctx.stroke(hatPath)
  cel_disc(ctx, cx, cy + 2, 4, C.face)
  ctx.fillStyle = C.danaRobe; ctx.fillRect(Math.round(cx - 3), Math.round(cy + 3), 6, 4)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.7
  ctx.strokeRect(Math.round(cx - 3), Math.round(cy + 3), 6, 4)
}

function item_treasure(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const sackPath = new Path2D()
  sackPath.moveTo(cx, cy - 6)
  sackPath.quadraticCurveTo(cx + 8, cy - 2, cx + 6, cy + 7)
  sackPath.lineTo(cx - 6, cy + 7)
  sackPath.quadraticCurveTo(cx - 8, cy - 2, cx, cy - 6)
  sackPath.closePath()
  ctx.fillStyle = '#b07a2a'
  ctx.fill(sackPath)
  ctx.save()
  ctx.clip(sackPath)
  ctx.fillStyle = sol_shade('#b07a2a', -0.32)
  ctx.beginPath(); ctx.ellipse(cx + 3, cy + 3.5, 5, 4.5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.1
  ctx.stroke(sackPath)
  ctx.fillStyle = '#7a5018'; ctx.fillRect(Math.round(cx - 5), Math.round(cy - 6), 10, 2)
  // a small flat gold coin-stack glyph in place of drawn text
  ctx.fillStyle = C.gold
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 0.6
  for (const oy of [3, 1, -1]) {
    ctx.beginPath(); ctx.ellipse(cx, cy + oy, 3, 1.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  }
}

function item_scroll(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.fillStyle = '#efe2c0'
  rr(ctx, cx - 7, cy - 4, 14, 8, 2); ctx.fill()
  ctx.save()
  rr(ctx, cx - 7, cy - 4, 14, 8, 2); ctx.clip()
  ctx.fillStyle = sol_shade('#efe2c0', -0.15)   // thin wedge at the bottom-right corner
  ctx.beginPath(); ctx.moveTo(cx + 7, cy + 4); ctx.lineTo(cx + 7, cy + 1); ctx.lineTo(cx + 3, cy + 4); ctx.closePath(); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.0
  rr(ctx, cx - 7, cy - 4, 14, 8, 2); ctx.stroke()
  ctx.fillStyle = '#cdbf95'; ctx.fillRect(Math.round(cx - 7), Math.round(cy - 4), 2, 8); ctx.fillRect(Math.round(cx + 5), Math.round(cy - 4), 2, 8)
  ctx.strokeStyle = '#9a8a5a'; ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(cx - 3, cy - 1); ctx.lineTo(cx + 3, cy - 1); ctx.moveTo(cx - 3, cy + 1); ctx.lineTo(cx + 3, cy + 1); ctx.stroke()
}

function item_seal(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, pulse: number): void {
  const r = 7 + Math.sin(time * 4) * 0.6
  glow(ctx, C.SEAL, cx, cy, 13, 0.4 * pulse)
  ctx.strokeStyle = '#bfe0ff'; ctx.lineWidth = 2; ctx.fillStyle = 'rgba(126,168,255,0.6)'   // flat C.SEAL, higher opacity for a solid gem read
  for (const flip of [0, Math.PI]) {
    ctx.beginPath()
    for (let i = 0; i < 3; i++) {
      const a = flip + i * (Math.PI * 2 / 3) - Math.PI / 2
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)
    }
    ctx.closePath(); ctx.fill(); ctx.stroke()
  }
}

function item_zodiac(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  ctx.fillStyle = '#1b1740'
  rr(ctx, cx - 9, cy - 8, 18, 16, 3); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.1
  rr(ctx, cx - 9, cy - 8, 18, 16, 3); ctx.stroke()
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 0.7   // gold frame, thinner, inside the ink
  rr(ctx, cx - 8, cy - 7, 16, 14, 2.4); ctx.stroke()
  const stars: [number, number][] = [[-5, -3], [0, -5], [4, 1], [-2, 4], [6, 5]]
  ctx.strokeStyle = 'rgba(255,235,160,0.7)'; ctx.lineWidth = 1
  ctx.beginPath()
  stars.forEach(([sx, sy], i) => { i === 0 ? ctx.moveTo(cx + sx, cy + sy) : ctx.lineTo(cx + sx, cy + sy) })
  ctx.stroke()
  ctx.fillStyle = '#fff7d0'
  for (const [sx, sy] of stars) {
    const tw = 1 + (Math.sin(time * 5 + sx) + 1) * 0.6
    ctx.beginPath(); ctx.arc(cx + sx, cy + sy, tw, 0, Math.PI * 2); ctx.fill()
  }
}

function item_wings(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number): void {
  const flap = Math.sin(time * 8) * 2
  ctx.fillStyle = '#ffd24d'
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(cx, cy)
    ctx.quadraticCurveTo(cx + s * 12, cy - 6 - flap, cx + s * 11, cy + 4)
    ctx.quadraticCurveTo(cx + s * 7, cy + 1, cx, cy + 3)
    ctx.closePath(); ctx.fill()
    ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.lineJoin = 'round'; ctx.stroke()
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'   // highlight along the leading edge
    ctx.lineWidth = 0.8
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + s * 12, cy - 6 - flap, cx + s * 11, cy + 4); ctx.stroke()
  }
  ctx.fillStyle = '#fff3c0'; ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill()
}

function item_page(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, isTime: boolean): void {
  ctx.fillStyle = '#efe2c0'
  rr(ctx, cx - 6, cy - 8, 12, 16, 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0   // the existing stroke role now doubles as ink
  rr(ctx, cx - 6, cy - 8, 12, 16, 2); ctx.stroke()
  if (isTime) {
    ctx.strokeStyle = '#2a7ad0'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.stroke()
    const a = time * 1.5
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a * 0.2) * 2, cy + Math.sin(a * 0.2) * 2); ctx.stroke()
  } else {
    ctx.fillStyle = '#7a4fd0'; ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#9b7cff'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.ellipse(cx, cy, 5, 2.4, time * 0.6, 0, Math.PI * 2); ctx.stroke()
    const sa = time * 1.2
    ctx.fillStyle = '#fff7d0'; ctx.beginPath(); ctx.arc(cx + Math.cos(sa) * 5, cy + Math.sin(sa) * 2.4, 1.2, 0, Math.PI * 2); ctx.fill()
  }
}

function item_princess(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, pulse: number): void {
  glow(ctx, C.FAIRY, cx, cy, 16, 0.5 * pulse)
  ctx.fillStyle = 'rgba(220,200,255,0.8)'
  ctx.beginPath(); ctx.ellipse(cx - 6, cy, 4, 8, -0.4, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0; ctx.stroke()
  ctx.beginPath(); ctx.ellipse(cx + 6, cy, 4, 8, 0.4, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0; ctx.stroke()
  ctx.fillStyle = '#ff9ed6'
  ctx.beginPath(); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx - 6, cy + 10); ctx.lineTo(cx + 6, cy + 10); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0; ctx.lineJoin = 'round'; ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'   // highlight on the dress's upper-left
  ctx.lineWidth = 0.9
  ctx.beginPath(); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx - 6, cy + 10); ctx.stroke()
  ctx.fillStyle = '#ffe0c0'; ctx.beginPath(); ctx.arc(cx, cy - 7, 4, 0, Math.PI * 2); ctx.fill()
  ctx.save()
  ctx.beginPath(); ctx.arc(cx, cy - 7, 4, 0, Math.PI * 2); ctx.clip()
  ctx.fillStyle = 'rgba(150,70,60,0.2)'   // lower-right wedge on the face circle
  ctx.beginPath(); ctx.ellipse(cx + 2, cy - 5, 3.2, 3.2, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0
  ctx.beginPath(); ctx.arc(cx, cy - 7, 4, 0, Math.PI * 2); ctx.stroke()
  ctx.fillStyle = '#ffd24d'
  ctx.beginPath()
  ctx.moveTo(cx - 4, cy - 9); ctx.lineTo(cx - 4, cy - 12); ctx.lineTo(cx - 1, cy - 10)
  ctx.lineTo(cx, cy - 13); ctx.lineTo(cx + 1, cy - 10); ctx.lineTo(cx + 4, cy - 12); ctx.lineTo(cx + 4, cy - 9)
  ctx.closePath(); ctx.fill()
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

/** What a part's picture is filled with until its painter is written. */
const ITEM_ICON_STUB = '#c9a45a'

/** An item, charm, keepsake or offer in one of its looks, filling a `size`
 *  square. A plain square until the painter is written. */
export function drawItemIcon(ctx: CanvasRenderingContext2D, _look: string, size: number, _time: number): void {
  ctx.fillStyle = ITEM_ICON_STUB
  ctx.fillRect(0, 0, size, size)
}
