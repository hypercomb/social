// revolucionstyle.com/decor/artifacts/stamp/stamp-decor.ts
//
// THE STAMP — the press that posts, with the reach card beside it (W2-02).
//
// WHAT IT IS. A desk seal: a turned wooden handle on a brass die, lying on
// its side, a round stick of the name-red sealing wax melted at one end, and
// a printed card. The die carries the house's hexagon, or the initials its
// tile's settings name, cut mirrored, so the wax reads it the right way
// round. The die and the wax it leaves are the kit's one wax mark (kit/parts/
// wax, W3-R05): its face painted by the mark's painter, the wax a press
// leaves standing in the mark's puddle. On the shelf it is the stamp and
// its wax alone, and pressed there as anywhere (W3-R10 took its refusal
// away: the depth shows its card up, or, with no depth to step into, the
// card is laid out and turns up where it lies); at its place the card lies
// above them, turned down, showing large on its back where the entry can
// be read now, and the stamp lies across below it (a column, so
// it stands as well in a phone's tall frame as in a wide one).
//
// WHAT A PRESS DOES (plan §10, acceptance step 6; D-19, D-30).
//   1. Press the stamp (or the card): where the scene can step into the
//      stamp's depth (`scene.enter`), it is shown alone and large, its card
//      already turned up; where it cannot, the card lifts, turns over and
//      settles face up where it lies. The face asks "who can read this" and
//      holds three TOKENS, one per reach, each cut its own shape from its
//      own stock (stamp-layout.ts): a tag for only me, a ticket for a room
//      circle, a gilt-edged medallion for published (said "public" where the
//      journal is also in a community). Only me is chosen: every stamp
//      starts there, unless the seam says the entry is posted.
//   2. Press a token: it is chosen. It lifts clear of the card, tilts toward
//      the viewer, its shadow widening and softening, and wears the heavier
//      gilt edge and a tick; the one it replaces settles flat. The circle's
//      token, with no room joined, shakes "no" and the card says why.
//   3. Press the stamp again: it rises, stands up, flies over the chosen
//      token and comes down on its mark, and holds there while the entry is
//      posted. When the seam answers, it lifts and lies back down, and the
//      seal it pressed stays, the name-red wax, on that token. If nothing
//      changed, the card says so in the alert ink and the stamp comes home
//      with no wax left behind. Chosen where the entry already stands, the
//      press sends nothing and the card says what to do instead; only me
//      chosen while the entry is posted, the press takes the post back
//      (stamp-press.ts says what a post means).
//   4. Press the seal: the post is taken back. A post stays until then.
//   5. Press the card's face (not a token): it turns back down.
//
// WHO POSTS. Not this file. A press that posts or takes back asks `use` of
// the frame and says on the bus what it meant (stamp-press.ts); the
// post-press seam (scene/seams/post-press.ts, W2-17) does it and says back
// how the entry stands. With nobody listening the stamp says at once that
// nothing changed; a press nobody answers is said to have changed nothing
// after STAMP_WAIT_SECONDS.
//
// EVERY GESTURE HAS A ROUTE WITHOUT A POINTER: a press on the whole stamp
// (`tap(node)`, as the stage's `press(name)` lands one) is a press of the
// stamp, and each press above is an act by name (`acts`), for the keys, an
// assistive tool, a finger too broad for a token. The card is painted, so its
// words are said too: on `spoken` (the contract's, which the page mirrors for
// assistive tools) and on the bus (`journal:stamp:said`).
// With less motion asked for (`calm`) nothing travels: the card is face up,
// the stamp is home, the wax is there, at once.
//
// WHAT IT PAINTS, AND WHEN. Only what is seen: the die's device when it is
// made; the card's back once the card is laid out (never on the shelf); its
// face and its tokens when the card is first turned up; the wax's device
// when a seal is first shown. Every picture is asked of the texture cache
// (kit/texture-cache.ts) by the signature of what it shows, so a stamp made
// again (a still, the depth, a room entered again) paints nothing it painted
// before, and a new state is a new picture, never a canvas painted over.
// Drawn too small for the back's name to be read (`scene.pixelsPerUnit`, under
// BACK_WORDS_AT), the back shows its marks alone, larger; the name is said.
//
// EVERY COLOUR IS THE LOOK'S (`DecorScene.look`): the wax its `nameRed`, the
// paper its paper tints, the handle its wood, the die its brass, every
// shadow its shadow, falling away from its key.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import { EffectBus } from '@hypercomb/core'
import {
  decorProps, type DecorAct, type DecorArtifactV2, type DecorAsk, type DecorContext, type DecorInstance, type DecorPropsOf, type DecorPropsSchema,
  type DecorSpoken,
} from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import { lathe, ringNoise, type LatheArrays, type LatheRing } from '../../kit/lathe.js'
import type { WaxMark } from '../../kit/parts/wax/wax.js'
import { paintWaxFace } from '../../kit/parts/wax/wax-paint.js'
import { waxFaceHeight, waxFaceRadius, waxPuddle, type WaxPuddleOptions } from '../../kit/parts/wax/wax-shape.js'
import { fontReady } from '../../kit/text-layout.js'
import { cachedTexture, textureBytes as leaseBytes, type DecorPainter, type DecorSource, type DecorTextureLease } from '../../kit/texture-cache.js'
import {
  EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, deepen, easeAt, fontOf, motionFor, soften, toNumber, type Ease, type Look, type Tier,
} from '../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import {
  makeMaterial, materialSupport, paintMaterialMaps, reliefToNormalMap, type MadeMaterial, type MaterialMaps, type MaterialSupport,
} from '../../look/materials.js'
import { CARD, TOKENS, TOKEN_THICK, cardOutline, onCard, tokenOutline, type TokenPlan } from './stamp-layout.js'
import { paintBack, paintFace, paintToken } from './stamp-paint.js'
import {
  STAMP_NEWS_EFFECT, STAMP_PRESS_EFFECT, STAMP_REACHES, STAMP_SAID_EFFECT, STAMP_START, readNews, stampCanReach, stampCard, stampHeard,
  stampPressFor, stampWaited, type StampCard, type StampPress, type StampPressKind, type StampReach, type StampState,
} from './stamp-press.js'
import { STAMP_KEYS, stampEnglish, stampWord } from './stamp-words.js'

// ── what it is made of ────────────────────────────────────────────────

export const STAMP_NAME = 'stamp'
export const STAMP_WOODS = Object.freeze(['walnut', 'honey', 'pale'] as const)
export type StampWood = typeof STAMP_WOODS[number]

