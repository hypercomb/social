// revolucionstyle.com/decor/look/journal-look.spec.ts
//
// THE AUTHORITY ON THE LOOK'S NUMBERS.
//
// Nothing here is a matter of taste. It measures: the WCAG 2 contrast of
// every pairing the roles allow, in both looks; the ten flavour hues against
// the surfaces, against the paper they are printed on and against each other
// as four kinds of sight see them; the word inks against every role a colour
// already means; everything written on the sheet against the darkest the
// sheet gets; the focus ring against what it lands on; and that the look's
// own folder holds no colour outside the look file. A value in
// journal-look.ts that fails here is wrong and is changed there, never
// excused here.
//
// Some tests here pin a FAILURE on purpose (bare gilt on brass, a hue on the
// evening plate, plum against plain ink without the blue cone). Each is the
// measured reason for a rule the document states. If one stops failing, the
// rule it explains may be looked at again; it is not a test to delete.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  BAND_TINT, BURN_TINT, DROP, EASE, ELEVATION, EVENING_LOOK, FLAVOUR_HUE, FLAVOUR_INK, FOCUS, HUE_PAPER, INKS, KEY_FROM,
  LARGE_TEXT_REM, LOOK, LOOK_PAIRS, LOOK_VERSION, MAP_DATA, MATERIALS, MATERIAL_TINT, MOTION, RADIUS, SHEET_FLOOR,
  SIGHTS, SMALLEST_TEXT_REM, SPACE, SURFACES, TIERS, TOUCH_MIN_REM, TYPE, TYPE_FAMILY, WORD_INKS,
  apart, carriesHues, contrast, deepen, dropEdge, easeAt, easeCss, elevation, flavourHue, flavourInk, focusCasing,
  focusLines, focusRing, focusRingCased, fontOf, huePaper, isHex, isLargeText, lookVar, lookVars, lookWith, luminance,
  mapData, mix, motionFor, rem, rgba, seenAs, shadow, soften, toNumber, wordInk,
  type FlavourFamily, type Hex, type Look, type LookToken, type TypeStyle,
} from './journal-look.js'

// ── the thresholds ────────────────────────────────────────────────────

/** WCAG 2 AA: text of any size. */
const BODY = 4.5
/** WCAG 2 AA: large text, and marks that are not text. */
const LARGE = 3
/** Any two flavour hues, without one cone: the published target for marks. */
const APART_WITHOUT_A_CONE = 8
/** Any two flavour hues, in full colour. */
const APART_IN_FULL = 12
/** Two that touch on the wheel, in full colour: the published floor for neighbours. */
const APART_AS_NEIGHBOURS = 15
/** A word ink from anything a colour already means: the least two marks should keep. */
const APART_AS_MARKS = 8

const LOOKS: readonly (readonly [string, Look])[] = [
  ['daylight', LOOK],
  ['evening', lookWith(EVENING_LOOK)],
]
const DAYLIGHT_SURFACES: readonly Hex[] = SURFACES.map(surface => LOOK[surface])
/** Everything a thing can be made of or burn to, by name: `leaf.habano`, `ash.pale`. */
const MADE_OF: readonly (readonly [string, Hex])[] = Object.entries({ ...MATERIAL_TINT, ...BURN_TINT })
  .flatMap(([material, tints]) => Object.entries(tints).map(([tint, hex]) => [`${material}.${tint}`, hex as Hex] as const))

// ── the measuring itself ──────────────────────────────────────────────

describe('measuring', () => {
  it('reads black on white as 21 to 1, either way round', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 10)
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 10)
    expect(contrast('#5c4630', '#5c4630')).toBe(1)
  })

  it('agrees with the two greys everyone knows: #767676 passes on white and #777777 does not', () => {
    expect(contrast('#767676', '#ffffff')).toBeGreaterThanOrEqual(BODY)
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2)
    expect(contrast('#777777', '#ffffff')).toBeLessThan(BODY)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })

  it('weighs the three channels as WCAG does', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1, 10)
    expect(luminance('#000000')).toBe(0)
    expect(luminance('#ff0000')).toBeCloseTo(0.2126, 10)
    expect(luminance('#00ff00')).toBeCloseTo(0.7152, 10)
    expect(luminance('#0000ff')).toBeCloseTo(0.0722, 10)
  })

  it('leaves a grey grey to every sight', () => {
    for (const sight of SIGHTS) {
      expect(apart('#808080', seenAs('#808080', sight))).toBeLessThan(0.6)
      expect(seenAs('#000000', sight)).toBe('#000000')
      expect(seenAs('#ffffff', sight)).toBe('#ffffff')
    }
  })

  // Three pairs, each plain to full sight and lost to exactly one kind of
  // sight: the model takes away the cone it says it does, and only that one.
  it('loses a red against an olive without the red cone, and keeps it without the blue', () => {
    expect(apart('#c0392b', '#6b5a1c')).toBeGreaterThan(15)
    expect(apart('#c0392b', '#6b5a1c', 'protan')).toBeLessThan(4)
    expect(apart('#c0392b', '#6b5a1c', 'tritan')).toBeGreaterThan(15)
  })

  it('loses a red against a green without the green cone, and keeps it without the blue', () => {
    expect(apart('#d03030', '#30a030')).toBeGreaterThan(30)
    expect(apart('#d03030', '#30a030', 'deutan')).toBeLessThan(6)
    expect(apart('#d03030', '#30a030', 'tritan')).toBeGreaterThan(30)
  })

  it('loses a yellow against a pink without the blue cone, and keeps it without the red', () => {
    expect(apart('#e8c840', '#f0b0c0')).toBeGreaterThan(15)
    expect(apart('#e8c840', '#f0b0c0', 'tritan')).toBeLessThan(6)
    expect(apart('#e8c840', '#f0b0c0', 'protan')).toBeGreaterThan(15)
  })

  it('darkens a red for someone without the red cone', () => {
    expect(luminance(seenAs('#d03030', 'protan'))).toBeLessThan(luminance('#d03030') * 0.75)
  })

  it('puts a colour no distance from itself, and the same distance either way round', () => {
    for (const sight of SIGHTS) {
      expect(apart('#ac414d', '#ac414d', sight)).toBe(0)
      expect(apart('#ac414d', '#1d7372', sight)).toBeCloseTo(apart('#1d7372', '#ac414d', sight), 10)
    }
  })
})

// ── the roles ─────────────────────────────────────────────────────────

