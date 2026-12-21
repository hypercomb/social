// revolucionstyle.com/cigar/cigar-form.ts
//
// WHAT A CIGAR IS, AS A FORM (W3-R06; documentation/journal-traits-and-units.md
// 2.3 and 3.5). Not how one object draws it: the cigar on the desk, the cigars
// in the humidor, the chart in its lid, the cutter's cap and the flat page all
// ask here, so one cigar is one size and one shape wherever it is shown.
//
// Four answers, each given once:
//
//   THE SIZE TABLE    every vitola as the trade sells it: a length in inches
//                     and a ring gauge in 64ths of an inch, measured where the
//                     cigar is widest (`CIGAR_VITOLA_SIZES`). The names are the
//                     table's own keys; no second list of them is kept.
//   THE OUTLINE       one outline for any vitola, head to foot, whole and
//                     unlit (`cigarRadiusAt`). The rings a lathe turns
//                     (`cigarOutline`) and the path a flat picture fills
//                     (`cigarPath`) are that same outline sampled, so a cigar
//                     in the round and a cigar on a chart are the same shape at
//                     the same scale. A lit cigar is the outline cut at its
//                     burn line (`until`); its ash, ember, bands and the lap of
//                     its leaf belong to whoever draws them.
//   THE LEAF          which of the look's nine wrapper shades a wrapper's
//                     words mean (`shadeOf`). The shades and their colours are
//                     the look's (`MATERIAL_TINT.leaf`); no colour is written
//                     here.
//   THE POINTED HEAD  is its head pointed (`isPointed`): a vitola whose head
//                     tapers. One rule for a vitola's own word and for words
//                     someone typed.
//
// WORDS ARE READ BY THE ONE FOLD (cigar-words.ts `foldValue`), so "Petit
// Corona", "petit corona" and `petit-corona` are one vitola. A catalog is
// written by people, so its vitola words are anything at all: `cigarFormOf`
// always answers a form and says how sure it is. Only a vitola named by its
// own word has a measure that may be said; a word that is merely like one
// (`Belicoso Fino`, `Pyramid`, the `Robustos` a box is labelled with) is drawn
// in that shape and its measure is left unsaid; anything else is drawn as the
// stand-in. Where the words hold more than one name, a shape word wins over a
// size word (`Churchill Torpedo` is pointed), and then the last one said.
//
// One unit is a centimetre unless a caller asks for another scale (`perInch`:
// 2.54 for centimetres, 1 for inches, a chart's pixels to the inch).
//
// Pure: no DOM, no renderer, no storage, no IoC. It exports and never registers.

import { MATERIAL_TINT } from '../decor/look/journal-look.js'
import { foldValue } from './cigar-words.js'

// ── the size table ────────────────────────────────────────────────────

/** One vitola as it is sold, and how it is finished. */
export interface CigarVitolaSize {
  /** Inches, head to foot, before it was lit. */
  readonly inches: number
  /** Ring gauge: the width across in 64ths of an inch, where it is widest. */
  readonly ring: number
  /** How long a pointed head tapers, in centimetres; 0 for a round cap. */
  readonly taper: number
  /** How much narrower the ends of the roll are than its middle, as a part
   *  of the radius (a perfecto's belly); 0 for straight sides. */
  readonly belly: number
  /** How wide the foot is closed to, as a part of the roll there (a
   *  perfecto's narrow foot); 1 for a foot cut straight across. */
  readonly foot: number
}

const SIZES = {
  'petit-corona': { inches: 4.5, ring: 42, taper: 0, belly: 0, foot: 1 },
  'corona': { inches: 5.5, ring: 42, taper: 0, belly: 0, foot: 1 },
  'robusto': { inches: 5, ring: 50, taper: 0, belly: 0, foot: 1 },
  'toro': { inches: 6, ring: 50, taper: 0, belly: 0, foot: 1 },
  'gordo': { inches: 6, ring: 60, taper: 0, belly: 0, foot: 1 },
  'churchill': { inches: 7, ring: 47, taper: 0, belly: 0, foot: 1 },
  'lonsdale': { inches: 6.5, ring: 42, taper: 0, belly: 0, foot: 1 },
  'lancero': { inches: 7.5, ring: 38, taper: 0, belly: 0, foot: 1 },
  'panatela': { inches: 6, ring: 38, taper: 0, belly: 0, foot: 1 },
  'belicoso': { inches: 5.5, ring: 52, taper: 1.8, belly: 0, foot: 1 },
  'torpedo': { inches: 6.125, ring: 52, taper: 2.3, belly: 0, foot: 1 },
  'perfecto': { inches: 5, ring: 48, taper: 1.9, belly: 0.09, foot: 0.44 },
} satisfies Record<string, CigarVitolaSize>

