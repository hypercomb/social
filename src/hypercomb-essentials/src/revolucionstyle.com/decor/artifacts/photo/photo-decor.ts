// revolucionstyle.com/decor/artifacts/photo/photo-decor.ts
//
// THE PHOTO FRAME — a picture of the smoke, standing in the room (role
// `frame`, CT1: "the role `frame` is the photo frame"). One artifact
// (kit/decor.ts): it stands on its own, carries its own look, and depends on
// no other artifact.
//
// WHAT IT IS. A desk frame of a real frame's size (photo-shape.ts): a
// moulding swept round the picture with mitred corners, in walnut, honey
// wood, pale wood or gilt, with a gilt fillet at its sight edge that catches
// the light all round the picture; a paper mat whose window is cut at a
// bevel, so a thin line of its white core frames the print; the picture
// under the mat; glass over both, giving back the key's light in one faint
// broad band and a bright line along its top edge; a backing board, and a
// strut behind that props it on the desk. At its place it leans back on its
// strut, its face turned up toward the viewer; up close it is laid back so
// its picture meets the eye; on the shelf it lies face up.
//
// WHAT IT SHOWS. The entry's pictures, BY SIGNATURE (CT3 `photos`): it reads
// them from the entry in progress through the scene (`DecorScene.draft`,
// word `photos`) and asks the scene for each picture's bytes
// (`DecorScene.resource`, through kit/pictures.ts). It never reaches a
// store and never holds a picture's bytes in the entry or in its props. A
// picture is drawn at the tier's size (kit/pictures.ts `PICTURE_EDGE`), cut
// evenly to fill the mat's window, never stretched; with `shape` left to
// `auto` the frame turns on its side for a picture wider than it is tall.
// When a picture is put in the entry, the frame shows it. Where the entry
// holds more than one, which one it shows is pencilled on the mat's foot
// ("2 of 3").
//
// WHILE IT HAS NONE TO SHOW (photo-print.ts) it holds a light card with four
// gilt-edged photo corners mounted on it and a line in the caption hand: an
// invitation where the entry holds no picture ("Add a picture of the smoke";
// it names no gesture, since a phone cannot drop a file and a keyboard cannot
// drag one), a quiet word while one is on its way, and another where the
// hive does not hold it yet. It is asked for again whenever the scene says
// something changed (the language too), so it shows when it comes, in the
// words of the moment. Nothing is ever a blank.
//
// KEPT ONCE, SHOWN EVERYWHERE. A picture once drawn is kept in the decor
// texture cache by its signature and its size (kit/texture-cache.ts), so the
// same picture asked for again (the second cast a still is taken of, the
// room made again, the wall) is shown at once, from the first frame, and is
// one texture however many frames show it. A picture that arrives for a
// picture no longer wanted is kept warm there and never shown.
//
// WHAT A PRESS DOES. In the room, a press steps one press in, to the frame
// alone and whole, where the picture is seen up close (`DecorScene.enter`;
// its depth is its own word). Up close, a press shows the entry's next
// picture, when it holds more than one. Where there is no next to show, or
// the frame is empty, a press asks for a picture to be chosen (the library
// or the camera on a phone) where the scene can open a chooser
// (`PictureChooser`); where it cannot, the frame settles once under the
// finger, so a press is always felt. Each is a named act (`acts`: look,
// next, choose), for a route with no pointer. A dropped or chosen picture is
// the scene's to take (kit/pictures.ts `holdPicture`) and put under the
// word; the frame only shows what the entry holds.
//
// HANDLED. Under the pointer it rises a little off the desk and its shadow
// reaches further; taken up it is raised, turned a little more toward the
// viewer, and its shadow lets go of it, lighter and softer. A new picture
// arriving makes it hop once. MOTION SHOWS STATE, AND NOTHING LOOPS: it
// never sways. With less motion asked for (`DecorScene.calm`) every change
// is shown at once and it neither hops nor settles.
//
// EVERY COLOUR IS THE LOOK'S, as the room has it (`DecorScene.look`): the
// woods and the gilt are the look's material tints (look/materials.ts), the
// mat is its paper, the card its sheet, its gilt and its inks, the glass's
// sheen its key light, every shadow its shadow, falling away from the look's
// key: propped, a tight dark line where its foot and its strut's touch the
// desk and its cast thrown away from the key, never a haze round it; in the
// hand, the frame's own shape, let go of, lighter and softer.

import type * as P from '@pixi/3d'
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
import type { DecorScene } from '../../kit/scene.js'
import { drawPicture, pictureBlob, pictureEdgeFor } from '../../kit/pictures.js'
import { DecorTextureCache, decorTextureCache, type DecorSource, type DecorTextureLease } from '../../kit/texture-cache.js'
import { fontReady, textFont } from '../../kit/text-layout.js'
import { EASE, KEY_FROM, LOOK, MAP_DATA, MOTION, TYPE, easeAt, motionFor, toNumber, type Ease, type Look, type Tier } from '../../look/journal-look.js'
import { makeMaterial, materialSupport, type MadeMaterial, type MaterialSupport } from '../../look/materials.js'
import { SHADOW_MASK_SIZE, SHADOW_STRONGEST, makeContactShadow, paintShadowMask, shadowFall, type ContactShadowOptions } from '../../look/light.js'
import {
  CARRY_TILT, CLOSE_TILT, HOP_HEIGHT, HOVER_LIFT, LIFT_HEIGHT, PHOTO_MOULDINGS, PHOTO_SHAPES, PROP_TILT, STRUT,
  countArrays, frameMeasure, frameRoom, frameShapes, lyingLift, photoTurn, pictureOpening, quadArrays, sheenArrays, strutFoot,
  strutSwing, triangles, type FrameMeasure, type PhotoMoulding, type ShapeArrays,
} from './photo-shape.js'
import { COUNT_SIZE, SHEEN_SIZE, countSource, paintCount, paintPrint, paintSheen, printSize, printSource, sheenSource } from './photo-print.js'
import { PHOTO_KEYS, photoCount, photoEnglish, photoWaitingKey, photoWord, type PhotoWaiting } from './photo-words.js'

type Pixi3D = typeof import('@pixi/3d')

// ── what it varies by ─────────────────────────────────────────────────

