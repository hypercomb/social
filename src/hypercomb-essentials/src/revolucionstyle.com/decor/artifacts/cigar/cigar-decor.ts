// revolucionstyle.com/decor/artifacts/cigar/cigar-decor.ts
//
// THE CIGAR — one artifact (W1-21).
//
// A lit cigar beside the journal's header, life size in its own units (one
// unit is a centimetre): a wrapper leaf wound on in a spiral, a cap, the
// Hypercomb band and the narrow Revolución band under it, a burn line, a long
// FLAT-ENDED ash ringed like coins, and smoke that leaves as one thin line and
// is carried across the header by a slow draft, never down onto the sheet.
//
// It is the cigar of THIS smoke. What it varies by (its props, CT1):
//
//   vitola  its shape and size, one of the twelve the vitola seal names
//   shade   its wrapper, one of the nine leaf shades the wrapper seal names
//   band    the word on its main band (HYPERCOMB unless a tile says otherwise)
//   lit     whether it is lit (W3-R11): lit, it is part smoked, with its
//           ash, its ember and its smoke; not lit, it is a whole cigar, its
//           foot cut flat, as it lies in a humidor
//   smoke   which way its smoke goes: across the header, or up and back over
//           its own length where it stands alone (D-54)
//   maker   whose band it wears (W3-R11): with a maker named, its band is
//           that maker's, printed with the maker's name (the band part's
//           maker band) and no second band; with none, the house's two
//
// ONE CIGAR, ONE FORM, ONE BAND (W3-R11). Its vitola and its shade are the
// cigar form's (revolucionstyle.com/cigar/cigar-form.ts): the one size table
// and the one outline every cigar of the journal is drawn from, so the
// humidor's cigars and its chart, the flat pages and this cigar agree to the
// millimetre (cigar-shapes.ts). Its bands are the band part's
// (decor/kit/parts/band): the house's two bands and a maker's, painted there
// and nowhere else.
//
// IT IS HELD AS WELL AS IT STANDS (contract v5, seats). A holder lays it in
// a seat: the humidor asks for it whole, by its vitola, shade and maker, in
// a seat of its box; the ashtray takes the cigar of this smoke in a rest.
// In a seat it lies as it was laid there (no slide beside a header, no
// tilt of its own) and, asked for by a seat, it shows what it was asked
// with, never the entry's cigar (kit/scene.ts `seat`). In a seat it casts
// NO SHADOW OF ITS OWN: what holds it lays the shadow under what it holds
// (kit/decor.ts `seated`: "a shadow under it"), on its own floor, where the
// cigar cannot know it is (the humidor's cedar, under a cigar it lifts out
// of the row and turns to face the eye; the ashtray's rest). Whole, it takes
// exactly the form's room (`cigarExtent`), so a holder that gives it a room
// of the form's measure holds it to scale.
//
// Its tile's settings hand these to `make` and to `set` (the scene reads them
// with kit/settings/decor-settings.ts). The ENTRY says which cigar was smoked,
// and that wins where it says anything: when the entry's cigar, or the vitola
// or wrapper set down on the page, changes, the cigar is shown again as that
// one without being made again (cigar-chosen.ts).
//
// IT TAKES ON THE EXPERIENCE (D-54; the owner: "it has to be taking on the
// attributes of the person's experience, dynamically"). Everything else the
// entry tells changes this one cigar too: its cut, its burn line, how it was
// lit, how it drew, its strength, its flavours, its moment, its minutes, its
// maker and its marks. Which answer does what is data (cigar-told.json, read
// by cigar-told.ts); this file draws the numbers. A shape or a picture is
// made again only when its own numbers change; the rest (smoke, ember, its own
// light, the gilt) eases over about a second. One answer given or taken off
// is noticed: it takes a puff by itself. Many at once is another entry's
// cigar, which simply is that cigar. Told nothing, it is as it comes.
//
// ITS SMOKE GOES ONE OF TWO WAYS (`smoke`). `across`, beside the header, as
// above. `up`, standing alone in a shallow wide band: it climbs from the
// ember and curls back over the cigar's own length, in sheets (cigar-veil.ts).
//
// RELIT FOR DAYLIGHT. It has no light of its own but the ember's: the room
// lights it. Its materials are the kit's (look/materials.ts), on the road the
// device can take: the wrapper is the kit's LEAF in the chosen shade, with the
// lap, the cap and the burn painted over it; the bands are the kit's PAPER
// with their own printed artwork; the ash is painted from the ash tints on
// the same matte paper recipe (the kit has no ash preset). Every colour is the
// look's.
//
// A PRESS means something:
//   on the ash      the ash drops off, the cherry shows, and a new ash grows
//   anywhere else   a draw: the ember flares and a thicker breath of smoke
//                   follows it a moment later; and, standing in the room
//                   (not in a seat), the press asks which cigar it is
//                   (`use`): the scene offers its depth, the humidor's
//                   drawer of cigars, in place beside it, and the cigar
//                   chosen is the one it shows from then on
//
// Both are also NAMED (`acts`), each with its own words, so a route with no
// pointer behind it (the keys, an assistive tool) can offer "take a puff"
// and "knock off the ash" as two things to do, and do either without having
// to land a press on the ash. Until the contract carries named acts (a CT1
// note of W1-21), they are the cigar's own.
//
// With less motion asked for (`DecorScene.calm`) the smoke is made and then
// holds still at the ember (carried with it, never left behind in the room,
// when the frame stands the cigar elsewhere), the ember glows without
// flickering, and the ash that is knocked off is simply gone.
//
// BESIDE THE HEADER (W2-DESK, from Milestone 1: it stood 2.3 header sizes off
// the words, 82 px at 1440 wide). Where a header stands level with it and to
// its right, the cigar lays its lit end an eighth of the header's height
// short of the header's box (`CIGAR_BESIDE`), so with the header's own
// margin the air between the ash and the first letter is about half a
// letter's height, and it turns about that end as it sways: the ash stays by
// the words and the head swings. It reads where the header is drawn
// (`DecorScene.headerSpan`) each step, never past its own room on the right,
// so a longer title steps it left and a shorter one brings it in. While it
// is carried, and with no header beside it, it lies in the middle of its
// room as before.
//
// STANDING IN THE ROOM IT RESTS, SO IT CASTS A CONTACT SHADOW (Milestone 1
// measured none under it in any still): the look's `contact` elevation (look/light.ts
// `makeContactShadow`), as long as the cigar and as wide, laid a little
// behind it in its own frame so nothing of the cigar is ever behind it, and
// moved each step so its middle lies straight under the cigar's middle
// wherever the frame stands it and however it is turned. Asked a little
// longer than the cigar, so it does not stop short of the ends.
//
// The cigar lies along its own X axis, head at -X, lit foot at +X.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import { decorDefaults, decorProps, type DecorArtifactV2, type DecorAsk, type DecorContext, type DecorInstance, type DecorPropsOf, type DecorPropsSchema } from '../../kit/decor.js'
import { blankCanvas, canvasTexture, type Ctx2D, type PaintCanvas } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import { spend, whole, type Spread } from '../../kit/spread.js'
import { lathe, ringNoise, type LatheArrays } from '../../kit/lathe.js'
import { HOUSE_BAND_PICTURE, bandPrint, paintHiveBand, paintMakerBandWrapped, paintSecondBand } from '../../kit/parts/band/band.js'
import { BURN_TINT, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, flavourHue, luminance, mix, toNumber, type Hex, type Look, type Tier } from '../../look/journal-look.js'
import { makeContactShadow, shadowFall } from '../../look/light.js'
import {
  MATERIAL_MAP_SIZE, MATERIAL_PRESETS, makeMaterial, materialSupport, spreadLeafMaps, spreadNormalMap,
  type MadeMaterial, type MaterialLent, type MaterialSupport,
} from '../../look/materials.js'
import { followChosenCigar, type CigarChosen } from './cigar-chosen.js'
import {
  BURN_PROUD, BURN_RELIGHTS, TurnedSurface, burnBack, burnLine, charStrip, deadLine, layChar, layLeaf, leafStrip, lineRound, worn, type CharWidths,
} from './cigar-burn.js'
import { cigarPlaces } from './cigar-places.js'
import { SmokeVeil } from './cigar-veil.js'
import { paintAsh, paintChar, paintCherry, paintCutFace, paintFire, paintFootFace, paintGilt, paintHalo, paintPores, paintSmoke, paintStrands, paintWrapper, tileOf } from './cigar-paint.js'
import {
  CIGAR_DEFAULT_SHADE, CIGAR_DEFAULT_VITOLA, CIGAR_SEGMENTS, CIGAR_SHADES, CIGAR_VITOLAS,
  ASH_SIDE, ashGrain, ashGrooves, ashProfile, ashSurface, bandProfile, bodyProfile, bodyV, cherryProfile, cigarExtent, cigarMeasure, coreProfile,
  cutArrays, cutProfile, footArrays, leafSurface, pressCut, radiusAt,
  type CigarMeasure, type CigarShade, type CigarVitola,
} from './cigar-shapes.js'
import { Pictures, type Picture, type PictureKind, type PictureSize } from './cigar-pictures.js'
import { CIGAR_SMOKE, CigarSmoke, SMOKE_STRANDS, smokeBound, smokeCapacity, type SmokeMote } from './cigar-smoke.js'
import { CIGAR_UNTOLD, CIGAR_WHEN_WORD, type CigarTold } from './cigar-told.js'
import { en as ENGLISH } from './words/words.json'

// ── what it varies by ─────────────────────────────────────────────────

/** The longest word the main band carries: a strip either side of the seal. */
export const CIGAR_BAND_MAX = 14

/** The band's word when nobody says otherwise: the Hypercomb band, as it was
 *  on 2026-12-05 (D-7). */
export const CIGAR_BAND_WORD = 'HYPERCOMB'

/** The longest maker's name its band is printed with: as long as the band
 *  part's own maker band takes. */
export const CIGAR_MAKER_MAX = 60

export const CIGAR_SCHEMA = {
  vitola: { kind: 'choice', default: CIGAR_DEFAULT_VITOLA, options: CIGAR_VITOLAS },
  shade: { kind: 'choice', default: CIGAR_DEFAULT_SHADE, options: CIGAR_SHADES },
  band: { kind: 'text', default: CIGAR_BAND_WORD, max: CIGAR_BAND_MAX },
  lit: { kind: 'flag', default: true },
  maker: { kind: 'text', default: '', max: CIGAR_MAKER_MAX, oneLine: true, cut: true },
  smoke: { kind: 'choice', default: 'across', options: ['across', 'up'] },
} as const satisfies DecorPropsSchema

