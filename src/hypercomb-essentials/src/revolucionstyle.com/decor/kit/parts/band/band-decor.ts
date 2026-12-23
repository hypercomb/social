// revolucionstyle.com/decor/kit/parts/band/band-decor.ts
//
// THE BAND, AS A TRAIT: a loose cigar band on the desk, under its own word,
// `band`, standing as a PROP (documentation/journal-traits-and-units.md,
// section 3.4; W3-R07). It is the band part (band-house.ts, band-maker.ts)
// standing on its own: the same pictures the cigar, the band book and the
// humidor wear, here slipped off a cigar and kept. It imports no artifact
// and no frame; a tile swaps it by naming another module's signature in its
// decor settings (D-38), like any trait.
//
// WHAT IT LOOKS LIKE. Three kinds (`kind`):
//
//   house    the Hypercomb band (D-7): its honeycomb, its gold, the mark
//   second   the narrow Revolución band (D-7)
//   maker    a maker's band with the maker's name (`maker`) in its cartouche,
//            in the print that maker always lies in (`bandPrint`)
//
// Kept round (`flat` off) it is the ring it was on the cigar, standing on
// its edge with its face to the reader, the paper's plain back seen inside
// it. Pressed flat (`flat` on) it lies on the desk as a collector keeps it.
// Either way it throws a soft shadow on the desk, the room's shadow.
//
// HANDLED, NOT A FORM. Under the pointer it lifts toward the hand; as it
// rises its shadow falls further, grows softer and fainter, the tight dark
// edge of paper touching the desk giving way to the wide soft shadow of a
// thing held up. Pressed, it turns over: a ring rolls half a turn to show
// its other side, a flat band flips over end to end about its own length,
// rising just clear of the desk as it goes (never through it), to its back
// and, pressed again, back. Carried, it rises higher. With less motion asked
// for, it lands where it goes at once. The keys turn it too (`acts`).
//
// SAID, NOT ONLY PAINTED. Its words are painted into the 3D pass, so it
// says them (`spoken`): whose band it is, the maker's name in full even
// where a ring has room only for the initials.
//
// EVERY COLOUR IS THE LOOK'S: the bands' own printed colours (`BAND_TINT`),
// the paper's, the inks' and the brass's tints; the shadow is the room's.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import {
  decorDefaults, decorProps,
  type DecorAct, type DecorArtifactV2, type DecorContext, type DecorInstance, type DecorPropsOf, type DecorPropsSchema, type DecorSpoken,
} from '../../decor.js'
import { Owned } from '../../dispose.js'
import { lathe, type LatheArrays } from '../../lathe.js'
import { cachedTexture, type DecorSource } from '../../texture-cache.js'
import { EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, MOTION, easeAt, toNumber, type Look, type Tier } from '../../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../../look/light.js'
import { makeMaterial, materialSupport, type MadeMaterial, type MaterialLent, type MaterialSupport } from '../../../look/materials.js'
import { flatQuad } from '../flat-quad.js'
import { HOUSE_BAND_PICTURE, HOUSE_BAND_WIDTH, HOUSE_BAND_WORD, paintHiveBand, paintSecondBand } from './band-house.js'
import {
  MAKER_BAND, MAKER_BAND_PAINT, MAKER_BAND_SHAPE, bandPrint, paintMakerBand, paintMakerBandBack, paintMakerBandGilt, paintMakerBandWrapped,
} from './band-maker.js'
import { en as ENGLISH } from './words/words.json'

/** The word it is asked for by. */
export const BAND_WORD = 'band'

/** The kinds of band it can be. */
export const BAND_KINDS = Object.freeze(['house', 'second', 'maker'] as const)
export type BandKind = (typeof BAND_KINDS)[number]

/** The longest maker's name it carries. */
export const BAND_MAKER_MOST = 60

/** What it varies by: which band, whose (a maker's band), and whether it is
 *  pressed flat. By default the Hypercomb band, kept round. */
