// games/solomon/art/hud.ts
//
// The bar along the top of a room, the duel's own readout, and the strip of
// held things under a room.

import { Engine } from '../engine/engine.js'
import { CANDLE_LOW, LIFE_FULL } from '../engine/constants.js'
import { drawItemIcon } from './item-sprites.js'
import { C, HUD_H, glow, rr } from './palette.js'
import { paintFlame } from './tower-look.js'

// ── HUD ─────────────────────────────────────────────────────

/** The glyphs the top bar counts with: wisps, glyph stones, the star chart and the kite. */
export const HUD_WISP_GLYPH = '\u2727'
export const HUD_GLYPH_STONE_MARK = '\u2b21'
export const HUD_CHART_GLYPH = '\u2736'
export const HUD_KITE_GLYPH = '\u25c7'
/** The most spare candles the top bar shows. */
const HUD_LIVES_SHOWN = 5

/** The candle beside the life bar, standing on (x, base): wax 6 wide and 8
 *  tall, its flame gold, or red and guttering when the candle is low. */
function candleGlyph(ctx: CanvasRenderingContext2D, x: number, base: number, time: number, low: boolean): void {
  ctx.save()
  ctx.fillStyle = C.wax
  ctx.fillRect(x - 3, base - 8, 6, 8)
  ctx.fillStyle = C.waxShade
  ctx.fillRect(x + 1, base - 8, 2, 8)
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1
  ctx.strokeRect(x - 3, base - 8, 6, 8)
  const gutter = low ? 0.7 + 0.3 * Math.sin(time * 17) : 1
  const color = low ? C.flameLow : C.flame
  glow(ctx, color, x, base - 11, 7, 0.4 * gutter)
  paintFlame(ctx, x, base - 8, 2.4, 6 * gutter + Math.sin(time * 9) * 0.5, color, C.flameCore)
  ctx.restore()
}

