// revolucionstyle.com/decor/artifacts/timepiece/timepiece-shape.ts
//
// THE TIMEPIECE'S SHAPES, AS NUMBERS: a brass stopwatch of a real one's size,
// lying on its back on the desk, its face up to the viewer. Pure: no library,
// no page. Every length is in centimetres; x to the right, y up the desk
// (twelve o'clock), z up off the desk toward the viewer.
//
//   the case    turned brass: a domed back it rests on, a full rounded band,
//               a stepped bezel, and a lip the face sits down inside
//   the face    a flat disc the dial is painted on, its picture laid across it
//   the crystal a dome of glass over the face, held by the bezel, high
//               enough that the key light lies across it as one soft curve
//   the hands   a long minute hand over the dial's span, cut open (a skeleton
//               sword hand: a hairline spine where it crosses the burn time
//               and its word, so they read under it), and a small seconds
//               hand in its own little dial at nine o'clock, each on a hub
//   the crown   at twelve: the pendant, a knurled crown that is the button
//               (press it to start and stop), and the bow round it, lying
//               flat and dipping to touch the desk, as a bow left down does
//   the pusher  a small button at two o'clock that sets it back to nought,
//               heard by a press across a reach far larger than itself
//
// Shapes turned on the lathe (kit/lathe.ts) are turned about X and stood on
// their axis here by a rotation (never a mirror, so they stay lit outward).

import { lathe, type LatheArrays, type LatheRing } from '../../kit/lathe.js'
import type { Tier } from '../../look/journal-look.js'

/** A shape's arrays, as the lent library's Geometry3D takes them. */
export type ShapeArrays = LatheArrays

/** A point in the timepiece's own centimetres. */
export interface Point3 { readonly x: number; readonly y: number; readonly z: number }

// ── its size ──────────────────────────────────────────────────────────

/** The case: radius at its widest, where the band is, and how high each
 *  part of it stands off the desk. A 51 mm stopwatch, 14 mm thick. */
export const CASE = Object.freeze({
  /** The band at its widest. */
  radius: 2.55,
  /** The face's radius inside the lip. */
  face: 2.12,
  /** How high the face lies. */
  faceAt: 0.9,
  /** The bezel's top, where the crystal is held. */
  bezelTop: 1.12,
  /** The crystal's middle, at its highest: a dome that catches the key. */
  crystalTop: 1.58,
  /** The crystal's rim, where the bezel holds it. */
  crystalRim: 2.22,
  /** The band's middle: where the crown and the pusher come out. */
  middle: 0.52,
})

/** The crown at twelve: the pendant's tube, the knurled crown on it, the
 *  pusher's cap at its end, and the bow. */
export const CROWN = Object.freeze({
  pendant: { from: 2.4, to: 2.9, radius: 0.27 },
  knob: { from: 2.9, to: 3.32, radius: 0.4, ridges: 24, depth: 0.035 },
  cap: { from: 3.32, to: 3.44, radius: 0.22 },
  /** How far in a press pushes it. */
  travel: 0.12,
})

/** The bow: an arc of brass round the crown, hinged at the pendant's sides,
 *  lying flat and dipping to rest its top on the desk. */
export const BOW = Object.freeze({
  /** Its middle, before it dips. */
  centre: { x: 0, y: 2.98 },
  major: 0.66,
  minor: 0.11,
  /** The pin its ends turn on, through the pendant. */
  pin: 0.07,
  /** From where to where it runs round, in turns from three o'clock,
   *  counter-clockwise: from just under its right hinge to just under its
   *  left, over the top. */
  from: -0.1,
  to: 0.6,
})

/** The pusher at two o'clock: a short tube and a cap. */
export const PUSHER = Object.freeze({
  /** Where it comes out, as a part of a turn from twelve, clockwise. */
  at: 50 / 360,
  tube: { from: 2.4, to: 2.78, radius: 0.13 },
  cap: { from: 2.78, to: 2.92, radius: 0.17 },
  /** The room round it a press finds it by, unseen: a finger's width round
   *  its cap, out from the band, and clear of the crown. */
  reach: { from: 2.5, to: 3.3, radius: 0.55 },
})

/** The dial's layout, as parts of the face's radius (y up from the middle).
 *  The burn time sits under the hub, away from twelve, where the minute hand
 *  rests at nought; the seconds dial at nine, inside the numerals. */
