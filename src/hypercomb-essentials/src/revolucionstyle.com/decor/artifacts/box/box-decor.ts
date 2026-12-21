// revolucionstyle.com/decor/artifacts/box/box-decor.ts
//
// THE BOX — a holder (W3-R09, documentation/journal-traits-and-units.md
// §3.6): a lined wooden box with a lid, that small things of one kind lie in
// (the seals, the cigars). One artifact (kit/decor.ts): it stands on its
// own, carries its own look, and depends on no other artifact.
//
// It is the room's box made its own artifact: the box the daylight desk
// drew of itself at the foot of the page (settings/daylight-desk, until its
// own package moves to this one), so a room that wants a box names it, as it
// names anything, and two rooms never draw two boxes their own two ways.
//
// ITS PLACES. `places` places of one kind (`place`, box-shape.ts): LABELLED,
// a square with a band of lining under it where the name what lies there
// wears lies whole (the seal box, as it comes); SQUARE, filled; LONG, a
// cigar's length, room for a lancero and a gordo at their own size. They
// lie in `rows` rows (0: as near a square box as the count allows), with
// low dividers between them. Each is a seat called `place-1`, `place-2`, …
// from the top left, its room drawn as large as the place allows and never
// smaller: what it holds is READABLE, and the box grows with what it is
// asked to hold. Every guest lies on the lining by its underside
// (`by.z = -1`), facing as the box faces. WHAT A PLACE TAKES is the tile's:
// `takes` is a line of words and roles (`seal`), each word an artifact a
// place takes by its word and each role one it takes by its role; an empty
// line takes anything.
//
// ITS LID (`lid`). The room's camera looks straight down on the desk, and a
// lid standing open on its back edge is drawn over whatever stands above
// the box (the daylight desk found so, W1-19): so a lid that LIFTS rises a
// little and is gone, and comes back down when the box is closed; a HINGED
// lid swings right over and lies open flat behind the box, its lined inside
// up, and the box takes the room for it; and a box may have none. A brass
// plate on the lid's front edge shows where it opens; a hinged lid turns on
// two brass knuckles along the back.
//
// WHAT OPENS AND SHUTS IT. Something being stood in it opens it (the
// frame's `seated` notice): its lid is left open while anything is in it,
// and shut when the last is taken out, or when the places that held things
// are gone. A press anywhere on a shut box opens it. An open box is shut
// only by a deliberate press, on its front wall, on its label, or on a
// hinged lid lying open behind it: a press that just misses what lies in it
// (the lining, a divider, a side wall) is nothing, so a stray finger never
// drops the lid over what it holds (W3-R09 fix round). Its act opens and
// shuts it for a route with no pointer, and a press on its whole is a press
// on its lid. Under the pointer a closed lid lifts a crack. With less
// motion asked for, it is open or shut at once.
//
// WHAT IT LOOKS LIKE (art direction, the daylight desk; jwize 2026-12-08:
// light, businesslike). Honey wood of a fine grain, its lid and its walls'
// tops bevelled so they catch the key as cut wood does; its lining paper,
// cedar or leather; brass where it opens. A label the tile gives it is
// written on a paper slip tucked under its front wall, in the look's label
// type and loud ink, laid clear of the lid's edge so the whole word shows
// shut or open. Under it a contact shadow falls away from the look's key,
// soft, in the look's shadow colour.
//
// EVERY COLOUR IS THE LOOK'S, as the room has it (`DecorScene.look`).

