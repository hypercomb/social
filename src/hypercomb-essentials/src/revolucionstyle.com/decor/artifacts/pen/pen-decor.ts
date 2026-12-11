// revolucionstyle.com/decor/artifacts/pen/pen-decor.ts
//
// THE FOUNTAIN PEN — the journal's first tool (role `tool`, plan 9.2), the
// one jwize asked for by name ("A fountain pen is a nice addition"). One
// artifact (kit/decor.ts): it stands on its own, carries its own look, and
// depends on no other artifact.
//
// WHAT IT IS. A pen worthy of a fine desk, a real pen's size and proportion
// (pen-shape.ts): a lacquered barrel turned on the lathe, in the house red
// (the look's `nameRed`), under a thin clear coat where the device can draw
// one; gilt rings at the knob, the section and the lip; a gilt nib, curved
// round its feed, engraved with the Hypercomb hexagon and two scrolls, with
// its breather hole and its slit cut clean through so the dark feed shows; an
// ink window, a band set a little into the barrel where the ink is seen
// through three long slots of glass between gilt bars; and a cap with a gilt
// band, two rings, a clip with a ball at its end, and the hexagon inlaid in
// its crown. The cap rests laid beside the pen or posted on its end. Brass is
// the only metal (look: there is no silver or steel).
//
// WHERE IT RESTS. At its place in the room it lies in a shallow tan leather
// tray made for the pen and its cap laid beside it, the pair in the tray's
// middle; on the shelf it lies bare. Posted, the cap reaches out over the
// tray's rim, as a real pen's does, and the pen lies tipped on that rim. The
// room it takes holds both, so the frame never has to fit it again when the
// cap moves.
//
// WHAT A PRESS DOES. In the room, a press anywhere on it takes it up to
// write: it rises off the desk, turns as a right hand holds a pen over a
// page, tips its end up toward the viewer, and a bead of its ink shows at the
// tip; and it ASKS the scene to `write`. The pen has no page of its own, and
// the scene today opens its writing box only on an artifact that has one
// (scene/writing/writing-desk.ts `write`), so a press shows the pen ready to
// write and no box takes the keys yet: the scene sending a tool's `write` to
// the sheet is the integrator's (the pen's report, CT1). A second press sets
// it back down, and so does `carried(false)`, from any posture.
//
// One press deeper (its depth is its own word: the pen alone and whole), a
// press on its ink window changes its ink, on its nib changes its nib, on its
// cap posts it or lays it beside; it hops and settles, and the new value is
// kept on its own tile (`DecorScene.keep`, kit/settings/). A press on its
// barrel there still writes. Those parts are listed, with the words that say
// what a press on each does (`PenInstance.parts`), for a frame that reaches a
// part without a pointer (the keyboard, a finger too broad for the nib).
//
// IN THE HAND. Carried (`carried(true)`), it is raised, turned a little
// toward the writing hand and its end tipped up, and its shadow lets go of it
// and falls away from the key, lighter and softer. The contract does not yet
// tell an artifact it is carried (the stage scales and raises what it
// carries on its own): `carried` is the notice the pen asks for (CT1).
//
// MOTION SHOWS STATE, AND NOTHING LOOPS. It never sways or drifts on its own
// (look: only the smoke and the ember move unasked). Taken up, set down and
// posted, it travels over the depth time; a change hops over the settle
// time. With reduced motion asked for (`DecorScene.calm`) nothing travels:
// every change is shown at once. Made, it shows at once.
//
// EVERY COLOUR IS THE LOOK'S, as the room has it (`DecorScene.look`): the
// lacquer is the room's `nameRed`, the feed its loud ink deepened, every
// shadow its shadow; the inks are the look's pen inks (MATERIAL_TINT.ink),
// the gilt its brass tints, the glass's glint its glass tint, the tray its
// leather, and the materials the look's presets (look/materials.ts) where one
// fits. Its contact shadows (look/light.ts) fall away from the look's key, as
// every shadow does.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import {
  decorProps,
  type DecorArtifactV2,
  type DecorAsk,
  type DecorContext,
  type DecorInstance,
  type DecorPropsOf,
  type DecorPropsSchema,
} from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import type { DecorScene } from '../../kit/scene.js'
import {
  EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, MOTION, deepen, easeAt, mapData, mix, motionFor, toNumber,
  type Ease, type Hex, type Look, type Tier,
} from '../../look/journal-look.js'
import { MATERIAL_MAP_SIZE, makeMaterial, materialPath, materialSupport, reliefToNormalMap, type MadeMaterial, type MaterialSupport } from '../../look/materials.js'
import { makeContactShadow, shadowFall, type ContactShadow, type ContactShadowOptions } from '../../look/light.js'
import {
  CAP, NIB_TIP, PEN, PEN_CAPS, PEN_INKS, PEN_NIBS, REST_TURN, TRAY, WINDOW,
  beadAt, capBeside, capPose, onDesk, paintNib, penPose, penRoom, penShapes, place, trayFootprint, HOP_HEIGHT,
  type PenInk, type Point3, type ShapeArrays,
} from './pen-shape.js'
import { PEN_KEYS, penChangeKey, penEnglish } from './pen-words.js'

