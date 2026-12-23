// revolucionstyle.com/cigar/cigar-record.spec.ts
import { describe, expect, it } from 'vitest'
import { SCOPED_POOL_MEANINGS, SignatureService, isSignature, poolKindOfMeaning, spellPoolMeaning } from '@hypercomb/core'
import {
  CIGAR_RECORD_FIELDS,
  CIGAR_RECORD_KEY,
  CIGAR_RECORD_LIMITS,
  CIGAR_RECORD_MEANING,
  CIGAR_RECORD_REFUSAL_CODES,
  cigarRecordBytes,
  cigarRecordRefusal,
  cigarWord,
  cigarWordsSpelled,
  makeCigarRecord,
  parseCigarRecord,
  readCigarWords,
  type CigarRecordRefusal,
  type CigarRecordRefusalCode,
} from './cigar-record.js'
import { foldValue } from './cigar-words.js'

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

// Characters said by number, so the source holds none an editor could fold or hide.
const ACUTE = String.fromCharCode(0x301)          // a combining acute accent
const CARON = String.fromCharCode(0x30c)          // a combining caron
const DOT_ABOVE = String.fromCharCode(0x307)      // a combining dot above
const E_ACUTE = String.fromCharCode(0xe9)         // e with its accent, as one letter
const DOTTED_I = String.fromCharCode(0x130)       // a dotted capital I
const RLO = String.fromCharCode(0x202e)           // a right-to-left override
const NUL = String.fromCharCode(0)
const LONE_SURROGATE = String.fromCharCode(0xd83d)
// Hindi writes its vowels as marks: ka, a vowel sign, ma. Two words, one consonant frame.
const KIM = String.fromCharCode(0x915, 0x93f, 0x92e)
const KAAM = String.fromCharCode(0x915, 0x93e, 0x92e)
// Arabic written with its vowel marks: two words on the same three consonants.
const ASAL = String.fromCharCode(0x639, 0x64e, 0x633, 0x64e, 0x644)
const USUL = String.fromCharCode(0x639, 0x64f, 0x633, 0x64f, 0x644)

/** A record's bytes as a stranger might spell them: whatever JSON the fields give. */
const raw = (fields: Record<string, unknown>): Uint8Array => utf8(JSON.stringify(fields))

const WRITTEN = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Petit Corona', wrapper: 'Maduro', origin: 'Nicaragua' }
const FOLDED = { brand: 'padrón', line: '1964-anniversary', vitola: 'petit-corona', wrapper: 'maduro', origin: 'nicaragua' }

const made = async (written: unknown) => {
  const result = await makeCigarRecord(written)
  if (!result.ok) throw new Error(`refused: ${result.refusal.code}`)
  return result
}

/** The holes each code's sentence may fill: the names its refusals always carry, and no others. */
const HOLES: Record<CigarRecordRefusalCode, readonly string[]> = {
  notBytes: [], tooLarge: ['max'], notUtf8: [], notJson: [], notObject: [], sigMismatch: [],
  version: ['key'], salted: [], unknownField: ['key'], noBrand: [], notText: ['field'], notLine: ['field', 'max'],
  notWord: ['field'], notFolded: ['field'], spelling: [], unread: [],
}

/** Every refusal this file is handed passes here: a listed code, under its sentence's key, filling that code's holes. */
const listed = (refusal: CigarRecordRefusal): CigarRecordRefusal => {
  expect(CIGAR_RECORD_REFUSAL_CODES).toContain(refusal.code)
  expect(refusal.key).toBe(`journal.cigar.refusal.${refusal.code}`)
  expect(Object.keys(refusal.params).sort(), refusal.code).toEqual([...HOLES[refusal.code]].sort())
  return refusal
}

/** Why bytes were refused, by code. 'ok' when they were not. */
const parsedCode = async (bytes: Uint8Array, expectedSig?: string): Promise<string> => {
  const parsed = await parseCigarRecord(bytes, expectedSig)
  return parsed.ok ? 'ok' : listed(parsed.refusal).code
}

/** Why written words were refused, by code, the same from both doors. */
const writtenCode = async (written: unknown): Promise<string> => {
  const read = readCigarWords(written)
  const built = await makeCigarRecord(written)
  expect(built.ok).toBe(read.ok)
  if (read.ok || built.ok) return 'ok'
  expect(built.refusal).toEqual(read.refusal)
  return listed(read.refusal).code
}

