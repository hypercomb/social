// revolucionstyle.com/decor/look/surfaces.ts
//
// WHAT A PAGE'S SURFACES ARE MADE OF.
//
// journal-look.ts names every colour. This file names every RECIPE a page
// lays those colours in: how paper is lit, what its fibre is, how wood is
// grained, how a brass head catches the window, where a ruled line falls,
// what a drop of wax looks like. A recipe is a CSS value (a `background-image`
// or a `box-shadow`) written once here and read by name, so the drawer, the
// wall, a published door, the flat sheet and a tag are cut from one paper and
// one wood, and a change of stock is a change in this file.
//
// Nothing here is a colour of its own, and no colour is written here: every
// value is one of the look's roles, read through the scene's variable with
// the daylight value behind it (`role`), or one of the look's material
// tints. journal-look.ts is the one file in this folder that holds colour.
// The two ways a recipe mixes what it is given (`veil`, `blend`) hold none
// either; they are the kit's (kit/parts/colour-mix.ts), written once for
// every page.
//
// Paper is the daylight stock in every look. The recipes that are paper's
// own substance (`SHEET_FIBRE`) hold the daylight tints and are laid over
// the daylight plate; in an evening setting paper stays paper and carries
// the daylight inks (documentation/journal-art-direction.md, 2.4).
//
// The light is the look's: a window at the upper left (`KEY_FROM`). Every
// recipe is lighter toward it and deeper away from it.
//
// A surface painted on a canvas (a 3D card, a slip, a face) takes its paper
// from the kit's painter (kit/parts/paper-stock.ts), which reads the same
// tints.

import { blend, veil } from '../kit/parts/colour-mix.js'
import {
  ELEVATION, LOOK, MATERIAL_TINT, SPACE, TYPE, lookVar, rem,
  type ElevationName, type LookToken, type TypeName, type TypeStyle,
} from './journal-look.js'

// ── the words a recipe is written in ──────────────────────────────────

/** A role as CSS: the scene's variable, with the daylight value behind it
 *  for a surface that sets none. Where the variable is set (`lookVars`) it
 *  reads exactly as `lookVar` does. */
export const role = (token: LookToken): string => lookVar(token).replace(/\)$/, `,${LOOK[token]})`)

/** A length in rem, rounded so a sheet reads cleanly. */
export const len = (amount: number): string => rem(Math.round(amount * 10000) / 10000)

/** The look's shadow at a strength, through the scene's variable, so an
 *  evening setting's shadow is the one thrown. Never black. */
export const shade = (alpha: number): string => veil(role('shadow'), alpha * 100)

/** An elevation as a `box-shadow`, thrown in the setting's shadow. */
export const lift = (level: ElevationName): string =>
  ELEVATION[level].map(layer => `${len(layer.x)} ${len(layer.y)} ${len(layer.blur)} ${len(layer.spread)} ${shade(layer.alpha)}`).join(',')

const PAPER = MATERIAL_TINT.paper
const WOOD = MATERIAL_TINT.wood
const BRASS = MATERIAL_TINT.brass

// ── paper ─────────────────────────────────────────────────────────────

/**
 * The stocks paper comes in. Each is the plate, flat as far as `lit` percent
 * of the way from the window's corner, then `deep` percent of the way to the
 * well at the far corner.
 */
export const PAPER_STOCK = Object.freeze({
  /** A card dealt in a drawer. */
  card: Object.freeze({ lit: 48, deep: 45 }),
  /** A sheet, a wall card or a print lying on the table. */
  sheet: Object.freeze({ lit: 46, deep: 55 }),
  /** Manila, for a tag: deeper, sooner. */
  manila: Object.freeze({ lit: 40, deep: 55 }),
})
export type PaperStock = keyof typeof PAPER_STOCK

