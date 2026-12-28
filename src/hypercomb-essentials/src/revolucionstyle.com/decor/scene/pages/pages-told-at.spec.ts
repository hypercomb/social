// revolucionstyle.com/decor/scene/pages/pages-told-at.spec.ts
//
// What an entry tells at one place of its smoke: the state at `t` as one pure
// function of the words. A value carries forward until it is told again; a
// point inside a third wins from its own place on; the later line wins where
// two stand together; an entry with no heading tells what it always told; and
// what nobody can place, name or answer to is kept where it was written.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { THIRDS, THIRD_WORD, thirdHeadingKey } from '../../../journal/thirds/page-thirds.js'
import { BANDS_OFF_WORD, BURNT_WORD, pointPlaced, pointsOf } from '../../../journal/timeline/smoke-points.js'
import { JOURNAL_WORDS_KEY } from '../../../journal/words/journal-words.js'
import GATHERED from '../../../journal/words/journal-words.gathered.json'
import { pageLines, pageThirds, type PagePart } from './pages-model.js'
import { burntAt, burntEnd, pagePoints, toldAt } from './pages-told-at.js'
import { UNTOLD, heldBy, toldOf, type Told } from './pages-told.js'
import { CIGAR_SMOKES, smokedThrough } from '../../artifacts/cigar/cigar-told.js'

const WORDS = GATHERED as unknown as Record<string, Record<string, string>>
const g = globalThis as { ioc?: unknown }
let was: unknown
beforeEach(() => {
  was = g.ioc
  const held: Record<string, unknown> = {
    [I18N_IOC_KEY]: { locale: 'en', t: (key: string) => WORDS['en']![key] ?? key },
    [JOURNAL_WORDS_KEY]: {
      everyWay: (key: string) => Object.values(WORDS).map(words => words[key]).filter(Boolean),
      keysUnder: (prefix: string) => Object.keys(WORDS['en']!).filter(key => key.startsWith(prefix)),
    },
  }
  g.ioc = { get: (key: string) => held[key] }
})
afterEach(() => { g.ioc = was })

const part = (name: string, ways: string[], more: Partial<PagePart> = {}): PagePart => ({ name, ways, ...more })
const ROOM = [
  part('humidor', ['Cigar'], { names: true }), part('strength', ['Strength', 'St\u00e4rke']), part('wrapper', ['Wrapper']),
  part('burn', ['Burn']), part('timepiece', ['Burn time']), part('pairing', ['Pairing']), part('flavour', ['Flavour']), part('draw', ['Draw']),
]
const plain = (told: Told): Record<string, readonly unknown[]> => Object.fromEntries(told)
/** What is told but for how much has burned, and by when its band came off. */
const unburnt = (told: Told): Record<string, readonly unknown[]> => Object.fromEntries([...told].filter(([word]) => word !== BURNT_WORD && word !== BANDS_OFF_WORD))
const GRID = Array.from({ length: 101 }, (_, at) => at / 100)

// The page the design is written to (spec section 2.1).
const SMOKE = [
  'Padr\u00f3n 1964', '', 'Wrapper: Maduro', 'Burn: Even', 'Strength: Medium', '',
  'First third:', 'Flavour: Cedar, Black pepper', '',
  '25 min:', 'Burn: Canoed', 'It ran down one side while I was talking.', '',
  'The band came off, 60%:', 'Strength: Full', '',
  'Final third:', 'Flavour: Leather', 'It got hot near the end.',
].join('\n')

