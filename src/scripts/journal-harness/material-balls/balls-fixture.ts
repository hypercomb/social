// scripts/journal-harness/material-balls/balls-fixture.ts
//
// THE MATERIAL-BALL SHEET, AS DATA (W1-02's proof, plan 7.2 and 7.3).
//
// One ball for each of the eight material presets, and a card of the sheet,
// laid on a three-by-three grid, lit by a daylight studio, through the
// stage and `stage.debug.frame`. It is taken on both Pixis (eval, noeval),
// on four devices, at two scene times: the balls turn slowly between them,
// so a highlight that stays where it is while the grain under it moves is a
// highlight of the view, not one painted on.
//
// THE FOUR DEVICES show every road a preset has. `float` has everything, so
// every preset takes its full recipe. `no-float` hides the float colour
// buffer before Pixi starts, as a phone without it: the presets that need it
// take their plain road. `plain` asks every preset for its plain road on a
// device that has everything, so the fallbacks of the leaf, the paper and
// the leather (which need nothing the phone lacks) are drawn too. `low` is
// the low tier: the stage draws one device pixel to a CSS pixel with no
// smoothing, every preset is plain and has no relief, and the pictures are
// the smallest.
//
// THE STUDIO IS A SETTING'S LIGHT RECORD, and only that. Its lamps name
// colours of the look (never a colour), its key comes from where the look
// says every key comes from (`KEY_FROM`), and look/light.ts builds the rig
// from it exactly as a setting's is built. It is the harness's own room: the
// daylight setting itself is W1-19's to write, and it may start from this.
//
// Pure data. The page (balls-entry.ts) and the driver (drive-balls.ts) both
// read it.

import { KEY_FROM, LOOK, MATERIALS, MATERIAL_TINT, luminance, type MaterialName } from '../../../hypercomb-essentials/src/revolucionstyle.com/decor/look/journal-look.js'
import type { LightSetting } from '../../../hypercomb-essentials/src/revolucionstyle.com/decor/look/light.js'

/** A daylight studio: a warm window key from the upper left, the cool of
 *  the sky as the fill low on the right and as the air above (the look's
 *  cool lamp, `lightRim`, which is also the faint rim from behind), and the
 *  desk's bounce below. A warm fill on top of the warm key turned the sheet
 *  yellow; the sky's cool brings it back to paper. The base look,
 *  overridden nowhere. Developed straight (look/light.ts `RIG_TONE`), with
 *  the exposure tuned on the blank card: it reads a little brighter than the
 *  ground and short of white, so a material facing out shows its own tint
 *  and a habano leaf stays a habano leaf. */
export const STUDIO: LightSetting = {
  light: {
    key: { color: 'lightKey', intensity: 3.1, from: { x: KEY_FROM.x, y: KEY_FROM.y, z: KEY_FROM.z } },
    fill: { color: 'lightRim', intensity: 0.8, from: { x: 0.85, y: -0.2, z: 0.5 } },
    rim: { color: 'lightRim', intensity: 0.9, from: { x: 0.45, y: 0.55, z: -0.7 } },
    air: { sky: 'lightRim', ground: 'lightBounce', intensity: 0.6 },
  },
  ground: { color: 'ground' },
  exposure: 0.955,
  look: {},
}

/** What one spot of the sheet shows. */
export interface BallSample {
  /** The word the stage knows it by, and the label under it. */
  readonly name: string
  readonly preset: MaterialName
  /** A ball, or a flat card (the sheet, lying on the desk). */
  readonly shape: 'ball' | 'card'
  /** Its column and row on the grid, from the top left. */
  readonly column: number
  readonly row: number
}

/** The eight presets in the look's order, then the blank card. */
export const SAMPLES: readonly BallSample[] = Object.freeze([
  ...MATERIALS.map((preset, index): BallSample => ({ name: preset, preset, shape: 'ball', column: index % 3, row: Math.floor(index / 3) })),
  { name: 'sheet', preset: 'paper', shape: 'card', column: 2, row: 2 },
])

/** The one viewport the sheet is taken at. */
export const SHEET_VIEWPORT = Object.freeze({ name: '1440x900', width: 1440, height: 900 })

/** How wide a ball is drawn, in CSS pixels. Room is left around it for its
 *  shadow, which falls right and down. */
export const BALL_WIDTH = 200

/** Where a sample's middle goes on the surface, in CSS pixels, and how wide
 *  it is drawn. A grid of thirds, nudged up and left so the shadows fit. */
