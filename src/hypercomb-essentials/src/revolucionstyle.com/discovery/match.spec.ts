// revolucionstyle.com/discovery/match.spec.ts
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isSignature } from '@hypercomb/core'
import { makeCigarRecord } from '../cigar/cigar-record.js'
import { starterListOf, type StarterList } from '../journal/choices/choice-list.js'
import { makeJournalDocument, newJournalSalt, type JournalDocument } from '../journal/entry/journal-document.js'
import {
  MATCH_THRESHOLD, matchEntry, queryOfEntry, setSimilarity, suggestCigars,
  type MatchEntry, type MatchQuery,
} from './match.js'

// Signatures said by a letter, so a cigar or an entry is easy to read in a failure.
const sig = (letter: string): string => letter.repeat(64)
const PADRON = sig('a')
const OLIVA = sig('b')
const FUENTE = sig('c')
const DAVIDOFF = sig('d')

const flavour = (...values: string[]): MatchQuery => ({ aspects: { flavour: values } })

const entry = (cigar: string, aspects: Record<string, string[]>, extra: Partial<MatchEntry> = {}): MatchEntry =>
  ({ cigar, aspects, ...extra })

const shuffled = <T,>(items: readonly T[], seed: number): T[] => {
  const out = [...items]
  let s = seed
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648
    const j = s % (i + 1)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

describe('setSimilarity: the Jaccard index of the deleted discovery service', () => {
  it('is shared over union', () => {
    expect(setSimilarity(['cedar', 'pepper'], ['cedar', 'pepper'])).toBe(1)
    expect(setSimilarity(['cedar', 'pepper'], ['cedar', 'leather'])).toBeCloseTo(1 / 3)
    expect(setSimilarity(['cedar'], ['leather'])).toBe(0)
  })

  it('joins values by the fold: "Black Pepper" and "black-pepper" are one value', () => {
    expect(setSimilarity(['Black Pepper', 'Cedar'], ['black-pepper', 'cedar'])).toBe(1)
    // An accent is part of the word, as the fold says.
    expect(setSimilarity(['Padrón'], ['Padron'])).toBe(0)
  })

  it('counts a value once however often it is said, and drops what is nothing', () => {
    expect(setSimilarity(['cedar', 'Cedar', ' cedar '], ['cedar'])).toBe(1)
    expect(setSimilarity(['cedar', '', 7 as unknown as string, null as unknown as string], ['cedar'])).toBe(1)
  })

  it('scores two empty sets 0, not 1 as the old service did: nothing shared suggests nothing', () => {
    expect(setSimilarity([], [])).toBe(0)
  })

  it('reads old display text through a starter list', () => {
    const list = starterListOf({
      kind: 'choice-list', word: 'flavour',
      values: [{ id: 'black-pepper', was: ['Pepper (black)'] }, { id: 'cedar' }],
    })
    expect(list).not.toBeNull()
    expect(setSimilarity(['Pepper (black)'], ['black-pepper'], list)).toBe(1)
    expect(setSimilarity(['Pepper (black)'], ['black-pepper'])).toBe(0)
  })
})

describe('suggestCigars: only cigars somebody recorded', () => {
  const entries: MatchEntry[] = [
    entry(PADRON, { flavour: ['cedar', 'pepper', 'cocoa'] }, { by: 'ana' }),
    entry(OLIVA, { flavour: ['cedar', 'leather'] }, { by: 'ben' }),
    entry(FUENTE, { flavour: ['grass', 'hay'] }, { by: 'cy' }),
  ]

  it('answers cigar record signatures, best first, and only those the entries name', () => {
    const got = suggestCigars(flavour('cedar', 'pepper'), entries)
    expect(got.map(s => s.cigar)).toEqual([PADRON, OLIVA])
    for (const one of got) expect(isSignature(one.cigar)).toBe(true)
    const named = new Set(entries.map(e => e.cigar))
    for (const one of got) expect(named.has(one.cigar)).toBe(true)
    expect(got[0]!.score).toBeCloseTo(2 / 3)
    expect(got[1]!.score).toBeCloseTo(1 / 3)
  })

  it('answers nothing from no entries: there is no catalog to fall back on', () => {
    expect(suggestCigars(flavour('cedar'), [])).toEqual([])
  })

  it('answers nothing to an empty question', () => {
    expect(suggestCigars({ aspects: {} }, entries)).toEqual([])
    expect(suggestCigars(flavour(), entries)).toEqual([])
    expect(suggestCigars(flavour('', '  '), entries)).toEqual([])
    expect(suggestCigars(undefined as unknown as MatchQuery, entries)).toEqual([])
  })

  it('never suggests a cigar that shares nothing, whatever the threshold', () => {
    const got = suggestCigars(flavour('cedar'), entries, { threshold: 0 })
    expect(got.map(s => s.cigar)).not.toContain(FUENTE)
    expect(suggestCigars(flavour('cedar'), entries, { threshold: -1 }).map(s => s.cigar)).not.toContain(FUENTE)
  })

  it('applies the threshold, 0.2 by default', () => {
    expect(MATCH_THRESHOLD).toBe(0.2)
    // OLIVA shares one of four values: 0.25 passes 0.2 and fails 0.3.
    const query = flavour('cedar', 'pepper', 'cocoa')
    expect(suggestCigars(query, entries).map(s => s.cigar)).toEqual([PADRON, OLIVA])
    expect(suggestCigars(query, entries, { threshold: 0.3 }).map(s => s.cigar)).toEqual([PADRON])
  })

  it('leaves out excluded cigars and honours the limit', () => {
    const query = flavour('cedar', 'pepper')
    expect(suggestCigars(query, entries, { exclude: [PADRON] }).map(s => s.cigar)).toEqual([OLIVA])
    expect(suggestCigars(query, entries, { limit: 1 }).map(s => s.cigar)).toEqual([PADRON])
    expect(suggestCigars(query, entries, { limit: 0 })).toEqual([])
  })

  it('skips an entry without a cigar record signature', () => {
    const got = suggestCigars(flavour('cedar'), [
      { aspects: { flavour: ['cedar'] } },
      entry('Padron 1964', { flavour: ['cedar'] }),
      entry(PADRON.toUpperCase(), { flavour: ['cedar'] }),
      entry(OLIVA, { flavour: ['cedar'] }),
      null as unknown as MatchEntry,
    ])
    expect(got.map(s => s.cigar)).toEqual([OLIVA])
  })

  it('says what was asked that its writers also said, as the question spelled it, in the question\'s order', () => {
    const got = suggestCigars(
      { aspects: { flavour: ['Pepper', 'Cedar', 'Cocoa'], moment: ['Evening'] } },
      [entry(PADRON, { flavour: ['cedar', 'pepper'], moment: ['morning'] }, { by: 'ana' }),
       entry(PADRON, { flavour: ['cocoa'] }, { by: 'ben' })],
    )
    expect(got).toHaveLength(1)
    expect(got[0]!.because).toEqual({ flavour: ['Pepper', 'Cedar', 'Cocoa'] })
    expect(Object.keys(got[0]!.because)).not.toContain('moment')
  })
})

describe('suggestCigars: many words, by weight', () => {
  const both = { aspects: { flavour: ['cedar', 'pepper'], moment: ['evening'] } }

  it('scores an entry over the words both it and the question answer', () => {
    // Answers only flavour, perfectly: moment is no evidence either way.
    expect(matchEntry(both, entry(PADRON, { flavour: ['cedar', 'pepper'] }))).toBe(1)
    // Answers both: flavour 1, moment 0, equal weights.
    expect(matchEntry(both, entry(PADRON, { flavour: ['cedar', 'pepper'], moment: ['morning'] }))).toBe(0.5)
    // Answers neither word asked.
    expect(matchEntry(both, entry(PADRON, { strength: ['mild'] }))).toBeNull()
    expect(matchEntry(both, entry(PADRON, { flavour: [] }))).toBeNull()
    expect(matchEntry(both, { cigar: PADRON })).toBeNull()
  })

  it('weighs words, and a weight of 0 or nonsense drops a word', () => {
    const e = entry(PADRON, { flavour: ['cedar', 'pepper'], moment: ['morning'] })
    expect(matchEntry(both, e, { weights: { flavour: 3 } })).toBe(0.75)
    expect(matchEntry(both, e, { weights: { moment: 0 } })).toBe(1)
    expect(matchEntry(both, e, { weights: { moment: Number.NaN } })).toBe(1)
    expect(matchEntry(both, e, { weights: { moment: -2 } })).toBe(1)
    expect(matchEntry(both, e, { weights: { flavour: 0, moment: 0 } })).toBeNull()
  })

  it('spells no word of its own: whatever words the question answers are the words matched', () => {
    const query = { aspects: { flavors: ['cedar'], 'pairing': ['rum'] } }
    const got = suggestCigars(query, [
      entry(PADRON, { flavors: ['Cedar'], pairing: ['Rum'] }),
      entry(OLIVA, { flavour: ['cedar'] }),
    ])
    expect(got.map(s => s.cigar)).toEqual([PADRON])
    expect(got[0]!.score).toBe(1)
  })

  it('reads each word through its own starter list', () => {
    const moment = starterListOf({
      kind: 'choice-list', word: 'moment',
      values: [{ id: 'after-dinner', was: ['After a meal'] }],
    }) as StarterList
    const got = suggestCigars(
      { aspects: { moment: ['after-dinner'] } },
      [entry(PADRON, { moment: ['After a meal'] })],
      { lists: { moment } },
    )
    expect(got.map(s => s.score)).toEqual([1])
    expect(got[0]!.because).toEqual({ moment: ['after-dinner'] })
  })

  it('does not reward stuffing: an entry naming every flavour loses to one that names what was asked', () => {
    const every = Array.from({ length: 30 }, (_, i) => `flavour-${i}`).concat(['cedar', 'pepper'])
    const got = suggestCigars(flavour('cedar', 'pepper'), [
      entry(PADRON, { flavour: every }, { by: 'stuffer' }),
      entry(OLIVA, { flavour: ['cedar', 'pepper'] }, { by: 'honest' }),
    ], { threshold: 0 })
    expect(got.map(s => s.cigar)).toEqual([OLIVA, PADRON])
    expect(got[1]!.score).toBeLessThan(MATCH_THRESHOLD)
  })
})

describe('suggestCigars: one voice per writer, one count per entry', () => {
  it('averages a writer\'s entries into one voice, so a prolific writer does not outweigh the rest', () => {
    const many = Array.from({ length: 6 }, (_, i) =>
      entry(PADRON, { flavour: ['cedar', 'pepper'] }, { by: 'ana', sig: sig(String(i)) }))
    const got = suggestCigars(flavour('cedar', 'pepper'), [
      ...many,
      entry(PADRON, { flavour: ['cedar', 'grass', 'hay'] }, { by: 'ben' }),
    ])
    expect(got).toHaveLength(1)
    // ana's six entries are one voice at 1; ben's is 0.25. The mean of voices, not of entries.
    expect(got[0]!.score).toBeCloseTo((1 + 0.25) / 2)
    expect(got[0]!.people).toBe(2)
    expect(got[0]!.entries).toBe(7)
  })

  it('counts the same entry heard from two hosts once', () => {
    const one = entry(PADRON, { flavour: ['cedar'] }, { by: 'ana', sig: sig('e') })
    const got = suggestCigars(flavour('cedar'), [one, { ...one }, { ...one }])
    expect(got[0]!.entries).toBe(1)
  })

  it('takes an entry with no writer as its own voice', () => {
    const got = suggestCigars(flavour('cedar'), [
      entry(PADRON, { flavour: ['cedar'] }),
      entry(PADRON, { flavour: ['cedar', 'hay'] }),
    ])
    expect(got[0]!.people).toBe(2)
    expect(got[0]!.score).toBeCloseTo(0.75)
  })

  it('breaks a tie by people, then entries, then the signature', () => {
    const got = suggestCigars(flavour('cedar'), [
      entry(DAVIDOFF, { flavour: ['cedar'] }, { by: 'ana' }),
      entry(OLIVA, { flavour: ['cedar'] }, { by: 'ana' }),
      entry(FUENTE, { flavour: ['cedar'] }, { by: 'ana' }),
      entry(FUENTE, { flavour: ['cedar'] }, { by: 'ana' }),
      entry(PADRON, { flavour: ['cedar'] }, { by: 'ana' }),
      entry(PADRON, { flavour: ['cedar'] }, { by: 'ben' }),
    ])
    expect(got.map(s => s.cigar)).toEqual([PADRON, FUENTE, OLIVA, DAVIDOFF])
  })

  it('gives the same answer for the same entries in any order', () => {
    const pool: MatchEntry[] = []
    const cigars = [PADRON, OLIVA, FUENTE, DAVIDOFF]
    const words = ['cedar', 'pepper', 'cocoa', 'leather', 'hay', 'nutmeg', 'coffee']
    for (let i = 0; i < 40; i++) {
      const flavours = words.filter((_, w) => ((i * 7 + w * 3) % 5) < 2)
      pool.push(entry(cigars[i % 4]!, { flavour: flavours, moment: i % 3 ? ['evening'] : ['morning'] }, { by: `w${i % 9}` }))
    }
    const query = { aspects: { flavour: ['Cedar', 'Cocoa', 'Coffee'], moment: ['Evening'] } }
    const first = suggestCigars(query, pool, { threshold: 0 })
    expect(first.length).toBeGreaterThan(1)
    for (const seed of [1, 2, 3, 42]) {
      expect(suggestCigars(query, shuffled(pool, seed), { threshold: 0 })).toEqual(first)
    }
  })
})

describe('queryOfEntry: more like this one', () => {
  it('asks what an entry says under the given words', () => {
    const doc = { aspects: { flavour: ['cedar'], moment: ['evening'], vitola: ['toro'], burn: [] } }
    expect(queryOfEntry(doc, ['flavour', 'moment', 'burn', 'pairing'])).toEqual({
      aspects: { flavour: ['cedar'], moment: ['evening'] },
    })
    expect(queryOfEntry({}, ['flavour'])).toEqual({ aspects: {} })
  })
})

describe('real entries (CT3) naming real cigar records (CT5)', () => {
  it('suggests the records people wrote about, and joins a phone\'s spelling to the held one', async () => {
    const padron = await makeCigarRecord({ brand: 'Padrón', line: '1964', vitola: 'Petit Corona' })
    const phone = await makeCigarRecord({ brand: 'padrón', line: '1964', vitola: 'petit-corona' })
    const oliva = await makeCigarRecord({ brand: 'Oliva', line: 'Serie V' })
    if (!padron.ok || !phone.ok || !oliva.ok) throw new Error('a cigar record was refused')
    expect(phone.sig).toBe(padron.sig)

    const write = async (cigar: string, aspects: Record<string, string[]>): Promise<MatchEntry> => {
      const doc: JournalDocument = { when: 1_765_000_000, cigar, aspects, salt: newJournalSalt() }
      const made = await makeJournalDocument(doc)
      if (!made.ok) throw new Error(`an entry was refused: ${made.refusal.code}`)
      return made.journal
    }
    const entries = [
      await write(padron.sig, { flavour: ['cedar', 'cocoa'], moment: ['evening'] }),
      await write(phone.sig, { flavour: ['Cedar', 'Leather'] }),
      await write(oliva.sig, { flavour: ['pepper'], moment: ['morning'] }),
    ]
    const asked = queryOfEntry(entries[0]!, ['flavour', 'moment'])
    const got = suggestCigars(asked, entries, { threshold: 0 })
    expect(got.map(s => s.cigar)).toEqual([padron.sig])
    expect(got[0]!.entries).toBe(2)
    // "More like this one", leaving this one's cigar out: nobody else wrote anything like it.
    expect(suggestCigars(asked, entries, { exclude: [padron.sig] })).toEqual([])
  })
})

describe('purity', () => {
  it('registers nothing and reaches for no store, network or page', () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'match.ts'), 'utf8')
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(line => !line.trimStart().startsWith('//')).join('\n')
    expect(code).not.toMatch(/\bioc\b|\bregister\w*\(|\bwindow\b|\bdocument\b|\bfetch\(|localStorage|indexedDB|navigator|getDirectory|emitEffect|dispatchEvent/)
    // Its imports: core, and the value fold of the choices contract (CT6). Nothing else.
    const imports = [...code.matchAll(/from '([^']+)'/g)].map(m => m[1])
    expect(imports).toEqual(['@hypercomb/core', '../journal/choices/choice-list.js'])
  })
})
