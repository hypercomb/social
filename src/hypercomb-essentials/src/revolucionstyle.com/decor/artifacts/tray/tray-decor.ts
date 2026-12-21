// revolucionstyle.com/decor/artifacts/tray/tray-decor.ts
//
// THE TRAY — a holder (W3-R09, documentation/journal-traits-and-units.md
// §3.6): a shallow dish with a rolled lip, open, that a few tools lie in,
// each where it can be taken up. One artifact (kit/decor.ts): it stands on
// its own, carries its own look, and depends on no other artifact.
//
// IT WAS THE PEN'S. The pen used to lie in a tan leather tray it drew under
// itself; that tray is this artifact now, and the pen lies bare. A pen, a
// cutter or a lighter rests in it because the tray LENDS IT A SEAT (contract
// version 5, `DecorSeat`), never because either knows the other: the frame
// brings the guest by its word and stands it in a seat, and the guest keeps
// its own tile, its own settings and its own presses.
//
// ITS PLACES. `places` cells of one kind (`place`): for TOOLS, each long
// enough for a pen with its cap laid beside it and half as wide, laid in a
// grid as near the tray's proportion as the count allows; for PENS, each
// what the pen's own tray was, a pen lying straight with its cap beside it,
// laid side by side in one column (tray-shape.ts). Each is a seat called `place-1`,
// `place-2`, … from the top left, its room the cell less a little, so what
// lies there is drawn as large as the cell allows and never smaller: what it
// holds is READABLE, and the tray grows with what it is asked to hold.
// Every guest lies on the floor by its underside (`by.z = -1`), facing as
// the tray faces. WHAT A PLACE TAKES is the tile's: `takes` is a line of
// words and roles (`tool cut light`), each word an artifact a place
// takes by its word and each role one it takes by its role; an empty line
// takes anything (`seatTakes` is the one reading of a seat).
//
// WHAT IT LOOKS LIKE (art direction, the daylight desk; jwize 2026-12-08:
// light, businesslike). The lip is tan leather, rolled; the floor is lined
// with leather, cedar or paper (`lining`). A label the tile gives it is
// written on a paper slip tucked under the front of its lip, in the look's
// label type and loud ink. Under it a contact shadow falls away from the
// look's key, soft, in the look's shadow colour, never black.
//
// IT IS NOT A CONTROL. A press on it means nothing but the press: what lies
// in it reads its own presses. It is not carried off; it stays where the
// room set it, and nothing in it loops or moves unasked.
//
// EVERY COLOUR IS THE LOOK'S, as the room has it (`DecorScene.look`).

import type * as P from '@pixi/3d'
import {
  DECOR_ROLES,
  decorProps,
  type DecorArtifactV2,
  type DecorContext,
  type DecorInstance,
  type DecorPropsOf,
  type DecorPropsSchema,
  type DecorRole,
  type DecorSeat,
} from '../../kit/decor.js'
import { blankCanvas, canvasTexture, type Ctx2D } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import { flatQuad } from '../../kit/parts/flat-quad.js'
import { letterCount } from '../../kit/parts/letters.js'
import { paintPaperStock } from '../../kit/parts/paper-stock.js'
import type { DecorScene } from '../../kit/scene.js'
import { KEY_FROM, LOOK, MAP_DATA, TYPE, fontOf, toNumber, type Look, type Tier } from '../../look/journal-look.js'
import { makeContactShadow, shadowFall } from '../../look/light.js'
import { makeMaterial, materialSupport, type MadeMaterial, type MaterialSupport } from '../../look/materials.js'
import { TRAY_MEASURES, TRAY_PLACE_KINDS, TRAY_PLACES_MOST, trayArrays, trayLayout, type ShapeArrays, type TrayLayout } from './tray-shape.js'
import { TRAY_KEYS, trayEnglish } from './tray-words.js'

// ── what it varies by ─────────────────────────────────────────────────

/** What its floor is lined with. */
export const TRAY_LININGS = Object.freeze(['leather', 'cedar', 'paper'] as const)
export type TrayLining = (typeof TRAY_LININGS)[number]

/** What its places take as it comes: the room's tools (W3-R09, Option A),
 *  by the words they are offered under: the pen by its role, the cutter
 *  (`cut`), the lighter (`light`), the ashtray, and the glass (`pairing`). */
export const TRAY_TAKES = 'tool cut light ashtray pairing'

/**
 * The tray's props, kept on its own tile (kit/settings/):
 *
 *   places  how many things it holds, 1 to 24
 *   place   what kind of place: for tools, or for pens (a pen's own tray)
 *   lining  what its floor is lined with
 *   label   words on the slip under its lip; none, no slip
 *   takes   what its places take: words and roles; empty, anything
 */