describe('a cigar record: one cigar, one signature (CT5)', () => {
  it('is the five words folded, in one order, under its own key', async () => {
    const cigar = await made(WRITTEN)
    expect(text(cigar.bytes)).toBe(
      '{"cigars:record":1,"brand":"padrón","line":"1964-anniversary","vitola":"petit-corona","wrapper":"maduro","origin":"nicaragua"}',
    )
    expect(cigar.record).toEqual({ ...FOLDED, sig: cigar.sig })
    expect(isSignature(cigar.sig)).toBe(true)
    expect(cigar.sig).toBe(await sha(cigar.bytes))
    expect(Object.isFrozen(cigar.record)).toBe(true)
  })

  it('needs only a brand, and leaves out what was not said', async () => {
    const cigar = await made({ brand: 'Cohiba' })
    expect(text(cigar.bytes)).toBe('{"cigars:record":1,"brand":"cohiba"}')
    const some = await made({ brand: 'Cohiba', vitola: 'Robusto' })
    expect(text(some.bytes)).toBe('{"cigars:record":1,"brand":"cohiba","vitola":"robusto"}')
    // Less said is another cigar, never the same one with holes.
    expect(some.sig).not.toBe(cigar.sig)
  })

  it('names its table by the meaning the store spells unchanged', () => {
    expect(CIGAR_RECORD_MEANING).toBe('cigars:record')
    expect(CIGAR_RECORD_KEY).toBe(CIGAR_RECORD_MEANING)
    // The funnel every pool address passes through leaves it alone. The
    // plan's first spelling, `cigar:record`, does not survive it.
    expect(spellPoolMeaning(CIGAR_RECORD_MEANING)).toBe(CIGAR_RECORD_MEANING)
    expect(spellPoolMeaning('cigar:record')).not.toBe('cigar:record')
    // The core seeds this table, under this spelling and no other, as a set of rows that travel.
    expect(SCOPED_POOL_MEANINGS).toContain(CIGAR_RECORD_MEANING)
    expect(SCOPED_POOL_MEANINGS).not.toContain('cigar:record')
    expect(poolKindOfMeaning(CIGAR_RECORD_MEANING)?.kind).toBe('set')
    expect(poolKindOfMeaning(CIGAR_RECORD_MEANING)?.replicates).toBe(true)
    // Not the participant's own catalog index, which is a different pool.
    expect(CIGAR_RECORD_MEANING).not.toBe('cigars:catalog')
  })
})