/** A vitola the journal has a form for, by the word the vitola seal folds to
 *  (`foldValue` of 'Petit corona' is 'petit-corona'). */
export type CigarVitola = keyof typeof SIZES

/**
 * THE ONE SIZE TABLE: the trade's standard sizes (jwize's open question 4,
 * answered 2026-12-18). Frozen, in the order the vitola seal offers them.
 */
export const CIGAR_VITOLA_SIZES: Readonly<Record<CigarVitola, CigarVitolaSize>> = Object.freeze(
  Object.fromEntries(Object.entries(SIZES).map(([word, size]) => [word, Object.freeze(size)])) as Record<CigarVitola, CigarVitolaSize>,
)

/** Every vitola there is a form for: the table's own keys, in its order. */
export const CIGAR_VITOLAS: readonly CigarVitola[] = Object.freeze(Object.keys(SIZES) as CigarVitola[])

/** The same vitolas as a chart lays them: shortest first, and the slimmer
 *  first where two are one length. */
export const CIGAR_VITOLAS_BY_LENGTH: readonly CigarVitola[] = Object.freeze(
  [...CIGAR_VITOLAS].sort((a, b) => SIZES[a].inches - SIZES[b].inches || SIZES[a].ring - SIZES[b].ring),
)

/** The vitola a cigar stands as when its words name none: the stand-in. */
export const CIGAR_DEFAULT_VITOLA: CigarVitola = 'robusto'

/** Is this word a vitola there is a form for? The word itself, already folded. */
export const isCigarVitola = (word: unknown): word is CigarVitola =>
  typeof word === 'string' && Object.hasOwn(SIZES, word)

export const CM_PER_INCH = 2.54

/** A vitola's length, head to foot, at `perInch` units to the inch. */
export const cigarLength = (vitola: CigarVitola, perInch: number = CM_PER_INCH): number =>
  (SIZES[vitola] ?? SIZES[CIGAR_DEFAULT_VITOLA]).inches * perInch

/** A vitola's radius where it is widest: half its ring gauge. */
export const cigarRadius = (vitola: CigarVitola, perInch: number = CM_PER_INCH): number =>
  (SIZES[vitola] ?? SIZES[CIGAR_DEFAULT_VITOLA]).ring / 64 / 2 * perInch

// ── which vitola some words name ──────────────────────────────────────

/** What a shaped cigar is also called, and the vitola it is drawn as. These
 *  are likenesses of shape, never of measure: a pyramid is drawn as a torpedo
 *  and its length is not said for it. */
const ALSO_CALLED: readonly (readonly [string, CigarVitola])[] = [
  ['panetela', 'panatela'],
  ['pyramid', 'torpedo'],
  ['piramide', 'torpedo'],
  ['pir\u00e1mide', 'torpedo'],
  ['figurado', 'perfecto'],
  ['diadema', 'perfecto'],
  ['double corona', 'churchill'],
]

/** One name a vitola is looked for by inside more words. */
interface CigarName {
  readonly tokens: readonly string[]
  readonly vitola: CigarVitola
  /** The name says how the head is finished (a taper), not only how big. */
  readonly shaped: boolean
}

/** Every name a vitola is looked for by inside more words: the table's own
 *  and what a shape is also called. Their order here decides nothing. */
const NAMES: readonly CigarName[] = [
  ...CIGAR_VITOLAS.map(vitola => [vitola, vitola] as const),
  ...ALSO_CALLED,
].map(([said, vitola]) => Object.freeze({
  tokens: Object.freeze(foldValue(said).split('-')),
  vitola,
  shaped: SIZES[vitola].taper > 0,
}))

const sameWord = (said: string, word: string): boolean => said === word