export const BAND_SCHEMA = Object.freeze({
  kind: Object.freeze({ kind: 'choice' as const, default: 'house' as BandKind, options: BAND_KINDS }),
  maker: Object.freeze({ kind: 'text' as const, default: '', max: BAND_MAKER_MOST, oneLine: true, cut: true }),
  flat: Object.freeze({ kind: 'flag' as const, default: false }),
}) satisfies DecorPropsSchema
export type BandProps = DecorPropsOf<typeof BAND_SCHEMA>

/** Every key it says, in its own fragment (words/words.json). */
export const BAND_KEYS = Object.freeze({
  label: 'journal.band.label',
  short: 'journal.band.short',
  hint: 'journal.band.hint',
  turn: 'journal.band.turn',
  said: 'journal.band.said',
} as const)

/** The English of a key, from its own fragment. */
export const bandEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** What it says it is, in the words of the scene it stands in (English
 *  from its own fragment where none is lent): a cigar band and whose, the
 *  maker's name whole, or the house's name; a blank band is a cigar band. */
export function bandSaid(props: Pick<BandProps, 'kind' | 'maker'>, say?: (key: string, params?: Record<string, string | number>) => string): string {
  const name = props.kind === 'maker' ? props.maker.trim().replace(/\s+/g, ' ') : props.kind === 'second' ? HOUSE_SAID.second : HOUSE_SAID.house
  const key = name ? BAND_KEYS.said : BAND_KEYS.label
  const said = say?.(key, { name })
  if (said && said !== key) return said
  return bandEnglish(key).replace('{name}', name)
}

/** The house's bands said as names, not as the capitals they are printed in. */
const HOUSE_SAID = Object.freeze({ house: 'Hypercomb', second: 'Revolución' })

// ── its measure, in centimetres ───────────────────────────────────────

/** The ring it was on: a robusto's, the cigar's own default. */
const RADIUS = (50 / 64) * 2.54 / 2
const AROUND = 2 * Math.PI * RADIUS
/** How wide a maker's band is, head to foot, round a cigar. */
const MAKER_WRAPPED_WIDE = 1.1
/** A maker's band pressed flat: a little longer than once round (its ends
 *  lapped and its crest), in the band book's proportions. */
const MAKER_FLAT_LONG = AROUND * 1.2
/** How thick the paper is: the plain back inside a ring sits this far in. */
const PAPER_THICK = 0.012
/** How far round a ring is turned, so its face is to the reader. */
const FACE_TURN = -Math.PI * 0.5
/** How far it lifts toward the hand under the pointer, and carried, in
 *  centimetres. */
const LIFT = Object.freeze({ hover: 0.35, carried: 0.9 })
/** How far clear of where it lay a flat band's edge stays as it flips: it
 *  turns about its length, so its edges swing half its width up and down,
 *  and it rises that much and this much more at the top of the turn. */
const FLIP_CLEAR = 0.15
/** How far a lifted band tips toward the reader, in radians. */
const TIP = 0.12

/** How wide each band's picture is painted, by tier (once round). */
const PICTURE_WIDE: Readonly<Record<Tier, number>> = { high: 1024, mid: 768, low: 512 }

/** The band it is, measured: how wide head to foot, how long laid flat, and
 *  the picture it wears and its size. */
interface BandCut {
  readonly wide: number
  readonly long: number
  readonly pictureWide: number
  readonly pictureTall: number
}

