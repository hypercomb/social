// revolucionstyle.com/decor/artifacts/humidor/humidor-chart.ts
//
// THE CHART INSIDE THE LID: the twelve vitolas drawn to scale, and the nine
// wrapper shades, printed on a card pasted inside the humidor's lid, as a
// cigar house pastes its vitola chart. It is the site's art (humidor-
// vitolas.ts), in pictures only: no word is printed on it, so it reads the
// same in every language, and every vitola is drawn at one scale, so a
// lancero is as much longer than a petit corona as it is in the hand.
//
//   two columns of six, in the site's order, each lying on its own row with
//   its band just shy of the cap, and an inch rule under each column
//   the nine shades along the foot, lightest to darkest, each a swatch
//   a double rule round the card, as a printed chart has
//
// Every colour is the look's. The card is a printed thing, lit by the room:
// its colours are the materials' own, the same by day and in the evening
// (the card is the paper's sheet, the rules the brass's base,
// the leaf and the band the materials' own tints). `chartLayout` is numbers
// only, so the spec can hold the layout without a canvas; `paintChart` draws
// it. A canvas with no Path2D (a test page) draws everything but the
// outlines.

import type { Ctx2D } from '../../kit/canvas-texture.js'
// The look's own `rgba`, by the name the cigar uses for it, so a colour
// function is never written here.
import { MATERIAL_TINT, deepen, rgba as withAlpha, soften } from '../../look/journal-look.js'
import { HUMIDOR_VITOLAS, HUMIDOR_WRAPPERS, vitolaBand, vitolaPath, type HumidorVitola, type HumidorWrapper, type VitolaAt } from './humidor-vitolas.js'