describe('the roles', () => {
  it('is version 1', () => {
    expect(LOOK_VERSION).toBe(1)
  })

  it('holds the palette the master plan froze (section 7.1), every exact value as written there', () => {
    expect(LOOK).toMatchObject({
      ground: '#f8f3e8',
      plate: '#fffdf7',
      sunk: '#efe7d6',
      inkLoud: '#31241a',
      inkPlain: '#5c4630',
      hairline: '#b8933f',
      gilt: '#8b651b',
      accentFill: '#f4ac03',
      accentInk: '#111111',
      nameRed: '#7a1616',
      shadow: '#3a2a1c',
    })
  })

  // The plan gave the quiet ink as "about #75613f; must still pass 4.5:1".
  // As written it passes on the five surfaces and falls just short on the
  // sheet's fibre, where an empty sheet's invitation is written.
  it('moves the quiet ink one step deeper than the plan\'s "about", so it reads on the sheet\'s fibre', () => {
    expect(LOOK.inkQuiet).toBe('#74603f')
    expect(contrast('#75613f', SHEET_FLOOR)).toBeLessThan(BODY)
    expect(contrast(LOOK.inkQuiet, SHEET_FLOOR)).toBeGreaterThanOrEqual(BODY)
    expect(apart(LOOK.inkQuiet, '#75613f')).toBeLessThan(1)
  })

  it.each(LOOKS)('gives every role of the %s look a six-digit colour', (_name, look) => {
    expect(Object.keys(look)).toEqual(Object.keys(LOOK))
    for (const value of Object.values(look)) expect(isHex(value)).toBe(true)
  })

  it('cannot be changed by a module that imports it', () => {
    expect(Object.isFrozen(LOOK)).toBe(true)
    expect(Object.isFrozen(EVENING_LOOK)).toBe(true)
    expect(Object.isFrozen(FLAVOUR_HUE)).toBe(true)
    expect(Object.isFrozen(MATERIAL_TINT)).toBe(true)
    expect(Object.isFrozen(MATERIAL_TINT.leaf)).toBe(true)
    expect(Object.isFrozen(BAND_TINT)).toBe(true)
    expect(Object.isFrozen(BAND_TINT.house)).toBe(true)
    expect(Object.isFrozen(MAP_DATA)).toBe(true)
    expect(Object.isFrozen(LOOK_PAIRS)).toBe(true)
    expect(Object.isFrozen(TYPE.body)).toBe(true)
    expect(() => { (LOOK as Record<string, string>).ground = '#000000' }).toThrow()
    expect(LOOK.ground).toBe('#f8f3e8')
  })

  it('is not dark: every daylight surface is a light one', () => {
    for (const surface of SURFACES) expect(luminance(LOOK[surface])).toBeGreaterThanOrEqual(0.75)
  })

  it('keeps the evening look as the dim one, so the two are never mistaken', () => {
    for (const surface of SURFACES) expect(luminance(EVENING_LOOK[surface])).toBeLessThan(0.05)
  })
})

// ── contrast: every pairing the roles allow ───────────────────────────

describe('contrast', () => {
  it('lists each ink on each surface, the accent, the wax, and the focus ring on every surface', () => {
    const has = (ink: LookToken, on: LookToken, least: number): boolean =>
      LOOK_PAIRS.some(pair => pair.ink === ink && pair.on === on && pair.least === least)
    for (const ink of INKS) for (const surface of SURFACES) expect(has(ink, surface, BODY)).toBe(true)
    expect(INKS).toEqual(['inkLoud', 'inkPlain', 'inkQuiet', 'nameRed', 'alert'])
    expect(SURFACES).toEqual(['ground', 'groundLit', 'groundFar', 'plate', 'sunk'])
    expect(has('accentInk', 'accentFill', BODY)).toBe(true)
    expect(has('nameRed', 'ground', BODY)).toBe(true)
    expect(has('nameRed', 'plate', BODY)).toBe(true)
    expect(has('plate', 'nameRed', BODY)).toBe(true)
    expect(has('gilt', 'ground', LARGE)).toBe(true)
    expect(has('gilt', 'plate', LARGE)).toBe(true)
    expect(LOOK_PAIRS).toHaveLength(INKS.length * SURFACES.length + 3 + SURFACES.length)
  })

  describe.each(LOOKS)('in the %s look', (_name, look) => {
    it.each(LOOK_PAIRS.map(pair => [pair.ink, pair.on, pair.least, pair] as const))(
      '%s on %s holds %s to 1',
      (_ink, _on, least, pair) => {
        expect(contrast(look[pair.ink], look[pair.on])).toBeGreaterThanOrEqual(least)
      },
    )
  })

  it('allows the hairline nowhere, because on the ground it is below 3 to 1', () => {
    expect(contrast(LOOK.hairline, LOOK.ground)).toBeLessThan(LARGE)
    expect(LOOK_PAIRS.some(pair => pair.ink === 'hairline' || pair.on === 'hairline')).toBe(false)
  })

  it('allows no yellow writing: the accent fill is never an ink', () => {
    for (const surface of SURFACES) expect(contrast(LOOK.accentFill, LOOK[surface])).toBeLessThan(LARGE)
    expect(LOOK_PAIRS.some(pair => pair.ink === 'accentFill')).toBe(false)
  })

  it('allows gilt as large text and marks only: in a well it is below 4.5 to 1', () => {
    expect(contrast(LOOK.gilt, LOOK.sunk)).toBeLessThan(BODY)
    expect(LOOK_PAIRS.filter(pair => pair.ink === 'gilt').every(pair => pair.least === LARGE)).toBe(true)
  })

  it('keeps the header at 3 to 1 under any amount of smoke, in loud ink or in name red', () => {
    expect(contrast(LOOK.inkLoud, LOOK.smoke)).toBeGreaterThanOrEqual(LARGE)
    expect(contrast(LOOK.nameRed, LOOK.smoke)).toBeGreaterThanOrEqual(LARGE)
  })

  it('does not promise that for plain ink, which is why no body text lies under the plume', () => {
    expect(contrast(LOOK.inkPlain, LOOK.smoke)).toBeLessThan(LARGE)
  })

  it('lets the smoke show on the daylight ground', () => {
    expect(luminance(LOOK.ground) - luminance(LOOK.smoke)).toBeGreaterThan(0.18)
  })

  // In the evening the smoke is pale and so are the words, so the promise
  // has a limit: the plume at half its strength, which is as thick as it gets.
  it('keeps the evening header at 3 to 1 under a plume at half strength, in loud ink', () => {
    const evening = lookWith(EVENING_LOOK)
    for (const on of ['ground', 'groundLit', 'groundFar'] as const) {
      expect(contrast(evening.inkLoud, mix(evening[on], evening.smoke, 0.5))).toBeGreaterThanOrEqual(LARGE)
    }
    expect(contrast(evening.inkLoud, evening.smoke)).toBeLessThan(LARGE)
  })

  it('does not promise that for the evening name red, which stays out from under the evening plume', () => {
    const evening = lookWith(EVENING_LOOK)
    expect(contrast(evening.nameRed, mix(evening.ground, evening.smoke, 0.5))).toBeLessThan(LARGE)
  })
})

