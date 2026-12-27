// revolucionstyle.com/decor/stage/stage-room.ts
//
// THE ROOM IN METRES (CT2): where a setting's anchors are, which anchor each
// artifact stands at, how large it is drawn there, and how the camera sees
// it. Pure: no library, no page, nothing kept. The stage (decor-stage.ts) and
// the layout seam (scene/seams/layout.ts) both read the room through here, so
// where the layout says a thing stands and where the stage draws it cannot
// come apart.
//
// METRES, AND THE WORLD'S OWN UNIT. A setting speaks metres (kit/decor.ts
// `DecorPoint`, `DecorAnchor`): x to the right, y up, z toward the viewer,
// the middle of the room at 0. The 3D library draws in a world unit of its
// own, and that unit is a 128th of a metre (`WORLD_PER_METRE`). It is the
// unit the stage has always drawn in: the camera reading the page stands 100
// of them back, which is 0.78125 m, a reader's distance. It is kept because
// an artifact's own lights fall off with distance in that unit (the cigar's
// ember glows over 9 of them, about 7 cm), so a world in any other unit
// would light every artifact differently. A power of two, so a length in
// metres becomes a length in the world without rounding.
//
// WHICH ANCHOR (CT1, kit/decor.ts `DecorAnchor`): the first thing to arrive
// in a role keeps that role's anchor; an anchor with a `step` holds a row,
// each one after the first a step further on; an anchor that names its
// `places` holds one at each; a later thing whose anchor has no room left
// waits on the shelf, after what is already there; and in a room that
// says what it sets out, a role it does not set out waits there too. A
// setting has an anchor for every role, so no setting is edited when an
// artifact arrives.
//
// SEATS (contract version 5, kit/decor.ts `DecorSeat`). An artifact may
// lend places on itself, and what sits in one is read through here as what
// stands at an anchor is: which seat each arrival sits in (`stageSeatings`,
// beside `stageStandings`), how large a guest is drawn in a seat's room
// (the anchor's rule, `anchorWidth`), and where it comes to be in the world
// (`StageFrame`: a thing's own frame, its host's frame carried on by the
// seat). A seat is said in its host's own units and frame, so a guest moves,
// turns and grows with its host and no sum here knows what either is.

import {
  DECOR_SHELF, anchorHolds, seatTakes,
  type DecorAnchor, type DecorAnchorName, type DecorAnchors, type DecorPoint, type DecorRole, type DecorSeat,
} from '../kit/decor.js'

/** World units in a metre. The world unit is the one the stage has always
 *  drawn in; see the head of this file. */
export const WORLD_PER_METRE = 128

/** The camera's field of view, top to bottom, in degrees. */
export const STAGE_FOV = 32

/** How far back the camera stands to read the page, in metres: 100 world
 *  units, as it always has. */
export const PAGE_DISTANCE_METRES = 0.78125

/** How much further back the camera stands from a BAND, a surface far wider
 *  than it is tall: from a reader's distance, what stands toward its ends is
 *  seen from the side and leans away from the middle. */
export const BAND_BACK = 4

/** The field of view that shows a band as large from there. */
export const BAND_FOV = (Math.atan(Math.tan((STAGE_FOV * Math.PI) / 360) / BAND_BACK) * 360) / Math.PI

/** Of the surface, how much is kept clear around a room the camera is
 *  fitted to, on each side. */
export const ROOM_MARGIN = 0.06

/** Where one thing stands: an anchor, and its place in that anchor's row. */
export interface StageStanding {
  readonly anchor: DecorAnchorName
  /** 0 for the first at the anchor, 1 for the next, and on. */
  readonly index: number
}

/** Something arriving in a room, in the order it arrived. */
export interface StageArrival {
  readonly name: string
  /** Where it belongs; none stated, it waits on the shelf. */
  readonly role: DecorRole | undefined
}

