// games/solomon/art/foe-sprites.ts
//
// Every foe in a room, one painter per kind, plus the rift a mirror foe
// comes out of, and the walker and flyer craft helpers they share.

import { TILE } from '../engine/constants.js'
import { C, GROUNDED, blink, cel_body, cel_disc, contactShadow, glow, rr, sol_hash, sol_shade } from './palette.js'

/** Structural view of a foe — the designer synthesizes partial ones, so every
 *  machine-state read stays optional. */
export interface FoeView {
  kind: string; x: number; y: number; w: number; h: number
  alive: boolean; squash: number; dir: number; anim: number
  state?: string; telegraph?: number; ttl?: number; fireCd?: number
}

// ── enemies ─────────────────────────────────────────────────

export function actor_enemy(ctx: CanvasRenderingContext2D, en: FoeView, time: number, pulse: number, danaX: number, danaY: number): void {
  let { x, y, w, h } = en
  if (!en.alive) {
    if (en.squash <= 0) return
    const k = en.squash / 0.4
    const nh = h * Math.max(0.15, k)
    y += h - nh; h = nh
  } else if (GROUNDED.has(en.kind)) {
    contactShadow(ctx, x + w / 2, y + h, w)
  }
  const tg = en.telegraph ?? 0
  switch (en.kind) {
    case 'ghost': foe_ghost(ctx, x, y, w, h, en, time, pulse); break
    case 'neul': foe_neul(ctx, x, y, w, h, en, time, pulse, danaY); break
    case 'sparkball': foe_sparkball(ctx, x, y, w, h, en, time, pulse); break
    case 'demonhead': foe_demonhead(ctx, x, y, w, h, en, time, pulse); break
    case 'gargoil': foe_gargoil(ctx, x, y, w, h, en, time, pulse, tg); break
    case 'saramandor': foe_saramandor(ctx, x, y, w, h, en, time, pulse, tg); break
    case 'dragon': foe_dragon(ctx, x, y, w, h, en, time, pulse, tg); break
    case 'panel': foe_panel(ctx, x, y, w, h, en, time, pulse); break
    default: foe_goblin(ctx, x, y, w, h, en, time, pulse, tg, danaX); break
  }
}

