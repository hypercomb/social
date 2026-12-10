// games/solomon/art/hud.ts
//
// The bar along the top of a room and the duel's own readout.

import { Engine } from '../engine/engine.js'
import { CANDLE_LOW, LIFE_FULL } from '../engine/constants.js'
import { C, HUD_H, glow, rr } from './palette.js'

// ── HUD ─────────────────────────────────────────────────────

export function hud_bar(
  ctx: CanvasRenderingContext2D, e: Engine, time: number, viewW: number,
  panel: HTMLCanvasElement, scorePop: number, pulse: number,
): void {
  ctx.save()
  ctx.drawImage(panel, 0, 0)
  const midY = HUD_H / 2
  const font = (size: number, weight = 600) => `${weight} ${size}px "Segoe UI", system-ui, sans-serif`

  // SCORE — small-caps label + zero-padded numeral that pops on gains
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.font = font(8, 600)
  ctx.fillStyle = 'rgba(255,210,120,0.55)'
  ctx.fillText('S C O R E', 8, midY - 6)
  const popScale = 1 + 0.18 * scorePop
  ctx.save()
  ctx.translate(8, midY + 5)
  ctx.scale(popScale, popScale)
  ctx.font = font(12, 800)
  ctx.fillStyle = '#fff'
  ctx.fillText(String(e.score).padStart(7, '0'), 0, 0)
  ctx.restore()

  // LIFE — a real draining bar (the signature pressure made visible)
  const barW = 130, barH = 8
  const bx = viewW / 2 - barW / 2, by = midY - barH / 2
  const frac = Math.max(0, Math.min(1, e.life / LIFE_FULL))
  const low = e.life < CANDLE_LOW
  // hourglass glyph
  ctx.fillStyle = '#caa86a'
  ctx.fillRect(bx - 14, by - 1, 8, 1.6); ctx.fillRect(bx - 14, by + barH - 0.6, 8, 1.6)
  ctx.fillStyle = low ? '#ff8a5a' : '#ffd88a'
  ctx.beginPath(); ctx.moveTo(bx - 13.4, by + 0.8); ctx.lineTo(bx - 6.6, by + 0.8); ctx.lineTo(bx - 10, by + barH / 2); ctx.closePath(); ctx.fill()
  ctx.beginPath(); ctx.moveTo(bx - 10, by + barH / 2); ctx.lineTo(bx - 13.4, by + barH - 0.8); ctx.lineTo(bx - 6.6, by + barH - 0.8); ctx.closePath(); ctx.fill()
  // track
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  rr(ctx, bx - 1, by - 1, barW + 2, barH + 2, 4); ctx.fill()
  ctx.strokeStyle = 'rgba(255,190,110,0.25)'
  ctx.lineWidth = 1
  rr(ctx, bx - 1, by - 1, barW + 2, barH + 2, 4); ctx.stroke()
  // fill: gold → amber, lerping red when low (pulses)
  if (frac > 0.004) {
    const g = ctx.createLinearGradient(bx, 0, bx + barW, 0)
    if (low) {
      const fl = Math.sin(time * 12) * 0.5 + 0.5
      g.addColorStop(0, `rgba(255,${90 + fl * 90 | 0},60,1)`)
      g.addColorStop(1, '#c22020')
    } else {
      g.addColorStop(0, '#ffe08a'); g.addColorStop(1, '#e8902c')
    }
    ctx.fillStyle = g
    rr(ctx, bx, by, Math.max(3, barW * frac), barH, 3); ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    rr(ctx, bx, by, Math.max(3, barW * frac), barH * 0.45, 3); ctx.fill()
  }
  // numeric readout
  ctx.font = font(8, 700)
  ctx.textAlign = 'left'
  ctx.fillStyle = low ? '#ff9a7a' : 'rgba(255,225,160,0.75)'
  ctx.fillText(String(Math.max(0, Math.ceil(e.life / 10) * 10)).padStart(5, '0'), bx + barW + 6, midY)

  // right cluster ← ammo orbs · lives · fairy · seals · held badges
  let rx = viewW - 8
  // ammo: glowing mini-orbs, newest on the right
  for (let i = e.ammo.length - 1; i >= 0; i--) {
    const sx = rx - 5
    const sup = e.ammo[i]
    glow(ctx, sup ? '#ff8f3a' : '#4aa0ff', sx, midY, 7, 0.4 * pulse)
    ctx.fillStyle = sup ? '#ff8f3a' : '#4aa0ff'
    ctx.beginPath(); ctx.arc(sx, midY, 3.6, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.arc(sx - 1, midY - 1, 1.2, 0, Math.PI * 2); ctx.fill()
    rx -= 11
  }
  if (e.ammo.length) rx -= 5
  // lives as mini Dana hats
  for (let i = 0; i < Math.min(e.lives, 5); i++) {
    const hx = rx - 5
    ctx.fillStyle = C.hat
    ctx.beginPath(); ctx.moveTo(hx, midY - 5); ctx.lineTo(hx - 5, midY + 4); ctx.lineTo(hx + 5, midY + 4); ctx.closePath(); ctx.fill()
    ctx.fillStyle = C.gold
    ctx.fillRect(hx - 0.8, midY - 6, 1.6, 1.6)
    rx -= 13
  }
  rx -= 4
  ctx.textAlign = 'right'
  ctx.font = font(11, 700)
  ctx.fillStyle = '#ffd6f0'
  ctx.fillText(`✦${e.fairyCount}`, rx, midY)
  rx -= ctx.measureText(`✦${e.fairyCount}`).width + 7
  if (e.sealCount > 0) {
    ctx.fillStyle = '#bfe0ff'
    ctx.fillText(`✡${e.sealCount}`, rx, midY)
    rx -= ctx.measureText(`✡${e.sealCount}`).width + 7
  }
  if (e.zodiacHeld) { ctx.fillStyle = '#ffd76a'; ctx.fillText('★', rx, midY); rx -= 14 }
  if (e.wingsHeld) { ctx.fillStyle = '#ffe39a'; ctx.fillText('≫', rx, midY); rx -= 14 }
  ctx.restore()
}

/** The duel banner — the marked foe's guard pips + the Hush's phase, read the
 *  instant a Hush opens. Sits just under the life bar so the HUD readout never
 *  competes with fx_hush's world-space ring on the foe itself. */
export function hud_duel(ctx: CanvasRenderingContext2D, e: Engine, time: number, viewW: number): void {
  const b = e.battle
  if (!b) return
  const cx = viewW / 2, y = HUD_H + 13
  ctx.save()
  ctx.globalAlpha = 0.55 + 0.35 * b.k
  ctx.font = '700 9px "Segoe UI", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(255,214,106,0.9)'
  ctx.fillText(b.phase === 'exchange' ? 'THE HUSH' : b.phase === 'closing' ? 'THE HUSH ⇢' : '⇠ THE HUSH', cx, y)
  const guard = Math.max(0, b.foe.guard)
  const pipW = 7, gap = 3, total = guard * pipW + Math.max(0, guard - 1) * gap
  let px = cx - total / 2
  for (let i = 0; i < guard; i++) {
    ctx.fillStyle = i === guard - 1 && Math.sin(time * 8) > 0 ? '#fff' : 'rgba(255,214,106,0.85)'
    ctx.beginPath(); ctx.arc(px + pipW / 2, y + 9, pipW / 2, 0, Math.PI * 2); ctx.fill()
    px += pipW + gap
  }
  ctx.restore()
}

// ── HELD STRIP ───────────────────────────────────────────────

/** The strip of held items under a room: its height, each box, the gap, and
 *  the widest the label beside them may be. */
export const HELD_H = 24
export const HELD_BOX = 20
export const HELD_GAP = 4
export const HELD_LABEL_MAX = 150

/** Where one held item is drawn; `more` counts the items folded into the last box. */
export interface HeldBox {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly more?: number
}

/** The boxes the held items are drawn in. Empty until the strip is written. */
export function heldBoxes(_items: readonly { readonly id: string }[], _viewW: number, _stripY: number): HeldBox[] {
  return []
}