describe('the state at a place of the smoke', () => {
  it('is, for each part, the latest value told at or before that place', () => {
    const at = (t: number) => toldAt(SMOKE, ROOM, UNTOLD, false, t, null)
    const light = at(0)
    // A third holds from the start of its stretch: the first is in view from the light.
    expect(unburnt(light.told)).toEqual({ wrapper: ['maduro'], burn: ['even'], strength: ['medium'], flavour: ['cedar', 'black-pepper'] })
    expect([light.inView, [...light.changed], [...light.since]]).toEqual(['first', ['flavour'], [['flavour', 'first']]])
    expect(unburnt(at(0.41).told)).toEqual(unburnt(light.told))
    expect(at(0.41).inView).toBe('first')

    const timed = at(0.42)
    expect(unburnt(timed.told)).toEqual({ wrapper: ['maduro'], burn: ['canoed'], strength: ['medium'], flavour: ['cedar', 'black-pepper'] })
    expect([timed.inView, [...timed.changed]]).toEqual(['min-25', ['burn']])
    expect(Object.fromEntries(timed.since)).toEqual({ flavour: 'first', burn: 'min-25' })

    const band = at(0.6)
    expect(unburnt(band.told)).toEqual({ wrapper: ['maduro'], burn: ['canoed'], strength: ['full'], flavour: ['cedar', 'black-pepper'] })
    expect([band.inView, [...band.changed]]).toEqual(['pct-60', ['strength']])

    const final = at(0.9)
    expect(unburnt(final.told)).toEqual({ wrapper: ['maduro'], burn: ['canoed'], strength: ['full'], flavour: ['leather'] })
    expect([final.inView, [...final.changed]]).toEqual(['final', ['flavour']])
    expect(Object.fromEntries(final.since)).toEqual({ flavour: 'final', burn: 'min-25', strength: 'pct-60' })
    expect(unburnt(at(1).told)).toEqual(unburnt(final.told))
  })

  it('includes a point at the place exactly on it, and not a hair before', () => {
    const at = (t: number) => toldAt(SMOKE, ROOM, UNTOLD, false, t, null).inView
    expect([at(25 / 60 - 1e-9), at(25 / 60), at(0.6 - 1e-9), at(0.6), at(0.6667 - 1e-9), at(0.6667)]).toEqual(['first', 'min-25', 'min-25', 'pct-60', 'pct-60', 'final'])
    const later = 'Robusto\nBurn: Even\n\n40%:\nBurn: Canoed'
    expect(toldAt(later, ROOM, UNTOLD, false, 0.39, null).inView).toBeNull()
    expect(unburnt(toldAt(later, ROOM, UNTOLD, false, 0.39, null).told)).toEqual({ burn: ['even'] })
    expect([...toldAt(later, ROOM, UNTOLD, false, 0.39, null).changed]).toEqual([])
    expect(toldAt(later, ROOM, UNTOLD, false, 0.4, null).inView).toBe('pct-40')
  })

  it('carries a value forward until another point tells it: it never falls back, and changes only where a point starts', () => {
    const pages = [
      SMOKE,
      'Robusto\n\n10%:\nDraw: Tight\n\nSecond third:\nBurn: Canoed\nStrength: Mild\n\n50 min:\nDraw: Open\n\nThe last of it:\nStrength: Full',
      'Robusto\nStrength: Mild\n\nFinal third:\nStrength: Full\n\nFirst third:\nFlavour: Cedar\n\nHalfway:\nFlavour: Leather\nBurn: Even',
    ]
    for (const words of pages) {
      const points = pointsOf(words, null)
      let before = toldAt(words, ROOM, UNTOLD, false, 0, null)
      for (const t of GRID.slice(1)) {
        const now = toldAt(words, ROOM, UNTOLD, false, t, null)
        const started = points.filter(point => point.from > t - 0.01 - 1e-12 && point.from <= t)
        for (const word of new Set([...before.told.keys(), ...now.told.keys()])) {
          if (word === BURNT_WORD) continue
          // Once told, told at every later place.
          if (before.told.has(word)) expect(now.told.has(word), `${word} at ${t}`).toBe(true)
          if (JSON.stringify(before.told.get(word)) === JSON.stringify(now.told.get(word))) continue
          expect(started.some(point => now.since.get(word) === point.id), `${word} changed at ${t} with no point starting`).toBe(true)
        }
        // What is in view is the last to start, and stays until the next does.
        if (!started.length) expect(now.inView, `at ${t}`).toBe(before.inView)
        before = now
      }
    }
  })

  it('puts a point\u2019s answers in the place of what stood before, never beside it', () => {
    const words = 'Robusto\nFlavour: Cedar, Leather\nBurn: Canoed, A long run\n\n30%:\nFlavour: Black pepper\n\n60%:\nBurn: Caught early\n\n80%:\nBurn: Even'
    const at = (t: number) => unburnt(toldAt(words, ROOM, UNTOLD, false, t, null).told)
    expect(at(0.1)).toEqual({ flavour: ['cedar', 'leather'], burn: ['canoed', 'a-long-run'] })
    expect(at(0.3)).toEqual({ flavour: ['black-pepper'], burn: ['canoed', 'a-long-run'] })
    // A stop said by itself stands with its answer, as an entry keeps it: one answer at one stop.
    expect(at(0.6)).toEqual({ flavour: ['black-pepper'], burn: ['canoed', 'caught-early'] })
    expect(at(0.8)).toEqual({ flavour: ['black-pepper'], burn: ['even'] })
    // At rest the whole smoke's own lines stand, as they do for an entry told in thirds.
    expect(plain(toldAt(words, ROOM, UNTOLD, false, null, null).told)).toEqual({ flavour: ['cedar', 'leather'], burn: ['canoed', 'a-long-run'] })
    // And a part only points tell is every answer they give, one stop for an answer that comes in stops: the last point's.
    const only = 'Robusto\nWrapper: Maduro\n\n60%:\nBurn: Canoed\nDraw: Tight\n\n30%:\nBurn: Canoed, A long run, Even'
    const held = heldBy({ aspects: { burn: ['canoed', 'even', 'a-long-run'], aroma: ['smoky'] } })
    expect(plain(toldAt(only, ROOM, held, false, null, null).told)).toEqual({ wrapper: ['maduro'], burn: ['canoed', 'even'], draw: ['tight'], aroma: ['smoky'] })
    // The same rule an entry told in thirds is read by, with the thirds in the points' places.
    const thirds = only.replace('60%:', 'Second third:').replace('30%:', 'First third:')
    expect(plain(toldAt(only, ROOM, held, false, null, null).told)).toEqual(plain(toldOf(thirds, ROOM, held)))
  })

  it('names as changed only what the point in view told differently from what stood', () => {
    const words = 'Robusto\nBurn: Even\nStrength: Mild\n\n30%:\nBurn: Even\nStrength: Full\nDraw: Tight\n\n60%:\nIt went quiet.'
    const then = toldAt(words, ROOM, UNTOLD, false, 0.3, null)
    expect([...then.changed].sort()).toEqual(['draw', 'strength'])
    expect(Object.fromEntries(then.since)).toEqual({ burn: 'pct-30', strength: 'pct-30', draw: 'pct-30' })
    // A point that only comments changes nothing, and is still what is in view.
    const quiet = toldAt(words, ROOM, UNTOLD, false, 0.7, null)
    expect([quiet.inView, [...quiet.changed]]).toEqual(['pct-60', []])
    expect(unburnt(quiet.told)).toEqual(unburnt(then.told))
  })

  it('a point inside a third\u2019s stretch wins from its own place on, and loses before it, whichever is written first', () => {
    for (const words of [
      'Robusto\n\nSecond third:\nBurn: Even\n\n50%:\nBurn: Canoed',
      'Robusto\n\n50%:\nBurn: Canoed\n\nSecond third:\nBurn: Even',
    ]) {
      const at = (t: number) => toldAt(words, ROOM, UNTOLD, false, t, null)
      expect(at(0.2).told.has('burn')).toBe(false)
      expect([at(0.4).told.get('burn'), at(0.4).inView]).toEqual([['even'], 'second'])
      expect([at(0.5).told.get('burn'), at(0.5).inView]).toEqual([['canoed'], 'pct-50'])
      expect([at(0.66).told.get('burn'), at(0.66).inView]).toEqual([['canoed'], 'pct-50'])
      expect(at(1).told.get('burn')).toEqual(['canoed'])
    }
    // At the very start of a stretch the wider one is told first, so a point there still wins.
    const light = 'Robusto\n\nAt the light:\nDraw: Tight\n\nFirst third:\nDraw: Open\nBurn: Even'
    expect(unburnt(toldAt(light, ROOM, UNTOLD, false, 0, null).told)).toEqual({ draw: ['tight'], burn: ['even'] })
    expect(toldAt(light, ROOM, UNTOLD, false, 0.2, null).inView).toBe('light')
  })

  it('of two headings at one place, the later line wins, and both are in the page', () => {
    const one = 'Robusto\n\n50%:\nBurn: Even\n\nHalfway:\nBurn: Canoed'
    const other = 'Robusto\n\nHalfway:\nBurn: Canoed\n\n50%:\nBurn: Even'
    expect([toldAt(one, ROOM, UNTOLD, false, 0.5, null).told.get('burn'), toldAt(one, ROOM, UNTOLD, false, 0.5, null).inView]).toEqual([['canoed'], 'halfway'])
    expect([toldAt(other, ROOM, UNTOLD, false, 0.5, null).told.get('burn'), toldAt(other, ROOM, UNTOLD, false, 0.5, null).inView]).toEqual([['even'], 'pct-50'])
    expect(pagePoints(one, ROOM).map(section => section.point?.id ?? null)).toEqual([null, 'pct-50', 'halfway'])
    expect(pagePoints(other, ROOM).map(section => section.point?.id ?? null)).toEqual([null, 'halfway', 'pct-50'])
    // The same heading twice reads as one point.
    const twice = 'Robusto\n\n25 min:\nBurn: Canoed\n\n25 min:\nDraw: Tight'
    expect(unburnt(toldAt(twice, ROOM, UNTOLD, false, 0.5, null).told)).toEqual({ burn: ['canoed'], draw: ['tight'] })
  })

  it('makes no point of a heading it cannot place: its lines stay in the section they are in', () => {
    const loose = 'Robusto\nBurn: Even\n\nRetrohale:\nBurn: Canoed\nMouthfeel: Oily'
    for (const t of [0, 0.5, 1]) {
      const then = toldAt(loose, ROOM, UNTOLD, false, t, null)
      expect(unburnt(then.told), `at ${t}`).toEqual(plain(toldOf(loose, ROOM)))
      expect([then.inView, then.since.size, then.changed.size]).toEqual([null, 0, 0])
    }
    expect(plain(toldOf(loose, ROOM))).toEqual({ burn: ['even', 'canoed'] })
    const under = 'Robusto\n\n40%:\nBurn: Even\n\nRetrohale:\nBurn: Canoed\n\n80%:\nDraw: Tight'
    expect(toldAt(under, ROOM, UNTOLD, false, 0.5, null).told.get('burn')).toEqual(['even', 'canoed'])
    expect(pagePoints(under, ROOM)[1]!.lines).toEqual([
      { kind: 'part', part: 'Burn', name: 'burn', answers: ['Even'] },
      { kind: 'prose', text: 'Retrohale:' },
      { kind: 'part', part: 'Burn', name: 'burn', answers: ['Canoed'] },
    ])
  })

  it('keeps an answer nobody has a word for as it was typed, and a part nobody ships out of the map and in the page', () => {
    const words = 'Robusto\n\nRetrohale, 40%:\nBurn: Sideways like a canoe\nMouthfeel: Oily\nPairing: Grandmother\u2019s lemonade'
    const then = toldAt(words, ROOM, UNTOLD, false, 0.4, null)
    expect(unburnt(then.told)).toEqual({ burn: ['Sideways like a canoe'], pairing: ['Grandmother\u2019s lemonade'] })
    expect(then.inView).toBe('pct-40')
    const [whole, own, ...more] = pagePoints(words, ROOM)
    expect(more).toEqual([])
    expect(whole!.lines).toEqual([{ kind: 'name', text: 'Robusto' }])
    expect(own!.point).toEqual({ id: 'pct-40', from: 0.4, to: 0.4, at: 0.4, said: 'Retrohale, 40%', third: null, head: 2 })
    expect(own!.lines).toEqual([
      { kind: 'part', part: 'Burn', name: 'burn', answers: ['Sideways like a canoe'] },
      { kind: 'prose', text: 'Mouthfeel: Oily' },
      { kind: 'part', part: 'Pairing', name: 'pairing', answers: ['Grandmother\u2019s lemonade'] },
    ])
  })

  it('is pure: the same inputs give the same frozen answer, and what is handed in is left as it was', () => {
    const held = heldBy({ aspects: { wrapper: ['maduro'], flavour: ['cedar', 'leather'] }, minutes: 45 })
    const kept = JSON.stringify([...held])
    for (const t of [null, 0, 0.42, 1]) {
      const once = toldAt(SMOKE, ROOM, held, false, t, 45), again = toldAt(SMOKE, ROOM, held, false, t, 45)
      expect(Object.isFrozen(once)).toBe(true)
      expect([plain(again.told), [...again.since], [...again.changed], again.inView]).toEqual([plain(once.told), [...once.since], [...once.changed], once.inView])
      expect(again.told).not.toBe(once.told)
    }
    expect(JSON.stringify([...held])).toBe(kept)
  })

  it('holds a place to the smoke: before the light is the light, past the end is the end, and no number is no place', () => {
    const at = (t: number | null) => toldAt(SMOKE, ROOM, UNTOLD, false, t, null)
    expect(plain(at(-2).told)).toEqual(plain(at(0).told))
    expect(plain(at(9).told)).toEqual(plain(at(1).told))
    expect(plain(at(Number.NaN).told)).toEqual(plain(at(null).told))
    expect(at(Number.NaN).inView).toBeNull()
  })
})

