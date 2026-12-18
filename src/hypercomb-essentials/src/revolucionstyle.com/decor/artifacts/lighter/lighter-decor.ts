// revolucionstyle.com/decor/artifacts/lighter/lighter-decor.ts
//
// THE LIGHTER — the `light` aspect (package W2-09 of
// documentation/cigar-journal-master-plan.md, section 9.3; the roster's
// "ashtray, glass, cutter, lighter": props that carry the cigar's rest,
// pairing, cut and light). One artifact (kit/decor.ts): it stands on its own,
// carries its own look, and depends on no other artifact.
//
// WHAT IT IS. A pocket lighter of brass, a real one's size (lighter-shape.ts):
// a case and a lid with softly rounded edges, a hinge knuckle where they meet,
// the case's face cut in a field of small diamonds (or fine lines, or left
// plain) round a polished panel with the Hypercomb hexagon engraved in it.
// Under the lid: the insert's neck, a chimney pierced with two rows of holes,
// its front and back walls reaching out into two ears on its right, the
// knurled flint wheel held between them on a rivet, and the wick. Brass is
// the only metal (look: there is no silver or steel). It lies on its back on
// the desk, its face to the viewer, its top up the picture, as the cigar lies
// with its smoke going up.
//
// WHAT A PRESS DOES (art direction: a thing you handle, never a form). The
// lid flips open on its hinge and stands up beside the chimney (the lighter
// moving over a little as it opens, so shut or open it stands in the middle
// of its place), the wheel turns, a spark, and a flame rises from the wick
// and flickers; the flame warms the brass and whatever stands near it (a
// point of light of the ember's own tint). A press anywhere in its place
// strikes it, not only one on the brass, so a finger finds it however small
// it is drawn. The first strike asks for what setting it on the page would
// do (`use`): the scene writes its line, `Light:`, and offers its answers
// (how the light took: light-starter.json), so the entry holds the answer
// under the aspect's word, `light`. Once the entry holds one, a strike only
// lights it; one press deeper it only ever lights it, for looking at.
// Pressed again, or a few seconds after it is set down, the flame goes out
// and the lid snaps shut.
//
// LIGHTING THE EMBER. No artifact reaches into another, and the cigar takes
// no word from a lighter today: the cigar exposes its draw (`acts`, a press)
// and follows the entry's `cigar`, `vitola` and `wrapper` only
// (artifacts/cigar/cigar-chosen.ts). What the lighter does is put its answer
// in the entry under `light`, through the scene; the cigar catching from
// that is the cigar's to read (the lighter's report, CT1). In the hand, under
// the pointer, or one press deeper, a lit lighter keeps its flame (its few
// seconds are counted only from when it is set down in the room), so it can
// be carried to the cigar's foot, and its flame looked at and changed, with
// no hurry.
//
// HANDLED. Under the pointer it rises a little toward the hand and tips its
// top up, its shadow lengthening, within the state time (`hovered`);
// carried, it is held higher and its shadow lets go of it: fainter, softer
// and longer than where it lay (`carried`). One press deeper (its depth is
// its own word: the lighter alone and whole), a press on its face changes
// the pattern cut in it, on its lid changes its finish, on its flame changes
// the flame; it hops and settles, and the new value is kept on its own tile
// (`DecorScene.keep`). Each of those, and striking and closing, is also a
// named act (`acts`), so the keys and an assistive tool can do it without
// landing a press on a part; changing the flame by an act lights it first,
// so the new flame is seen.
//
// ITS SHADOWS ARE THE ROOM'S. Each falls away from the room's key light, in
// the desk's frame: the open lid's footprint turns with the lid, but where
// its shadow falls does not.
//
// MOTION SHOWS STATE, AND NOTHING LOOPS but the flame while it burns. With
// less motion asked for (`DecorScene.calm`) nothing travels: the lid is open
// or shut at once, the flame stands still, and no spark flies.
//
// EVERY COLOUR IS THE LOOK'S: the brass from its tints, the flame from the
// ember's, the cool at a jet's heart from the room's rim light, every
// shadow the room's shadow (`DecorScene.look`).

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import {
  decorProps,
  type DecorAct,
  type DecorArtifactV2,
  type DecorAsk,
  type DecorContext,
  type DecorInstance,
  type DecorPropsOf,
  type DecorPropsSchema,
} from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import { lathe } from '../../kit/lathe.js'
import type { DecorScene } from '../../kit/scene.js'
import { BURN_TINT, EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, MOTION, easeAt, toNumber, type Look, type Tier } from '../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow, type ContactShadowOptions } from '../../look/light.js'
import { MATERIAL_MAP_SIZE, materialSupport, reliefToNormalMap, type MaterialSupport } from '../../look/materials.js'
import {
  CHIMNEY, EAR, FINISH_ROUGH, FLAME, FLAME_FOOT, HINGE, KNURL, LID_OPEN, LIFT_MOST, LIGHTER, LIGHTER_FACES, LIGHTER_FINISHES, LIGHTER_FLAMES, NECK, RIVET, WHEEL, WICK,
  aboutHinge, cardArrays, earOutline, faceTones, flameCard, lidBand, lighterRoom, paintChimney, paintFace, paintFlame, slabArrays, slideAt, wheelProfile,
  type LighterFace, type LighterFinish, type LighterFlame, type ShapeArrays,
} from './lighter-shape.js'
import { LIGHTER_KEYS, LIGHT_WORD, lightAnswers, lightStarter, lighterChangeKey, lighterEnglish, type LighterField } from './lighter-words.js'

type Pixi3D = typeof import('@pixi/3d')
type PixiLib = typeof import('pixi.js')

// ── what it varies by ─────────────────────────────────────────────────

