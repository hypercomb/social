// revolucionstyle.com/decor/look/journal-look.ts
//
// THE JOURNAL'S LOOK IS THIS ONE FILE.
//
// Every colour the journal shows is named here once, by the job it does: the
// ground behind everything, the plate a sheet or a card is, the ink a title is
// written in. So is its type, its spacing, its timing, the names of its
// materials and of its quality tiers. A builder asks for a ROLE and never
// writes a colour: no other file in the journal holds a colour literal
// (documentation/journal-art-direction.md, rubric line V3).
//
// It is light, warm and businesslike. The default look is DAYLIGHT. The dim
// lounge the scene opened as before this file is kept beside it as the
// EVENING look, a choice and never the default.
//
// Plain data and small pure helpers. It imports nothing, so anything in the
// journal may import it: an artifact, a setting, the chrome, a spec, a script.
//
// journal-look.spec.ts is the authority on contrast. A value here that fails
// it is wrong, whatever it looks like.

/** Bumped when a role is renamed or removed. Adding one does not bump it. */
export const LOOK_VERSION = 1

/** A colour as `#rrggbb`: six hex digits, nothing shorter, no alpha. */
export type Hex = `#${string}`

const HEX = /^#[0-9a-f]{6}$/i
export const isHex = (value: unknown): value is Hex => typeof value === 'string' && HEX.test(value)

const frozen = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const part of Object.values(value)) frozen(part)
    Object.freeze(value)
  }
  return value
}

// ── colour: the roles ─────────────────────────────────────────────────

/**
 * The daylight look, the default. Each name is a job; the comment says what
 * the job is and the measured contrast says where it may be used.
 */
export const LOOK = frozen({
  // Surfaces, lightest first where they are stacked.
  /** The room's light and the page behind everything. */
  ground: '#f8f3e8',
  /** The ground where the light falls on it: the near stop of its wash. */
  groundLit: '#fffdf7',
  /** The ground at its edges: the far stop of its wash. */
  groundFar: '#efe7d6',
  /** Sheets, cards, panels. */
  plate: '#fffdf7',
  /** Wells, the inside of a picker, a plate under the pointer. */
  sunk: '#efe7d6',

  // Inks. All three read as body text on every surface above.
  /** Titles, the written hand, the header. */
  inkLoud: '#31241a',
  /** Body text. */
  inkPlain: '#5c4630',
  /** Captions, hints, an empty sheet's invitation. There is no fainter ink.
   *  One step deeper than the plan's "about #75613f", so that it also reads
   *  on the sheet down to its fibre (`SHEET_FLOOR`). */
  inkQuiet: '#74603f',

  // Edges.
  /** Decorative rules only. Below 3:1 on purpose: never a control's only boundary. */
  hairline: '#b8933f',
  /** Focus ring, active edge, control boundaries. Large text at most. */
  gilt: '#8b651b',

  // The one primary action on a screen.
  /** Its fill. Never text: there is no yellow writing. */
  accentFill: '#f4ac03',
  /** The words on that fill. */
  accentInk: '#111111',

  /** The Revolución name and the stamp's wax. */
  nameRed: '#7a1616',
  /** Something failed and needs the participant. Always beside an icon and words. */
  alert: '#a63410',

  /** Every shadow. Built with `shadow(alpha)`; never black. */
  shadow: '#3a2a1c',
  /** The plume. Dark enough that the header holds 3:1 under any of it. */
  smoke: '#8b95a1',

  // Light. A setting's lamps take their colours from here.
  /** The key: a window, upper left. */
  lightKey: '#fff7ea',
  /** The warm fill opposite it. */
  lightFill: '#ffe8cc',
  /** The faint rim from behind. */
  lightRim: '#f1f5ff',
  /** The air from above. */
  lightSky: '#fffaf0',
  /** The air from below: what the desk gives back. */
  lightBounce: '#eadfc8',
} as const satisfies Record<string, Hex>)

/** The name of one role. */
export type LookToken = keyof typeof LOOK
/** A whole look: a colour for every role. */
export type Look = Readonly<Record<LookToken, Hex>>

