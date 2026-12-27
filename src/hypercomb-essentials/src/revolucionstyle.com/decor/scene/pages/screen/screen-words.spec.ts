// WHAT THE JOURNAL SCREEN SAYS (journal-screen.md section 6, languages).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import RULES from './screen-rules.json'
import { screenKeySaid, screenWord, thirdSaid, uprightHand, type ScreenWord } from './screen-words.js'
import OWN from './words/words.json'

const LANGUAGES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it']
const fragment = OWN as Readonly<Record<string, Readonly<Record<string, string>>>>
const holes = (text: string): string[] => [...text.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(one => one[1]!).sort()

afterEach(() => { vi.unstubAllGlobals() })

describe('the screen\'s own sentences', () => {
  it('are written in all fourteen languages, the same keys in each', () => {
    expect(Object.keys(fragment).sort()).toEqual([...LANGUAGES].sort())
    const keys = Object.keys(fragment['en']!).sort()
    expect(keys.length).toBeGreaterThan(0)
    for (const language of LANGUAGES) expect(Object.keys(fragment[language]!).sort(), language).toEqual(keys)
  })

  it('say something in each, with the same things to fill in as the English', () => {
    for (const [key, english] of Object.entries(fragment['en']!)) for (const language of LANGUAGES) {
      const said = fragment[language]![key]!
      expect(said.trim().length, `${language} ${key}`).toBeGreaterThan(0)
      expect(holes(said), `${language} ${key}`).toEqual(holes(english))
    }
  })

  it('are every one under the journal\'s own key, and the screen\'s part of it', () => {
    for (const key of Object.keys(fragment['en']!)) expect(key.startsWith('journal.screen.')).toBe(true)
  })

  it('in Portuguese an entry is an "entrada", never a "registro"', () => {
    for (const said of Object.values(fragment['pt']!)) expect(/registro/i.test(said)).toBe(false)
  })

  it('are translated, not left in English, but for where one is among the entries', () => {
    for (const language of LANGUAGES.filter(one => one !== 'en')) for (const [key, english] of Object.entries(fragment['en']!)) {
      if (holes(english).length) continue
      expect(fragment[language]![key], `${language} ${key}`).not.toBe(english)
    }
  })
})

describe('saying a sentence', () => {
  it('every sentence the screen says has English of its own where no hive speaks', () => {
    for (const word of Object.keys(RULES.said).filter(one => one !== 'third') as ScreenWord[]) {
      const said = screenWord(word, { at: 4, of: 12 })
      expect(said, word).not.toBe(RULES.said[word])
      expect(said.startsWith('journal.'), word).toBe(false)
    }
  })

  it('fills in where one is among the entries', () => {
    expect(screenWord('count', { at: 4, of: 12 })).toBe('4 of 12')
    expect(screenWord('count')).toBe('{at} of {of}')
  })

  it('names a third by its id, and by the id itself where nobody has a word for it', () => {
    expect(thirdSaid('first')).toBe('First third')
    expect(thirdSaid('final')).toBe('Final third')
    expect(thirdSaid('nub')).toBe('nub')
  })

  it('asks the hive first, in the language it speaks', () => {
    const asked: string[] = []
    const i18n = { t: (key: string, params?: Record<string, string | number>) => { asked.push(key); return key === 'journal.screen.count' ? `${params?.['at']} von ${params?.['of']}` : key } }
    vi.stubGlobal('ioc', { get: (key: string) => (key === I18N_IOC_KEY ? i18n : undefined) })
    expect(screenWord('count', { at: 4, of: 12 })).toBe('4 von 12')
    // What the hive has no word for is still said, in the screen's own English.
    expect(screenWord('whole')).toBe('The whole smoke')
    expect(asked).toContain('journal.screen.whole')
    expect(screenKeySaid('journal.nobody.knows')).toBe('journal.nobody.knows')
  })
})

describe('a hand that is never slanted by machine', () => {
  it('is set upright: Arabic, Hindi, Japanese, Chinese, Korean', () => {
    expect(['ar', 'hi', 'ja', 'zh', 'ko', 'ar-EG', 'ZH-hant'].map(uprightHand)).toEqual([true, true, true, true, true, true, true])
    expect(['en', 'de', 'ru', 'es', 'pt-BR', ''].map(uprightHand)).toEqual([false, false, false, false, false, false])
  })
})