/**
 * The lighter's props, kept on its own tile (kit/settings/):
 *
 *   finish  its brass: polished bright, satin, or aged toward the gilt
 *   face    what is cut into its face: small diamonds, fine lines, or nothing
 *   flame   a soft flame, broad and slow, or a jet, narrow and quick
 */
export const LIGHTER_SCHEMA = {
  finish: { kind: 'choice', default: 'polished', options: LIGHTER_FINISHES },
  face: { kind: 'choice', default: 'diamond', options: LIGHTER_FACES },
  flame: { kind: 'choice', default: 'soft', options: LIGHTER_FLAMES },
} as const satisfies DecorPropsSchema

export type LighterProps = DecorPropsOf<typeof LIGHTER_SCHEMA>

/** What the hand is doing with it. */
export type LighterHand = 'rest' | 'hover' | 'carried'

/** The part of it a press landed on, as far as a press means anything different. */
export type LighterPart = 'case' | 'face' | 'lid' | 'chimney' | 'flame'

/** Each mesh is labelled by the part it is (`journal:light:part:lid`), so a
 *  frame or a harness can find a part to press. */
export const LIGHTER_PART_LABEL = 'journal:light:part:'

/** Which field a press on a part changes, one press deeper. */
export const LIGHTER_PART_FIELD: Readonly<Partial<Record<LighterPart, LighterField>>> = Object.freeze({
  face: 'face',
  lid: 'finish',
  flame: 'flame',
})

/** How it stands for each thing the hand does, in its own units: how far
 *  off the desk toward the viewer, how far its top is tipped up, and its
 *  shadow from touching (0) to let go (1). Lit, it rises a hair, as a
 *  lighter held to a cigar's foot. */
export const LIGHTER_POSES = Object.freeze({
  rest: Object.freeze({ lift: 0, tip: 0, shadow: 0 }),
  hover: Object.freeze({ lift: 0.25, tip: 0.12, shadow: 0.4 }),
  carried: Object.freeze({ lift: 0.9, tip: 0.22, shadow: 1 }),
  lit: Object.freeze({ lift: 0.12, tip: 0.05, shadow: 0.15 }),
})
type Pose = { readonly lift: number; readonly tip: number; readonly shadow: number }

/** A strike, in seconds from the press: the lid opens over the settle time;
 *  the wheel turns; a spark; the flame rises. It burns this long before it
 *  goes out by itself, and going out, the flame falls first and the lid
 *  snaps shut after it. */
export const STRIKE = Object.freeze({
  lid: MOTION.settle / 1000,
  wheel: { from: 0.1, span: 0.22, turn: Math.PI * 1.4 },
  spark: { from: 0.18, span: 0.1 },
  flame: { from: 0.22, span: 0.26 },
  burn: 4.5,
  out: MOTION.state / 1000,
})

/** The flame's own light: the ember's glow, how strong at full, and how far
 *  it reaches, in the room's units. It warms the brass and whatever is near. */
export const FLAME_LIGHT = Object.freeze({ intensity: 2.6, range: 6 })

/** How it likes to be looked at: from straight in front and a little above.
 *  It never sways. */
export const LIGHTER_REST = Object.freeze({ yaw: 0, pitch: 0.18, sway: 0 })

/** How high a change hops it, in centimetres. */
export const HOP_HEIGHT = 0.35

/** Its shadow in the hand, as the pen's held shadow is made (pen-decor.ts
 *  `HELD_SHADOW`): how much of the light it stops (well under what it stops
 *  lying, so at its darkest it is fainter than its resting shadow), how
 *  much of its footprint it keeps, how far off the desk it is thrown from
 *  (further than it lies, so it is longer and softer), and round, so it
 *  fades out at every edge. */
export const LIFTED_SHADOW = Object.freeze({ shade: 0.5, spread: 0.86, lift: LIGHTER.depth + LIFT_MOST, round: true })

/** The whole lighter shut, from the foot of its case to the top of its lid. */
const TALL = LIGHTER.case + LIGHTER.seam + LIGHTER.lid

/** Its three shadows, as the room's contact shadows are made
 *  (look/light.ts): the case's and the lid's lying on the desk, and the one
 *  it throws in the hand. */
export const LIGHTER_SHADOWS: Readonly<Record<'case' | 'lid' | 'lifted', Omit<ContactShadowOptions, 'tier'>>> = Object.freeze({
  case: Object.freeze({ width: LIGHTER.width, depth: LIGHTER.case, lift: LIGHTER.depth, level: 'contact' as const, round: false }),
  lid: Object.freeze({ width: LIGHTER.width, depth: LIGHTER.lid, lift: LIGHTER.depth, level: 'contact' as const, round: false }),
  lifted: Object.freeze({
    width: LIGHTER.width * LIFTED_SHADOW.spread, depth: TALL * LIFTED_SHADOW.spread, lift: LIFTED_SHADOW.lift,
    level: 'rest' as const, round: LIFTED_SHADOW.round, shade: LIFTED_SHADOW.shade,
  }),
})

/** Each shadow's node is labelled by whose it is (`journal:light:shadow:lid`). */
export const LIGHTER_SHADOW_LABEL = 'journal:light:shadow:'

/** The label of the one invisible thing that takes a press anywhere in its
 *  place (its room's footprint on the desk), so it is never smaller to a
 *  finger than the place it is given. */
export const LIGHTER_REACH_LABEL = 'journal:light:reach'

/** The lighter, made: a decoration, and what more a frame may ask of it. */
export interface LighterInstance extends DecorInstance<LighterProps> {
  /** What the hand is doing with it now. */
  readonly hand: LighterHand
  /** Whether its flame is burning (struck, and not yet going out). */
  readonly lit: boolean
  /** What a press does, by name: strike, close, and one press deeper, change. */
  readonly acts: readonly DecorAct[]
  /** What its pictures take in memory, with their smaller copies. */
  readonly textureBytes: number
  hovered(on: boolean): void
  carried(on: boolean): void
  /** It has fields, so it always has this. */
  set(props: Partial<LighterProps>): void
}