export const TRAY_SCHEMA = {
  places: { kind: 'number', default: 4, min: 1, max: TRAY_PLACES_MOST },
  place: { kind: 'choice', default: 'tool', options: TRAY_PLACE_KINDS },
  lining: { kind: 'choice', default: 'leather', options: TRAY_LININGS },
  label: { kind: 'text', default: '', max: 32, oneLine: true, cut: true },
  takes: { kind: 'text', default: TRAY_TAKES, max: 160, oneLine: true, cut: true },
} as const satisfies DecorPropsSchema

export type TrayProps = DecorPropsOf<typeof TRAY_SCHEMA>

/** How it likes to be looked at: straight down, as the desk is. */
export const TRAY_REST = Object.freeze({ yaw: 0, pitch: 0, sway: 0 })

/** The tier its leather's grain is painted at, for each tier it is drawn at:
 *  the finest costs four times as long to paint, and the grain still reads. */
export const TRAY_TIER: Readonly<Record<Tier, Tier>> = Object.freeze({ high: 'mid', mid: 'mid', low: 'low' })

/** What each lining is made of, as the look's presets name it. */
const LINING_MATERIAL: Readonly<Record<TrayLining, { readonly name: 'leather' | 'wood' | 'paper'; readonly tint: string }>> = Object.freeze({
  leather: { name: 'leather', tint: 'tan' },
  cedar: { name: 'wood', tint: 'pale' },
  paper: { name: 'paper', tint: 'fibre' },
})

// ── its seats ─────────────────────────────────────────────────────────

const WORD = /^[a-z][a-z0-9-]*$/

// SHARED-PART DEBT (D-40): this reading of a takes line is the box's and
// the drawer's word for word. Its one home is beside `seatTakes` in
// kit/decor.ts (asked of the kit's owner in W3-R09's integrator notes);
// when it lands there, the three copies are deleted.
/** What a place takes, read from a line of words and roles: a role
 *  (`tool`) is taken by its role, anything else by its word. Nothing
 *  readable, anything. */
export function trayTakes(line: string): Pick<DecorSeat, 'words' | 'roles'> {
  const tokens = [...new Set(String(line ?? '').toLowerCase().split(/[\s,;]+/).filter(token => WORD.test(token)))]
  const roles = tokens.filter(token => (DECOR_ROLES as readonly string[]).includes(token)) as DecorRole[]
  const words = tokens.filter(token => !(DECOR_ROLES as readonly string[]).includes(token))
  return { ...(words.length ? { words } : {}), ...(roles.length ? { roles } : {}) }
}

/** Every place, as a seat: where it is from the node (whose middle is
 *  `centre` of the tray's own frame), its room, and what it takes. */
export function traySeats(layout: TrayLayout, takes: string, centre: { readonly x: number; readonly y: number; readonly z: number }): DecorSeat[] {
  const { cell, gap } = TRAY_MEASURES[layout.place]
  const room = { x: cell.x - gap, y: cell.y - gap }
  const taking = trayTakes(takes)
  return layout.cells.map((cell, index) => ({
    name: `place-${index + 1}`,
    at: { x: cell.x - centre.x, y: cell.y - centre.y, z: -centre.z },
    room,
    by: { z: -1 },
    ...taking,
  }))
}

// ── its label ─────────────────────────────────────────────────────────

/** The slip a label is written on: how tall, as a part of the tray's length
 *  within bounds; how much of it is tucked under the lip; how large its
 *  words are on it; the room either side of them; and how fine it is painted. */
export const TRAY_SLIP = Object.freeze({ share: 0.085, least: 2.4, most: 4.4, tuck: 0.2, letter: 0.46, pad: 1.1, widest: 0.8, px: 96, pxMost: 1024 })

// SHARED-PART DEBT (D-40): this slip is the box's painted again. Its one
// home is the kit's tag or card (kit/parts/tag, W3-R03), asked for in
// W3-R09's integrator notes; when it lands, this painter is deleted.

/** The slip for a label on a tray `length` long: its size, and its picture
 *  where a canvas can be painted. */
