// revolucionstyle.com/decor/artifacts/humidor/humidor-decor.ts
//
// THE HUMIDOR: the cigar's depth, where the cigar of this smoke is chosen
// (package W2-10 of documentation/cigar-journal-master-plan.md; D-2: the word
// `cigar` is this smoke's cigar, and its depth is this picker, which takes
// the `humidor` word).
//
// IT TAKES THE WORD FROM ITS SEAL BY REGISTERING. The humidor seal (the
// chest pressed into wax, artifacts/seal/seals/humidor.ts) stands for the
// word until this is brought; then this stands and the seal waits behind it
// (kit/decor.ts `DecorRegistry`). The seal is not edited. It stands as a
// PROP: a thing on the desk, beside the page, as the glass and the ashtray
// will.
//
// WHAT IT LOOKS LIKE. A desk humidor, to scale in inches: a walnut chest
// (its wood is a prop: walnut, honey or pale, the look's wood tints) whose
// boards wear their grain along their length, its lid's top edges
// chamfered, a dark reveal where lid meets body; lined with Spanish cedar,
// finer and straighter in the grain, whose lip stands a little proud of the
// rim where the lid seals (humidor-shapes.ts); a brass clasp on its front,
// two brass hinges at its back, an engraved brass plate and a hygrometer
// with a cream face on its lid (humidor-paint.ts). Inside the lid is pasted
// the chart of the twelve vitolas drawn to scale from the one size table
// (cigar/cigar-form.ts) and the nine wrapper shades (humidor-chart.ts), on
// paper. Inside the box lie the cigars of the catalog, the ones the
// participant wrote and the ones others offered. The row is laid where the
// front wall does not hide it. The cigar the entry has chosen is taken out
// and lies on the desk in front of the chest, open or shut. With nothing in
// the catalog the box holds nothing but its cedar: no cigar is made up to
// fill it (D-31).
//
// THE CIGARS IN IT ARE THE CIGAR (W3-R11). Each one is the real cigar
// artifact, asked for by a seat of the humidor's (contract v5, `seats`,
// one named `cigar-<its record's signature>` for each cigar laid) with its
// vitola, its wrapper's shade, its maker and `lit: false`: whole, in its
// own leaf, wearing its maker's band, drawn by the frame at its own size
// (the seat's room is the cigar's length in inches, so the frame draws its
// centimetres an inch to every 2.54). The humidor draws no cigar, band or
// vitola of its own and imports none: it says where each lies, and lays
// with it only what is its own: the SHADOW under it on the cedar (or the
// desk), which stays on what it rests on and widens as the cigar rises out
// of the row (a cigar in a seat casts none of its own: kit/decor.ts
// `seated`); the box a press and a pointer find it by, a little larger
// than the cigar and its band all round, so the pointer is never lost to
// the cigar it lies over; the slip a cigar laid nearest wears; and the tag
// that turns up on the one pointed at (both the kit's tag, kit/parts/tag).
// Each lies rolled so its band's face is toward the eye, the row's a little
// either way of it, so the maker's word on every band is read whole.
//
// A ROW LAID WHILE IT IS SEEN IS LAID ONE CIGAR A STEP. The frame makes a
// cigar for a seat the step the seat is first read; a lid opened on five
// would make five in one step. So what is laid at once when it is made (a
// box made open, a still) is seated at once, and what is laid after (the
// lid opened, the catalog grown) is seated a cigar a step, the chosen one
// first, then the nearest, then the row; with less motion asked for, all
// at once.
//
// ITS CHEST IS STILL ITS OWN. Its body is meant to be the box artifact
// (artifacts/box), the cigars in the box's seats. It cannot be yet: an
// artifact imports no other (D-38), and a guest the frame brings for a seat
// that asks (the box, asked for by the humidor) has its own seats left
// empty, so the cigars could not lie in it. Until the frame fills an asked
// guest's seats, the chest below is the humidor's.
//
// The slip on a cigar laid nearest is a paper ticket printed with its line,
// tucked under its band and bent round the leaf, lit by the room as paper
// is, its rough cut edge and its little shadow on the wrapper painted.
//
// HANDLED, NOT A FORM (art direction, "Rich interaction, not work UX").
// Under the pointer the lid lifts a crack. Pressed, it swings open over the
// depth time and the press asks for what setting it on the page would do
// (`use`): the scene draws the drawer of cards out beside it. Open, the
// cigars in it are handled one by one: the one under the pointer rises out
// of the row and leans toward the pointer, and a paper tag turns up on it
// with its name and what is pencilled under its card (where it came from,
// its measure, who else smoked it); pressed, it is the one: it is lifted
// out over the front wall and laid on the desk, and the one laid there
// before goes back into the row. The cigars laid nearest (the drawer's
// suggestions) stand a little proud of the row with a paper slip tucked
// under their bands, lying along them. A press anywhere else on the open
// chest asks for the drawer again; only the clasp shuts it. Shown alone,
// one press in from the room (it is the cigar's depth), it stands open.
//
// EVERY WAY IN IS AN ACT, so the keys, an assistive tool and a finger do it
// all without a pointer: open it, choose from the drawer, step to the next
// cigar in it (its tag turns up), take the cigar stepped to, shut it. With
// less motion asked for, everything is shown where it goes at once.
//
// WHAT IT TELLS THE PAGE is its aspect: the cigar's name, the page's first
// line (`names`), chosen among the catalog's cigars as cards whose ids are
// their records' signatures (humidor-offer.ts). Three things more are on
// the aspect for a scene that asks for them (CT1 has no member for them
// yet, so the scene reads them where they are, and a scene that does not
// leaves the drawer as it was):
//
//   suggestions  the cards laid nearest: the match engine over the entries
//                the scene hands it, asked with what this entry already
//                says, each a cigar of the catalog, labelled by its source;
//                every humidor standing hears them and lays them nearest
//   drawer       the drawer with each cigar once: the nearest first, the
//                rest without them
//   chose        a card chosen (or words written on the blank card): the
//                entry's cigar is set to its record's signature through the
//                draft the scene lends (`DecorDraft.set('cigar', [sig])`);
//                the record's bytes are held (the catalog's `keep`) so the
//                entry can be read back, a card's id is never made again
//                from its words, and written words that name no cigar are
//                kept as a record of the participant's own
//
// NO PRICE, NO BUY CONTROL, NO STOCK (D-16, D-31): what is in the humidor is
// what people smoked and wrote about, and nothing else.
//
// IT TAKES THE ROOM IT SAYS. Its tilt toward the viewer is its own (it is
// built tipped, so its front, its clasp and the inside of its open lid are
// seen), so its extent is the box it fills as it is seen, centred on its
// node, open or shut: the frame fits it without knowing it tips.
//
// IT IS QUICK TO MAKE. A chest made shut with no cigar chosen lays nothing
// inside until it opens, so it asks for no cigar until then.
//
// EVERY COLOUR IS THE LOOK'S. What the humidor is made of and what is
// printed on it (its woods, its brass, its paper, its chart, its dial, its
// tags) are the materials' own tints, the same by day and in the evening,
// lit by the room; the chart and the tags glow a little with their own
// paper, so they read in a dim room. Only the shadows are the room's
// (`DecorScene.look`). No colour is written here.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type {
  DecorAct, DecorArtifactV2, DecorAsk, DecorAspect, DecorChoice, DecorContext, DecorInstance, DecorPropsOf, DecorSeat, DecorValue,
} from '../../kit/decor.js'
import type { DecorDraft } from '../../kit/scene.js'
import { blankCanvas, canvasTexture } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import { flatQuad } from '../../kit/parts/flat-quad.js'
import { TAG_MEASURE, paintTag, type TagMeasure } from '../../kit/parts/tag/tag-paint.js'
import {
  EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, MOTION, deepen, easeAt, toNumber, type Look, type Tier,
} from '../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import { makeMaterial, materialSupport, type MadeMaterial, type MaterialSupport } from '../../look/materials.js'
import type { MatchEntry, MatchOptions } from '../../../discovery/match.js'
import type { CatalogCigar } from '../../../cigar/catalog-sources.js'
import { makeCigarRecord, type CigarWords } from '../../../cigar/cigar-record.js'
import {
  CIGAR_DEFAULT_SHADE, CIGAR_VITOLAS, CIGAR_VITOLA_SIZES, cigarFormOf, shadeOf, type CigarShade, type CigarVitola,
} from '../../../cigar/cigar-form.js'
import { CIGAR_OFFER_KEYS } from '../../../journal/choices/cigar-offer.js'
import { cigarOfferWord, houseBeside } from '../../../journal/choices/cigar-chooser.js'
import { houseCigars, houseOffered, type HouseCigar } from '../../../journal/choices/house-cigars.js'
import { catalogHeld, catalogNow, humidorCatalog, type HumidorCatalog } from './humidor-catalog.js'
import { cigarBandFoot, paintChart } from './humidor-chart.js'
import {
  HUMIDOR_CIGAR_WORD, humidorCards, humidorCard, humidorDrawer, humidorNamed, humidorPicked, humidorQuery, humidorSuggestions,
  humidorWords, cigarShortName, type HumidorCard,
} from './humidor-offer.js'
import { DIAL_READS, dialAngle, paintDial, paintPlate } from './humidor-paint.js'
import { boardArrays, discArrays, type GrainTile } from './humidor-shapes.js'
import { HUMIDOR_KEYS, humidorEnglish, humidorWord } from './humidor-words.js'

type Pixi3D = typeof import('@pixi/3d')

/** The word it is asked for by: the seal's, which it takes. */
export const HUMIDOR_NAME = 'humidor'

/** What its outside is made of: the look's wood tints. */
export const HUMIDOR_WOODS = Object.freeze(['walnut', 'honey', 'pale'] as const)
export type HumidorWood = (typeof HUMIDOR_WOODS)[number]

/** What it varies by: its wood, and whether it stands open. */
export const HUMIDOR_SCHEMA = Object.freeze({
  wood: Object.freeze({ kind: 'choice' as const, default: 'walnut' as HumidorWood, options: HUMIDOR_WOODS }),
  open: Object.freeze({ kind: 'flag' as const, default: false }),
})
export type HumidorProps = DecorPropsOf<typeof HUMIDOR_SCHEMA>

