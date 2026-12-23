// revolucionstyle.com/decor/kit/parts/wax/wax.ts
//
// THE WAX MARK, DESCRIBED ONCE (W3-R05; documentation/journal-traits-and-
// units.md, 3.3). A drop of the house's red wax, pressed with a die: a beaded
// ring and an emblem standing up out of it, lit from the upper left, where
// the window is. Before this file it was drawn five times (2.5): the seals'
// faces, the stamp's pressed mark and its brass die, the flat page's check,
// the door's posted dot and the drawer's chosen tick. Now there is one
// description and three forms cut from it:
//
//   wax-paint.ts  the painted form: a picture on a canvas, for a face in the
//                 room (a seal, the stamp's wax and its die) and for a mark
//                 painted on a card (the stamp's back, a chosen card)
//   wax-shape.ts  the puddle the room stands it in: the wax spread on what
//                 it was let fall on, its rim raised where the die met it
//   wax-page.ts   the page form: a drawing for a page (the flat sheet, the
//                 door, the drawer)
//   wax-decor.ts  the trait: a wax mark lying on its own tile, by its word
//
// WHAT A WAX MARK IS (its props, the same in every form):
//
//   emblem    what the die carries: the house's `hexagon`, the participant's
//             `initials`, a `tick` (chosen), or `none` (the bare wax)
//   initials  the letters an `initials` die carries, at most three; with
//             none, the die carries the hexagon
//   beads     whether the die's beaded ring is pressed round the emblem
//   pressed   `fresh` (still soft, glossy at its crown) or `set` (cooled,
//             its clouds showing)
//
// A die may also carry a DEVICE: a small picture handed in as drawing data
// (`WaxDevice`), as each of the eight seals declares its own in its data
// file. A device wins over the emblem. It is never a prop: props are typed
// fields only, and a device is drawing.
//
// No colour is written here; no word either.

import { hexagonCorners } from '../hexagon.js'
import type { DecorPropsOf, DecorPropsSchema } from '../../decor.js'

/** What a die carries. */
export const WAX_EMBLEMS = Object.freeze(['hexagon', 'initials', 'tick', 'none'] as const)
export type WaxEmblem = typeof WAX_EMBLEMS[number]

/** How long ago it was pressed. */
export const WAX_PRESSED = Object.freeze(['fresh', 'set'] as const)
export type WaxPressed = typeof WAX_PRESSED[number]

/** What a wax mark is, in every form, and on its own tile. Typed fields only. */
export const WAX_SCHEMA = {
  emblem: { kind: 'choice', default: 'hexagon', options: WAX_EMBLEMS },
  initials: { kind: 'text', default: '', max: 3, oneLine: true, cut: true },
  beads: { kind: 'flag', default: true },
  pressed: { kind: 'choice', default: 'set', options: WAX_PRESSED },
} as const satisfies DecorPropsSchema

export type WaxProps = DecorPropsOf<typeof WAX_SCHEMA>

/** One part of a device, drawn on a square 100 across with the die's middle
 *  at (50, 50), everything within `WAX_DEVICE_REACH` of the middle. A `path`
 *  is absolute M, L, C, Q and Z steps: filled (a subpath inside another is a
 *  hole) or, with `line`, drawn as a line that wide with round ends. A `dot`
 *  is a filled circle: its middle and its radius. The same data draws on a
 *  canvas and in a page's drawing. */
export type WaxDevicePart =
  | { readonly path: string; readonly line?: number }
  | { readonly dot: readonly [number, number, number] }

/** A small picture a die carries in place of its emblem. */
export type WaxDevice = readonly WaxDevicePart[]

/** How far from the die's middle a device may reach, on its square of 100:
 *  short of the beads, so the two never run together. */
export const WAX_DEVICE_REACH = 34

/** A wax mark as a painter or a page is handed it: any of its props (the rest
 *  stand at their defaults) and, where a die carries one, its device. */