/**
 * The evening lounge: the dim scene as it stood on 2026-12-08, kept as a
 * second setting. Its values are the ones that scene's code held (the room's
 * wash, its brass words, its panel, its two lamps and its air), with three
 * that scene never needed added so every role has a colour here too: a name
 * red and an alert that read on the dark, and a shadow that is not black.
 */
export const EVENING_LOOK = frozen({
  ground: '#120b07',
  groundLit: '#2a1c12',
  groundFar: '#070403',
  plate: '#180f09',
  sunk: '#140c07',
  inkLoud: '#f0e2b8',
  inkPlain: '#e8d9ae',
  inkQuiet: '#b89a55',
  hairline: '#d4af37',
  gilt: '#d4af37',
  accentFill: '#d4af37',
  accentInk: '#1c120a',
  nameRed: '#d9624f',
  alert: '#f0907c',
  shadow: '#070403',
  smoke: '#cdd6e2',
  lightKey: '#fff0dc',
  lightRim: '#a8c4ff',
  lightSky: '#ffe2c4',
  lightBounce: '#2a1c14',
} as const satisfies Partial<Look>)

/**
 * A look with a setting's overrides laid over it. An override is kept only
 * when its name is a role and its value is a `#rrggbb` colour; anything else
 * is dropped and the base stands, so a setting kept as data can never put a
 * colour where a role is not.
 */
export function lookWith(overrides: Readonly<Record<string, unknown>> | undefined, base: Look = LOOK): Look {
  const out: Record<string, Hex> = { ...base }
  for (const [token, value] of Object.entries(overrides ?? {})) {
    if (Object.hasOwn(LOOK, token) && isHex(value)) out[token] = value
  }
  return Object.freeze(out) as Look
}

/** The surfaces words may be written on. */
export const SURFACES = frozen(['ground', 'groundLit', 'groundFar', 'plate', 'sunk'] as const satisfies readonly LookToken[])
/** The inks that may be body text on any of them. */
export const INKS = frozen(['inkLoud', 'inkPlain', 'inkQuiet', 'nameRed', 'alert'] as const satisfies readonly LookToken[])

/** One pairing the look allows, and the least contrast it must hold. */
export interface LookPair {
  readonly ink: LookToken
  readonly on: LookToken
  /** 4.5 for text of any size. 3 for large text (`LARGE_TEXT_REM` and up) and
   *  for marks that are not text: a focus ring, a control's boundary. */
  readonly least: 4.5 | 3
  readonly use: string
}

/**
 * Every pairing the roles allow. A pairing that is not here is not allowed:
 * no hairline as a boundary, no accent fill as text, no plain or quiet ink
 * under the smoke.
 */
export const LOOK_PAIRS: readonly LookPair[] = frozen([
  ...INKS.flatMap(ink => SURFACES.map((on): LookPair => ({ ink, on, least: 4.5, use: 'text' }))),
  { ink: 'accentInk', on: 'accentFill', least: 4.5, use: 'the words on the one primary action' },
  { ink: 'plate', on: 'nameRed', least: 4.5, use: 'words pressed into the wax, the name plate' },
  { ink: 'plate', on: 'inkLoud', least: 4.5, use: 'a chosen answer, a short notice' },
  ...SURFACES.map((on): LookPair => ({ ink: 'gilt', on, least: 3, use: 'focus ring, control boundary, large text' })),
])

// ── colour: the ten flavour families ──────────────────────────────────

/**
 * One hue for each family of the flavour wheel, in the wheel's order.
 *
 * Each holds 3:1 against the daylight ground, a plate and a well, so it reads
 * as a wedge, a dot or large text. Any two are at least 8 apart (OKLab x 100)
 * as a protanope, a deuteranope and a tritanope see them, and at least 12
 * apart in full colour; neighbours on the wheel are at least 15 apart. They
 * are printed colours: they sit on paper (`HUE_PAPER`, `huePaper`), never on
 * a dark look's own plate or well, where most of them cannot be seen.
 * A hue never works alone. It always stands beside its family's word.
 */