export const DIAL = Object.freeze({
  /** The minute track's outer and inner edge. */
  track: { outer: 0.965, inner: 0.86 },
  /** Where the numerals stand. */
  numerals: 0.73,
  /** The little seconds dial at nine o'clock: its middle and its radius. */
  seconds: { x: -0.44, y: 0, radius: 0.17 },
  /** The window the burn time is printed in, and the word under it. */
  readout: { y: -0.36, width: 0.56, height: 0.2 },
  label: { y: -0.575, width: 0.62 },
  /** Drawn small (a room seen whole, a narrow screen), the face is the burn
   *  time alone: no numerals and no word, a wide window and large figures. */
  bold: { y: -0.39, width: 0.78, height: 0.42 },
})

/** How small the face may be drawn, across, in CSS pixels, before it shows
 *  the burn time alone (`DIAL.bold`); and how much larger it must grow back
 *  before it shows the whole dial again, so it never flickers between them. */
export const FACE_BOLD_BELOW = Object.freeze({ enter: 150, leave: 180 })

/** The hands, in centimetres: how long, how broad, how high over the face. */
export const HANDS = Object.freeze({
  /** `open`: where the minute hand is cut to its spine, from its pivot, and
   *  how broad the spine is. It covers the burn time's window and its word
   *  wherever the hand points; its tail ends inside the hub's shadow. */
  minute: { tip: 1.84, tail: 0.22, broad: 0.075, lift: 0.07, thick: 0.025, open: { from: 0.3, to: 1.52, spine: 0.016 } },
  second: { tip: 0.33, tail: 0.09, broad: 0.03, lift: 0.035, thick: 0.02 },
  hub: { radius: 0.12, rise: 0.08 },
  secondHub: { radius: 0.055, rise: 0.05 },
})

/** How far it is taken up in the hand, and how far it tips toward the
 *  viewer there; how far a pointer over it lifts it. */
export const LIFT = Object.freeze({ carried: 1.6, hovered: 0.35, tip: 0.3, turn: -0.12 })

/** How it likes to be looked at: from straight in front and a little above,
 *  so the band shows under the bezel. It never sways. */
export const TIMEPIECE_REST = Object.freeze({ yaw: 0, pitch: 0.18, sway: 0 })

/** How many steps round each turned shape is made in, by tier. */
export const AROUND: Readonly<Record<Tier, number>> = Object.freeze({ high: 72, mid: 48, low: 32 })

/** The room it takes, in its own centimetres, and its middle: the case and
 *  the bow above it, from the desk to the top of the crystal. A pointer
 *  over it or a hand taking it up moves it, never its room, so the frame
 *  never has to fit it again. */
export function timepieceRoom(): { readonly centre: Point3; readonly extent: Point3 } {
  const left = -CASE.radius, right = CASE.radius
  const bottom = -CASE.radius, top = BOW.centre.y + BOW.major + BOW.minor
  return {
    centre: { x: (left + right) / 2, y: (bottom + top) / 2, z: CASE.crystalTop / 2 },
    extent: { x: right - left, y: top - bottom, z: CASE.crystalTop },
  }
}

// ── standing shapes up ────────────────────────────────────────────────

/** A turned shape stood on its axis: its axis (X) becomes `axis`. A rotation
 *  of the axes, so what faced out still faces out. */
export function standOn(arrays: ShapeArrays, axis: 'y' | 'z'): ShapeArrays {
  const turn = (from: Float32Array): Float32Array => {
    const out = new Float32Array(from.length)
    for (let at = 0; at < from.length; at += 3) {
      const x = from[at]!, y = from[at + 1]!, z = from[at + 2]!
      if (axis === 'z') { out[at] = y; out[at + 1] = z; out[at + 2] = x } else { out[at] = z; out[at + 1] = x; out[at + 2] = y }
    }
    return out
  }
  return { positions: turn(arrays.positions), normals: turn(arrays.normals), uvs: arrays.uvs, indices: arrays.indices }
}

/** Arrays moved by `by` (and turned about z by `turn`), for a shape that is
 *  made once and laid where it goes. */
export function moved(arrays: ShapeArrays, by: Point3, turn = 0): ShapeArrays {
  const c = Math.cos(turn), s = Math.sin(turn)
  const positions = new Float32Array(arrays.positions.length)
  const normals = new Float32Array(arrays.normals.length)
  for (let at = 0; at < positions.length; at += 3) {
    const x = arrays.positions[at]!, y = arrays.positions[at + 1]!
    positions[at] = x * c - y * s + by.x
    positions[at + 1] = x * s + y * c + by.y
    positions[at + 2] = arrays.positions[at + 2]! + by.z
    const nx = arrays.normals[at]!, ny = arrays.normals[at + 1]!
    normals[at] = nx * c - ny * s
    normals[at + 1] = nx * s + ny * c
    normals[at + 2] = arrays.normals[at + 2]!
  }
  return { positions, normals, uvs: arrays.uvs, indices: arrays.indices }
}

