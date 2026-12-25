// revolucionstyle.com/journal/timeline/smoke-points.spec.ts
//
// The smoke's timeline, as text: the line forms of the language (a named
// point, minutes, percent, a smoker's own word with a measure), row by row and
// in every language the journal speaks; the thirds as ready-made points read
// from thirds.json; writing at one point and leaving every other letter as it
// is; the writer's rule; and what a reader from before this build makes of it.
// What protects every entry already written is in unsplit-rule.spec.ts, and
// the state at a place is in decor/scene/pages/pages-told-at.spec.ts.

import { afterEach, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { pageLines, pageThirds, type PagePart } from '../../decor/scene/pages/pages-model.js'
import { isJournalWord } from '../entry/journal-document.js'
import { readPage } from '../entry/journal-store.js'
import {
  THIRDS, THIRD_HEADING_MOST, WHOLE_PLACE, editThird, thirdBurnt, thirdHeadingKey, thirdOfLine, thirdOfPlace, thirdText,
} from '../thirds/page-thirds.js'
import THIRDS_DATA from '../thirds/thirds.json'
import THIRDS_WORDS from '../thirds/words/words.json'
import GATHERED from '../words/journal-words.gathered.json'
import {
  BANDS_OFF_WORD, BURNT_WORD, POINTS_MOST, POINT_ASSUME_MINUTES, POINT_BURNT_END, POINT_NAMES, POINT_SNAP, POINT_WORD,
  editPoint, headingFor, openPoint, placeOfPoint, pointAt, pointOfLine, pointOfPlace, pointPlaced, pointSaid, pointSpan,
  bandsOffAt, pointText, pointTitleOf, pointsOf, pointsSmoked, pointsTold, pointsTotal, tidyPoints,
} from './smoke-points.js'
import DATA from './timeline.json'
import FRAGMENT from './words/words.json'

const WORDS = FRAGMENT as Record<string, Record<string, string>>
const THIRD_SAID = THIRDS_WORDS as Record<string, Record<string, string>>
const EVERY = GATHERED as unknown as Record<string, Record<string, string>>
const LOCALES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it']
const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()

const NAMED_KEYS = POINT_NAMES.map(id => `journal.point.${id}`)
const MINUTES_KEY = 'journal.point.minutes', PERCENT_KEY = 'journal.point.percent'
const KEYS = [
  ...NAMED_KEYS, MINUTES_KEY, PERCENT_KEY,
  'journal.timeline.called', 'journal.timeline.add', 'journal.timeline.before', 'journal.timeline.next', 'journal.timeline.changed',
]
const minutes = (locale: string, count: number | string): string => WORDS[locale]![MINUTES_KEY]!.replace('{minutes}', String(count))
const percent = (locale: string, count: number | string): string => WORDS[locale]![PERCENT_KEY]!.replace('{percent}', String(count))

const g = globalThis as { ioc?: unknown }
const was = g.ioc
afterEach(() => { g.ioc = was })
/** A hive that speaks `locale`, and has its own word for the keys in `own`. */
const speak = (locale: string, own: Record<string, string> = {}): void => {
  const t = (key: string, params: Record<string, string | number> = {}): string =>
    Object.hasOwn(own, key) ? own[key]!.replace(/\{(\w+)\}/g, (all: string, hole: string) => (Object.hasOwn(params, hole) ? String(params[hole]) : all)) : key
  const held: Record<string, unknown> = { [I18N_IOC_KEY]: { locale, t } }
  g.ioc = { get: (key: string) => held[key] }
}

const PARTS: PagePart[] = [
  { name: 'cigar', ways: ['Cigar'], names: true },
  { name: 'wrapper', ways: ['Wrapper'] },
  { name: 'strength', ways: ['Strength'] },
  { name: 'flavour', ways: ['Flavour'] },
  { name: 'burn', ways: ['Burn'] },
]

// The page the design is written to (spec section 2.1).
const SMOKE = [
  'Padr\u00f3n 1964',
  '',
  'Wrapper: Maduro',
  'Burn: Even',
  'Strength: Medium',
  '',
  'First third:',
  'Flavour: Cedar, Black pepper',
  '',
  '25 min:',
  'Burn: Canoed',
  'It ran down one side while I was talking.',
  '',
  'The band came off, 60%:',
  'Strength: Full',
  '',
  'Final third:',
  'Flavour: Leather',
  'It got hot near the end.',
].join('\n')

describe('the data the timeline is told by', () => {
  it('names its two words, its numbers, and three points beside the thirds', () => {
    expect(POINT_WORD).toBe('point')
    expect(BURNT_WORD).toBe('burnt')
    expect(POINT_NAMES).toEqual(['light', 'halfway', 'last'])
    // The whole smoke burns the whole of what can burn: along its timeline it is the whole cigar, down to its nub.
    expect([POINT_SNAP, POINT_ASSUME_MINUTES, POINT_BURNT_END, POINTS_MOST]).toEqual([0.04, 60, 1, 24])
    expect(BANDS_OFF_WORD).toBe('bands-off')
    expect(DATA.write).toEqual(['named', 'minutes', 'percent'])
    expect(POINT_NAMES.map(id => pointPlaced(id, null)).map(one => [one!.from, one!.to, one!.at])).toEqual([[0, 0, 0], [0.5, 0.5, 0.5], [1, 1, 1]])
  })

  it('keeps no second copy of the thirds: their ids, their order and where a jump lands are thirds.json\u2019s', () => {
    expect(Object.keys(DATA.thirds).sort()).toEqual(['from', 'to'])
    expect(DATA.thirds.from).toHaveLength(THIRDS.length)
    expect(DATA.thirds.to).toHaveLength(THIRDS.length)
    expect(JSON.stringify(DATA)).not.toMatch(/"first"|"second"|"final"/)
    const placed = THIRDS.map(third => pointPlaced(third, null)!)
    expect(placed.map(one => one.id)).toEqual(THIRDS_DATA.thirds)
    expect(placed.map(one => one.third)).toEqual(THIRDS_DATA.thirds)
    expect(placed.map(one => one.at)).toEqual(THIRDS_DATA.thirds.map(third => (THIRDS_DATA.burnt as Record<string, number>)[third]))
    expect(placed.map(one => one.at)).toEqual(THIRDS.map(thirdBurnt))
    expect(placed.map(one => [one.from, one.to])).toEqual([[0, 0.3333], [0.3333, 0.6667], [0.6667, 1]])
    // Each third follows the one before with no gap, and a jump lands inside its own stretch.
    for (const one of placed) expect(one.at > one.from && one.at < one.to, one.id).toBe(true)
  })

  it('says every point by an id a clip can be kept under', () => {
    for (const id of [...THIRDS, ...POINT_NAMES, 'min-25', 'min-0', 'min-1440', 'pct-0', 'pct-40', 'pct-100']) {
      expect(isJournalWord(id), id).toBe(true)
      expect(pointOfPlace(id), id).toBe(id)
      expect(placeOfPoint(id), id).toBe(id)
    }
    expect(placeOfPoint(null)).toBe(WHOLE_PLACE)
    expect(pointOfPlace(WHOLE_PLACE)).toBeNull()
    // A place this build does not know is the whole smoke's, and is never made a point.
    for (const place of ['porch', 'min-', 'min-x', 'pct-140', 'min-025', 'fourth', 'toString']) {
      expect(pointOfPlace(place), place).toBeNull()
      expect(pointPlaced(place, null), place).toBeNull()
      expect(pointSaid(place), place).toBeNull()
      expect(placeOfPoint(place), place).toBe(WHOLE_PLACE)
    }
  })
})

describe('where the band came off', () => {
  const SAID = DATA.bandsOff.said as Record<string, string[]>
  const off = (words: string, total: number | null = null): number | null => bandsOffAt(pointsOf(words, total))

  it('is said a few ways in each of the fourteen languages, each short enough to stand in a heading with its measure, with no colon and no comma', () => {
    expect(Object.keys(SAID)).toEqual(LOCALES)
    for (const locale of LOCALES) {
      expect(SAID[locale]!.length, locale).toBeGreaterThanOrEqual(1)
      for (const way of SAID[locale]!) {
        expect(way.trim(), locale).toBe(way)
        expect(way, locale).not.toMatch(/[:\uff1a]/)
        for (const join of DATA.joins) expect(way.includes(join), `${locale} ${way}`).toBe(false)
        expect(`${way}${DATA.joins[0]} ${percent(locale, 100)}`.length, `${locale} ${way}`).toBeLessThanOrEqual(THIRD_HEADING_MOST)
      }
    }
    expect(SAID['en']![0]).toBe('The band came off')
  })

  it('is read off a placed heading whose own words say so, in any of them whatever the hive speaks, by percent or by minutes', () => {
    expect(off('Robusto\n\nThe band came off, 60%:\nStrength: Full')).toBe(0.6)
    expect(off('Robusto\n\nthe  BAND came off, 60%:\nStrength: Full')).toBe(0.6)
    expect(off('Robusto\nBurn time: 80 min\n\nThe band came off, 20 min:\nStrength: Full', 80)).toBe(0.25)
    for (const hive of ['en', 'ja', 'ar']) {
      speak(hive)
      for (const locale of LOCALES) for (const way of SAID[locale]!) {
        const heading = `${way}${locale === 'ar' ? '\u060c' : ','} ${percent(locale, 40)}`
        expect(off(`Robusto\n\n${heading}:\nStrength: Full`), `${hive}: ${heading}`).toBe(0.4)
      }
    }
  })

  it('is the first place that says so; and nowhere for any other words, a bare measure, a third, or a heading nobody can place', () => {
    expect(off('Robusto\n\nBand off, 70%:\nDraw: Tight\n\nThe band came off, 50%:\nStrength: Full')).toBe(0.5)
    for (const words of [
      'Robusto\nBurn: Even', 'Robusto\n\n60%:\nStrength: Full', 'Robusto\n\nThe ash fell, 60%:\nStrength: Full',
      'Robusto\n\nThe band came off:\nStrength: Full', 'Robusto\n\nFirst third:\nStrength: Full', 'Robusto\n\nThe band came off early, 60%:\nStrength: Full',
    ]) expect(off(words), words).toBeNull()
    expect(bandsOffAt([])).toBeNull()
  })
})

describe('what a heading reads as is kept only while the hive says the same', () => {
  it('reads a heading the hive words its own way once the hive does, and no longer once it does not', () => {
    const words = 'Robusto\n\nMittendrin:\nStrength: Full'
    expect(pointsOf(words, null)).toHaveLength(0)
    speak('de', { 'journal.point.halfway': 'Mittendrin' })
    expect(pointsOf(words, null).map(point => point.id)).toEqual(['halfway'])
    speak('de')
    expect(pointsOf(words, null)).toHaveLength(0)
    // Read again and again, it is the very same answer.
    speak('en')
    const page = 'Robusto\n\nHalfway:\nStrength: Full\n\n25 min:\nBurn: Canoed'
    expect(pointsOf(page, null)).toEqual(pointsOf(page, null))
    expect(pointsOf(page, 50).map(point => point.at)).toEqual([0.5, 0.5])
    expect(pointsOf(page, 100).map(point => point.at)).toEqual([0.5, 0.25])
  })
})

describe('the words, in every language the journal speaks', () => {
  it('has the same words in all fourteen, none empty, each with the holes the English has', () => {
    expect(Object.keys(WORDS)).toEqual(LOCALES)
    const holes = (text: string): string[] => [...text.matchAll(/\{\w+\}/g)].map(one => one[0]).sort()
    for (const locale of LOCALES) {
      expect(Object.keys(WORDS[locale]!).sort(), locale).toEqual([...KEYS].sort())
      for (const key of KEYS) {
        expect(WORDS[locale]![key]!.trim(), `${locale} ${key}`).toBeTruthy()
        expect(holes(WORDS[locale]![key]!), `${locale} ${key}`).toEqual(holes(WORDS['en']![key]!))
      }
    }
    expect(WORDS['en']![MINUTES_KEY]).toBe('{minutes} min')
    expect(WORDS['en']![PERCENT_KEY]).toBe('{percent}%')
  })

  it('is gathered into what the hive is served', () => {
    for (const locale of LOCALES) for (const key of KEYS) expect(EVERY[locale]![key], `${locale} ${key}`).toBe(WORDS[locale]![key])
  })

  it('keeps each heading to 28 characters, with no colon and no comma in a name', () => {
    expect(THIRD_HEADING_MOST).toBe(28)
    for (const locale of LOCALES) {
      for (const key of NAMED_KEYS) {
        const heading = WORDS[locale]![key]!
        expect(heading.length, `${locale} ${heading}`).toBeLessThanOrEqual(28)
        expect(heading, locale).not.toMatch(/[:\uff1a,\uff0c\u3001\u060c%\d]/)
        expect(heading, locale).toBe(heading.trim())
      }
      // The longest a measure can say still leaves most of the line for a smoker's own word.
      for (const longest of [minutes(locale, 1440), percent(locale, 100)]) {
        expect(longest.length, `${locale} ${longest}`).toBeLessThanOrEqual(12)
        expect(longest, locale).not.toMatch(/[:\uff1a,\uff0c\u3001\u060c]/)
      }
    }
  })

  it('reads each named point back as itself, with either colon, however it is cased or spaced', () => {
    for (const locale of LOCALES) for (const id of POINT_NAMES) {
      const heading = WORDS[locale]![`journal.point.${id}`]!
      expect(pointOfLine(`${heading}:`, null)?.id, `${locale} ${heading}`).toBe(id)
      expect(pointOfLine(`  ${heading.toUpperCase()}\uff1a  `, null)?.id, `${locale} ${heading}`).toBe(id)
      expect(pointOfLine(`${heading.normalize('NFD')}:\r`, null)?.id, `${locale} ${heading}`).toBe(id)
      expect(pointOfLine(`${heading}:`, null)!.said, locale).toBe(heading)
      expect(pointOfLine(`${heading}:`, null)!.third, locale).toBeNull()
      // With anything after the colon, or no colon, it is a line like any other.
      expect(pointOfLine(`${heading}: yes`, null), locale).toBeNull()
      expect(pointOfLine(heading, null), locale).toBeNull()
      // And it is no third to a reader that knows only thirds.
      expect(thirdOfLine(`${heading}:`), `${locale} ${heading}`).toBeNull()
    }
  })

  it('reads each third back as itself, in every language, placed by its stretch', () => {
    for (const locale of LOCALES) for (const third of THIRDS) {
      const heading = THIRD_SAID[locale]![thirdHeadingKey(third)]!
      const point = pointOfLine(`${heading}:`, 45)
      expect(point, `${locale} ${heading}`).toEqual({ ...pointPlaced(third, null)!, said: heading })
      expect(point!.third).toBe(third)
    }
  })

  it('reads minutes and percent back in every language, each as its own id', () => {
    for (const locale of LOCALES) {
      for (const count of [0, 5, 25, 90, 1440]) {
        const heading = minutes(locale, count)
        expect(pointOfLine(`${heading}:`, null)?.id, `${locale} ${heading}`).toBe(`min-${count}`)
        expect(pointOfLine(` ${heading.toUpperCase()}\uff1a`, null)?.id, `${locale} ${heading}`).toBe(`min-${count}`)
        expect(pointOfLine(`${heading.replace(/\s+/g, '')}:`, null)?.id, `${locale} ${heading}`).toBe(`min-${count}`)
      }
      for (const count of [0, 5, 40, 100]) {
        const heading = percent(locale, count)
        expect(pointOfLine(`${heading}:`, null)?.id, `${locale} ${heading}`).toBe(`pct-${count}`)
        expect(pointOfLine(`${heading}:`, null)!.at, `${locale} ${heading}`).toBe(count / 100)
        expect(pointOfLine(`${heading.replace(/\s+/g, '')}:`, null)?.id, `${locale} ${heading}`).toBe(`pct-${count}`)
      }
    }
  })

  it('never says one point the way another point, a third or a measure is said, in any two languages', () => {
    const byFold = new Map<string, Set<string>>()
    const say = (way: string, id: string): void => { byFold.set(fold(way), (byFold.get(fold(way)) ?? new Set()).add(id)) }
    for (const locale of LOCALES) {
      for (const id of POINT_NAMES) say(WORDS[locale]![`journal.point.${id}`]!, id)
      for (const third of THIRDS) say(THIRD_SAID[locale]![thirdHeadingKey(third)]!, third)
      say(minutes(locale, 7), 'minutes')
      say(percent(locale, 7), 'percent')
    }
    for (const [way, ids] of byFold) expect([...ids], way).toHaveLength(1)
  })

  it('never matches the name of a part, in any language', () => {
    const partKeys = Object.keys(EVERY['en']!).filter(key => /\.part$/.test(key) || /^journal\.post\.aspect\.[a-z-]+$/.test(key))
    expect(partKeys.length).toBeGreaterThanOrEqual(15)
    expect(partKeys).toContain('journal.seal.burn.part')
    const parts = new Set(Object.values(EVERY).flatMap(words => partKeys.map(key => fold(words[key] ?? ''))).filter(Boolean))
    expect(parts.size).toBeGreaterThan(100)
    for (const locale of LOCALES) for (const key of NAMED_KEYS) {
      expect(parts.has(fold(WORDS[locale]![key]!)), `${locale} ${WORDS[locale]![key]}`).toBe(false)
    }
    // And no part's line is read as a point, however little it says: only a third's own heading is one.
    for (const part of parts) expect(pointOfLine(`${part}:`, null), part).toBeNull()
  })

  it('is written in the language the hive speaks, English where it speaks one the journal does not', () => {
    expect([...POINT_NAMES, 'min-25', 'pct-40', 'first'].map(pointSaid)).toEqual(['At the light', 'Halfway', 'The last of it', '25 min', '40%', 'First third'])
    speak('de')
    expect([...POINT_NAMES, 'min-25', 'pct-40', 'final'].map(pointSaid)).toEqual(['Beim Anz\u00fcnden', 'Zur H\u00e4lfte', 'Ganz zum Schluss', '25 Min.', '40 %', 'Letztes Drittel'])
    speak('tr')
    expect(pointSaid('pct-40')).toBe('%40')
    speak('ja')
    expect(pointSaid('min-25')).toBe('25\u5206')
    speak('pt-BR')
    expect(pointSaid('halfway')).toBe('Na metade')
    speak('xx')
    expect(pointSaid('last')).toBe('The last of it')
  })

  it('writes and reads the hive\u2019s own word for a point, and never one that could not be read back', () => {
    speak('en', { 'journal.point.halfway': 'The turn', 'journal.point.minutes': '{minutes} minutes in', 'journal.point.percent': '{percent}' })
    expect(pointSaid('halfway')).toBe('The turn')
    expect(pointOfLine('the turn:', null)?.id).toBe('halfway')
    expect(pointSaid('min-25')).toBe('25 minutes in')
    expect(pointOfLine('25 minutes in:', null)?.id).toBe('min-25')
    // What every language already says is still read.
    expect(pointOfLine('Halfway:', null)?.id).toBe('halfway')
    expect(pointOfLine('25 min:', null)?.id).toBe('min-25')
    // A wording that says only the number would make every number a heading: it is neither written nor read.
    expect(pointSaid('pct-40')).toBe('40%')
    expect(pointOfLine('40:', null)).toBeNull()
    // A wording another point is already said by is not written.
    speak('en', { 'journal.point.halfway': 'First third', 'journal.point.light': 'Burn: 10' })
    expect(pointSaid('halfway')).toBe('Halfway')
    expect(pointSaid('light')).toBe('At the light')
  })
})

describe('the line forms, row by row', () => {
  // One row of the grammar in four of the languages: the words are the fragment's own.
  for (const locale of ['en', 'es', 'ja', 'ar']) {
    const third = THIRD_SAID[locale]![thirdHeadingKey('second')]!
    const halfway = WORDS[locale]!['journal.point.halfway']!
    it(`${locale}: a named point, a measure in minutes, a measure in percent, and a name with a measure`, () => {
      expect(pointOfLine(`${third}:`, null)).toEqual({ id: 'second', from: 0.3333, to: 0.6667, at: 0.55, said: third, third: 'second' })
      expect(pointOfLine(`${halfway}:`, null)).toEqual({ id: 'halfway', from: 0.5, to: 0.5, at: 0.5, said: halfway, third: null })
      const timed = minutes(locale, 25)
      expect(pointOfLine(`${timed}:`, 50)).toEqual({ id: 'min-25', from: 0.5, to: 0.5, at: 0.5, said: timed, third: null })
      const part = percent(locale, 40)
      expect(pointOfLine(`${part}:`, 50)).toEqual({ id: 'pct-40', from: 0.4, to: 0.4, at: 0.4, said: part, third: null })
      for (const join of [',', '\uff0c', '\u3001', '\u060c']) {
        const own = `Retrohale${join} ${part}`
        expect(pointOfLine(`${own}:`, null), own).toEqual({ id: 'pct-40', from: 0.4, to: 0.4, at: 0.4, said: own, third: null })
        const ownTimed = `Retrohale${join}${timed}`
        expect(pointOfLine(`${ownTimed}\uff1a`, 100), ownTimed).toEqual({ id: 'min-25', from: 0.25, to: 0.25, at: 0.25, said: ownTimed, third: null })
      }
    })
  }

  it('places minutes against the burn time, and against a default where none is told', () => {
    expect(pointOfLine('25 min:', 50)!.at).toBe(0.5)
    expect(pointOfLine('25 min:', 100)!.at).toBe(0.25)
    // Past the total is the last of the smoke.
    expect(pointOfLine('70 min:', 50)!.at).toBe(1)
    // No burn time told: sixty minutes, or the heading's own where that is longer.
    expect(pointOfLine('15 min:', null)!.at).toBe(0.25)
    expect(pointOfLine('90 min:', null)!.at).toBe(1)
    expect(pointOfLine('15 min:', 0)!.at).toBe(0.25)
    expect(pointOfLine('15 min:', Number.NaN)!.at).toBe(0.25)
    // Together, the longest minutes heading is the end where no burn time is told.
    const words = 'Robusto\n\n45 min:\nBurn: Even\n\n90 min:\nBurn: Canoed'
    expect(pointsTotal(words, null)).toBe(90)
    expect(pointsOf(words, null).map(point => point.at)).toEqual([0.5, 1])
    expect(pointsTotal(words, 120)).toBe(120)
    expect(pointsOf(words, 120).map(point => point.at)).toEqual([0.375, 0.75])
    expect(pointsTotal('Robusto', null)).toBe(60)
    expect(pointOfLine('0 min:', null)!.at).toBe(0)
  })

  it('reads a number in any script, and a percent sign as any language writes it', () => {
    for (const line of ['40%:', '40 %:', '%40:', '\uff14\uff10\uff05\uff1a', '\u0664\u0660\u066a:', '\u0664\u0660%:', '\u096a\u0966%:', '040%:']) {
      expect(pointOfLine(line, null)?.id, line).toBe('pct-40')
    }
    for (const line of ['25 min:', '25min:', '25 MIN:', '25 Min.:', '\u0968\u096b \u092e\u093f\u0928\u091f:', '\u0662\u0665 \u062f\u0642\u064a\u0642\u0629:', '\uff12\uff15\u5206\uff1a', '25 \u5206\u949f:', '25\ubd84:']) {
      expect(pointOfLine(line, null)?.id, line).toBe('min-25')
    }
  })

  it('keeps a smoker\u2019s own word as written, and places it by its measure alone', () => {
    const band = pointOfLine('The band came off, 60%:', null)!
    expect(band).toEqual({ id: 'pct-60', from: 0.6, to: 0.6, at: 0.6, said: 'The band came off, 60%', third: null })
    // A name that is itself a point's word is placed by the measure, not the name.
    expect(pointOfLine('First third, 50%:', null)).toEqual({ id: 'pct-50', from: 0.5, to: 0.5, at: 0.5, said: 'First third, 50%', third: null })
    // The measure is what stands after the LAST comma.
    expect(pointOfLine('Sweet, then pepper, 10 min:', 100)!.id).toBe('min-10')
    expect(pointOfLine('Sweet, then pepper, 10 min:', 100)!.said).toBe('Sweet, then pepper, 10 min')
  })

  it('holds a heading to 28 characters', () => {
    const fits = `${'a'.repeat(23)}, 60%`
    expect(fits).toHaveLength(28)
    expect(pointOfLine(`${fits}:`, null)?.id).toBe('pct-60')
    expect(pointOfLine(`a${fits}:`, null)).toBeNull()
    expect(pointsOf(`Robusto\n\na${fits}:\nBurn: Canoed`, null)).toEqual([])
  })

  it('makes no point of a heading it cannot place, or of any other line', () => {
    for (const line of [
      'Retrohale:', 'Mouthfeel: Oily', 'Burn:', 'Burn: Canoed', 'Halfway', 'Halfway: yes', '25 min', '25 min: it turned', 'After 25 min it turned.',
      '40:', '%:', 'min:', ':', '', '140%:', '2000 min:', ', 40%:', ' , 40%:', 'Retrohale, soon:', 'Retrohale 40%:', '40% in:', '4 0%:', '-5%:', '2.5%:',
      'Lit at 10:30 after dinner', 'Notes:', 'First third',
    ]) expect(pointOfLine(line, null), JSON.stringify(line)).toBeNull()
    // Such a heading starts no section: what is under it stays where it stands.
    const words = 'Robusto\nBurn: Even\n\nRetrohale:\nBurn: Canoed\nMouthfeel: Oily'
    expect(pointsOf(words, null)).toEqual([])
    expect(pointText(words, null)).toBe(words)
    expect(editPoint(words, null, text => `${text}!`, null)).toBe(`${words}!`)
  })
})

describe('the points of an entry, as its words tell them', () => {
  it('finds every heading that can be placed, in the order written, each with its line', () => {
    expect(pointsOf(SMOKE, null)).toEqual([
      { id: 'first', from: 0, to: 0.3333, at: 0.2, said: 'First third', third: 'first', head: 6 },
      { id: 'min-25', from: 25 / 60, to: 25 / 60, at: 25 / 60, said: '25 min', third: null, head: 9 },
      { id: 'pct-60', from: 0.6, to: 0.6, at: 0.6, said: 'The band came off, 60%', third: null, head: 13 },
      { id: 'final', from: 0.6667, to: 1, at: 0.9, said: 'Final third', third: 'final', head: 16 },
    ])
    expect(pointsOf(SMOKE, 50)[1]!.at).toBe(0.5)
    expect(pointsOf(SMOKE.replace(/\n/g, '\r\n'), null)).toEqual(pointsOf(SMOKE, null))
  })

  it('is pure: the same words give the same frozen answer', () => {
    const once = pointsOf(SMOKE, 45)
    expect(pointsOf(SMOKE, 45)).toEqual(once)
    expect(Object.isFrozen(once)).toBe(true)
    for (const point of once) expect(Object.isFrozen(point)).toBe(true)
    expect(Object.isFrozen(pointOfLine('Halfway:', null))).toBe(true)
  })

  it('has none where no heading can be placed', () => {
    for (const words of ['', 'Robusto', 'Robusto\nBurn: Even\n\nA slow evening.', 'Notes:\nlovely', 'Retrohale:\nBurn: Canoed', 'First third: sweet']) {
      expect(pointsOf(words, null), JSON.stringify(words)).toEqual([])
      expect(pointsTold(words, null), JSON.stringify(words)).toEqual([])
      expect(pointText(words, null)).toBe(words)
      expect(pointText(words, 'first')).toBe('')
      expect(pointAt(words, words.length)).toBeNull()
      expect(pointSpan(words, 0)).toEqual({ point: null, from: 0, to: words.length })
    }
  })

  it('gives each point its own words, and the whole smoke everything before the first heading', () => {
    expect(pointText(SMOKE, null)).toBe('Padr\u00f3n 1964\n\nWrapper: Maduro\nBurn: Even\nStrength: Medium')
    expect(pointText(SMOKE, 'first')).toBe('Flavour: Cedar, Black pepper')
    expect(pointText(SMOKE, 'min-25')).toBe('Burn: Canoed\nIt ran down one side while I was talking.')
    expect(pointText(SMOKE, 'pct-60')).toBe('Strength: Full')
    expect(pointText(SMOKE, 'final')).toBe('Flavour: Leather\nIt got hot near the end.')
    expect(pointText(SMOKE, 'second')).toBe('')
    // Nothing in the words is in no section: every line that is not blank is a heading or in one point's words.
    const kept = [null, 'first', 'min-25', 'pct-60', 'final'].flatMap(point => pointText(SMOKE, point).split('\n'))
    for (const line of SMOKE.split('\n')) if (line.trim() && !pointOfLine(line, null)) expect(kept, line).toContain(line)
    // The same heading twice reads as one point.
    const twice = 'Robusto\n\n25 min:\nBurn: Canoed\n\nHalfway:\nDraw: Tight\n\n25 min:\nIt went out.'
    expect(pointText(twice, 'min-25')).toBe('Burn: Canoed\nIt went out.')
    expect(pointsOf(twice, null).map(point => [point.id, point.head])).toEqual([['min-25', 2], ['halfway', 5], ['min-25', 8]])
    expect(pointsTold(twice, null).map(point => [point.id, point.head])).toEqual([['min-25', 2], ['halfway', 5]])
  })

  it('knows which point a place in the words is in', () => {
    const at = (text: string): number => SMOKE.indexOf(text)
    expect(pointAt(SMOKE, 0)).toBeNull()
    expect(pointAt(SMOKE, at('Strength: Medium'))).toBeNull()
    expect(pointAt(SMOKE, at('First third:'))).toBe('first')
    expect(pointAt(SMOKE, at('Cedar'))).toBe('first')
    expect(pointAt(SMOKE, at('It ran'))).toBe('min-25')
    expect(pointAt(SMOKE, at('Strength: Full'))).toBe('pct-60')
    expect(pointAt(SMOKE, SMOKE.length + 50)).toBe('final')
    const span = pointSpan(SMOKE, at('It ran'))
    expect(span.point).toBe('min-25')
    expect(SMOKE.slice(span.from, span.to)).toBe('Burn: Canoed\nIt ran down one side while I was talking.\n')
  })

  it('never takes a heading for the cigar\u2019s name', () => {
    expect(pointTitleOf(SMOKE)).toBe('Padr\u00f3n 1964')
    expect(pointTitleOf('\n25 min:\nBurn: Canoed')).toBe('Burn: Canoed')
    expect(pointTitleOf('Halfway:\n\nRobusto')).toBe('Robusto')
    expect(pointTitleOf('Retrohale:\nRobusto')).toBe('Retrohale:')
    expect(pointTitleOf('')).toBe('')
  })

  it('orders points as they are smoked: by where each starts, the wider stretch first, then the order written', () => {
    const words = 'Robusto\n\nFinal third:\nBurn: Hot\n\n50%:\nDraw: Tight\n\nHalfway:\nDraw: Open\n\nAt the light:\nDraw: Firm\n\nFirst third:\nBurn: Even'
    expect(pointsSmoked(pointsOf(words, null)).map(point => point.id)).toEqual(['first', 'light', 'pct-50', 'halfway', 'final'])
    expect(pointsTold(words, null).map(point => point.id)).toEqual(['first', 'light', 'pct-50', 'halfway', 'final'])
  })

  it('counts a point that holds only a clip, and leaves a place it cannot read with the whole smoke', () => {
    const clips = { 'min-25': ['a'], halfway: ['b'], porch: ['c'], whole: ['d'], second: [], final: ['e'] }
    expect(pointsTold('Robusto', 50, clips)).toEqual([
      { ...pointPlaced('min-25', 50)!, head: -1 }, { ...pointPlaced('halfway', 50)!, head: -1 }, { ...pointPlaced('final', 50)!, head: -1 },
    ])
    // A heading with nothing under it is told only where a clip is kept under it.
    const bare = 'Robusto\n\n25 min:\n\nHalfway:\n'
    expect(pointsTold(bare, 50)).toEqual([])
    expect(pointsTold(bare, 50, { 'min-25': ['a'] }).map(point => [point.id, point.head])).toEqual([['min-25', 2]])
  })
})

describe('writing at one point', () => {
  const add = (text: string): string => `${text}${text ? '\n' : ''}Burn: Canoed`

  it('with no heading, an edit of the whole smoke is the edit, exactly', () => {
    for (const words of ['', 'Robusto', 'Robusto\r\nBurn: Even\r\n', 'Retrohale:\nBurn: Canoed', '\n\n']) {
      expect(editPoint(words, null, add, null), JSON.stringify(words)).toBe(add(words))
      expect(editPoint(words, null, () => '', 45)).toBe('')
    }
  })

  it('writes a point\u2019s heading with its first words, where it falls in the order smoked', () => {
    const halfway = editPoint(SMOKE, 'halfway', add, null)
    expect(halfway).toBe(SMOKE.replace('The band came off, 60%:', 'Halfway:\nBurn: Canoed\n\nThe band came off, 60%:'))
    const light = editPoint(SMOKE, 'light', add, null)
    expect(light).toBe(SMOKE.replace('25 min:', 'At the light:\nBurn: Canoed\n\n25 min:'))
    const last = editPoint(SMOKE, 'last', add, null)
    expect(last).toBe(`${SMOKE}\n\nThe last of it:\nBurn: Canoed`)
    const second = editPoint(SMOKE, 'second', add, null)
    expect(second).toBe(SMOKE.replace('25 min:', 'Second third:\nBurn: Canoed\n\n25 min:'))
    // The burn time moves a minutes point, and so where a new heading falls against it.
    expect(editPoint(SMOKE, 'second', add, 100)).toBe(SMOKE.replace('The band came off, 60%:', 'Second third:\nBurn: Canoed\n\nThe band came off, 60%:'))
    // An empty page keeps its first line for the cigar's name.
    expect(editPoint('', 'min-25', add, null)).toBe('\n25 min:\nBurn: Canoed')
    expect(editPoint('Robusto', 'pct-40', add, null)).toBe('Robusto\n\n40%:\nBurn: Canoed')
    speak('de')
    expect(editPoint('Robusto', 'min-25', add, null)).toBe('Robusto\n\n25 Min.:\nBurn: Canoed')
  })

  it('changes one point\u2019s words and leaves every other letter as it was', () => {
    const now = editPoint(SMOKE, 'min-25', text => text.replace('Canoed', 'Wavy'), null)
    expect(now).toBe(SMOKE.replace('Burn: Canoed', 'Burn: Wavy'))
    expect(editPoint(SMOKE, 'pct-60', text => `${text}\nIt came off clean.`, null)).toBe(SMOKE.replace('Strength: Full', 'Strength: Full\nIt came off clean.'))
    expect(editPoint(SMOKE, null, text => text.replace('Even', 'Wavy'), null)).toBe(SMOKE.replace('Burn: Even', 'Burn: Wavy'))
    expect(editPoint(SMOKE, 'min-25', text => text, null)).toBe(SMOKE)
    // A point that is not in the words, given nothing, writes nothing.
    expect(editPoint(SMOKE, 'halfway', () => '', null)).toBe(SMOKE)
    expect(editPoint(SMOKE, 'halfway', () => ' \n ', null)).toBe(SMOKE)
    // An id that is no point changes nothing.
    expect(editPoint(SMOKE, 'porch', add, null)).toBe(SMOKE)
  })

  it('takes a heading out with its last words, and never one that had none', () => {
    expect(editPoint(SMOKE, 'pct-60', () => '', null)).toBe(SMOKE.replace('The band came off, 60%:\nStrength: Full\n\n', ''))
    expect(editPoint(SMOKE, 'final', () => '', null)).toBe(SMOKE.slice(0, SMOKE.indexOf('\n\nFinal third:')))
    const bare = 'Robusto\n\n25 min:\n\nFinal third:\nBurn: Hot'
    expect(editPoint(bare, 'min-25', () => '', null)).toBe(bare)
    expect(editPoint(bare, 'min-25', add, null)).toBe('Robusto\n\n25 min:\nBurn: Canoed\n\nFinal third:\nBurn: Hot')
  })

  it('round trips: a point added and taken out again leaves the words byte for byte', () => {
    const pages = [
      '', 'Robusto', 'Robusto\n\nWrapper: Maduro\nBurn: Even', SMOKE, 'Robusto\n\nWrapper: Maduro\n\nFinal third:\nFlavour: Leather',
      'Robusto\n\nRetrohale:\nMouthfeel: Oily\n\n80%:\nBurn: Hot', '\n25 min:\nBurn: Even',
    ]
    for (const words of pages) for (const total of [null, 45]) for (const id of [...THIRDS, ...POINT_NAMES, 'min-25', 'min-40', 'pct-40', 'pct-95']) {
      if (pointsOf(words, total).some(point => point.id === id)) continue
      const added = editPoint(words, id, () => 'Draw: Snug\nIt ran so.', total)
      expect(added, `${id} in ${JSON.stringify(words)}`).not.toBe(words)
      expect(pointText(added, id)).toBe('Draw: Snug\nIt ran so.')
      expect(pointsOf(added, total).filter(point => point.id === id)).toHaveLength(1)
      // Exactly one heading and the lines typed: every other line is as it was, in its order.
      const before = words.split('\n').filter(line => line.trim()), now = added.split('\n').filter(line => line.trim())
      expect(now.filter(line => !['Draw: Snug', 'It ran so.', `${pointSaid(id)}:`].includes(line))).toEqual(before)
      expect(now).toHaveLength(before.length + 3)
      expect(editPoint(added, id, () => '', total), `${id} in ${JSON.stringify(words)}`).toBe(words)
    }
  })

  it('for words told in thirds alone, is the thirds\u2019 own edit, letter for letter', () => {
    const pages = [
      '', 'Robusto', 'Robusto\n\nWrapper: Maduro', 'Robusto\n\nFirst third:\nFlavour: Cedar\n\nFinal third:\nFlavour: Leather\nIt got hot.',
      'Robusto\nFinal third:\nBurn: Hot', 'First third:\n\nSecond third:\nBurn: Even\n\n\nFirst third:\nDraw: Open\n', 'Robusto\n\nSecond third:\n',
      'Robusto\r\n\r\nFinal third:\r\nBurn: Hot\r\n',
    ]
    const edits: ((text: string) => string)[] = [
      text => text, () => '', add, text => `${text}\n\nA slow evening.`, text => text.toUpperCase(), text => text.replace(/Burn: \w+/, ''), () => '\n\n', text => `\n${text}\n\n`,
    ]
    for (const words of pages) for (const third of [null, ...THIRDS]) for (const [at, edit] of edits.entries()) {
      expect(editPoint(words, third, edit, null), `${third} edit ${at} of ${JSON.stringify(words)}`).toBe(editThird(words, third, edit))
    }
  })

  it('a press to write at a point writes its heading once, where it falls, and puts the caret under it', () => {
    const opened = openPoint(SMOKE, 'halfway', 0, null)
    expect(opened.wrote).toBe(true)
    expect(opened.text).toBe(SMOKE.replace('The band came off, 60%:', 'Halfway:\n\n\nThe band came off, 60%:'))
    expect(opened.text.slice(0, opened.caret).endsWith('Halfway:\n')).toBe(true)
    expect(opened.text[opened.caret]).toBe('\n')
    // One heading, and every other letter as it was.
    expect(opened.text.split('\n').filter(line => line.trim())).toEqual([...SMOKE.split('\n').filter(line => line.trim()).slice(0, 9), 'Halfway:', ...SMOKE.split('\n').filter(line => line.trim()).slice(9)])
    // Where it stands already the words are not touched, and the caret goes to the end of its words.
    const there = openPoint(SMOKE, 'min-25', 0, null)
    expect([there.text, there.wrote]).toEqual([SMOKE, false])
    expect(SMOKE.slice(0, there.caret).endsWith('while I was talking.')).toBe(true)
    // At the end of the page, and on an empty one.
    expect(openPoint('Robusto', 'pct-40', 0, null)).toEqual({ text: 'Robusto\n\n40%:\n', caret: 14, wrote: true })
    expect(openPoint('', 'first', 0, null)).toEqual({ text: '\nFirst third:\n', caret: 14, wrote: true })
    expect(openPoint(SMOKE, 'porch', 7, null)).toEqual({ text: SMOKE, caret: 7, wrote: false })
    // Done takes back a heading the press wrote and nobody wrote under, and no other.
    expect(tidyPoints(opened.text, ['halfway'])).toBe(SMOKE)
    expect(tidyPoints(openPoint('Robusto', 'pct-40', 0, null).text, ['pct-40'])).toBe('Robusto')
    expect(tidyPoints(opened.text, ['halfway'], { halfway: ['clip'] })).toBe(opened.text)
    expect(tidyPoints(opened.text, [])).toBe(opened.text)
    expect(tidyPoints('Robusto\n\n25 min:\n', ['halfway'])).toBe('Robusto\n\n25 min:\n')
    expect(tidyPoints(SMOKE, ['first', 'min-25', 'pct-60', 'final'])).toBe(SMOKE)
  })
})

describe('the writer\u2019s rule: what a place is written as', () => {
  it('is the named point the writer picked, where the place is within the snap of it', () => {
    expect(headingFor(0.5, { minutes: 60, named: 'halfway' })).toEqual({ id: 'halfway', said: 'Halfway' })
    expect(headingFor(0.53, { minutes: 60, named: 'halfway' })).toEqual({ id: 'halfway', said: 'Halfway' })
    expect(headingFor(0.6, { minutes: 60, named: 'halfway' })).toEqual({ id: 'min-35', said: '35 min' })
    // A third is its whole stretch, and the snap beyond either end.
    expect(headingFor(0.4, { minutes: null, named: 'second' })).toEqual({ id: 'second', said: 'Second third' })
    expect(headingFor(0.7, { minutes: null, named: 'second' })).toEqual({ id: 'second', said: 'Second third' })
    expect(headingFor(0.75, { minutes: null, named: 'second' })).toEqual({ id: 'pct-75', said: '75%' })
    expect(headingFor(0, { minutes: null, named: 'light' })).toEqual({ id: 'light', said: 'At the light' })
    // What is picked must be a name: a measure or an unknown word is not snapped to.
    expect(headingFor(0.5, { minutes: null, named: 'pct-50' })).toEqual({ id: 'pct-50', said: '50%' })
    expect(headingFor(0.5, { minutes: null, named: 'porch' })).toEqual({ id: 'pct-50', said: '50%' })
  })

  it('is minutes rounded to five where the burn time or a running clock is known, else percent rounded to five', () => {
    expect(headingFor(0.42, { minutes: 60 })).toEqual({ id: 'min-25', said: '25 min' })
    expect(headingFor(0.42, { minutes: 90 })).toEqual({ id: 'min-40', said: '40 min' })
    expect(headingFor(0.42, { minutes: null })).toEqual({ id: 'pct-40', said: '40%' })
    expect(headingFor(0.42, { minutes: 0 })).toEqual({ id: 'pct-40', said: '40%' })
    expect(headingFor(0.38, { minutes: null })).toEqual({ id: 'pct-40', said: '40%' })
    expect(headingFor(-3, { minutes: null })).toEqual({ id: 'pct-0', said: '0%' })
    expect(headingFor(7, { minutes: 45 })).toEqual({ id: 'min-45', said: '45 min' })
    expect(headingFor(Number.NaN, { minutes: null })).toEqual({ id: 'pct-0', said: '0%' })
  })

  it('is said in the hive\u2019s language, and reads back as the same point in every one', () => {
    for (const locale of LOCALES) {
      speak(locale)
      for (const how of [{ minutes: 60 }, { minutes: null }, { minutes: 45, named: 'halfway' }, { minutes: null, named: 'final' }]) {
        for (const t of [0, 0.2, 0.42, 0.5, 0.9, 1]) {
          const { id, said } = headingFor(t, how)
          expect(said.length, `${locale} ${said}`).toBeLessThanOrEqual(28)
          expect(pointOfLine(`${said}:`, how.minutes)?.id, `${locale} ${said}`).toBe(id)
          expect(pointSaid(id), `${locale} ${id}`).toBe(said)
          // Written into an entry, it is that point, with those words under it.
          const words = editPoint('Robusto', id, () => 'Burn: Canoed', how.minutes)
          expect(words, locale).toBe(`Robusto\n\n${said}:\nBurn: Canoed`)
          expect(pointsOf(words, how.minutes).map(point => point.id), locale).toEqual([id])
        }
      }
    }
    speak('ja')
    expect(headingFor(0.42, { minutes: 60 })).toEqual({ id: 'min-25', said: '25\u5206' })
    expect(headingFor(0.5, { minutes: null, named: 'halfway' })).toEqual({ id: 'halfway', said: '\u534a\u3070' })
  })
})

describe('what a reader from before this build makes of it', () => {
  it('a reader that knows only thirds keeps every line: a measure\u2019s heading is prose, and what is under it joins the section before', () => {
    expect(thirdOfLine('25 min:')).toBeNull()
    expect(thirdOfLine('The band came off, 60%:')).toBeNull()
    expect(thirdOfLine('Halfway:')).toBeNull()
    const [whole, first, final, ...more] = pageThirds(SMOKE, PARTS)
    expect(more).toEqual([])
    expect([whole!.third, first!.third, final!.third]).toEqual([null, 'first', 'final'])
    // Under the first third it reads its own flavour, then both later headings as written, and their changes as answers.
    expect(first!.lines).toEqual([
      { kind: 'part', part: 'Flavour', name: 'flavour', answers: ['Cedar', 'Black pepper'] },
      { kind: 'prose', text: '25 min:' },
      { kind: 'part', part: 'Burn', name: 'burn', answers: ['Canoed'] },
      { kind: 'prose', text: 'It ran down one side while I was talking.' },
      { kind: 'prose', text: 'The band came off, 60%:' },
      { kind: 'part', part: 'Strength', name: 'strength', answers: ['Full'] },
    ])
    expect(thirdText(SMOKE, 'final')).toBe('Flavour: Leather\nIt got hot near the end.')
    // Nothing is lost: every line of the words that is not blank is in what it reads.
    const read = [null, ...THIRDS].flatMap(third => thirdText(SMOKE, third).split('\n'))
    for (const line of SMOKE.split('\n')) if (line.trim() && !thirdOfLine(line)) expect(read, line).toContain(line)
    // A clip under a measure's place is shown with the whole smoke.
    for (const place of ['min-25', 'pct-60', 'halfway', 'light', 'last']) expect(thirdOfPlace(place), place).toBeNull()
  })

  it('a reader from before thirds tells it as one smoke: every change joins the whole smoke\u2019s answers, and the first line is still the name', () => {
    const known = (word: string): boolean => PARTS.some(part => part.name === word)
    const reading = readPage(SMOKE, { known })
    expect(reading.named).toBe('Padr\u00f3n 1964')
    expect(reading.aspects).toEqual({
      wrapper: ['Maduro'], burn: ['Even', 'Canoed'], strength: ['Medium', 'Full'], flavour: ['Cedar', 'Black pepper', 'Leather'],
    })
    // And the page as it stood before thirds: each heading a line as written, never the cigar's name.
    const texts = pageLines(SMOKE.replace('First third:', 'Halfway:').replace('Final third:', 'The last of it:'), PARTS)
    expect(texts[0]).toEqual({ kind: 'name', text: 'Padr\u00f3n 1964' })
    for (const heading of ['Halfway:', '25 min:', 'The band came off, 60%:', 'The last of it:']) {
      expect(texts.some(line => line.kind === 'prose' && line.text.split('\n').includes(heading)), heading).toBe(true)
    }
  })

  it('an own word, a part nobody ships and an answer nobody knows are all still in the words, where they were written', () => {
    const words = 'Robusto\n\nRetrohale, 40%:\nMouthfeel: Oily\nBurn: Sideways like a canoe\n\nRetrohale:\nIt stung.'
    expect(pointsOf(words, null).map(point => [point.id, point.said])).toEqual([['pct-40', 'Retrohale, 40%']])
    expect(pointText(words, 'pct-40')).toBe('Mouthfeel: Oily\nBurn: Sideways like a canoe\n\nRetrohale:\nIt stung.')
    expect(pointText(words, null)).toBe('Robusto')
  })
})