/** A vitola's word, or its plural: a box is labelled with what is in it
 *  (`Robustos`, `Belicosos Finos`, `Pirámides`, `Petit Coronas`, and in
 *  English `Torpedoes`). The plural's `s` or `es` and nothing else:
 *  `Coronation` is not a corona. */
const wordOrPlural = (said: string, word: string): boolean =>
  said === word || said === `${word}s` || said === `${word}es`

/** Where the last run of `name` inside `tokens` ends, or -1 when it is not
 *  there. `same` says when a word said is a word of the name: whole words,
 *  unless a caller reads more loosely. */
const runEnd = (tokens: readonly string[], name: readonly string[], same: (said: string, word: string) => boolean = sameWord): number => {
  for (let at = tokens.length - name.length; at >= 0; at--) {
    let all = true
    for (let i = 0; i < name.length && all; i++) all = same(tokens[at + i]!, name[i]!)
    if (all) return at + name.length
  }
  return -1
}

/** The vitola some words NAME: one of the table's own (`Robusto`, `petit
 *  corona`). Null for anything else, however like one it is. */
export function vitolaOf(word: unknown): CigarVitola | null {
  const folded = foldValue(word)
  return isCigarVitola(folded) ? folded : null
}

/** A cigar's form, read from words. */
export interface CigarFormRead {
  /** The vitola it is drawn as. */
  readonly vitola: CigarVitola
  /** That vitola's size. Said aloud only where `how` is `named`. */
  readonly size: CigarVitolaSize
  /** How sure: the words are the vitola's own name; or they are like it (its
   *  name with more said, its plural, or another name for its shape); or they
   *  name nothing known and this is the stand-in. */
  readonly how: 'named' | 'alike' | 'stand-in'
}

const read = (vitola: CigarVitola, how: CigarFormRead['how']): CigarFormRead =>
  Object.freeze({ vitola, size: CIGAR_VITOLA_SIZES[vitola], how })

/**
 * The form of whatever vitola words a cigar carries. It ALWAYS answers: every
 * vitola a catalog names resolves to a size, because the catalog is written by
 * people and a cigar is still drawn when its vitola is one nobody listed.
 *
 * Words that are not a vitola's own name are searched for every name, whole
 * words or their plural. Where more than one is found, in this order:
 *
 *   1. A SHAPE WORD OVER A SIZE WORD. `Churchill Torpedo`, `Torpedo Robusto`
 *      and `Double Corona Perfecto` are pointed: a shape word says how the
 *      head is finished, a size word only how big the cigar is.
 *   2. THE LAST ONE SAID. `Toro Gordo` is a gordo, as `shadeOf` reads a
 *      wrapper: the word a name ends on is the one it is.
 *   3. THE LONGER OF TWO THAT END TOGETHER. `Petit Corona Especial` is a petit
 *      corona, never a corona; `Double Corona` is neither.
 *
 * Two different names cannot end together at one length, so nothing is ever
 * left to the order of a table.
 */
export function cigarFormOf(word: unknown): CigarFormRead {
  const folded = foldValue(word)
  if (isCigarVitola(folded)) return read(folded, 'named')
  if (folded) {
    const tokens = folded.split('-')
    let like: CigarName | null = null
    let likeEnd = -1
    for (const name of NAMES) {
      const end = runEnd(tokens, name.tokens, wordOrPlural)
      if (end < 0) continue
      const better = like === null ? true
        : name.shaped !== like.shaped ? name.shaped
        : end !== likeEnd ? end > likeEnd
        : name.tokens.length > like.tokens.length
      if (better) {
        like = name
        likeEnd = end
      }
    }
    if (like) return read(like.vitola, 'alike')
  }
  return read(CIGAR_DEFAULT_VITOLA, 'stand-in')
}

// ── the pointed head ──────────────────────────────────────────────────

/**
 * THE ONE POINTED-HEAD RULE: is this cigar's head pointed? A vitola whose
 * head tapers (belicoso, torpedo, perfecto) and any words that are like one.
 * Takes a vitola or what someone wrote. A shape word said anywhere in the
 * words makes it pointed, whatever size word stands beside it, and in the
 * plural too (`Churchill Torpedo`, `Belicosos Finos`, `Pirámides`); a longer
 * word that merely holds one (`Supertorpedo`) does not.
 */