/** Its tile's settings: the wood of its handle, and the initials its die
 *  carries (none: the house's hexagon). Which reach is chosen is never
 *  kept here (D-19). */
export const STAMP_SCHEMA = Object.freeze({
  wood: Object.freeze({ kind: 'choice' as const, default: 'walnut' as StampWood, options: STAMP_WOODS }),
  initials: Object.freeze({ kind: 'text' as const, default: '', max: 3 }),
}) satisfies DecorPropsSchema
export type StampProps = DecorPropsOf<typeof STAMP_SCHEMA>

/** The handle, turned: from the ferrule to the knob, in centimetres along its axis. */
const WOOD_PROFILE: readonly LatheRing[] = Object.freeze([
  { x: 1.0, r: 0.3 }, { x: 1.3, r: 0.35 }, { x: 2.2, r: 0.26 }, { x: 3.4, r: 0.35 }, { x: 4.1, r: 0.49 },
  { x: 4.6, r: 0.55 }, { x: 5.0, r: 0.5 }, { x: 5.3, r: 0.3 }, { x: 5.42, r: 0.08 }, { x: 5.43, r: 0 },
])
/** The die and its neck, brass, from the die's face. */
const BRASS_PROFILE: readonly LatheRing[] = Object.freeze([
  { x: 0, r: 0.47 }, { x: 0.03, r: 0.5 }, { x: 0.42, r: 0.5 }, { x: 0.48, r: 0.44 }, { x: 0.62, r: 0.3 },
  { x: 0.95, r: 0.27 }, { x: 1.0, r: 0.31 }, { x: 1.08, r: 0.31 },
])
/** The stick of wax: round, a little swollen and rounded where it was
 *  melted (x = 0), cut square at its other end. */
const STICK_LENGTH = 3.2
const STICK_PROFILE: readonly LatheRing[] = Object.freeze([
  { x: 0, r: 0 }, { x: 0.02, r: 0.1 }, { x: 0.07, r: 0.18 }, { x: 0.16, r: 0.228 }, { x: 0.32, r: 0.214 },
  { x: 3.12, r: 0.21 }, { x: 3.17, r: 0.2 }, { x: 3.2, r: 0 },
])
/** The paper band round the stick, where a hand holds it. */
const BAND_PROFILE: readonly LatheRing[] = Object.freeze([
  { x: 2.3, r: 0.211 }, { x: 2.31, r: 0.226 }, { x: 2.82, r: 0.226 }, { x: 2.83, r: 0.211 },
])
/** How long it is, die to knob, and how high its axis lies off the desk. */
export const STAMP_LENGTH = 5.43
const LYING = 0.55
/** The die's face, and the seal it leaves. */
const DIE = 0.47
const SEAL = 0.5
/** The wax a press leaves: the kit's puddle, low on its token, spread a
 *  little past the die, its face as wide as the die that pressed it. */
const WAX: WaxPuddleOptions = Object.freeze({ radius: SEAL * 1.14, thick: 0.14, face: 0.84, seed: 11 })
/** How its wax clouded: the same for every stamp. */
const WAX_SEED = 11

/** What the card is printed in: paper is the daylight stock in every room,
 *  and the words on it are in the daylight inks, read from the daylight look
 *  (documentation/journal-art-direction.md, 2.4: the evening's own pale inks
 *  are 1.26:1 on the paper). The wax the stamp presses on a token is the
 *  room's own wax, lit in the room. */
const ON_PAPER: Look = LOOK

/** The card, in centimetres (stamp-layout.ts). */
export const STAMP_CARD = CARD

/** Where things lie at its place, a column: the card above, the stamp
 *  across below it (its die to the left), the wax below that. */
const PLACE = Object.freeze({
  card: { x: 0, y: 1.08 },
  stamp: { x: -STAMP_LENGTH / 2, y: -4.22, yaw: -Math.PI / 2 },
  stick: { x: 0.9, y: -5.28, yaw: 0 },
})
/** On the shelf: the stamp upright on the page (its die down), its wax beside it. */
const SHELF = Object.freeze({
  stamp: { x: 0.45, y: -STAMP_LENGTH / 2, yaw: 0 },
  stick: { x: -0.5, y: -0.4, yaw: Math.PI / 2 },
})
/** The room it takes: at its place, with its card; on the shelf, alone. */
const EXTENT_PLACE = Object.freeze({ x: 6.6, y: 11.4, z: 7.0 })
const EXTENT_SHELF = Object.freeze({ x: 2.6, y: 6.0, z: 2.0 })
/** How it rests: tipped so the die's face and the card are seen. */
const REST = Object.freeze({ yaw: 0, pitch: -0.42, sway: 0 })

/** How many CSS pixels a centimetre must be drawn across for the back's
 *  name to be read (it is set 0.6 cm tall: 12 px at 20). Smaller, the back
 *  shows its marks alone. */
const BACK_WORDS_AT = 20

/** How far a chosen token lifts clear of the card, and leans. */
const TOKEN_RISE = 0.45
const TOKEN_LEAN = 0.12
/** How far the stamp rises and tips, picked up. */
const LIFT_RISE = 1.1
const LIFT_TIP = 0.16

/** How finely it is turned, and how large its pictures are, by tier. */
const TURNS: Readonly<Record<Tier, number>> = { high: 28, mid: 20, low: 12 }
const PICTURES: Readonly<Record<Tier, { readonly face: number; readonly back: number; readonly seal: number }>> = {
  high: { face: 640, back: 320, seal: 128 },
  mid: { face: 512, back: 256, seal: 96 },
  low: { face: 384, back: 192, seal: 64 },
}
const lower = (tier: Tier): Tier => (tier === 'high' ? 'mid' : 'low')
/** What every painting of the stamp is versioned by: a change to a painter
 *  is a new number, so nothing painted before it is asked for again. */
const PAINTED = 3

// ── the paper, painted once ───────────────────────────────────────────

const PAPER_SEED = 1771
let paperKept: { maps: MaterialMaps | null; normal: Uint8Array | null } | null = null
/** The paper's fibre as numbers (look/materials.ts), and its relief as a
 *  normal map: painted once a page, pure, the same for every stamp. */
function paper(): { maps: MaterialMaps | null; normal: Uint8Array | null } {
  if (!paperKept) {
    const maps = paintMaterialMaps('paper', { tint: 'sheet', size: 128, seed: PAPER_SEED })
    paperKept = { maps, normal: maps ? reliefToNormalMap(maps.relief, maps.size, 1.2) : null }
  }
  return paperKept
}

// ── shapes ────────────────────────────────────────────────────────────

