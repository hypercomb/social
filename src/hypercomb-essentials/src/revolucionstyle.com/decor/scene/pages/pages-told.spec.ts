import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { JOURNAL_WORDS_KEY } from '../../../journal/words/journal-words.js'
import GATHERED from '../../../journal/words/journal-words.gathered.json'
import { UNTOLD, answerOf, heldBy, minutesSaid, toldDraft, toldOf, toldSaid, type Told } from './pages-told.js'
import type { PagePart } from './pages-model.js'

const WORDS = GATHERED as unknown as Record<string, Record<string, string>>
const g = globalThis as { ioc?: unknown }
let was: unknown, locale = 'en'
beforeEach(() => {
  was = g.ioc
  const held: Record<string, unknown> = {
    [I18N_IOC_KEY]: { t: (key: string) => WORDS[locale]![key] ?? key },
    [JOURNAL_WORDS_KEY]: {
      everyWay: (key: string) => Object.values(WORDS).map(words => words[key]).filter(Boolean),
      keysUnder: (prefix: string) => Object.keys(WORDS['en']!).filter(key => key.startsWith(prefix)),
    },
  }
  g.ioc = { get: (key: string) => held[key] }
})
afterEach(() => { g.ioc = was; locale = 'en' })

const SIG = 'a'.repeat(64)
const part = (name: string, ways: string[], more: Partial<PagePart> = {}): PagePart => ({ name, ways, ...more })
const PARTS = [
  part('humidor', ['Cigar'], { names: true }), part('strength', ['Strength', 'St\u00e4rke']), part('wrapper', ['Wrapper']),
  part('burn', ['Burn']), part('timepiece', ['Burn time']), part('pairing', ['Pairing']),
]
const plain = (told: Told): Record<string, readonly unknown[]> => Object.fromEntries(told)

describe('what an entry tells, by word', () => {
  it('reads every answer of a line by its id, in whatever language it was written', () => {
    for (const spoken of Object.keys(WORDS)) {
      const label = WORDS[spoken]!['journal.choice.strength.medium-full']!
      expect(plain(toldOf(`Robusto\nSt\u00e4rke: ${label}`, PARTS)), spoken).toEqual({ strength: ['medium-full'] })
    }
    expect(answerOf('burn', 'A little wavy')).toBe('a-little-wavy')
    expect(answerOf('burn', 'canoed')).toBe('canoed')
  })

  it('knows every answer the journal offers by its English label', () => {
    for (const key of Object.keys(WORDS['en']!).filter(one => one.startsWith('journal.choice.'))) {
      const [, , word, id] = key.split('.')
      expect(answerOf(word!, WORDS['en']![key]!), key).toBe(id)
    }
  })

  it('keeps what nobody has a word for as it was typed', () => {
    expect(plain(toldOf('Robusto\nPairing: Grandmother\u2019s lemonade', PARTS))).toEqual({ pairing: ['Grandmother\u2019s lemonade'] })
  })

  it('takes the line where both speak, and the entry\u2019s own fields for what no line says', () => {
    const held = heldBy({ cigar: SIG, aspects: { strength: ['mild'], burn: ['even'], timepiece: ['burn-45'] }, ratings: { draw: 4 }, minutes: 45 })
    expect(plain(toldOf('Robusto\nStrength: Full', PARTS, held))).toEqual({
      cigar: [SIG], strength: ['full'], burn: ['even'], 'rating:draw': [4], minutes: [45],
    })
  })

  it('on the entry being written, an answer erased from the text is gone, and so is a cigar no longer named', () => {
    const held = heldBy({ cigar: SIG, aspects: { strength: ['mild'], burn: ['even'], aroma: ['smoky'] }, ratings: { draw: 4 }, minutes: 45 })
    expect(plain(toldOf('Robusto\nStrength: Full', PARTS, held, true))).toEqual({ cigar: [SIG], strength: ['full'], aroma: ['smoky'], 'rating:draw': [4] })
    expect(plain(toldOf('Strength:', PARTS, held, true))).toEqual({ aroma: ['smoky'], 'rating:draw': [4] })
  })

  it('reads the cigar of an entry that names it in words', () => {
    expect(plain(heldBy({ cigar: { brand: 'padron', vitola: 'torpedo', wrapper: 'maduro' } })))
      .toEqual({ brand: ['padron'], vitola: ['torpedo'], wrapper: ['maduro'] })
  })

  it('reads a burn time from its line, in any language', () => {
    expect(['75 min', '1 h 15 min', '1\u6642\u959315\u5206', '1 Std. 15 Min.', '75'].map(minutesSaid)).toEqual([75, 75, 75, 75, 75])
    expect(minutesSaid('2 h')).toBe(120)
    expect(minutesSaid('a long while')).toBeNull()
    expect(plain(toldOf('Robusto\nBurn time: 1 h 15 min', PARTS, heldBy({ minutes: 45 }), true))).toEqual({ minutes: [75] })
  })

  it('says what is told in the hive\u2019s language, without signatures or marks', () => {
    locale = 'de'
    const told = toldOf('Robusto\nStrength: Full', PARTS, heldBy({ cigar: SIG, ratings: { draw: 4 }, minutes: 45 }))
    expect(toldSaid(told, count => `${count} Minuten`)).toEqual(['45 Minuten', WORDS['de']!['journal.choice.strength.full']])
  })
})

describe('the draft that is lent', () => {
  it('is switched from one entry to the next, telling only the words that changed', () => {
    const draft = toldDraft(), heard = vi.fn()
    const stop = draft.watch(heard)
    draft.show(new Map([['strength', ['mild']], ['burn', ['even']]]))
    expect(heard.mock.calls.flat().sort()).toEqual(['burn', 'strength'])
    heard.mockClear()
    draft.show(new Map([['strength', ['mild']], ['burn', ['canoed']], ['cut', []]]))
    expect(heard.mock.calls.flat()).toEqual(['burn'])
    expect(draft.read('burn')).toEqual(['canoed'])
    heard.mockClear()
    draft.show(UNTOLD)
    expect(heard.mock.calls.flat().sort()).toEqual(['burn', 'strength'])
    expect(draft.read('burn')).toEqual([])
    stop()
    draft.show(new Map([['burn', ['even']]]))
    expect(heard).toHaveBeenCalledTimes(2)
  })

  it('is read, never written', () => {
    const draft = toldDraft()
    draft.show(new Map([['burn', ['even']]]))
    draft.add('burn', 'canoed'); draft.set('burn', []); draft.remove('burn', 'even')
    expect(draft.read('burn')).toEqual(['even'])
  })
})