describe('an entry with no heading', () => {
  const HELD = heldBy({ cigar: 'a'.repeat(64), aspects: { strength: ['mild'], burn: ['even'], timepiece: ['burn-45'] }, ratings: { draw: 4 }, minutes: 45 })
  const PAGES = [
    '', 'Robusto', 'Robusto\nStrength: Full', 'Robusto\nSt\u00e4rke: Voll\nBurn time: 45\n\nA slow evening.', 'Notes:\nlovely', 'Retrohale:\nBurn: Canoed',
    'Burn: Canoed, A long run', 'First third: sweet', 'After 25 min it turned.', 'Robusto\r\nStrength: Full\r\n',
  ]

  it('with no place asked for, tells exactly what `toldOf` tells, whoever holds what', () => {
    for (const words of [...PAGES, SMOKE]) for (const held of [UNTOLD, HELD]) for (const writing of [false, true]) {
      const rest = toldAt(words, ROOM, held, writing, null, null)
      expect([...rest.told], JSON.stringify(words)).toEqual([...toldOf(words, ROOM, held, writing, null)])
      expect([rest.inView, rest.since.size, rest.changed.size]).toEqual([null, 0, 0])
      expect(rest.told.has(BURNT_WORD)).toBe(false)
      expect([...toldAt(words, ROOM, held, writing).told]).toEqual([...rest.told])
    }
  })

  it('at every place, differs from that only by how much has burned', () => {
    for (const words of PAGES) for (const held of [UNTOLD, HELD]) for (const writing of [false, true]) for (const t of [0, 0.2, 0.5, 0.55, 0.9, 1]) {
      const then = toldAt(words, ROOM, held, writing, t, null)
      const whole = toldOf(words, ROOM, held, writing, null)
      expect([...then.told].filter(([word]) => word !== BURNT_WORD), `${JSON.stringify(words)} at ${t}`).toEqual([...whole])
      expect(then.told.get(BURNT_WORD)).toEqual([burntAt(t, (whole.get('minutes')?.[0] as number | undefined) ?? null)])
      expect([then.inView, then.since.size, then.changed.size]).toEqual([null, 0, 0])
    }
  })

  it('is one section, the very lines the page gives', () => {
    for (const words of PAGES) expect(pagePoints(words, ROOM), JSON.stringify(words)).toEqual([{ point: null, lines: pageLines(words, ROOM) }])
  })
})

