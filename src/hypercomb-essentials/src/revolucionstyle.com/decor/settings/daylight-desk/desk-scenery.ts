// revolucionstyle.com/decor/settings/daylight-desk/desk-scenery.ts
//
// WHAT THE DAYLIGHT DESK DRAWS OF ITSELF: the box at the foot of the page,
// where every object that is not set out waits until it is reached for
// (D-27). An open box of cedar, walled all round, its walls rounded along
// their tops, and lined with paper, so what lies in it lies on something
// pale and its own shadow shows. Under it is a contact shadow that falls
// away from the key, as under everything that rests (look/light.ts
// `makeContactShadow`): soft, in the look's shadow colour, never black.
// The walls are wood against a paper lining, rounded along their tops, so it
// reads as a box with sides and not as a board. A shadow the walls threw on
// the lining was tried (W1-19, fix round 1): the kit's contact shadow is
// carried away from what casts it by its lift, so a wall's came out as a
// separate grey bar a few millimetres off the wall, and it was taken out.
//
// The box is built lying along x, its grain along its length. It is never
// turned: what lies in it lies in rows the stage lays along x.
//
// WHEN NOTHING WAITS IN IT, ITS LID IS DOWN (W2-DESK; Milestone 1, layout B:
// the set-out desk showed an empty box): a board of the same cedar laid on
// its walls, a hair wider than the box all round, so it reads as a closed
// cigar box and not as an empty tray. THE LID FOLLOWS THE ROOM (W2-DESK fix
// round, from its judges: it was decided once, when the room was made): the
// box reads, as the room steps, whether anything lies in it or is carried
// over it; the lid is lifted off as soon as something does, stays off while
// anything lies there, and is laid back down when the box is empty. It is
// LIFTED OFF, NOT SWUNG OPEN on a hinge: the stage's camera looks straight
// down on the desk, and a lid standing open on its back edge was drawn over
// what stands above the box (the first capture of this round: it covered
// the foot of the ashtray in the full desk). It rises a little and is gone,
// softly, and at once where less motion is asked for (the scenery is lent
// no scene handle, so it asks the page, `prefers-reduced-motion`).
//
// A BOX THE CAMERA DOES NOT TAKE IN WHOLE IS NOT DRAWN (W2-DESK fix round,
// from its judges: on a phone, where the frame spots everything on the page
// and the room's camera is aimed at the page, the box showed as a sliver of
// its rim along the screen's foot). The room's camera hangs in the room the
// box does, and the box asks it, as the room steps, whether all four of its
// corners are on the surface.
//
// IT IS BROUGHT ONLY WHEN A ROOM IS MADE (daylight-desk.ts
// `readyDaylightDesk`), so a hive that never opens the journal never loads
// the materials it is made of. It asks nothing of the stage but the
// libraries it is lent; the device is read by the materials kit itself.
//
// Everything is in the world's own unit (stage/stage-room.ts
// `WORLD_PER_METRE`), the room's middle at the origin, as the stage hangs
// scenery under its room.

import type * as P from '@pixi/3d'
import type { DecorContext, DecorScenery, DecorSettingRecord } from '../../kit/decor.js'
import {
  contactShadowLayers, lightRig, makeContactShadow,
  type ContactShadow, type ContactShadowOptions, type LightRig,
} from '../../look/light.js'
import { makeMaterial, type MadeMaterial } from '../../look/materials.js'
import { WORLD_PER_METRE } from '../../stage/stage-room.js'
import type { DeskTray } from './daylight-desk.js'

type Pixi3D = typeof import('@pixi/3d')