/** Paper in the window's light, as a `background-image` over the plate. */
export function paper(stock: PaperStock = 'card'): string {
  const { lit, deep } = PAPER_STOCK[stock]
  return `linear-gradient(160deg,${role('plate')} 0%,${role('plate')} ${lit}%,${blend(role('plate'), role('sunk'), deep)} 100%)`
}

/** The deeper paper of a card that is only words: the well, lit along its top. */
export const PAPER_WELL = `linear-gradient(170deg,${blend(role('plate'), role('sunk'), 35)} 0%,${role('sunk')} 70%)`

/** Paper's own edge, nothing printed round it, as a `box-shadow`: lit at the
 *  upper left, where the window is, its thickness at the lower right. */
export const PAPER_EDGE = `inset ${len(SPACE.hair)} ${len(SPACE.hair)} 0 ${role('plate')},inset -${len(SPACE.hair)} -${len(SPACE.hair)} 0 ${shade(0.18)}`

/**
 * A frame printed inside a paper's edge, as a `box-shadow`: a margin of
 * plate `margin` rem wide, then a line `width` rem wide in `ink`. Printed,
 * never a boundary: the paper's edge is its paper and its shadow. Gilt
 * marks what is pressed or chosen; the hairline is ornament.
 */
export const printed = (margin: number, ink: LookToken = 'hairline', width: number = SPACE.hair): string =>
  `inset 0 0 0 ${len(margin)} ${role('plate')},inset 0 0 0 ${len(margin + width)} ${role(ink)}`

/** The fibre of paper, barely there: fine strands across it, in `ink` (a
 *  role, or a fixed tint for paper that is daylight in every look, as the
 *  kit tag's is). The one recipe (W3-12 F16). */
export const fibreOf = (ink: string): string =>
  `repeating-linear-gradient(112deg,transparent 0 ${len(0.4375)},${veil(ink, 40)} ${len(0.4375)} ${len(0.5)})`

/** The fibre of a card, barely there: fine strands across the paper. Laid
 *  over `paper()`. */
export const FIBRE = fibreOf(role('sunk'))

/**
 * A whole sheet of paper with fibre in it, for the sheet that is written
 * on: lit at the upper left by the key, a little deeper toward the lower
 * right, three lays of strands. It carries its own light, so `paper()` is
 * not laid under it.
 *
 * THIS IS THE DAYLIGHT STOCK, IN EVERY LOOK. All five layers are daylight
 * values (the daylight key and the paper's own tints); none reads the
 * scene. It is laid over `MATERIAL_TINT.paper.sheet`, the daylight plate,
 * and written on in the daylight inks, whatever the setting: in the evening
 * paper stays paper (art direction 2.4). Over that plate nothing in it
 * falls below the sheet's floor (`SHEET_FLOOR`, the fibre tint), so the
 * hand stays legible. Never lay it over an evening plate: there it is a
 * pale fog on the dark and the evening inks do not hold (the spec measures
 * both). An evening sheet of its own needs evening paper tints in
 * journal-look.ts first.
 */
export const SHEET_FIBRE = [
  `radial-gradient(130% 100% at 10% 0%,${veil(LOOK.lightKey, 70)} 0%,transparent 55%)`,
  `radial-gradient(120% 120% at 100% 100%,${veil(PAPER.fibre, 50)} 0%,transparent 62%)`,
  `repeating-linear-gradient(87deg,transparent 0 ${len(0.42)},${veil(PAPER.fibre, 20)} ${len(0.42)} ${len(0.47)},transparent ${len(0.47)} ${len(1.13)})`,
  `repeating-linear-gradient(-3deg,transparent 0 ${len(0.9)},${veil(PAPER.fibre, 16)} ${len(0.9)} ${len(0.96)})`,
  `repeating-linear-gradient(176deg,transparent 0 ${len(1.7)},${veil(PAPER.edge, 9)} ${len(1.7)} ${len(1.77)})`,
].join(',')