describe('the thirds, as three points of the same line', () => {
  const PAGE = [
    'Robusto', 'Wrapper: Maduro', 'Strength: Medium', '',
    'First third:', 'Strength: Mild', 'Burn: Canoed, A long run', '',
    'Final third:', 'St\u00e4rke: Full', 'Flavour: Leather', 'Burn: Canoed, Caught early',
  ].join('\n')
  // What the entry keeps in its own fields: every third's answers together.
  const HELD = heldBy({ aspects: { wrapper: ['maduro'], strength: ['medium', 'mild', 'full'], burn: ['canoed', 'caught-early'], flavour: ['leather'], aroma: ['smoky'] }, minutes: 45 })
  const jump = (third: string): number => pointPlaced(third, null)!.at
  const old = (third: string) => Object.fromEntries([...toldOf(PAGE, ROOM, HELD, false, third)].filter(([word]) => word !== THIRD_WORD))

  it('tells a third that says a part just as it was told with that third in sight', () => {
    expect(unburnt(toldAt(PAGE, ROOM, HELD, false, jump('first'), null).told)).toEqual(old('first'))
    expect(unburnt(toldAt(PAGE, ROOM, HELD, false, jump('final'), null).told)).toEqual(old('final'))
    expect(THIRDS.map(third => toldAt(PAGE, ROOM, HELD, false, jump(third), null).inView)).toEqual(['first', 'first', 'final'])
  })

  it('carries the first third\u2019s answers into the second, where the older rule left them untold', () => {
    expect(old('second')).toEqual({ wrapper: ['maduro'], strength: ['medium'], aroma: ['smoky'], minutes: [45] })
    const second = toldAt(PAGE, ROOM, HELD, false, jump('second'), null)
    expect(unburnt(second.told)).toEqual({ wrapper: ['maduro'], strength: ['mild'], burn: ['canoed', 'a-long-run'], aroma: ['smoky'], minutes: [45] })
    // What only a later third tells is not told yet, though the entry's own fields hold it.
    expect(second.told.has('flavour')).toBe(false)
    expect([...second.changed]).toEqual(['strength', 'burn'])
  })

  it('scrubbing anywhere in a third shows that third, and the whole smoke at rest is unchanged', () => {
    const words = THIRDS.map((third, at) => `${WORDS['en']![thirdHeadingKey(third)]}:\nStrength: ${['Mild', 'Medium', 'Full'][at]}`).join('\n\n')
    const page = `Robusto\n\n${words}`
    for (const t of GRID) {
      const then = toldAt(page, ROOM, UNTOLD, false, t, null)
      const third = t < 0.3333 ? 0 : t < 0.6667 ? 1 : 2
      expect([then.inView, then.told.get('strength')], `at ${t}`).toEqual([THIRDS[third], [['mild'], ['medium'], ['full']][third]])
    }
    expect([...toldAt(PAGE, ROOM, HELD, false, null, null).told]).toEqual([...toldOf(PAGE, ROOM, HELD)])
    expect(toldAt(PAGE, ROOM, HELD, false, null, null).told.has(THIRD_WORD)).toBe(false)
  })

  it('reads the page by point as it reads it by third', () => {
    const byPoint = pagePoints(PAGE, ROOM), byThird = pageThirds(PAGE, ROOM)
    expect(byPoint.map(section => section.point?.id ?? null)).toEqual(byThird.map(section => section.third))
    expect(byPoint.map(section => section.lines)).toEqual(byThird.map(section => section.lines))
    expect(byPoint[1]!.point).toEqual({ id: 'first', from: 0, to: 0.3333, at: 0.2, said: 'First third', third: 'first', head: 4 })
    // A third that holds only a clip is a section too, as it is today.
    const clips = { second: ['clip'] }
    expect(pagePoints(PAGE, ROOM, null, clips).map(section => section.point?.id ?? null)).toEqual(pageThirds(PAGE, ROOM, clips).map(section => section.third))
  })
})

