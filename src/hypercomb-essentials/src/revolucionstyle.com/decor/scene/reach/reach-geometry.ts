// revolucionstyle.com/decor/scene/reach/reach-geometry.ts
//
// WHERE THINGS ARE ON THE SURFACE, for the routes laid over the stage. Pure:
// every box is in CSS pixels from the surface's top left.
//
// An artifact is drawn on a SPOT (its middle and its width) in the shape of
// its extent, so its box is the spot that wide and as tall as its extent says
// (the same box the harness and the writing box use). A page is the part of
// that box its `page` names. A handle is laid over the box, never smaller
// than a finger (`TOUCH_MIN_REM`); where the box is smaller than that, the
// handle is a PAD that takes the touch itself and hands it to the artifact's
// middle, so a small thing is as easy to press as a large one.

/** A box on the surface, in CSS pixels. */
export interface ReachBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** Where an artifact is drawn: its middle and its width. */
export interface ReachSpot {
  readonly x: number
  readonly y: number
  readonly width: number
}

/** The room an artifact takes, in its own units. */
export interface ReachShape {
  readonly x: number
  readonly y: number
}

/** Where on itself an artifact is written, as parts of its box. */
export interface ReachPage {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

/** The box an artifact is drawn in. Null where it has no size to draw. */
export function artifactBox(spot: ReachSpot | null | undefined, shape: ReachShape | null | undefined): ReachBox | null {
  if (!spot || !shape || !(shape.x > 0) || !(shape.y > 0) || !(spot.width > 0)) return null
  const width = spot.width, height = spot.width * (shape.y / shape.x)
  return { x: spot.x - width / 2, y: spot.y - height / 2, width, height }
}

/** The part of an artifact's box that is written on. */
export function pageBox(box: ReachBox, page: ReachPage): ReachBox {
  return {
    x: box.x + page.left * box.width,
    y: box.y + page.top * box.height,
    width: (page.right - page.left) * box.width,
    height: (page.bottom - page.top) * box.height,
  }
}

/** A box grown about its middle to at least `least` each way. */
export function atLeast(box: ReachBox, least: number): ReachBox {
  const width = Math.max(box.width, least), height = Math.max(box.height, least)
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height }
}

/** Whether a box is smaller than a finger either way: its handle must be a
 *  pad that takes the touch itself. */
export const needsPad = (box: ReachBox, least: number): boolean => box.width < least || box.height < least

/** A box's middle. */
export const middle = (box: ReachBox): { x: number; y: number } => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })

/** Whether a point falls in a box, the box shrunk by `inset` on every side. */
export function inside(box: ReachBox, x: number, y: number, inset = 0): boolean {
  return x >= box.x + inset && x <= box.x + box.width - inset && y >= box.y + inset && y <= box.y + box.height - inset
}

/** A box kept on a surface of this size, moved in rather than cut. */
export function keptOnSurface(box: ReachBox, width: number, height: number): ReachBox {
  const x = Math.max(0, Math.min(Math.max(0, width - box.width), box.x))
  const y = Math.max(0, Math.min(Math.max(0, height - box.height), box.y))
  return { x, y, width: box.width, height: box.height }
}

/** A box grown by `by` on every side, kept within `within`: where a place's
 *  edge and ring are drawn, in the margin round its writing, so they never
 *  cross a written word. */
export function grown(box: ReachBox, by: number, within: ReachBox): ReachBox {
  const left = Math.max(within.x, Math.min(box.x, box.x - by))
  const top = Math.max(within.y, Math.min(box.y, box.y - by))
  const right = Math.min(within.x + within.width, Math.max(box.x + box.width, box.x + box.width + by))
  const bottom = Math.min(within.y + within.height, Math.max(box.y + box.height, box.y + box.height + by))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** The outline a ring follows round a thing, read from the shape of its box:
 *  a token (a seal, anything carried) as tall as it is wide is round, a thing
 *  far longer than it is tall is a pill (a cigar, a pen), anything else a
 *  card. The stage cannot yet say a thing's outline (CT1). */
export type ReachOutline = 'round' | 'pill' | 'card'

export function outlineOf(box: Pick<ReachBox, 'width' | 'height'>, token: boolean): ReachOutline {
  const long = Math.max(box.width, box.height), short = Math.min(box.width, box.height)
  if (!(short > 0)) return 'card'
  if (long / short <= 1.08) return token ? 'round' : 'card'
  return long / short >= 2.5 ? 'pill' : 'card'
}

/** Two boxes the same to a quarter of a pixel. */
export const sameBox = (a: ReachBox | null, b: ReachBox | null): boolean =>
  a === b || (!!a && !!b && Math.abs(a.x - b.x) < 0.25 && Math.abs(a.y - b.y) < 0.25
    && Math.abs(a.width - b.width) < 0.25 && Math.abs(a.height - b.height) < 0.25)