/** A card's back: a lattice printed in gilt on the deeper paper. */
export const LATTICE = [
  `repeating-linear-gradient(45deg,${veil(role('gilt'), 18)} 0 ${len(0.0625)},transparent ${len(0.0625)} ${len(0.625)})`,
  `repeating-linear-gradient(-45deg,${veil(role('gilt'), 18)} 0 ${len(0.0625)},transparent ${len(0.0625)} ${len(0.625)})`,
].join(',')

// ── cloth ─────────────────────────────────────────────────────────────

/** The cloth on a table: a fine weave in the ground's own tones, the
 *  window's light at the upper left. Laid over the ground. */
export const CLOTH = [
  `radial-gradient(120% 90% at 8% 0%,${veil(role('groundLit'), 92)} 0%,transparent 58%)`,
  `radial-gradient(130% 110% at 100% 100%,${veil(role('groundFar'), 95)} 0%,transparent 60%)`,
  `repeating-linear-gradient(0deg,${veil(role('groundFar'), 45)} 0 ${len(0.0625)},transparent ${len(0.0625)} ${len(0.1875)})`,
  `repeating-linear-gradient(90deg,${veil(role('groundFar'), 38)} 0 ${len(0.0625)},transparent ${len(0.0625)} ${len(0.25)})`,
].join(',')

// ── wood ──────────────────────────────────────────────────────────────

/**
 * The cuts of the cabinet's wood: honey boards with a walnut grain. `vein`
 * and `band` are how strongly the two runs of walnut show, in percent;
 * `fine` is a third, close run in the honey itself (0 for none).
 */
export const WOOD_CUT = Object.freeze({
  /** A drawer's tray, seen close. */
  drawer: Object.freeze({ vein: 16, band: 10, fine: 0 }),
  /** A shelf or a ledge, a longer board: its veins quieter, its close grain showing. */
  shelf: Object.freeze({ vein: 12, band: 8, fine: 10 }),
})
export type WoodCut = keyof typeof WOOD_CUT

/** Wood grain, as a `background-image` over `MATERIAL_TINT.wood.honey`:
 *  lighter where the window's light falls, deeper toward the front. */
export function woodGrain(cut: WoodCut = 'drawer'): string {
  const { vein, band, fine } = WOOD_CUT[cut]
  return [
    `linear-gradient(180deg,${veil(WOOD.pale, 38)} 0%,transparent 35%,transparent 70%,${veil(WOOD.walnut, 22)} 100%)`,
    `repeating-linear-gradient(1.5deg,transparent 0 ${len(0.85)},${veil(WOOD.walnut, vein)} ${len(0.85)} ${len(0.95)},transparent ${len(0.95)} ${len(2.2)},${veil(WOOD.pale, 34)} ${len(2.2)} ${len(2.32)})`,
    `repeating-linear-gradient(-0.8deg,transparent 0 ${len(3.1)},${veil(WOOD.walnut, band)} ${len(3.1)} ${len(3.55)})`,
    ...(fine > 0 ? [`repeating-linear-gradient(0.4deg,transparent 0 ${len(0.31)},${veil(WOOD.honey, fine)} ${len(0.31)} ${len(0.36)},transparent ${len(0.36)} ${len(0.73)})`] : []),
  ].join(',')
}

// ── brass ─────────────────────────────────────────────────────────────

/** Brass as a small round head: a pin through a card, an eyelet in a tag.
 *  Bright where the window's light falls on it, its shade away from it. */
export const BRASS_HEAD = `radial-gradient(circle at 35% 30%,${BRASS.bright} 0%,${BRASS.base} 55%,${BRASS.shade} 100%)`

/** Brass as a bar: a drawer's pull, a watch's case. Lit along its top. */
export const BRASS_BAR = `linear-gradient(180deg,${BRASS.bright} 0%,${BRASS.base} 55%,${BRASS.shade} 100%)`

/** Brass as a cigar band's foil, over `MATERIAL_TINT.brass.base`: lit along
 *  its top, embossed with fine stripes, rimmed at both edges. */
