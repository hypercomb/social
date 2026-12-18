// revolucionstyle.com/decor/artifacts/humidor/humidor-vitolas.ts
//
// THE TWELVE VITOLAS, DRAWN TO SCALE, AND THE NINE WRAPPER SHADES.
//
// Ported from the Revolución site's own art (scripts/intel-build-revolucion-
// site.ts, `vitolaSvg` and `WRAPPERS`, read and never run): each vitola is a
// length in inches and a ring gauge in 64ths of an inch, and one of four
// shapes. Its silhouette is drawn from those two numbers alone, so every
// vitola stands to the same scale as every other, as on the site:
//
//   parejo    straight sides, a rounded cap of the cigar's own radius
//   torpedo   drawn to a point over one and a half widths
//   belicoso  a blunter point, over nine tenths of a width
//   perfecto  a narrow foot, a gentle belly, a tapered cap
//
// `vitolaPath` writes the outline exactly as the site wrote it (the same
// curves at the same places), for a flat picture: the chart inside the
// humidor's lid (humidor-chart.ts). `vitolaProfile` turns the same outline
// into the rings a lathe turns (kit/lathe.ts), so the cigars lying in the
// humidor are the same shapes, in the round, at the same scale.
//
// The site's words beside each vitola (its name, its measure, a line about
// it) are not ported: the chart carries pictures only, and a vitola's name
// is the vitola seal's word (`journal.choice.vitola.<id>`), said where it is
// said. The wrapper shades are the look's own (`MATERIAL_TINT.leaf`): the
// site's nine colours are those nine, so no colour is written here.
//
// Pure: no DOM, no renderer, no IoC.

import type { LatheRing } from '../../kit/lathe.js'
import { MATERIAL_TINT } from '../../look/journal-look.js'
import { foldValue } from '../../../cigar/cigar-words.js'

/** How a vitola's head is finished. */
export type HumidorVitolaShape = 'parejo' | 'torpedo' | 'belicoso' | 'perfecto'

/** One vitola: its word (the vitola seal's id), its length in inches, its
 *  ring gauge in 64ths of an inch, and its shape. */
export interface HumidorVitola {
  readonly word: string
  readonly length: number
  readonly ring: number
  readonly shape: HumidorVitolaShape
}

/** The site's twelve, in the site's order (shortest first). */
export const HUMIDOR_VITOLAS: readonly HumidorVitola[] = Object.freeze([
  { word: 'petit-corona', length: 4.5, ring: 42, shape: 'parejo' },
  { word: 'robusto', length: 5, ring: 50, shape: 'parejo' },
  { word: 'perfecto', length: 5, ring: 48, shape: 'perfecto' },
  { word: 'corona', length: 5.5, ring: 42, shape: 'parejo' },
  { word: 'belicoso', length: 5.5, ring: 52, shape: 'belicoso' },
  { word: 'panatela', length: 6, ring: 38, shape: 'parejo' },
  { word: 'toro', length: 6, ring: 50, shape: 'parejo' },
  { word: 'torpedo', length: 6, ring: 52, shape: 'torpedo' },
  { word: 'gordo', length: 6, ring: 60, shape: 'parejo' },
  { word: 'lonsdale', length: 6.5, ring: 42, shape: 'parejo' },
  { word: 'churchill', length: 7, ring: 48, shape: 'parejo' },
  { word: 'lancero', length: 7.5, ring: 38, shape: 'parejo' },
].map(vitola => Object.freeze(vitola as HumidorVitola)))

/** The vitola a cigar's words name (`Robusto`, `petit corona`), or null when
 *  they name none of the twelve. */
export function vitolaOf(word: unknown): HumidorVitola | null {
  const folded = foldValue(typeof word === 'string' ? word : '')
  if (!folded) return null
  return HUMIDOR_VITOLAS.find(vitola => vitola.word === folded) ?? null
}

/** The vitola drawn where a cigar names none of the twelve: the robusto, the
 *  cigar artifact's own default. Its measure is never said for it. */
export const HUMIDOR_STAND_IN = HUMIDOR_VITOLAS.find(vitola => vitola.word === 'robusto')!

/** Its diameter, in inches: the ring gauge is in 64ths. */
export const diameterOf = (vitola: HumidorVitola): number => vitola.ring / 64

/** Where the band is worn, as a part of the length from the foot: just shy
 *  of the cap, as the site wore it. */
export const BAND_AT = 0.72
/** How wide the band is, in inches: the site's nine pixels at 52 an inch. */
export const BAND_WIDE = 9 / 52

// ── the flat outline, as the site drew it ─────────────────────────────

/** Where an outline is drawn: its foot's x, its middle's y, and how many
 *  units an inch is. The site drew at 52 to the inch. */
export interface VitolaAt {
  readonly x0: number
  readonly yc: number
  readonly perInch: number
}

/**
 * The outline of a vitola lying along x, its foot at `x0` and its cap to the
 * right, as an SVG path: the site's own, curve for curve. Absolute M, L, A, Q
 * and Z only, so a canvas's Path2D draws it as an SVG does.
 */