/**
 * The frame's props, kept on its own tile (kit/settings/):
 *
 *   moulding  what the frame is made of: walnut, honey wood, pale wood, gilt
 *   mat       whether the picture sits in a paper mat
 *   shape     which way up it stands: as the picture asks, or held one way
 *
 * The picture is not a prop: it is the entry's (`PHOTO_DRAFT_WORD`), held
 * there by signature.
 */
export const PHOTO_SCHEMA = {
  moulding: { kind: 'choice', default: 'walnut', options: PHOTO_MOULDINGS },
  mat: { kind: 'flag', default: true },
  shape: { kind: 'choice', default: 'auto', options: PHOTO_SHAPES },
} as const satisfies DecorPropsSchema

export type PhotoProps = DecorPropsOf<typeof PHOTO_SCHEMA>

/** The word the entry holds its pictures under (CT3 `photos`): signatures,
 *  in the order they were put there. */
export const PHOTO_DRAFT_WORD = 'photos'

/** The most pictures an entry holds (CT3, journal-document `JOURNAL_LIMITS`). */
export const PHOTO_MOST = 24

/** Each mesh is labelled by the part it is (`journal:photo:part:picture`),
 *  so a frame or a harness can find a part. */
export const PHOTO_PART_LABEL = 'journal:photo:part:'

/** How it likes to be looked at: square on, as a picture is. The room's
 *  camera looks straight down on the desk, so the frame's own lean shows it
 *  standing; turned back by as much as it leans up close, its picture meets
 *  the eye square there (never keystoned), and at its place it still leans.
 *  It never sways. */
export const PHOTO_REST = Object.freeze({ yaw: 0, pitch: -CLOSE_TILT, sway: 0 })

/** How it stands: at rest, under the pointer, or in the hand. */
export type PhotoPosture = 'rest' | 'hovered' | 'carried'

/** What the frame shows now. */
export interface PhotoShown {
  /** `picture` where it shows one; else what its card says. */
  readonly state: 'picture' | PhotoWaiting
  /** The signature of the picture shown or wanted; empty where none is. */
  readonly sig: string
  /** Which of the entry's pictures, from 0, and how many it holds. */
  readonly at: number
  readonly count: number
}

/**
 * WHAT THE FRAME ASKS OF A SCENE THAT CAN OPEN A CHOOSER OF PICTURES: the
 * system's own (`accept` images; on a phone the library or the camera),
 * whose picture the scene holds through kit/pictures.ts `holdPicture` and
 * puts under `word`. It is not in the contract yet (kit/scene.ts; the W2-05
 * report asks for it): the frame reads it where a scene lends it and never
 * needs it. Where it is absent the choose act is not ready, and nothing the
 * frame says promises it.
 */
export interface PictureChooser {
  choosePicture?(word: string): unknown
}

/** The scene's chooser, where it lends one. */
const chooserOf = (scene: DecorScene | undefined): ((word: string) => unknown) | null => {
  const chooser = (scene as (DecorScene & PictureChooser) | undefined)?.choosePicture
  return typeof chooser === 'function' ? chooser.bind(scene) : null
}

/** The photo frame, made: a decoration, and what more a frame may ask of it. */
export interface PhotoInstance extends DecorInstance<PhotoProps> {
  hovered(on: boolean): void
  carried(on: boolean): void
  readonly acts: readonly DecorAct[]
  readonly posture: PhotoPosture
  /** What its picture is now: a picture, or what its card says. */
  readonly shown: PhotoShown
  /** The props it shows now: its own, after every `set`. */
  readonly showing: PhotoProps
  /** Show the entry's next picture, round to the first. */
  next(): void
  /** What its pictures weigh in memory, with their smaller copies, in bytes. */
  readonly textureBytes: number
  /** How many triangles it draws. */
  readonly triangles: number
  set(props: Partial<PhotoProps>): void
}

// ── pictures ──────────────────────────────────────────────────────────

const SIGNATURE = /^[0-9a-f]{64}$/

/** How a picture in the frame is sampled: an edge of its own, sharp seen at a slant. */
const PICTURE_SAMPLING = Object.freeze({ repeat: false, anisotropy: 8 })

/** The source a drawn picture is kept by: its signature and the edge it was
 *  drawn at. Nothing else changes its pixels. */
export const photoSource = (sig: string, edge: number): DecorSource => ({ painter: 'journal.photo.picture', picture: sig, edge })

/** The size each picture was drawn at, by `sig@edge`: what the cache's key
 *  needs, so a picture drawn once is found again at once. Derived, and
 *  never load-bearing: a picture not found here is drawn again. */
const DRAWN = new Map<string, { readonly width: number; readonly height: number }>()
const DRAWN_MOST = 256

const drawnKey = (sig: string, edge: number): string => `${sig}@${edge}`

/** The pictures the hive did not hold when last asked, by `sig@edge`: so a
 *  frame made again (a still's second cast, the wall) says so from its first
 *  frame, as the one before it did, and asks again behind it. Derived, and
 *  never load-bearing: a picture not found here is only asked for. */
const MISSED = new Set<string>()
const MISSED_MOST = 256

function missed(key: string, gone: boolean): void {
  MISSED.delete(key)
  if (!gone) return
  MISSED.add(key)
  while (MISSED.size > MISSED_MOST) MISSED.delete(MISSED.values().next().value as string)
}

/** A picture already drawn and still kept, leased at once; null where it is not. */
function keptPicture(context: DecorContext, sig: string, edge: number): { readonly lease: DecorTextureLease; readonly aspect: number } | null {
  const size = DRAWN.get(drawnKey(sig, edge))
  if (!size) return null
  const cache = decorTextureCache()
  const source = photoSource(sig, edge)
  if (!cache.has(DecorTextureCache.key(source, size.width, size.height, PICTURE_SAMPLING))) return null
  const lease = cache.lease(context, source, size.width, size.height, () => undefined, PICTURE_SAMPLING)
  return { lease, aspect: size.width / size.height }
}

/** Keep a drawn picture in the cache, and remember its size. */
function keepPicture(context: DecorContext, sig: string, edge: number, canvas: { readonly width: number; readonly height: number }): DecorTextureLease {
  const key = drawnKey(sig, edge)
  DRAWN.delete(key)
  DRAWN.set(key, { width: canvas.width, height: canvas.height })
  while (DRAWN.size > DRAWN_MOST) DRAWN.delete(DRAWN.keys().next().value as string)
  return decorTextureCache().lease(context, photoSource(sig, edge), canvas.width, canvas.height, ctx => {
    try { ctx?.drawImage(canvas as CanvasImageSource, 0, 0) } catch { /* nothing to draw with */ }
  }, PICTURE_SAMPLING)
}