export const BRASS_FOIL = [
  `linear-gradient(180deg,${veil(BRASS.bright, 90)} 0%,transparent 40%,transparent 62%,${veil(BRASS.shade, 75)} 100%)`,
  `repeating-linear-gradient(90deg,transparent 0 ${len(0.3125)},${veil(BRASS.shade, 26)} ${len(0.3125)} ${len(0.375)})`,
  `linear-gradient(180deg,${BRASS.shade} 0 ${len(0.1875)},transparent ${len(0.1875)} calc(100% - ${len(0.1875)}),${BRASS.shade} calc(100% - ${len(0.1875)}))`,
].join(',')

// ── ruled paper ───────────────────────────────────────────────────────

/** What a rule is drawn in. Each is a decorative line: no word depends on it. */
export const RULE_INK = Object.freeze({
  /** A card ruled to be written on. */
  pencil: veil(role('hairline'), 50),
  /** The same, fainter, under words already printed. */
  faint: veil(role('hairline'), 45),
  /** The same, firmer, under a reading. */
  firm: veil(role('hairline'), 55),
  /** The sheet the hand writes on: the paper's own edge tint. */
  sheet: veil(PAPER.edge, 70),
})
export type RuleInk = keyof typeof RULE_INK

/** From one rule to the next under words set in a style, in rem: the style's
 *  size times its leading, so every rule lies under a line of its words. */
export const rulePitch = (style: TypeName | TypeStyle): number => {
  const s: TypeStyle = typeof style === 'string' ? TYPE[style] : style
  return s.size * s.line
}

/** A pitch as CSS, kept to a hundred-thousandth so twenty lines down the
 *  rule is still under its words. */
const fine = (amount: number): string => rem(Math.round(amount * 100000) / 100000)

/**
 * Ruled paper, as a `background-image`: a hair of `ink` at the foot of every
 * `pitch` rem. Where the first rule falls is the surface's own
 * `background-position`.
 */
export function ruled(pitch: number, ink: RuleInk = 'pencil'): string {
  const at = fine(pitch - SPACE.hair)
  return `repeating-linear-gradient(180deg,transparent 0 ${at},${RULE_INK[ink]} ${at} ${fine(pitch)})`
}

// ── wax ───────────────────────────────────────────────────────────────

/**
 * The stamp's wax, as a drop seen from above: where the window's light
 * lands on it (`at`), how much of its own colour it keeps there, the rest
 * being the key light (`lit`), where it is its own colour (`body`), and
 * how much of its own colour it keeps at its rim, the rest being the shadow
 * (`deep`), all in percent. Lit toward the key, never toward the paper: the
 * key is pale in every look, so the crown is the brightest part of the drop
 * in the evening too, where the plate is dark.
 */
export const WAX_DROP = Object.freeze({
  /** A drop let fall on paper. */
  drop: Object.freeze({ at: '34% 30%', lit: 72, body: 48, deep: 70 }),
  /** A small seal pressed on something chosen: rounder, brighter at its crown. */
  seal: Object.freeze({ at: '35% 30%', lit: 80, body: 55, deep: 72 }),
})
export type WaxDrop = keyof typeof WAX_DROP

/** A drop of wax, as a `background-image`, lit from the upper left by the key. */
export function waxDrop(kind: WaxDrop = 'drop'): string {
  const { at, lit, body, deep } = WAX_DROP[kind]
  return `radial-gradient(circle at ${at},${blend(role('nameRed'), role('lightKey'), lit)} 0%,${role('nameRed')} ${body}%,${blend(role('nameRed'), role('shadow'), deep)} 100%)`
}

/** The outline wax runs to when it is pressed, as a `border-radius`: nearly
 *  round, never a circle. */
export const WAX_OUTLINE = '47% 53% 50% 48% / 52% 46% 54% 48%'