export function vitolaPath(vitola: HumidorVitola, at: VitolaAt): string {
  const X0 = at.x0, yc = at.yc, S = at.perInch
  const h = (vitola.ring / 64) * S
  const yt = yc - h / 2, yb = yc + h / 2
  const x1 = X0 + vitola.length * S
  const r = h / 2
  if (vitola.shape === 'parejo') return `M${X0},${yt} L${x1 - r},${yt} A${r},${r} 0 0 1 ${x1 - r},${yb} L${X0},${yb} Z`
  if (vitola.shape === 'torpedo') {
    return `M${X0},${yt} L${x1 - h * 1.5},${yt} Q${x1 - h * 0.3},${yt + h * 0.12} ${x1},${yc} Q${x1 - h * 0.3},${yb - h * 0.12} ${x1 - h * 1.5},${yb} L${X0},${yb} Z`
  }
  if (vitola.shape === 'belicoso') {
    return `M${X0},${yt} L${x1 - h * 0.9},${yt} Q${x1},${yt + h * 0.22} ${x1},${yc} Q${x1},${yb - h * 0.22} ${x1 - h * 0.9},${yb} L${X0},${yb} Z`
  }
  // perfecto: narrow foot, gentle belly, tapered cap
  return `M${X0},${yc - h * 0.22} Q${X0 + h * 1.2},${yt} ${X0 + (x1 - X0) / 2},${yt} Q${x1 - h * 0.5},${yt} ${x1},${yc} Q${x1 - h * 0.5},${yb} ${X0 + (x1 - X0) / 2},${yb} Q${X0 + h * 1.2},${yb} ${X0},${yc + h * 0.22} Z`
}

/** The band on a flat outline: its left edge, its top and its size, as the
 *  site laid it (a little inside the outline, top and bottom). */
export function vitolaBand(vitola: HumidorVitola, at: VitolaAt): { x: number; y: number; width: number; height: number } {
  const h = (vitola.ring / 64) * at.perInch
  const x1 = at.x0 + vitola.length * at.perInch
  return { x: at.x0 + (x1 - at.x0) * BAND_AT, y: at.yc - h / 2 + 1.5 * (at.perInch / 52), width: BAND_WIDE * at.perInch, height: h - 3 * (at.perInch / 52) }
}

// ── the same outline, in the round ────────────────────────────────────

/** A point on a quadratic curve. */
const quad = (a: number, b: number, c: number, t: number): number => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c

/**
 * The rings a lathe turns into this vitola, in inches: along x from the foot
 * (0) to the cap (its length), each with its radius, read off the site's
 * outline (`vitolaPath`): the same straight run, the same curves, at the same
 * places. The foot is closed flat and the cap comes to the axis. `steps` is
 * how many rings each curve is cut into.
 */
export function vitolaProfile(vitola: HumidorVitola, steps = 8): LatheRing[] {
  const n = Math.max(2, Math.floor(steps))
  const L = vitola.length
  const h = vitola.ring / 64
  const R = h / 2
  const rings: LatheRing[] = []
  const curve = (x0: number, r0: number, cx: number, cr: number, x2: number, r2: number, from = 1): void => {
    for (let k = from; k <= n; k++) {
      const t = k / n
      rings.push({ x: quad(x0, cx, x2, t), r: Math.max(0, quad(r0, cr, r2, t)) })
    }
  }
  if (vitola.shape === 'perfecto') {
    rings.push({ x: 0, r: 0 }, { x: 0, r: h * 0.22 })
    curve(0, h * 0.22, h * 1.2, R, L / 2, R)
    curve(L / 2, R, L - h * 0.5, R, L, 0)
    return rings
  }
  rings.push({ x: 0, r: 0 }, { x: 0, r: R })
  if (vitola.shape === 'parejo') {
    rings.push({ x: L - R, r: R })
    for (let k = 1; k <= n; k++) {
      const a = (k / n) * (Math.PI / 2)
      rings.push({ x: L - R + R * Math.sin(a), r: k === n ? 0 : R * Math.cos(a) })
    }
    return rings
  }
  if (vitola.shape === 'torpedo') {
    rings.push({ x: L - h * 1.5, r: R })
    curve(L - h * 1.5, R, L - h * 0.3, R - h * 0.12, L, 0)
    return rings
  }
  // belicoso
  rings.push({ x: L - h * 0.9, r: R })
  curve(L - h * 0.9, R, L, R - h * 0.22, L, 0)
  return rings
}

/** How far from the axis a vitola's outline is at `x` inches from its foot. */
export function radiusAlong(profile: readonly LatheRing[], x: number): number {
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1]!, b = profile[i]!
    if (x >= a.x && x <= b.x && b.x > a.x) return a.r + ((x - a.x) / (b.x - a.x)) * (b.r - a.r)
  }
  return 0
}

// ── the wrapper shades ────────────────────────────────────────────────

/** The nine wrapper shades, lightest to darkest: the look's leaf tints. */
export type HumidorWrapper = keyof typeof MATERIAL_TINT.leaf
export const HUMIDOR_WRAPPERS = Object.freeze(Object.keys(MATERIAL_TINT.leaf) as HumidorWrapper[])

/** The shade a cigar's wrapper words name: the shade itself (`Maduro`), or a
 *  shade with more said after it (`Connecticut shade`, `Maduro San Andrés`).
 *  Null when they name none of the nine. */
export function wrapperOf(word: unknown): HumidorWrapper | null {
  const folded = foldValue(typeof word === 'string' ? word : '')
  if (!folded) return null
  const exact = HUMIDOR_WRAPPERS.find(shade => shade === folded)
  if (exact) return exact
  // The longest shade first, so `colorado-maduro-…` is not read as colorado.
  const byLength = [...HUMIDOR_WRAPPERS].sort((a, b) => b.length - a.length)
  return byLength.find(shade => folded.startsWith(`${shade}-`)) ?? null
}

/** The shade a cigar is drawn in when its words name none: the leaf's own. */
export const HUMIDOR_STAND_IN_WRAPPER: HumidorWrapper = 'habano'
