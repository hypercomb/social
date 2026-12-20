// revolucionstyle.com/journal/choices/cigar-offer.spec.ts
//
// WHAT IS OFFERED WHEREVER A CIGAR IS CHOSEN (W3-R13): every card is a cigar
// of the catalog by its record's signature and says where it came from; a
// house example says that it is one, whoever holds it since, and never that
// the participant wrote it; the few laid nearest are the match
// engine's, among cigars the catalog holds, and are not dealt twice; a card
// chosen names its record; words written name a cigar offered, or are read
// as a cigar's own.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { CatalogCigar, CatalogSource } from '../../cigar/catalog-sources.js'
import { makeCigarRecord, type CigarWords } from '../../cigar/cigar-record.js'
import type { MatchEntry } from '../../discovery/match.js'
import {
  CIGAR_ASKS, CIGAR_OFFER_KEYS, CIGAR_SUGGESTIONS_MAX, CIGAR_WORD, cameFrom, cigarCard, cigarCards, cigarDrawer, cigarLabel, cigarNamed,
  cigarPicked, cigarSuggestions, cigarWords, entryQuery, sourcesNote, starterName, unfoldedWord, wrapperNote,
  type CigarOfferSaid, type CigarSay,
} from './cigar-offer.js'

const here = dirname(fileURLToPath(import.meta.url))

const WORDS: Readonly<Record<string, string>> = {
  'journal.cigar.source.mine': 'Written by you',
  'journal.cigar.source.shared': 'Offered by others',
  'journal.choices.cigar.house': 'The house\'s example',
  'journal.choices.cigar.said.one': 'One person also said {words}',
  'journal.choices.cigar.said.other': '{count} people also said {words}',
  'journal.choice.vitola.robusto': 'Robusto',
  'journal.choice.vitola.toro': 'Toro',
  'journal.choice.vitola.torpedo': 'Torpedo',
  'journal.choice.vitola.petit-corona': 'Petit corona',
  'journal.choice.wrapper.maduro': 'Maduro',
  'journal.choice.wrapper.habano': 'Habano',
  'journal.choice.flavour.cedar': 'Cedar',
  'journal.choice.flavour.black-pepper': 'Black pepper',
}

/** A language service's answer, plural and all: the key where it has no word. */
const speaking = (words: Readonly<Record<string, string>>): CigarSay => (key, params) => {
  const count = params?.['count']
  const text = (typeof count === 'number' ? words[`${key}.${count === 1 ? 'one' : 'other'}`] : undefined) ?? words[key]
  return text === undefined ? key : text.replace(/\{(\w+)\}/g, (whole, name: string) => (params && name in params ? String(params[name]) : whole))
}
const say = speaking(WORDS)

const cigar = async (words: CigarWords, sources: readonly CatalogSource[] = ['mine'], written = true): Promise<CatalogCigar> => {
  const made = await makeCigarRecord(words)
  if (!made.ok) throw new Error(made.refusal.code)
  return { sig: made.sig, record: made.record, ...(written ? { written: words } : {}), sources, hosts: [] }
}