export const isPointed = (word: unknown): boolean => cigarFormOf(word).size.taper > 0

/** How wide a pointed head is at its very tip, as a part of the roll's
 *  radius: a torpedo or a belicoso comes to a point, rounded off, never to a
 *  needle and never to a dome. */
export const CIGAR_TIP = 0.1

/** How a pointed head fills out, from its tip (`s` 0) to the roll (`s` 1),
 *  as a part of the roll's radius: a cone that eases into the roll, steep at
 *  the tip and level where it meets the body, so it reads as a point. The
 *  higher `ease`, the more of the taper is spent easing into the roll. */
export const pointedHead = (s: number, ease = 1.6): number => {
  const t = Math.max(0, Math.min(1, s))
  return CIGAR_TIP + (1 - CIGAR_TIP) * (1 - (1 - t) ** ease)
}

/** How steeply every pointed head leaves its tip, in radii of the roll for
 *  each centimetre along it: a torpedo's 2.3 cm taper at its ease. */
const TIP_STEEP = (1 - CIGAR_TIP) * 1.6 / 2.3

/** The ease of a pointed head that tapers over `taper` centimetres: a point
 *  at the same angle whatever its length, so a short taper (a belicoso's) is
 *  a cone nearly all the way and never swells into a dome, and a long one (a
 *  torpedo's) spends more of its length easing into the roll. */
export const pointedEase = (taper: number): number =>
  Math.max(1.15, Math.min(1.6, TIP_STEEP * taper / (1 - CIGAR_TIP)))

// ── the outline ───────────────────────────────────────────────────────

/** How long a round cap is, as a part of the radius: a quarter of an
 *  ellipse, a little flatter than a ball. */
const ROUND_CAP = 0.92
/** How long a narrowed foot takes to close: 2.2 cm, in inches. Less than a lit
 *  cigar has burned, so a lit perfecto shows none of it. */
const FOOT_TAPER = 2.2 / CM_PER_INCH
/** The little round end of a pointed head, in rings. */
const TIP_STEPS = 4
/** How many rings a head's curve is cut into when nobody says. */
const HEAD_STEPS = 12
/** How many rings a bellied roll is cut into when nobody says. */
const BELLY_RINGS = 16
/** No two rings of the roll are nearer than this: 0.09 cm, in inches. */
const LEAST_STEP = 0.09 / CM_PER_INCH

/** One vitola's measure, in inches from the very end of its head: the unit
 *  it is sold in, so its length and gauge come out exact at any scale. */
interface Turned {
  readonly length: number
  readonly radius: number
  readonly pointed: boolean
  /** The radius of a pointed head's round tip; 0 for a round cap. */
  readonly tip: number
  readonly taper: number
  readonly ease: number
  /** Where the head ends and the roll begins. */
  readonly head: number
  readonly belly: number
  readonly foot: number
}

const turn = (size: CigarVitolaSize): Turned => {
  const length = size.inches
  const radius = size.ring / 64 / 2
  const pointed = size.taper > 0
  const taper = size.taper / CM_PER_INCH
  const tip = pointed ? CIGAR_TIP * radius * (1 - size.belly) : 0
  return Object.freeze({
    length, radius, pointed, tip, taper,
    ease: pointedEase(size.taper),
    head: pointed ? tip + taper : radius * ROUND_CAP,
    belly: size.belly,
    foot: size.foot,
  })
}

const TURNED = Object.freeze(
  Object.fromEntries(CIGAR_VITOLAS.map(vitola => [vitola, turn(SIZES[vitola])])) as Record<CigarVitola, Turned>,
)
const turned = (vitola: CigarVitola): Turned => TURNED[vitola] ?? TURNED[CIGAR_DEFAULT_VITOLA]

const unit = (value: number): number => Math.max(0, Math.min(1, value))

/** The roll's radius at `x`: the vitola's own where it is widest, drawn in
 *  toward both ends where it has a belly, and closed in at a narrowed foot. */
const roll = (t: Turned, x: number): number => {
  let r = t.radius
  if (t.belly) r *= 1 - t.belly * (1 - Math.sin(Math.PI * unit((x - t.tip) / (t.length - t.tip))))
  if (t.foot < 1 && x > t.length - FOOT_TAPER) {
    // Level where it meets the roll, steepest at the very foot.
    const s = unit((t.length - x) / FOOT_TAPER)
    r *= t.foot + (1 - t.foot) * (1 - (1 - s) ** 2)
  }
  return r
}

