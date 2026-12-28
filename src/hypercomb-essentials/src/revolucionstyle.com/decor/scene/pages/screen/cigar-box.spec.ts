// THE VIEWPORT AND THE CIGAR'S BOX IN IT (journal-screen.md points 2, 3, 4,
// 38 and 44): for all twelve vitolas, at every size the rulings name, the
// cigar keeps its true proportions, is never cut, and never stands beside the
// text where there is one column.
import { describe, expect, it } from 'vitest'
import { CIGAR_VITOLAS, CIGAR_VITOLA_SIZES } from '../../../../cigar/cigar-form.js'
import {
  boxesMeet, cigarOf, cigarRatio, fitCigar, headPlace, keyBox, keyTick, keyUnder, openedLeast, openedPlace, restThick, shareOf, tickHangs, topViewport, topViewportHeight, viewportOf, wholeIn,
  type CigarPlace, type CigarShape, type ScreenBox,
} from './cigar-box.js'
import { screenLayout, type ScreenSurface } from './screen-columns.js'
import RULES from './screen-rules.json'

const at = (width: number, height: number, text = 100): ScreenSurface => ({ width, height, rem: (16 * text) / 100 })

/** Every size points 34 and 38 name, and the two the wide target is drawn at. */
const SIZES: Readonly<Record<string, ScreenSurface>> = {
  '390x844': at(390, 844), '360x640': at(360, 640), '844x390': at(844, 390), '768x1024': at(768, 1024), '800x600': at(800, 600), '1024x768': at(1024, 768),
  '1440x900': at(1440, 900), '1440x900 at 200%': at(1440, 900, 200), '390x844 at 200%': at(390, 844, 200), '1920x1080': at(1920, 1080),
}
const ONE = Object.entries(SIZES).filter(([, surface]) => screenLayout(surface).columns === 1)
const MORE = Object.entries(SIZES).filter(([, surface]) => screenLayout(surface).columns > 1)
const GONE = [0, 0.16, 0.5]
const along = (place: CigarPlace): number => place.lies === 'up' ? place.box.height : place.box.width
const thick = (place: CigarPlace): number => place.lies === 'up' ? place.box.width : place.box.height
const robusto = cigarOf(5, 50, 0.16)
const inside = (inner: ScreenBox, outer: ScreenBox, slack = 0.01): boolean =>
  inner.x >= outer.x - slack && inner.y >= outer.y - slack && inner.x + inner.width <= outer.x + outer.width + slack && inner.y + inner.height <= outer.y + outer.height + slack

/** Its proportions, whole and as it is left, are the size table's within 1 percent. */
function truly(place: CigarPlace, cigar: CigarShape, said: string, whole = false): void {
  const ratio = cigarRatio(cigar)
  expect(Math.abs(place.long / place.across / ratio - 1), `${said}: whole`).toBeLessThan(0.01)
  expect(Math.abs(along(place) / thick(place) / (ratio * (whole ? 1 : 1 - (cigar.gone ?? 0))) - 1), `${said}: as it is left`).toBeLessThan(0.01)
  expect(thick(place), said).toBeCloseTo(place.across, 6)
}

const every = (run: (cigar: CigarShape, said: string) => void): void => {
  for (const vitola of CIGAR_VITOLAS) for (const gone of GONE) {
    const { inches, ring } = CIGAR_VITOLA_SIZES[vitola]
    run(cigarOf(inches, ring, gone), `${vitola}, ${gone} gone`)
  }
}

describe('the sizes it is proven at', () => {
  it('are twelve vitolas, at the six sizes point 34 names, 200 percent text, and the two wide ones', () => {
    expect(CIGAR_VITOLAS).toHaveLength(12)
    expect(ONE.map(([name]) => name)).toEqual(['390x844', '360x640', '844x390', '768x1024', '800x600', '1440x900 at 200%', '390x844 at 200%'])
    expect(MORE.map(([name]) => name)).toEqual(['1024x768', '1440x900', '1920x1080'])
  })
})

