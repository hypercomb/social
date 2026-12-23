// revolucionstyle.com/journal/entry/entry-name.spec.ts
//
// WHAT A NEW SMOKE'S TILE IS CALLED (W1-28, D-4). The cigar's slug, the
// writer's day and six hex of the entry's first signature (else the writer's
// key); two writers in the same minute never mint the same molecule; reserved
// pool words and trait words are refused, and so is a name that is not its
// own spelling.

import { describe, expect, it } from 'vitest'
import { moleculeKey } from '@hypercomb/core'
import { makeCigarRecord, type CigarRecordDocument } from '../../cigar/cigar-record.js'
import {
  ENTRY_NAME_LIMITS,
  ENTRY_NAME_REFUSALS,
  cigarSlug,
  entryDate,
  entryName,
  entryNameRefusal,
  entrySuffix,
  isEntryNameSpelled,
} from './entry-name.js'
import { makeJournalDocument, newJournalSalt } from './journal-document.js'

/** A local time, as the writer's clock says it, in whole seconds. */
const at = (year: number, month: number, day: number, hour = 21, minute = 30, second = 0): number =>
  Math.floor(new Date(year, month - 1, day, hour, minute, second).getTime() / 1000)

const record = async (written: Record<string, string>): Promise<CigarRecordDocument> => {
  const made = await makeCigarRecord(written)
  if (!made.ok) throw new Error(`refused: ${made.refusal.code}`)
  return made.record
}

/** An entry's first signature, as entry-create mints it: a fresh salt each time. */
const firstSig = async (when: number, cigar?: string): Promise<string> => {
  const made = await makeJournalDocument({ when, ...(cigar ? { cigar } : {}), salt: newJournalSalt() })
  if (!made.ok) throw new Error(`refused: ${made.refusal.code}`)
  return made.sig
}

const SIG_A = 'ab12cd'.padEnd(64, '0')
const SIG_B = 'ab12ce'.padEnd(64, '1')
const KEY_A = '3f9a1c'.padEnd(64, 'e')
const KEY_B = '77aa01'.padEnd(64, 'f')