/** Several shapes as one, so a part drawn in one material is one mesh. */
export function joined(parts: readonly ShapeArrays[]): ShapeArrays {
  const vertices = parts.reduce((sum, part) => sum + part.positions.length / 3, 0)
  const indexCount = parts.reduce((sum, part) => sum + part.indices.length, 0)
  const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3)
  const uvs = new Float32Array(vertices * 2), indices = new Uint32Array(indexCount)
  let vertex = 0, index = 0
  for (const part of parts) {
    positions.set(part.positions, vertex * 3)
    normals.set(part.normals, vertex * 3)
    uvs.set(part.uvs, vertex * 2)
    for (let at = 0; at < part.indices.length; at++) indices[index + at] = part.indices[at]! + vertex
    vertex += part.positions.length / 3
    index += part.indices.length
  }
  return { positions, normals, uvs, indices }
}

/** How many triangles a shape draws. */
export const triangles = (arrays: ShapeArrays): number => arrays.indices.length / 3

// ── the case ──────────────────────────────────────────────────────────

/** The case's outline, from the middle of its back out and up to the lip
 *  the face sits in: a back domed so it rests on its middle, a full band,
 *  a step to the bezel, the bezel's round top, and in, down to the face. */
export function caseProfile(): LatheRing[] {
  const R = CASE.radius
  return [
    { x: 0, r: 0 },
    { x: 0.03, r: 0.9 },
    { x: 0.08, r: 1.6 },
    { x: 0.17, r: 2.12 },
    { x: 0.28, r: 2.42 },
    { x: 0.4, r: R - 0.02 },
    { x: CASE.middle, r: R },
    { x: 0.66, r: R - 0.02 },
    { x: 0.78, r: R - 0.08 },
    { x: 0.84, r: R - 0.16 },
    // The step up to the bezel.
    { x: 0.86, r: 2.4 },
    { x: 0.94, r: 2.44 },
    { x: 1.04, r: 2.42 },
    { x: 1.1, r: 2.34 },
    { x: CASE.bezelTop, r: CASE.crystalRim + 0.04 },
    // Over the bezel's inner edge and down the lip to the face.
    { x: CASE.bezelTop - 0.02, r: CASE.crystalRim - 0.02 },
    { x: CASE.faceAt + 0.06, r: CASE.face + 0.01 },
    { x: CASE.faceAt, r: CASE.face },
  ]
}

/** The case, turned and stood on its back. */
export const caseArrays = (tier: Tier): ShapeArrays => standOn(lathe(caseProfile(), AROUND[tier]), 'z')

// ── the face and the crystal ──────────────────────────────────────────

/** A flat disc facing up, its picture laid across it: the middle of the
 *  picture at its middle, the picture's top toward twelve. */
export function faceDisc(radius: number, z: number, segments: number): ShapeArrays {
  const around = Math.max(8, Math.floor(segments))
  const positions = new Float32Array((around + 2) * 3)
  const normals = new Float32Array((around + 2) * 3)
  const uvs = new Float32Array((around + 2) * 2)
  const indices = new Uint32Array(around * 3)
  const put = (at: number, x: number, y: number): void => {
    positions.set([x, y, z], at * 3)
    normals.set([0, 0, 1], at * 3)
    uvs.set([0.5 + x / (2 * radius), 0.5 - y / (2 * radius)], at * 2)
  }
  put(0, 0, 0)
  for (let step = 0; step <= around; step++) {
    const angle = (step / around) * Math.PI * 2
    put(step + 1, radius * Math.cos(angle), radius * Math.sin(angle))
  }
  // Counter-clockwise seen from above.
  for (let step = 0; step < around; step++) indices.set([0, step + 1, step + 2], step * 3)
  return { positions, normals, uvs, indices }
}

/** The crystal's outline: from its rim in the bezel up to its middle, a low
 *  dome, rounder toward its edge. */