export function spotOf(sample: BallSample, surface: { readonly width: number; readonly height: number } = SHEET_VIEWPORT): { x: number; y: number; width: number } {
  const cellWide = surface.width / 3, cellTall = surface.height / 3
  return {
    x: cellWide * (sample.column + 0.5) - BALL_WIDTH * 0.12,
    y: cellTall * (sample.row + 0.5) - BALL_WIDTH * 0.1,
    width: BALL_WIDTH,
  }
}

/** The devices a sheet is taken on (see the head of this file). */
export const DEVICES = ['float', 'no-float', 'plain', 'low'] as const
export type Device = (typeof DEVICES)[number]

/** What each device is, as a column of the contact sheet says it. */
export const DEVICE_LABEL: Readonly<Record<Device, string>> = Object.freeze({
  'float': 'float colour buffer',
  'no-float': 'no float colour buffer',
  'plain': 'every preset plain',
  'low': 'low tier',
})

/** How a device asks the presets to be made, and the stage to draw. */
export const DEVICE_ASKS: Readonly<Record<Device, { readonly plain?: boolean; readonly tier?: 'low' }>> = Object.freeze({
  'float': {},
  'no-float': {},
  'plain': { plain: true },
  'low': { tier: 'low' },
})

export const isDevice = (word: unknown): word is Device => typeof word === 'string' && (DEVICES as readonly string[]).includes(word)

/** The scene times the stills are taken at, in seconds. */
export const STILL_TIMES: readonly number[] = Object.freeze([0, 4])

/** How fast a ball turns about its upright, in radians a second. */
export const TURN_RATE = 0.35

/** The port the sheet is served on: seat W1-02's (scripts/journal-fixtures/ports.json). */
export const BALLS_PORT = 4267

/** A still's file name. */
export const ballStill = (build: string, device: Device, at: number): string => `balls-${build}-${device}-t${at}.png`

// ── what a sheet must measure ─────────────────────────────────────────

/** How far a material's lit middle may sit from its own tint's luminance:
 *  the light shows the tint, it does not repaint it. */
export const TINT_TOLERANCE = 0.06

/**
 * The samples whose lit middle is held to their tint. Each is a surface
 * that scatters the light (a dull or glazed body), so its middle, which
 * faces the viewer, is its tint under the room's light. Brass is a metal:
 * its middle is the room it reflects, so it is held instead to a highlight
 * that stays where the view puts it. Glass and ink are not painted: glass is
 * held to its rim and its glint, ink to being the darkest thing there.
 */
export const HELD_TO_TINT: readonly string[] = Object.freeze(['leaf', 'paper', 'wood', 'ceramic', 'leather', 'sheet'])

/** A colour as linear light, a channel at a time, as the 3D library decodes it. */
const linear = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(channel => (channel / 255) ** 2.2) as [number, number, number]
}

/**
 * The luminance a sample's tint has under the key: the tint (the one its
 * preset is made in) in the key lamp's own colour, as the studio names it.
 * The key is warm, so a white sheet under it is a little less bright than
 * the plate is on a flat swatch (its red is full while its blue is not); a
 * dark leaf is all but the same. This is what a lit surface that faces the
 * key's way as the card does is held to.
 */
export function tintLuminance(sample: BallSample, tint: string): number {
  const tints: Record<string, string> = MATERIAL_TINT[sample.preset]
  const [r, g, b] = linear(tints[tint] ?? Object.values(tints)[0]!)
  const [kr, kg, kb] = linear(LOOK[STUDIO.light.key.color])
  const scale = Math.max(kr, kg, kb)
  return 0.2126 * r * (kr / scale) + 0.7152 * g * (kg / scale) + 0.0722 * b * (kb / scale)
}

/** The lit sheet: no darker than the ground it lies on, and not so bright
 *  that it is a light rather than paper. */
export const SHEET_LIT = Object.freeze({ least: luminance(LOOK.ground), most: 0.97 })

/** How warm the lit sheet is, as mean red less mean blue at 8 bits: warm
 *  as paper under a window is, never grey (the plate and the ground are both
 *  warm, the ground at 16), never yellow (a warm fill under the warm key put
 *  31 on it, and it read as cream). */
export const SHEET_WARMTH = Object.freeze({ least: 10, most: 24 })

/** The wrapper the leaf is made in, and the next lighter one it must not
 *  be mistaken for. */
export const LEAF_SHADES = Object.freeze({ is: 'habano', not: 'natural' } as const)

/** Glass on the daylight ground: its rim steps this far below its body on
 *  the shaded side, and below the ground all round, so it reads as a line. */
export const GLASS_RIM_STEP = 0.1
