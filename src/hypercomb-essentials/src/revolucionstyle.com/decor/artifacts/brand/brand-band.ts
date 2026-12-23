// revolucionstyle.com/decor/artifacts/brand/brand-band.ts
//
// THE PAD THE BANDS LIE ON, AND WHERE EACH BAND LIES: the band book's own.
//
// THE BAND ITSELF IS THE KIT'S (kit/parts/band/band.ts, the maker's band,
// W3-R07): a paper strip with a crest, printed in a pen ink or left cream by
// the maker's name, its gilt foil and its cartouche with the name in serif
// capitals, never cut. It was cut from this file without a pixel changed;
// the band book now lays that band, the same one a humidor's cigar wears and
// a page draws, and keeps only what is its own: the leather pad, and how the
// bands lie on it.
//
// WHERE THE BANDS LIE (`bandPlaces`). At rest and further open, no band's
// cartouche is hidden by any band in front of it: the bands lie in two
// columns, a row behind a row, each row far enough up the pad that the crest
// in front of a band ends below that band's name, and the right-hand band far
// enough over that the left-hand band's strip ends before its name begins.
// Carried, they close into one squared stack, every name behind the top
// band's crest. Every name is either wholly seen or wholly covered: never a
// fragment of letters.
//
// EVERY COLOUR IS THE LOOK'S: the pad is the leather's own tint (its light
// is numbers that scale it, never a colour of its own); the light on it the
// look's key from the upper left.

import type { LatheArrays } from '../../kit/lathe.js'
import { MAKER_BAND_SHAPE } from '../../kit/parts/band/band.js'
import { KEY_FROM } from '../../look/journal-look.js'

// ── the pad ───────────────────────────────────────────────────────────

/** The leather pad the bands lie on, in inches: long, tall, thick; how round
 *  its corners are, and how far in from its edge its turned roll begins. */
export const PAD = Object.freeze({ long: 8.4, tall: 5.4, thick: 0.22, corner: 0.42, roll: 0.1 })

/** How the light lies across the pad's face and its roll: the share of the
 *  leather's own colour, nearest the window to farthest, and on the roll. */
const PAD_LIGHT = Object.freeze({ near: 1, far: 0.84, roll: 0.78, side: 0.68 })

/** The pad's arrays: its face, its rolled edge and its side, with the
 *  light's fall across it in its vertex colours (`colors`, numbers from 0 to
 *  1 that scale the leather's own colour: never a colour of their own). */
export interface PadArrays extends LatheArrays {
  readonly colors: Float32Array
}

/**
 * The pad, as one closed-topped shape: a rounded rectangle `long` by `tall`
 * whose face is flat to within `roll` of its edge, where the leather turns
 * down in a quarter round to its side, which runs down `thick`. Its face is
 * at z = 0. The light falls across the face from the key (upper left), a
 * little less on the roll, least on the side. Pure.
 */
export function padArrays(long = PAD.long, tall = PAD.tall, thick = PAD.thick, corner = PAD.corner, roll = PAD.roll, arcs = 6): PadArrays {
  const a = long / 2, b = tall / 2
  const r = Math.max(roll + 0.01, Math.min(corner, a, b))
  const steps = Math.max(1, Math.floor(arcs))
  // The outline, counter-clockwise from the right edge, each point with the
  // way out of the pad there.
  const path: { x: number; y: number; ox: number; oy: number }[] = []
  const corners = [[a - r, b - r, 0], [-a + r, b - r, Math.PI / 2], [-a + r, -b + r, Math.PI], [a - r, -b + r, Math.PI * 1.5]] as const
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= steps; i++) {
      const angle = start + (i / steps) * (Math.PI / 2)
      const ox = Math.cos(angle), oy = Math.sin(angle)
      path.push({ x: cx + ox * r, y: cy + oy * r, ox, oy })
    }
  }
  // The key's direction across the face, for the light's fall.
  const kx = KEY_FROM.x, ky = KEY_FROM.y
  const reach = Math.hypot(a * kx, b * ky) || 1
  const faceLight = (x: number, y: number): number => {
    const toward = Math.max(-1, Math.min(1, (x * kx + y * ky) / reach))
    return PAD_LIGHT.far + (PAD_LIGHT.near - PAD_LIGHT.far) * (toward + 1) / 2
  }
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = []
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, light: number): number => {
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
    uvs.push(x / long + 0.5, 0.5 - y / tall)
    colors.push(light, light, light, 1)
    return positions.length / 3 - 1
  }
  // The face: a fan from its middle to the outline drawn in by the roll.
  const middle = vertex(0, 0, 0, 0, 0, 1, faceLight(0, 0))
  const face = path.map(p => {
    const x = p.x - p.ox * roll, y = p.y - p.oy * roll
    return vertex(x, y, 0, 0, 0, 1, faceLight(x, y))
  })
  for (let i = 0; i < face.length; i++) indices.push(middle, face[i]!, face[(i + 1) % face.length]!)
  // The roll: a quarter round from the face's edge down and out to the side.
  const ROLL_RINGS = 3
  let inner = face
  for (let ring = 1; ring <= ROLL_RINGS; ring++) {
    const t = (ring / ROLL_RINGS) * (Math.PI / 2)
    const out = Math.sin(t), down = 1 - Math.cos(t)
    const light = (faceAt: number): number => faceAt + (PAD_LIGHT.roll * faceAt - faceAt) * (ring / ROLL_RINGS)
    const outer = path.map(p => {
      const x = p.x - p.ox * roll * (1 - out), y = p.y - p.oy * roll * (1 - out)
      return vertex(x, y, -roll * down, p.ox * Math.sin(t), p.oy * Math.sin(t), Math.cos(t), light(faceLight(x, y)))
    })
    for (let i = 0; i < path.length; i++) {
      const j = (i + 1) % path.length
      indices.push(inner[i]!, outer[i]!, outer[j]!, inner[i]!, outer[j]!, inner[j]!)
    }
    inner = outer
  }
  // The side, straight down to the pad's foot.
  const top = path.map(p => vertex(p.x, p.y, -roll, p.ox, p.oy, 0, PAD_LIGHT.side))
  const foot = path.map(p => vertex(p.x, p.y, -thick, p.ox, p.oy, 0, PAD_LIGHT.side))
  for (let i = 0; i < path.length; i++) {
    const j = (i + 1) % path.length
    indices.push(top[i]!, foot[i]!, foot[j]!, top[i]!, foot[j]!, top[j]!)
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
  }
}