/** The chest, in inches (its unit is the inch, so the cigars in it are to
 *  scale with it): outside length and depth, the body's height to the rim,
 *  the lid's thickness, the walls and the floor, how far the cedar lip
 *  stands proud of the rim, and how thick the cedar is. */
export const HUMIDOR_BOX = Object.freeze({
  length: 9.4, width: 6.2, body: 2.3, lid: 0.6, wall: 0.32, floor: 0.3, lip: 0.14, cedar: 0.06,
})

/** How far the lid swings open, in radians from shut: a little past
 *  upright, as a humidor's lid rests on its stays, so the chart inside it
 *  faces the room. */
export const HUMIDOR_OPEN = 1.66
/** How far it lifts under the pointer: a crack. */
export const HUMIDOR_AJAR = 0.14
/** How many cigars lie in it, at the most: as many as lie in one row where
 *  the front wall does not hide them. The rest are in the drawer. */
export const HUMIDOR_HOLDS = 5
/** How it is tipped toward the viewer, inside its own node, in radians: so
 *  its front, its clasp, the inside of its open lid and the cigars in it
 *  are seen. */
export const HUMIDOR_TILT = -0.5

/** How it rests: its tilt is its own (`HUMIDOR_TILT`), so the frame stands
 *  it square. */
const REST = Object.freeze({ yaw: 0, pitch: 0, sway: 0 })

const TOTAL = HUMIDOR_BOX.body + HUMIDOR_BOX.lid
/** Where its underside is, on the desk. */
const BOTTOM = -TOTAL / 2
/** Where the rim is, the lid's hinge line. */
const RIM = BOTTOM + HUMIDOR_BOX.body
/** The cedar floor's top: what the cigars lie on. */
const FLOOR_TOP = BOTTOM + HUMIDOR_BOX.floor + HUMIDOR_BOX.cedar
/** The inside, wall to wall, inside the cedar. */
const INSIDE = Object.freeze({
  length: HUMIDOR_BOX.length - 2 * (HUMIDOR_BOX.wall + HUMIDOR_BOX.cedar),
  width: HUMIDOR_BOX.width - 2 * (HUMIDOR_BOX.wall + HUMIDOR_BOX.cedar),
})

/** How large one picture of each wood is laid, in inches: the outside's
 *  broad walnut figure, and the cedar's fine straight grain. */
const OUTSIDE_GRAIN: GrainTile = Object.freeze({ along: 9, across: 2.6 })
const CEDAR_GRAIN: GrainTile = Object.freeze({ along: 5, across: 1.1 })
/** How far the lid's top edges are cut back. */
const CHAMFER = 0.12
/** How tall the dark reveal under the rim is. */
const REVEAL = 0.035

// ── the chest, as pieces ──────────────────────────────────────────────

/** One block of the chest, in inches from the chest's middle: its middle,
 *  its size along x, across (y) and up (z), what it is made of, and which
 *  way its grain runs. */
export interface HumidorPiece {
  readonly name: string
  readonly of: 'outside' | 'cedar' | 'reveal'
  readonly x: number
  readonly y: number
  readonly z: number
  readonly long: number
  readonly across: number
  readonly tall: number
  readonly grain: 'x' | 'y'
}

/** The body of the chest: its floor and four walls of its wood, the cedar
 *  that lines them standing proud of the rim, and the dark reveal just under
 *  the rim where the lid meets it. Pure. */
export function humidorPieces(): HumidorPiece[] {
  const { length: L, width: W, body, wall, floor, lip, cedar } = HUMIDOR_BOX
  const wallZ = BOTTOM + body / 2
  const linerBottom = BOTTOM + floor
  const linerTop = RIM + lip
  const linerZ = (linerBottom + linerTop) / 2
  const linerTall = linerTop - linerBottom
  const revealZ = RIM - REVEAL / 2
  const proud = 0.004
  return [
    { name: 'floor', of: 'outside', x: 0, y: 0, z: BOTTOM + floor / 2, long: L, across: W, tall: floor, grain: 'x' },
    { name: 'front', of: 'outside', x: 0, y: -(W / 2 - wall / 2), z: wallZ, long: L, across: wall, tall: body, grain: 'x' },
    { name: 'back', of: 'outside', x: 0, y: W / 2 - wall / 2, z: wallZ, long: L, across: wall, tall: body, grain: 'x' },
    { name: 'left', of: 'outside', x: -(L / 2 - wall / 2), y: 0, z: wallZ, long: wall, across: W - 2 * wall, tall: body, grain: 'y' },
    { name: 'right', of: 'outside', x: L / 2 - wall / 2, y: 0, z: wallZ, long: wall, across: W - 2 * wall, tall: body, grain: 'y' },
    { name: 'cedar-floor', of: 'cedar', x: 0, y: 0, z: BOTTOM + floor + cedar / 2, long: L - 2 * wall, across: W - 2 * wall, tall: cedar, grain: 'x' },
    { name: 'cedar-front', of: 'cedar', x: 0, y: -(W / 2 - wall - cedar / 2), z: linerZ, long: L - 2 * wall, across: cedar, tall: linerTall, grain: 'x' },
    { name: 'cedar-back', of: 'cedar', x: 0, y: W / 2 - wall - cedar / 2, z: linerZ, long: L - 2 * wall, across: cedar, tall: linerTall, grain: 'x' },
    { name: 'cedar-left', of: 'cedar', x: -(L / 2 - wall - cedar / 2), y: 0, z: linerZ, long: cedar, across: INSIDE.width, tall: linerTall, grain: 'y' },
    { name: 'cedar-right', of: 'cedar', x: L / 2 - wall - cedar / 2, y: 0, z: linerZ, long: cedar, across: INSIDE.width, tall: linerTall, grain: 'y' },
    { name: 'reveal-front', of: 'reveal', x: 0, y: -W / 2 - proud / 2, z: revealZ, long: L + 2 * proud, across: proud, tall: REVEAL, grain: 'x' },
    { name: 'reveal-back', of: 'reveal', x: 0, y: W / 2 + proud / 2, z: revealZ, long: L + 2 * proud, across: proud, tall: REVEAL, grain: 'x' },
    { name: 'reveal-left', of: 'reveal', x: -L / 2 - proud / 2, y: 0, z: revealZ, long: proud, across: W, tall: REVEAL, grain: 'y' },
    { name: 'reveal-right', of: 'reveal', x: L / 2 + proud / 2, y: 0, z: revealZ, long: proud, across: W, tall: REVEAL, grain: 'y' },
  ]
}

// ── what lies in it ───────────────────────────────────────────────────

/** One cigar lying in the chest, or on the desk before it: which, its
 *  vitola and shade (the one form's), its maker as its band is printed,
 *  where its foot is, whether it is the one chosen, and whether it is laid
 *  nearest (a suggestion). */
export interface HumidorLaid {
  readonly sig: string
  readonly vitola: CigarVitola
  readonly shade: CigarShade
  readonly maker: string
  /** Its foot, in inches from the chest's middle; it lies along +x from here. */
  readonly x: number
  /** Its axis. */
  readonly y: number
  readonly z: number
  readonly chosen: boolean
  readonly near: boolean
}

/** The room left between two cigars side by side, and inside the back wall. */
const LAID_GAP = 0.06
const LAID_MARGIN = 0.08
/** Where the front wall stops hiding the cedar floor, seen at its tilt: a
 *  cigar of radius r is wholly seen with its axis at `front + slope * r` or
 *  further back. */
const SEEN = Object.freeze({ front: -1.584, slope: 0.454 })
/** How far in front of the chest the chosen cigar lies on the desk, and how
 *  far right of the middle. */
const CHOSEN_OUT = 0.5
const CHOSEN_X = 0.35

/** Where a cigar lying in the row is wholly seen, at the front. */
const seenFrom = (r: number): number => SEEN.front + SEEN.slope * r

/** A vitola's length and its radius, in inches: the one size table's. */
export const inchesOf = (vitola: CigarVitola): number => CIGAR_VITOLA_SIZES[vitola].inches
export const radiusOf = (vitola: CigarVitola): number => CIGAR_VITOLA_SIZES[vitola].ring / 128

/** A maker's name as its band is printed: as someone wrote it, else its
 *  fold unfolded. */
const makerOf = (cigar: CatalogCigar): string => {
  const written = cigar.written?.brand?.trim()
  if (written) return written
  const fold = cigar.record.brand ?? ''
  return fold.split('-').filter(Boolean).map(word => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(' ')
}

/**
 * Where the catalog's cigars lie. In one row across the box, centred along
 * its length, as many as it holds (`HUMIDOR_HOLDS`) where the front wall
 * does not hide them: the cigars laid nearest first (`nearest`, in their
 * order) and nearest the viewer, then the rest in the catalog's order. The
 * one `chosen` is taken out of the row and lies on the desk in front of the
 * chest. Pure.
 */
export function humidorLaid(cigars: readonly CatalogCigar[], chosen: string | null = null, nearest: readonly string[] = []): HumidorLaid[] {
  // Drawn as the vitola its words name, or are like; a robusto where they
  // name none (its measure is never said for it). Its leaf the shade its
  // wrapper's words mean, the cigar's own leaf where they mean none.
  const shaped = (cigar: CatalogCigar): { vitola: CigarVitola; shade: CigarShade; maker: string } => ({
    vitola: cigarFormOf(cigar.record.vitola).vitola,
    shade: shadeOf(cigar.record.wrapper) ?? CIGAR_DEFAULT_SHADE,
    maker: makerOf(cigar),
  })
  const bySig = new Map(cigars.map(cigar => [cigar.sig, cigar]))
  const near = nearest.filter(sig => bySig.has(sig))
  const nearSet = new Set(near)
  const order = [...near.map(sig => bySig.get(sig)!), ...cigars.filter(cigar => !nearSet.has(cigar.sig))]
  const picked = chosen ? bySig.get(chosen) : undefined
  const back = INSIDE.width / 2 - LAID_MARGIN
  const row: { cigar: CatalogCigar; vitola: CigarVitola; shade: CigarShade; maker: string; y: number; r: number }[] = []
  for (const cigar of order) {
    if (cigar === picked || row.some(one => one.cigar.sig === cigar.sig)) continue
    if (row.length >= HUMIDOR_HOLDS) break
    const one = shaped(cigar)
    const r = radiusOf(one.vitola)
    const last = row[row.length - 1]
    const y = last ? last.y + last.r + LAID_GAP + r : seenFrom(r)
    if (y + r > back) break
    row.push({ cigar, ...one, y, r })
  }
  // What room is left behind the row is shared out before and behind it.
  const slack = row.length ? Math.max(0, back - (row[row.length - 1]!.y + row[row.length - 1]!.r)) / 2 : 0
  const out: HumidorLaid[] = row.map(one => ({
    sig: one.cigar.sig, vitola: one.vitola, shade: one.shade, maker: one.maker,
    x: -inchesOf(one.vitola) / 2, y: one.y + slack, z: FLOOR_TOP + one.r, chosen: false, near: nearSet.has(one.cigar.sig),
  }))
  if (picked) {
    const one = shaped(picked)
    const r = radiusOf(one.vitola)
    out.unshift({
      sig: picked.sig, vitola: one.vitola, shade: one.shade, maker: one.maker,
      x: CHOSEN_X - inchesOf(one.vitola) / 2, y: -HUMIDOR_BOX.width / 2 - CHOSEN_OUT - r, z: BOTTOM + r, chosen: true, near: nearSet.has(picked.sig),
    })
  }
  return out
}

// ── the room it takes ─────────────────────────────────────────────────

type V3 = readonly [number, number, number]

/** A point of the chest, as it is seen: tipped by its tilt. */
function tipped(p: V3): V3 {
  const c = Math.cos(HUMIDOR_TILT), s = Math.sin(HUMIDOR_TILT)
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]
}