// ── shadow ────────────────────────────────────────────────────────────

describe('shadow', () => {
  it('is the plan\'s warm brown at whatever strength is asked', () => {
    expect(shadow(0.28)).toBe('rgba(58,42,28,0.28)')
    expect(shadow(1)).toBe('rgba(58,42,28,1)')
  })

  it.each(LOOKS)('is never black and never a neutral grey in the %s look', (_name, look) => {
    expect(look.shadow).not.toBe('#000000')
    expect(shadow(0.5, look)).not.toMatch(/^rgba\(0,0,0,/)
    const n = toNumber(look.shadow)
    const red = n >> 16, green = (n >> 8) & 255, blue = n & 255
    expect(red).toBeGreaterThan(green)
    expect(green).toBeGreaterThan(blue)
  })

  it('falls to the right and down in every layer, away from a key light at the upper left', () => {
    expect(KEY_FROM.x).toBeLessThan(0)
    expect(KEY_FROM.y).toBeGreaterThan(0)
    for (const layers of Object.values(ELEVATION)) {
      for (const layer of layers) {
        expect(layer.x).toBeGreaterThan(0)
        expect(layer.y).toBeGreaterThan(0)
        expect(layer.alpha).toBeGreaterThan(0)
        expect(layer.alpha).toBeLessThanOrEqual(0.4)
      }
    }
  })

  it('is longer when a thing is lifted than when it rests', () => {
    const reach = (name: keyof typeof ELEVATION): number => Math.max(...ELEVATION[name].map(layer => layer.y + layer.blur))
    expect(reach('contact')).toBeLessThan(reach('rest'))
    expect(reach('rest')).toBeLessThan(reach('lifted'))
  })

  it('writes an elevation in rem and in the shadow colour', () => {
    expect(elevation('contact')).toBe('0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.14)')
    expect(elevation('lifted').split('rgba(58,42,28,')).toHaveLength(3)
    expect(elevation('rest')).not.toMatch(/px|\dem\b/)
    expect(elevation('rest', lookWith(EVENING_LOOK))).toContain('rgba(7,4,3,')
  })
})

// ── the helpers a builder writes colours with ─────────────────────────

describe('helpers', () => {
  it('turns a role into the number a 3D material takes', () => {
    expect(toNumber('#f8f3e8')).toBe(0xf8f3e8)
    expect(toNumber(LOOK.shadow)).toBe(0x3a2a1c)
  })

  it('lets what is behind show through', () => {
    expect(rgba('#b8933f', 0.55)).toBe('rgba(184,147,63,0.55)')
  })

  it('mixes two colours by the part asked, and no further than either', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff')
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mix('#000000', '#ffffff', 7)).toBe('#ffffff')
    expect(mix('#000000', '#ffffff', -7)).toBe('#000000')
  })

  it('deepens toward the shadow and softens toward the plate, never to black or white', () => {
    expect(deepen(LOOK.plate, 1)).toBe(LOOK.shadow)
    expect(soften(LOOK.inkLoud, 1)).toBe(LOOK.plate)
    expect(luminance(deepen(FLAVOUR_HUE.spice, 0.4))).toBeLessThan(luminance(FLAVOUR_HUE.spice))
    expect(luminance(soften(FLAVOUR_HUE.spice, 0.4))).toBeGreaterThan(luminance(FLAVOUR_HUE.spice))
  })

  it('names a custom property for every role, and sets them all', () => {
    expect(lookVar('inkLoud')).toBe('var(--journal-ink-loud)')
    expect(lookVar('ground')).toBe('var(--journal-ground)')
    const set = lookVars()
    for (const token of Object.keys(LOOK) as LookToken[]) {
      expect(set).toContain(`${lookVar(token).slice(4, -1)}:${LOOK[token]}`)
    }
    expect(lookVars(lookWith(EVENING_LOOK))).toContain('--journal-ground:#120b07')
  })
})

describe('a setting\'s overrides', () => {
  it('change the roles they name and leave the rest', () => {
    const look = lookWith({ ground: '#101010' })
    expect(look.ground).toBe('#101010')
    expect(look.plate).toBe(LOOK.plate)
    expect(LOOK.ground).toBe('#f8f3e8')
  })

  it('are dropped when the name is not a role or the value is not a colour', () => {
    const look = lookWith({ background: '#101010', plate: 'red', sunk: '#fff', inkLoud: 0x101010, gilt: 'url(x)', toString: '#101010' })
    expect(look).toEqual(LOOK)
  })

  it('change nothing when there are none', () => {
    expect(lookWith(undefined)).toEqual(LOOK)
    expect(lookWith({})).toEqual(LOOK)
  })

  it('lay the evening over the daylight, keeping the one lamp the evening does not have', () => {
    const evening = lookWith(EVENING_LOOK)
    expect(evening.ground).toBe('#120b07')
    expect(evening.lightKey).toBe('#fff0dc')
    expect(evening.lightFill).toBe(LOOK.lightFill)
    expect(Object.isFrozen(evening)).toBe(true)
  })
})

// ── the ten flavour families ──────────────────────────────────────────

