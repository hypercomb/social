// revolucionstyle.com/decor/artifacts/glass/glass-decor.ts
//
// THE GLASS: what was had with the cigar (W2-07, plan 9.2). A prop that
// waits on the shelf, and the dedicated artifact of the word `pairing`: it
// registers for that word as a prop (glass.drone.ts), so wherever it can be
// brought it stands in place of the pairing seal, which is not edited and
// stands again wherever the glass cannot be brought (CT1, kit/decor.ts
// `DecorRegistry`).
//
// WHAT IT TELLS THE PAGE is its aspect (glass-words.ts): the line
// `Pairing: …`, decided among the pairing's starter list through the
// choices seam. A press on it asks to be used (`use`), so the scene offers
// those answers as if it had been carried to the page; carried there, the
// same.
//
// WHAT IT SHOWS is the drink the entry holds under its word, poured in the
// glass that drink is served in: whiskey on one cube in a rocks glass, wine
// in a stemmed glass, espresso under its crema in a short coffee glass. Until
// the entry says, it shows what its tile sets (`drink`, `vessel`), and as it
// comes that is an empty rocks glass, waiting. A drink it is told of is
// POURED: what it holds rises from the floor to its level over the depth
// time, hugging the wall all the way, and arrives at once where less motion
// is asked for.
//
// WHAT IT IS MADE OF. The glass is the look's glass (look/materials.ts): its
// own cool tint, nearly clear face on, its rim and its silhouette drawn as a
// line where the eye looks along it, so the desk behind it reads through
// it; that is "a rim, and a hint of what is behind it". Two parts of its own
// make it read as heavy crystal and not as a cup: a bead along its lip, in
// the key light's colour, that the light catches; and, in a glass without a
// stem, its heavy base drawn as a solid of its own in its rim tint, so the
// weight of it shows.
//
// WHAT IT HOLDS is seen two ways, as a drink in a glass is. Through the
// wall, its side is the colour the light that passes through it gives (its
// `body`), lit and glowing a little with that light, so the wall's veil
// does not turn it to mud. From above, its top is the drink as deep as it
// is (`drink`), glossy, with a meniscus round its edge where it climbs the
// wall (`edge`, lighter: the light through the thin edge) and the window's
// glint on it, toward the key. Ice is its own: pale and cool, seen through,
// one face tipped to the light. Water alone is seen through, with its line
// drawn where it meets the wall and a cube in it, so it is never taken for
// an empty glass. Every colour is mixed from the look's tints by the look's
// own rules (`glassTones`). Its shadow is the glass's own, light (glass lets
// most light through), and under it a second, in the colour of the light
// that passed through the drink.
//
// WAITING ON THE SHELF it is drawn small, among the rest of the roster, so
// it is tipped nearly onto its side (`GLASS_WAITING_PITCH`), as a glass on a
// shelf is seen: its wall, its heavy base drawn denser under it and its rim a
// thin ellipse over it. Its silhouette is drawn deeper (`glassSilhouette`),
// and it is measured by itself (`glassExtent`, waiting), so the shelf's room
// draws it as large as it allows. At a seal's size it reads as a glass and
// not as a ring.
//
// MOTION SHOWS STATE. Hovered it lifts a little and its shadow lets go;
// carried it is lifted higher and leans; pressed it lifts and leans once and
// settles, and the scene opens the answers. Taken off the shelf it rights
// itself to its resting tip. Nothing moves on its own and nothing loops.
// Less motion asked for: every move arrives at once. The shadows it casts
// off the desk are painted the first time it is lifted, so making it paints
// only the ones it casts where it stands.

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
import {
  EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, MOTION, deepen, easeAt, mix, motionFor, soften, toNumber,
  type Ease, type Hex, type Look, type Tier,
} from '../../look/journal-look.js'
import {
  MATERIAL_PRESETS, SEE_THROUGH, makeMaterial, materialPath, materialSupport, seeThroughBit,
  type MaterialSupport, type SeeThrough,
} from '../../look/materials.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import {
  EMPTY_VESSEL, GLASS_ROOM, GLASS_SEGMENTS, GLASS_VESSELS, MENISCUS, PAIRING_DRINKS, POURS, SURFACE_DISC, VESSELS,
  baseSlab, floorOf, footOf, glassOutline, headOutline, heightOf, iceCube, icePlaces, insideAt, isPairingDrink, levelOf,
  liquidAt, liquidEdge, liquidOutline, rimBead, turned, turnInto, widestOf,
  type GlassVessel, type PairingDrink, type Pour, type Ring, type ShapeArrays, type VesselShape,
} from './glass-shape.js'
import { GLASS_ASPECT, GLASS_KEYS, GLASS_NAME, followPairing, glassEnglish } from './glass-words.js'

