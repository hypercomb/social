// revolucionstyle.com/journal/thirds/page-thirds.spec.ts
//
// A smoke told in thirds, as text (D-55): the headings in every language,
// what each third says, writing into one third and leaving the others as they
// are, the editor's Thirds button and what Done takes back, and one smoke
// again. What protects every entry already written is in unsplit-rule.spec.ts.

import { afterEach, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { unwriteAspect, writeAspect } from '../../decor/kit/decor.js'
import GATHERED from '../words/journal-words.gathered.json'
import {
  THIRDS, THIRD_CHANGES, THIRD_CLIPS, THIRD_HEADING_MOST, THIRD_WORD, WHOLE_PLACE,
  changesInThirds, editThird, isThird, oneSmoke, oneSmokeClips, openThirds, placeOfThird, splitOf, thirdAt, thirdBurnt,
  thirdHeading, thirdHeadingKey, thirdInSight, thirdOfLine, thirdOfPlace, thirdShort, thirdShortKey, thirdSpan, thirdText,
  thirdsHeaded, thirdsUnion, tidyThirds, titleOf,
  type ThirdPart,
} from './page-thirds.js'
import FRAGMENT from './words/words.json'

const WORDS = FRAGMENT as Record<string, Record<string, string>>
const EVERY = GATHERED as unknown as Record<string, Record<string, string>>
const LOCALES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it']
const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()

const g = globalThis as { ioc?: unknown }
const was = g.ioc
afterEach(() => { g.ioc = was })
/** A hive that speaks `locale`, and has its own word for the keys in `own`. */
const speak = (locale: string, own: Record<string, string> = {}): void => {
  const held: Record<string, unknown> = { [I18N_IOC_KEY]: { locale, t: (key: string) => own[key] ?? key } }
  g.ioc = { get: (key: string) => held[key] }
}

const PARTS: ThirdPart[] = [
  { name: 'cigar', ways: ['Cigar'], names: true },
  { name: 'wrapper', ways: ['Wrapper'] },
  { name: 'strength', ways: ['Strength', 'St\u00e4rke'] },
  { name: 'flavour', ways: ['Flavour'] },
  { name: 'burn', ways: ['Burn'] },
]

const SPLIT = [
  'Padr\u00f3n 1964',
  '',
  'Wrapper: Maduro',
  '',
  'First third:',
  'Flavour: Cedar, Black pepper',
  '',
  'Final third:',
  'Flavour: Leather',
  'It got hot near the end.',
].join('\n')

describe('the data a third is told by', () => {
  it('names three thirds in the order they are smoked, and how far the cigar has burned at each', () => {
    expect(THIRDS).toEqual(['first', 'second', 'final'])
    expect(THIRDS.map(thirdBurnt)).toEqual([0.2, 0.55, 0.9])
    expect(thirdBurnt(null)).toBeNull()
    expect(thirdBurnt('fourth')).toBeNull()
    expect(WHOLE_PLACE).toBe('whole')
    expect(THIRD_CLIPS).toEqual(['video', 'audio'])
  })
  it('lets four parts change from third to third, and every other belong to the whole smoke', () => {
    expect(THIRD_CHANGES).toEqual(['flavour', 'strength', 'draw', 'burn'])
    expect(changesInThirds('burn')).toBe(true)
    for (const whole of ['wrapper', 'vitola', 'pairing', 'cut', 'light', 'moment', 'timepiece', 'cigar']) expect(changesInThirds(whole), whole).toBe(false)
  })
  it('reads a place it does not know as the whole smoke', () => {
    expect(thirdOfPlace('second')).toBe('second')
    expect(thirdOfPlace('whole')).toBeNull()
    expect(thirdOfPlace('fourth')).toBeNull()
    expect(placeOfThird(null)).toBe('whole')
    expect(placeOfThird('final')).toBe('final')
    expect(isThird('whole')).toBe(false)
  })
})

describe('the headings, in every language the journal speaks', () => {
  const keys = [...THIRDS.map(thirdHeadingKey), ...[null, ...THIRDS].map(thirdShortKey)]

  it('has the same words in all fourteen, none empty', () => {
    expect(Object.keys(WORDS)).toEqual(LOCALES)
    for (const locale of LOCALES) {
      expect(Object.keys(WORDS[locale]!).sort(), locale).toEqual([...keys].sort())
      for (const key of keys) expect(WORDS[locale]![key]!.trim(), `${locale} ${key}`).toBeTruthy()
    }
    expect(thirdHeadingKey('first')).toBe(`journal.choice.${THIRD_WORD}.first`)
  })

  it('keeps each heading to 28 characters, with no colon in it', () => {
    expect(THIRD_HEADING_MOST).toBe(28)
    for (const locale of LOCALES) for (const third of THIRDS) {
      const heading = WORDS[locale]![thirdHeadingKey(third)]!
      expect(heading.length, `${locale} ${heading}`).toBeLessThanOrEqual(THIRD_HEADING_MOST)
      expect(heading, locale).not.toMatch(/[:\uff1a,\uff0c\u3001]/)
      expect(heading, locale).toBe(heading.trim())
    }
  })

  it('reads each back as its third, with either colon, however it is cased or spaced', () => {
    for (const locale of LOCALES) for (const third of THIRDS) {
      const heading = WORDS[locale]![thirdHeadingKey(third)]!
      expect(thirdOfLine(`${heading}:`), `${locale} ${heading}`).toBe(third)
      expect(thirdOfLine(`  ${heading.toUpperCase()}\uff1a  `), `${locale} ${heading}`).toBe(third)
      expect(thirdOfLine(`${heading.normalize('NFD')}:\r`), `${locale} ${heading}`).toBe(third)
      // With anything after the colon it is a line like any other.
      expect(thirdOfLine(`${heading}: yes`), locale).toBeNull()
      expect(thirdOfLine(heading), locale).toBeNull()
    }
    expect(thirdOfLine('primer  tercio:')).toBe('first')
    expect(thirdOfLine('Ultimo terco:')).toBe('final')
  })

  it('never says one third the way another is said, in any two languages', () => {
    const said = LOCALES.flatMap(locale => THIRDS.map(third => `${third} ${fold(WORDS[locale]![thirdHeadingKey(third)]!)}`))
    const byFold = new Map<string, Set<string>>()
    for (const one of said) {
      const [third, ...rest] = one.split(' ')
      const way = rest.join(' ')
      byFold.set(way, (byFold.get(way) ?? new Set()).add(third!))
    }
    for (const [way, thirds] of byFold) expect([...thirds], way).toHaveLength(1)
  })

  it('never matches the name of a part, in any language', () => {
    const partKeys = Object.keys(EVERY['en']!).filter(key => /\.part$/.test(key) || /^journal\.post\.aspect\.[a-z-]+$/.test(key))
    expect(partKeys.length).toBeGreaterThanOrEqual(15)
    expect(partKeys).toContain('journal.seal.burn.part')
    const parts = new Set(Object.values(EVERY).flatMap(words => partKeys.map(key => fold(words[key] ?? ''))).filter(Boolean))
    expect(parts.size).toBeGreaterThan(100)
    for (const locale of LOCALES) for (const third of THIRDS) {
      const heading = WORDS[locale]![thirdHeadingKey(third)]!
      expect(parts.has(fold(heading)), `${locale} ${heading}`).toBe(false)
    }
    // And no part's line is read as a heading, however little it says.
    for (const part of parts) expect(thirdOfLine(`${part}:`), part).toBeNull()
  })

  it('is written in the language the hive speaks, English where it speaks one the journal does not', () => {
    expect(thirdHeading('first')).toBe('First third')
    speak('de')
    expect(THIRDS.map(thirdHeading)).toEqual(['Erstes Drittel', 'Zweites Drittel', 'Letztes Drittel'])
    expect([null, ...THIRDS].map(thirdShort)).toEqual(['Ganz', 'Erstes', 'Zweites', 'Letztes'])
    speak('pt-BR')
    expect(thirdHeading('final')).toBe('\u00daltimo ter\u00e7o')
    speak('xx')
    expect(thirdHeading('second')).toBe('Second third')
    expect(thirdShort(null)).toBe('Whole')
  })

  it('writes and reads the hive\u2019s own word for a third, unless it could not be read back', () => {
    speak('en', { [thirdHeadingKey('first')]: 'The opening' })
    expect(thirdHeading('first')).toBe('The opening')
    expect(thirdOfLine('the opening:')).toBe('first')
    expect(thirdOfLine('First third:')).toBe('first')
    // Too long to be a heading, or a line that would open a part: the journal's own word is written.
    speak('en', { [thirdHeadingKey('first')]: 'The very first third of the whole smoke' })
    expect(thirdHeading('first')).toBe('First third')
    speak('en', { [thirdHeadingKey('first')]: 'Opening: one' })
    expect(thirdHeading('first')).toBe('First third')
  })
})

describe('what each third says', () => {
  it('finds the thirds whose heading stands, and the ones that have something', () => {
    expect(thirdsHeaded(SPLIT)).toEqual(['first', 'final'])
    expect(splitOf(SPLIT)).toEqual(['first', 'final'])
    expect(thirdsHeaded('Robusto\n\nSecond third:\n\nFirst third:\n')).toEqual(['first', 'second'])
    // A heading with nothing under it is no third.
    expect(splitOf('Robusto\n\nSecond third:\n\nFirst third:\n')).toEqual([])
    expect(splitOf('Robusto\nBurn: Even')).toEqual([])
    expect(thirdsHeaded('')).toEqual([])
  })

  it('has a third that holds only a clip (ruling 2)', () => {
    expect(splitOf('Robusto', { final: ['a clip'] })).toEqual(['final'])
    expect(splitOf('', { final: ['a clip'], first: [], whole: ['another'] })).toEqual(['final'])
    expect(splitOf(SPLIT, { second: ['a clip'] })).toEqual(['first', 'second', 'final'])
    // A place nobody knows is the whole smoke's, and makes no third.
    expect(splitOf('Robusto', { fourth: ['a clip'] })).toEqual([])
    expect(splitOf('Robusto', undefined)).toEqual([])
  })

  it('gives each third its own words, and the whole smoke everything before the first heading', () => {
    expect(thirdText(SPLIT, null)).toBe('Padr\u00f3n 1964\n\nWrapper: Maduro')
    expect(thirdText(SPLIT, 'first')).toBe('Flavour: Cedar, Black pepper')
    expect(thirdText(SPLIT, 'second')).toBe('')
    expect(thirdText(SPLIT, 'final')).toBe('Flavour: Leather\nIt got hot near the end.')
    expect(thirdText('First third:\nBurn: Even', null)).toBe('')
    expect(thirdText(SPLIT, 'fourth')).toBe('Padr\u00f3n 1964\n\nWrapper: Maduro')
  })

  it('reads the same heading twice as one third', () => {
    const twice = 'Robusto\n\nFirst third:\nFlavour: Cedar\n\nFinal third:\nBurn: Even\n\nFirst third:\nSweet at the start.'
    expect(thirdsHeaded(twice)).toEqual(['first', 'final'])
    expect(thirdText(twice, 'first')).toBe('Flavour: Cedar\nSweet at the start.')
  })

  it('reads words kept with carriage returns', () => {
    const kept = 'Robusto\r\n\r\nFirst third:\r\nFlavour: Cedar\r\n'
    expect(splitOf(kept)).toEqual(['first'])
    expect(thirdText(kept, 'first')).toBe('Flavour: Cedar')
    expect(thirdText(kept, null)).toBe('Robusto')
  })

  it('knows which third a place in the words is in', () => {
    const at = (line: string): number => SPLIT.indexOf(line) + 2
    expect(thirdAt(SPLIT, 0)).toBeNull()
    expect(thirdAt(SPLIT, at('Wrapper'))).toBeNull()
    expect(thirdAt(SPLIT, at('First third:'))).toBe('first')
    expect(thirdAt(SPLIT, at('Flavour: Cedar'))).toBe('first')
    expect(thirdAt(SPLIT, SPLIT.length)).toBe('final')
    const span = thirdSpan(SPLIT, at('Flavour: Cedar'))
    expect(span.third).toBe('first')
    expect(SPLIT.slice(span.from, span.to)).toBe('Flavour: Cedar, Black pepper\n')
    const last = thirdSpan(SPLIT, SPLIT.length)
    expect(SPLIT.slice(last.from, last.to)).toBe('Flavour: Leather\nIt got hot near the end.')
    expect(thirdSpan('Robusto\nFirst third:', 12)).toEqual({ third: 'first', from: 20, to: 20 })
    expect(thirdSpan('Robusto\nBurn:', 3)).toEqual({ third: null, from: 0, to: 13 })
  })

  it('takes an entry\u2019s title from its first line that is no heading (ruling 11)', () => {
    expect(titleOf(SPLIT)).toBe('Padr\u00f3n 1964')
    expect(titleOf('\n\n  First third:\n  Cedar and pepper  \nSecond third:\n')).toBe('Cedar and pepper')
    expect(titleOf('First third:\n\nFinal third:\n')).toBe('')
    expect(titleOf('')).toBe('')
    expect(titleOf('  Robusto  \nmore')).toBe('Robusto')
    expect(titleOf('Burn: Even')).toBe('Burn: Even')
  })
})

describe('writing in one third', () => {
  const say = (part: string, answer: string) => (text: string): string => writeAspect(text, part, answer, false)
  const unsay = (part: string, answer: string) => (text: string): string => unwriteAspect(text, part, answer, false)

  it('writes a third\u2019s heading with its first words, at the end or before a later third', () => {
    const first = editThird('Padr\u00f3n 1964\nWrapper: Maduro', 'first', say('Flavour', 'Cedar'))
    expect(first).toBe('Padr\u00f3n 1964\nWrapper: Maduro\n\nFirst third:\nFlavour: Cedar')
    const final = editThird(first, 'final', say('Flavour', 'Leather'))
    expect(final).toBe('Padr\u00f3n 1964\nWrapper: Maduro\n\nFirst third:\nFlavour: Cedar\n\nFinal third:\nFlavour: Leather')
    const second = editThird(final, 'second', say('Strength', 'Medium'))
    expect(second).toBe('Padr\u00f3n 1964\nWrapper: Maduro\n\nFirst third:\nFlavour: Cedar\n\nSecond third:\nStrength: Medium\n\nFinal third:\nFlavour: Leather')
    expect(splitOf(second)).toEqual(['first', 'second', 'final'])
  })

  it('leaves the first line of an empty page for the cigar\u2019s name', () => {
    const page = editThird('', 'first', say('Flavour', 'Cedar'))
    expect(page).toBe('\nFirst third:\nFlavour: Cedar')
    expect(titleOf(page)).toBe('Flavour: Cedar')
    const named = editThird(page, null, text => writeAspect(text, 'Cigar', 'Padr\u00f3n 1964', true))
    expect(named).toBe('Padr\u00f3n 1964\n\nFirst third:\nFlavour: Cedar')
  })

  it('writes the heading in the hive\u2019s language, and still reads it once the hive speaks another', () => {
    speak('ja')
    const page = editThird('Robusto', 'second', say('Flavour', 'Cedar'))
    expect(page).toBe('Robusto\n\n\u4e2d\u76e4:\nFlavour: Cedar')
    speak('en')
    expect(thirdText(page, 'second')).toBe('Flavour: Cedar')
    expect(editThird(page, 'second', say('Flavour', 'Cocoa'))).toBe('Robusto\n\n\u4e2d\u76e4:\nFlavour: Cedar, Cocoa')
  })

  it('adds to one third and leaves every other line as it is', () => {
    expect(editThird(SPLIT, 'first', say('Flavour', 'Cocoa'))).toBe(SPLIT.replace('Cedar, Black pepper', 'Cedar, Black pepper, Cocoa'))
    expect(editThird(SPLIT, 'final', say('Strength', 'Full'))).toBe(`${SPLIT}\nStrength: Full`)
    expect(editThird(SPLIT, null, say('Strength', 'Medium'))).toBe(SPLIT.replace('Wrapper: Maduro', 'Wrapper: Maduro\nStrength: Medium'))
    // The whole smoke's Flavour is a line of its own, not the first third's.
    expect(editThird(SPLIT, null, say('Flavour', 'Earth'))).toBe(SPLIT.replace('Wrapper: Maduro', 'Wrapper: Maduro\nFlavour: Earth'))
    expect(editThird(SPLIT, 'fourth', say('Strength', 'Medium'))).toBe(editThird(SPLIT, null, say('Strength', 'Medium')))
  })

  it('an answer taken off one third stays in the others', () => {
    const both = 'Robusto\nFlavour: Cedar\n\nFirst third:\nFlavour: Cedar, Cocoa\n\nFinal third:\nFlavour: Cedar'
    expect(editThird(both, 'first', unsay('Flavour', 'Cedar'))).toBe('Robusto\nFlavour: Cedar\n\nFirst third:\nFlavour: Cocoa\n\nFinal third:\nFlavour: Cedar')
    expect(editThird(both, null, unsay('Flavour', 'Cedar'))).toBe('Robusto\n\nFirst third:\nFlavour: Cedar, Cocoa\n\nFinal third:\nFlavour: Cedar')
    expect(editThird(both, 'final', unsay('Flavour', 'Cedar'))).toBe('Robusto\nFlavour: Cedar\n\nFirst third:\nFlavour: Cedar, Cocoa')
    // Nothing to take: nothing moves.
    expect(editThird(both, 'second', unsay('Flavour', 'Cedar'))).toBe(both)
    expect(editThird(both, 'first', unsay('Flavour', 'Leather'))).toBe(both)
  })

  it('takes a third\u2019s heading away with its last words, and gives the page back as it was', () => {
    for (const page of ['', 'Robusto', 'Padr\u00f3n 1964\nWrapper: Maduro', 'Robusto\n\nFinal third:\nFlavour: Leather', '\nFinal third:\nBurn: Even']) {
      const with1 = editThird(page, 'first', say('Flavour', 'Cedar'))
      expect(splitOf(with1), page).toContain('first')
      expect(editThird(with1, 'first', unsay('Flavour', 'Cedar')), page).toBe(page)
    }
  })

  it('never takes a heading that had nothing under it before', () => {
    const own = 'Robusto\n\nFirst third:\n\nFinal third:\nBurn: Even'
    expect(editThird(own, 'first', unsay('Flavour', 'Cedar'))).toBe(own)
    expect(editThird(own, 'first', () => '')).toBe(own)
    expect(editThird(own, 'first', () => '\n \n')).toBe(own)
  })

  it('writes under a heading that stands with nothing, on the line left for it', () => {
    const opened = 'Robusto\n\nFirst third:\n\n\nSecond third:\n\n\nFinal third:\n'
    expect(editThird(opened, 'first', say('Flavour', 'Cedar'))).toBe('Robusto\n\nFirst third:\nFlavour: Cedar\n\nSecond third:\n\n\nFinal third:\n')
    expect(editThird(opened, 'final', say('Flavour', 'Cedar'))).toBe('Robusto\n\nFirst third:\n\n\nSecond third:\n\n\nFinal third:\nFlavour: Cedar')
    expect(editThird('Robusto\nFirst third:\nSecond third:\nBurn: Even', 'first', say('Flavour', 'Cedar')))
      .toBe('Robusto\nFirst third:\nFlavour: Cedar\n\nSecond third:\nBurn: Even')
  })

  it('writes into the first of two sections of one third, and reads both', () => {
    const twice = 'Robusto\n\nFirst third:\nFlavour: Cedar\n\nFinal third:\nBurn: Even\n\nFirst third:\nSweet at the start.'
    expect(editThird(twice, 'first', say('Flavour', 'Cocoa'))).toBe(twice.replace('Flavour: Cedar', 'Flavour: Cedar, Cocoa'))
    expect(editThird(twice, 'first', say('Flavour', 'Cedar'))).toBe(twice)
  })

  it('does nothing where the edit does nothing', () => {
    for (const third of [null, ...THIRDS]) expect(editThird(SPLIT, third, text => text)).toBe(SPLIT)
    expect(editThird('Robusto', 'first', () => '')).toBe('Robusto')
  })
})

describe('the editor\u2019s Thirds button', () => {
  it('writes the three headings with a line under each, and goes under the first', () => {
    const opened = openThirds('Padr\u00f3n 1964\nWrapper: Maduro', 3)
    expect(opened.text).toBe('Padr\u00f3n 1964\nWrapper: Maduro\n\nFirst third:\n\n\nSecond third:\n\n\nFinal third:\n')
    expect(opened.wrote).toEqual(['first', 'second', 'final'])
    expect(opened.caret).toBe(opened.text.indexOf('First third:') + 'First third:\n'.length)
    expect(splitOf(opened.text)).toEqual([])
    expect(openThirds('', 0).text).toBe('\nFirst third:\n\n\nSecond third:\n\n\nFinal third:\n')
  })

  it('pressed and left alone, gives the words back exactly', () => {
    for (const words of ['', 'Robusto', 'Padr\u00f3n 1964\nWrapper: Maduro\n\nA good evening.', SPLIT, 'Robusto\n\nSecond third:\nBurn: Even']) {
      const opened = openThirds(words, 0)
      expect(tidyThirds(opened.text, opened.wrote), words).toBe(words)
    }
  })

  it('writes only the headings that are missing, each where it falls', () => {
    const opened = openThirds('Robusto\n\nSecond third:\nBurn: Even', 0)
    expect(opened.text).toBe('Robusto\n\nFirst third:\n\n\nSecond third:\nBurn: Even\n\nFinal third:\n')
    expect(opened.wrote).toEqual(['first', 'final'])
    expect(thirdAt(opened.text, opened.caret)).toBe('first')
  })

  it('with all three standing, goes from one to the next and back to the first', () => {
    const first = openThirds('Robusto\nBurn: Even', 0)
    let at = first.caret, text = first.text
    const seen: (string | null)[] = [thirdAt(text, at)]
    for (let press = 0; press < 4; press++) {
      const next = openThirds(text, at)
      expect(next.wrote).toEqual([])
      expect(next.text).toBe(text)
      at = next.caret; text = next.text
      seen.push(thirdAt(text, at))
    }
    expect(seen).toEqual(['first', 'second', 'final', 'first', 'second'])
    // Under words already there, the caret goes to their end.
    const full = 'Robusto\n\nFirst third:\nFlavour: Cedar\n\nSecond third:\nBurn: Even\n\nFinal third:\nLeather.'
    expect(openThirds(full, 0).caret).toBe(full.indexOf('Flavour: Cedar') + 'Flavour: Cedar'.length)
    expect(openThirds(full, full.length).caret).toBe(full.indexOf('Flavour: Cedar') + 'Flavour: Cedar'.length)
  })

  it('Done takes back only an empty heading the button wrote (ruling 12)', () => {
    const opened = openThirds('Robusto', 0)
    const written = editThird(opened.text, 'second', text => writeAspect(text, 'Flavour', 'Cedar', false))
    expect(tidyThirds(written, opened.wrote)).toBe('Robusto\n\nSecond third:\nFlavour: Cedar')
    // A heading over a clip is not empty.
    expect(tidyThirds(opened.text, opened.wrote, { final: ['a clip'] })).toBe('Robusto\n\nFinal third:\n')
    expect(splitOf(tidyThirds(opened.text, opened.wrote, { final: ['a clip'] }), { final: ['a clip'] })).toEqual(['final'])
  })

  it('never takes a heading the person wrote themselves', () => {
    const own = 'Robusto\n\nFirst third:\n\nFinal third:\n'
    expect(tidyThirds(own, [])).toBe(own)
    const opened = openThirds(own, 0)
    expect(opened.wrote).toEqual(['second'])
    expect(tidyThirds(opened.text, opened.wrote)).toBe(own)
    // Even one that says nothing, when the button wrote the others around it.
    expect(tidyThirds('Robusto\n\nFirst third:\n\nSecond third:\n\nFinal third:', ['first', 'final'])).toBe('Robusto\n\nSecond third:')
  })
})

describe('several tellings of one part, as an entry keeps them', () => {
  it('keeps every answer once, in the order told', () => {
    expect(thirdsUnion('strength', [['mild'], ['medium', 'mild'], ['full']])).toEqual(['mild', 'medium', 'full'])
    expect(thirdsUnion('flavour', [[], ['cedar', 'black-pepper'], ['cedar'], ['leather']])).toEqual(['cedar', 'black-pepper', 'leather'])
    expect(thirdsUnion('strength', [])).toEqual([])
  })
  it('keeps an answer that comes in stops at one stop, the last telling\u2019s (ruling 9)', () => {
    expect(thirdsUnion('burn', [['canoed', 'a-long-run'], ['canoed', 'caught-early']])).toEqual(['canoed', 'caught-early'])
    expect(thirdsUnion('burn', [['canoed', 'a-long-run'], ['even'], ['canoed']])).toEqual(['canoed', 'even'])
    expect(thirdsUnion('burn', [['even'], ['a-long-run']])).toEqual(['even', 'canoed', 'a-long-run'])
    expect(thirdsUnion('burn', [['canoed', 'caught-early'], ['even', 'a-little-ragged']])).toEqual(['canoed', 'caught-early', 'even', 'a-little-ragged'])
  })
})

describe('told as one smoke again', () => {
  it('moves every third\u2019s answers up to the whole smoke, in the order smoked, and keeps every word', () => {
    const page = [
      'Padr\u00f3n 1964', '', 'Wrapper: Maduro', 'Strength: Mild', '',
      'First third:', 'Flavour: Cedar, Black pepper', 'Sweet at the light.', '',
      'Second third:', 'Strength: Medium', 'Flavour: Cedar, Cocoa', '',
      'Final third:', 'St\u00e4rke: Full', 'Flavour: Leather', 'It got hot near the end.',
    ].join('\n')
    expect(oneSmoke(page, PARTS)).toBe([
      'Padr\u00f3n 1964', '', 'Wrapper: Maduro', 'Strength: Mild, Medium, Full', 'Flavour: Cedar, Black pepper, Cocoa, Leather', '',
      'Sweet at the light.', '', 'It got hot near the end.',
    ].join('\n'))
    expect(thirdsHeaded(oneSmoke(page, PARTS))).toEqual([])
  })

  it('loses no answer and no prose, whatever the page', () => {
    const pages = [
      SPLIT,
      'First third:\nFlavour: Cedar\n\nFinal third:\nFlavour: Leather',
      '\nSecond third:\nA quiet stretch.\nBurn: Even',
      'Robusto\nNote: bring matches\n\nFirst third:\nNote: none\nBurn: Canoed, A long run\n\nFirst third:\nBurn: Even',
      'Robusto\r\n\r\nFinal third:\r\nStrength: Full\r\nGood.',
    ]
    for (const page of pages) {
      const one = oneSmoke(page, PARTS)
      expect(thirdsHeaded(one), page).toEqual([])
      const words = (text: string): string[] => text.split(/[\n,]/).map(word => word.replace(/^[^:]*:/, '').trim()).filter(Boolean)
      for (const word of words(page.replace(/\r/g, '')).filter(word => !thirdOfLine(`${word}:`))) expect(one, `${page} / ${word}`).toContain(word)
    }
    expect(oneSmoke(pages[1]!, PARTS)).toBe('Flavour: Cedar, Leather')
    // Prose with nothing over it leaves the first line open: it is no cigar's name.
    expect(oneSmoke('First third:\nSweet.\n\nFinal third:\nHot.', PARTS)).toBe('\nSweet.\n\nHot.')
  })

  it('leaves an answer that comes in stops at one, the last third\u2019s', () => {
    const page = 'Robusto\n\nFirst third:\nBurn: Canoed, A long run\n\nFinal third:\nBurn: Canoed, Caught early, Even'
    expect(oneSmoke(page, PARTS)).toBe('Robusto\nBurn: Canoed, Caught early, Even')
    expect(oneSmoke('Robusto\nBurn: Canoed, A long run\n\nFinal third:\nBurn: Canoed', PARTS)).toBe('Robusto\nBurn: Canoed')
  })

  it('knows an answer said in two ways as one, where it is told how answers read', () => {
    const answer = (_word: string, written: string): string => ({ voll: 'full', full: 'full' } as Record<string, string>)[written.toLowerCase()] ?? written
    expect(oneSmoke('Robusto\n\nFirst third:\nStrength: Full\n\nFinal third:\nSt\u00e4rke: Voll', PARTS, answer)).toBe('Robusto\nStrength: Full')
  })

  it('does not touch a whole-smoke line no third adds to, nor an entry with no heading', () => {
    expect(oneSmoke('Robusto\nWrapper:  Maduro ,Oscuro\n\nFirst third:\nSweet.', PARTS)).toBe('Robusto\nWrapper:  Maduro ,Oscuro\n\nSweet.')
    for (const plain of ['', 'Robusto', 'Robusto\nBurn: Even\n\nGood.\n', 'Burn:\n']) expect(oneSmoke(plain, PARTS)).toBe(plain)
  })

  it('moves every third\u2019s clips to the whole smoke, in the order smoked', () => {
    expect(oneSmokeClips({ final: ['c'], whole: ['a'], first: ['b', 'a'], fourth: ['z'], second: [] })).toEqual({ whole: ['a', 'b', 'c'], fourth: ['z'] })
    expect(oneSmokeClips(undefined)).toEqual({})
    expect(oneSmokeClips({ first: [] })).toEqual({})
  })
})

describe('for the cigar', () => {
  it('says the third in sight and how far it has burned, from what the entry tells', () => {
    const told = (values: readonly unknown[]) => (word: string): readonly unknown[] => (word === THIRD_WORD ? values : ['x'])
    expect(thirdInSight(told(['second']))).toEqual({ third: 'second', burnt: 0.55 })
    expect(thirdInSight(told(['final']))).toEqual({ third: 'final', burnt: 0.9 })
    // The whole smoke: it burns by its minutes, as before thirds.
    expect(thirdInSight(told([]))).toEqual({ third: null, burnt: null })
    expect(thirdInSight(told(['fourth', 7]))).toEqual({ third: null, burnt: null })
  })
})
