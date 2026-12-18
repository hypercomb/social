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

import { DECOR_SHELF, anchorHolds, type DecorAnchor, type DecorAnchorName, type DecorAnchors, type DecorPoint, type DecorRole } from '../kit/decor.js'

/** World units in a metre. The world unit is the one the stage has always
 *  drawn in; see the head of this file. */
export const WORLD_PER_METRE = 128

/** The camera's field of view, top to bottom, in degrees. */
export const STAGE_FOV = 32

/** How far back the camera stands to read the page, in metres: 100 world
 *  units, as it always has. */
export const PAGE_DISTANCE_METRES = 0.78125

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
export function anchorWidth(anchor: DecorAnchor, extent: { readonly x: number; readonly y: number }): number {
  return Math.min(anchor.room.x, anchor.room.y * (extent.x / extent.y))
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