function foe_goblin(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, tg: number, danaX: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const cx = x + w / 2, footY = y + h
  if (!en.alive) {
    walk_carcass(ctx, x, y, w, h, sol_shade(C.goblinDark, -0.4))
    ctx.fillStyle = 'rgba(230,222,196,0.55)'   // tusks poking out of the heap
    ctx.fillRect(Math.round(cx - 4), Math.round(y + h * 0.35), 2, 2)
    ctx.fillRect(Math.round(cx + 2), Math.round(y + h * 0.35), 2, 2)
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const winding = st === 'windup', punching = st === 'punch'
  const charging = st === 'attack', recovering = st === 'recover'
  const stride = Math.sin(anim * 0.34)
  const pant = recovering ? Math.sin(time * 11) * 0.5 + 0.5 : 0     // fast shallow panting
  const crouch = (winding || punching ? h * 0.11 : 0) * (0.35 + 0.65 * tg) + pant * 1.7
  ctx.save()
  if (winding || punching) ctx.translate(walk_shiver(time, (x | 0) + (y | 0), 1.5 * tg), 0)
  if (charging) { ctx.translate(cx, footY); ctx.transform(1, 0, -d * 0.22, 1, 0, 0); ctx.translate(-cx, -footY) }
  if (charging) {   // green afterimages peel off the sprint
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = '#7df096'
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.17 - i * 0.045
      rr(ctx, x - d * i * 7, y + h * 0.26, w, h * 0.74, 6); ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.strokeStyle = `rgba(150,255,170,${(0.12 + 0.14 * pulse)})`
    ctx.lineWidth = 1.3
    for (const k of [0.4, 0.68]) {
      ctx.beginPath(); ctx.moveTo(x - d * 16, y + h * k); ctx.lineTo(x + w * 0.5 - d * w * 0.45, y + h * k); ctx.stroke()
    }
    ctx.restore()
  }
  const torsoTop = y + h * 0.24 + crouch
  const shY = torsoTop + h * 0.10
  const armC = sol_shade(C.goblin, -0.2), armFar = sol_shade(C.goblinDark, -0.1)
  // fist targets per state — the arms are the whole performance
  let fAx: number, fAy: number, fBx: number, fBy: number
  if (winding) { fAx = cx + d * w * 0.48; fAy = torsoTop - 3 - tg * 3; fBx = cx - d * w * 0.32; fBy = torsoTop - 2 - tg * 3 }
  else if (punching) { fAx = cx + d * (w * 0.5 + tg * 2); fAy = y + h * 0.05 - tg * 5 + crouch; fBx = cx - d * w * 0.34; fBy = footY - 2.4 }
  else if (charging) {
    const pump = Math.sin(anim * 0.55) * 5
    fAx = cx + d * (w * 0.30 + pump); fAy = torsoTop + h * 0.18
    fBx = cx + d * (-w * 0.12 - pump); fBy = torsoTop + h * 0.26
  } else if (recovering) { fAx = cx + d * w * 0.56; fAy = footY - 2.4; fBx = cx - d * w * 0.5; fBy = footY - 2.4 }
  else {   // knuckle-drag walk: fists swing, lift, and PLANT alternately
    const liftA = Math.max(0, Math.sin(anim * 0.34 + 0.9)) * 2.8
    const liftB = Math.max(0, -Math.sin(anim * 0.34 + 0.9)) * 2.8
    fAx = cx + d * w * 0.5 + stride * 3.2; fAy = footY - 2.2 - liftA
    fBx = cx - d * w * 0.48 - stride * 3.2; fBy = footY - 2.2 - liftB
  }
  walk_limb(ctx, cx - d * w * 0.24, shY, cx - d * w * 0.55, (shY + fBy) / 2 - 1, fBx, fBy, 3.2 + 2, C.ink)   // ink under, far arm
  walk_limb(ctx, cx - d * w * 0.24, shY, cx - d * w * 0.55, (shY + fBy) / 2 - 1, fBx, fBy, 3.2, armFar)   // far arm behind
  walk_fist(ctx, fBx, fBy, 2.6, armFar, sol_shade(C.goblinDark, -0.45))
  cel_body(ctx, x + w * 0.05, torsoTop, w * 0.9, footY - torsoTop - 1, C.goblin, 6)
  // pot belly — breathing, with an additive sheen
  const breath = 1 + (recovering ? 0.09 * Math.sin(time * 11) : 0.04 * Math.sin(time * 3.2))
  ctx.fillStyle = sol_shade(C.goblin, 0.14)
  ctx.beginPath(); ctx.ellipse(cx - d, footY - h * 0.26, w * 0.35, h * 0.21 * breath, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.stroke()
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = 0.13 * pulse
  ctx.fillStyle = '#d9ffde'
  ctx.beginPath(); ctx.ellipse(cx - d - w * 0.1, footY - h * 0.33, w * 0.17, h * 0.1, -0.4, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = sol_shade(C.goblinDark, -0.3)   // belly crease
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(cx - w * 0.2, footY - h * 0.1); ctx.quadraticCurveTo(cx, footY - h * 0.05, cx + w * 0.2, footY - h * 0.1); ctx.stroke()
  // stumpy legs under the belly — feet plant, no slide
  ctx.fillStyle = sol_shade(C.goblinDark, -0.25)
  const legSt = winding || punching || recovering ? 0 : stride * 2.6
  for (const s of [-1, 1]) {
    const fx = cx + s * w * (winding || punching ? 0.28 : 0.17) + s * legSt
    rr(ctx, fx - 3, footY - 3, 6.5, 3, 1.2); ctx.fill()
  }
  // hunched shoulder yoke looming over the head
  ctx.fillStyle = sol_shade(C.goblin, -0.24)
  rr(ctx, cx - w * 0.5, torsoTop - 3, w, h * 0.2, 7); ctx.fill()
  ctx.strokeStyle = 'rgba(255,220,170,0.3)'
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(cx - w * 0.4, torsoTop - 2); ctx.lineTo(cx + w * 0.18, torsoTop - 2.6); ctx.stroke()
  // head — sunk low in front of the yoke
  const hx = cx + d * w * 0.13, hy = torsoTop + h * 0.06, hr = w * 0.24
  const tw = sol_hash(Math.floor(time * 3) + ((x / TILE) | 0)) * 1.6   // ear twitch
  const earC = sol_shade(C.goblinDark, -0.05)
  walk_poly(ctx, earC, hx - hr * 0.45, hy - hr * 0.45, hx - hr * 1.95, hy - hr * 1.0 - tw,   // far ear, notch bitten
    hx - hr * 1.3, hy - hr * 0.4, hx - hr * 1.1, hy - hr * 0.68, hx - hr * 0.85, hy - hr * 0.15)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.stroke()
  walk_poly(ctx, earC, hx + hr * 0.45, hy - hr * 0.5, hx + hr * 1.35, hy - hr * 1.15 + tw,   // near ear, notch on top edge
    hx + hr * 1.05, hy - hr * 0.72, hx + hr * 1.5, hy - hr * 0.55, hx + hr * 0.85, hy - hr * 0.05)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.stroke()
  cel_disc(ctx, hx, hy, hr, C.goblin)
  // underbite jaw juts forward, tusks up at the corners
  ctx.fillStyle = sol_shade(C.goblin, -0.06)
  rr(ctx, hx - hr * 0.95 + d * 1.5, hy + hr * 0.22, hr * 1.9, hr * 0.72, 2); ctx.fill()
  ctx.fillStyle = '#1a0808'
  ctx.fillRect(Math.round(hx - hr * 0.55 + d * 1.5), Math.round(hy + hr * 0.26 - tg), Math.round(hr * 1.1), 1.6 + tg * 1.4)
  ctx.fillStyle = '#e8e0c8'
  walk_poly(ctx, '#e8e0c8', hx - hr * 0.6 + d * 1.5, hy + hr * 0.3, hx - hr * 0.32 + d * 1.5, hy + hr * 0.3, hx - hr * 0.46 + d * 1.5, hy - hr * 0.16)
  walk_poly(ctx, '#e8e0c8', hx + hr * 0.32 + d * 1.5, hy + hr * 0.3, hx + hr * 0.6 + d * 1.5, hy + hr * 0.3, hx + hr * 0.46 + d * 1.5, hy - hr * 0.16)
  // eyes under a heavy brow — red, TRACKING Dana
  const look = Math.max(-1, Math.min(1, (danaX - hx) / 60))
  const ey = hy - hr * 0.08
  const mad = winding || punching || charging
  if (mad) glow(ctx, C.DEMON_RED, hx, ey + 1, hr, (0.16 + 0.4 * tg) * pulse)
  if (blink(time, ((x / TILE) | 0) * 5 + ((y / TILE) | 0) * 11) < 0.5) {
    ctx.fillStyle = '#efe6da'
    ctx.fillRect(Math.round(hx - hr * 0.62), Math.round(ey), 4, 3)
    ctx.fillRect(Math.round(hx + hr * 0.14), Math.round(ey), 4, 3)
    ctx.fillStyle = mad ? '#ff3020' : '#a01010'
    ctx.fillRect(Math.round(hx - hr * 0.62 + 1 + look * 1.4), Math.round(ey + 0.6), 2, 2)
    ctx.fillRect(Math.round(hx + hr * 0.14 + 1 + look * 1.4), Math.round(ey + 0.6), 2, 2)
  }
  walk_poly(ctx, sol_shade(C.goblinDark, -0.42),   // the brow itself, slanted angrier toward Dana
    hx - hr * 0.95, ey - 3 + (d * look < 0 ? 1.2 : 0), hx + hr * 0.95, ey - 3 + (d * look > 0 ? 1.2 : 0),
    hx + hr * 0.95, ey - 0.6, hx - hr * 0.95, ey - 0.6)
  walk_limb(ctx, cx + d * w * 0.26, shY, cx + d * w * 0.6, (shY + fAy) / 2 - 2, fAx, fAy, 3.6 + 2, C.ink)   // ink under, near arm
  walk_limb(ctx, cx + d * w * 0.26, shY, cx + d * w * 0.6, (shY + fAy) / 2 - 2, fAx, fAy, 3.6, armC)   // near arm in front
  walk_fist(ctx, fAx, fAy, 3, armC, sol_shade(C.goblinDark, -0.45))
  if (punching) glow(ctx, C.SPARK, fAx, fAy, 3.5, 0.35 * tg * pulse)   // cocked fist gleams
  ctx.restore()
}

function foe_gargoil(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, tg: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const cx = x + w / 2, footY = y + h
  const stone = '#a6abd0', wing = '#767a9a'
  if (!en.alive) {   // toppled to rubble: dark slabs + a snapped wing rib
    walk_poly(ctx, sol_shade(stone, -0.55), x + w * 0.06, footY, x + w * 0.3, y + Math.max(1, h * 0.2), x + w * 0.58, footY)
    walk_poly(ctx, sol_shade(stone, -0.63), x + w * 0.42, footY, x + w * 0.64, y + Math.max(1, h * 0.35), x + w * 0.92, footY)
    walk_poly(ctx, sol_shade(wing, -0.5), x + w * 0.6, footY - 1, x + w * 0.76, y + 1, x + w * 0.82, footY - 1)
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const scanning = st === 'scan', winding = st === 'windup'
  const step = Math.sin(anim * 0.2)
  const oy = -Math.abs(step) * 1.1                           // heavy tread: rises mid-stride
  const sweep = scanning ? Math.sin(time * 2.4) : d * 0.5    // head + eye sweep
  const ripple = Math.sin(anim * 0.2 + 1.1) * 1.5
  const rear = tg * 2.5
  // folded bat wings behind, rippling with the walk
  for (const s of [-1, 1]) {
    const rip = ripple * s
    const tipx = cx + s * w * 0.6, tipy = y + h * 0.02 + oy - rip
    const wrx = cx + s * w * 0.4, wry = y + h * 0.3 + oy - rip * 0.5
    walk_poly(ctx, wing, cx + s * w * 0.1, y + h * 0.3 + oy, tipx, tipy, wrx, wry, cx + s * w * 0.33, y + h * 0.64 + oy)
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke()
    walk_poly(ctx, sol_shade(wing, -0.28), cx + s * w * 0.1, y + h * 0.33 + oy, wrx, wry, cx + s * w * 0.29, y + h * 0.62 + oy)
    walk_poly(ctx, sol_shade(wing, 0.18), tipx, tipy, tipx + s * 2.4, tipy - 3.2, tipx + s * 1.2, tipy + 1.5)   // thumb claw
    ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.lineJoin = 'round'; ctx.stroke()
  }
  // stone column legs — feet slabs plant alternately
  for (const s of [-1, 1]) {
    const lx = cx + s * w * 0.16 + s * step * 1.7
    ctx.fillStyle = sol_shade(stone, -0.32)
    ctx.fillRect(Math.round(lx - 2.4), Math.round(footY - h * 0.26), 4.8, Math.round(h * 0.26) - 2)
    ctx.fillStyle = sol_shade(stone, -0.08)
    ctx.fillRect(Math.round(lx - 2.4), Math.round(footY - h * 0.26), 1.4, Math.round(h * 0.26) - 2)
    ctx.fillStyle = sol_shade(stone, -0.48)
    rr(ctx, lx - 3.4, footY - 3, 6.8, 3, 1); ctx.fill()
  }
  // chiseled torso: pelvis, chest split along a center ridge, pauldrons
  const chestTop = y + h * 0.3 + oy - rear * 0.3, waistY = y + h * 0.72 + oy
  walk_poly(ctx, sol_shade(stone, -0.18), cx - w * 0.22, waistY, cx + w * 0.22, waistY, cx + w * 0.18, footY - h * 0.2, cx - w * 0.18, footY - h * 0.2)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke()
  walk_poly(ctx, sol_shade(stone, 0.14), cx - w * 0.33, chestTop, cx, chestTop - 2, cx, waistY, cx - w * 0.25, waistY)     // lit facet
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke()
  walk_poly(ctx, sol_shade(stone, -0.24), cx, chestTop - 2, cx + w * 0.33, chestTop, cx + w * 0.25, waistY, cx, waistY)   // shaded facet
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke()
  walk_poly(ctx, sol_shade(stone, 0.02), cx - w * 0.44, chestTop - 1, cx - w * 0.3, chestTop - 3, cx - w * 0.26, chestTop + h * 0.14, cx - w * 0.4, chestTop + h * 0.12)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke()
  walk_poly(ctx, sol_shade(stone, -0.34), cx + w * 0.3, chestTop - 3, cx + w * 0.44, chestTop - 1, cx + w * 0.4, chestTop + h * 0.12, cx + w * 0.26, chestTop + h * 0.14)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke()
  ctx.strokeStyle = 'rgba(255,220,170,0.3)'   // torch rim along the shoulder line
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(cx - w * 0.4, chestTop - 1.6); ctx.lineTo(cx + w * 0.12, chestTop - 2.6); ctx.stroke()
  ctx.strokeStyle = 'rgba(24,26,40,0.55)'     // chisel seams + pockmarks
  ctx.beginPath(); ctx.moveTo(cx, chestTop - 2); ctx.lineTo(cx, waistY); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(cx - w * 0.24, chestTop + h * 0.16); ctx.lineTo(cx + w * 0.2, chestTop + h * 0.18); ctx.stroke()
  ctx.fillStyle = 'rgba(24,26,40,0.5)'
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(Math.round(cx - w * 0.2 + sol_hash(i * 23 + ((x / TILE) | 0)) * w * 0.4), Math.round(chestTop + h * 0.06 + sol_hash(i * 57) * h * 0.22), 1.2, 1.2)
  }
  // square-jawed head — sweeps while scanning
  const hx = cx + sweep * w * 0.07, hy = y + h * 0.1 + oy
  walk_poly(ctx, sol_shade(stone, 0.2), hx - w * 0.17, hy + 2, hx - w * 0.1, hy - h * 0.06 - rear * 0.4, hx + w * 0.12, hy - h * 0.06 - rear * 0.4, hx + w * 0.17, hy + 2)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke()
  walk_poly(ctx, sol_shade(stone, -0.04), hx - w * 0.17, hy + 2, hx + w * 0.17, hy + 2, hx + w * 0.14, hy + h * 0.14, hx - w * 0.14, hy + h * 0.14)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke()
  walk_poly(ctx, sol_shade(stone, -0.16), hx - w * 0.13, hy + h * 0.12, hx + w * 0.13, hy + h * 0.12, hx + w * 0.11, hy + h * 0.21, hx - w * 0.11, hy + h * 0.21)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke()
  ctx.fillStyle = 'rgba(24,26,40,0.6)'   // mouth slit in the square jaw
  ctx.fillRect(Math.round(hx - w * 0.08), Math.round(hy + h * 0.135), Math.round(w * 0.16), 1.3)
  for (const s of [-1, 1]) {   // faceted horns, lit on the inner edge
    walk_poly(ctx, sol_shade(stone, -0.35), hx + s * w * 0.09, hy - h * 0.04, hx + s * w * 0.2, hy - h * 0.17 - rear, hx + s * w * 0.16, hy - h * 0.02)
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.stroke()
    walk_poly(ctx, sol_shade(stone, 0.26), hx + s * w * 0.09, hy - h * 0.04, hx + s * w * 0.155, hy - h * 0.15 - rear, hx + s * w * 0.125, hy - h * 0.03)
  }
  const browY = hy + h * 0.015
  ctx.fillStyle = sol_shade(stone, -0.45)   // brow ledge + its cast shadow
  ctx.fillRect(Math.round(hx - w * 0.13), Math.round(browY), Math.round(w * 0.26), 2)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(Math.round(hx - w * 0.12), Math.round(browY) + 2, Math.round(w * 0.24), 1)
  // ember eyes slide with the sweep
  const eShift = sweep * 2.2, eyY = browY + 3
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = Math.min(1, 0.5 + 0.4 * pulse)
  ctx.fillStyle = '#ffb648'
  ctx.fillRect(Math.round(hx - 4.6 + eShift), Math.round(eyY), 2.4, 2)
  ctx.fillRect(Math.round(hx + 2.2 + eShift), Math.round(eyY), 2.4, 2)
  ctx.restore()
  glow(ctx, C.EMBER, hx + eShift, eyY + 1, 4.5, (0.2 + 0.35 * tg + (scanning ? 0.1 : 0)) * pulse)
  // windup: inner fire fissures crack open across the chest
  if (winding && tg > 0.05) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineWidth = 1
    ctx.strokeStyle = `rgba(255,128,44,${Math.min(1, (0.3 + 0.5 * tg) * pulse)})`
    const cmy = chestTop + h * 0.15
    for (let i = 0; i < 4; i++) {
      const a0 = sol_hash(i * 41 + 7) * Math.PI * 2
      let px = cx + Math.cos(a0) * w * 0.08, py = cmy + Math.sin(a0) * h * 0.06
      ctx.beginPath(); ctx.moveTo(px, py)
      for (let s = 1; s <= 3; s++) {
        px += ((sol_hash(i * 97 + s * 13) - 0.5) * 7 + Math.cos(a0) * 3.5) * tg
        py += ((sol_hash(i * 53 + s * 29) - 0.5) * 6 + Math.sin(a0) * 3.5) * tg
        ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
    ctx.restore()
    glow(ctx, C.EMBER, cx, cmy, w * (0.2 + 0.35 * tg), 0.3 * tg * pulse)
  }
  fireTelegraph(ctx, x, hy + h * 0.14 - h * 0.45, w, h, d, tg, en.fireCd ?? 99)
}

function foe_dragon(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, tg: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const footY = y + h
  const pink = '#d56fb0'
  if (!en.alive) {
    walk_carcass(ctx, x, y, w, h, sol_shade(pink, -0.58))
    ctx.strokeStyle = sol_shade(pink, -0.72)   // segment creases still read on the heap
    ctx.lineWidth = 1
    for (const t of [0.3, 0.55, 0.8]) { ctx.beginPath(); ctx.moveTo(x + w * t, y + 2); ctx.lineTo(x + w * t, footY - 2); ctx.stroke() }
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const winding = st === 'windup', attacking = st === 'attack'
  const bob = Math.sin(anim * 0.14) * 1                       // slow, heavy bob
  const rear = winding ? tg : attacking ? 1 : 0
  const lift = rear * h * 0.32                                // the front third rears up
  const ax = (t: number): number => d > 0 ? x + w * t : x + w * (1 - t)
  const la = (t: number): number => lift * Math.max(0, (t - 0.4) / 0.6)
  const top = (t: number, k: number): number => footY - h * k + bob - la(t)
  const hx = ax(0.94), hy = footY - h * 0.64 + bob * 0.6 - lift * 0.95, hr = w * 0.135
  // tail whips behind on a slow quadratic
  const whip = Math.sin(anim * 0.17) * 2.6 + Math.sin(time * 1.9) * 0.8
  walk_whip(ctx, ax(0.05), footY - h * 0.15, ax(0.05) - d * w * 0.22, footY - h * 0.32 + whip,
    ax(0.05) - d * w * 0.44, footY - h * 0.1 + whip * 0.6, 6, C.ink, C.ink)   // ink under the tail
  walk_whip(ctx, ax(0.05), footY - h * 0.15, ax(0.05) - d * w * 0.22, footY - h * 0.32 + whip,
    ax(0.05) - d * w * 0.44, footY - h * 0.1 + whip * 0.6, 4, sol_shade(pink, -0.16), 'rgba(255,220,170,0.3)')
  walk_poly(ctx, sol_shade(pink, -0.16), ax(0.05) - d * w * 0.44, footY - h * 0.1 + whip * 0.6,   // spade tip
    ax(0.05) - d * w * 0.53, footY - h * 0.16 + whip * 0.6, ax(0.05) - d * w * 0.5, footY - h * 0.03 + whip * 0.6)
  // far legs step behind the body
  ctx.fillStyle = sol_shade(pink, -0.42)
  for (const p of [0, 1]) {
    const lx = ax(0.26 + p * 0.34) - d * 2 - Math.sin(anim * 0.14 + p * Math.PI) * 2.2
    ctx.fillRect(Math.round(lx - 2), Math.round(footY - h * 0.15), 4, Math.round(h * 0.15) - 2)
    rr(ctx, lx - 3, footY - 3, 6, 3, 1); ctx.fill()
  }
  // the long body: one scalloped path over three arched humps into the neck
  const body = new Path2D()
  body.moveTo(ax(0.03), footY - h * 0.1)
  body.quadraticCurveTo(ax(0.17), top(0.17, 0.54), ax(0.3), top(0.3, 0.34))
  body.quadraticCurveTo(ax(0.43), top(0.43, 0.66), ax(0.56), top(0.56, 0.42))
  body.quadraticCurveTo(ax(0.68), top(0.68, 0.86), ax(0.8), top(0.8, 0.56))     // shoulder — the tallest arch
  body.quadraticCurveTo(ax(0.88), top(0.88, 0.7), ax(0.94), hy + hr * 0.5)
  body.lineTo(ax(0.97), hy + hr * 1.5)
  body.quadraticCurveTo(ax(0.7), footY - 1, ax(0.45), footY - 2)
  body.quadraticCurveTo(ax(0.2), footY - 1, ax(0.03), footY - h * 0.1)
  body.closePath()
  ctx.fillStyle = pink
  ctx.fill(body)
  ctx.save()
  ctx.clip(body)
  ctx.fillStyle = sol_shade(pink, -0.3)   // lower-right cel wedge along the belly
  ctx.beginPath(); ctx.ellipse(x + w * 0.75, footY - h * 0.02, w * 0.5, h * 0.32, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.6
  ctx.lineJoin = 'round'
  ctx.stroke(body)
  ctx.strokeStyle = sol_shade(pink, -0.5)   // saddle creases between segments
  for (const t of [0.3, 0.56]) { ctx.beginPath(); ctx.moveTo(ax(t), top(t, t === 0.3 ? 0.32 : 0.4)); ctx.lineTo(ax(t) - d * 1.5, footY - 3); ctx.stroke() }
  ctx.strokeStyle = 'rgba(255,214,235,0.55)'   // belly plates
  ctx.lineWidth = 1.4
  for (let i = 0; i < 5; i++) {
    const t = 0.14 + i * 0.16
    ctx.beginPath(); ctx.moveTo(ax(t) - 3.4, footY - 3); ctx.quadraticCurveTo(ax(t), footY - 4.8, ax(t) + 3.4, footY - 3); ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(255,220,170,0.32)'   // torch rim riding the two big humps
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(ax(0.38), top(0.43, 0.6)); ctx.quadraticCurveTo(ax(0.43), top(0.43, 0.66) - 1, ax(0.5), top(0.5, 0.56)); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(ax(0.63), top(0.68, 0.78)); ctx.quadraticCurveTo(ax(0.68), top(0.68, 0.86) - 1, ax(0.75), top(0.75, 0.7)); ctx.stroke()
  // near legs — deliberate planted steps
  ctx.fillStyle = sol_shade(pink, -0.3)
  for (const p of [0, 1]) {
    const lx = ax(0.26 + p * 0.34) + d * 2 + Math.sin(anim * 0.14 + p * Math.PI) * 2.2
    ctx.fillRect(Math.round(lx - 2), Math.round(footY - h * 0.16), 4, Math.round(h * 0.16) - 2)
    rr(ctx, lx - 3.2, footY - 3, 6.5, 3, 1); ctx.fill()
  }
  // back spines waving in sequence down the humps
  for (let i = 0; i < 5; i++) {
    const [t, k] = [[0.16, 0.5], [0.29, 0.36], [0.42, 0.62], [0.55, 0.44], [0.67, 0.82]][i]
    const bx = ax(t), by = top(t, k) + 1
    const wob = Math.sin(time * 3.1 - i * 0.85) * 1.5
    walk_poly(ctx, '#f3a6d4', bx - 2.6, by, bx + wob * 0.4 - 0.4, by - h * 0.14 - wob, bx + 2.6, by)
    ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.lineJoin = 'round'; ctx.stroke()
    walk_poly(ctx, sol_shade('#f3a6d4', -0.35), bx + 0.5, by, bx + wob * 0.4 + 0.3, by - h * 0.13 - wob, bx + 2.4, by)
  }
  // the head: skull, brow, snout, and a jaw that actually lifts
  cel_disc(ctx, hx, hy, hr, pink)
  const snx = d > 0 ? hx + hr * 0.3 : hx - hr * 0.3 - w * 0.17
  ctx.fillStyle = sol_shade(pink, 0.06)
  rr(ctx, snx, hy - hr * 0.55, w * 0.17, hr, 2); ctx.fill()
  const open = attacking ? 1 : Math.max(tg * 0.8, Math.max(0, Math.sin(time * 1.3)) * 0.07)
  const jhx = hx + d * hr * 0.25, jhy = hy + hr * 0.42, drop = open * 8
  if (open > 0.15) {   // dark gullet + upper teeth show
    walk_poly(ctx, '#5a1030', jhx, jhy - 1, jhx + d * w * 0.18, hy + hr * 0.2, jhx + d * w * 0.15, jhy + 2.4 + drop * 0.8)
    ctx.fillStyle = '#f2ead8'
    walk_poly(ctx, '#f2ead8', jhx + d * w * 0.1, hy + hr * 0.42, jhx + d * w * 0.14, hy + hr * 0.42, jhx + d * w * 0.12, hy + hr * 0.42 + 2.2)
  }
  walk_poly(ctx, sol_shade(pink, -0.22), jhx - d * 2, jhy + 3.4, jhx, jhy,   // the lower jaw
    jhx + d * w * 0.19, jhy + 1 + drop * 0.4, jhx + d * w * 0.16, jhy + 3 + drop)
  ctx.fillStyle = '#2a0a1c'   // nostril
  ctx.fillRect(Math.round(hx + d * (hr * 0.3 + w * 0.13)), Math.round(hy - hr * 0.35), 1.6, 1.6)
  ctx.strokeStyle = sol_shade(pink, -0.55)   // brow ridge
  ctx.lineWidth = 1.4
  ctx.beginPath(); ctx.moveTo(hx + d * hr * 0.65, hy - hr * 0.55); ctx.lineTo(hx - d * hr * 0.15, hy - hr * 0.75); ctx.stroke()
  if (blink(time, ((x / TILE) | 0) * 7 + 3) < 0.5) {   // slit-pupil eye + catchlight
    ctx.fillStyle = '#ffe9f4'
    ctx.fillRect(Math.round(hx + d * hr * 0.1) - 1.5, Math.round(hy - hr * 0.35), 3, 2.6)
    ctx.fillStyle = '#5a1030'
    ctx.fillRect(Math.round(hx + d * hr * 0.1) - 0.5, Math.round(hy - hr * 0.35), 1, 2.6)
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillRect(Math.round(hx + d * hr * 0.1) - 1.5, Math.round(hy - hr * 0.35), 1, 1)
  }
  // windup: throat kindles; attack: muzzle flash pulses at the open maw
  if (winding && tg > 0.05) {
    glow(ctx, C.EMBER, ax(0.9), hy + hr * 1.4, 3 + tg * 7, tg * 0.55 * pulse)
    glow(ctx, C.EMBER, hx, hy + hr * 0.6, 2 + tg * 4, tg * 0.4 * pulse)
  }
  if (attacking) {
    const flash = 0.55 + 0.45 * Math.sin(time * 26)
    const mawX = hx + d * (hr * 0.3 + w * 0.17), mawY = hy + hr * 0.35
    glow(ctx, C.TORCH, mawX + d * 3, mawY, 7 + flash * 5, (0.3 + 0.35 * flash) * pulse)
    glow(ctx, C.SPARK, mawX + d * 2, mawY, 3.5, 0.5 * flash * pulse)
  }
  fireTelegraph(ctx, x, hy + 2 - h * 0.45, w, h, d, tg, en.fireCd ?? 99)
}

function foe_saramandor(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, tg: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const footY = y + h
  const base = '#ff7a2a'
  if (!en.alive) {
    walk_carcass(ctx, x, y, w, h, sol_shade('#8a4118', -0.2))
    ctx.strokeStyle = sol_shade('#8a4118', -0.4)   // limp tail
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(x + w * 0.2, footY - 2); ctx.lineTo(x - w * 0.15, footY - 1); ctx.stroke()
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const winding = st === 'windup', fleeing = st === 'flee'
  const ax = (t: number): number => d > 0 ? x + w * t : x + w * (1 - t)
  const und = (t: number): number => Math.sin(anim * 0.45 - t * 4.6) * (fleeing ? 0.7 : 1.5)   // travelling body wave
  const lidft = winding ? tg * 2.8 : 0
  const stretch = fleeing ? 0.1 : 0                     // body pulls LONG in the sprint away
  const hx = ax(0.96 + stretch), hy = footY - h * 0.26 - lidft
  ctx.save()
  if (winding) ctx.translate(walk_shiver(time, (x | 0), 0.9 * tg), 0)
  // S-curled tail sweeping behind
  const sway = Math.sin(anim * 0.45 + 1.3) * (fleeing ? 1 : 2.4)
  walk_whip(ctx, ax(0.08 - stretch * 0.6), footY - h * 0.17, ax(0.08) - d * w * 0.18, footY - h * 0.34 - sway,
    ax(0.08) - d * w * (fleeing ? 0.5 : 0.4), footY - 2.5 + sway * 0.5, 3.2, sol_shade(base, -0.12), 'rgba(255,220,170,0.35)')
  // legs: four scampering nubs — or two blur streaks in the flee
  if (fleeing) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(255,170,90,${0.25 + 0.15 * pulse})`
    ctx.lineWidth = 1.4
    for (const k of [3.2, 5.6]) {
      ctx.beginPath(); ctx.moveTo(ax(0.05) - d * 7, footY - k); ctx.lineTo(ax(0.75), footY - k); ctx.stroke()
    }
    ctx.fillStyle = '#ffc07a'   // kicked-up dust flecks trail off
    for (let i = 0; i < 3; i++) {
      const p = (time * 2.2 + sol_hash(i * 19) * 0.9) % 1
      ctx.globalAlpha = (1 - p) * 0.5
      ctx.fillRect(ax(0.05) - d * (4 + p * 12), footY - 2 - p * 4 - i * 1.5, 1.6, 1.6)
    }
    ctx.restore()
  } else {
    const legC = sol_shade(base, -0.32)
    for (let i = 0; i < 4; i++) {
      const pair = i >> 1, side = i & 1
      const ph = anim * 0.6 + pair * 1.6 + side * Math.PI
      const hipX = ax(0.3 + pair * 0.36), hipY = footY - h * 0.16
      const swing = Math.sin(ph) * 3
      const fy = footY - Math.max(0, Math.sin(ph + 0.7)) * 2
      walk_limb(ctx, hipX, hipY, hipX + d * swing * 0.5, hipY + 2.5, hipX + d * swing, fy - 1, 1.8, legC)
      ctx.fillStyle = legC
      ctx.fillRect(Math.round(hipX + d * swing) - 1, Math.round(fy) - 2, 2.2, 1.8)
    }
  }
  // the low sinuous body — one path, one gradient, arched mid
  const body = new Path2D()
  body.moveTo(ax(0.04 - stretch * 0.6), footY - h * 0.1)
  body.quadraticCurveTo(ax(0.3), footY - h * 0.36 + und(0.3), ax(0.58), footY - h * 0.3 + und(0.58))
  body.quadraticCurveTo(ax(0.78), footY - h * 0.34 + und(0.78) - lidft * 0.7, ax(0.9 + stretch), hy - h * 0.06)
  body.quadraticCurveTo(hx + d * w * 0.16, hy - h * 0.04, hx + d * w * 0.14, hy + h * 0.08)   // blunt newt snout
  body.quadraticCurveTo(hx + d * w * 0.06, hy + h * 0.14, ax(0.86 + stretch), footY - 2.5)
  body.quadraticCurveTo(ax(0.5), footY - 1.5, ax(0.04 - stretch * 0.6), footY - h * 0.1)
  body.closePath()
  ctx.fillStyle = base
  ctx.fill(body)
  ctx.save()
  ctx.clip(body)
  ctx.fillStyle = sol_shade(base, -0.3)   // lower-right cel wedge
  ctx.beginPath(); ctx.ellipse(ax(0.65), footY - h * 0.05, w * 0.4, h * 0.3, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  ctx.stroke(body)
  // bright belly stripe hugging the underside (+ faint additive echo)
  ctx.strokeStyle = 'rgba(255,208,138,0.85)'
  ctx.lineWidth = 1.8
  ctx.beginPath(); ctx.moveTo(ax(0.12), footY - 2.6); ctx.quadraticCurveTo(ax(0.5), footY - 3.6, ax(0.86 + stretch), footY - 3); ctx.stroke()
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = 0.15 * pulse
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(ax(0.12), footY - 2.6); ctx.quadraticCurveTo(ax(0.5), footY - 3.6, ax(0.86 + stretch), footY - 3); ctx.stroke()
  ctx.restore()
  // face: forward-fixed eye + catchlight, mouth line
  if (blink(time, ((x / TILE) | 0) * 3 + ((y / TILE) | 0) * 13) < 0.5) {
    ctx.fillStyle = '#fff2d8'
    ctx.beginPath(); ctx.arc(hx + d * w * 0.02, hy - 0.5, 2, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#38160a'
    ctx.beginPath(); ctx.arc(hx + d * (w * 0.02 + 0.8), hy - 0.4, 1, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillRect(Math.round(hx + d * w * 0.02) - 1, Math.round(hy) - 2, 1, 1)
  }
  ctx.strokeStyle = sol_shade(base, -0.5)
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(hx + d * w * 0.13, hy + h * 0.06); ctx.lineTo(hx + d * w * 0.02, hy + h * 0.08); ctx.stroke()
  // flame crest — teardrops flicker down the spine; tall in windup, pinned flat in the flee
  for (let i = 0; i < 4; i++) {
    const t = 0.5 + i * 0.15
    const bx = ax(t + (i === 3 ? stretch : 0))
    const by = (i === 3 ? hy - h * 0.05 : footY - h * 0.33 + und(t)) + 0.5
    const flick = 0.72 + sol_hash(Math.floor(time * 15) + i * 7) * 0.45
    const hgt = h * (0.16 + (i === 1 ? 0.07 : 0) + (i === 3 ? 0.04 : 0)) * (1 + tg) * flick * (fleeing ? 0.42 : 1)
    walk_flame(ctx, bx, by, 2.6, hgt, -d * (fleeing ? 4.5 : 1.2), (0.5 + 0.28 * pulse))
  }
  // ember drip stretching off the jaw
  const dp = (time * 1.1 + sol_hash((x / TILE) | 0)) % 1
  const jawX = hx + d * w * 0.1
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = (1 - dp) * 0.7
  ctx.fillStyle = '#ffb073'
  ctx.fillRect(jawX - 0.7, hy + h * 0.1 + dp * 7, 1.5, 1.5 + dp * 2.5)
  ctx.restore()
  glow(ctx, C.EMBER, jawX, hy + h * 0.1 + dp * 7, 2.5, (1 - dp) * 0.45 * pulse)
  fireTelegraph(ctx, x, hy + 1 - h * 0.45, w, h, d, tg, en.fireCd ?? 99)
  ctx.restore()
}

/** The shared fire-spitter windup cue: a banked maw coal that builds to
 *  white-hot, two inhale streaks converging on the maw, and spark motes drawn
 *  down the throat. Falls back to a subtle coal just before an untelegraphed
 *  shot (fireCd small). Deterministic — animation keys off tg itself. */
function fireTelegraph(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, dir: number, tg: number, fireCd: number): void {
  const amt = Math.max(tg, fireCd < 0.5 ? 0.25 : 0)
  if (amt <= 0.02) return
  const mx = dir > 0 ? x + w : x
  const my = y + h * 0.45
  glow(ctx, C.DEMON_RED, mx, my, 5 + amt * 11, amt * 0.7)
  glow(ctx, C.EMBER, mx + dir * 2, my, 3 + amt * 5, amt * 0.5)
  if (amt > 0.55) glow(ctx, C.SPARK, mx + dir * 2, my, 2 + (amt - 0.55) * 7, (amt - 0.55) * 1.3)
  if (tg <= 0.2) return
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  // two inhale streaks — their spread narrows as the breath peaks
  const reach = 10 + tg * 8
  ctx.strokeStyle = `rgba(255,140,88,${0.55 * tg})`
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  for (const off of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(mx + dir * reach, my + off * (6 - 3.5 * tg))
    ctx.quadraticCurveTo(mx + dir * reach * 0.45, my + off * (2.5 - tg), mx + dir * 2.5, my + off * 0.8)
    ctx.stroke()
  }
  // spark motes marching into the maw as tg builds
  ctx.fillStyle = '#ffd24a'
  for (let i = 0; i < 3; i++) {
    const p = (tg * 2.4 + sol_hash(i * 17 + 3)) % 1
    ctx.globalAlpha = (0.2 + 0.6 * p) * tg
    ctx.fillRect(mx + dir * ((reach + 4) * (1 - p) + 2) - 0.8, my + (i - 1) * 2.6 * (1 - p) - 0.8, 1.7, 1.7)
  }
  ctx.restore()
}

function foe_ghost(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number): void {
  const cx = x + w / 2
  const d = en.dir >= 0 ? 1 : -1
  if (!en.alive) {   // the shroud collapses: a dim rag with two dead sockets
    fly_husk(ctx, x, y, w, h, '#3a4770', 0.5)
    ctx.fillStyle = 'rgba(14,18,40,0.8)'
    ctx.fillRect(Math.round(cx - 5), Math.round(y + h * 0.28), 3, Math.max(1, h * 0.4))
    ctx.fillRect(Math.round(cx + 2), Math.round(y + h * 0.28), 3, Math.max(1, h * 0.4))
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const tg = en.telegraph ?? 0
  const hunting = st === 'hunt', stunned = st === 'stun'
  const seed = ((x / TILE) | 0) * 7 + ((y / TILE) | 0) * 13
  const ph = anim * 0.08
  const bob = stunned ? 0 : Math.sin(time * 1.7 + seed) * 0.7
  // deflate on the stun: the dome sags, the hem stops rippling
  const capY = y + h * (stunned ? 0.26 : 0.05) + bob
  const hemY = y + h * (stunned ? 0.93 : 0.86) + bob * 0.4
  const rx = w * (stunned ? 0.5 : 0.44)
  const lean = hunting ? d * (2.2 + tg * 1.6) : 0
  const stream = hunting ? 7 + tg * 3.5 : stunned ? 0.5 : 1.8
  const amp = stunned ? 0.5 : hunting ? 1.3 : 2.3

  glow(ctx, C.GHOST_COOL, cx + lean * 0.5, y + h * 0.5 + bob, w * (hunting ? 1.05 : 0.82), (hunting ? 0.34 : 0.2) * pulse)
  if (hunting) {   // two faint speed lines peeling off the stream
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(190,215,255,${0.1 + 0.13 * pulse})`
    ctx.lineWidth = 1.2
    ctx.lineCap = 'round'
    for (const k of [0.34, 0.6]) {
      ctx.beginPath()
      ctx.moveTo(cx - d * (w * 0.5 + 16), y + h * k + bob)
      ctx.lineTo(cx - d * w * 0.42, y + h * (k + 0.03) + bob)
      ctx.stroke()
    }
    ctx.restore()
  }
  const veil = fly_veilPath(cx, capY, rx, hemY, ph, amp, lean, d, stream, stunned ? 2.5 : 3.5)
  // 1) the outer veil — two flat translucent layers, not a gradient sheet
  ctx.save()
  ctx.fillStyle = 'rgba(140,160,220,0.55)'   // darker base sheet
  ctx.fill(veil)
  ctx.save()
  ctx.clip(veil)
  const shoulderY = capY + (hemY - capY) * 0.32
  ctx.fillStyle = 'rgba(200,215,255,0.35)'   // lighter upper-body sheet
  ctx.fillRect(cx - rx * 1.6, capY - 4, rx * 3.2, shoulderY - capY + 4)
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'   // one highlight
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(cx - rx * 0.55, capY + 3); ctx.lineTo(cx - rx * 0.2, capY - 1); ctx.stroke()
  ctx.restore()
  ctx.strokeStyle = 'rgba(28,18,48,0.5)'   // soft ink edge — no hard outline on a ghost
  ctx.lineWidth = 1.2
  ctx.stroke(veil)
  // 2) the core wisp — a brighter body drifting inside on its own slow phase
  ctx.clip(veil)
  const wx = cx + lean * 0.7 + Math.sin(time * 0.9 + seed) * w * 0.09 - (hunting ? d * 2.5 : 0)
  const wy = y + h * 0.46 + Math.cos(time * 0.72 + seed * 1.7) * h * 0.07 + bob
  const cg = ctx.createRadialGradient(wx - 2, wy - 3, 1, wx, wy, w * 0.36)
  cg.addColorStop(0, 'rgba(255,255,255,0.85)')
  cg.addColorStop(0.45, 'rgba(207,224,255,0.42)')
  cg.addColorStop(1, 'rgba(150,180,235,0)')
  ctx.fillStyle = cg
  ctx.fillRect(x - w * 0.6, y - h * 0.2, w * 2.2, h * 1.5)
  ctx.restore()

  const ex = cx + lean, ey = y + h * 0.38 + bob
  const dx = w * 0.16
  if (stunned) {   // dizzy spirals + a deterministic star orbit over the crown
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.globalAlpha = 0.85
      fly_spiral(ctx, ex + s * dx, ey, 3.4, time * 5.5 * s, '#2c3768', 1.3)
      ctx.restore()
    }
    for (let i = 0; i < 3; i++) {
      const a = time * 2.3 + i * (Math.PI * 2 / 3)
      fly_star(ctx, ex + Math.cos(a) * w * 0.46, capY - 1 + Math.sin(a) * h * 0.11, 2.2 + Math.sin(a) * 0.5,
        time * 3 + i, C.SPARK, (0.45 + 0.3 * Math.sin(a)) * pulse)
    }
    ctx.strokeStyle = 'rgba(30,38,74,0.55)'   // a slack, dumbfounded mouth
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(ex - 3, ey + h * 0.16); ctx.quadraticCurveTo(ex, ey + h * 0.19, ex + 3, ey + h * 0.16)
    ctx.stroke()
    return
  }
  // hollow sockets — angled inward, deeper on the hunt
  for (const s of [-1, 1]) {
    ctx.save()
    ctx.translate(ex + s * dx, ey)
    ctx.rotate(s * (hunting ? 0.34 : 0.16))
    ctx.fillStyle = hunting ? 'rgba(10,8,22,0.9)' : 'rgba(20,26,54,0.72)'
    ctx.beginPath()
    ctx.ellipse(0, 0, 2.6 + (hunting ? 0.5 : 0), 3.6 + (hunting ? 0.8 : 0), 0, 0, Math.PI * 2)
    ctx.fill()
    if (hunting) {   // the sockets IGNITE — molten pupil straining toward Dana
      ctx.fillStyle = '#ff6a24'
      ctx.beginPath(); ctx.ellipse(d * 0.6, 0.3, 1.5, 2.4, 0, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#fff1c0'
      ctx.beginPath(); ctx.ellipse(d * 0.7, 0.2, 0.7, 1.2, 0, 0, Math.PI * 2); ctx.fill()
    }
    ctx.restore()
  }
  if (hunting) {
    glow(ctx, C.EMBER, ex - dx + d, ey, 4.2 + tg, (0.35 + 0.3 * tg) * pulse)
    glow(ctx, C.EMBER, ex + dx + d, ey, 4.2 + tg, (0.35 + 0.3 * tg) * pulse)
    glow(ctx, C.DEMON_RED, ex + d * 2, ey + 1, 8 + tg * 3, 0.18 * pulse)
  }
}

function foe_neul(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, danaY: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const tone = '#a98fe0'
  if (!en.alive) {   // crumpled: a dark heap with one wing still half-open
    fly_husk(ctx, x, y, w, h, sol_shade(tone, -0.55), 0.9)
    fly_poly(ctx, sol_shade(tone, -0.68), x + w * 0.3, y + h, x + w * 0.7, y + Math.max(1, h * 0.15), x + w * 0.92, y + h)
    return
  }
  const st = en.state ?? 'hover'
  const anim = en.anim ?? 0
  const tg = en.telegraph ?? 0
  const swooping = st === 'swoop', winding = st === 'windup'
  const aligning = st === 'align', rising = st === 'rise'
  const seed = ((x / TILE) | 0) * 5 + ((y / TILE) | 0) * 11
  const rate = swooping || winding ? 0 : rising ? 0.2 : aligning ? 0.16 : 0.09
  const fp = anim * rate * 6
  // wing angle: negative = raised. Rise beats a heavy asymmetric upstroke.
  let fa: number, tipFa: number, span: number
  if (winding) { fa = -1.15; tipFa = -1.05; span = w * 0.72 }
  else if (swooping) { fa = 0.72; tipFa = 0.86; span = w * 0.56 }
  else {
    const raw = Math.sin(fp), rawLag = Math.sin(fp - 0.55)
    const gain = rising ? 1 : aligning ? 0.75 : 0.9
    fa = (raw > 0 ? raw * (rising ? 0.42 : 0.8) : raw * (rising ? 1.3 : 0.9)) * gain
    tipFa = (rawLag > 0 ? rawLag * (rising ? 0.42 : 0.8) : rawLag * (rising ? 1.3 : 0.9)) * gain
    span = w * (rising ? 0.74 : 0.7)
  }
  const stroke = rising ? Math.max(0, Math.sin(fp)) * 1.6 : 0   // body sinks on the upstroke
  const bx = x + w / 2, by = y + h * 0.5 + stroke
  const R = w * 0.29
  glow(ctx, tone, bx, by, w * (swooping ? 1.05 : 0.85), (0.16 + tg * 0.3) * pulse)

  ctx.save()
  if (winding) ctx.translate(fly_shiver(time, seed, 1.7 * tg), fly_shiver(time, seed + 5, 1.1 * tg))
  if (swooping) {   // shear the whole bat back into a dart + violet dive streaks
    ctx.translate(bx, by); ctx.transform(1, 0, -d * 0.3, 1, 0, 0); ctx.translate(-bx, -by)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(180,150,255,${0.16 + 0.16 * pulse})`
    ctx.lineWidth = 1.3
    ctx.lineCap = 'round'
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.moveTo(bx - d * (14 + i * 7), by + (i - 1) * 5)
      ctx.lineTo(bx - d * (2 + i * 2), by + (i - 1) * 2.4)
      ctx.stroke()
    }
    ctx.restore()
  }
  // far wing goes down first (dimmer, behind the body); the near wing lands last
  fly_wing(ctx, bx - R * 0.62, by - R * 0.2, bx - R * 0.2, by + R * 0.7, span, fa, tipFa, -1, sol_shade(tone, -0.16), pulse)
  // ears — pointed, with an inner shade
  for (const s of [-1, 1]) {
    fly_poly(ctx, sol_shade(tone, -0.22), bx + s * R * 0.34, by - R * 0.74, bx + s * R * 0.86, by - R * 1.62 - stroke * 0.4, bx + s * R * 0.82, by - R * 0.5)
    fly_poly(ctx, sol_shade(tone, -0.48), bx + s * R * 0.46, by - R * 0.72, bx + s * R * 0.76, by - R * 1.3 - stroke * 0.3, bx + s * R * 0.7, by - R * 0.56)
  }
  // fuzzy round body — a scalloped fur silhouette, flat cel-shaded
  const bodyPath = new Path2D()
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22) * Math.PI * 2
    const fr = R + sol_hash(i * 13 + seed) * 1.5 + Math.sin(a * 5 + time * 1.8) * 0.3
    const px = bx + Math.cos(a) * fr, py = by + Math.sin(a) * fr * 1.04
    if (i === 0) bodyPath.moveTo(px, py); else bodyPath.lineTo(px, py)
  }
  bodyPath.closePath()
  ctx.fillStyle = tone
  ctx.fill(bodyPath)
  ctx.save()
  ctx.clip(bodyPath)
  ctx.fillStyle = sol_shade(tone, -0.3)   // lower-right cel wedge
  ctx.beginPath(); ctx.ellipse(bx + R * 0.5, by + R * 0.55, R * 0.9, R * 0.9, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgba(255,255,255,0.26)'   // upper-left highlight
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.arc(bx - R * 0.35, by - R * 0.35, R * 0.5, -2.4, -0.6); ctx.stroke()
  ctx.strokeStyle = C.ink   // scalloped edge, true ink
  ctx.lineWidth = 1.2
  ctx.lineJoin = 'round'
  ctx.stroke(bodyPath)
  // tiny feet tucked under the belly
  ctx.strokeStyle = sol_shade(tone, -0.5)
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(bx + s * R * 0.3, by + R * 0.82)
    ctx.quadraticCurveTo(bx + s * R * 0.46, by + R * 1.12, bx + s * R * 0.2, by + R * 1.16)
    ctx.stroke()
  }
  // ONE big cyclops eye — narrowed on the stalk, dilated in the windup
  const eR = R * (0.58 + tg * 0.16) * (aligning ? 1 : 1.04)
  const eyx = bx + d * R * 0.1, eyy = by - R * 0.1
  const squint = aligning ? 0.5 : 1
  ctx.fillStyle = 'rgba(24,14,44,0.5)'   // socket shade behind the sclera
  ctx.beginPath(); ctx.ellipse(eyx, eyy + 0.6, eR * 1.12, eR * squint * 1.12, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#f4eeff'
  ctx.beginPath(); ctx.ellipse(eyx, eyy, eR, eR * squint, 0, 0, Math.PI * 2); ctx.fill()
  const track = Math.max(-1, Math.min(1, (danaY - by) / 46))
  const pR = eR * (winding ? 0.62 : swooping ? 0.5 : 0.4)
  ctx.fillStyle = '#7a4fd0'   // iris
  ctx.beginPath(); ctx.ellipse(eyx + d * eR * 0.16, eyy + track * eR * squint * 0.4, pR * 1.5, pR * 1.5 * squint, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#150a2c'   // pupil tracks Dana vertically
  ctx.beginPath(); ctx.ellipse(eyx + d * eR * 0.2, eyy + track * eR * squint * 0.46, pR, pR * squint, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.beginPath(); ctx.arc(eyx + d * eR * 0.2 - pR * 0.34, eyy + track * eR * squint * 0.46 - pR * 0.42, pR * 0.3, 0, Math.PI * 2); ctx.fill()
  if (aligning) {   // the narrowing lids themselves
    ctx.fillStyle = sol_shade(tone, -0.08)
    ctx.fillRect(eyx - eR - 1, eyy - eR - 1, eR * 2 + 2, eR * (1 - squint) + 1)
    ctx.fillRect(eyx - eR - 1, eyy + eR * squint, eR * 2 + 2, eR * (1 - squint) + 1)
  }
  if (winding || swooping) glow(ctx, tone, eyx, eyy, eR * 2.2, (0.14 + 0.3 * tg) * pulse)
  // mouth: fangs always show; the maw gapes on the dive
  const mY = by + R * 0.6
  if (swooping || tg > 0.55) {
    ctx.fillStyle = '#2a0e2c'
    ctx.beginPath(); ctx.ellipse(bx + d * R * 0.06, mY + 0.6, R * 0.34, R * 0.3 * (swooping ? 1 : tg), 0, 0, Math.PI * 2); ctx.fill()
  }
  fly_poly(ctx, '#f6f1e0', bx - R * 0.26, mY, bx - R * 0.08, mY, bx - R * 0.17, mY + R * 0.34)
  fly_poly(ctx, '#f6f1e0', bx + R * 0.08, mY, bx + R * 0.26, mY, bx + R * 0.17, mY + R * 0.34)
  fly_wing(ctx, bx + R * 0.62, by - R * 0.2, bx + R * 0.2, by + R * 0.7, span, fa, tipFa, 1, tone, pulse)
  ctx.restore()
}

let SPARK_CORE: HTMLCanvasElement | null = null
function sparkCore(): HTMLCanvasElement {
  if (SPARK_CORE) return SPARK_CORE
  const cv = document.createElement('canvas')
  cv.width = cv.height = 96
  const x = cv.getContext('2d')!
  const g = x.createRadialGradient(48, 48, 0, 48, 48, 48)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.14, 'rgba(255,253,222,0.98)')
  g.addColorStop(0.3, '#ffe14a')
  g.addColorStop(0.5, 'rgba(255,158,26,0.5)')
  g.addColorStop(0.74, 'rgba(255,92,12,0.16)')
  g.addColorStop(1, 'rgba(255,60,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 96, 96)
  return SPARK_CORE = cv
}

function foe_sparkball(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number): void {
  const cx = x + w / 2, cy = y + h / 2
  if (!en.alive) {   // the plasma fizzles: a cold slag pellet with two dying motes
    fly_husk(ctx, x, y, w, h, '#5c3a10', 0.85)
    glow(ctx, C.EMBER, cx, y + h * 0.5, w * 0.3, 0.12 * pulse)
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const tg = en.telegraph ?? 0
  const charged = st === 'attack', winding = st === 'windup'
  const throb = winding ? 1 + Math.sin(time * 30) * 0.22 * tg : 1
  const r = w * 0.4 * throb * (charged ? 1.3 : 1)
  const q = Math.floor(time * 20)
  const spin = anim * 0.3 + time * 0.6

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  // 1) the core itself
  ctx.globalAlpha = Math.min(1, (0.7 + 0.3 * pulse) * (charged ? 1 : 0.92))
  ctx.drawImage(sparkCore(), cx - r * 1.7, cy - r * 1.7, r * 3.4, r * 3.4)
  // 2) arc bolts writhing around the core — doubled in the supercharge
  const bolts = charged ? 6 : 3
  const jag = charged ? 0.34 : 0.22
  for (let i = 0; i < bolts; i++) {
    const a0 = spin * (i % 2 === 0 ? 1 : -1.35) + i * (Math.PI * 2 / bolts)
    fly_bolt(ctx, cx, cy, r * (0.95 + sol_hash(q * 5 + i) * 0.5), a0, 1.5 + sol_hash(q + i * 3) * 1.1,
      q, i, jag, charged ? '#ffb43a' : '#ff9a2a', charged ? '#ffffff' : '#fff7c0',
      (0.65 + 0.3 * pulse) * (charged ? 1 : 0.85))
  }
  ctx.globalAlpha = 1
  // 3) the containment ring — tightens + throbs in the windup, SHATTERS into two
  //    counter-rotating arcs once it supercharges
  const ringR = r * (charged ? 1.6 : winding ? 1.5 - 0.45 * tg : 1.5)
  const tilt = Math.sin(time * 1.1) * 0.9
  ctx.lineWidth = charged ? 1.6 : 1.1
  ctx.lineCap = 'round'
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(spin * 0.5)
  ctx.scale(1, 0.28 + Math.abs(Math.cos(time * 0.9)) * 0.72)
  if (charged) {
    ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.3 * pulse})`
    ctx.beginPath(); ctx.arc(0, 0, ringR, 0.3, 2.5); ctx.stroke()
    ctx.beginPath(); ctx.arc(0, 0, ringR * 0.86, Math.PI + 0.3 - spin * 1.2, Math.PI + 2.5 - spin * 1.2); ctx.stroke()
  } else {
    ctx.strokeStyle = `rgba(255,226,120,${(winding ? 0.35 + 0.4 * tg : 0.34) * (0.6 + 0.4 * pulse)})`
    ctx.beginPath(); ctx.arc(0, 0, ringR + tilt * 0.4, 0, Math.PI * 2); ctx.stroke()
  }
  ctx.restore()
  // 4) orbiting spark flecks with stubby trails
  for (let i = 0; i < 5; i++) {
    const a = time * (2.4 + i * 0.7) * (i % 2 === 0 ? 1 : -1) + i * 1.27
    const orb = r * (1.5 + Math.sin(time * 1.6 + i) * 0.28) * (charged ? 1.18 : 1)
    const fx = cx + Math.cos(a) * orb, fy = cy + Math.sin(a) * orb * 0.82
    ctx.globalAlpha = (0.4 + 0.35 * pulse) * (0.5 + 0.5 * sol_hash(q + i * 41))
    ctx.strokeStyle = '#ffd24a'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(fx, fy)
    ctx.lineTo(cx + Math.cos(a - 0.3) * orb, cy + Math.sin(a - 0.3) * orb * 0.82)
    ctx.stroke()
    ctx.fillStyle = '#fffbe0'
    ctx.fillRect(fx - 0.9, fy - 0.9, 1.8, 1.8)
  }
  ctx.restore()
  ctx.strokeStyle = 'rgba(28,18,10,0.4)'   // a faint ink ring so it reads as an object, not just light
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
  glow(ctx, C.SPARK, cx, cy, r * (charged ? 3 : 2.3), (0.2 + 0.2 * tg + (charged ? 0.2 : 0)) * pulse)
}

function foe_demonhead(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const cx = x + w / 2, cy = y + h / 2
  if (!en.alive) {
    fly_husk(ctx, x, y, w, h, '#5c1f1d', 0.9)
    ctx.fillStyle = 'rgba(255,225,160,0.4)'   // teeth scattered in the heap
    ctx.fillRect(Math.round(cx - 4), Math.round(y + h * 0.4), 2, 2)
    ctx.fillRect(Math.round(cx + 2), Math.round(y + h * 0.4), 2, 2)
    return
  }
  const st = en.state ?? 'drift'
  const anim = en.anim ?? 0
  const tg = en.telegraph ?? 0
  const ttl = en.ttl ?? 99
  const fading = ttl > 0 && ttl < 1.5
  const rot = fading ? Math.min(1, (1.5 - ttl) / 1.5) : 0     // 0 → 1 as it expires
  const darting = st === 'dart', winding = st === 'windup'
  const seed = ((x / TILE) | 0) * 9 + ((y / TILE) | 0) * 3

  if (fading) {   // crumble flecks fall away from the dissolving skull
    ctx.save()
    for (let i = 0; i < 2; i++) {
      const p = (time * 1.5 + sol_hash(seed + i * 37)) % 1
      ctx.globalAlpha = (1 - p) * 0.75 * rot
      ctx.fillStyle = '#6b5a56'
      ctx.fillRect(cx + (sol_hash(seed + i * 11) - 0.5) * w * 0.6, cy + h * 0.2 + p * h * 0.7, 1.6, 1.6 + p * 1.4)
    }
    ctx.restore()
  }
  // the expiry strobe: deterministic square wave — the head blinks out of being
  if (fading && Math.floor(ttl * 8) % 2 === 0) {
    glow(ctx, C.DEMON_RED, cx, cy, w * 0.5, 0.1 * (1 - rot) * pulse)
    return
  }
  const base = fading ? fly_desat(C.demon, rot * 0.85) : C.demon
  const bone = fading ? fly_desat('#9a1f1c', rot * 0.85) : '#9a1f1c'

  fly_smoke(ctx, cx, cy + h * 0.4, time, seed, d, 3, darting ? 1.3 : 1)
  glow(ctx, C.DEMON_RED, cx, cy, w * 0.8, (0.22 + tg * 0.4) * (1 - rot * 0.7) * pulse)
  if (darting) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(255,90,70,${0.2 + 0.2 * pulse})`
    ctx.lineWidth = 1.4
    ctx.lineCap = 'round'
    for (const k of [-3, 2]) {
      ctx.beginPath()
      ctx.moveTo(cx - d * (w * 0.9 + 8), cy + k)
      ctx.lineTo(cx - d * w * 0.36, cy + k * 0.4)
      ctx.stroke()
    }
    ctx.restore()
  }
  // cracked horns, swept back off the temples
  for (const s of [-1, 1]) {
    fly_poly(ctx, sol_shade(bone, -0.1), cx + s * w * 0.24, cy - h * 0.22,
      cx + s * w * 0.52, cy - h * 0.58, cx + s * w * 0.6, cy - h * 0.3, cx + s * w * 0.34, cy - h * 0.1)
    fly_poly(ctx, sol_shade(bone, 0.22), cx + s * w * 0.26, cy - h * 0.22,
      cx + s * w * 0.5, cy - h * 0.54, cx + s * w * 0.52, cy - h * 0.38)
    ctx.strokeStyle = 'rgba(12,4,4,0.7)'   // the crack across each horn
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(cx + s * w * 0.3, cy - h * 0.24); ctx.lineTo(cx + s * w * 0.44, cy - h * 0.36)
    ctx.stroke()
  }
  // cranium — flat, cel-shaded, lit from the upper-left
  ctx.fillStyle = base
  ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.08, w * 0.38, h * 0.34, 0, 0, Math.PI * 2); ctx.fill()
  ctx.save()
  ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.08, w * 0.38, h * 0.34, 0, 0, Math.PI * 2); ctx.clip()
  ctx.fillStyle = sol_shade(base, -0.32)
  ctx.beginPath(); ctx.ellipse(cx + w * 0.18, cy + h * 0.14, w * 0.32, h * 0.3, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'   // bone-white highlight, upper-left brow ridge
  ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.arc(cx - w * 0.14, cy - h * 0.24, w * 0.12, -2.3, -0.6); ctx.stroke()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.08, w * 0.38 - 0.7, h * 0.34 - 0.7, 0, 0, Math.PI * 2); ctx.stroke()
  // cheekbones + maxilla — flat, under the cranium
  ctx.fillStyle = sol_shade(base, -0.12)
  ctx.beginPath()
  ctx.moveTo(cx - w * 0.36, cy - h * 0.06)
  ctx.quadraticCurveTo(cx - w * 0.3, cy + h * 0.2, cx - w * 0.19, cy + h * 0.21)
  ctx.lineTo(cx + w * 0.19, cy + h * 0.21)
  ctx.quadraticCurveTo(cx + w * 0.3, cy + h * 0.2, cx + w * 0.36, cy - h * 0.06)
  ctx.closePath(); ctx.fill()
  ctx.strokeStyle = sol_shade(base, -0.55)   // zygomatic arches
  ctx.lineWidth = 1
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(cx + s * w * 0.34, cy - h * 0.02)
    ctx.quadraticCurveTo(cx + s * w * 0.26, cy + h * 0.08, cx + s * w * 0.14, cy + h * 0.09)
    ctx.stroke()
  }
  // sockets: deep, angled inward, with pinprick eyes burning at the back
  const sy = cy - h * 0.1
  for (const s of [-1, 1]) {
    ctx.save()
    ctx.translate(cx + s * w * 0.17, sy)
    ctx.rotate(s * 0.34)
    ctx.fillStyle = '#160305'
    ctx.beginPath(); ctx.ellipse(0, 0, w * 0.13, h * 0.14 + (winding ? 1 : 0), 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.beginPath(); ctx.ellipse(0, -h * 0.03, w * 0.11, h * 0.06, 0, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
  }
  const ex = cx + d * 1.2
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = Math.min(1, (winding ? 0.7 + 0.3 * tg : 0.6) * (0.55 + 0.45 * pulse) * (1 - rot * 0.6))
  ctx.fillStyle = winding && tg > 0.4 ? '#ffffff' : '#ffe14d'
  const eR = 1.4 + tg * 1.1
  ctx.beginPath(); ctx.arc(ex - w * 0.17, sy + 1, eR, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath(); ctx.arc(ex + w * 0.17, sy + 1, eR, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  glow(ctx, winding ? C.SPARK : C.EMBER, ex - w * 0.17, sy + 1, 3.5 + tg * 3, (0.3 + 0.4 * tg) * (1 - rot * 0.6) * pulse)
  glow(ctx, winding ? C.SPARK : C.EMBER, ex + w * 0.17, sy + 1, 3.5 + tg * 3, (0.3 + 0.4 * tg) * (1 - rot * 0.6) * pulse)
  // nasal cavity — the read that says SKULL
  fly_poly(ctx, '#1a0406', cx, cy + h * 0.01, cx + w * 0.06, cy + h * 0.12, cx - w * 0.06, cy + h * 0.12)
  // the jaw: hangs, then SNAPS through the anim phase (gapes on windup + dart)
  const swing = Math.max(0, Math.sin(anim * 0.15))
  const open = Math.max(Math.pow(swing, 0.6) * 0.55, darting ? 1 : tg * 0.9)
  const jy = cy + h * 0.21, drop = open * h * 0.24
  ctx.fillStyle = '#280305'   // gullet behind the teeth
  ctx.fillRect(Math.round(cx - w * 0.2), Math.round(jy - 1), Math.round(w * 0.4), Math.max(1, drop + 2))
  ctx.fillStyle = '#f2e6cc'   // upper teeth on the maxilla (one gap, for character)
  for (let i = 0; i < 5; i++) {
    if (i === 3) continue
    ctx.fillRect(Math.round(cx - w * 0.19 + i * w * 0.08), Math.round(jy - 1), 2.4, 2.6)
  }
  const jg = ctx.createLinearGradient(0, jy + drop - 2, 0, jy + drop + h * 0.14)
  jg.addColorStop(0, sol_shade(base, -0.1))
  jg.addColorStop(1, sol_shade(base, -0.5))
  ctx.fillStyle = jg
  ctx.beginPath()
  ctx.moveTo(cx - w * 0.22, jy + drop)
  ctx.lineTo(cx + w * 0.22, jy + drop)
  ctx.quadraticCurveTo(cx + w * 0.16, jy + drop + h * 0.15, cx, jy + drop + h * 0.16)
  ctx.quadraticCurveTo(cx - w * 0.16, jy + drop + h * 0.15, cx - w * 0.22, jy + drop)
  ctx.closePath(); ctx.fill()
  ctx.strokeStyle = sol_shade(base, -0.62)
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#e8dcc0'   // lower teeth ride the jaw down
  for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(cx - w * 0.15 + i * w * 0.09), Math.round(jy + drop), 2.2, 2.2)
  if (open > 0.45) glow(ctx, C.DEMON_RED, cx, jy + drop * 0.5, 4 + open * 5, open * 0.35 * (1 - rot) * pulse)
}

function foe_panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const tg = en.telegraph ?? 0
  // the maw glow ramps as the shot cadence approaches, windup or not
  const charge = Math.max(tg, 1 - Math.min(1, (en.fireCd ?? 99) / 0.6))
  const stone = '#3c3f5e'
  const cx = x + w / 2
  const seed = (x | 0) + 3
  // 1) the block itself — it IS the wall, so it fills the tile flush
  const bg = ctx.createLinearGradient(0, y, 0, y + h)
  bg.addColorStop(0, sol_shade(stone, 0.16))
  bg.addColorStop(0.55, stone)
  bg.addColorStop(1, sol_shade(stone, -0.3))
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)
  // outer bevel: light catches the top/left chamfer, the bottom/right falls dark
  fly_poly(ctx, 'rgba(255,220,170,0.16)', x, y, x + w, y, x + w - 2.5, y + 2.5, x + 2.5, y + 2.5)
  fly_poly(ctx, 'rgba(255,220,170,0.1)', x, y, x + 2.5, y + 2.5, x + 2.5, y + h - 2.5, x, y + h)
  fly_poly(ctx, 'rgba(8,8,18,0.4)', x + w, y, x + w, y + h, x + w - 2.5, y + h - 2.5, x + w - 2.5, y + 2.5)
  fly_poly(ctx, 'rgba(8,8,18,0.45)', x, y + h, x + w, y + h, x + w - 2.5, y + h - 2.5, x + 2.5, y + h - 2.5)
  ctx.strokeStyle = C.ink   // one ink edge around the outer block silhouette
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  ctx.strokeRect(x + 0.7, y + 0.7, w - 1.4, h - 1.4)
  // 2) the recess the face is cut into — darker, with an inner cast shadow
  const rx0 = x + w * 0.16, ry0 = y + h * 0.15, rw = w * 0.68, rh = h * 0.72
  const rg = ctx.createLinearGradient(0, ry0, 0, ry0 + rh)
  rg.addColorStop(0, sol_shade(stone, -0.42))
  rg.addColorStop(0.4, sol_shade(stone, -0.12))
  rg.addColorStop(1, sol_shade(stone, -0.26))
  ctx.fillStyle = rg
  rr(ctx, rx0, ry0, rw, rh, 3); ctx.fill()
  ctx.fillStyle = 'rgba(6,6,14,0.4)'
  ctx.fillRect(rx0, ry0, rw, 2)
  ctx.strokeStyle = 'rgba(190,200,240,0.14)'   // the lower lip of the recess bounces light
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(rx0 + 1, ry0 + rh - 0.6); ctx.lineTo(rx0 + rw - 1, ry0 + rh - 0.6); ctx.stroke()
  // 3) heavy brow ridge — a proud slab with a lit crest and a hard undershadow
  const browY = y + h * 0.34
  fly_poly(ctx, sol_shade(stone, 0.24),
    cx - w * 0.3, browY, cx - w * 0.1, browY - h * 0.06, cx + w * 0.1, browY - h * 0.06, cx + w * 0.3, browY)
  fly_poly(ctx, sol_shade(stone, 0.02),
    cx - w * 0.3, browY, cx + w * 0.3, browY, cx + w * 0.26, browY + h * 0.05, cx - w * 0.26, browY + h * 0.05)
  ctx.fillStyle = 'rgba(4,4,10,0.5)'
  ctx.fillRect(cx - w * 0.26, browY + h * 0.05, w * 0.52, 1.6)
  ctx.strokeStyle = 'rgba(255,220,170,0.22)'
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(cx - w * 0.24, browY - h * 0.03); ctx.lineTo(cx + w * 0.14, browY - h * 0.05); ctx.stroke()
  // 4) stone eyelids — normally SHUT; they crack open rarely to show the fire
  //    (the slow blink runs on a stretched clock so the reveal lasts)
  const open = Math.max(blink(time, seed), blink(time * 0.35, seed + 11), charge > 0.75 ? (charge - 0.75) * 3 : 0)
  const eyY = browY + h * 0.12
  for (const s of [-1, 1]) {
    const ex = cx + s * w * 0.15
    ctx.fillStyle = '#100f1c'   // the socket behind the lids
    ctx.beginPath(); ctx.ellipse(ex, eyY, w * 0.1, h * 0.07, 0, 0, Math.PI * 2); ctx.fill()
    if (open > 0.04) {   // a hot slit widens between the lids
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = Math.min(1, open * (0.6 + 0.4 * pulse))
      ctx.fillStyle = charge > 0.5 ? '#ffd06a' : '#ff7a3a'
      ctx.beginPath(); ctx.ellipse(ex + d * w * 0.02, eyY, w * 0.075, h * 0.055 * open, 0, 0, Math.PI * 2); ctx.fill()
      ctx.restore()
      glow(ctx, C.EMBER, ex + d * w * 0.02, eyY, 4 + open * 3, open * (0.3 + charge * 0.3) * pulse)
    }
    // the lids: two carved shutters that part
    ctx.fillStyle = sol_shade(stone, 0.1)
    const lidH = h * 0.075 * (1 - open * 0.85)
    ctx.fillRect(Math.round(ex - w * 0.1), Math.round(eyY - h * 0.075), Math.round(w * 0.2), Math.max(0, lidH))
    ctx.fillStyle = sol_shade(stone, -0.2)
    ctx.fillRect(Math.round(ex - w * 0.1), Math.round(eyY + h * 0.075 - lidH), Math.round(w * 0.2), Math.max(0, lidH))
    ctx.strokeStyle = 'rgba(6,6,14,0.5)'
    ctx.lineWidth = 0.8
    ctx.beginPath(); ctx.moveTo(ex - w * 0.1, eyY - h * 0.075 + lidH); ctx.lineTo(ex + w * 0.1, eyY - h * 0.075 + lidH); ctx.stroke()
  }
  // 5) the maw — a carved slot whose throat runs hotter as the charge builds
  const mw = w * 0.34, mh = h * 0.14 + charge * 2.5
  const mx = cx - mw / 2, my = y + h * 0.66
  ctx.fillStyle = '#08070f'
  rr(ctx, mx, my, mw, mh, 1.5); ctx.fill()
  const throat = ctx.createLinearGradient(mx + d * mw * 0.2, my, mx + d * mw * 0.2, my + mh)
  throat.addColorStop(0, `rgba(${(90 + charge * 165) | 0},${(30 + charge * 90) | 0},${(20 + charge * 20) | 0},${0.5 + charge * 0.5})`)
  throat.addColorStop(1, `rgba(${(40 + charge * 120) | 0},${(10 + charge * 40) | 0},12,${0.35 + charge * 0.5})`)
  ctx.fillStyle = throat
  ctx.fillRect(mx + 1, my + 1, mw - 2, mh - 2)
  ctx.fillStyle = 'rgba(20,18,32,0.9)'   // stone fangs biting into the slot
  for (let i = 0; i < 4; i++) {
    const fx = mx + 2 + i * (mw - 4) / 3.4
    fly_poly(ctx, 'rgba(20,18,32,0.9)', fx, my, fx + 3, my, fx + 1.5, my + mh * 0.55)
    fly_poly(ctx, 'rgba(20,18,32,0.75)', fx + 1.5, my + mh, fx + 4.5, my + mh, fx + 3, my + mh * 0.45)
  }
  glow(ctx, C.EMBER, cx + d * mw * 0.3, my + mh * 0.5, 4 + charge * 8, charge * 0.5 * pulse)
  glow(ctx, C.DEMON_RED, cx + d * mw * 0.42, my + mh * 0.5, 4 + charge * 10, charge * 0.6 * pulse)
  // 6) three runes around the frame, igniting in sequence as the charge climbs
  const runes: number[][] = [[x + w * 0.09, y + h * 0.72, 0], [cx, y + h * 0.08, 1], [x + w * 0.91, y + h * 0.72, 2]]
  for (let i = 0; i < 3; i++) {
    const lit = Math.max(0, Math.min(1, (charge - i * 0.3) / 0.28))
    fly_rune(ctx, runes[i][0], runes[i][1], 3.2, runes[i][2], lit, pulse)
  }
}

export function prop_mirror(ctx: CanvasRenderingContext2D, col: number, row: number, time: number, pulse: number, tg: number): void {
  const x = col * TILE, y = row * TILE
  const cx = x + TILE / 2, cy = y + TILE / 2
  glow(ctx, '#b478ff', cx, cy, TILE * (0.7 + tg * 0.5), (0.15 + tg * 0.45) * pulse)
  ctx.fillStyle = '#15172b'
  rr(ctx, x + 3, y + 2, TILE - 6, TILE - 4, 6); ctx.fill()
  ctx.strokeStyle = '#3a2a5a'; ctx.lineWidth = 1.4   // this frame stroke doubles as the ink outline
  rr(ctx, x + 3, y + 2, TILE - 6, TILE - 4, 6); ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'   // one highlight along the frame's upper-left edge
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(x + 6, y + 8); ctx.lineTo(x + 6, y + 3); ctx.lineTo(x + TILE * 0.42, y + 3); ctx.stroke()
  // shifting sheen — accelerates as the emission charges
  const g = ctx.createLinearGradient(x, y, x + TILE, y + TILE)
  const p = (Math.sin(time * (2 + tg * 6)) + 1) * 0.5
  g.addColorStop(Math.max(0, p - 0.2), 'rgba(40,20,70,0.2)')
  g.addColorStop(p, `rgba(180,120,255,${0.45 + tg * 0.3})`)
  g.addColorStop(Math.min(1, p + 0.2), 'rgba(40,20,70,0.2)')
  ctx.fillStyle = g
  rr(ctx, x + 5, y + 4, TILE - 10, TILE - 8, 4); ctx.fill()
  // a violet vortex tightens toward the spawn
  if (tg > 0.1) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(200,150,255,${tg * 0.6})`
    ctx.lineWidth = 1.2
    for (let i = 0; i < 2; i++) {
      const a0 = time * (3 + tg * 5) + i * Math.PI
      const rad = (TILE * 0.32) * (1 - tg * 0.5)
      ctx.beginPath()
      ctx.arc(cx, cy, rad + i * 3, a0, a0 + 2.2)
      ctx.stroke()
    }
    ctx.restore()
  }
  // hollow sockets — glow red as the spawn nears
  ctx.fillStyle = tg > 0.7 ? '#c03030' : 'rgba(0,0,0,0.6)'
  ctx.beginPath(); ctx.arc(x + TILE * 0.38, y + TILE * 0.42, 2.4, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath(); ctx.arc(x + TILE * 0.62, y + TILE * 0.42, 2.4, 0, Math.PI * 2); ctx.fill()
}

/** Flat-shaded polygon — the chisel primitive (x,y pairs). */
function walk_poly(ctx: CanvasRenderingContext2D, fill: string, ...pts: number[]): void {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1])
  ctx.closePath()
  ctx.fill()
}

/** One-bend limb stroke (root → bowed joint → paw), round caps. */
function walk_limb(ctx: CanvasRenderingContext2D, x1: number, y1: number, qx: number, qy: number, x2: number, y2: number, lw: number, color: string): void {
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.quadraticCurveTo(qx, qy, x2, y2)
  ctx.stroke()
}

/** A knuckled fist: filled ball + dark contour. */
function walk_fist(ctx: CanvasRenderingContext2D, fx: number, fy: number, r: number, fill: string, line: string): void {
  ctx.fillStyle = fill
  ctx.beginPath(); ctx.arc(fx, fy, r, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = line
  ctx.lineWidth = 1
  ctx.stroke()
}

/** Quantized hash tremble — sharp deterministic shaking, ~46 Hz. */
function walk_shiver(time: number, seed: number, amp: number): number {
  return (sol_hash((Math.floor(time * 46) * 31 + seed) | 0) - 0.5) * 2 * amp
}

/** Additive teardrop flame: outer tongue + hot inner core. */
function walk_flame(ctx: CanvasRenderingContext2D, bx: number, by: number, half: number, hgt: number, lean: number, alpha: number): void {
  if (alpha <= 0.01 || hgt <= 0.5) return
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.fillStyle = '#ff9a3a'
  ctx.beginPath()
  ctx.moveTo(bx - half, by)
  ctx.quadraticCurveTo(bx - half * 0.9 + lean * 0.3, by - hgt * 0.55, bx + lean, by - hgt)
  ctx.quadraticCurveTo(bx + half * 0.9 + lean * 0.3, by - hgt * 0.55, bx + half, by)
  ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#ffe14a'
  ctx.beginPath()
  ctx.moveTo(bx - half * 0.5, by)
  ctx.quadraticCurveTo(bx + lean * 0.5, by - hgt * 0.5, bx + lean * 0.62, by - hgt * 0.64)
  ctx.quadraticCurveTo(bx + half * 0.5 + lean * 0.3, by - hgt * 0.3, bx + half * 0.5, by)
  ctx.closePath(); ctx.fill()
  ctx.restore()
}

/** Tapered whip: a quadratic subdivided at its midpoint — thick root, slim
 *  tip, with a torch-lit highlight riding the root half. */
function walk_whip(ctx: CanvasRenderingContext2D, x0: number, y0: number, qx: number, qy: number, x1: number, y1: number, lw: number, color: string, lite: string): void {
  const h1x = (x0 + qx) / 2, h1y = (y0 + qy) / 2
  const h2x = (qx + x1) / 2, h2y = (qy + y1) / 2
  const mx = (x0 + 2 * qx + x1) / 4, my = (y0 + 2 * qy + y1) / 4
  ctx.lineCap = 'round'
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(h1x, h1y, mx, my); ctx.stroke()
  ctx.lineWidth = lw * 0.55
  ctx.beginPath(); ctx.moveTo(mx, my); ctx.quadraticCurveTo(h2x, h2y, x1, y1); ctx.stroke()
  ctx.strokeStyle = lite
  ctx.lineWidth = Math.max(0.8, lw * 0.3)
  ctx.beginPath(); ctx.moveTo(x0, y0 - lw * 0.24); ctx.quadraticCurveTo(h1x, h1y - lw * 0.26, mx, my - lw * 0.2); ctx.stroke()
}

/** Simple dead heap: the flattened carcass every walker collapses into. */
function walk_carcass(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string): void {
  ctx.fillStyle = fill
  rr(ctx, x, y + 1, w, Math.max(2, h - 1), Math.min(6, h * 0.5))
  ctx.fill()
}

// ── craft-pass helpers ──────────────────────────────────────

/** Flat-shaded polygon — the chisel primitive (x,y pairs). */
function fly_poly(ctx: CanvasRenderingContext2D, fill: string, ...pts: number[]): void {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1])
  ctx.closePath()
  ctx.fill()
}

/** Quantized hash tremble — sharp deterministic shaking, ~46 Hz. */
function fly_shiver(time: number, seed: number, amp: number): number {
  return (sol_hash((Math.floor(time * 46) * 31 + seed) | 0) - 0.5) * 2 * amp
}

/** Pull a #rrggbb toward its own luminance (t=1 → grey). Returns #rrggbb so the
 *  result still feeds sol_shade. */
function fly_desat(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  const l = r * 0.3 + g * 0.59 + b * 0.11
  const mix = (c: number): number => Math.max(0, Math.min(255, Math.round(c + (l - c) * t)))
  return '#' + ((1 << 24) | (mix(r) << 16) | (mix(g) << 8) | mix(b)).toString(16).slice(1)
}

/** The flattened heap a flyer drops into (the caller pre-squashes h). */
function fly_husk(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, alpha: number): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = fill
  rr(ctx, x + 1, y + 1, w - 2, Math.max(2, h - 1), Math.min(5, h * 0.5))
  ctx.fill()
  ctx.restore()
}

/** 4-point additive twinkle — the stun-orbit star. */
function fly_star(ctx: CanvasRenderingContext2D, sx: number, sy: number, r: number, rot: number, color: string, alpha: number): void {
  if (alpha <= 0.02 || r <= 0.2) return
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = rot + i * Math.PI / 4
    const rad = i % 2 === 0 ? r : r * 0.34
    const px = sx + Math.cos(a) * rad, py = sy + Math.sin(a) * rad
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py)
  }
  ctx.closePath(); ctx.fill()
  ctx.restore()
}

/** A dizzy spiral — cartoon concussion, spun off `rot`. */
function fly_spiral(ctx: CanvasRenderingContext2D, sx: number, sy: number, r: number, rot: number, color: string, lw: number): void {
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    const a = rot + t * Math.PI * 3.4
    const rad = r * t
    const px = sx + Math.cos(a) * rad, py = sy + Math.sin(a) * rad * 0.92
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py)
  }
  ctx.stroke()
}

