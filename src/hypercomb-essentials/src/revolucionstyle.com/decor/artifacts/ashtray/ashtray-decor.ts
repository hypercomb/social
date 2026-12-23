// revolucionstyle.com/decor/artifacts/ashtray/ashtray-decor.ts
//
// THE ASHTRAY — where the cigar rests and the ash falls (package W2-06 of
// documentation/cigar-journal-master-plan.md; role `prop`, a thing on the
// desk beside the page). One artifact (kit/decor.ts): it stands on its own,
// carries its own look, and depends on no other artifact. It takes no aspect
// word: it tells the page nothing, so it never writes on the sheet.
//
// WHAT IT IS. A heavy round ashtray of a good desk, to scale in centimetres
// (ashtray-shape.ts): 16 across, standing on a foot ring, its wall flaring a
// little toward a wide flat rim rounded at both edges, a deep round bowl,
// and rests cut straight across the rim, round-bottomed and wide enough for
// the stoutest cigar. It is glazed ceramic, in the house red or in cream,
// with the bowl always glazed cream so ash shows in it, a thin gilt line
// round the rim's outer edge, the one mark of the house on it; or heavy
// glass, through which the desk shows, drawn by its edge and by the line of
// light along its rim, its thick foot darker. The glaze is one painted
// picture (`paintGlaze`): darker where a glaze pools (the inner lip, the
// bottom of each rest), and the bowl shaded as a bowl is, under its lip and
// where its floor turns up into its wall, so a clean bowl reads clean.
//
// THE CIGAR RESTS IN IT. Its rests are cut for a cigar of any gauge, and
// each is a seat (contract v5, `seats`: `rest-1`, `rest-2`, …) that takes the
// real cigar artifact, which the stage lays there: its head out over the
// rim, its lit foot over the bowl so its ash falls in, its own z out of the
// desk so its band's seal faces whoever looks down at it (ashtray-shape.ts
// `restSeat`). The seats follow it as it is lifted, carried, rocked and
// tipped, so a cigar resting in it goes with it. A robusto lies there at
// its own size, lit or whole; another vitola is sized to a robusto's room
// across (`REST_ROOM`). It draws no cigar of its own and imports none: the
// cigar is the cigar's. What it shows of holding one is its own: the
// SHADOW on the desk under the part of a cigar laid in a rest that lies out
// past its rim (`seated`; a cigar in a seat casts none of its own,
// kit/decor.ts `seated`), falling away from the key as its own does, and
// letting go as its own does when it is carried. None is laid in the bowl:
// a flat shadow cannot follow the bowl up its wall, and the cigar is seen
// lying in the notch of its rest. Where a rest is is also said as numbers
// (`AshtrayInstance.rests`, `cigarInRest`) for a frame that lays one itself.
//
// WHERE THE ASH FALLS. What lies in its bowl is this smoke's and no other's
// (plan 7.7: nothing shows that the entry does not hold). It comes from the
// entry: the longer the burn time the entry holds (its `minutes`, read from
// the scene's draft), the more ash lies in the bowl, and it grows as the
// minutes do. Ash knocked in (`fallen`) adds to it; a press tips it out and
// the bowl stays clean until more falls. None of it is kept on the tile: the
// tile keeps what the ashtray IS (what it is made of, its rests), never the
// running state of one smoke. `ash` stays in the schema so a fixture or a
// still can show a bowl with ash in it.
//
// HANDLED, NOT A FORM (art direction, "Rich interaction, not work UX").
// Under the pointer it lifts a hair off the desk and its shadow softens.
// Carried, it is raised and tipped toward the viewer, and its shadow lets go
// of it, lighter and further away from the key. A press empties it when
// there is ash in it, and otherwise it rocks once on its foot, heavy. One
// press deeper (its depth is its own word: shown alone and whole), what it
// can be is laid out in front of it as things in the room: a glazed token
// for each thing it can be made of, a little ashtray for each set of rests,
// the one it is now raised off the desk. A press on one makes it that,
// kept on its own tile (`DecorScene.keep`), and the chosen one rises as the
// one before settles. A press on its side or its rim still steps to the
// next, and every change is a named act (`acts`) for a route with no
// pointer: the keys, an assistive tool, a finger.
//
// MOTION SHOWS STATE, AND NOTHING LOOPS. It never sways or drifts on its own.
// Lifting and setting down take the settle time; emptying, the settle time;
// a rock, the state time and a little more. With less motion asked for
// (`DecorScene.calm`) everything is shown where it ends at once.
//
// EVERY COLOUR IS THE LOOK'S: the red glaze is the house red (`LOOK.nameRed`,
// the glaze's own pigment, the same in every room: a room relights it and
// never repaints it), the cream the look's ceramic, the gilt the look's
// brass, the glass the look's glass, the ash the look's ash tints
// (BURN_TINT), its shadow the room's shadow, falling away from the look's key.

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
  type DecorSeat,
} from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import { seeded } from '../../kit/lathe.js'
import type { DecorScene } from '../../kit/scene.js'
import {
  BURN_TINT, EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, MOTION, deepen, easeAt, mix, motionFor, toNumber,
  type Ease, type Hex, type Look, type Tier,
} from '../../look/journal-look.js'
import { materialSupport, seeThroughBit, type MaterialSupport, type SeeThrough } from '../../look/materials.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import {
  ASH, ASHTRAY, ASHTRAY_BANDS, ASHTRAY_EXTENT, ASHTRAY_MADE, ASHTRAY_RESTS, ASHTRAY_SEGMENTS, DEPTH_EXTENT, DEPTH_SHIFT,
  PIECE_BANDS, REST, REST_ANGLES, RESTED_UNDER, SAMPLE, SAMPLE_SEGMENTS,
  ashBed, ashBedArrays, ashLaid, ashPieceArrays, ashtrayRests, ashtraySamples, bedPoint, giltLine, glassStreak, nearPiece, planeNoise, bedReach,
  outlineAt, restCut, restSeat, restSeatName, tokenArrays, turnAshtray,
  type AshPiece, type AshtrayBand, type AshtrayMade, type AshtrayPart, type AshtrayRest, type AshtrayRests, type Point3, type ShapeArrays,
} from './ashtray-shape.js'
import { ASHTRAY_KEYS, ashtrayChangeKey, ashtrayEnglish, type AshtrayField } from './ashtray-words.js'

type Pixi3D = typeof import('@pixi/3d')

// ── what it varies by ─────────────────────────────────────────────────

/**
 * The ashtray's props:
 *
 *   made   what it is: glazed in the house red or cream, or glass (kept on
 *          its own tile)
 *   rests  how many cigars it rests: two rests facing, or four (kept on
 *          its own tile)
 *   ash    how much ash lies in its bowl, from none (0) to full (1): what a
 *          fixture or a still shows; in a room it comes from the entry's
 *          burn time and is never kept on the tile
 */
export const ASHTRAY_SCHEMA = {
  made: { kind: 'choice', default: 'red', options: ASHTRAY_MADE },
  rests: { kind: 'choice', default: 'two', options: ASHTRAY_RESTS },
  ash: { kind: 'number', default: 0, min: 0, max: 1 },
} as const satisfies DecorPropsSchema

export type AshtrayProps = DecorPropsOf<typeof ASHTRAY_SCHEMA>

/** How it likes to be looked at: from in front and above, so its bowl and
 *  the rests across its rim are seen. It never sways. */
export const ASHTRAY_REST = Object.freeze({ yaw: 0, pitch: -0.62, sway: 0 })