describe('the name of a new entry', () => {
  it('is the cigar, the day and six hex of the first signature', async () => {
    const cigar = await record({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', wrapper: 'Maduro' })
    const named = entryName({ cigar, when: at(2026, 12, 9), sig: SIG_A })
    expect(named).toEqual({ ok: true, name: 'padrón-1964-anniversary-torpedo-2026-12-09-ab12cd' })
    if (named.ok) expect(isEntryNameSpelled(named.name)).toBe(true)
  })

  it('leaves the cigar out while none is chosen', () => {
    expect(entryName({ when: at(2026, 12, 9), sig: SIG_A })).toEqual({ ok: true, name: '2026-12-09-ab12cd' })
    expect(entryName({ cigar: null, when: at(2026, 12, 9), sig: SIG_A })).toEqual({ ok: true, name: '2026-12-09-ab12cd' })
  })

  it('takes the writer\'s day, not the day in Greenwich', () => {
    expect(entryDate(at(2026, 12, 9, 0, 0, 1))).toBe('2026-12-09')
    expect(entryDate(at(2026, 12, 9, 23, 59, 59))).toBe('2026-12-09')
    expect(entryDate(at(2027, 1, 1, 0, 0, 0))).toBe('2027-01-01')
  })

  it('takes the suffix from the key only when there is no signature', () => {
    expect(entryName({ when: at(2026, 12, 9), key: KEY_A })).toEqual({ ok: true, name: '2026-12-09-3f9a1c' })
    expect(entryName({ when: at(2026, 12, 9), sig: SIG_A, key: KEY_A })).toEqual({ ok: true, name: '2026-12-09-ab12cd' })
    expect(entrySuffix(SIG_A.toUpperCase())).toBe('ab12cd')
  })

  it('is refused, never mended, for a time, a signature or a key the format does not hold', () => {
    expect(entryName({ when: -1, sig: SIG_A })).toEqual({ ok: false, refusal: 'when' })
    expect(entryName({ when: 1.5, sig: SIG_A })).toEqual({ ok: false, refusal: 'when' })
    expect(entryName({ when: Date.now(), sig: SIG_A })).toEqual({ ok: false, refusal: 'when' })
    expect(entryName({ when: at(2026, 12, 9) })).toEqual({ ok: false, refusal: 'suffix' })
    expect(entryName({ when: at(2026, 12, 9), key: 'not-a-key' })).toEqual({ ok: false, refusal: 'suffix' })
    // A signature that is not one is refused, not passed over for the key, which would say who wrote it.
    expect(entryName({ when: at(2026, 12, 9), sig: 'xyz', key: KEY_A })).toEqual({ ok: false, refusal: 'suffix' })
  })

  it('lists every code it refuses with', () => {
    expect([...ENTRY_NAME_REFUSALS].sort()).toEqual(['reserved', 'spelling', 'suffix', 'trait', 'when'])
  })
})

describe('two writers in the same minute', () => {
  it('get different names for the same cigar, each from their own first signature', async () => {
    const cigar = await record({ brand: 'Padrón', line: '1964 Anniversary' })
    const when = at(2026, 12, 9, 21, 30, 0)
    const other = at(2026, 12, 9, 21, 30, 59)
    const mine = entryName({ cigar, when, sig: await firstSig(when) })
    const theirs = entryName({ cigar, when: other, sig: await firstSig(other) })
    expect(mine.ok && theirs.ok).toBe(true)
    if (!mine.ok || !theirs.ok) return
    expect(mine.name).not.toBe(theirs.name)
    // Different molecules, not two spellings of one: the hive folds them apart.
    expect(moleculeKey(mine.name)).not.toBe(moleculeKey(theirs.name))
    expect(mine.name.slice(0, -6)).toBe(theirs.name.slice(0, -6))
  })

  it('get different names by their keys when neither has a document yet', () => {
    const when = at(2026, 12, 9)
    const mine = entryName({ when, key: KEY_A })
    const theirs = entryName({ when, key: KEY_B })
    expect(mine).not.toEqual(theirs)
  })

  it('agree on nothing but the cigar and the day across many entries', async () => {
    const cigar = await record({ brand: 'Arturo Fuente', line: 'Hemingway' })
    const when = at(2026, 12, 9)
    const names = new Set<string>()
    for (let n = 0; n < 40; n++) {
      const named = entryName({ cigar, when, sig: await firstSig(when) })
      if (named.ok) names.add(named.name)
    }
    expect(names.size).toBe(40)
  })

  it('differ in a suffix that changes with the signature, not with anything guessable', () => {
    expect(entryName({ when: at(2026, 12, 9), sig: SIG_A })).not.toEqual(entryName({ when: at(2026, 12, 9), sig: SIG_B }))
  })
})

describe('the cigar\'s slug', () => {
  it('is the brand, line and vitola as the hive folds a name, in any script', async () => {
    expect(cigarSlug(await record({ brand: 'İstanbul Reserva' }))).toBe('istanbul-reserva')
    expect(cigarSlug(await record({ brand: 'Hoyo de Monterrey', line: 'Epicure No. 2' }))).toBe('hoyo-de-monterrey-epicure-no-2')
    expect(cigarSlug(await record({ brand: '葉巻', line: '特選' }))).toBe('葉巻-特選')
    expect(cigarSlug(undefined)).toBe('')
  })

  it('is cut at a word to leave room for the day and the suffix, and the name stays a name', async () => {
    const cigar = await record({
      brand: 'Gran Habano',
      line: 'Corojo Number Five Limited Reserve Extraordinary Edition',
      vitola: 'Gran Robusto',
    })
    const slug = cigarSlug(cigar)
    expect(slug.length).toBeLessThanOrEqual(ENTRY_NAME_LIMITS.slug)
    expect(slug).toBe('gran-habano')
    const named = entryName({ cigar, when: at(2026, 12, 9), sig: SIG_A })
    expect(named.ok).toBe(true)
    if (named.ok) {
      expect(named.name.length).toBeLessThanOrEqual(ENTRY_NAME_LIMITS.name)
      expect(isEntryNameSpelled(named.name)).toBe(true)
    }
  })

  it('takes the first letters of one word longer than the slug alone', async () => {
    const cigar = await record({ brand: 'A'.repeat(70) })
    expect(cigarSlug(cigar)).toBe('a'.repeat(ENTRY_NAME_LIMITS.slug))
  })

  it('is a fixed point of the hive\'s fold, so the name is the molecule it says', async () => {
    for (const brand of ['Padrón', 'Cohiba Behike', 'La Flor Dominicana', 'Ñ Selección', 'हवाना']) {
      const named = entryName({ cigar: await record({ brand }), when: at(2026, 12, 9), sig: SIG_A })
      expect(named.ok).toBe(true)
      if (named.ok) expect(moleculeKey(named.name)).toBe(named.name)
    }
  })
})

describe('names refused at the naming gesture', () => {
  it('refuses a reserved pool word', () => {
    expect(entryNameRefusal('bees')).toBe('reserved')
    expect(entryNameRefusal('dependencies')).toBe('reserved')
    expect(entryNameRefusal('websites')).toBe(null)
  })

  it('refuses a trait word, compared as the hive folds a name', () => {
    expect(entryNameRefusal('scroll', ['cigar', 'scroll'])).toBe('trait')
    expect(entryNameRefusal('cigar', ['Cigar'])).toBe('trait')
    expect(entryNameRefusal('cigar-2026-12-09-ab12cd', ['cigar', 'scroll'])).toBe(null)
  })

  it('refuses a name that is not its own spelling', () => {
    expect(entryNameRefusal('Padron-2026')).toBe('spelling')
    expect(entryNameRefusal('padron 2026')).toBe('spelling')
    expect(entryNameRefusal('padron--2026')).toBe('spelling')
    expect(entryNameRefusal('-padron')).toBe('spelling')
    expect(entryNameRefusal('')).toBe('spelling')
    expect(entryNameRefusal('a'.repeat(65))).toBe('spelling')
  })

  it('never answers a name the trait list names', () => {
    const named = entryName({ when: at(2026, 12, 9), sig: SIG_A }, ['2026-12-09-ab12cd'])
    expect(named).toEqual({ ok: false, refusal: 'trait' })
  })
})
