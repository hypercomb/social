// revolucionstyle.com/decor/artifacts/stamp/stamp-layout.ts
//
// WHERE EVERYTHING ON THE REACH CARD LIES, in centimetres. Pure numbers: the
// maker (stamp-decor.ts) cuts its tokens and lays them on the card from
// here, and the painter (stamp-paint.ts) leaves the same places for them, so
// what is painted and what is handled never drift apart.
//
// THE CARD is printed stationery, taller than wide, its corners a little
// rounded. Its face carries the question at its head, the sentence for the
// reach in focus in the room the tokens leave, and at its foot what a press
// does now. THE THREE REACHES ARE TOKENS lying on it, each cut its own shape
// from its own stock, a little askew and overlapping where they meet, never
// a column of boxes:
//
//   only me      a luggage tag, clipped at its eyelet end, in the kraft of
//                the paper's edge, a brass eyelet, the keyhole printed by it;
//   a circle     a ticket with round ends, in the fibre's deeper stock, with
//                the ring of six printed in its round end;
//   published    a hexagon medallion, gilt-edged, with the house's hexagon.
//
// The wax of a post lands on its token where the token's mark is printed
// (`seal`): only me never wears one, since nothing is posted there.

import type { StampReach } from './stamp-press.js'

/** The card, in centimetres: its face is `wide` by `tall`. */
export const CARD = Object.freeze({ wide: 6.0, tall: 8.8, thick: 0.05, corner: 0.16 })

/** How large a rem is set on the card, in centimetres: what the type scale
 *  is measured in, so a caption on a card drawn 300 CSS px wide (a phone)
 *  is still drawn at 12 CSS px or more. */
export const REM_CM = 0.3

/** How a token is cut. */
export type TokenShape = 'tag' | 'ticket' | 'medallion'

/** A box on a picture, in its own centimetres, from its middle: `x`, `y` its
 *  middle, `wide` and `tall` across. */
export interface StampBox { readonly x: number; readonly y: number; readonly wide: number; readonly tall: number }

/** One token: how it is cut, where it lies on the card (its middle, from the
 *  card's middle, y up), how far it is turned, where its mark is printed and
 *  its wax lands, and the room its name is set in. All in its own
 *  centimetres, from its middle, y up. */
export interface TokenPlan {
  readonly reach: StampReach
  readonly shape: TokenShape
  readonly wide: number
  readonly tall: number
  readonly x: number
  readonly y: number
  readonly yaw: number
  /** Its stock: which of the paper's tints it is cut from. */
  readonly stock: 'sheet' | 'fibre' | 'edge'
  readonly mark: { readonly x: number; readonly y: number; readonly size: number }
  readonly name: StampBox
  /** Where its tick is printed when it is chosen: clear of its name, so a
   *  name of two lines never runs under it. */
  readonly tick: { readonly x: number; readonly y: number }
  /** How many tokens it lies over (0: on the card). */
  readonly over: number
}

/** The token's thickness: card stock, thick enough to show an edge. */
export const TOKEN_THICK = 0.09

export const TOKENS: Readonly<Record<StampReach, TokenPlan>> = Object.freeze({
  me: Object.freeze({
    reach: 'me' as const, shape: 'tag' as const, wide: 4.2, tall: 1.35, x: -0.55, y: 1.75, yaw: 0.05, stock: 'edge' as const,
    mark: { x: -1.22, y: 0, size: 0.74 },
    name: { x: 0.3, y: 0, wide: 2.26, tall: 1.15 },
    tick: { x: 1.75, y: 0 },
    over: 0,
  }),
  circle: Object.freeze({
    reach: 'circle' as const, shape: 'ticket' as const, wide: 4.2, tall: 1.35, x: -0.25, y: 0.3, yaw: -0.06, stock: 'fibre' as const,
    mark: { x: -1.43, y: 0, size: 0.8 },
    name: { x: 0.3, y: 0, wide: 2.3, tall: 1.15 },
    tick: { x: 1.75, y: 0 },
    over: 1,
  }),
  published: Object.freeze({
    reach: 'published' as const, shape: 'medallion' as const, wide: 2.8, tall: 2.8 * Math.sqrt(3) / 2, x: 1.4, y: -1.45, yaw: 0.08, stock: 'sheet' as const,
    mark: { x: 0, y: 0.42, size: 0.9 },
    name: { x: 0, y: -0.5, wide: 1.9, tall: 0.95 },
    tick: { x: 0.62, y: 0.84 },
    over: 2,
  }),
})

/** The eyelet of the tag, from its middle. */
export const EYELET = Object.freeze({ x: -1.86, y: 0, r: 0.15 })

/** The face's printed parts, in the card's centimetres from its top left
 *  corner: the head (the question, and how many others wrote), the room the
 *  tokens leave for the sentence of the reach in focus, and the foot. */
export const FACE_ZONES = Object.freeze({
  pad: 0.3,
  head: { top: 0.25, tall: 1.5 },
  sentence: { left: 0.3, top: 5.1, wide: 2.55, tall: 2.0 },
  foot: { top: 7.18, tall: 1.55 },
})

/** A token's outline, counter-clockwise from its lower left, in its own
 *  centimetres: convex, so a fan from its middle covers it. */
export function tokenOutline(plan: Pick<TokenPlan, 'shape' | 'wide' | 'tall'>, rounding = 6): [number, number][] {
  const a = plan.wide / 2, b = plan.tall / 2
  if (plan.shape === 'medallion') {
    // Flat top and bottom; its points left and right.
    return Array.from({ length: 6 }, (_, i) => {
      const angle = Math.PI + (i * Math.PI) / 3
      return [a * Math.cos(angle), a * Math.sin(angle)] as [number, number]
    })
  }
  if (plan.shape === 'ticket') {
    // Round at both ends.
    const steps = Math.max(3, rounding)
    const points: [number, number][] = []
    for (let i = 0; i <= steps; i++) {
      const angle = -Math.PI / 2 + (i / steps) * Math.PI
      points.push([a - b + b * Math.cos(angle), b * Math.sin(angle)])
    }
    for (let i = 0; i <= steps; i++) {
      const angle = Math.PI / 2 + (i / steps) * Math.PI
      points.push([-a + b + b * Math.cos(angle), b * Math.sin(angle)])
    }
    return points
  }
  // A luggage tag: square at one end, clipped at its eyelet end.
  const clip = Math.min(b * 0.62, 0.42)
  return [[-a + clip, -b], [a, -b], [a, b], [-a + clip, b], [-a, b - clip], [-a, -b + clip]]
}

/** The card's outline, counter-clockwise, its corners a little rounded. */
export function cardOutline(steps = 4): [number, number][] {
  const a = CARD.wide / 2, b = CARD.tall / 2, r = CARD.corner
  const points: [number, number][] = []
  const corner = (cx: number, cy: number, from: number): void => {
    for (let i = 0; i <= steps; i++) {
      const angle = from + (i / steps) * (Math.PI / 2)
      points.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)])
    }
  }
  corner(a - r, -b + r, -Math.PI / 2)
  corner(a - r, b - r, 0)
  corner(-a + r, b - r, Math.PI / 2)
  corner(-a + r, -b + r, Math.PI)
  return points
}

/** Where on the card a point of a token lies, from the card's middle. */
export function onCard(plan: Pick<TokenPlan, 'x' | 'y' | 'yaw'>, x: number, y: number): { readonly x: number; readonly y: number } {
  const c = Math.cos(plan.yaw), s = Math.sin(plan.yaw)
  return { x: plan.x + x * c - y * s, y: plan.y + x * s + y * c }
}