type Pixi3D = typeof import('@pixi/3d')
type PixiLib = typeof import('pixi.js')

// ── what it varies by ─────────────────────────────────────────────────

/**
 * The pen's props, kept on its own tile (kit/settings/):
 *
 *   ink  what it is filled with, one of the look's pen inks; sepia is the
 *        written hand's own loud ink
 *   nib  its grade: fine, medium, broad, or a stub cut square
 *   cap  where the cap rests while the pen does: beside it, or posted
 */
export const PEN_SCHEMA = {
  ink: { kind: 'choice', default: 'sepia', options: PEN_INKS },
  nib: { kind: 'choice', default: 'medium', options: PEN_NIBS },
  cap: { kind: 'choice', default: 'beside', options: PEN_CAPS },
} as const satisfies DecorPropsSchema

export type PenProps = DecorPropsOf<typeof PEN_SCHEMA>

/** Each ink, as the look names its tint (MATERIAL_TINT.ink). */
export const PEN_INK_TINT: Readonly<Record<PenInk, keyof typeof MATERIAL_TINT.ink>> = Object.freeze({
  'sepia': 'sepia',
  'blue-black': 'blueBlack',
  'oxblood': 'oxblood',
  'forest': 'forest',
})

/** How it stands: at rest, in the hand, or held to write. */
export type PenPosture = 'rest' | 'lifted' | 'writing'

/** The part of it a press landed on, as far as a press means anything different. */
export type PenPart = 'barrel' | 'ink' | 'nib' | 'cap'

/** Each mesh is labelled by the part it is (`journal:pen:part:nib`), so a
 *  frame or a harness can find a part to press. */
export const PEN_PART_LABEL = 'journal:pen:part:'

/** A part a press changes something on, one press deeper, and the key of the
 *  words that say what (`journal.pen.change.ink`: "Change the pen's ink"). */
export interface PenPressable {
  readonly part: P.Container3D
  readonly field: Exclude<PenPart, 'barrel'>
  readonly key: string
}

/** The pen, made: a decoration, and what more a frame may ask of it. */
export interface PenInstance extends DecorInstance<PenProps> {
  /** Taken in the hand (true), or let go (false): what a frame carrying it,
   *  or closing the writing box it asked for, tells it (CT1). In the hand it
   *  is raised and its shadow falls away from it; held to write, it stays
   *  writing. Let go, it lies down again from any posture. */
  carried(on: boolean): void
  /** How it stands now. */
  readonly posture: PenPosture
  /** The parts a press changes something on, with the words that say what:
   *  its ink window, its nib and its cap. Only one press deeper, where those
   *  presses mean that; in the room every press writes, and the list is
   *  empty. A frame gives each its own handle (CT1), and reads the list
   *  afresh after a change: a new nib, place, tier or look makes the pen
   *  again, and a part held from before is no longer the pen's. */
  readonly parts: readonly PenPressable[]
  /** It has fields, so it always has this. */
  set(props: Partial<PenProps>): void
}

/** How it likes to be looked at: from straight in front and a little above.
 *  It never sways. */
export const PEN_REST = Object.freeze({ yaw: 0, pitch: 0.22, sway: 0 })

// ── its colours, from the look ────────────────────────────────────────

/** Every colour the pen is painted in, from the look of the room it stands in. */
export function penTones(look: Look, ink: PenInk) {
  const filled = MATERIAL_TINT.ink[PEN_INK_TINT[ink]]
  return {
    lacquer: look.nameRed,
    feed: deepen(look.inkLoud, 0.2, look),
    ink: filled,
    /** The ink seen through the window's glass, as it is, deeper where the
     *  glass meets its frame; the glint along the glass's lit edge; and the
     *  gilt frame round each slot, darker where it is cut. */
    windowInk: filled,
    windowDeep: deepen(filled, 0.3, look),
    windowGlint: MATERIAL_TINT.glass.tint,
    windowFrame: MATERIAL_TINT.brass.base,
    windowCut: MATERIAL_TINT.brass.shade,
    nibFace: mix(MATERIAL_TINT.brass.bright, MATERIAL_TINT.brass.base, 0.3),
    nibLine: deepen(MATERIAL_TINT.brass.shade, 0.2, look),
    nibDeep: deepen(MATERIAL_TINT.brass.shade, 0.55, look),
    nibGlint: MATERIAL_TINT.brass.bright,
  }
}