// ── pictures and materials ────────────────────────────────────────────

/** A tint that changes nothing: what a textured material is tinted with. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

/** A picture held as numbers, as a texture, smoothed, with smaller copies. */
function bytesTexture(pixi: PixiLib, bytes: Uint8Array, width: number, height: number, anisotropy: number, repeat: boolean): Texture {
  return new pixi.Texture({
    source: new pixi.BufferImageSource({
      resource: bytes,
      width,
      height,
      format: 'rgba8unorm',
      autoGenerateMipmaps: true,
      scaleMode: 'linear',
      mipmapFilter: 'linear',
      maxAnisotropy: anisotropy,
      addressMode: repeat ? 'repeat' : 'clamp-to-edge',
    }),
  })
}

/** The memory a picture takes, with a third more for its smaller copies. */
const pictureBytes = (width: number, height: number): number => Math.round(width * height * 4 * (4 / 3))

/** How shiny each finish is on the plain road, where no metal map is drawn. */
const PLAIN_SHINE: Readonly<Record<LighterFinish, number>> = Object.freeze({ polished: 90, satin: 40, aged: 34 })

/** How rough the insert's brass is (its chimney, ears, wheel and rivet): the
 *  case's own metal, so a highlight runs down the chimney and catches the
 *  wheel's knurl as it does the case's edges. */
const INSERT_ROUGH = 0.35

/** Whether the face and the chimney take the full road (metal by a map,
 *  the room's reflections): the float colour buffer, above the low tier. */
const fullRoad = (support: MaterialSupport, tier: Tier): boolean => tier !== 'low' && support.floatColourBuffer

/** How finely the chimney's wall is painted, by tier. */
const CHIMNEY_MAP: Readonly<Record<Tier, { readonly width: number; readonly height: number }>> = Object.freeze({
  high: Object.freeze({ width: 128, height: 64 }),
  mid: Object.freeze({ width: 96, height: 48 }),
  low: Object.freeze({ width: 64, height: 32 }),
})
/** A flame's picture: rows along it, a few across. */
const FLAME_MAP = Object.freeze({ width: 32, height: 96 })

// ── shadows ───────────────────────────────────────────────────────────

/** A shadow that fades in and out with the pose. */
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

/** Where a shadow lies: a breath above the desk it falls on. */
const ON_FLOOR = 0.01

// ── making it ─────────────────────────────────────────────────────────

/** Where it stands, as far as what it is made of goes. */
interface Placement {
  readonly look: Look
  readonly tier: Tier
  readonly support: MaterialSupport
}

/** One making of everything the lighter draws, at one finish, face, flame, look and tier. */
interface Built {
  readonly desk: P.Container3D
  readonly owned: Owned
  readonly parts: Map<P.Container3D, LighterPart>
  /** Everything that moves over as the lid opens: the lighter and its shadows. */
  readonly slide: P.Container3D
  readonly body: P.Container3D
  /** What stands under the lid: shown only while it is open. */
  readonly insert: P.Container3D
  readonly lid: P.Container3D
  /** The lid's shadow: placed under the turned lid each frame, its
   *  footprint turned with it, its fall kept in the desk's frame. */
  readonly lidShadow: Fade
  /** What takes a press anywhere in its place. */
  readonly reach: P.Container3D
  readonly wheel: P.Container3D
  readonly flame: P.Container3D
  readonly glow: P.PointLight
  readonly spark: P.Mesh3D
  readonly shadows: { readonly lying: readonly Fade[]; readonly lifted: Fade }
  readonly textureBytes: number
  readonly triangles: number
}

/** The middle of the lighter as it lies: what it tips about. */
const PIVOT = Object.freeze({ x: 0, y: (LIGHTER.case + LIGHTER.seam + LIGHTER.lid) / 2, z: 0 })

/** The middle of the lid, shut, in the case's frame: what its shadow lies under. */
export const LID_MIDDLE = Object.freeze({ x: 0, y: LIGHTER.case + LIGHTER.seam + LIGHTER.lid / 2 })

/** Where the lid's middle is with the lid turned `angle` about its hinge. */
export const lidMiddleAt = (angle: number): { x: number; y: number } => aboutHinge(LID_MIDDLE.x, LID_MIDDLE.y, angle)

/** How thick the place that takes a press is, from the desk up: behind the
 *  lighter, so a press on the lighter itself lands on the part it hit. */
const REACH_DEPTH = 0.02