export function traySlip(label: string, look: Look, length: number): { readonly wide: number; readonly tall: number; readonly canvas: HTMLCanvasElement | null } | null {
  const text = label.trim()
  if (!text) return null
  const tall = Math.max(TRAY_SLIP.least, Math.min(TRAY_SLIP.most, length * TRAY_SLIP.share))
  const widest = length * TRAY_SLIP.widest
  let H: number = TRAY_SLIP.px
  const made = blankCanvas(1, H)
  const ctx = made.ctx as Ctx2D | null
  const fontAt = (px: number): string => fontOf('label', px / TYPE.label.size)
  let textWide: number
  if (ctx) {
    ctx.font = fontAt(H * TRAY_SLIP.letter)
    textWide = (ctx.measureText(text).width / H) * tall
  } else {
    textWide = letterCount(text) * 0.55 * TRAY_SLIP.letter * tall
  }
  const wide = Math.min(widest, textWide + TRAY_SLIP.pad * tall)
  if (!ctx) return { wide, tall, canvas: null }
  let W = Math.round((H * wide) / tall)
  if (W > TRAY_SLIP.pxMost) { H = Math.max(24, Math.round((H * TRAY_SLIP.pxMost) / W)); W = TRAY_SLIP.pxMost }
  made.canvas.width = W
  made.canvas.height = H
  paintPaperStock(ctx, W, H, { tint: look.plate, flecks: true, seed: letterCount(text), worn: 0.2 })
  const inset = Math.max(2, H * 0.08)
  ctx.strokeStyle = look.hairline
  ctx.lineWidth = Math.max(1, H * 0.02)
  ctx.strokeRect(inset, inset, W - 2 * inset, H - 2 * inset)
  let px = H * TRAY_SLIP.letter
  ctx.font = fontAt(px)
  const room = W - 2 * inset - H * 0.3
  const measured = ctx.measureText(text).width
  if (measured > room && measured > 0) { px *= room / measured; ctx.font = fontAt(px) }
  ctx.fillStyle = look.inkLoud
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // Written in the middle of what shows of it, below what is tucked under.
  ctx.fillText(text, W / 2, H * (0.5 + TRAY_SLIP.tuck / 2) + px * 0.04)
  return { wide, tall, canvas: made.canvas }
}

// ── making it ─────────────────────────────────────────────────────────

const NEUTRAL = (): number => toNumber(MAP_DATA.full)
/** Where a shadow or a slip lies: a breath above the desk. */
const ON_DESK = 0.02
/** Room left round it for its shadow. */
const SHADOW_ROOM = 0.6

/** Where it stands, as far as what it is made of goes. */
interface Placement {
  readonly look: Look
  readonly tier: Tier
  readonly support: MaterialSupport
}

/** One making of everything the tray draws. */
interface Built {
  readonly body: P.Container3D
  readonly owned: Owned
  readonly layout: TrayLayout
  readonly centre: { readonly x: number; readonly y: number; readonly z: number }
  readonly extent: { readonly x: number; readonly y: number; readonly z: number }
  readonly slip: P.Mesh3D | null
}