/** A box on the card, in its pixels. */
export interface ChartBox { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

/** Where everything on the card lies. */
export interface ChartLayout {
  /** Inside the double rule. */
  readonly frame: ChartBox
  /** Every vitola and where it is drawn: one scale for all of them. */
  readonly vitolas: readonly { readonly vitola: HumidorVitola; readonly at: VitolaAt }[]
  /** One inch rule per column: where it starts, its line's height, the scale. */
  readonly rules: readonly { readonly x0: number; readonly y: number; readonly perInch: number; readonly inches: number }[]
  readonly swatches: readonly (ChartBox & { readonly shade: HumidorWrapper })[]
  /** How many pixels an inch is drawn at. */
  readonly perInch: number
}

/** How many columns the twelve are laid in. */
const COLUMNS = 2
/** The longest vitola, in inches: what a column must hold. */
const LONGEST = Math.max(...HUMIDOR_VITOLAS.map(vitola => vitola.length))
/** The widest, in inches. */
const WIDEST = Math.max(...HUMIDOR_VITOLAS.map(vitola => vitola.ring)) / 64

/**
 * Lay the chart out on a card `width` by `height` pixels. The margin is a
 * part of the card's short side; the shades take the foot; each column
 * holds the longest vitola with room to its right, each row the widest with
 * room above and below. The scale is the larger the two allow.
 */
export function chartLayout(width: number, height: number): ChartLayout {
  const w = Math.max(1, width), h = Math.max(1, height)
  const margin = Math.min(w, h) * 0.07
  const frame: ChartBox = { x: margin, y: margin, width: w - 2 * margin, height: h - 2 * margin }
  const pad = frame.height * 0.05
  const strip = frame.height * 0.13
  const ruleRoom = frame.height * 0.06
  const rowsTop = frame.y + pad
  const rowsHeight = frame.height - 2 * pad - strip - ruleRoom - pad
  const perColumn = Math.ceil(HUMIDOR_VITOLAS.length / COLUMNS)
  const row = rowsHeight / perColumn
  const gutter = frame.width * 0.06
  const columnWidth = (frame.width - gutter * (COLUMNS + 1)) / COLUMNS
  const perInch = Math.min(columnWidth / LONGEST, (row * 0.82) / WIDEST)
  const vitolas = HUMIDOR_VITOLAS.map((vitola, index) => {
    const column = Math.floor(index / perColumn), place = index % perColumn
    const x0 = frame.x + gutter + column * (columnWidth + gutter)
    return { vitola, at: { x0, yc: rowsTop + row * (place + 0.5), perInch } }
  })
  const ruleY = rowsTop + rowsHeight + ruleRoom * 0.5
  const rules = Array.from({ length: COLUMNS }, (_, column) => ({
    x0: frame.x + gutter + column * (columnWidth + gutter), y: ruleY, perInch, inches: Math.floor(LONGEST),
  }))
  const stripTop = frame.y + frame.height - pad - strip
  const step = (frame.width - 2 * gutter) / HUMIDOR_WRAPPERS.length
  const side = Math.min(strip, step * 0.82)
  const swatches = HUMIDOR_WRAPPERS.map((shade, index) => ({
    shade, x: frame.x + gutter + step * index + (step - side) / 2, y: stripTop + (strip - side) / 2, width: side, height: side,
  }))
  return { frame, vitolas, rules, swatches, perInch }
}

/** The leaf every outline on the chart is printed in: the site's dark brown,
 *  which is the look's colorado maduro. */
export const CHART_LEAF: HumidorWrapper = 'colorado-maduro'

/** Draw the chart on `ctx`, a card `width` by `height` pixels. */
export function paintChart(ctx: Ctx2D, width: number, height: number): ChartLayout {
  const sheet = MATERIAL_TINT.paper.sheet, rule = MATERIAL_TINT.brass.base
  const layout = chartLayout(width, height)
  const { frame } = layout
  // The card: the paper's sheet, a little deeper toward its edges.
  const card = ctx.createRadialGradient(width * 0.42, height * 0.38, Math.min(width, height) * 0.1, width / 2, height / 2, Math.max(width, height) * 0.7)
  card.addColorStop(0, sheet)
  card.addColorStop(1, deepen(sheet, 0.06))
  ctx.fillStyle = card
  ctx.fillRect(0, 0, width, height)

  // The double rule.
  const line = Math.max(1, Math.min(width, height) / 260)
  ctx.strokeStyle = rule
  ctx.lineWidth = line * 2
  ctx.strokeRect(frame.x, frame.y, frame.width, frame.height)
  ctx.lineWidth = line
  const inset = line * 4
  ctx.strokeRect(frame.x + inset, frame.y + inset, frame.width - 2 * inset, frame.height - 2 * inset)

  // The twelve, each on its row.
  const leaf = MATERIAL_TINT.leaf[CHART_LEAF]
  const Path = (globalThis as { Path2D?: typeof Path2D }).Path2D
  for (const { vitola, at } of layout.vitolas) {
    const h = (vitola.ring / 64) * at.perInch
    if (Path) {
      const outline = new Path(vitolaPath(vitola, at))
      const body = ctx.createLinearGradient(0, at.yc - h / 2, 0, at.yc + h / 2)
      body.addColorStop(0, soften(leaf, 0.16))
      body.addColorStop(0.45, leaf)
      body.addColorStop(1, deepen(leaf, 0.4))
      ctx.fillStyle = body
      ctx.fill(outline)
      ctx.strokeStyle = withAlpha(rule, 0.4)
      ctx.lineWidth = line
      ctx.stroke(outline)
    }
    const band = vitolaBand(vitola, at)
    ctx.fillStyle = withAlpha(MATERIAL_TINT.brass.bright, 0.85)
    ctx.fillRect(band.x, band.y, band.width, band.height)
  }

  // The inch rule under each column: a line, and a tick at every inch.
  ctx.strokeStyle = withAlpha(rule, 0.7)
  ctx.lineWidth = line
  for (const rule of layout.rules) {
    ctx.beginPath()
    ctx.moveTo(rule.x0, rule.y)
    ctx.lineTo(rule.x0 + rule.inches * rule.perInch, rule.y)
    for (let inch = 0; inch <= rule.inches; inch++) {
      const x = rule.x0 + inch * rule.perInch
      ctx.moveTo(x, rule.y - line * 4)
      ctx.lineTo(x, rule.y + line * 4)
    }
    ctx.stroke()
  }

  // The nine shades, lightest to darkest.
  for (const swatch of layout.swatches) {
    const shade = MATERIAL_TINT.leaf[swatch.shade]
    const lit = ctx.createLinearGradient(0, swatch.y, 0, swatch.y + swatch.height)
    lit.addColorStop(0, soften(shade, 0.18))
    lit.addColorStop(1, deepen(shade, 0.2))
    ctx.fillStyle = lit
    ctx.fillRect(swatch.x, swatch.y, swatch.width, swatch.height)
    ctx.strokeStyle = withAlpha(rule, 0.6)
    ctx.lineWidth = line
    ctx.strokeRect(swatch.x, swatch.y, swatch.width, swatch.height)
  }
  return layout
}