/**
 * Where each arrival stands, by the rule of CT1: the first in a role keeps
 * the role's anchor, a stepped anchor takes a row, and whatever its anchor
 * has no room for waits on the shelf after what is already there. A name
 * that arrives twice stands once, where it first stood. Where the setting has
 * no shelf (it does not conform), what has nowhere to go is left out.
 *
 * A room that names the roles it SETS OUT (`DecorSettingRecord.setOut`,
 * contract version 3) stands only those at their anchors: anything in
 * another role waits on the shelf, in the order it arrived. Left out, every
 * role is set out.
 */
export function stageStandings(
  arrivals: readonly StageArrival[],
  anchors: Partial<DecorAnchors>,
  setOut?: readonly DecorRole[],
): Map<string, StageStanding> {
  const held = new Map<DecorAnchorName, number>()
  const out = new Map<string, StageStanding>()
  const stand = (name: string, anchor: DecorAnchorName): void => {
    const index = held.get(anchor) ?? 0
    out.set(name, { anchor, index })
    held.set(anchor, index + 1)
  }
  for (const { name, role } of arrivals) {
    if (out.has(name)) continue
    const own = role && (!setOut || setOut.includes(role)) ? anchors[role] : undefined
    if (role && own && (held.get(role) ?? 0) < anchorHolds(own)) stand(name, role)
    else if (anchors[DECOR_SHELF]) stand(name, DECOR_SHELF)
  }
  return out
}

/** Where the `index`th thing at an anchor stands, in metres: at the place
 *  the anchor names for it, else a step on from the last place it names
 *  (from `at`, where it names none). */
export function anchorPoint(anchor: DecorAnchor, index = 0): DecorPoint {
  const places = Array.isArray(anchor.places) ? anchor.places : []
  const named = places[index]
  if (named) return { x: named.x, y: named.y, z: named.z }
  const from = places.length ? places[places.length - 1] : anchor.at
  const steps = places.length ? index - places.length + 1 : index
  const step = anchor.step
  if (!step || steps <= 0) return { x: from.x, y: from.y, z: from.z }
  return { x: from.x + step.x * steps, y: from.y + step.y * steps, z: from.z + step.z * steps }
}

/** How wide a thing of this shape is drawn at an anchor, in metres: as large
 *  as the anchor's room allows it, no wider and no taller. */
export function anchorWidth(anchor: Pick<DecorAnchor, 'room'>, extent: { readonly x: number; readonly y: number }): number {
  return Math.min(anchor.room.x, anchor.room.y * (extent.x / extent.y))
}

// ── seats ─────────────────────────────────────────────────────────────

/** A seat on offer: the artifact that lends it, by word, and the seat. */
export interface StageSeatOffer {
  readonly host: string
  readonly seat: Pick<DecorSeat, 'name' | 'words' | 'roles' | 'asks'>
}

/** Where one thing sits: whose seat, and what its host calls it. */
export interface StageSeating {
  readonly host: string
  readonly seat: string
}

/**
 * Which arrival sits in which seat, by the rule a room's anchors are filled
 * by: first come, first seated. Each seat on offer, in the order offered,
 * takes the first arrival, in the order they arrived, that it takes
 * (kit/decor.ts `seatTakes`), that is not seated yet, and that would not
 * come to sit in itself (a thing is never its own guest, however many seats
 * lie between). A seat that asks for its own guest takes none of them. A
 * name that arrives twice is seated once.
 *
 * It is handed the arrivals that MAY be seated, and nothing else is: a
 * layout that keeps a room's set-out things at their anchors hands it only
 * what would otherwise wait on the shelf, then stands the rest
 * (`stageStandings`) without those this seated.
 */
export function stageSeatings(arrivals: readonly StageArrival[], offers: readonly StageSeatOffer[]): Map<string, StageSeating> {
  const out = new Map<string, StageSeating>()
  /** Whether `host` sits, at any remove, in a seat of `name`. */
  const within = (host: string, name: string): boolean => {
    for (let at: string | undefined = host, turns = 0; at !== undefined && turns <= out.size; at = out.get(at)?.host, turns++) {
      if (at === name) return true
    }
    return false
  }
  const taken = new Set<string>()
  for (const { host, seat } of offers) {
    const key = `${host}\n${seat.name}`
    if (taken.has(key)) continue
    const guest = arrivals.find(({ name, role }) => !out.has(name) && !within(host, name) && seatTakes(seat, { word: name, role }))
    if (!guest) continue
    taken.add(key)
    out.set(guest.name, { host, seat: seat.name })
  }
  return out
}