/** How a picture is brought and drawn: its bytes asked of the scene, drawn
 *  no larger than `edge`. Null where there is nothing to draw. A spec hands
 *  another. */
export type PhotoLoader = (context: DecorContext, sig: string, edge: number) => Promise<{ readonly width: number; readonly height: number } | null>

const loadPicture: PhotoLoader = async (context, sig, edge) => {
  const blob = await pictureBlob(context, sig)
  if (!blob) return null
  return drawPicture(blob, edge)
}

/** The entry's pictures: signatures, each once, in the order put there. */
function photosOf(scene: DecorScene | undefined): string[] {
  let held: readonly unknown[] = []
  try { held = scene?.draft?.read(PHOTO_DRAFT_WORD) ?? [] } catch { held = [] }
  const out: string[] = []
  for (const value of Array.isArray(held) ? held : []) {
    const sig = typeof value === 'string' ? value.toLowerCase() : ''
    if (SIGNATURE.test(sig) && !out.includes(sig)) out.push(sig)
    if (out.length >= PHOTO_MOST) break
  }
  return out
}

// ── its materials ─────────────────────────────────────────────────────

/** A tint that changes nothing: what a textured material is tinted with. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

/** Each moulding, as the look's materials make it. */
export const MOULDING_MATERIAL: Readonly<Record<PhotoMoulding, { readonly name: 'wood' | 'brass'; readonly tint: string }>> = Object.freeze({
  walnut: { name: 'wood', tint: 'walnut' },
  honey: { name: 'wood', tint: 'honey' },
  pale: { name: 'wood', tint: 'pale' },
  gilt: { name: 'brass', tint: 'base' },
})

/** The tier the small parts are painted at, for each tier the frame is
 *  drawn at: the fillet, the mat and the back are narrow or out of sight,
 *  and the picture takes most of what the frame may spend (CT10). */
export const SMALL_TIER: Readonly<Record<Tier, Tier>> = Object.freeze({ high: 'mid', mid: 'mid', low: 'low' })

/** What the frame is made of, at one moulding, look and tier. */
interface Materials {
  readonly key: string
  readonly moulding: MadeMaterial
  readonly fillet: MadeMaterial
  readonly mat: MadeMaterial
  readonly back: MadeMaterial
  readonly glass: MadeMaterial
  destroy(): void
}

function makeMaterials(context: DecorContext, moulding: PhotoMoulding, placement: Placement): Materials {
  const made: MadeMaterial[] = []
  const { support, tier } = placement
  const small = SMALL_TIER[tier]
  try {
    const kind = MOULDING_MATERIAL[moulding]
    const make = (name: Parameters<typeof makeMaterial>[1], tint: string, at: Tier, seed: number): MadeMaterial => {
      const one = makeMaterial(context, name, { tint, support, tier: at, repeat: [1, 1], seed })
      made.push(one)
      return one
    }
    const materials = {
      key: materialsKey(moulding, placement),
      moulding: make(kind.name, kind.tint, tier, 31),
      fillet: make('brass', 'bright', small, 7),
      mat: make('paper', 'sheet', small, 13),
      back: make('paper', 'edge', 'low', 5),
      glass: make('glass', 'tint', tier, 3),
    }
    let gone = false
    return {
      ...materials,
      destroy(): void {
        if (gone) return
        gone = true
        for (const one of made) one.destroy()
      },
    }
  } catch (error) {
    for (const one of made) one.destroy()
    throw error
  }
}

const materialsKey = (moulding: PhotoMoulding, placement: Placement): string =>
  `${moulding}|${placement.tier}|${Object.values(placement.look).join(',')}`

// ── where it stands ───────────────────────────────────────────────────

/** Where the frame stands, as far as what it is made of and how it lies go. */
interface Placement {
  readonly look: Look
  readonly tier: Tier
  /** On the shelf it lies face up; at its place it leans on its strut. */
  readonly lying: boolean
  /** Up close (a press in), it is laid back so its picture meets the eye. */
  readonly close: boolean
  /** The participant's language, as the scene says it: what the card's and
   *  the count's words are painted in. */
  readonly locale: string
  readonly support: MaterialSupport
}

function placementOf(scene: DecorScene | undefined, support: MaterialSupport): Placement {
  return {
    look: scene?.look ?? LOOK,
    tier: scene?.tier ?? 'high',
    lying: (scene?.anchor ?? 'frame') === 'shelf',
    close: (scene?.level ?? 0) > 0,
    locale: scene?.locale ?? '',
    support,
  }
}

// ── what is in the frame ──────────────────────────────────────────────

/** What the frame holds: a picture, or the card that waits for one. Each
 *  remembers the words it was painted with (its card's, its count's), so a
 *  change of language paints it again. */
type Face =
  | { readonly kind: 'picture'; readonly sig: string; readonly lease: DecorTextureLease; readonly aspect: number; readonly width: number; readonly height: number; readonly count: string }
  | { readonly kind: 'waiting'; readonly waiting: PhotoWaiting; readonly sig: string; readonly lease: DecorTextureLease | null; readonly width: number; readonly height: number; readonly fontIn: boolean; readonly turnKey: string; readonly words: string; readonly count: string }

/** The material the face is shown in: a print's satin, under the glass. */
function faceMaterial(p3d: Pixi3D, face: Face): P.BaseMaterial3D {
  const common = { baseColor: NEUTRAL(), specularColor: NEUTRAL() }
  const texture = face.lease?.texture
  return face.kind === 'picture'
    ? new p3d.PhongMaterial({ ...common, label: 'journal:photo:picture', baseColorTexture: texture, shininess: 18, specularStrength: 0.06 })
    : new p3d.PhongMaterial({ ...common, label: 'journal:photo:card', ...(texture ? { baseColorTexture: texture } : {}), shininess: 4, specularStrength: 0 })
}

/** The font the card's words are set in, at a size to ask the page about. */
const CARD_FONT = textFont(TYPE.caption, 16).font

/** Whether the page has the face the card's words are set in. */
function cardFontIn(): boolean {
  try { return !!globalThis.document?.fonts?.check?.(CARD_FONT) } catch { return false }
}

// ── shadows ───────────────────────────────────────────────────────────