export const FLAVOUR_HUE = frozen({
  /** Peat. */
  'earth': '#3b2401',
  /** Oak. */
  'wood': '#6d4704',
  /** Red pepper. */
  'spice': '#ac414d',
  /** Honey. */
  'sweet': '#bc7300',
  /** Espresso. */
  'coffee-chocolate': '#130f0b',
  /** Oat. */
  'cream-bread': '#868577',
  /** Chestnut: maroon is the French word for one. */
  'nut': '#672136',
  /** Plum. */
  'fruit': '#673f99',
  /** Herb. */
  'herbal-floral': '#1d7372',
  /** Slate. */
  'smoke-char': '#2c4266',
} as const satisfies Record<string, Hex>)

export type FlavourFamily = keyof typeof FLAVOUR_HUE

/** A family's hue as body text: the same colour where that already holds
 *  4.5:1 on every daylight surface and on the sheet down to its fibre
 *  (`SHEET_FLOOR`), a deeper one where it does not. A flavour ink is only
 *  ever the family's own word, beside the family's mark. */
export const FLAVOUR_INK: Readonly<Record<FlavourFamily, Hex>> = frozen({
  ...FLAVOUR_HUE,
  'spice': '#a8404b',
  'sweet': '#8e5605',
  'cream-bread': '#646357',
  'herbal-floral': '#1f6e6c',
})

/**
 * Inks for words that wear a colour: an aspect's word on the sheet, a seal's
 * wax. They are three of the wheel's own inks (slate, herb and plum), so the
 * sheet and the wheel agree, and they are the only three that stay clear of
 * everything a colour already means here. To every kind of sight each is at
 * least 8 apart (OKLab x 100) from the name red, the alert, the gilt, the
 * hand's own ink and the other two. The rest of the wheel is left out on
 * purpose, each ink for the role it would be taken for: chestnut the name
 * red, pepper the alert, honey the gilt, peat the loud ink, oak the plain
 * ink, oat the quiet ink, espresso the accent's black.
 *
 * There are more words than inks, so words share an ink. The word says what
 * the line is; the ink only helps the eye find it. The stamp's wax is not
 * one of these: it is `nameRed`.
 */
export const WORD_INKS: readonly Hex[] = frozen([
  FLAVOUR_INK['smoke-char'],
  FLAVOUR_INK['herbal-floral'],
  FLAVOUR_INK['fruit'],
])

/** A word as it is compared: no space round it, no capitals. */
const folded = (word: string): string => word.trim().toLowerCase()

const slot = (word: string, count: number): number => {
  let sum = 0
  for (const letter of folded(word)) sum = (sum * 31 + letter.codePointAt(0)!) >>> 0
  return sum % count
}

/** The ink a word wears. The same word always gets the same ink, however it
 *  is typed and whatever the word is: nothing here knows what the words are. */
export const wordInk = (word: string): Hex => WORD_INKS[slot(word, WORD_INKS.length)]

const FAMILIES = Object.keys(FLAVOUR_HUE) as FlavourFamily[]

/** The shipped family a word stands for, however it is typed. A family the
 *  wheel was not shipped with (one the community added) borrows a shipped
 *  family's colours by its word, the same on every screen. */
const familyOf = (family: string): FlavourFamily => {
  const key = folded(family)
  return Object.hasOwn(FLAVOUR_HUE, key) ? (key as FlavourFamily) : FAMILIES[slot(key, FAMILIES.length)]
}

/** A family's hue, for its mark. `Earth`, ` EARTH ` and `earth` are one family. */
export const flavourHue = (family: string): Hex => FLAVOUR_HUE[familyOf(family)]

/** A family's ink, for its word. The ink of the same family `flavourHue` answers with. */
export const flavourInk = (family: string): Hex => FLAVOUR_INK[familyOf(family)]

/**
 * The paper a hue is printed on, in every look: `#fffdf7`, the daylight
 * plate. A hue, a flavour ink and a word ink are drawn on this and never on a
 * dark look's own plate or well: on the evening plate six of the ten hues
 * fall below 3:1, three of them (espresso, peat, chestnut) below 1.7:1, and
 * no flavour ink reaches 4.5:1. What is written beside them on this paper is
 * written in the daylight inks, read from `LOOK` by name, never in the
 * setting's own pale ones.
 */
export const HUE_PAPER: Hex = LOOK.plate

/** Whether a surface can carry the flavour colours: every hue at 3:1 and
 *  every flavour ink (so every word ink) at 4.5:1. */