/** Three numbers as a way to point or a place, whichever they are read as. */
type Vec = DecorPoint

const scaled = (v: Vec, by: number): Vec => ({ x: v.x * by, y: v.y * by, z: v.z * by })
const added = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z })
const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y + a.z * b.z
const crossed = (a: Vec, b: Vec): Vec => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })
/** One long, the same way; null for no way at all. */
const oneLong = (v: Vec): Vec | null => {
  const long = Math.hypot(v.x, v.y, v.z)
  return long > 1e-9 && Number.isFinite(long) ? scaled(v, 1 / long) : null
}
/** A way along three axes, each given in some outer frame. */
const along = (x: Vec, y: Vec, z: Vec, v: Vec): Vec => added(added(scaled(x, v.x), scaled(y, v.y)), scaled(z, v.z))

const RIGHT: Vec = Object.freeze({ x: 1, y: 0, z: 0 })
const UP: Vec = Object.freeze({ x: 0, y: 1, z: 0 })
const FRONT: Vec = Object.freeze({ x: 0, y: 0, z: 1 })

/**
 * A THING'S OWN FRAME, said in some outer frame: where its middle is, which
 * way its own right (`x`), up (`y`) and front (`z`) point, each one long
 * and square to the others, and how many of the outer frame's units one of
 * its own units is.
 */
export interface StageFrame {
  readonly at: DecorPoint
  readonly x: DecorPoint
  readonly y: DecorPoint
  readonly z: DecorPoint
  readonly size: number
}

/** The frame of a thing the stage stands itself, in the world: at a place,
 *  so many world units to one of its own, tipped toward the viewer by
 *  `pitch` and turned about its own upright by `yaw`, as the stage tips and
 *  turns it (decor-stage.ts: its tilt, then its turn). */
export function standingFrame(at: DecorPoint, size: number, pitch = 0, yaw = 0): StageFrame {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(-yaw), sy = Math.sin(-yaw)
  // The turn (about y, by -yaw) and then the tilt (about x, by pitch).
  return {
    at: { x: at.x, y: at.y, z: at.z },
    x: { x: cy, y: sp * sy, z: -cp * sy },
    y: { x: 0, y: cp, z: sp },
    z: { x: sy, y: -sp * cy, z: cp * cy },
    size,
  }
}

/** A point of a frame, in the frame it is said in. */
export const fromFrame = (frame: StageFrame, point: DecorPoint): DecorPoint =>
  added(frame.at, scaled(along(frame.x, frame.y, frame.z, point), frame.size))

/** A way and a length said outside a frame, in the frame's own units and
 *  axes: how far a thing must go in its host to go so far in the world. */
export const intoFrame = (frame: StageFrame, way: DecorPoint): DecorPoint =>
  scaled({ x: dot(way, frame.x), y: dot(way, frame.y), z: dot(way, frame.z) }, 1 / frame.size)

/**
 * HOW A GUEST SITS IN A SEAT: its own frame, in its host's (kit/decor.ts
 * `DecorSeat`). It is drawn as large as the seat's room allows, by the rule
 * of an anchor (`anchorWidth`), or at its own size where the seat says so
 * (`trueSize`: a unit of it a unit of its host); its right and up point where the seat says
 * (the host's own where it does not), its up squared to its right; and the
 * point of it the seat is taken `by` (its middle, where the seat does not
 * say) is at the seat's place.
 */