export interface WaxMark extends Partial<WaxProps> {
  readonly device?: WaxDevice
}

/** The whole description, every field said. */
export const waxOf = (given: WaxMark = {}): WaxProps & { readonly device?: WaxDevice } => ({
  emblem: given.emblem ?? 'hexagon',
  initials: given.initials ?? '',
  beads: given.beads ?? true,
  pressed: given.pressed ?? 'set',
  ...(given.device && given.device.length ? { device: given.device } : {}),
})

/** The letters a die carries: at most three, as they are written. */
export const waxLetters = (initials: string): string => [...initials.trim().replace(/\s+/g, '')].slice(0, 3).join('')

/** What the die actually presses: its device where it has one; the initials
 *  where it is asked for them and has some, else the hexagon; else the
 *  emblem asked for. */
export type WaxPressedEmblem = 'device' | 'hexagon' | 'initials' | 'tick' | 'none'
export function waxEmblemOf(mark: WaxMark): WaxPressedEmblem {
  const whole = waxOf(mark)
  if (whole.device) return 'device'
  if (whole.emblem === 'initials') return waxLetters(whole.initials) ? 'initials' : 'hexagon'
  return whole.emblem
}

/** A number from 0 to 996, the same each time, from a word: how a mark's
 *  wax clouded and how its puddle ran, so no two run the same. */
export function waxSeed(word: string): number {
  let seed = 0
  for (const sign of word) seed = (seed * 31 + sign.charCodeAt(0)) % 997
  return seed
}

// ── the die, on its square of 100 ─────────────────────────────────────

/** Where the die's marks fall, on its square of 100, middle at (50, 50):
 *  the rim's ring, the beads inside it, and how large each is. */
export const WAX_DIE = Object.freeze({
  /** The rim's ring, from the middle. */
  rim: 43,
  /** How wide the rim's ring is drawn. */
  rimLine: 3,
  /** The beads' circle, from the middle. */
  beads: 37,
  /** How many beads. */
  count: 30,
  /** Each bead's radius. */
  bead: 1.7,
})

/** The house's hexagon on the die: a ring of six sides and a solid one in it. */
export const WAX_HEXAGON = Object.freeze({ outer: 24, line: 5, inner: 11 })

/** The chosen tick: a line through three points on the die's square, that wide. */
export const WAX_TICK_POINTS = Object.freeze({
  at: Object.freeze([[30, 52], [44, 66], [71, 35]] as const),
  line: 11,
})

/** The chosen tick, as drawing data, for a page's drawing. */
export const WAX_TICK: WaxDevice = Object.freeze([
  Object.freeze({ path: WAX_TICK_POINTS.at.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' '), line: WAX_TICK_POINTS.line }),
])

/** The hexagon as drawing data, for a page's drawing. */
const hexagonStep = (r: number): string =>
  hexagonCorners(50, 50, r).map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)} ${round(y)}`).join(' ') + ' Z'
const round = (n: number): number => Math.round(n * 100) / 100

/** The hexagon's ring and its middle, as paths (the ring is the outer
 *  outline with the inner one as its hole; the middle is filled). */
export const WAX_HEXAGON_PATHS = Object.freeze({
  ring: `${hexagonStep(WAX_HEXAGON.outer + WAX_HEXAGON.line / 2)} ${hexagonStep(WAX_HEXAGON.outer - WAX_HEXAGON.line / 2)}`,
  middle: hexagonStep(WAX_HEXAGON.inner),
})

/** How large the initials are set on the die's square, by how many there are. */
export const waxLetterSize = (letters: string): number => {
  const count = [...letters].length
  return count >= 3 ? 26 : count === 2 ? 34 : 44
}

// ── the puddle ────────────────────────────────────────────────────────

/** The die's face as a part of the puddle's radius: the wax spreads past the
 *  die that pressed it by about a third. */
export const WAX_FACE = 0.74