// ── what it varies by ─────────────────────────────────────────────────

/** What it can hold as it comes, before the entry says: nothing, or a drink. */
export const GLASS_DRINK_OPTIONS = ['none', ...PAIRING_DRINKS] as const
/** Which glass: the one its drink is served in, or one chosen. */
export const GLASS_VESSEL_OPTIONS = ['poured', ...GLASS_VESSELS] as const

/**
 * The glass's props, kept on its own tile (kit/settings/):
 *
 *   drink   what it holds until the entry says what was had: nothing (an
 *           empty glass, waiting), or a drink of the pairing's list, the
 *           participant's usual
 *   vessel  which glass it is: `poured`, the one its drink is served in, or
 *           one chosen to stand whatever is poured
 */
export const GLASS_SCHEMA = {
  drink: { kind: 'choice', default: 'none', options: GLASS_DRINK_OPTIONS },
  vessel: { kind: 'choice', default: 'poured', options: GLASS_VESSEL_OPTIONS },
} as const satisfies DecorPropsSchema

export type GlassProps = DecorPropsOf<typeof GLASS_SCHEMA>
export type GlassDrink = GlassProps['drink']

/** How it rests: upright, seen from a little in front of straight above, so
 *  its wall and what is in it are both seen. It never sways on its own. */
export const GLASS_REST = Object.freeze({ yaw: 0, pitch: -0.45, sway: 0 })

/** How far it is tipped toward the viewer while it waits on the shelf, all
 *  told: nearly onto its side, as a glass on a shelf is seen, so its
 *  outline (the wall, the heavy base under it, the rim a thin ellipse over
 *  it) reads as a glass at a seal's size and not as a ring. The frame tips
 *  it as it rests (`GLASS_REST`); it tips itself the rest of the way. Tipped
 *  this far it also stands shorter on screen than half way over (the
 *  tallest a glass ever stands is near 0.8), so the shelf draws it larger. */
export const GLASS_WAITING_PITCH = -1.3

/** Every part it draws is labelled from this. */
export const GLASS_PART_LABEL = 'journal:pairing:'

/** How it is held: resting, under the pointer, in the hand. */
export type GlassHand = 'rest' | 'hover' | 'carried'

/** How high it is lifted, and how far it leans, in each hand, in centimetres
 *  and radians. */
export const GLASS_POSES: Readonly<Record<GlassHand, { readonly lift: number; readonly lean: number }>> = Object.freeze({
  rest: Object.freeze({ lift: 0, lean: 0 }),
  hover: Object.freeze({ lift: 0.7, lean: 0 }),
  carried: Object.freeze({ lift: 2.4, lean: 0.07 }),
})

/** A press: it lifts and leans once, as a glass raised to someone, and settles. */
export const CLINK = Object.freeze({ lift: 1.1, lean: 0.09 })

/** How long a pour takes, at full motion, in milliseconds. */
export const POUR_TIME = MOTION.depth + MOTION.settle

/** How strong the shadow in the drink's colour is, of the strongest the look paints. */
export const DRINK_SHADE = 0.42

/** The size of a cube of ice, in centimetres. */
export const ICE_SIZE = 2.3

/** How much of its own colour the side of a drink gives back with no lamp
 *  on it: the light that passes through it. */
export const BODY_GLOW = 0.4

/** How much of what is behind water, and ice, is hidden by it. */
export const WATER_ALPHA = 0.5
export const ICE_ALPHA = 0.45

/** How strongly the window shows on the top of a drink. */
export const GLINT_ALPHA = 0.42

/** The glass's silhouette while it waits on the shelf: the look's own edge
 *  (look/materials.ts `SEE_THROUGH`), deeper, broader and opaque at the
 *  graze, and clear face on, drawn over the glass: at a seal's size its
 *  outline is a line a pixel wide, not a haze. */
export function glassSilhouette(look: Look): SeeThrough {
  return Object.freeze({ ...SEE_THROUGH, edge: deepen(MATERIAL_TINT.glass.rim, 0.82, look), face: 0.08, graze: 1, turn: 0.85, edgeLight: 0.18 })
}

/** How much of what is behind its heavy base the base hides: set out, a
 *  little; waiting on the shelf, where it is the weight that tells a glass
 *  from a ring, more. */
export const BASE_ALPHA = Object.freeze({ out: 0.2, waiting: 0.5 })

// ── its colours ───────────────────────────────────────────────────────

/** What a drink looks like, in the look's tints: its top as it is seen from
 *  above (`drink`), its side as it is seen through the glass (`body`, the
 *  colour of the light that passes through it), its meniscus where it climbs
 *  the wall (`edge`), and its head. */
export interface GlassTones {
  readonly drink: Hex
  readonly body: Hex
  readonly edge: Hex
  readonly head?: Hex
}