function cutOf(kind: BandKind, flat: boolean, tier: Tier): BandCut {
  const pictureWide = PICTURE_WIDE[tier]
  if (kind === 'maker' && flat) {
    const tall = MAKER_FLAT_LONG * (MAKER_BAND.tall / MAKER_BAND.long)
    const paint = MAKER_BAND_PAINT[tier]
    return { wide: tall, long: MAKER_FLAT_LONG, pictureWide: paint, pictureTall: Math.round(paint * (MAKER_BAND.tall / MAKER_BAND.long)) }
  }
  if (kind === 'maker') return { wide: MAKER_WRAPPED_WIDE, long: AROUND, pictureWide, pictureTall: Math.round(pictureWide * (MAKER_WRAPPED_WIDE / AROUND)) }
  const picture = HOUSE_BAND_PICTURE[kind === 'house' ? 'hive' : 'second']
  const wide = kind === 'house' ? HOUSE_BAND_WIDTH.hive : HOUSE_BAND_WIDTH.second
  return { wide, long: AROUND, pictureWide, pictureTall: Math.round(pictureWide * (picture.tall / picture.wide)) }
}

/** The room it takes, centred on its node. */
function extentOf(kind: BandKind, flat: boolean): { x: number; y: number; z: number } {
  const cut = cutOf(kind, flat, 'low')
  if (flat) return { x: cut.long + 0.2, y: cut.wide + 0.2, z: 0.3 }
  return standsUp(kind, flat)
    ? { x: RADIUS * 2 + 0.2, y: cut.wide + 0.2, z: RADIUS * 2 }
    : { x: cut.wide + 0.2, y: RADIUS * 2 + 0.2, z: RADIUS * 2 }
}

/** A maker's band kept round lies with its ring's axis up the desk, as a
 *  cigar stood upright wears it, so its name, printed along the strip as a
 *  band's name is, reads across. The house's bands lie as the cigar lies,
 *  head left: their words are set to read along the roll (D-7). */
const standsUp = (kind: BandKind, flat: boolean): boolean => kind === 'maker' && !flat

/** A turned shape seen from inside: the same surface, its normals in and
 *  its faces wound the other way. */
function inward(arrays: LatheArrays): LatheArrays {
  const normals = arrays.normals.map(value => -value)
  const indices = new Uint32Array(arrays.indices.length)
  for (let i = 0; i < arrays.indices.length; i += 3) {
    indices[i] = arrays.indices[i]!
    indices[i + 1] = arrays.indices[i + 2]!
    indices[i + 2] = arrays.indices[i + 1]!
  }
  return { positions: arrays.positions, normals, uvs: arrays.uvs, indices }
}

/** The ring a band was on, `wide` head to foot, `r` out, turned about X. */
const ringArrays = (wide: number, r: number, segments: number): LatheArrays =>
  lathe([{ x: -wide / 2, r }, { x: wide / 2, r }], segments)

/** How many steps round a ring is turned in, by tier. */
const SEGMENTS: Readonly<Record<Tier, number>> = { high: 72, mid: 48, low: 32 }

/** How far a flat band's edge swings from its middle as it flips about its
 *  length: half the band's width, at the crest where it has one. */
function flipReach(kind: BandKind, cut: BandCut): number {
  if (kind === 'maker') return MAKER_BAND_SHAPE.crestY * (cut.long / MAKER_BAND.long)
  return cut.wide / 2
}

/** Seen turned over about its length, a back's picture would stand on its
 *  head: this turns it the right way up (u and v both run the other way). */
const TURNED_BACK = [-1, 0, 0, -1, 1, 1] as const

/** A shadow that fades with the band's height. */
interface Fade {
  readonly made: ContactShadow
  readonly alphas: readonly { readonly material: P.BaseMaterial3D; readonly alpha: number }[]
  weight: number
}

function fadeOf(made: ContactShadow): Fade {
  const alphas = made.node.children.map(child => {
    const material = (child as unknown as P.Mesh3D).material
    return { material, alpha: material.alpha }
  })
  return { made, alphas, weight: 1 }
}

function fadeTo(fade: Fade, weight: number): void {
  if (Math.abs(fade.weight - weight) < 1e-4) return
  fade.weight = weight
  fade.made.node.visible = weight > 1e-3
  for (const one of fade.alphas) one.material.alpha = one.alpha * weight
}