/** One spare life: a small white candle on a brass dish, lit, its foot at (x, base). */
function miniCandle(ctx: CanvasRenderingContext2D, x: number, base: number, time: number): void {
  ctx.save()
  ctx.fillStyle = C.brass
  ctx.beginPath(); ctx.ellipse(x, base, 4.4, 1.6, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.stroke()
  ctx.fillStyle = C.wax
  ctx.fillRect(x - 1.8, base - 7, 3.6, 6.4)
  ctx.strokeRect(x - 1.8, base - 7, 3.6, 6.4)
  paintFlame(ctx, x, base - 7, 1.5, 3 + Math.sin(time * 8) * 0.4)
  ctx.restore()
}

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
  // the candle glyph: a wax stick whose flame reddens and gutters when low
  candleGlyph(ctx, bx - 10, by + barH + 1, time, low)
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
    glow(ctx, sup ? C.flame : C.EMBER, sx, midY, 7, 0.4 * pulse)
    ctx.fillStyle = sup ? C.flame : C.EMBER
    ctx.beginPath(); ctx.arc(sx, midY, 3.6, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.arc(sx - 1, midY - 1, 1.2, 0, Math.PI * 2); ctx.fill()
    rx -= 11
  }
  if (e.ammo.length) rx -= 5
  // lives as mini candles on brass dishes
  for (let i = 0; i < Math.min(e.lives, HUD_LIVES_SHOWN); i++) {
    miniCandle(ctx, rx - 5, midY + 6, time + i * 0.7)
    rx -= 12
  }
  rx -= 4
  ctx.textAlign = 'right'
  ctx.font = font(11, 700)
  ctx.fillStyle = '#ffe9b0'
  ctx.fillText(`${HUD_WISP_GLYPH}${e.fairyCount}`, rx, midY)
  rx -= ctx.measureText(`${HUD_WISP_GLYPH}${e.fairyCount}`).width + 7
  if (e.sealCount > 0) {
    ctx.fillStyle = '#ffd36b'
    ctx.fillText(`${HUD_GLYPH_STONE_MARK}${e.sealCount}`, rx, midY)
    rx -= ctx.measureText(`${HUD_GLYPH_STONE_MARK}${e.sealCount}`).width + 7
  }
  if (e.zodiacHeld) { ctx.fillStyle = '#ffd76a'; ctx.fillText(HUD_CHART_GLYPH, rx, midY); rx -= 14 }
  if (e.wingsHeld) { ctx.fillStyle = '#ffe39a'; ctx.fillText(HUD_KITE_GLYPH, rx, midY); rx -= 14 }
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

/** The left inset of the first box, the right inset of the label, and the
 *  space kept between the last box and the label. */
const HELD_INSET = 8
const HELD_LABEL_SPACE = 8
const HELD_STRIP_FONT = '600 10px "Segoe UI", system-ui, sans-serif'
const HELD_COUNT_FONT = '700 8px "Segoe UI", system-ui, sans-serif'
/** The glyph the glint purse's count wears. */
export const HELD_GLINT_GLYPH = '\u2b29'

/** How many boxes fit in a strip `viewW` wide beside its label. */
export function heldBoxLimit(viewW: number): number {
  return Math.max(0, Math.floor((viewW - HELD_INSET * 2 - HELD_LABEL_MAX - HELD_LABEL_SPACE) / (HELD_BOX + HELD_GAP)))
}

/** The boxes the held items are drawn in, one per item from the left, under
 *  a room whose strip starts at `stripY`. When more are held than fit beside
 *  the label, the last box folds the rest in: it carries `more`, the count it
 *  stands for. Boxes never meet each other, the label, the room above or the
 *  top bar. */
export function heldBoxes(items: readonly { readonly id: string }[], viewW: number, stripY: number): HeldBox[] {
  const limit = heldBoxLimit(viewW)
  const shown = Math.min(items.length, limit)
  const folded = items.length > limit && limit > 0
  const boxes: HeldBox[] = []
  for (let i = 0; i < shown; i++) {
    const box = { id: items[i].id, x: HELD_INSET + i * (HELD_BOX + HELD_GAP), y: stripY + (HELD_H - HELD_BOX) / 2, w: HELD_BOX, h: HELD_BOX }
    boxes.push(folded && i === shown - 1 ? { ...box, more: items.length - (limit - 1) } : box)
  }
  return boxes
}

/** What the strip painter reads from a held item. */
export interface HeldPaint {
  readonly id: string
  readonly look: string
  readonly count?: number
  readonly timeLeft?: number
  readonly on?: boolean
}

/** Paints the held strip: its band, each held thing in its box (a count,
 *  the time left, dimmed while switched off), a folded box's `+N`, and the
 *  place's name at the right. `boxes` come from `heldBoxes`, one per item. */
export function paintHeldStrip(
  ctx: CanvasRenderingContext2D, items: readonly HeldPaint[], boxes: readonly HeldBox[], time: number,
  viewW: number, stripY: number, label: string,
): void {
  ctx.save()
  const band = ctx.createLinearGradient(0, stripY, 0, stripY + HELD_H)
  band.addColorStop(0, '#1a1522'); band.addColorStop(1, '#0e0b13')
  ctx.fillStyle = band
  ctx.fillRect(0, stripY, viewW, HELD_H)
  ctx.fillStyle = 'rgba(217,164,65,0.35)'
  ctx.fillRect(0, stripY, viewW, 1)
  ctx.textBaseline = 'middle'
  boxes.forEach((box, index) => {
    const held = items[index]
    if (!held) return
    ctx.save()
    ctx.translate(box.x, box.y)
    ctx.fillStyle = 'rgba(255,241,201,0.06)'
    rr(ctx, 0, 0, box.w, box.h, 3); ctx.fill()
    ctx.strokeStyle = 'rgba(217,164,65,0.28)'; ctx.lineWidth = 1
    rr(ctx, 0.5, 0.5, box.w - 1, box.h - 1, 3); ctx.stroke()
    if (box.more) {
      ctx.font = HELD_STRIP_FONT
      ctx.fillStyle = C.wax
      ctx.textAlign = 'center'
      ctx.fillText(`+${box.more}`, box.w / 2, box.h / 2 + 0.5)
      ctx.restore()
      return
    }
    if (held.on === false) ctx.globalAlpha = 0.4
    drawItemIcon(ctx, held.look, box.w, time)
    ctx.globalAlpha = 1
    if (held.on === false) {
      ctx.strokeStyle = 'rgba(28,18,48,0.85)'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(3, box.h - 3); ctx.lineTo(box.w - 3, 3); ctx.stroke()
    }
    ctx.font = HELD_COUNT_FONT
    if (held.count !== undefined) {
      const text = held.id === 'glint' ? `${HELD_GLINT_GLYPH}${held.count}` : String(held.count)
      ctx.textAlign = 'right'
      ctx.lineWidth = 2.4; ctx.strokeStyle = C.ink
      ctx.strokeText(text, box.w + 1, box.h - 2)
      ctx.fillStyle = held.id === 'glint' ? C.GLINT : '#ffe08a'
      ctx.fillText(text, box.w + 1, box.h - 2)
    }
    if (held.timeLeft !== undefined && held.timeLeft > 0) {
      const text = String(Math.ceil(held.timeLeft))
      ctx.textAlign = 'left'
      ctx.lineWidth = 2.4; ctx.strokeStyle = C.ink
      ctx.strokeText(text, -1, 3)
      ctx.fillStyle = C.WARD
      ctx.fillText(text, -1, 3)
    }
    ctx.restore()
  })
  ctx.font = HELD_STRIP_FONT
  ctx.fillStyle = 'rgba(243,234,216,0.78)'
  ctx.textAlign = 'right'
  ctx.fillText(label, viewW - HELD_INSET, stripY + HELD_H / 2 + 0.5, HELD_LABEL_MAX)
  ctx.restore()
}