function build(context: DecorContext, props: TrayProps, placement: Placement): Built {
  const { pixi, p3d } = context
  const { look, tier, support } = placement
  const owned = new Owned()
  const layout = trayLayout(props.places, props.place)
  const measure = TRAY_MEASURES[layout.place]
  const body = new p3d.Container3D()
  body.label = 'journal:tray'
  try {
    const mesh = (arrays: ShapeArrays, material: P.BaseMaterial3D, label: string): P.Mesh3D => {
      const geometry = owned.thing(new p3d.Geometry3D(arrays))
      const made = new p3d.Mesh3D({ geometry, material, parent: body, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
      made.label = `journal:tray:${label}`
      return made
    }
    const arcs = tier === 'high' ? 8 : tier === 'mid' ? 6 : 3
    const shapes = trayArrays(layout.length, layout.width, arcs, layout.place)
    const leather: MadeMaterial = owned.thing(makeMaterial(context, 'leather', { tint: 'tan', support, tier: TRAY_TIER[tier], repeat: [1, 1] }))
    const lining = LINING_MATERIAL[props.lining]
    const floor: MadeMaterial = lining.name === 'leather'
      ? leather
      : owned.thing(makeMaterial(context, lining.name, { tint: lining.tint, support, tier: TRAY_TIER[tier], repeat: [1, 1] }))
    mesh(shapes.rim, leather.material, 'lip')
    mesh(shapes.floor, floor.material, 'floor')

    // Its shadow, on the desk it stands on.
    const under = owned.thing(makeContactShadow(context, { look, fall: height => shadowFall(KEY_FROM, height) }, {
      width: layout.length, depth: layout.width, lift: measure.below + measure.above, level: 'contact', round: false, tier,
    }))
    under.node.position.set(0, 0, -measure.below + ON_DESK / 2)
    body.addChild(under.node)

    // Its label, on a slip tucked under the front of its lip.
    const slipped = traySlip(props.label, look, layout.length)
    let slip: P.Mesh3D | null = null
    if (slipped) {
      const picture = slipped.canvas ? owned.texture(canvasTexture({ pixi }, slipped.canvas, { repeat: false, anisotropy: Math.min(4, support.anisotropy) })) : undefined
      const paper = owned.thing(new p3d.PhongMaterial({
        label: 'journal:tray:slip',
        baseColor: picture ? NEUTRAL() : toNumber(look.plate),
        ...(picture ? { baseColorTexture: picture } : {}),
        specularColor: NEUTRAL(), shininess: 6, specularStrength: 0.06,
      }))
      slip = mesh(flatQuad(slipped.wide, slipped.tall), paper, 'slip')
      slip.position.set(0, -layout.width / 2 - slipped.tall / 2 + slipped.tall * TRAY_SLIP.tuck, -measure.below + ON_DESK)
    }
    const overhang = slipped ? slipped.tall * (1 - TRAY_SLIP.tuck) : 0
    const centre = { x: 0, y: -overhang / 2, z: (measure.above - measure.below) / 2 }
    const extent = {
      x: layout.length + 2 * SHADOW_ROOM,
      y: layout.width + overhang + 2 * SHADOW_ROOM,
      z: measure.above + measure.below,
    }
    body.position.set(-centre.x, -centre.y, -centre.z)
    return { body, owned, layout, centre, extent, slip }
  } catch (error) {
    owned.release(body)
    throw error
  }
}

/** Where it stands now, as far as what it is made of goes. */
function placementOf(scene: DecorScene | undefined, support: MaterialSupport): Placement {
  return { look: scene?.look ?? LOOK, tier: scene?.tier ?? 'high', support }
}

/** The tray, made: a decoration, and what more a harness may ask of it. */
export interface TrayInstance extends DecorInstance<TrayProps> {
  /** How its places lie now. */
  readonly layout: TrayLayout
  readonly seats: readonly DecorSeat[]
  /** Which of its places hold something now, by seat, with the guest's word. */
  readonly holding: ReadonlyMap<string, string>
  /** Show other props: its schema has fields, so it always has this. */
  set(props: Partial<TrayProps>): void
}

/** Make one tray. Exported for the frames and harnesses that ask more of it. */
export function makeTray(context: DecorContext, given?: Partial<TrayProps>): TrayInstance {
  const scene = context.scene
  const support = materialSupport(context)
  let props: TrayProps = decorProps(TRAY_SCHEMA, given).props
  let placement = placementOf(scene, support)
  const node = new context.p3d.Container3D()
  node.label = 'journal:tray:node'
  let built = build(context, props, placement)
  node.addChild(built.body)
  let seats = traySeats(built.layout, props.takes, built.centre)
  const holding = new Map<string, string>()
  let gone = false

  const rebuild = (): void => {
    const next = build(context, props, placement)
    const was = built
    built = next
    node.addChild(next.body)
    was.owned.release(was.body)
  }
  const reseat = (): void => {
    seats = traySeats(built.layout, props.takes, built.centre)
    // A guest whose place is gone is stood back in the room by the frame.
    for (const name of [...holding.keys()]) if (!seats.some(seat => seat.name === name)) holding.delete(name)
  }

  const stop = scene?.watch(() => {
    if (gone) return
    const next = placementOf(scene, support)
    if (next.look === placement.look && next.tier === placement.tier) return
    placement = next
    rebuild()
    reseat()
  })

  const instance: TrayInstance = {
    node,
    get extent() { return built.extent },
    rest: TRAY_REST,
    portable: false,
    get layout() { return built.layout },
    get seats() { return seats },
    get holding() { return holding },
    get showing() { return props },
    acts: [],

    update(): void { /* nothing in it moves unasked */ },

    seated(seat: string, guest: string | null): void {
      if (gone || !seats.some(one => one.name === seat)) return
      if (guest) holding.set(seat, guest)
      else holding.delete(seat)
    },

    set(next: Partial<TrayProps>): void {
      if (gone) return
      const was = props
      props = decorProps(TRAY_SCHEMA, { ...props, ...next }).props
      if (props.places !== was.places || props.place !== was.place || props.lining !== was.lining || props.label !== was.label) rebuild()
      reseat()
    },

    dispose(): void {
      if (gone) return
      gone = true
      stop?.()
      holding.clear()
      built.owned.release(built.body)
      try { node.destroy({ children: true }) } catch { /* already gone */ }
    },
  }
  return instance
}

export const trayDecor: DecorArtifactV2<typeof TRAY_SCHEMA> = {
  name: 'tray',
  label: trayEnglish(TRAY_KEYS.label),
  labelKey: TRAY_KEYS.label,
  hint: trayEnglish(TRAY_KEYS.hint),
  hintKey: TRAY_KEYS.hint,
  // A holder stands where a prop stands; the contract has no holder role (W3-R09).
  role: 'prop',
  schema: TRAY_SCHEMA,
  // Its picture for the wall: as it stands, at once.
  still: { at: 1 },
  make: (context, props) => makeTray(context, props),
}