/** THE ONE OUTLINE, in inches: how far from its axis the whole, unlit
 *  cigar is at `x` from the very end of its head. */
const outline = (t: Turned, x: number): number => {
  // A hair past the foot is still the foot: a length asked in another unit
  // comes back a rounding away.
  if (!(x >= 0 && x <= t.length + 1e-9)) return 0
  if (t.pointed) {
    // The tip: a little round end, as a roller closes a point with a twist
    // of leaf, then the cone out to the roll.
    if (x < t.tip) return Math.sqrt(Math.max(0, t.tip * t.tip - (t.tip - x) ** 2))
    if (x < t.head) return roll(t, x) * pointedHead((x - t.tip) / t.taper, t.ease)
    return roll(t, x)
  }
  // A round cap: a quarter of an ellipse, closed at the very end.
  if (x < t.head) return roll(t, x) * Math.sqrt(Math.max(0, 1 - (1 - x / t.head) ** 2))
  return roll(t, x)
}

/** How far from its axis a vitola is, `x` from the very end of its head,
 *  whole and unlit. Nothing outside its length. At the foot it answers the
 *  foot's own width: a foot is cut, not closed. */
export const cigarRadiusAt = (vitola: CigarVitola, x: number, perInch: number = CM_PER_INCH): number =>
  outline(turned(vitola), x / perInch) * perInch

/** How long a vitola's head is: its round cap, or its taper with the tip. */
export const cigarHeadLength = (vitola: CigarVitola, perInch: number = CM_PER_INCH): number =>
  turned(vitola).head * perInch

/** One ring of an outline: where along the axis, and how far out. The shape
 *  a lathe turns (decor/kit/lathe.ts `LatheRing`). */
export interface CigarRing {
  readonly x: number
  readonly r: number
}

export interface CigarOutlineOptions {
  /** Units to the inch: 2.54 for centimetres (the default), 1 for inches. */
  readonly perInch?: number
  /** How many rings a head's curve (and a narrowed foot) is cut into. */
  readonly steps?: number
  /** The most rings along the roll. One is enough for straight sides; the
   *  lap of a wound leaf wants many more. */
  readonly rings?: number
  /** Stop this far from the head, in the caller's units, and leave the end
   *  open there: the burn line of a lit cigar. Without it the cigar is whole
   *  and its foot is closed flat. */
  readonly until?: number
  /** Measure from the foot instead, the foot's end at 0 and the head last:
   *  how a chart lays a cigar. */
  readonly footFirst?: boolean
}

/**
 * The rings a lathe turns into this vitola: the one outline, sampled. Head
 * first, `x` from the very end of the head to the foot (the vitola's whole
 * length, exactly), the head closed on the axis and the foot closed flat.
 */
export function cigarOutline(vitola: CigarVitola, options: CigarOutlineOptions = {}): CigarRing[] {
  const t = turned(vitola)
  const k = options.perInch ?? CM_PER_INCH
  const steps = Math.max(2, Math.floor(options.steps ?? HEAD_STEPS))
  const lit = options.until !== undefined
  const end = lit ? Math.max(LEAST_STEP, Math.min(t.length, (options.until as number) / k)) : t.length

  const xs: number[] = []
  if (t.pointed) {
    for (let i = 0; i < TIP_STEPS; i++) xs.push(t.tip * (1 - Math.cos((i / TIP_STEPS) * (Math.PI / 2))))
    for (let i = 0; i <= steps; i++) xs.push(t.tip + t.taper * (i / steps))
  } else {
    for (let i = 0; i <= steps; i++) xs.push(t.head * (1 - Math.cos((i / steps) * (Math.PI / 2))))
  }
  const footFrom = t.foot < 1 ? t.length - FOOT_TAPER : t.length
  const rollEnd = Math.min(end, footFrom)
  if (rollEnd > t.head) {
    const rings = Math.max(1, Math.floor(options.rings ?? (t.belly ? BELLY_RINGS : 1)))
    const step = Math.max(LEAST_STEP, (rollEnd - t.head) / rings)
    for (let x = t.head + step; x < rollEnd - step * 0.25; x += step) xs.push(x)
    xs.push(rollEnd)
  }
  if (end > footFrom) {
    for (let i = 1; i < steps; i++) xs.push(footFrom + FOOT_TAPER * (i / steps))
    xs.push(t.length)
  }

  const kept = lit ? [...xs.filter(x => x < end - 1e-9), end] : xs
  const rings: CigarRing[] = kept.map(x => ({ x, r: outline(t, x) }))
  if (!lit) rings.push({ x: t.length, r: 0 })
  if (!options.footFirst) return rings.map(ring => ({ x: ring.x * k, r: ring.r * k }))
  return rings.map(ring => ({ x: (end - ring.x) * k, r: ring.r * k })).reverse()
}