/** A point of the lid (from its hinge line), in the chest, the lid open by `angle`. */
function hinged(p: V3, angle: number): V3 {
  const c = Math.cos(-angle), s = Math.sin(-angle)
  return [p[0], p[1] * c - p[2] * s + HUMIDOR_BOX.width / 2, p[1] * s + p[2] * c + RIM]
}

/** The eight corners of a block. */
function corners(x: number, y: number, z: number, long: number, across: number, tall: number): V3[] {
  const out: V3[] = []
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) out.push([x + (a * long) / 2, y + (b * across) / 2, z + (c * tall) / 2])
  return out
}

/** The longest and thickest cigar the chest lays, for the room it keeps:
 *  the one size table's. */
const LONGEST = Math.max(...CIGAR_VITOLAS.map(inchesOf))
const THICKEST = Math.max(...CIGAR_VITOLAS.map(radiusOf)) * 2

/**
 * Everything the humidor draws with its lid open by `angle`, as it is seen
 * (tipped, before it is centred): the chest and its fittings, the lid and
 * what is on it, the row with a cigar lifted out of it, and the chosen
 * cigar on the desk. Pure.
 */
export function humidorBounds(angle: number): { readonly min: V3; readonly max: V3 } {
  const { length: L, width: W, lid } = HUMIDOR_BOX
  const points: V3[] = []
  for (const piece of humidorPieces()) points.push(...corners(piece.x, piece.y, piece.z, piece.long, piece.across, piece.tall))
  // The hinge barrels and the catch.
  points.push(...corners(0, W / 2 + 0.03, RIM, L * 0.7, 0.2, 0.2), ...corners(0, -W / 2 - 0.03, RIM - 0.26, 0.62, 0.06, 0.42))
  // The lid, the clasp on its edge, and what stands on its top.
  for (const p of [...corners(0, -W / 2, lid / 2, L, W, lid), ...corners(0, -W - 0.03, lid * 0.25, 0.5, 0.06, 0.5), ...corners(0, -W / 2, lid + 0.08, L, W, 0.16)]) {
    points.push(hinged(p, angle))
  }
  // The row, a cigar lifted out of it, and the chosen cigar on the desk.
  points.push(...corners(0, 0, FLOOR_TOP + THICKEST / 2 + 0.3, LONGEST, INSIDE.width, THICKEST + 0.6))
  points.push(...corners(CHOSEN_X, -W / 2 - CHOSEN_OUT - THICKEST / 2, BOTTOM + THICKEST / 2 + 0.15, LONGEST, THICKEST, THICKEST + 0.3))
  const seen = points.map(tipped)
  const min = [0, 1, 2].map(axis => Math.min(...seen.map(p => p[axis]!))) as unknown as V3
  const max = [0, 1, 2].map(axis => Math.max(...seen.map(p => p[axis]!))) as unknown as V3
  return { min, max }
}

/** The room it takes and where its middle is, shut, open and everywhere
 *  its lid passes between, so it never shrinks or slides as its lid moves. */
const ROOM = ((): { extent: { x: number; y: number; z: number }; middle: V3 } => {
  const swept = Array.from({ length: 17 }, (_, k) => humidorBounds((HUMIDOR_OPEN * k) / 16))
  const min = [0, 1, 2].map(axis => Math.min(...swept.map(one => one.min[axis]!)))
  const max = [0, 1, 2].map(axis => Math.max(...swept.map(one => one.max[axis]!)))
  const margin = 0.15
  return {
    extent: Object.freeze({ x: max[0]! - min[0]! + 2 * margin, y: max[1]! - min[1]! + 2 * margin, z: max[2]! - min[2]! + 2 * margin }),
    middle: [(min[0]! + max[0]!) / 2, (min[1]! + max[1]!) / 2, (min[2]! + max[2]!) / 2],
  }
})()
/** The room it takes, centred on its node, open or shut. */
export const HUMIDOR_EXTENT = ROOM.extent
/** Where the middle of what it draws is, before it is centred on its node. */
export const HUMIDOR_MIDDLE: V3 = ROOM.middle

// ── the aspect ────────────────────────────────────────────────────────

/** What a scene that asks for suggestions hands over. */
export interface HumidorSuggestionsAsk {
  /** The entries the match engine reads: the participant's and the ones
   *  heard from the hosts they read (CT3 shapes). */
  readonly entries: Iterable<MatchEntry>
  /** What the entry holds under a word: the draft's `read`. Left out, the
   *  entry says nothing yet and nothing is laid nearest. */
  readonly read?: (word: string) => readonly DecorValue[]
  readonly lists?: MatchOptions['lists']
  readonly limit?: number
}

/** The humidor's aspect: the cigar's name among the catalog's cigars, and
 *  the three things it offers a scene that asks (see the head of this file). */
export interface HumidorAspect extends DecorAspect {
  readonly names: true
  choices(): Promise<HumidorCard[]>
  /** The cards laid nearest: suggestions among the catalog's cigars. Every
   *  humidor standing lays them nearest. */
  suggestions(ask: HumidorSuggestionsAsk): Promise<HumidorCard[]>
  /** The drawer with each cigar once: the nearest, and the rest without them. */
  drawer(ask: HumidorSuggestionsAsk): Promise<{ items: HumidorCard[]; suggestions: HumidorCard[] }>
  /** A card was chosen, or words were written: set the entry's cigar.
   *  Answers the record's signature, or null where none could be named. */
  chose(choice: Pick<DecorChoice, 'label' | 'id'>, draft?: Pick<DecorDraft, 'set'> | null): Promise<string | null>
}

const SIG = /^[0-9a-f]{64}$/

/** Who hears the cards laid nearest: every humidor standing. */
const nearestHeard = new Set<(sigs: readonly string[]) => void>()

