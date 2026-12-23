// revolucionstyle.com/decor/look/surfaces.spec.ts
//
// The page recipes: that each is the recipe it was cut from, and that none
// of them is a colour of its own.
//
// Every recipe here was written more than once before it was named
// (documentation/journal-traits-and-units.md, 2.5, 2.8 and 2.12). Each test
// below writes out one of those copies as its file held it at commit
// ef701554f, from that file's own helpers, and holds the named recipe to it.
// The copies are deleted by the units that own their files; what they looked
// like stays pinned here. The same recipes are compared as pixels, in a real
// browser, on the sheet under .tmp/W3-R02/.
//
// Two things differ on purpose. A copy that read a role bare
// (`var(--journal-plate)`) now reads it with the daylight value behind it
// (`var(--journal-plate,#fffdf7)`); where the scene has set its variables,
// and the wall, the door and the flat sheet all set them, the two are one
// value. And wax is lit toward the key light where both copies lit it toward
// the plate, which in the evening is dark and put a bruise where the
// highlight belongs; in daylight that moves the crown by at most 4 in 255.
//
// The look folder holds colour in journal-look.ts and in no other file
// (journal-look.spec.ts, "the look folder"), and this spec holds surfaces.ts
// to the same pattern. The two ways a recipe mixes the colours it is given
// (`veil`, `blend`) are the kit's, in kit/parts/colour-mix.ts: they hold no
// colour, and that file is held to exactly its two lines below.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { blend, veil } from '../kit/parts/colour-mix.js'
import {
  ELEVATION, EVENING_LOOK, FOCUS, LOOK, MATERIAL_TINT, SHEET_FLOOR, SPACE, TYPE, contrast, isHex, lookVar, lookVars, lookWith,
  luminance, mix, rem, rgba,
  type Hex, type Look, type LookToken,
} from './journal-look.js'
import {
  BRASS_BAR, BRASS_HEAD, BRASS_FOIL, CLOTH, FIBRE, LATTICE, PAPER_EDGE, PAPER_STOCK, PAPER_WELL, RULE_INK, SHEET_FIBRE, WAX_DROP,
  WAX_OUTLINE, WOOD_CUT, len, lift, paper, printed, role, rulePitch, ruled, shade, waxDrop, woodGrain,
} from './surfaces.js'

// ── the helpers the copies were written with ──────────────────────────

/** A role as the drawer and the offer tag read it (picker-panel.ts 833,
 *  offer-tag.ts 361). The wall, the door and the flat sheet read it bare. */
const v = (token: LookToken): string => lookVar(token).replace(/\)$/, `,${LOOK[token]})`)
/** The drawer's length (picker-panel.ts 836). */
const r = (amount: number): string => rem(Math.round(amount * 10000) / 10000)
/** The drawer's and the wall's (picker-panel.ts 839-842, wall-view.ts 168-170). */
const veilOf = (colour: string, percent: number): string => `color-mix(in srgb,${colour} ${Math.round(percent)}%,transparent)`
const blendOf = (one: string, other: string, percent: number): string => `color-mix(in srgb,${one} ${Math.round(percent)}%,${other})`
const WOOD = MATERIAL_TINT.wood
const BRASS = MATERIAL_TINT.brass
const PAPER = MATERIAL_TINT.paper
const EVENING = lookWith(EVENING_LOOK as Record<string, unknown>)
/** What a body word must hold against what it is written on (WCAG 2, AA). */
const BODY = 4.5
/** The three channels of a colour, 0 to 255. */
const channels = (hex: string): number[] => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))

/** A copy that wrote a see-through tint as `rgba(...)`, written as the
 *  recipes write it: the same colour at the same strength. */
const asVeil = (css: string): string =>
  css.replace(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/g, (_, red, green, blue, alpha) =>
    veilOf(`#${[red, green, blue].map(c => Number(c).toString(16).padStart(2, '0')).join('')}`, Number(alpha) * 100))

// ── the words a recipe is written in ──────────────────────────────────