/** How far up the band has gone from touching to held up, 0 to 1: its
 *  height over the height it is carried at, eased, so the shadow softens
 *  most as it first leaves the desk. */
const aloftOf = (height: number): number => {
  const t = Math.min(1, Math.max(0, height / LIFT.carried))
  return t * (2 - t)
}

/** How strong the shadow of a band held up is, of the look's `lifted`
 *  shadow: thin paper a centimetre off the desk under a window throws a
 *  faint, soft shadow, never a dark slab. Only its wide, soft part is laid
 *  (its penumbra); its tight core is the touching shadow's. */
const ALOFT_STRENGTH = 0.5

/** Props as given, every field present: a value its field takes, else the default. */
const readProps = (given?: Partial<BandProps>): BandProps =>
  ({ ...decorDefaults(BAND_SCHEMA), ...decorProps(BAND_SCHEMA, given ?? {}).props }) as BandProps

/** A move of one number toward another over a span of scene time. */
interface Move { readonly from: number; readonly to: number; readonly start: number; readonly span: number }
const at = (move: Move, time: number): number => {
  if (move.span <= 0) return move.to
  const t = Math.min(1, Math.max(0, (time - move.start) / move.span))
  return move.from + (move.to - move.from) * easeAt(EASE.arrive, t)
}

// ── the instance ──────────────────────────────────────────────────────

/** One band, made: a decoration, and what a frame or a spec reads of it. */
export interface BandInstance extends DecorInstance<BandProps> {
  readonly showing: BandProps
  /** Whether it lies turned over now (or is turning there). */
  readonly turned: boolean
  hovered(on: boolean): void
  carried(on: boolean): void
  tap(part?: P.Container3D): void
  set(props: Partial<BandProps>): void
}

