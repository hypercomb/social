// COLUMNS COME FROM THE ROOM (journal-screen.md, the ruling of 2026-12-24,
// points 34 to 36): how many columns the text has at every size named, at
// the thresholds themselves, and at every width from 320 to 2560.
import { describe, expect, it } from 'vitest'
import { COLUMN_ROOMS, columnLeasts, columnTracks, columnWidths, columnsFor, layoutsFor, screenLayout, stripOf, type ScreenSurface } from './screen-columns.js'
import RULES from './screen-rules.json'
import { screenCss } from './screen-sheet.js'
import { proseMeasure } from './screen-words.js'

const at = (width: number, height: number, text = 100): ScreenSurface => ({ width, height, rem: (16 * text) / 100 })

describe('the rule of the room', () => {
  it('has its numbers as data: 18rem for answers, 26rem for words, 1.5rem between', () => {
    expect(RULES.columns).toEqual({ answers: 18, words: 26, gap: 1.5, grid: 12 })
    expect(COLUMN_ROOMS).toEqual({ two: 45.5, three: 65, thirds: 57 })
  })

  it('is one column under 45.5rem of room, two from there, three only from 65rem', () => {
    expect([0, 20, 45.49].map(columnsFor)).toEqual([1, 1, 1])
    expect([45.5, 50, 64.99].map(columnsFor)).toEqual([2, 2, 2])
    expect([65, 80, 160].map(columnsFor)).toEqual([3, 3, 3])
  })

  it('reads the room the columns\' margin leaves: two from 51.5rem across, three from 71rem, whatever the height', () => {
    expect(screenLayout(at(823, 1200))).toMatchObject({ columns: 1, margin: 16 })
    expect(screenLayout(at(824, 1200))).toMatchObject({ columns: 2, margin: 48, room: 728 })
    expect(screenLayout(at(824, 4000)).columns).toBe(2)
    expect(screenLayout(at(1135, 1200)).columns).toBe(2)
    expect(screenLayout(at(1136, 1200))).toMatchObject({ columns: 3, margin: 48 })
  })

  it('has one column on any surface narrower than 51.5rem across, whatever its height (the ruling\'s own sentence)', () => {
    for (let width = 320; width < 51.5 * 16; width += 1) for (const height of [390, 600, 1100, 4000]) {
      expect(screenLayout(at(width, height)), `${width}x${height}`).toMatchObject({ columns: 1, margin: 16 })
    }
    // And never more columns than the room it is laid in holds.
    for (let width = 320; width <= 2560; width += 1) {
      const surface = at(width, 1100), layout = screenLayout(surface)
      expect(columnsFor(layout.room / surface.rem), String(width)).toBeGreaterThanOrEqual(layout.columns)
    }
  })

  it('counts in rem: larger text is a smaller room', () => {
    expect(screenLayout(at(1440, 1200)).columns).toBe(3)
    expect(screenLayout(at(1440, 1200, 150)).columns).toBe(2)
    expect(screenLayout(at(1440, 1200, 200)).columns).toBe(1)
    expect(screenLayout(at(2560, 1440, 200)).columns).toBe(3)
  })
})

describe('the sizes named (point 34)', () => {
  it('has one column on the three phone sizes, upright and on its side', () => {
    for (const [width, height] of [[390, 844], [360, 640], [844, 390]] as const) {
      expect(screenLayout(at(width, height)).columns, `${width}x${height}`).toBe(1)
      expect(screenLayout({ ...at(width, height), rtl: true }).columns, `${width}x${height} from the right`).toBe(1)
    }
  })

  it('has one column at 768x1024 and 800x600, two at 1024x768, never three, and one at 1440x900 with 200 percent text', () => {
    expect(screenLayout(at(768, 1024)).columns).toBe(1)
    expect(screenLayout(at(800, 600)).columns).toBe(1)
    expect(screenLayout(at(1024, 768)).columns).toBe(2)
    expect(screenLayout(at(1440, 900, 200)).columns).toBe(1)
  })

  it('has three at 1440x900 and 1920x1080, where each keeps its least', () => {
    expect(screenLayout(at(1440, 900)).columns).toBe(3)
    expect(screenLayout(at(1920, 1080)).columns).toBe(3)
    expect(screenLayout(at(1920, 1080)).large).toBe(true)
    expect(screenLayout(at(1440, 900)).large).toBe(false)
  })

  it('knows a phone on its side by being low and lying across: one column however wide, and never an upright one', () => {
    expect(screenLayout(at(844, 390))).toMatchObject({ low: true, columns: 1 })
    expect(screenLayout(at(1600, 500))).toMatchObject({ low: true, columns: 1 })
    // An upright phone with 200 percent text is low in rem, and still upright.
    expect(screenLayout(at(390, 844, 200))).toMatchObject({ low: false, columns: 1 })
    expect(screenLayout(at(1440, 900))).toMatchObject({ low: false })
  })
})