/** How it is held, in centimetres and radians: a hair off the desk under
 *  the pointer, raised and tipped toward the viewer in the hand; how far a
 *  rock tips it, and how much an emptying tips it; how high the chosen
 *  thing in the row one press deeper stands, and how far it tips. */
export const ASHTRAY_HOLD = Object.freeze({ hover: 0.35, carried: 2.6, tilt: 0.14, rock: 0.05, tipOut: 0.11, chosen: 0.9, chosenTilt: 0.22 })

/** How long a rock takes, in milliseconds: a state change and a little more,
 *  a heavy thing settling back on its foot. */
export const ROCK_MS = MOTION.state + MOTION.settle

/** Each mesh is labelled by the part it is (`journal:ashtray:part:rim`), so
 *  a frame or a harness can find a part to press. */
export const ASHTRAY_PART_LABEL = 'journal:ashtray:part:'

/** Each thing in the row one press deeper is labelled by what it makes the
 *  ashtray (`journal:ashtray:choice:made:glass`). */
export const ASHTRAY_CHOICE_LABEL = 'journal:ashtray:choice:'

/** The word the entry's burn time is read under, through the scene's draft
 *  (kit/scene.ts `DecorDraft`): the entry's own `minutes` (CT3), whole
 *  minutes from one to a day. */
export const ASHTRAY_MINUTES_WORD = 'minutes'

/** How much ash a minute of smoking lays in the bowl: a long smoke of two
 *  and a half hours fills it. */
export const ASH_PER_MINUTE = 1 / 150

/** The burn time the entry holds, from what its draft holds under the word:
 *  the last whole number of minutes from one to a day. Nought for none. */
export function minutesHeld(values: readonly unknown[] | undefined): number {
  const held = values ?? []
  for (let at = held.length - 1; at >= 0; at--) {
    const value = held[at]
    if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 24 * 60) return value
  }
  return 0
}

/** How much ash a burn time lays in the bowl, from none to full. */
export const ashOfMinutes = (minutes: number): number => Math.min(1, Math.max(0, Number.isFinite(minutes) ? minutes : 0) * ASH_PER_MINUTE)

/** A part one press deeper changes something on, and the key of the words
 *  that say what. */
export interface AshtrayPressable {
  readonly part: P.Container3D
  readonly field: AshtrayField
  readonly key: string
}

/** How it stands now: resting, under the pointer, or in the hand. */
export type AshtrayPosture = 'rest' | 'hovered' | 'carried'

/** The ashtray, made: a decoration, and what more a frame may ask of it. */
export interface AshtrayInstance extends DecorInstance<AshtrayProps> {
  hovered(on: boolean): void
  carried(on: boolean): void
  readonly posture: AshtrayPosture
  /** What it shows now: what it is made of, its rests, and the ash in it. */
  readonly showing: AshtrayProps
  /** Its rests, in its node's own frame (centimetres, its middle at the
   *  origin): where a frame lays a cigar to rest in it (`cigarInRest`). */
  readonly rests: readonly AshtrayRest[]
  /** Its rests as seats that take the cigar, in its node's own frame as it
   *  stands now (lifted, carried, rocked): read every frame by the stage. */
  readonly seats: readonly DecorSeat[]
  /** Ash knocked into it: from 0 to 1 of a full ashtray. It shows it falling
   *  in and answers how much it holds now. Nothing is kept on the tile. */
  fallen(amount: number): number
  /** Empty it: the ash is tipped out. Answers whether there was any. */
  empty(): boolean
  /** The parts one press deeper steps to the next on, with the words that
   *  say what: its side (what it is made of) and its rim (its rests). Empty
   *  in the room, where every press empties it or rocks it. */
  readonly parts: readonly AshtrayPressable[]
  /** Its pictures' memory, in bytes: what CT10 counts. */
  readonly textureBytes: number
  set(props: Partial<AshtrayProps>): void
}

// ── its colours, from the look ────────────────────────────────────────

/** Every colour the ashtray is painted in. A glass ashtray has no glaze
 *  (null): it is the look's glass. The red is the house red as the glaze's
 *  own pigment, the same in every room; the room only lights it. */
export function ashtrayTones(_look: Look, made: AshtrayMade): {
  readonly glaze: Hex | null; readonly pooled: Hex | null; readonly well: Hex | null; readonly wellDeep: Hex | null
  readonly gilt: Hex; readonly giltBright: Hex
  readonly ashPale: Hex; readonly ashDeep: Hex; readonly ashLight: Hex; readonly ashDim: Hex
} {
  const glaze: Hex | null = made === 'red' ? LOOK.nameRed : made === 'cream' ? MATERIAL_TINT.ceramic.glaze : null
  return {
    glaze,
    // Where a glaze runs thick (the inner lip, the bottom of a rest) it
    // fires darker.
    pooled: glaze ? (made === 'red' ? mix(glaze, MATERIAL_TINT.leaf.oscuro, 0.5) : mix(glaze, MATERIAL_TINT.ceramic.shade, 0.55)) : null,
    // The bowl a step down from the brightest glaze, so it never reads
    // brighter than the paper, and its shade under the lip and at the floor's edge.
    // Warmed a little, so a cool light never turns it blue.
    well: made === 'glass' ? null : mix(mix(MATERIAL_TINT.ceramic.glaze, MATERIAL_TINT.ceramic.shade, 0.3), MATERIAL_TINT.wood.pale, 0.14),
    wellDeep: made === 'glass' ? null : mix(MATERIAL_TINT.ceramic.glaze, MATERIAL_TINT.ceramic.shade, 0.9),
    gilt: MATERIAL_TINT.brass.base,
    giltBright: MATERIAL_TINT.brass.bright,
    ashPale: BURN_TINT.ash.pale,
    ashDeep: BURN_TINT.ash.mid,
    // What the painted ash is tinted by: a step dimmer than painted, so
    // under the key it reads as grey ash and never as chalk, and the
    // other a step dimmer again, so no two pieces lying side by side read
    // as one.
    ashLight: mix(MAP_DATA.full, BURN_TINT.ash.mid, 0.36),
    ashDim: mix(MAP_DATA.full, BURN_TINT.ash.mid, 0.52),
  }
}

/** A tint that changes nothing: a highlight takes the lamps' colour alone. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

/** The ceramic preset's own glaze, as its recipe makes it (look/materials.ts
 *  `ceramic`): one broad soft highlight, and the room in the glaze where the
 *  device can draw it. */
export const GLAZE = Object.freeze({ roughness: 0.16, plain: { shininess: 24, strength: 0.2 } })

