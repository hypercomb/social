// revolucionstyle.com/decor/artifacts/ratings/ratings-decor.ts
//
// THE RATINGS BOARD: four marks set by hand (plan 9.3, W2-03). One artifact
// (kit/decor.ts, role `prop`): it stands on its own, carries its own look,
// and depends on no other artifact.
//
// WHAT IT IS. A pegging board of the kind a smoking room keeps for its card
// games, made for marks (ratings-shape.ts): a walnut frame, mitred, round a
// pale maple panel set in with a line of brass stringing; one row for each
// thing a smoke is marked on, its name engraved and inked; five bored holes
// along each row, each ringed in brass, its count of pips engraved under it;
// and a turned brass peg in every hole, its head standing a touch proud,
// waiting to be taken up. A mark of four is the first four pegs of its row
// drawn up out of the board, each casting its own short shadow across the
// panel.
//
// TWO FORMS. Drawn wide enough, the names stand in a column at the left;
// drawn narrow (a phone), each name is written across the panel above its
// own five holes, so each hole's cell is wide enough for a finger (plan 7.7,
// 2.75rem). The board reads how large the frame draws it
// (`DecorScene.pixelsPerUnit`) and takes the form that keeps every cell
// that large (ratings-shape.ts `formFor`).
//
// WHAT A PRESS DOES. In the room a press takes the board up, one press
// deeper, where it is shown alone and whole (its `depth` is its own word),
// a little more face on. There, a press on a hole sets that mark: the row's
// pegs rise one after another, quickly, up to the one pressed, and those
// past it sink. A press on the mark a row already holds takes the mark
// back, and every peg of the row sinks. Where the scene cannot take it
// deeper (no scene, a bare stage, the deepest level), a press on a hole
// marks at once. A press anywhere in a hole's cell lands on its peg.
//
// WHAT IT SHOWS BEFORE A PRESS. Under the pointer, the hole it is over is
// ringed in light, and the pegs a press there would raise lean up a little
// while those it would sink dip, within a state change's time: what a press
// will do is seen before it is done. A row a key is working (its acts) has
// a lit brass line run under it: focus is always visible (plan 7.7).
//
// WITHOUT A POINTER every row offers two acts (`acts`), in its own words:
// one mark more, one mark less, each ready only while it can be done. What
// every row holds is said in words (`spoken`), for the page to mirror.
//
// WHAT IT KEEPS. Numbers only, in the entry, through the scene (kit/scene.ts
// `draft`): each row's mark under its own draft word, `rating:<word>`, one
// whole number from 1 to 5, nothing when unmarked (ratings-marks.ts). It
// never writes under `burn` or `draw`: those words hold the seals' answers,
// and the seals keep them. With no scene it keeps its marks to itself, and
// they are lost with it.
//
// HANDLED. Under the pointer it rises a little off what it rests on; carried,
// higher, and its shadow lets go of it, longer and lighter. With less motion
// asked for (`calm`), nothing travels: a mark changes by a cross-fade, the
// pegs that leave fading out where they stood as the ones that come fade in
// where they stand (plan 7.5).
//
// THE ROWS ARE DATA (ratings-marks.ts): the rating words the journal's
// default form offers, in its order. Its props are only what it is made of:
// a walnut frame, or a honey one.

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
  type DecorSpoken,
} from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import { blankCanvas, canvasTexture, refreshTexture, type PaintCanvas } from '../../kit/canvas-texture.js'
import { fontReady } from '../../kit/text-layout.js'
import type { DecorScene } from '../../kit/scene.js'
import {
  EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, TYPE_FAMILY, easeAt, mix, motionFor, toNumber,
  type Ease, type Hex, type Look, type Tier,
} from '../../look/journal-look.js'
import { makeMaterial, materialSupport, type MaterialSupport } from '../../look/materials.js'
import {
  SHADOW_MASK_SIZE, makeContactShadow, paintShadowMask, shadowFall, type ContactShadow, type ContactShadowOptions,
} from '../../look/light.js'
import { FACE_DENSITY, paintFace, woodMaps, type FittedWords } from './ratings-face.js'
import {
  RATINGS_WORD, draftValues, loweredMark, markOf, pressedMark, raisedMark, ratingDraftWord, ratingOfDraftWord, ratingRows,
} from './ratings-marks.js'
import {
  BOARD, LIFT, MARKS, PEG, boardLayout, focusAt, boardRoom, facePicture, formFor, pegFoot, ratingsShapes, triangles,
  type BoardLayout, type FacePicture, type Point3, type RatingsForm, type RatingsShapes, type ShapeArrays,
} from './ratings-shape.js'
import {
  RATINGS_KEYS, lowerKey, lowerLabel, markSaid, raiseKey, raiseLabel, ratingsEnglish, ratingsWord, rowName, type RatingsSay,
} from './ratings-words.js'

// ── what it varies by ─────────────────────────────────────────────────

/** The woods its frame can be made of: the look's walnut, or its honey. */
export const RATINGS_WOODS = Object.freeze(['walnut', 'honey'] as const)

/**
 * Its props, kept on its own tile (kit/settings/):
 *
 *   wood  what its frame is made of; the panel is always pale maple, so the
 *         words on it read the same on either
 */