describe('across the top of one column (point 38)', () => {
  for (const [name, surface] of ONE) {
    const layout = screenLayout(surface)

    it(`is at most 11rem high and at most ${layout.low ? 34 : 24} percent of the height, at ${name}`, () => {
      const height = topViewportHeight(surface)
      expect(height).toBeLessThanOrEqual(11 * surface.rem + 1e-9)
      expect(height).toBeLessThanOrEqual((layout.low ? 0.34 : 0.24) * surface.height + 1e-9)
      const { view, box, strip } = topViewport(surface)
      // It lies across the top, the full width: nothing of it is beside the text.
      expect(view).toEqual({ x: 0, y: 0, width: surface.width, height })
      expect(box.height + strip.height).toBeCloseTo(height, 9)
      expect(strip.y).toBeCloseTo(box.y + box.height, 9)
      expect(strip.height).toBeGreaterThanOrEqual(RULES.viewport.key * Math.min(surface.rem, 20))
    })

    for (const rtl of [false, true]) {
      it(`holds every vitola whole, in its true proportions, foot leading${rtl ? ' from the right' : ''}, at ${name}`, () => {
        const { box } = topViewport(surface)
        every((cigar, said) => {
          const { place, beside } = wholeIn(box, cigar, { rem: surface.rem, rtl, margin: layout.margin })
          truly(place, cigar, said)
          expect(beside).toBeNull()
          expect(place.lies).toBe('across')
          expect(place.foot).toBe(rtl ? 'right' : 'left')
          // Nothing of it is cut: inside the box, inside the margins.
          expect(inside(place.box, { x: layout.margin, y: 0, width: layout.room, height: box.height }), said).toBe(true)
          // Its head stays at its margin: a shorter one leaves room at the foot, and it lies low: that air is the smoke's.
          if (rtl) expect(place.box.x, said).toBeCloseTo(layout.margin, 6)
          else expect(place.box.x + place.box.width, said).toBeCloseTo(surface.width - layout.margin, 6)
          expect(place.box.y + place.box.height, said).toBeCloseTo(box.height - RULES.viewport.air * surface.rem, 6)
          expect(place.across, said).toBeGreaterThan(0)
        })
      })
    }

    it(`lays a told thing's pictures by the whole cigar and never over it, at ${name}`, () => {
      const { box } = topViewport(surface)
      for (const rtl of [false, true]) for (const pictures of [1, 3, 6]) every((cigar, said) => {
        const rest = wholeIn(box, cigar, { rem: surface.rem, rtl, margin: layout.margin })
        const { place, beside } = wholeIn(box, cigar, { rem: surface.rem, rtl, margin: layout.margin, pictures })
        truly(place, cigar, said)
        expect(beside, said).not.toBeNull()
        expect(inside(beside!, box), said).toBe(true)
        expect(inside(place.box, box), said).toBe(true)
        expect(boxesMeet(place.box, beside!), said).toBe(false)
        const off = rtl ? beside!.x >= place.box.x + place.box.width - 1e-9 : beside!.x + beside!.width <= place.box.x + 1e-9
        if (off) {
          // Off the foot: it keeps its size and its place, and each picture has 3rem or more.
          expect(place.box, said).toEqual(rest.place.box)
          expect(beside!.width / pictures, said).toBeGreaterThanOrEqual(RULES.viewport.picturesLeast * surface.rem - 1e-9)
        } else {
          // Over it: they have the air it leaves above, and it is not made larger for it.
          expect(place.across, said).toBeLessThanOrEqual(rest.place.across + 1e-9)
          expect(beside!.y + beside!.height, said).toBeLessThanOrEqual(place.box.y + 1e-9)
          const room = box.height - 2 * RULES.viewport.air * surface.rem
          const above = room - RULES.viewport.gap * surface.rem - rest.place.across
          const low = RULES.viewport.picturesLow * surface.rem
          expect(beside!.height, said).toBeGreaterThanOrEqual(Math.min(low, room / 2) - 1e-9)
          expect(beside!.height, said).toBeLessThanOrEqual(RULES.viewport.pictures * surface.rem + 1e-9)
          // Highlighting a thing that has pictures does not make the cigar smaller where that air holds them: only where it is under 2rem (half the room at most) does the cigar give way.
          const least = Math.min(low, room / 2)
          if (above >= least - 1e-9) for (const side of ['x', 'y', 'width', 'height'] as const) expect(place.box[side], `${said}: ${side}`).toBeCloseTo(rest.place.box[side], 6)
          else expect(beside!.height, said).toBeCloseTo(least, 6)
        }
      })
    })
  }

  it('keeps a robusto its size on 390x844 when a thing with three pictures is highlighted, under a pointer and under a finger', () => {
    for (const coarse of [false, true]) {
      const surface = { ...SIZES['390x844']!, coarse }
      const { box } = topViewport(surface)
      const rest = wholeIn(box, robusto, { rem: 16, margin: 16 })
      const shown = wholeIn(box, robusto, { rem: 16, margin: 16, pictures: 3 })
      expect(shown.place.across, String(coarse)).toBeCloseTo(rest.place.across, 6)
      expect(shown.place.box.width, String(coarse)).toBeCloseTo(358, 6)
      expect(shown.beside!.height, String(coarse)).toBeGreaterThanOrEqual(2 * 16)
    }
  })

  it('has a strip a finger can press: 44 px under a finger, the key\'s 1.5rem under a pointer, and never more than a third of the viewport', () => {
    const fine = topViewport(SIZES['390x844']!), coarse = topViewport({ ...SIZES['390x844']!, coarse: true })
    expect(fine.strip.height).toBe(24)
    expect(coarse.strip.height).toBe(44)
    expect(coarse.view).toEqual(fine.view)
    expect(coarse.box.height).toBe(fine.box.height - 20)
    for (const [name, surface] of Object.entries(SIZES)) for (const text of [1, 2]) {
      const { view, strip, box } = topViewport({ ...surface, rem: surface.rem * text, coarse: true }, screenLayout({ ...surface, rem: surface.rem * text }, { columns: 1 }))
      expect(strip.height, name).toBeLessThanOrEqual(view.height * RULES.viewport.stripShare + 1e-9)
      expect(box.height, name).toBeGreaterThanOrEqual(view.height * (1 - RULES.viewport.stripShare) - 1e-9)
    }
  })

  it('gives a robusto on a phone the whole room between the margins', () => {
    const surface = SIZES['390x844']!
    const { place } = wholeIn(topViewport(surface).box, robusto, { rem: 16, margin: 16 })
    expect(place.box.x).toBeCloseTo(16, 6)
    expect(place.box.width).toBeCloseTo(358, 6)
  })
})