const rgbOf = (hex: string): [number, number, number] => {
  const n = toNumber(hex)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** A glaze material, painted (`map`) or in one colour. */
function glazeOf(p3d: Pixi3D, support: MaterialSupport, tier: Tier, paint: { readonly map?: Texture; readonly colour?: Hex }): P.BaseMaterial3D {
  const baseColor = paint.map ? NEUTRAL() : toNumber(paint.colour ?? MATERIAL_TINT.ceramic.glaze)
  if (tier !== 'low' && support.floatColourBuffer) {
    return new p3d.Material3D({ label: 'journal:ashtray:glaze:full', baseColor, baseColorTexture: paint.map, metallic: 0, roughness: GLAZE.roughness })
  }
  return new p3d.PhongMaterial({
    label: 'journal:ashtray:glaze:plain', baseColor, baseColorTexture: paint.map, specularColor: NEUTRAL(), shininess: GLAZE.plain.shininess, specularStrength: GLAZE.plain.strength,
  })
}

/** The gilt line: the look's brass, a fine bright metal. */
function giltOf(p3d: Pixi3D, support: MaterialSupport, tier: Tier): P.BaseMaterial3D {
  const tones = ashtrayTones(LOOK, 'red')
  if (tier !== 'low' && support.floatColourBuffer) {
    return new p3d.Material3D({ label: 'journal:ashtray:gilt:full', baseColor: toNumber(tones.gilt), metallic: 1, roughness: 0.3 })
  }
  return new p3d.PhongMaterial({
    label: 'journal:ashtray:gilt:plain', baseColor: toNumber(tones.gilt), specularColor: toNumber(tones.giltBright), shininess: 70, specularStrength: 1.1,
  })
}

/** Heavy glass, as the look's glass is drawn (materials.ts `seeThroughBit`)
 *  but heavier: clearer face on, so the desk and its shadow show through
 *  the bowl, and a deeper, harder edge, so its outline and the walls of its
 *  rests are drawn on a light desk; its glints only from a lamp. */
export const HEAVY_GLASS: SeeThrough = Object.freeze({
  edge: deepen(MATERIAL_TINT.glass.rim, 0.8, LOOK),
  face: 0.02,
  graze: 0.97,
  turn: 3.2,
  edgeLight: 0.1,
  glint: Object.freeze([3.5, 6]) as readonly [number, number],
})

/** What heavy glass is tinted, face on: the glass's own tint taken well
 *  toward its rim, so where its walls lie over one another they gather to
 *  the cool green-grey of thick glass, never to milk. */
export const HEAVY_GLASS_TINT: Hex = mix(MATERIAL_TINT.glass.tint, MATERIAL_TINT.glass.rim, 0.7)

/** Its thick foot and underside: as clear face on as its walls (seen
 *  through from above, the underside is the whole of its footprint, and a
 *  veil there is what reads as milk), but darker sooner toward the graze,
 *  so the heavy base's round edge is drawn as a deep line. */
export const GLASS_FOOT: SeeThrough = Object.freeze({
  edge: deepen(MATERIAL_TINT.glass.rim, 0.85, LOOK),
  face: 0.03,
  graze: 0.97,
  turn: 2.2,
  edgeLight: 0.1,
  glint: Object.freeze([3.5, 6]) as readonly [number, number],
})

/** The glass token in the row one press deeper: a small solid of glass,
 *  seen through its own depth, so it shows as a thing to handle. */
export const GLASS_TOKEN: SeeThrough = Object.freeze({
  edge: deepen(MATERIAL_TINT.glass.rim, 0.82, LOOK),
  face: 0.3,
  graze: 0.97,
  turn: 1.2,
  edgeLight: 0.15,
  glint: Object.freeze([3.5, 6]) as readonly [number, number],
})

function glassOf(p3d: Pixi3D, see: SeeThrough, tint: Hex, support: MaterialSupport, tier: Tier, label: string): P.BaseMaterial3D {
  const baseColor = toNumber(tint)
  if (tier !== 'low' && support.floatColourBuffer) {
    return new p3d.Material3D({
      label: `${label}:full`, baseColor, alphaMode: 'blend', alpha: see.face, metallic: 0, roughness: 0.06, ior: 1.5, extraBits: [seeThroughBit(see)],
    })
  }
  return new p3d.PhongMaterial({
    label: `${label}:plain`, baseColor, alphaMode: 'blend', alpha: see.face, specularColor: NEUTRAL(), shininess: 160, specularStrength: 0.3, extraBits: [seeThroughBit(see)],
  })
}

/** Ash: matte, with no highlight to speak of, painted (`paintAsh`). The
 *  bed is laid over the bowl by its picture's alpha, so its edge thins to
 *  nothing. */
function ashOf(p3d: Pixi3D, map: Texture, tint: Hex, thinning = false): P.BaseMaterial3D {
  return new p3d.PhongMaterial({
    label: thinning ? 'journal:ashtray:ash:bed' : 'journal:ashtray:ash', baseColor: toNumber(tint), baseColorTexture: map, specularColor: NEUTRAL(), shininess: 6, specularStrength: 0.03,
    ...(thinning ? { alphaMode: 'blend' as const, alpha: 1 } : {}),
  })
}

// ── its pictures ──────────────────────────────────────────────────────

/** How large the glaze's picture is painted, by tier: round it, then along it. */
export const GLAZE_MAP: Readonly<Record<Tier, { readonly around: number; readonly along: number }>> = Object.freeze({
  high: { around: 256, along: 128 },
  mid: { around: 128, along: 64 },
  low: { around: 64, along: 32 },
})

/** How large the ash's pictures are painted, by tier: a piece's (round it,
 *  then along it) and the bed's (round it, then out from its middle). */
export const ASH_MAP: Readonly<Record<Tier, { readonly around: number; readonly along: number; readonly bed: number; readonly bedOut: number }>> = Object.freeze({
  high: { around: 64, along: 128, bed: 96, bedOut: 96 },
  mid: { around: 32, along: 64, bed: 48, bedOut: 48 },
  low: { around: 16, along: 32, bed: 24, bedOut: 24 },
})

/** Smooth noise on a lattice that wraps round (`u`) and not along (`v`):
 *  levels from 0 to 1, the same seed the same picture. */
function latticeNoise(cellsU: number, cellsV: number, seed: number): (u: number, v: number) => number {
  const rand = seeded(seed)
  const levels = Array.from({ length: cellsU * (cellsV + 1) }, () => rand())
  const at = (i: number, j: number): number => levels[(((i % cellsU) + cellsU) % cellsU) + Math.min(cellsV, Math.max(0, j)) * cellsU]!
  const ease = (t: number): number => t * t * (3 - 2 * t)
  return (u, v) => {
    const x = u * cellsU, y = v * cellsV
    const i = Math.floor(x), j = Math.floor(y)
    const fx = ease(x - i), fy = ease(y - j)
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx
    const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx
    return top + (bottom - top) * fy
  }
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value))
const smooth = (from: number, to: number, value: number): number => {
  const t = clamp01((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

/** Painted pictures that are pure functions of what they show, kept once a
 *  page: the same made, rests and size, the same picture. */
const PAINTED = new Map<string, Uint8Array>()

/**
 * The glaze's picture, as numbers (RGBA), `width` round it by angle and
 * `height` along it by band (ashtray-shape.ts `ASHTRAY_BANDS`). Outside and
 * over the rim the glaze, a little darker on the underside and where it
 * pooled: at the foot of the wall, at the inner lip, and at the bottom of
 * each rest, deepest on the rest's line. The bowl a step below the glaze,
 * shaded under its lip and where its floor turns up into its wall, its
 * middle lit, with the fewest faint flecks so a clean bowl reads clean.
 */
export function paintGlaze(made: 'red' | 'cream', rests: readonly number[], width: number, height: number): Uint8Array {
  const key = `${made}|${rests.join(',')}|${width}x${height}`
  const known = PAINTED.get(key)
  if (known) return known
  const tones = ashtrayTones(LOOK, made)
  const G = rgbOf(tones.glaze!), Gp = rgbOf(tones.pooled!), W = rgbOf(tones.well!), Wd = rgbOf(tones.wellDeep!)
  const Wl = rgbOf(MATERIAL_TINT.ceramic.glaze)
  const out = new Uint8Array(width * height * 4)
  const mottle = latticeNoise(12, 8, 23)
  const fleck = seeded(29)
  let r = 0, g = 0, b = 0
  const toward = (to: readonly number[], t: number): void => { r += (to[0]! - r) * t; g += (to[1]! - g) * t; b += (to[2]! - b) * t }
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height
    const band = (Object.keys(ASHTRAY_BANDS) as AshtrayBand[]).find(name => v <= ASHTRAY_BANDS[name][1]) ?? 'well'
    const [from, to] = ASHTRAY_BANDS[band]
    const t = (v - from) / (to - from)
    const at = outlineAt(band, t)
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width
      const angle = u * Math.PI * 2
      const m = mottle(u, v) - 0.5
      if (band === 'well') {
        r = W[0]; g = W[1]; b = W[2]
        // Its middle lit, under its lip and at the floor's turn in shade.
        toward(Wl, 0.45 * clamp01(1 - at.r / 3.4))
        toward(Wd, 0.55 * clamp01(1 - t / 0.16))
        toward(Wd, 0.5 * Math.exp(-(((at.r - 4.85) / 0.5) ** 2)))
        toward(Wd, 0.06 + m * 0.08)
        if (fleck() < 0.0025) toward(Wd, 0.3)
      } else {
        r = G[0]; g = G[1]; b = G[2]
        toward(Gp, 0.05 + m * 0.08)
        // Darker underneath, and pooled at the foot of the wall.
        if (band === 'foot' && at.r < 6.6 && at.z > 0.1) toward(Gp, 0.3)
        else if (band === 'foot' || band === 'body') toward(Gp, 0.35 * clamp01(1 - at.z / 0.6))
        if (band === 'rim') {
          // At the inner lip, where the glaze ran down into the bowl.
          toward(Gp, 0.45 * smooth(0.66, 1, t))
          // At the bottom of each rest, deepest on its line.
          const cut = restCut(at.r, angle, rests)
          if (cut < ASHTRAY.height) toward(Gp, 0.85 * ((ASHTRAY.height - cut) / REST.depth) ** 1.6)
        }
      }
      const i = (y * width + x) * 4
      out[i] = Math.round(r); out[i + 1] = Math.round(g); out[i + 2] = Math.round(b); out[i + 3] = 255
    }
  }
  PAINTED.set(key, out)
  return out
}

/** How a piece's crust is cracked: how many plates round it and along it
 *  (about half a centimetre each), and how wide a crack is, of a plate. */
export const ASH_CRUST = Object.freeze({ around: 12, along: 8, crack: 0.07 })

/**
 * A cracked crust, wrapping round (`u`) and not along (`v`): for a point,
 * how near it lies to a crack between two plates (0 on the crack, 1 well
 * inside a plate), and which plate it is on (a level from 0 to 1, the
 * plate's own shade). Each plate is the cell of a point jittered in its
 * square, as dried ash cracks into flakes.
 */
function crustOf(cellsU: number, cellsV: number, seed: number): (u: number, v: number) => { readonly edge: number; readonly plate: number } {
  const rand = seeded(seed)
  const jitter = Array.from({ length: cellsU * (cellsV + 2) }, () => [rand(), rand(), rand()] as const)
  const at = (i: number, j: number): readonly [number, number, number] => jitter[(((i % cellsU) + cellsU) % cellsU) + (Math.min(cellsV + 1, Math.max(0, j + 1))) * cellsU]!
  return (u, v) => {
    const x = u * cellsU, y = v * cellsV
    const i = Math.floor(x), j = Math.floor(y)
    let first = Infinity, second = Infinity, plate = 0
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const p = at(i + di, j + dj)
      const dx = i + di + p[0] - x, dy = j + dj + p[1] - y
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < first) { second = first; first = d; plate = p[2] } else if (d < second) second = d
    }
    return { edge: second - first, plate }
  }
}

