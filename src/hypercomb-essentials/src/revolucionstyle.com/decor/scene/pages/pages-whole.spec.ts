import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { JOURNAL_WORDS_KEY } from '../../../journal/words/journal-words.js'
import GATHERED from '../../../journal/words/journal-words.gathered.json'
import { pageLines, type PagePart } from './pages-model.js'
import { pageOf } from './pages-whole.js'

const WORDS = GATHERED as unknown as Record<string, Record<string, string>>
const g = globalThis as { ioc?: unknown }
let was: unknown, locale = 'de'

beforeEach(() => {
  was = g.ioc
  const held: Record<string, unknown> = {
    [I18N_IOC_KEY]: { t: (key: string) => WORDS[locale]![key] ?? key },
    [JOURNAL_WORDS_KEY]: { everyWay: (key: string) => Object.values(WORDS).map(words => words[key]).filter(Boolean) },
  }
  g.ioc = { get: (key: string) => held[key] }
})
afterEach(() => { g.ioc = was; locale = 'de' })

const LABEL = 'journal.choice.strength.medium-full'
const said = (text: string, more: object = {}) => pageOf({ when: 1, words: { text }, aspects: { strength: ['medium-full'] }, ...more } as never).words

describe('an entry whole, as a page', () => {
  it('does not write an answer again that its words give, in any language', () => {
    expect(WORDS['de']![LABEL], 'the word this is about').toBeTruthy()
    for (const spoken of ['de', 'en', 'ja']) {
      const text = `Robusto\n${WORDS[spoken]!['journal.post.aspect.strength']}: ${WORDS[spoken]![LABEL]}`
      expect(said(text), spoken).toBe(text)
    }
  })

  it('writes one its words leave out by its name, not its id', () => {
    const words = said('Robusto')
    expect(words).toContain(`${WORDS['de']!['journal.post.aspect.strength']}: ${WORDS['de']![LABEL]}`)
    expect(words).not.toContain('medium-full')
  })

  it('says the minutes once', () => {
    expect(said('Robusto\nBrenndauer: 45', { minutes: 45, aspects: undefined })).toBe('Robusto\nBrenndauer: 45')
    expect(said('Robusto 145', { minutes: 45, aspects: undefined })).not.toBe('Robusto 145')
  })

  it('names the cigar where the words do not', () => {
    const page = (text: string) => pageOf({ when: 1, words: { text } } as never, 'padron 1964 torpedo').words
    expect(page('A quiet evening')).toContain('padron 1964 torpedo')
    expect(page('Padr\u00f3n 1964, Torpedo')).toBe('Padr\u00f3n 1964, Torpedo')
  })
})

// ── told in thirds (D-55) ─────────────────────────────────────────────

describe('an entry told in thirds, whole', () => {
  const STRENGTH = (): string => `${WORDS['de']!['journal.post.aspect.strength']}: ${WORDS['de']![LABEL]}`

  it('writes what its words leave out before the first heading, never under the final third', () => {
    const text = 'Robusto\n\nFirst third:\nSweet at the light.\n\nFinal third:\nIt got hot.'
    expect(said(text)).toBe(`Robusto\n\n${STRENGTH()}\n\nFirst third:\nSweet at the light.\n\nFinal third:\nIt got hot.`)
    // With nothing of the whole smoke's yet, still over the first heading, under the line that is the cigar's name.
    expect(said('First third:\nSweet.')).toBe(`\n${STRENGTH()}\n\nFirst third:\nSweet.`)
  })

  it('never writes what the words leave out where the cigar\'s name is read: a page that begins with a heading keeps its first line blank', () => {
    const PARTS: PagePart[] = [{ name: 'humidor', ways: ['Cigar'], names: true }, { name: 'flavour', ways: ['Flavour'] }]
    const page = (text: string, more: object = {}, called = ''): string => pageOf({ when: 1, words: { text }, ...more } as never, called).words
    const names = (words: string): string[] => pageLines(words, PARTS).flatMap(line => line.kind === 'name' ? [line.text] : [])
    const prose = (words: string): string[] => pageLines(words, PARTS).flatMap(line => line.kind === 'prose' ? [line.text] : [])
    for (const text of ['First third:\nFlavour: Cedar', '\nFirst third:\nFlavour: Cedar', '\n\nFirst third:\nFlavour: Cedar']) {
      const words = page(text, { setting: 'On the porch', minutes: 45 })
      expect(names(words), JSON.stringify(text)).toEqual([])
      expect(prose(words)[0], JSON.stringify(text)).toContain('On the porch')
      expect(words.startsWith('\nOn the porch\n'), JSON.stringify(text)).toBe(true)
      // Still before the first heading, and the thirds are as they were written.
      expect(words.indexOf('On the porch')).toBeLessThan(words.indexOf('First third:'))
      expect(words.endsWith('First third:\nFlavour: Cedar')).toBe(true)
    }
    // A page that names its cigar keeps it on the first line, what it leaves out under it.
    const named = page('Oliva V\nFirst third:\nFlavour: Cedar', { setting: 'On the porch' })
    expect(names(named)).toEqual(['Oliva V'])
    expect(named).toBe('Oliva V\n\nOn the porch\nFirst third:\nFlavour: Cedar')
    // A cigar the words do not name is written first: that line IS the name.
    const called = page('First third:\nSweet.', { setting: 'On the porch' }, 'padron 1964')
    expect(names(called)).toEqual(['padron 1964'])
    expect(called).toBe('padron 1964\nOn the porch\n\nFirst third:\nSweet.')
    // Nothing left out: not a letter changes.
    expect(page('First third:\nSweet.')).toBe('First third:\nSweet.')
  })

  it('does not write again an answer one of its thirds gives', () => {
    const text = `Robusto\n\nFinal third:\n${STRENGTH()}`
    expect(said(text)).toBe(text)
  })

  it('takes its title from its first line that is no heading (ruling 11)', () => {
    const title = (text: string, called = ''): string => pageOf({ when: 1, words: { text } } as never, called).title
    expect(title('First third:\nSweet at the light.\n\nFinal third:\nHot.')).toBe('Sweet at the light.')
    expect(title('Robusto\n\nFirst third:\nSweet.')).toBe('Robusto')
    expect(title('First third:\n\nFinal third:\n', 'padron 1964')).toBe('padron 1964')
  })

  it('without a heading, writes it under the words, as it always has', () => {
    expect(said('Robusto\n\nA slow evening.')).toBe(`Robusto\n\nA slow evening.\n\n${STRENGTH()}`)
    // Also where it has no words at all, or a part on its first line: an entry already written reads as it did.
    const whole = (text: string): string => pageOf({ when: 1, words: { text }, setting: 'On the porch' } as never).words
    expect(whole('')).toBe('On the porch')
    expect(whole('Flavour: Cedar')).toBe('Flavour: Cedar\n\nOn the porch')
  })

  it('told at points of its smoke, writes it under the whole smoke\u2019s words: never under the last point, where it would read as a change there', () => {
    const POINTED = 'Robusto\nBurn: Even\n\n25 min:\nBurn: Canoed\n\nThe band came off, 60%:\nIt woke up.'
    expect(said(POINTED)).toBe(POINTED.replace('Burn: Even', `Burn: Even\n\n${STRENGTH()}`))
    // And it goes by its first line that is no point's heading.
    const title = (text: string): string => pageOf({ when: 1, words: { text } } as never, 'padron').title
    expect(title('25 min:\nBurn: Canoed')).toBe('Burn: Canoed')
    expect(title('Halfway:\n\n40%:')).toBe('padron')
  })
})