describe('across the head of two columns and three', () => {
  for (const [name, surface] of MORE) for (const rtl of [false, true]) {
    it(`keeps every vitola's true proportions and cuts none${rtl ? ', read from the right' : ''}, at ${name}`, () => {
      const layout = screenLayout(surface)
      every((cigar, said) => {
        for (const how of [{}, { bare: true }, { thirds: true }]) {
          const { most, least } = restThick(surface, cigar, how)
          expect(least, said).toBeLessThanOrEqual(most)
          expect(most, said).toBeLessThanOrEqual((how.bare ? 0.36 : how.thirds ? 0.24 : 0.3) * surface.height + 1e-9)
          // The row the flow keeps for it: margin to margin, anywhere from its least to its most.
          for (const height of [least, (least + most) / 2, most]) {
            const row: ScreenBox = { x: layout.margin, y: 200, width: layout.room, height }
            const place = headPlace(row, cigar, { ...how, rtl })
            truly(place, cigar, said, !!how.thirds)
            expect(inside(place.box, row), said).toBe(true)
            expect(place.foot).toBe(rtl ? 'right' : 'left')
            // Its head is at the trailing margin, and it stands on the row's foot.
            if (rtl) expect(place.box.x, said).toBeCloseTo(row.x, 6)
            else expect(place.box.x + place.box.width, said).toBeCloseTo(row.x + row.width, 6)
            expect(place.box.y + place.box.height, said).toBeCloseTo(row.y + row.height, 6)
          }
        }
      })
    })
  }

  it('covers a quarter of 1440x900 with an ordinary entry (point 2)', () => {
    const surface = SIZES['1440x900']!, layout = screenLayout(surface)
    const { most } = restThick(surface, robusto)
    const place = headPlace({ x: layout.margin, y: 260, width: layout.room, height: most }, robusto)
    expect(shareOf(place.box, surface)).toBeGreaterThanOrEqual(0.25)
    expect(place.box.width).toBeCloseTo(layout.room, 6)
  })

  it('shows all of its length where thirds lie side by side under it', () => {
    const surface = SIZES['1440x900']!, layout = screenLayout(surface)
    const { most } = restThick(surface, robusto, { thirds: true })
    const place = headPlace({ x: layout.margin, y: 260, width: layout.room, height: most }, robusto, { thirds: true })
    expect(place.box.width).toBeCloseTo(place.long, 6)
  })

  it('gives way further over thirds side by side than over the answers, before they are taken apart: 16 percent of the height at the least', () => {
    const surface = SIZES['1440x900']!
    const robusto = cigarOf(5, 50, 0.16)
    expect(RULES.wide.thirdsLeast).toBeLessThan(RULES.wide.least)
    expect(restThick(surface, robusto, { thirds: true }).least).toBeCloseTo(RULES.wide.thirdsLeast * 900, 6)
    expect(restThick(surface, robusto).least).toBeCloseTo(RULES.wide.least * 900, 6)
    // Never more than the most it may be.
    for (const vitola of CIGAR_VITOLAS) {
      const { inches, ring } = CIGAR_VITOLA_SIZES[vitola]
      const { most, least } = restThick(surface, cigarOf(inches, ring, 0), { thirds: true })
      expect(least, vitola).toBeLessThanOrEqual(most)
    }
  })
})