const padron = () => cigar({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', wrapper: 'Maduro' })
const padronToro = () => cigar({ brand: 'Padrón', line: '1926', vitola: 'Toro' }, ['shared'])
const cohiba = () => cigar({ brand: 'Cohiba', line: 'Siglo VI' }, ['mine', 'shared'])

describe('a cigar as a card', () => {
  it('says the whole cigar, maker first, its record\'s signature as its id, and where it came from', async () => {
    const one = await padron()
    expect(cigarCard(one, say)).toEqual({ label: 'Padrón 1964 Anniversary Torpedo', id: one.sig, note: 'Written by you · Maduro' })
    const both = await cohiba()
    expect(cigarCard(both, say).note).toBe('Written by you · Offered by others')
  })

  it('says a vitola nobody wrote out by its starter name, in the page\'s language, and a written one as written', async () => {
    const heard = await cigar({ brand: 'Oliva', vitola: 'Robusto' }, ['shared'], false)
    const japanese = speaking({ ...WORDS, 'journal.choice.vitola.robusto': 'ロブスト' })
    expect(cigarLabel(heard, japanese)).toBe('Oliva ロブスト')
    expect(cigarLabel(heard)).toBe('Oliva Robusto')
    const written = await cigar({ brand: 'Oliva', vitola: 'Robusto' })
    expect(cigarLabel(written, japanese)).toBe('Oliva Robusto')
  })

  it('says its wrapper as written, else by its starter name, else its fold unfolded', async () => {
    expect(wrapperNote(await cigar({ brand: 'A', wrapper: 'Maduro San Andrés' }), say)).toBe('Maduro San Andrés')
    expect(wrapperNote(await cigar({ brand: 'A', wrapper: 'habano' }, ['mine'], false), speaking({ 'journal.choice.wrapper.habano': 'ハバノ' }))).toBe('ハバノ')
    expect(wrapperNote(await cigar({ brand: 'A', wrapper: 'Cameroon' }, ['mine'], false), say)).toBe('Cameroon')
    expect(wrapperNote(await cigar({ brand: 'A' }), say)).toBeNull()
  })

  it('carries what its caller pencils on it, after its source and before its wrapper', async () => {
    const one = await padron()
    const card = cigarCard(one, { say, pencilled: () => ['6 in × 52 ring', null, ''] })
    expect(card.note).toBe('Written by you · 6 in × 52 ring · Maduro')
    // A caller whose pencil breaks leaves the card as it was.
    expect(cigarCard(one, { say, pencilled: () => { throw new Error('no chart') } }).note).toBe('Written by you · Maduro')
  })

  it('never says a price, and holds nothing to buy', () => {
    const source = readFileSync(join(here, 'cigar-offer.ts'), 'utf8').replace(/^\s*\/\/.*$/gm, '')
    expect(source).not.toMatch(/price|stock|cart|checkout/i)
  })
})

describe('the catalog as cards', () => {
  // Re-pinned for the closing pass: once one maker is a family, every maker
  // is headed (a maker of one too), so no card lies under another's heading.
  it('deals every cigar once, in the catalog\'s order, a maker with more than one as a family', async () => {
    const [a, b, c] = [await padron(), await padronToro(), await cohiba()]
    const cards = cigarCards([c, a, b], say)
    expect(cards.map(card => [card.label, card.group])).toEqual([
      ['Cohiba Siglo VI', 'Cohiba'],
      ['Padrón 1964 Anniversary Torpedo', 'Padrón'],
      ['Padrón 1926 Toro', 'Padrón'],
    ])
    expect(cards.map(card => card.id)).toEqual([c.sig, a.sig, b.sig])
  })

  it('deals a maker\'s cigars together, so no maker is headed twice (Padrón, Cohiba, Padrón)', async () => {
    const [a, b, c] = [await padron(), await padronToro(), await cohiba()]
    const cards = cigarCards([a, c, b], say)
    expect(cards.map(card => card.group)).toEqual(['Padrón', 'Padrón', 'Cohiba'])
    expect(cards.map(card => card.id)).toEqual([a.sig, b.sig, c.sig])
    // Every maker one cigar: nothing is headed.
    expect(cigarCards([a, c], say).map(card => card.group)).toEqual([undefined, undefined])
  })

  it('deals nothing from a catalog with nothing in it, and leaves out what is no record', async () => {
    expect(cigarCards([], say)).toEqual([])
    const one = await padron()
    expect(cigarCards([one, { ...one, sig: 'not-a-signature' }], say)).toHaveLength(1)
  })

  it('says a source no label was heard for as nothing, never as a key', async () => {
    const one = await padron()
    expect(sourcesNote({ ...one, sources: [] }, say)).toBe('')
  })
})

describe('the house\'s examples as cards', () => {
  const house = async (): Promise<CatalogCigar[]> => Promise.all([
    cigar({ brand: 'Revolución', vitola: 'Robusto', wrapper: 'Habano' }, [], false),
    cigar({ brand: 'Revolución', vitola: 'Toro', wrapper: 'Maduro' }, [], false),
  ])

  /** How cards are said where these are the house's examples. */
  const saying = (examples: readonly CatalogCigar[], by: CigarSay = say): CigarOfferSaid => ({ say: by, house: new Set(examples.map(one => one.sig)) })

  it('each says that it is the house\'s example where a source would be said', async () => {
    const examples = await house()
    const cards = cigarCards(examples, saying(examples))
    expect(cards.map(card => [card.label, card.group, card.note])).toEqual([
      ['Revolución Robusto', 'Revolución', 'The house\'s example · Habano'],
      ['Revolución Toro', 'Revolución', 'The house\'s example · Maduro'],
    ])
    for (const card of cards) expect(card.id).toMatch(/^[0-9a-f]{64}$/)
  })

  it('never shows the key where nobody can say it', async () => {
    const examples = await house()
    const cards = cigarCards(examples, saying(examples, speaking({})))
    expect(cards.map(card => card.note)).toEqual(['Habano', 'Maduro'])
    expect(JSON.stringify(cards)).not.toContain(CIGAR_OFFER_KEYS.house)
  })

  it('one chosen once, held by the catalog as the participant\'s, still says that it is the house\'s example, and never that they wrote it', async () => {
    const examples = await house()
    const chosen: CatalogCigar = { ...examples[1]!, sources: ['mine'] }
    expect(cameFrom(chosen, saying(examples))).toBe('The house\'s example')
    expect(cigarCards([chosen], saying(examples))[0]!.note).toBe('The house\'s example · Maduro')
    // Said without knowing it is the house's, it would pass for a cigar somebody wrote.
    expect(cameFrom(chosen, say)).toBe('Written by you')
  })

  it('one that others offer on their hosts says what it is first, then that they offer it', async () => {
    const examples = await house()
    const offered: CatalogCigar = { ...examples[0]!, sources: ['mine', 'shared'], hosts: ['host.example'] }
    expect(cameFrom(offered, saying(examples))).toBe('The house\'s example · Offered by others')
    // A cigar that is not the house's says its sources as ever.
    expect(cameFrom(await cohiba(), saying(examples))).toBe('Written by you · Offered by others')
  })

  it('laid nearest, it still says that it is the house\'s example before why it is laid there', async () => {
    const examples = await house()
    const smoked: CatalogCigar = { ...examples[1]!, sources: ['mine', 'shared'] }
    const entries: MatchEntry[] = [{ sig: '1'.padStart(64, '0'), cigar: smoked.sig, by: 'ana', aspects: { flavour: ['cedar'] } }]
    const [card] = cigarSuggestions({ catalog: [smoked], entries, query: { aspects: { flavour: ['cedar'] } } }, saying(examples))
    expect(card!.note).toBe('The house\'s example · Offered by others · One person also said Cedar · Maduro')
  })
})

describe('the drawer', () => {
  it('deals each cigar once: the ones laid nearest are not dealt again among the rest', async () => {
    const cards = cigarCards([await padron(), await padronToro(), await cohiba()], say)
    const drawer = cigarDrawer(cards, [cards[1]!])
    expect(drawer.suggestions).toEqual([cards[1]])
    expect(drawer.items).toEqual([cards[0], cards[2]])
  })
})

describe('what an entry already says', () => {
  it('is asked by the words a suggestion is asked with, and only where it says something', () => {
    const held: Record<string, readonly unknown[]> = { flavour: ['cedar', 'Black pepper', '', 3], strength: [], pairing: ['Espresso'], burn: ['even'] }
    expect(entryQuery(word => (held[word] ?? []) as never)).toEqual({ aspects: { flavour: ['cedar', 'Black pepper'], pairing: ['Espresso'] } })
    expect(CIGAR_ASKS).toEqual(['flavour', 'moment', 'strength', 'pairing'])
    expect(CIGAR_WORD).toBe('cigar')
  })

  it('asks nothing of an entry that cannot be read', () => {
    expect(entryQuery(() => { throw new Error('gone') })).toEqual({ aspects: {} })
  })
})

describe('the cards laid nearest', () => {
  const E = (n: number): string => n.toString(16).padStart(64, '0')

  it('are cigars whose smokers said what this entry says, each a card of the catalog with how many said so', async () => {
    const [a, b, c] = [await padron(), await padronToro(), await cohiba()]
    const entries: MatchEntry[] = [
      { sig: E(1), cigar: a.sig, by: 'ana', aspects: { flavour: ['cedar', 'black-pepper'] } },
      { sig: E(2), cigar: a.sig, by: 'ben', aspects: { flavour: ['cedar'] } },
      { sig: E(3), cigar: b.sig, by: 'ana', aspects: { flavour: ['cedar', 'leather', 'cocoa', 'espresso'] } },
      { sig: E(4), cigar: c.sig, by: 'cleo', aspects: { flavour: ['honey'] } },
    ]
    const near = cigarSuggestions({ catalog: [a, b, c], entries, query: { aspects: { flavour: ['cedar', 'black-pepper'] } } }, say)
    expect(near.map(card => card.id)).toEqual([a.sig, b.sig])
    expect(near[0]!.note).toBe('Written by you · 2 people also said Cedar and Black pepper · Maduro')
    expect(near[1]!.note).toBe('Offered by others · One person also said Cedar')
    // Laid nearest, a card is dealt apart: it carries no family.
    expect(near[0]!.group).toBeUndefined()
  })

  it('never lay the cigar already chosen, nor a cigar the catalog does not hold, nor more than asked', async () => {
    const [a, b] = [await padron(), await padronToro()]
    const stranger = await cigar({ brand: 'Nobody Heard Of It' })
    const entries: MatchEntry[] = [
      { sig: E(1), cigar: a.sig, by: 'ana', aspects: { flavour: ['cedar'] } },
      { sig: E(2), cigar: b.sig, by: 'ben', aspects: { flavour: ['cedar'] } },
      { sig: E(3), cigar: stranger.sig, by: 'cleo', aspects: { flavour: ['cedar'] } },
    ]
    const query = { aspects: { flavour: ['cedar'] } }
    expect(cigarSuggestions({ catalog: [a, b], entries, query, exclude: [a.sig] }, say).map(card => card.id)).toEqual([b.sig])
    expect(cigarSuggestions({ catalog: [a, b], entries, query }, say).map(card => card.id).sort()).toEqual([a.sig, b.sig].sort())
    expect(cigarSuggestions({ catalog: [a, b], entries, query, limit: 1 }, say)).toHaveLength(1)
    expect(CIGAR_SUGGESTIONS_MAX).toBe(4)
  })

  it('lay nothing where nothing is asked, nothing was written, or the catalog is empty', async () => {
    const a = await padron()
    const entries: MatchEntry[] = [{ sig: E(1), cigar: a.sig, by: 'ana', aspects: { flavour: ['cedar'] } }]
    expect(cigarSuggestions({ catalog: [a], entries, query: { aspects: {} } }, say)).toEqual([])
    expect(cigarSuggestions({ catalog: [a], entries: [], query: { aspects: { flavour: ['cedar'] } } }, say)).toEqual([])
    expect(cigarSuggestions({ catalog: [], entries, query: { aspects: { flavour: ['cedar'] } } }, say)).toEqual([])
  })

  it('say why without the key where nobody can say it', async () => {
    const a = await padron()
    const entries: MatchEntry[] = [{ sig: E(1), cigar: a.sig, by: 'ana', aspects: { flavour: ['cedar'] } }]
    const near = cigarSuggestions({ catalog: [a], entries, query: { aspects: { flavour: ['cedar'] } } }, speaking({ 'journal.cigar.source.mine': 'Written by you' }))
    expect(near[0]!.note).toBe('Written by you · Maduro')
  })
})

describe('a card chosen', () => {
  it('names its record by its id, where it is one of the cigars offered', async () => {
    const [a, b] = [await padron(), await cohiba()]
    expect(cigarPicked({ label: 'anything', id: a.sig }, [a, b])).toBe(a.sig)
    expect(cigarPicked({ label: 'anything', id: 'f'.repeat(64) }, [a, b])).toBeNull()
  })

  it('names its record by its words given back, as written or as the page\'s language says them', async () => {
    const a = await padron()
    const heard = await cigar({ brand: 'Oliva', vitola: 'Robusto' }, ['shared'], false)
    const japanese = speaking({ 'journal.choice.vitola.robusto': 'ロブスト' })
    expect(cigarPicked({ label: 'padrón 1964 anniversary torpedo' }, [a, heard])).toBe(a.sig)
    expect(cigarPicked({ label: 'Oliva ロブスト' }, [a, heard], japanese)).toBe(heard.sig)
    expect(cigarPicked({ label: 'Oliva ロブスト' }, [a, heard])).toBeNull()
    expect(cigarPicked({ label: '' }, [a])).toBeNull()
    expect(cigarPicked(null, [a])).toBeNull()
  })
})

describe('words written on the blank card', () => {
  it('name the one cigar they name: its maker and its line, and no other cigar', async () => {
    const [a, b, c] = [await padron(), await padronToro(), await cohiba()]
    expect(cigarNamed('Padrón 1964 Anniversary', [a, b, c])).toBe(a.sig)
    expect(cigarNamed('padrón 1964 anniversary torpedo', [a, b, c])).toBe(a.sig)
    // The maker alone names none of several, nor a cigar whose line it does not say.
    expect(cigarNamed('Padrón', [a, b, c])).toBeNull()
    expect(cigarNamed('Padrón', [a])).toBeNull()
    expect(cigarNamed('Cohiba Siglo VI', [a, b, c])).toBe(c.sig)
    expect(cigarNamed('', [a])).toBeNull()
    expect(cigarNamed(7, [a])).toBeNull()
  })

  it('are read as a cigar\'s own: a known maker, then its line, a vitola said last', async () => {
    const catalog = [await padron()]
    expect(cigarWords('Padrón 1926 Serie Toro', { catalog, say })).toEqual({ brand: 'Padrón', line: '1926 Serie', vitola: 'Toro' })
    // A maker nobody has written: everything before the vitola is the maker, as written.
    expect(cigarWords('Arturo Fuente  Robusto', { catalog, say })).toEqual({ brand: 'Arturo Fuente', vitola: 'Robusto' })
    expect(cigarWords('Arturo Fuente', { catalog, say })).toEqual({ brand: 'Arturo Fuente' })
    // A vitola of two words.
    expect(cigarWords('Oliva Serie V Petit Corona', { say })).toEqual({ brand: 'Oliva Serie V', vitola: 'Petit Corona' })
  })

  it('never read one word alone as only a vitola: a cigar needs a maker', () => {
    expect(cigarWords('Robusto', { say })).toEqual({ brand: 'Robusto' })
    // Nor a vitola of two words as a maker called by its first: `Petit Corona` alone is all there is to go on.
    expect(cigarWords('Petit Corona', { say: speaking({ ...WORDS, 'journal.choice.vitola.corona': 'Corona' }) })).toEqual({ brand: 'Petit Corona' })
  })

  it('hear a vitola in the page\'s language where the vitolas there are are handed over, and keep its own word', () => {
    const japanese = speaking({ 'journal.choice.vitola.robusto': 'ロブスト', 'journal.choice.vitola.toro': 'トロ' })
    expect(cigarWords('Oliva ロブスト', { say: japanese, vitolas: ['robusto', 'toro'] })).toEqual({ brand: 'Oliva', vitola: 'Robusto' })
    // With the list, a word the list does not hold is no vitola, whatever the words can say.
    expect(cigarWords('Oliva Torpedo', { say, vitolas: ['robusto', 'toro'] })).toEqual({ brand: 'Oliva Torpedo' })
    // Without it, and without words, nothing is taken for a vitola.
    expect(cigarWords('Oliva Robusto')).toEqual({ brand: 'Oliva Robusto' })
  })

  it('are nothing where nothing was written', () => {
    expect(cigarWords('   ')).toBeNull()
    expect(cigarWords(undefined)).toBeNull()
  })
})

describe('the helpers every offer of cigars shares', () => {
  it('unfolds a record\'s word as a maker\'s name is written', () => {
    expect(unfoldedWord('arturo-fuente')).toBe('Arturo Fuente')
    expect(unfoldedWord(undefined)).toBe('')
  })

  it('writes that unfolding once: the offer says the catalog shim\'s own', async () => {
    expect(unfoldedWord).toBe((await import('../../cigar/catalog-view.js')).unfoldedWord)
    const source = readFileSync(join(here, 'cigar-offer.ts'), 'utf8')
    expect(source).not.toMatch(/toLocaleUpperCase/)
  })

  it('names a starter answer in the page\'s language, and falls back where it is no id or has no name', () => {
    expect(starterName(say, 'flavour', 'Black pepper', 'x')).toBe('Black pepper')
    expect(starterName(say, 'flavour', 'wet dog', 'wet dog')).toBe('wet dog')
    expect(starterName(say, 'flavour', 'Crème brûlée', 'as typed')).toBe('as typed')
  })
})

describe('where it lives', () => {
  it('imports no artifact: a page, a seal and the humidor may all read it', () => {
    for (const file of ['cigar-offer.ts', 'cigar-chooser.ts', 'house-cigars.ts']) {
      const source = readFileSync(join(here, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      const named = [...source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)].map(m => m[1]!)
      expect(named.filter(spec => spec.includes('/artifacts/')), file).toEqual([])
    }
  })
})