export const carriesHues = (surface: string): boolean =>
  Object.values(FLAVOUR_HUE).every(hue => contrast(hue, surface) >= 3)
  && Object.values(FLAVOUR_INK).every(ink => contrast(ink, surface) >= 4.5)

/** The backing a look's hues, flavour inks and word inks go on: the look's
 *  own plate where that carries them, `HUE_PAPER` where it does not. A picker
 *  that shows the wheel asks this, never `lookVar('plate')`. */
export const huePaper = (look: Pick<Look, 'plate'> = LOOK): Hex => (carriesHues(look.plate) ? look.plate : HUE_PAPER)

// ── colour: what things are made of ───────────────────────────────────

/** The eight material presets (built in look/materials.ts). */
export const MATERIALS = frozen(['leaf', 'paper', 'wood', 'brass', 'glass', 'ceramic', 'ink', 'leather'] as const)
export type MaterialName = (typeof MATERIALS)[number]

/**
 * The colours each material is painted from. A material's colour maps, its
 * veins, grain and wear are mixed from these with `mix`, `deepen` and
 * `soften`; they are never given a colour of their own. A map that holds
 * data and no colour (relief, a mask, packed channels) is written from
 * `MAP_DATA` and `mapData`.
 */
export const MATERIAL_TINT = frozen({
  /** The nine wrapper shades, lightest to darkest, by the wrapper's word. */
  leaf: {
    'claro': '#d9b380',
    'connecticut': '#d2a86e',
    'natural': '#b98a52',
    'sumatra': '#a4703c',
    'habano': '#96603a',
    'colorado': '#8a4f2f',
    'colorado-maduro': '#6e3a22',
    'maduro': '#4a2617',
    'oscuro': '#2b1710',
  },
  /** The sheet is a plate; its fibre and its worn edge are a little darker.
   *  Words are written on the sheet and over its fibre, never on the edge. */
  paper: { sheet: LOOK.plate, fibre: '#eadfc8', edge: '#d8c7a0' },
  wood: { pale: '#e3cfa8', honey: '#c49a5e', walnut: '#6e4a2c' },
  /** The only metal. It is the gilt family: the hairline and the focus ring. */
  brass: { bright: '#d9b96a', base: LOOK.hairline, shade: LOOK.gilt },
  glass: { tint: '#e3ece8', rim: '#a9bdb7', pour: '#c2832a' },
  ceramic: { glaze: '#f6f1e7', shade: '#d3c9b8' },
  /** What a pen can be filled with. Each is body text on paper. */
  ink: { sepia: LOOK.inkLoud, blueBlack: '#1e2c44', oxblood: LOOK.nameRed, forest: '#23402c' },
  leather: { tan: '#a66f3c', cordovan: '#5a2a20' },
} as const satisfies Record<MaterialName, Record<string, Hex>>)

/**
 * The darkest the sheet may be where words are written on it: its fibre
 * tint. Every ink that is written on the sheet (the five body inks, every
 * flavour ink, every word ink, every pen ink) holds 4.5:1 here, so the hand
 * stays legible wherever the lit sheet is no darker than this. A setting's
 * exposure is tuned, and a still is measured, against this: the written
 * area of the sheet keeps a luminance of `luminance(SHEET_FLOOR)` or more.
 */
export const SHEET_FLOOR: Hex = MATERIAL_TINT.paper.fibre

/** What a cigar burns to. Ash is a warm grey, never a neutral one. */
export const BURN_TINT = frozen({
  ash: { pale: '#dedad2', mid: '#a8a39b', char: '#5c5650' },
  ember: { hot: '#ffe08a', glow: '#ff8a1c', deep: '#d6480a' },
} as const satisfies Record<string, Record<string, Hex>>)

/**
 * The cigar's two bands, whose artwork is kept as it is (owner decision
 * D-7). These are printed colours on a paper label, the label's own and
 * nobody else's: no surface, ink, edge or shadow of the journal takes one.
 * This and `MAP_DATA` are the only places the look names pure black and
 * pure white.
 */
export const BAND_TINT = frozen({
  /** The Hypercomb band: near-black paper, and gold as a run of three, pale to deep. */
  hive: { paper: '#07070a', goldPale: '#ffe08a', gold: '#f8b73a', goldDeep: '#d9860b' },
  /** The Revolución band: the house colours as their site wears them. Its
   *  yellow is the accent fill. */
  house: { black: '#000000', white: '#ffffff', yellow: LOOK.accentFill },
} as const satisfies Record<string, Record<string, Hex>>)