describe('the words a recipe is written in', () => {
  it('a role is the scene\'s variable with the daylight value behind it', () => {
    expect(role('plate')).toBe(`var(--journal-plate,${LOOK.plate})`)
    expect(role('inkLoud')).toBe(`var(--journal-ink-loud,${LOOK.inkLoud})`)
    for (const token of Object.keys(LOOK) as LookToken[]) {
      expect(role(token).startsWith(lookVar(token).slice(0, -1))).toBe(true)
      expect(lookVars()).toContain(`${lookVar(token).slice(4, -1)}:${LOOK[token]}`)
    }
  })

  it('a length is rem, kept to four places', () => {
    expect(len(0.5)).toBe('0.5rem')
    expect(len(SPACE.md + 0.875)).toBe('1.625rem')
    expect(len(0.1 + 0.2)).toBe('0.3rem')
    expect(len(0.9375 * 0.03)).toBe('0.0281rem')
  })

  it('a veil lets what is behind show; a blend mixes two colours (the kit\'s one pair, as the copies wrote them)', () => {
    expect(veil(v('sunk'), 40)).toBe(veilOf(v('sunk'), 40))
    expect(blend(v('plate'), v('sunk'), 45)).toBe(blendOf(v('plate'), v('sunk'), 45))
    expect(veil(role('sunk'), 40)).toBe(`color-mix(in srgb,var(--journal-sunk,${LOOK.sunk}) 40%,transparent)`)
    expect(veil(WOOD.pale, 37.6)).toBe(`color-mix(in srgb,${WOOD.pale} 38%,transparent)`)
    expect(blend(role('plate'), role('sunk'), 45)).toBe(`color-mix(in srgb,var(--journal-plate,${LOOK.plate}) 45%,var(--journal-sunk,${LOOK.sunk}))`)
  })

  it('a shade is the look\'s shadow through the scene\'s variable, never black', () => {
    expect(shade(0.18)).toBe(`color-mix(in srgb,var(--journal-shadow,${LOOK.shadow}) 18%,transparent)`)
    expect(shade(0.18)).toBe(veilOf(v('shadow'), 18))
  })

  it('a lift is the look\'s elevation, layer for layer, thrown in the setting\'s shadow', () => {
    for (const level of ['contact', 'rest', 'lifted'] as const) {
      // The drawer's (picker-panel.ts 848-849).
      const drawer = ELEVATION[level].map(layer => `${r(layer.x)} ${r(layer.y)} ${r(layer.blur)} ${r(layer.spread)} ${veilOf(v('shadow'), layer.alpha * 100)}`).join(',')
      expect(lift(level)).toBe(drawer)
      // One shadow for each of the look's layers, at that layer's strength.
      const thrown = lift(level).split(/(?<=transparent\)),/)
      expect(thrown.length).toBe(ELEVATION[level].length)
      ELEVATION[level].forEach((layer, at) => expect(thrown[at]).toContain(` ${Math.round(layer.alpha * 100)}%,transparent)`))
    }
  })
})

// ── each recipe is the copy it was cut from ───────────────────────────