// ── where the bands lie ───────────────────────────────────────────────

/** One band's place on the pad: its middle, how far it is turned in the
 *  pad's plane (radians), how far it stands off the pad, how far its top
 *  edge tips toward the viewer. */
export interface BandPlace {
  readonly x: number
  readonly y: number
  readonly turn: number
  readonly lift: number
  readonly tip: number
}

/** How far the bands are fanned: 0 is shut together (carried), 1 spread
 *  open (pressed, or shown alone). At rest and further, every name shows. */
export const FAN = Object.freeze({ shut: 0, rest: 0.32, hover: 0.55, open: 1 })

/** The room kept between the bands and the pad's edges, in inches. */
export const PAD_MARGIN = 0.3

/** The room kept between a name and the band in front of it, in inches. */
const CLEAR = 0.06
/** How far each band behind the top one lies up the pad, shut together. */
const SHUT_STEP = 0.03
/** How far the bands are turned, in degrees: shut together, at rest, and
 *  fanned open, one way and the other by turns. The top band lies at its
 *  own small turn; the chosen one is turned out a little more. */
const TURN = Object.freeze({ shut: 1.2, rest: 1, open: 3, front: -0.6, chosen: -1.6 })
/** How far a chosen band stands proud of the stack, in inches. */
const PROUD = 0.03

/** Half the height a band takes on the pad, turned by `turn` radians: its
 *  crest, or its strip's corners, whichever reaches further. */
const halfTall = (turn: number): number => Math.max(
  Math.hypot(MAKER_BAND_SHAPE.crestX * Math.sin(turn), MAKER_BAND_SHAPE.crestY * Math.cos(turn)),
  MAKER_BAND_SHAPE.stripLong * Math.abs(Math.sin(turn)) + MAKER_BAND_SHAPE.stripTall * Math.cos(turn),
)

/** The rows a fan of `count` bands lies in, the columns, and which of them
 *  a band is in. Two to a row, left then right; an odd last band alone in
 *  its row, in the middle. */
function gridOf(count: number, k: number): { rows: number; row: number; column: -1 | 0 | 1 } {
  if (count <= 1) return { rows: 1, row: 0, column: 0 }
  const rows = Math.ceil(count / 2)
  const row = Math.floor(k / 2)
  const alone = count % 2 === 1 && k === count - 1
  return { rows, row, column: alone ? 0 : k % 2 === 0 ? -1 : 1 }
}

/** Where the bands lie in their grid at a spread from 0 (at rest) to 1
 *  (open): how far apart the columns stand and the rows, and how far turned. */
function spreadAt(rows: number, s: number): { column: number; row: number; turn: number } {
  // A right-hand name clears the left-hand band's strip; the pad keeps them.
  const columnRest = (MAKER_BAND_SHAPE.stripLong + MAKER_BAND_SHAPE.nameX + CLEAR) / 2
  const columnMost = PAD.long / 2 - PAD_MARGIN - MAKER_BAND_SHAPE.stripLong - 0.05
  const columnOpen = Math.max(columnRest, Math.min(columnMost, columnRest * 1.1))
  // A name a row back clears the crest in front of it.
  const rowRest = MAKER_BAND_SHAPE.crestY + MAKER_BAND_SHAPE.nameY + CLEAR
  const half = halfTall(TURN.open * (Math.PI / 180))
  const rowMost = rows > 1 ? (PAD.tall - 2 * PAD_MARGIN - 2 * (half + CLEAR)) / (rows - 1) : rowRest
  const rowOpen = Math.max(rowRest, Math.min(rowMost, rowRest * 1.15))
  return {
    column: columnRest + (columnOpen - columnRest) * s,
    row: rowRest + (rowOpen - rowRest) * s,
    turn: (TURN.rest + (TURN.open - TURN.rest) * s) * (Math.PI / 180),
  }
}