/** A shadow, made: a node laid on the desk, and what it holds. */
interface Shade {
  readonly node: P.Container3D
  readonly textureBytes: number
  destroy(): void
}

/** Shadows that fade in and out together with the pose. */
interface Fade {
  readonly nodes: readonly P.Container3D[]
  readonly alphas: readonly { readonly material: P.BaseMaterial3D; readonly alpha: number }[]
  weight: number
}

function fadeOf(...shades: Shade[]): Fade {
  const alphas = shades.flatMap(shade => shade.node.children.map(child => {
    const material = (child as unknown as P.Mesh3D).material
    return { material, alpha: material.alpha }
  }))
  return { nodes: shades.map(shade => shade.node), alphas, weight: 1 }
}

function fadeTo(fade: Fade, weight: number): void {
  if (Math.abs(fade.weight - weight) < 1e-4) return
  fade.weight = weight
  for (const node of fade.nodes) node.visible = weight > 1e-3
  for (const one of fade.alphas) one.material.alpha = one.alpha * weight
}

/** Where a shadow lies: a breath above the desk it falls on. */
const ON_DESK = 0.01

/**
 * PROPPED ON ITS STRUT (V5): a tight dark line where the foot of the frame
 * meets the desk, a small one under the strut's foot, and its cast: the
 * frame's own shape thrown from its foot away from the key, as far as its
 * top's height throws it, softer the further it falls. Nothing rises above
 * its top rail or spreads past its rail on the key's side.
 *
 *   foot    the contact line under the bottom rail: its depth, how strong
 *   strut   the contact under the strut's foot
 *   cast    how strong; its soft edge, at the foot and per centimetre of
 *           height; how much of the soft edge leans away from the key
 */
export const PROPPED_SHADOW = Object.freeze({
  foot: { front: 0.3, behind: 0.15, soft: 0.28, alpha: 0.32 },
  strut: { depth: 0.6, lift: 0.08 },
  cast: { alpha: 0.2, soft: 1.1, softPerCm: 0.34, lean: 1 },
})

/** In the hand, its shadow is lighter than propped, softer, and the frame's
 *  own shape, thrown from where it is held: never a broad box. */
export const HELD_SHADOW = Object.freeze({ alpha: 0.14, soft: 2.2, softPerCm: 0.28 })

/** A point on the desk: across, and up the page. */
interface DeskPoint { readonly x: number; readonly y: number }

/**
 * A soft shadow laid over four corners on the desk (from the near left,
 * round), in the look's shadow colour through a square soft mask whose full
 * middle is `plateau` of it each way. Unlit, laid over the desk.
 */
function maskShade(context: DecorContext, look: Look, tier: Tier, corners: readonly [DeskPoint, DeskPoint, DeskPoint, DeskPoint], plateau: DeskPoint, alpha: number): Shade {
  const { pixi, p3d } = context
  const size = SHADOW_MASK_SIZE[tier]
  const things: { destroy(): void }[] = []
  const node = new p3d.Container3D()
  try {
    const mask = new pixi.Texture({
      source: new pixi.BufferImageSource({
        resource: paintShadowMask(size, plateau, false),
        width: size, height: size, format: 'rgba8unorm',
        autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', addressMode: 'clamp-to-edge',
      }),
    })
    things.push({ destroy: () => mask.destroy(true) })
    const [a, b, c, d] = corners
    const geometry = new p3d.Geometry3D(quadArrays([[a.x, a.y, 0], [b.x, b.y, 0], [c.x, c.y, 0], [d.x, d.y, 0]]))
    things.push(geometry)
    const material = new p3d.FlatMaterial({ baseColor: toNumber(look.shadow), baseColorTexture: mask, alphaMode: 'blend', alpha: Math.min(SHADOW_STRONGEST, alpha), fog: false })
    things.push(material)
    const quad = new p3d.Mesh3D({ geometry, material, parent: node, castShadow: false, receiveShadow: false })
    quad.eventMode = 'none'
  } catch (error) {
    try { node.destroy({ children: true }) } catch { /* never made */ }
    for (const thing of things) { try { thing.destroy() } catch { /* already gone */ } }
    throw error
  }
  let gone = false
  return {
    node,
    textureBytes: Math.round(size * size * 4 * (4 / 3)),
    destroy(): void {
      if (gone) return
      gone = true
      try { node.destroy({ children: true }) } catch { /* already gone */ }
      for (const thing of things) { try { thing.destroy() } catch { /* already gone */ } }
    },
  }
}

/**
 * The shadow a frame `wide` across throws on the desk when its foot edge is
 * `foot.height` above the desk at `foot.y` up the page, and its top edge
 * `top.height` above it at `top.y`: each edge thrown away from the key as
 * far as its height throws it (`shadowFall`), the soft edge growing with
 * the height and leaning away from the key. The four corners and the
 * plateau a mask is laid with.
 */
export function castCorners(
  wide: number,
  foot: { readonly y: number; readonly height: number },
  top: { readonly y: number; readonly height: number },
  soft: { readonly base: number; readonly perCm: number; readonly lean?: number },
): { readonly corners: readonly [DeskPoint, DeskPoint, DeskPoint, DeskPoint]; readonly plateau: DeskPoint } {
  const near = shadowFall(KEY_FROM, foot.height), far = shadowFall(KEY_FROM, top.height)
  const edge = soft.base + soft.perCm * Math.max(foot.height, top.height)
  const lean = (soft.lean ?? 0) * edge
  const half = wide / 2 + edge
  // Up the page the soft edge runs past the far edge as far as its height
  // softens it, and only a little past the near one (the near edge is where
  // it touches, or nearly: the foot's own contact line darkens it there).
  const nearSoft = soft.base * 0.35
  const y0 = foot.y + near.y - nearSoft, y1 = top.y + far.y + edge
  const tall = Math.max(1e-3, y1 - y0)
  return {
    corners: [
      { x: near.x - half + lean, y: y0 }, { x: near.x + half + lean, y: y0 },
      { x: far.x + half + lean, y: y1 }, { x: far.x - half + lean, y: y1 },
    ],
    plateau: { x: wide / (wide + 2 * edge), y: Math.max(0, (tall - edge - nearSoft) / tall) },
  }
}

// ── making it ─────────────────────────────────────────────────────────