describe('the fold: one cigar is one spelling', () => {
  it('folds a word the way a value is folded, the one fold that says two words are the same', () => {
    expect(cigarWord('Petit Corona')).toBe('petit-corona')
    expect(cigarWord('petit-corona')).toBe('petit-corona')
    const written = [
      'Petit Corona', 'PETIT CORONA', 'petit_corona', 'Petit–Corona', 'petit corona.', 'Padrón 1964', 'Café', '葉巻', 'No. 2',
      KIM, KAAM, `${KIM} ${KAAM}`, ASAL, USUL, `${DOTTED_I}nce`, `COH${DOTTED_I}BA`,
    ]
    for (const word of written) {
      expect(cigarWord(word), word).toBe(foldValue(word))
      // A folded word is its own fold: folding a record again changes nothing.
      expect(cigarWord(cigarWord(word)), word).toBe(cigarWord(word))
    }
    // The same letters composed two ways are one word.
    expect(`Cafe${ACUTE}`).not.toBe(`Caf${E_ACUTE}`)
    expect(cigarWord(`Cafe${ACUTE}`)).toBe(cigarWord(`Caf${E_ACUTE}`))
  })

  it('keeps two words two cigars where a vowel is written as a mark', async () => {
    // Hindi: the vowel sign is the only difference. A fold that cut at marks made these one cigar.
    expect(cigarWord(KIM)).toBe(KIM)
    expect(cigarWord(KAAM)).toBe(KAAM)
    expect((await made({ brand: KIM })).sig).not.toBe((await made({ brand: KAAM })).sig)
    expect(text((await made({ brand: KIM })).bytes)).toBe(`{"cigars:record":1,"brand":"${KIM}"}`)
    // Arabic with its vowel marks is one unbroken word, and another vowelling is another word.
    expect(cigarWord(ASAL)).toBe(ASAL)
    expect(cigarWord(ASAL)).not.toContain('-')
    expect((await made({ brand: ASAL })).sig).not.toBe((await made({ brand: USUL })).sig)
    // Spaces between marked words still fold as they do anywhere.
    expect(cigarWord(`${KIM}  ${KAAM}`)).toBe(`${KIM}-${KAAM}`)
  })

  it('reads a dotted capital I as the letter i', async () => {
    expect(cigarWord(`${DOTTED_I}nce`)).toBe('ince')
    expect(cigarWord(`${DOTTED_I}zmir`)).toBe('izmir')
    expect(cigarWord(`COH${DOTTED_I}BA`)).toBe('cohiba')
    expect((await made({ brand: `${DOTTED_I}nce` })).sig).toBe((await made({ brand: 'ince' })).sig)
    expect((await made({ brand: `COH${DOTTED_I}BA` })).sig).toBe((await made({ brand: 'Cohiba' })).sig)
  })

  it('gives no word for what folds to none, rather than bending it', () => {
    expect(cigarWord('')).toBe('')
    expect(cigarWord('   ')).toBe('')
    // Symbols alone fold to themselves: a value in a list, never a word a cigar is known by.
    for (const symbols of ['!!!', '★', '★ ★', '-', '?']) {
      expect(foldValue(symbols), symbols).not.toBe('')
      expect(cigarWord(symbols), symbols).toBe('')
    }
    // A word is always its own fold. Writing whose fold has not settled (a capital under a combining
    // mark that lowercases into one letter) gives no word, never a second spelling of one cigar.
    for (const capital of [`J${CARON}a`, `${DOTTED_I}${ACUTE}zmir`]) {
      const settled = foldValue(foldValue(capital)) === foldValue(capital)
      expect(cigarWord(capital), capital).toBe(settled ? foldValue(capital) : '')
    }
    expect(cigarWord('x'.repeat(CIGAR_RECORD_LIMITS.word))).toBe('x'.repeat(CIGAR_RECORD_LIMITS.word))
    expect(cigarWord('x'.repeat(CIGAR_RECORD_LIMITS.word + 1))).toBe('')
    for (const notText of [undefined, null, 7, {}, ['padron']]) expect(cigarWord(notText)).toBe('')
  })

  it('makes every spelling of a cigar the same signature', async () => {
    const one = await made(WRITTEN)
    const spellings = [
      { brand: 'PADRÓN', line: '1964 anniversary', vitola: 'petit corona', wrapper: 'MADURO', origin: 'nicaragua' },
      { brand: 'padrón', line: '1964-Anniversary', vitola: 'Petit-Corona', wrapper: 'maduro', origin: 'Nicaragua' },
      { brand: `Padro${ACUTE}n`, line: '1964_anniversary', vitola: 'Petit Corona.', wrapper: 'Maduro', origin: 'Nicaragua' },
      FOLDED,
    ]
    for (const written of spellings) expect((await made(written)).sig, JSON.stringify(written)).toBe(one.sig)
    // Another cigar is another signature.
    expect((await made({ ...WRITTEN, vitola: 'Robusto' })).sig).not.toBe(one.sig)
    expect((await made({ ...WRITTEN, brand: 'Padron' })).sig).not.toBe(one.sig)
  })
})

describe('two forms, one signature', () => {
  it('hashes the inline form to the signature the held resource has', async () => {
    // The resource: canonical bytes, held under their own hash.
    const resource = cigarRecordBytes(FOLDED)
    const held = await parseCigarRecord(resource, await sha(resource))
    expect(held.ok).toBe(true)
    // The inline form: the words as a phone posts them. Nothing was stored.
    const inline = await made(WRITTEN)
    expect(inline.sig).toBe(held.ok ? held.sig : '')
    expect(inline.bytes).toEqual(resource)
    expect(inline.record).toEqual(held.ok ? held.record : null)
  })

  it('reads the inline form into the words as written and the record they fold to', () => {
    const read = readCigarWords({ vitola: 'Petit Corona', brand: 'Padrón' })
    expect(read).toEqual({ ok: true, words: { brand: 'Padrón', vitola: 'Petit Corona' }, record: { brand: 'padrón', vitola: 'petit-corona' } })
    // In the record's order, whatever order they were said in.
    expect(read.ok && Object.keys(read.words)).toEqual(['brand', 'vitola'])
    expect(Object.keys(cigarWordsSpelled({ origin: 'Cuba', brand: 'Cohiba' }))).toEqual(['brand', 'origin'])
  })

  it('reads back what it wrote', async () => {
    const cigar = await made(WRITTEN)
    const parsed = await parseCigarRecord(cigar.bytes, cigar.sig)
    expect(parsed).toEqual({ ok: true, record: cigar.record, sig: cigar.sig })
    expect(parsed.ok && Object.isFrozen(parsed.record)).toBe(true)
  })
})