describe('every width from 320 to 2560 (point 35)', () => {
  it('never gives a column less than its least, at 100, 150 and 200 percent text', () => {
    for (const text of [100, 150, 200]) for (let width = 320; width <= 2560; width += 1) {
      for (const height of [600, 900, 1440]) {
        const surface = at(width, height, text)
        const layout = screenLayout(surface)
        const room = layout.room / surface.rem
        const tracks = columnTracks(layout.columns)
        if (layout.columns === 1) continue
        // The answers' part and the words' part fit the room with the gap between them.
        expect(tracks.answers + tracks.gap + tracks.words, `${width}x${height} at ${text}`).toBeLessThanOrEqual(room + 1e-9)
        expect(columnLeasts(layout, surface.rem)).toEqual({ answers: 18, words: 26 })
        if (layout.columns === 3) expect(tracks.answers).toBe(18 + 1.5 + 18)
      }
    }
  })

  it('goes three, two, one as a window narrows, and never back', () => {
    const seen: number[] = []
    for (let width = 2000; width >= 320; width -= 1) {
      const { columns } = screenLayout(at(width, 1100))
      if (seen[seen.length - 1] !== columns) seen.push(columns)
    }
    expect(seen).toEqual([3, 2, 1])
  })

  it('has one column be the whole room inside the margins: 358 px at 390 across', () => {
    const layout = screenLayout(at(390, 844))
    expect(layout.margin).toBe(16)
    expect(layout.room).toBe(358)
    expect(columnLeasts(layout, 16)).toEqual({ answers: 358 / 16, words: 358 / 16 })
  })
})

describe('thirds', () => {
  it('lie side by side only where each keeps 18rem, and are blocks one under the other everywhere else', () => {
    expect(screenLayout(at(390, 844)).thirds).toBe('stack')
    expect(screenLayout(at(844, 390)).thirds).toBe('stack')
    expect(screenLayout(at(768, 1024))).toMatchObject({ columns: 1, thirds: 'stack' })
    // Two columns of text, and not yet 57rem of room.
    expect(screenLayout(at(1000, 800))).toMatchObject({ columns: 2, thirds: 'stack' })
    expect(screenLayout(at(1024, 768))).toMatchObject({ columns: 2, thirds: 'side' })
    expect(screenLayout(at(1440, 900)).thirds).toBe('side')
  })
})

describe('what is told does not always fit the room (the layouts a surface is tried in)', () => {
  it('tries what the room allows first, then the thirds one under the other, then one column, which always holds', () => {
    expect(layoutsFor(at(1440, 900), true).map(one => [one.columns, one.thirds])).toEqual([[3, 'side'], [3, 'stack'], [1, 'stack']])
    expect(layoutsFor(at(1440, 900), false).map(one => [one.columns, one.thirds])).toEqual([[3, 'side'], [1, 'stack']])
    expect(layoutsFor(at(1000, 800), true).map(one => [one.columns, one.thirds])).toEqual([[2, 'stack'], [1, 'stack']])
    expect(layoutsFor(at(390, 844), true).map(one => one.columns)).toEqual([1])
  })

  it('lays one column where it is told to with the one-column margin, and nothing else changes', () => {
    const whole = screenLayout(at(1440, 900)), one = screenLayout(at(1440, 900), { columns: 1 })
    expect(one).toMatchObject({ columns: 1, margin: 16, room: 1408, thirds: 'stack', large: false, low: false })
    expect(one.ways).toBe(whole.ways)
    expect(screenLayout(at(1440, 900), { thirds: 'stack' })).toMatchObject({ columns: 3, margin: 48, thirds: 'stack' })
  })
})