describe('what is said before anything is told, and by the one being written', () => {
  it('leaves a part only points tell untold until one of them has told it', () => {
    const words = 'Robusto\nWrapper: Maduro\n\n40%:\nDraw: Tight\n\n80%:\nFlavour: Leather'
    const held = heldBy({ aspects: { wrapper: ['maduro'], draw: ['tight'], flavour: ['leather'], aroma: ['smoky'] } })
    expect(unburnt(toldAt(words, ROOM, held, false, 0.2, null).told)).toEqual({ wrapper: ['maduro'], aroma: ['smoky'] })
    expect(unburnt(toldAt(words, ROOM, held, false, 0.4, null).told)).toEqual({ wrapper: ['maduro'], aroma: ['smoky'], draw: ['tight'] })
    expect(unburnt(toldAt(words, ROOM, held, false, 0.8, null).told)).toEqual({ wrapper: ['maduro'], aroma: ['smoky'], draw: ['tight'], flavour: ['leather'] })
  })

  it('on the entry being written, a part the room knows is its line and nothing else, at every place', () => {
    const words = 'Robusto\nWrapper: Maduro\n\n40%:\nDraw: Tight'
    const held = heldBy({ cigar: 'a'.repeat(64), aspects: { strength: ['full'], aroma: ['smoky'] } })
    for (const t of [0, 0.4, 1]) {
      const then = unburnt(toldAt(words, ROOM, held, true, t, null).told)
      expect(then['strength'], `at ${t}`).toBeUndefined()
      expect([then['wrapper'], then['aroma'], then['cigar']]).toEqual([['maduro'], ['smoky'], ['a'.repeat(64)]])
    }
    // A page that no longer names its cigar has none.
    expect(toldAt('\n40%:\nDraw: Tight', ROOM, held, true, 0.5, null).told.has('cigar')).toBe(false)
  })
})