describe('a cigar record carries no salt', () => {
  it('is the same bytes every time it is made, by anyone', async () => {
    const first = await made(WRITTEN)
    const second = await made({ ...WRITTEN })
    expect(second.bytes).toEqual(first.bytes)
    expect(second.sig).toBe(first.sig)
    expect(Object.keys(JSON.parse(text(first.bytes)) as object)).toEqual([CIGAR_RECORD_KEY, ...CIGAR_RECORD_FIELDS])
    expect(CIGAR_RECORD_FIELDS).not.toContain('salt')
    expect(text(first.bytes)).not.toContain('salt')
  })

  it('refuses a record that carries one', async () => {
    const salt = '0123456789abcdef0123456789abcdef'
    expect(await parsedCode(raw({ [CIGAR_RECORD_KEY]: 1, ...FOLDED, salt }))).toBe('salted')
    expect(await parsedCode(raw({ [CIGAR_RECORD_KEY]: 1, brand: 'cohiba', salt: '' }))).toBe('salted')
    // And the inline form has no place for one.
    expect(await writtenCode({ ...WRITTEN, salt })).toBe('unknownField')
  })
})

describe('the canonical form is stable under key order', () => {
  it('writes one spelling whatever order the words were given in', async () => {
    const one = await made(WRITTEN)
    const shuffled = await made({ origin: 'Nicaragua', wrapper: 'Maduro', vitola: 'Petit Corona', line: '1964 Anniversary', brand: 'Padrón' })
    expect(shuffled.bytes).toEqual(one.bytes)
    expect(shuffled.sig).toBe(one.sig)
    expect(cigarRecordBytes({ origin: 'nicaragua', brand: 'padrón' })).toEqual(cigarRecordBytes({ brand: 'padrón', origin: 'nicaragua' }))
  })

  it('refuses bytes that spell the same record another way', async () => {
    const cigar = await made(WRITTEN)
    expect(await parsedCode(cigar.bytes)).toBe('ok')
    // Another key order, the key last, whitespace, a key twice: each is another signature.
    expect(await parsedCode(raw({ [CIGAR_RECORD_KEY]: 1, origin: 'nicaragua', brand: 'padrón' }))).toBe('spelling')
    expect(await parsedCode(raw({ brand: 'padrón', [CIGAR_RECORD_KEY]: 1 }))).toBe('spelling')
    expect(await parsedCode(utf8(JSON.stringify({ [CIGAR_RECORD_KEY]: 1, brand: 'padrón' }, null, 2)))).toBe('spelling')
    expect(await parsedCode(utf8('{"cigars:record":1,"brand":"cohiba","brand":"padrón"}'))).toBe('spelling')
    expect(await parsedCode(utf8('{"cigars:record":1,"brand":"padr\\u00f3n"}'))).toBe('spelling')
    expect(await parsedCode(utf8('{"cigars:record":1,"brand":"padrón"}\n'))).toBe('spelling')
  })
})