export const RATINGS_SCHEMA = {
  wood: { kind: 'choice', default: 'walnut', options: RATINGS_WOODS },
} as const satisfies DecorPropsSchema

export type RatingsProps = DecorPropsOf<typeof RATINGS_SCHEMA>

/** How it likes to be looked at in the room: from in front and above, its
 *  far edge tipped away, so a raised peg is seen standing. It never sways. */
export const RATINGS_REST = Object.freeze({ yaw: 0, pitch: -0.5, sway: 0 })
/** One press deeper, where it is marked: more nearly face on, so its rows
 *  are not shortened and each cell is as tall as it is wide. */
export const RATINGS_REST_DEEP = Object.freeze({ yaw: 0, pitch: -0.36, sway: 0 })

/** Each mesh is labelled by what it is (`journal:ratings:peg:burn:4`), so a
 *  frame or a harness can find a hole to press. */
export const RATINGS_LABEL = 'journal:ratings'

/** Where a press landed: a hole of a row (its mark, 1 to 5), or the board. */
export type RatingsPart = { readonly row: number; readonly mark: number } | 'board'

/** The row a key or a pointer is on, and the hole the pointer is over. */
export interface RatingsFocus { readonly row: number; readonly mark: number | null }

/** The board, made: a decoration, and what more a frame or a harness may ask. */
export interface RatingsInstance extends DecorInstance<RatingsProps> {
  /** The rows it marks, by word, in order. */
  readonly rows: readonly string[]
  /** Each row's mark now, 0 for none. */
  readonly marks: readonly number[]
  /** How it is laid out now: names in a column (`wide`) or above each row (`tall`). */
  readonly form: RatingsForm
  /** The row a pointer is over (and its hole), else the row a key last
   *  worked; null for neither. */
  readonly focused: RatingsFocus | null
  /** What it costs the frame: triangles drawn, and its pictures' memory. */
  readonly budget: { readonly triangles: number; readonly textureBytes: number }
  /** How each row's name was set on the face: smaller, wrapped or pressed
   *  narrower to fit, never cut. Empty where there was no canvas to set on. */
  readonly fitted: readonly FittedWords[]
  /** What every row holds, said: what the page mirrors for assistive tools. */
  readonly spoken: DecorSpoken
  /** The press a hole is heard by: the peg of row `row`, mark `mark` (1 to 5). */
  peg(row: number, mark: number): P.Container3D | null
  /** Set a row's mark (0: none), as a press would set it, and keep it. */
  mark(row: number, mark: number): void
  /** A pointer came over hole `mark` of row `row`, or left the holes (null):
   *  what a peg's own pointer events say, and a harness may say. */
  pointing(row: number | null, mark?: number): void
  hovered(on: boolean): void
  carried(on: boolean): void
  set(props: Partial<RatingsProps>): void
}

// ── its motion ────────────────────────────────────────────────────────

/** One value on its way from one place to another, from `start` for `span` seconds. */
interface Tween { from: number; to: number; start: number; span: number; readonly ease: Ease }

const held = (value: number, ease: Ease): Tween => ({ from: value, to: value, start: 0, span: 0, ease })

function valueOf(tween: Tween, time: number): number {
  if (tween.span <= 0) return time >= tween.start ? tween.to : tween.from
  if (time >= tween.start + tween.span) return tween.to
  return tween.from + (tween.to - tween.from) * easeAt(tween.ease, Math.max(0, (time - tween.start) / tween.span))
}

function aim(tween: Tween, to: number, time: number, start: number, span: number): void {
  tween.from = valueOf(tween, time)
  tween.to = to
  tween.start = start
  tween.span = span
}

/** How far after the one before it each peg of a row starts to move: a
 *  ripple along the row, so a mark is seen being counted out. */
export const RIPPLE = 0.045

/** What the pointer shows before a press: how far a peg a press would raise
 *  leans up, and how far one it would sink dips, as shares of a raise. */
export const PREVIEW = Object.freeze({ lift: 0.14, dip: 0.14 })

/** How often, in seconds, it asks how large it is drawn, to take its form. */
export const FORM_CHECK = 0.25

// ── shadows ───────────────────────────────────────────────────────────

/** A shadow that fades in and out with how it is held. */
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

/** Where a shadow lies: a breath above what it falls on. */
const ON_FLOOR = 0.01

/** Held, its shadow is lighter than lying, broader and softer. */
export const HELD_SHADOW = Object.freeze({ shade: 0.5, spread: 1.04 })

/**
 * Each peg's own shadow on the panel, at its foot: as wide as its head and a
 * little more, falling away from the key (right and toward the viewer) as
 * far as `reach` of what its head's height would throw, as strong as
 * `least` for a waiting peg and `least + most` for a raised one: never above
 * the look's strongest (0.4).
 */
export const PEG_SHADOW = Object.freeze({ reach: 0.55, spread: 1.3, least: 0.12, most: 0.25, soft: 0.25 })

/** The tier its brass is made at, for each tier it is drawn at: the pegs are
 *  a fingertip, so their pictures are made at the middle size even at the
 *  finest, which keeps the board's make within CT10's time. */
export const MATERIAL_TIER: Readonly<Record<Tier, Tier>> = Object.freeze({ high: 'mid', mid: 'mid', low: 'low' })

