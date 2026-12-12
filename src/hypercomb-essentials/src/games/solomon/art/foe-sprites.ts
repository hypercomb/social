// games/solomon/art/foe-sprites.ts
//
// Every foe in a room, one painter per kind, each drawn inside the kind's own
// hitbox in the house style: flat colour, one shade wedge low on the right,
// a highlight on the upper left, a fat ink line. Also here: the two rifts a
// foe comes out of (the echo rift and the hare warren), the look view's foe
// portraits, and the small craft helpers the painters share. The kind words
// stay as they were saved; only the pictures and names are new.

import { TILE } from '../engine/constants.js'
import { blink, contactShadow, glow, rr, sol_hash, sol_shade } from './palette.js'
import { portraitBackdrop, wren_outline } from './hero-sprite.js'

/** Structural view of a foe: the designer makes up partial ones, so every
 *  read past the box stays optional. */
export interface FoeView {
  kind: string; x: number; y: number; w: number; h: number
  alive: boolean; squash: number; dir: number; anim: number
  state?: string; telegraph?: number; ttl?: number; fireCd?: number
  /** The fizz's bounce tally: its fuse burns down with it. */
  bounces?: number
}

const INK = '#1c1230'
/** The cool shade wedge every body carries low on the right. */
const SHADE = 'rgba(20,16,70,0.30)'
/** The light every body catches on its upper left. */
const LIGHT = 'rgba(255,255,255,0.28)'

/** The foe kinds that stand on the floor and cast a contact shadow. */
const GROUND_KINDS = new Set(['goblin', 'gargoil', 'dragon', 'saramandor'])

/** Each foe's colours, by kind word (the word a saved room carries). */
const IMP = { pod: '#6f8f3a', podShade: '#4b6526', thorn: '#3b4a1e', leaf: '#9cc45a', eye: '#ffcf4a', leg: '#7a5a36' }
const KILN = { clay: '#b5613a', clayShade: '#7d3f24', grate: '#2a1a14', glow: '#ff9a3c', chimney: '#8a4a2c' }
const TORTOISE = { slag: '#4a4550', seam: '#ff6b2d', skin: '#8c7a63' }
const HARE = { fur: '#9aa0a8', belly: '#d9d4c8', tip: '#2c2c34', flint: '#5b6068', spark: '#ffe27a' }
const MURK = { body: '#3a3448', edge: '#5c556e', eye: '#c9f0ff' }
const OWLET = { body: '#6b5a8a', face: '#e8dcc0', eye: '#ffd34d', wing: '#4d3f66' }
const FIZZ = { shell: '#e05a2a', core: '#fff2a8', fuse: '#ffb43c', spent: '#7a5a3a' }
const ECHO = { body: '#9fd8ff' }
const GLYPH = { stone: '#8d8478', lid: '#6e665c', eye: '#efe8d8', iris: '#3fa7a0' }
const RIFT = { edge: '#9fd8ff', inside: '#141024' }
const WARREN = { soil: '#7a5a36', mouth: '#1f1712', ear: '#9aa0a8', earTip: '#2c2c34' }

/** The fizz's fuse burns down to a stub over this many bounces. */
const FIZZ_FUSE_BOUNCES = 5

// ── enemies ─────────────────────────────────────────────────

export function actor_enemy(ctx: CanvasRenderingContext2D, en: FoeView, time: number, pulse: number, heroX: number, heroY: number): void {
  let { x, y, w, h } = en
  if (!en.alive) {
    if (en.squash <= 0) return
    const k = en.squash / 0.4
    const nh = h * Math.max(0.15, k)
    y += h - nh; h = nh
  } else if (GROUND_KINDS.has(en.kind)) {
    contactShadow(ctx, x + w / 2, y + h, w)
  }
  const tg = en.telegraph ?? 0
  switch (en.kind) {
    case 'ghost': foe_murk(ctx, x, y, w, h, en, time, pulse); break
    case 'neul': foe_owlet(ctx, x, y, w, h, en, time, pulse, heroY); break
    case 'sparkball': foe_fizz(ctx, x, y, w, h, en, time, pulse); break
    case 'demonhead': foe_echo(ctx, x, y, w, h, en, time, pulse); break
    case 'gargoil': foe_kilnFace(ctx, x, y, w, h, en, time, pulse, tg); break
    case 'saramandor': foe_hare(ctx, x, y, w, h, en, time, pulse, tg); break
    case 'dragon': foe_tortoise(ctx, x, y, w, h, en, time, pulse, tg); break
    case 'panel': foe_watchGlyph(ctx, x, y, w, h, en, time, pulse); break
    default: foe_imp(ctx, x, y, w, h, en, time, pulse, tg, heroX); break
  }
}

// ── the bramble imp (goblin) ────────────────────────────────

/** A knee-high seed pod on root stubs, with a crown of five thorns, two leaf
 *  ears and amber eyes. It waddles, ears flapping; before a charge it
 *  crouches and its thorns grow long. */