export function seatFrame(
  seat: Pick<DecorSeat, 'at' | 'room' | 'right' | 'up' | 'by' | 'trueSize'>,
  extent: { readonly x: number; readonly y: number; readonly z: number },
): StageFrame {
  const x = (seat.right && oneLong(seat.right)) ?? RIGHT
  // Its up, with what of it lies along its right taken away. An up along
  // the right is no seat (`isDecorSeat`); should one come this far, any way
  // square to the right will do, so nothing is ever drawn as nothing.
  const square = (up: Vec): Vec | null => oneLong(added(up, scaled(x, -dot(up, x))))
  const y = square(seat.up ?? UP) ?? square(UP) ?? square(FRONT) ?? UP
  const z = crossed(x, y)
  const size = seat.trueSize === true ? 1 : anchorWidth(seat, extent) / extent.x
  const by = seat.by
  const held: Vec = { x: ((by?.x ?? 0) * extent.x) / 2, y: ((by?.y ?? 0) * extent.y) / 2, z: ((by?.z ?? 0) * extent.z) / 2 }
  return { at: added(seat.at, scaled(along(x, y, z, held), -size)), x, y, z, size }
}

/** A frame said in another, carried out to the frame that one is said in:
 *  a guest's frame in the world, from its host's. */
export function frameIn(outer: StageFrame, inner: StageFrame): StageFrame {
  return {
    at: fromFrame(outer, inner.at),
    x: along(outer.x, outer.y, outer.z, inner.x),
    y: along(outer.x, outer.y, outer.z, inner.y),
    z: along(outer.x, outer.y, outer.z, inner.z),
    size: outer.size * inner.size,
  }
}

/** A frame said in the frame `outer` is said in, said in `outer` itself
 *  instead: what `frameIn` undoes. Where a node hung from a host is to be
 *  set so that it comes to be at a place of the world. */
export function frameWithin(outer: StageFrame, frame: StageFrame): StageFrame {
  const way = (v: Vec): Vec => ({ x: dot(v, outer.x), y: dot(v, outer.y), z: dot(v, outer.z) })
  return {
    at: intoFrame(outer, added(frame.at, scaled(outer.at, -1))),
    x: way(frame.x),
    y: way(frame.y),
    z: way(frame.z),
    size: frame.size / outer.size,
  }
}

/**
 * A frame `amount` of the way from one to another (0 is `from`, 1 is `to`):
 * its place and size by that much, and its axes turned by that much, its up
 * squared to its right, so it is always a frame a node can be turned to. Two
 * ways that point apart are passed between at the half, never through none.
 */
export function frameToward(from: StageFrame, to: StageFrame, amount: number): StageFrame {
  const k = Math.max(0, Math.min(1, Number.isFinite(amount) ? amount : 0))
  const mix = (a: Vec, b: Vec): Vec => added(scaled(a, 1 - k), scaled(b, k))
  const nearer = k < 0.5 ? from : to
  const x = oneLong(mix(from.x, to.x)) ?? oneLong(nearer.x) ?? RIGHT
  const square = (up: Vec): Vec | null => oneLong(added(up, scaled(x, -dot(up, x))))
  const y = square(mix(from.y, to.y)) ?? square(nearer.y) ?? square(UP) ?? square(FRONT) ?? UP
  return { at: mix(from.at, to.at), x, y, z: crossed(x, y), size: from.size + (to.size - from.size) * k }
}

/** How a frame is turned from the frame it is said in, as a quaternion: what
 *  a node of the 3D library is turned by so that its own axes are the
 *  frame's. */
export function frameTurn(frame: Pick<StageFrame, 'x' | 'y' | 'z'>): { readonly x: number; readonly y: number; readonly z: number; readonly w: number } {
  const { x: a, y: b, z: c } = frame
  const trace = a.x + b.y + c.z
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    return { w: 0.25 / s, x: (b.z - c.y) * s, y: (c.x - a.z) * s, z: (a.y - b.x) * s }
  }
  if (a.x > b.y && a.x > c.z) {
    const s = 2 * Math.sqrt(1 + a.x - b.y - c.z)
    return { w: (b.z - c.y) / s, x: 0.25 * s, y: (b.x + a.y) / s, z: (c.x + a.z) / s }
  }
  if (b.y > c.z) {
    const s = 2 * Math.sqrt(1 + b.y - a.x - c.z)
    return { w: (c.x - a.z) / s, x: (b.x + a.y) / s, y: 0.25 * s, z: (c.y + b.z) / s }
  }
  const s = 2 * Math.sqrt(1 + c.z - a.x - b.y)
  return { w: (a.y - b.x) / s, x: (c.x + a.z) / s, y: (c.y + b.z) / s, z: 0.25 * s }
}