/** How much of the room's light the face takes: the pale panel, lit by the
 *  key, the fill and the sky at once, would otherwise read past the pale
 *  wood it is (V4). */
export const FACE_TAKES = 0.97

// ── materials ─────────────────────────────────────────────────────────

/** The face and the frame: their painted picture, oiled, not lacquered, so
 *  the words on it never sit under a glare. The full road where the device
 *  has it. */
function faceMaterialOf(p3d: typeof import('@pixi/3d'), texture: Texture, support: MaterialSupport, tier: Tier): P.BaseMaterial3D {
  const takes = toNumber(mix(MAP_DATA.full, MAP_DATA.none, 1 - FACE_TAKES))
  if (tier !== 'low' && support.floatColourBuffer) {
    return new p3d.Material3D({ label: `${RATINGS_LABEL}:face:full`, baseColor: takes, baseColorTexture: texture, metallic: 0, roughness: 0.78 })
  }
  return new p3d.PhongMaterial({
    label: `${RATINGS_LABEL}:face:plain`, baseColor: takes, baseColorTexture: texture, specularColor: toNumber(MAP_DATA.full), shininess: 16, specularStrength: 0.04,
  })
}


// ── making it ─────────────────────────────────────────────────────────

/** Where it stands, as far as what it is made of goes. */
interface Placement {
  readonly look: Look
  readonly tier: Tier
  readonly support: MaterialSupport
  readonly names: readonly string[]
}

interface Peg {
  readonly holder: P.Container3D
  readonly mesh: P.Mesh3D
  readonly tween: Tween
  readonly at: { readonly x: number; readonly y: number }
  readonly shadow: { readonly mesh: P.Mesh3D; readonly material: P.BaseMaterial3D }
  /** Where it stood, fading out while it fades in where it stands (calm). */
  ghost: { readonly holder: P.Container3D; readonly mesh: P.Mesh3D } | null
}

/** One making of everything the board draws. */
interface Built {
  readonly desk: P.Container3D
  readonly board: P.Container3D
  readonly owned: Owned
  readonly form: RatingsForm
  readonly layout: BoardLayout
  readonly room: { readonly centre: Point3; readonly extent: Point3 }
  readonly pegs: readonly (readonly Peg[])[]
  readonly pegShape: P.Geometry3D
  readonly brass: P.BaseMaterial3D
  readonly parts: Map<P.Container3D, RatingsPart>
  readonly shadows: { readonly rest: Fade; readonly lifted: Fade }
  /** The ring round a pointed hole, and round a worked row: each its plate
   *  line with its gilt line on it, as the look draws focus in a scene. */
  readonly halo: P.Container3D
  readonly focusRing: P.Container3D
  readonly face: { readonly canvas: PaintCanvas | null; readonly texture: Texture; readonly picture: FacePicture }
  readonly triangles: number
  readonly textureBytes: number
  fitted: readonly FittedWords[]
  /** The brass that fades, made the first time a calm change needs it. */
  fades: { readonly in: P.BaseMaterial3D; readonly out: P.BaseMaterial3D } | null | undefined
}

function add<T extends P.Container3D>(parent: P.Container3D, child: T): T {
  parent.addChild(child)
  return child
}

/** A canvas to paint the face on, or null where the page has none. */
function faceCanvas(width: number, height: number): PaintCanvas | null {
  if (typeof document === 'undefined') return null
  try {
    const made = blankCanvas(width, height)
    return made.ctx ? made : null
  } catch {
    return null
  }
}

function paintOn(built: Pick<Built, 'face' | 'layout'>, props: RatingsProps, placement: Placement): readonly FittedWords[] {
  const canvas = built.face.canvas
  if (!canvas) return []
  const seed = props.wood === 'honey' ? 29 : 17
  return paintFace(canvas.ctx, canvas.canvas.width, canvas.canvas.height, {
    layout: built.layout,
    picture: built.face.picture,
    names: placement.names,
    seed,
    frameWood: woodTint(props.wood),
    // The grain is the wood material's own picture, at its brass's size.
    grain: { frame: woodMaps(props.wood, MATERIAL_TIER[placement.tier], seed), panel: woodMaps('pale', MATERIAL_TIER[placement.tier], seed + 2) },
    // The paint is the board's own: the base look's inks, in any room.
    inkLoud: LOOK.inkLoud,
    inkPlain: LOOK.inkPlain,
  })
}

/** The frame's wood, as the look tints it. */
const woodTint = (wood: RatingsProps['wood']): Hex => MATERIAL_TINT.wood[wood]

