// games/bubble/art/palette.ts
//
// THE EIGHT WORLDS' LOOKS, and the lettering every screen shares. A look is
// plain colour data: the sky, the backdrop, the blocks, the ledges, the
// letterbox and the score bar. terrain-art.ts paints from it, the score bar
// and the banners take their tints from it, and nothing else in the art
// decides what colour a world is.
//
// Text is always a system font stack (nothing is fetched), heavy, and drawn
// with a dark outline so it reads on a bright meadow and a black night alike.

import { HUSHBELL_ROUNDS } from '../engine/constants.js'
import type { Difficulty, PassiveKind } from '../engine/types.js'
import type { WorldId } from '../rounds/round-format.js'

/** One material: what a world's solid blocks, or its ledges, are made of. */
export interface MaterialLook {
  /** The flat fill. */
  readonly fill: string
  /** The one highlight, along edges that face up. */
  readonly light: string
  /** The shade along undersides. */
  readonly dark: string
  /** The outline. */
  readonly ink: string
  /** Texture marks: pebbles, bark ridges, hex walls, joints. */
  readonly detail: string
  /** The second material on top: grass, moss, a pot rim, gold trim. */
  readonly accent: string
  readonly accentLight: string
  readonly accentDark: string
}

/** A world's trampoline: the pad a bee bounces on, what holds it up, and the
 *  bar under that. Each world builds its own from things found there. */
export interface TrampolineLook {
  /** The pad's skin, its highlight along the top and its shade along the bottom. */
  readonly pad: string
  readonly padLight: string
  readonly padDark: string
  /** Marks on the pad: a clover, a leaf's veins, a wax frame, a mesh, stitches, trim. */
  readonly mark: string
  /** The springs, twigs, reeds, feet or ropes under the pad. */
  readonly spring: string
  /** The bar they stand on. */
  readonly base: string
  /** The outline. */
  readonly ink: string
}

export interface WorldLook {
  /** The sky, top to bottom. */
  readonly sky: readonly [string, string, string]
  /** Far backdrop shapes (hills, trees, comb), then nearer ones. */
  readonly far: string
  readonly near: string
  /** The sun, the moon, a lamp. */
  readonly glow: string
  /** The letterbox around the frame. */
  readonly margin: string
  /** The score bar: its band, top to bottom, and its lower edge. */
  readonly hudTop: string
  readonly hudBottom: string
  readonly hudEdge: string
  /** The banner's world-name colour. */
  readonly accent: string
  /** Motes, leaves, fireflies, rain. */
  readonly ambient: string
  /** A dark world: dims and flashes are chosen for a night sky. */
  readonly dark: boolean
  readonly solid: MaterialLook
  readonly ledge: MaterialLook
  readonly trampoline: TrampolineLook
}