describe('opened to the whole surface (point 44)', () => {
  for (const [name, surface] of Object.entries(SIZES)) {
    it(`is as large as the room allows, whole and in true proportion, at ${name}`, () => {
      const layout = screenLayout(surface)
      // The room an opened viewport has at the least: what its one told thing, its key and its ways leave.
      const box: ScreenBox = { x: 0, y: 0, width: surface.width, height: surface.height * (1 - RULES.opened.one) - layout.ways - RULES.viewport.strip * surface.rem }
      for (const rtl of [false, true]) every((cigar, said) => {
        const place = openedPlace(box, cigar, { rem: surface.rem, rtl })
        truly(place, cigar, said)
        expect(inside(place.box, box), said).toBe(true)
        if (place.lies === 'across') expect(place.foot).toBe(rtl ? 'right' : 'left')
        else expect(place.foot).toBe('top')
        // No other way of lying would make it larger.
        const inner: ScreenBox = { x: 16 * (surface.rem / 16), y: surface.rem, width: box.width - 2 * surface.rem, height: box.height - 2 * surface.rem }
        const other = fitCigar(inner, cigar, place.lies === 'up' ? { lies: 'across' } : { lies: 'up', most: RULES.opened.upMost * inner.width })
        expect(place.across, said).toBeGreaterThanOrEqual(other.across - 1e-9)
        // In the middle of its room.
        expect(place.box.x + place.box.width / 2, said).toBeCloseTo(box.width / 2, 6)
      })
    })
  }

  it('stands foot up on an upright phone and lies across a wide surface', () => {
    expect(openedPlace({ x: 0, y: 0, width: 390, height: 640 }, robusto, { rem: 16 }).lies).toBe('up')
    expect(openedPlace({ x: 0, y: 0, width: 844, height: 250 }, robusto, { rem: 16 }).lies).toBe('across')
    expect(openedPlace({ x: 0, y: 0, width: 1440, height: 640 }, robusto, { rem: 16 }).lies).toBe('across')
  })

  it('knows the least room the cigar needs to cover 18 percent of a surface, so the told thing beneath can give way to it', () => {
    every((cigar, said) => {
      for (const surface of [SIZES['390x844']!, SIZES['1440x900']!, SIZES['1920x1080']!]) {
        const least = openedLeast(surface, cigar)
        if (least === null) continue
        // In a box that high it covers the share; in one a tenth lower it does not.
        const share = (height: number): number => shareOf(openedPlace({ x: 0, y: 0, width: surface.width, height }, cigar, { rem: surface.rem }).box, surface)
        expect(share(least), said).toBeGreaterThanOrEqual(RULES.opened.share - 1e-6)
        expect(share(least * 0.9), said).toBeLessThan(RULES.opened.share)
      }
    })
    // On 390x844 a robusto, smoked or not, covers it standing, and leaves the told thing more than its least under the key's strip and over the ways.
    for (const gone of GONE) {
      const least = openedLeast(SIZES['390x844']!, cigarOf(5, 50, gone))
      expect(least, String(gone)).not.toBeNull()
      expect(844 - 56 - 24 - least!, String(gone)).toBeGreaterThanOrEqual(RULES.opened.oneLeast * 16)
    }
    // A long thin one cannot, on any phone: it is as large as the told thing's least leaves it, and no rule pretends otherwise.
    expect(844 - 56 - 24 - openedLeast(SIZES['390x844']!, cigarOf(7.5, 38))!).toBeLessThan(RULES.opened.oneLeast * 16)
    expect(RULES.opened).toMatchObject({ share: 0.18, oneLeast: 6 })
  })

  it('covers at least 18 percent of 390x844, over a title and its answer', () => {
    // The ways (56), the key's strip (24), and a title with one answer beneath the cigar (120).
    const place = openedPlace({ x: 0, y: 0, width: 390, height: 844 - 56 - 24 - 120 }, robusto, { rem: 16 })
    expect(shareOf(place.box, { width: 390, height: 844 })).toBeGreaterThanOrEqual(0.18)
  })
})