function build(context: DecorContext, props: RatingsProps, rows: readonly string[], placement: Placement, form: RatingsForm): Built {
  const { pixi, p3d } = context
  const { look, tier, support } = placement
  const owned = new Owned()
  const parts = new Map<P.Container3D, RatingsPart>()
  const count = rows.length
  const layout = boardLayout(count, form)
  const shapes = ratingsShapes(count, tier, form)
  const room = boardRoom(count, form)
  const picture = facePicture(count, form)
  const desk = new p3d.Container3D()
  desk.label = RATINGS_LABEL
  desk.position.set(-room.centre.x, -room.centre.y, -room.centre.z)
  let textureBytes = 0

  try {
    const geometry = (arrays: ShapeArrays): P.Geometry3D => owned.thing(new p3d.Geometry3D(arrays))
    const board = add(desk, new p3d.Container3D())
    board.label = `${RATINGS_LABEL}:board`

    // What it is made of: brass, and a face painted with its own wood.
    const brass = owned.thing(makeMaterial(context, 'brass', { tint: 'bright', support, tier: MATERIAL_TIER[tier] }))
    textureBytes += brass.textureBytes

    const across = layout.face.right - layout.face.left
    const faceWidth = Math.max(1, Math.min(Math.round(across * FACE_DENSITY[tier]), support.maxTextureSize))
    const faceHeight = Math.max(1, Math.min(Math.round(faceWidth * picture.tall / across), support.maxTextureSize))
    const canvas = faceCanvas(faceWidth, faceHeight)
    const surface = canvas?.canvas ?? (typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: faceWidth, height: faceHeight }) : null)
    if (!surface) throw new Error('the board has no page to paint its face on')
    const texture = owned.texture(canvasTexture({ pixi }, surface, { repeat: false, anisotropy: Math.min(8, support.anisotropy) }))
    textureBytes += Math.round(faceWidth * faceHeight * 4 * (4 / 3))
    const face = { canvas, texture, picture }
    const fitted = paintOn({ face, layout }, props, placement)
    refreshTexture(texture)
    const faceMaterial = owned.thing(faceMaterialOf(p3d, texture, support, tier))

    const faceMesh = new p3d.Mesh3D({ geometry: geometry(shapes.face), material: faceMaterial, parent: board, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'box' })
    faceMesh.label = `${RATINGS_LABEL}:face`
    parts.set(faceMesh, 'board')
    const frameMesh = new p3d.Mesh3D({ geometry: geometry(shapes.frame), material: faceMaterial, parent: board, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'box' })
    frameMesh.label = `${RATINGS_LABEL}:frame`
    parts.set(frameMesh, 'board')
    const rings = new p3d.Mesh3D({ geometry: geometry(shapes.rings), material: brass.material, parent: board, castShadow: false, receiveShadow: false })
    rings.label = `${RATINGS_LABEL}:rings`

    // Its shadows on what it rests on: lying, and held.
    const shade = (options: Omit<ContactShadowOptions, 'tier'>): ContactShadow => {
      const made = owned.thing(makeContactShadow(context, { look, fall: height => shadowFall(KEY_FROM, height) }, { ...options, tier }))
      textureBytes += made.textureBytes
      return made
    }
    const rest = shade({ width: layout.width, depth: layout.depth, lift: BOARD.thick, level: 'contact', round: false })
    rest.node.position.set(0, 0, ON_FLOOR)
    desk.addChild(rest.node)
    const lifted = shade({
      width: layout.width * HELD_SHADOW.spread, depth: layout.depth * HELD_SHADOW.spread, lift: BOARD.thick + LIFT.carried, level: 'rest', round: false, shade: HELD_SHADOW.shade,
    })
    lifted.node.position.set(0, 0, ON_FLOOR)
    desk.addChild(lifted.node)

    // One soft mask, one quad: every peg's own shadow is the two, in its own
    // strength, laid at its foot.
    const size = SHADOW_MASK_SIZE[tier]
    const mask = owned.texture(new pixi.Texture({
      source: new pixi.BufferImageSource({
        resource: paintShadowMask(size, { x: PEG_SHADOW.soft, y: 0 }, true),
        width: size, height: size, format: 'rgba8unorm', autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', addressMode: 'clamp-to-edge',
      }),
    }))
    textureBytes += Math.round(size * size * 4 * (4 / 3))
    const quad = owned.thing(new p3d.PlaneGeometry({ width: 1, height: 1 }))
    const shadowTint = toNumber(look.shadow)

    // The ring round a pointed hole, and round a worked row: the look's focus
    // in a scene (`focusLines`), a gilt line down the middle of a plate one,
    // so it holds on maple, on brass and in the evening alike.
    const casing = owned.thing(new p3d.FlatMaterial({ label: `${RATINGS_LABEL}:focus:plate`, baseColor: toNumber(look.plate), fog: false }))
    const gilt = owned.thing(new p3d.FlatMaterial({ label: `${RATINGS_LABEL}:focus:gilt`, baseColor: toNumber(look.gilt), fog: false }))
    const cased = (lines: RatingsShapes['halo'], label: string): P.Container3D => {
      const holder = add(board, new p3d.Container3D())
      holder.label = `${RATINGS_LABEL}:${label}`
      holder.visible = false
      for (const [arrays, material] of [[lines.plate, casing], [lines.gilt, gilt]] as const) {
        const mesh = new p3d.Mesh3D({ geometry: geometry(arrays), material, parent: holder, castShadow: false, receiveShadow: false })
        mesh.eventMode = 'none'
      }
      return holder
    }
    const halo = cased(shapes.halo, 'halo')
    const focusRing = cased(shapes.focus, 'focus')

    // The pegs, every one the one peg shape, each heard across its whole cell.
    const pegShape = geometry(shapes.peg)
    const cell = geometry(shapes.cell)
    const pegs: Peg[][] = []
    for (let row = 0; row < layout.rows; row++) {
      const line: Peg[] = []
      for (let column = 0; column < MARKS; column++) {
        const at = layout.hole(row, column)
        const shadowMaterial = owned.thing(new p3d.FlatMaterial({ baseColor: shadowTint, baseColorTexture: mask, alphaMode: 'blend', alpha: PEG_SHADOW.least, fog: false }))
        const shadowMesh = new p3d.Mesh3D({ geometry: quad, material: shadowMaterial, parent: board, castShadow: false, receiveShadow: false })
        shadowMesh.eventMode = 'none'
        shadowMesh.label = `${RATINGS_LABEL}:shadow:${rows[row]}:${column + 1}`
        const holder = add(board, new p3d.Container3D())
        holder.position.set(at.x, at.y, pegFoot(0))
        const mesh = new p3d.Mesh3D({ geometry: pegShape, material: brass.material, parent: holder, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: cell })
        mesh.label = `${RATINGS_LABEL}:peg:${rows[row]}:${column + 1}`
        parts.set(mesh, { row, mark: column + 1 })
        line.push({ holder, mesh, tween: held(0, EASE.arrive), at, shadow: { mesh: shadowMesh, material: shadowMaterial }, ghost: null })
      }
      pegs.push(line)
    }

    return {
      desk, board, owned, form, layout, room, pegs, pegShape, brass: brass.material, parts, face, fitted, halo, focusRing,
      shadows: { rest: fadeOf(rest), lifted: fadeOf(lifted) },
      triangles: triangles(shapes, count),
      textureBytes,
      fades: undefined,
    }
  } catch (error) {
    owned.release(desk)
    throw error
  }
}