/** The room a thing of this shape covers on the plane the camera looks at,
 *  from its frame in the world: its middle, and how wide and tall it reaches
 *  however it is turned. */
export function frameBox(frame: StageFrame, extent: { readonly x: number; readonly y: number; readonly z: number }): StageBox & { readonly z: number } {
  const reach = (side: 'x' | 'y'): number =>
    (Math.abs(frame.x[side]) * extent.x + Math.abs(frame.y[side]) * extent.y + Math.abs(frame.z[side]) * extent.z) * frame.size
  return { x: frame.at.x, y: frame.at.y, z: frame.at.z, width: reach('x'), height: reach('y') }
}

/** How the camera sees the room: how far back it stands and what it looks at,
 *  in world units, and how many world units one CSS pixel covers on the
 *  plane the artifacts stand on (z = 0). */
export interface StageLens {
  readonly distance: number
  readonly x: number
  readonly y: number
  readonly unit: number
}

/** World units across one CSS pixel at the plane z = 0, for a camera that
 *  stands `distance` back from it over a surface `height` pixels tall. */
const across = (distance: number, height: number): number =>
  (2 * distance * Math.tan((STAGE_FOV * Math.PI) / 360)) / height

/** The camera reading the page: straight on, the page's middle at the
 *  room's middle, a reader's distance back. What the stage has always been. */
export function pageLens(height: number): StageLens {
  const distance = PAGE_DISTANCE_METRES * WORLD_PER_METRE
  return { distance, x: 0, y: 0, unit: across(distance, Math.max(1, height)) }
}

/** The camera on a band: everything as large as on the page, from further back. */
export function bandLens(height: number): StageLens {
  const page = pageLens(height)
  return { ...page, distance: page.distance * BAND_BACK }
}

/** A thing's room on the plane: its middle and its size, in world units. */
export interface StageBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * The camera fitted to a room: straight on, looking at the middle of what
 * stands there, standing back just far enough that all of it is on the
 * surface with `margin` of the surface kept clear around it. Nothing
 * standing, it reads the page.
 */
export function roomLens(boxes: readonly StageBox[], surface: { readonly width: number; readonly height: number }, margin = ROOM_MARGIN): StageLens {
  const width = Math.max(1, surface.width), height = Math.max(1, surface.height)
  if (!boxes.length) return pageLens(height)
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity
  for (const box of boxes) {
    left = Math.min(left, box.x - box.width / 2)
    right = Math.max(right, box.x + box.width / 2)
    bottom = Math.min(bottom, box.y - box.height / 2)
    top = Math.max(top, box.y + box.height / 2)
  }
  const keep = Math.max(0, Math.min(0.45, margin))
  const tall = Math.max(top - bottom, (right - left) * (height / width), 1e-6) / (1 - 2 * keep)
  const distance = tall / (2 * Math.tan((STAGE_FOV * Math.PI) / 360))
  return { distance, x: (left + right) / 2, y: (bottom + top) / 2, unit: across(distance, height) }
}

/** Where a point of the world falls on the surface, in CSS pixels, and how
 *  many pixels one world unit is there (nearer is larger). */
export function onSurface(
  lens: StageLens,
  surface: { readonly width: number; readonly height: number },
  point: { readonly x: number; readonly y: number; readonly z: number },
): { readonly x: number; readonly y: number; readonly scale: number } {
  const nearer = lens.distance / Math.max(lens.distance * 1e-3, lens.distance - point.z)
  return {
    x: surface.width / 2 + ((point.x - lens.x) * nearer) / lens.unit,
    y: surface.height / 2 - ((point.y - lens.y) * nearer) / lens.unit,
    scale: nearer / lens.unit,
  }
}