describe('the key', () => {
  it('is the whole cigar in outline, in true proportion, at most 1rem high, in the middle of its strip', () => {
    for (const [name, surface] of Object.entries(SIZES)) {
      const layout = screenLayout(surface)
      const strip = layout.columns === 1 ? topViewport(surface).strip : viewportOf({ x: 0, y: 100, width: surface.width, height: 300 }, RULES.viewport.strip * surface.rem).strip
      every((cigar, said) => {
        const key = keyBox(strip, cigar, surface.rem)
        expect(key.height, `${name} ${said}`).toBeLessThanOrEqual(surface.rem + 1e-9)
        expect(key.height, `${name} ${said}`).toBeGreaterThan(0)
        expect(Math.abs(key.width / key.height / cigarRatio(cigar) - 1), `${name} ${said}`).toBeLessThan(0.01)
        expect(inside(key, strip), `${name} ${said}`).toBe(true)
        expect(key.x + key.width / 2).toBeCloseTo(strip.x + strip.width / 2, 6)
        expect(key.y + key.height / 2).toBeCloseTo(strip.y + strip.height / 2, 6)
      })
    }
  })

  it('under a line said over it, it has what that leaves of the strip: a finger\'s strip holds both, at 200% text too; a pointer\'s thin strip does not', () => {
    const cigar = cigarOf(5, 50, 0.16)
    for (const rem of [16, 32]) {
      const line = RULES.viewport.caption * rem
      // Under a finger.
      const finger = topViewport({ width: 390, height: 844, rem, coarse: true }).strip
      expect(keyUnder(finger, cigar, rem, line), `finger ${rem}`).toBe(true)
      const under = keyBox(finger, cigar, rem, line)
      expect(under.y, `finger ${rem}`).toBeGreaterThanOrEqual(finger.y + line - 1e-9)
      expect(under.y + under.height, `finger ${rem}`).toBeLessThanOrEqual(finger.y + finger.height + 1e-9)
      expect(under.height, `finger ${rem}`).toBeGreaterThanOrEqual(RULES.viewport.keyLeast * keyBox(finger, cigar, rem).height - 1e-9)
      expect(Math.abs(under.width / under.height / cigarRatio(cigar) - 1)).toBeLessThan(0.01)
      expect(under.x + under.width / 2).toBeCloseTo(finger.x + finger.width / 2, 6)
      // Its tick hangs under it where the strip has the room: at 100% it has, at 200% the tick lies on the key's own edge.
      expect(tickHangs(finger, under, rem), `finger ${rem}`).toBe(rem === 16)
      expect(tickHangs(finger, keyBox(finger, cigar, rem), rem), `finger alone ${rem}`).toBe(true)
      // Under a pointer the strip is the key's own: no line over it.
      const pointer = topViewport({ width: 390, height: 844, rem }).strip
      expect(tickHangs(pointer, keyBox(pointer, cigar, rem), rem), `pointer ${rem}`).toBe(true)
      expect(keyUnder(pointer, cigar, rem, line), `pointer ${rem}`).toBe(false)
    }
    // At 100% the key under its line is as thick as it is alone.
    const strip = topViewport({ width: 390, height: 844, rem: 16, coarse: true }).strip
    expect(keyBox(strip, cigar, 16, RULES.viewport.caption * 16).height).toBe(keyBox(strip, cigar, 16).height)
    // A strip of no height holds neither.
    expect(keyUnder({ x: 0, y: 0, width: 390, height: 0 }, cigar, 16, RULES.viewport.caption * 16)).toBe(false)
  })

  it('carries its tick where the place is, from the foot: from the left, and from the right where reading runs that way', () => {
    const key: ScreenBox = { x: 100, y: 10, width: 200, height: 16 }
    expect(keyTick(key, { from: 0.1, to: 0.2 })).toEqual({ x: 120, width: 20 })
    const mirrored = keyTick(key, { from: 0.1, to: 0.2 }, true)
    expect(mirrored.x).toBeCloseTo(260, 9)
    expect(mirrored.width).toBeCloseTo(20, 9)
    // Given backwards, or past the ends, it is still on the key.
    expect(keyTick(key, { from: 0.2, to: 0.1 })).toEqual({ x: 120, width: 20 })
    expect(keyTick(key, { from: -1, to: 2 })).toEqual({ x: 100, width: 200 })
    // A thing with no place of its own is the whole of it.
    expect(keyTick(key, null)).toEqual({ x: 100, width: 200 })
    expect(keyTick(key, null, true)).toEqual({ x: 100, width: 200 })
  })

  it('has each third be its own part of the length', () => {
    const key: ScreenBox = { x: 0, y: 0, width: 300, height: 10 }
    const thirds = [0, 1, 2].map(slot => keyTick(key, { from: slot / 3, to: (slot + 1) / 3 }))
    expect(thirds.map(one => Math.round(one.x))).toEqual([0, 100, 200])
    expect(thirds.map(one => Math.round(one.width))).toEqual([100, 100, 100])
    expect([0, 1, 2].map(slot => Math.round(keyTick(key, { from: slot / 3, to: (slot + 1) / 3 }, true).x))).toEqual([200, 100, 0])
  })
})