function teardown(built: Built): void {
  built.owned.release(built.desk)
}

/** The scene's words, as the board's words ask for them. */
const sayOf = (scene: DecorScene | undefined): RatingsSay | undefined =>
  scene ? (key, params) => scene.t(key, params) : undefined

/** Where it stands now, as far as what it is made of goes. */
function placementOf(scene: DecorScene | undefined, support: MaterialSupport, rows: readonly string[]): Placement {
  const say = sayOf(scene)
  return {
    look: scene?.look ?? LOOK,
    tier: scene?.tier ?? 'high',
    support,
    names: rows.map(word => rowName(word, say)),
  }
}

const sameNames = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((name, i) => name === b[i])

/** The fonts the face is set in, to paint again once they land. */
const FACE_FONTS = Object.freeze([`600 32px ${TYPE_FAMILY.serif}`])

/** The page is narrow (a phone): before the frame says how large it draws
 *  the board, the page's own width guesses its form, so a phone's board is
 *  not made twice. */
const NARROW_PAGE = 600

function firstForm(scene: DecorScene | undefined): RatingsForm {
  let perUnit = 0
  try { perUnit = scene?.pixelsPerUnit ?? 0 } catch { perUnit = 0 }
  // Drawn already (made again in place), the board's own width says.
  if (Number.isFinite(perUnit) && perUnit > 0) return formFor(perUnit * boardRoom(1, 'wide').extent.x, 'wide')
  const page = typeof innerWidth === 'number' ? innerWidth : 0
  return page > 0 && page < NARROW_PAGE ? 'tall' : 'wide'
}

/** Make one board. Exported for the frames and harnesses that ask more of
 *  it than a decoration is asked (`RatingsInstance.mark`, `peg`). */