/**
 * Values written into a data map: a relief map, a mask, a map that packs
 * one measure into each channel. They are numbers that happen to be written
 * as colours, and they never reach the screen as one: `none` is 0, `mid` is
 * the level a relief map calls flat, `full` is 1. A relief stroke is
 * `rgba(MAP_DATA.none, a)` or `rgba(MAP_DATA.full, a)`; a mask starts from
 * `MAP_DATA.none`; a tint that changes nothing is `toNumber(MAP_DATA.full)`.
 */
export const MAP_DATA = frozen({ none: '#000000', mid: '#808080', full: '#ffffff' } as const satisfies Record<string, Hex>)

/** One value for a map that packs a measure into each channel, each from 0
 *  to 1: a metal map as glTF reads it is `mapData(0, roughness, metalness)`. */
export const mapData = (red: number, green: number, blue: number): Hex => toHex(red * 255, green * 255, blue * 255)

/** The stage's quality tiers. */
export const TIERS = frozen(['low', 'mid', 'high'] as const)
export type Tier = (typeof TIERS)[number]

// ── colour: helpers ───────────────────────────────────────────────────

const channels = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const toHex = (r: number, g: number, b: number): Hex =>
  `#${[r, g, b].map(c => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`

/** A colour as the number a 3D material or a lamp takes (0xRRGGBB). */
export const toNumber = (hex: string): number => parseInt(hex.slice(1), 16)

/** A colour with some of what is behind it showing through, for CSS and canvas. */
export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = channels(hex)
  return `rgba(${r},${g},${b},${alpha})`
}

/** The shadow colour at a strength. Every shadow is made here, so none is black. */
export const shadow = (alpha: number, look: Pick<Look, 'shadow'> = LOOK): string => rgba(look.shadow, alpha)

/** `a` moved `amount` of the way to `b` (0 is `a`, 1 is `b`), as CSS `color-mix(in srgb)` does. */
export function mix(a: string, b: string, amount: number): Hex {
  const from = channels(a), to = channels(b)
  const t = Math.max(0, Math.min(1, amount))
  return toHex(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t)
}

/** Darker the palette's way: toward the shadow colour, never toward black. */
export const deepen = (hex: string, amount: number, look: Pick<Look, 'shadow'> = LOOK): Hex => mix(hex, look.shadow, amount)
/** Lighter the palette's way: toward the plate, never toward white. */
export const soften = (hex: string, amount: number, look: Pick<Look, 'plate'> = LOOK): Hex => mix(hex, look.plate, amount)

/** The role's CSS custom property. The chrome sets them once with `lookVars`. */
export const lookVar = (token: LookToken): string => `var(--journal-${token.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)})`

/** A look as CSS declarations, to set on the scene's host. Switching the
 *  setting sets them again and every rule that reads `lookVar` follows. */
export function lookVars(look: Look = LOOK): string {
  return (Object.keys(LOOK) as LookToken[])
    .map(token => `--journal-${token.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}:${look[token]}`)
    .join(';')
}

// ── colour: measuring ─────────────────────────────────────────────────

const linear = (channel: number): number => {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const linearRgb = (hex: string): [number, number, number] => {
  const [r, g, b] = channels(hex)
  return [linear(r), linear(g), linear(b)]
}

/** Relative luminance as WCAG 2 defines it: 0 is black, 1 is white. */
export function luminance(hex: string): number {
  const [r, g, b] = linearRgb(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The WCAG 2 contrast ratio of two colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const one = luminance(a), other = luminance(b)
  return (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05)
}

/** How a colour is seen: in full, or without one of the three cones. */
export type Sight = 'full' | 'protan' | 'deutan' | 'tritan'
export const SIGHTS = frozen(['full', 'protan', 'deutan', 'tritan'] as const)

// Machado, Oliveira and Fernandes (2009), severity 1.0, on linear RGB. The
// distances below are calibrated to this model; changing it changes them.
const CONE_LOSS: Readonly<Record<Exclude<Sight, 'full'>, readonly (readonly number[])[]>> = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
}

const seen = (hex: string, sight: Sight): [number, number, number] => {
  const rgb = linearRgb(hex)
  if (sight === 'full') return rgb
  const m = CONE_LOSS[sight]
  const row = (i: number): number => Math.max(0, Math.min(1, m[i][0] * rgb[0] + m[i][1] * rgb[1] + m[i][2] * rgb[2]))
  return [row(0), row(1), row(2)]
}

const oklab = ([r, g, b]: readonly number[]): [number, number, number] => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ]
}