function foe_imp(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, tg: number, heroX: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const cx = x + w / 2, footY = y + h
  if (!en.alive) {                                                 // a split husk, thorns scattered
    husk(ctx, x, y, w, h, sol_shade(IMP.podShade, -0.35), 1)
    for (let i = 0; i < 3; i++) poly(ctx, IMP.thorn, x + w * (0.25 + i * 0.25), y + 1, x + w * (0.2 + i * 0.25), y + h, x + w * (0.3 + i * 0.25), y + h)
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const winding = st === 'windup' || st === 'punch'
  const charging = st === 'attack', recovering = st === 'recover'
  const step = Math.sin(anim * 0.34)
  const pant = recovering ? Math.sin(time * 11) * 0.5 + 0.5 : 0
  const crouch = (winding ? h * 0.12 * (0.4 + 0.6 * tg) : 0) + pant * 1.2
  const waddle = winding || recovering ? 0 : step * 0.09
  ctx.save()
  if (winding) ctx.translate(shiver(time, (x | 0) + (y | 0), 1.2 * tg), 0)
  if (charging) {                                                  // leaf-green streaks peel off the sprint
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(170,230,120,${0.14 + 0.14 * pulse})`
    ctx.lineWidth = 1.3
    ctx.lineCap = 'round'
    for (const k of [0.42, 0.66]) {
      ctx.beginPath(); ctx.moveTo(cx - d * (w * 0.5 + 14), y + h * k); ctx.lineTo(cx - d * w * 0.42, y + h * k); ctx.stroke()
    }
    ctx.restore()
    ctx.translate(cx, footY); ctx.transform(1, 0, -d * 0.18, 1, 0, 0); ctx.translate(-cx, -footY)
  }
  // root stub legs: three short roots, two planted while one steps
  const legTop = footY - h * 0.2
  for (let i = 0; i < 3; i++) {
    const side = i - 1
    const lift = winding ? 0 : Math.max(0, Math.sin(anim * 0.34 + i * 2.1)) * 2.2
    const fx = cx + side * w * 0.24 + (winding ? side * 1.5 : 0)
    ctx.lineCap = 'round'
    ctx.strokeStyle = INK
    ctx.lineWidth = 3.8
    ctx.beginPath(); ctx.moveTo(fx - side * 1.2, legTop); ctx.quadraticCurveTo(fx + side * 1.4, footY - 3, fx + d * 0.8, footY - 1 - lift); ctx.stroke()
    ctx.strokeStyle = i === 1 ? sol_shade(IMP.leg, -0.15) : IMP.leg
    ctx.lineWidth = 2.2
    ctx.stroke()
    ctx.strokeStyle = INK                                          // a rootlet toe
    ctx.lineWidth = 0.9
    ctx.beginPath(); ctx.moveTo(fx + d * 0.8, footY - 1 - lift); ctx.lineTo(fx + d * 2.6, footY - 0.4 - lift); ctx.stroke()
  }
  // the pod
  const podTop = y + h * 0.16 + crouch, podBot = footY - h * 0.16
  const podW = w * (0.42 + (winding ? 0.05 * tg : 0) + pant * 0.02)
  ctx.save()
  ctx.translate(cx, podBot)
  ctx.rotate(waddle)
  ctx.translate(-cx, -podBot)
  const pod = (): void => {
    ctx.beginPath()
    ctx.moveTo(cx, podTop)
    ctx.bezierCurveTo(cx + podW * 0.9, podTop + 1, cx + podW * 1.15, podBot - (podBot - podTop) * 0.25, cx + podW * 0.75, podBot)
    ctx.quadraticCurveTo(cx, podBot + 2.4, cx - podW * 0.75, podBot)
    ctx.bezierCurveTo(cx - podW * 1.15, podBot - (podBot - podTop) * 0.25, cx - podW * 0.9, podTop + 1, cx, podTop)
    ctx.closePath()
  }
  // the crown of thorns behind the pod's top
  const thornK = 1 + (winding ? 0.3 * tg : 0) + (charging ? 0.3 : 0)
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.42 + waddle
    const bx = cx + Math.cos(a) * podW * 0.42, by = podTop + 4 + Math.sin(a) * 2.6
    const length = (4.6 + (i === 2 ? 1.2 : 0)) * thornK
    const tx = bx + Math.cos(a) * length, ty = by + Math.sin(a) * length
    poly(ctx, IMP.thorn, bx - Math.sin(a) * 1.6, by + Math.cos(a) * 1.6, tx, ty, bx + Math.sin(a) * 1.6, by - Math.cos(a) * 1.6)
    ink(ctx, 0.9)
  }
  cel(ctx, pod, IMP.pod, IMP.podShade, cx + podW * 0.9, podBot, podW * 1.05, (podBot - podTop) * 0.7)
  ctx.save()
  pod()
  ctx.clip()
  ctx.strokeStyle = 'rgba(40,60,20,0.45)'                          // the pod's ribs
  ctx.lineWidth = 0.9
  for (const k of [-0.45, 0.45]) {
    ctx.beginPath(); ctx.moveTo(cx + podW * k * 0.5, podTop + 2); ctx.quadraticCurveTo(cx + podW * k * 1.25, (podTop + podBot) / 2, cx + podW * k * 0.7, podBot); ctx.stroke()
  }
  ctx.strokeStyle = LIGHT
  ctx.lineWidth = 1.3
  ctx.beginPath(); ctx.moveTo(cx - podW * 0.6, podTop + 5); ctx.quadraticCurveTo(cx - podW * 0.85, (podTop + podBot) / 2, cx - podW * 0.55, podBot - 3); ctx.stroke()
  ctx.restore()
  // leaf ears, flapping with the waddle
  const flap = winding ? -0.5 * tg : Math.sin(anim * 0.68) * 0.35
  for (const s of [-1, 1]) {
    const ex = cx + s * podW * 0.82, ey = podTop + (podBot - podTop) * 0.32
    ctx.save()
    ctx.translate(ex, ey)
    ctx.rotate(s * (0.5 + flap * s * d))
    ctx.scale(s, 1)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(3.6, -3.4, 7.6, -1.2)
    ctx.quadraticCurveTo(4, 2.2, 0, 0)
    ctx.closePath()
    ctx.fillStyle = s === d ? IMP.leaf : sol_shade(IMP.leaf, -0.2)
    ctx.fill()
    ink(ctx, 1)
    ctx.strokeStyle = 'rgba(40,60,20,0.6)'                         // the midrib
    ctx.lineWidth = 0.6
    ctx.beginPath(); ctx.moveTo(0.6, 0); ctx.lineTo(6.6, -1.2); ctx.stroke()
    ctx.restore()
  }
  // amber eyes, set toward the way it faces, tracking the hero
  const look = Math.max(-1, Math.min(1, (heroX - cx) / 60))
  const ey = podTop + (podBot - podTop) * 0.42
  const mad = winding || charging
  if (mad) glow(ctx, IMP.eye, cx + d * 2, ey, podW, (0.14 + 0.3 * tg) * pulse)
  const open = blink(time, ((x / TILE) | 0) * 5 + ((y / TILE) | 0) * 11) < 0.5
  for (const s of [-1, 1]) {
    const exx = cx + d * podW * 0.18 + s * podW * 0.34
    const r = s === d ? 2.4 : 2.0
    if (open) {
      ctx.fillStyle = INK
      ctx.beginPath(); ctx.ellipse(exx, ey, r + 0.8, r * 1.1 + 0.8, 0, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = IMP.eye
      ctx.beginPath(); ctx.ellipse(exx, ey, r, r * 1.1, 0, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = INK                                          // a slit pupil
      ctx.beginPath(); ctx.ellipse(exx + look * r * 0.35, ey + 0.2, 0.7, r * 0.85, 0, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(exx - r * 0.5, ey - r * 0.6, 0.9, 0.9)
    } else {
      ctx.strokeStyle = INK
      ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.moveTo(exx - r, ey); ctx.lineTo(exx + r, ey); ctx.stroke()
    }
  }
  // brows: a cross slant when it means it
  const browDip = mad ? 1.6 : 0.4
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  for (const s of [-1, 1]) {
    const bx = cx + d * podW * 0.18 + s * podW * 0.34
    ctx.beginPath(); ctx.moveTo(bx - s * 2.4, ey - 3.6 - browDip * 0.2); ctx.lineTo(bx + s * 1.8, ey - 3.6 + (s === d ? 0 : 0) + browDip * (s === -d ? 0 : 0.6)); ctx.stroke()
  }
  // the mouth: a small dark grin, a gape of seed teeth on the charge
  const my = ey + 5 - (winding ? 0.4 : 0)
  const mx = cx + d * podW * 0.2
  if (charging || tg > 0.6) {
    ctx.fillStyle = '#24140c'
    ctx.beginPath(); ctx.ellipse(mx, my + 0.6, 3, 2, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#efe4c0'
    for (const s of [-1, 1]) poly(ctx, '#efe4c0', mx + s * 1.8, my - 0.8, mx + s * 0.6, my - 0.8, mx + s * 1.2, my + 0.9)
  } else {
    ctx.strokeStyle = INK
    ctx.lineWidth = 1.1
    ctx.beginPath(); ctx.moveTo(mx - 2.2, my); ctx.quadraticCurveTo(mx, my + 1.8 - pant, mx + 2.2, my); ctx.stroke()
  }
  ctx.restore()
  ctx.restore()
}

// ── the kiln face (gargoil) ─────────────────────────────────

/** A squat clay dome on three stubby legs, a grate mouth that glows, two
 *  peep-hole eyes and a chimney nub. Before it lobs, the grate goes white
 *  hot and the chimney puffs. */
function foe_kilnFace(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, tg: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const cx = x + w / 2, footY = y + h
  if (!en.alive) {                                                 // broken shards and a cold grate
    poly(ctx, sol_shade(KILN.clayShade, -0.3), x + w * 0.04, footY, x + w * 0.3, y + Math.max(1, h * 0.1), x + w * 0.55, footY)
    poly(ctx, sol_shade(KILN.clay, -0.35), x + w * 0.45, footY, x + w * 0.7, y + Math.max(1, h * 0.3), x + w * 0.96, footY)
    ctx.fillStyle = KILN.grate
    ctx.fillRect(x + w * 0.35, footY - 3, w * 0.3, 2)
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const scanning = st === 'scan', winding = st === 'windup'
  const heat = Math.max(tg, (en.fireCd ?? 99) < 0.5 ? 0.3 : 0)
  const step = Math.sin(anim * 0.2)
  const bounce = -Math.abs(step) * 0.9
  // three stubby legs
  for (let i = 0; i < 3; i++) {
    const lx = cx + (i - 1) * w * 0.3
    const lift = Math.max(0, Math.sin(anim * 0.2 + i * 2.1)) * 1.6
    rr(ctx, lx - 2.6, footY - 5 - lift, 5.2, 5, 1.6)
    ctx.fillStyle = i === 2 ? KILN.clayShade : sol_shade(KILN.clay, -0.18)
    ctx.fill()
    ink(ctx, 1.1)
  }
  // the dome
  const top = y + h * 0.16 + bounce, base = footY - 4 + bounce
  const half = w * 0.48
  const dome = (): void => {
    ctx.beginPath()
    ctx.moveTo(cx - half, base)
    ctx.bezierCurveTo(cx - half * 1.05, top + (base - top) * 0.2, cx - half * 0.55, top, cx, top)
    ctx.bezierCurveTo(cx + half * 0.55, top, cx + half * 1.05, top + (base - top) * 0.2, cx + half, base)
    ctx.quadraticCurveTo(cx, base + 2, cx - half, base)
    ctx.closePath()
  }
  // the chimney nub, set back from the face, puffing as it heats
  const chx = cx - d * half * 0.35, chy = top + 1.6
  rr(ctx, chx - 2.6, chy - 5, 5.2, 6, 1.2)
  ctx.fillStyle = KILN.chimney
  ctx.fill()
  ink(ctx, 1.1)
  ctx.fillStyle = INK
  ctx.fillRect(chx - 1.8, chy - 5, 3.6, 1.2)
  if (heat > 0.1 || scanning) {
    ctx.save()
    for (let i = 0; i < 3; i++) {
      const p = (time * (0.9 + heat) + i / 3) % 1
      ctx.globalAlpha = (1 - p) * (0.25 + 0.4 * heat)
      ctx.fillStyle = '#5a4a48'
      ctx.beginPath(); ctx.arc(chx - d * p * 4, chy - 6 - p * 9, 1.4 + p * 2.6, 0, Math.PI * 2); ctx.fill()
    }
    ctx.restore()
  }
  cel(ctx, dome, KILN.clay, KILN.clayShade, cx + half * 0.95, base + 1, half * 1.1, (base - top) * 0.8)
  ctx.save()
  dome()
  ctx.clip()
  ctx.strokeStyle = 'rgba(60,24,12,0.35)'                          // two soot bands round the clay
  ctx.lineWidth = 1.1
  for (const k of [0.3, 0.62]) {
    const by = top + (base - top) * k
    ctx.beginPath(); ctx.moveTo(cx - half * 1.1, by + 1); ctx.quadraticCurveTo(cx, by - 1.4, cx + half * 1.1, by + 1); ctx.stroke()
  }
  ctx.strokeStyle = LIGHT
  ctx.lineWidth = 1.4
  ctx.beginPath(); ctx.arc(cx - half * 0.1, top + (base - top) * 0.75, half * 0.82, -Math.PI * 0.92, -Math.PI * 0.6); ctx.stroke()
  ctx.restore()
  // the face: two peep-hole eyes and a grate mouth, turned the way it walks
  const look = scanning ? Math.sin(time * 2.4) : d * 0.5
  const fx = cx + look * half * 0.32
  const ey = top + (base - top) * 0.38
  for (const s of [-1, 1]) {
    const ex = fx + s * half * 0.32
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.ellipse(ex, ey, 2.2, 1.7, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = heat > 0.5 ? '#fff4c8' : KILN.glow
    ctx.beginPath(); ctx.ellipse(ex, ey + 0.2, 1.3, 0.9, 0, 0, Math.PI * 2); ctx.fill()
  }
  const gx = fx - half * 0.42, gy = top + (base - top) * 0.56, gw = half * 0.84, gh = (base - top) * 0.3
  rr(ctx, gx, gy, gw, gh, 1.6)
  ctx.fillStyle = KILN.grate
  ctx.fill()
  ink(ctx, 1.1)
  const hot = Math.min(1, 0.25 + 0.75 * heat) * (0.8 + 0.2 * pulse)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = hot
  ctx.fillStyle = heat > 0.6 ? '#fff2c0' : KILN.glow                // the fire behind the bars
  rr(ctx, gx + 1.2, gy + 1.2, gw - 2.4, gh - 2.4, 1)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = KILN.grate                                       // the bars
  for (let i = 1; i < 4; i++) ctx.fillRect(gx + (gw * i) / 4 - 0.6, gy + 0.6, 1.2, gh - 1.2)
  glow(ctx, heat > 0.6 ? '#fff2c0' : KILN.glow, gx + gw / 2, gy + gh / 2, 6 + heat * 10, (0.2 + 0.5 * heat) * pulse)
  if (winding && tg > 0.2) {                                       // a heat shimmer over the dome
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(255,170,90,${0.3 * tg})`
    ctx.lineWidth = 1
    for (let i = 0; i < 2; i++) {
      const wx = cx + (i - 0.5) * 6
      ctx.beginPath()
      ctx.moveTo(wx, top - 1)
      ctx.quadraticCurveTo(wx + 2 * Math.sin(time * 9 + i), top - 4, wx, top - 7)
      ctx.stroke()
    }
    ctx.restore()
  }
}

// ── the slag tortoise (dragon) ──────────────────────────────

/** Wide and low: a shell of cooling slag plates whose seams glow, a pale
 *  head and four stubby legs. Before it rolls, the seams flare. */
function foe_tortoise(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, tg: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const cx = x + w / 2, footY = y + h
  if (!en.alive) {                                                 // the shell cracked open, gone dark
    husk(ctx, x, y, w, h, sol_shade(TORTOISE.slag, -0.3), 1)
    ctx.strokeStyle = 'rgba(255,107,45,0.35)'
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(x + w * 0.3, y + 1); ctx.lineTo(x + w * 0.45, footY - 1); ctx.lineTo(x + w * 0.7, y + 2); ctx.stroke()
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const winding = st === 'windup', attacking = st === 'attack'
  const flare = Math.max(winding ? tg : 0, attacking ? 1 : 0, (en.fireCd ?? 99) < 0.5 ? 0.25 : 0)
  const step = Math.sin(anim * 0.14)
  const bob = Math.abs(step) * 0.8
  const ax = (t: number): number => d > 0 ? x + w * t : x + w * (1 - t)
  // far legs
  for (const t of [0.24, 0.66]) {
    const lx = ax(t) - d * 1.5 - step * 1.6
    rr(ctx, lx - 2.4, footY - 6, 4.8, 6, 1.8)
    ctx.fillStyle = sol_shade(TORTOISE.skin, -0.32)
    ctx.fill()
    ink(ctx, 1)
  }
  // the head on its neck, reaching out front; it opens to roll
  const open = attacking ? 1 : tg * 0.6
  const hx = ax(0.9) + d * (attacking ? 2 : 0), hy = footY - h * 0.42 - bob * 0.6 + (winding ? tg * 1.2 : 0)
  ctx.lineCap = 'round'
  ctx.strokeStyle = INK
  ctx.lineWidth = 6.4
  ctx.beginPath(); ctx.moveTo(ax(0.66), footY - h * 0.34); ctx.quadraticCurveTo(ax(0.82), hy + 2, hx, hy); ctx.stroke()
  ctx.strokeStyle = TORTOISE.skin
  ctx.lineWidth = 4.2
  ctx.stroke()
  const head = (): void => {
    ctx.beginPath()
    ctx.ellipse(hx + d * 1.2, hy - 0.6, 4.8, 3.9, d * 0.15, 0, Math.PI * 2)
  }
  cel(ctx, head, TORTOISE.skin, sol_shade(TORTOISE.skin, -0.35), hx + d * 3, hy + 3, 4, 3)
  ctx.fillStyle = sol_shade(TORTOISE.skin, -0.55)                   // the beak line, parting to roll
  ctx.beginPath()
  ctx.moveTo(hx + d * 5.8, hy + 0.2)
  ctx.lineTo(hx + d * 1.6, hy + 0.8)
  ctx.lineTo(hx + d * 5.4, hy + 1 + open * 2.2)
  ctx.closePath()
  ctx.fill()
  if (open > 0.3) glow(ctx, TORTOISE.seam, hx + d * 5, hy + 1, 3 + open * 4, open * 0.45 * pulse)
  if (blink(time, ((x / TILE) | 0) * 7 + 3) < 0.5) {
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.arc(hx + d * 2.6, hy - 1.8, 1.3, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(hx + d * 2.6 - 0.8, hy - 2.6, 0.8, 0.8)
  } else {
    ctx.strokeStyle = INK; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(hx + d * 1.4, hy - 1.8); ctx.lineTo(hx + d * 3.8, hy - 1.8); ctx.stroke()
  }
  // the shell: a low dome of plates
  const top = y + h * 0.12 + bob, base = footY - h * 0.22
  const shell = (): void => {
    ctx.beginPath()
    ctx.moveTo(ax(0.02), base)
    ctx.bezierCurveTo(ax(0.02), top + (base - top) * 0.1, ax(0.3), top, ax(0.46), top)
    ctx.bezierCurveTo(ax(0.66), top, ax(0.86), top + (base - top) * 0.25, ax(0.86), base)
    ctx.closePath()
  }
  cel(ctx, shell, TORTOISE.slag, sol_shade(TORTOISE.slag, -0.4), ax(0.75), base + 2, w * 0.45, (base - top) * 0.8)
  ctx.save()
  shell()
  ctx.clip()
  // the plates: rows of rounded hexagons whose seams glow
  const glowA = 0.35 + 0.65 * flare
  const seam = `rgba(255,${(107 + 100 * flare) | 0},${(45 + 80 * flare) | 0},${glowA})`
  ctx.fillStyle = seam                                              // the glowing seams show between the plates
  ctx.fillRect(x, top, w, base - top)
  ctx.lineWidth = 1.1 + flare * 0.5
  for (let row = 0; row < 3; row++) {
    const py = top + (base - top) * (0.15 + row * 0.42)
    const shift = row % 2 === 0 ? 0 : 0.1
    for (let i = -1; i < 5; i++) {
      const px = ax(0.05 + shift + i * 0.2)
      hexPath(ctx, px, py, 3.3, 0)
      ctx.fillStyle = sol_shade(TORTOISE.slag, (i + row) % 2 === 0 ? 0.06 : -0.08)
      ctx.fill()
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.12)'                          // a dull sheen on the crown plates
  ctx.beginPath(); ctx.ellipse(ax(0.36), top + 3, w * 0.16, 2, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  shell()
  ink(ctx, 1.5)
  ctx.fillStyle = sol_shade(TORTOISE.slag, -0.25)                  // the shell's rim
  rr(ctx, Math.min(ax(0), ax(0.9)), base - 1.6, w * 0.9, 3.2, 1.4)
  ctx.fill()
  ink(ctx, 1.1)
  if (flare > 0.05) glow(ctx, TORTOISE.seam, ax(0.44), (top + base) / 2, w * (0.35 + 0.25 * flare), 0.28 * flare * pulse)
  // near legs
  for (const t of [0.2, 0.62]) {
    const lx = ax(t) + d * 1.5 + step * 1.6
    rr(ctx, lx - 2.6, footY - 6.4, 5.2, 6.4, 1.9)
    ctx.fillStyle = TORTOISE.skin
    ctx.fill()
    ink(ctx, 1.1)
    ctx.fillStyle = sol_shade(TORTOISE.skin, -0.45)
    ctx.fillRect(lx - 1.8, footY - 1.4, 3.6, 0.9)
  }
  // the tail nub
  poly(ctx, TORTOISE.skin, ax(0.02), base - 1, ax(0.02) - d * 3.6, base + 1.4, ax(0.04), base + 1.8)
  ink(ctx, 0.9)
}

// ── the flint hare (saramandor) ─────────────────────────────

/** A lean grey hare that moves in hops, with dark-tipped ears and flint hind
 *  feet. It thumps a foot to start a spark along the floor, then bounds away. */
function foe_hare(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, tg: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const footY = y + h
  if (!en.alive) {
    husk(ctx, x, y, w, h, sol_shade(HARE.fur, -0.45), 1)
    poly(ctx, HARE.tip, x + w * 0.7, y + 1, x + w * 0.95, y + h * 0.5, x + w * 0.78, y + h)
    return
  }
  const st = en.state ?? 'patrol'
  const anim = en.anim ?? 0
  const winding = st === 'windup', fleeing = st === 'flee'
  const ax = (t: number): number => d > 0 ? x + w * t : x + w * (1 - t)
  const hop = winding ? 0 : Math.abs(Math.sin(anim * 0.42)) * (fleeing ? 4.5 : 3)
  const inAir = hop > 1
  const stretch = fleeing ? 0.06 : 0
  const by = footY - h * 0.36 - hop
  ctx.save()
  if (winding) ctx.translate(shiver(time, (x | 0), 0.5 * tg), 0)
  if (fleeing) {                                                   // dust kicked back off the bound
    ctx.save()
    for (let i = 0; i < 3; i++) {
      const p = (time * 2.2 + sol_hash(i * 19) * 0.9) % 1
      ctx.globalAlpha = (1 - p) * 0.4
      ctx.fillStyle = '#b8ad98'
      ctx.beginPath(); ctx.arc(ax(0.05) - d * (3 + p * 10), footY - 1 - p * 3, 1 + p * 1.4, 0, Math.PI * 2); ctx.fill()
    }
    ctx.restore()
  }
  // the far ear, behind
  const earLean = inAir ? -d * 0.5 : winding ? -d * 0.2 * tg : Math.sin(time * 1.3) * 0.08
  hareEar(ctx, ax(0.7) - d * 1.2, by - h * 0.22, d, earLean - d * 0.18, h * 0.42, sol_shade(HARE.fur, -0.22))
  // the far forepaw
  ctx.lineCap = 'round'
  ctx.strokeStyle = INK; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(ax(0.62), by + h * 0.12); ctx.lineTo(ax(0.66) + (inAir ? d * 2 : 0), footY - 1 - (inAir ? hop * 0.5 : 0)); ctx.stroke()
  ctx.strokeStyle = sol_shade(HARE.fur, -0.25); ctx.lineWidth = 1.6; ctx.stroke()
  // the body: a lean curve from the haunch up to the shoulder
  const body = (): void => {
    ctx.beginPath()
    ctx.moveTo(ax(0.12 - stretch), by + h * 0.16)
    ctx.bezierCurveTo(ax(0.06 - stretch), by - h * 0.12, ax(0.36), by - h * 0.2, ax(0.6), by - h * 0.1)
    ctx.bezierCurveTo(ax(0.74), by - h * 0.06, ax(0.78), by + h * 0.12, ax(0.68), by + h * 0.22)
    ctx.quadraticCurveTo(ax(0.4), by + h * 0.3, ax(0.12 - stretch), by + h * 0.16)
    ctx.closePath()
  }
  cel(ctx, body, HARE.fur, sol_shade(HARE.fur, -0.35), ax(0.5), by + h * 0.3, w * 0.4, h * 0.2)
  ctx.save()
  body()
  ctx.clip()
  ctx.fillStyle = HARE.belly                                       // the pale belly
  ctx.beginPath(); ctx.ellipse(ax(0.46), by + h * 0.26, w * 0.26, h * 0.09, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  body()
  ink(ctx, 1.3)
  // the haunch and the flint hind foot
  const thump = winding ? tg : 0
  const footX = ax(0.2) + d * (inAir ? -2 : 0)
  const footLift = winding ? (tg < 0.8 ? tg * 3 : 0) : inAir ? hop * 0.3 : 0
  ctx.beginPath(); ctx.ellipse(ax(0.22), by + h * 0.08, w * 0.17, h * 0.15, 0, 0, Math.PI * 2)
  ctx.fillStyle = sol_shade(HARE.fur, -0.08); ctx.fill(); ink(ctx, 1.1)
  rr(ctx, Math.min(footX, footX + d * 7.6) - (d > 0 ? 0.6 : 0), footY - 2.8 - footLift, 7.6, 2.8, 1.2)
  ctx.fillStyle = HARE.flint; ctx.fill(); ink(ctx, 1)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(Math.min(footX, footX + d * 6) + 1, footY - 2.4 - footLift, 3, 0.8)
  if (thump > 0.6 || (en.fireCd ?? 99) < 0.15) {                   // sparks off the flint
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + (sol_hash(Math.floor(time * 30) + i * 7) - 0.5) * 2.2
      const r = 2 + sol_hash(i * 13 + Math.floor(time * 30)) * 4
      ctx.fillStyle = HARE.spark
      ctx.fillRect(footX + d * 4 + Math.cos(a) * r, footY - 1 + Math.sin(a) * r, 1.2, 1.2)
    }
    ctx.restore()
    glow(ctx, HARE.spark, footX + d * 4, footY - 1, 6, 0.4 * pulse)
  }
  // the head
  const hx = ax(0.8 + stretch), hy = by - h * 0.1
  const head = (): void => {
    ctx.beginPath()
    ctx.moveTo(hx - d * 4, hy - 2.6)
    ctx.quadraticCurveTo(hx + d * 1, hy - 5, hx + d * 5.4, hy + 0.6)
    ctx.quadraticCurveTo(hx + d * 5.8, hy + 2.6, hx + d * 3.6, hy + 3)
    ctx.quadraticCurveTo(hx - d * 2, hy + 4.6, hx - d * 4, hy - 2.6)
    ctx.closePath()
  }
  cel(ctx, head, HARE.fur, sol_shade(HARE.fur, -0.3), hx + d * 3, hy + 4, 4, 3)
  ctx.fillStyle = HARE.belly                                       // the muzzle
  ctx.beginPath(); ctx.ellipse(hx + d * 3.8, hy + 1.6, 1.8, 1.3, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#c88f8f'
  ctx.beginPath(); ctx.arc(hx + d * 5.3, hy + 0.7, 0.7, 0, Math.PI * 2); ctx.fill()
  const eyeOpen = blink(time, ((x / TILE) | 0) * 3 + ((y / TILE) | 0) * 13) < 0.5
  if (eyeOpen) {
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.ellipse(hx + d * 1.2, hy - 0.6, 1.3, 1.6, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(hx + d * 1.2 - 0.9, hy - 1.6, 0.8, 0.8)
  } else {
    ctx.strokeStyle = INK; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(hx, hy - 0.4); ctx.lineTo(hx + d * 2.4, hy - 0.4); ctx.stroke()
  }
  // the near ear
  hareEar(ctx, ax(0.74), by - h * 0.24, d, earLean, h * 0.46, HARE.fur)
  // the tail puff
  ctx.beginPath(); ctx.arc(ax(0.06 - stretch), by - h * 0.02, 2.2, 0, Math.PI * 2)
  ctx.fillStyle = HARE.belly; ctx.fill(); ink(ctx, 1)
  ctx.restore()
}

/** One long hare ear with a dark tip, standing from (x, y). */
function hareEar(ctx: CanvasRenderingContext2D, x: number, y: number, d: number, lean: number, length: number, fur: string): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(lean - d * 0.25)
  const ear = (): void => {
    ctx.beginPath()
    ctx.moveTo(-1.6, 0)
    ctx.quadraticCurveTo(-2.6, -length * 0.6, 0, -length)
    ctx.quadraticCurveTo(2.6, -length * 0.6, 1.6, 0)
    ctx.closePath()
  }
  ear()
  ctx.fillStyle = fur
  ctx.fill()
  ctx.save()
  ear()
  ctx.clip()
  ctx.fillStyle = HARE.tip
  ctx.fillRect(-4, -length - 1, 8, length * 0.3)
  ctx.fillStyle = '#d9a0a0'                                        // the inner ear
  ctx.beginPath(); ctx.ellipse(0.2, -length * 0.45, 0.7, length * 0.26, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ear()
  ink(ctx, 1)
  ctx.restore()
}

// ── the murk (ghost) ────────────────────────────────────────

/** A flying blot of soot: a lumpy cloud with two pale slit eyes, three
 *  smoke puffs trailing behind. No sheet and no tail. */
function foe_murk(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number): void {
  const cx = x + w / 2, cy = y + h / 2
  const d = en.dir >= 0 ? 1 : -1
  const seed = ((x / TILE) | 0) * 7 + ((y / TILE) | 0) * 13
  if (!en.alive) {                                                 // it thins away to a stain
    husk(ctx, x, y, w, h, MURK.body, 0.45)
    return
  }
  const st = en.state ?? 'patrol'
  const tg = en.telegraph ?? 0
  const hunting = st === 'hunt', stunned = st === 'stun'
  const bob = stunned ? 0 : Math.sin(time * 1.7 + seed) * 0.9
  const lean = hunting ? d * (1.8 + tg) : 0
  // the trailing puffs
  ctx.save()
  for (let i = 0; i < 3; i++) {
    const p = (time * (hunting ? 1.6 : 0.9) + i / 3 + sol_hash(seed + i) * 0.2) % 1
    ctx.globalAlpha = (1 - p) * 0.55
    ctx.fillStyle = MURK.edge
    ctx.beginPath()
    ctx.arc(cx - d * (w * 0.42 + p * 10), cy + bob + Math.sin(time * 3 + i * 2) * 1.6, (w * 0.16) * (1 - p * 0.5), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  // the cloud: a ring of lumps that slowly churn
  const cloud = (grow: number): void => {
    ctx.beginPath()
    const lumps = 9
    for (let i = 0; i <= lumps; i++) {
      const a = (i / lumps) * Math.PI * 2
      const r = w * 0.36 + Math.sin(time * 2.2 + i * 1.9 + seed) * 1.1 + grow
      const px = cx + lean * 0.4 + Math.cos(a) * r * 1.05, py = cy + bob + Math.sin(a) * r * 0.92
      if (i === 0) ctx.moveTo(px, py)
      else {
        const am = ((i - 0.5) / lumps) * Math.PI * 2
        const rm = r + 3.2
        ctx.quadraticCurveTo(cx + lean * 0.4 + Math.cos(am) * rm * 1.05, cy + bob + Math.sin(am) * rm * 0.92, px, py)
      }
    }
    ctx.closePath()
  }
  ctx.save()
  ctx.globalAlpha = 0.85
  cloud(0)
  ctx.fillStyle = MURK.body
  ctx.fill()
  ctx.save()
  cloud(0)
  ctx.clip()
  ctx.fillStyle = 'rgba(10,8,18,0.45)'                             // the shade low on the right
  ctx.beginPath(); ctx.ellipse(cx + w * 0.25, cy + h * 0.3, w * 0.45, h * 0.35, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = 'rgba(160,150,190,0.25)'                         // a lighter swirl inside
  ctx.beginPath(); ctx.ellipse(cx - w * 0.12 + Math.sin(time * 0.9 + seed) * 2, cy - h * 0.12 + bob, w * 0.2, h * 0.12, -0.4, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.globalAlpha = 1
  cloud(0)
  ctx.strokeStyle = MURK.edge
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.restore()
  // the eyes: two slits, narrowed and brighter on the hunt
  const ex = cx + lean + d * 1.5, ey = cy + bob - h * 0.06
  if (stunned) {
    ctx.strokeStyle = MURK.eye
    ctx.lineWidth = 1.2
    for (const s of [-1, 1]) {                                     // crossed out
      const px = ex + s * w * 0.15
      ctx.beginPath(); ctx.moveTo(px - 1.6, ey - 1.6); ctx.lineTo(px + 1.6, ey + 1.6); ctx.moveTo(px + 1.6, ey - 1.6); ctx.lineTo(px - 1.6, ey + 1.6); ctx.stroke()
    }
    for (let i = 0; i < 3; i++) {                                  // soot motes circling
      const a = time * 2.6 + i * (Math.PI * 2 / 3)
      ctx.fillStyle = MURK.edge
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * w * 0.45, y + 1 + Math.sin(a) * 2, 1.4, 0, Math.PI * 2); ctx.fill()
    }
    return
  }
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = hunting ? 0.95 : 0.75
  ctx.fillStyle = MURK.eye
  for (const s of [-1, 1]) {
    ctx.save()
    ctx.translate(ex + s * w * 0.15, ey)
    ctx.rotate(s * -0.25 * (hunting ? 1.5 : 1))
    ctx.beginPath(); ctx.ellipse(0, 0, 2.6, hunting ? 0.8 : 1.1, 0, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
  }
  ctx.restore()
  glow(ctx, MURK.eye, ex, ey, 6 + tg * 3, (hunting ? 0.3 : 0.14) * pulse)
}

// ── the dusk owlet (neul) ───────────────────────────────────

/** A round little owl with a pale face disc and big amber eyes. It hovers on
 *  a two-beat flap and tucks its wings to dive. */
function foe_owlet(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number, heroY: number): void {
  const d = en.dir >= 0 ? 1 : -1
  if (!en.alive) {
    husk(ctx, x, y, w, h, sol_shade(OWLET.body, -0.45), 0.95)
    poly(ctx, OWLET.face, x + w * 0.4, y + 1, x + w * 0.62, y + 1, x + w * 0.5, y + h)
    return
  }
  const st = en.state ?? 'hover'
  const anim = en.anim ?? 0
  const tg = en.telegraph ?? 0
  const diving = st === 'swoop', winding = st === 'windup'
  // the engine perches the owlet in 'stun' (R6: on the first stone it touches)
  const aligning = st === 'align', perched = st === 'stun' || st === 'perch'
  const bx = x + w / 2, by = y + h * 0.54
  const R = w * 0.38
  const beat = perched ? 0 : Math.floor(time * (st === 'rise' ? 12 : 8) + (x | 0)) % 2   // two flap frames
  ctx.save()
  if (winding) ctx.translate(shiver(time, (x | 0), 1.2 * tg), 0)
  if (diving) {                                                    // the dive: tilted, wings tucked, dusk streaks
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(170,150,230,${0.16 + 0.16 * pulse})`
    ctx.lineWidth = 1.2
    ctx.lineCap = 'round'
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(bx - d * (12 + i * 5), by - 8 + i * 5); ctx.lineTo(bx - d * (3 + i), by - 3 + i * 3); ctx.stroke()
    }
    ctx.restore()
    ctx.translate(bx, by); ctx.rotate(d * 0.5); ctx.translate(-bx, -by)
  }
  // wings behind the body
  if (!diving) {
    for (const s of [-1, 1]) {
      const up = beat === 0 && !perched
      ctx.save()
      ctx.translate(bx + s * R * 0.7, by - R * 0.1)
      ctx.scale(s, 1)
      ctx.rotate(up ? -0.9 : perched ? 0.9 : 0.35)
      const wing = (): void => {
        ctx.beginPath()
        ctx.moveTo(0, -1)
        ctx.quadraticCurveTo(R * 0.9, -R * 0.7, R * 1.25, 0)
        ctx.lineTo(R * 1.0, R * 0.18)
        ctx.lineTo(R * 1.12, R * 0.42)
        ctx.lineTo(R * 0.8, R * 0.42)
        ctx.lineTo(R * 0.86, R * 0.68)
        ctx.quadraticCurveTo(R * 0.3, R * 0.7, 0, R * 0.4)
        ctx.closePath()
      }
      wing()
      ctx.fillStyle = s === d ? OWLET.wing : sol_shade(OWLET.wing, -0.2)
      ctx.fill()
      ink(ctx, 1.1)
      ctx.restore()
    }
  }
  // the body
  const body = (): void => {
    ctx.beginPath()
    ctx.ellipse(bx, by, R * (diving ? 0.9 : 1), R * (diving ? 1.1 : 1.04), 0, 0, Math.PI * 2)
  }
  cel(ctx, body, OWLET.body, sol_shade(OWLET.body, -0.35), bx + R * 0.6, by + R * 0.7, R * 0.9, R * 0.8)
  ctx.save()
  body()
  ctx.clip()
  ctx.fillStyle = sol_shade(OWLET.body, 0.22)                      // a chevroned breast
  for (let i = 0; i < 3; i++) {
    const cy = by + R * (0.35 + i * 0.22)
    poly(ctx, sol_shade(OWLET.body, 0.18), bx - 2.2 + i * 0.4, cy, bx, cy + 1.6, bx + 2.2 - i * 0.4, cy, bx, cy + 0.8)
  }
  ctx.restore()
  if (diving) {                                                    // tucked wings lie along the body
    ctx.beginPath(); ctx.ellipse(bx - d * R * 0.2, by + R * 0.1, R * 0.55, R * 0.9, d * 0.3, 0, Math.PI * 2)
    ctx.fillStyle = OWLET.wing; ctx.fill(); ink(ctx, 1)
  }
  // ear tufts
  for (const s of [-1, 1]) {
    poly(ctx, OWLET.wing, bx + s * R * 0.35, by - R * 0.82, bx + s * R * 0.78, by - R * 1.32 - (winding ? tg * 1.2 : 0), bx + s * R * 0.75, by - R * 0.55)
    ink(ctx, 0.9)
  }
  // the face disc: two lobes that meet at the beak
  const fy = by - R * 0.18
  const disc = (): void => {
    ctx.beginPath()
    ctx.ellipse(bx - R * 0.33 + d * 0.6, fy, R * 0.43, R * 0.42, 0, 0, Math.PI * 2)
    ctx.ellipse(bx + R * 0.33 + d * 0.6, fy, R * 0.43, R * 0.42, 0, 0, Math.PI * 2)
  }
  disc()
  ctx.fillStyle = OWLET.face
  ctx.fill()
  disc()
  ink(ctx, 0.9)
  // the eyes: big amber rings; squint on the line-up, wide in the windup
  const track = Math.max(-1, Math.min(1, (heroY - by) / 46))
  const eR = R * (0.3 + (winding ? tg * 0.07 : 0))
  const squint = aligning ? 0.45 : 1
  for (const s of [-1, 1]) {
    const ex = bx + s * R * 0.33 + d * 0.8
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.ellipse(ex, fy, eR + 0.7, (eR + 0.7) * squint, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = OWLET.eye
    ctx.beginPath(); ctx.ellipse(ex, fy, eR, eR * squint, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.ellipse(ex + d * eR * 0.2, fy + track * eR * 0.3 * squint, eR * 0.5, eR * 0.5 * squint, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(ex - eR * 0.45, fy - eR * 0.5 * squint, 1, 1)
  }
  if (winding || diving) glow(ctx, OWLET.eye, bx, fy, R * 1.6, (0.12 + 0.25 * tg) * pulse)
  // the beak
  poly(ctx, '#d9a441', bx + d * 0.8 - 1.2, fy + R * 0.22, bx + d * 0.8 + 1.2, fy + R * 0.22, bx + d * 0.8, fy + R * 0.48 + (diving ? 1 : 0))
  ink(ctx, 0.7)
  // little talons, spread on the dive
  ctx.strokeStyle = '#d9a441'
  ctx.lineWidth = 1.1
  ctx.lineCap = 'round'
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(bx + s * R * 0.25, by + R * 0.95); ctx.lineTo(bx + s * R * (diving ? 0.5 : 0.3), by + R * 1.2); ctx.stroke()
  }
  ctx.restore()
}

// ── the fizz (sparkball) ────────────────────────────────────

/** A tiny bouncing ball with a lit fuse that burns shorter at every bounce;
 *  when the fuse is spent the ball dims and sputters. */
function foe_fizz(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number): void {
  const cx = x + w / 2, cy = y + h / 2
  if (!en.alive) {
    husk(ctx, x, y, w, h, FIZZ.spent, 0.85)
    return
  }
  const st = en.state ?? 'patrol'
  const tg = en.telegraph ?? 0
  const charged = st === 'attack', winding = st === 'windup'
  const bounces = en.bounces ?? 0
  // spent only while the engine sputters it on the floor ('stun'); the bounce
  // tally only shortens the fuse, never puts it out (a classic fizz counts on
  // past it to its windup, where the fuse is relit full)
  const spent = st === 'stun' || st === 'sputter'
  const fuse = spent ? 0 : charged || winding ? 1 : Math.max(0.15, 1 - bounces / FIZZ_FUSE_BOUNCES)
  const throb = winding ? 1 + Math.sin(time * 30) * 0.12 * tg : 1
  const r = w * 0.4 * throb
  const spin = (en.anim ?? 0) * 0.3
  if (!spent) glow(ctx, FIZZ.fuse, cx, cy, r * (charged ? 3.4 : 2.4), (0.18 + 0.2 * tg + (charged ? 0.25 : 0)) * pulse)
  // the ball: a shell ring round a bright core
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(spin)
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fillStyle = spent ? FIZZ.spent : FIZZ.shell
  ctx.fill()
  ctx.beginPath(); ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2)
  ctx.fillStyle = spent ? sol_shade(FIZZ.spent, 0.25) : FIZZ.core
  ctx.fill()
  ctx.strokeStyle = spent ? sol_shade(FIZZ.spent, -0.3) : sol_shade(FIZZ.shell, -0.3)   // the shell's seam, spinning
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0.3, 1.6); ctx.stroke()
  ctx.beginPath(); ctx.arc(0, 0, r * 0.8, Math.PI + 0.3, Math.PI + 1.6); ctx.stroke()
  ctx.restore()
  ctx.save()
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip()
  ctx.fillStyle = SHADE
  ctx.beginPath(); ctx.arc(cx + r * 0.5, cy + r * 0.55, r * 0.85, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = LIGHT
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.5, -2.4, -0.7); ctx.stroke()
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ink(ctx, 1.3)
  // the fuse: a short cord curling up from the top, burning down
  const length = 2 + 6 * fuse
  const fx0 = cx + r * 0.2, fy0 = cy - r + 0.4
  const fx1 = fx0 + Math.sin(time * 5) * 0.8 + length * 0.35, fy1 = fy0 - length
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(fx0, fy0); ctx.quadraticCurveTo(fx0 - 1.5, fy0 - length * 0.6, fx1, fy1); ctx.stroke()
  ctx.strokeStyle = '#c9a27a'
  ctx.lineWidth = 1.1
  ctx.stroke()
  if (!spent) {                                                    // the burning tip, spitting sparks
    const flick = 0.7 + 0.3 * sol_hash(Math.floor(time * 24))
    glow(ctx, FIZZ.fuse, fx1, fy1, 4 + (charged ? 4 : 0), 0.6 * flick * pulse)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < (charged ? 5 : 3); i++) {
      const a = sol_hash(Math.floor(time * 30) * 3 + i) * Math.PI * 2
      const rr2 = 1.4 + sol_hash(i * 11 + Math.floor(time * 30)) * (charged ? 5 : 3)
      ctx.fillStyle = i % 2 === 0 ? FIZZ.fuse : '#fff6c0'
      ctx.fillRect(fx1 + Math.cos(a) * rr2 - 0.5, fy1 + Math.sin(a) * rr2 - 0.5, 1.1, 1.1)
    }
    ctx.restore()
  } else {                                                         // a thin curl of smoke instead
    ctx.save()
    ctx.globalAlpha = 0.4
    ctx.strokeStyle = '#8a7f78'
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(fx1, fy1); ctx.quadraticCurveTo(fx1 + 2 * Math.sin(time * 4), fy1 - 3, fx1, fy1 - 6); ctx.stroke()
    ctx.restore()
  }
  // two small eyes, squeezed shut when it is spent
  const eyY = cy - r * 0.05
  ctx.fillStyle = INK
  for (const s of [-1, 1]) {
    if (spent) { ctx.fillRect(cx + s * r * 0.3 - 1, eyY, 2, 0.8); continue }
    ctx.beginPath(); ctx.ellipse(cx + s * r * 0.28, eyY, 0.9, 1.3, 0, 0, Math.PI * 2); ctx.fill()
  }
}

// ── the echo (demonhead) ────────────────────────────────────

/** Wren's own outline in pale blue, two fainter copies trailing it. It
 *  breaks into hexagon flecks as it fades. */
function foe_echo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const cx = x + w / 2, footY = y + h
  const seed = ((x / TILE) | 0) * 9 + ((y / TILE) | 0) * 3
  if (!en.alive) {
    flecks(ctx, cx, y + h / 2, w, time, seed, 1, 0.5)
    return
  }
  const st = en.state ?? 'drift'
  const tg = en.telegraph ?? 0
  const ttl = en.ttl ?? 99
  const fading = ttl > 0 && ttl < 1.5
  const gone = fading ? Math.min(1, (1.5 - ttl) / 1.5) : 0
  const darting = st === 'dart'
  const stride = Math.sin((en.anim ?? 0) * 0.4)
  glow(ctx, ECHO.body, cx, y + h / 2, w * 0.9, (0.16 + 0.25 * tg) * (1 - gone) * pulse)
  // the trail: two fainter copies a step behind
  for (let i = 2; i >= 1; i--) {
    ctx.save()
    ctx.globalAlpha = (0.16 / i) * (1 - gone) * (darting ? 1.5 : 1)
    wren_outline(ctx, cx - d * i * (darting ? 6 : 3.5), footY, w, h, d, stride)
    ctx.fillStyle = ECHO.body
    ctx.fill()
    ctx.restore()
  }
  // the echo itself
  ctx.save()
  ctx.globalAlpha = 0.45 * (1 - gone * 0.8)
  wren_outline(ctx, cx, footY, w, h, d, stride)
  ctx.fillStyle = ECHO.body
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.globalAlpha = 0.85 * (1 - gone)
  wren_outline(ctx, cx, footY, w, h, d, stride)
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.1
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
  // a hollow pale eye where hers would be
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = (0.6 + 0.3 * tg) * (1 - gone)
  ctx.fillStyle = '#e8f8ff'
  ctx.beginPath(); ctx.ellipse(cx + d * w * 0.18, footY - h * 0.7, 1.1, 1.5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  if (fading) flecks(ctx, cx, y + h / 2, w, time, seed, gone, 1)
}

/** Small pale hexagons rising off a fading echo. */
function flecks(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, time: number, seed: number, amount: number, alpha: number): void {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 6; i++) {
    const p = (time * 1.2 + sol_hash(seed + i * 37)) % 1
    ctx.globalAlpha = (1 - p) * amount * alpha
    hexPath(ctx, cx + (sol_hash(seed + i * 11) - 0.5) * w, cy - p * w * 0.8, 1.2 + sol_hash(i * 5) * 1.2, time + i)
    ctx.fillStyle = ECHO.body
    ctx.fill()
  }
  ctx.restore()
}

// ── the watch glyph (panel) ─────────────────────────────────

/** A carved stone eye set in the wall: the lid opens over the charge and a
 *  teal iris looks out; it spits grit only while the eye is open. */
function foe_watchGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, en: FoeView, time: number, pulse: number): void {
  const d = en.dir >= 0 ? 1 : -1
  const tg = en.telegraph ?? 0
  const charge = Math.max(tg, 1 - Math.min(1, (en.fireCd ?? 99) / 0.6))
  const cx = x + w / 2, cy = y + h / 2
  const seed = (x | 0) + 3
  // the block: carved stone, flush with the wall
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, sol_shade(GLYPH.stone, 0.12))
  g.addColorStop(1, sol_shade(GLYPH.stone, -0.25))
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, h)
  poly(ctx, 'rgba(255,240,210,0.2)', x, y, x + w, y, x + w - 2.5, y + 2.5, x + 2.5, y + 2.5)
  poly(ctx, 'rgba(255,240,210,0.12)', x, y, x + 2.5, y + 2.5, x + 2.5, y + h - 2.5, x, y + h)
  poly(ctx, 'rgba(20,16,30,0.35)', x + w, y, x + w, y + h, x + w - 2.5, y + h - 2.5, x + w - 2.5, y + 2.5)
  poly(ctx, 'rgba(20,16,30,0.42)', x, y + h, x + w, y + h, x + w - 2.5, y + h - 2.5, x + 2.5, y + h - 2.5)
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  ctx.strokeRect(x + 0.7, y + 0.7, w - 1.4, h - 1.4)
  // chisel marks and a small carved hexagon in each corner
  ctx.strokeStyle = 'rgba(40,34,30,0.5)'
  ctx.lineWidth = 0.9
  for (const [px, py] of [[x + 4.6, y + 4.6], [x + w - 4.6, y + 4.6], [x + 4.6, y + h - 4.6], [x + w - 4.6, y + h - 4.6]]) {
    hexPath(ctx, px, py, 1.8, 0)
    ctx.stroke()
  }
  for (let i = 0; i < 3; i++) {
    const mx = x + 6 + sol_hash(seed + i * 17) * (w - 12), my = y + 3 + sol_hash(seed + i * 29) * 3
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + 2, my + 0.6); ctx.stroke()
  }
  // the eye socket: an almond recess
  const ew = w * 0.36, eh = h * 0.22
  const almond = (k: number): void => {
    ctx.beginPath()
    ctx.moveTo(cx - ew, cy)
    ctx.quadraticCurveTo(cx, cy - eh * 2 * k, cx + ew, cy)
    ctx.quadraticCurveTo(cx, cy + eh * 2 * k, cx - ew, cy)
    ctx.closePath()
  }
  almond(1.25)
  ctx.fillStyle = sol_shade(GLYPH.stone, -0.45)
  ctx.fill()
  ink(ctx, 1.1)
  // how open: the slow blink while idle, wide while the charge is up
  const idleOpen = Math.max(blink(time * 0.4, seed), blink(time * 0.23, seed + 11)) * 0.35
  const open = Math.max(idleOpen, Math.min(1, charge * 1.4))
  if (open > 0.04) {
    ctx.save()
    almond(open)
    ctx.clip()
    ctx.fillStyle = GLYPH.eye
    ctx.fillRect(cx - ew, cy - eh * 2, ew * 2, eh * 4)
    const ix = cx + d * ew * 0.22
    ctx.fillStyle = GLYPH.iris
    ctx.beginPath(); ctx.arc(ix, cy, eh * 0.95, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.arc(ix, cy, eh * (0.45 - 0.15 * charge), 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath(); ctx.arc(ix - eh * 0.35, cy - eh * 0.35, eh * 0.22, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
    if (charge > 0.5) glow(ctx, GLYPH.iris, cx + d * ew * 0.22, cy, 5 + charge * 5, (charge - 0.5) * 0.8 * pulse)
  }
  // the lids: two carved shutters, upper and lower, meeting when shut
  const lidY = eh * 2 * (1 - open) * 0.62
  ctx.save()
  almond(1.25)
  ctx.clip()
  ctx.fillStyle = GLYPH.lid
  ctx.fillRect(cx - ew - 1, cy - eh * 2.6, ew * 2 + 2, eh * 2.6 - (eh * 2.6 - lidY) + 0.5 + (1 - open) * eh * 0.5)
  ctx.fillStyle = sol_shade(GLYPH.lid, -0.18)
  ctx.fillRect(cx - ew - 1, cy + eh * 2.6 - lidY * 0.8 - (1 - open) * eh * 0.4, ew * 2 + 2, eh * 2.6)
  ctx.restore()
  almond(open > 0.04 ? open : 0.05)
  ink(ctx, 1)
  almond(1.25)
  ink(ctx, 1.2)
  // a carved brow over the eye
  ctx.strokeStyle = 'rgba(40,34,30,0.6)'
  ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.moveTo(cx - ew * 0.8, cy - eh * 1.55); ctx.quadraticCurveTo(cx, cy - eh * 2.1, cx + ew * 0.8, cy - eh * 1.55); ctx.stroke()
  ctx.strokeStyle = 'rgba(255,240,210,0.25)'
  ctx.beginPath(); ctx.moveTo(cx - ew * 0.8, cy - eh * 1.55 + 1); ctx.quadraticCurveTo(cx, cy - eh * 2.1 + 1, cx + ew * 0.8, cy - eh * 1.55 + 1); ctx.stroke()
}

// ── the rifts ────────────────────────────────────────────────

/** The place a mirror foe comes out of. `kind` is the mirror's saved word:
 *  `demonhead` is the echo rift (a glowing crack in the wall that widens
 *  before an echo steps out), `saramandor` the hare warren (a burrow ringed
 *  with dug soil, ears peeking before a hare pops up). */
export function prop_mirror(ctx: CanvasRenderingContext2D, col: number, row: number, time: number, pulse: number, tg: number, kind = 'demonhead'): void {
  if (kind === 'saramandor') prop_warren(ctx, col * TILE, row * TILE, time, pulse, tg)
  else prop_rift(ctx, col * TILE, row * TILE, time, pulse, tg)
}

function prop_rift(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, pulse: number, tg: number): void {
  const cx = x + TILE / 2
  const open = 0.35 + tg * 0.65
  glow(ctx, RIFT.edge, cx, y + TILE / 2, TILE * (0.5 + tg * 0.5), (0.12 + tg * 0.4) * pulse)
  // a jagged split from top to bottom; its two lips part as it charges
  const pts = [0, 0.14, 0.3, 0.46, 0.62, 0.78, 1]
  const jag = (i: number): number => (sol_hash(i * 31 + (x | 0) + (y | 0) * 7) - 0.5) * 5
  const half = (t: number): number => (1 - Math.abs(t - 0.5) * 1.7) * 3.6 * open + 0.4
  ctx.beginPath()
  pts.forEach((t, i) => {
    const px = cx + jag(i) - half(t), py = y + 2 + t * (TILE - 4)
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py)
  })
  for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(cx + jag(i) + half(pts[i]!), y + 2 + pts[i]! * (TILE - 4))
  ctx.closePath()
  ctx.fillStyle = RIFT.inside
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = RIFT.edge
  ctx.globalAlpha = 0.55 + 0.4 * tg * pulse
  ctx.lineWidth = 1.1
  ctx.stroke()
  // pale flecks drift out of it as the echo nears
  for (let i = 0; i < 3; i++) {
    const p = (time * (0.8 + tg) + i / 3) % 1
    ctx.globalAlpha = (1 - p) * (0.2 + 0.6 * tg)
    hexPath(ctx, cx + (sol_hash(i * 13 + (x | 0)) - 0.5) * 10 * p, y + TILE * (0.2 + 0.6 * sol_hash(i * 7 + (y | 0))) - p * 6, 1.3, time + i)
    ctx.fillStyle = RIFT.edge
    ctx.fill()
  }
  ctx.restore()
  // small cracks branching off the split
  ctx.strokeStyle = 'rgba(20,16,36,0.7)'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(cx + jag(2) + half(0.3), y + TILE * 0.3); ctx.lineTo(cx + 7, y + TILE * 0.22)
  ctx.moveTo(cx + jag(4) - half(0.62), y + TILE * 0.62); ctx.lineTo(cx - 7, y + TILE * 0.7)
  ctx.stroke()
}

function prop_warren(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, pulse: number, tg: number): void {
  const cx = x + TILE / 2, base = y + TILE - 1
  // the mound of dug soil
  const mound = (): void => {
    ctx.beginPath()
    ctx.moveTo(x + 1, base)
    ctx.bezierCurveTo(x + 3, base - TILE * 0.42, x + TILE - 3, base - TILE * 0.42, x + TILE - 1, base)
    ctx.closePath()
  }
  cel(ctx, mound, WARREN.soil, sol_shade(WARREN.soil, -0.35), x + TILE * 0.85, base, TILE * 0.4, TILE * 0.25)
  ctx.fillStyle = sol_shade(WARREN.soil, 0.2)                      // clods
  for (let i = 0; i < 4; i++) {
    const px = x + 5 + sol_hash(i * 13 + (x | 0)) * (TILE - 10), py = base - 2 - sol_hash(i * 7 + (y | 0)) * TILE * 0.22
    ctx.beginPath(); ctx.arc(px, py, 1.1, 0, Math.PI * 2); ctx.fill()
  }
  // the dark mouth
  ctx.beginPath(); ctx.ellipse(cx, base - TILE * 0.13, TILE * 0.22, TILE * 0.13, 0, 0, Math.PI * 2)
  ctx.fillStyle = WARREN.mouth
  ctx.fill()
  ink(ctx, 1.2)
  // ears peek out before a hare pops up
  const peek = Math.max(0, (tg - 0.35) / 0.65)
  if (peek > 0) {
    ctx.save()
    ctx.beginPath(); ctx.rect(x, y - TILE, TILE, TILE * 2 - TILE * 0.13 - (TILE - (base - y))); ctx.clip()
    for (const s of [-1, 1]) {
      const ex = cx + s * 2.6, ey = base - TILE * 0.12
      const length = 4 + peek * 9
      ctx.save()
      ctx.translate(ex, ey)
      ctx.rotate(s * (0.18 + Math.sin(time * 6 + s) * 0.06))
      ctx.beginPath()
      ctx.moveTo(-1.5, 0); ctx.quadraticCurveTo(-2.2, -length * 0.6, 0, -length); ctx.quadraticCurveTo(2.2, -length * 0.6, 1.5, 0)
      ctx.closePath()
      ctx.fillStyle = WARREN.ear
      ctx.fill()
      ctx.save(); ctx.clip(); ctx.fillStyle = WARREN.earTip; ctx.fillRect(-3, -length - 1, 6, length * 0.3); ctx.restore()
      ink(ctx, 1)
      ctx.restore()
    }
    ctx.restore()
  }
  if (tg > 0.5) glow(ctx, '#ffe27a', cx, base - TILE * 0.13, 6, (tg - 0.5) * 0.6 * pulse)
}

// ── portraits for the look view ──────────────────────────────

/** The look words a foe part may carry, each naming the kind it is drawn
 *  as. The saved kind words draw too. */
export const FOE_LOOKS: Readonly<Record<string, string>> = {
  'bramble-imp': 'goblin', 'kiln-face': 'gargoil', 'slag-tortoise': 'dragon', 'flint-hare': 'saramandor',
  'murk': 'ghost', 'dusk-owlet': 'neul', 'fizz': 'sparkball', 'echo': 'demonhead', 'watch-glyph': 'panel',
  'echo-rift': 'rift:demonhead', 'hare-warren': 'rift:saramandor',
}

/** The box each kind fills, in tiles (the engine's own hitboxes). */
const PORTRAIT_BOX: Readonly<Record<string, readonly [number, number]>> = {
  goblin: [0.72, 0.84], gargoil: [0.78, 0.82], dragon: [0.86, 0.78], saramandor: [0.7, 0.74], ghost: [0.74, 0.74],
  neul: [0.66, 0.66], sparkball: [0.58, 0.58], demonhead: [0.6, 0.6], panel: [0.9, 0.9],
}

/** A foe in one of its looks, filling a `size` square: the look view's
 *  picture, alive on `time`. An unknown look draws the bramble imp. */
export function drawFoePortrait(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void {
  const word = FOE_LOOKS[look] ?? (look in PORTRAIT_BOX || look.startsWith('rift:') ? look : 'goblin')
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, size, size)
  ctx.clip()
  portraitBackdrop(ctx, size, '#2b2a36', '#121019')
  const scale = size / (TILE * 1.6)
  ctx.translate(size / 2, size * 0.86)
  ctx.scale(scale, scale)
  if (word.startsWith('rift:')) {
    ctx.translate(-TILE / 2, -TILE)
    prop_mirror(ctx, 0, 0, time, 1, 0.5 + 0.5 * Math.sin(time * 1.5), word.slice('rift:'.length))
    ctx.restore()
    return
  }
  const [bw, bh] = PORTRAIT_BOX[word] ?? PORTRAIT_BOX['goblin']!
  const w = TILE * bw, h = TILE * bh
  const flying = word === 'ghost' || word === 'neul' || word === 'sparkball' || word === 'demonhead'
  const view: FoeView = {
    kind: word, x: -w / 2, y: -h - (flying ? TILE * 0.25 : 0), w, h,
    alive: true, squash: 0, dir: 1, anim: time * 20, state: undefined,
    telegraph: 0.5 + 0.5 * Math.sin(time * 1.3), ttl: 99, fireCd: 99, bounces: 2,
  }
  actor_enemy(ctx, view, time, 1, TILE, -h / 2)
  ctx.restore()
}

// ── craft helpers ───────────────────────────────────────────

/** A filled polygon from x, y pairs. */
function poly(ctx: CanvasRenderingContext2D, fill: string, ...pts: number[]): void {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(pts[0]!, pts[1]!)
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!)
  ctx.closePath()
  ctx.fill()
}

/** Ink the current path. */
function ink(ctx: CanvasRenderingContext2D, lw: number): void {
  ctx.strokeStyle = INK
  ctx.lineWidth = lw
  ctx.lineJoin = 'round'
  ctx.stroke()
}

/** The house body: a flat fill, one shade ellipse clipped inside it, then
 *  the ink line. `path` draws the outline. */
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
  ink(ctx, 1.4)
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

/** A sharp deterministic tremble, about 46 times a second. */
function shiver(time: number, seed: number, amp: number): number {
  return (sol_hash((Math.floor(time * 46) * 31 + seed) | 0) - 0.5) * 2 * amp
}

/** The flattened heap a foe leaves (the caller has already squashed h). */
function husk(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, alpha: number): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = fill
  rr(ctx, x + 1, y + 1, w - 2, Math.max(2, h - 1), Math.min(5, h * 0.5))
  ctx.fill()
  ctx.restore()
}