describe('how much has burned, and what the minutes are measured against', () => {
  it('burns from nothing at the light to the whole of it at the last, whatever its burn time: the whole smoke is the whole cigar, down to its nub', () => {
    // The cigar's own sum, so the two agree: an entry that tells its time and one that tells none both run the whole of it.
    expect(burntEnd()).toBe(CIGAR_SMOKES)
    expect([burntEnd(null), burntEnd(0), burntEnd(10), burntEnd(45), burntEnd(150), burntEnd(600)]).toEqual([1, 1, 1, 1, 1, 1])
    expect(burntAt(0, 45)).toBe(0)
    expect(burntAt(1, 45)).toBe(1)
    expect(burntAt(0.5, null)).toBe(0.5)
    expect(burntAt(0.5, 10)).toBe(0.5)
    expect(burntAt(7, null)).toBe(1)
    // What the cigar makes of it is the place itself, timed or not.
    for (const minutes of [null, 5, 60, 240]) {
      for (const t of [0, 0.25, 0.5, 1]) expect(smokedThrough(burntAt(t, minutes), CIGAR_SMOKES), `${minutes} ${t}`).toBe(t)
    }
    let before = -1
    for (const t of GRID) {
      const [now] = toldAt(SMOKE, ROOM, UNTOLD, false, t, 90).told.get(BURNT_WORD)!
      expect(now as number, `at ${t}`).toBeGreaterThanOrEqual(before)
      before = now as number
    }
    expect(before).toBe(1)
  })

  it('tells where the band came off, where a heading says so in the journal\'s own words for it, at every place of the smoke; and nothing where none does', () => {
    for (const t of [0, 0.3, 0.6, 1]) expect(toldAt(SMOKE, ROOM, UNTOLD, false, t, null).told.get(BANDS_OFF_WORD), `at ${t}`).toEqual([burntAt(0.6, null)])
    // Not with the whole smoke in view, which tells no burn either.
    expect(toldAt(SMOKE, ROOM, UNTOLD, false, null, null).told.has(BANDS_OFF_WORD)).toBe(false)
    // A minutes heading is placed by the burn time, and its place is what is told.
    expect(toldAt('Robusto\nBurn time: 80 min\n\nThe band came off, 20 min:\nStrength: Full', ROOM, UNTOLD, false, 0.1, null).told.get(BANDS_OFF_WORD)).toEqual([0.25])
    // Any other words are a point like any other.
    for (const words of ['Robusto\n\nThe ash fell, 60%:\nStrength: Full', 'Robusto\n\n60%:\nStrength: Full', 'Robusto\nBurn: Even']) {
      expect(toldAt(words, ROOM, UNTOLD, false, 0.7, null).told.has(BANDS_OFF_WORD), words).toBe(false)
    }
  })

  it('takes the burn time handed in, else what the entry says or holds, else the timeline\u2019s default', () => {
    const words = 'Robusto\n\n25 min:\nBurn: Canoed'
    const view = (t: number, held: Told, total: number | null, page = words) => toldAt(page, ROOM, held, false, t, total)
    // 25 of 60 by default.
    expect([view(0.41, UNTOLD, null).inView, view(0.42, UNTOLD, null).inView]).toEqual([null, 'min-25'])
    expect(view(1, UNTOLD, null).told.get(BURNT_WORD)).toEqual([1])
    // 25 of 50, handed in.
    expect([view(0.49, UNTOLD, 50).inView, view(0.5, UNTOLD, 50).inView]).toEqual([null, 'min-25'])
    expect(view(1, UNTOLD, 45).told.get(BURNT_WORD)).toEqual([1])
    // 25 of 100, as the entry holds it; and as its own line says it.
    const held = heldBy({ minutes: 100 })
    expect([view(0.24, held, null).inView, view(0.25, held, null).inView]).toEqual([null, 'min-25'])
    const said = 'Robusto\nBurn time: 100\n\n25 min:\nBurn: Canoed'
    expect([view(0.24, UNTOLD, null, said).inView, view(0.25, UNTOLD, null, said).inView]).toEqual([null, 'min-25'])
    // What is handed in wins.
    expect(view(0.5, held, 50).inView).toBe('min-25')
    expect(view(0.3, held, 50).inView).toBeNull()
  })
})