export const WORLD_LOOKS: Readonly<Record<WorldId, WorldLook>> = Object.freeze({
  // Spring soil under a bright sky: brown earth capped with grass, and
  // floating turf mats for ledges.
  meadow: {
    sky: ['#6fc3ee', '#b4e3f6', '#e4f6e8'],
    far: '#b5e29a',
    near: '#8fd06e',
    glow: '#fff4bd',
    margin: '#1d3a26',
    hudTop: '#2f5a37',
    hudBottom: '#1c3a23',
    hudEdge: '#9be05f',
    accent: '#a6ec6a',
    ambient: '#fff6c8',
    dark: false,
    solid: {
      fill: '#93603a', light: '#b98551', dark: '#6f4526', ink: '#33200f', detail: '#6c4323',
      accent: '#5fbc3b', accentLight: '#9de361', accentDark: '#3a8a29',
    },
    ledge: {
      fill: '#68c443', light: '#a8ea6c', dark: '#3f9030', ink: '#1f3d12', detail: '#7d4f2b',
      accent: '#8b5a33', accentLight: '#a9764a', accentDark: '#5d3a1d',
    },
    // A cream drum skin with a clover on it, on green springs, over a soil bar.
    trampoline: {
      pad: '#fbf3d0', padLight: '#ffffff', padDark: '#d9cc9a', mark: '#3f9a34',
      spring: '#56b83c', base: '#7d4f2b', ink: '#1f3d12',
    },
  },
  // An orchard at harvest: bark trunks for blocks and nailed planks for ledges.
  orchard: {
    sky: ['#94d2ec', '#cfeadf', '#f6e5c1'],
    far: '#a9cb92',
    near: '#6fa65a',
    glow: '#fff0c8',
    margin: '#33210f',
    hudTop: '#5a3a1e',
    hudBottom: '#3a2410',
    hudEdge: '#f0c27a',
    accent: '#ffcf7a',
    ambient: '#d9893a',
    dark: false,
    solid: {
      fill: '#704a2f', light: '#94694a', dark: '#523420', ink: '#2a190c', detail: '#4c3020',
      accent: '#d5a46b', accentLight: '#f0c992', accentDark: '#9b6a3c',
    },
    ledge: {
      fill: '#dba765', light: '#f5d196', dark: '#aa773d', ink: '#47290f', detail: '#bf8a4b',
      accent: '#5d3b1a', accentLight: '#8a6038', accentDark: '#3a240e',
    },
    // A broad green leaf stretched on bent twigs, over a plank.
    trampoline: {
      pad: '#8cc63f', padLight: '#c4e77a', padDark: '#5e9428', mark: '#3f6b17',
      spring: '#6b4526', base: '#a8743e', ink: '#2a190c',
    },
  },
  // Inside the hive: amber wax walls of hexagons, pale wax strips that drip.
  honeycomb: {
    sky: ['#22110a', '#3a1d0c', '#56300f'],
    far: '#6a3b13',
    near: '#4a280b',
    glow: '#ffc94a',
    margin: '#150a04',
    hudTop: '#4a2a0c',
    hudBottom: '#2a1606',
    hudEdge: '#ffc63d',
    accent: '#ffd25a',
    ambient: '#ffcf63',
    dark: true,
    solid: {
      fill: '#e9a11f', light: '#ffd45e', dark: '#b8700f', ink: '#4e2604', detail: '#b0640a',
      accent: '#ffd25a', accentLight: '#fff0a6', accentDark: '#d88c12',
    },
    ledge: {
      fill: '#f7cb52', light: '#fff1aa', dark: '#d9a127', ink: '#4e2604', detail: '#e8920f',
      accent: '#e8920f', accentLight: '#ffcf63', accentDark: '#a95f05',
    },
    // A pale wax membrane in a hexagon frame, on wax coils.
    trampoline: {
      pad: '#fff2b8', padLight: '#fffbe6', padDark: '#e9c45a', mark: '#c9780a',
      spring: '#d88c12', base: '#b8700f', ink: '#4e2604',
    },
  },
  // A green pond: mossy stones for blocks, lily pads for ledges.
  pond: {
    sky: ['#86cbc8', '#c3e8d9', '#dcf2e2'],
    far: '#7cb99a',
    near: '#4f9e8a',
    glow: '#f4fff0',
    margin: '#0f3332',
    hudTop: '#1f5250',
    hudBottom: '#123634',
    hudEdge: '#8fdcb8',
    accent: '#a8f0d0',
    ambient: '#e8fff6',
    dark: false,
    solid: {
      fill: '#7d8b96', light: '#a9b6bf', dark: '#5c6873', ink: '#232c33', detail: '#56636e',
      accent: '#6ea23e', accentLight: '#9dca5a', accentDark: '#4a7a28',
    },
    ledge: {
      fill: '#56a83a', light: '#8fd462', dark: '#3a7f27', ink: '#183c12', detail: '#3c8a2a',
      accent: '#f6a6c6', accentLight: '#ffd4e4', accentDark: '#d26e98',
    },
    // A young blue-green lily pad with a bloom, on a coiled reed, over a stone.
    trampoline: {
      pad: '#47b394', padLight: '#8fe0c4', padDark: '#2c7d66', mark: '#f6a6c6',
      spring: '#9ac24a', base: '#5c6873', ink: '#123c30',
    },
  },
  // Under glass: terracotta brick and pot rims, glass shelves for ledges.
  greenhouse: {
    sky: ['#d2efe1', '#afdfc7', '#8ccbae'],
    far: '#f1faf5',
    near: '#86c4a2',
    glow: '#ffffff',
    margin: '#173a2e',
    hudTop: '#2b5a49',
    hudBottom: '#1a3c30',
    hudEdge: '#9fe0c4',
    accent: '#ffb48a',
    ambient: '#ffffff',
    dark: false,
    solid: {
      fill: '#c76a3e', light: '#e9945f', dark: '#9b4a27', ink: '#451c0b', detail: '#a3502b',
      accent: '#dc8352', accentLight: '#f6ad7d', accentDark: '#8d421f',
    },
    ledge: {
      fill: 'rgba(196, 238, 255, 0.78)', light: '#ffffff', dark: '#6f9a8c', ink: '#24423a', detail: '#5e8075',
      accent: '#5e8075', accentLight: '#9cc2b5', accentDark: '#3c5a50',
    },
    // A seed tray of mesh on little terracotta feet.
    trampoline: {
      pad: '#3d6b4f', padLight: '#6f9f80', padDark: '#24432f', mark: '#cfe9d8',
      spring: '#d97a4a', base: '#8d421f', ink: '#1d2f24',
    },
  },
  // Moonlight: dark hedges, pale stone slabs, fireflies drifting about.
  'night-garden': {
    sky: ['#0a1230', '#17244e', '#283a68'],
    far: '#132541',
    near: '#0f1d33',
    glow: '#f4f1d6',
    margin: '#05081a',
    hudTop: '#1c2448',
    hudBottom: '#0c1230',
    hudEdge: '#b8c8ff',
    accent: '#d6e4ff',
    ambient: '#dcff7c',
    dark: true,
    solid: {
      fill: '#1f4b33', light: '#5b9a79', dark: '#153626', ink: '#06130b', detail: '#2d6745',
      accent: '#3f8a5c', accentLight: '#7cc39b', accentDark: '#173a28',
    },
    ledge: {
      fill: '#8b87aa', light: '#c3bfdf', dark: '#615d82', ink: '#15122a', detail: '#6d6990',
      accent: '#2c6644', accentLight: '#4f9a6c', accentDark: '#173a28',
    },
    // A moon-pale petal drum with a faint glow, on silver springs.
    trampoline: {
      pad: '#e8ecff', padLight: '#ffffff', padDark: '#aab3dd', mark: '#fff6c4',
      spring: '#b8c0d8', base: '#615d82', ink: '#15122a',
    },
  },
  // A storm: wet slate blocks, slate shingles for ledges, rain and lightning.
  storm: {
    sky: ['#212833', '#333e4d', '#4a5768'],
    far: '#2a333f',
    near: '#1b2129',
    glow: '#dfe9f5',
    margin: '#0b0e13',
    hudTop: '#323c4a',
    hudBottom: '#1a2029',
    hudEdge: '#9fc2e6',
    accent: '#b8d8ff',
    ambient: '#a9c4e0',
    dark: true,
    solid: {
      fill: '#4a5766', light: '#71839a', dark: '#36414d', ink: '#11161c', detail: '#38434f',
      accent: '#8fb6da', accentLight: '#d0e6fa', accentDark: '#5e7f9e',
    },
    ledge: {
      fill: '#5d6a7a', light: '#93a4b8', dark: '#3e4a58', ink: '#141a21', detail: '#333d49',
      accent: '#a8cbe8', accentLight: '#e2f1ff', accentDark: '#6f93b5',
    },
    // A patch of sail-cloth lashed down with rope, over a slate bar.
    trampoline: {
      pad: '#e6dfc8', padLight: '#fffaf0', padDark: '#b5ab90', mark: '#8a7a5a',
      spring: '#c9a46a', base: '#36414d', ink: '#11161c',
    },
  },
  // The queen's chamber: violet stone set with gold, gilded rails for ledges.
  'royal-chamber': {
    sky: ['#180726', '#2c0e44', '#41175c'],
    far: '#36164e',
    near: '#4a1f68',
    glow: '#ffe7a0',
    margin: '#0d0414',
    hudTop: '#3c1656',
    hudBottom: '#200a30',
    hudEdge: '#f0c64a',
    accent: '#ffd76a',
    ambient: '#ffe08a',
    dark: true,
    solid: {
      fill: '#6b2f8e', light: '#9356b8', dark: '#4b1d67', ink: '#1a0626', detail: '#56217a',
      accent: '#e5b43c', accentLight: '#fff0a4', accentDark: '#9a6a12',
    },
    ledge: {
      fill: '#e8b83a', light: '#fff1a6', dark: '#b07f14', ink: '#3c2404', detail: '#c99520',
      accent: '#7a2fa0', accentLight: '#a65cd0', accentDark: '#4b1d67',
    },
    // A cushion of royal jelly trimmed in gold, on gold springs.
    trampoline: {
      pad: '#fff1c9', padLight: '#fffbe9', padDark: '#e8cd85', mark: '#e5b43c',
      spring: '#e5b43c', base: '#9a6a12', ink: '#3c2404',
    },
  },
})