export function makeRatings(context: DecorContext, given?: RatingsProps): RatingsInstance {
  const scene = context.scene
  const support = materialSupport(context)
  const rows = ratingRows()
  let props: RatingsProps = decorProps(RATINGS_SCHEMA, given).props
  let placement = placementOf(scene, support, rows)
  let form = firstForm(scene)
  const node = new context.p3d.Container3D()
  node.label = `${RATINGS_LABEL}:node`
  let built = build(context, props, rows, placement, form)
  node.addChild(built.desk)

  let now = 0
  let gone = false
  let hovering = false, carrying = false
  let checked = -Infinity
  /** The hole a pointer is over, and the row a key last worked. */
  let pointed: { row: number; mark: number } | null = null
  let stepped: number | null = null
  /** A calm change, fading: the pegs in it, from when, for how long. */
  let fading: { readonly start: number; readonly span: number; readonly pegs: readonly Peg[] } | null = null
  const lift = held(0, EASE.arrive)
  /** Each row's mark: what the scene's draft holds, or, with no scene, its own. */
  const own = rows.map(() => 0)
  const read = (row: number): number => {
    if (!scene) return own[row]!
    try { return markOf(scene.draft.read(ratingDraftWord(rows[row]!))) } catch { return own[row]! }
  }
  const marks = rows.map((_, row) => read(row))

  const calm = (): boolean => !!scene?.calm
  /** How long a move takes now, in seconds; with less motion, nothing travels. */
  const pace = (): { settle: number; state: number; moves: boolean } => {
    const motion = motionFor(calm())
    return { settle: motion.settle / 1000, state: motion.state / 1000, moves: motion.moves }
  }
  /** Marks are set here: one press deeper, or where there is no scene. */
  const marksHere = (): boolean => !scene || scene.level > 0

  /** How high a peg of a row should stand: raised up to the row's mark, and,
   *  under the pointer, leaning toward what a press there would do. */
  const targetOf = (row: number, column: number): number => {
    const mark = marks[row] ?? 0
    const base = column < mark ? 1 : 0
    if (!pointed || pointed.row !== row || !pace().moves) return base
    const next = pressedMark(mark, pointed.mark)
    if (base === 0 && column < next) return PREVIEW.lift
    if (base === 1 && column >= next) return 1 - PREVIEW.dip
    return base
  }

  /** The brass that fades, made once, the first time it is wanted; null
   *  where the library cannot copy a material. */
  const fadesOf = (): Built['fades'] => {
    if (built.fades !== undefined) return built.fades
    const clone = (built.brass as unknown as { clone?: (options: object) => P.BaseMaterial3D }).clone
    if (typeof clone !== 'function') return (built.fades = null)
    try {
      const fadeIn = built.owned.thing(clone.call(built.brass, { alphaMode: 'blend', alpha: 0 }))
      const fadeOut = built.owned.thing(clone.call(built.brass, { alphaMode: 'blend', alpha: 1 }))
      return (built.fades = { in: fadeIn, out: fadeOut })
    } catch {
      return (built.fades = null)
    }
  }

  const ghostOf = (peg: Peg): NonNullable<Peg['ghost']> => {
    if (peg.ghost) return peg.ghost
    const holder = add(built.board, new context.p3d.Container3D())
    holder.position.set(peg.at.x, peg.at.y, pegFoot(0))
    const mesh = new context.p3d.Mesh3D({ geometry: built.pegShape, material: built.brass, parent: holder, castShadow: false, receiveShadow: false })
    mesh.eventMode = 'none'
    holder.visible = false
    return (peg.ghost = { holder, mesh })
  }

  /** A calm change done: every peg in it is its own brass again. */
  const settleFade = (): void => {
    if (!fading) return
    for (const peg of fading.pegs) {
      peg.mesh.material = built.brass
      if (peg.ghost) peg.ghost.holder.visible = false
    }
    fading = null
  }

  /** Stand a row's pegs where they should be. `mark`: a mark changed, so
   *  those that change ripple along it, rising from the first, sinking
   *  from the last (or, calm, cross-fade); `point`: the pointer moved, so
   *  they lean in a state change's time; `now`: they are there at once. */
  const standRow = (row: number, at: number, how: 'mark' | 'point' | 'now'): void => {
    const line = built.pegs[row]
    if (!line) return
    const targets = line.map((_, column) => targetOf(row, column))
    if (how === 'now') {
      line.forEach((peg, column) => aim(peg.tween, targets[column]!, at, at, 0))
      return
    }
    const { settle, state, moves } = pace()
    if (!moves) {
      const changing = line.filter((peg, column) => Math.abs(valueOf(peg.tween, at) - targets[column]!) > 1e-6)
      const fades = how === 'mark' && changing.length ? fadesOf() : null
      // A new change settles the one before it; the pointer moving does not.
      if (how === 'mark' && changing.length) settleFade()
      if (fades) {
        for (const peg of changing) {
          const ghost = ghostOf(peg)
          ghost.holder.position.z = pegFoot(valueOf(peg.tween, at))
          ghost.holder.visible = true
          ghost.mesh.material = fades.out
          peg.mesh.material = fades.in
        }
        fades.in.alpha = 0
        fades.out.alpha = 1
        fading = { start: at, span: state, pegs: changing }
      }
      line.forEach((peg, column) => aim(peg.tween, targets[column]!, at, at, 0))
      return
    }
    const columns = [...line.keys()].filter(column => Math.abs(line[column]!.tween.to - targets[column]!) > 1e-6)
    const rising = columns.filter(column => targets[column]! > line[column]!.tween.to)
    const sinking = columns.filter(column => targets[column]! < line[column]!.tween.to).reverse()
    const step = how === 'mark' ? RIPPLE : 0
    const span = how === 'mark' ? settle : state
    let order = 0
    for (const column of [...rising, ...sinking]) aim(line[column]!.tween, targets[column]!, at, at + step * order++, span)
  }

  /** The row the board shows as worked: the pointer's, else the key's. */
  const focusRow = (): number | null => (marksHere() ? pointed?.row ?? stepped : null)

  const show = (): void => {
    const raised = valueOf(lift, now)
    built.board.position.z = raised
    const carriedShare = Math.max(0, Math.min(1, raised / LIFT.carried))
    fadeTo(built.shadows.rest, 1 - carriedShare)
    fadeTo(built.shadows.lifted, carriedShare)
    for (const line of built.pegs) {
      for (const peg of line) {
        const height = Math.max(0, Math.min(1, valueOf(peg.tween, now)))
        peg.holder.position.z = pegFoot(height)
        // Its own shadow, at its foot, falling away from the key.
        const head = PEG.sunk + PEG.raise * height
        const fall = shadowFall(KEY_FROM, head * PEG_SHADOW.reach)
        const length = Math.hypot(fall.x, fall.y)
        const dx = length > 1e-6 ? fall.x / length : 1, dy = length > 1e-6 ? fall.y / length : 0
        const wide = PEG.head * 2 * PEG_SHADOW.spread
        peg.shadow.mesh.position.set(peg.at.x + (dx * length) / 2, peg.at.y + (dy * length) / 2, BOARD.thick + ON_FLOOR)
        peg.shadow.mesh.rotation.z = Math.atan2(dy, dx)
        peg.shadow.mesh.scale.set(wide + length, wide, 1)
        peg.shadow.material.alpha = PEG_SHADOW.least + PEG_SHADOW.most * height
      }
    }
    if (fading) {
      const share = fading.span > 0 ? (now - fading.start) / fading.span : 1
      const fades = built.fades
      if (share >= 1 || !fades) settleFade()
      else { fades.in.alpha = Math.max(0, share); fades.out.alpha = Math.max(0, 1 - share) }
    }
    // The ring round the pointed hole.
    const ring = marksHere() && pointed ? built.layout.hole(pointed.row, pointed.mark - 1) : null
    built.halo.visible = !!ring
    if (ring) built.halo.position.set(ring.x, ring.y, BOARD.thick)
    // The ring round the worked row.
    const row = focusRow()
    built.focusRing.visible = row !== null && row >= 0 && row < built.layout.rows
    if (built.focusRing.visible) {
      const middle = focusAt(built.layout, row!)
      built.focusRing.position.set(middle.x, middle.y, BOARD.thick)
    }
  }

  const raiseTo = (): void => {
    const target = carrying ? LIFT.carried : hovering ? LIFT.hover : 0
    const { state, settle, moves } = pace()
    aim(lift, target, now, now, moves ? (carrying ? settle : state) : 0)
  }

  /** Listen for the pointer on a peg's cell: what hole it is over. */
  const listen = (built: Built): void => {
    built.pegs.forEach((line, row) => line.forEach((peg, column) => {
      const on = (peg.mesh as unknown as { on?: (type: string, handler: () => void) => void }).on
      if (typeof on !== 'function') return
      on.call(peg.mesh, 'pointerenter', () => instance.pointing(row, column + 1))
      on.call(peg.mesh, 'pointerleave', () => { if (pointed?.row === row && pointed.mark === column + 1) instance.pointing(null) })
    }))
  }

  const rebuild = (): void => {
    settleFade()
    const next = build(context, props, rows, placement, form)
    const was = built
    built = next
    node.addChild(next.desk)
    teardown(was)
    listen(built)
    // The pegs stand where the marks are, at once: a new board is not a new mark.
    rows.forEach((_, row) => standRow(row, now, 'now'))
    show()
    waitForFonts()
  }

  /** The fonts may still be on their way: paint the face again once they
   *  land, if it is still the face that waited. */
  const waitForFonts = (): void => {
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined
    if (!fonts || !built.face.canvas) return
    const sample = placement.names.join(' ') || 'a'
    const waiting = FACE_FONTS.filter(font => { try { return !fonts.check(font, sample) } catch { return false } })
    if (!waiting.length) return
    const was = built
    void Promise.all(waiting.map(font => fontReady(font, sample))).then(ready => {
      if (gone || built !== was || !ready.some(Boolean)) return
      built.fitted = paintOn(built, props, placement)
      refreshTexture(built.face.texture)
    })
  }

  /** Take the form that keeps every cell large enough to press, from how
   *  large the frame draws the board now. */
  const takeForm = (): void => {
    let perUnit = 0
    try { perUnit = scene?.pixelsPerUnit ?? 0 } catch { perUnit = 0 }
    if (!(Number.isFinite(perUnit) && perUnit > 0)) return
    const next = formFor(perUnit * built.room.extent.x, form)
    if (next === form) return
    form = next
    rebuild()
  }

  /** Set a row's mark, keep it where the scene keeps the entry, and show it. */
  const markRow = (row: number, mark: number): void => {
    if (gone || row < 0 || row >= rows.length) return
    const next = Math.max(0, Math.min(MARKS, Math.round(Number.isFinite(mark) ? mark : 0)))
    if (marks[row] === next) return
    marks[row] = next
    own[row] = next
    if (scene) {
      try { scene.draft.set(ratingDraftWord(rows[row]!), draftValues(next)) } catch { /* the scene keeps nothing: it is shown all the same */ }
    }
    standRow(row, now, 'mark')
    show()
  }

  /** The part a press landed on. */
  const partOf = (part: P.Container3D | null | undefined): RatingsPart | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const which = built.parts.get(at)
      if (which) return which
    }
    return null
  }

  const stopScene = scene?.watch(() => {
    if (gone) return
    const next = placementOf(scene, support, rows)
    if (next.look === placement.look && next.tier === placement.tier && sameNames(next.names, placement.names)) return
    const repaintOnly = next.look === placement.look && next.tier === placement.tier
    placement = next
    if (repaintOnly) {
      built.fitted = paintOn(built, props, placement)
      refreshTexture(built.face.texture)
      return
    }
    rebuild()
  })

  // Whoever else changes a mark (the page, another hand, undo), the pegs follow.
  let stopDraft: (() => void) | undefined
  try {
    stopDraft = scene?.draft.watch(word => {
      if (gone) return
      const rating = ratingOfDraftWord(word)
      const row = rating === null ? -1 : rows.indexOf(rating)
      if (row < 0) return
      const mark = read(row)
      if (mark === marks[row]) return
      marks[row] = mark
      standRow(row, now, 'mark')
      show()
    })
  } catch { stopDraft = undefined }

  /** A key worked a row: it is the row shown as worked. */
  const work = (row: number, mark: number): void => {
    stepped = row
    markRow(row, mark)
    show()
  }

  const acts: readonly DecorAct[] = Object.freeze(rows.flatMap((word, row): DecorAct[] => [
    {
      key: raiseKey(word),
      label: raiseLabel(word),
      ready: () => !gone && (marks[row] ?? 0) < MARKS,
      run: () => { work(row, raisedMark(marks[row] ?? 0)) },
    },
    {
      key: lowerKey(word),
      label: lowerLabel(word),
      ready: () => !gone && (marks[row] ?? 0) > 0,
      run: () => { work(row, loweredMark(marks[row] ?? 0)) },
    },
  ]))

  const instance: RatingsInstance = {
    node,
    get extent() { return built.room.extent },
    get rest() { return (scene?.level ?? 0) > 0 ? RATINGS_REST_DEEP : RATINGS_REST },
    portable: true,
    acts,
    get rows() { return rows },
    get marks() { return [...marks] },
    get form() { return form },
    get focused() {
      const row = focusRow()
      return row === null ? null : { row, mark: pointed?.row === row ? pointed.mark : null }
    },
    get budget() { return { triangles: built.triangles, textureBytes: built.textureBytes } },
    get fitted() { return built.fitted },
    get spoken() {
      const say = sayOf(scene)
      return { title: [ratingsWord(RATINGS_KEYS.title, say), ...rows.map((word, row) => markSaid(word, marks[row] ?? 0, say))].join('. ') }
    },

    peg(row: number, mark: number): P.Container3D | null {
      return built.pegs[row]?.[mark - 1]?.mesh ?? null
    },

    mark(row: number, mark: number): void { markRow(row, mark) },

    pointing(row: number | null, mark?: number): void {
      if (gone) return
      const next = row !== null && Number.isInteger(row) && row >= 0 && row < rows.length && Number.isInteger(mark) && mark! >= 1 && mark! <= MARKS
        ? { row, mark: mark! }
        : null
      if (next?.row === pointed?.row && next?.mark === pointed?.mark) return
      const was = pointed?.row
      pointed = next
      if (was !== undefined && was !== next?.row) standRow(was, now, 'point')
      if (next) standRow(next.row, now, 'point')
      show()
    },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      if (time < checked || time - checked >= FORM_CHECK) { checked = time; takeForm() }
      show()
    },

    tap(part: P.Container3D): DecorAsk | void {
      if (gone) return
      // In the room, a press takes it up, to be marked one press deeper.
      if (scene && scene.level <= 0) {
        let entered = false
        try { entered = scene.enter() } catch { entered = false }
        if (entered) return
      }
      const which = partOf(part)
      if (!which || which === 'board') return
      markRow(which.row, pressedMark(marks[which.row] ?? 0, which.mark))
    },

    hovered(on: boolean): void {
      if (gone || hovering === !!on) return
      hovering = !!on
      if (!hovering && pointed) instance.pointing(null)
      raiseTo()
      show()
    },

    carried(on: boolean): void {
      if (gone || carrying === !!on) return
      carrying = !!on
      raiseTo()
      show()
    },

    set(next: Partial<RatingsProps>): void {
      if (gone) return
      const was = props
      const checkedProps = decorProps(RATINGS_SCHEMA, next)
      const refused = new Set(checkedProps.refused.map(refusal => refusal.field))
      const given: object = next && typeof next === 'object' ? next : {}
      const wood = Object.hasOwn(given, 'wood') && !refused.has('wood') && !refused.has('') ? checkedProps.props.wood : was.wood
      props = { wood }
      if (props.wood !== was.wood) rebuild()
      show()
    },

    dispose(): void {
      if (gone) return
      gone = true
      fading = null
      try { stopScene?.() } catch { /* already gone */ }
      try { stopDraft?.() } catch { /* already gone */ }
      try { teardown(built) } finally {
        try { node.destroy({ children: true }) } catch { /* already gone */ }
      }
    },
  }
  listen(built)
  rows.forEach((_, row) => standRow(row, 0, 'now'))
  show()
  waitForFonts()
  return instance
}

// ── the artifact ──────────────────────────────────────────────────────

export const ratingsDecor: DecorArtifactV2<typeof RATINGS_SCHEMA> = {
  name: RATINGS_WORD,
  label: ratingsEnglish(RATINGS_KEYS.label),
  labelKey: RATINGS_KEYS.label,
  shortKey: RATINGS_KEYS.short,
  hint: ratingsEnglish(RATINGS_KEYS.hint),
  hintKey: RATINGS_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M50 20 L58.8 39.9 L80.4 42.1 L64.3 56.6 L68.8 77.9 L50 67 L31.2 77.9 L35.7 56.6 L19.6 42.1 L41.2 39.9 Z' },
  ],
  role: 'prop',
  schema: RATINGS_SCHEMA,
  // One press deeper it is shown alone and whole, where its holes are pressed.
  depth: RATINGS_WORD,
  // Its picture for the wall: at rest, long after it was made.
  still: { at: 1 },
  make: (context, props) => makeRatings(context, props),
}