export function crystalProfile(): LatheRing[] {
  const rings: LatheRing[] = []
  const rise = CASE.crystalTop - CASE.bezelTop + 0.04
  const steps = 8
  for (let step = 0; step <= steps; step++) {
    const t = step / steps
    // r from the rim to nought; the height follows a circle's arc.
    const r = CASE.crystalRim * Math.cos((t * Math.PI) / 2)
    const x = CASE.bezelTop - 0.04 + rise * Math.sin((t * Math.PI) / 2)
    rings.push({ x, r })
  }
  return rings
}

export const crystalArrays = (tier: Tier): ShapeArrays => standOn(lathe(crystalProfile(), AROUND[tier]), 'z')

/** Where the key lies across the crystal, seen from in front and a little
 *  above: a soft crescent over the upper left of the dome, between these
 *  turns round it (from three o'clock, counter-clockwise) and these parts of
 *  the way from its rim to its top, a breath over the glass. It lies over the
 *  minute track, never over the numerals or the burn time. */
export const SHEEN = Object.freeze({ around: [0.29, 0.46] as const, dome: [0.14, 0.4] as const, over: 0.006 })

/** The crystal's height at a part of the way from its rim to its top
 *  (`crystalProfile`'s own curve), and its radius there. */
function onCrystal(t: number): { readonly r: number; readonly z: number } {
  const rise = CASE.crystalTop - CASE.bezelTop + 0.04
  return { r: CASE.crystalRim * Math.cos((t * Math.PI) / 2), z: CASE.bezelTop - 0.04 + rise * Math.sin((t * Math.PI) / 2) }
}

/** The sheen: a patch of the dome's own surface (`SHEEN`), facing up, its
 *  picture laid across it so a soft mask fades it at every edge. */
export function crystalSheenArrays(tier: Tier): ShapeArrays {
  const along = Math.max(8, Math.round(AROUND[tier] / 4)), across = 6
  const cols = across + 1
  const positions = new Float32Array((along + 1) * cols * 3), normals = new Float32Array((along + 1) * cols * 3)
  const uvs = new Float32Array((along + 1) * cols * 2)
  const indices: number[] = []
  for (let i = 0; i <= along; i++) {
    const a = (SHEEN.around[0] + (SHEEN.around[1] - SHEEN.around[0]) * (i / along)) * Math.PI * 2
    for (let j = 0; j <= across; j++) {
      const t = SHEEN.dome[0] + (SHEEN.dome[1] - SHEEN.dome[0]) * (j / across)
      const { r, z } = onCrystal(t)
      const at = i * cols + j
      positions.set([r * Math.cos(a), r * Math.sin(a), z + SHEEN.over], at * 3)
      normals.set([0, 0, 1], at * 3)
      uvs.set([i / along, j / across], at * 2)
    }
  }
  // Round the dome (counter-clockwise) and in toward its top: counter-clockwise seen from above.
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * cols + j, b = a + cols
      indices.push(a, b, b + 1, a, b + 1, a + 1)
    }
  }
  return { positions, normals, uvs, indices: Uint32Array.from(indices) }
}

// ── the hands ─────────────────────────────────────────────────────────

/**
 * A flat thing of some thickness, its outline convex and counter-clockwise
 * seen from above: a top facing up, a bottom facing down, and its edge, each
 * side lit flat. Its picture is laid across its top as across the face.
 */
export function slab(outline: readonly (readonly [number, number])[], bottom: number, top: number): ShapeArrays {
  const n = outline.length
  const vertices = n * 2 + n * 4
  const positions = new Float32Array(vertices * 3)
  const normals = new Float32Array(vertices * 3)
  const uvs = new Float32Array(vertices * 2)
  const indices: number[] = []
  let v = 0
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
    positions.set([x, y, z], v * 3)
    normals.set([nx, ny, nz], v * 3)
    uvs.set([0.5, 0.5], v * 2)
    return v++
  }
  const tops = outline.map(([x, y]) => put(x, y, top, 0, 0, 1))
  const bottoms = outline.map(([x, y]) => put(x, y, bottom, 0, 0, -1))
  for (let at = 1; at < n - 1; at++) {
    indices.push(tops[0]!, tops[at]!, tops[at + 1]!)
    indices.push(bottoms[0]!, bottoms[at + 1]!, bottoms[at]!)
  }
  for (let at = 0; at < n; at++) {
    const [ax, ay] = outline[at]!, [bx, by] = outline[(at + 1) % n]!
    const length = Math.hypot(bx - ax, by - ay) || 1
    const nx = (by - ay) / length, ny = -(bx - ax) / length
    const a = put(ax, ay, bottom, nx, ny, 0), b = put(bx, by, bottom, nx, ny, 0)
    const c = put(bx, by, top, nx, ny, 0), d = put(ax, ay, top, nx, ny, 0)
    indices.push(a, b, c, a, c, d)
  }
  return { positions, normals, uvs, indices: Uint32Array.from(indices) }
}