/** A world's look; an unknown world (a hive round from a newer game) borrows the meadow's. */
export function lookOfWorld(id: WorldId): WorldLook {
  return WORLD_LOOKS[id] ?? WORLD_LOOKS.meadow
}

// ── lettering ────────────────────────────────────────────────────────────

/** System fonts only: nothing is fetched. */
const FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

/** The outline colour behind every line of text. */
export const SCENE_INK = '#160c04'

/** Each bee's colour in text: the yellow bee and the blue bee. */
export const BEE_TEXT_COLORS: readonly [string, string] = ['#ffd84a', '#7fd0ff']
/** Extreme's words: its lit title word, its BEST line, its banner word and its ×2 popups. */
export const EXTREME_TEXT_COLOR = '#ff7a5c'
/** Each level's lit word on the title and its banner word: the title's gold, and Extreme's own. */
export const DIFFICULTY_TEXT_COLORS: Readonly<Record<Difficulty, string>> = Object.freeze({
  easy: '#ffd84a', normal: '#ffd84a', hard: '#ffd84a', extreme: EXTREME_TEXT_COLOR,
})

/** The stir's colour: the rim on a stirred pest, and its words. A violet no
 *  world's backdrop, bee or pest wears, so a stirred round reads at a glance. */
export const STIR_VIOLET = '#c77dff'