/** A flat disc facing +z, its picture laid across it. */
export function discArrays(radius: number, segments: number): LatheArrays {
  const n = Math.max(6, Math.floor(segments))
  const positions = new Float32Array((n + 2) * 3)
  const normals = new Float32Array((n + 2) * 3)
  const uvs = new Float32Array((n + 2) * 2)
  const indices = new Uint32Array(n * 3)
  uvs[0] = 0.5; uvs[1] = 0.5; normals[2] = 1
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    const x = Math.cos(a), y = Math.sin(a)
    positions.set([x * radius, y * radius, 0], (i + 1) * 3)
    normals.set([0, 0, 1], (i + 1) * 3)
    uvs.set([0.5 + x / 2, 0.5 - y / 2], (i + 1) * 2)
    if (i < n) indices.set([0, i + 1, i + 2], i * 3)
  }
  return { positions, normals, uvs, indices }
}

/** A flat face cut to a convex outline (counter-clockwise), facing +z at
 *  height `z`, its picture laid across the outline's box (v runs down). */
export function fanArrays(outline: readonly (readonly [number, number])[], z = 0): LatheArrays {
  const n = outline.length
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, cx = 0, cy = 0
  for (const [x, y] of outline) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    cx += x / n; cy += y / n
  }
  const wide = maxX - minX || 1, tall = maxY - minY || 1
  const positions = new Float32Array((n + 1) * 3)
  const normals = new Float32Array((n + 1) * 3)
  const uvs = new Float32Array((n + 1) * 2)
  const indices = new Uint32Array(n * 3)
  const put = (at: number, x: number, y: number): void => {
    positions.set([x, y, z], at * 3)
    normals.set([0, 0, 1], at * 3)
    uvs.set([(x - minX) / wide, (maxY - y) / tall], at * 2)
  }
  put(0, cx, cy)
  outline.forEach(([x, y], i) => put(i + 1, x, y))
  for (let i = 0; i < n; i++) indices.set([0, i + 1, ((i + 1) % n) + 1], i * 3)
  return { positions, normals, uvs, indices }
}

/** The walls standing on a convex outline (counter-clockwise), from 0 to
 *  `thick`, each side lit flat, facing out. */
export function wallArrays(outline: readonly (readonly [number, number])[], thick: number): LatheArrays {
  const n = outline.length
  const positions = new Float32Array(n * 4 * 3)
  const normals = new Float32Array(n * 4 * 3)
  const uvs = new Float32Array(n * 4 * 2)
  const indices = new Uint32Array(n * 6)
  let along = 0
  for (let i = 0; i < n; i++) {
    const [ax, ay] = outline[i]!, [bx, by] = outline[(i + 1) % n]!
    const length = Math.hypot(bx - ax, by - ay) || 1
    const nx = (by - ay) / length, ny = -(bx - ax) / length
    const at = i * 4
    positions.set([ax, ay, 0, bx, by, 0, bx, by, thick, ax, ay, thick], at * 3)
    for (let k = 0; k < 4; k++) normals.set([nx, ny, 0], (at + k) * 3)
    uvs.set([along, 1, along + length, 1, along + length, 0, along, 0], at * 2)
    indices.set([at, at + 1, at + 2, at, at + 2, at + 3], i * 6)
    along += length
  }
  return { positions, normals, uvs, indices }
}

/** A turned shape with its picture turned a quarter: `u` along the axis and
 *  `v` around it, so a wood's year bands (painted across the picture's
 *  height) run around the turning and its grain runs down its length, as on
 *  a turned handle. */
export function turnedAlong(arrays: LatheArrays): LatheArrays {
  const uvs = new Float32Array(arrays.uvs.length)
  for (let k = 0; k < uvs.length; k += 2) {
    uvs[k] = arrays.uvs[k + 1]!
    uvs[k + 1] = arrays.uvs[k]!
  }
  return { ...arrays, uvs }
}

// ── motion ────────────────────────────────────────────────────────────

interface Tween { from: number; to: number; start: number; span: number; readonly ease: Ease }
const held = (value: number, ease: Ease = EASE.arrive): Tween => ({ from: value, to: value, start: 0, span: 0, ease })
function valueOf(tween: Tween, time: number): number {
  if (tween.span <= 0 || time >= tween.start + tween.span) return tween.to
  return tween.from + (tween.to - tween.from) * easeAt(tween.ease, Math.max(0, (time - tween.start) / tween.span))
}
function aim(tween: Tween, to: number, time: number, span: number, from = time): void {
  tween.from = valueOf(tween, from)
  tween.to = to
  tween.start = time
  tween.span = Math.max(0, span)
}

/** A contact shadow that fades as a thing rises or goes. */
interface Fade { readonly made: ContactShadow; readonly alphas: readonly { readonly material: P.BaseMaterial3D; readonly alpha: number }[]; weight: number }
function fadeOf(made: ContactShadow): Fade {
  return { made, alphas: made.node.children.map(child => { const material = (child as unknown as P.Mesh3D).material; return { material, alpha: material.alpha } }), weight: 1 }
}
function fadeTo(fade: Fade, weight: number): void {
  const w = Math.max(0, Math.min(1, weight))
  if (Math.abs(fade.weight - w) < 1e-4) return
  fade.weight = w
  fade.made.node.visible = w > 1e-3
  for (const one of fade.alphas) one.material.alpha = one.alpha * w
}
/** Lay a shadow under a thing `height` off its surface: moved away from the
 *  key, wider and softer, and lighter, the higher the thing is. */
function lay(fade: Fade, x: number, y: number, z: number, height: number, weight: number): void {
  const away = shadowFall(KEY_FROM, height * 0.42)
  fade.made.node.position.set(x + away.x, y + away.y, z)
  const grow = 1 + 0.25 * Math.min(1.5, height)
  fade.made.node.scale.set(grow, grow, 1)
  fadeTo(fade, weight * (1 - 0.5 * Math.min(1, height)))
}

/** Swap the picture a material shows. */
function showPicture(material: P.BaseMaterial3D, texture: Texture): void {
  const slots = (material as unknown as { textures?: Record<string, unknown> }).textures
  if (slots) slots['baseColor'] = texture
}

/** Whether the look's faces the card is set in have arrived: part of every
 *  painting's source, so one painted with a stand-in face is painted again. */
function facesArrived(): boolean {
  try {
    const fonts = globalThis.document?.fonts
    return !!fonts && typeof fonts.check === 'function'
      && fonts.check(fontOf('title', 16)) && fonts.check(fontOf('control', 16)) && fonts.check(fontOf('caption', 16))
  } catch {
    return false
  }
}

// ── the instance ──────────────────────────────────────────────────────