describe('malformed input is refused, not repaired', () => {
  it('refuses bytes that are not a record, each with its code', async () => {
    const good = { [CIGAR_RECORD_KEY]: 1, ...FOLDED }
    expect(await parsedCode('{"cigars:record":1,"brand":"cohiba"}' as never)).toBe('notBytes')
    expect(await parsedCode(undefined as never)).toBe('notBytes')
    expect(await parsedCode(new Uint8Array(CIGAR_RECORD_LIMITS.bytes + 1).fill(0x20))).toBe('tooLarge')
    expect(await parsedCode(new Uint8Array([0xff, 0xfe, 0x7b]))).toBe('notUtf8')
    expect(await parsedCode(utf8('{"cigars:record":1,'))).toBe('notJson')
    expect(await parsedCode(utf8(''))).toBe('notJson')
    expect(await parsedCode(raw([good] as never))).toBe('notObject')
    expect(await parsedCode(utf8('"padrón"'))).toBe('notObject')
    expect(await parsedCode(utf8('null'))).toBe('notObject')
    expect(await parsedCode(raw(FOLDED))).toBe('version')
    expect(await parsedCode(raw({ ...good, [CIGAR_RECORD_KEY]: 2 }))).toBe('version')
    expect(await parsedCode(raw({ ...good, [CIGAR_RECORD_KEY]: '1' }))).toBe('version')
    expect(await parsedCode(raw({ 'cigar:record': 1, ...FOLDED }))).toBe('version')
    expect(await parsedCode(raw({ ...good, name: 'padrón-1964' }))).toBe('unknownField')
    expect(await parsedCode(raw({ ...good, strength: 'full' }))).toBe('unknownField')
    expect(await parsedCode(raw({ [CIGAR_RECORD_KEY]: 1, vitola: 'robusto' }))).toBe('noBrand')
    expect(await parsedCode(raw({ ...good, brand: 7 }))).toBe('notText')
    expect(await parsedCode(raw({ ...good, line: null }))).toBe('notText')
    expect(await parsedCode(raw({ ...good, line: ['1964'] }))).toBe('notText')
  })

  it('refuses a word that is not already its own fold, and never folds it', async () => {
    const good = { [CIGAR_RECORD_KEY]: 1, ...FOLDED }
    const unfolded = [
      'Padrón', 'padrón ', 'padr ón', 'padrón.', '', '-padrón', 'padrón--1964', '★', 'x'.repeat(CIGAR_RECORD_LIMITS.word + 1),
      // A capital dotted I, the i and loose dot it lowercases to, and an accent left uncomposed: each folds to another text.
      `${DOTTED_I}zmir`, `i${DOT_ABOVE}zmir`, `padro${ACUTE}n`,
    ]
    for (const brand of unfolded) expect(await parsedCode(raw({ ...good, brand })), JSON.stringify(brand)).toBe('notFolded')
    expect(await parsedCode(raw({ ...good, vitola: 'Petit Corona' }))).toBe('notFolded')
  })

  it('reads a record that holds the fold of a marked word, as a list holds it', async () => {
    // What `foldValue` gives a value is what a record holds: one key finds the word in both.
    for (const word of [KIM, ASAL, `${KIM} ${KAAM}`, `${DOTTED_I}nce`, 'Padrón 1964']) {
      const bytes = raw({ [CIGAR_RECORD_KEY]: 1, brand: foldValue(word) })
      expect(await parsedCode(bytes), word).toBe('ok')
      expect((await made({ brand: word })).bytes, word).toEqual(bytes)
    }
  })

  it('refuses bytes held under another name', async () => {
    const cigar = await made(WRITTEN)
    expect(await parsedCode(cigar.bytes, cigar.sig)).toBe('ok')
    expect(await parsedCode(cigar.bytes, 'f'.repeat(64))).toBe('sigMismatch')
    expect(await parsedCode(cigar.bytes, '')).toBe('sigMismatch')
  })

  it('refuses written words that are not the five words', async () => {
    expect(await writtenCode(WRITTEN)).toBe('ok')
    for (const notObject of [null, undefined, 'Padrón', 7, [WRITTEN], new Map()]) expect(await writtenCode(notObject)).toBe('notObject')
    expect(await writtenCode({ ...WRITTEN, name: 'Padrón 1964' })).toBe('unknownField')
    expect(await writtenCode({ vitola: 'Robusto' })).toBe('noBrand')
    expect(await writtenCode({})).toBe('noBrand')
    expect(await writtenCode({ ...WRITTEN, brand: 7 })).toBe('notText')
    expect(await writtenCode({ ...WRITTEN, line: null })).toBe('notText')
    // Not said is absent. An empty or padded word is not "not said", and is not trimmed into one.
    for (const brand of ['', ' ', ' Padrón', 'Padrón ', 'Padrón  1964', 'Padrón\n1964', 'Padrón\t1964', `Pa${NUL}drón`, `Padr${RLO}ón`, LONE_SURROGATE, 'x'.repeat(CIGAR_RECORD_LIMITS.word + 1)]) {
      expect(await writtenCode({ ...WRITTEN, brand }), JSON.stringify(brand)).toBe('notLine')
    }
    for (const brand of ['!!!', '★', '★ ★']) expect(await writtenCode({ ...WRITTEN, brand }), brand).toBe('notWord')
    expect(await writtenCode({ ...WRITTEN, origin: '?' })).toBe('notWord')
    // A word in any script the shell ships is a word: marks and a dotted capital I included.
    for (const brand of [KIM, KAAM, ASAL, `${DOTTED_I}zmir`]) expect(await writtenCode({ ...WRITTEN, brand }), brand).toBe('ok')
  })

  it('says why with a code and what fills it, never with a sentence', async () => {
    const refusals: CigarRecordRefusal[] = []
    const keep = (result: { ok: boolean; refusal?: CigarRecordRefusal }): void => { if (!result.ok && result.refusal) refusals.push(listed(result.refusal)) }
    keep(await parseCigarRecord(raw({ [CIGAR_RECORD_KEY]: 1, ...FOLDED, colour: 'dark' })))
    keep(await parseCigarRecord(new Uint8Array(CIGAR_RECORD_LIMITS.bytes + 1)))
    keep(readCigarWords({ brand: 'Padrón', vitola: ' Robusto' }))
    keep(await makeCigarRecord({ vitola: 'Robusto' }))
    expect(refusals).toEqual([
      { code: 'unknownField', key: 'journal.cigar.refusal.unknownField', params: { key: 'colour' } },
      { code: 'tooLarge', key: 'journal.cigar.refusal.tooLarge', params: { max: CIGAR_RECORD_LIMITS.bytes } },
      { code: 'notLine', key: 'journal.cigar.refusal.notLine', params: { field: 'vitola', max: CIGAR_RECORD_LIMITS.word } },
      { code: 'noBrand', key: 'journal.cigar.refusal.noBrand', params: {} },
    ])
    for (const refusal of refusals) expect(Object.keys(refusal).sort()).toEqual(['code', 'key', 'params'])
  })

  it('never throws, whatever it is handed', async () => {
    const hostile = Object.create({ brand: 'inherited' }) as unknown
    for (const value of [hostile, Symbol('x'), () => 0, 1n, new Date(0)]) {
      expect(readCigarWords(value).ok).toBe(false)
      expect((await makeCigarRecord(value)).ok).toBe(false)
      expect((await parseCigarRecord(value as never)).ok).toBe(false)
    }
  })
})