/** The colour someone with that sight sees in place of this one. */
export function seenAs(hex: string, sight: Sight): Hex {
  const [r, g, b] = seen(hex, sight)
  const back = (c: number): number => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
  return toHex(back(r), back(g), back(b))
}

/** How far apart two colours are to that sight: distance in OKLab, times 100.
 *  Under 6 they are one colour; 8 is the least two marks should keep. */
export function apart(a: string, b: string, sight: Sight = 'full'): number {
  const one = oklab(seen(a, sight)), other = oklab(seen(b, sight))
  return 100 * Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2])
}

// ── type ──────────────────────────────────────────────────────────────

/**
 * Source Serif 4 for titles and reading; Inter for controls and numbers.
 * Both are self-hosted by the shell; the stacks are the shell's own. The
 * hand keeps the scene's script faces and ends in Source Serif 4 italic,
 * which is always there. It does not end in `cursive`: that word would be
 * answered by whatever the system calls cursive before the serif is tried.
 */
export const TYPE_FAMILY = frozen({
  serif: '"Source Serif 4","Iowan Old Style",Georgia,serif',
  sans: 'Inter,"Segoe UI Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif',
  hand: '"Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT","Source Serif 4","Iowan Old Style",Georgia,serif',
} as const)

export interface TypeStyle {
  readonly family: keyof typeof TYPE_FAMILY
  /** In rem. Never em, never px. */
  readonly size: number
  /** 400 to 600: the weights both faces are hosted in. */
  readonly weight: 400 | 500 | 600
  /** Line height, as a multiple of the size. */
  readonly line: number
  readonly italic?: boolean
  /** Room between letters, as a part of the size. */
  readonly tracking?: number
  /** Figures of one width, so a column of numbers lines up. */
  readonly tabular?: boolean
}

/** Text this size and up is large text: it may hold 3:1 where smaller text
 *  needs 4.5:1. The hosted weights stop at 600, so weight never lowers it. */
export const LARGE_TEXT_REM = 1.5
/** Nothing is written smaller than this. */
export const SMALLEST_TEXT_REM = 0.8125

export const TYPE = frozen({
  /** The journal's header, painted into the scene. Large text. */
  header: { family: 'serif', size: 2.5, weight: 600, line: 1.15 },
  /** A panel's, a card's or a picker's title. Large text. */
  title: { family: 'serif', size: 1.5, weight: 600, line: 1.2 },
  /** The first lines of a reading. */
  lead: { family: 'serif', size: 1.125, weight: 400, line: 1.5 },
  /** Reading. */
  body: { family: 'serif', size: 1, weight: 400, line: 1.55 },
  /** Captions and hints. */
  caption: { family: 'serif', size: 0.875, weight: 400, line: 1.4, italic: true },
  /** Buttons, fields, answers. */
  control: { family: 'sans', size: 0.9375, weight: 500, line: 1.25 },
  /** A small heading over a group. */
  label: { family: 'sans', size: 0.8125, weight: 600, line: 1.25, tracking: 0.06 },
  /** Counts, minutes, marks out of ten. */
  number: { family: 'sans', size: 1, weight: 500, line: 1.2, tabular: true },
  /** The writing on the sheet, and the box it is typed in. Open and
   *  unhurried, as the scene's hand has been: room between the letters and
   *  nearly two sizes from line to line. */
  hand: { family: 'hand', size: 1.375, weight: 400, line: 1.95, italic: true, tracking: 0.065 },
} as const satisfies Record<string, TypeStyle>)

export type TypeName = keyof typeof TYPE

/** A style as a CSS `font` value. With `pxPerRem` it is sized in pixels, for
 *  a canvas, which has no rem. */