function build(context: DecorContext, props: LighterProps, placement: Placement): Built {
  const { pixi, p3d } = context
  const { look, tier, support } = placement
  const owned = new Owned()
  const parts = new Map<P.Container3D, LighterPart>()
  const room = lighterRoom()
  const desk = new p3d.Container3D()
  desk.label = 'journal:light'
  desk.position.set(-room.centre.x, -room.centre.y, -room.centre.z)
  const full = fullRoad(support, tier)
  const anisotropy = Math.min(8, support.anisotropy)
  let textureBytes = 0
  let triangleCount = 0

  try {
    const add = <T extends P.Container3D>(parent: P.Container3D, child: T): T => { parent.addChild(child); return child }
    const mesh = (arrays: ShapeArrays, material: P.BaseMaterial3D, parent: P.Container3D, part: LighterPart | null): P.Mesh3D => {
      const geometry = owned.thing(new p3d.Geometry3D(arrays))
      triangleCount += arrays.indices.length / 3
      const made = new p3d.Mesh3D({
        geometry, material, parent,
        castShadow: false, receiveShadow: false,
        ...(part ? { eventMode: 'static' as const, hitVolume: 'geometry' as const } : { eventMode: 'none' as const }),
      })
      if (part) {
        made.label = `${LIGHTER_PART_LABEL}${part}`
        parts.set(made, part)
      }
      return made
    }
    const texture = (bytes: Uint8Array, width: number, height: number, repeat: boolean, sharp = anisotropy): Texture => {
      textureBytes += pictureBytes(width, height)
      return owned.texture(bytesTexture(pixi, bytes, width, height, sharp, repeat))
    }

    // ── what it is made of ──
    // Its rounded edges and its knuckle: the face's brass, plain (an edge is
    // too narrow to show a pattern, and a plain metal is made at once).
    const tones = faceTones(look, props.finish)
    const brass = owned.thing(full
      ? new p3d.Material3D({ label: 'journal:light:brass:full', baseColor: toNumber(tones.edge), metallic: 1, roughness: FINISH_ROUGH[props.finish].face })
      : new p3d.PhongMaterial({
        label: 'journal:light:brass:plain', baseColor: toNumber(tones.edge),
        specularColor: toNumber(MATERIAL_TINT.brass.bright), shininess: PLAIN_SHINE[props.finish], specularStrength: 1,
      }))

    const size = Math.min(MATERIAL_MAP_SIZE[tier], support.maxTextureSize)
    const painted = paintFace(size, props.face, props.finish, look)
    const faceAlbedo = texture(painted.albedo, size, size, false)
    const faceRelief = tier === 'low' ? undefined : texture(reliefToNormalMap(painted.relief, size, 2.2), size, size, false)
    const faceMetal = full ? texture(painted.metal, size, size, false, 1) : undefined
    const face = owned.thing(full
      ? new p3d.Material3D({
        label: 'journal:light:face:full', baseColor: NEUTRAL(), baseColorTexture: faceAlbedo, normalTexture: faceRelief,
        metallic: 1, roughness: 1, metallicRoughnessTexture: faceMetal,
      })
      : new p3d.PhongMaterial({
        label: 'journal:light:face:plain', baseColor: NEUTRAL(), baseColorTexture: faceAlbedo, normalTexture: faceRelief,
        specularColor: toNumber(MATERIAL_TINT.brass.bright), shininess: PLAIN_SHINE[props.finish], specularStrength: 1,
      }))

    const wall = CHIMNEY_MAP[tier]
    const chimneyPicture = texture(paintChimney(wall.width, wall.height, props.finish, look), wall.width, wall.height, false)
    const pierced = { baseColor: NEUTRAL(), baseColorTexture: chimneyPicture, alphaMode: 'mask' as const, alphaCutoff: 0.5, doubleSided: true }
    // The insert's brass: the case's metal, so it shines as the case does.
    const insertShine = { specularColor: toNumber(MATERIAL_TINT.brass.bright), shininess: 64, specularStrength: 0.9 }
    const chimney = owned.thing(full
      ? new p3d.Material3D({ ...pierced, label: 'journal:light:chimney:full', metallic: 1, roughness: INSERT_ROUGH })
      : new p3d.PhongMaterial({ ...pierced, ...insertShine, label: 'journal:light:chimney:plain' }))
    const knurled = owned.thing(full
      ? new p3d.Material3D({ label: 'journal:light:wheel:full', baseColor: toNumber(tones.insert), metallic: 1, roughness: INSERT_ROUGH })
      : new p3d.PhongMaterial({ ...insertShine, label: 'journal:light:wheel:plain', baseColor: toNumber(tones.insert) }))
    const ears = owned.thing(full
      ? new p3d.Material3D({ label: 'journal:light:ears:full', baseColor: toNumber(tones.insert), metallic: 1, roughness: INSERT_ROUGH })
      : new p3d.PhongMaterial({ ...insertShine, label: 'journal:light:ears:plain', baseColor: toNumber(tones.insert) }))
    const wick = owned.thing(new p3d.PhongMaterial({
      label: 'journal:light:wick', baseColor: toNumber(BURN_TINT.ash.char), specularColor: NEUTRAL(), shininess: 6, specularStrength: 0.04,
    }))
    // The insert (its neck) and the dark inside of the chimney, seen through its holes.
    const insert = owned.thing(full
      ? new p3d.Material3D({ label: 'journal:light:insert:full', baseColor: toNumber(tones.base), metallic: 1, roughness: 0.5 })
      : new p3d.PhongMaterial({ label: 'journal:light:insert:plain', baseColor: toNumber(tones.base), specularColor: toNumber(MATERIAL_TINT.brass.bright), shininess: 24, specularStrength: 0.5 }))
    const inside = owned.thing(new p3d.PhongMaterial({
      label: 'journal:light:inside', baseColor: toNumber(tones.cut), specularColor: NEUTRAL(), shininess: 4, specularStrength: 0.02,
    }))
    const fire = owned.thing(new p3d.FlatMaterial({
      label: 'journal:light:flame',
      baseColor: NEUTRAL(),
      baseColorTexture: texture(paintFlame(FLAME_MAP.width, FLAME_MAP.height, props.flame, look), FLAME_MAP.width, FLAME_MAP.height, false, 1),
      alphaMode: 'blend',
      fog: false,
    }))
    const sparkMaterial = owned.thing(new p3d.FlatMaterial({ label: 'journal:light:spark', baseColor: toNumber(BURN_TINT.ember.hot), fog: false }))

    // ── its shadows, on the desk: the case's and the lid's lying, and one
    // that lets go of it in the hand ──
    const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
    const shadow = (name: keyof typeof LIGHTER_SHADOWS, parent: P.Container3D, x: number, y: number): Fade => {
      const made = owned.thing(makeContactShadow(context, { look, fall }, { ...LIGHTER_SHADOWS[name], tier }))
      textureBytes += made.textureBytes
      made.node.label = `${LIGHTER_SHADOW_LABEL}${name}`
      made.node.position.set(x, y, ON_FLOOR)
      parent.addChild(made.node)
      return fadeOf(made)
    }
    // Everything that moves over as the lid opens (`slideAt`).
    const slide = add(desk, new p3d.Container3D())
    const caseShadow = shadow('case', slide, 0, LIGHTER.case / 2)
    // The lid's: laid under the lid's middle and turned with it each frame
    // (`show`), each of its layers turned about its own middle, so its
    // footprint turns while the way it falls stays the room's.
    const lidShadow = shadow('lid', slide, LID_MIDDLE.x, LID_MIDDLE.y)
    // In the hand it is held off the desk: its shadow lets go of it, fainter,
    // softer and longer than where it lies, and never comes loose of it.
    const lifted = shadow('lifted', slide, 0, TALL / 2)

    // ── a press anywhere in its place: its room's footprint, just above the
    // desk and behind the lighter, drawing nothing ──
    const reach = add(desk, new p3d.Container3D())
    reach.label = LIGHTER_REACH_LABEL
    reach.eventMode = 'static'
    reach.hitVolume = new p3d.Box(
      new p3d.Vector3(room.centre.x - room.extent.x / 2, room.centre.y - room.extent.y / 2, 0),
      new p3d.Vector3(room.centre.x + room.extent.x / 2, room.centre.y + room.extent.y / 2, REACH_DEPTH),
    )
    parts.set(reach, 'case')

    // ── the lighter, hung from its middle so it tips about it ──
    const body = add(slide, new p3d.Container3D())
    body.position.set(PIVOT.x, PIVOT.y, PIVOT.z)
    const inner = add(body, new p3d.Container3D())
    inner.position.set(-PIVOT.x, -PIVOT.y, -PIVOT.z)

    const half = LIGHTER.width / 2
    const caseSlab = slabArrays(
      { x0: -half, y0: 0, x1: half, y1: LIGHTER.case, round: [LIGHTER.corner, LIGHTER.corner, LIGHTER.square, LIGHTER.square] },
      LIGHTER.depth, LIGHTER.bevel,
      (x, y) => [(x + half) / LIGHTER.width, 1 - y / LIGHTER.case],
    )
    mesh(caseSlab.edge, brass, inner, 'case')
    mesh(caseSlab.face, face, inner, 'face')

    // The insert's neck, the chimney on it, the wheel and the wick: all of
    // it under the lid, so drawn only while the lid is open (shut, the lid
    // hides it, and nothing of it may show through the brass).
    const insertNode = add(inner, new p3d.Container3D())
    const neckWide = LIGHTER.width - 2 * NECK.inset
    const neck = slabArrays(
      { x0: -neckWide / 2, y0: LIGHTER.case - NECK.below, x1: neckWide / 2, y1: LIGHTER.case + NECK.above, round: [0.05, 0.05, 0.05, 0.05] },
      LIGHTER.depth - 2 * NECK.depthInset, 0.04, () => [0.5, 0.5], { corner: 2, back: 1, front: 1 },
    )
    const neckNode = add(insertNode, new p3d.Container3D())
    neckNode.position.z = NECK.depthInset
    mesh(neck.edge, insert, neckNode, 'chimney')
    mesh(neck.face, insert, neckNode, 'chimney')

    const wide = CHIMNEY.right - CHIMNEY.left, high = CHIMNEY.top - CHIMNEY.bottom, deep = CHIMNEY.front - CHIMNEY.back
    const middleX = (CHIMNEY.left + CHIMNEY.right) / 2, middleY = (CHIMNEY.bottom + CHIMNEY.top) / 2
    const walls: { arrays: ShapeArrays; x: number; z: number; turn: number }[] = [
      { arrays: cardArrays(wide, high), x: middleX, z: CHIMNEY.front, turn: 0 },
      { arrays: cardArrays(wide, high), x: middleX, z: CHIMNEY.back, turn: Math.PI },
      { arrays: cardArrays(deep, high), x: CHIMNEY.left, z: (CHIMNEY.front + CHIMNEY.back) / 2, turn: -Math.PI / 2 },
      { arrays: cardArrays(deep, high), x: CHIMNEY.right, z: (CHIMNEY.front + CHIMNEY.back) / 2, turn: Math.PI / 2 },
    ]
    for (const each of walls) {
      const made = mesh(each.arrays, chimney, insertNode, 'chimney')
      made.position.set(each.x, middleY, each.z)
      made.rotation.y = each.turn
    }
    // Its dark inside, just before its back wall: what the holes show, with
    // the foot of the flame in front of it.
    mesh(cardArrays(wide - 0.06, high - 0.04), inside, insertNode, 'chimney').position.set(middleX, middleY, CHIMNEY.back + 0.04)

    const wheel = add(insertNode, new p3d.Container3D())
    wheel.position.set(WHEEL.x, WHEEL.y, LIGHTER.depth / 2)
    const ridged = lathe(wheelProfile(), tier === 'low' ? 24 : 48, (_x, angle, r) =>
      r >= WHEEL.radius * 0.99 ? r * (1 + KNURL * Math.cos(angle * WHEEL.ridges)) : r)
    // Turned about X on the lathe; its axis runs toward the viewer.
    mesh(ridged, knurled, wheel, 'chimney').rotation.y = -Math.PI / 2

    // The ears it is held between, the chimney's front and back walls
    // reaching out on its right, and the rivet it turns on, through both.
    const ear = slabArrays(earOutline(), EAR.thick, EAR.thick / 3, () => [0.5, 0.5], { corner: 4, back: 1, front: 1 })
    for (const z of [CHIMNEY.front, CHIMNEY.back]) {
      const plate = add(insertNode, new p3d.Container3D())
      plate.position.z = z - EAR.thick / 2
      mesh(ear.edge, ears, plate, 'chimney')
      mesh(ear.face, ears, plate, 'chimney')
    }
    const through = CHIMNEY.front - CHIMNEY.back + EAR.thick
    const rivet = mesh(lathe([
      { x: -through / 2, r: 0 }, { x: -through / 2, r: RIVET.radius }, { x: through / 2, r: RIVET.radius },
      { x: through / 2, r: RIVET.head }, { x: through / 2 + RIVET.dome * 0.6, r: RIVET.head * 0.8 }, { x: through / 2 + RIVET.dome, r: 0 },
    ], tier === 'low' ? 10 : 16), brass, insertNode, 'chimney')
    rivet.position.set(WHEEL.x, WHEEL.y, (CHIMNEY.front + CHIMNEY.back) / 2)
    rivet.rotation.y = -Math.PI / 2

    const wickLength = WICK.top - WICK.bottom
    const wickMesh = mesh(lathe([
      { x: 0, r: 0 }, { x: 0, r: WICK.radius }, { x: wickLength, r: WICK.radius * 0.85 }, { x: wickLength + 0.04, r: 0 },
    ], 10), wick, insertNode, 'chimney')
    wickMesh.position.set(WICK.x, WICK.bottom, LIGHTER.depth / 2)
    wickMesh.rotation.z = Math.PI / 2

    // The flame: one soft picture (its veil and its hot core, soft at every
    // edge) standing up from the wick, facing the viewer as the lighter does.
    const flame = add(inner, new p3d.Container3D())
    flame.position.set(FLAME_FOOT.x, FLAME_FOOT.y, FLAME_FOOT.z)
    const shape = FLAME[props.flame]
    const card = flameCard(props.flame)
    const fireMesh = mesh(cardArrays(card.width, card.height), fire, flame, 'flame')
    fireMesh.position.y = card.height / 2
    const glow = new p3d.PointLight({ color: toNumber(BURN_TINT.ember.glow), intensity: 0, range: FLAME_LIGHT.range, parent: flame })
    glow.position.set(0, shape.length * 0.35, 0.6)
    flame.visible = false

    const spark = mesh(lathe([
      { x: -0.11, r: 0 }, { x: -0.07, r: 0.08 }, { x: 0, r: 0.11 }, { x: 0.07, r: 0.08 }, { x: 0.11, r: 0 },
    ], 8), sparkMaterial, inner, null)
    spark.position.set(WHEEL.x - WHEEL.radius * 0.85, WHEEL.y + WHEEL.radius * 0.7, LIGHTER.depth * 0.8)
    spark.visible = false

    // The hinge's knuckle, where case and lid meet.
    const knuckle = mesh(lathe([
      { x: -HINGE.length / 2, r: 0 }, { x: -HINGE.length / 2, r: HINGE.radius }, { x: HINGE.length / 2, r: HINGE.radius }, { x: HINGE.length / 2, r: 0 },
    ], 16), brass, inner, 'lid')
    knuckle.position.set(HINGE.x, HINGE.y + LIGHTER.seam / 2, LIGHTER.depth / 2)
    knuckle.rotation.y = -Math.PI / 2

    // The lid, hung from the hinge. Its face wears the top band of the case's.
    const lid = add(inner, new p3d.Container3D())
    lid.position.set(HINGE.x, HINGE.y, 0)
    const lidInner = add(lid, new p3d.Container3D())
    lidInner.position.set(-HINGE.x, -HINGE.y, 0)
    const bottom = LIGHTER.case + LIGHTER.seam
    const lidSlab = slabArrays(
      { x0: -half, y0: bottom, x1: half, y1: bottom + LIGHTER.lid, round: [LIGHTER.square, LIGHTER.square, LIGHTER.corner, LIGHTER.corner] },
      LIGHTER.depth, LIGHTER.bevel,
      (x, y) => [(x + half) / LIGHTER.width, 1 - (y - bottom + lidBand()) / LIGHTER.case],
    )
    mesh(lidSlab.edge, brass, lidInner, 'lid')
    mesh(lidSlab.face, face, lidInner, 'lid')

    return {
      desk, owned, parts, slide, body, insert: insertNode, lid, lidShadow, reach, wheel, flame, glow, spark,
      shadows: { lying: [caseShadow, lidShadow], lifted },
      textureBytes, triangles: triangleCount,
    }
  } catch (error) {
    owned.release(desk)
    throw error
  }
}