describe('the flavour hues', () => {
  const families = Object.keys(FLAVOUR_HUE) as FlavourFamily[]
  const pairs = families.flatMap((a, i) => families.slice(i + 1).map(b => [a, b] as const))
  const neighbours = families.map((family, i) => [family, families[(i + 1) % families.length]] as const)

  it('are ten, one for each family of the wheel, in the wheel\'s order', () => {
    expect(families).toEqual([
      'earth', 'wood', 'spice', 'sweet', 'coffee-chocolate', 'cream-bread', 'nut', 'fruit', 'herbal-floral', 'smoke-char',
    ])
    expect(new Set(Object.values(FLAVOUR_HUE)).size).toBe(10)
    expect(pairs).toHaveLength(45)
  })

  it.each(families)('%s holds 3 to 1 against the ground, a plate and a well', family => {
    expect(contrast(FLAVOUR_HUE[family], LOOK.ground)).toBeGreaterThanOrEqual(LARGE)
    for (const surface of DAYLIGHT_SURFACES) expect(contrast(FLAVOUR_HUE[family], surface)).toBeGreaterThanOrEqual(LARGE)
  })

  it.each(['protan', 'deutan', 'tritan'] as const)('are all told apart without the %s cone', sight => {
    const close = pairs.filter(([a, b]) => apart(FLAVOUR_HUE[a], FLAVOUR_HUE[b], sight) < APART_WITHOUT_A_CONE)
    expect(close).toEqual([])
  })

  it('are all told apart in full colour', () => {
    const close = pairs.filter(([a, b]) => apart(FLAVOUR_HUE[a], FLAVOUR_HUE[b]) < APART_IN_FULL)
    expect(close).toEqual([])
  })

  it('are easy to tell apart where two touch on the wheel', () => {
    const close = neighbours.filter(([a, b]) => apart(FLAVOUR_HUE[a], FLAVOUR_HUE[b]) < APART_AS_NEIGHBOURS)
    expect(close).toEqual([])
  })

  it('are not told apart by a measure that would pass anything', () => {
    // The same measure fails pairs that are known to fall together.
    expect(apart('#c0392b', '#6b5a1c', 'protan')).toBeLessThan(APART_WITHOUT_A_CONE)
    expect(apart('#d03030', '#30a030', 'deutan')).toBeLessThan(APART_WITHOUT_A_CONE)
    expect(apart('#e8c840', '#f0b0c0', 'tritan')).toBeLessThan(APART_WITHOUT_A_CONE)
  })

  it('have an ink each that is body text on every daylight surface, and on the sheet down to its fibre', () => {
    for (const family of families) {
      for (const surface of DAYLIGHT_SURFACES) expect(contrast(FLAVOUR_INK[family], surface)).toBeGreaterThanOrEqual(BODY)
      expect(contrast(FLAVOUR_INK[family], SHEET_FLOOR)).toBeGreaterThanOrEqual(BODY)
    }
  })

  it('keep the hue as the ink wherever the hue already reads as text there, and deepen it only where it does not', () => {
    const deeper = families.filter(family => FLAVOUR_INK[family] !== FLAVOUR_HUE[family])
    expect(deeper).toEqual(['spice', 'sweet', 'cream-bread', 'herbal-floral'])
    for (const family of families) {
      const hueReads = contrast(FLAVOUR_HUE[family], SHEET_FLOOR) >= BODY
      expect(hueReads).toBe(!deeper.includes(family))
    }
    for (const family of deeper) expect(luminance(FLAVOUR_INK[family])).toBeLessThan(luminance(FLAVOUR_HUE[family]))
  })

  it('answer for a shipped family however it is typed', () => {
    for (const family of families) {
      expect(flavourHue(family)).toBe(FLAVOUR_HUE[family])
      expect(flavourHue(` ${family.toUpperCase()} `)).toBe(FLAVOUR_HUE[family])
      expect(flavourHue(family[0].toUpperCase() + family.slice(1))).toBe(FLAVOUR_HUE[family])
      expect(flavourInk(family)).toBe(FLAVOUR_INK[family])
      expect(flavourInk(` ${family.toUpperCase()} `)).toBe(FLAVOUR_INK[family])
    }
  })

  it('answer for a family the wheel was not shipped with, the same every time, hue and ink of one family', () => {
    const added = flavourHue('Mineral & Salt')
    expect(Object.values(FLAVOUR_HUE)).toContain(added)
    expect(flavourHue('  mineral & salt ')).toBe(added)
    const borrowed = families.find(family => FLAVOUR_HUE[family] === added)!
    expect(flavourInk('MINERAL & SALT')).toBe(FLAVOUR_INK[borrowed])
    for (const odd of ['toString', '__proto__', 'constructor', '']) {
      expect(Object.values(FLAVOUR_HUE)).toContain(flavourHue(odd))
      expect(Object.values(FLAVOUR_INK)).toContain(flavourInk(odd))
    }
  })

  // ── printed colours: the paper they sit on ──────────────────────────

  it('are printed on the hue paper, where every hue is a mark and every ink is body text', () => {
    expect(HUE_PAPER).toBe('#fffdf7')
    expect(HUE_PAPER).toBe(LOOK.plate)
    for (const family of families) {
      expect(contrast(FLAVOUR_HUE[family], HUE_PAPER)).toBeGreaterThanOrEqual(LARGE)
      expect(contrast(FLAVOUR_INK[family], HUE_PAPER)).toBeGreaterThanOrEqual(BODY)
    }
    for (const ink of WORD_INKS) expect(contrast(ink, HUE_PAPER)).toBeGreaterThanOrEqual(BODY)
  })

  it('can be carried by every daylight surface, and by neither the evening plate nor the evening well', () => {
    const evening = lookWith(EVENING_LOOK)
    for (const surface of DAYLIGHT_SURFACES) expect(carriesHues(surface)).toBe(true)
    expect(carriesHues(evening.plate)).toBe(false)
    expect(carriesHues(evening.sunk)).toBe(false)
    expect(carriesHues(evening.ground)).toBe(false)
  })

  it('go on the look\'s own plate in daylight and on the hue paper in the evening', () => {
    expect(huePaper()).toBe(LOOK.plate)
    expect(huePaper(LOOK)).toBe(LOOK.plate)
    expect(huePaper(lookWith(EVENING_LOOK))).toBe(HUE_PAPER)
    expect(huePaper(lookWith({ plate: '#fbf6ea' }))).toBe('#fbf6ea')
    for (const [, look] of LOOKS) expect(carriesHues(huePaper(look))).toBe(true)
  })

  // The rule above is not caution. On the evening look's own plate most of
  // the wheel cannot be seen at all. If this ever stops failing, the evening
  // look has changed and the rule may be looked at again; until then a
  // picker drawn on `look.plate` in the evening shows dark marks on the dark.
  it('cannot be seen on the evening look\'s own plate: espresso, peat and chestnut least of all', () => {
    const evening = lookWith(EVENING_LOOK)
    for (const family of ['coffee-chocolate', 'earth', 'nut'] as const) {
      expect(contrast(FLAVOUR_HUE[family], evening.plate)).toBeLessThan(1.7)
      expect(contrast(FLAVOUR_HUE[family], evening.sunk)).toBeLessThan(1.71)
    }
    const lost = families.filter(family => contrast(FLAVOUR_HUE[family], evening.plate) < LARGE)
    expect(lost).toEqual(['earth', 'wood', 'coffee-chocolate', 'nut', 'fruit', 'smoke-char'])
    expect(families.filter(family => contrast(FLAVOUR_INK[family], evening.plate) >= BODY)).toEqual([])
    expect(WORD_INKS.filter(ink => contrast(ink, evening.plate) >= BODY)).toEqual([])
  })

  it('are written beside in the daylight inks, because the setting\'s own pale inks do not read on paper', () => {
    const evening = lookWith(EVENING_LOOK)
    for (const ink of INKS) expect(contrast(LOOK[ink], HUE_PAPER)).toBeGreaterThanOrEqual(BODY)
    for (const ink of ['inkLoud', 'inkPlain', 'inkQuiet'] as const) expect(contrast(evening[ink], HUE_PAPER)).toBeLessThan(LARGE)
  })
})