/** Whether the page asks for less motion. */
const lessMotion = (): boolean => {
  try { return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

/** The floor's thickness under the lining, in metres. */
export const TRAY_FLOOR_THICKNESS = 0.004
/** The lining's thickness, in metres: a sheet of paper laid on the floor. */
export const TRAY_LINING_THICKNESS = 0.0012
/** Which wood the box is made of (look/journal-look.ts `MATERIAL_TINT.wood`):
 *  the warm brown of a cigar box's cedar. */
export const TRAY_WOOD = 'honey'
/** What it is lined with (`MATERIAL_TINT.paper`): pale, warm paper. */
export const TRAY_LINING = 'fibre'
/** How thick the lid is, in metres, and how far it stands out past the
 *  walls all round. */
export const TRAY_LID_THICKNESS = 0.005
export const TRAY_LID_OVERHANG = 0.001
/** How far the lid rises off the box as it is lifted off, in metres,
 *  before it is gone; and how far through its lifting it is gone. */
export const TRAY_LID_LIFT = 0.02
const LID_GONE = 0.6
/** How quickly it swings: most of the way in three of these, in seconds. */
const LID_EASE = 0.1
/** How near the box, in metres, a thing carried over it lifts the lid. */
const LID_NEAR = 0.06
/** How far off the desk, in metres, a thing stands when it is carried (the
 *  stage raises what it carries): higher than this, it is in the hand. */
const LID_RAISED = 0.01
/** How many times the wood's picture repeats along a piece, and across. */
const GRAIN_REPEAT: readonly [number, number] = [3, 1]
/** The seed the wood's grain is painted with: the same box each time. */
const GRAIN_SEED = 19

/**
 * The pieces a box is made of, in metres, laid along x from its middle, its
 * lining's top at z = 0: the floor and the lining, the four walls (the two
 * long ones the whole length, the two short ones between them), and the four
 * lips that round the walls' tops. A lip is a capsule along its wall's top:
 * `long` is its WHOLE length, rounded ends and all (a @pixi/3d
 * CapsuleGeometry's `height`), so each lip ends exactly at the box's outside
 * and the four meet in a closed, rounded corner. Pure, so the spec can
 * measure it without a library.
 */
export interface TrayPiece {
  readonly kind: 'floor' | 'lining' | 'wall' | 'lip' | 'lid'
  /** Its middle, from the box's middle. */
  readonly x: number
  readonly y: number
  readonly z: number
  /** Along x, across (y) and up (z): a slab's size; a lip's whole length,
   *  and its thickness twice over. */
  readonly long: number
  readonly across: number
  readonly tall: number
  /** A wall or a lip that runs across the box (along y), not along it. */
  readonly crosswise: boolean
}

export function trayPieces(tray: Pick<DeskTray, 'length' | 'width' | 'wall' | 'thickness' | 'shut'>): TrayPiece[] {
  const length = Math.max(0, tray.length), width = Math.max(0, tray.width)
  const t = Math.max(0, Math.min(tray.thickness, length / 2, width / 2))
  const r = t / 2
  const top = Math.max(0, tray.wall)
  const bottom = -TRAY_LINING_THICKNESS - TRAY_FLOOR_THICKNESS
  const wallTall = top - bottom
  const wallZ = (top + bottom) / 2
  const innerLong = Math.max(0, length - 2 * t), innerWide = Math.max(0, width - 2 * t)
  const sideY = width / 2 - r, endX = length / 2 - r
  const pieces: TrayPiece[] = [
    { kind: 'floor', x: 0, y: 0, z: -TRAY_LINING_THICKNESS - TRAY_FLOOR_THICKNESS / 2, long: length, across: width, tall: TRAY_FLOOR_THICKNESS, crosswise: false },
    { kind: 'lining', x: 0, y: 0, z: -TRAY_LINING_THICKNESS / 2, long: innerLong, across: innerWide, tall: TRAY_LINING_THICKNESS, crosswise: false },
    // The long walls, front and back, the whole length.
    { kind: 'wall', x: 0, y: sideY, z: wallZ, long: length, across: t, tall: wallTall, crosswise: false },
    { kind: 'wall', x: 0, y: -sideY, z: wallZ, long: length, across: t, tall: wallTall, crosswise: false },
    // The short walls, between them.
    { kind: 'wall', x: endX, y: 0, z: wallZ, long: t, across: innerWide, tall: wallTall, crosswise: true },
    { kind: 'wall', x: -endX, y: 0, z: wallZ, long: t, across: innerWide, tall: wallTall, crosswise: true },
    // The lips: each rounded end centred on a corner, reaching the outside.
    { kind: 'lip', x: 0, y: sideY, z: top, long: length, across: t, tall: t, crosswise: false },
    { kind: 'lip', x: 0, y: -sideY, z: top, long: length, across: t, tall: t, crosswise: false },
    { kind: 'lip', x: endX, y: 0, z: top, long: width, across: t, tall: t, crosswise: true },
    { kind: 'lip', x: -endX, y: 0, z: top, long: width, across: t, tall: t, crosswise: true },
  ]
  // Shut: the lid lies on the lips, over the whole box and a hair past it.
  if (tray.shut) {
    pieces.push({
      kind: 'lid', x: 0, y: 0, z: top + r + TRAY_LID_THICKNESS / 2,
      long: length + 2 * TRAY_LID_OVERHANG, across: width + 2 * TRAY_LID_OVERHANG, tall: TRAY_LID_THICKNESS, crosswise: false,
    })
  }
  return pieces
}

/** How high the box stands off the desk, in metres: its walls' lips. */
const trayHeight = (tray: Pick<DeskTray, 'wall' | 'thickness' | 'shut'>): number =>
  TRAY_FLOOR_THICKNESS + TRAY_LINING_THICKNESS + Math.max(0, tray.wall) + Math.max(0, tray.thickness) / 2 + (tray.shut ? TRAY_LID_THICKNESS : 0)

const trayShadowOptions = (width: number, depth: number, lift: number): ContactShadowOptions =>
  ({ width, depth, lift, level: 'contact', round: false })

/**
 * The footprint the box's shadow is asked for, `wide` across the screen and
 * `tall` up it, in the caller's unit. The light kit softens a shadow by its
 * narrow side and lays its penumbra over most of the footprint
 * (look/light.ts `contactShadowLayers`), so a long, narrow box's shadow
 * spills past its sides and stops short of its ends: the box would rest on
 * nothing at either end. The long side is asked for longer, until the
 * shadow reaches past the ends as far as it does past the sides; the narrow
 * side is asked for as it is. Read off the kit's own layers, so it follows
 * the kit if the kit's shadows change.
 */
export function trayShadowFootprint(rig: Pick<LightRig, 'fall'>, wide: number, tall: number, lift: number): { width: number; depth: number } {
  if (!(wide > 0 && tall > 0) || wide === tall) return { width: wide, depth: tall }
  const longIsWide = wide > tall
  const long = longIsWide ? wide : tall, narrow = longIsWide ? tall : wide
  // Each layer, the whole of it, along the long side and across it.
  const reach = (asked: number): { along: number; across: number } => {
    const layers = contactShadowLayers(rig, trayShadowOptions(longIsWide ? asked : narrow, longIsWide ? narrow : asked, lift))
    return {
      along: Math.max(0, ...layers.map(layer => longIsWide ? layer.width : layer.depth)),
      across: Math.max(0, ...layers.map(layer => longIsWide ? layer.depth : layer.width)),
    }
  }
  const at = reach(long), further = reach(long + narrow)
  const slope = (further.along - at.along) / narrow
  if (!(slope > 0)) return { width: wide, depth: tall }
  const spill = at.across - narrow
  const asked = Math.max(long, long + (long + spill - at.along) / slope)
  return longIsWide ? { width: asked, depth: tall } : { width: wide, depth: asked }
}

/** The box, made: a scenery, and what it holds in memory (its wood's and
 *  its lining's pictures and its shadow's masks), for the bench's counts. */
export type DeskScenery = DecorScenery & { readonly textureBytes: number }

/**
 * Make the box of one arrangement (`tray`) in a room lit as `room` is. The
 * node holds the box and its shadows; `dispose` lets every geometry,
 * material, picture and mask go, and a second call does nothing.
 */
export function makeDeskScenery(context: DecorContext, tray: DeskTray, room: DecorSettingRecord): DeskScenery {
  const { p3d } = context
  const u = WORLD_PER_METRE
  const node = new p3d.Container3D()
  node.label = 'daylight-desk:shelf'
  const owned: { destroy(): void }[] = []
  const shadows: ContactShadow[] = []
  const made: MadeMaterial[] = []
  let gone = false
  let lid: P.Container3D | null = null
  let lidRests = 0
  /** The lid as far as it is lifted, 0 (down) to 1 (off). */
  const lift = (open: number): void => {
    if (!lid) return
    lid.position.z = lidRests + open * TRAY_LID_LIFT * WORLD_PER_METRE
    lid.visible = open < LID_GONE
  }

  const dispose = (): void => {
    if (gone) return
    gone = true
    try { node.destroy({ children: true }) } catch { /* already gone */ }
    for (const thing of owned) { try { thing.destroy() } catch { /* already gone */ } }
    for (const material of made) { try { material.destroy() } catch { /* already gone */ } }
    for (const shadow of shadows) { try { shadow.destroy() } catch { /* already gone */ } }
  }

  try {
    const rig = lightRig(room)
    const wood = makeMaterial(context, 'wood', { tint: TRAY_WOOD, repeat: GRAIN_REPEAT, seed: GRAIN_SEED })
    made.push(wood)
    const lining = makeMaterial(context, 'paper', { tint: TRAY_LINING, seed: GRAIN_SEED })
    made.push(lining)

    // The box's shadow first, so it is drawn behind it. Its footprint is
    // the box's, its long side asked for long enough to reach past the
    // ends (`trayShadowFootprint`); it stands off the desk by the box's own
    // height, and lies just under its floor.
    const height = trayHeight(tray) * u
    const footprint = trayShadowFootprint(rig, tray.length * u, tray.width * u, height)
    const under = makeContactShadow(context, rig, trayShadowOptions(footprint.width, footprint.depth, height))
    shadows.push(under)
    under.node.position.set(tray.at.x * u, tray.at.y * u, (tray.at.z - TRAY_LINING_THICKNESS - TRAY_FLOOR_THICKNESS - 0.0005) * u)
    node.addChild(under.node)

    // The box itself, its lining's top at the tray's z.
    const body = new p3d.Container3D()
    body.label = 'daylight-desk:tray'
    body.position.set(tray.at.x * u, tray.at.y * u, tray.at.z * u)
    node.addChild(body)

    // The lid, on the box's lips, shut or lifted off.
    const pieces = trayPieces({ ...tray, shut: true })
    const lidPiece = pieces.find(piece => piece.kind === 'lid')!
    lid = new p3d.Container3D()
    lid.label = 'daylight-desk:lid'
    lidRests = (lidPiece.z - lidPiece.tall / 2) * u
    lid.position.set(0, 0, lidRests)
    body.addChild(lid)
    for (const piece of pieces) {
      let geometry: P.Geometry3D
      if (piece.kind === 'lip') {
        // A capsule stands along y; a lip along the box is laid down. Its
        // height is its whole length, rounded ends and all.
        geometry = new p3d.CapsuleGeometry({ radius: (piece.across / 2) * u, height: piece.long * u, radialSegments: 12, heightSegments: 1 })
      } else {
        geometry = new p3d.CubeGeometry({ width: piece.long * u, height: piece.across * u, depth: piece.tall * u })
      }
      owned.push(geometry)
      const material = piece.kind === 'lining' ? lining.material : wood.material
      const onLid = piece.kind === 'lid'
      const mesh = new p3d.Mesh3D({ geometry, material, parent: onLid ? lid : body, castShadow: false, receiveShadow: false })
      mesh.eventMode = 'none'
      if (onLid) mesh.position.set(0, 0, (piece.tall / 2) * u)
      else mesh.position.set(piece.x * u, piece.y * u, piece.z * u)
      if (piece.kind === 'lip' && !piece.crosswise) mesh.rotation.z = Math.PI / 2
    }

  } catch (error) {
    dispose()
    throw error
  }

  // Shut as it was asked for, until the room says otherwise.
  let open = tray.shut ? 0 : 1
  let settled = false
  lift(open)

  const textureBytes = made.reduce((sum, material) => sum + material.textureBytes, 0) + shadows.reduce((sum, shadow) => sum + shadow.textureBytes, 0)
  return {
    node,
    textureBytes,
    // Nothing in the box moves of itself but its lid, as the room changes
    // round it; and it is drawn only where it is seen whole.
    update(seconds: number): void {
      if (gone) return
      const want = boxWanted(node, tray, p3d) ? 1 : 0
      open = !settled || lessMotion() ? want : open + (want - open) * (1 - Math.exp(-Math.max(0, seconds) / LID_EASE))
      if (Math.abs(open - want) < 1e-3) open = want
      settled = true
      lift(open)
      node.visible = boxSeen(node, tray, context, p3d)
    },
    dispose,
  }
}

/** The things standing in the room a scenery hangs in: every node the room
 *  holds but the scenery's own, its camera and its lamps. */
function standing(node: P.Container3D, p3d: Pixi3D): P.Container3D[] {
  const root = node.parent as P.Container3D | null
  if (!root) return []
  return root.children.filter(child => child !== node && child.visible !== false
    && !(p3d.Camera3D && child instanceof p3d.Camera3D) && !(p3d.Light && child instanceof p3d.Light)) as P.Container3D[]
}

/** Whether the box's lid is wanted open: something lies in it, or is
 *  carried over it or near it. Read off where the room stands each thing. */
export function boxWanted(node: P.Container3D, tray: DeskTray, p3d: Pixi3D): boolean {
  const u = WORLD_PER_METRE
  const x = Math.max(0, tray.length / 2 - tray.thickness), y = Math.max(0, tray.width / 2 - tray.thickness)
  for (const thing of standing(node, p3d)) {
    const at = thing.position
    const raised = at.z / u > tray.at.z + LID_RAISED
    const reach = raised ? LID_NEAR : 0
    if (Math.abs(at.x / u - tray.at.x) <= x + reach && Math.abs(at.y / u - tray.at.y) <= y + reach) return true
  }
  return false
}

/** Whether the room's camera draws the whole box on the surface: all four
 *  of its top corners. True where there is no camera, no surface to read,
 *  or no room. */
export function boxSeen(node: P.Container3D, tray: DeskTray, context: Pick<DecorContext, 'renderer'>, p3d: Pixi3D): boolean {
  const root = node.parent as P.Container3D | null
  const screen = (context.renderer as { screen?: { width: number; height: number } } | null | undefined)?.screen
  if (!root || !screen || !(screen.width > 0 && screen.height > 0) || !p3d.Camera3D) return true
  const camera = root.children.find(child => child instanceof p3d.Camera3D) as (P.Container3D & { fov?: number }) | undefined
  if (!camera || !(Number(camera.fov) > 0)) return true
  const u = WORLD_PER_METRE
  const reach = Math.tan((Number(camera.fov) * Math.PI) / 360)
  const aspect = screen.width / screen.height
  const z = (tray.at.z + tray.wall) * u
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const px = (tray.at.x + (sx * tray.length) / 2) * u, py = (tray.at.y + (sy * tray.width) / 2) * u
    const away = camera.position.z - z
    if (!(away > 0)) return false
    if (Math.abs((px - camera.position.x) / (away * reach * aspect)) > 1 || Math.abs((py - camera.position.y) / (away * reach)) > 1) return false
  }
  return true
}