/** Power is a fill in this gold, with a white glint: never a bee's own colour. */
export const POWER_GOLD = '#ffb32e'

/** A passive item's disc: a dark night sky with a pale rim, so a bell is
 *  judged against the disc and never reads as a treat. */
export const PASSIVE_DISC = '#141433'
export const PASSIVE_DISC_RIM = '#d8e4ff'

/** The hushbell's dawn, dusk and night, in HUSHBELL_ROUNDS' order: all cool,
 *  darker lasts longer, each at least 3:1 against PASSIVE_DISC (5.44, 3.66,
 *  3.01), picked by colours.py for the largest ΔE76 from the item colours
 *  under normal, protan, deutan and tritan sight: at least 21.2 from the
 *  thunder flower, the parasol and the mint under every vision. */
export const HUSHBELL_COLOURS: readonly [string, string, string] = ['#00a272', '#7e66a2', '#7e24fc']

/** Each passive's colour by the rounds it lasts. The hushbell's is the colour
 *  of the largest HUSHBELL_ROUNDS entry not past `rounds`. */
export const PASSIVE_LOOKS: Readonly<Record<PassiveKind, { colour(rounds: number): string }>> = Object.freeze({
  hushbell: {
    colour(rounds: number): string {
      let index = 0
      HUSHBELL_ROUNDS.forEach((least, i) => { if (least <= rounds) index = i })
      return HUSHBELL_COLOURS[Math.min(index, HUSHBELL_COLOURS.length - 1)]
    },
  },
})

const fonts = new Map<number, string>()

/** A heavy system font at `size` world units. Kept, so a frame builds no strings. */
export function sceneFont(size: number, weight = 800): string {
  const key = size * 1000 + weight
  let font = fonts.get(key)
  if (!font) {
    font = `${weight} ${size}px ${FONT_FAMILY}`
    fonts.set(key, font)
  }
  return font
}

/** Text with a dark outline under its fill, so it reads on any sky. The
 *  caller sets the font, alignment and baseline. */
export function drawSceneText(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  fill: string | CanvasGradient, ink: string = SCENE_INK, outline = 3,
): void {
  if (outline > 0) {
    ctx.lineJoin = 'round'
    ctx.lineWidth = outline
    ctx.strokeStyle = ink
    ctx.strokeText(text, x, y)
  }
  ctx.fillStyle = fill
  ctx.fillText(text, x, y)
}

// ── colour arithmetic ────────────────────────────────────────────────────

function channels(hex: string): [number, number, number] {
  const value = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!value) return [0, 0, 0]
  const n = parseInt(value[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** A colour `t` of the way from `a` to `b` (both #rrggbb): the letterbox while worlds change. */
export function mixColors(a: string, b: string, t: number): string {
  if (!(t > 0)) return a
  if (t >= 1) return b
  const [ar, ag, ab] = channels(a)
  const [br, bg, bb] = channels(b)
  const r = Math.round(ar + (br - ar) * t)
  const g = Math.round(ag + (bg - ag) * t)
  const bl = Math.round(ab + (bb - ab) * t)
  return `rgb(${r}, ${g}, ${bl})`
}
