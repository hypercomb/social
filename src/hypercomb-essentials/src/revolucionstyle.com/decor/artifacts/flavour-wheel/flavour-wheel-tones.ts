// revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel-tones.ts
//
// THE WHEEL'S TONES: each family's tints on the disc, read from the look. The
// lifted face (flavour-wheel-face.ts) and the printed disc in the room
// (flavour-wheel-decor.ts) paint from these, so the two are one wheel.
//
// Each family's hue is the look's printed colour (`flavourHue`), on the hues'
// paper (`huePaper`). A name is written in the family's own ink where it
// reads (4.5:1) on both of the tints it can stand on, in the loud ink where
// not; a chosen flavour's tone is the hue deepened until paper words read on
// it. Nothing here is a colour of its own.
//
// TWO STATES ARE TWO COLOURS (art direction 2: under 6 apart, OKLab x 100,
// two colours are one; 8 is the least two marks keep). The tone under the
// pointer is searched for, family by family, until it stands `STATE_APART`
// from the tone it replaces: the pale tint deepens toward the hue, and the
// chosen tone moves whichever way it has room, never so far that the words
// written on it stop reading.
//
// THE FOIL is the one mark of a chosen flavour (the owner's wheel invariant:
// nothing else on the wheel wears it): the brass's bright tint, laid flat,
// cased in the loud ink so it stands apart from every family's chosen tone.

import {
  LOOK, MATERIAL_TINT, apart, contrast, deepen, flavourHue, flavourInk, huePaper, mix, type Hex, type Look,
} from '../../look/journal-look.js'

/** One family's tones on the disc, from the look. */
export interface SliceTones {
  /** A flavour not chosen. */
  readonly pale: string
  /** A flavour not chosen, under the pointer: a deeper tint. */
  readonly hover: string
  /** A chosen flavour: the hue, deepened until paper words read on it. */
  readonly deep: string
  /** A chosen flavour under the pointer: a tone apart from `deep`. */
  readonly deepHover: string
  /** A name on `pale` and `hover`. */
  readonly ink: string
  /** The family's band round the rim. */
  readonly band: string
}

const READS = 4.5
/** How far apart a state's tone stands from the one it replaces (OKLab x
 *  100): the look's least for two marks is 8; the search aims a step past
 *  it, so a pixel read off the page still holds 8. */
export const STATE_APART = 9

/** The foil a chosen flavour's cap is laid in: the brass's bright tint. */
export const FOIL: Hex = MATERIAL_TINT.brass.bright
/** The casing round the foil, so it reads on every family's chosen tone. */
export const FOIL_CASING = (look: Look = LOOK): Hex => look.inkLoud

/** The family's ink where it reads on both tints, the loud ink where not. */
const readableOn = (ink: string, look: Look, ...grounds: string[]): string =>
  grounds.every(ground => contrast(ink, ground) >= READS) ? ink : look.inkLoud

/** The hue deepened, a step at a time, until the paper reads on it; then,
 *  where that lands within a mark's distance of the foil's ink casing (a
 *  hue already as dark as the ink), moved back toward the paper until the
 *  casing stands apart from it, as long as the paper still reads. */
function deepened(hue: string, paper: string, look: Look): string {
  let deep: string = look.inkLoud
  for (let amount = 0; amount <= 0.9; amount += 0.05) {
    const tone = amount ? deepen(hue, amount, look) : hue
    if (contrast(paper, tone) >= READS) { deep = tone; break }
  }
  const casing = FOIL_CASING(look)
  const base = deep
  for (let amount = 0.02; apart(casing, deep) < STATE_APART && amount <= 0.6; amount += 0.02) {
    const tone = mix(base, paper, amount)
    if (contrast(paper, tone) < READS) break
    deep = tone
  }
  return deep
}

/** The tint under the pointer: the pale tint moved toward the hue until it
 *  stands `STATE_APART` from the pale, while some ink still reads on it. */
function hoverOf(hue: string, paper: string, pale: string, family: string, look: Look): string {
  let best = mix(hue, paper, 0.7)
  for (let amount = 0.7; amount >= 0.3; amount -= 0.02) {
    const tone = mix(hue, paper, amount)
    const ink = readableOn(flavourInk(family), look, pale, tone)
    if (contrast(ink, tone) < READS) break
    best = tone
    if (apart(pale, tone) >= STATE_APART) break
  }
  return best
}

/** A chosen flavour under the pointer: the chosen tone moved the shorter way
 *  that reaches `STATE_APART` with the paper still reading on it and the
 *  foil's casing still standing apart from it, lighter or deeper; the
 *  farther of the two where neither reaches it. */
function deepHoverOf(deep: string, paper: string, look: Look): string {
  const casing = FOIL_CASING(look)
  let farthest = deepen(deep, 0.22, look)
  for (let step = 1; step <= 18; step++) {
    const amount = step * 0.05
    const ways = [mix(deep, paper, amount), deepen(deep, amount, look)]
      .filter(tone => contrast(paper, tone) >= READS && apart(casing, tone) >= STATE_APART)
    for (const tone of ways) {
      if (apart(deep, tone) >= STATE_APART) return tone
      if (apart(deep, tone) > apart(deep, farthest)) farthest = tone
    }
  }
  return farthest
}

export function sliceTones(family: string, look: Look = LOOK): SliceTones {
  const paper = huePaper(look)
  const hue = flavourHue(family)
  const pale = mix(hue, paper, 0.84)
  const hover = hoverOf(hue, paper, pale, family, look)
  const deep = deepened(hue, paper, look)
  return {
    pale, hover, deep,
    deepHover: deepHoverOf(deep, paper, look),
    ink: readableOn(flavourInk(family), look, pale, hover),
    band: mix(hue, paper, 0.76),
  }
}