/** Where a flat outline is drawn: its foot's x, its middle's y, and how many
 *  units an inch is. */
export interface CigarPathAt {
  readonly x0: number
  readonly yc: number
  readonly perInch: number
}

/**
 * The same outline as a flat picture: the vitola lying along x, its foot at
 * `x0` and its head to the right, as an SVG path. Absolute M, L and Z only,
 * so a canvas's Path2D draws it as an SVG does. Cut short by `until`, the
 * burn line lies at `x0`.
 */
export function cigarPath(vitola: CigarVitola, at: CigarPathAt, options: Pick<CigarOutlineOptions, 'steps' | 'rings' | 'until'> = {}): string {
  const rings = cigarOutline(vitola, { ...options, perInch: at.perInch, footFirst: true })
  const n = (value: number): number => Math.round(value * 1000) / 1000
  const over = rings.map(ring => `${n(at.x0 + ring.x)},${n(at.yc - ring.r)}`)
  const under = rings.filter(ring => ring.r > 0).reverse().map(ring => `${n(at.x0 + ring.x)},${n(at.yc + ring.r)}`)
  return `M${over[0]} L${[...over.slice(1), ...under].join(' L')} Z`
}

// ── the leaf ──────────────────────────────────────────────────────────

/** The nine wrapper shades, lightest to darkest, by the wrapper seal's word:
 *  the look's leaf tints (decor/look/journal-look.ts `MATERIAL_TINT.leaf`).
 *  A shade's colour is read there, by this word. */
export type CigarShade = keyof typeof MATERIAL_TINT.leaf
export const CIGAR_SHADES: readonly CigarShade[] = Object.freeze(Object.keys(MATERIAL_TINT.leaf) as CigarShade[])

/** The shade a cigar is drawn in when its words name none: the leaf's own. */
export const CIGAR_DEFAULT_SHADE: CigarShade = 'habano'

/** Is this word one of the nine shades? The word itself, already folded. */
export const isCigarShade = (word: unknown): word is CigarShade =>
  typeof word === 'string' && Object.hasOwn(MATERIAL_TINT.leaf, word)

const SHADE_TOKENS: readonly { readonly shade: CigarShade; readonly tokens: readonly string[] }[] =
  CIGAR_SHADES.map(shade => ({ shade, tokens: shade.split('-') }))

/**
 * THE ONE WRAPPER-TO-LEAF READER: the shade a wrapper's words mean. The shade
 * itself (`Maduro`, `Colorado Maduro`), or a shade with more said around it
 * (`Connecticut shade`, `Maduro San Andrés`, `Ecuador Habano`). Where the words
 * hold more than one shade the last one said wins, and the longer of two
 * that end together: a wrapper is named by its seed and then graded by its
 * colour, so `Connecticut Broadleaf Maduro` is a maduro and `Habano Colorado
 * Maduro` a colorado maduro. Null when they name none of the nine.
 */
export function shadeOf(word: unknown): CigarShade | null {
  const folded = foldValue(word)
  if (!folded) return null
  if (isCigarShade(folded)) return folded
  const tokens = folded.split('-')
  let found: CigarShade | null = null
  let foundEnd = -1
  let foundLong = 0
  for (const { shade, tokens: name } of SHADE_TOKENS) {
    const end = runEnd(tokens, name)
    if (end > foundEnd || (end === foundEnd && end >= 0 && name.length > foundLong)) {
      found = shade
      foundEnd = end
      foundLong = name.length
    }
  }
  return found
}