/**
 * Where `count` bands lie on the pad at a fan of `fan` (0 to 1), front
 * first. From `FAN.rest` up they lie in two columns, a row behind a row, the
 * front band lowest on the left; further open, wider apart and turned a
 * little more each way. Below `FAN.rest` they close toward one squared
 * stack, shut at 0. However many there are, all of them stay on the pad.
 * `lifted` lifts a band off the pad and tips it toward the viewer, as a hand
 * about to take it would: the front band, or the one at `liftedAt`. `chosen`: the front band is the one the
 * page says, and stands a little proud of the stack, turned out. Pure.
 */
export function bandPlaces(count: number, fan: number, lifted = 0, chosen = false, liftedAt = 0): BandPlace[] {
  const n = Math.max(1, Math.floor(count))
  const f = Math.max(0, Math.min(1, fan))
  const toRest = f >= FAN.rest ? 1 : f / FAN.rest
  const close = toRest * toRest * (3 - 2 * toRest)
  const spread = f > FAN.rest ? (f - FAN.rest) / (1 - FAN.rest) : 0
  const { rows } = gridOf(n, 0)
  const at = spreadAt(rows, spread)
  const shutTurn = TURN.shut * (Math.PI / 180)
  const raised = Math.max(0, Math.min(n - 1, Math.floor(Number.isFinite(liftedAt) ? liftedAt : 0)))
  const out: BandPlace[] = []
  for (let k = 0; k < n; k++) {
    const { row, column } = gridOf(n, k)
    const side = k % 2 ? 1 : -1
    // Open: in its grid, the whole centred on the pad.
    const gx = column * at.column
    const gy = (row - (rows - 1) / 2) * at.row
    const gTurn = k === 0 ? TURN.front * (Math.PI / 180) : side * at.turn
    // Shut: squared on the top band, each a hair further up.
    const sx = 0
    const sy = (k - (n - 1) / 2) * SHUT_STEP
    const sTurn = k === 0 ? TURN.front * (Math.PI / 180) : side * shutTurn
    const proud = k === 0 && chosen
    out.push({
      x: sx + (gx - sx) * close,
      y: sy + (gy - sy) * close,
      turn: sTurn + (gTurn - sTurn) * close + (proud ? TURN.chosen * (Math.PI / 180) : 0),
      lift: (k === raised ? 0.42 * lifted : 0) + (proud ? PROUD : 0),
      tip: k === raised ? 0.24 * lifted : 0,
    })
  }
  return out
}

/** Whether a point of the pad (inches, about its middle) lies on the band
 *  at `place`: in its strip or its crest. Exported for the spec. */
export function bandHas(place: BandPlace, x: number, y: number): boolean {
  const c = Math.cos(-place.turn), s = Math.sin(-place.turn)
  const dx = x - place.x, dy = y - place.y
  const u = dx * c - dy * s, v = dx * s + dy * c
  if (Math.abs(u) <= MAKER_BAND_SHAPE.stripLong && Math.abs(v) <= MAKER_BAND_SHAPE.stripTall) return true
  return (u / MAKER_BAND_SHAPE.crestX) ** 2 + (v / MAKER_BAND_SHAPE.crestY) ** 2 <= 1
}

/** Points over the whole of a band's cartouche, on the pad (inches): its
 *  rim and rings inside it. Exported for the spec. */
export function namePoints(place: BandPlace, rings = 4, around = 32): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [{ x: place.x, y: place.y }]
  const c = Math.cos(place.turn), s = Math.sin(place.turn)
  for (let ring = 1; ring <= rings; ring++) {
    const part = ring / rings
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * Math.PI * 2
      const u = Math.cos(angle) * MAKER_BAND_SHAPE.nameX * part, v = Math.sin(angle) * MAKER_BAND_SHAPE.nameY * part
      out.push({ x: place.x + u * c - v * s, y: place.y + u * s + v * c })
    }
  }
  return out
}

/** The pad's room, less its margin: where every band and its shadow lie. */
export const PAD_INSIDE = Object.freeze({ x: PAD.long / 2 - PAD_MARGIN, y: PAD.tall / 2 - PAD_MARGIN })

/** Keep `[low, high]` about `middle` inside `±limit`: the shift that does. */
export function keepInside(middle: number, half: number, limit: number): number {
  if (half >= limit) return -middle
  if (middle + half > limit) return limit - (middle + half)
  if (middle - half < -limit) return -limit - (middle - half)
  return 0
}