describe('every refusal is a listed code', () => {
  it('keeps the codes as a list a reader can walk, each once', () => {
    expect(Object.isFrozen(CIGAR_RECORD_REFUSAL_CODES)).toBe(true)
    expect(new Set(CIGAR_RECORD_REFUSAL_CODES).size).toBe(CIGAR_RECORD_REFUSAL_CODES.length)
    expect([...CIGAR_RECORD_REFUSAL_CODES].sort()).toEqual(Object.keys(HOLES).sort())
    for (const code of CIGAR_RECORD_REFUSAL_CODES) {
      // One plain word, so it is a sound last part of its sentence's key.
      expect(code).toMatch(/^[a-z][A-Za-z0-9]*$/)
      expect(cigarRecordRefusal(code).key).toBe(`journal.cigar.refusal.${code}`)
    }
  })

  it('says every listed code, and nothing that is not listed', async () => {
    type Refused = { readonly ok: boolean; readonly refusal?: CigarRecordRefusal }
    const record = { [CIGAR_RECORD_KEY]: 1, ...FOLDED }
    // An object that cannot even be asked what it is: the one thing left for 'unread'.
    const unreadable = new Proxy({}, { getPrototypeOf() { throw new Error('unreadable') } })
    const said: Record<CigarRecordRefusalCode, () => Refused | Promise<Refused>> = {
      notBytes: () => parseCigarRecord('{}' as never),
      tooLarge: () => parseCigarRecord(new Uint8Array(CIGAR_RECORD_LIMITS.bytes + 1)),
      notUtf8: () => parseCigarRecord(new Uint8Array([0xff])),
      notJson: () => parseCigarRecord(utf8('{')),
      notObject: () => parseCigarRecord(utf8('[]')),
      sigMismatch: () => parseCigarRecord(raw(record), 'f'.repeat(64)),
      version: () => parseCigarRecord(raw(FOLDED)),
      salted: () => parseCigarRecord(raw({ ...record, salt: '' })),
      unknownField: () => readCigarWords({ ...WRITTEN, name: 'Principe' }),
      noBrand: () => readCigarWords({}),
      notText: () => readCigarWords({ brand: 7 }),
      notLine: () => readCigarWords({ brand: ' Padrón' }),
      notWord: () => readCigarWords({ brand: '!!!' }),
      notFolded: () => parseCigarRecord(raw({ ...record, brand: 'Padrón' })),
      spelling: () => parseCigarRecord(utf8(`${text(raw(record))}\n`)),
      unread: () => makeCigarRecord(unreadable),
    }
    for (const code of CIGAR_RECORD_REFUSAL_CODES) {
      const result = await said[code]()
      expect(result.ok || !result.refusal ? 'ok' : listed(result.refusal).code, code).toBe(code)
    }
  })
})