describe('paper', () => {
  it('the card is the drawer\'s paper (picker-panel.ts 887)', () => {
    const copy = `linear-gradient(160deg,${v('plate')} 0%,${v('plate')} 48%,${blendOf(v('plate'), v('sunk'), 45)} 100%)`
    expect(paper('card')).toBe(copy)
    expect(paper()).toBe(copy)
  })

  it('the sheet is the wall\'s and the door\'s paper (wall-view.ts 177, door-face-view.ts 160)', () => {
    expect(paper('sheet')).toBe(`linear-gradient(160deg,${v('plate')} 0%,${v('plate')} 46%,${blendOf(v('plate'), v('sunk'), 55)} 100%)`)
  })

  it('manila is the offer tag\'s (offer-tag.ts 382)', () => {
    expect(paper('manila')).toBe(`linear-gradient(160deg,${v('plate')} 0%,${v('plate')} 40%,${blendOf(v('plate'), v('sunk'), 55)} 100%)`)
  })

  it('every stock is the plate where the light is and never past the well', () => {
    for (const stock of Object.values(PAPER_STOCK)) {
      expect(stock.lit).toBeGreaterThan(0)
      expect(stock.lit).toBeLessThan(100)
      expect(stock.deep).toBeGreaterThan(0)
      expect(stock.deep).toBeLessThanOrEqual(100)
    }
  })

  it('the well is the door\'s deeper paper (door-face-view.ts 162)', () => {
    expect(PAPER_WELL).toBe(`linear-gradient(170deg,${blendOf(v('plate'), v('sunk'), 35)} 0%,${v('sunk')} 70%)`)
  })

  it('the edge is the drawer card\'s and the offer tag\'s own edge (picker-panel.ts 896, offer-tag.ts 384)', () => {
    const shadeOf = (alpha: number): string => veilOf(v('shadow'), alpha * 100)
    expect(PAPER_EDGE).toBe(`inset ${r(SPACE.hair)} ${r(SPACE.hair)} 0 ${v('plate')},inset -${r(SPACE.hair)} -${r(SPACE.hair)} 0 ${shadeOf(0.18)}`)
  })

  it('a printed frame is the wall\'s frame, its pressed tab, and the drawer\'s chosen card', () => {
    // wall-view.ts 181, door-face-view.ts 166.
    expect(printed(0.3125)).toBe(`inset 0 0 0 ${rem(0.3125)} ${v('plate')},inset 0 0 0 ${rem(0.375)} ${v('hairline')}`)
    // wall-view.ts 183, door-face-view.ts 168.
    expect(printed(0.1875, 'gilt')).toBe(`inset 0 0 0 ${rem(0.1875)} ${v('plate')},inset 0 0 0 ${rem(0.25)} ${v('gilt')}`)
    // picker-panel.ts 899.
    expect(printed(SPACE.xs, 'gilt', FOCUS.width)).toBe(`inset 0 0 0 ${r(SPACE.xs)} ${v('plate')},inset 0 0 0 ${r(SPACE.xs + FOCUS.width)} ${v('gilt')}`)
  })

  it('a card\'s fibre is the wall\'s and the door\'s (wall-view.ts 179, door-face-view.ts 164)', () => {
    expect(FIBRE).toBe(`repeating-linear-gradient(112deg,transparent 0 ${rem(0.4375)},${veilOf(v('sunk'), 40)} ${rem(0.4375)} ${rem(0.5)})`)
  })

  it('the sheet\'s fibre is the flat sheet\'s (flat-journal-style.ts 59-65), the daylight stock in every look', () => {
    const copy = [
      `radial-gradient(130% 100% at 10% 0%,${rgba(LOOK.lightKey, 0.7)} 0%,transparent 55%)`,
      `radial-gradient(120% 120% at 100% 100%,${rgba(PAPER.fibre, 0.5)} 0%,transparent 62%)`,
      `repeating-linear-gradient(87deg,transparent 0 0.42rem,${rgba(PAPER.fibre, 0.2)} 0.42rem 0.47rem,transparent 0.47rem 1.13rem)`,
      `repeating-linear-gradient(-3deg,transparent 0 0.9rem,${rgba(PAPER.fibre, 0.16)} 0.9rem 0.96rem)`,
      `repeating-linear-gradient(176deg,transparent 0 1.7rem,${rgba(PAPER.edge, 0.09)} 1.7rem 1.77rem)`,
    ].join(',')
    expect(SHEET_FIBRE).toBe(asVeil(copy))
    // Nothing in it reads the scene: paper is the daylight stock whatever the setting.
    expect(SHEET_FIBRE).not.toContain('var(')
  })

  describe('the sheet\'s fibre and the hand written over it', () => {
    // Each layer's strongest stop, top layer first, read out of the recipe itself.
    const lays = [...SHEET_FIBRE.matchAll(/color-mix\(in srgb,(#[0-9a-f]{6}) (\d+)%,transparent\)/g)].map(found => ({ tint: found[1] as Hex, share: Number(found[2]) / 100 }))
    // Every colour the sheet can be at a point is between having and not
    // having each layer there, so the darkest and the lightest it gets are
    // among the thirty-two ways of having each layer at full strength or not
    // at all. Laid as CSS lays them: the last layer first, the first on top.
    const over = (plate: Hex): Hex[] => Array.from({ length: 1 << lays.length }, (_, which) =>
      lays.reduceRight<Hex>((under, lay, at) => (which & (1 << at) ? mix(under, lay.tint, lay.share) : under), plate))

    it('is five layers, each one of the look\'s daylight values', () => {
      expect(lays.map(lay => lay.tint)).toEqual([LOOK.lightKey, PAPER.fibre, PAPER.fibre, PAPER.fibre, PAPER.edge])
      expect(lays.map(lay => lay.share)).toEqual([0.7, 0.5, 0.2, 0.16, 0.09])
    })

    it('over the daylight plate nothing falls below the sheet\'s floor, and every daylight ink holds', () => {
      expect(PAPER.sheet).toBe(LOOK.plate)
      const sheet = over(PAPER.sheet)
      expect(sheet.length).toBe(32)
      const darkest = sheet.reduce((a, b) => (luminance(a) <= luminance(b) ? a : b))
      expect(luminance(darkest)).toBeGreaterThanOrEqual(luminance(SHEET_FLOOR))
      for (const colour of sheet) {
        channels(colour).forEach((channel, at) => expect(channel).toBeGreaterThanOrEqual(channels(SHEET_FLOOR)[at]!))
        for (const ink of [LOOK.inkLoud, LOOK.inkPlain, LOOK.inkQuiet]) expect(contrast(ink, colour)).toBeGreaterThanOrEqual(BODY)
      }
    })

    it('over an evening plate it is not paper and the evening inks do not hold: the limit, written down', () => {
      // No surface lays it so (the flat page keeps its daylight variables,
      // flat-journal-style.ts 89). This is why none may, until the look
      // carries evening paper tints.
      const fog = over(EVENING.plate)
      const lightest = fog.reduce((a, b) => (luminance(a) >= luminance(b) ? a : b))
      expect(luminance(lightest)).toBeLessThan(luminance(SHEET_FLOOR))
      for (const ink of [EVENING.inkLoud, EVENING.inkPlain, EVENING.inkQuiet]) {
        expect(Math.min(...fog.map(colour => contrast(ink, colour)))).toBeLessThan(BODY)
      }
      // Where the key lies on it, the loudest evening ink is under 2:1.
      expect(contrast(EVENING.inkLoud, lightest)).toBeLessThan(2)
      // The evening inks do hold on the evening plate itself: it is the fibre laid there that breaks them.
      for (const ink of [EVENING.inkLoud, EVENING.inkPlain, EVENING.inkQuiet]) expect(contrast(ink, EVENING.plate)).toBeGreaterThanOrEqual(BODY)
    })
  })

  it('the lattice is the back of a wall card (wall-view.ts 185-188, door-face-view.ts 170-173)', () => {
    expect(LATTICE).toBe([
      `repeating-linear-gradient(45deg,${veilOf(v('gilt'), 18)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.625)})`,
      `repeating-linear-gradient(-45deg,${veilOf(v('gilt'), 18)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.625)})`,
    ].join(','))
  })
})

describe('cloth', () => {
  it('is the wall\'s and the door\'s table (wall-view.ts 190-195, door-face-view.ts 175-180)', () => {
    expect(CLOTH).toBe([
      `radial-gradient(120% 90% at 8% 0%,${veilOf(v('groundLit'), 92)} 0%,transparent 58%)`,
      `radial-gradient(130% 110% at 100% 100%,${veilOf(v('groundFar'), 95)} 0%,transparent 60%)`,
      `repeating-linear-gradient(0deg,${veilOf(v('groundFar'), 45)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.1875)})`,
      `repeating-linear-gradient(90deg,${veilOf(v('groundFar'), 38)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.25)})`,
    ].join(','))
  })
})

describe('wood', () => {
  it('the drawer\'s cut is the drawer\'s grain (picker-panel.ts 908-912)', () => {
    const copy = [
      `linear-gradient(180deg,${veilOf(WOOD.pale, 38)} 0%,transparent 35%,transparent 70%,${veilOf(WOOD.walnut, 22)} 100%)`,
      `repeating-linear-gradient(1.5deg,transparent 0 ${r(0.85)},${veilOf(WOOD.walnut, 16)} ${r(0.85)} ${r(0.95)},transparent ${r(0.95)} ${r(2.2)},${veilOf(WOOD.pale, 34)} ${r(2.2)} ${r(2.32)})`,
      `repeating-linear-gradient(-0.8deg,transparent 0 ${r(3.1)},${veilOf(WOOD.walnut, 10)} ${r(3.1)} ${r(3.55)})`,
    ].join(',')
    expect(woodGrain('drawer')).toBe(copy)
    expect(woodGrain()).toBe(copy)
  })

  it('the shelf\'s cut is the flat sheet\'s ledge (flat-journal-style.ts 69-74)', () => {
    const copy = [
      `linear-gradient(180deg,${rgba(WOOD.pale, 0.38)} 0%,transparent 35%,transparent 70%,${rgba(WOOD.walnut, 0.22)} 100%)`,
      `repeating-linear-gradient(1.5deg,transparent 0 0.85rem,${rgba(WOOD.walnut, 0.12)} 0.85rem 0.95rem,transparent 0.95rem 2.2rem,${rgba(WOOD.pale, 0.34)} 2.2rem 2.32rem)`,
      `repeating-linear-gradient(-0.8deg,transparent 0 3.1rem,${rgba(WOOD.walnut, 0.08)} 3.1rem 3.55rem)`,
      `repeating-linear-gradient(0.4deg,transparent 0 0.31rem,${rgba(WOOD.honey, 0.1)} 0.31rem 0.36rem,transparent 0.36rem 0.73rem)`,
    ].join(',')
    expect(woodGrain('shelf')).toBe(asVeil(copy))
  })

  it('the two cuts are one board: the same light, the same runs, only their strength apart', () => {
    const drawer = woodGrain('drawer').split('),repeating').length
    const shelf = woodGrain('shelf').split('),repeating').length
    expect(shelf).toBe(drawer + 1)
    expect(woodGrain('shelf').startsWith(woodGrain('drawer').split(',repeating')[0]!)).toBe(true)
    for (const cut of Object.values(WOOD_CUT)) {
      expect(cut.vein).toBeGreaterThan(cut.band)
      expect(cut.vein).toBeLessThanOrEqual(22)
    }
  })
})

describe('brass', () => {
  it('a head is the pin, the eyelet and the drawer title\'s tacks: one gradient, four places', () => {
    // picker-panel.ts 904, wall-view.ts 203, door-face-view.ts 188, offer-tag.ts 385.
    expect(BRASS_HEAD).toBe(`radial-gradient(circle at 35% 30%,${BRASS.bright} 0%,${BRASS.base} 55%,${BRASS.shade} 100%)`)
  })

  it('a bar is the drawer\'s pull and the flat sheet\'s brass (picker-panel.ts 905, flat-journal-style.ts 77)', () => {
    expect(BRASS_BAR).toBe(`linear-gradient(180deg,${BRASS.bright} 0%,${BRASS.base} 55%,${BRASS.shade} 100%)`)
  })

  it('foil is a pile\'s band on the wall and on the door (wall-view.ts 197-201, door-face-view.ts 182-186)', () => {
    expect(BRASS_FOIL).toBe([
      `linear-gradient(180deg,${veilOf(BRASS.bright, 90)} 0%,transparent 40%,transparent 62%,${veilOf(BRASS.shade, 75)} 100%)`,
      `repeating-linear-gradient(90deg,transparent 0 ${rem(0.3125)},${veilOf(BRASS.shade, 26)} ${rem(0.3125)} ${rem(0.375)})`,
      `linear-gradient(180deg,${BRASS.shade} 0 ${rem(0.1875)},transparent ${rem(0.1875)} calc(100% - ${rem(0.1875)}),${BRASS.shade} calc(100% - ${rem(0.1875)}))`,
    ].join(','))
  })
})

describe('ruled paper', () => {
  it('the drawer\'s ruled card (picker-panel.ts 890)', () => {
    expect(ruled(1.375)).toBe(`repeating-linear-gradient(180deg,transparent 0 ${r(1.3125)},${veilOf(v('hairline'), 50)} ${r(1.3125)} ${r(1.375)})`)
    expect(ruled(1.375, 'pencil')).toBe(ruled(1.375))
  })

  it('the wall\'s note (wall-view.ts 334)', () => {
    expect(ruled(1.75, 'faint')).toBe(`repeating-linear-gradient(180deg,transparent 0 ${rem(1.6875)},${veilOf(v('hairline'), 45)} ${rem(1.6875)} ${rem(1.75)})`)
  })

  it('the door\'s note, pitched to the lead it is written in (door-face-view.ts 207, 370)', () => {
    const LEAD_LINE = TYPE.lead.size * TYPE.lead.line
    expect(rulePitch('lead')).toBe(LEAD_LINE)
    // The copy: transparent 0 calc(LEAD - hair), ink calc(LEAD - hair) LEAD. The same two lengths, worked out.
    expect(ruled(rulePitch('lead'), 'firm')).toBe(`repeating-linear-gradient(180deg,transparent 0 ${rem(LEAD_LINE - SPACE.hair)},${veilOf(v('hairline'), 55)} ${rem(LEAD_LINE - SPACE.hair)} ${rem(LEAD_LINE)})`)
  })

  it('the sheet the hand writes on, pitched to the hand (flat-journal-style.ts 50, 181, 302)', () => {
    // The copy typed the pitch as a bare number; it is the hand's size times its leading.
    expect(Math.round(rulePitch('hand') * 100000) / 100000).toBe(2.68125)
    expect(rulePitch({ ...TYPE.hand, size: 2, line: 1.5 })).toBe(3)
    expect(ruled(rulePitch('hand'), 'sheet')).toBe(`repeating-linear-gradient(180deg,transparent 0 2.61875rem,${asVeil(rgba(PAPER.edge, 0.7))} 2.61875rem 2.68125rem)`)
  })

  it('a rule is a hair at the foot of its pitch, whatever the pitch', () => {
    for (const pitch of [1, 1.375, 1.6875, 2.68125, 3.3]) {
      const [, at, end] = /transparent 0 ([\d.]+)rem,.* \1rem ([\d.]+)rem\)$/.exec(ruled(pitch)) ?? []
      expect(Number(end)).toBeCloseTo(pitch, 5)
      expect(Number(end) - Number(at)).toBeCloseTo(SPACE.hair, 5)
    }
    expect(Object.keys(RULE_INK)).toEqual(['pencil', 'faint', 'firm', 'sheet'])
  })
})

describe('wax', () => {
  // The two copies, as their files hold them: both lit toward the plate.
  const COPY = {
    // door-face-view.ts 190.
    drop: `radial-gradient(circle at 34% 30%,${blendOf(v('nameRed'), v('plate'), 72)} 0%,${v('nameRed')} 48%,${blendOf(v('nameRed'), v('shadow'), 70)} 100%)`,
    // picker-panel.ts 954.
    seal: `radial-gradient(circle at 35% 30%,${blendOf(v('nameRed'), v('plate'), 80)} 0%,${v('nameRed')} 55%,${blendOf(v('nameRed'), v('shadow'), 72)} 100%)`,
  } as const
  const KINDS = Object.keys(WAX_DROP) as (keyof typeof WAX_DROP)[]
  /** The crown, the body and the rim of a drop in a look, as the browser mixes them. */
  const drop = (kind: keyof typeof WAX_DROP, look: Look, toward: Hex = look.lightKey): { crown: Hex; body: Hex; rim: Hex } => ({
    crown: mix(toward, look.nameRed, WAX_DROP[kind].lit / 100),
    body: look.nameRed,
    rim: mix(look.shadow, look.nameRed, WAX_DROP[kind].deep / 100),
  })

  it('a drop is the door\'s (door-face-view.ts 190), lit toward the key where the copy lit it toward the plate', () => {
    expect(waxDrop('drop')).toBe(`radial-gradient(circle at 34% 30%,${blendOf(v('nameRed'), v('lightKey'), 72)} 0%,${v('nameRed')} 48%,${blendOf(v('nameRed'), v('shadow'), 70)} 100%)`)
    expect(waxDrop()).toBe(waxDrop('drop'))
    // Nothing else of the copy moved.
    expect(waxDrop('drop').replace(v('lightKey'), v('plate'))).toBe(COPY.drop)
  })

  it('a seal is the drawer\'s chosen tick, lit the same way, and its outline (picker-panel.ts 954)', () => {
    expect(waxDrop('seal')).toBe(`radial-gradient(circle at 35% 30%,${blendOf(v('nameRed'), v('lightKey'), 80)} 0%,${v('nameRed')} 55%,${blendOf(v('nameRed'), v('shadow'), 72)} 100%)`)
    expect(waxDrop('seal').replace(v('lightKey'), v('plate'))).toBe(COPY.seal)
    expect(WAX_OUTLINE).toBe('47% 53% 50% 48% / 52% 46% 54% 48%')
  })

  it('wax is the name\'s red, lit toward the key and falling toward the shadow', () => {
    for (const kind of KINDS) {
      const css = waxDrop(kind)
      expect(css).toContain(role('nameRed'))
      expect(css).toContain(role('lightKey'))
      expect(css).toContain(role('shadow'))
      expect(css).not.toContain(role('plate'))
      expect(WAX_DROP[kind].lit).toBeGreaterThan(50)
      expect(WAX_DROP[kind].deep).toBeGreaterThan(50)
    }
  })

  it('the crown is the brightest of the drop and the rim the deepest, in daylight and in the evening', () => {
    for (const look of [LOOK, EVENING]) {
      for (const kind of KINDS) {
        const { crown, body, rim } = drop(kind, look)
        expect(luminance(crown)).toBeGreaterThan(luminance(body))
        expect(luminance(body)).toBeGreaterThan(luminance(rim))
      }
    }
  })

  it('in daylight the crown moves from the copy\'s by no more than 4 in 255', () => {
    for (const kind of KINDS) {
      const now = channels(drop(kind, LOOK).crown), was = channels(drop(kind, LOOK, LOOK.plate).crown)
      const moved = Math.max(...now.map((channel, at) => Math.abs(channel - was[at]!)))
      expect(moved).toBeGreaterThan(0)
      expect(moved).toBeLessThanOrEqual(4)
    }
  })

  it('what was wrong with the copies: lit toward the plate, the evening crown was darker than the body', () => {
    for (const kind of KINDS) {
      const { crown, body } = drop(kind, EVENING, EVENING.plate)
      expect(luminance(crown)).toBeLessThan(luminance(body))
    }
  })
})

// ── none of them is a colour of its own ───────────────────────────────

describe('no recipe is a colour of its own', () => {
  const hexes = (value: unknown): string[] =>
    typeof value === 'string' ? (isHex(value) ? [value.toLowerCase()] : []) : value && typeof value === 'object' ? Object.values(value).flatMap(hexes) : []
  const known = new Set([...hexes(LOOK), ...hexes(MATERIAL_TINT)])
  const all: Readonly<Record<string, string>> = {
    'paper card': paper('card'), 'paper sheet': paper('sheet'), 'paper manila': paper('manila'), 'paper well': PAPER_WELL,
    'paper edge': PAPER_EDGE, 'printed': printed(0.3125), 'fibre': FIBRE, 'sheet fibre': SHEET_FIBRE, 'lattice': LATTICE, 'cloth': CLOTH,
    'grain drawer': woodGrain('drawer'), 'grain shelf': woodGrain('shelf'), 'brass head': BRASS_HEAD, 'brass bar': BRASS_BAR, 'foil': BRASS_FOIL,
    'ruled pencil': ruled(1.375, 'pencil'), 'ruled faint': ruled(1.375, 'faint'), 'ruled firm': ruled(1.375, 'firm'),
    'ruled sheet': ruled(1.375, 'sheet'), 'wax drop': waxDrop('drop'), 'wax seal': waxDrop('seal'), 'lift': lift('lifted'),
  }

  it.each(Object.entries(all))('%s is laid only in the look\'s colours', (_name, css) => {
    const found = css.match(/#[0-9a-f]{3,8}\b/gi) ?? []
    expect(found.length).toBeGreaterThan(0)
    for (const colour of found) expect(known.has(colour.toLowerCase())).toBe(true)
    expect(css).not.toMatch(/\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/i)
    expect(css).not.toMatch(/\b(?:black|white|gr[ae]y)\b/i)
  })

  it.each(Object.entries(all))('%s reads every role with the daylight value behind it', (_name, css) => {
    for (const read of css.match(/var\(--journal-[a-z-]+[^)]*\)/g) ?? []) {
      const match = /^var\(--journal-([a-z-]+),(#[0-9a-f]{6})\)$/.exec(read)
      expect(match, read).not.toBeNull()
      const token = match![1]!.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
      expect(token in LOOK, read).toBe(true)
      expect(match![2], read).toBe(LOOK[token as LookToken])
    }
  })

  it('that test is looking: a bare read, an unknown role and a wrong value behind a role each fail its pattern or its table', () => {
    const shape = /^var\(--journal-([a-z-]+),(#[0-9a-f]{6})\)$/
    expect(shape.exec(lookVar('plate'))).toBeNull()
    expect(shape.exec(role('plate'))?.[2]).toBe(LOOK.plate)
    expect('notARole' in LOOK).toBe(false)
    // Every recipe that reads the scene is in the table above; the sheet's fibre and the brass read none.
    const reading = Object.entries(all).filter(([, css]) => css.includes('var(')).map(([name]) => name)
    expect(reading.length).toBeGreaterThanOrEqual(15)
    expect(reading).not.toContain('sheet fibre')
  })

  // What counts as a colour literal, exactly as the look folder's own guard
  // has it (journal-look.spec.ts, "the look folder"): a hex colour, a
  // 0xRRGGBB number, and the colour functions, color-mix among them.
  const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
  const found = (code: string): string[] => code.match(new RegExp(LITERAL.source, 'gi')) ?? []
  const here = dirname(fileURLToPath(import.meta.url))

  it('the guard is the look folder\'s own pattern, and it is looking', () => {
    const theirs = readFileSync(join(here, 'journal-look.spec.ts'), 'utf8')
    expect(theirs).toContain(`const LITERAL = ${String(LITERAL)}`)
    for (const yes of ['#fff', '\'#f8f3e8\'', '0xf8f3e8', 'rgba(58,42,28,.3)', 'hsl(30 20% 20%)', 'color-mix(in srgb,']) expect(found(yes).length).toBe(1)
    for (const no of ['this.#fade', 'veil(role(\'sunk\'), 40)', 'blend(one, other, 45)']) expect(found(no)).toEqual([])
  })

  it('no colour is written in surfaces.ts: not a hex, not a colour function, not a mix', () => {
    expect(found(readFileSync(join(here, 'surfaces.ts'), 'utf8'))).toEqual([])
  })

  it('no colour is written in the kit\'s parts', () => {
    const parts = join(here, '..', 'kit', 'parts')
    const sources = readdirSync(parts).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts')).map(name => join(parts, name))
    expect(sources.length).toBeGreaterThanOrEqual(6)
    // Outside the look folder a canvas is given the look's colour through
    // the look's own `rgba(tint, strength)`. That call, handed a name, is
    // not a colour written here; handed a number it would be, and is found.
    const named = (code: string): string => code.replace(/\brgba\((?=\s*[A-Za-z_$])/g, 'look-rgba:')
    // A page mixes two of the look's colours in the browser, and the kit
    // writes that mix in one file. Handed the colours it mixes
    // (`color-mix(in srgb,${`), it is not a colour written here; handed a
    // colour of its own it would be, and is found. Only colour-mix.ts may
    // write it, and only its two lines do.
    const MIXER = 'colour-mix.ts'
    const handed = (code: string): string => code.replace(/\bcolor-mix\(in srgb,(?=\$\{)/g, 'kit-mix:')
    for (const file of sources) {
      const code = readFileSync(file, 'utf8')
      const mixer = file.endsWith(MIXER)
      expect(found(named(mixer ? handed(code) : code)), file).toEqual([])
      expect(code.match(/color-mix\(/g)?.length ?? 0, file).toBe(mixer ? 2 : 0)
    }
    expect(sources.filter(file => file.endsWith(MIXER)).length).toBe(1)
    expect(found(named('rgba(58,42,28,.3)')).length).toBe(1)
    expect(found(handed('color-mix(in srgb,#f8f3e8 40%,transparent)')).length).toBe(2)
    expect(found(handed('color-mix(in oklch,${one} 40%,transparent)')).length).toBe(1)
    expect(found(handed('color-mix(in srgb,${one} 40%,transparent)'))).toEqual([])
  })

  it('the look folder writes no mix of its own: surfaces.ts takes the kit\'s pair and journal-look.ts holds none', () => {
    const surfaces = readFileSync(join(here, 'surfaces.ts'), 'utf8')
    expect(surfaces).toContain('import { blend, veil } from \'../kit/parts/colour-mix.js\'')
    expect(surfaces).not.toMatch(/\b(?:const|function) (?:veil|blend)\b/)
    // One home: if the look ever grows its own veil or blend, this goes red
    // so the two are made one (and colour-mix.ts goes, or the look's go).
    expect(readFileSync(join(here, 'journal-look.ts'), 'utf8')).not.toMatch(/^export (?:const|function) (?:veil|blend)\b/m)
  })

  it('the tables are closed: a stock, a cut, an ink and a drop are read by name', () => {
    for (const table of [PAPER_STOCK, WOOD_CUT, RULE_INK, WAX_DROP]) {
      expect(Object.isFrozen(table)).toBe(true)
      for (const entry of Object.values(table)) expect(typeof entry === 'string' || Object.isFrozen(entry)).toBe(true)
    }
  })
})