/** The ghost's silhouette: dome + shoulders + a sinusoidal hem whose trailing
 *  half streams back behind the direction of travel (a torn wisp tail falls out
 *  of the closePath). */
function fly_veilPath(cx: number, capY: number, rx: number, hemY: number, ph: number, amp: number, lean: number, d: number, stream: number, droop: number): Path2D {
  const p = new Path2D()
  const shY = capY + rx * 0.9
  p.moveTo(cx - rx, hemY)
  p.lineTo(cx - rx + lean * 0.35, shY)
  p.quadraticCurveTo(cx - rx * 0.94 + lean, capY, cx + lean, capY)
  p.quadraticCurveTo(cx + rx * 0.94 + lean, capY, cx + rx + lean * 0.35, shY)
  p.lineTo(cx + rx, hemY)
  for (let i = 0; i <= 8; i++) {
    const t = 1 - i / 8
    const rear = Math.max(0, -d * (t * 2 - 1))          // 1 at the trailing corner
    p.lineTo(cx - rx + t * rx * 2 - d * rear * stream,
      hemY + Math.sin(ph + t * 5.4) * amp - rear * stream * 0.42 + (1 - rear) * droop)
  }
  p.closePath()
  return p
}

/** One bat wing: a membrane stretched over three finger struts fanning from a
 *  wrist. `tipFa` lags `fa` by a frame so the tips whip through the stroke. */