describe('fitting, and measuring', () => {
  it('never makes it longer than its room or thicker than it may be', () => {
    const room: ScreenBox = { x: 10, y: 20, width: 600, height: 90 }
    every((cigar, said) => {
      for (const lies of ['across', 'up'] as const) for (const most of [undefined, 40]) {
        const place = fitCigar(lies === 'up' ? { x: 10, y: 20, width: 90, height: 600 } : room, cigar, { lies, ...(most === undefined ? {} : { most }) })
        truly(place, cigar, said)
        expect(along(place), said).toBeLessThanOrEqual(600 + 1e-9)
        expect(thick(place), said).toBeLessThanOrEqual((most ?? 90) + 1e-9)
      }
    })
  })

  it('puts the head at the far end, or the foot at the near one, on either hand', () => {
    const room: ScreenBox = { x: 0, y: 0, width: 1000, height: 50 }
    const short = cigarOf(4, 64)
    expect(fitCigar(room, short, { lies: 'across' }).box.x).toBe(800)
    expect(fitCigar(room, short, { lies: 'across', rtl: true }).box.x).toBe(0)
    expect(fitCigar(room, short, { lies: 'across', lead: true }).box.x).toBe(0)
    expect(fitCigar(room, short, { lies: 'across', lead: true, rtl: true }).box.x).toBe(800)
    expect(fitCigar(room, short, { lies: 'across', middle: true }).box.x).toBe(400)
  })

  it('measures a share of the surface, and whether two boxes meet', () => {
    expect(shareOf({ x: 0, y: 0, width: 100, height: 50 }, { width: 200, height: 100 })).toBe(0.25)
    const a: ScreenBox = { x: 0, y: 0, width: 10, height: 10 }
    expect(boxesMeet(a, { x: 5, y: 5, width: 10, height: 10 })).toBe(true)
    expect(boxesMeet(a, { x: 10, y: 0, width: 10, height: 10 })).toBe(false)
    expect(boxesMeet(a, { x: 0, y: 10.2, width: 10, height: 10 })).toBe(false)
  })
})