/** A hand pointing to twelve from its pivot: a long lance, broadest at the
 *  pivot, its tail a short counterweight. */
export function handOutline(hand: { readonly tip: number; readonly tail: number; readonly broad: number }): [number, number][] {
  const { tip, tail, broad } = hand
  return [
    [-broad * 0.55, -tail],
    [broad * 0.55, -tail],
    [broad, 0],
    [broad * 0.35, tip * 0.94],
    [0, tip],
    [-broad * 0.35, tip * 0.94],
    [-broad, 0],
  ]
}

/** A hand cut open (a skeleton sword hand): its boss and tail, a hairline
 *  spine through `open`, and the blade from there to its point; each part
 *  convex and counter-clockwise seen from above. */
export function skeletonOutlines(hand: typeof HANDS.minute): [number, number][][] {
  const { tip, tail, broad, open } = hand
  const half = open.spine / 2
  return [
    [[-broad * 0.55, -tail], [broad * 0.55, -tail], [broad, 0], [broad * 0.8, open.from], [-broad * 0.8, open.from], [-broad, 0]],
    [[-half, open.from], [half, open.from], [half, open.to], [-half, open.to]],
    [[-broad * 0.7, open.to], [broad * 0.7, open.to], [broad * 0.35, tip * 0.94], [0, tip], [-broad * 0.35, tip * 0.94]],
  ]
}

export const handArrays = (hand: typeof HANDS.minute | typeof HANDS.second): ShapeArrays =>
  'open' in hand ? joined(skeletonOutlines(hand).map(outline => slab(outline, 0, hand.thick))) : slab(handOutline(hand), 0, hand.thick)

/** A short round post standing up: a hub the hands turn on. */
export function hubArrays(radius: number, rise: number, tier: Tier): ShapeArrays {
  const profile: LatheRing[] = [
    { x: 0, r: 0 }, { x: 0, r: radius }, { x: rise * 0.8, r: radius }, { x: rise, r: radius * 0.75 }, { x: rise, r: 0 },
  ]
  return standOn(lathe(profile, Math.max(16, AROUND[tier] / 3)), 'z')
}

// ── the crown, the bow and the pusher ─────────────────────────────────

/** A post along y from `from` to `to`, its middle at the band's middle: a
 *  closed tube with flat ends. */
function post(from: number, to: number, radius: number, segments: number): ShapeArrays {
  const profile: LatheRing[] = [
    { x: from, r: 0 }, { x: from, r: radius }, { x: to, r: radius }, { x: to, r: 0 },
  ]
  return standOn(lathe(profile, segments), 'y')
}

/** The crown: the knurled knob the press lands on, and its cap. Along y from
 *  the pendant, at the band's middle. */
export function crownArrays(tier: Tier): ShapeArrays {
  const { knob, cap } = CROWN
  const segments = Math.max(24, AROUND[tier] / 1.5)
  const rings: LatheRing[] = [
    { x: knob.from, r: 0 }, { x: knob.from, r: knob.radius * 0.9 }, { x: knob.from + 0.04, r: knob.radius },
    { x: knob.to - 0.04, r: knob.radius }, { x: knob.to, r: knob.radius * 0.9 }, { x: knob.to, r: 0 },
  ]
  // Ridges round it, only along its grip.
  const ridged = lathe(rings, segments, (x, angle, r) =>
    x > knob.from + 0.03 && x < knob.to - 0.03 ? r - knob.depth * (0.5 + 0.5 * Math.cos(angle * knob.ridges)) : r)
  const knobArrays = moved(standOn(ridged, 'y'), { x: 0, y: 0, z: CASE.middle })
  const capArrays = moved(standOn(lathe([
    { x: cap.from, r: 0 }, { x: cap.from, r: cap.radius }, { x: cap.to - 0.04, r: cap.radius }, { x: cap.to, r: cap.radius * 0.6 }, { x: cap.to, r: 0 },
  ], segments), 'y'), { x: 0, y: 0, z: CASE.middle })
  return joined([knobArrays, capArrays])
}

/** The pin through the pendant the bow's ends turn on: along x, at the
 *  bow's hinge line. */