/** One making of everything the frame draws, one way up, at one place. */
interface Built {
  readonly desk: P.Container3D
  readonly owned: Owned
  readonly measure: FrameMeasure
  readonly room: { readonly centre: { x: number; y: number; z: number }; readonly extent: { x: number; y: number; z: number } }
  readonly pose: P.Container3D
  readonly hinge: P.Container3D
  readonly tilt: number
  readonly shadows: { readonly down: Fade; readonly up: Fade }
  readonly shadowBytes: number
  /** The sheen's and the count's pictures, in bytes. */
  readonly wornBytes: number
  readonly triangles: number
  readonly parts: Set<P.Container3D>
}

function add<T extends P.Container3D>(parent: P.Container3D, child: T): T {
  parent.addChild(child)
  return child
}

/** What a making wears over the frame: the count's words, where it shows one. */
interface Worn {
  readonly count: string
  readonly fontIn: boolean
}

function build(context: DecorContext, props: PhotoProps, placement: Placement, measure: FrameMeasure, aspect: number, materials: Materials, face: P.BaseMaterial3D, worn: Worn): Built {
  const { p3d } = context
  const owned = new Owned()
  const parts = new Set<P.Container3D>()
  const tilt = placement.lying ? 0 : placement.close ? CLOSE_TILT : PROP_TILT
  const room = frameRoom(measure, tilt)
  const desk = new p3d.Container3D()
  desk.label = 'journal:photo'
  desk.position.set(-room.centre.x, -room.centre.y, -room.centre.z)
  const look = placement.look
  try {
    const shapes = frameShapes(measure, props.mat, aspect)
    const mesh = (arrays: ShapeArrays, material: P.BaseMaterial3D, parent: P.Container3D, part: string): P.Mesh3D => {
      const geometry = owned.thing(new p3d.Geometry3D(arrays))
      const made = new p3d.Mesh3D({
        geometry, material, parent,
        castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
      })
      made.label = `${PHOTO_PART_LABEL}${part}`
      parts.add(made)
      return made
    }
    /** A painting it wears over a part, kept in the texture cache, seen through blending. */
    const wear = (source: DecorSource, size: { readonly width: number; readonly height: number }, paint: (ctx: CanvasRenderingContext2D | null, width: number, height: number) => void): P.BaseMaterial3D => {
      const lease = decorTextureCache().lease(context, source, size.width, size.height, paint, { repeat: false, anisotropy: 4 })
      owned.thing({ destroy: () => lease.destroy() })
      return owned.thing(new p3d.FlatMaterial({ baseColor: NEUTRAL(), baseColorTexture: lease.texture, alphaMode: 'blend', fog: false }))
    }

    // Its shadows, on the desk: resting, and in the hand.
    const contact = (options: Omit<ContactShadowOptions, 'tier'>, at: DeskPoint): Shade => {
      const made = owned.thing(makeContactShadow(context, { look, fall: height => shadowFall(KEY_FROM, height) }, { ...options, round: false, tier: placement.tier }))
      made.node.position.set(at.x, at.y, ON_DESK)
      desk.addChild(made.node)
      return made
    }
    const masked = (cast: ReturnType<typeof castCorners>, alpha: number): Shade => {
      const made = owned.thing(maskShade(context, look, placement.tier, cast.corners, cast.plateau, alpha))
      made.node.position.set(0, 0, ON_DESK + 2e-3)
      desk.addChild(made.node)
      return made
    }
    const wide = measure.outer.x * 2, tall = measure.outer.y * 2
    let downs: Shade[]
    if (placement.lying) {
      downs = [contact({ width: wide, depth: tall, lift: measure.depth, level: 'contact' }, { x: 0, y: measure.outer.y })]
    } else {
      // Its foot touches the desk along its bottom back edge: a tight dark
      // line there, darkest where it touches, fading toward the viewer, a
      // hair away from the key.
      const line = PROPPED_SHADOW.foot
      const y0 = -line.front - line.soft, y1 = line.behind
      const x0 = -wide / 2 - line.soft * 0.4, x1 = wide / 2 + line.soft
      const foot = masked({
        corners: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }],
        plateau: { x: wide / (x1 - x0), y: Math.max(0, (y1 - y0 - 2 * line.soft) / (y1 - y0)) },
      }, line.alpha)
      const toe = strutFoot(measure, tilt)
      const strut = contact({ width: STRUT.wide, depth: PROPPED_SHADOW.strut.depth, lift: PROPPED_SHADOW.strut.lift, level: 'contact' }, { x: toe.x, y: toe.y })
      const cast = masked(castCorners(wide, { y: 0, height: 0 }, { y: tall * Math.cos(tilt), height: tall * Math.sin(tilt) },
        { base: PROPPED_SHADOW.cast.soft, perCm: PROPPED_SHADOW.cast.softPerCm, lean: PROPPED_SHADOW.cast.lean }), PROPPED_SHADOW.cast.alpha)
      downs = [cast, foot, strut]
    }
    // In the hand: its foot raised a full lift, its top as it is turned.
    const heldFoot = LIFT_HEIGHT
    const upShade = masked(castCorners(wide, { y: 0, height: heldFoot }, { y: tall * Math.cos(CARRY_TILT), height: heldFoot + tall * Math.sin(CARRY_TILT) },
      { base: HELD_SHADOW.soft, perCm: HELD_SHADOW.softPerCm, lean: 0.6 }), HELD_SHADOW.alpha)
    const down = fadeOf(...downs)
    const up = fadeOf(upShade)

    // The frame, hung from its foot.
    const pose = add(desk, new p3d.Container3D())
    const frame = add(pose, new p3d.Container3D())
    frame.position.set(0, measure.outer.y, 0)
    mesh(shapes.moulding, materials.moulding.material, frame, 'moulding')
    mesh(shapes.fillet, materials.fillet.material, frame, 'fillet')
    if (shapes.mat) mesh(shapes.mat, materials.mat.material, frame, 'mat')
    mesh(shapes.picture, face, frame, 'picture')
    mesh(shapes.board, materials.back.material, frame, 'back')
    // Which picture of how many, pencilled on the mat (only where it has one).
    let wornBytes = 0, extra = 0
    if (shapes.mat && worn.count) {
      mesh(countArrays(measure), wear(countSource(look, worn.count, worn.fontIn), COUNT_SIZE,
        (ctx, w, h) => paintCount(ctx, w, h, look, worn.count)), frame, 'count')
      wornBytes += COUNT_SIZE.width * COUNT_SIZE.height * 4 * (4 / 3)
      extra += 2
    }
    // The glass last, so it is drawn over what it covers; its sheen over it.
    mesh(shapes.glass, materials.glass.material, frame, 'glass')
    mesh(sheenArrays(measure), wear(sheenSource(look, SHEEN_SIZE.width, SHEEN_SIZE.height), SHEEN_SIZE,
      (ctx, w, h) => paintSheen(ctx, w, h, look)), frame, 'sheen')
    wornBytes += SHEEN_SIZE.width * SHEEN_SIZE.height * 4 * (4 / 3)
    extra += 2
    const hinge = add(frame, new p3d.Container3D())
    hinge.position.set(0, STRUT.hinge, 0)
    mesh(shapes.strut, materials.back.material, hinge, 'strut')

    return {
      desk, owned, measure, room, pose, hinge, tilt, parts,
      shadows: { down, up },
      shadowBytes: [...downs, upShade].reduce((sum, one) => sum + one.textureBytes, 0),
      wornBytes: Math.round(wornBytes),
      triangles: triangles(shapes) + extra + (downs.length + 1) * 2,
    }
  } catch (error) {
    owned.release(desk)
    throw error
  }
}