describe('in every language the journal speaks', () => {
  const LOCALES = Object.keys(WORDS)

  it('tells the same of a page whose headings are written in any of them', () => {
    expect(LOCALES).toHaveLength(14)
    const page = (locale: string): string => {
      const say = (key: string, params: Record<string, number> = {}): string =>
        WORDS[locale]![key]!.replace(/\{(\w+)\}/g, (_, hole: string) => String(params[hole]))
      return [
        'Robusto', 'Burn: Even', '',
        `${say('journal.choice.third.first')}:`, 'Flavour: Cedar', '',
        `${say('journal.point.minutes', { minutes: 25 })}:`, 'Burn: Canoed', '',
        `${say('journal.point.halfway')}\uff1a`, 'Draw: Tight', '',
        `Retrohale, ${say('journal.point.percent', { percent: 60 })}:`, 'Strength: Full', '',
        `${say('journal.point.last')}:`, 'Flavour: Leather',
      ].join('\n')
    }
    const english = page('en')
    for (const locale of LOCALES) {
      const words = page(locale)
      expect(pointsOf(words, null).map(point => [point.id, point.from, point.to, point.at, point.head]), locale)
        .toEqual(pointsOf(english, null).map(point => [point.id, point.from, point.to, point.at, point.head]))
      expect(pointsOf(words, null).map(point => point.id), locale).toEqual(['first', 'min-25', 'halfway', 'pct-60', 'last'])
      for (const t of [0, 0.3, 0.45, 0.5, 0.6, 0.99, 1]) {
        const then = toldAt(words, ROOM, UNTOLD, false, t, null), same = toldAt(english, ROOM, UNTOLD, false, t, null)
        expect([plain(then.told), [...then.since], [...then.changed], then.inView], `${locale} at ${t}`)
          .toEqual([plain(same.told), [...same.since], [...same.changed], same.inView])
      }
      // The heading is shown as it was written, in whatever language that was.
      expect(pagePoints(words, ROOM).slice(1).map(section => `${section.point!.said}:`), locale)
        .toEqual(words.split('\n').filter(line => /[:\uff1a]$/.test(line)).map(line => line.replace('\uff1a', ':')))
    }
  })
})