/**
 * The ash's pictures, as numbers (RGBA).
 *
 * A PIECE (`width` round it, `height` along it by `PIECE_BANDS`): its broken
 * face a darker grey toward its middle out to the mid grey, mottled, no rings;
 * its side a crust of flakes (`ASH_CRUST`), each its own shade between the
 * mid grey and pale, split by fine dark cracks, as dried ash is, a little
 * darker by its broken end, never ringed; its cone darkening to the
 * charcoal of the coal it held.
 *
 * The BED (flat over it as seen from above, `bedPoint`): a fine dusting of
 * loose ash, soft drifts of pale over the mid grey in a fine grain, no
 * specks of salt or pepper but a rare crumb of char, darker where it thins
 * toward its edge and there thinning to nothing (its alpha), so it has no
 * edge of its own, and darker in a soft disc under each piece (`lying`), so
 * each sits down in it. Its grain is read off the desk, so it has no pole.
 * Every colour is a mix of the look's ash tints.
 */
export function paintAsh(kind: 'piece' | 'bed', width: number, height: number, seed = 3, lying?: { readonly pieces: readonly AshPiece[]; readonly bed: number }): Uint8Array {
  const key = kind === 'piece' ? `piece|${width}x${height}|${seed}` : ''
  const known = key ? PAINTED.get(key) : undefined
  if (known) return known
  const { pale, mid, char } = BURN_TINT.ash
  const Pa = rgbOf(pale), M = rgbOf(mid), C = rgbOf(char)
  const out = new Uint8Array(width * height * 4)
  const piece = kind === 'piece'
  const mottle = latticeNoise(5, 6, seed)
  const crust = crustOf(ASH_CRUST.around, ASH_CRUST.along, seed + 4)
  const drift = planeNoise(seed + 7)
  const speck = seeded(seed + 2)
  // One colour at a time, in three numbers: no arrays made per pixel.
  let r = 0, g = 0, b = 0
  const toward = (to: readonly number[], t: number): void => { r += (to[0]! - r) * t; g += (to[1]! - g) * t; b += (to[2]! - b) * t }
  const [, brokenTo] = PIECE_BANDS.broken
  const [sideFrom, sideTo] = PIECE_BANDS.side
  const under = !piece && lying && lying.bed > 0 ? lying : null
  const bed = under ? under.bed : ASH.bed
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width
      r = M[0]; g = M[1]; b = M[2]
      let alpha = 255
      const s = speck()
      if (piece) {
        const m = mottle(u, v)
        if (v <= brokenTo) {
          // The broken face: a darker grey toward its middle (never so dark
          // it reads as a hole), out to the mid grey, mottled, never ringed.
          toward(C, clamp01(0.2 + 0.32 * (1 - v / brokenTo) ** 0.8 + (m - 0.5) * 0.2))
        } else if (v <= sideTo) {
          const along = (v - sideFrom) / (sideTo - sideFrom)
          // A crust of flakes, each its own shade, softly patched.
          const { edge, plate } = crust(u, along)
          toward(Pa, clamp01(0.06 + plate * 0.42 + (m - 0.5) * 0.35))
          // The cracks between them, fine and dark, open in some places and
          // closed in others.
          if (edge < ASH_CRUST.crack) toward(C, (0.2 + 0.3 * m) * (1 - edge / ASH_CRUST.crack))
          // A little darker by the broken end.
          toward(C, 0.22 * clamp01(1 - along / 0.1))
        } else {
          // The cone it held into the coal: darkening to charcoal at its point.
          const t = (v - sideTo) / (1 - sideTo)
          toward(C, clamp01(0.12 + 0.85 * t ** 1.2 + (m - 0.5) * 0.2))
        }
      } else {
        const at = bedPoint(u, v, bed)
        // A fine dusting: soft drifts of pale over the mid grey, in a fine grain.
        const d = drift(at.x * 1.2, at.y * 1.2), f = drift(at.x * 6 + 11, at.y * 6 + 5)
        toward(Pa, clamp01(0.22 + (d - 0.5) * 0.7 + (f - 0.5) * 0.35))
        // Thinner, and so darker, toward its edge.
        toward(M, clamp01((Math.hypot(at.x, at.y) / bed - 0.5) * 1.4))
        if (under) {
          let most = 0
          for (const one of under.pieces) most = Math.max(most, 1 - smooth(one.radius * 0.35, one.radius * 1.35, nearPiece(at.x, at.y, one)))
          toward(C, 0.5 * most)
        }
        // A rare crumb of char.
        if (s < 0.006) toward(C, 0.35)
        // Thinning to nothing at its edge, as a dusting does.
        const reach = Math.hypot(at.x, at.y) / (bed * bedReach(Math.atan2(at.y, at.x)))
        alpha = Math.round(255 * (1 - smooth(0.62, 0.98, reach)))
      }
      const i = (y * width + x) * 4
      out[i] = Math.round(r); out[i + 1] = Math.round(g); out[i + 2] = Math.round(b); out[i + 3] = alpha
    }
  }
  if (key) PAINTED.set(key, out)
  return out
}