function fly_wing(ctx: CanvasRenderingContext2D, sx: number, sy: number, rootX: number, rootY: number, span: number, fa: number, tipFa: number, s: number, tone: string, pulse: number): void {
  const wx = sx + s * Math.cos(fa) * span * 0.6, wy = sy + Math.sin(fa) * span * 0.6
  const ang = [tipFa - 0.46, tipFa + 0.16, tipFa + 0.74]
  const len = [span * 0.64, span * 0.58, span * 0.42]
  const tx: number[] = [], ty: number[] = []
  for (let i = 0; i < 3; i++) {
    tx.push(wx + s * Math.cos(ang[i]) * len[i])
    ty.push(wy + Math.sin(ang[i]) * len[i])
  }
  // membrane — scallops pull toward the wrist between consecutive strut tips
  const m = new Path2D()
  m.moveTo(sx, sy)
  m.quadraticCurveTo(sx + s * Math.cos(fa - 0.34) * span * 0.42, sy + Math.sin(fa - 0.34) * span * 0.42, tx[0], ty[0])
  for (let i = 0; i < 2; i++) {
    const mx = (tx[i] + tx[i + 1]) / 2, my = (ty[i] + ty[i + 1]) / 2
    m.quadraticCurveTo(mx + (wx - mx) * 0.34, my + (wy - my) * 0.34, tx[i + 1], ty[i + 1])
  }
  m.quadraticCurveTo(wx + (rootX - wx) * 0.5, wy + (rootY - wy) * 0.72, rootX, rootY)
  m.closePath()
  ctx.fillStyle = tone
  ctx.fill(m)
  ctx.save()
  ctx.clip(m)
  ctx.fillStyle = sol_shade(tone, -0.32)   // lower-right cel wedge
  ctx.beginPath(); ctx.ellipse(wx, wy + span * 0.3, span * 0.55, span * 0.5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.2
  ctx.lineJoin = 'round'
  ctx.stroke(m)
  // finger struts + the arm bone — ink under, colour over
  ctx.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    const lw = 1.5 - i * 0.3
    ctx.strokeStyle = C.ink
    ctx.lineWidth = lw + 1.6
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(tx[i], ty[i]); ctx.stroke()
    ctx.strokeStyle = sol_shade(tone, -0.5)
    ctx.lineWidth = lw
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(tx[i], ty[i]); ctx.stroke()
  }
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 3.6
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(wx, wy); ctx.stroke()
  ctx.strokeStyle = sol_shade(tone, -0.5)
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(wx, wy); ctx.stroke()
  // torch rim along the leading edge + a hooked thumb claw at the wrist
  ctx.strokeStyle = `rgba(255,220,170,${0.16 + 0.16 * Math.min(1, pulse)})`
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(sx, sy - 0.8); ctx.lineTo(wx, wy - 0.8); ctx.stroke()
  fly_poly(ctx, sol_shade(tone, -0.24), wx, wy, wx + s * 1.2, wy - 3.4, wx + s * 2.6, wy - 0.4)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.lineJoin = 'round'; ctx.stroke()
}