/** A record's own words: its folds, unfolded as a maker's name is written. */
const unfoldedWords = (cigar: CatalogCigar): CigarWords => {
  const say = (fold: string | undefined): string | undefined =>
    fold ? fold.split('-').filter(Boolean).map(word => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(' ') : undefined
  const { brand, line, vitola, wrapper, origin } = cigar.record
  return Object.fromEntries(Object.entries({ brand: say(brand), line: say(line), vitola: say(vitola), wrapper: say(wrapper), origin: say(origin) })
    .filter(([, value]) => value !== undefined)) as unknown as CigarWords
}

/**
 * Words that make exactly the record `cigar` is: as someone wrote them where
 * the catalog heard them so, else its folds unfolded, else its folds as they
 * are (which always make it). Each is made and its signature compared before
 * it is answered: a cigar's bytes are never held under another signature.
 */
export async function humidorRecordWords(cigar: CatalogCigar): Promise<CigarWords | null> {
  const { brand, line, vitola, wrapper, origin } = cigar.record
  const folds = Object.fromEntries(Object.entries({ brand, line, vitola, wrapper, origin }).filter(([, value]) => value !== undefined)) as unknown as CigarWords
  for (const words of [cigar.written, unfoldedWords(cigar), folds]) {
    if (!words) continue
    const made = await makeCigarRecord(words)
    if (made.ok && made.sig === cigar.sig) return words
  }
  return null
}

/** The aspect, asking the hive's catalog (or the one handed in, for a spec),
 *  and the house's examples where that catalog holds no cigar yet. */
export function humidorAspect(
  catalogOf: () => HumidorCatalog | null = humidorCatalog,
  houseOf: () => Promise<readonly HouseCigar[]> = houseCigars,
): HumidorAspect {
  // Every cigar dealt as a card, by its signature: a card chosen after the
  // catalog let it go is still that cigar.
  const dealt = new Map<string, CatalogCigar>()
  const deal = (catalog: readonly CatalogCigar[]): void => { for (const cigar of catalog) if (SIG.test(cigar.sig)) dealt.set(cigar.sig, cigar) }
  const suggestions = async (ask: HumidorSuggestionsAsk): Promise<HumidorCard[]> => {
    const catalog = await catalogNow(catalogOf())
    deal(catalog)
    const read = ask.read ?? ((): readonly DecorValue[] => [])
    let chosen: readonly DecorValue[] = []
    try { chosen = read(HUMIDOR_CIGAR_WORD) } catch { chosen = [] }
    const cards = humidorSuggestions({
      catalog,
      entries: ask.entries,
      query: humidorQuery(read),
      exclude: chosen.filter((value): value is string => typeof value === 'string'),
      ...(ask.lists ? { lists: ask.lists } : {}),
      ...(ask.limit !== undefined ? { limit: ask.limit } : {}),
    }, humidorWord)
    const sigs = Object.freeze(cards.map(card => card.id))
    for (const hear of [...nearestHeard]) { try { hear(sigs) } catch { /* that humidor is going */ } }
    return cards
  }
  const choices = async (): Promise<HumidorCard[]> => {
    const source = catalogOf()
    const catalog = await catalogNow(source)
    deal(catalog)
    if (!source) return humidorCards(catalog, humidorWord)
    // An empty humidor is not a bare box: it offers the house's own examples
    // (journal/choices/house-cigars.ts, D-31), each saying it is one where a
    // card says where it came from. Chosen, one is the participant's, and the
    // others STAY OFFERED BESIDE IT (W3-12 owed 2): which examples lie beside
    // the catalog is the one chooser's rule (`houseBeside`), never a second.
    let house: readonly HouseCigar[] = []
    try { house = await houseOf() } catch { house = [] }
    const examples = houseBeside(catalog, house, true).map(houseOffered)
    deal(examples)
    const note = cigarOfferWord(CIGAR_OFFER_KEYS.house)
    // An example the catalog holds (it was chosen once) still says it is the house's.
    const theirs = new Set(house.map(one => one.sig))
    const held = humidorCards(catalog, humidorWord).map(card => theirs.has(card.id)
      ? humidorCard(catalog.find(cigar => cigar.sig === card.id)!, humidorWord, note, card.group) : card)
    return [...held, ...examples.map(cigar => humidorCard(cigar, humidorWord, note))]
  }
  return Object.freeze({
    part: humidorEnglish(HUMIDOR_KEYS.part),
    partKey: HUMIDOR_KEYS.part,
    names: true as const,
    choices,
    suggestions,
    async drawer(ask: HumidorSuggestionsAsk): Promise<{ items: HumidorCard[]; suggestions: HumidorCard[] }> {
      const near = await suggestions(ask)
      return humidorDrawer(await choices(), near)
    },
    async chose(choice: Pick<DecorChoice, 'label' | 'id'>, draft?: Pick<DecorDraft, 'set'> | null): Promise<string | null> {
      const catalog = catalogOf()
      const held = await catalogNow(catalog)
      // A cigar named, of the catalog or once dealt from it: its bytes are
      // held, so the entry naming it can be read back. The words kept are
      // ones that make exactly its record, so nothing is held under another
      // signature, and it is the participant's from now on.
      const hold = async (sig: string): Promise<void> => {
        const cigar = held.find(one => one.sig === sig) ?? dealt.get(sig)
        const words = cigar && catalog?.keep ? await humidorRecordWords(cigar) : null
        if (words) await catalog!.keep!(words).catch(() => null)
      }
      let sig: string | null = null
      const id = choice?.id
      if (typeof id === 'string' && SIG.test(id)) {
        // A card's id is the cigar: it is never made again from its words.
        sig = id
        await hold(sig)
      } else {
        const label = typeof choice?.label === 'string' ? choice.label : ''
        sig = humidorPicked(choice, held, humidorWord) ?? humidorNamed(label, held)
        if (sig) await hold(sig)
        else if (catalog?.keep) {
          const words = humidorWords(label, held, humidorWord)
          const made = words ? await catalog.keep(words).catch(() => null) : null
          if (made?.ok) sig = made.sig
        }
      }
      if (sig) {
        try { draft?.set(HUMIDOR_CIGAR_WORD, [sig]) } catch { /* the scene went */ }
      }
      return sig
    },
  })
}

// ── the instance ──────────────────────────────────────────────────────

/** One humidor, made: a decoration, and what a frame or a harness reads. */
export interface HumidorInstance extends DecorInstance<HumidorProps> {
  /** Whether it stands open (or is opening). */
  readonly isOpen: boolean
  /** How far its lid is open now, in radians from shut. */
  readonly lid: number
  /** What lies in it now. */
  readonly laid: readonly HumidorLaid[]
  /** The cigar whose tag shows: the one pointed at, else the one stepped to. */
  readonly focused: string | null
  /** How far each cigar stands out of the row now, in inches. */
  readonly lifted: ReadonlyMap<string, number>
  /** Its pictures' memory (its materials, its chart, its shadows, its tags), for a bench. */
  readonly textureBytes: number
  hovered(on: boolean): void
  carried(on: boolean): void
  /** A pointer is over a cigar in it (`toward`, -1 its foot to 1 its cap),
   *  or over none (null). What a frame's pointer does; a harness asks it too. */
  hovering(sig: string | null, toward?: number): void
  /** Lay these cigars nearest (the drawer's suggestions, by signature). */
  suggest(sigs: readonly string[]): void
  /** The box of a cigar in it, as a press or a pointer lands on it; null
   *  for one not in it. */
  partOf(sig: string): P.Container3D | null
  /** A seat for each cigar laid, asking for the cigar itself (`cigar-<sig>`),
   *  where it lies now: read every frame by the frame that draws it. */
  readonly seats: readonly DecorSeat[]
  /** A press on a cigar in a seat, by its seat's name: what a press on that
   *  cigar does. */
  tapSeat(seat: string): DecorAsk | void
}

/** The word each seat asks for: the cigar itself. */
export const HUMIDOR_CIGAR_GUEST = 'cigar'
/** Each cigar's box is labelled by its record (`journal:humidor:cigar:<sig>`),
 *  so a frame or a harness can find it. */
export const HUMIDOR_CIGAR_LABEL = 'journal:humidor:cigar:'
/** A cigar's seat, by its record's signature, and the signature a seat names. */
export const cigarSeatName = (sig: string): string => `cigar-${sig}`
export const sigOfSeat = (seat: string): string | null => (seat.startsWith('cigar-') ? seat.slice('cigar-'.length) : null)

/** How each cigar lies rolled about its own length, in radians: its band's
 *  face toward the eye (the chest is tipped by `HUMIDOR_TILT`, so a face
 *  turned back by as much is square to the viewer), the row's each a
 *  little either way of it, so their bands are not all in one line. */
export const HUMIDOR_ROLL = Object.freeze({ face: -HUMIDOR_TILT, variety: 0.15 })
/** How a cigar lies rolled in the row, by its place in it (the one on the
 *  desk lies square). */
export const humidorRoll = (index: number, chosen: boolean): number =>
  HUMIDOR_ROLL.face + (chosen ? 0 : (((index * 0.37) % 0.5) / 0.5 - 0.5) * 2 * HUMIDOR_ROLL.variety)
/** The box a press and a pointer find a cigar by, against the cigar it lies
 *  over: its radius times `round` all round (past its leaf's laps and its
 *  band's step, which stand a little proud of its radius), and `past`
 *  inches past each end, so a pointer over any of the cigar is over its box
 *  first (the nearest hit is the one found). */
export const HUMIDOR_HIT = Object.freeze({ round: 1.1, past: 0.05 })

/** A tint that changes nothing: what a textured material is tinted with. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

/** The tier one step down: what is inside it, which is seen small. */
const lower = (tier: Tier): Tier => (tier === 'high' ? 'mid' : 'low')

/** How large the chart is painted, by tier: its long side. */
const CHART_SIZE: Readonly<Record<Tier, number>> = { high: 768, mid: 512, low: 384 }
/** How finely the fittings and tags are painted, in pixels to the inch. */
const PAINT_PER_INCH: Readonly<Record<Tier, number>> = { high: 128, mid: 96, low: 72 }
/** How much the chart and the dial glow with their own paper, so they read
 *  in a dim room as well as a bright one. */
const PAPER_GLOW = 0.5
/** How far a cigar stands out of the row: pointed at, and laid nearest. */
const LIFT = Object.freeze({ pointed: 0.42, near: 0.14 })
/** How far a pointed cigar leans toward the pointer, at most, in radians. */
const LEAN = 0.1
/** The slip on a cigar laid nearest, in inches: the longest it is, how much
 *  of it is under the band, and how far out from the cigar's axis it lies,
 *  in the cigar's radii (on its leaf's laps, under its band's step). */
export const HUMIDOR_SLIP = Object.freeze({ most: 1.7, under: 0.12, over: 1.035 })
const SLIP = HUMIDOR_SLIP
/** How wide a tag is, in inches. */
const TAG_WIDE = 2.7
/** The kit's tag cut for the humidor's inch: its words about a fifth of an
 *  inch, as a tag tied to a cigar is lettered. Its sizes scale; its line and
 *  its note are parts of its words' size and stay. */
const TAG_INCH = 0.3
const inchTag = (m: TagMeasure, k: number): TagMeasure => Object.freeze({
  ...m, font: m.font * k, rise: m.rise * k, pad: m.pad * k, corner: m.corner * k, mark: m.mark * k,
  shadow: Object.freeze({ far: m.shadow.far * k, near: m.shadow.near * k }),
})
const HUMIDOR_TAG = inchTag(TAG_MEASURE, TAG_INCH)
/** The slip: the same tag, its words a little smaller (a shop's ticket),
 *  its paper close round them. */
const SLIP_TAG: TagMeasure = Object.freeze({ ...inchTag(TAG_MEASURE, TAG_INCH * 0.8), pad: 0.09, rise: 0.02 })
/** Where a cigar's band ends toward its foot, in inches from its middle. */
const bandOf = (vitola: CigarVitola, maker: string): { readonly foot: number } => ({ foot: cigarBandFoot(vitola, !!maker.trim()) })

/** Where a cigar stands, in the chest: its middle, how it is turned on the
 *  desk (`yaw`) and about its own length (`roll`). */
interface Pose { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; readonly roll: number }

/** One cigar as it lies: where it is going, how far it stands out of the
 *  row, its shadow, the box it is found by, and the slip it wears when laid
 *  nearest. */
interface Held {
  spot: HumidorLaid
  readonly seat: P.Container3D
  readonly lifter: P.Container3D
  readonly roller: P.Container3D
  readonly hit: P.Container3D
  readonly shadow: ContactShadow | null
  slip: { readonly mesh: P.Mesh3D; readonly owned: Owned; readonly bytes: number } | null
  from: Pose
  to: Pose
  start: number
  span: number
  arc: number
  lift: number
  lean: number
  toward: number
}

/** The quad the chart is pasted on: facing into the box (-z) when the lid is
 *  shut, so it faces the room when the lid stands open; its top at the
 *  lid's free edge, which is uppermost then. */
function chartQuad(p3d: Pixi3D, wide: number, tall: number): P.Geometry3D {
  // The kit's flat quad turned over about its width (y and z negated, its
  // winding kept), so its picture's top runs along its lower edge.
  const quad = flatQuad(wide, tall)
  for (let at = 0; at < quad.positions.length; at += 3) {
    quad.positions[at + 1] = -quad.positions[at + 1]!
    quad.positions[at + 2] = -quad.positions[at + 2]!
    quad.normals[at + 2] = -quad.normals[at + 2]!
  }
  return new p3d.Geometry3D(quad)
}

/** A material handed a picture of its own, its surface kept: the picture
 *  once across the shape, and, where asked, a glow of its own colours; a
 *  picture with clear edges (a slip, its shadow round it) is `cut`. */
function pictured(made: MadeMaterial, lent: DecorContext, picture: Texture, glow = 0, cut = false): P.BaseMaterial3D {
  return made.material.clone({
    baseColor: NEUTRAL(),
    baseColorTexture: picture,
    uvTransform: new lent.pixi.Matrix(),
    ...(glow > 0 ? { emissive: { color: NEUTRAL(), strength: glow, texture: picture } } : {}),
    ...(cut ? { alphaMode: 'blend' } : {}),
  } as P.BaseMaterial3DOptions)
}

/** A slip's picture bent round a cigar: a part of a tube of radius
 *  `radius` about x, from `left` to `right` along it, its picture's middle
 *  row on the tube's +z and its top row toward +y, `tall` round it. */
export function slipArrays(left: number, right: number, tall: number, radius: number, steps = 8): { positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array } {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = []
  const sweep = tall / radius
  for (let j = 0; j <= steps; j++) {
    const v = j / steps
    const angle = (0.5 - v) * sweep
    const ny = Math.sin(angle), nz = Math.cos(angle)
    for (const [x, u] of [[left, 0], [right, 1]] as const) {
      positions.push(x, radius * ny, radius * nz)
      normals.push(0, ny, nz)
      uvs.push(u, v)
    }
  }
  for (let j = 0; j < steps; j++) {
    const a = j * 2, b = a + 1, c = a + 2, d = a + 3
    // Counter-clockwise seen from outside the tube.
    indices.push(a, c, b, b, c, d)
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}

/** Make one humidor. Exported for the harnesses that ask more of it. */
export function makeHumidor(context: DecorContext, given?: Partial<HumidorProps>, catalogOf: () => HumidorCatalog | null = humidorCatalog): HumidorInstance {
  const { pixi, p3d, scene } = context
  const look: Look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = (): boolean => !!scene?.calm
  const support: MaterialSupport = materialSupport(context)
  const owned = new Owned()
  const made: MadeMaterial[] = []
  const shadows: ContactShadow[] = []
  const unhooks: (() => void)[] = []
  const B = HUMIDOR_BOX
  const perInch = PAINT_PER_INCH[tier]
  let props: HumidorProps = { wood: HUMIDOR_SCHEMA.wood.default, open: HUMIDOR_SCHEMA.open.default, ...given } as HumidorProps
  let gone = false
  let paintedBytes = 0

  const material = (name: 'wood' | 'brass' | 'paper', options: Parameters<typeof makeMaterial>[2]): MadeMaterial => {
    const one = makeMaterial(context, name, { support, ...options })
    made.push(one)
    return one
  }
  const plain = (colour: string, shininess = 12, strength = 0.15): P.BaseMaterial3D =>
    owned.thing(new p3d.PhongMaterial({ baseColor: toNumber(colour), specularColor: NEUTRAL(), shininess, specularStrength: strength }))
  /** A canvas painted once, as a texture, counted. */
  const painting = (width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void, owner: Owned = owned): Texture => {
    const made_ = blankCanvas(Math.max(2, Math.round(width)), Math.max(2, Math.round(height)))
    if (made_.ctx) paint(made_.ctx)
    paintedBytes += Math.round(made_.canvas.width * made_.canvas.height * 4 * (4 / 3))
    return owner.texture(canvasTexture({ pixi }, made_.canvas, { repeat: false, anisotropy: Math.min(4, support.anisotropy) }))
  }

  const node = new p3d.Container3D()
  node.label = 'journal:humidor'
  // It is centred on its node as it is seen: tipped, then its middle moved
  // to the node's.
  const frame = new p3d.Container3D({ parent: node })
  frame.position.set(-HUMIDOR_MIDDLE[0], -HUMIDOR_MIDDLE[1], -HUMIDOR_MIDDLE[2])
  const body = new p3d.Container3D({ parent: frame })
  body.rotation.x = HUMIDOR_TILT
  const mesh = (geometry: P.Geometry3D, with_: P.BaseMaterial3D, parent: P.Container3D, own = true): P.Mesh3D =>
    new p3d.Mesh3D({ geometry: own ? owned.thing(geometry) : geometry, material: with_, parent, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
  const cube = (long: number, across: number, tall: number): P.Geometry3D => new p3d.CubeGeometry({ width: long, height: across, depth: tall })
  const board = (long: number, across: number, tall: number, grain: 'x' | 'y', tile: GrainTile, chamfer = 0): P.Geometry3D =>
    new p3d.Geometry3D(boardArrays(long, across, tall, grain, tile, chamfer))

  // What it is made of: its wood outside, cedar inside, brass for its
  // fittings, paper for its chart and its dial, each a material
  // of the look's presets. The grain is laid by the inch (humidor-shapes.ts),
  // so each picture is laid once across its tile.
  let outside = material('wood', { tint: props.wood, tier, seed: 23, repeat: [1, 1] })
  const cedar = material('wood', { tint: 'honey', tier: lower(tier), seed: 41, repeat: [1, 1] })
  const brass = material('brass', { tier: lower(tier), seed: 5 })
  const paper = material('paper', { tier: lower(tier), seed: 3 })
  let reveal = plain(deepen(MATERIAL_TINT.wood[props.wood], 0.62), 6, 0.04)
  const outsideMeshes: P.Mesh3D[] = []
  const revealMeshes: P.Mesh3D[] = []
  const clasp = new Set<P.Container3D>()

  const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
  let hinge!: P.Container3D
  try {
    // The shadow first, so it is drawn behind everything: the chest's
    // footprint, standing off the desk by its whole height.
    const under = makeContactShadow(context, { look, fall }, { width: B.length, depth: B.width, lift: TOTAL, level: 'contact', round: false, tier })
    shadows.push(under)
    under.node.position.z = BOTTOM - 0.02
    body.addChildAt(under.node, 0)

    // The body: floor, walls, the cedar inside them, the reveal under the rim.
    for (const piece of humidorPieces()) {
      const of = piece.of === 'outside' ? outside.material : piece.of === 'cedar' ? cedar.material : reveal
      const one = mesh(board(piece.long, piece.across, piece.tall, piece.grain, piece.of === 'cedar' ? CEDAR_GRAIN : OUTSIDE_GRAIN), of, body)
      one.position.set(piece.x, piece.y, piece.z)
      if (piece.of === 'outside') outsideMeshes.push(one)
      if (piece.of === 'reveal') revealMeshes.push(one)
    }
    // The catch on the front wall, under the clasp.
    const catchPlate = mesh(cube(0.62, 0.05, 0.42), brass.material, body)
    catchPlate.position.set(0, -B.width / 2 - 0.025, RIM - 0.26)
    clasp.add(catchPlate)
    // The hinges along the back, at the rim: brass barrels lying along x.
    for (const side of [-1, 1]) {
      const barrel = mesh(new p3d.CylinderGeometry({ radiusTop: 0.09, radiusBottom: 0.09, height: 1.1, radialSegments: tier === 'low' ? 8 : 14, heightSegments: 1, openEnded: false }), brass.material, body)
      barrel.rotation.z = Math.PI / 2
      barrel.position.set(side * B.length / 3, B.width / 2 + 0.03, RIM)
    }

    // The lid, hung from its hinge line at the back of the rim: one board,
    // its top edges chamfered.
    hinge = new p3d.Container3D({ parent: body })
    hinge.position.set(0, B.width / 2, RIM)
    const lidMesh = mesh(board(B.length, B.width, B.lid, 'x', OUTSIDE_GRAIN, CHAMFER), outside.material, hinge)
    lidMesh.position.set(0, -B.width / 2, B.lid / 2)
    outsideMeshes.push(lidMesh)
    // The engraved brass plate on its top, toward the front: a thin brass
    // board, its engraving laid on its face.
    const plateWide = 2.4, plateTall = 0.9, plateThick = 0.04
    const plate = mesh(board(plateWide, plateTall, plateThick, 'x', { along: 2, across: 1 }), brass.material, hinge)
    plate.position.set(0, -B.width / 2 - 1.25, B.lid + plateThick / 2)
    const plateTexture = painting(plateWide * perInch, plateTall * perInch, ctx => paintPlate(ctx, ctx.canvas.width, ctx.canvas.height))
    const engraved = mesh(new p3d.Geometry3D(flatQuad(plateWide, plateTall)), owned.thing(pictured(brass, context, plateTexture)), hinge)
    engraved.position.set(0, -B.width / 2 - 1.25, B.lid + plateThick + 0.002)
    clasp.delete(engraved)
    // The hygrometer, toward the back: a brass bezel, a cream face, a needle.
    const dial = new p3d.Container3D({ parent: hinge })
    dial.position.set(0, -B.width / 2 + 1.05, B.lid)
    const round = tier === 'low' ? 16 : 32
    const bezel = mesh(new p3d.CylinderGeometry({ radiusTop: 0.56, radiusBottom: 0.6, height: 0.08, radialSegments: round, heightSegments: 1, openEnded: false }), brass.material, dial)
    bezel.rotation.x = Math.PI / 2
    bezel.position.set(0, 0, 0.04)
    const faceTexture = painting(perInch, perInch, ctx => paintDial(ctx, ctx.canvas.width))
    const face = mesh(new p3d.Geometry3D(discArrays(0.47, round)), owned.thing(pictured(paper, context, faceTexture, PAPER_GLOW * 0.5)), dial)
    face.position.set(0, 0, 0.085)
    const needle = mesh(cube(0.028, 0.4, 0.012), plain(MATERIAL_TINT.ink.sepia, 20, 0.2), dial)
    // The needle turns about the face's middle, pointing to what it reads.
    needle.position.set(Math.sin(dialAngle(DIAL_READS)) * 0.17, Math.cos(dialAngle(DIAL_READS)) * 0.17, 0.095)
    needle.rotation.z = -dialAngle(DIAL_READS)
    // The clasp on the lid's front edge.
    const hasp = mesh(cube(0.5, 0.06, 0.5), brass.material, hinge)
    hasp.position.set(0, -B.width - 0.03, B.lid * 0.25)
    clasp.add(hasp)

    // The chart pasted inside the lid, on paper that glows a little of its own.
    const long = CHART_SIZE[tier]
    const wide = INSIDE.length - 0.1, tall = INSIDE.width - 0.1
    const chartTexture = painting(long, Math.round(long * (tall / wide)), ctx => { paintChart(ctx, ctx.canvas.width, ctx.canvas.height) })
    const chart = mesh(chartQuad(p3d, wide, tall), owned.thing(pictured(paper, context, chartTexture, PAPER_GLOW)), hinge)
    chart.position.set(0, -B.width / 2, -0.004)
  } catch (error) {
    for (const shadow of shadows.splice(0)) shadow.destroy()
    for (const one of made.splice(0)) one.destroy()
    owned.release(node)
    throw error
  }

  // ── what lies in it: the cigar itself, asked for by seat ──
  // Each cigar is the cigar artifact, whole, asked for by a seat of the
  // humidor's (`seats`), and drawn by the frame at true scale where the seat
  // says. Here are only what the humidor itself lays with it: where it goes
  // (a pose, a lift, a lean, its flight), the box a press and a pointer find
  // it by, the slip a cigar laid nearest wears, and its tag.
  const contents = new p3d.Container3D({ parent: body })
  const held = new Map<string, Held>()
  const owner = new Map<P.Container3D, string>()
  // The cigars whose seats are said (`seats`): every one laid before the
  // first step, then one more each step (`seatNext`); the row's only while
  // the lid is up (`rowSeen`).
  const revealed = new Set<string>()
  let stepping = false
  let laid: HumidorLaid[] = []
  let chosen: string | null = null
  let nearest: readonly string[] = []
  let pointed: string | null = null
  let stepped: string | null = null
  let now = 0

  /** Where a laid cigar rests: rolled so its band faces the eye, the row's
   *  a little either way (`humidorRoll`). */
  const restOf = (spot: HumidorLaid, index: number): Pose => ({
    x: spot.x + inchesOf(spot.vitola) / 2, y: spot.y, z: spot.z,
    yaw: spot.chosen ? 0.05 : 0,
    roll: humidorRoll(index, spot.chosen),
  })
  const inBox = (pose: Pose): boolean => pose.y > -B.width / 2
  const poseAt = (one: Held, time: number): { pose: Pose; flying: boolean } => {
    if (one.span <= 0) return { pose: one.to, flying: false }
    const t = Math.min(1, Math.max(0, (time - one.start) / one.span))
    if (t >= 1) return { pose: one.to, flying: false }
    const p = easeAt(EASE.camera, t)
    const lerp = (a: number, b: number): number => a + (b - a) * p
    // Out of the box and down onto the desk, or back: over the front wall,
    // the top of the path held flat while it crosses.
    const bump = 1 - (2 * t - 1) ** 8
    return {
      pose: { x: lerp(one.from.x, one.to.x), y: lerp(one.from.y, one.to.y), z: lerp(one.from.z, one.to.z) + one.arc * bump, yaw: lerp(one.from.yaw, one.to.yaw), roll: lerp(one.from.roll, one.to.roll) },
      flying: true,
    }
  }
  const flyTo = (one: Held, to: Pose): void => {
    const at = poseAt(one, now).pose
    if (calm()) { one.from = to; one.to = to; one.span = 0; return }
    const r = radiusOf(one.spot.vitola)
    const crosses = inBox(at) !== inBox(to)
    // Over the front wall, or over the cigars beside it.
    const top = crosses ? RIM + B.lip + r + 0.3 : Math.max(at.z, to.z) + 2 * r + 0.15
    one.from = at
    one.to = to
    one.arc = Math.max(0, top - Math.min(at.z, to.z))
    one.start = now
    one.span = (MOTION.depth + MOTION.settle) / 1000
  }
  /** The box a press and a pointer find a cigar by: as long and as thick as
   *  the cigar lying in it and a little more (`HUMIDOR_HIT`), drawing
   *  nothing. */
  const hitOf = (spot: HumidorLaid, parent: P.Container3D): P.Container3D => {
    const half = inchesOf(spot.vitola) / 2 + HUMIDOR_HIT.past, r = radiusOf(spot.vitola) * HUMIDOR_HIT.round
    const hit = new p3d.Container3D({ parent })
    hit.label = `${HUMIDOR_CIGAR_LABEL}${spot.sig}`
    const Box = (p3d as unknown as { Box?: new (min: P.Vector3, max: P.Vector3) => unknown }).Box
    if (Box) {
      ;(hit as unknown as { hitVolume: unknown }).hitVolume = new Box(new p3d.Vector3(-half, -r, -r), new p3d.Vector3(half, r, r))
    }
    hit.eventMode = 'static'
    return hit
  }
  /** The shadow the humidor lays under a cigar on what it rests on: as long
   *  as the cigar, a little narrower than it is round, soft. Made once with
   *  the cigar; it stays on the cedar (or the desk) while the cigar rises. */
  const shadowOf = (spot: HumidorLaid): ContactShadow | null => {
    try {
      const r = radiusOf(spot.vitola)
      const shadow = makeContactShadow(context, { look, fall }, { width: inchesOf(spot.vitola) * 0.94, depth: 2 * r * 0.8, lift: r, level: 'contact', round: true, tier: lower(tier) })
      contents.addChildAt(shadow.node, 0)
      return shadow
    } catch { return null }
  }
  const makeHeld = (spot: HumidorLaid, rest: Pose): Held => {
    const seat = new p3d.Container3D({ parent: contents })
    const lifter = new p3d.Container3D({ parent: seat })
    const roller = new p3d.Container3D({ parent: lifter })
    const hit = hitOf(spot, roller)
    const one: Held = { spot, seat, lifter, roller, hit, shadow: shadowOf(spot), slip: null, from: rest, to: rest, start: now, span: 0, arc: 0, lift: 0, lean: 0, toward: 0 }
    owner.set(hit, spot.sig)
    listen(hit, spot.sig)
    return one
  }
  const isInside = (part: P.Container3D, under: P.Container3D): boolean => {
    for (let at: P.Container3D | null = part; at; at = at.parent as P.Container3D | null) if (at === under) return true
    return false
  }
  const dropHeld = (one: Held): void => {
    slipOn(one, false)
    revealed.delete(one.spot.sig)
    for (const [part, sig] of owner) if (sig === one.spot.sig && isInside(part, one.seat)) owner.delete(part)
    one.shadow?.destroy()
    try { one.seat.destroy({ children: true }) } catch { /* already gone */ }
  }
  /** A tag of the kit's (kit/parts/tag), painted for the humidor's inch and
   *  laid on a flat quad: the paper always paper, lit by nothing, its
   *  shadow its own. Null where there is nothing to paint with. */
  const tagPiece = (words: string, note: string, measure: TagMeasure, most: number, blank: boolean, cover?: { left: number }) => {
    const picture = paintTag({ words, note, mark: blank ? 'none' : 'hole', cut: 'cut' }, look, {
      px: perInch, measure, most, blank, ...(cover ? { cover } : {}),
    })
    if (!picture) return null
    const mine = new Owned()
    const texture = mine.texture(canvasTexture({ pixi }, picture.canvas, { repeat: false, anisotropy: Math.min(4, support.anisotropy) }))
    const shape = mine.thing(new p3d.Geometry3D(flatQuad(picture.width, picture.height)))
    const sheet = mine.thing(new p3d.FlatMaterial({ baseColor: NEUTRAL(), baseColorTexture: texture, alphaMode: 'blend', fog: false }))
    const bytes = Math.round(picture.canvas.width * picture.canvas.height * 4 * (4 / 3))
    return { picture, shape, sheet, owned: mine, bytes }
  }
  /** The slip a cigar laid nearest wears: the kit's tag printed with the
   *  cigar's line, its end tucked under the band and the rest lying toward
   *  the foot, bent round the leaf on the side the band faces (toward the
   *  eye), so it never reaches over the cigar beside it. Paper lit by the
   *  room (the paper preset), a little of its own glow so it reads in a dim
   *  one; its rough cut edge and its shadow on the wrapper are painted. */
  const slipOn = (one: Held, on: boolean): void => {
    if (!on) {
      if (one.slip) {
        owner.delete(one.slip.mesh)
        try { one.slip.mesh.destroy() } catch { /* already gone */ }
        one.slip.owned.release()
        one.slip = null
      }
      return
    }
    if (one.slip) return
    const cigar = catalogHeld(catalogOf()).find(each => each.sig === one.spot.sig)
    const words = cigar ? cigarShortName(cigar) : ''
    // Its covered end is its right (toward the band, +x), so its words read
    // upright from the front.
    const picture = paintTag({ words, note: '', mark: 'none', cut: 'cut' }, look, {
      px: perInch * 2, measure: SLIP_TAG, most: SLIP.most, blank: true, cover: { right: SLIP.under },
    })
    if (!picture) return
    const mine = new Owned()
    const r = radiusOf(one.spot.vitola)
    // Its covered end under the band's foot edge, the rest toward the foot
    // (the cigar's foot lies toward -x in the chest); the picture runs
    // `near` before the slip and `far` after it.
    const band = bandOf(one.spot.vitola, one.spot.maker)
    const { near, far } = SLIP_TAG.shadow
    const right = band.foot + SLIP.under + far
    const left = right - picture.width
    const lie = r * SLIP.over
    const shape = mine.thing(new p3d.Geometry3D(slipArrays(left, right, picture.height, lie)))
    const texture = mine.texture(canvasTexture({ pixi }, picture.canvas, { repeat: false, anisotropy: Math.min(4, support.anisotropy) }))
    const sheet = mine.thing(pictured(paper, context, texture, PAPER_GLOW * 0.3, true))
    const slip = new p3d.Mesh3D({ geometry: shape, material: sheet, parent: one.roller, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
    // The slip's own middle on the face: the picture's middle is `far - near`
    // past it, round the tube.
    slip.rotation.x = ((far - near) / 2) / lie
    owner.set(slip, one.spot.sig)
    one.slip = { mesh: slip, owned: mine, bytes: Math.round(picture.canvas.width * picture.canvas.height * 4 * (4 / 3)) }
  }

  // Nothing is laid in a shut box until it opens, or a cigar is chosen to
  // lie in front of it: a chest that stays shut on the page never asks for
  // what is inside.
  let laidYet = false
  const lay = (): void => {
    if (gone) return
    if (!laidYet && !open && !chosen) return
    laidYet = true
    const next = humidorLaid(catalogHeld(catalogOf()), chosen, nearest)
    const keep = new Set(next.map(one => one.sig))
    for (const [sig, one] of [...held]) if (!keep.has(sig)) { dropHeld(one); held.delete(sig) }
    let row = 0
    for (const spot of next) {
      const rest = restOf(spot, spot.chosen ? 0 : row++)
      let one = held.get(spot.sig)
      if (!one) held.set(spot.sig, one = makeHeld(spot, rest))
      else if (one.to.x !== rest.x || one.to.y !== rest.y || one.to.z !== rest.z || one.to.yaw !== rest.yaw) {
        one.spot = spot
        flyTo(one, rest)
      }
      one.spot = spot
      slipOn(one, spot.near && !spot.chosen)
    }
    laid = next
    if (!stepping || calm()) seatAll()
    if (stepped && !held.has(stepped)) stepped = null
    if (pointed && !held.has(pointed)) pointed = null
    showTag()
    place(0)
  }
  /** Seat the next cigar laid and not yet seated: the chosen one first,
   *  then the nearest, then the row as it lies. */
  const seatNext = (): void => {
    if (revealed.size >= held.size) return
    const waiting = laid.filter(spot => held.has(spot.sig) && !revealed.has(spot.sig) && seatable(spot))
    const next = waiting.find(spot => spot.chosen) ?? waiting.find(spot => spot.near) ?? waiting[0]
    if (next) revealed.add(next.sig)
  }
  /** Seat every cigar that can be seated now. */
  function seatAll(): void {
    for (const one of held.values()) if (seatable(one.spot)) revealed.add(one.spot.sig)
  }
  /** Whether the row in the box is seen: the lid open or opening, or still
   *  falling (a lid lifted a crack under the pointer shows nothing of it).
   *  A shut box seats only the cigar on the desk: what lies inside it is
   *  never made while nobody can see it. */
  function rowSeen(): boolean { return open || angleAt(now) > HUMIDOR_AJAR + 0.05 }
  function seatable(spot: HumidorLaid): boolean { return spot.chosen || rowSeen() }

  // ── the tag: the kit's, with the cigar's name and what is pencilled
  // under its card ──
  let tag: { sig: string; mesh: P.Mesh3D; owned: Owned; bytes: number } | null = null
  const focus = (): string | null => pointed ?? stepped
  const showTag = (): void => {
    const sig = focus()
    if (tag && tag.sig === sig) return
    if (tag) {
      owner.delete(tag.mesh)
      try { tag.mesh.destroy() } catch { /* already gone */ }
      tag.owned.release()
      tag = null
    }
    const one = sig ? held.get(sig) : undefined
    const cigar = sig ? catalogHeld(catalogOf()).find(each => each.sig === sig) : undefined
    if (!one || !cigar || !sig) return
    const card = humidorCard(cigar, humidorWord)
    const piece = tagPiece(card.label, card.note ?? '', HUMIDOR_TAG, TAG_WIDE, false)
    if (!piece) return
    const r = radiusOf(one.spot.vitola)
    const on = new p3d.Mesh3D({ geometry: piece.shape, material: piece.sheet, parent: one.lifter, castShadow: false, receiveShadow: false, eventMode: 'none' })
    // It lies on the cigar toward its foot, tipped up toward the viewer, a
    // little in front of it.
    const { slip, tall, offset } = piece.picture
    on.position.set(-inchesOf(one.spot.vitola) / 2 + slip / 2 - 0.15 + offset.x, -r - tall * 0.3 + offset.y, r + 0.12)
    on.rotation.x = 0.45
    on.rotation.z = -0.04
    tag = { sig, mesh: on, owned: piece.owned, bytes: piece.bytes }
  }

  // ── the pointer, on each cigar's box ──
  function listen(part: P.Container3D, sig: string): void {
    const on = (part as unknown as { on?: (type: string, handler: (event: unknown) => void) => void }).on
    if (typeof on !== 'function') return
    on.call(part, 'pointerenter', () => instance.hovering(sig, held.get(sig)?.toward ?? 0))
    on.call(part, 'pointerleave', () => { if (pointed === sig) instance.hovering(null) })
    on.call(part, 'pointermove', (event: unknown) => {
      const x = (event as { hit3D?: { localPoint?: { x?: number } } })?.hit3D?.localPoint?.x
      const one = held.get(sig)
      // The box is centred on the cigar, its cap toward +x.
      if (typeof x === 'number' && one) instance.hovering(sig, x / (inchesOf(one.spot.vitola) / 2))
    })
  }

  /** Each cigar's seat, as it stands now: where its pose, its lift and its
   *  lean put it in the chest, said in the node's own frame (the chest is
   *  tipped by its tilt and centred on the node). The cigar lies along it
   *  foot first toward -x, its own z out of what it lies on. */
  const seatOf = (one: Held): DecorSeat => {
    const { pose } = poseAt(one, now)
    const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw)
    const cl = Math.cos(-one.lean), sl = Math.sin(-one.lean)
    const cr = Math.cos(pose.roll), sr = Math.sin(pose.roll)
    // About its own length (the roller), about y (the lifter), about z (the seat).
    const turned = (v: V3): V3 => {
      const rolled: V3 = [v[0], v[1] * cr - v[2] * sr, v[1] * sr + v[2] * cr]
      const leant: V3 = [rolled[0] * cl + rolled[2] * sl, rolled[1], rolled[2] * cl - rolled[0] * sl]
      return [leant[0] * cy - leant[1] * sy, leant[0] * sy + leant[1] * cy, leant[2]]
    }
    const placed = (p: V3): { x: number; y: number; z: number } => {
      const seen = tipped(p)
      return { x: seen[0] - HUMIDOR_MIDDLE[0], y: seen[1] - HUMIDOR_MIDDLE[1], z: seen[2] - HUMIDOR_MIDDLE[2] }
    }
    const way = (v: V3): { x: number; y: number; z: number } => { const seen = tipped(turned(v)); return { x: seen[0], y: seen[1], z: seen[2] } }
    const { vitola, shade, maker } = one.spot
    return {
      name: cigarSeatName(one.spot.sig),
      at: placed([pose.x, pose.y, pose.z + one.lift]),
      // As long as the cigar, and wide enough for it: it is drawn at its
      // own size, an inch to every 2.54 of its centimetres.
      room: { x: inchesOf(vitola), y: INSIDE.width },
      right: way([-1, 0, 0]),
      up: way([0, -1, 0]),
      asks: { word: HUMIDOR_CIGAR_GUEST, props: { vitola, shade, lit: false, maker } },
    }
  }

  // ── the lid's motion ──
  const atDepth = (scene?.level ?? 0) > 0
  let open = props.open || atDepth
  let hover = false
  let move = { from: open ? HUMIDOR_OPEN : 0, to: open ? HUMIDOR_OPEN : 0, start: 0, span: 0 }
  const angleAt = (time: number): number => {
    if (move.span <= 0) return move.to
    const t = Math.min(1, Math.max(0, (time - move.start) / move.span))
    return move.from + (move.to - move.from) * easeAt(EASE.arrive, t)
  }
  const show = (): void => { hinge.rotation.x = -angleAt(now) }
  const lidTo = (to: number, ms: number): void => {
    if (gone) return
    const at = angleAt(now)
    if (Math.abs(at - to) < 1e-6 && Math.abs(move.to - to) < 1e-6) return
    move = { from: at, to, start: now, span: calm() ? 0 : ms / 1000 }
    show()
  }
  const target = (): number => (open ? HUMIDOR_OPEN : hover ? HUMIDOR_AJAR : 0)
  const openLid = (): void => {
    open = true
    if (!laidYet) lay()
    lidTo(target(), MOTION.depth)
  }
  const closeLid = (): void => {
    open = false
    pointed = null
    stepped = null
    showTag()
    lidTo(target(), MOTION.depth)
  }
  show()

  /** Stand every cigar's box, slip and tag where it is now: in flight, out
   *  of the row, leaning. Its seat is read from the same. */
  const place = (seconds: number): void => {
    // A state shows within its time: most of the way in a third of it.
    const toward = calm() ? 1 : 1 - Math.exp(-Math.max(0, seconds) / (MOTION.state / 3000))
    for (const [sig, one] of held) {
      const { pose, flying } = poseAt(one, now)
      const wantLift = open || one.spot.chosen ? (sig === focus() ? LIFT.pointed : one.spot.near ? LIFT.near : 0) : 0
      const wantLean = sig === pointed ? LEAN * one.toward : 0
      one.lift += (wantLift - one.lift) * toward
      one.lean += (wantLean - one.lean) * toward
      if (Math.abs(one.lift - wantLift) < 1e-4) one.lift = wantLift
      if (Math.abs(one.lean - wantLean) < 1e-5) one.lean = wantLean
      one.seat.position.set(pose.x, pose.y, pose.z)
      one.seat.rotation.z = pose.yaw
      one.lifter.position.z = one.lift
      // Leaning toward the pointer: that end rises.
      one.lifter.rotation.y = -one.lean
      one.roller.rotation.x = pose.roll
      // The cigar itself is drawn by its seat; its box is not found while
      // it flies, nor before it is seated.
      const shown = revealed.has(sig)
      one.hit.eventMode = flying || !shown ? 'none' : 'static'
      if (one.slip) one.slip.mesh.visible = shown
      // Its shadow stays on what it rests on (the cedar, or the desk for the
      // one chosen), under where it rests, and widens as it rises.
      if (one.shadow) {
        const rest = one.to
        one.shadow.node.visible = shown && !flying
        one.shadow.node.position.set(rest.x, rest.y, (one.spot.chosen ? BOTTOM : FLOOR_TOP) + 0.004)
        one.shadow.node.rotation.z = rest.yaw
        const spread = 1 + one.lift * 0.8
        one.shadow.node.scale.set(spread, spread, 1)
      }
    }
  }

  // ── following the entry, the catalog and the drawer ──
  const draft = scene?.draft
  const readChosen = (): string | null => {
    let picked: readonly DecorValue[] = []
    try { picked = draft?.read(HUMIDOR_CIGAR_WORD) ?? [] } catch { picked = [] }
    const sig = picked.find((value): value is string => typeof value === 'string' && SIG.test(value))
    return sig ?? null
  }
  chosen = readChosen()
  lay()
  if (draft) {
    try {
      unhooks.push(draft.watch(word => {
        if (word !== HUMIDOR_CIGAR_WORD || gone) return
        const next = readChosen()
        if (next === chosen) return
        chosen = next
        // The one chosen is lifted out onto the desk; the box stays open.
        lay()
      }))
    } catch { /* a draft that cannot be watched is read once */ }
  }
  const catalog = catalogOf()
  if (catalog?.addEventListener) {
    const heard = (): void => lay()
    catalog.addEventListener('change', heard)
    unhooks.push(() => catalog.removeEventListener?.('change', heard))
    // What was kept before is read once; what it holds is laid when it has.
    void catalogNow(catalog).then(() => lay())
  }
  const hearNearest = (sigs: readonly string[]): void => instance.suggest(sigs)
  nearestHeard.add(hearNearest)
  unhooks.push(() => nearestHeard.delete(hearNearest))

  // ── choosing from the box ──
  const aspect = humidorAspect(catalogOf)
  const take = (sig: string): void => {
    if (gone || sig === chosen) return
    if (!draft) { chosen = sig; lay(); return }
    void aspect.chose({ label: '', id: sig }, draft)
  }
  const row = (): string[] => laid.filter(one => !one.chosen).map(one => one.sig)
  /** A press on a cigar: shut, the box is opened to it; open, it is the one;
   *  the one already chosen asks for the drawer. */
  const pressCigar = (sig: string): DecorAsk | void => {
    if (!open) { openLid(); return 'use' }
    if (sig === chosen) return 'use'
    take(sig)
  }

  const acts: readonly DecorAct[] = Object.freeze([
    { key: HUMIDOR_KEYS.open, label: humidorEnglish(HUMIDOR_KEYS.open), ready: () => !open, run: (): DecorAsk => { openLid(); return 'use' } },
    { key: HUMIDOR_KEYS.choose, label: humidorEnglish(HUMIDOR_KEYS.choose), ready: () => open, run: (): DecorAsk => 'use' },
    {
      key: HUMIDOR_KEYS.next, label: humidorEnglish(HUMIDOR_KEYS.next), ready: () => open && row().length > 0,
      run: (): void => {
        const sigs = row()
        if (!sigs.length) return
        const at = stepped ? sigs.indexOf(stepped) : -1
        stepped = sigs[(at + 1) % sigs.length]!
        showTag()
      },
    },
    { key: HUMIDOR_KEYS.take, label: humidorEnglish(HUMIDOR_KEYS.take), ready: () => open && !!focus() && focus() !== chosen, run: (): void => { const sig = focus(); if (sig) take(sig) } },
    { key: HUMIDOR_KEYS.close, label: humidorEnglish(HUMIDOR_KEYS.close), ready: () => open, run: (): void => { closeLid() } },
  ])

  /** The cigar a part belongs to, or null. */
  const cigarOf = (part: P.Container3D | null | undefined): string | null => {
    for (let at = part; at; at = at.parent as P.Container3D | null) {
      const sig = owner.get(at)
      if (sig) return sig
    }
    return null
  }
  const isClasp = (part: P.Container3D | null | undefined): boolean => {
    for (let at = part; at; at = at.parent as P.Container3D | null) if (clasp.has(at)) return true
    return false
  }

  const instance: HumidorInstance = {
    node,
    extent: HUMIDOR_EXTENT,
    rest: REST,
    portable: false,
    acts,
    get textureBytes() {
      return made.reduce((sum, one) => sum + one.textureBytes, 0) + shadows.reduce((sum, one) => sum + one.textureBytes, 0)
        + [...held.values()].reduce((sum, one) => sum + (one.slip?.bytes ?? 0) + (one.shadow?.textureBytes ?? 0), 0) + paintedBytes + (tag?.bytes ?? 0)
    },
    get seats(): readonly DecorSeat[] {
      return gone ? [] : [...held.values()].filter(one => revealed.has(one.spot.sig)).map(seatOf)
    },
    tapSeat(seat: string): DecorAsk | void {
      if (gone) return
      const sig = sigOfSeat(seat)
      if (sig && held.has(sig)) return pressCigar(sig)
    },
    get isOpen() { return open },
    get lid() { return angleAt(now) },
    get laid() { return laid },
    get focused() { return focus() },
    get lifted() { return new Map([...held].map(([sig, one]) => [sig, one.lift])) },
    hovered(on: boolean): void {
      hover = on
      if (!open) lidTo(target(), MOTION.state)
    },
    carried(on: boolean): void {
      if (on) { hover = false; closeLid(); lidTo(0, MOTION.settle) }
    },
    hovering(sig: string | null, toward = 0): void {
      if (gone) return
      const next = sig && held.has(sig) && (open || held.get(sig)!.spot.chosen) ? sig : null
      if (next) held.get(next)!.toward = Math.max(-1, Math.min(1, Number.isFinite(toward) ? toward : 0))
      if (next === pointed) return
      pointed = next
      showTag()
    },
    partOf(sig: string): P.Container3D | null {
      return held.get(sig)?.hit ?? null
    },
    suggest(sigs: readonly string[]): void {
      if (gone) return
      const next = sigs.filter(sig => typeof sig === 'string' && SIG.test(sig))
      if (next.length === nearest.length && next.every((sig, i) => sig === nearest[i])) return
      nearest = Object.freeze(next)
      lay()
    },
    update(seconds: number, time: number): void {
      if (gone) return
      now = time
      // The row lets its seats go once the lid is down; from the first step
      // on, what is laid is seated a cigar a step.
      if (!rowSeen()) for (const one of held.values()) if (!one.spot.chosen) revealed.delete(one.spot.sig)
      if (stepping && !calm()) seatNext()
      else seatAll()
      stepping = true
      show()
      place(seconds)
    },
    tap: (part?: P.Container3D): DecorAsk | void => {
      if (gone) return
      const sig = cigarOf(part)
      if (sig) return pressCigar(sig)
      if (isClasp(part) && open) { closeLid(); return }
      if (!open) openLid()
      // Anywhere else, open or opened: the drawer.
      return 'use'
    },
    set(next: Partial<HumidorProps>): void {
      if (gone) return
      const wood = next.wood !== undefined && (HUMIDOR_WOODS as readonly string[]).includes(next.wood) ? next.wood : props.wood
      if (wood !== props.wood) {
        const fresh = material('wood', { tint: wood, tier, seed: 23, repeat: [1, 1] })
        for (const one of outsideMeshes) one.material = fresh.material
        made.splice(made.indexOf(outside), 1)
        outside.destroy()
        outside = fresh
        const dark = plain(deepen(MATERIAL_TINT.wood[wood], 0.62), 6, 0.04)
        for (const one of revealMeshes) one.material = dark
        reveal = dark
      }
      const opened = typeof next.open === 'boolean' ? next.open : props.open
      props = { ...props, wood, open: opened } as HumidorProps
      if (typeof next.open === 'boolean') (opened || atDepth ? openLid : closeLid)()
    },
    dispose(): void {
      if (gone) return
      gone = true
      for (const unhook of unhooks.splice(0)) { try { unhook() } catch { /* already gone */ } }
      for (const shadow of shadows.splice(0)) shadow.destroy()
      for (const one of held.values()) {
        try { slipOn(one, false) } catch { /* already gone */ }
        one.shadow?.destroy()
      }
      revealed.clear()
      const lastTag = tag
      tag = null
      try { owned.release(node) } finally {
        lastTag?.owned.release()
        held.clear()
        owner.clear()
        for (const one of made.splice(0)) one.destroy()
      }
    },
  }
  return instance
}

// ── the artifact ──────────────────────────────────────────────────────

/** The humidor, as an artifact: it stands as a prop in the word the seal
 *  held, tells the page which cigar this was, and is pictured shut. */
export const humidorDecor: DecorArtifactV2<typeof HUMIDOR_SCHEMA> & { readonly aspect: HumidorAspect } = Object.freeze({
  name: HUMIDOR_NAME,
  label: humidorEnglish(HUMIDOR_KEYS.label),
  labelKey: HUMIDOR_KEYS.label,
  hint: humidorEnglish(HUMIDOR_KEYS.hint),
  hintKey: HUMIDOR_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M20 48 L80 48 L80 76 L20 76 Z M46 56 L46 64 L54 64 L54 56 Z' },
    { path: 'M24 42 L30 26 L70 26 L76 42 Z' },
  ],
  aspect: humidorAspect(),
  role: 'prop' as const,
  schema: HUMIDOR_SCHEMA,
  // Shut, at rest: it does nothing until it is pressed.
  still: Object.freeze({ at: 0 }),
  make: (context: DecorContext, props?: HumidorProps) => makeHumidor(context, props),
})