/** A picture held as numbers, as a texture: wrapping round, clamped along. */
function bytesTexture(pixi: typeof import('pixi.js'), bytes: Uint8Array, width: number, height: number): Texture {
  return new pixi.Texture({
    source: new pixi.BufferImageSource({
      resource: bytes, width, height, format: 'rgba8unorm',
      autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'clamp-to-edge',
    }),
  })
}

/** Its memory, with a third more for its smaller copies. */
const textureBytesOf = (width: number, height: number): number => Math.round(width * height * 4 * (4 / 3))

/** How much of the key light it stops: ceramic all; heavy glass little,
 *  as glass lets the light through, just enough that it sits on the desk.
 *  (Any more, seen through its own clear bowl, lays a grey veil over the
 *  desk inside it, and clear glass reads as frosted.) */
export const ashtrayShade = (made: AshtrayMade): number => (made === 'glass' ? 0.2 : 1)

/** How strong its shadow in the hand is, of its shadow on the desk: light,
 *  warm and diffuse, as the pen's is. */
export const LIFTED_SHADE = 0.4

// ── making it ─────────────────────────────────────────────────────────

/** Where it stands, as far as what it is drawn with goes. */
interface Placement {
  readonly look: Look
  readonly tier: Tier
  /** One press deeper: its row of choices is laid out in front of it. */
  readonly depth: boolean
}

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

/** A fade laid hidden, to be shown by `fadeTo`. */
function hidden(fade: Fade): Fade {
  fadeTo(fade, 0)
  return fade
}

function fadeTo(fade: Fade, weight: number): void {
  if (Math.abs(fade.weight - weight) < 1e-4) return
  fade.weight = weight
  fade.made.node.visible = weight > 1e-3
  for (const one of fade.alphas) one.material.alpha = one.alpha * weight
}

/** Where a shadow lies: a breath above the desk. */
const ON_FLOOR = 0.01
/** What the shadows on the desk under the cigars laid in its rests are
 *  gathered in (beside its own two). */
export const ASHTRAY_REST_SHADOWS = 'journal:ashtray:rest-shadows'
/** What holds the shadow under a cigar laid in one rest, turned along it,
 *  in that group. */
export const ASHTRAY_REST_SHADOW = 'journal:ashtray:rest-shadow'
/** How far below its node's middle the desk it stands on is: the ashtray is
 *  centred on its node. */
export const ASHTRAY_DROP = ASHTRAY.height / 2

/** One making of the ash in the bowl, for one amount. */
interface Ash {
  readonly group: P.Container3D
  readonly owned: Owned
  readonly amount: number
  /** Its pictures' memory, in bytes. */
  readonly textureBytes: number
}

function makeAsh(context: DecorContext, amount: number, placement: Placement, parent: P.Container3D): Ash {
  const { p3d } = context
  const owned = new Owned()
  const group = new p3d.Container3D()
  group.label = 'journal:ashtray:ash'
  // It grows from and shrinks into the middle of the floor.
  group.position.set(0, 0, ASHTRAY.floor)
  parent.addChild(group)
  if (amount <= 0) return { group, owned, amount, textureBytes: 0 }
  try {
    const tones = ashtrayTones(placement.look, 'cream')
    const around = ASHTRAY_SEGMENTS[placement.tier].ash
    const size = ASH_MAP[placement.tier]
    const pieces = ashLaid(amount)
    const pieceMap = owned.texture(bytesTexture(context.pixi, paintAsh('piece', size.around, size.along), size.around, size.along))
    const bedMap = owned.texture(bytesTexture(context.pixi, paintAsh('bed', size.bed, size.bedOut, 3, { pieces, bed: ashBed(amount) }), size.bed, size.bedOut))
    const textureBytes = textureBytesOf(size.around, size.along) + textureBytesOf(size.bed, size.bedOut)
    const pale = owned.thing(ashOf(p3d, pieceMap, tones.ashLight))
    const deep = owned.thing(ashOf(p3d, pieceMap, tones.ashDim))
    const bedArrays = ashBedArrays(amount, around * 2)
    if (bedArrays) {
      const bed = new p3d.Mesh3D({
        geometry: owned.thing(new p3d.Geometry3D(bedArrays)), material: owned.thing(ashOf(p3d, bedMap, tones.ashLight, true)), parent: group,
        castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
      })
      bed.label = `${ASHTRAY_PART_LABEL}well`
      bed.position.set(0, 0, -ASHTRAY.floor)
    }
    for (const piece of pieces) {
      const holder = new p3d.Container3D()
      holder.position.set(piece.x, piece.y, piece.z - ASHTRAY.floor)
      holder.rotation.z = piece.turn
      group.addChild(holder)
      const made = new p3d.Mesh3D({
        geometry: owned.thing(new p3d.Geometry3D(ashPieceArrays(piece, around))), material: piece.pale ? pale : deep, parent: holder,
        castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
      })
      made.label = `${ASHTRAY_PART_LABEL}well`
      made.rotation.y = piece.tip
      // Ash slumps flat as it lands, and spreads a little as it does.
      made.scale.set(1, 1.06, ASH.squash)
    }
    return { group, owned, amount, textureBytes }
  } catch (error) {
    owned.release(group)
    throw error
  }
}

/** One thing in the row one press deeper: what it makes the ashtray, and
 *  how high it stands now. */
interface Choice {
  readonly field: AshtrayField
  readonly option: string
  readonly lift: P.Container3D
  raise: Tween
}

/** One making of everything the ashtray draws, at one make, set of rests,
 *  look, tier and depth. */
interface Built {
  readonly desk: P.Container3D
  readonly held: P.Container3D
  /** Where the ash is laid: drawn after the bowl, before the walls. */
  readonly slot: P.Container3D
  readonly owned: Owned
  readonly parts: Map<P.Container3D, AshtrayPart>
  readonly pressable: { readonly body: P.Mesh3D; readonly rim: P.Mesh3D; readonly well: P.Mesh3D }
  readonly shadows: { readonly rest: Fade; readonly up: Fade }
  /** The shadow on the desk under a cigar laid in each rest, in the order
   *  its rests are said. */
  readonly cigars: readonly Fade[]
  /** The row one press deeper, by the node each is drawn from. */
  readonly choices: Map<P.Container3D, Choice>
  readonly textureBytes: number
  ash: Ash
}