/** Each drink's colours, mixed from the look's material tints by the look's own rules. */
export function glassTones(look: Look, drink: PairingDrink): GlassTones {
  const { glass, brass, wood, leather, ink, ceramic } = MATERIAL_TINT
  const tones = (top: Hex, body: Hex, head?: Hex): GlassTones =>
    ({ drink: top, body, edge: soften(body, 0.3, look), ...(head ? { head } : {}) })
  switch (drink) {
    // Spirits: amber through the side, deep from above.
    case 'whiskey': return tones(deepen(mix(glass.pour, leather.tan, 0.2), 0.28, look), mix(glass.pour, brass.bright, 0.12))
    case 'bourbon': return tones(deepen(mix(glass.pour, leather.cordovan, 0.3), 0.26, look), mix(glass.pour, leather.tan, 0.35))
    case 'scotch': return tones(deepen(mix(glass.pour, brass.bright, 0.3), 0.1, look), mix(glass.pour, brass.bright, 0.5))
    case 'rum': return tones(deepen(mix(glass.pour, leather.cordovan, 0.55), 0.4, look), mix(glass.pour, leather.cordovan, 0.38))
    case 'cognac': return tones(deepen(mix(glass.pour, leather.cordovan, 0.35), 0.18, look), mix(glass.pour, leather.tan, 0.22))
    // Garnet through the bowl, near black from above.
    case 'wine': return tones(deepen(ink.oxblood, 0.42, look), deepen(ink.oxblood, 0.08, look))
    case 'port': return tones(deepen(mix(ink.oxblood, leather.cordovan, 0.4), 0.42, look), mix(ink.oxblood, leather.cordovan, 0.3))
    // Gold under a pale grey-white head, never the sheet's own cream.
    case 'beer': return tones(mix(glass.pour, brass.bright, 0.55), mix(glass.pour, brass.bright, 0.32), mix(ceramic.shade, glass.tint, 0.4))
    case 'coffee': return tones(deepen(wood.walnut, 0.62, look), deepen(wood.walnut, 0.38, look))
    case 'espresso': return tones(deepen(wood.walnut, 0.72, look), deepen(wood.walnut, 0.5, look), mix(wood.honey, wood.walnut, 0.35))
    case 'tea': return tones(deepen(mix(wood.honey, leather.cordovan, 0.45), 0.2, look), mix(glass.pour, leather.cordovan, 0.22))
    // Seen through: a cool tint of the glass, its line where it meets the wall the glass's own edge.
    case 'water': return { drink: mix(glass.tint, glass.rim, 0.45), body: mix(glass.tint, glass.rim, 0.6), edge: deepen(glass.rim, 0.45, look) }
    case 'soda': return tones(deepen(leather.cordovan, 0.6, look), deepen(leather.cordovan, 0.28, look))
  }
}

/** Ice: the glass's own tint, paler, seen through. */
export const iceTone = (look: Look): Hex => soften(MATERIAL_TINT.glass.tint, 0.2, look)
/** The heavy base: the glass's rim tint, a little deeper. */
export const baseTone = (look: Look): Hex => deepen(MATERIAL_TINT.glass.rim, 0.2, look)

/** A tint that changes nothing: a highlight takes the lamps' colour alone. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

/** What is shown: the drink and the glass it is in. */
export interface GlassShown {
  readonly drink: GlassDrink
  readonly vessel: GlassVessel
}

/** The drink and glass shown for these props and what the entry holds. */
export function glassShown(props: GlassProps, held?: PairingDrink): GlassShown {
  const drink: GlassDrink = held ?? props.drink
  const vessel: GlassVessel = props.vessel !== 'poured'
    ? props.vessel
    : drink === 'none' ? EMPTY_VESSEL : POURS[drink].vessel
  return { drink, vessel }
}

/** How tall it stands on screen against how wide its room is, tipped as it
 *  rests: every glass in the same room across (`GLASS_ROOM`), so a narrow
 *  glass stands narrower where it is set out. Waiting on the shelf, where it
 *  is drawn at a seal's size, it is measured by itself, as wide as it is and
 *  as tall as it stands tipped that far, so the shelf's room draws it as
 *  large as it allows. Its height on screen is never less than it is: its
 *  rim and its foot each as wide as its widest. */
export function glassExtent(shape: VesselShape, pitch: number = GLASS_REST.pitch, waiting = false): { x: number; y: number; z: number } {
  const across = 2 * widestOf(shape), tall = heightOf(shape)
  const tip = Math.abs(pitch)
  const seen = across * Math.abs(Math.cos(tip)) + tall * Math.abs(Math.sin(tip))
  return waiting
    ? { x: across, y: seen, z: tall }
    : { x: GLASS_ROOM, y: Math.max(GLASS_ROOM * 0.6, seen), z: tall }
}

