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

describe('the bar\'s words', () => {
  it('are said by the keys the bar\'s lanes agreed on: nine of the screen\'s own, and the three kinds that are clips by the clips\' own words', () => {
    expect(RULES.said).toMatchObject({
      barCalled: 'journal.screen.bar.called', barNote: 'journal.screen.bar.note', barClip: 'journal.screen.bar.clip',
      barItem: 'journal.screen.bar.item', barNth: 'journal.screen.bar.nth', barHolds: 'journal.screen.bar.holds',
      barBack: 'journal.screen.bar.back', barPlus: 'journal.screen.bar.plus', barAdd: 'journal.screen.bar.add',
      barVoice: 'journal.clips.voice', barVideo: 'journal.clips.video', barPicture: 'journal.clips.picture',
    })
  })

  it('a voice note, a video and a picture have English where no hive speaks, though the words are the clips\' and not the screen\'s', () => {
    expect([screenWord('barVoice'), screenWord('barVideo'), screenWord('barPicture')]).toEqual(['Voice note', 'Video', 'Picture'])
    for (const key of ['journal.clips.voice', 'journal.clips.video', 'journal.clips.picture']) expect(key in fragment['en']!, key).toBe(false)
  })

  it('says where the bar is, what an item is, and what a place holds, filled in', () => {
    expect(screenWord('barCalled', { where: '25 min' })).toBe('Notes, clips and answers: 25 min')
    expect(screenWord('barItem', { what: 'Voice note', where: '25 min' })).toBe('Voice note, 25 min')
    expect(screenWord('barNth', { what: 'Video', n: 2, where: 'Second third' })).toBe('Video 2, Second third')
    expect(screenWord('barHolds', { where: '25 min', what: 'Note, Voice note' })).toBe('25 min: Note, Voice note')
    expect(screenWord('barAdd', { where: '25 min' })).toBe('Add to 25 min')
    expect([screenWord('barNote'), screenWord('barClip'), screenWord('barBack'), screenWord('barPlus')]).toEqual(['Note', 'Clip', 'Back to the cigar', 'Add to this moment'])
    // What a point tells is said by a word of its own, which is not the word for an answer that changed.
    expect(RULES.said).toMatchObject({ barTold: 'journal.screen.bar.told' })
    expect([screenWord('barTold'), screenWord('changedHere')]).toEqual(['Answer', 'Changed here'])
  })

  it('asks the hive for a clip\'s word by the clips\' key', () => {
    const i18n = { t: (key: string) => (key === 'journal.clips.voice' ? 'Sprachnotiz' : key) }
    vi.stubGlobal('ioc', { get: (key: string) => (key === I18N_IOC_KEY ? i18n : undefined) })
    expect([screenWord('barVoice'), screenWord('barVideo')]).toEqual(['Sprachnotiz', 'Video'])
  })
})

describe('a hand that is never slanted by machine', () => {
  it('is set upright: Arabic, Hindi, Japanese, Chinese, Korean', () => {
    expect(['ar', 'hi', 'ja', 'zh', 'ko', 'ar-EG', 'ZH-hant'].map(uprightHand)).toEqual([true, true, true, true, true, true, true])
    expect(['en', 'de', 'ru', 'es', 'pt-BR', ''].map(uprightHand)).toEqual([false, false, false, false, false, false])
  })
})