const channels = (hex: string): [number, number, number] => {
  const n = toNumber(hex)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** A tint that changes nothing: what a textured material is tinted with. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

// ── pictures ──────────────────────────────────────────────────────────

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

/** The ink window's pictures: once round the band (across) by its length (down). */
export const WINDOW_MAP = Object.freeze({ width: 128, height: 48 })

/** The window's slots, in centimetres on the band: the gilt bar between two
 *  slots, the gilt at each end of a slot, how round a slot's corners are, how
 *  far in from its frame the glass is shaded, where along its lit edge the
 *  glint runs (from, to, in from the frame), and the window's light lying
 *  in the glass: where across the slot (from its middle, toward its lit
 *  edge, as a part of its half width) and how strongly at most. */
export const WINDOW_SLOT = Object.freeze({
  bar: 0.3, end: 0.2, corner: 0.17, wall: 0.08, glint: { from: 0.018, to: 0.05 }, sheen: { at: 0.42, width: 0.26, strength: 0.32 },
})

/** How rough the window's glass and its gilt are, as the metal map holds them. */
const WINDOW_FINISH = Object.freeze({ glass: 0.08, gilt: 0.34 })

/** How far into a slot (negative) or out into its frame (positive) a point of
 *  the band is, in centimetres: `across` round the barrel from the middle of
 *  the slot facing up, `down` along the band from its middle. Answers the
 *  distance and which way round from its slot's middle the point lies. */
export function windowSlotAt(across: number, down: number): { readonly distance: number; readonly side: number; readonly along: number; readonly across: number } {
  const round = 2 * Math.PI * WINDOW.radius
  const pitch = round / WINDOW.slots
  const half = { across: (pitch - WINDOW_SLOT.bar) / 2, down: (WINDOW.to - WINDOW.from) / 2 - WINDOW_SLOT.end }
  const off = across - pitch * Math.round(across / pitch)
  const qx = Math.abs(off) - (half.across - WINDOW_SLOT.corner)
  const qy = Math.abs(down) - (half.down - WINDOW_SLOT.corner)
  const distance = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - WINDOW_SLOT.corner
  return { distance, side: Math.sign(off), along: qy, across: off / half.across }
}

/**
 * The ink window's pictures, as numbers: its face (RGBA) and its metal map
 * (glTF's: roughness in green, metalness in blue), `WINDOW_MAP` in size.
 * Three long slots round the band, each a pane of glass with the ink behind
 * it, deeper toward its frame, the window's light lying softly in the glass
 * toward its lit edge, and a thin glint along that edge (the side toward the
 * key, where the band turns up toward it); between and round them, gilt,
 * darker where it is cut to the glass and at the band's ends.
 */
export function paintWindow(tones: Pick<ReturnType<typeof penTones>, 'windowInk' | 'windowDeep' | 'windowGlint' | 'windowFrame' | 'windowCut'>): { readonly albedo: Uint8Array; readonly metal: Uint8Array } {
  const { width, height } = WINDOW_MAP
  const round = 2 * Math.PI * WINDOW.radius, length = WINDOW.to - WINDOW.from
  const albedo = new Uint8Array(width * height * 4)
  const metal = new Uint8Array(width * height * 4)
  const ink = channels(tones.windowInk), deep = channels(tones.windowDeep), glint = channels(tones.windowGlint)
  const frame = channels(tones.windowFrame), cut = channels(tones.windowCut)
  const glass = channels(mapData(0, WINDOW_FINISH.glass, 0)), gilt = channels(mapData(0, WINDOW_FINISH.gilt, 1))
  const blend = (a: readonly number[], b: readonly number[], t: number): number[] => a.map((value, k) => Math.round(value + (b[k]! - value) * t))
  for (let row = 0; row < height; row++) {
    const down = ((row + 0.5) / height - 0.5) * length
    for (let column = 0; column < width; column++) {
      const across = ((column + 0.5) / width - WINDOW.facing) * round
      const slot = windowSlotAt(across, down)
      let tone: readonly number[]
      let finish: readonly number[]
      if (slot.distance < 0) {
        const into = -slot.distance
        tone = blend(ink, deep, Math.max(0, 1 - into / WINDOW_SLOT.wall))
        // The window's light, lying in the glass: soft, along the slot.
        const { at, width, strength } = WINDOW_SLOT.sheen
        const light = Math.max(0, 1 - ((slot.across - at) / width) ** 2) ** 2
        if (light > 0) tone = blend(tone, glint, light * strength * Math.min(1, into / WINDOW_SLOT.wall))
        // The glint, along the lit long edge only.
        if (slot.side > 0 && slot.along < 0 && into > WINDOW_SLOT.glint.from && into < WINDOW_SLOT.glint.to) tone = blend(tone, glint, 0.85)
        finish = glass
      } else {
        // The band's ends step down into the barrel: cut there, as at each slot.
        const end = Math.min(down + length / 2, length / 2 - down)
        tone = slot.distance < 0.03 || end < 0.05 ? cut : frame
        finish = gilt
      }
      const at = (row * width + column) * 4
      albedo[at] = tone[0]!; albedo[at + 1] = tone[1]!; albedo[at + 2] = tone[2]!; albedo[at + 3] = 255
      metal[at] = finish[0]!; metal[at + 1] = finish[1]!; metal[at + 2] = finish[2]!; metal[at + 3] = 255
    }
  }
  return { albedo, metal }
}

// ── materials ─────────────────────────────────────────────────────────

/** The barrel's lacquer: a deep colour with a hard narrow highlight, under a
 *  thin clear coat where the device can draw one (it needs the float colour
 *  buffer), a hard bright highlight otherwise. Kept smooth, the coat thin and
 *  the colour's own reflection of the room weak (`specular`, where the
 *  library makes it), so the house red stays deep and its highlight is one
 *  streak along the barrel, not a milky veil over it. */
export const LACQUER = Object.freeze({
  roughness: 0.2,
  specular: 0.65,
  coat: 0.55,
  coatRoughness: 0.04,
  plain: { shininess: 180, strength: 0.55 },
})

function lacquer(p3d: Pixi3D, base: Hex, support: MaterialSupport, tier: Tier): P.BaseMaterial3D {
  const baseColor = toNumber(base)
  if (tier !== 'low' && support.floatColourBuffer && support.clearcoat) {
    return new p3d.Material3D({
      label: 'journal:pen:lacquer:full', baseColor, metallic: 0, roughness: LACQUER.roughness,
      clearcoat: { factor: LACQUER.coat, roughness: LACQUER.coatRoughness },
      ...(support.specular ? { specular: { factor: LACQUER.specular } } : {}),
    })
  }
  return new p3d.PhongMaterial({
    label: 'journal:pen:lacquer:plain', baseColor, specularColor: NEUTRAL(), shininess: LACQUER.plain.shininess, specularStrength: LACQUER.plain.strength,
  })
}

/** The ink window: glass over the ink and gilt round it, by its metal map,
 *  under the barrel's clear coat; where the device cannot, the same picture
 *  with a hard highlight. */
function windowMaterialOf(p3d: Pixi3D, albedo: Texture, metal: Texture | null, support: MaterialSupport): P.BaseMaterial3D {
  if (metal) {
    return new p3d.Material3D({
      label: 'journal:pen:window:full', baseColor: NEUTRAL(), baseColorTexture: albedo, metallic: 1, roughness: 1, metallicRoughnessTexture: metal,
      ...(support.clearcoat ? { clearcoat: { factor: LACQUER.coat, roughness: LACQUER.coatRoughness } } : {}),
    })
  }
  return new p3d.PhongMaterial({
    label: 'journal:pen:window:plain', baseColor: NEUTRAL(), baseColorTexture: albedo, specularColor: NEUTRAL(), shininess: 140, specularStrength: 0.7,
  })
}

/** Whether the window is drawn by its full road (glass and gilt by a metal map). */
const windowFull = (support: MaterialSupport, tier: Tier): boolean => tier !== 'low' && support.floatColourBuffer

/** The nib's gilt, with its own engraved picture; clear where it is cut,
 *  and seen from both sides. Its road is the brass preset's. */
function nibMaterialOf(p3d: Pixi3D, albedo: Texture, normal: Texture | undefined, full: boolean, glint: Hex): P.BaseMaterial3D {
  const common = {
    baseColor: NEUTRAL(), baseColorTexture: albedo, normalTexture: normal, alphaMode: 'mask' as const, alphaCutoff: 0.5, doubleSided: true,
  }
  return full
    ? new p3d.Material3D({ ...common, label: 'journal:pen:nib:full', metallic: 1, roughness: 0.32 })
    : new p3d.PhongMaterial({ ...common, label: 'journal:pen:nib:plain', specularColor: toNumber(glint), shininess: 70, specularStrength: 1.1 })
}

/** Where the pen stands, as far as what it is made of goes. */
interface Placement {
  readonly look: Look
  readonly tier: Tier
  readonly trayed: boolean
  readonly support: MaterialSupport
}

/** What changes with the ink: the window and the bead at the tip. */
interface Inked {
  readonly window: P.BaseMaterial3D
  readonly ink: MadeMaterial
  destroy(): void
}

function inkedFor(context: DecorContext, ink: PenInk, placement: Placement): Inked {
  const tones = penTones(placement.look, ink)
  const painted = paintWindow(tones)
  const full = windowFull(placement.support, placement.tier)
  const anisotropy = Math.min(8, placement.support.anisotropy)
  const textures: Texture[] = []
  let window: P.BaseMaterial3D | null = null
  const release = (): void => { for (const texture of textures.splice(0)) { try { texture.destroy(true) } catch { /* already gone */ } } }
  try {
    const albedo = bytesTexture(context.pixi, painted.albedo, WINDOW_MAP.width, WINDOW_MAP.height, anisotropy, true)
    textures.push(albedo)
    const metal = full ? bytesTexture(context.pixi, painted.metal, WINDOW_MAP.width, WINDOW_MAP.height, 1, true) : null
    if (metal) textures.push(metal)
    window = windowMaterialOf(context.p3d, albedo, metal, placement.support)
    const made = makeMaterial(context, 'ink', { tint: PEN_INK_TINT[ink], support: placement.support, tier: placement.tier })
    const glass = window
    let gone = false
    return {
      window: glass,
      ink: made,
      destroy(): void {
        if (gone) return
        gone = true
        try { glass.destroy() } catch { /* already gone */ }
        release()
        made.destroy()
      },
    }
  } catch (error) {
    try { window?.destroy() } catch { /* never made */ }
    release()
    throw error
  }
}

// ── shadows ───────────────────────────────────────────────────────────

/** A contact shadow laid along something turned `turn` in the desk's plane:
 *  its node is turned with it, so the way it falls is turned back first and
 *  it still falls away from the look's key. */
function shadowAlong(lent: DecorContext, look: Look, turn: number, options: ContactShadowOptions): ContactShadow {
  const cr = Math.cos(-turn), sr = Math.sin(-turn)
  const fall = (height: number): { x: number; y: number } => {
    const away = shadowFall(KEY_FROM, height)
    return { x: away.x * cr - away.y * sr, y: away.x * sr + away.y * cr }
  }
  const made = makeContactShadow(lent, { look, fall }, options)
  made.node.rotation.z = turn
  return made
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

function fadeTo(fade: Fade, weight: number): void {
  if (Math.abs(fade.weight - weight) < 1e-4) return
  fade.weight = weight
  fade.made.node.visible = weight > 1e-3
  for (const one of fade.alphas) one.material.alpha = one.alpha * weight
}

/** Where a shadow lies: a breath above the floor it falls on. */
const ON_FLOOR = 0.01

/** The tier the tray's leather is painted at, for each tier the pen is drawn at. */
export const TRAY_TIER: Readonly<Record<Tier, Tier>> = Object.freeze({ high: 'mid', mid: 'mid', low: 'low' })

/** How far toward where the look's low key would throw it the shadow of a
 *  pen off the desk is drawn. Thrown all the way, a raised end's shadow lands
 *  a hand's width off and reads as something loose; the house's shadows stay
 *  attached to what throws them (look/light.ts draws its penumbra about half
 *  way), so a held pen's is drawn a third of the way. */
export const STREAK_REACH = 0.35

/** Where a point's shadow is drawn on the floor, toward where the look's key throws it. */
function castOnFloor(point: Point3): { x: number; y: number } {
  const away = shadowFall(KEY_FROM, point.z * STREAK_REACH)
  return { x: point.x + away.x, y: point.y + away.y }
}

/** The shadow the pen throws as it is held to write: the streak its axis
 *  casts on the floor, from under the nib, which nearly touches, to past its
 *  raised end (past its cap, when the cap is posted). It is cast, not
 *  guessed: a held pen's shadow is a long thin stroke, never a blot. */
export function writeStreak(posted: number): { readonly centre: { x: number; y: number }; readonly length: number; readonly turn: number } {
  const held = penPose(1, 1, posted)
  const tip = castOnFloor(onDesk(held, { x: PEN.length, y: 0, z: 0 }))
  const end = castOnFloor(onDesk(held, { x: CAP.posted * posted, y: 0, z: 0 }))
  return {
    centre: { x: (tip.x + end.x) / 2, y: (tip.y + end.y) / 2 },
    length: Math.hypot(tip.x - end.x, tip.y - end.y),
    turn: Math.atan2(tip.y - end.y, tip.x - end.x),
  }
}

/** Where the shadow of the pen in the hand lies: under its middle, cast away
 *  from the key as far as its middle stands off the floor. */
export function heldShadowAt(lifted: number, posted: number, trayed: boolean): { readonly x: number; readonly y: number; readonly turn: number } {
  const pose = penPose(lifted, 0, posted, 0, trayed)
  const middle = PEN.middle + ((CAP.posted + PEN.length) / 2 - PEN.middle) * posted
  const at = castOnFloor(onDesk(pose, { x: middle, y: 0, z: 0 }))
  return { x: at.x, y: at.y, turn: pose.turn }
}

/** How soft the held pen's streak is at its edges: as if thrown from a
 *  little above the floor. It is already where it is drawn. */
const STREAK_SOFTNESS = 0.9
/** In the hand, its shadow is lighter than lying, broader and softer. */
export const HELD_SHADOW = Object.freeze({ shade: 0.75, spread: 2.2, softness: 1 })
const STREAK_SHADE = 0.8

// ── making it ─────────────────────────────────────────────────────────

/** One making of everything the pen draws, at one nib, look, tier and place. */
interface Built {
  readonly desk: P.Container3D
  readonly owned: Owned
  readonly trayed: boolean
  readonly parts: Map<P.Container3D, PenPart>
  readonly pressable: { readonly ink: P.Mesh3D; readonly nib: P.Mesh3D; readonly cap: P.Mesh3D }
  readonly pen: { readonly outer: P.Container3D; readonly inner: P.Container3D }
  readonly cap: { readonly outer: P.Container3D; readonly inner: P.Container3D }
  readonly window: P.Mesh3D
  readonly bead: P.Mesh3D
  readonly beadSize: number
  /** How long the held pen's streak was made, with its cap beside it. */
  readonly streakLength: number
  readonly shadows: { readonly rest: Fade; readonly up: Fade; readonly write: Fade; readonly cap: Fade }
  readonly room: { readonly centre: Point3; readonly extent: Point3 }
  inked: Inked
}

function add<T extends P.Container3D>(parent: P.Container3D, child: T): T {
  parent.addChild(child)
  return child
}

function build(context: DecorContext, props: PenProps, placement: Placement): Built {
  const { pixi, p3d } = context
  const { look, tier, trayed, support } = placement
  const owned = new Owned()
  const parts = new Map<P.Container3D, PenPart>()
  const shapes = penShapes(props.nib, tier, trayed)
  const room = penRoom(trayed)
  const desk = new p3d.Container3D()
  desk.label = 'journal:pen'
  desk.position.set(-room.centre.x, -room.centre.y, -room.centre.z)
  let inked: Inked | null = null

  try {
    const mesh = (arrays: ShapeArrays, material: P.BaseMaterial3D, parent: P.Container3D, part: PenPart): P.Mesh3D => {
      const geometry = owned.thing(new p3d.Geometry3D(arrays))
      const made = new p3d.Mesh3D({
        geometry, material, parent,
        castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
      })
      made.label = `${PEN_PART_LABEL}${part}`
      parts.set(made, part)
      return made
    }
    const tones = penTones(look, props.ink)
    const anisotropy = Math.min(8, support.anisotropy)

    // What it is made of.
    const body = owned.thing(lacquer(p3d, tones.lacquer, support, tier))
    const brass = owned.thing(makeMaterial(context, 'brass', { tint: 'bright', support, tier }))
    const feed = owned.thing(new p3d.PhongMaterial({
      label: 'journal:pen:feed', baseColor: toNumber(tones.feed), specularColor: NEUTRAL(), shininess: 20, specularStrength: 0.12,
    }))
    const size = Math.min(MATERIAL_MAP_SIZE[tier], support.maxTextureSize)
    const painted = paintNib(props.nib, size, { face: channels(tones.nibFace), line: channels(tones.nibLine), deep: channels(tones.nibDeep) })
    const nibFace = owned.texture(bytesTexture(pixi, painted.albedo, size, size, anisotropy, false))
    const nibRelief = tier === 'low' ? undefined : owned.texture(bytesTexture(pixi, reliefToNormalMap(painted.relief, size, 1.4), size, size, anisotropy, false))
    const nib = owned.thing(nibMaterialOf(p3d, nibFace, nibRelief, materialPath('brass', support, { tier }) === 'full', tones.nibGlint))
    inked = inkedFor(context, props.ink, placement)

    // Its tray, at its place in the room.
    if (shapes.tray) {
      const foot = trayFootprint()
      const tray = add(desk, new p3d.Container3D())
      tray.position.set(foot.centre.x, foot.centre.y, 0)
      tray.rotation.z = foot.turn
      // Its grain is painted at the middle size even at the finest tier: the
      // finest costs about four times as long to paint (most of the pen's
      // make time, past CT10's 120 ms) and the grain still reads at the
      // closest view, where three centimetres of it fill a palm.
      const leather = owned.thing(makeMaterial(context, 'leather', { tint: 'tan', support, tier: TRAY_TIER[tier], repeat: [1, 1] }))
      mesh(shapes.tray.rim, leather.material, tray, 'barrel')
      mesh(shapes.tray.floor, leather.material, tray, 'barrel')
      const under = owned.thing(shadowAlong(context, look, foot.turn, {
        width: foot.length, depth: foot.width, lift: TRAY.below + TRAY.above, level: 'rest', round: false, tier,
      }))
      under.node.position.set(foot.centre.x, foot.centre.y, -TRAY.below + ON_FLOOR)
      desk.addChild(under.node)
    }

    // Its shadows: lying, in the hand, held to write; and its cap's, beside it.
    const shade = (turn: number, options: Omit<ContactShadowOptions, 'tier'>): Fade => {
      const made = owned.thing(shadowAlong(context, look, turn, { ...options, tier }))
      desk.addChild(made.node)
      return fadeOf(made)
    }
    const across = PEN.radius * 1.9
    const streak = writeStreak(0)
    const inHand = heldShadowAt(1, 0, trayed)
    const shadows = {
      rest: shade(REST_TURN, { width: PEN.length, depth: across, lift: PEN.radius, level: 'contact' }),
      // In the hand it touches nothing: no dark edge where it lay, a broad
      // soft stroke, lighter than lying, where the key throws it.
      up: shade(inHand.turn, {
        width: PEN.length, depth: across * HELD_SHADOW.spread, lift: HELD_SHADOW.softness, level: 'rest', shade: HELD_SHADOW.shade,
      }),
      write: shade(streak.turn, { width: streak.length, depth: across, lift: STREAK_SOFTNESS, level: 'contact', shade: STREAK_SHADE }),
      cap: shade(REST_TURN, { width: CAP.length, depth: CAP.radius * 1.9, lift: CAP.radius, level: 'contact' }),
    }

    // The pen, hung from its pivot.
    const outer = add(desk, new p3d.Container3D())
    const inner = add(outer, new p3d.Container3D())
    const pen = add(inner, new p3d.Container3D())
    pen.position.x = -PEN.pivot
    mesh(shapes.rear, body, pen, 'barrel')
    const window = mesh(shapes.window, inked.window, pen, 'ink')
    mesh(shapes.front, body, pen, 'barrel')
    for (const ring of shapes.bodyRings) mesh(ring, brass.material, pen, 'barrel')
    mesh(shapes.feed, feed, pen, 'nib')
    const nibMesh = mesh(shapes.nib, nib, pen, 'nib')
    const bead = mesh(shapes.bead, inked.ink.material, pen, 'ink')
    const at = beadAt(props.nib)
    bead.position.set(at.x, at.y, at.z)
    bead.visible = false

    // The cap, hung from its crown.
    const capOuter = add(desk, new p3d.Container3D())
    const capInner = add(capOuter, new p3d.Container3D())
    const capShell = mesh(shapes.cap, body, capInner, 'cap')
    for (const ring of shapes.capRings) mesh(ring, brass.material, capInner, 'cap')
    mesh(shapes.clip, brass.material, capInner, 'cap')
    mesh(shapes.clipBall, brass.material, capInner, 'cap')
    mesh(shapes.crownMark, brass.material, capInner, 'cap')

    return {
      desk, owned, trayed, parts, room, shadows, window, bead, inked,
      pressable: { ink: window, nib: nibMesh, cap: capShell },
      beadSize: NIB_TIP[props.nib].bead,
      streakLength: streak.length,
      pen: { outer, inner },
      cap: { outer: capOuter, inner: capInner },
    }
  } catch (error) {
    inked?.destroy()
    owned.release(desk)
    throw error
  }
}

function teardown(built: Built): void {
  try {
    built.owned.release(built.desk)
  } finally {
    built.inked.destroy()
  }
}

/** Stand everything where the pose says: `lifted`, `writing` and `posted`
 *  from 0 to 1, and a hop in centimetres. */
function stand(built: Built, lifted: number, writing: number, posted: number, hop: number): void {
  const pen = penPose(lifted, writing, posted, hop, built.trayed)
  built.pen.outer.position.set(pen.x, pen.y, pen.z)
  built.pen.outer.rotation.z = pen.turn
  built.pen.inner.rotation.y = pen.tilt
  const cap = capPose(pen, posted)
  built.cap.outer.position.set(cap.x, cap.y, cap.z)
  built.cap.outer.rotation.z = cap.turn
  built.cap.inner.rotation.y = cap.tilt

  // The ink at the tip shows as it is held to write.
  built.bead.visible = writing > 0.02
  if (built.bead.visible) built.bead.scale.set(built.beadSize * writing, built.beadSize * writing, built.beadSize * writing)

  // The pen's shadow reaches over its posted cap too.
  const middle = PEN.middle + ((CAP.posted + PEN.length) / 2 - PEN.middle) * posted
  const long = 1 + ((PEN.length - CAP.posted) / PEN.length - 1) * posted
  const lying = onDesk(penPose(0, 0, posted, 0, built.trayed), { x: middle, y: 0, z: 0 })
  const { rest, up, write, cap: capShadow } = built.shadows
  rest.made.node.position.set(lying.x, lying.y, ON_FLOOR)
  rest.made.node.scale.x = long
  // In the hand, its shadow lets go of it and moves away from the key as it rises.
  const inHand = lifted * (1 - writing)
  if (inHand > 1e-3) {
    const away = heldShadowAt(lifted, posted, built.trayed)
    up.made.node.position.set(away.x, away.y, ON_FLOOR)
    up.made.node.rotation.z = away.turn
    up.made.node.scale.x = long
  }
  if (writing > 1e-3) {
    const streak = writeStreak(posted)
    write.made.node.position.set(streak.centre.x, streak.centre.y, ON_FLOOR)
    write.made.node.scale.x = streak.length / built.streakLength
  }
  fadeTo(rest, (1 - lifted) * (1 - writing))
  fadeTo(up, inHand)
  fadeTo(write, writing)
  const beside = place(capBeside(), { x: CAP.length / 2, y: 0, z: 0 })
  capShadow.made.node.position.set(beside.x, beside.y, ON_FLOOR)
  fadeTo(capShadow, 1 - posted)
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

/** Where it stands now, as far as what it is made of goes. */
function placementOf(scene: DecorScene | undefined, support: MaterialSupport): Placement {
  return {
    look: scene?.look ?? LOOK,
    tier: scene?.tier ?? 'high',
    // On the shelf it lies bare; at its place, in its tray.
    trayed: (scene?.anchor ?? 'tool') !== 'shelf',
    support,
  }
}

const FIELDS: readonly Exclude<PenPart, 'barrel'>[] = ['ink', 'nib', 'cap']

/** Make one pen. Exported for the frames and harnesses that ask more of it
 *  than a decoration is asked (`PenInstance.carried`, `parts`). */
export function makePen(context: DecorContext, given?: PenProps): PenInstance {
  const scene = context.scene
  const support = materialSupport(context)
  let props: PenProps = decorProps(PEN_SCHEMA, given).props
  let placement = placementOf(scene, support)
  const node = new context.p3d.Container3D()
  node.label = 'journal:pen:node'
  let built = build(context, props, placement)
  node.addChild(built.desk)

  let now = 0
  let posture: PenPosture = 'rest'
  let hopAt = -1
  let gone = false
  const motion = {
    lifted: held(0, EASE.arrive),
    writing: held(0, EASE.arrive),
    posted: held(props.cap === 'posted' ? 1 : 0, EASE.camera),
  }

  /** How long a move takes now, in seconds: nothing, when less motion is asked for. */
  const travel = (): number => {
    const pace = motionFor(!!scene?.calm)
    return pace.moves ? pace.depth / 1000 : 0
  }
  const hop = (): number => {
    const span = MOTION.settle / 1000
    if (hopAt < 0 || now - hopAt >= span) return 0
    return HOP_HEIGHT * Math.sin((Math.PI * (now - hopAt)) / span)
  }
  const show = (): void => {
    stand(built, valueOf(motion.lifted, now), valueOf(motion.writing, now), valueOf(motion.posted, now), hop())
  }
  const rebuild = (): void => {
    const next = build(context, props, placement)
    const was = built
    built = next
    node.addChild(next.desk)
    teardown(was)
    show()
  }
  const reink = (): void => {
    const next = inkedFor(context, props.ink, placement)
    const was = built.inked
    built.window.material = next.window
    built.bead.material = next.ink.material
    built.inked = next
    was.destroy()
  }
  const poseTo = (next: PenPosture): void => {
    posture = next
    const span = travel()
    aim(motion.lifted, next === 'rest' ? 0 : 1, now, span)
    aim(motion.writing, next === 'writing' ? 1 : 0, now, span)
    show()
  }
  /** The part of the pen a press landed on. */
  const partOf = (part: P.Container3D | null | undefined): PenPart | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const which = built.parts.get(at)
      if (which) return which
    }
    return null
  }
  /** The next value of the prop a part shows, kept on its tile. */
  const change = (field: Exclude<PenPart, 'barrel'>): void => {
    const options: readonly string[] = PEN_SCHEMA[field].options
    const next = options[(options.indexOf(props[field]) + 1) % options.length]!
    const kept = { [field]: next } as Partial<PenProps>
    instance.set(kept)
    scene?.keep(kept)
    if (travel() > 0) hopAt = now
    show()
  }

  const stop = scene?.watch(() => {
    if (gone) return
    const next = placementOf(scene, support)
    if (next.look === placement.look && next.tier === placement.tier && next.trayed === placement.trayed) return
    placement = next
    rebuild()
  })

  const instance: PenInstance = {
    node,
    get extent() { return built.room.extent },
    rest: PEN_REST,
    portable: true,
    get posture() { return posture },

    get parts(): readonly PenPressable[] {
      if (gone || (scene?.level ?? 0) <= 0) return []
      return FIELDS.map(field => ({ part: built.pressable[field], field, key: penChangeKey(field) }))
    },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      show()
    },

    tap(part: P.Container3D): DecorAsk | void {
      if (gone) return
      const which = partOf(part)
      if ((scene?.level ?? 0) > 0 && which && which !== 'barrel') {
        change(which)
        return
      }
      if (posture === 'writing') {
        poseTo('rest')
        return
      }
      poseTo('writing')
      return 'write'
    },

    carried(on: boolean): void {
      if (gone) return
      if (on && posture === 'writing') return
      poseTo(on ? 'lifted' : 'rest')
    },

    set(next: Partial<PenProps>): void {
      if (gone) return
      const was = props
      // Only the fields given change; a value its field refuses changes nothing.
      const read = decorProps(PEN_SCHEMA, next)
      const refused = new Set(read.refused.map(refusal => refusal.field))
      const given: object = next && typeof next === 'object' ? next : {}
      const pick = <K extends keyof PenProps>(field: K): PenProps[K] =>
        Object.hasOwn(given, field) && !refused.has(field) && !refused.has('') ? read.props[field] : was[field]
      props = { ink: pick('ink'), nib: pick('nib'), cap: pick('cap') }
      if (props.nib !== was.nib) rebuild()
      else if (props.ink !== was.ink) reink()
      if (props.cap !== was.cap) aim(motion.posted, props.cap === 'posted' ? 1 : 0, now, travel())
      show()
    },

    dispose(): void {
      if (gone) return
      gone = true
      stop?.()
      try { teardown(built) } finally {
        try { node.destroy({ children: true }) } catch { /* already gone */ }
      }
    },
  }
  show()
  return instance
}

// ── the artifact ──────────────────────────────────────────────────────

export const penDecor: DecorArtifactV2<typeof PEN_SCHEMA> = {
  name: 'pen',
  label: penEnglish(PEN_KEYS.label),
  labelKey: PEN_KEYS.label,
  hint: penEnglish(PEN_KEYS.hint),
  hintKey: PEN_KEYS.hint,
  role: 'tool',
  schema: PEN_SCHEMA,
  // One press deeper it is shown alone and whole, where its parts are pressed.
  depth: 'pen',
  // Its picture for the wall: at rest, long after it was made.
  still: { at: 2 },
  make: (context, props) => makePen(context, props),
}