// ── its motion ────────────────────────────────────────────────────────

/** How far into a span something is, eased, 0 before and 1 after. A span of
 *  nothing (less motion) is done the moment it starts. */
function eased(since: number, span: number): number {
  if (since < 0) return 0
  if (span <= 0 || since >= span) return 1
  return easeAt(EASE.arrive, since / span)
}

/** A move from one pose to another, begun at `start` and taking `span`. */
interface Move { readonly from: Pose; readonly to: Pose; readonly start: number; readonly span: number }

function poseAt(move: Move, time: number): Pose {
  const t = eased(time - move.start, move.span)
  const between = (a: number, b: number): number => a + (b - a) * t
  return { lift: between(move.from.lift, move.to.lift), tip: between(move.from.tip, move.to.tip), shadow: between(move.from.shadow, move.to.shadow) }
}

/** Where it stands now, as far as what it is made of goes. */
function placementOf(scene: DecorScene | undefined, support: MaterialSupport): Placement {
  return { look: scene?.look ?? LOOK, tier: scene?.tier ?? 'high', support }
}

const FIELDS: readonly LighterField[] = ['finish', 'face', 'flame']

/** Make one lighter. Exported for the frames and harnesses that ask more of
 *  it than a decoration is asked (`LighterInstance.lit`, `hand`). */