describe('how wide the two parts are', () => {
  const measure = RULES.measure.hand * RULES.type.prose
  /** Where the twelve parts of a room start and end, from its leading margin. */
  const twelve = (room: number, gap: number): { starts: number[]; ends: number[] } => {
    const part = (room - 11 * gap) / 12
    return { starts: Array.from({ length: 12 }, (_, at) => at * (part + gap)), ends: Array.from({ length: 12 }, (_, at) => at * (part + gap) + part) }
  }
  const on = (edges: readonly number[], x: number): boolean => edges.some(edge => Math.abs(edge - x) < 0.01)

  it('cuts the room in twelve and gives the words half at 1024 and at 1440, as drawn: 452 and 660 px, the answers from 48 and 390, the words from 732', () => {
    const land = columnWidths(screenLayout(at(1024, 768)), 16, measure)
    expect([land.answers, land.gap, land.words].map(Math.round)).toEqual([452, 24, 452])
    const wide = columnWidths(screenLayout(at(1440, 900)), 16, measure)
    expect([wide.answers, wide.gap, wide.words]).toEqual([660, 24, 660])
    // The answers run in two inside their part: 48 to 366 and 390 to 708; the words from 732 to 1392.
    const inside = (wide.answers - wide.gap) / 2
    expect([48, 48 + inside, 48 + inside + wide.gap, 48 + wide.answers, 48 + wide.answers + wide.gap, 1392]).toEqual([48, 366, 390, 708, 732, 1392])
  })

  it('gives the words the cut nearest their measure: a third at 1920, so they end where their column ends and no band is left empty', () => {
    const large = columnWidths(screenLayout(at(1920, 1080)), 16, measure)
    expect([large.answers, large.gap, large.words]).toEqual([1176, 24, 576])
    expect(large.words).toBeLessThanOrEqual(measure * 16)
    // The gap is one step of space at every size: 1.5rem.
    for (const width of [824, 1024, 1440, 1800, 1920, 2560]) expect(columnWidths(screenLayout(at(width, 1100)), 16, measure).gap, String(width)).toBe(24)
    expect(columnWidths(screenLayout(at(390, 844)), 16, measure)).toEqual({ answers: 358, words: 358, gap: 24 })
    // An upright face has a shorter measure, and so a narrower cut: a third at 1440 too.
    expect(columnWidths(screenLayout(at(1440, 900)), 16, RULES.measure.upright * RULES.type.prose).words).toBe(432)
  })

  it('keeps every edge on the twelve wherever a cut keeps the leasts, and the leasts everywhere (point 35), at 100, 150 and 200 percent text', () => {
    let cut = 0, free = 0
    for (const text of [100, 150, 200]) for (let width = 320; width <= 2560; width += 1) {
      const surface = at(width, 1100, text), layout = screenLayout(surface)
      if (layout.columns === 1) continue
      const widths = columnWidths(layout, surface.rem, measure)
      const said = `${width} at ${text}`
      expect(widths.answers + widths.gap + widths.words, said).toBeCloseTo(layout.room, 6)
      expect(widths.words, said).toBeGreaterThanOrEqual(26 * surface.rem - 1e-6)
      expect(widths.answers, said).toBeGreaterThanOrEqual(columnTracks(layout.columns).answers * surface.rem - 1e-6)
      const { starts, ends } = twelve(layout.room, widths.gap)
      if (!on(starts, widths.answers + widths.gap)) { free++; continue }
      cut++
      // A cut is never more than half, so the answers are never the narrower part.
      expect(widths.words, said).toBeLessThanOrEqual((layout.room - widths.gap) / 2 + 1e-6)
      expect(on(ends, widths.answers), said).toBe(true)
      // With three columns the answers' two stand on the twelve too.
      if (layout.columns === 3) {
        const inside = (widths.answers - widths.gap) / 2
        expect(on(ends, inside), said).toBe(true)
        expect(on(starts, inside + widths.gap), said).toBe(true)
      }
    }
    // Rooms are cut on the twelve from where half of them holds the words' least and leaves the answers theirs.
    expect(cut).toBeGreaterThan(free)
    for (const width of [1024, 1320, 1440, 1680, 1920, 2560]) {
      const layout = screenLayout(at(width, 1100)), widths = columnWidths(layout, 16, measure)
      expect(on(twelve(layout.room, widths.gap).starts, widths.answers + widths.gap), String(width)).toBe(true)
    }
  })

  it('has the measure and the words\' sizes as data: 34 letters of a hand, 27 of an upright face, fewer where the letters join or carry their signs', () => {
    expect(RULES.measure).toEqual({ hand: 34, upright: 27, of: { ar: 23, hi: 25 } })
    expect(RULES.type).toEqual({ prose: 1.1875, proseOne: 1.375 })
    expect(['en', 'de', 'ru', 'ja', 'hi', 'ar', 'ar-EG'].map(proseMeasure)).toEqual([34, 34, 34, 27, 25, 23, 23])
  })
})