describe('the word inks', () => {
  /** What a colour already means here, when it is an ink or an edge. */
  const TAKEN = ['inkLoud', 'inkPlain', 'inkQuiet', 'nameRed', 'alert', 'gilt', 'accentInk'] as const satisfies readonly LookToken[]
  const nearest = (ink: Hex, others: readonly Hex[], sights: readonly (typeof SIGHTS)[number][]): number =>
    Math.min(...others.flatMap(other => sights.map(sight => apart(ink, other, sight))))

  it('are three of the wheel\'s own inks: slate, herb and plum', () => {
    expect(WORD_INKS).toEqual([FLAVOUR_INK['smoke-char'], FLAVOUR_INK['herbal-floral'], FLAVOUR_INK['fruit']])
    expect(new Set(WORD_INKS).size).toBe(WORD_INKS.length)
    expect(Object.isFrozen(WORD_INKS)).toBe(true)
  })

  it('are each body text on every daylight surface, and on the sheet down to its fibre', () => {
    for (const ink of WORD_INKS) {
      for (const surface of DAYLIGHT_SURFACES) expect(contrast(ink, surface)).toBeGreaterThanOrEqual(BODY)
      expect(contrast(ink, SHEET_FLOOR)).toBeGreaterThanOrEqual(BODY)
    }
  })

  it.each(SIGHTS)('are not taken for the name red, the alert or the gilt (%s sight)', sight => {
    for (const ink of WORD_INKS) {
      for (const role of ['nameRed', 'alert', 'gilt'] as const) expect(apart(ink, LOOK[role], sight)).toBeGreaterThanOrEqual(APART_AS_MARKS)
    }
  })

  it.each(SIGHTS)('show against the hand\'s own ink, so a word that wears one wears a colour (%s sight)', sight => {
    for (const ink of WORD_INKS) expect(apart(ink, LOOK.inkLoud, sight)).toBeGreaterThanOrEqual(APART_AS_MARKS)
    expect(MATERIAL_TINT.ink.sepia).toBe(LOOK.inkLoud)
  })

  it.each(SIGHTS)('are told apart from each other (%s sight)', sight => {
    for (const ink of WORD_INKS) {
      for (const other of WORD_INKS) if (other !== ink) expect(apart(ink, other, sight)).toBeGreaterThanOrEqual(APART_AS_MARKS)
    }
  })

  it('stay clear, in full colour, of every role that is an ink or an edge', () => {
    for (const ink of WORD_INKS) expect(nearest(ink, TAKEN.map(role => LOOK[role]), ['full'])).toBeGreaterThanOrEqual(APART_AS_MARKS)
  })

  it('still show, in full colour, whichever ink the pen holds', () => {
    for (const ink of WORD_INKS) expect(nearest(ink, Object.values(MATERIAL_TINT.ink), ['full'])).toBeGreaterThanOrEqual(APART_AS_MARKS)
  })

  // What is NOT promised, so the document can say so and nobody leans on it:
  // without the blue cone plum falls toward plain and quiet ink, and slate
  // toward the forest pen ink; without the red cone herb falls toward quiet
  // ink. There the word itself carries the line, as it always does.
  it('do not promise as much against plain ink, quiet ink or a forest pen for someone missing a cone', () => {
    const [slate, herb, plum] = WORD_INKS
    expect(apart(plum, LOOK.inkPlain, 'tritan')).toBeLessThan(APART_AS_MARKS)
    expect(apart(plum, LOOK.inkQuiet, 'tritan')).toBeLessThan(APART_AS_MARKS)
    expect(apart(herb, LOOK.inkQuiet, 'protan')).toBeLessThan(APART_AS_MARKS)
    expect(apart(slate, MATERIAL_TINT.ink.forest, 'tritan')).toBeLessThan(APART_AS_MARKS)
  })

  it('are the only wheel inks that could be: each of the other seven would be taken for a role', () => {
    // The role an ink sits nearest, when that is nearer than two marks should be.
    const takenFor = (ink: Hex): string | undefined => {
      const [role] = [...TAKEN].sort((a, b) => apart(ink, LOOK[a]) - apart(ink, LOOK[b]))
      return apart(ink, LOOK[role]) < APART_AS_MARKS ? role : undefined
    }
    const leftOut = (Object.keys(FLAVOUR_INK) as FlavourFamily[]).filter(family => !WORD_INKS.includes(FLAVOUR_INK[family]))
    expect(Object.fromEntries(leftOut.map(family => [family, takenFor(FLAVOUR_INK[family])]))).toEqual({
      'earth': 'inkLoud',
      'wood': 'inkPlain',
      'spice': 'alert',
      'sweet': 'gilt',
      'coffee-chocolate': 'accentInk',
      'cream-bread': 'inkQuiet',
      'nut': 'nameRed',
    })
    for (const ink of WORD_INKS) expect(takenFor(ink)).toBeUndefined()
  })

  it('give the same word the same ink, however it is typed', () => {
    expect(wordInk('Burn')).toBe(wordInk('  burn '))
    expect(wordInk('BURN')).toBe(wordInk('burn'))
    expect(WORD_INKS).toContain(wordInk('burn'))
    expect(WORD_INKS).toContain(wordInk(''))
  })

  // There are thirteen aspect words and three inks, so words share an ink.
  // This is the assignment the swatch sheet shows and a still is read against.
  it('share the three inks among the aspect words, every ink in use', () => {
    const [slate, herb, plum] = WORD_INKS
    const words = ['cigar', 'scroll', 'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing', 'cut', 'light', 'moment']
    expect(Object.fromEntries(words.map(word => [word, wordInk(word)]))).toEqual({
      humidor: slate, wrapper: slate, pairing: slate,
      scroll: herb, strength: herb, vitola: herb, burn: herb, draw: herb,
      cigar: plum, flavour: plum, cut: plum, light: plum, moment: plum,
    })
    expect(new Set(words.map(wordInk)).size).toBe(WORD_INKS.length)
  })
})

// ── materials and tiers ───────────────────────────────────────────────