export function makeLighter(context: DecorContext, given?: LighterProps): LighterInstance {
  const scene = context.scene
  const support = materialSupport(context)
  let props: LighterProps = decorProps(LIGHTER_SCHEMA, given).props
  let placement = placementOf(scene, support)
  const node = new context.p3d.Container3D()
  node.label = 'journal:light:node'
  let built = build(context, props, placement)
  node.addChild(built.desk)

  let now = 0
  let gone = false
  let hand: LighterHand = 'rest'
  let move: Move = { from: LIGHTER_POSES.rest, to: LIGHTER_POSES.rest, start: 0, span: 0 }
  /** When it was struck, and when its flame began to go out; null when not. */
  let struckAt: number | null = null
  let outAt: number | null = null
  /** When its few seconds began to be counted: when it was last lit, or set
   *  down, at rest in the room. Null while it is in the hand, under the
   *  pointer, or looked at one press deeper: then it burns on. */
  let burnFrom: number | null = null
  let hopAt = -1

  const calm = (): boolean => !!scene?.calm
  const span = (seconds: number): number => (calm() ? 0 : seconds)
  const lit = (): boolean => struckAt !== null && outAt === null
  const deep = (): boolean => (scene?.level ?? 0) > 0

  /** How the hand holds it now, with a lit lighter raised a hair. */
  const handPose = (which: LighterHand): Pose => (which === 'rest' && lit() ? LIGHTER_POSES.lit : LIGHTER_POSES[which])
  const handTo = (next: LighterHand): void => {
    if (gone) return
    const from = poseAt(move, now)
    hand = next
    const across = next === 'carried' || move.to === LIGHTER_POSES.carried
    move = { from, to: handPose(next), start: now, span: span((across ? MOTION.settle : MOTION.state) / 1000) }
    show()
  }

  /** The lid (0 shut, 1 open), the wheel's turn, the spark and the flame (0 to 1) at `time`. */
  const stateAt = (time: number): { open: number; turn: number; spark: boolean; flame: number } => {
    if (struckAt === null) return { open: 0, turn: 0, spark: false, flame: 0 }
    const since = time - struckAt
    let open = eased(since, span(STRIKE.lid))
    let flame = eased(since - span(STRIKE.flame.from), span(STRIKE.flame.span))
    if (outAt !== null) {
      const going = time - outAt
      flame *= 1 - eased(going, span(STRIKE.out))
      open *= 1 - eased(going - span(STRIKE.out), span(STRIKE.lid))
    }
    const turn = calm() ? 0 : STRIKE.wheel.turn * eased(since - STRIKE.wheel.from, STRIKE.wheel.span)
    const spark = !calm() && outAt === null && since >= STRIKE.spark.from && since < STRIKE.spark.from + STRIKE.spark.span
    return { open, turn, spark, flame }
  }

  const show = (): void => {
    // Set down at rest in the room, it burns so long, then goes out by
    // itself; in the hand, under the pointer or one press deeper, it burns
    // on, and its count starts again when it is set down. Gone out, it is
    // struck no more.
    if (lit()) {
      if (hand !== 'rest' || deep()) burnFrom = null
      else if (burnFrom === null) burnFrom = now
      else if (now - burnFrom >= STRIKE.burn) outAt = burnFrom + STRIKE.burn
    }
    if (outAt !== null && now - outAt >= span(STRIKE.out) + span(STRIKE.lid)) {
      struckAt = null
      outAt = null
      burnFrom = null
      if (hand === 'rest') move = { from: poseAt(move, now), to: LIGHTER_POSES.rest, start: now, span: span(MOTION.settle / 1000) }
    }
    const pose = poseAt(move, now)
    const settle = MOTION.settle / 1000
    const hop = hopAt >= 0 && !calm() && now - hopAt < settle ? HOP_HEIGHT * Math.sin((Math.PI * (now - hopAt)) / settle) : 0
    built.body.position.z = PIVOT.z + pose.lift + hop
    built.body.rotation.x = -pose.tip
    for (const lying of built.shadows.lying) fadeTo(lying, 1 - pose.shadow)
    fadeTo(built.shadows.lifted, pose.shadow)

    const state = stateAt(now)
    const angle = LID_OPEN * state.open
    built.slide.position.x = slideAt(state.open)
    built.lid.rotation.z = angle
    built.insert.visible = state.open > 1e-3
    // The lid's shadow lies under the lid's middle wherever the lid has
    // turned to, its footprint turned with it; each layer turns about its own
    // middle, so where it falls (its layers' places, away from the key) stays
    // the desk's, as the case's does.
    const middle = lidMiddleAt(angle)
    built.lidShadow.made.node.position.set(middle.x, middle.y, ON_FLOOR)
    for (const layer of built.lidShadow.made.node.children) layer.rotation.z = angle
    built.wheel.rotation.z = state.turn
    built.spark.visible = state.spark

    const weight = state.flame
    built.flame.visible = weight > 1e-3
    const shape = FLAME[props.flame]
    const wave = calm() ? 0 : shape.flicker
    const t = now
    const rise = 1 + wave * 0.07 * Math.sin(t * 11.3) * Math.sin(t * 4.7 + 0.6)
    const breadth = 1 - wave * 0.05 * Math.sin(t * 9.1 + 1.1)
    built.flame.scale.set(Math.max(0.05, weight) * breadth, Math.max(0.05, weight) * rise, Math.max(0.05, weight) * breadth)
    built.flame.rotation.z = wave * 0.05 * Math.sin(t * 3.3)
    built.glow.intensity = FLAME_LIGHT.intensity * weight * (1 + wave * 0.12 * Math.sin(t * 13.7))
  }

  const rebuild = (): void => {
    const next = build(context, props, placement)
    const was = built
    built = next
    node.addChild(next.desk)
    try { was.owned.release(was.desk) } catch { /* already gone */ }
    show()
  }

  /** Whether the entry already says how the light took. With no scene to
   *  ask, it cannot say, and a strike asks as it always did. */
  const answered = (): boolean => {
    try { return (scene?.draft?.read(LIGHT_WORD) ?? []).length > 0 } catch { return false }
  }

  /** Strike it. It asks to be used (`use`: the scene writes its line and
   *  offers its answers) only when `asking`, in the room, while the entry
   *  does not yet say how the light took; otherwise it is lit to be seen. */
  const strike = (asking: boolean): DecorAsk | void => {
    if (gone) return
    struckAt = now
    outAt = null
    burnFrom = null
    if (hand === 'rest') move = { from: poseAt(move, now), to: LIGHTER_POSES.lit, start: now, span: span(MOTION.settle / 1000) }
    show()
    if (!asking || deep() || answered()) return
    return 'use'
  }
  const close = (): void => {
    if (gone || !lit()) return
    outAt = now
    show()
  }

  /** The part of the lighter a press landed on. */
  const partOf = (part: P.Container3D | null | undefined): LighterPart | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const which = built.parts.get(at)
      if (which) return which
    }
    return null
  }

  /** The next value of a prop, kept on its tile. */
  const change = (field: LighterField): void => {
    if (gone) return
    // A new flame is only seen burning: out, it is lit first (asking nothing).
    if (field === 'flame' && !lit()) strike(false)
    const options: readonly string[] = LIGHTER_SCHEMA[field].options
    const next = options[(options.indexOf(props[field]) + 1) % options.length]!
    const kept = { [field]: next } as Partial<LighterProps>
    instance.set(kept)
    scene?.keep(kept)
    hopAt = now
    show()
  }

  const stop = scene?.watch(() => {
    if (gone) return
    const next = placementOf(scene, support)
    if (next.look === placement.look && next.tier === placement.tier) { show(); return }
    placement = next
    rebuild()
  })

  const instance: LighterInstance = {
    node,
    extent: lighterRoom().extent,
    rest: LIGHTER_REST,
    portable: true,
    get hand() { return hand },
    get lit() { return lit() },
    get textureBytes() { return built.textureBytes },

    get acts(): readonly DecorAct[] {
      if (gone) return []
      const acts: DecorAct[] = [
        { key: LIGHTER_KEYS.strike, label: lighterEnglish(LIGHTER_KEYS.strike), ready: () => !gone && !lit(), run: () => (lit() ? undefined : strike(true)) },
        { key: LIGHTER_KEYS.close, label: lighterEnglish(LIGHTER_KEYS.close), ready: () => !gone && lit(), run: () => { close() } },
      ]
      // One press deeper, each part's change is an act of its own.
      if (deep()) {
        for (const field of FIELDS) {
          const key = lighterChangeKey(field)
          acts.push({ key, label: lighterEnglish(key), run: () => { change(field) } })
        }
      }
      return acts
    },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      show()
    },

    tap(part: P.Container3D): DecorAsk | void {
      if (gone) return
      const which = partOf(part)
      const field = which ? LIGHTER_PART_FIELD[which] : undefined
      // One press deeper, a press on its face, its lid or its flame changes it.
      if (deep() && field && (which !== 'flame' || lit())) {
        change(field)
        return
      }
      if (lit()) {
        close()
        return
      }
      return strike(true)
    },

    hovered(on: boolean): void {
      if (gone || hand === 'carried') return
      handTo(on ? 'hover' : 'rest')
    },

    carried(on: boolean): void {
      handTo(on ? 'carried' : 'rest')
    },

    set(next: Partial<LighterProps>): void {
      if (gone) return
      const was = props
      // Only the fields given change; a value its field refuses changes nothing.
      const read = decorProps(LIGHTER_SCHEMA, next)
      const refused = new Set(read.refused.map(refusal => refusal.field))
      const given: object = next && typeof next === 'object' ? next : {}
      const pick = <K extends keyof LighterProps>(field: K): LighterProps[K] =>
        Object.hasOwn(given, field) && !refused.has(field) && !refused.has('') ? read.props[field] : was[field]
      props = { finish: pick('finish'), face: pick('face'), flame: pick('flame') }
      if (props.finish !== was.finish || props.face !== was.face || props.flame !== was.flame) rebuild()
      else show()
    },

    dispose(): void {
      if (gone) return
      gone = true
      stop?.()
      try { built.owned.release(built.desk) } finally {
        try { node.destroy({ children: true }) } catch { /* already gone */ }
      }
    },
  }
  show()
  return instance
}