export type CigarProps = DecorPropsOf<typeof CIGAR_SCHEMA>

/** Every key the cigar says, in its own fragment (words/words.json). */
export const CIGAR_KEYS = Object.freeze({
  label: 'journal.cigar.label',
  short: 'journal.cigar.short',
  hint: 'journal.cigar.hint',
  draw: 'journal.cigar.draw',
  knock: 'journal.cigar.knock',
  choose: 'journal.cigar.choose',
} as const)

/** The English of a key, from the cigar's own fragment. */
const english = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** One thing a press on the cigar does, by name: what a route with no
 *  pointer behind it offers, and does, without landing a press on a part. */
export interface CigarAct {
  /** Its words, under `journal.cigar.`. */
  readonly key: string
  /** Its English, from the cigar's own fragment. */
  readonly label: string
  /** Whether it can be done now: it is lit, and there is ash enough to knock off. */
  ready(): boolean
  /** Do it, as a press on the part it belongs to would, and answer what
   *  that press asks of the frame, if anything. */
  run(): DecorAsk | void
}

/** What the cigar shows now. */
export type CigarShowing = {
  readonly vitola: CigarVitola
  readonly shade: CigarShade
  readonly band: string
  readonly lit: boolean
  readonly maker: string
  /** Said only where its smoke climbs: the frame makes the cigar again from
   *  what it shows, and what is not said there is as it comes. */
  readonly smoke?: 'up'
}

/** The cigar made, as a scene and a spec see it: what it shows now. */
export interface CigarInstance extends DecorInstance<CigarProps> {
  /** What a press does, named: take a puff, then knock off the ash. */
  readonly acts: readonly CigarAct[]
  /** What it shows: its props, with the entry's choice over them. */
  readonly showing: CigarShowing
  /** Its measure as it stands. */
  readonly measure: CigarMeasure
  /** Whether its smoke is holding still. */
  readonly calm: boolean
  /** The smoke, as numbers. */
  readonly smoke: CigarSmoke
  /** Shown as other props, without being made again: the cigar has one. */
  set(props: Partial<CigarProps>): void
}

// ── its measure ───────────────────────────────────────────────────────

/** How wide the wrapper's picture is painted, by tier: the kit's leaf tile
 *  laid twice round. Its height follows the roll's length. */
const LEAF_WIDE: Readonly<Record<Tier, number>> = { high: 512, mid: 384, low: 256 }
/** How wide each band's picture is painted, by tier. */
const BAND_WIDE: Readonly<Record<Tier, number>> = { high: 1024, mid: 768, low: 512 }
/** How wide the ash's picture is painted, by tier. */
const ASH_WIDE: Readonly<Record<Tier, number>> = { high: 512, mid: 256, low: 256 }
/** How wide the char's picture is painted, by tier, and how tall. */
const CHAR_WIDE: Readonly<Record<Tier, number>> = { high: 1024, mid: 768, low: 512 }
/** How tall beside its width. */
const CHAR_TALL = 1 / 8
/** Seen near (D-57), the same pictures finer, by tier: how wide each is then
 *  painted. Kept a while once it is seen from further off: one looked at
 *  closely is soon looked at closely again. */
const FINE = Object.freeze({
  leaf: { high: 1536, mid: 1024, low: 512 }, band: { high: 2048, mid: 1536, low: 1024 }, char: { high: 2048, mid: 1536, low: 1024 },
  ash: { high: 1024, mid: 768, low: 512 }, foot: { high: 768, mid: 512, low: 256 }, tile: { high: 512, mid: 512, low: 256 },
} as const satisfies Record<string, Readonly<Record<Tier, number>>>)
/** How many of the screen's own pixels a centimetre is when it is near enough
 *  for them, how few when it is not, and how long it must have stood so. */
const FINE_FROM = 125, FINE_UNTIL = 85, FINE_AFTER = 0.12
/** How many seconds from the last time it was near its finer pictures are kept. */
const FINE_KEPT = 20
/** How many milliseconds of a frame go to painting what it wears next. */
const PAINT_MS = 5
/** How often its smoke is stepped while it is seen small, in seconds: half as often as it is drawn. */
const SMOKE_EVERY = 1 / 30
/** How many columns the burn is laid in to each of the leaf's own round the
 *  roll: a tooth's side is one of them wide. */
const BURN_FINER = 4
/** How many columns either way a line's teeth are worn off over, as a part of the way round. */
const WORN = 0.022
/** How wide a whole cigar's cut foot is painted, by tier: a face a couple
 *  of centimetres across. */
const FOOT_WIDE: Readonly<Record<Tier, number>> = { high: 256, mid: 256, low: 128 }

/** The tier a cigar made in a seat is painted at: the least. It is asked
 *  for by what holds it, one of several (an open humidor lays five), each
 *  seen small inside it: at a size down, five came to 28 MB of pictures, as
 *  much as half the whole scene's (CT10: 48 MB); at the least, under half
 *  that, and still finer than it is drawn. */
const SEATED_TIER: Tier = 'low'

/** How far round the bands are turned, so the seal faces the viewer. */
const BAND_TURN = -Math.PI * 0.5
/** The foot rides a little higher than the head, as a cigar rests on its
 *  own. In a seat it lies as it was laid. */
const TILT = 0.05
/** How short a new ash is, and the seconds it takes to grow back. */
const ASH_SHORT = 0.06
const ASH_GROW = 48
/** Where the lit end lies beside a header, in the header's own height:
 *  `air` short of the header's box (its margin adds about as much again
 *  before the first letter), and never closer to its own room's right edge
 *  than `margin` of a centimetre. How far it may be stepped either way,
 *  at most, as a part of its own length. */
export const CIGAR_BESIDE = Object.freeze({ air: 0.12, margin: 0.15, most: 0.5 })

/** How far behind its own axis the cigar's shadow lies, in its radii: past
 *  the ember's ring and the ash, so nothing of the cigar is behind it. */
const SHADOW_BEHIND = 1.12

/** Steps of burning (a sixtieth of a second each) before anyone looks: as
 *  long as the longest-lived mote lives, so the plume is already all the
 *  way across, and a calm cigar holds a whole plume, not half of one. */
export const CIGAR_WARM_STEPS = Math.ceil(CIGAR_SMOKE.life * 1.25 * 60)

/** The numbers that are eased, never drawn as a shape or a picture. */
const EASED = ['much', 'wide', 'thick', 'ember', 'deep', 'air', 'dim', 'gilt'] as const
/** How quickly: all but there in a second. */
const EASE_RATE = 3.6
/** How it is held to be seen, by which way its smoke goes: round to its lit
 *  end, or, once it is told how it was cut, round to its head. Standing
 *  alone it lies all but level then, its head no lower than its foot. */
const POSE = Object.freeze({
  across: { yaw: 0.5, cut: -0.42, pitch: 0.2, sway: 0.42, level: TILT },
  up: { yaw: 0.34, cut: -0.46, pitch: 0.16, sway: 0.16, level: -0.06 },
} as const)
/** Its own light: how many soft lights lie along behind it, and how strong
 *  the lamp over it is at its fullest. */
const AURA_MOTES = 7
const LAMP = 40
/** How finely the leaf's own skin is painted. */
const PORES = 256
/** How many small lights run along the gilt of a band well liked. */
const GLINTS = 2

/** The tallest the wrapper's picture is drawn: the roll's length round it. */
function leafHeight(width: number, measure: CigarMeasure, profile: readonly { x: number; r: number }[], most = 2048): number {
  let arc = 0
  for (let i = 1; i < profile.length; i++) arc += Math.hypot(profile[i].x - profile[i - 1].x, profile[i].r - profile[i - 1].r)
  const around = 2 * Math.PI * measure.radius
  return Math.max(64, Math.min(most, Math.round(width * (arc / around))))
}

/** The fire of a lit cigar: its ash, its ember, its cherry, their glow and
 *  its smoke's cloud. */
interface Fire {
  readonly grooves: ReturnType<typeof ashGrooves>
  readonly ash: P.Mesh3D
  /** The ash on under the leaf, seen where leaf has burnt away. */
  readonly core: P.Mesh3D
  readonly fallen: P.Mesh3D
  readonly emberMat: P.Material3D
  /** The leaf's last, to the line, and the char and the ember along it. */
  readonly leafEnd: Strip
  readonly ember: Strip
  readonly deadMat: P.Material3D
  /** A dead line for each time it was lit again, made when it is. */
  readonly dead: Strip[]
  readonly cherryMat: P.Material3D
  readonly cherry: P.Mesh3D
  readonly glow: P.PointLight
  readonly haloTexture: Texture
  readonly halo: P.ParticleContainer3D
  readonly haloTint: number
  readonly cloud: P.ParticleContainer3D
  /** The smoke of a cigar standing alone, made the first time one does. */
  veil: Film | null
}

/** A picture on a canvas of its own. */
interface Sheet extends Picture { readonly surface: PaintCanvas; readonly texture: Texture }
/** The leaf in its shade, painted for the roll as it is turned. */
interface Leaf extends Picture { readonly material: P.BaseMaterial3D }
/** A band: its paper, and the same lit where it is gilt, made the first time a mark is told. */
interface Band {
  readonly plain: PictureKind<Sheet>
  readonly gilt: PictureKind<Sheet>
  material: P.BaseMaterial3D | null
  shining: P.Material3D | null
  /** What the one and the other show now. */
  words: string
  shone: string
}

/** A strip laid along the burn line, laid again as the line moves. */
interface Strip {
  readonly mesh: P.Mesh3D
  readonly arrays: LatheArrays
  readonly geometry: P.Geometry3D
}

/** The film its smoke is drawn on: what it is written into, point by point. */
interface Film { readonly mesh: P.Mesh3D; readonly geometry: P.Geometry3D; readonly positions: Float32Array; readonly colors: Float32Array; readonly uvs: Float32Array }

/** How many pixels a centimetre is at which the thread of fire is seen as it is. */
const NEAR_ENOUGH = 100

/** How it burns: the line and the dead ones behind it, and how wide its char is. */
interface Burning { readonly line: Float32Array; readonly dead: readonly Float32Array[]; char: number; sear: number; flare: number; relit: number }
const BURN_WIDTHS = ['char', 'sear', 'flare', 'relit'] as const

// ── the artifact ──────────────────────────────────────────────────────