export function pinArrays(tier: Tier): ShapeArrays {
  const hinge = bowPose().at
  const reach = BOW.major * Math.cos(BOW.from * Math.PI * 2) + BOW.minor * 0.5
  const profile: LatheRing[] = [{ x: -reach, r: 0 }, { x: -reach, r: BOW.pin }, { x: reach, r: BOW.pin }, { x: reach, r: 0 }]
  return moved(lathe(profile, Math.max(12, AROUND[tier] / 4)), hinge)
}

/** The pendant the crown stands on, at the band's middle. */
export const pendantArrays = (tier: Tier): ShapeArrays =>
  moved(post(CROWN.pendant.from, CROWN.pendant.to, CROWN.pendant.radius, Math.max(16, AROUND[tier] / 3)), { x: 0, y: 0, z: CASE.middle })

/** The pusher at two o'clock: its tube and its cap, along its own line out. */
export function pusherArrays(tier: Tier): ShapeArrays {
  const segments = Math.max(16, AROUND[tier] / 3)
  const { tube, cap } = PUSHER
  return joined([
    post(tube.from, tube.to, tube.radius, segments),
    post(cap.from, cap.to, cap.radius, segments),
  ])
}

/** The pusher's reach: the unseen room round its cap a press finds it by
 *  (`PUSHER.reach`), in the same place as `pusherArrays`. */
export function pusherReachArrays(tier: Tier): ShapeArrays {
  const { reach } = PUSHER
  return post(reach.from, reach.to, reach.radius, Math.max(12, AROUND[tier] / 4))
}

/** The turn about z that lays something made along twelve out at the pusher. */
export const pusherTurn = (): number => -PUSHER.at * Math.PI * 2

/**
 * The bow: a tube bent round an arc in the desk's plane, `BOW.from` to
 * `BOW.to` of a turn, made about its own middle. It is laid on the desk by
 * `bowPose`: hinged at its ends, dipping so its top rests on the desk.
 */
export function bowArrays(tier: Tier): ShapeArrays {
  const along = Math.max(24, Math.round(AROUND[tier] * 0.6))
  const round = Math.max(8, Math.round(AROUND[tier] / 6))
  const cols = round + 1
  const vertices = (along + 1) * cols
  const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3), uvs = new Float32Array(vertices * 2)
  const indices: number[] = []
  for (let i = 0; i <= along; i++) {
    const theta = (BOW.from + (BOW.to - BOW.from) * (i / along)) * Math.PI * 2
    const ct = Math.cos(theta), st = Math.sin(theta)
    for (let j = 0; j <= round; j++) {
      const phi = (j / round) * Math.PI * 2
      const cp = Math.cos(phi), sp = Math.sin(phi)
      const at = i * cols + j
      positions.set([(BOW.major + BOW.minor * cp) * ct, (BOW.major + BOW.minor * cp) * st, BOW.minor * sp], at * 3)
      normals.set([cp * ct, cp * st, sp], at * 3)
      uvs.set([i / along, j / round], at * 2)
    }
  }
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < round; j++) {
      const a = i * cols + j, b = a + cols
      // Counter-clockwise seen from outside the tube.
      indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  return { positions, normals, uvs, indices: Uint32Array.from(indices) }
}

/** Where the bow lies: its hinge line through the pendant's sides at the
 *  band's middle, dipped about that line until its top rests on the desk. */
export function bowPose(): { readonly at: Point3; readonly dip: number } {
  const hingeY = BOW.centre.y + BOW.major * Math.sin(BOW.from * Math.PI * 2)
  const top = BOW.centre.y + BOW.major
  const dip = Math.atan2(CASE.middle - BOW.minor, top - hingeY)
  return { at: { x: BOW.centre.x, y: hingeY, z: CASE.middle }, dip }
}

/** The bow's middle, from its hinge line, before it dips. */
export const bowFromHinge = (): number => BOW.centre.y - bowPose().at.y

// ── poses ─────────────────────────────────────────────────────────────

/** Where the whole timepiece stands at a moment: `carried` and `hovered`
 *  from 0 to 1. It rises off the desk and, taken up, tips its lower edge up
 *  toward the viewer and turns a little toward the writing hand. */
export function timepiecePose(carried: number, hovered: number): { readonly z: number; readonly tip: number; readonly turn: number } {
  const c = Math.max(0, Math.min(1, carried)), h = Math.max(0, Math.min(1, hovered))
  return {
    z: LIFT.carried * c + LIFT.hovered * h * (1 - c),
    tip: LIFT.tip * c,
    turn: c > 0 ? LIFT.turn * c : 0,
  }
}