/** How many triangles one making of the lighter draws, at a tier. */
export function lighterTriangles(context: DecorContext, props?: Partial<LighterProps>): number {
  const made = build(context, decorProps(LIGHTER_SCHEMA, props ?? {}).props, placementOf(context.scene, materialSupport(context)))
  try { return made.triangles } finally { made.owned.release(made.desk) }
}

// ── the artifact ──────────────────────────────────────────────────────

/** Its answers, checked once when it is brought: a list that is not sound
 *  is refused then, never shown half. */
const ANSWERS = lightStarter()

export const lighterDecor: DecorArtifactV2<typeof LIGHTER_SCHEMA> = {
  name: LIGHT_WORD,
  label: lighterEnglish(LIGHTER_KEYS.label),
  labelKey: LIGHTER_KEYS.label,
  hint: lighterEnglish(LIGHTER_KEYS.hint),
  hintKey: LIGHTER_KEYS.hint,
  // A thing on the desk beside the page, as the ashtray and the glass are.
  role: 'prop',
  aspect: {
    part: lighterEnglish(LIGHTER_KEYS.part),
    partKey: LIGHTER_KEYS.part,
    // Read when it is pressed or set down, so the labels are in whatever
    // language the hive speaks then.
    choices: () => lightAnswers(ANSWERS),
  },
  schema: LIGHTER_SCHEMA,
  // One press deeper it is shown alone and whole, where its parts are pressed.
  depth: LIGHT_WORD,
  // Its picture for the wall: shut, at rest.
  still: { at: 0.6 },
  make: (context, props) => makeLighter(context, props),
}