function build(context: DecorContext, props: AshtrayProps, placement: Placement): Built {
  const { p3d } = context
  const { look, tier } = placement
  const support = materialSupport(context)
  const owned = new Owned()
  const parts = new Map<P.Container3D, AshtrayPart>()
  const choices = new Map<P.Container3D, Choice>()
  const desk = new p3d.Container3D()
  desk.label = 'journal:ashtray'
  desk.position.set(0, placement.depth ? DEPTH_SHIFT : 0, -ASHTRAY_DROP)
  let ash: Ash | null = null
  let textureBytes = 0

  try {
    const meshOf = (arrays: ShapeArrays, material: P.BaseMaterial3D, parent: P.Container3D, label: string): P.Mesh3D => {
      const made = new p3d.Mesh3D({
        geometry: owned.thing(new p3d.Geometry3D(arrays)), material, parent,
        castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
      })
      made.label = label
      return made
    }
    const mesh = (arrays: ShapeArrays, material: P.BaseMaterial3D, parent: P.Container3D, part: AshtrayPart): P.Mesh3D => {
      const made = meshOf(arrays, material, parent, `${ASHTRAY_PART_LABEL}${part}`)
      parts.set(made, part)
      return made
    }
    const rests = REST_ANGLES[props.rests]

    // What it is made of: one painted glaze over the whole of it, or glass.
    const glass = props.made === 'glass'
    let outside: P.BaseMaterial3D
    let inside: P.BaseMaterial3D
    let under: P.BaseMaterial3D
    if (glass) {
      outside = inside = owned.thing(glassOf(p3d, HEAVY_GLASS, HEAVY_GLASS_TINT, support, tier, 'journal:ashtray:glass'))
      under = owned.thing(glassOf(p3d, GLASS_FOOT, HEAVY_GLASS_TINT, support, tier, 'journal:ashtray:glass:foot'))
    } else {
      const size = GLAZE_MAP[tier]
      const map = owned.texture(bytesTexture(context.pixi, paintGlaze(props.made as 'red' | 'cream', rests, size.around, size.along), size.around, size.along))
      textureBytes += textureBytesOf(size.around, size.along)
      outside = inside = under = owned.thing(glazeOf(p3d, support, tier, { map }))
    }

    // Its shadows: standing on its foot, and in the hand (lighter and wider).
    const shade = (strength: number, spread: number, across: number, parent: P.Container3D): ContactShadow => {
      const made = owned.thing(makeContactShadow(context, { look, fall: height => shadowFall(KEY_FROM, height) }, {
        width: across * spread, depth: across * spread, lift: ASHTRAY.height / 2,
        level: 'contact', round: true, shade: strength, tier,
      }))
      textureBytes += made.textureBytes
      made.node.position.set(0, 0, ON_FLOOR)
      parent.addChild(made.node)
      return made
    }
    const strength = ashtrayShade(props.made)
    const shadows = {
      rest: fadeOf(shade(strength, 0.97, ASHTRAY.radius * 2, desk)),
      // Measured against the same layers as the one it stands on, so it is
      // that much lighter, only spread wider and softer.
      up: fadeOf(shade(strength * LIFTED_SHADE, 1.4, ASHTRAY.radius * 2, desk)),
    }

    // The ashtray itself, hung from the middle of its foot.
    const held = new p3d.Container3D()
    held.label = 'journal:ashtray:held'
    desk.addChild(held)

    // The shadow on the desk under a cigar laid in each rest, shown while one
    // lies there (`seated`): a strip along the rest under the part out past
    // the rim (RESTED_UNDER). A cigar is not glass: each is a full shadow,
    // whatever the ashtray is. Each is turned along its rest, and still
    // falls away from the key.
    const rested = new p3d.Container3D()
    rested.label = ASHTRAY_REST_SHADOWS
    desk.addChild(rested)
    const cigars = ashtrayRests(props.rests).map(rest => {
      const out = rest.toward + Math.PI
      const span = RESTED_UNDER.desk
      const back = (height: number) => {
        const fall = shadowFall(KEY_FROM, height)
        return { x: fall.x * Math.cos(out) + fall.y * Math.sin(out), y: fall.y * Math.cos(out) - fall.x * Math.sin(out) }
      }
      const made = owned.thing(makeContactShadow(context, { look, fall: back }, {
        width: span.to - span.from, depth: RESTED_UNDER.across, lift: RESTED_UNDER.axis, level: 'contact', round: true, tier,
      }))
      textureBytes += made.textureBytes
      const along = new p3d.Container3D()
      along.label = ASHTRAY_REST_SHADOW
      const middle = (span.from + span.to) / 2
      along.position.set(middle * Math.cos(out), middle * Math.sin(out), ON_FLOOR)
      along.rotation.z = out
      along.addChild(made.node)
      rested.addChild(along)
      return hidden(fadeOf(made))
    })
    const turned = turnAshtray(rests, tier)
    // The bowl is drawn first, so a glass wall is laid over the ash in it.
    const well = mesh(turned.well, inside, held, 'well')
    const slot = new p3d.Container3D()
    slot.label = 'journal:ashtray:bowl'
    held.addChild(slot)
    ash = makeAsh(context, props.ash, placement, slot)
    const body = mesh(turned.body, outside, held, 'body')
    mesh(turned.foot, under, held, 'body')
    const rim = mesh(turned.rim, outside, held, 'rim')
    if (glass) {
      // The one hard line of the key along its top.
      meshOf(glassStreak(), owned.thing(new p3d.FlatMaterial({
        label: 'journal:ashtray:glass:streak', baseColor: toNumber(look.lightKey), alphaMode: 'blend', alpha: 0.75, fog: false,
      })), held, `${ASHTRAY_PART_LABEL}rim`)
    } else {
      // The mark of the house: a fine gilt line round the rim's outer edge.
      meshOf(giltLine(rests, tier), owned.thing(giltOf(p3d, support, tier)), held, `${ASHTRAY_PART_LABEL}rim`)
    }

    // One press deeper: what it can be, laid out in front of it, the one it
    // is now raised.
    if (placement.depth) {
      const row = new p3d.Container3D()
      row.label = 'journal:ashtray:choices'
      desk.addChild(row)
      const tokens: Record<AshtrayMade, () => P.BaseMaterial3D> = {
        red: () => owned.thing(glazeOf(p3d, support, tier, { colour: LOOK.nameRed })),
        cream: () => owned.thing(glazeOf(p3d, support, tier, { colour: MATERIAL_TINT.ceramic.glaze })),
        glass: () => owned.thing(glassOf(p3d, GLASS_TOKEN, MATERIAL_TINT.glass.tint, support, tier, 'journal:ashtray:glass:token')),
      }
      for (const sample of ashtraySamples()) {
        const holder = new p3d.Container3D()
        holder.label = `${ASHTRAY_CHOICE_LABEL}${sample.field}:${sample.option}`
        holder.position.set(sample.x, sample.y, 0)
        row.addChild(holder)
        const lift = new p3d.Container3D()
        holder.addChild(lift)
        const chosen = (props as Record<string, unknown>)[sample.field] === sample.option
        choices.set(holder, { field: sample.field, option: sample.option, lift, raise: held_(chosen ? ASHTRAY_HOLD.chosen : 0, EASE.arrive) })
        if (sample.field === 'made') {
          const across = SAMPLE.token * 2
          shade(ashtrayShade(sample.option as AshtrayMade), 1, across, holder)
          meshOf(tokenArrays(SAMPLE_SEGMENTS.around), tokens[sample.option as AshtrayMade](), lift, holder.label)
        } else {
          const across = ASHTRAY.radius * 2 * SAMPLE.scale
          shade(strength, 0.97, across, holder)
          const little = new p3d.Container3D()
          little.scale.set(SAMPLE.scale, SAMPLE.scale, SAMPLE.scale)
          lift.addChild(little)
          const small = turnAshtray(REST_ANGLES[sample.option as AshtrayRests], tier, SAMPLE_SEGMENTS)
          meshOf(small.well, inside, little, holder.label)
          meshOf(small.body, outside, little, holder.label)
          meshOf(small.foot, under, little, holder.label)
          meshOf(small.rim, outside, little, holder.label)
        }
      }
    }
    return { desk, held, slot, owned, parts, shadows, cigars, choices, ash, textureBytes, pressable: { body, rim, well } }
  } catch (error) {
    if (ash) ash.owned.release(ash.group)
    owned.release(desk)
    throw error
  }
}