export function fontOf(style: TypeName | TypeStyle, pxPerRem?: number): string {
  const s: TypeStyle = typeof style === 'string' ? TYPE[style] : style
  const size = pxPerRem === undefined ? `${s.size}rem` : `${Math.round(s.size * pxPerRem * 100) / 100}px`
  return `${s.italic ? 'italic ' : ''}${s.weight} ${size}/${s.line} ${TYPE_FAMILY[s.family]}`
}

export const isLargeText = (style: TypeName | TypeStyle): boolean =>
  (typeof style === 'string' ? TYPE[style] : style).size >= LARGE_TEXT_REM

// ── space ─────────────────────────────────────────────────────────────

/** A length in rem, as CSS. */
export const rem = (amount: number): string => `${amount}rem`

/** The steps everything is spaced by, in rem. */
export const SPACE = frozen({ hair: 0.0625, xs: 0.25, sm: 0.5, md: 0.75, lg: 1, xl: 1.5, xxl: 2.5, xxxl: 4 } as const)

/** The least a thing that is pressed measures, each way, in rem. */
export const TOUCH_MIN_REM = 2.75

/** Corners. The shell's own where the shell is there, the same in rem where it is not. */
export const RADIUS = frozen({
  control: 'var(--hc-radius-control,0.125rem)',
  card: 'var(--hc-radius-card,0.1875rem)',
  floating: 'var(--hc-radius-floating,0.25rem)',
  pill: 'var(--hc-radius-pill,62.5rem)',
  round: '50%',
} as const)

/** The focus ring: its width, its distance from what it rings, and the width
 *  of the plate casing beyond it, in rem. */
export const FOCUS = frozen({ width: 0.125, offset: 0.1875, casing: 0.125 } as const)

/**
 * The focus ring as CSS declarations: bare gilt. Focus is always visible.
 *
 * Bare gilt is enough only where the ring lands on one of the five surfaces,
 * where it holds 3:1. On or beside anything else (a material, the smoke,
 * wax, the accent fill, a chosen answer) it can vanish: gilt IS the brass's
 * shade and is within 1.3:1 of a habano leaf and a tan leather. There the
 * ring is cased: `focusRingCased` on the page, `focusLines` in the scene.
 */
export const focusRing = (look: Pick<Look, 'gilt'> = LOOK): string =>
  `outline:${rem(FOCUS.width)} solid ${look.gilt};outline-offset:${rem(FOCUS.offset)}`

/** The ring's casing as one `box-shadow` layer: plate from the thing's edge
 *  out past the ring, so the gilt has plate on both sides of it and its
 *  contrast (gilt on plate) no longer depends on what is behind. */
export const focusCasing = (look: Pick<Look, 'plate'> = LOOK): string =>
  `0 0 0 ${rem(FOCUS.offset + FOCUS.width + FOCUS.casing)} ${look.plate}`

/** The cased ring as CSS declarations: the gilt ring over its plate casing.
 *  `beneath` is the thing's own `box-shadow` (its elevation), kept under it. */
export const focusRingCased = (look: Pick<Look, 'gilt' | 'plate'> = LOOK, beneath?: string): string =>
  `${focusRing(look)};box-shadow:${focusCasing(look)}${beneath ? `,${beneath}` : ''}`

/** The cased ring for the scene, which has no outline to set: two lines
 *  along the thing's outline, drawn in this order, the gilt line down the
 *  middle of the plate one. Widths in rem. */
export const focusLines = (look: Pick<Look, 'gilt' | 'plate'> = LOOK): readonly { readonly color: Hex; readonly width: number }[] => [
  { color: look.plate, width: FOCUS.width + 2 * FOCUS.casing },
  { color: look.gilt, width: FOCUS.width },
]

/** The edge a place wears while something carried can be dropped on it: its width, in rem. */
export const DROP = frozen({ width: 0.125 } as const)

/**
 * A place something carried can be dropped, as CSS declarations: a dashed
 * gilt edge drawn just inside the place, so nothing clips it and it is not
 * taken for focus (solid, set off) or for chosen (solid, with a tick).
 *
 * THE EDGE IS THE WHOLE SIGNAL. "A drop target lights" cannot mean its fill:
 * a plate, the sheet included, is already the lightest surface there is
 * (`groundLit` and `plate` are one value), and the ground inside the edge
 * moves only 1.08:1 when it goes to `groundLit`: a hint, never the signal.
 * Gilt holds 3:1 on every surface and on the sheet down to `SHEET_FLOOR`.
 */