describe('the strip under the viewport', () => {
  it('is the key\'s 1.5rem under a pointer, and under a finger what a press needs: 44 px at the least, 56 at the most', () => {
    expect(stripOf(at(1440, 900))).toBe(24)
    expect(stripOf({ ...at(390, 844), coarse: true })).toBe(44)
    expect(stripOf({ ...at(390, 844, 200), coarse: true })).toBe(56)
    expect(stripOf({ ...at(390, 844, 50), coarse: true })).toBe(44)
    expect(stripOf(at(390, 844, 200))).toBe(48)
  })
})

describe('the margin and the ways', () => {
  it('keeps 1rem at each side of one column, 3rem of more, 4.5rem where the surface is large', () => {
    expect(screenLayout(at(390, 844)).margin).toBe(16)
    expect(screenLayout(at(1440, 900)).margin).toBe(48)
    expect(screenLayout(at(1920, 1080)).margin).toBe(72)
    expect(screenLayout(at(390, 844, 200)).margin).toBe(32)
    // Narrower than 51.5rem across: one column, and its margin.
    expect(screenLayout(at(800, 600)).margin).toBe(16)
    expect(screenLayout(at(768, 1024)).margin).toBe(16)
  })

  it('keeps one line of ways along the foot, never under 44 px and never growing past 72', () => {
    expect(screenLayout(at(390, 844)).ways).toBe(56)
    expect(screenLayout(at(844, 390)).ways).toBe(44)
    expect(screenLayout(at(390, 844, 200)).ways).toBe(72)
    expect(screenLayout(at(390, 844)).page).toEqual({ width: 390, height: 788 })
  })
})

describe('the style', () => {
  const css = screenCss()

  it('writes no column width of its own: the words\' column comes in as a custom property, and the answers have the rest', () => {
    expect(css).toContain('grid-template-columns:minmax(0,1fr) var(--hcs-col-words)')
    expect(css).not.toMatch(/-port\{[^}]*minmax\(\d+(\.\d+)?rem/)
  })

  it('never uses an ink\'s name for a width: --hcs-words is the hand\'s ink and nothing else', () => {
    expect(css).not.toMatch(/minmax\([^)]*--hcs-words/)
    expect(css).not.toContain('--hcs-answers')
    for (const use of css.matchAll(/[a-z-]+:[^;{}]*var\(--hcs-words\)/g)) expect(use[0], use[0]).toMatch(/^color:/)
  })

  it('has one size for each voice: nothing in it is larger on a larger surface, and a hand does not hyphenate', () => {
    expect(css).not.toContain('data-large')
    const names = [...css.matchAll(/(\.hc-journal-screen[^{}]*)-name\{[^}]*?(\d*\.?\d+)rem/g)].map(found => [found[1], Number(found[2])] as const)
    // The name is 2.75rem; only stepped back for long words (a state, not a room) is it smaller.
    expect(names.filter(([where]) => !where.includes('data-long') && !where.includes('-one')).map(([, size]) => size)).toEqual([2.75])
    for (const rule of css.matchAll(/([^{}]*)\{([^}]*hyphens:auto[^}]*)\}/g)) expect(rule[1], rule[1]).toMatch(/-name|-one-title/)
  })

  it('makes no type smaller as room shrinks: no rule of it is a width query, and no size is in em or in the surface\'s own units', () => {
    expect(css).not.toMatch(/@media[^{]*(max-width|min-width|max-height|min-height)/)
    expect(css).not.toMatch(/@container/)
    expect(css).not.toMatch(/font(-size)?:[^;}]*\d(vw|vh|vmin|vmax|cqw|cqi)\b/)
    expect(css).not.toMatch(/font(-size)?:[^;}]*\dem\b/)
  })

  it('sets the hand at 1.1875rem or more, and nothing that is read under 1rem (point 36)', () => {
    const sizes = [...css.matchAll(/(?:font-size:|--hcs-hand:|font:[^;}]*?\s)(\d*\.?\d+)rem/g)].map(found => Number(found[1]))
    expect(sizes.length).toBeGreaterThan(20)
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(1)
    const hands = [...css.matchAll(/--hcs-hand:(\d*\.?\d+)rem/g)].map(found => Number(found[1]))
    expect(hands.length).toBeGreaterThan(5)
    for (const hand of hands) expect(hand).toBeGreaterThanOrEqual(1.1875)
  })
})
