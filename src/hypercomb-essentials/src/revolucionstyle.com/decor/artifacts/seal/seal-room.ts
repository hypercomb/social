// revolucionstyle.com/decor/artifacts/seal/seal-room.ts
//
// WHAT A SEAL CAN SEE OF THE ROOM IT LIES IN (W2-DESK fix round), so that its
// tag lies only where it can be read: wholly on the surface, and clear of
// whatever else lies near it. A seal is told where it stands by its anchor
// (kit/scene.ts `DecorScene.anchor`), but not how close its neighbours lie
// (a box fitted to many lays them closer) nor whether the frame has stood it
// on a phone's spot by the edge of the screen. It can see both for itself:
// the room it is drawn in is the node it hangs from, and the things in that
// room and the camera that draws it hang from the same node.
//
// Read, never written: nothing here moves anything but the reading's own
// scratch point. Where the seal hangs in no room, or the room has no camera,
// or the surface's size cannot be read, the answer is the one that keeps the
// tag as it would be without this reading: seen, and clear.
//
// What counts as a neighbour is a thing standing in the room: every node the
// room holds but the seal's own, its camera and its lamps, read at its
// middle. The frame's own drawings (a setting's box) count too, at the
// room's middle, where no tag lies.

import type * as P from '@pixi/3d'

type Pixi3D = typeof import('@pixi/3d')

/** The surface a room is drawn on, in CSS pixels: what its camera's picture
 *  is fitted to. */
export type RoomSurface = () => { readonly width: number; readonly height: number } | null

/** The room a node hangs in: its topmost node, and which of that node's
 *  children the node hangs from (its own place in the room). Null for a
 *  node that hangs in no room. */
function roomOf(node: P.Container3D, p3d: Pixi3D): { readonly root: P.Container3D; readonly own: P.Container3D } | null {
  let own = node
  let up = node.parent as P.Container3D | null
  if (!up || !(up instanceof p3d.Container3D)) return null
  while (up.parent && up.parent instanceof p3d.Container3D) {
    own = up
    up = up.parent as P.Container3D
  }
  return { root: up, own }
}

/** What lights or draws the room rather than standing in it. */
const isRig = (child: unknown, p3d: Pixi3D): boolean =>
  (!!p3d.Camera3D && child instanceof p3d.Camera3D) || (!!p3d.Light && child instanceof p3d.Light)

/**
 * Where everything else standing in the room is, in `from`'s own units: the
 * middle of each thing the room holds but the node's own, its camera and its
 * lamps. Nothing where the node hangs in no room.
 */
export function roomNeighbours(from: P.Container3D, p3d: Pixi3D): readonly { readonly x: number; readonly y: number }[] {
  const room = roomOf(from, p3d)
  if (!room) return []
  const found: { x: number; y: number }[] = []
  const at = new p3d.Vector3()
  for (const child of room.root.children) {
    if (child === room.own || child.visible === false || isRig(child, p3d)) continue
    const thing = child as P.Container3D
    if (!(thing instanceof p3d.Container3D)) continue
    from.toLocal(thing.position, room.root, at)
    found.push({ x: at.x, y: at.y })
  }
  return found
}

/**
 * Whether every one of `corners` (points in `from`'s own units) is drawn on
 * the surface by the room's camera: a camera standing over the room and
 * looking straight down into it, as the stage stands it (its picture fitted
 * to the surface, its field of view upright). True where there is no room,
 * no camera or no surface to read.
 */
export function roomSeen(from: P.Container3D, corners: readonly { readonly x: number; readonly y: number }[], surface: RoomSurface, p3d: Pixi3D): boolean {
  const room = roomOf(from, p3d)
  const size = surface()
  if (!room || !size || !(size.width > 0 && size.height > 0) || !p3d.Camera3D) return true
  const camera = room.root.children.find(child => child instanceof p3d.Camera3D) as (P.Container3D & { fov?: number }) | undefined
  if (!camera || !(Number(camera.fov) > 0)) return true
  const reach = Math.tan((Number(camera.fov) * Math.PI) / 360)
  const aspect = size.width / size.height
  const at = new p3d.Vector3()
  for (const corner of corners) {
    from.toGlobal({ x: corner.x, y: corner.y, z: 0 }, at)
    room.root.toLocal(at, undefined, at)
    const away = camera.position.z - at.z
    if (!(away > 0)) return false
    const x = (at.x - camera.position.x) / (away * reach * aspect)
    const y = (at.y - camera.position.y) / (away * reach)
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return false
  }
  return true
}