export const dropEdge = (look: Pick<Look, 'gilt'> = LOOK): string =>
  `outline:${rem(DROP.width)} dashed ${look.gilt};outline-offset:${rem(-DROP.width)}`

// ── light and shadow ──────────────────────────────────────────────────

/** Where the key light comes from, as a direction: x to the right, y up, z
 *  toward the viewer. Upper left, like a window. Every shadow, painted or
 *  cast, falls away from it: to the right and down. */
export const KEY_FROM = frozen({ x: -0.5, y: 0.75, z: 0.45 } as const)

interface ShadowLayer { readonly x: number; readonly y: number; readonly blur: number; readonly spread: number; readonly alpha: number }

/** How high a thing stands off the surface, as the shadow it throws (rem). */
export const ELEVATION = frozen({
  /** Touching the surface: the contact shadow under everything that rests. */
  contact: [{ x: 0.03125, y: 0.0625, blur: 0.125, spread: 0, alpha: 0.14 }],
  /** A card or a panel at rest. */
  rest: [
    { x: 0.03125, y: 0.0625, blur: 0.125, spread: 0, alpha: 0.08 },
    { x: 0.1875, y: 0.625, blur: 1.5, spread: -0.75, alpha: 0.28 },
  ],
  /** Picked up, or under the pointer: higher, so the shadow is longer. */
  lifted: [
    { x: 0.0625, y: 0.125, blur: 0.1875, spread: 0, alpha: 0.1 },
    { x: 0.375, y: 1.125, blur: 2.125, spread: -0.875, alpha: 0.4 },
  ],
} as const satisfies Record<string, readonly ShadowLayer[]>)

export type ElevationName = keyof typeof ELEVATION

/** An elevation as a CSS `box-shadow`. */
export function elevation(level: ElevationName, look: Pick<Look, 'shadow'> = LOOK): string {
  return ELEVATION[level]
    .map(layer => `${rem(layer.x)} ${rem(layer.y)} ${rem(layer.blur)} ${rem(layer.spread)} ${shadow(layer.alpha, look)}`)
    .join(',')
}

// ── motion ────────────────────────────────────────────────────────────

/** How long things take, in milliseconds. */
export const MOTION = frozen({
  /** A state change: hover, press, chosen, a drop target lighting. */
  state: 130,
  /** An object settling where it was put. */
  settle: 220,
  /** The step into depth, and the step back. */
  depth: 360,
  /** Smoke is slow: how long one wisp lives. */
  smokeLife: 6200,
} as const)

export type MotionName = 'state' | 'settle' | 'depth'

/** A cubic bezier's two control points, as CSS writes them. */
export type Ease = readonly [number, number, number, number]

export const EASE = frozen({
  /** Arrivals ease out: quick to start, gentle to land. */
  arrive: [0.2, 0.7, 0.2, 1],
  /** The camera eases in and out. */
  camera: [0.65, 0, 0.35, 1],
} as const satisfies Record<string, Ease>)

/** An ease as CSS. */
export const easeCss = (ease: Ease): string => `cubic-bezier(${ease.join(',')})`

/** The same ease for the scene: where a move is at `t` (0 to 1) of its time,
 *  so what the page animates and what the stage animates agree. */
export function easeAt(ease: Ease, t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  const [x1, y1, x2, y2] = ease
  const curve = (a: number, b: number, s: number): number => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3
  let low = 0, high = 1
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    if (curve(x1, x2, mid) < t) low = mid
    else high = mid
  }
  return curve(y1, y2, (low + high) / 2)
}

/**
 * How long a change takes for this participant. With reduced motion nothing
 * travels: every change is a cross-fade at the state time, and the smoke
 * holds still (`moves` is false).
 */
export function motionFor(reduced: boolean): { readonly state: number; readonly settle: number; readonly depth: number; readonly moves: boolean } {
  return reduced
    ? { state: MOTION.state, settle: MOTION.state, depth: MOTION.state, moves: false }
    : { state: MOTION.state, settle: MOTION.settle, depth: MOTION.depth, moves: true }
}