function teardown(built: Built): void {
  try {
    built.ash.owned.release(built.ash.group)
  } finally {
    built.owned.release(built.desk)
  }
}

// ── its motion ────────────────────────────────────────────────────────

/** One value on its way from one place to another, from `start` for `span` seconds. */
interface Tween { from: number; to: number; start: number; span: number; readonly ease: Ease }

const held_ = (value: number, ease: Ease): Tween => ({ from: value, to: value, start: 0, span: 0, ease })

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

/** How far a rock or a tip-out has it tipped, `t` seconds into one that
 *  lasts `span`: up once and back, settling. */
export function rockAt(t: number, span: number, most: number): number {
  if (span <= 0 || t < 0 || t >= span) return 0
  const u = t / span
  return most * Math.sin(Math.PI * u) * (1 - u * 0.5)
}

function placementOf(scene: DecorScene | undefined): Placement {
  return { look: scene?.look ?? LOOK, tier: scene?.tier ?? 'high', depth: (scene?.level ?? 0) > 0 }
}

const FIELDS: readonly AshtrayField[] = ['made', 'rests']

/** Make one ashtray. Exported for the frames and harnesses that ask more of
 *  it than a decoration is asked (`AshtrayInstance.rests`, `fallen`, `parts`). */
export function makeAshtray(context: DecorContext, given?: AshtrayProps): AshtrayInstance {
  const scene = context.scene
  let props: AshtrayProps = decorProps(ASHTRAY_SCHEMA, given).props
  /** The ash the entry's burn time has laid in the bowl, as last read. */
  const smokedNow = (): number => {
    try { return ashOfMinutes(minutesHeld(scene?.draft?.read?.(ASHTRAY_MINUTES_WORD))) } catch { return 0 }
  }
  let smoked = smokedNow()
  if (smoked > props.ash) props = { ...props, ash: smoked }
  let placement = placementOf(scene)
  const node = new context.p3d.Container3D()
  node.label = 'journal:ashtray:node'
  let built = build(context, props, placement)
  node.addChild(built.desk)

  let now = 0
  let posture: AshtrayPosture = 'rest'
  /** The rests a cigar lies in now, by seat (`seated`). */
  const filled = new Set<string>()
  let gone = false
  /** How high it is held, in centimetres; how much of the ash shows (0 to 1). */
  const motion = { raise: held_(0, EASE.arrive), shown: held_(1, EASE.arrive) }
  /** A rock or a tip-out under way: when it started, how long, how far. */
  let tip = { start: -1, span: 0, most: 0 }
  /** Ash tipped out, still shrinking away while the new making is empty. */
  let leaving: Ash | null = null

  const pace = () => motionFor(!!scene?.calm)
  const settle = (): number => (pace().moves ? MOTION.settle / 1000 : 0)

  const show = (): void => {
    const raise = valueOf(motion.raise, now)
    const share = raise / ASHTRAY_HOLD.carried
    const tipped = rockAt(now - tip.start, tip.span, tip.most)
    built.held.position.set(0, 0, raise)
    // In the hand it tips toward the viewer; a rock and a tip-out tip it
    // toward the key's far side, its near edge lifting off the desk.
    built.held.rotation.x = -ASHTRAY_HOLD.tilt * share
    built.held.rotation.y = tipped
    const shown = valueOf(motion.shown, now)
    const ash = leaving ?? built.ash
    ash.group.visible = shown > 0.01 && ash.amount > 0
    ash.group.scale.set(shown, shown, Math.max(0.01, shown))
    if (leaving && shown <= 0.01) {
      leaving.owned.release(leaving.group)
      leaving = null
    }
    // In the hand its shadow lets go and falls away from the key.
    const away = shadowFall(KEY_FROM, raise)
    built.shadows.up.made.node.position.set(away.x, away.y, ON_FLOOR)
    fadeTo(built.shadows.rest, 1 - Math.min(1, share * 1.6))
    fadeTo(built.shadows.up, Math.min(1, share * 1.6))
    // Under a cigar laid in a rest: it lets go as the ashtray's own does.
    built.cigars.forEach((one, index) => {
      fadeTo(one, filled.has(restSeatName(index)) ? 1 - Math.min(1, share * 1.6) : 0)
    })
    // The row one press deeper: the chosen one raised, tipped toward the viewer.
    for (const choice of built.choices.values()) {
      const up = valueOf(choice.raise, now)
      choice.lift.position.set(0, 0, up)
      choice.lift.rotation.x = -ASHTRAY_HOLD.chosenTilt * (up / ASHTRAY_HOLD.chosen)
    }
  }

  const rebuild = (): void => {
    if (leaving) { leaving.owned.release(leaving.group); leaving = null }
    const was = built
    const next = build(context, props, placement)
    // The row's motion carries over, so a choice rises from where it stood.
    for (const choice of next.choices.values()) {
      const before = [...was.choices.values()].find(one => one.field === choice.field && one.option === choice.option)
      if (!before) continue
      const to = choice.raise.to
      choice.raise = held_(valueOf(before.raise, now), EASE.arrive)
      aim(choice.raise, to, now, settle())
    }
    built = next
    node.addChild(next.desk)
    teardown(was)
    aim(motion.shown, 1, now, 0)
    show()
  }

  const rock = (most: number): void => {
    const span = pace().moves ? ROCK_MS / 1000 : 0
    tip = { start: now, span, most }
  }

  /** Lay a new amount of ash in the bowl, growing from what was there. */
  const reash = (amount: number): void => {
    const was = built.ash.amount
    if (leaving) { leaving.owned.release(leaving.group); leaving = null }
    if (amount <= 0) {
      // Tipped out: what was there shrinks away; the new making holds none.
      leaving = built.ash
      built.ash = makeAsh(context, 0, placement, built.slot)
      motion.shown = held_(1, EASE.arrive)
      aim(motion.shown, 0, now, settle())
      if (motion.shown.span <= 0) { leaving.owned.release(leaving.group); leaving = null; motion.shown = held_(1, EASE.arrive) }
      return
    }
    const old = built.ash
    built.ash = makeAsh(context, amount, placement, built.slot)
    old.owned.release(old.group)
    motion.shown = held_(was > 0 ? Math.min(1, was / amount) : 0, EASE.arrive)
    aim(motion.shown, 1, now, settle())
  }

  /** Show this much ash, from what is shown now. Nothing is kept. */
  const ashTo = (amount: number): void => {
    const next = Math.max(0, Math.min(1, amount))
    if (Math.abs(next - props.ash) < 1e-9) return
    props = { ...props, ash: next }
    reash(next)
    show()
  }

  const emptyIt = (): boolean => {
    if (gone || props.ash <= 0) return false
    props = { ...props, ash: 0 }
    reash(0)
    rock(ASHTRAY_HOLD.tipOut)
    show()
    return true
  }

  /** The part of it a press landed on. */
  const partOf = (part: P.Container3D | null | undefined): AshtrayPart | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const which = built.parts.get(at)
      if (which) return which
      if (at.label?.startsWith(ASHTRAY_PART_LABEL)) return at.label.slice(ASHTRAY_PART_LABEL.length) as AshtrayPart
    }
    return null
  }

  /** The thing in the row a press landed on, one press deeper. */
  const choiceOf = (part: P.Container3D | null | undefined): Choice | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const which = built.choices.get(at)
      if (which) return which
    }
    return null
  }

  /** Make it this, kept on its tile: the chosen thing rises as the one
   *  before settles, and the ashtray rocks once as it changes. */
  const choose = (field: AshtrayField, option: string): void => {
    if (gone || props[field] === option) { rock(ASHTRAY_HOLD.rock); show(); return }
    const kept = { [field]: option } as Partial<AshtrayProps>
    instance.set(kept)
    scene?.keep(kept)
    rock(ASHTRAY_HOLD.rock)
    show()
  }

  /** The next value of the prop a part shows. */
  const change = (field: AshtrayField): void => {
    const options: readonly string[] = ASHTRAY_SCHEMA[field].options
    choose(field, options[(options.indexOf(props[field]) + 1) % options.length]!)
  }

  const poseTo = (next: AshtrayPosture): void => {
    posture = next
    aim(motion.raise, next === 'carried' ? ASHTRAY_HOLD.carried : next === 'hovered' ? ASHTRAY_HOLD.hover : 0, now, settle())
    show()
  }

  const stop = scene?.watch(() => {
    if (gone) return
    const next = placementOf(scene)
    if (next.look === placement.look && next.tier === placement.tier && next.depth === placement.depth) return
    placement = next
    rebuild()
  })

  // The entry's burn time: more minutes, more ash falls in; fewer (another
  // entry), less lies there.
  let stopDraft: (() => void) | undefined
  try {
    stopDraft = scene?.draft?.watch?.(word => {
      if (gone || word !== ASHTRAY_MINUTES_WORD) return
      const next = smokedNow()
      const by = next - smoked
      smoked = next
      if (Math.abs(by) > 1e-9) ashTo(props.ash + by)
    })
  } catch { stopDraft = undefined }

  const instance: AshtrayInstance = {
    node,
    get extent() { return placement.depth ? DEPTH_EXTENT : ASHTRAY_EXTENT },
    rest: ASHTRAY_REST,
    portable: true,
    get posture() { return posture },
    get showing(): AshtrayProps { return { ...props } },
    get textureBytes() { return built.textureBytes + built.ash.textureBytes },

    get acts(): readonly DecorAct[] {
      if (gone) return []
      const acts: DecorAct[] = [
        { key: ASHTRAY_KEYS.empty, label: ashtrayEnglish(ASHTRAY_KEYS.empty), ready: () => !gone && props.ash > 0, run: () => { emptyIt() } },
      ]
      // One press deeper, each change is an act of its own.
      if ((scene?.level ?? 0) > 0) {
        for (const field of FIELDS) {
          const key = ashtrayChangeKey(field)
          acts.push({ key, label: ashtrayEnglish(key), ready: () => !gone && (scene?.level ?? 0) > 0, run: () => { change(field) } })
        }
      }
      return acts
    },

    get rests(): readonly AshtrayRest[] {
      const shift = placement.depth ? DEPTH_SHIFT : 0
      return ashtrayRests(props.rests).map(rest => ({ ...rest, at: { x: rest.at.x, y: rest.at.y + shift, z: rest.at.z - ASHTRAY_DROP } }))
    },

    get seats(): readonly DecorSeat[] {
      if (gone) return []
      const shift = placement.depth ? DEPTH_SHIFT : 0
      const { position: lift, rotation: turn } = built.held
      const cx = Math.cos(turn.x), sx = Math.sin(turn.x), cy = Math.cos(turn.y), sy = Math.sin(turn.y)
      // As its held part is turned: about y, then about x (the 3D library
      // turns about z, then y, then x, and it is never turned about z).
      const turned = (v: Point3): Point3 => {
        const x = v.x * cy + v.z * sy, z = v.z * cy - v.x * sy
        return { x, y: v.y * cx - z * sx, z: v.y * sx + z * cx }
      }
      const placed = (p: Point3): Point3 => {
        const t = turned(p)
        return { x: t.x + lift.x, y: t.y + lift.y + shift, z: t.z + lift.z - ASHTRAY_DROP }
      }
      return ashtrayRests(props.rests).map((rest, index): DecorSeat => {
        const seat = restSeat(rest, index)
        return { ...seat, at: placed(seat.at), right: turned(seat.right!), up: turned(seat.up!) }
      })
    },

    get parts(): readonly AshtrayPressable[] {
      if (gone || (scene?.level ?? 0) <= 0) return []
      const on = { made: built.pressable.body, rests: built.pressable.rim } as const
      return FIELDS.map(field => ({ part: on[field], field, key: ashtrayChangeKey(field) }))
    },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      show()
    },

    tap(part: P.Container3D): DecorAsk | void {
      if (gone) return
      const chosen = choiceOf(part)
      if (chosen) { choose(chosen.field, chosen.option); return }
      const which = partOf(part)
      if ((scene?.level ?? 0) > 0 && which && which !== 'well') {
        change(which === 'body' ? 'made' : 'rests')
        return
      }
      if (!emptyIt()) {
        rock(ASHTRAY_HOLD.rock)
        show()
      }
    },

    hovered(on: boolean): void {
      if (gone || posture === 'carried') return
      poseTo(on ? 'hovered' : 'rest')
    },

    carried(on: boolean): void {
      if (gone) return
      poseTo(on ? 'carried' : 'rest')
    },

    seated(seat: string, guest: string | null): void {
      if (gone) return
      if (guest) filled.add(seat)
      else filled.delete(seat)
      show()
    },

    fallen(amount: number): number {
      if (gone) return 0
      if (!(Number.isFinite(amount) && amount > 0)) return props.ash
      ashTo(props.ash + amount)
      return props.ash
    },

    empty: () => emptyIt(),

    set(next: Partial<AshtrayProps>): void {
      if (gone) return
      const was = props
      // Only the fields given change; a value its field refuses changes nothing.
      const read = decorProps(ASHTRAY_SCHEMA, next)
      const refused = new Set(read.refused.map(refusal => refusal.field))
      const given: object = next && typeof next === 'object' ? next : {}
      const pick = <K extends keyof AshtrayProps>(field: K): AshtrayProps[K] =>
        Object.hasOwn(given, field) && !refused.has(field) && !refused.has('') ? read.props[field] : was[field]
      props = { made: pick('made'), rests: pick('rests'), ash: pick('ash') }
      // Made again, the row's chosen thing rises and the one before settles.
      if (props.made !== was.made || props.rests !== was.rests) rebuild()
      else if (props.ash !== was.ash) reash(props.ash)
      show()
    },

    dispose(): void {
      if (gone) return
      gone = true
      stop?.()
      stopDraft?.()
      try {
        if (leaving) leaving.owned.release(leaving.group)
        teardown(built)
      } finally {
        try { node.destroy({ children: true }) } catch { /* already gone */ }
      }
    },
  }
  show()
  return instance
}

// ── the artifact ──────────────────────────────────────────────────────

export const ashtrayDecor: DecorArtifactV2<typeof ASHTRAY_SCHEMA> = {
  name: 'ashtray',
  label: ashtrayEnglish(ASHTRAY_KEYS.label),
  labelKey: ASHTRAY_KEYS.label,
  shortKey: ASHTRAY_KEYS.short,
  hint: ashtrayEnglish(ASHTRAY_KEYS.hint),
  hintKey: ASHTRAY_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M18 52 L82 52 L74 74 L26 74 Z' },
    { path: 'M34 45 L74 30', line: 8 },
  ],
  role: 'prop',
  schema: ASHTRAY_SCHEMA,
  // One press deeper it is shown alone and whole, with what it can be laid
  // out in front of it.
  depth: 'ashtray',
  // Its picture for the wall: at rest, long after it was made.
  still: { at: 1 },
  make: (context, props) => makeAshtray(context, props),
}