/** A jagged arc of lightning: a polyline swept around (cx,cy) whose radius and
 *  endpoints jitter on a quantized hash. Drawn twice — dim halo, hot filament. */
function fly_bolt(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, a0: number, arc: number, q: number, seed: number, jag: number, halo: string, core: string, alpha: number): void {
  const N = 7
  const px: number[] = [], py: number[] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const edge = i === 0 || i === N ? 1.8 : 1                       // endpoints jitter hardest
    const rad = r * (1 + (sol_hash(q * 131 + seed * 17 + i) - 0.5) * jag * edge)
    const a = a0 + arc * t + (sol_hash(q * 71 + seed * 29 + i) - 0.5) * 0.16
    px.push(cx + Math.cos(a) * rad); py.push(cy + Math.sin(a) * rad)
  }
  ctx.globalAlpha = Math.min(1, alpha * 0.4)
  ctx.strokeStyle = halo
  ctx.lineWidth = 2.6
  ctx.lineJoin = 'round'
  ctx.beginPath(); ctx.moveTo(px[0], py[0])
  for (let i = 1; i <= N; i++) ctx.lineTo(px[i], py[i])
  ctx.stroke()
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.strokeStyle = core
  ctx.lineWidth = 0.9
  ctx.stroke()
}

/** Low-alpha dark smoke dabs — NON-additive (they must eat light, not add it). */
function fly_smoke(ctx: CanvasRenderingContext2D, sx: number, sy: number, time: number, seed: number, dir: number, count: number, scale: number): void {
  ctx.save()
  for (let i = 0; i < count; i++) {
    const ph = (time * 0.8 + sol_hash(seed + i * 23)) % 1
    ctx.globalAlpha = (1 - ph) * 0.26
    ctx.fillStyle = '#120a12'
    ctx.beginPath()
    ctx.arc(sx - dir * (1 + ph * 7) + Math.sin(time * 2.1 + i * 2) * 1.4, sy + ph * 5,
      (1.2 + ph * 2.6) * scale, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** A small carved rune on the panel frame: chiselled dark strokes that ignite
 *  when its slot of the charge lights up. */
function fly_rune(ctx: CanvasRenderingContext2D, rx: number, ry: number, s: number, kind: number, lit: number, pulse: number): void {
  const seg: number[][] = kind === 0
    ? [[0, -1, 0, 1], [-0.7, -0.4, 0.7, -0.4], [-0.5, 0.6, 0.5, 0.6]]
    : kind === 1
      ? [[-0.8, 0.8, 0, -0.9], [0, -0.9, 0.8, 0.8], [-0.45, 0.1, 0.45, 0.1]]
      : [[-0.8, -0.6, 0, 0.2], [0, 0.2, 0.8, -0.6], [0, 0.2, 0, 0.9]]
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineWidth = 1.6
  ctx.strokeStyle = 'rgba(12,13,24,0.75)'          // the chisel cut, always present
  for (const g of seg) {
    ctx.beginPath(); ctx.moveTo(rx + g[0] * s, ry + g[1] * s); ctx.lineTo(rx + g[2] * s, ry + g[3] * s); ctx.stroke()
  }
  if (lit <= 0.02) { ctx.restore(); return }
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = Math.min(1, lit * (0.5 + 0.45 * pulse))
  ctx.strokeStyle = '#ff9a3a'
  ctx.lineWidth = 1.1
  for (const g of seg) {
    ctx.beginPath(); ctx.moveTo(rx + g[0] * s, ry + g[1] * s); ctx.lineTo(rx + g[2] * s, ry + g[3] * s); ctx.stroke()
  }
  ctx.restore()
  glow(ctx, C.EMBER, rx, ry, s * 1.6, lit * 0.4 * pulse)
}

/** What a part's picture is filled with until its painter is written. */
const FOE_PORTRAIT_STUB = '#6f8a5c'

/** A foe in one of its looks, filling a `size` square: the look view's
 *  picture. A plain square until the painter is written. */
export function drawFoePortrait(ctx: CanvasRenderingContext2D, _look: string, size: number, _time: number): void {
  ctx.fillStyle = FOE_PORTRAIT_STUB
  ctx.fillRect(0, 0, size, size)
}