function teardown(built: Built): void {
  built.owned.release(built.desk)
}

/** Stand it as the pose says: `lifted` from 0 to 1 and a hop in centimetres. */
function stand(built: Built, lifted: number, hop: number): void {
  const { measure } = built
  const tilt = built.tilt + (CARRY_TILT - built.tilt) * Math.min(1, lifted)
  const lift = lyingLift(built.tilt) + LIFT_HEIGHT * lifted + hop
  built.pose.position.set(0, 0, lift)
  built.pose.rotation.x = tilt
  // The strut keeps the way it was set to stand on the desk, in the hand too.
  built.hinge.rotation.x = -strutSwing(measure, built.tilt)
  // In the hand, its shadow lets go of it and falls away from the key.
  const held = Math.min(1, lifted)
  fadeTo(built.shadows.down, 1 - held)
  fadeTo(built.shadows.up, held)
}

// ── its motion ────────────────────────────────────────────────────────

/** One value on its way from one place to another, from `start` for `span` seconds. */
interface Tween { from: number; to: number; start: number; span: number; readonly ease: Ease }

const held = (value: number, ease: Ease): Tween => ({ from: value, to: value, start: 0, span: 0, ease })

function valueOf(tween: Tween, time: number): number {
  if (tween.span <= 0 || time >= tween.start + tween.span) return tween.to
  return tween.from + (tween.to - tween.from) * easeAt(tween.ease, Math.max(0, (time - tween.start) / tween.span))
}

function aim(tween: Tween, to: number, time: number, span: number): void {
  tween.from = valueOf(tween, time)
  tween.to = to
  tween.start = time
  tween.span = span
}

/** How high a press with nothing to show makes it settle, as a part of a hop. */
export const PRESS_SETTLE = 0.35

/** What is wanted in the frame now, before it is made. */
type Wanted =
  | { readonly kind: 'picture'; readonly sig: string; readonly kept: { readonly lease: DecorTextureLease; readonly aspect: number } }
  | { readonly kind: 'waiting'; readonly waiting: PhotoWaiting; readonly sig: string }

export interface PhotoMakeOptions {
  /** How a picture is brought and drawn. Left out, from the scene (kit/pictures.ts). */
  readonly load?: PhotoLoader
}

/** Make one photo frame. Exported for the frames and harnesses that ask
 *  more of it than a decoration is asked (`PhotoInstance`). */
