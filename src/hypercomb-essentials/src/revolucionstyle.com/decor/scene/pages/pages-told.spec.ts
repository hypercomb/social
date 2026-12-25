import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { JOURNAL_WORDS_KEY } from '../../../journal/words/journal-words.js'
import GATHERED from '../../../journal/words/journal-words.gathered.json'
import { THIRD_WORD, thirdInSight } from '../../../journal/thirds/page-thirds.js'
import { UNTOLD, answerOf, heldBy, minutesSaid, toldDraft, toldOf, toldSaid, wornInThird, type Told } from './pages-told.js'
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

// ── told in thirds (D-55) ─────────────────────────────────────────────

describe('what an entry told in thirds tells, by what is in sight', () => {
  const ROOM = [...PARTS, part('flavour', ['Flavour'])]
  const PAGE = [
    'Robusto', 'Wrapper: Maduro', 'Strength: Medium', '',
    'First third:', 'Strength: Mild', 'Burn: Canoed, A long run', '',
    'Final third:', 'St\u00e4rke: Full', 'Flavour: Leather', 'Burn: Canoed, Caught early',
  ].join('\n')
  // What the entry keeps in its own fields: every third's answers together.
  const HELD = heldBy({ aspects: { wrapper: ['maduro'], strength: ['medium', 'mild', 'full'], burn: ['canoed', 'caught-early'], flavour: ['leather'], aroma: ['smoky'] }, minutes: 45 })

  it('the cigar never wears another third\u2019s answer', () => {
    expect(plain(toldOf(PAGE, ROOM, HELD, false, 'first'))).toEqual({
      wrapper: ['maduro'], strength: ['mild'], burn: ['canoed', 'a-long-run'], aroma: ['smoky'], minutes: [45], [THIRD_WORD]: ['first'],
    })
    // The second third says nothing of its own: the whole smoke's answers, and plain where only other thirds tell.
    expect(plain(toldOf(PAGE, ROOM, HELD, false, 'second'))).toEqual({
      wrapper: ['maduro'], strength: ['medium'], aroma: ['smoky'], minutes: [45], [THIRD_WORD]: ['second'],
    })
    expect(plain(toldOf(PAGE, ROOM, HELD, false, 'final'))).toEqual({
      wrapper: ['maduro'], strength: ['full'], burn: ['canoed', 'caught-early'], flavour: ['leather'], aroma: ['smoky'], minutes: [45], [THIRD_WORD]: ['final'],
    })
    // Whether it is read or being written: a third's own answer, else the whole smoke's, else nothing.
    const SAYS: Record<string, Record<string, string[]>> = {
      whole: { strength: ['medium'] },
      first: { strength: ['mild'], burn: ['canoed', 'a-long-run'] },
      second: {},
      final: { strength: ['full'], flavour: ['leather'], burn: ['canoed', 'caught-early'] },
    }
    for (const third of ['first', 'second', 'final']) for (const writing of [false, true]) {
      const told = toldOf(PAGE, ROOM, HELD, writing, third)
      for (const word of ['strength', 'burn', 'flavour']) {
        expect(told.get(word) ?? [], `${third} ${word} ${writing}`).toEqual(SAYS[third]![word] ?? SAYS['whole']![word] ?? [])
      }
    }
  })

  it('with the whole smoke in sight, tells the whole smoke\u2019s line, and every answer of a part only thirds tell', () => {
    expect(plain(toldOf(PAGE, ROOM, HELD))).toEqual({
      wrapper: ['maduro'], strength: ['medium'], burn: ['canoed', 'caught-early'], flavour: ['leather'], aroma: ['smoky'], minutes: [45],
    })
    // One stop for an answer that comes in stops: the last third's (ruling 9).
    expect(plain(toldOf('Robusto\n\nFirst third:\nBurn: Canoed, A long run, Even\n\nSecond third:\nBurn: Canoed', ROOM))).toEqual({ burn: ['canoed', 'even'] })
    expect(toldOf(PAGE, ROOM, HELD).has(THIRD_WORD)).toBe(false)
  })

  it('on the entry being written, tells only what the page says for what is in sight', () => {
    expect(plain(toldOf(PAGE, ROOM, HELD, true, 'second'))).toEqual({ wrapper: ['maduro'], strength: ['medium'], aroma: ['smoky'], [THIRD_WORD]: ['second'] })
    expect(plain(toldOf(PAGE, ROOM, HELD, true))).toEqual({ wrapper: ['maduro'], strength: ['medium'], burn: ['canoed', 'caught-early'], flavour: ['leather'], aroma: ['smoky'] })
  })

  it('a third that holds only a clip tells the whole smoke\u2019s answers, burned to that third', () => {
    const worn = wornInThird('Robusto\nStrength: Full', ROOM, UNTOLD, false, 'final')
    expect(plain(worn.wears)).toEqual({ strength: ['full'], [THIRD_WORD]: ['final'] })
    expect(worn.burnt).toBe(0.9)
  })

  it('says, for the cigar, what it wears and how far it has burned for the third in sight', () => {
    expect(['first', 'second', 'final'].map(third => wornInThird(PAGE, ROOM, HELD, false, third).burnt)).toEqual([0.2, 0.55, 0.9])
    const whole = wornInThird(PAGE, ROOM, HELD)
    expect([whole.third, whole.burnt]).toEqual([null, null])
    expect(plain(whole.wears)).toEqual(plain(toldOf(PAGE, ROOM, HELD)))
    expect(wornInThird(PAGE, ROOM, HELD, false, 'fourth').third).toBeNull()
    // And the cigar reads it back from the draft it is lent, as it reads any word.
    const draft = toldDraft()
    draft.show(wornInThird(PAGE, ROOM, HELD, false, 'second').wears)
    expect(thirdInSight(word => draft.read(word))).toEqual({ third: 'second', burnt: 0.55 })
    expect(draft.read('strength')).toEqual(['medium'])
    expect(draft.read('flavour')).toEqual([])
    draft.show(whole.wears)
    expect(thirdInSight(word => draft.read(word))).toEqual({ third: null, burnt: null })
  })

  it('tells whoever watches only the words that change from one third to the next', () => {
    const draft = toldDraft(), heard = vi.fn()
    draft.show(toldOf(PAGE, ROOM, HELD, false, 'first'))
    draft.watch(heard)
    draft.show(toldOf(PAGE, ROOM, HELD, false, 'final'))
    expect(heard.mock.calls.flat().sort()).toEqual(['burn', 'flavour', 'strength', THIRD_WORD].sort())
  })
})