describe('materials and tiers', () => {
  it('names the eight presets and the three tiers the contracts pin', () => {
    expect(MATERIALS).toEqual(['leaf', 'paper', 'wood', 'brass', 'glass', 'ceramic', 'ink', 'leather'])
    expect(TIERS).toEqual(['low', 'mid', 'high'])
  })

  it('gives every preset the colours it is painted from', () => {
    expect(Object.keys(MATERIAL_TINT)).toEqual([...MATERIALS])
    for (const tints of [...Object.values(MATERIAL_TINT), ...Object.values(BURN_TINT)]) {
      expect(Object.keys(tints).length).toBeGreaterThan(1)
      for (const value of Object.values(tints)) expect(isHex(value)).toBe(true)
    }
  })

  it('runs the nine wrapper shades from the lightest leaf to the darkest', () => {
    const shades = Object.values(MATERIAL_TINT.leaf)
    expect(Object.keys(MATERIAL_TINT.leaf)).toEqual([
      'claro', 'connecticut', 'natural', 'sumatra', 'habano', 'colorado', 'colorado-maduro', 'maduro', 'oscuro',
    ])
    for (let i = 1; i < shades.length; i++) expect(luminance(shades[i])).toBeLessThan(luminance(shades[i - 1]))
  })

  it('makes the sheet a plate, the brass the gilt family, and the first two inks the look\'s own', () => {
    expect(MATERIAL_TINT.paper.sheet).toBe(LOOK.plate)
    expect(MATERIAL_TINT.brass.base).toBe(LOOK.hairline)
    expect(MATERIAL_TINT.brass.shade).toBe(LOOK.gilt)
    expect(MATERIAL_TINT.ink.sepia).toBe(LOOK.inkLoud)
    expect(MATERIAL_TINT.ink.oxblood).toBe(LOOK.nameRed)
  })

  it('fills a pen only with ink that reads on the sheet, and on its fibre and its edge', () => {
    for (const ink of Object.values(MATERIAL_TINT.ink)) {
      for (const paper of Object.values(MATERIAL_TINT.paper)) expect(contrast(ink, paper)).toBeGreaterThanOrEqual(BODY)
      expect(contrast(ink, MATERIAL_TINT.paper.sheet)).toBeGreaterThanOrEqual(7)
    }
  })

  it('keeps the ash a warm grey', () => {
    for (const ash of Object.values(BURN_TINT.ash)) {
      const n = toNumber(ash)
      expect(n >> 16).toBeGreaterThan(n & 255)
    }
  })
})

// ── the sheet: what is written on it, and how dark it may get ─────────

describe('the sheet', () => {
  it('has a floor: its fibre tint, darker than any daylight surface', () => {
    expect(SHEET_FLOOR).toBe(MATERIAL_TINT.paper.fibre)
    for (const surface of DAYLIGHT_SURFACES) expect(luminance(SHEET_FLOOR)).toBeLessThan(luminance(surface))
    expect(luminance(SHEET_FLOOR)).toBeGreaterThan(0.74)
  })

  // The hand is 1.375rem: not large text. Everything written on the sheet
  // needs 4.5:1 on the darkest the sheet gets under words, not on its flat
  // tint alone.
  it('holds everything that is written on it at 4.5 to 1 down to that floor', () => {
    expect(isLargeText('hand')).toBe(false)
    const written: Record<string, Hex> = {
      ...Object.fromEntries(INKS.map(ink => [ink, LOOK[ink]])),
      ...Object.fromEntries(Object.entries(FLAVOUR_INK).map(([family, ink]) => [`flavour ink ${family}`, ink])),
      ...Object.fromEntries(WORD_INKS.map(ink => [`word ink ${ink}`, ink])),
      ...Object.fromEntries(Object.entries(MATERIAL_TINT.ink).map(([name, ink]) => [`pen ink ${name}`, ink])),
    }
    const tooFaint = Object.entries(written).filter(([, ink]) => contrast(ink, SHEET_FLOOR) < BODY).map(([name]) => name)
    expect(tooFaint).toEqual([])
  })

  it('takes no words on its worn edge, where the quiet ink and the lighter flavour inks stop reading', () => {
    expect(luminance(MATERIAL_TINT.paper.edge)).toBeLessThan(luminance(SHEET_FLOOR))
    expect(contrast(LOOK.inkQuiet, MATERIAL_TINT.paper.edge)).toBeLessThan(BODY)
    expect(contrast(FLAVOUR_INK['herbal-floral'], MATERIAL_TINT.paper.edge)).toBeLessThan(BODY)
  })
})

// ── the bands, and maps that hold data ────────────────────────────────

describe('the bands and the data maps', () => {
  it('keeps the two bands\' artwork colours as they are painted today (owner decision D-7)', () => {
    expect(BAND_TINT).toEqual({
      hive: { paper: '#07070a', goldPale: '#ffe08a', gold: '#f8b73a', goldDeep: '#d9860b' },
      house: { black: '#000000', white: '#ffffff', yellow: '#f4ac03' },
    })
    expect(BAND_TINT.house.yellow).toBe(LOOK.accentFill)
    for (const band of Object.values(BAND_TINT)) for (const value of Object.values(band)) expect(isHex(value)).toBe(true)
    const gold = [BAND_TINT.hive.goldPale, BAND_TINT.hive.gold, BAND_TINT.hive.goldDeep].map(luminance)
    expect(gold[0]).toBeGreaterThan(gold[1])
    expect(gold[1]).toBeGreaterThan(gold[2])
  })

  it('names the three values a data map is written from: nothing, flat, everything', () => {
    expect(MAP_DATA).toEqual({ none: '#000000', mid: '#808080', full: '#ffffff' })
    for (const value of Object.values(MAP_DATA)) expect(isHex(value)).toBe(true)
    expect(rgba(MAP_DATA.none, 0.4)).toBe('rgba(0,0,0,0.4)')
    expect(rgba(MAP_DATA.full, 0.3)).toBe('rgba(255,255,255,0.3)')
    expect(toNumber(MAP_DATA.full)).toBe(0xffffff)
    expect(toNumber(MAP_DATA.none)).toBe(0)
  })

  it('packs a measure into each channel of a map, from 0 to 1, and no further', () => {
    expect(mapData(0, 150 / 255, 0)).toBe('#009600')
    expect(mapData(0, 70 / 255, 1)).toBe('#0046ff')
    expect(mapData(0, 96 / 255, 200 / 255)).toBe('#0060c8')
    expect(mapData(0.5, 0.5, 0.5)).toBe(MAP_DATA.mid)
    expect(mapData(0, 0, 0)).toBe(MAP_DATA.none)
    expect(mapData(1, 1, 1)).toBe(MAP_DATA.full)
    expect(mapData(-1, 2, 0)).toBe('#00ff00')
  })

  // Pure black and pure white are a label's print and a map's numbers. No
  // surface, ink, edge, shadow, hue or material tint is either, in any look.
  it('names pure black and pure white nowhere else', () => {
    const everywhereElse: string[] = [
      ...Object.values(LOOK), ...Object.values(EVENING_LOOK), ...Object.values(FLAVOUR_HUE), ...Object.values(FLAVOUR_INK),
      ...MADE_OF.map(([, hex]) => hex), ...WORD_INKS, HUE_PAPER, SHEET_FLOOR,
    ]
    expect(everywhereElse).not.toContain('#000000')
    expect(everywhereElse).not.toContain('#ffffff')
    expect(everywhereElse).not.toContain(MAP_DATA.mid)
  })
})

// ── type ──────────────────────────────────────────────────────────────