/** Make one band. */
export function makeBand(context: DecorContext, given?: Partial<BandProps>): BandInstance {
  const { pixi, p3d, scene } = context
  const lent = context as unknown as MaterialLent
  const look: Look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = (): boolean => !!scene?.calm
  const support: MaterialSupport = materialSupport(lent)
  const owned = new Owned()
  let props = readProps(given)
  let gone = false

  const node = new p3d.Container3D()
  node.label = 'journal:band'
  // `lifter` rises and tips toward the hand; `stand` lays a ring's axis
  // the way it lies; `body` turns over.
  const lifter = new p3d.Container3D({ parent: node })
  const stand = new p3d.Container3D({ parent: lifter })
  const body = new p3d.Container3D({ parent: stand })
  const ground = new p3d.Container3D({ parent: node })
  ground.eventMode = 'none'

  // The paper every band is printed on, and its plain back: the kit's paper,
  // matte with a faint sheen and a fibre in its relief, a size down (a band
  // is a few centimetres round), as the cigar's bands are.
  const paperTier: Tier = tier === 'high' ? 'mid' : tier
  const paper: MadeMaterial = owned.thing(makeMaterial(lent, 'paper', { tint: 'sheet', tier: paperTier, support }))
  const back: MadeMaterial = owned.thing(makeMaterial(lent, 'paper', { tint: 'fibre', tier: paperTier, support }))
  const anisotropy = Math.min(8, support.anisotropy)

  /** What one kind of band made: let go when another is shown. */
  let made = new Owned()
  /** Its shadows: the tight one of paper touching the desk, and the soft,
   *  wide, fainter one of a band held up, crossfaded by its height. */
  const touching: Fade[] = []
  const aloft: Fade[] = []
  const shadows = (): Fade[] => [...touching, ...aloft]
  /** How high a flat band rises at the top of its flip. */
  let flipRise = 0
  const parts = new Set<P.Container3D>()

  const mesh = (geometry: P.Geometry3D, material: P.BaseMaterial3D, parent: P.Container3D): P.Mesh3D => {
    const one = new p3d.Mesh3D({ geometry, material, parent, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
    parts.add(one)
    return one
  }
  const onPaper = (texture: Texture, mirror: boolean): P.BaseMaterial3D =>
    made.thing(paper.material.clone({
      baseColor: toNumber(MAP_DATA.full), baseColorTexture: texture,
      uvTransform: mirror ? new pixi.Matrix(-1, 0, 0, 1, 1, 0) : new pixi.Matrix(),
    } as P.BaseMaterial3DOptions))
  const picture = (source: DecorSource, W: number, H: number, paint: (ctx: CanvasRenderingContext2D, W: number, H: number) => void, repeat: boolean) =>
    made.texture(cachedTexture(context, source, W, H, paint, { repeat, anisotropy })).texture

  const lay = (): void => {
    // What the last kind made goes, all of it.
    for (const one of [...body.children]) { try { one.destroy({ children: true }) } catch { /* already gone */ } }
    parts.clear()
    made.release()
    made = new Owned()
    for (const one of shadows()) { one.made.node.removeFromParent(); one.made.destroy() }
    touching.length = 0
    aloft.length = 0
    const { kind, flat } = props
    stand.rotation.z = standsUp(kind, flat) ? -Math.PI / 2 : 0
    const maker = props.maker.trim()
    const cut = cutOf(kind, flat, tier)
    const W = cut.pictureWide, H = cut.pictureTall
    const print = bandPrint(maker)
    flipRise = flat ? flipReach(kind, cut) + FLIP_CLEAR : 0

    if (kind === 'maker' && flat) {
      // Pressed flat: the band book's band, cut to its shape, its gilt foil.
      const source = { painter: 'journal:band:maker-flat', version: 1, name: maker, print }
      const face = picture(source, W, H, (ctx, w, h) => { paintMakerBand(ctx, w, h, maker, print) }, false)
      const gilt = picture({ painter: 'journal:band:maker-gilt', version: 1 }, W, H, paintMakerBandGilt, false)
      const backPicture = picture({ painter: 'journal:band:maker-back', version: 1 }, W, H, paintMakerBandBack, false)
      const front = made.thing(new p3d.PhongMaterial({
        label: 'journal:band', baseColor: toNumber(MAP_DATA.full), baseColorTexture: face, alphaMode: 'mask', alphaCutoff: 0.5,
        specularColor: toNumber(MATERIAL_TINT.brass.bright), shininess: 36, specularStrength: 0.9, specularTexture: gilt,
      }))
      const behind = made.thing(new p3d.PhongMaterial({
        label: 'journal:band:back', baseColor: toNumber(MAP_DATA.full), baseColorTexture: backPicture, alphaMode: 'mask', alphaCutoff: 0.5,
        uvTransform: new pixi.Matrix(...TURNED_BACK),
      } as P.BaseMaterial3DOptions))
      mesh(made.thing(new p3d.Geometry3D(flatQuad(cut.long, cut.wide))), front, body)
      mesh(made.thing(new p3d.Geometry3D(flatQuad(cut.long, cut.wide, { facing: -1 }))), behind, body)
    } else if (flat) {
      // A house band pressed flat: its picture once round, laid out.
      const face = kind === 'house'
        ? picture({ painter: 'journal:band:hive', version: 1, word: HOUSE_BAND_WORD }, W, H, (ctx, w, h) => paintHiveBand(ctx, w, h, HOUSE_BAND_WORD), false)
        : picture({ painter: 'journal:band:second', version: 1 }, W, H, paintSecondBand, false)
      mesh(made.thing(new p3d.Geometry3D(flatQuad(cut.long, cut.wide))), onPaper(face, false), body)
      mesh(made.thing(new p3d.Geometry3D(flatQuad(cut.long, cut.wide, { facing: -1 }))), back.material, body)
    } else {
      // Kept round: the ring it was on the cigar, its face to the reader,
      // wound as the cigar winds it, its plain back inside.
      let face: Texture
      if (kind === 'house') face = picture({ painter: 'journal:band:hive', version: 1, word: HOUSE_BAND_WORD }, W, H, (ctx, w, h) => paintHiveBand(ctx, w, h, HOUSE_BAND_WORD), true)
      else if (kind === 'second') face = picture({ painter: 'journal:band:second', version: 1 }, W, H, paintSecondBand, true)
      else {
        const squeeze = (W / AROUND) / (H / cut.wide)
        face = picture({ painter: 'journal:band:maker-round', version: 1, name: maker, print, squeeze }, W, H, (ctx, w, h) => { paintMakerBandWrapped(ctx, w, h, maker, print, { squeeze }) }, true)
      }
      const segments = SEGMENTS[tier]
      const outside = mesh(made.thing(new p3d.Geometry3D(ringArrays(cut.wide, RADIUS, segments))), onPaper(face, true), body)
      const inside = mesh(made.thing(new p3d.Geometry3D(inward(ringArrays(cut.wide, RADIUS - PAPER_THICK, segments)))), back.material, body)
      outside.rotation.x = FACE_TURN
      inside.rotation.x = FACE_TURN
    }

    // Its shadow on the desk: under a ring, the line it lies along; under a
    // flat band, its strip, and its crest where it has one. Each twice: held
    // close, as thin paper lying on the desk throws (`contact`), and soft,
    // wide and fainter, as it throws held up (`lifted`, made for the height
    // it is carried at, its core drawn back under it so it never comes
    // loose). `place` crossfades them by how high it is.
    const extent = extentOf(kind, flat)
    const rig = { look, fall: (height: number) => shadowFall(KEY_FROM, height) }
    const cast = (options: Parameters<typeof makeContactShadow>[2]): void => {
      const near = makeContactShadow(context, rig, options)
      near.node.position.z = -extent.z / 2 - 0.02
      ground.addChild(near.node)
      touching.push(fadeOf(near))
      const far = makeContactShadow(context, rig, { ...options, level: 'lifted', lift: options.lift + LIFT.carried })
      const core = far.layers[0]
      far.node.position.set(-(core?.x ?? 0), -(core?.y ?? 0), -extent.z / 2 - 0.025)
      // Its soft part only: the tight core stays the touching shadow's.
      if (far.node.children.length > 1) far.node.children[0]!.visible = false
      ground.addChild(far.node)
      const held = fadeOf(far)
      fadeTo(held, 0)
      aloft.push(held)
    }
    if (kind === 'maker' && flat) {
      const inch = cut.long / MAKER_BAND.long
      cast({ width: MAKER_BAND_SHAPE.stripLong * 2 * 0.94 * inch, depth: MAKER_BAND_SHAPE.stripTall * 2 * inch, lift: 0.02, level: 'contact', round: false, tier })
      cast({ width: MAKER_BAND_SHAPE.crestX * 2 * 0.9 * inch, depth: MAKER_BAND_SHAPE.crestY * 2 * 0.9 * inch, lift: 0.02, level: 'contact', round: true, tier })
    } else if (flat) {
      cast({ width: cut.long * 0.97, depth: cut.wide, lift: 0.02, level: 'contact', round: false, tier })
    } else {
      const up = standsUp(kind, flat)
      cast({ width: up ? RADIUS * 2 : cut.wide * 1.05, depth: up ? cut.wide * 1.05 : RADIUS * 2, lift: RADIUS, level: 'contact', round: false, tier })
    }
    place()
  }

  // ── how it is handled ──
  let hover = false
  let held = false
  let turned = false
  let now = 0
  const liftTarget = (): number => (held ? LIFT.carried : hover ? LIFT.hover : 0)
  let liftMove: Move = { from: 0, to: 0, start: 0, span: 0 }
  let turnMove: Move = { from: 0, to: 0, start: 0, span: 0 }
  const place = (): void => {
    const lift = at(liftMove, now)
    const turn = at(turnMove, now)
    // Both turn about their length: a ring rolls where it stands; a flat
    // band flips end over end along itself, rising as its edges swing so the
    // lower edge never goes below where it lay.
    const arc = Math.sin(Math.PI * Math.min(1, Math.max(0, turn))) * flipRise
    lifter.position.z = lift + arc
    lifter.rotation.x = -TIP * Math.min(1, lift / LIFT.hover)
    body.rotation.x = Math.PI * turn
    body.rotation.y = 0
    const height = lift + arc
    const fall = shadowFall(KEY_FROM, height)
    ground.position.x = fall.x
    ground.position.y = fall.y
    const up = aloftOf(height)
    for (const one of touching) fadeTo(one, 1 - up)
    for (const one of aloft) fadeTo(one, up * ALOFT_STRENGTH)
  }
  const towards = (ms: number): void => {
    if (gone) return
    const span = calm() ? 0 : ms / 1000
    const lift = liftTarget(), turn = turned ? 1 : 0
    if (Math.abs(liftMove.to - lift) > 1e-6) liftMove = { from: at(liftMove, now), to: lift, start: now, span }
    if (Math.abs(turnMove.to - turn) > 1e-6) turnMove = { from: at(turnMove, now), to: turn, start: now, span }
    place()
  }
  const turnOver = (): void => {
    if (gone) return
    turned = !turned
    towards(MOTION.depth)
  }

  try { lay() } catch (error) {
    made.release()
    for (const one of shadows()) one.made.destroy()
    owned.release(node)
    throw error
  }

  const acts: readonly DecorAct[] = Object.freeze([
    { key: BAND_KEYS.turn, label: bandEnglish(BAND_KEYS.turn), run: (): void => { turnOver() } },
  ])

  return {
    node,
    get extent() { return extentOf(props.kind, props.flat) },
    rest: Object.freeze({ yaw: 0, pitch: 0.2, sway: 0 }),
    portable: true,
    acts,
    get showing() { return props },
    get spoken(): DecorSpoken { return { title: bandSaid(props, scene ? (key, params) => scene.t(key, params) : undefined) } },
    get turned() { return turned },
    hovered(on: boolean): void {
      if (gone || hover === on) return
      hover = on
      towards(MOTION.state)
    },
    carried(on: boolean): void {
      if (gone || held === on) return
      held = on
      if (on) hover = false
      towards(MOTION.settle)
    },
    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      place()
    },
    tap(): void { turnOver() },
    set(next: Partial<BandProps>): void {
      if (gone) return
      const asked = readProps({ ...props, ...next })
      const changed = asked.kind !== props.kind || asked.flat !== props.flat || asked.maker.trim() !== props.maker.trim()
      props = asked
      if (!changed) return
      // A new kind is laid face up: what lay turned over was the other band.
      turned = false
      turnMove = { from: 0, to: 0, start: now, span: 0 }
      body.rotation.x = 0
      body.rotation.y = 0
      lay()
    },
    dispose(): void {
      if (gone) return
      gone = true
      try { owned.release(node) } finally {
        made.release()
        for (const one of shadows()) one.made.destroy()
        touching.length = 0
        aloft.length = 0
      }
    },
  }
}

// ── the artifact ──────────────────────────────────────────────────────

/** The band, as an artifact: a prop under its own word, pictured as it rests. */
export const bandDecor: DecorArtifactV2<typeof BAND_SCHEMA> = Object.freeze({
  name: BAND_WORD,
  label: bandEnglish(BAND_KEYS.label),
  labelKey: BAND_KEYS.label,
  shortKey: BAND_KEYS.short,
  hint: bandEnglish(BAND_KEYS.hint),
  hintKey: BAND_KEYS.hint,
  role: 'prop' as const,
  schema: BAND_SCHEMA,
  still: Object.freeze({ at: 0 }),
  make: (context: DecorContext, props?: BandProps) => makeBand(context, props),
})