// ── building it ───────────────────────────────────────────────────────

/** Where it stands now, as far as what it is made of goes. */
interface Placement {
  readonly look: Look
  readonly tier: Tier
  readonly support: MaterialSupport
  /** It waits on the shelf. */
  readonly waiting: boolean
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

/** Where a shadow lies: a breath above the desk. */
const ON_FLOOR = 0.01

/** How far out from the middle of the top its glint lies, toward the key, of the way to the wall. */
const GLINT_AT = 0.52
/** How far above the top of a drink its glint lies, in centimetres. */
const GLINT_LIFT = 0.02

/** The key light's way across the desk, as a direction on the top of a drink. */
const KEY_ACROSS = ((): { readonly x: number; readonly y: number } => {
  const length = Math.hypot(KEY_FROM.x, KEY_FROM.y) || 1
  return Object.freeze({ x: KEY_FROM.x / length, y: KEY_FROM.y / length })
})()

interface Built {
  readonly desk: P.Container3D
  readonly owned: Owned
  readonly shape: VesselShape
  readonly shown: GlassShown
  readonly pour: Pour | null
  /** What lifts and leans: the glass and what is in it. */
  readonly body: P.Container3D
  readonly glass: P.Mesh3D
  /** What it holds, its side drawn again as its level moves; its top laid at
   *  the level and stretched to the wall there. Null when empty. */
  readonly liquid: {
    readonly mesh: P.Mesh3D
    readonly outline: readonly Ring[]
    readonly segments: number
    readonly surface: P.Container3D
    drawn: number
  } | null
  /** What rides on the top: a head, the ice. */
  readonly top: P.Container3D | null
  readonly full: number
  readonly floor: number
  /** Its shadows: on the desk; and off it, made the first time it is lifted
   *  (`lifted`), so a glass that is only looked at never paints them. */
  readonly shadows: { readonly rest: Fade; up: Fade | null; readonly drinkRest: Fade | null; drinkUp: Fade | null }
  /** Make the shadows it casts off the desk, once. */
  readonly lifted: () => void
  readonly textureBytes: number
  readonly extent: { readonly x: number; readonly y: number; readonly z: number }
}

function add<T extends P.Container3D>(parent: P.Container3D, child: T): T {
  parent.addChild(child)
  return child
}

/** One of its own materials, on the road the glass takes: the full one where
 *  the device draws the look's full glass, Blinn-Phong where it does not. */
type Made = (label: string, options: {
  readonly tone: Hex
  readonly glossy: number
  readonly alpha?: number
  readonly glow?: number
  readonly bits?: readonly P.ShaderBit[]
}) => P.BaseMaterial3D

function maker(p3d: DecorContext['p3d'], full: boolean): Made {
  return (label, { tone, glossy, alpha, glow, bits }) => {
    const seen = alpha === undefined ? {} : { alphaMode: 'blend' as const, alpha }
    const lit = glow ? { emissive: { color: toNumber(tone), strength: glow } } : {}
    const extra = bits?.length ? { extraBits: [...bits] } : {}
    return full
      ? new p3d.Material3D({ label, baseColor: toNumber(tone), metallic: 0, roughness: 1 - glossy * 0.92, ...seen, ...lit, ...extra })
      : new p3d.PhongMaterial({
        label, baseColor: toNumber(tone), specularColor: NEUTRAL(),
        shininess: 8 + glossy * 150, specularStrength: 0.05 + glossy * 0.55, ...seen, ...lit, ...extra,
      })
  }
}

function build(context: DecorContext, shown: GlassShown, placement: Placement): Built {
  const { p3d } = context
  const { look, tier, support, waiting } = placement
  const owned = new Owned()
  const shape = VESSELS[shown.vessel]
  const height = heightOf(shape), floor = floorOf(shape), foot = footOf(shape)
  const segments = GLASS_SEGMENTS[tier]
  const pour = shown.drink === 'none' ? null : POURS[shown.drink]
  const full = pour ? levelOf(shape, pour.fill) : floor
  const desk = new p3d.Container3D()
  desk.label = 'journal:pairing'
  // Centred on its node: its middle, half way up.
  desk.position.set(0, 0, -height / 2)
  let textureBytes = 0

  try {
    const shaped = (arrays: ShapeArrays, dynamic = false): P.Geometry3D =>
      owned.thing(new p3d.Geometry3D(dynamic ? { ...arrays, dynamic: true } : arrays))
    const mesh = (shape: ShapeArrays | P.Geometry3D, material: P.BaseMaterial3D, parent: P.Container3D, part: string, dynamic = false): P.Mesh3D => {
      // A shape already made is shared (the silhouette draws the glass's own).
      const geometry = shape instanceof p3d.Geometry3D ? shape : shaped(shape as ShapeArrays, dynamic)
      const made = new p3d.Mesh3D({
        geometry, material, parent,
        castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
      })
      made.label = `${GLASS_PART_LABEL}${part}`
      return made
    }
    const fullRoad = materialPath('glass', support, { tier }) === 'full'
    const material = maker(p3d, fullRoad)
    const own = <T extends P.BaseMaterial3D>(made: T): T => owned.thing(made)
    const rig = (shadow: Hex): { look: Look; fall: (height: number) => { readonly x: number; readonly y: number } } =>
      ({ look: { ...look, shadow }, fall: (h: number) => shadowFall(KEY_FROM, h) })
    // Every shadow lies on the floor, drawn before the glass, whenever it is made.
    const floorOfDesk = add(desk, new p3d.Container3D())
    floorOfDesk.label = 'journal:pairing:floor'
    const shade = (tone: Hex, width: number, lift: number, level: 'contact' | 'rest' | 'lifted', strength: number): Fade => {
      const made = owned.thing(makeContactShadow(context, rig(tone), { width, depth: width, lift, level, round: true, shade: strength, tier }))
      made.node.position.set(0, 0, ON_FLOOR)
      floorOfDesk.addChild(made.node)
      textureBytes += made.textureBytes
      return fadeOf(made)
    }
    const tones = pour ? glassTones(look, shown.drink as PairingDrink) : null

    // Its shadows: the glass's own, light; and where the light through the drink lands, in its colour.
    const glassShade = Math.max(MATERIAL_PRESETS.glass.shade, 0.18)
    const drinkShade = !!tones && !pour?.clear
    const drinkWidth = insideAt(shape, full) * 2
    const shadows: Built['shadows'] = {
      rest: shade(look.shadow, foot * 2, height * 0.25, 'contact', glassShade),
      up: null,
      drinkRest: drinkShade ? shade(tones!.body, drinkWidth, full * 0.6, 'rest', DRINK_SHADE) : null,
      drinkUp: null,
    }
    let liftedMade = false
    const lifted = (): void => {
      if (liftedMade) return
      liftedMade = true
      try {
        shadows.up = shade(look.shadow, foot * 2, height * 0.25, 'lifted', glassShade * 0.7)
        if (drinkShade) shadows.drinkUp = shade(tones!.body, drinkWidth, full * 0.6, 'lifted', DRINK_SHADE * 0.6)
      } catch (error) {
        // A shadow that cannot be painted leaves the glass lifted without it.
        console.warn('[glass] its shadow off the desk could not be made:', error)
      }
    }

    // The glass, and what is in it, on a body that lifts and leans.
    const body = add(desk, new p3d.Container3D())
    const glassMade = owned.thing(makeMaterial(context, 'glass', { support, tier }))
    textureBytes += glassMade.textureBytes

    let liquid: Built['liquid'] = null
    let top: P.Container3D | null = null
    if (pour && tones) {
      const clear = !!pour.clear
      // Its side, as the light through it colours it: drawn before the glass, so the wall is seen over it.
      const sideMade = own(material('journal:pairing:drink', { tone: tones.body, glossy: 0.55, ...(clear ? { alpha: WATER_ALPHA } : { glow: BODY_GLOW }) }))
      const outline = liquidOutline(shape, full)
      const side = mesh(turned(outline, segments), sideMade, body, 'drink', true)
      // Its top, seen from above: laid at the level and stretched to the wall.
      const surface = add(body, new p3d.Container3D())
      surface.label = 'journal:pairing:surface'
      const topMade = own(material('journal:pairing:top', { tone: tones.drink, glossy: 0.75, ...(clear ? { alpha: WATER_ALPHA * 0.7 } : {}) }))
      mesh(turned(SURFACE_DISC, segments), topMade, surface, 'top')
      if (!pour.head) {
        const edgeMade = own(material('journal:pairing:meniscus', { tone: tones.edge, glossy: 0.6, glow: clear ? 0 : BODY_GLOW * 0.5 }))
        mesh(turned(MENISCUS, segments), edgeMade, surface, 'meniscus')
        // The window, on the top, toward the key: a soft spot of two.
        const glintMade = own(new p3d.FlatMaterial({ label: 'journal:pairing:glint', baseColor: toNumber(look.lightKey), alphaMode: 'blend', alpha: GLINT_ALPHA }))
        const glint = add(surface, new p3d.Container3D())
        glint.position.set(KEY_ACROSS.x * GLINT_AT, KEY_ACROSS.y * GLINT_AT, GLINT_LIFT)
        glint.rotation.z = Math.atan2(KEY_ACROSS.y, KEY_ACROSS.x) + Math.PI / 2
        const disc = shaped(turned(SURFACE_DISC, 16))
        const wide = mesh(disc, glintMade, glint, 'glint')
        wide.scale.set(0.22, 0.11, 1)
        const core = mesh(disc, glintMade, glint, 'glint')
        core.scale.set(0.11, 0.055, 1)
      }
      liquid = { mesh: side, outline, segments, surface, drawn: Number.NaN }
      top = add(body, new p3d.Container3D())
      if (pour.head && tones.head) {
        const head = own(material('journal:pairing:head', { tone: tones.head, glossy: 0.05 }))
        mesh(turned(headOutline(shape, full, pour.head === 'foam' ? 0.6 : 0.35), segments), head, top, 'head')
      }
      if (pour.ice > 0) {
        const iceMade = own(material('journal:pairing:ice', { tone: iceTone(look), glossy: 0.95, alpha: ICE_ALPHA, bits: [seeThroughBit()] }))
        const arrays = shaped(iceCube(ICE_SIZE))
        for (const place of icePlaces(shape, full, pour.ice, ICE_SIZE)) {
          // Tipped toward the key as a whole, then turned about its own upright.
          const tipped = add(top, new p3d.Container3D())
          tipped.position.set(place.x, place.y, place.z)
          tipped.rotation.set(-place.tip * KEY_ACROSS.y, place.tip * KEY_ACROSS.x, 0)
          const ice = mesh(arrays, iceMade, tipped, 'ice')
          ice.rotation.z = place.turn
        }
      }
    }

    // The heavy base, where it has one: a solid of its own in its rim tint.
    const slab = baseSlab(shape)
    if (slab) {
      const baseMade = own(material('journal:pairing:base', {
        tone: baseTone(look), glossy: 0.85, alpha: waiting ? BASE_ALPHA.waiting : BASE_ALPHA.out, bits: [seeThroughBit()],
      }))
      mesh(turned(slab, segments), baseMade, body, 'base')
    }

    const glassArrays = turned(glassOutline(shape), segments)
    const glass = mesh(glassArrays, glassMade.material, body, 'glass')
    // The bead along its lip, in the key light's colour, that the light catches.
    const beadMade = own(material('journal:pairing:rim', { tone: look.lightKey, glossy: 0.9 }))
    mesh(turned(rimBead(shape), segments), beadMade, body, 'rim')
    // Waiting on the shelf, its silhouette drawn deeper over the glass, on the same shape.
    if (waiting) {
      const lineMade = own(material('journal:pairing:silhouette', {
        tone: MATERIAL_TINT.glass.tint, glossy: 0.9, alpha: 0, bits: [seeThroughBit(glassSilhouette(look))],
      }))
      mesh(glass.geometry, lineMade, body, 'silhouette')
    }

    return {
      desk, owned, shape, shown, pour, body, glass, liquid, top, full, floor, shadows, lifted,
      get textureBytes() { return textureBytes },
      extent: waiting ? glassExtent(shape, GLASS_WAITING_PITCH, true) : glassExtent(shape),
    }
  } catch (error) {
    owned.release(desk)
    throw error
  }
}

function teardown(built: Built): void {
  built.owned.release(built.desk)
}

/** Write what the glass holds at `level` into its own geometry, and lay its top there. */
function drawLiquid(built: Built, level: number): void {
  const liquid = built.liquid
  if (!liquid) return
  const bottom = liquid.outline[0]!.h
  const shows = level > bottom + 0.04
  liquid.mesh.visible = shows
  liquid.surface.visible = shows
  if (Math.abs(level - liquid.drawn) < 1e-3) return
  liquid.drawn = level
  if (!shows) return
  const edge = liquidEdge(built.shape, level)
  liquid.surface.position.set(0, 0, level)
  liquid.surface.scale.set(edge, edge, 1)
  const geometry = liquid.mesh.geometry as unknown as { positions?: unknown; attributes?: Record<string, { buffer?: { update?: () => void } }> }
  if (!(geometry.positions instanceof Float32Array)) return
  turnInto(geometry.positions, liquidAt(built.shape, liquid.outline, level), liquid.segments)
  geometry.attributes?.['aPosition']?.buffer?.update?.()
}

/** Stand it where its pose says: lifted and leaning, and its level poured to. */
function stand(built: Built, lift: number, lean: number, level: number): void {
  built.body.position.set(0, 0, lift)
  built.body.rotation.y = lean
  drawLiquid(built, level)
  if (built.top) {
    built.top.position.z = level - built.full
    built.top.visible = built.full - built.floor > 1e-3 && (level - built.floor) / (built.full - built.floor) > 0.35
  }
  // Off the desk its shadow lets go of it and falls further and lighter:
  // painted the first time it is lifted.
  const up = Math.max(0, Math.min(1, lift / GLASS_POSES.carried.lift))
  if (up > 1e-3) built.lifted()
  const { rest, up: lifted, drinkRest, drinkUp } = built.shadows
  fadeTo(rest, 1 - up)
  if (lifted) fadeTo(lifted, up)
  // The drink's light lands only as far as the drink is poured.
  const poured = built.full - built.floor > 1e-3 ? Math.max(0, Math.min(1, (level - built.floor) / (built.full - built.floor))) : 0
  if (drinkRest) fadeTo(drinkRest, (1 - up) * poured)
  if (drinkUp) fadeTo(drinkUp, up * poured)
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

function placementOf(scene: DecorScene | undefined, support: MaterialSupport): Placement {
  return { look: scene?.look ?? LOOK, tier: scene?.tier ?? 'high', support, waiting: scene?.anchor === 'shelf' }
}

/** How far it tips itself, past the frame's tip as it rests. */
const selfTip = (placement: Placement): number => (placement.waiting ? GLASS_WAITING_PITCH - GLASS_REST.pitch : 0)

/** One glass, made: a decoration, and what a frame or harness may read of it. */
export interface GlassInstance extends DecorInstance<GlassProps> {
  /** The drink and the glass shown now. */
  readonly shown: GlassShown
  /** How it is held now. */
  readonly hand: GlassHand
  /** How high what it holds stands now, in centimetres above the desk. */
  readonly level: number
  /** It waits on the shelf, tipped further and its silhouette deeper. */
  readonly waiting: boolean
  /** The memory of every picture it made. */
  readonly textureBytes: number
}

/** Make one glass. Exported for the frames and harnesses that read more of
 *  it than a decoration is asked (`shown`, `hand`, `level`, `waiting`). */
export function makeGlass(context: DecorContext, given?: GlassProps): GlassInstance {
  const scene = context.scene
  const support = materialSupport(context)
  let props: GlassProps = decorProps(GLASS_SCHEMA, given).props
  let placement = placementOf(scene, support)
  let heldDrink: PairingDrink | undefined
  let now = 0
  let hand: GlassHand = 'rest'
  let clinkAt = -1
  let gone = false
  let ready = false

  // What the entry holds is read first, so a glass made for an entry that
  // already says what was had stands poured, and is made once.
  const stopFollowing = followPairing(scene, drink => {
    if (gone) return
    const next = isPairingDrink(drink) ? drink : undefined
    if (!ready) { heldDrink = next; return }
    const was = built.shown
    heldDrink = next
    if (changedFrom(was)) remake(true)
  })
  const node = new context.p3d.Container3D()
  node.label = 'journal:pairing:node'
  // What tips it the rest of the way while it waits, about its middle.
  const tipper = add(node, new context.p3d.Container3D())
  tipper.label = 'journal:pairing:tip'
  let built: Built
  try {
    built = build(context, glassShown(props, heldDrink), placement)
  } catch (error) {
    stopFollowing()
    try { node.destroy({ children: true }) } catch { /* already gone */ }
    throw error
  }
  tipper.addChild(built.desk)
  const motion = {
    lift: held(0, EASE.arrive),
    lean: held(0, EASE.arrive),
    level: held(built.full, EASE.camera),
    tip: held(selfTip(placement), EASE.arrive),
  }

  /** How long a move takes now, in seconds: nothing, when less motion is asked for. */
  const travel = (ms: number): number => (motionFor(!!scene?.calm).moves ? ms / 1000 : 0)
  /** A press, once: up and back over the settle time. */
  const clink = (): number => {
    const span = (MOTION.settle + MOTION.state) / 1000
    if (clinkAt < 0 || now - clinkAt >= span) return 0
    return Math.sin((Math.PI * (now - clinkAt)) / span)
  }
  const show = (): void => {
    const lifted = clink()
    tipper.rotation.x = valueOf(motion.tip, now)
    stand(built, valueOf(motion.lift, now) + CLINK.lift * lifted, valueOf(motion.lean, now) + CLINK.lean * lifted, valueOf(motion.level, now))
  }
  /** Make it again for what is shown now; poured from the floor when the
   *  drink or the glass changed, at once where it did not. */
  const remake = (pourIt: boolean): void => {
    const next = build(context, glassShown(props, heldDrink), placement)
    const was = built
    built = next
    tipper.addChild(next.desk)
    teardown(was)
    const span = pourIt ? travel(POUR_TIME) : 0
    motion.level = held(span > 0 ? next.floor : next.full, EASE.camera)
    if (span > 0) aim(motion.level, next.full, now, span)
    show()
  }
  const showing = (): GlassShown => glassShown(props, heldDrink)
  const changedFrom = (was: GlassShown): boolean => {
    const next = showing()
    return next.drink !== was.drink || next.vessel !== was.vessel
  }
  const handTo = (next: GlassHand): void => {
    // To or from under the pointer is a notice, quick; into the hand, a settle.
    const span = travel(next === 'hover' || hand === 'hover' ? MOTION.state : MOTION.settle)
    hand = next
    aim(motion.lift, GLASS_POSES[next].lift, now, span)
    aim(motion.lean, GLASS_POSES[next].lean, now, span)
    show()
  }
  const press = (): DecorAsk | void => {
    if (gone) return
    if (travel(MOTION.settle) > 0) clinkAt = now
    show()
    return 'use'
  }

  /** Read where it stands, its look and its tier again, and stand as they
   *  say. Taken off the shelf it rights itself; put back, it tips toward the
   *  viewer again; before its first step, it is already there. */
  let stepped = false
  const reread = (): void => {
    const next = placementOf(scene, support)
    if (next.look === placement.look && next.tier === placement.tier && next.waiting === placement.waiting) return
    if (next.waiting !== placement.waiting) {
      if (stepped) aim(motion.tip, selfTip(next), now, travel(MOTION.settle))
      else motion.tip = held(selfTip(next), EASE.arrive)
    }
    placement = next
    remake(false)
  }
  const stopScene = scene?.watch(() => { if (!gone) reread() })
  ready = true

  const acts: readonly DecorAct[] = Object.freeze([
    Object.freeze({ key: GLASS_KEYS.pour, label: glassEnglish(GLASS_KEYS.pour), run: (): DecorAsk | void => press() }),
  ])

  const instance: GlassInstance = {
    node,
    get extent() { return built.extent },
    rest: GLASS_REST,
    portable: true,
    acts,
    // The drink, near: a little lower than it rests, so its light shows through the wall.
    get places() {
      const { shape } = built, high = heightOf(shape)
      return { [GLASS_NAME]: { at: { x: 0, y: 0, z: 0 }, turn: { yaw: GLASS_REST.yaw, pitch: GLASS_REST.pitch - 0.35 }, across: Math.max(widestOf(shape) * 2, high) * 1.3 } }
    },
    get shown() { return built.shown },
    // Its own props with the drink the entry chose laid over them, so a
    // frame that makes it again (a still) makes it as it stands.
    get showing(): GlassProps { return { drink: built.shown.drink, vessel: props.vessel } },
    get hand() { return hand },
    get level() { return valueOf(motion.level, now) },
    get waiting() { return placement.waiting },
    get textureBytes() { return built.textureBytes },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      // A frame may stand it after making it without saying so (a still's
      // second cast is made, then stood on the shelf, and never told): where
      // it stands is read again on every step, which costs a comparison.
      reread()
      stepped = true
      show()
    },

    tap: (): DecorAsk | void => press(),

    hovered(on: boolean): void {
      if (gone || hand === 'carried') return
      handTo(on ? 'hover' : 'rest')
    },

    carried(on: boolean): void {
      if (gone) return
      handTo(on ? 'carried' : 'rest')
    },

    set(next: Partial<GlassProps>): void {
      if (gone) return
      const was = props
      const before = built.shown
      // Only the fields given change; a value its field refuses changes nothing.
      const read = decorProps(GLASS_SCHEMA, next)
      const refused = new Set(read.refused.map(refusal => refusal.field))
      const given: object = next && typeof next === 'object' ? next : {}
      const pick = <K extends keyof GlassProps>(field: K): GlassProps[K] =>
        Object.hasOwn(given, field) && !refused.has(field) && !refused.has('') ? read.props[field] : was[field]
      props = { drink: pick('drink'), vessel: pick('vessel') }
      if (changedFrom(before)) remake(true)
      else show()
    },

    dispose(): void {
      if (gone) return
      gone = true
      stopScene?.()
      stopFollowing()
      try { teardown(built) } finally {
        try { node.destroy({ children: true }) } catch { /* already gone */ }
      }
    },
  }
  show()
  return instance
}

// ── the artifact ──────────────────────────────────────────────────────

export const glassDecor: DecorArtifactV2<typeof GLASS_SCHEMA> & { readonly aspect: typeof GLASS_ASPECT } = Object.freeze({
  name: GLASS_NAME,
  label: glassEnglish(GLASS_KEYS.label),
  labelKey: GLASS_KEYS.label,
  hint: glassEnglish(GLASS_KEYS.hint),
  hintKey: GLASS_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M28 26 L72 26 L67 76 L33 76 Z M34 32 L35.5 48 L64.5 48 L66 32 Z' },
  ],
  aspect: GLASS_ASPECT,
  role: 'prop' as const,
  schema: GLASS_SCHEMA,
  // Its picture for the wall: at rest, after anything it was told has poured.
  still: Object.freeze({ at: 1 }),
  make: (context: DecorContext, props?: GlassProps) => makeGlass(context, props),
})