describe('type', () => {
  const styles = Object.entries(TYPE) as [string, TypeStyle][]

  it('reads in Source Serif 4 and controls in Inter', () => {
    expect(TYPE_FAMILY.serif.startsWith('"Source Serif 4"')).toBe(true)
    expect(TYPE_FAMILY.sans.startsWith('Inter')).toBe(true)
    expect(TYPE.body.family).toBe('serif')
    expect(TYPE.header.family).toBe('serif')
    expect(TYPE.control.family).toBe('sans')
    expect(TYPE.number.family).toBe('sans')
    expect(TYPE.number.tabular).toBe(true)
  })

  it('keeps the hand\'s faces and falls back to Source Serif 4 italic, never to the system\'s cursive', () => {
    const faces = TYPE_FAMILY.hand.split(',')
    expect(faces.slice(0, 5)).toEqual(['"Segoe Script"', '"Bradley Hand"', '"Snell Roundhand"', '"Apple Chancery"', '"Brush Script MT"'])
    expect(faces[5]).toBe('"Source Serif 4"')
    expect(faces.at(-1)).toBe('serif')
    expect(faces).not.toContain('cursive')
    expect(TYPE.hand.italic).toBe(true)
  })

  it('sizes everything in rem, never smaller than the smallest, in a weight that is hosted', () => {
    for (const [, style] of styles) {
      expect(style.size).toBeGreaterThanOrEqual(SMALLEST_TEXT_REM)
      expect([400, 500, 600]).toContain(style.weight)
      expect(style.line).toBeGreaterThanOrEqual(1.15)
      expect(fontOf(style)).toContain(`${style.size}rem/`)
      expect(fontOf(style)).not.toMatch(/\dpx|\dem\b/)
    }
    expect(SMALLEST_TEXT_REM).toBe(0.8125)
  })

  it('writes a style as a font, and in pixels for a canvas', () => {
    expect(fontOf('body')).toBe('400 1rem/1.55 "Source Serif 4","Iowan Old Style",Georgia,serif')
    expect(fontOf('caption')).toBe('italic 400 0.875rem/1.4 "Source Serif 4","Iowan Old Style",Georgia,serif')
    expect(fontOf('title', 16)).toBe('600 24px/1.2 "Source Serif 4","Iowan Old Style",Georgia,serif')
    expect(fontOf({ family: 'sans', size: 1, weight: 500, line: 1.2 }, 17.3)).toContain('500 17.3px/1.2 Inter,')
  })

  it('counts as large text only what is 1.5rem and up: the header and a title', () => {
    expect(LARGE_TEXT_REM).toBe(1.5)
    expect(styles.filter(([, style]) => isLargeText(style)).map(([name]) => name)).toEqual(['header', 'title'])
    expect(isLargeText('header')).toBe(true)
    expect(isLargeText('body')).toBe(false)
  })
})

// ── space, touch, focus ───────────────────────────────────────────────

describe('space', () => {
  it('steps up in rem', () => {
    const steps = Object.values(SPACE)
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1])
    expect(steps[0]).toBeGreaterThan(0)
    expect(rem(SPACE.lg)).toBe('1rem')
    expect(rem(SPACE.hair)).toBe('0.0625rem')
  })

  it('makes nothing that is pressed smaller than 2.75rem', () => {
    expect(TOUCH_MIN_REM).toBe(2.75)
  })

  it('rounds corners as the shell does where there is one, and in rem where there is not', () => {
    for (const [name, value] of Object.entries(RADIUS)) {
      if (name === 'round') expect(value).toBe('50%')
      else expect(value).toMatch(new RegExp(`^var\\(--hc-radius-${name},[0-9.]+rem\\)$`))
    }
  })

  it('rings focus in gilt, in rem, in either look', () => {
    expect(focusRing()).toBe('outline:0.125rem solid #8b651b;outline-offset:0.1875rem')
    expect(focusRing(lookWith(EVENING_LOOK))).toContain('#d4af37')
    expect(FOCUS.width).toBeGreaterThanOrEqual(0.125)
  })
})

// ── focus: where bare gilt is enough, and where the ring is cased ─────

describe('the focus ring', () => {
  const evening = lookWith(EVENING_LOOK)

  // Why there is a casing at all. Bare gilt is a fine ring on a surface and
  // no ring on most of what the scene is made of: it IS the brass's shade.
  it('is lost, bare, on most of what things are made of', () => {
    const holds = MADE_OF.filter(([, hex]) => contrast(LOOK.gilt, hex) >= LARGE).map(([name]) => name)
    expect(holds).toEqual([
      'leaf.oscuro', 'paper.sheet', 'paper.fibre', 'paper.edge', 'wood.pale', 'glass.tint', 'ceramic.glaze',
      'ceramic.shade', 'ash.pale', 'ember.hot',
    ])
    expect(MADE_OF.length - holds.length).toBe(25)
    expect(contrast(LOOK.gilt, MATERIAL_TINT.brass.shade)).toBe(1)
    expect(contrast(LOOK.gilt, MATERIAL_TINT.leaf.habano)).toBeLessThan(1.1)
    expect(contrast(LOOK.gilt, MATERIAL_TINT.leather.tan)).toBeLessThan(1.3)
  })

  it('is lost, bare, on the smoke, the wax, the accent fill, an alert and a chosen answer', () => {
    for (const role of ['smoke', 'hairline', 'nameRed', 'accentFill', 'alert', 'inkLoud'] as const) {
      expect(contrast(LOOK.gilt, LOOK[role])).toBeLessThan(LARGE)
    }
  })

  it('is lost, bare, on the sheet in the evening, where the gilt is pale and so is the paper', () => {
    expect(contrast(evening.gilt, MATERIAL_TINT.paper.sheet)).toBeLessThan(LARGE)
    expect(MADE_OF.filter(([, hex]) => contrast(evening.gilt, hex) < LARGE).length).toBeGreaterThan(20)
  })

  // The casing is the ring's own guarantee: gilt against the plate it is
  // cased in, whatever is behind the two of them.
  it.each(LOOKS)('holds 3 to 1 against its own plate casing in the %s look', (_name, look) => {
    expect(contrast(look.gilt, look.plate)).toBeGreaterThanOrEqual(LARGE)
  })

  it('is cased on the page by a plate shadow that reaches past the ring, under the gilt outline', () => {
    expect(FOCUS.casing).toBeGreaterThanOrEqual(0.0625)
    expect(focusCasing()).toBe('0 0 0 0.4375rem #fffdf7')
    expect(focusCasing()).toBe(`0 0 0 ${rem(FOCUS.offset + FOCUS.width + FOCUS.casing)} ${LOOK.plate}`)
    expect(focusCasing(evening)).toBe('0 0 0 0.4375rem #180f09')
    expect(focusRingCased()).toBe('outline:0.125rem solid #8b651b;outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem #fffdf7')
    expect(focusRingCased(evening)).toBe('outline:0.125rem solid #d4af37;outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem #180f09')
    expect(focusRingCased()).not.toMatch(/px|\dem\b/)
  })

  it('keeps a thing\'s own shadow under the casing', () => {
    expect(focusRingCased(LOOK, elevation('rest'))).toBe(`${focusRing()};box-shadow:${focusCasing()},${elevation('rest')}`)
  })

  it('is cased in the scene by a plate line with the gilt line down its middle', () => {
    expect(focusLines()).toEqual([{ color: LOOK.plate, width: 0.375 }, { color: LOOK.gilt, width: 0.125 }])
    expect(focusLines(evening)).toEqual([{ color: evening.plate, width: 0.375 }, { color: evening.gilt, width: 0.125 }])
    const [casing, ring] = focusLines()
    expect((casing.width - ring.width) / 2).toBe(FOCUS.casing)
  })
})