export function makePhoto(context: DecorContext, given?: PhotoProps, options: PhotoMakeOptions = {}): PhotoInstance {
  const scene = context.scene
  const support = materialSupport(context)
  const load = options.load ?? loadPicture
  let props: PhotoProps = decorProps(PHOTO_SCHEMA, given).props
  let placement = placementOf(scene, support)
  const node = new context.p3d.Container3D()
  node.label = 'journal:photo:node'

  let now = 0
  let gone = false
  let hoverOn = false
  let carryOn = false
  let hopAt = -1
  let hopSize = 1
  let made = false
  const lift = held(0, EASE.arrive)

  let photos = photosOf(scene)
  let at = 0
  /** `sig@edge` of a picture the hive did not hold when it was asked. */
  const missing = new Set<string>()
  /** `sig@edge` being brought now. */
  let asking = ''

  let materials: Materials
  try {
    materials = makeMaterials(context, props.moulding, placement)
  } catch (error) {
    try { node.destroy({ children: true }) } catch { /* already gone */ }
    throw error
  }
  let face: Face | null = null
  /** The count whose face was last waited for: asked once each. */
  let countFontAsked = ''
  let faceStuff: P.BaseMaterial3D | null = null
  let built: Built | null = null
  const kindNow = (): Face['kind'] | undefined => face?.kind

  const travel = (): number => {
    const pace = motionFor(!!scene?.calm)
    return pace.moves ? pace.settle / 1000 : 0
  }
  const hop = (): number => {
    const span = MOTION.settle / 1000
    if (hopAt < 0 || now - hopAt >= span) return 0
    return HOP_HEIGHT * hopSize * Math.sin((Math.PI * (now - hopAt)) / span)
  }
  const hopNow = (size: number): void => {
    if (travel() <= 0) return
    hopAt = now
    hopSize = size
  }
  const show = (): void => { if (built) stand(built, valueOf(lift, now), hop()) }
  const edge = (): number => pictureEdgeFor(context)
  const say = (key: string, params?: Record<string, string | number>): string =>
    photoWord(key, scene ? ((k, p) => scene.t(k, p)) : undefined, params)
  /** What is pencilled on the mat: which of how many, where there is more than one. */
  const countWords = (): string => (photos.length > 1 ? photoCount(at, photos.length, scene ? ((k, p) => scene.t(k, p)) : undefined) : '')

  /** What should be in the frame now. A picture already drawn is leased at once. */
  const want = (): Wanted => {
    const sig = photos[at] ?? ''
    if (!sig) return { kind: 'waiting', waiting: 'empty', sig: '' }
    const e = edge()
    const kept = keptPicture(context, sig, e)
    if (kept) return { kind: 'picture', sig, kept }
    if (missing.has(drawnKey(sig, e))) return { kind: 'waiting', waiting: 'missing', sig }
    void bring(sig, e)
    // Missing when last asked, anywhere: said so at once while it is asked again.
    return { kind: 'waiting', waiting: MISSED.has(drawnKey(sig, e)) ? 'missing' : 'loading', sig }
  }

  /** Bring a picture, then show it if it is still wanted. */
  const bring = async (sig: string, e: number): Promise<void> => {
    const key = drawnKey(sig, e)
    if (asking === key || gone) return
    asking = key
    let canvas: { readonly width: number; readonly height: number } | null = null
    try { canvas = await load(context, sig, e) } catch { canvas = null }
    if (asking === key) asking = ''
    if (gone) return
    if (!canvas || !(canvas.width > 0) || !(canvas.height > 0)) { missing.add(key); missed(key, true) }
    else {
      missing.delete(key)
      missed(key, false)
      // Kept warm whether or not it is still wanted; given back at once, so
      // only what the frame shows is held.
      keepPicture(context, sig, e, canvas).destroy()
    }
    // Shown only where it is still the picture wanted, at the edge it would be worn at now.
    if ((photos[at] ?? '') !== sig || edge() !== e) return
    const before = kindNow()
    // Nobody waits on this: a making that fails leaves what was shown.
    try { settle() } catch { return }
    if (made && before !== 'picture' && kindNow() === 'picture') hopNow(1)
  }

  /** The card's lease for an opening, painted once a source. */
  const cardFor = (words: string, waiting: PhotoWaiting, measure: FrameMeasure): { lease: DecorTextureLease | null; width: number; height: number; fontIn: boolean } => {
    const open = pictureOpening(measure, props.mat)
    const size = printSize(placement.tier, open.right - open.left, open.top - open.bottom)
    const fontIn = cardFontIn()
    const look = placement.look
    let lease: DecorTextureLease | null = null
    try {
      lease = decorTextureCache().lease(context, printSource(look, words, waiting, size.width, size.height, fontIn), size.width, size.height,
        (ctx, width, height) => paintPrint(ctx, width, height, look, words), { repeat: false, anisotropy: 4 })
    } catch { lease = null }
    if (!fontIn) {
      // Painted again once the face its words are set in has arrived.
      void fontReady(CARD_FONT).then(ready => {
        if (!ready || gone || face?.kind !== 'waiting' || face.fontIn) return
        try { settle(true) } catch { /* what was shown stays */ }
      })
    }
    return { lease, ...size, fontIn }
  }

  const turnKey = (): string => `${props.shape}|${props.mat ? 1 : 0}|${placement.tier}|${placement.locale}|${materials.key}`

  /** Make what is in the frame match what is wanted. `force` makes it again
   *  whatever it shows (its props, its place, its look changed). */
  const settle = (force = false): void => {
    if (gone) return
    const wanted = want()
    const count = countWords()
    const words = wanted.kind === 'waiting' ? say(photoWaitingKey(wanted.waiting)) : ''
    if (!force && face && wanted.kind === face.kind && wanted.sig === face.sig && face.count === count
      && (wanted.kind === 'picture' || (face.kind === 'waiting' && face.waiting === wanted.waiting && face.turnKey === turnKey() && face.words === words))) {
      if (wanted.kind === 'picture') wanted.kept.lease.destroy()
      return
    }
    const aspect = wanted.kind === 'picture' ? wanted.kept.aspect : null
    const measure = frameMeasure(photoTurn(props.shape, aspect))
    let next: Face
    if (wanted.kind === 'picture') {
      const size = DRAWN.get(drawnKey(wanted.sig, edge()))
      next = { kind: 'picture', sig: wanted.sig, lease: wanted.kept.lease, aspect: wanted.kept.aspect, width: size?.width ?? 0, height: size?.height ?? 0, count }
    } else {
      const card = cardFor(words, wanted.waiting, measure)
      next = { kind: 'waiting', waiting: wanted.waiting, sig: wanted.sig, lease: card.lease, width: card.width, height: card.height, fontIn: card.fontIn, turnKey: turnKey(), words, count }
    }
    const open = pictureOpening(measure, props.mat)
    let stuff: P.BaseMaterial3D | null = null
    let nextBuilt: Built
    const fontIn = cardFontIn()
    try {
      stuff = faceMaterial(context.p3d, next)
      nextBuilt = build(context, props, placement, measure, next.kind === 'picture' ? next.aspect : (open.right - open.left) / (open.top - open.bottom),
        materials, stuff, { count, fontIn })
    } catch (error) {
      try { stuff?.destroy() } catch { /* never made */ }
      next.lease?.destroy()
      throw error
    }
    const was = { built, face, stuff: faceStuff }
    built = nextBuilt
    face = next
    faceStuff = stuff
    node.addChild(nextBuilt.desk)
    if (was.built) teardown(was.built)
    try { was.stuff?.destroy() } catch { /* already gone */ }
    was.face?.lease?.destroy()
    show()
    if (count && !fontIn && countFontAsked !== count) {
      // The count pencilled before its face arrived is pencilled again once it has.
      countFontAsked = count
      void fontReady(CARD_FONT).then(ready => {
        if (!ready || gone || face?.count !== count) return
        try { settle(true) } catch { /* what was shown stays */ }
      })
    }
  }

  /** The entry's pictures changed: a picture just put there is shown; else
   *  the one shown stays shown where it still is. */
  const photosChanged = (): void => {
    const shown = photos[at] ?? ''
    const next = photosOf(scene)
    const added = next.filter(sig => !photos.includes(sig))
    photos = next
    if (added.length) at = next.indexOf(added[added.length - 1]!)
    else at = Math.max(0, next.indexOf(shown))
    settle()
  }

  /** Make its materials again (its moulding, its look or its tier changed).
   *  All or nothing: where the frame cannot be made with the new ones, it
   *  keeps the old ones and what it showed. */
  const remakeMaterials = (): void => {
    const was = materials
    const fresh = makeMaterials(context, props.moulding, placement)
    materials = fresh
    try {
      settle(true)
    } catch (error) {
      materials = was
      fresh.destroy()
      throw error
    }
    was.destroy()
  }

  const next = (): void => {
    if (gone || photos.length < 2) return
    at = (at + 1) % photos.length
    settle()
  }
  const look = (): boolean => !gone && (scene?.level ?? 0) <= 0 && !!scene?.enter()
  /** Ask the scene to open its chooser of pictures, where it can. */
  const canChoose = (): boolean => !gone && photos.length < PHOTO_MOST && !!chooserOf(scene)
  const choose = (): boolean => {
    const chooser = canChoose() ? chooserOf(scene) : null
    if (!chooser) return false
    try { chooser(PHOTO_DRAFT_WORD) } catch { return false }
    return true
  }
  /** A press with nothing to show: it settles once under the finger. */
  const settleOnce = (): void => {
    hopNow(PRESS_SETTLE)
    show()
  }
  const lifted = (): number => (carryOn ? 1 : hoverOn ? HOVER_LIFT : 0)
  const poseTo = (): void => {
    aim(lift, lifted(), now, travel())
    show()
  }

  const acts: readonly DecorAct[] = Object.freeze([
    {
      key: PHOTO_KEYS.look,
      label: photoEnglish(PHOTO_KEYS.look),
      ready: () => !gone && !!scene && (scene.level ?? 0) <= 0,
      run: (): void => { look() },
    },
    {
      key: PHOTO_KEYS.next,
      label: photoEnglish(PHOTO_KEYS.next),
      ready: () => !gone && photos.length > 1,
      run: (): void => { next() },
    },
    {
      key: PHOTO_KEYS.choose,
      label: photoEnglish(PHOTO_KEYS.choose),
      ready: canChoose,
      run: (): void => { choose() },
    },
  ])

  const instance: PhotoInstance = {
    node,
    get extent() { return built!.room.extent },
    rest: PHOTO_REST,
    portable: true,
    acts,
    get posture(): PhotoPosture { return carryOn ? 'carried' : hoverOn ? 'hovered' : 'rest' },
    get showing(): PhotoProps { return { ...props } },
    get shown(): PhotoShown {
      const state = face?.kind === 'picture' ? 'picture' : face?.kind === 'waiting' ? face.waiting : 'empty'
      return { state, sig: face?.sig ?? '', at, count: photos.length }
    },
    get textureBytes(): number {
      const faceBytes = face && face.lease ? Math.round(face.width * face.height * 4 * (4 / 3)) : 0
      const own = [materials.moulding, materials.fillet, materials.mat, materials.back, materials.glass].reduce((sum, one) => sum + one.textureBytes, 0)
      return own + faceBytes + (built?.shadowBytes ?? 0) + (built?.wornBytes ?? 0)
    },
    get triangles(): number { return built?.triangles ?? 0 },

    next,

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      show()
    },

    tap(_part: P.Container3D): DecorAsk | void {
      if (gone) return
      // Empty: one press reaches the chooser, where the scene has one.
      if (!photos.length && choose()) return
      if (look()) return
      // Up close (or nowhere to step): the next picture, else another to add.
      if (photos.length > 1) { next(); return }
      if (choose()) return
      settleOnce()
    },

    hovered(on: boolean): void {
      if (gone) return
      hoverOn = !!on
      poseTo()
    },

    carried(on: boolean): void {
      if (gone) return
      carryOn = !!on
      poseTo()
    },

    set(given: Partial<PhotoProps>): void {
      if (gone) return
      const was = props
      // Only the fields given change; a value its field refuses changes nothing.
      const read = decorProps(PHOTO_SCHEMA, given)
      const refused = new Set(read.refused.map(refusal => refusal.field))
      const fields: object = given && typeof given === 'object' ? given : {}
      const pick = <K extends keyof PhotoProps>(field: K): PhotoProps[K] =>
        Object.hasOwn(fields, field) && !refused.has(field) && !refused.has('') ? read.props[field] : was[field]
      props = { moulding: pick('moulding'), mat: pick('mat'), shape: pick('shape') }
      try {
        if (props.moulding !== was.moulding) remakeMaterials()
        else if (props.mat !== was.mat || props.shape !== was.shape) settle(true)
      } catch {
        // Not made: it keeps showing what it was, as it was.
        props = was
      }
    },

    dispose(): void {
      if (gone) return
      gone = true
      stopScene?.()
      try { stopDraft?.() } catch { /* already stopped */ }
      try {
        if (built) teardown(built)
      } finally {
        try { faceStuff?.destroy() } catch { /* already gone */ }
        face?.lease?.destroy()
        materials.destroy()
        try { node.destroy({ children: true }) } catch { /* already gone */ }
      }
    },
  }

  let stopScene: (() => void) | undefined
  let stopDraft: (() => void) | undefined
  try {
    settle(true)
  } catch (error) {
    gone = true
    materials.destroy()
    try { node.destroy({ children: true }) } catch { /* already gone */ }
    throw error
  }
  // Told of changes only once it is made: a making that fails leaves nobody listening.
  try {
    stopScene = scene?.watch(() => {
      if (gone) return
      const next = placementOf(scene, support)
      const look = next.look !== placement.look || next.tier !== placement.tier
      const lies = next.lying !== placement.lying || next.close !== placement.close || next.locale !== placement.locale
      const was = placement
      placement = next
      // The content when it comes: what was not held is asked for again.
      missing.clear()
      try {
        if (look) remakeMaterials()
        else settle(lies)
      } catch {
        // Not made again: it keeps what it showed, where it stood.
        placement = was
      }
    })
    stopDraft = scene?.draft?.watch?.(word => {
      if (gone || word !== PHOTO_DRAFT_WORD) return
      try { photosChanged() } catch { /* what was shown stays */ }
    })
  } catch (error) {
    instance.dispose()
    throw error
  }
  made = true
  return instance
}

// ── the artifact ──────────────────────────────────────────────────────

export const photoDecor: DecorArtifactV2<typeof PHOTO_SCHEMA> = {
  name: 'photo',
  label: photoEnglish(PHOTO_KEYS.label),
  labelKey: PHOTO_KEYS.label,
  shortKey: PHOTO_KEYS.short,
  hint: photoEnglish(PHOTO_KEYS.hint),
  hintKey: PHOTO_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M20 26 L80 26 L80 74 L20 74 Z M26 32 L26 68 L74 68 L74 32 Z' },
    { path: 'M30 64 L44 46 L54 57 L61 50 L70 64 Z' },
    { dot: [62, 41, 4] },
  ],
  role: 'frame',
  schema: PHOTO_SCHEMA,
  // One press deeper it is shown alone and whole, the picture up close.
  depth: 'photo',
  // Its picture for the wall: at rest, long after it was made.
  still: { at: 1 },
  make: (context, props) => makePhoto(context, props),
}
