import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { JOURNAL_WORDS_KEY } from '../../../journal/words/journal-words.js'
import GATHERED from '../../../journal/words/journal-words.gathered.json'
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