// ── a place something can be dropped ──────────────────────────────────

describe('a drop target', () => {
  it('is shown by a dashed gilt edge drawn just inside it, in rem, in either look', () => {
    expect(dropEdge()).toBe('outline:0.125rem dashed #8b651b;outline-offset:-0.125rem')
    expect(dropEdge(lookWith(EVENING_LOOK))).toContain('dashed #d4af37')
    expect(dropEdge()).toContain(rem(DROP.width))
    expect(dropEdge()).not.toMatch(/px|\dem\b/)
  })

  it('is not mistaken for the focus ring: dashed and inside, where focus is solid and set off', () => {
    expect(focusRing()).toContain('solid')
    expect(focusRing()).toContain(`outline-offset:${rem(FOCUS.offset)}`)
    expect(dropEdge()).toContain(`outline-offset:${rem(-DROP.width)}`)
  })

  // Why the edge is the whole signal. A plate has no lighter fill to go to,
  // and the ground moves too little to be one.
  it('cannot light by its fill: a plate is already the lightest surface, and the ground barely moves', () => {
    expect(LOOK.groundLit).toBe(LOOK.plate)
    for (const surface of SURFACES) expect(luminance(LOOK[surface])).toBeLessThanOrEqual(luminance(LOOK.plate))
    expect(contrast(LOOK.groundLit, LOOK.ground)).toBeLessThan(1.1)
  })

  it('has an edge that holds 3 to 1 on every surface and on the sheet down to its floor', () => {
    for (const surface of DAYLIGHT_SURFACES) expect(contrast(LOOK.gilt, surface)).toBeGreaterThanOrEqual(LARGE)
    expect(contrast(LOOK.gilt, SHEET_FLOOR)).toBeGreaterThanOrEqual(LARGE)
    expect(contrast(LOOK.gilt, MATERIAL_TINT.paper.edge)).toBeGreaterThanOrEqual(LARGE)
  })
})

// ── motion ────────────────────────────────────────────────────────────

describe('motion', () => {
  it('takes 130 ms for a state change, 220 to settle, 360 to step into depth', () => {
    expect(MOTION.state).toBe(130)
    expect(MOTION.settle).toBe(220)
    expect(MOTION.depth).toBe(360)
  })

  it('keeps the smoke slow: a wisp outlives a step into depth many times over', () => {
    expect(MOTION.smokeLife).toBeGreaterThanOrEqual(MOTION.depth * 10)
  })

  it('starts and ends every ease where it should, and never runs backwards', () => {
    for (const ease of Object.values(EASE)) {
      expect(easeAt(ease, 0)).toBe(0)
      expect(easeAt(ease, 1)).toBe(1)
      expect(easeAt(ease, -3)).toBe(0)
      expect(easeAt(ease, 3)).toBe(1)
      let last = 0
      for (let t = 0.05; t < 1; t += 0.05) {
        const at = easeAt(ease, t)
        expect(at).toBeGreaterThanOrEqual(last)
        expect(at).toBeLessThanOrEqual(1)
        last = at
      }
    }
  })

  it('eases arrivals out and the camera in and out', () => {
    expect(easeAt(EASE.arrive, 0.25)).toBeGreaterThan(0.5)
    expect(easeAt(EASE.camera, 0.5)).toBeCloseTo(0.5, 5)
    expect(easeAt(EASE.camera, 0.2)).toBeLessThan(0.2)
    expect(easeAt(EASE.camera, 0.8)).toBeGreaterThan(0.8)
    expect(easeCss(EASE.arrive)).toBe('cubic-bezier(0.2,0.7,0.2,1)')
  })

  it('follows a straight line when the ease is one', () => {
    for (const t of [0.1, 0.37, 0.5, 0.9]) expect(easeAt([0.25, 0.25, 0.75, 0.75], t)).toBeCloseTo(t, 5)
  })

  it('moves nothing for someone who asked for less motion: every change is a cross-fade', () => {
    expect(motionFor(true)).toEqual({ state: 130, settle: 130, depth: 130, moves: false })
    expect(motionFor(false)).toEqual({ state: 130, settle: 220, depth: 360, moves: true })
  })
})

// ── no colour anywhere else in the look's own folder ──────────────────

describe('the look folder', () => {
  // What counts as a colour literal: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`,
  // `0xRRGGBB`, and the colour functions. A private field whose name happens
  // to be hex letters (`this.#fade`, `#fade = 0`) is not one. A spec may hold
  // colours to measure with, so specs are not read.
  const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
  const here = dirname(fileURLToPath(import.meta.url))

  const sources = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) return sources(path)
      return /\.ts$/.test(entry.name) && !/\.spec\.ts$/.test(entry.name) ? [path] : []
    })

  it('finds a colour where there is one, and none in a signature or a number', () => {
    for (const yes of ['#fff', '\'#f8f3e8\'', 'color:#f8f3e880;', '0xf8f3e8', 'rgba(58,42,28,.3)', 'hsl(30 20% 20%)', 'solid #fade;']) {
      expect(LITERAL.test(yes)).toBe(true)
    }
    for (const no of [
      '0x811c9dc5', '#', 'a #1 choice', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'ergba(',
      'this.#fade', '#fade = 0', '#face: number', '#add(one)', '#cache', '#hc-journal-scene-host',
    ]) {
      expect(LITERAL.test(no)).toBe(false)
    }
  })

  it('holds colours in journal-look.ts and in no other file', () => {
    const holders = sources(here)
      .filter(path => path !== join(here, 'journal-look.ts'))
      .filter(path => LITERAL.test(readFileSync(path, 'utf8')))
      .map(path => path.slice(here.length + 1).replace(/\\/g, '/'))
    expect(holders).toEqual([])
  })

  it('does hold them in journal-look.ts, so the test above is looking', () => {
    expect(LITERAL.test(readFileSync(join(here, 'journal-look.ts'), 'utf8'))).toBe(true)
  })
})