function makeCigar(context: DecorContext, given?: CigarProps): CigarInstance {
  const { pixi, p3d, scene } = context
  const lent = context as unknown as MaterialLent
  // Made in a seat (asked for by a holder), it is seen small: the least tier.
  const tier: Tier = scene?.seat ? SEATED_TIER : scene?.tier ?? 'high'
  const segments = CIGAR_SEGMENTS[tier]
  const support: MaterialSupport = materialSupport(lent)
  const lookNow = (): Look => scene?.look ?? LOOK

  let look = lookNow()
  let calm = !!scene?.calm
  let props: CigarProps = { ...decorDefaults(CIGAR_SCHEMA), ...decorProps(CIGAR_SCHEMA, given ?? {}).props }
  let chosen: CigarChosen = {}
  let told: CigarTold = CIGAR_UNTOLD
  const showingNow = (): CigarShowing => ({
    vitola: chosen.vitola ?? props.vitola, shade: chosen.shade ?? props.shade, band: props.band, lit: props.lit, maker: told.maker || props.maker,
    ...(props.smoke === 'up' ? { smoke: props.smoke } : {}),
  })
  /** Whether it lies in a seat of another now: it lies as it was laid. */
  const seated = (): boolean => !!scene?.seat

  /** What lives as long as the cigar does. */
  const owned = new Owned()
  /** What one vitola made: let go when another is shown. */
  let shapes = new Owned()
  let disposed = false

  const node = new p3d.Container3D()
  const rest = new p3d.Container3D({ parent: node })
  rest.rotation.z = seated() ? 0 : TILT
  /** How much higher it holds its foot, standing: level once its head is what is shown. */
  const tilt = (): number => (cutNow(props.lit) ? POSE[props.smoke].level : TILT)

  const canvas = (w: number, h: number): PaintCanvas => blankCanvas(w, h)
  const texture = (surface: PaintCanvas, repeat = true): Texture => canvasTexture({ pixi }, surface.canvas, { repeat })
  const geometry = (arrays: LatheArrays, into: Owned): P.Geometry3D => into.thing(new p3d.Geometry3D(arrays))
  // Every mesh is made on this, and given its own shape at once (`turn`).
  const nothing = geometry(lathe([{ x: 0, r: 0 }, { x: 0.001, r: 0 }], 3), owned)
  const mesh = (material: P.BaseMaterial3D, parent: P.Container3D): P.Mesh3D =>
    new p3d.Mesh3D({
      geometry: nothing, material, parent,
      castShadow: false, receiveShadow: false,
      eventMode: 'static', hitVolume: 'geometry',
    })

  // ── the kit's materials ──
  // The bands and the ash are the kit's paper: matte, a faint sheen, a
  // fibre in its relief. Each wears its own picture over the recipe, so of
  // the paper only its relief is seen, and that is painted a size down: a
  // band is a few centimetres round.
  const paperTier: Tier = tier === 'high' ? 'mid' : tier
  const paper: MadeMaterial = owned.thing(makeMaterial(lent, 'paper', { tint: 'sheet', tier: paperTier, support }))
  const onPaper = (picture: Texture, uv?: InstanceType<typeof pixi.Matrix>): P.BaseMaterial3D =>
    owned.thing(paper.material.clone({ baseColor: toNumber(MAP_DATA.full), baseColorTexture: picture, uvTransform: uv ?? new pixi.Matrix() } as P.BaseMaterial3DOptions))
  // Lettering reads the way the band is wound: left to right, head up.
  const mirror = (): InstanceType<typeof pixi.Matrix> => new pixi.Matrix(-1, 0, 0, 1, 1, 0)

  // ── what it wears ──
  const wideOf = (name: Exclude<keyof typeof FINE, 'tile'>, size: PictureSize): number =>
    Math.min(size === 'fine' ? FINE[name][tier] : { leaf: LEAF_WIDE, band: BAND_WIDE, char: CHAR_WIDE, ash: ASH_WIDE, foot: FOOT_WIDE }[name][tier], support.maxTextureSize)
  const sheet = (w: number, h: number, repeat = true): Sheet => {
    const surface = canvas(w, h), picture = texture(surface, repeat)
    return { surface, texture: picture, release: () => { picture.destroy(true) } }
  }
  /** Put a picture on a material that is worn already. */
  const put = (material: P.BaseMaterial3D | null, slot: 'baseColor' | 'emissive', { texture: picture }: Sheet): void => {
    const slots = material?.textures as Record<string, Texture> | undefined
    if (slots) slots[slot] = picture
  }
  /** Counted up when the room's look changes: every picture is painted toward it. */
  let looks = 0

  // ── the bands: the band part's ──
  const { hive: HIVE, second: SECOND } = HOUSE_BAND_PICTURE
  const band = mesh(paper.material, rest)
  const second = mesh(paper.material, rest)
  // The seal faces whoever is looking, not the table.
  band.rotation.x = BAND_TURN
  second.rotation.x = BAND_TURN
  /** Whether the bands shine now. */
  let shines = false
  /** A band of the words `words` says ('' none now), as tall beside its width as `tall`. */
  const bandOf = (tall: number, words: () => string, paint: (ctx: Ctx2D, W: number, H: number) => void): Band => {
    const one: Band = { material: null, shining: null, words: '', shone: '', plain: {
      key: words,
      * paint(size) {
        const W = wideOf('band', size), made = sheet(W, Math.round(W * tall))
        paint(made.surface.ctx, W, Math.round(W * tall))
        return made
      },
      wear(made) {
        one.words = words()
        if (one.material) put(one.material, 'baseColor', made)
        else one.material = onPaper(made.texture, mirror())
        put(one.shining, 'baseColor', made)
        wearBands()
      },
    }, gilt: {
      // The gold catches the light as well as the smoke was liked: a picture
      // of only what is gilt, lit from the band itself.
      key: () => (shines ? words() : ''),
      * paint() {
        const from = (pictures.worn(one.plain) as Sheet).surface, { width, height } = from.canvas, made = sheet(width, height)
        yield* paintGilt(from.ctx, made.surface.ctx, width, height)
        return made
      },
      wear(made) {
        one.shone = words()
        if (one.shining) put(one.shining, 'emissive', made)
        else one.shining = owned.thing(one.material!.clone({ emissive: { color: toNumber(MAP_DATA.full), strength: 0, texture: made.texture } } as P.BaseMaterial3DOptions)) as P.Material3D
        wearBands()
      },
    } }
    return one
  }
  const hiveBand = bandOf(HIVE.tall / HIVE.wide, () => showingNow().band, (ctx, W, H) => paintHiveBand(ctx, W, H, showingNow().band))
  const secondBand = bandOf(SECOND.tall / SECOND.wide, () => (showingNow().maker.trim() ? '' : 'second'), paintSecondBand)
  /** The maker's letters are drawn as much narrower as the picture is
   *  stretched round this cigar, so they stand upright once wound. */
  const squeezed = (): number => {
    const wide = measure.band.to - measure.band.from
    return (HIVE.wide / (2 * Math.PI * radiusAt(measure, (measure.band.from + measure.band.to) / 2))) / (HIVE.tall / wide)
  }
  const makerBand = bandOf(HIVE.tall / HIVE.wide, () => { const name = showingNow().maker.trim(); return name && `${name}|${squeezed().toFixed(4)}` }, (ctx, W, H) => {
    const name = showingNow().maker.trim()
    paintMakerBandWrapped(ctx, W, H, name, bandPrint(name), { squeeze: squeezed() })
  })
  const bands = [hiveBand, secondBand, makerBand]
  /** Its maker's band once it is painted, or the house's two. */
  const wearBands = (): void => {
    const named = !!showingNow().maker.trim() && !!makerBand.material
    const worn = (one: Band): P.BaseMaterial3D => (shines && one.shone === one.words ? one.shining : null) ?? one.material ?? paper.material
    second.visible = !named
    band.material = worn(named ? makerBand : hiveBand)
    second.material = worn(secondBand)
  }

  // ── the leaf ──
  const leafMesh = mesh(paper.material, rest)
  // A whole cigar's cut foot: a face of its own over the roll's end, matte
  // (the leaf's sheen would wash a face seen end on pale), shown only whole.
  const footMesh = mesh(paper.material, rest)
  footMesh.visible = false
  // What its cut opened at the head: made once it is told how it was cut.
  let cutMesh: P.Mesh3D | null = null

  // ── its shadow ──
  // Under the whole cigar, laid in the cigar's own frame a little behind it
  // (`SHADOW_BEHIND`) and moved each step so its middle lies straight
  // under the cigar's (`place`). Made for the vitola it shows, and only
  // while it stands in the room: in a seat, what holds it lays its shadow.
  const ground = new p3d.Container3D({ parent: node })
  ground.eventMode = 'none'
  let shadow: ReturnType<typeof makeContactShadow> | null = null

  // ── smoke, as numbers ──
  const smoke = new CigarSmoke(smokeCapacity(tier))
  const veil = new SmokeVeil(tier)
  smoke.lookAt(look)
  smoke.held = false

  // ── fire: made the first time it is lit, never for a whole cigar ──
  let fire: Fire | null = null
  const char = (): number => toNumber(mix(BURN_TINT.ash.char, look.shadow, 0.8))

  // ── shown as a vitola ──
  let measure = cigarMeasure(showingNow().vitola, showingNow().lit)
  /** Its measure as it is told to be: what it is on its way to while its shapes are turned. */
  const measured = (): CigarMeasure => cigarMeasure(showingNow().vitola, showingNow().lit, told.burnt ?? 0)
  /** The room it takes: the vitola's own, however far it has burned down, so
   *  a shorter cigar is seen shorter and never drawn larger to fill it. */
  let room = cigarExtent(measure)
  /** What its shapes were last turned for. */
  let shownShape = ''
  /** How it was cut, as shown: a whole cigar has not been. */
  const cutNow = (lit: boolean): CigarTold['cut'] => (lit ? told.cut : '')
  let profile = bodyProfile(measure, segments.rings)
  let vOf = bodyV(profile)

  /** Whether it is lit now. */
  const lit = (): boolean => !!fire && measure.lit

  // ── the burn ──
  const columns = segments.leaf * BURN_FINER
  const burning = (): Burning => ({
    line: new Float32Array(columns), dead: Array.from({ length: BURN_RELIGHTS }, () => new Float32Array(columns)), char: 1, sear: 1, flare: 1, relit: 0,
  })
  /** How it burns as it is shown, on its way to how it is told it burned. */
  const burnNow = burning(), burnTo = burning()
  const wornNow = new Float32Array(columns)
  /** The leaf and the ash as surfaces, and where the leaf's own shape stops and the strip goes on. */
  let onLeaf: TurnedSurface | null = null
  let onAsh: TurnedSurface | null = null
  let onCore: TurnedSurface | null = null
  let leafStops = 0

  /** Where along it the smoke leaves: the top of the burn line. */
  let mouthAt = 0

  /** The fire's shapes for a vitola, into what that vitola made. Put on when they are all turned. */
  function* shapeFire(one: Fire, measure: CigarMeasure, into: Owned): Spread<() => void> {
    const back = burnBack(measure.burn - measure.second.to)
    const cherry = geometry(lathe(cherryProfile(measure), Math.max(24, Math.round(segments.round * 0.6)), (x, angle, r) => r * (1 + 0.03 * ringNoise(x * 5, angle, 21))), into)
    const surface = ashSurface(measure, one.grooves)
    yield
    const ash = lathe(ashProfile(measure), segments.leaf, surface)
    yield
    const core = lathe(coreProfile(measure, back + 0.1), segments.leaf, surface)
    yield
    // The same picture both ways from where they meet, so its rings run on.
    for (let i = 0; i < core.uvs.length; i += 2) {
      const far = (-core.positions[(i / 2) * 3]! / measure.ash) % 2
      core.uvs[i + 1] = (far > 1 ? 2 - far : far) * ASH_SIDE * 0.96
    }
    // One picture serves every length of it: its side always ends where the picture's does.
    const side = measure.ash / (measure.ash + measure.radius)
    for (let i = 1; i < ash.uvs.length; i += 2) {
      const v = ash.uvs[i]!
      ash.uvs[i] = v < side ? (v / side) * ASH_SIDE : ASH_SIDE + ((v - side) / (1 - side)) * (1 - ASH_SIDE)
    }
    // A picture meets itself at its edges: its own start is never its end.
    for (const { uvs } of [ash, core]) for (let i = 1; i < uvs.length; i += 2) uvs[i] = Math.max(uvs[i]!, 1.5 / ASH_WIDE[tier])
    const ashShape = geometry(ash, into), coreShape = geometry(core, into)
    return () => {
      onAsh = new TurnedSurface(ash, segments.leaf, BURN_FINER, measure.burn)
      onCore = new TurnedSurface(core, segments.leaf, BURN_FINER, measure.burn)
      one.cherry.geometry = cherry
      one.ash.geometry = one.fallen.geometry = ashShape
      one.core.geometry = coreShape
      for (const at of [one.cherry, one.ash, one.core]) at.position.x = measure.burn
      aimBurn()
      easeBurn(1)
    }
  }

  /** How it is to burn, from what is told: its line, and each dead one behind it. */
  const aimBurn = (): void => {
    const free = measure.burn - measure.second.to
    lineRound(burnLine(free, told), columns, burnTo.line)
    const soft = worn(burnTo.line, Math.round(columns * WORN))
    for (let nth = 0; nth < Math.ceil(told.relit); nth++) deadLine(free, told, soft, nth + 1, burnTo.dead[nth])
    burnTo.char = told.char * told.soot ** 0.5
    burnTo.sear = told.sear * told.soot
    burnTo.flare = told.flare
    burnTo.relit = told.relit
  }

  /** Bring the burn `part` of the way to how it is to be, and lay what
   *  follows it again. Nothing is laid while nothing moves. */
  const easeBurn = (part: number): void => {
    let far = 0
    for (const width of BURN_WIDTHS) far = Math.max(far, Math.abs(burnTo[width] - burnNow[width]) * 0.05)
    for (let j = 0; j < columns; j++) far = Math.max(far, Math.abs(burnTo.line[j]! - burnNow.line[j]!))
    if (far < 1e-6 && part < 1) return
    // All but there, it is there.
    const k = far < 0.002 ? 1 : part
    // A dead line shows where it is to be, and only widens there.
    for (let nth = 0; nth < BURN_RELIGHTS; nth++) if (burnNow.relit <= nth) burnNow.dead[nth]!.set(burnTo.dead[nth]!)
    for (const [now, to] of [[burnNow.line, burnTo.line], ...burnNow.dead.map((line, nth) => [line, burnTo.dead[nth]!])] as [Float32Array, Float32Array][]) {
      for (let j = 0; j < columns; j++) now[j]! += (to[j]! - now[j]!) * k
    }
    for (const width of BURN_WIDTHS) burnNow[width] += (burnTo[width] - burnNow[width]) * k
    layBurn()
  }

  /** Lay the leaf's last, the char and every dead line along the burn as it is shown. */
  const layBurn = (): void => {
    const one = fire
    if (!one || !onLeaf || !onAsh || !onCore) return
    const leaf = onLeaf, ash = onAsh, core = onCore, { burn } = measure
    const radius = radiusAt(measure, burn), least = measure.second.to + 0.05
    const under = (x: number, column: number): TurnedSurface => (x < burn ? core : ash).read(x, column)
    worn(burnNow.line, Math.round(columns * WORN), wornNow)
    layLeaf(one.leafEnd.arrays, leaf, burnNow.line, leafStops, burn)
    layChar(one.ember.arrays, leaf, under, burnNow.line, wornNow, burn, radius, least, burnNow, told.seed)
    for (let nth = 0; nth < BURN_RELIGHTS; nth++) {
      const shown = Math.min(1, burnNow.relit - nth)
      if (shown > 0.02) {
        const strip = one.dead[nth] ??= laid(charStrip(columns), one.deadMat)
        const wide: CharWidths = { char: burnNow.char * (0.85 - nth * 0.14) * shown, sear: burnNow.sear * (0.7 - nth * 0.12) * shown, flare: 1 }
        layChar(strip.arrays, leaf, under, burnNow.dead[nth]!, worn(burnNow.dead[nth]!, Math.round(columns * WORN)), burn, radius, least, wide, told.seed + nth * 389 + 71, true)
        lay(strip)
      }
      if (one.dead[nth]) one.dead[nth]!.mesh.visible = shown > 0.02 && measure.lit
    }
    lay(one.leafEnd)
    lay(one.ember)
    const own = burnNow.line[0]!
    mouthAt = burn + 0.04 + own
    let mean = 0
    for (const x of burnNow.line) mean += x / columns
    one.glow.position.set(burn + 0.2 + mean, radius * 1.6, 0.6)
  }

  /** A strip, on a mesh of its own. */
  const laid = (arrays: LatheArrays, material: P.BaseMaterial3D): Strip => {
    const made = owned.thing(new p3d.Geometry3D({ ...arrays, dynamic: true, quantizeNormals: false }))
    const part = mesh(material, rest)
    part.geometry = made
    return { mesh: part, arrays, geometry: made }
  }
  /** Show a strip as it was laid: written in place, within the leaf's own bounds. */
  const lay = ({ geometry: shown }: Strip): void => {
    const whole = leafMesh.geometry as unknown as { bounds3D?: unknown; boundsSphere?: unknown }
    Object.assign(shown, { ...(whole.bounds3D ? { bounds3D: whole.bounds3D } : {}), ...(whole.boundsSphere ? { boundsSphere: whole.boundsSphere } : {}) })
    const held = shown.attributes as Record<string, { buffer?: { update?(): void } }> | undefined
    for (const name of ['aPosition', 'aNormal', 'aUV']) held?.[name]?.buffer?.update?.()
  }

  /** Light it: the fire is made the first time. Its shapes are the vitola's. */
  const kindle = (): Fire => {
    if (fire) return fire
    const grooves = ashGrooves()
    // Every picture of it is put on when it is painted.
    const bare = owned.texture(texture(canvas(1, 1)))
    const ash = mesh(onPaper(bare), rest)
    // The piece that has just been knocked off, on its way down.
    const fallen = mesh(ash.material, rest)
    fallen.visible = false
    fallen.eventMode = 'none'
    const core = mesh(ash.material, rest)
    const deadMat = owned.thing(new p3d.Material3D({
      baseColor: toNumber(MAP_DATA.full), baseColorTexture: bare, alphaMode: 'blend', roughness: 1, specular: { factor: 0.2 },
    }))
    const emberMat = owned.thing(deadMat.clone({
      emissive: { color: toNumber(MAP_DATA.full), strength: 2, texture: bare },
    } as P.BaseMaterial3DOptions)) as P.Material3D
    const leafEnd = laid(leafStrip(columns), leafMesh.material), ember = laid(charStrip(columns), emberMat)
    ember.mesh.eventMode = 'none'
    const cherryCanvas = canvas(256, 128)
    paintCherry(cherryCanvas.ctx, 256, 128)
    const cherryMat = owned.thing(new p3d.Material3D({
      baseColor: char(),
      roughness: 1,
      emissive: { color: toNumber(MAP_DATA.full), strength: 2.5, texture: owned.texture(texture(cherryCanvas)) },
    }))
    const cherry = mesh(cherryMat, rest)
    const glow = new p3d.PointLight({ color: toNumber(BURN_TINT.ember.glow), intensity: 3, range: 9, parent: rest })
    // The air round the fire glows too: one soft light, always facing you. It
    // adds light, so on a light ground it is nearly gone, as it should be.
    const haloCanvas = canvas(64, 64)
    paintHalo(haloCanvas.ctx, 64)
    const haloTexture = owned.texture(texture(haloCanvas, false))
    const halo = new p3d.ParticleContainer3D({
      texture: haloTexture,
      capacity: 1 + GLINTS,
      blendMode: 'add',
      parent: node,
    })
    halo.eventMode = 'none'
    const smokeCanvas = canvas(128, 128)
    paintSmoke(smokeCanvas.ctx, 128)
    const cloud = new p3d.ParticleContainer3D({
      texture: owned.texture(texture(smokeCanvas, false)),
      capacity: smoke.capacity,
      blendMode: 'normal',
      parent: node,
    })
    cloud.eventMode = 'none'
    fire = {
      grooves, ash, core, fallen, emberMat, leafEnd, ember, deadMat, dead: [], cherryMat, cherry, glow, haloTexture, halo,
      haloTint: toNumber(mix(BURN_TINT.ember.glow, BURN_TINT.ember.deep, 0.4)), cloud, veil: null,
    }
    return fire
  }

  /** The char for the leaf that burnt, the thread of fire along it as it is told, and the ash. */
  const burnt: readonly PictureKind<Sheet>[] = [{
    key: () => (lit() ? `${showingNow().shade}|${looks}` : ''),
    * paint(size) {
      const wide = wideOf('char', size), made = sheet(wide, wide * CHAR_TALL)
      yield* paintChar(made.surface.ctx, wide, wide * CHAR_TALL, MATERIAL_TINT.leaf[showingNow().shade], look)
      return made
    },
    wear(made) { for (const part of [fire!.deadMat, fire!.emberMat]) put(part, 'baseColor', made) },
  }, {
    key: () => (lit() ? `${told.crisp}|${told.dead}|${told.flare}` : ''),
    * paint(size) {
      const wide = wideOf('char', size), made = sheet(wide, wide * CHAR_TALL)
      yield* paintFire(made.surface.ctx, wide, wide * CHAR_TALL, told)
      return made
    },
    wear(made) { put(fire!.emberMat, 'emissive', made) },
  }, {
    key: () => (lit() ? `${JSON.stringify(ashGrain(measure))}|${looks}` : ''),
    * paint(size) {
      const wide = wideOf('ash', size), made = sheet(wide, wide)
      yield* paintAsh(made.surface.ctx, wide, wide, ashGrain(measure), fire!.grooves, look)
      return made
    },
    wear(made) { put(fire!.ash.material, 'baseColor', made) },
  }]

  /** Show the fire, or put it out: a whole cigar has none. */
  const showFire = (lit: boolean): void => {
    if (!fire) return
    for (const part of [fire.ash, fire.core, fire.leafEnd.mesh, fire.ember.mesh, fire.cherry, fire.halo, fire.cloud] as P.Container3D[]) part.visible = lit
    for (const { mesh: part } of fire.dead) part.visible = lit
    if (!lit) {
      fire.fallen.visible = false
      fire.glow.intensity = 0
    }
  }

  /** Lay its shadow for the vitola shown, letting the last one go. In a
   *  seat it lays none: what holds it lays the shadow under it. */
  const castShadow = (): void => {
    shadow?.node.removeFromParent()
    shadow?.destroy()
    shadow = null
    if (seated()) return
    const length = measure.end - measure.head
    const across = radiusAt(measure, measure.burn) * 2
    // A little longer than the cigar: the kit's core is laid at most of the
    // footprint, so asked as long as the cigar it stops short of its ends.
    shadow = makeContactShadow(context, { look, fall: height => shadowFall(KEY_FROM, height) }, {
      width: (length - across * 0.4) / 0.72, depth: across, lift: across / 2, level: 'contact', round: true, tier,
    })
    shadow.node.rotation.z = tilt()
    ground.addChild(shadow.node)
  }

  /** Turn every shape for a vitola, lit or whole, as it is told it burned
   *  and was cut, and put them on together once they are all turned. */
  function* turn(shape: string): Spread {
    const { vitola, lit: burns } = showingNow(), next = new Owned()
    const cut = cutNow(burns)
    const turned = measured()
    let outline = bodyProfile(turned, segments.rings, burns ? BURN_PROUD : 0)
    if (cut) outline = cutProfile(turned, outline)
    const down = bodyV(outline)
    const body = lathe(outline, segments.leaf, leafSurface(turned, down))
    yield
    if (cut) pressCut(turned, cut, body)
    // Lit, its own shape stops where no line ever runs back to; the rest is laid along the line.
    let stop = outline.length - 1
    if (burns) while (stop > 1 && outline[stop]!.x > turned.burn - burnBack(turned.burn - turned.second.to) - 0.02) stop--
    const leaf = geometry({ ...body, indices: body.indices.slice(0, stop * segments.leaf * 6) }, next)
    const opened = cut ? geometry(cutArrays(turned, cut, segments.round), next) : nothing
    yield
    const foot = burns ? nothing : geometry(footArrays(turned, outline.at(-2)?.r ?? turned.radius, segments.leaf, leafSurface(turned, down)), next)
    const wound = [turned.band, turned.second].map(at => geometry(lathe(bandProfile(turned, at.from, at.to), segments.round), next))
    if (burns) kindle()
    const burnt = fire ? yield* shapeFire(fire, turned, next) : null

    measure = turned
    room = cigarExtent(cigarMeasure(vitola, burns))
    profile = outline
    vOf = down
    leafStops = outline[stop]!.x
    onLeaf = new TurnedSurface(body, segments.leaf, BURN_FINER)
    leafMesh.geometry = leaf
    if (cut) cutMesh ??= mesh(paper.material, rest)
    if (cutMesh) {
      cutMesh.visible = !!cut
      cutMesh.geometry = opened
    }
    // Hidden, it holds no shape that is let go: the renderer still reads it.
    footMesh.visible = !burns
    footMesh.geometry = foot
    band.geometry = wound[0]!
    second.geometry = wound[1]!
    showFire(burns)
    burnt?.()
    shapes.release()
    shapes = next
    shownShape = shape
    castShadow()
  }

  // ── the leaf's pictures ──
  /** The kit's leaf in each shade it has been shown in. */
  const kits = new Map<CigarShade, MadeMaterial>()
  const kitOf = (shade: CigarShade): MadeMaterial => {
    let kit = kits.get(shade)
    if (!kit) kits.set(shade, kit = owned.thing(makeMaterial(lent, 'leaf', { tint: shade, tier, support })))
    return kit
  }
  /** The leaf's tile and its relief, and seen near its pores, to be laid over the roll. */
  interface Tiles { readonly colour: PaintCanvas['canvas']; readonly bumps: PaintCanvas['canvas'] | null; readonly pores?: PaintCanvas['canvas']; readonly dents?: PaintCanvas['canvas'] }
  /** The fine ones, kept as long as the finer pictures are: none of what is told changes them. */
  let near: { readonly of: string; readonly tiles: Tiles } | null = null
  const nearOf = (shade: CigarShade): string => `${shade}|${looks}`
  function* tilesOf(shade: CigarShade, size: PictureSize): Spread<Tiles> {
    const of = nearOf(shade)
    if (size === 'fine' && near?.of === of) return near.tiles
    if (size === 'small') {
      // The kit's own pictures of the leaf, as numbers: read off what it made,
      // painted again only if they cannot be.
      const [colour, bumps] = kitOf(shade).textures.map(made => (made.source as { resource?: unknown } | undefined)?.resource)
      const side = colour instanceof Uint8Array ? Math.round(Math.sqrt(colour.length / 4)) : 0
      if (side && side * side * 4 === (colour as Uint8Array).length) {
        return { colour: tileOf(colour as Uint8Array, side, canvas), bumps: bumps instanceof Uint8Array ? tileOf(bumps, side, canvas) : null }
      }
    }
    const maps = yield* spreadLeafMaps(shade, Math.min(size === 'fine' ? FINE.tile[tier] : MATERIAL_MAP_SIZE[tier], support.maxTextureSize))
    const colour = tileOf(maps.albedo, maps.size, canvas)
    yield
    // As steep whatever the size it is painted at.
    const bumps = tier === 'low' ? null
      : tileOf(yield* spreadNormalMap(maps.relief, maps.size, MATERIAL_PRESETS.leaf.relief * Math.max(1, maps.size / MATERIAL_MAP_SIZE.high)), maps.size, canvas)
    if (size === 'small') return { colour, bumps }
    const skins = [canvas(PORES, PORES), canvas(PORES, PORES)] as const
    for (const [i, skin] of skins.entries()) if (!i || bumps) yield* paintPores(skin.ctx, PORES, MATERIAL_TINT.leaf[shade], look, !!i)
    const tiles: Tiles = { colour, bumps, pores: skins[0].canvas, dents: skins[1].canvas }
    near = { of, tiles }
    return tiles
  }

  /** The kit's leaf in a shade, laid round the roll with what only a rolled
   *  cigar has painted over it. */
  const wrapped: PictureKind<Leaf> = {
    key: () => JSON.stringify([shownShape, showingNow().shade, told.smudge, told.patch, told.toast, looks]),
    slow: () => near?.of !== nearOf(showingNow().shade),
    * paint(size) {
      const { shade } = showingNow(), base = MATERIAL_TINT.leaf[shade], next = new Owned()
      const kit = kitOf(shade)
      yield
      const { colour, bumps, pores, dents } = yield* tilesOf(shade, size)
      yield
      const wide = wideOf('leaf', size)
      const tall = leafHeight(wide, measure, profile, Math.min(support.maxTextureSize, size === 'fine' ? 4096 : 2048))
      const laid = canvas(wide, tall)
      yield* paintWrapper(laid.ctx, wide, tall, colour, measure, vOf, base, look, false, told, pores)
      const raised = bumps ? canvas(wide, tall) : null
      if (raised) yield* paintWrapper(raised.ctx, wide, tall, bumps!, measure, vOf, base, look, true, told, dents)
      const material = next.thing(kit.material.clone({
        baseColorTexture: next.texture(texture(laid)),
        ...(raised ? { normalTexture: next.texture(texture(raised)) } : {}),
        uvTransform: new pixi.Matrix(),
      } as P.BaseMaterial3DOptions))
      return { material, release: () => next.release() }
    },
    wear({ material }) {
      leafMesh.material = material
      if (fire) fire.leafEnd.mesh.material = material
    },
  }

  /** Its cut foot, whole, or its cut head, lit: the filler seen end on, matte. */
  const ends: PictureKind<Leaf> = {
    key: () => {
      const cut = cutNow(measure.lit)
      return measure.lit && !cut ? '' : [measure.lit ? cut === 'straight' ? 'cut' : 'pressed' : 'foot', showingNow().shade, looks].join('|')
    },
    * paint(size) {
      const side = wideOf('foot', size), face = canvas(side, side), next = new Owned(), base = MATERIAL_TINT.leaf[showingNow().shade]
      if (measure.lit) paintCutFace(face.ctx, side, base, look, told.cut !== 'straight')
      else paintFootFace(face.ctx, side, base, look)
      const material = next.thing(new p3d.PhongMaterial({
        baseColor: toNumber(MAP_DATA.full), baseColorTexture: next.texture(texture(face, false)),
        shininess: 6, specularStrength: 0.04, specularColor: toNumber(MAP_DATA.full),
      } as P.BaseMaterial3DOptions))
      return { material, release: () => next.release() }
    },
    wear({ material }) {
      footMesh.material = measure.lit ? paper.material : material
      if (cutMesh) cutMesh.material = measure.lit ? material : paper.material
    },
  }

  const pictures = new Pictures([wrapped, ends, ...burnt, ...bands.flatMap(one => [one.plain, one.gilt])] as PictureKind[])

  let seen = 0, stayed = 0, away = 0
  /** Seen near and standing there, it wears its finer pictures; seen from
   *  far again, the ones it wore. */
  const comeNear = (seconds: number): void => {
    const now = seated() ? 0 : (scene?.pixelsPerUnit ?? 0) * Math.min(tier === 'high' ? 2 : tier === 'mid' ? 1.5 : 1, globalThis.devicePixelRatio || 1)
    stayed = Math.abs(now - seen) <= seen * 0.004 ? stayed + seconds : 0
    seen = now
    const fine = pictures.size === 'fine'
    if (stayed >= FINE_AFTER) pictures.size = now > (fine ? FINE_UNTIL : FINE_FROM) ? 'fine' : 'small'
    away = fine ? 0 : away + seconds
    if (away < FINE_KEPT) return
    pictures.spare()
    near = null
  }

  /** Show what is chosen and told over the props: its shapes turned at once
   *  if their own numbers changed, its pictures as they are painted, or
   *  `now`, before anyone has looked. */
  let turning: Spread | null = null
  const show = (now = false): void => {
    stale = false
    if (disposed) return
    const want = showingNow()
    const shape = JSON.stringify([want.vitola, want.lit, told.burnt, cutNow(want.lit)])
    turning = shape === shownShape ? null : turn(shape)
    if (!turning) aimBurn()
    if (now) paint(Infinity)
    wearBands()
  }
  /** Bring it nearer what it is to show, for `ms` milliseconds: its shapes, then what they wear. */
  const paint = (ms: number): void => {
    if (ms === Infinity) {
      if (turning) whole(turning)
      turning = null
      pictures.whole()
    } else if (!turning) pictures.step(ms)
    else if (spend(turning, ms)) turning = null
  }
  /** Told something it does not show yet: answers often come several at
   *  once, so it is turned once, when it is next stepped. */
  let stale = false
  show(true)

  // ── state ──
  /** How much ash there is, 0..1 of a full one. */
  let ashLength = 1
  /** 0 a resting ember, 1 a hard draw. */
  let heat = 0
  /** The eased numbers as they stand, on their way to what is told. */
  const now: Record<(typeof EASED)[number], number> = { much: 1, wide: 1, thick: 1, ember: 1, deep: 0, air: 0, dim: 0, gilt: 0 }
  /** Each strand's colour (0 to 1 each) and how thick beside the look's most,
   *  then the colour of its own light: as they stand, and as they are to be. */
  const tints = new Float32Array(SMOKE_STRANDS * 4 + 3)
  const wanted = new Float32Array(tints.length)
  /** What thick smoke pales to, on this look. */
  const PALE = [0, 0, 0]
  const AIR = SMOKE_STRANDS * 4
  /** The words whose answers changed since it was last stepped. */
  const news = new Set<string>()
  /** Seconds since the last draw; the smoke of a draw comes after the glow. */
  let sinceDraw = 99
  let warmed = false
  let painted = false
  /** Where the held smoke of a cigar standing alone was last written. */
  let stood = ''
  /** Seconds since that smoke was last stepped. */
  let drifted = 0
  const fall = { on: false, t: 0, x: 0, y: 0, vx: 0, vy: 0, turn: 0 }
  /** Its own light: a lamp over it and a soft glow in the air behind it,
   *  made the first time a moment is told. */
  let air: { lamp: P.PointLight; aura: P.ParticleContainer3D } | null = null
  const source = new p3d.Vector3()
  const spot = new p3d.Vector3()
  const reach = new p3d.Vector3()
  const mouth = { x: 0, y: 0, z: 0 }
  const along = { x: 0, y: 0, z: 0 }
  let unit = 1
  /** Carried in a hand: it lies in the middle of its room, not by the words. */
  let held = false
  /** How far along the world's x the cigar is stepped from its room's middle,
   *  so its lit end lies beside the header; eased toward where it should be. */
  let slide = 0
  let slid = false

  // Where the node's own axes point in the world, and how long a unit is
  // there: read each step, so the cigar follows however the frame turns it.
  const o = new p3d.Vector3(), ax = new p3d.Vector3(), ay = new p3d.Vector3(), az = new p3d.Vector3()
  const ORIGIN = { x: 0, y: 0, z: 0 }, UX = { x: 1, y: 0, z: 0 }, UY = { x: 0, y: 1, z: 0 }, UZ = { x: 0, y: 0, z: 1 }
  const axes = (): number => {
    node.toGlobal(ORIGIN, o)
    node.toGlobal(UX, ax); node.toGlobal(UY, ay); node.toGlobal(UZ, az)
    ax.set(ax.x - o.x, ax.y - o.y, ax.z - o.z)
    ay.set(ay.x - o.x, ay.y - o.y, ay.z - o.z)
    az.set(az.x - o.x, az.y - o.y, az.z - o.z)
    return Math.hypot(ax.x, ax.y, ax.z) || 1
  }

  /** How far along the world's x the lit end should be moved, from where it
   *  lies with the cigar in the middle of its room, to lie beside the header;
   *  0 with no header level with it and to its right, while carried, and in
   *  a seat. */
  const besideBy = (scale: number): number => {
    const span = scene?.headerSpan
    if (held || seated() || !span || !(span.width > 0 && span.height > 0)) return 0
    const extent = room
    const half = (extent.x / 2) * scale
    const left = span.x - span.width / 2
    const right = o.x + half
    // Level with the header, and beside it on its left: not carried off,
    // not brought forward to be looked at, not a cigar standing alone.
    const level = Math.abs(o.y - span.y) <= span.height / 2 + (extent.y / 2) * scale
    if (!level || right > left + span.height || right < left - 2 * half) return 0
    // The lit end's middle, and how far its face reaches past it in x.
    const c = Math.cos(tilt()), sn = Math.sin(tilt())
    const footX = o.x + measure.end * (c * ax.x + sn * ay.x)
    const rim = radiusAt(measure, measure.burn) * 1.06 * Math.hypot(-sn * ax.x + c * ay.x, az.x)
    const target = Math.min(left - CIGAR_BESIDE.air * span.height, right - CIGAR_BESIDE.margin * scale)
    const most = CIGAR_BESIDE.most * (measure.end - measure.head) * scale
    return Math.max(-most, Math.min(most, target - (footX + rim)))
  }

  /** Step the cigar along the world's x by `slide`, and lay its shadow
   *  straight under it, a little behind it in its own frame. In a seat it
   *  lies where it was laid, with no shadow of its own (what holds it lays
   *  one); stood back in the room, it casts its own again. */
  const place = (scale: number): void => {
    if (seated()) {
      if (shadow) castShadow()
      rest.position.set(0, 0, 0)
      rest.rotation.z = 0
      return
    }
    if (!shadow) castShadow()
    rest.rotation.z = tilt()
    const k = slide / (scale * scale)
    rest.position.set(k * ax.x, k * ay.x, k * az.x)
    // The shadow's middle: where the cigar's middle falls in the world,
    // straight under it, on a plane `SHADOW_BEHIND` radii behind its axis.
    const behind = -SHADOW_BEHIND * radiusAt(measure, measure.burn)
    const mx = rest.position.x * ax.x + rest.position.y * ay.x + rest.position.z * az.x - behind * az.x
    const my = rest.position.x * ax.y + rest.position.y * ay.y + rest.position.z * az.y - behind * az.y
    const det = ax.x * ay.y - ay.x * ax.y
    if (Math.abs(det) > 1e-9) ground.position.set((mx * ay.y - ay.x * my) / det, (ax.x * my - mx * ax.y) / det, behind)
    else ground.position.set(rest.position.x, rest.position.y, behind)
  }

  /** Where it lies this step: beside the header if one stands there, its
   *  shadow under it. Eased, so a header that changes does not jump it. */
  const lie = (seconds: number): void => {
    const scale = axes()
    const want = besideBy(scale)
    slide = !slid || calm ? want : slide + (want - slide) * (1 - Math.exp(-Math.max(0, seconds) * 8))
    slid = true
    place(scale)
  }

  const draw = (): void => {
    if (!lit()) return
    heat = 1
    sinceDraw = 0
    ashLength = Math.min(1, ashLength + 0.05)
  }

  const knock = (): void => {
    const one = fire
    if (!one || !lit()) return
    ashLength = ASH_SHORT
    // The cherry is open to the air: it brightens on its own.
    heat = Math.max(heat, 0.75)
    if (calm) return
    fall.on = true
    fall.t = 0
    fall.x = measure.burn + measure.ash * 0.12
    fall.y = 0
    fall.vx = 1.4
    fall.vy = 0.6
    fall.turn = 0
    one.fallen.visible = true
  }

  /** Whether it stands with no header beside it, its smoke going up. */
  const alone = (): boolean => props.smoke === 'up'

  /** Where the smoke leaves, wherever the frame has stood the cigar, and how
   *  long a centimetre of cigar is there. */
  const findMouth = (): void => {
    mouth.x = mouthAt
    mouth.y = radiusAt(measure, measure.burn) * 0.82
    mouth.z = 0
    rest.toGlobal(mouth, source)
    along.x = mouth.x + 1
    along.y = mouth.y
    along.z = 0
    rest.toGlobal(along, reach)
    unit = Math.hypot(reach.x - source.x, reach.y - source.y, reach.z - source.z) || 1
    if (!alone()) return
    // Standing alone, the smoke turns back over it as far as its head.
    along.x = measure.head
    rest.toGlobal(along, reach)
    const x = (reach.x - source.x) / unit, z = (reach.z - source.z) / unit
    const far = Math.hypot(x, z)
    veil.back.far = Math.max(2.5, far)
    veil.back.x = far > 0.01 ? x / far : -1
    veil.back.z = far > 0.01 ? z / far : 0
  }

  // ── what is told, eased ──
  const toward = (at: number, hex: Hex): void => {
    const n = toNumber(hex)
    wanted[at] = (n >> 16) / 255
    wanted[at + 1] = ((n >> 8) & 255) / 255
    wanted[at + 2] = (n & 255) / 255
  }
  const tintAt = (at: number): number =>
    (Math.round(tints[at]! * 255) << 16) | (Math.round(tints[at + 1]! * 255) << 8) | Math.round(tints[at + 2]! * 255)

  /** The colours it is to have, from what is told and the look: each strand
   *  a family's hue laid in the look's smoke, a shade fuller the stronger the
   *  cigar and never sooty, and its own light from a cool grey-blue to the ember's amber. */
  const aim = (): void => {
    const { dark, thick, hues, warm } = told
    const night = luminance(look.ground) < 0.2
    // More and wider smoke lies deeper over the header: each mote is held
    // thinner for it. Standing alone there are no words under it.
    const layers = CIGAR_SMOKE.overlap * told.much * told.wide
    for (let i = 0; i < SMOKE_STRANDS; i++) {
      const hue = hues.length ? flavourHue(hues[i % hues.length]!) : null
      // Alone, a hue is laid in paler smoke, or two of them would lie as mud.
      let tint: Hex = hue ? mix(alone() ? mix(look.smoke, look.lightRim, 0.22) : look.smoke, night ? mix(hue, look.inkLoud, 0.35) : hue, alone() ? 0.33 : 0.54) : look.smoke
      tint = dark < 0 ? mix(tint, look.ground, -0.35 * dark) : mix(tint, night ? look.lightRim : MAP_DATA.none, (hue ? 0.07 : 0.16) * dark)
      const most = smokeBound({ ...look, smoke: tint }, layers)
      toward(i * 4, tint)
      wanted[i * 4 + 3] = Math.min(smoke.most * thick, most) / (smoke.most || 1)
    }
    const pale = toNumber(mix(look.smoke, look.lightRim, night ? 0.75 : 0.42))
    PALE[0] = (pale >> 16) / 255; PALE[1] = ((pale >> 8) & 255) / 255; PALE[2] = (pale & 255) / 255
    toward(AIR, warm < 0
      ? mix(look.lightRim, flavourHue('smoke-char'), 0.2 - 0.45 * warm)
      : mix(mix(look.lightKey, BURN_TINT.ember.hot, 0.6), BURN_TINT.ember.glow, warm))
  }

  /** Bring every eased number and colour `part` of the way there. */
  const ease = (part: number): void => {
    for (const name of EASED) now[name] += (told[name] - now[name]) * part
    for (let i = 0; i < tints.length; i++) tints[i]! += (wanted[i]! - tints[i]!) * part
    if (lit()) easeBurn(part)
    smoke.told.much = now.much
    smoke.told.wide = now.wide
    smoke.told.tints = Math.max(1, told.hues.length)
    veil.told.much = now.much
    veil.told.wide = now.wide
    veil.told.rich = now.thick
    const shine = now.gilt > 0.004
    if (shine !== shines) { shines = shine; wearBands() }
  }

  /** It simply is what it is told: nothing eased, its smoke burned anew. */
  const settle = (): void => {
    ease(1)
    heat = 0
    sinceDraw = 99
    // Standing alone its smoke burns on, in its own colours now.
    if (alone() && warmed && !calm) return
    smoke.clear()
    veil.clear()
    warmed = false
    painted = false
  }

  /** What changed since the last step. One answer is noticed: it eases there
   *  and takes a puff. Many are another entry's cigar. Holding still, nothing
   *  eases and nothing puffs. */
  const notice = (): void => {
    if (!news.size) return
    if (news.size > 1 || calm) settle()
    else if (warmed && !seated()) draw()
    news.clear()
  }

  const writeSmoke = (cloud: P.ParticleContainer3D): void => {
    for (let i = 0; i < smoke.capacity; i++) if (!smoke.has(i)) cloud.setParticleAt(i, 0, 0, 0, 0, 0, 0, 0)
    writing = cloud
    smoke.each(unit, writeMote)
    cloud.upload()
    painted = true
  }
  /** Write the smoke of a cigar standing alone: every point's place, in the
   *  cigar's own space however it is turned, its colour and how thick. Thin,
   *  it is the look's smoke with its tint; where it lies deep it is paler
   *  and warmer, as thick smoke is. */
  const writeVeil = (one: Fire): void => {
    const film = one.veil ??= filmOf(), { positions, colors, uvs } = film
    const { sheets, rows, across, at, deep, along: grain } = veil
    const size = Math.hypot(ax.x, ax.y, ax.z) ** 2 || 1, k = unit / size
    const dx = source.x - o.x, dy = source.y - o.y, dz = source.z - o.z
    const bases = [ax, ay, az], from = bases.map(a => (dx * a.x + dy * a.y + dz * a.z) / size)
    for (let s = 0, i = 0; s < sheets; s++) {
      const tint = (s % SMOKE_STRANDS) * 4
      // As light, not as the screen counts it: what a point's colour is given in.
      const r = tints[tint]! ** 2.2, g = tints[tint + 1]! ** 2.2, b = tints[tint + 2]! ** 2.2
      const pr = PALE[0]! ** 2.2 - r, pg = PALE[1]! ** 2.2 - g, pb = PALE[2]! ** 2.2 - b
      for (let n = 0; n < rows; n++) {
        // The thread is one thread: its strands part as the film opens.
        const opened = Math.min(1, 0.04 + (n * veil.every / 1.5) ** 2)
        for (let f = 0; f < across; f++, i++) {
          const x = at[i * 3]!, y = at[i * 3 + 1]!, z = at[i * 3 + 2]!
          for (let c = 0; c < 3; c++) { const a = bases[c]!; positions[i * 3 + c] = from[c]! + (x * a.x + y * a.y + z * a.z) * k }
          const seen = 1 - Math.exp(-deep[i]!), pale = seen * seen * 0.6
          colors[i * 4] = r + pr * pale; colors[i * 4 + 1] = g + pg * pale; colors[i * 4 + 2] = b + pb * pale
          colors[i * 4 + 3] = Math.min(0.86, seen)
          uvs[i * 2] = (f / (across - 1) - 0.5) * 0.5 * opened + s * 0.37
          uvs[i * 2 + 1] = grain[n]! / 46
        }
      }
    }
    const held = film.geometry.attributes as Record<string, { buffer?: { update?(): void } }> | undefined
    for (const name of ['aPosition', 'aColor', 'aUV']) held?.[name]?.buffer?.update?.()
    painted = true
  }

  /** The film itself: made once, written again as the smoke moves. */
  const filmOf = (): Film => {
    const { sheets, rows, across } = veil, points = sheets * rows * across
    const indices = new Uint32Array(sheets * (rows - 1) * (across - 1) * 6)
    let k = 0
    for (let s = 0; s < sheets; s++) for (let n = 0; n < rows - 1; n++) for (let f = 0; f < across - 1; f++) {
      const a = (s * rows + n) * across + f, b = a + across
      indices[k++] = a; indices[k++] = b; indices[k++] = a + 1
      indices[k++] = b; indices[k++] = b + 1; indices[k++] = a + 1
    }
    const positions = new Float32Array(points * 3), colors = new Float32Array(points * 4), uvs = new Float32Array(points * 2)
    const grain = canvas(256, 256)
    paintStrands(grain.ctx, 256)
    const material = owned.thing(new p3d.FlatMaterial({
      baseColor: WHITE, baseColorTexture: owned.texture(texture(grain)), alphaMode: 'blend', doubleSided: true, depthWrite: false, vertexColors: true,
    } as P.FlatMaterialOptions))
    const geometry = owned.thing(new p3d.Geometry3D({ positions, colors, uvs, indices, dynamic: true }))
    const part = mesh(material, node)
    part.eventMode = 'none'
    part.geometry = geometry
    return { mesh: part, geometry, positions, colors, uvs }
  }

  let writing: P.ParticleContainer3D | null = null
  const writeMote = (i: number, mote: SmokeMote): void => {
    const at = mote.strand * 4
    writing!.setParticleAt(i, mote.x, mote.y, mote.z, mote.size, mote.spin, tintAt(at), mote.alpha * tints[at + 3]!)
  }

  /** Its own light: over it a lamp, behind it a soft glow along its length. */
  const lightAir = (one: Fire, flicker: number): void => {
    if (!air) {
      if (now.air < 0.004) return
      const lamp = new p3d.PointLight({ color: tintAt(AIR), intensity: 0, range: 14, parent: rest })
      const aura = new p3d.ParticleContainer3D({ texture: one.haloTexture, capacity: AURA_MOTES, blendMode: 'normal', parent: rest })
      aura.eventMode = 'none'
      air = { lamp, aura }
    }
    const tint = tintAt(AIR), r = measure.radius
    air.lamp.color = tint
    air.lamp.range = 14 * unit
    air.lamp.position.set(measure.head * 0.25, r * 3, r * 4.2)
    air.lamp.intensity = now.air * LAMP * unit * unit
    for (let i = 0; i < AURA_MOTES; i++) {
      along.x = measure.head + (measure.end - measure.head) * (0.08 + 0.84 * i / (AURA_MOTES - 1))
      along.y = 0
      along.z = -r * 2.4
      rest.toGlobal(along, spot)
      air.aura.setParticleAt(i, spot.x, spot.y, spot.z, r * 7 * unit, 0, tint, now.air * (0.3 + 0.03 * flicker))
    }
    air.aura.upload()
  }

  /** The gilt's own sparks: small lights running slowly along the band. */
  const glint = (one: Fire, time: number): void => {
    for (let i = 0; i < GLINTS; i++) {
      const at = 0.5 + 0.5 * Math.sin(time * 0.7 + i * 2.6 + 0.9), angle = Math.PI * (0.3 + 0.24 * i)
      const r = radiusAt(measure, measure.band.to) * 1.06
      along.x = measure.band.from + (measure.band.to - measure.band.from) * (i ? 1 - at : at)
      along.y = r * Math.cos(angle)
      along.z = r * Math.sin(angle)
      rest.toGlobal(along, spot)
      const shown = Math.max(0, now.gilt - 0.3) * (0.75 + 0.25 * Math.sin(time * 2.3 + i * 2))
      one.halo.setParticleAt(1 + i, spot.x, spot.y, spot.z, (0.7 + 0.5 * now.gilt) * unit, 0, SPARK, shown)
    }
  }

  const GREY = toNumber(mix(flavourHue('smoke-char'), BURN_TINT.ash.mid, 0.5)), BROWN = toNumber(MATERIAL_TINT.leaf['colorado-maduro']), SPARK = toNumber(BURN_TINT.ember.hot), CHAR = toNumber(BURN_TINT.ash.char)
  const WHITE = toNumber(MAP_DATA.full), GLOW = toNumber(BURN_TINT.ember.glow), DEEP = toNumber(BURN_TINT.ember.deep)
  /** Between two colours, as numbers. */
  const blend = (a: number, b: number, t: number): number => {
    if (t <= 0) return a
    const at = (shift: number): number => Math.round(((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * t) << shift
    return at(16) | at(8) | at(0)
  }

  const step = (seconds: number, time: number): void => {
    const dt = Math.min(0.05, Math.max(0, seconds))
    sinceDraw += dt
    comeNear(seconds)
    paint(PAINT_MS)
    // Seen near there is room over it, and its smoke goes up into it.
    const roomy = 1 + 0.4 * Math.max(0, Math.min(1, ((scene?.pixelsPerUnit ?? 0) - 45) / 40))
    // Holding still, it is burned anew for the room it has now.
    if (calm && alone() && Math.abs(roomy - veil.told.tall) > 0.1) { smoke.held = false; warmed = painted = false }
    veil.told.tall += (roomy - veil.told.tall) * (calm ? 1 : 1 - Math.exp(-dt * 1.6))
    ease(calm ? 1 : 1 - Math.exp(-dt * EASE_RATE))
    lie(seconds)
    const one = fire
    if (!one || !lit()) return

    // Ember: never still unless asked, and it remembers a draw for a second or two.
    heat = Math.max(0, heat - dt / 1.9)
    const flicker = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 5.3) * Math.sin(time * 2.1 + 1.3)
    const glowing = Math.min(1, 0.26 + 0.1 * flicker + heat * 0.9)
    const answers = now.ember
    // Its thread is a hair wide: seen small it is lit more, or it would not be seen at all.
    const far = Math.max(1, Math.min(2.8, NEAR_ENOUGH / Math.max(1, scene?.pixelsPerUnit || NEAR_ENOUGH)))
    // The stronger the cigar the deeper it glows: the thread's light redder.
    const deep = Math.max(0, now.deep)
    for (const part of [one.emberMat, one.cherryMat]) {
      if (!part.emissive) continue
      part.emissive.strength = (part === one.emberMat ? (0.7 + glowing * 5) * far : 1.2 + glowing * 4.5) * answers
      part.emissive.color = blend(WHITE, DEEP, deep * 0.6)
    }
    one.glow.intensity = (1.2 + glowing * 7 + (ashLength < 0.3 ? 3 : 0)) * answers
    one.glow.color = blend(GLOW, DEEP, deep * 0.7)
    // The gilt breathes a little, and catches the ember when it flares.
    if (shines) {
      const catches = now.gilt * (1.05 + 0.15 * flicker + heat * 0.6)
      for (const { shining } of bands) if (shining?.emissive) shining.emissive.strength = catches
    }

    // Ash: grows back on its own, unless everything is holding still.
    if (ashLength < 1 && !calm) ashLength = Math.min(1, ashLength + dt / ASH_GROW)
    one.ash.scale.x = ashLength
    if (fall.on) {
      fall.t += dt
      fall.vy -= 46 * dt
      fall.x += fall.vx * dt
      fall.y += fall.vy * dt
      fall.turn -= 2.6 * dt
      one.fallen.position.set(fall.x, fall.y, 0)
      one.fallen.rotation.z = fall.turn
      if (fall.t > 1.6 || calm) { fall.on = false; one.fallen.visible = false }
    }

    findMouth()
    const lag = sinceDraw - 0.3
    const breath = lag > 0 ? Math.min(1, lag / 0.25) * Math.exp(-Math.max(0, lag - 0.25) / 0.8) : 0
    const brightGround = luminance(look.ground)
    one.halo.setParticleAt(0, source.x, source.y - radiusAt(measure, measure.burn) * 0.5 * unit, source.z,
      (2.2 + glowing * 3.2) * unit, 0, one.haloTint, (0.1 + glowing * 0.42) * (1 - 0.75 * brightGround) * answers)
    glint(one, calm ? 0 : time)
    one.halo.upload()
    lightAir(one, flicker)
    // The light it sits in, low for a late hour, grey for rain: the leaf, the
    // ash and the bands together, and the bands duller where it was not liked.
    const low = blend(WHITE, told.warm < 0 ? GREY : BROWN, now.dim * 0.62)
    const dull = blend(low, BROWN, Math.max(0, -now.gilt) * 0.55)
    leafMesh.material.baseColor = low
    one.ash.material.baseColor = blend(WHITE, CHAR, now.dim * 0.45)
    for (const part of [band, second]) part.material.baseColor = dull

    // Held, the plume is written again only when the ember has carried it.
    one.cloud.visible = !alone()
    if (one.veil) one.veil.mesh.visible = alone()
    if (alone()) {
      // Seen small, a breath of air later is not seen: half the frames only draw it.
      drifted += dt
      const moves = !smoke.held && (pictures.size === 'fine' || drifted > SMOKE_EVERY * 0.9)
      if (moves) { veil.step(drifted, time, breath); drifted = 0 }
      const stands = smoke.held ? [source.x, source.y, source.z, unit, ax.x, ax.y, ax.z].map(n => n.toFixed(4)).join() : ''
      if (moves || !painted || stands !== stood) writeVeil(one)
      stood = stands
      return
    }
    const moved = smoke.step(dt, time, source, unit, breath)
    if (!smoke.held || !painted || moved) writeSmoke(one.cloud)
  }

  const update = (seconds: number, time: number): void => {
    if (disposed) return
    if (stale) show()
    notice()
    // A smoke's whole life of burning before anyone looks, so the plume is
    // already all the way across. Done on the first step it is lit, not when
    // made: only by then has the frame stood the cigar where its smoke should
    // leave from. Even a calm cigar smokes this long, so the plume it holds
    // is a whole one. Only the smoke burns on, and nothing is written to the
    // cloud until the step after, once, so the warming costs no drawing.
    if (!warmed && lit()) {
      warmed = true
      lie(0)
      findMouth()
      smoke.held = false
      if (alone()) {
        // Its own rows' pace is step enough before anyone looks.
        const every = veil.every
        for (let i = veil.rows + 1; i > 0; i--) veil.step(every, time - i * every, 0)
      } else for (let i = CIGAR_WARM_STEPS; i > 0; i--) smoke.step(1 / 60, time - i / 60, source, unit, 0)
      smoke.held = calm
    }
    step(seconds, time)
  }

  // What the entry says of the cigar, followed for as long as it stands. A
  // cigar a seat asked for reads an entry that holds nothing (kit/scene.ts
  // `seat`), so it shows what it was asked with.
  aim()
  const unfollow = followChosenCigar(scene, (next, tells, word) => {
    chosen = next
    told = tells
    aim()
    stale = true
    // When it was is no answer: nobody sees it said.
    if (word === CIGAR_WHEN_WORD) return
    if (word) news.add(word)
    // The first reading is how it is made.
    else show(true)
  })
  ease(1)

  // The room's look, and calm, can change under it.
  const unwatch = scene?.watch(() => {
    if (disposed) return
    calm = !!scene.calm
    smoke.held = warmed && calm
    const next = lookNow()
    if (next === look) return
    look = next
    smoke.lookAt(look)
    if (fire) {
      fire.cherryMat.baseColor = char()
    }
    // The leaf and the ash are darkened toward the room's own shadow.
    shownShape = ''
    looks++
    show(true)
    aim()
    ease(1)
    painted = false
  })

  /** Whether there is ash enough to knock off. */
  const knockable = (): boolean => lit() && ashLength > 0.3

  /** Whether a press asks which cigar it is: standing in the room itself,
   *  in a scene, never laid in a seat (a holder's press is the holder's). */
  const asks = (): boolean => !disposed && !!scene && !scene.seat && (scene.level ?? 0) === 0

  const tap = (part: P.Container3D): DecorAsk | void => {
    if (lit() && part === fire?.ash && knockable()) { knock(); return }
    if (lit()) draw()
    return asks() ? 'use' : undefined
  }

  const acts: readonly CigarAct[] = Object.freeze([
    { key: CIGAR_KEYS.draw, label: english(CIGAR_KEYS.draw), ready: () => !disposed && lit(), run: () => { if (!disposed) draw() } },
    { key: CIGAR_KEYS.knock, label: english(CIGAR_KEYS.knock), ready: () => !disposed && knockable(), run: () => { if (!disposed && knockable()) knock() } },
    { key: CIGAR_KEYS.choose, label: english(CIGAR_KEYS.choose), ready: asks, run: (): DecorAsk | void => (asks() ? 'use' : undefined) },
  ])

  return {
    node,
    get extent() {
      return stale || turning ? cigarExtent(cigarMeasure(showingNow().vitola, showingNow().lit)) : room
    },
    // Seen from a little round its lit end and a little above, turning idly
    // unless less motion was asked for; from its head's side once it is told
    // how it was cut, or the cut could not be seen.
    get rest() {
      const pose = POSE[props.smoke]
      return { yaw: cutNow(props.lit) ? pose.cut : pose.yaw, pitch: pose.pitch, sway: calm ? 0 : pose.sway }
    },
    get showing() {
      return showingNow()
    },
    // Where each thing told shows on it, as it is now.
    get places() {
      return cigarPlaces(measured(), told, tilt(), room.x, { yaw: POSE[props.smoke].yaw, pitch: POSE[props.smoke].pitch })
    },
    get measure() {
      return measured()
    },
    get calm() {
      return calm
    },
    smoke,
    acts,
    update,
    tap,
    carried(on: boolean): void {
      held = !!on
    },
    set(next: Partial<CigarProps>): void {
      if (disposed) return
      const fields = Object.keys(next).filter(field => next[field as keyof CigarProps] !== undefined)
      const read = decorProps(CIGAR_SCHEMA, Object.fromEntries(fields.map(field => [field, next[field as keyof CigarProps]])))
      const refused = new Set(read.refused.map(refusal => refusal.field))
      const taken = Object.fromEntries(fields.filter(field => !refused.has(field)).map(field => [field, read.props[field as keyof CigarProps]]))
      const wasLit = props.lit, went = props.smoke
      props = { ...props, ...taken } as CigarProps
      if (props.smoke !== went) { aim(); settle() }
      // Lit again, it burns a whole plume's life before anyone looks.
      if (props.lit && !wasLit) warmed = false
      show(true)
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      unfollow()
      unwatch?.()
      try {
        shadow?.destroy()
        shadow = null
        owned.release(node)
      } finally {
        shapes.release()
        pictures.release()
      }
    },
  }
}

export const cigarDecor: DecorArtifactV2<typeof CIGAR_SCHEMA> = {
  name: 'cigar',
  label: english(CIGAR_KEYS.label),
  labelKey: CIGAR_KEYS.label,
  shortKey: CIGAR_KEYS.short,
  hint: english(CIGAR_KEYS.hint),
  hintKey: CIGAR_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M18 47 L70 47 C78 47 82 51 82 55.5 C82 60 78 64 70 64 L18 64 Z M60 47 L60 64 L66 64 L66 47 Z' },
    { path: 'M24 38 C18 31 30 28 24 20', line: 4 },
  ],
  // It stands beside the entry's header, its smoke crossing the words.
  role: 'beside-header',
  schema: CIGAR_SCHEMA,
  // One press deeper is its picker: the humidor, where the cigar of this
  // smoke is chosen (found in the registry by its word, never imported).
  depth: 'humidor',
  // Four seconds in: the smoke has crossed and the ash has its length.
  still: { at: 4 },
  make: makeCigar,
}