import type * as P from '@pixi/3d'
import {
  DECOR_ROLES,
  decorProps,
  type DecorAct,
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
import { EASE, KEY_FROM, LOOK, MAP_DATA, MOTION, TYPE, easeAt, fontOf, toNumber, type Look, type Tier } from '../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import { makeMaterial, materialSupport, type MadeMaterial, type MaterialSupport } from '../../look/materials.js'
import {
  BOX, BOX_LINING_TOP, BOX_PLACES, BOX_PLACES_MOST, BOX_ROWS_MOST, BOX_WALL_TOP,
  PLAIN_PICTURE, WOOD_PICTURE, boxLayout, boxRoomAt, boxSlabs, claspSlab, hingeSlabs, lidSlab, slabsArrays, type BoxLayout, type ShapeArrays,
} from './box-shape.js'
import { BOX_KEYS, boxEnglish } from './box-words.js'

// ── what it varies by ─────────────────────────────────────────────────

/** What its floor is lined with. */
export const BOX_LININGS = Object.freeze(['paper', 'cedar', 'leather'] as const)
export type BoxLining = (typeof BOX_LININGS)[number]

/** Its lid: lifted off, hinged at the back, or none. */
export const BOX_LIDS = Object.freeze(['lift', 'swing', 'none'] as const)
export type BoxLid = (typeof BOX_LIDS)[number]

/** What its places take as it comes: the seals (W3-R09, Option A). */
export const BOX_TAKES = 'seal'

/**
 * The box's props, kept on its own tile (kit/settings/):
 *
 *   places  how many things it holds, 1 to 48
 *   place   what kind of place: labelled (a square, a band under it for
 *           the name what lies there wears), square, or long (a cigar's)
 *   rows    in how many rows; 0, as near a square box as the count allows
 *   lining  what its floor is lined with
 *   lid     lifted off, hinged at the back, or none
 *   label   words on the slip under its front wall; none, no slip
 *   takes   what its places take: words and roles; empty, anything
 */
export const BOX_SCHEMA = {
  places: { kind: 'number', default: 9, min: 1, max: BOX_PLACES_MOST },
  place: { kind: 'choice', default: 'labelled', options: BOX_PLACES },
  rows: { kind: 'number', default: 0, min: 0, max: BOX_ROWS_MOST },
  lining: { kind: 'choice', default: 'paper', options: BOX_LININGS },
  lid: { kind: 'choice', default: 'lift', options: BOX_LIDS },
  label: { kind: 'text', default: '', max: 32, oneLine: true, cut: true },
  takes: { kind: 'text', default: BOX_TAKES, max: 160, oneLine: true, cut: true },
} as const satisfies DecorPropsSchema

export type BoxProps = DecorPropsOf<typeof BOX_SCHEMA>

/** How it likes to be looked at: straight down, as the desk is. */
export const BOX_REST = Object.freeze({ yaw: 0, pitch: 0, sway: 0 })

/** The tier its grain is painted at, for each tier it is drawn at: its lid
 *  is the largest wood in the journal, so at the finest its grain is too. */
export const BOX_TIER: Readonly<Record<Tier, Tier>> = Object.freeze({ high: 'high', mid: 'mid', low: 'low' })

/** What each lining is made of, as the look's presets name it. */
const LINING_MATERIAL: Readonly<Record<BoxLining, { readonly name: 'leather' | 'wood' | 'paper'; readonly tint: string }>> = Object.freeze({
  paper: { name: 'paper', tint: 'fibre' },
  cedar: { name: 'wood', tint: 'pale' },
  leather: { name: 'leather', tint: 'tan' },
})

/** How its lid moves. A hinged lid swings right over to lie flat behind;
 *  a lifting one rises this far and is gone this part of the way; under the
 *  pointer, a closed lid opens this crack. */
export const BOX_LID_MOTION = Object.freeze({ swing: Math.PI - 0.05, lift: 2.2, gone: 0.6, ajarSwing: 0.14, ajarLift: 0.45 })

// ── its seats ─────────────────────────────────────────────────────────

const WORD = /^[a-z][a-z0-9-]*$/

// SHARED-PART DEBT (D-40): this reading of a takes line is the tray's and
// the drawer's word for word. Its one home is beside `seatTakes` in
// kit/decor.ts (asked of the kit's owner in W3-R09's integrator notes);
// when it lands there, the three copies are deleted.
/** What a place takes, read from a line of words and roles: a role (`seal`)
 *  is taken by its role, anything else by its word. Nothing readable,
 *  anything. */
export function boxTakes(line: string): Pick<DecorSeat, 'words' | 'roles'> {
  const tokens = [...new Set(String(line ?? '').toLowerCase().split(/[\s,;]+/).filter(token => WORD.test(token)))]
  const roles = tokens.filter(token => (DECOR_ROLES as readonly string[]).includes(token)) as DecorRole[]
  const words = tokens.filter(token => !(DECOR_ROLES as readonly string[]).includes(token))
  return { ...(words.length ? { words } : {}), ...(roles.length ? { roles } : {}) }
}

/** Every place, as a seat, said from the node (whose middle is `centre` of
 *  the box's own frame): its guest lies on the lining by its underside, in
 *  the room of its place, at its top (a labelled place keeps its band under
 *  it). */
export function boxSeats(layout: BoxLayout, takes: string, centre: { readonly x: number; readonly y: number; readonly z: number }): DecorSeat[] {
  const room = { x: layout.cell.room.x, y: layout.cell.room.y }
  const shift = boxRoomAt(layout.cell)
  const taking = boxTakes(takes)
  return layout.cells.map((cell, index) => ({
    name: `place-${index + 1}`,
    at: { x: cell.x + shift.x - centre.x, y: cell.y + shift.y - centre.y, z: BOX_LINING_TOP - centre.z },
    room,
    by: { z: -1 },
    ...taking,
  }))
}

// ── its label ─────────────────────────────────────────────────────────

/** The slip a label is written on (as the tray's): how tall, as a part of
 *  the box's length within bounds; how much is tucked under its front wall;
 *  how large its words are on it; the room either side; how fine it is;
 *  and, where it has a lid, how much further out it lies, so the lid's
 *  edge, seen from above and a little off, never crosses its words. */
export const BOX_SLIP = Object.freeze({ share: 0.085, least: 2.4, most: 4.4, tuck: 0.12, letter: 0.46, pad: 1.1, widest: 0.8, px: 96, pxMost: 1024, clear: 0.45 })

// SHARED-PART DEBT (D-40): this painter is the tray's slip but for its tuck,
// and the drawer's card is a third. Their one home is the kit's paper tag
// (kit/parts/tag, W3-R03, its `cover` edge tucked under something), asked
// for in W3-R09's integrator notes; when it lands, the copies are deleted.
/** The slip for a label on a box `length` long: its size, and its picture
 *  where a canvas can be painted. */
export function boxSlip(label: string, look: Look, length: number): { readonly wide: number; readonly tall: number; readonly canvas: HTMLCanvasElement | null } | null {
  const text = label.trim()
  if (!text) return null
  const tall = Math.max(BOX_SLIP.least, Math.min(BOX_SLIP.most, length * BOX_SLIP.share))
  const widest = length * BOX_SLIP.widest
  let H: number = BOX_SLIP.px
  const made = blankCanvas(1, H)
  const ctx = made.ctx as Ctx2D | null
  const fontAt = (px: number): string => fontOf('label', px / TYPE.label.size)
  let textWide: number
  if (ctx) {
    ctx.font = fontAt(H * BOX_SLIP.letter)
    textWide = (ctx.measureText(text).width / H) * tall
  } else {
    textWide = letterCount(text) * 0.55 * BOX_SLIP.letter * tall
  }
  const wide = Math.min(widest, textWide + BOX_SLIP.pad * tall)
  if (!ctx) return { wide, tall, canvas: null }
  let W = Math.round((H * wide) / tall)
  if (W > BOX_SLIP.pxMost) { H = Math.max(24, Math.round((H * BOX_SLIP.pxMost) / W)); W = BOX_SLIP.pxMost }
  made.canvas.width = W
  made.canvas.height = H
  paintPaperStock(ctx, W, H, { tint: look.plate, flecks: true, seed: letterCount(text), worn: 0.2 })
  const inset = Math.max(2, H * 0.08)
  ctx.strokeStyle = look.hairline
  ctx.lineWidth = Math.max(1, H * 0.02)
  ctx.strokeRect(inset, inset, W - 2 * inset, H - 2 * inset)
  let px = H * BOX_SLIP.letter
  ctx.font = fontAt(px)
  const room = W - 2 * inset - H * 0.3
  const measured = ctx.measureText(text).width
  if (measured > room && measured > 0) { px *= room / measured; ctx.font = fontAt(px) }
  ctx.fillStyle = look.inkLoud
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // Written in the middle of what shows of it, below what is tucked under.
  ctx.fillText(text, W / 2, H * (0.5 + BOX_SLIP.tuck / 2) + px * 0.04)
  return { wide, tall, canvas: made.canvas }
}

/** How far out of the front wall a slip lies: by the lid's edge and a
 *  little more where the box has a lid. */
export const boxSlipClear = (lid: BoxLid): number => (lid === 'none' ? 0 : BOX.lid.over + BOX_SLIP.clear)

// ── making it ─────────────────────────────────────────────────────────

const NEUTRAL = (): number => toNumber(MAP_DATA.full)
/** Where a shadow or a slip lies: a breath above the desk. */
const ON_DESK = 0.02
/** Room left round it for its shadow. */
const SHADOW_ROOM = 0.6

interface Placement {
  readonly look: Look
  readonly tier: Tier
  readonly support: MaterialSupport
}

/** Which part of it a press landed on, as far as a press means anything
 *  different: its lid (and what is on it), its front (the front wall and
 *  the label), or the rest of it. */
export type BoxPart = 'lid' | 'front' | 'body'

/** One making of everything the box draws. */
interface Built {
  readonly body: P.Container3D
  readonly owned: Owned
  readonly layout: BoxLayout
  readonly centre: { readonly x: number; readonly y: number; readonly z: number }
  readonly extent: { readonly x: number; readonly y: number; readonly z: number }
  /** What the lid hangs from (its hinge), and its shadow lying open, if it has a lid. */
  readonly hinge: P.Container3D | null
  readonly lidShadow: ContactShadow | null
  readonly parts: Map<P.Container3D, BoxPart>
}

function build(context: DecorContext, props: BoxProps, placement: Placement): Built {
  const { pixi, p3d } = context
  const { look, tier, support } = placement
  const owned = new Owned()
  const parts = new Map<P.Container3D, BoxPart>()
  const layout = boxLayout(props.places, props.rows, props.place)
  const body = new p3d.Container3D()
  body.label = 'journal:box'
  try {
    const mesh = (arrays: ShapeArrays, material: P.BaseMaterial3D, label: string, part: BoxPart, parent: P.Container3D = body): P.Mesh3D => {
      const geometry = owned.thing(new p3d.Geometry3D(arrays))
      const made = new p3d.Mesh3D({ geometry, material, parent, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
      made.label = `journal:box:${label}`
      parts.set(made, part)
      return made
    }
    const wood: MadeMaterial = owned.thing(makeMaterial(context, 'wood', { tint: 'honey', support, tier: BOX_TIER[tier], repeat: [1, 1] }))
    const lining = LINING_MATERIAL[props.lining]
    const lined: MadeMaterial = owned.thing(makeMaterial(context, lining.name, { tint: lining.tint, support, tier: BOX_TIER[tier], repeat: [1, 1] }))
    const brass: MadeMaterial = owned.thing(makeMaterial(context, 'brass', { tint: 'bright', support, tier }))
    const slabs = boxSlabs(layout)
    mesh(slabsArrays(slabs.wood), wood.material, 'wood', 'body')
    mesh(slabsArrays(slabs.front), wood.material, 'front', 'front')
    // A wood lining's grain is wood's; paper and leather are drawn out no way.
    const liningPicture = lining.name === 'wood' ? WOOD_PICTURE : PLAIN_PICTURE
    mesh(slabsArrays(slabs.lining, liningPicture), lined.material, 'lining', 'body')
    if (slabs.dividers.length) mesh(slabsArrays(slabs.dividers), wood.material, 'dividers', 'body')

    const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
    const under = owned.thing(makeContactShadow(context, { look, fall }, {
      width: layout.length, depth: layout.width, lift: BOX_WALL_TOP, level: 'contact', round: false, tier,
    }))
    under.node.position.set(0, 0, ON_DESK / 2)
    body.addChild(under.node)

    // Its lid, hung from its hinge along the back of the walls' tops.
    let hinge: P.Container3D | null = null
    let lidShadow: ContactShadow | null = null
    const lid = lidSlab(layout)
    const lidDepth = lid.y1 - lid.y0
    if (props.lid !== 'none') {
      hinge = new p3d.Container3D()
      hinge.label = 'journal:box:hinge'
      hinge.position.set(0, layout.width / 2 + BOX.lid.over, BOX_WALL_TOP)
      body.addChild(hinge)
      mesh(slabsArrays([lid]), wood.material, 'lid', 'lid', hinge)
      mesh(slabsArrays([claspSlab(layout)]), brass.material, 'clasp', 'lid', hinge)
      if (props.lid === 'swing') {
        // Its inside is lined as the box is, its picture as fine as the
        // floor's: seen when it lies open behind.
        const middle = (lid.y0 + lid.y1) / 2, across = (lidDepth - 2 * BOX.wall) / 2, along = (lid.x1 - lid.x0) / 2 - BOX.wall
        const inside = { x0: -along, x1: along, y0: middle - across, y1: middle + across, z0: -0.02, z1: -0.01 }
        mesh(slabsArrays([inside], liningPicture), lined.material, 'lid-inside', 'lid', hinge)
        mesh(slabsArrays(hingeSlabs(layout)), brass.material, 'knuckles', 'lid')
        lidShadow = owned.thing(makeContactShadow(context, { look, fall }, {
          width: lid.x1 - lid.x0, depth: lidDepth, lift: BOX_WALL_TOP, level: 'rest', round: false, tier,
        }))
        lidShadow.node.position.set(0, layout.width / 2 + BOX.lid.over + lidDepth / 2, ON_DESK / 2)
        body.addChild(lidShadow.node)
      }
    }

    // Its label, on a slip tucked under its front wall, clear of the lid's edge.
    const slipped = boxSlip(props.label, look, layout.length)
    const clear = slipped ? boxSlipClear(props.lid) : 0
    if (slipped) {
      const picture = slipped.canvas ? owned.texture(canvasTexture({ pixi }, slipped.canvas, { repeat: false, anisotropy: Math.min(4, support.anisotropy) })) : undefined
      const paper = owned.thing(new p3d.PhongMaterial({
        label: 'journal:box:slip',
        baseColor: picture ? NEUTRAL() : toNumber(look.plate),
        ...(picture ? { baseColorTexture: picture } : {}),
        specularColor: NEUTRAL(), shininess: 6, specularStrength: 0.06,
      }))
      const slip = mesh(flatQuad(slipped.wide, slipped.tall), paper, 'slip', 'front')
      slip.position.set(0, -layout.width / 2 - clear - slipped.tall / 2 + slipped.tall * BOX_SLIP.tuck, ON_DESK)
    }

    const overhang = slipped ? clear + slipped.tall * (1 - BOX_SLIP.tuck) : 0
    const behind = props.lid === 'swing' ? lidDepth : 0
    const bottom = -layout.width / 2 - Math.max(overhang, props.lid === 'none' ? 0 : BOX.lid.over + BOX.clasp.reach), top = layout.width / 2 + behind
    const high = BOX_WALL_TOP + (props.lid === 'none' ? 0 : BOX.lid.thick + BOX.clasp.thick)
    const centre = { x: 0, y: (bottom + top) / 2, z: high / 2 }
    const extent = { x: layout.length + 2 * BOX.lid.over + 2 * SHADOW_ROOM, y: top - bottom + 2 * SHADOW_ROOM, z: high }
    body.position.set(-centre.x, -centre.y, -centre.z)
    return { body, owned, layout, centre, extent, hinge, lidShadow, parts }
  } catch (error) {
    owned.release(body)
    throw error
  }
}

function placementOf(scene: DecorScene | undefined, support: MaterialSupport): Placement {
  return { look: scene?.look ?? LOOK, tier: scene?.tier ?? 'high', support }
}

// SHARED-PART DEBT (D-40): this tween is the drawer's word for word; its
// home is the kit, beside the look's easing, when its owner takes it.
/** How far a lid is on its way, from one place to another. */
interface Tween { from: number; to: number; start: number; span: number }

const valueOf = (tween: Tween, time: number): number => {
  if (tween.span <= 0 || time >= tween.start + tween.span) return tween.to
  return tween.from + (tween.to - tween.from) * easeAt(EASE.arrive, Math.max(0, (time - tween.start) / tween.span))
}

/** The box, made: a decoration, and what more a harness may ask of it. */
export interface BoxInstance extends DecorInstance<BoxProps> {
  readonly layout: BoxLayout
  readonly seats: readonly DecorSeat[]
  /** Which of its places hold something now, by seat, with the guest's word. */
  readonly holding: ReadonlyMap<string, string>
  /** Whether its lid is open (or it has none), and how far, 0 to 1, now. */
  readonly opened: boolean
  readonly openness: number
  /** Open it (true) or close it (false), as a press would. */
  open(on: boolean): void
  /** Show other props: its schema has fields, so it always has this. */
  set(props: Partial<BoxProps>): void
}

/** Make one box. Exported for the frames and harnesses that ask more of it. */
export function makeBox(context: DecorContext, given?: Partial<BoxProps>): BoxInstance {
  const scene = context.scene
  const support = materialSupport(context)
  let props: BoxProps = decorProps(BOX_SCHEMA, given).props
  let placement = placementOf(scene, support)
  const node = new context.p3d.Container3D()
  node.label = 'journal:box:node'
  let built = build(context, props, placement)
  node.addChild(built.body)
  let seats = boxSeats(built.layout, props.takes, built.centre)
  const holding = new Map<string, string>()
  let now = 0
  let hover = false
  let gone = false
  /** Whether it has been stepped yet: a box made again with things already
   *  in it (a still, a context got back) is found open, never seen opening. */
  let stepped = false
  let opened = props.lid === 'none'
  const lid: Tween = { from: opened ? 1 : 0, to: opened ? 1 : 0, start: 0, span: 0 }

  const travel = (): number => (scene?.calm || !stepped ? 0 : MOTION.depth / 1000)
  const show = (): void => {
    if (!built.hinge) return
    const open = valueOf(lid, now)
    const crack = hover && !opened ? 1 - open : 0
    if (props.lid === 'swing') {
      built.hinge.rotation.x = -(open * BOX_LID_MOTION.swing + crack * BOX_LID_MOTION.ajarSwing)
      built.hinge.position.z = BOX_WALL_TOP
      built.hinge.visible = true
    } else {
      built.hinge.rotation.x = 0
      built.hinge.position.z = BOX_WALL_TOP + open * BOX_LID_MOTION.lift + crack * BOX_LID_MOTION.ajarLift
      built.hinge.visible = open < BOX_LID_MOTION.gone
    }
    if (built.lidShadow) {
      built.lidShadow.node.visible = open > 0.5
    }
  }
  const openTo = (on: boolean): void => {
    if (props.lid === 'none') on = true
    if (on === opened && lid.to === (on ? 1 : 0)) return
    opened = on
    lid.from = valueOf(lid, now)
    lid.to = on ? 1 : 0
    lid.start = now
    lid.span = travel()
    show()
  }
  const rebuild = (): void => {
    const next = build(context, props, placement)
    const was = built
    built = next
    node.addChild(next.body)
    was.owned.release(was.body)
    show()
  }
  /** Its seats said again; what sat in a place it no longer has is no
   *  longer held (the frame stands it back in the room), and a box that
   *  held something and now holds nothing is shut, as when the last is
   *  taken out. */
  const reseat = (): void => {
    seats = boxSeats(built.layout, props.takes, built.centre)
    const had = holding.size
    for (const name of [...holding.keys()]) if (!seats.some(seat => seat.name === name)) holding.delete(name)
    if (had && !holding.size) openTo(false)
  }
  /** Which part of it a press landed on. */
  const partOf = (part: P.Container3D | null | undefined): BoxPart | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const which = built.parts.get(at)
      if (which) return which
    }
    return null
  }
  show()

  const stop = scene?.watch(() => {
    if (gone) return
    const next = placementOf(scene, support)
    if (next.look === placement.look && next.tier === placement.tier) return
    placement = next
    rebuild()
    reseat()
  })

  const instance: BoxInstance = {
    node,
    get extent() { return built.extent },
    rest: BOX_REST,
    portable: false,
    get layout() { return built.layout },
    get seats() { return seats },
    get holding() { return holding },
    get showing() { return props },
    get opened() { return opened },
    get openness() { return valueOf(lid, now) },

    get acts(): readonly DecorAct[] {
      if (gone || props.lid === 'none') return []
      const key = opened ? BOX_KEYS.shut : BOX_KEYS.open
      return [{ key, label: boxEnglish(key), run: () => { instance.open(!opened) } }]
    },

    open(on: boolean): void {
      if (gone) return
      openTo(on)
    },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      stepped = true
      show()
    },

    tap(part: P.Container3D): void {
      if (gone || props.lid === 'none') return
      // A press on the whole (a route with no pointer) is a press on its lid.
      if (part === node) { openTo(!opened); return }
      const which = partOf(part)
      if (!which) return
      // Shut, a press anywhere on it opens it. Open, only its lid or its
      // front shuts it: a press beside what lies in it is nothing.
      if (!opened) { openTo(true); return }
      if (which === 'lid' || which === 'front') openTo(false)
    },

    hovered(on: boolean): void {
      if (gone) return
      hover = on
      show()
    },

    seated(seat: string, guest: string | null): void {
      if (gone || !seats.some(one => one.name === seat)) return
      const had = holding.size
      if (guest) holding.set(seat, guest)
      else holding.delete(seat)
      // A lid is left open while anything is in it, and closed when it is empty.
      if (!had && holding.size) openTo(true)
      else if (had && !holding.size) openTo(false)
    },

    set(next: Partial<BoxProps>): void {
      if (gone) return
      const was = props
      props = decorProps(BOX_SCHEMA, { ...props, ...next }).props
      if (props.places !== was.places || props.place !== was.place || props.rows !== was.rows || props.lining !== was.lining
        || props.lid !== was.lid || props.label !== was.label) rebuild()
      reseat()
      if (props.lid === 'none') openTo(true)
      else if (was.lid === 'none') openTo(holding.size > 0)
      show()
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

export const boxDecor: DecorArtifactV2<typeof BOX_SCHEMA> = {
  name: 'box',
  label: boxEnglish(BOX_KEYS.label),
  labelKey: BOX_KEYS.label,
  hint: boxEnglish(BOX_KEYS.hint),
  hintKey: BOX_KEYS.hint,
  // A holder stands where a prop stands; the contract has no holder role (W3-R09).
  role: 'prop',
  schema: BOX_SCHEMA,
  // Its picture for the wall: as it stands, at once.
  still: { at: 1 },
  make: (context, props) => makeBox(context, props),
}