/** What a press landed on. `slip:` names a reach's token. */
export type StampPart = 'stamp' | 'card' | 'seal' | `slip:${StampReach}`

/** One stamp, made: a decoration, and what a frame or a harness reads of it. */
export interface StampInstance extends DecorInstance<StampProps> {
  /** Where its card and its press stand now. */
  readonly state: StampState
  /** The card's words, said for the page's mirror (contract v4): the
   *  card is painted, so assistive tools read this instead. */
  readonly spoken: DecorSpoken
  /** The props it shows now (contract v4). */
  readonly showing: StampProps
  /** Its pictures' memory, for a bench: what it holds now. */
  readonly textureBytes: number
  /** The pictures it holds now, by name: what it has had to paint so far. */
  readonly painted: readonly string[]
  /** Its pressable parts, for a frame that lands presses by name. */
  readonly parts: ReadonlyMap<StampPart, P.Container3D>
  /** Fold news in as the bus would bring it (a harness, a frame that holds it). */
  hear(news: unknown): void
  hovered(on: boolean): void
  carried(on: boolean): void
}

let made = 0

/** Make one stamp. Exported for the harnesses that ask more of it. */
export function makeStamp(context: DecorContext, given?: Partial<StampProps>): StampInstance {
  const { pixi, p3d, scene } = context
  const support: MaterialSupport = materialSupport(context)
  const me = `stamp-${++made}-${Math.random().toString(36).slice(2, 7)}`
  let look: Look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const level = scene?.level ?? 0
  const calm = (): boolean => !!scene?.calm
  const onShelf = (): boolean => scene?.anchor === 'shelf'
  let shelf = onShelf()
  let props: StampProps = decorProps(STAMP_SCHEMA, given).props
  // Shown one press deeper, the card is already up: that is why it was entered.
  const deep = level > 0 && !shelf
  let state: StampState = deep ? { ...STAMP_START, stage: 'open' } : STAMP_START
  let now = 0
  let gone = false
  let seq = 0
  let nudgeAt = -1
  /** The token that shook "no", and when. */
  let refused: { reach: StampReach; at: number } | null = null
  /** The reach whose sentence the card shows: one just refused, else the chosen. */
  let focus: StampReach | null = null
  /** The token the stamp flies to, and the one its seal lies on. */
  let target: StampReach = 'circle'
  let sealOn: StampReach | null = null
  const say = (key: string, params?: Readonly<Record<string, string | number>>): string =>
    stampWord(key, params, scene ? (k, p) => scene.t(k, p ? { ...p } : undefined) : undefined)

  const owned = new Owned()
  const materials: MadeMaterial[] = []
  const shadows: ContactShadow[] = []
  const pictures = new Map<string, DecorTextureLease>()
  const parts = new Map<StampPart, P.Container3D>()
  const partOf = new Map<P.Container3D, StampPart>()
  const node = new p3d.Container3D()
  node.label = 'journal:stamp'
  const body = new p3d.Container3D({ parent: node })
  body.position.z = -1

  const plain = (colour: string, shininess = 12, strength = 0.15): P.BaseMaterial3D =>
    owned.thing(new p3d.PhongMaterial({ baseColor: toNumber(colour), specularColor: toNumber(soften(colour, 0.7)), shininess, specularStrength: strength }))
  const blank = (pixi as { Texture?: { WHITE?: Texture } }).Texture?.WHITE
  const relief = ((): Texture | undefined => {
    const normal = tier === 'low' ? null : paper().normal
    const size = paper().maps?.size ?? 0
    if (!normal || !size) return undefined
    return owned.texture(new pixi.Texture({
      source: new pixi.BufferImageSource({
        resource: normal, width: size, height: size, format: 'rgba8unorm', autoGenerateMipmaps: true,
        scaleMode: 'linear', mipmapFilter: 'linear', addressMode: 'repeat',
      }),
    }))
  })()
  const pictured = (shininess = 4, strength = 0.03, withRelief = true): P.BaseMaterial3D =>
    owned.thing(new p3d.PhongMaterial({
      baseColor: toNumber(MAP_DATA.full), baseColorTexture: blank, normalTexture: withRelief ? relief : undefined, normalScale: 0.6,
      specularColor: toNumber(MATERIAL_TINT.paper.sheet), shininess, specularStrength: strength,
    }))
  const mesh = (arrays: LatheArrays, material: P.BaseMaterial3D, parent: P.Container3D, part?: StampPart): P.Mesh3D => {
    const one = new p3d.Mesh3D({ geometry: owned.thing(new p3d.Geometry3D(arrays)), material, parent, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
    if (part) partOf.set(one, part)
    return one
  }
  const press = (part: StampPart, holder: P.Container3D): void => {
    parts.set(part, holder)
    partOf.set(holder, part)
  }
  const shadow = (options: Parameters<typeof makeContactShadow>[2], parent: P.Container3D): Fade => {
    const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
    const made = makeContactShadow(context, { look, fall }, { tier, ...options })
    shadows.push(made)
    parent.addChildAt(made.node, 0)
    return fadeOf(made)
  }
  /** Show a painting on a material, asked of the cache by what it shows. */
  const picture = (slot: string, material: P.BaseMaterial3D, source: DecorSource, wide: number, tall: number, paint: DecorPainter): void => {
    const lease = cachedTexture({ pixi }, { painted: PAINTED, slot: slot.replace(/:.*$/, ''), ...source as object, faces: facesArrived() } as DecorSource, wide, tall, paint,
      { repeat: false, anisotropy: Math.min(8, support.anisotropy) })
    const was = pictures.get(slot)
    if (was && was.signature === lease.signature) { lease.destroy(); return }
    showPicture(material, lease.texture)
    pictures.set(slot, lease)
    was?.destroy()
  }

  // Everything that can go wrong is made first, and given back if it does.
  const size = PICTURES[tier]
  let wood: MadeMaterial
  let brass: MadeMaterial
  try {
    wood = makeMaterial(context, 'wood', { support, tint: props.wood, tier, seed: 31, repeat: [1, 2] })
    materials.push(wood)
    brass = makeMaterial(context, 'brass', { support, tier: lower(tier), seed: 7 })
    materials.push(brass)
  } catch (error) {
    for (const one of materials.splice(0)) one.destroy()
    owned.release(node)
    throw error
  }
  const turns = TURNS[tier]

  // ── the stamp ──
  const kit = new p3d.Container3D({ parent: body })
  const home = (): { x: number; y: number; yaw: number } => (shelf ? SHELF.stamp : PLACE.stamp)
  const lyingShadow = shadow({ width: 1.1, depth: STAMP_LENGTH * 0.96, lift: LYING * 2, level: 'contact', round: true }, kit)
  lyingShadow.made.node.label = 'journal:stamp:lying'
  const stamp = new p3d.Container3D({ parent: kit })
  const turn = new p3d.Container3D({ parent: stamp })
  const tip = new p3d.Container3D({ parent: turn })
  const axis = new p3d.Container3D({ parent: tip })
  axis.rotation.z = Math.PI / 2
  press('stamp', stamp)
  const handle = mesh(turnedAlong(lathe(WOOD_PROFILE, turns, (x, angle, r) => r * (1 + 0.012 * ringNoise(x, angle, 3)))), wood.material, axis, 'stamp')
  mesh(lathe(BRASS_PROFILE, turns), brass.material, axis, 'stamp')
  const dieMaterial = pictured(40, 0.35, false)
  const dieFace = mesh(discArrays(DIE, turns), dieMaterial, axis, 'stamp')
  dieFace.rotation.y = -Math.PI / 2
  dieFace.position.x = -0.002
  // Standing, it throws two shadows: a tight ring where the die meets the
  // token, and the handle's short streak laid away from the key (a high
  // daylight key under a near-upright handle throws little more than that).
  const dieShadow = shadow({ width: DIE * 2.2, depth: DIE * 2.2, lift: 0.08, level: 'contact', round: true }, kit)
  const thrown = shadowFall(KEY_FROM, STAMP_LENGTH * 0.08)
  const throwLength = Math.hypot(thrown.x, thrown.y)
  const handleShadow = shadow({ width: 0.55, depth: throwLength + 0.35, lift: 0.2, level: 'contact', round: true }, kit)
  handleShadow.made.node.rotation.z = Math.atan2(thrown.y, thrown.x) - Math.PI / 2

  // ── its wax ──
  const stickHome = (): { x: number; y: number; yaw: number } => (shelf ? SHELF.stick : PLACE.stick)
  const stick = new p3d.Container3D({ parent: kit })
  const stickShadow = shadow({ width: STICK_LENGTH, depth: 0.45, lift: 0.42, level: 'contact', round: false }, stick)
  stickShadow.made.node.position.z = 0.004
  const stickAxis = new p3d.Container3D({ parent: stick })
  stickAxis.position.set(-STICK_LENGTH / 2, 0, 0.21)
  const waxBody = plain(deepen(look.nameRed, 0.14, look), 7, 0.1)
  mesh(lathe(STICK_PROFILE, 10, (x, angle, r) => (x < 0.34 ? r * (1 + 0.1 * ringNoise(x * 7, angle, 5)) : r)), waxBody, stickAxis, 'stamp')
  mesh(lathe(BAND_PROFILE, 10), plain(MATERIAL_TINT.paper.fibre, 4, 0.03), stickAxis, 'stamp')
  partOf.set(stick, 'stamp')

  // ── the card ──
  const card = new p3d.Container3D({ parent: body })
  card.position.set(PLACE.card.x, PLACE.card.y, 0)
  const cardShadow = shadow({ width: CARD.wide, depth: CARD.tall, lift: CARD.thick, level: 'rest', round: false }, card)
  cardShadow.made.node.position.z = 0.003
  const flip = new p3d.Container3D({ parent: card })
  press('card', flip)
  const outline = cardOutline()
  const faceMaterial = pictured()
  const backMaterial = pictured()
  const face = mesh(fanArrays(outline, CARD.thick / 2), faceMaterial, flip, 'card')
  const back = mesh(fanArrays(outline), backMaterial, flip, 'card')
  back.rotation.x = Math.PI
  back.position.z = -CARD.thick / 2
  const cardEdge = mesh(wallArrays(outline, CARD.thick), plain(MATERIAL_TINT.paper.edge, 4, 0.03), flip, 'card')
  cardEdge.position.z = -CARD.thick / 2

  // ── its tokens ──
  const tokenEdge = plain(MATERIAL_TINT.paper.edge, 4, 0.03)
  const tokens = STAMP_REACHES.map(reach => {
    const plan: TokenPlan = TOKENS[reach]
    const base = CARD.thick / 2 + plan.over * 0.01
    const holder = new p3d.Container3D({ parent: flip })
    holder.position.set(plan.x, plan.y, base)
    holder.rotation.z = plan.yaw
    press(`slip:${reach}`, holder)
    // Its shadow lies on what it lies on: the card, or the token under it.
    const fade = shadow({ width: plan.wide, depth: plan.tall, lift: TOKEN_THICK, level: 'contact', round: plan.shape === 'medallion' }, holder)
    const lies = plan.over > 0 ? TOKEN_THICK - 0.005 : 0.003
    const lift = new p3d.Container3D({ parent: holder })
    lift.label = 'journal:stamp:token'
    const shape = tokenOutline(plan, 8)
    const material = pictured(6, 0.04)
    mesh(fanArrays(shape, TOKEN_THICK), material, lift, `slip:${reach}`)
    mesh(wallArrays(shape, TOKEN_THICK), plan.shape === 'medallion' ? brass.material : tokenEdge, lift, `slip:${reach}`)
    const cm = size.face / CARD.wide
    return { reach, plan, holder, lift, fade, lies, material, wide: Math.round(plan.wide * cm), tall: Math.round(plan.tall * cm), rise: held(reach === state.reach ? 1 : 0) }
  })
  const tokenOf = (reach: StampReach): typeof tokens[number] => tokens[STAMP_REACHES.indexOf(reach)]!

  // The seal the stamp leaves, on the mark of the token it was posted at.
  const seal = new p3d.Container3D({ parent: tokens[0]!.lift })
  press('seal', seal)
  mesh(waxPuddle({ ...WAX, turns }), plain(look.nameRed, 30, 0.25), seal, 'seal')
  // The wax's face as the wax mark's own trait lights it (kit/parts/wax/
  // wax-decor.ts): a soft sheen where the renderer can weigh it, so the red
  // reads as the wax's and not washed toward the paper; a plain shine where not.
  const waxMaterial = support.floatColourBuffer && tier !== 'low'
    ? owned.thing(new p3d.Material3D({ label: 'journal:stamp:wax', baseColor: toNumber(MAP_DATA.full), baseColorTexture: blank, roughness: 0.46, metallic: 0 }))
    : pictured(30, 0.25, false)
  const waxTop = mesh(discArrays(waxFaceRadius(WAX), turns), waxMaterial, seal, 'seal')
  waxTop.position.z = waxFaceHeight(WAX) + 0.002
  seal.visible = false

  // ── its pictures ──
  let cardWords: StampCard = stampCard(state, say, focus)
  let faceDirty = true
  let backDirty = true
  let backWords = true
  let waxPainted = false
  const lookSource = (): DecorSource => ({ ...look })
  /** What the die carries: the initials its tile names, else the hexagon. */
  const dieMark = (): WaxMark => ({ emblem: 'initials', initials: props.initials })
  const paintDevice = (): void => {
    const s = size.seal
    picture('die', dieMaterial, { look: lookSource(), initials: props.initials, size: s }, s, s,
      (ctx, w) => paintWaxFace(ctx, w, dieMark(), { look, as: 'die', mirrored: true, edge: 'bleed' }))
    if (waxPainted) paintWax()
  }
  const paintWax = (): void => {
    waxPainted = true
    const s = size.seal
    picture('wax', waxMaterial, { look: lookSource(), initials: props.initials, size: s }, s, s,
      (ctx, w) => paintWaxFace(ctx, w, dieMark(), { look, seed: WAX_SEED, edge: 'bleed' }))
  }
  const words = (): DecorSource => JSON.parse(JSON.stringify(cardWords)) as DecorSource
  const paintBackNow = (): void => {
    backDirty = false
    const W = size.back, H = Math.round(size.back * (CARD.tall / CARD.wide))
    const card = cardWords
    const named = backWords
    picture('back', backMaterial, { look: lookSource(), card: words(), paper: PAPER_SEED, words: named }, W, H, (ctx, w, h) => paintBack(ctx, w, h, ON_PAPER, card, paper().maps, named))
  }
  const paintFaceNow = (): void => {
    faceDirty = false
    const W = size.face, H = Math.round(size.face * (CARD.tall / CARD.wide))
    const card = cardWords
    picture('face', faceMaterial, { look: lookSource(), card: words(), paper: PAPER_SEED }, W, H, (ctx, w, h) => paintFace(ctx, w, h, ON_PAPER, card, paper().maps))
    for (const token of tokens) {
      const line = card.lines.find(one => one.reach === token.reach)!
      picture(`token:${token.reach}`, token.material, { look: lookSource(), plan: token.reach, line: { ...line }, community: card.community, paper: PAPER_SEED },
        token.wide, token.tall, (ctx, w, h) => paintToken(ctx, w, h, ON_PAPER, token.plan, line, card.community, paper().maps))
    }
  }
  let said = ''
  const tell = (): void => {
    cardWords = stampCard(state, say, focus)
    faceDirty = backDirty = true
    if (cardWords.spoken !== said) {
      said = cardWords.spoken
      try { EffectBus.emit(STAMP_SAID_EFFECT, { stamp: me, spoken: said }) } catch { /* nobody to tell */ }
    }
  }
  paintDevice()
  tell()
  // The look's faces may arrive after the first painting: paint again then.
  void Promise.all([fontReady(fontOf('title', 16)), fontReady(fontOf('control', 16)), fontReady(fontOf('caption', 16))])
    .then(ready => { if (!gone && ready.some(Boolean)) { faceDirty = backDirty = true; paintDevice(); show() } })
    .catch(() => undefined)

  const pictureBytes = (): number => {
    let bytes = relief ? leaseBytes(paper().maps!.size, paper().maps!.size) : 0
    for (const [slot, lease] of pictures) {
      const s = slot === 'die' || slot === 'wax' ? [size.seal, size.seal]
        : slot === 'back' ? [size.back, Math.round(size.back * (CARD.tall / CARD.wide))]
        : slot === 'face' ? [size.face, Math.round(size.face * (CARD.tall / CARD.wide))]
        : ((t): [number, number] => [t.wide, t.tall])(tokenOf(slot.slice('token:'.length) as StampReach))
      if (lease) bytes += leaseBytes(s[0]!, s[1]!)
    }
    return bytes
  }

  // ── its motion ──
  const motion = {
    open: held(deep ? 1 : 0, EASE.camera),
    up: held(0, EASE.camera),
    over: held(0, EASE.camera),
    down: held(0, EASE.arrive),
    lift: held(0, EASE.arrive),
    wax: held(0, EASE.arrive),
  }
  const pace = (): ReturnType<typeof motionFor> => motionFor(calm())
  const travel = (which: 'state' | 'settle' | 'depth'): number => (pace().moves ? pace()[which] / 1000 : 0)
  const fade = (): number => pace().state / 1000
  const shake = (at: number): number => (at >= 0 && now - at < 0.45 ? Math.sin((now - at) * 42) * 0.07 * (1 - (now - at) / 0.45) : 0)

  /** Stand everything as its motion says now. */
  const show = (): void => {
    const open = valueOf(motion.open, now)
    const up = valueOf(motion.up, now)
    const over = valueOf(motion.over, now)
    const down = valueOf(motion.down, now)
    const lift = valueOf(motion.lift, now)
    const wax = valueOf(motion.wax, now)

    // What is about to be seen is painted first; the back's name only where
    // it is drawn large enough to be read.
    const faceUp = open >= 0.5
    const drawn = scene?.pixelsPerUnit
    const named = !(typeof drawn === 'number' && drawn > 0 && drawn < BACK_WORDS_AT)
    if (named !== backWords) { backWords = named; backDirty = true }
    const laidOut = !shelf || state.stage !== 'shut'
    if (laidOut && (faceUp || motion.open.to > 0.5) && faceDirty) paintFaceNow()
    if (laidOut && (!faceUp || motion.open.to < 0.5) && backDirty) paintBackNow()

    // The card: turned down at 0, face up at 1, lifted clear as it turns.
    flip.rotation.x = Math.PI * (1 - open)
    flip.position.z = CARD.thick / 2 + Math.sin(Math.PI * open) * (CARD.tall / 2 + 0.1)
    face.visible = faceUp
    back.visible = !faceUp
    fadeTo(cardShadow, 1 - 0.7 * Math.sin(Math.PI * open))
    // On the shelf the card is laid out only while it is up (a scene with no
    // depth to step into turns it up where the stamp lies).
    card.visible = laidOut

    // The tokens: the chosen one lifts clear and leans; the rest lie flat.
    for (const token of tokens) {
      token.holder.visible = faceUp
      const rise = valueOf(token.rise, now)
      token.lift.position.z = rise * TOKEN_RISE
      token.lift.rotation.x = rise * TOKEN_LEAN
      token.lift.rotation.y = -rise * TOKEN_LEAN * 0.5
      token.holder.rotation.z = token.plan.yaw + (refused?.reach === token.reach ? shake(refused.at) : 0)
      lay(token.fade, 0, 0, token.lies, rise * TOKEN_RISE + TOKEN_THICK * 0.5, 1)
    }

    // The seal: on its token's mark, swelling into place as the die lifts off it.
    const row = sealOn ?? state.posted
    const sealShown = faceUp && !!row && wax > 0.01
    if (sealShown && !waxPainted) paintWax()
    seal.visible = sealShown
    if (row) {
      const on = tokenOf(row)
      if (seal.parent !== on.lift) on.lift.addChild(seal)
      seal.position.set(on.plan.mark.x, on.plan.mark.y, TOKEN_THICK + 0.001)
      const s = 0.6 + 0.4 * wax
      seal.scale.set(s, s, Math.max(0.05, wax))
    }

    // The stamp: lying home at 0; at 1, standing on the die over its token.
    const rest = home()
    const at = tokenOf(target)
    const spot = onCard(at.plan, at.plan.mark.x, at.plan.mark.y)
    const surface = CARD.thick + at.plan.over * 0.01 + TOKEN_THICK
    const aimX = PLACE.card.x + spot.x, aimY = PLACE.card.y + spot.y
    const aimZ = surface + 0.02 + (1 - down) * 1.4
    const homeZ = LYING + lift * LIFT_RISE
    stamp.position.set(
      rest.x + (aimX - rest.x) * over,
      rest.y + (aimY - rest.y) * over,
      homeZ + (aimZ - homeZ) * over + Math.sin(Math.PI * over) * 1.2,
    )
    turn.rotation.z = rest.yaw + shake(nudgeAt)
    tip.rotation.x = up * (Math.PI / 2) + (1 - up) * lift * LIFT_TIP
    const along = { x: -Math.sin(rest.yaw) * (STAMP_LENGTH / 2), y: Math.cos(rest.yaw) * (STAMP_LENGTH / 2) }
    lyingShadow.made.node.rotation.z = rest.yaw
    lay(lyingShadow, stamp.position.x + along.x, stamp.position.y + along.y, 0.004, lift * LIFT_RISE, (1 - up))
    const standZ = over > 0.5 ? surface + 0.003 : 0.004
    dieShadow.made.node.position.set(stamp.position.x, stamp.position.y, standZ)
    fadeTo(dieShadow, up * (0.25 + 0.75 * down))
    handleShadow.made.node.position.set(stamp.position.x + thrown.x * 0.5, stamp.position.y + thrown.y * 0.5, standZ + 0.001)
    fadeTo(handleShadow, up * (0.15 + 0.3 * down))

    const wax0 = stickHome()
    stick.position.set(wax0.x, wax0.y, 0)
    stick.rotation.z = wax0.yaw
  }

  // ── what a press does ──
  const send = (kind: StampPressKind, reach: StampReach, at = 0): void => {
    const payload: StampPress = { stamp: me, seq: at, kind, reach, entry: state.entry }
    try { EffectBus.emitTransient(STAMP_PRESS_EFFECT, payload) } catch { /* a listener that throws posts nothing it did not say */ }
  }
  const listened = (): boolean => {
    try { return EffectBus.listens(STAMP_PRESS_EFFECT) } catch { return false }
  }
  const nudge = (): void => { if (pace().moves) nudgeAt = now }
  const setState = (next: StampState): void => {
    const was = state
    state = next
    // Where the stamp comes down on a token, the token lies flat under it.
    for (const token of tokens) {
      const on = token.reach === state.reach && state.stage !== 'pressing' ? 1 : 0
      if (token.rise.to !== on) aim(token.rise, on, now, travel('settle'))
    }
    // A press answered: once the die has met the wax, the stamp lifts out
    // of it and lies back down, however soon the answer came.
    let after = now
    if (was.waiting && !state.waiting) {
      const touch = travel('settle'), fly = travel('depth')
      if (was.waiting.kind === 'post') {
        after = Math.max(now, motion.down.start + motion.down.span)
        aim(motion.down, 0, after, touch, after)
        aim(motion.over, 0, after + touch, fly, after + touch)
        aim(motion.up, 0, after + touch, fly, after + touch)
      }
      if (state.why) nudge()
    }
    // The seal shows where the entry is posted: it swells as the die lifts
    // off it, and goes where the post is taken back.
    if (was.posted !== state.posted) {
      if (state.posted) {
        if (was.posted) aim(motion.wax, 0, now, 0)
        sealOn = state.posted
        aim(motion.wax, 1, after, fade(), after)
      } else aim(motion.wax, 0, after, fade(), after)
    }
    tell()
  }
  const turnUp = (): void => {
    if (state.stage !== 'shut') return
    aim(motion.open, 1, now, travel('depth'))
    setState({ ...state, stage: 'open', why: null })
    send('open', state.reach)
  }
  /** The first press: one press deeper where the scene can step in (its
   *  depth shows the card up, large), else the card turns over here. */
  const openCard = (): void => {
    if (state.stage !== 'shut') return
    // On the shelf too (W3-R10): the card is not laid out there, so the
    // depth is where it is read.
    if (level === 0 && scene && typeof scene.enter === 'function') {
      let entered = false
      try { entered = scene.enter() === true } catch { entered = false }
      if (entered) return
    }
    turnUp()
  }
  const turnDown = (): void => {
    if (state.stage !== 'open') return
    aim(motion.open, 0, now, travel('depth'))
    focus = null
    setState({ ...state, stage: 'shut', why: null })
    send('shut', state.reach)
  }
  const choose = (reach: StampReach): void => {
    if (state.stage !== 'open' || state.reach === reach) return
    if (!stampCanReach(state, reach)) {
      if (pace().moves) refused = { reach, at: now }
      focus = reach
      tell()
      return
    }
    focus = null
    setState({ ...state, reach, why: null })
  }
  const post = (kind: 'post' | 'take', reach: StampReach): DecorAsk | void => {
    if (state.stage !== 'open') return
    if (!listened()) {
      nudge()
      setState({ ...state, why: 'unheard' })
      return
    }
    // With less motion asked for the stamp stays home: the seal just comes.
    if (kind === 'post' && pace().moves) {
      target = reach
      const fly = travel('depth'), touch = travel('settle')
      aim(motion.up, 1, now, fly)
      aim(motion.over, 1, now, fly)
      aim(motion.down, 1, now + fly, touch)
    }
    // Waiting first, then said: an answer that comes at once finds the press it answers.
    const at = ++seq
    focus = null
    setState({ ...state, stage: 'pressing', why: null, waiting: { seq: at, kind, reach, since: now } })
    send(kind, reach, at)
    return 'use'
  }
  /** A press of the stamp, by pointer or by name. */
  const pressStamp = (): DecorAsk | void => {
    if (state.stage === 'shut') { openCard(); return }
    if (state.stage !== 'open') return
    const asked = stampPressFor(state)
    if (!asked) {
      // It already stands where it is chosen: the card says what to do instead.
      nudge()
      focus = null
      setState({ ...state, why: null })
      return
    }
    return post(asked.kind, asked.reach)
  }
  const takeBack = (): DecorAsk | void => (state.stage === 'open' && state.posted ? post('take', state.posted) : undefined)

  const unhear = EffectBus.on<unknown>(STAMP_NEWS_EFFECT, payload => {
    if (gone) return
    const news = readNews(payload)
    if (news) setState(stampHeard(state, news, me, now))
  })
  // Made one press deeper, its card is already up: ask how the entry stands.
  if (deep) send('open', state.reach)

  // A new look repaints it; a move to or from the shelf lays the card out or
  // away. A new tier is taken the next time it is made.
  const stop = scene?.watch(() => {
    if (gone || !scene) return
    const nextLook = scene.look ?? LOOK
    const nextShelf = onShelf()
    if (nextLook !== look) { look = nextLook; faceDirty = backDirty = true; paintDevice() }
    if (nextShelf !== shelf) shelf = nextShelf
    show()
  })

  const acts = (): readonly DecorAct[] => {
    if (gone) return []
    const list: DecorAct[] = []
    const add = (key: string, ready: () => boolean, run: () => DecorAsk | void): void => {
      list.push({ key, label: stampEnglish(key), ready, run })
    }
    add(STAMP_KEYS.open, () => state.stage === 'shut', () => { openCard(); show() })
    for (const reach of STAMP_REACHES) {
      add(STAMP_KEYS.choose(reach), () => state.stage === 'open' && state.reach !== reach && stampCanReach(state, reach), () => { choose(reach); show() })
    }
    add(STAMP_KEYS.post, () => state.stage === 'open' && stampPressFor(state)?.kind === 'post',
      () => { const asked = stampPressFor(state)?.kind === 'post' ? pressStamp() : undefined; show(); return asked })
    add(STAMP_KEYS.take, () => state.stage === 'open' && !!state.posted, () => { const asked = takeBack(); show(); return asked })
    add(STAMP_KEYS.close, () => state.stage === 'open', () => { turnDown(); show() })
    return list
  }

  const which = (part: P.Container3D | null | undefined): StampPart | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const one = partOf.get(at)
      if (one) return one
    }
    return null
  }

  const instance: StampInstance = {
    node,
    get extent() { return shelf ? EXTENT_SHELF : EXTENT_PLACE },
    rest: REST,
    portable: true,
    get state() { return state },
    get spoken(): DecorSpoken { return { title: cardWords.spoken } },
    get showing(): StampProps { return props },
    get textureBytes() {
      return materials.reduce((sum, one) => sum + one.textureBytes, 0) + shadows.reduce((sum, one) => sum + one.textureBytes, 0) + pictureBytes()
    },
    get painted() { return [...pictures.keys()] },
    get parts() { return parts },
    get acts() { return acts() },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      const waited = stampWaited(state, now)
      if (waited !== state) setState(waited)
      show()
    },

    tap(part: P.Container3D): DecorAsk | void {
      if (gone) return
      // A press on the whole of it (a route with no pointer) is a press of the stamp.
      const pressed = part === node ? 'stamp' : which(part)
      let asked: DecorAsk | void = undefined
      if (!pressed) return
      if (pressed === 'stamp') asked = pressStamp()
      else if (pressed === 'card') {
        if (state.stage === 'shut') openCard()
        else turnDown()
      } else if (pressed === 'seal') asked = takeBack()
      else choose(pressed.slice('slip:'.length) as StampReach)
      show()
      return asked
    },

    hear(news: unknown): void {
      if (gone) return
      const read = readNews(news)
      if (read) { setState(stampHeard(state, read, me, now)); show() }
    },

    hovered(on: boolean): void {
      if (gone || state.stage === 'pressing') return
      aim(motion.lift, on ? 0.35 : 0, now, travel('state'))
      show()
    },

    carried(on: boolean): void {
      if (gone || state.stage === 'pressing') return
      aim(motion.lift, on ? 1 : 0, now, travel('settle'))
      show()
    },

    set(next: Partial<StampProps>): void {
      if (gone) return
      const was = props
      const read = decorProps(STAMP_SCHEMA, next)
      const refusedFields = new Set(read.refused.map(refusal => refusal.field))
      const given: object = next && typeof next === 'object' ? next : {}
      const pick = <K extends keyof StampProps>(field: K): StampProps[K] =>
        Object.hasOwn(given, field) && !refusedFields.has(field) && !refusedFields.has('') ? read.props[field] : was[field]
      props = { wood: pick('wood'), initials: pick('initials') }
      if (props.wood !== was.wood) {
        const fresh = makeMaterial(context, 'wood', { support, tint: props.wood, tier, seed: 31, repeat: [1, 2] })
        handle.material = fresh.material
        materials.splice(materials.indexOf(wood), 1)
        wood.destroy()
        wood = fresh
        materials.push(fresh)
      }
      if (props.initials !== was.initials) paintDevice()
      show()
    },

    dispose(): void {
      if (gone) return
      gone = true
      try { unhear() } catch { /* already gone */ }
      stop?.()
      try { owned.release(node) } finally {
        for (const one of shadows.splice(0)) { try { one.destroy() } catch { /* already gone */ } }
        for (const one of materials.splice(0)) { try { one.destroy() } catch { /* already gone */ } }
        for (const lease of pictures.values()) { try { lease.destroy() } catch { /* already given back */ } }
        pictures.clear()
      }
    },
  }
  show()
  return instance
}

// ── the artifact ──────────────────────────────────────────────────────

export const stampDecor: DecorArtifactV2<typeof STAMP_SCHEMA> = {
  name: STAMP_NAME,
  label: stampEnglish(STAMP_KEYS.label),
  labelKey: STAMP_KEYS.label,
  shortKey: STAMP_KEYS.short,
  hint: stampEnglish(STAMP_KEYS.hint),
  hintKey: STAMP_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M42 24 L58 24 L55 48 L74 54 L74 64 L26 64 L26 54 L45 48 Z' },
    { path: 'M26 74 L74 74', line: 5 },
  ],
  role: 'press',
  schema: STAMP_SCHEMA,
  // One press deeper it is shown alone and whole, its card up, where it can be read.
  depth: STAMP_NAME,
  // Its picture for the wall: at rest, the card turned down.
  still: { at: 2 },
  make: (context, props) => makeStamp(context, props),
}
