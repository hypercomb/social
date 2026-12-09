// revolucionstyle.com/journal/entry/journal-document.spec.ts
import { describe, expect, it } from 'vitest'
import { SignatureService, isSignature } from '@hypercomb/core'
import { ENTRY_LIMITS } from '../../../pools/open-entries.js'
import { CIGAR_RECORD_REFUSAL_CODES, cigarRecordBytes, makeCigarRecord } from '../../cigar/cigar-record.js'
import type { JournalEntry } from '../journal-entry.js'
import {
  JOURNAL_KEY,
  JOURNAL_LIMITS,
  JOURNAL_REFUSAL_CODES,
  isJournalText,
  isJournalValue,
  isJournalWord,
  journalAspect,
  journalDocumentBytes,
  journalPostBytes,
  journalRefusal,
  journalSignatures,
  journalWords,
  makeJournalDocument,
  makeJournalPost,
  newJournalSalt,
  openJournalJson,
  parseJournalDocument,
  parseJournalPost,
  sameJournalContent,
  type JournalDocument,
  type JournalPostDocument,
  type JournalRefusal,
  type JournalRefusalCode,
} from './journal-document.js'
import { makeJournalRow } from './journal-row.js'

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

const SIG_A = 'a'.repeat(64)
const SIG_B = 'b'.repeat(64)
const SIG_C = 'c'.repeat(64)
const SIG_D = 'd'.repeat(64)
const SALT = '0123456789abcdef0123456789abcdef'
const OTHER_SALT = 'fedcba9876543210fedcba9876543210'
const WHEN = 1_765_152_000

// Characters said by number, so the source holds none an editor could fold or hide.
const RLO = String.fromCharCode(0x202e)
const NUL = String.fromCharCode(0)
const LONE_SURROGATE = String.fromCharCode(0xd83d)
const DOTTED_I = String.fromCharCode(0x130)       // a dotted capital I
// Hindi writes its vowels as marks: ka, a vowel sign, ma. Two words, one consonant frame.
const KIM = String.fromCharCode(0x915, 0x93f, 0x92e)
const KAAM = String.fromCharCode(0x915, 0x93e, 0x92e)
// Arabic written with its vowel marks: two words on the same three consonants.
const ASAL = String.fromCharCode(0x639, 0x64e, 0x633, 0x64e, 0x644)
const USUL = String.fromCharCode(0x639, 0x64f, 0x633, 0x64f, 0x644)

/** A held entry with every field said. */
const held = (over: Partial<Record<keyof JournalDocument, unknown>> = {}): JournalDocument => ({
  when: WHEN,
  cigar: SIG_A,
  setting: 'evening-lounge',
  words: SIG_B,
  aspects: { vitola: ['petit-corona'], pairing: ['espresso', 'Dark rum, neat'] },
  ratings: { overall: 5, draw: 4, burn: 5, flavour: 4 },
  minutes: 55,
  photos: [SIG_C, SIG_D],
  salt: SALT,
  ...over,
}) as JournalDocument

const SHEET = 'First third: cedar and espresso.\nSecond third: it opens up.\n\tA slow, even burn.'
const CIGAR = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Petit Corona' }

/** The same smoke as a phone says it: in words, naming no signature. */
const post = (over: Partial<Record<keyof JournalPostDocument, unknown>> = {}): JournalPostDocument => ({
  when: WHEN,
  cigar: CIGAR,
  setting: 'evening-lounge',
  words: { text: SHEET },
  aspects: { vitola: ['petit-corona'], pairing: ['espresso', 'Dark rum, neat'] },
  ratings: { overall: 5, draw: 4, burn: 5, flavour: 4 },
  minutes: 55,
  salt: SALT,
  ...over,
}) as JournalPostDocument

/** Bytes as a stranger might spell them: the entry's key, then whatever JSON the fields give. */
const raw = (fields: Record<string, unknown>): Uint8Array => utf8(JSON.stringify({ [JOURNAL_KEY]: 1, ...fields }))
/** A held document with some fields replaced, removed (undefined) or added, spelled without any check. */
const rawHeld = (over: Record<string, unknown> = {}): Uint8Array => raw({ ...JSON.parse(text(journalDocumentBytes(held()))), ...over })
const rawPost = (over: Record<string, unknown> = {}): Uint8Array => raw({ ...JSON.parse(text(journalPostBytes(post()))), ...over })

const made = async (doc: JournalDocument) => {
  const result = await makeJournalDocument(doc)
  if (!result.ok) throw new Error(`refused: ${result.refusal.code}`)
  return result
}
const posted = async (doc: JournalPostDocument) => {
  const result = await makeJournalPost(doc)
  if (!result.ok) throw new Error(`refused: ${result.refusal.code}`)
  return result
}

/** The holes each code's sentence may fill: the names its refusals always carry, and no others. */
const HOLES: Record<JournalRefusalCode, readonly string[]> = {
  notBytes: [], tooLarge: ['max'], notUtf8: [], notJson: [], notObject: [], sigMismatch: [],
  version: ['key'], unknownField: ['key'], when: ['max'], notSignature: ['field'], setting: [], notWordsOnly: ['field'],
  // `reason` is the cigar's own refusal code; beside it come that code's own holes (cigar-record.ts).
  cigar: ['reason'],
  notProse: ['field', 'max'], notMap: ['field'], notList: ['field'], notWord: ['field', 'key'], notLine: ['field', 'max'], repeated: ['field'],
  tooMany: ['field', 'max'], rating: ['field', 'most'], minutes: ['max'], salt: [], name: ['max'], spelling: [], unread: [],
}

/** Every refusal this file is handed passes here: a listed code, under its sentence's key, filling that code's holes. */
const listed = (refusal: JournalRefusal): JournalRefusal => {
  expect(JOURNAL_REFUSAL_CODES).toContain(refusal.code)
  expect(refusal.key).toBe(`journal.refusal.${refusal.code}`)
  const holes = Object.keys(refusal.params).sort()
  if (refusal.code === 'cigar') {
    expect(CIGAR_RECORD_REFUSAL_CODES).toContain(refusal.params['reason'])
    expect(holes.filter(hole => !['reason', 'field', 'key', 'max'].includes(hole))).toEqual([])
  } else expect(holes, refusal.code).toEqual([...HOLES[refusal.code]].sort())
  return refusal
}

const heldCode = async (bytes: Uint8Array, expectedSig?: string): Promise<string> => {
  const parsed = await parseJournalDocument(bytes, expectedSig)
  return parsed.ok ? 'ok' : listed(parsed.refusal).code
}
const postCode = async (content: string | Uint8Array): Promise<string> => {
  const parsed = await parseJournalPost(content)
  return parsed.ok ? 'ok' : listed(parsed.refusal).code
}
/** Why a writer was refused, by code: the maker says what the reader would. */
const makeCode = async (doc: unknown): Promise<string> => {
  const result = await makeJournalDocument(doc as JournalDocument)
  return result.ok ? 'ok' : listed(result.refusal).code
}
const makePostCode = async (doc: unknown): Promise<string> => {
  const result = await makeJournalPost(doc as JournalPostDocument)
  return result.ok ? 'ok' : listed(result.refusal).code
}

describe('a journal document: one smoke, one signature (CT3)', () => {
  it('spells every field in one order, its answers and marks by word', async () => {
    const entry = await made(held())
    expect(text(entry.bytes)).toBe(
      `{"journal":1,"when":${WHEN},"cigar":"${SIG_A}","setting":"evening-lounge","words":"${SIG_B}",`
      + '"aspects":{"pairing":["espresso","Dark rum, neat"],"vitola":["petit-corona"]},'
      + '"ratings":{"burn":5,"draw":4,"flavour":4,"overall":5},'
      + `"minutes":55,"photos":["${SIG_C}","${SIG_D}"],"salt":"${SALT}"}`,
    )
    expect(isSignature(entry.sig)).toBe(true)
    expect(entry.sig).toBe(await sha(entry.bytes))
    expect(entry.journal.sig).toBe(entry.sig)
  })

  it('needs only a time and a salt, and leaves out what was not said', async () => {
    const bare = await made({ when: WHEN, salt: SALT })
    expect(text(bare.bytes)).toBe(`{"journal":1,"when":${WHEN},"salt":"${SALT}"}`)
    // Nothing stands for "not said": an aspect with no answers and an empty list are simply absent.
    const emptied = await made(held({ aspects: { vitola: [], pairing: ['espresso'] }, ratings: {}, photos: [] }))
    expect(JSON.parse(text(emptied.bytes))).toEqual({
      journal: 1, when: WHEN, cigar: SIG_A, setting: 'evening-lounge', words: SIG_B,
      aspects: { pairing: ['espresso'] }, minutes: 55, salt: SALT,
    })
    expect((await made(held({ aspects: { vitola: [] } }))).journal.aspects).toBeUndefined()
  })

  it('reads back what it wrote, frozen', async () => {
    const entry = await made(held())
    const parsed = await parseJournalDocument(entry.bytes, entry.sig)
    expect(parsed).toEqual({ ok: true, journal: entry.journal, sig: entry.sig })
    expect(entry.journal).toEqual({ ...held(), aspects: { pairing: ['espresso', 'Dark rum, neat'], vitola: ['petit-corona'] }, sig: entry.sig })
    if (!parsed.ok) return
    expect(Object.isFrozen(parsed.journal)).toBe(true)
    expect(Object.isFrozen(parsed.journal.aspects)).toBe(true)
    expect(Object.isFrozen(parsed.journal.aspects?.['pairing'])).toBe(true)
    expect(Object.isFrozen(parsed.journal.photos)).toBe(true)
  })

  it('takes an entry that was read with a field changed: the signature it carried is not content', async () => {
    const first = await made(held())
    const changed = await made({ ...first.journal, minutes: 70, salt: OTHER_SALT })
    expect(changed.sig).not.toBe(first.sig)
    expect(text(changed.bytes)).not.toContain('"sig"')
    expect(changed.journal).toEqual({ ...first.journal, minutes: 70, salt: OTHER_SALT, sig: changed.sig })
  })

  it('keeps the setting as a word or as a kept record, and the words and the cigar only by signature', async () => {
    expect((await made(held({ setting: 'daylight-desk' }))).journal.setting).toBe('daylight-desk')
    expect((await made(held({ setting: SIG_D }))).journal.setting).toBe(SIG_D)
    expect(journalSignatures(held({ setting: SIG_D }))).toEqual([SIG_A, SIG_B, SIG_C, SIG_D])
    expect(journalSignatures(held())).toEqual([SIG_A, SIG_B, SIG_C, SIG_D])
    expect(journalSignatures(held({ photos: [SIG_A, SIG_B] }))).toEqual([SIG_A, SIG_B])
    expect(journalSignatures({ when: WHEN, salt: SALT })).toEqual([])
  })

  it('answers an aspect by its own word only', () => {
    const doc = held()
    expect(journalAspect(doc, 'pairing')).toEqual(['espresso', 'Dark rum, neat'])
    expect(journalAspect(doc, 'vitola')).toEqual(['petit-corona'])
    expect(journalAspect(doc, 'strength')).toEqual([])
    // A name every object answers to finds nothing.
    for (const word of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) expect(journalAspect(doc, word)).toEqual([])
    expect(journalAspect({}, 'vitola')).toEqual([])
  })
})

describe('the words an entry is keyed by', () => {
  it('takes the aspect words the journal knows, and the rating words', () => {
    const aspects = ['cigar', 'scroll', 'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing', 'cut', 'light', 'moment']
    for (const word of [...aspects, 'overall', 'evening-lounge', 'daylight-desk', 'café', '葉巻', 'serie-2']) expect(isJournalWord(word), word).toBe(true)
  })

  it('refuses what is not a word a tile of that name folds to', () => {
    const notWords = [
      '', 'Vitola', 'petit corona', 'petit_corona', '-vitola', 'vitola-', 'petit--corona', 'vitola.', '1964', '2-serie',
      'constructor', 'toString', '__proto__', 'prototype', 'valueOf', 'x'.repeat(JOURNAL_LIMITS.word + 1), SIG_A, 7, null, undefined,
    ]
    for (const word of notWords) expect(isJournalWord(word), String(word)).toBe(false)
    expect(isJournalWord('x'.repeat(JOURNAL_LIMITS.word))).toBe(true)
  })

  it('keeps an answer as one clean line, the way a shared list carries a value', () => {
    for (const value of ['petit-corona', 'Dark rum, neat', 'Café con leche', '葉巻', 'x'.repeat(JOURNAL_LIMITS.value)]) expect(isJournalValue(value), value).toBe(true)
    const notValues = ['', ' ', ' espresso', 'espresso ', 'dark  rum', 'dark\trum', 'dark\nrum', `dark${NUL}rum`, `dark${RLO}rum`, LONE_SURROGATE, 'x'.repeat(JOURNAL_LIMITS.value + 1), 4, null, ['espresso']]
    for (const value of notValues) expect(isJournalValue(value), JSON.stringify(value)).toBe(false)
  })
})

describe('an entry carries a salt, and a cigar record does not', () => {
  it('refuses an entry without one, or with one of another shape', async () => {
    expect(await heldCode(rawHeld({ salt: undefined }))).toBe('salt')
    expect(await makeCode(held({ salt: undefined }))).toBe('salt')
    // 64 hex would read as a signature to every reader that follows them; a salt never is one.
    for (const salt of ['', '0123', SIG_A, SALT.toUpperCase(), `${SALT}0`, SALT.slice(1), SALT.replace('0', 'g'), 7, null, [SALT]]) {
      expect(await heldCode(rawHeld({ salt })), JSON.stringify(salt)).toBe('salt')
      expect(await makeCode(held({ salt })), JSON.stringify(salt)).toBe('salt')
      expect(await makePostCode(post({ salt })), JSON.stringify(salt)).toBe('salt')
    }
  })

  it('draws 16 random bytes as 32 hex, new every time', () => {
    const salts = Array.from({ length: 32 }, () => newJournalSalt())
    for (const salt of salts) expect(salt).toMatch(/^[0-9a-f]{32}$/)
    expect(new Set(salts).size).toBe(salts.length)
    for (const salt of salts) expect(isSignature(salt)).toBe(false)
  })

  it('makes the same smoke another signature under another salt, so a guess confirms nothing', async () => {
    const one = await made(held())
    const again = await made(held())
    const other = await made(held({ salt: OTHER_SALT }))
    expect(again.sig).toBe(one.sig)
    expect(other.sig).not.toBe(one.sig)
    // The same but for the salt: what a save asks before it commits.
    expect(sameJournalContent(one.journal, other.journal)).toBe(true)
    expect(sameJournalContent(held(), held({ minutes: 56 }))).toBe(false)
    expect(sameJournalContent(held(), held({ aspects: { pairing: ['espresso', 'Dark rum, neat'], vitola: ['petit-corona'] } }))).toBe(true)
    expect(sameJournalContent(held(), held({ aspects: { pairing: ['Dark rum, neat', 'espresso'], vitola: ['petit-corona'] } }))).toBe(false)
  })

  it('names the same cigar under any salt, because the cigar has none', async () => {
    const one = await posted(post())
    const other = await posted(post({ salt: OTHER_SALT }))
    expect(other.sig).not.toBe(one.sig)
    expect(other.journal.cigar).toBe(one.journal.cigar)
    const cigar = await makeCigarRecord(CIGAR)
    expect(cigar.ok && cigar.sig).toBe(one.journal.cigar)
    expect(text(cigarRecordBytes({ brand: 'padrón' }))).not.toContain('salt')
    expect(text(one.bytes)).toContain(`"salt":"${SALT}"`)
  })
})

describe('the inline form and the resource form hash to the same signature', () => {
  it('resolves a words-only document to the entry the room would have written', async () => {
    // What a hive holds: the cigar's record and the words, each a resource under its own signature.
    const cigar = await makeCigarRecord(CIGAR)
    const words = await journalWords(SHEET)
    if (!cigar.ok || !words.ok) throw new Error('fixture refused')
    const room = await made({
      when: WHEN, cigar: cigar.sig, setting: 'evening-lounge', words: words.sig,
      aspects: { vitola: ['petit-corona'], pairing: ['espresso', 'Dark rum, neat'] },
      ratings: { overall: 5, draw: 4, burn: 5, flavour: 4 }, minutes: 55, salt: SALT,
    })

    // What a phone posts: the same smoke in words. It stored nothing.
    const phone = await posted(post())
    expect(phone.sig).toBe(room.sig)
    expect(phone.bytes).toEqual(room.bytes)
    expect(phone.journal).toEqual(room.journal)

    // Read by someone else, from the text alone.
    const read = await parseJournalPost(phone.content)
    if (!read.ok) throw new Error(`refused: ${read.refusal.code}`)
    expect(read.sig).toBe(room.sig)
    expect(read.bytes).toEqual(room.bytes)
    // As bytes or as text, the same.
    expect(await parseJournalPost(utf8(phone.content))).toEqual(read)

    // The signature is the held form's, never the hash of the words-only text.
    expect(await sha(utf8(phone.content))).not.toBe(read.sig)
    expect(read.sig).toBe(await sha(read.bytes))
    expect(await heldCode(read.bytes, read.sig)).toBe('ok')
  })

  it('answers the atoms the held form names, each hashing to its name', async () => {
    const cigar = await makeCigarRecord(CIGAR)
    const words = await journalWords(SHEET)
    const read = await parseJournalPost((await posted(post())).content)
    if (!read.ok || !cigar.ok || !words.ok) throw new Error('fixture refused')
    expect(read.closure).toEqual([
      { of: 'cigar', sig: cigar.sig, bytes: cigar.bytes },
      { of: 'words', sig: words.sig, bytes: words.bytes },
    ])
    for (const atom of read.closure) expect(await sha(atom.bytes)).toBe(atom.sig)
    expect(text(words.bytes)).toBe(SHEET)
    expect(journalSignatures(read.journal).sort()).toEqual(read.closure.map(atom => atom.sig).sort())
    // And what was written stays readable as it was written.
    expect(read.said).toEqual({ ...post(), aspects: { pairing: ['espresso', 'Dark rum, neat'], vitola: ['petit-corona'] } })
    expect(read.said.cigar).toEqual(CIGAR)
  })

  it('resolves every spelling of the cigar to one entry', async () => {
    const one = await posted(post())
    const other = await posted(post({ cigar: { brand: 'PADRÓN', line: '1964-anniversary', vitola: 'petit corona' } }))
    expect(other.content).not.toBe(one.content)
    expect(other.sig).toBe(one.sig)
    expect(other.bytes).toEqual(one.bytes)
  })

  it('keeps the words as the plain text they are', async () => {
    const words = await journalWords(SHEET)
    expect(words.ok && words.sig).toBe(await sha(utf8(SHEET)))
    expect(words.ok && text(words.bytes)).toBe(SHEET)
    for (const notProse of ['', '   ', '\n', 'trailing space ', 'trailing line\n', 'a\r\nb', `a${NUL}b`, `a${RLO}b`, LONE_SURROGATE, 'x'.repeat(JOURNAL_LIMITS.text + 1), 7, null, { text: SHEET }]) {
      const refused = await journalWords(notProse)
      expect(refused.ok ? 'ok' : refused.refusal.code, JSON.stringify(notProse).slice(0, 40)).toBe('notProse')
      expect(isJournalText(notProse)).toBe(false)
    }
    expect(isJournalText('x'.repeat(JOURNAL_LIMITS.text))).toBe(true)
  })

  it('needs no cigar, words or setting to be an entry', async () => {
    const phone = await posted({ when: WHEN, salt: SALT })
    const room = await made({ when: WHEN, salt: SALT })
    expect(phone.sig).toBe(room.sig)
    expect(phone.closure).toEqual([])
    expect(phone.content).toBe(`{"journal":1,"when":${WHEN},"salt":"${SALT}"}`)
  })
})

describe('a words-only document names no signature', () => {
  it('carries none anywhere in its text', async () => {
    const phone = await posted(post())
    expect(/[0-9a-f]{64}/.test(phone.content)).toBe(false)
    expect(phone.content).toBe(
      `{"journal":1,"when":${WHEN},"cigar":{"brand":"Padrón","line":"1964 Anniversary","vitola":"Petit Corona"},"setting":"evening-lounge",`
      + `"words":{"text":${JSON.stringify(SHEET)}},`
      + '"aspects":{"pairing":["espresso","Dark rum, neat"],"vitola":["petit-corona"]},'
      + `"ratings":{"burn":5,"draw":4,"flavour":4,"overall":5},"minutes":55,"salt":"${SALT}"}`,
    )
  })

  it('refuses a cigar, words, a picture or a kept setting said by signature', async () => {
    expect(await postCode(rawPost({ cigar: SIG_A }))).toBe('notWordsOnly')
    expect(await postCode(rawPost({ words: SIG_B }))).toBe('notWordsOnly')
    expect(await postCode(rawPost({ photos: [SIG_C] }))).toBe('notWordsOnly')
    expect(await postCode(rawPost({ photos: [] }))).toBe('notWordsOnly')
    expect(await postCode(rawPost({ setting: SIG_D }))).toBe('notWordsOnly')
    expect(await makePostCode(post({ cigar: SIG_A }))).toBe('notWordsOnly')
    expect(await makePostCode({ ...post(), photos: [SIG_C] })).toBe('notWordsOnly')
    // A held document is the other way round: the words-only spellings are refused there.
    expect(await heldCode(rawHeld({ cigar: CIGAR }))).toBe('notSignature')
    expect(await heldCode(rawHeld({ words: { text: SHEET } }))).toBe('notSignature')
    expect(await postCode(journalDocumentBytes(held()))).toBe('notWordsOnly')
    expect(await heldCode(journalPostBytes(post()))).toBe('notSignature')
  })

  it('refuses a cigar that is not the five words, and says which rule', async () => {
    const refused = await parseJournalPost(rawPost({ cigar: { vitola: 'Robusto' } }))
    expect(refused).toEqual({ ok: false, refusal: journalRefusal('cigar', { reason: 'noBrand' }) })
    const padded = await parseJournalPost(rawPost({ cigar: { brand: ' Padrón' } }))
    expect(padded.ok ? 'ok' : padded.refusal.params).toEqual({ reason: 'notLine', field: 'brand', max: 80 })
    expect(await postCode(rawPost({ cigar: { brand: 'Padrón', name: '1964' } }))).toBe('cigar')
    expect(await postCode(rawPost({ cigar: { brand: '!!!' } }))).toBe('cigar')
    // The cigar's own order, like every other field's.
    expect(await postCode(rawPost({ cigar: { vitola: 'Robusto', brand: 'Padrón' } }))).toBe('spelling')
  })

  it('refuses words that are not their text and nothing else', async () => {
    expect(await postCode(rawPost({ words: { text: SHEET, html: '<b>x</b>' } }))).toBe('unknownField')
    expect(await postCode(rawPost({ words: {} }))).toBe('notProse')
    expect(await postCode(rawPost({ words: { text: '' } }))).toBe('notProse')
    expect(await postCode(rawPost({ words: { text: 'a\r\nb' } }))).toBe('notProse')
    expect(await postCode(rawPost({ words: { text: 'trailing ' } }))).toBe('notProse')
    expect(await postCode(rawPost({ words: [SHEET] }))).toBe('notWordsOnly')
    expect(await postCode(rawPost({ words: 'plain words' }))).toBe('notWordsOnly')
  })

  it('is never more than one open-entry member', async () => {
    expect(JOURNAL_LIMITS.postBytes).toBe(ENTRY_LIMITS.memberBytes)
    const long = post({ words: { text: 'x'.repeat(JOURNAL_LIMITS.postBytes) } })
    const refused = await makeJournalPost(long)
    expect(refused).toEqual({ ok: false, refusal: journalRefusal('tooLarge', { max: JOURNAL_LIMITS.postBytes }) })
    expect(await postCode(journalPostBytes(long))).toBe('tooLarge')
    // The same words fit a held entry, which names them by signature.
    const words = await journalWords('x'.repeat(JOURNAL_LIMITS.postBytes))
    expect(words.ok && (await makeCode(held({ words: words.sig })))).toBe('ok')
  })
})

describe('the canonical form is stable under key order', () => {
  it('writes one spelling however the entry was put together', async () => {
    const one = await made(held())
    const shuffled = await made({
      salt: SALT,
      photos: [SIG_C, SIG_D],
      minutes: 55,
      ratings: { flavour: 4, burn: 5, overall: 5, draw: 4 },
      aspects: { pairing: ['espresso', 'Dark rum, neat'], vitola: ['petit-corona'] },
      words: SIG_B,
      setting: 'evening-lounge',
      cigar: SIG_A,
      when: WHEN,
    })
    expect(shuffled.bytes).toEqual(one.bytes)
    expect(shuffled.sig).toBe(one.sig)
    // The writer alone orders too, before any check.
    expect(journalDocumentBytes({ salt: SALT, ratings: { overall: 5, burn: 5 }, when: WHEN }))
      .toEqual(journalDocumentBytes({ when: WHEN, ratings: { burn: 5, overall: 5 }, salt: SALT }))
    const phone = await posted(post())
    const mixed = await posted({ salt: SALT, minutes: 55, ratings: { burn: 5, draw: 4, flavour: 4, overall: 5 }, aspects: { vitola: ['petit-corona'], pairing: ['espresso', 'Dark rum, neat'] }, words: { text: SHEET }, setting: 'evening-lounge', cigar: { vitola: 'Petit Corona', line: '1964 Anniversary', brand: 'Padrón' }, when: WHEN })
    expect(mixed.content).toBe(phone.content)
    expect(mixed.sig).toBe(phone.sig)
  })

  it('keeps the order of what is a list: answers and pictures are in the order given', async () => {
    const one = await made(held())
    const turned = await made(held({ aspects: { vitola: ['petit-corona'], pairing: ['Dark rum, neat', 'espresso'] } }))
    const swapped = await made(held({ photos: [SIG_D, SIG_C] }))
    expect(turned.sig).not.toBe(one.sig)
    expect(swapped.sig).not.toBe(one.sig)
    expect(turned.journal.aspects?.['pairing']).toEqual(['Dark rum, neat', 'espresso'])
  })

  it('refuses bytes that spell the same entry another way', async () => {
    const entry = await made(held())
    const fields = JSON.parse(text(entry.bytes)) as Record<string, unknown>
    expect(await heldCode(entry.bytes)).toBe('ok')
    // Top-level keys in another order.
    expect(await heldCode(utf8(JSON.stringify(Object.fromEntries(Object.entries(fields).reverse()))))).toBe('spelling')
    // Answers and marks out of word order.
    expect(await heldCode(rawHeld({ aspects: { vitola: ['petit-corona'], pairing: ['espresso', 'Dark rum, neat'] } }))).toBe('spelling')
    expect(await heldCode(rawHeld({ ratings: { overall: 5, flavour: 4, draw: 4, burn: 5 } }))).toBe('spelling')
    // Whitespace, a trailing line, a key said twice, a number said another way.
    expect(await heldCode(utf8(JSON.stringify(fields, null, 2)))).toBe('spelling')
    expect(await heldCode(utf8(`${text(entry.bytes)}\n`))).toBe('spelling')
    expect(await heldCode(utf8(text(entry.bytes).replace('"minutes":55', '"minutes":54,"minutes":55')))).toBe('spelling')
    expect(await heldCode(utf8(text(entry.bytes).replace('"minutes":55', '"minutes":55.0')))).toBe('spelling')
    // "Not said" spelled out instead of left out.
    expect(await heldCode(rawHeld({ photos: [] }))).toBe('spelling')
    expect(await heldCode(rawHeld({ ratings: {} }))).toBe('spelling')
    expect(await heldCode(rawHeld({ aspects: {} }))).toBe('spelling')
    expect(await heldCode(rawHeld({ aspects: { pairing: ['espresso'], vitola: [] } }))).toBe('spelling')
    // And the words-only form the same.
    const phone = await posted(post())
    expect(await postCode(` ${phone.content}`)).toBe('spelling')
    expect(await postCode(JSON.stringify(JSON.parse(phone.content), null, 1))).toBe('spelling')
  })
})

describe('malformed input is refused, not repaired', () => {
  it('refuses bytes that are not an entry at all', async () => {
    const entry = await made(held())
    expect(await heldCode(text(entry.bytes) as never)).toBe('notBytes')
    expect(await heldCode(undefined as never)).toBe('notBytes')
    expect(await heldCode(new Uint8Array(JOURNAL_LIMITS.documentBytes + 1).fill(0x20))).toBe('tooLarge')
    expect(await heldCode(new Uint8Array([0xff, 0xfe, 0x7b]))).toBe('notUtf8')
    expect(await heldCode(utf8('{"journal":1,'))).toBe('notJson')
    expect(await heldCode(utf8(''))).toBe('notJson')
    expect(await heldCode(utf8(JSON.stringify([JSON.parse(text(entry.bytes))])))).toBe('notObject')
    expect(await heldCode(utf8('null'))).toBe('notObject')
    expect(await heldCode(utf8(`"${SIG_A}"`))).toBe('notObject')
    expect(await heldCode(entry.bytes, entry.sig)).toBe('ok')
    expect(await heldCode(entry.bytes, SIG_A)).toBe('sigMismatch')
    expect(await postCode(7 as never)).toBe('notBytes')
    expect(await postCode(`{"journal":1,"when":${WHEN},"salt":"${SALT}","note":"${LONE_SURROGATE}"}`)).toBe('notUtf8')
    expect(await postCode('[]')).toBe('notObject')
  })

  it('refuses bytes that do not declare themselves an entry, or declare another version', async () => {
    const { journal: _key, ...fields } = JSON.parse(text(journalDocumentBytes(held()))) as Record<string, unknown>
    expect(await heldCode(utf8(JSON.stringify(fields)))).toBe('version')
    for (const version of [0, 2, '1', true, null]) expect(await heldCode(rawHeld({ [JOURNAL_KEY]: version })), String(version)).toBe('version')
    expect(await heldCode(utf8(JSON.stringify({ 'journal:entry': 1, ...fields })))).toBe('version')
    expect(await postCode(JSON.stringify(fields))).toBe('version')
  })

  it('refuses a field the format does not say, and never strips it', async () => {
    for (const extra of ['notes', 'sig', 'flavors', 'photoSigs', 'smokedAt', 'author', 'rating']) {
      expect(await heldCode(rawHeld({ [extra]: 'x' })), extra).toBe('unknownField')
      expect(await postCode(rawPost({ [extra]: 'x' })), extra).toBe('unknownField')
    }
    expect(await makeCode({ ...held(), notes: 'x' })).toBe('unknownField')
    const refused = await parseJournalDocument(rawHeld({ notes: 'x' }))
    expect(refused).toEqual({ ok: false, refusal: { code: 'unknownField', key: 'journal.refusal.unknownField', params: { key: 'notes' } } })
  })

  it('refuses a time that is not whole seconds', async () => {
    for (const when of [undefined, null, '1765152000', 1.5, -1, WHEN * 1000, JOURNAL_LIMITS.when + 1, Number.MAX_SAFE_INTEGER, [WHEN]]) {
      expect(await heldCode(rawHeld({ when })), String(when)).toBe('when')
      expect(await makeCode(held({ when })), String(when)).toBe('when')
    }
    expect(await makeCode(held({ when: Number.NaN }))).toBe('when')
    expect(await makeCode(held({ when: 0 }))).toBe('ok')
    expect(await makeCode(held({ when: JOURNAL_LIMITS.when }))).toBe('ok')
  })

  it('refuses a reference that is not a signature', async () => {
    for (const notSig of ['padrón-1964', '', SIG_A.toUpperCase(), SIG_A.slice(1), `${SIG_A}a`, 7, null, [SIG_A]]) {
      expect(await heldCode(rawHeld({ cigar: notSig })), `cigar ${String(notSig)}`).toBe('notSignature')
      expect(await heldCode(rawHeld({ words: notSig })), `words ${String(notSig)}`).toBe('notSignature')
      expect(await heldCode(rawHeld({ photos: [SIG_C, notSig] })), `photo ${String(notSig)}`).toBe('notSignature')
    }
    expect(await heldCode(rawHeld({ photos: SIG_C }))).toBe('notList')
    expect(await heldCode(rawHeld({ photos: { 0: SIG_C } }))).toBe('notList')
    expect(await heldCode(rawHeld({ photos: [SIG_C, SIG_C] }))).toBe('repeated')
    expect(await heldCode(rawHeld({ photos: Array.from({ length: JOURNAL_LIMITS.photos + 1 }, (_, at) => at.toString(16).padStart(64, '0')) }))).toBe('tooMany')
    const refused = await parseJournalDocument(rawHeld({ photos: [SIG_C, 'x'] }))
    expect(refused.ok ? null : refused.refusal).toEqual({ code: 'notSignature', key: 'journal.refusal.notSignature', params: { field: 'photos[1]' } })
  })

  it('refuses a setting that is neither a word nor a signature', async () => {
    for (const setting of ['Evening Lounge', 'evening lounge', '', 'x'.repeat(41), SIG_A.toUpperCase(), 7, null, { word: 'evening-lounge' }]) {
      expect(await heldCode(rawHeld({ setting })), String(setting)).toBe('setting')
      expect(await postCode(rawPost({ setting })), String(setting)).toBe('setting')
    }
  })

  it('refuses answers that are not lists of clean lines under real words', async () => {
    expect(await heldCode(rawHeld({ aspects: [['vitola', 'robusto']] }))).toBe('notMap')
    expect(await heldCode(rawHeld({ aspects: 'vitola' }))).toBe('notMap')
    expect(await heldCode(rawHeld({ aspects: null }))).toBe('notMap')
    for (const word of ['Vitola', 'petit corona', '1964', 'constructor', '__proto__x', '', 'x'.repeat(41)]) {
      const refused = await parseJournalDocument(utf8(`{"journal":1,"when":${WHEN},"aspects":{${JSON.stringify(word)}:["x"]},"salt":"${SALT}"}`))
      expect(refused.ok ? 'ok' : refused.refusal.code, word).toBe('notWord')
    }
    // The one key JSON gives an object as its own member, not its prototype.
    expect(await heldCode(utf8(`{"journal":1,"when":${WHEN},"aspects":{"__proto__":["x"]},"salt":"${SALT}"}`))).toBe('notWord')
    expect(await heldCode(rawHeld({ aspects: { vitola: 'robusto' } }))).toBe('notList')
    expect(await heldCode(rawHeld({ aspects: { vitola: { id: 'robusto' } } }))).toBe('notList')
    for (const answer of ['', ' robusto', 'robusto ', 'dark  rum', 'dark\nrum', 7, null, ['robusto'], { id: 'robusto' }, 'x'.repeat(JOURNAL_LIMITS.value + 1)]) {
      expect(await heldCode(rawHeld({ aspects: { vitola: ['corona', answer] } })), JSON.stringify(answer).slice(0, 30)).toBe('notLine')
      expect(await makeCode(held({ aspects: { vitola: ['corona', answer] } })), JSON.stringify(answer).slice(0, 30)).toBe('notLine')
    }
    const many = (count: number): Record<string, string[]> => Object.fromEntries(Array.from({ length: count }, (_, at) => [`aspect-${String(at).padStart(2, '0')}`, ['x']]))
    expect(await heldCode(rawHeld({ aspects: many(JOURNAL_LIMITS.aspects) }))).toBe('ok')
    expect(await heldCode(rawHeld({ aspects: many(JOURNAL_LIMITS.aspects + 1) }))).toBe('tooMany')
    expect(await heldCode(rawHeld({ aspects: { flavour: Array.from({ length: JOURNAL_LIMITS.values + 1 }, (_, at) => `note-${at}`) } }))).toBe('tooMany')
  })

  it('refuses one answer said twice, by the fold values are joined by', async () => {
    const pairing = (...answers: string[]): Promise<string> => heldCode(rawHeld({ aspects: { pairing: answers } }))
    // One value once, however it is spelled.
    expect(await pairing('espresso', 'espresso')).toBe('repeated')
    expect(await pairing('Dark Rum', 'dark rum')).toBe('repeated')
    expect(await pairing('Dark rum', 'dark-rum')).toBe('repeated')
    expect(await pairing('dark rum', 'light rum')).toBe('ok')
    // Two words that differ only in a vowel written as a mark are two answers: the value
    // fold keeps them apart, where the fold a tile name takes into its address made them one.
    expect(await pairing(KIM, KAAM)).toBe('ok')
    expect(await pairing(ASAL, USUL)).toBe('ok')
    expect(await pairing(KIM, 'espresso', KIM)).toBe('repeated')
    // A dotted capital I is the letter i, so both spellings are the one answer.
    expect(await pairing(`${DOTTED_I}nce`, 'ince')).toBe('repeated')
    // An accent is part of the word.
    expect(await pairing('Café', 'Cafe')).toBe('ok')
    // The writer is held to the same rule as the reader.
    expect(await makeCode(held({ aspects: { pairing: [KIM, KAAM] } }))).toBe('ok')
    expect(await makeCode(held({ aspects: { pairing: ['Dark Rum', 'dark rum'] } }))).toBe('repeated')
    expect(await makePostCode(post({ aspects: { pairing: [KIM, KAAM] } }))).toBe('ok')
  })

  it('refuses a mark that is not a whole number from 1 to 5, and never reads 0 as unset', async () => {
    for (const mark of [0, 6, -1, 4.5, '4', null, true, [4], { stars: 4 }]) {
      expect(await heldCode(rawHeld({ ratings: { draw: mark } })), JSON.stringify(mark)).toBe('rating')
      expect(await makeCode(held({ ratings: { draw: mark } })), JSON.stringify(mark)).toBe('rating')
    }
    for (const mark of [1, 2, 3, 4, JOURNAL_LIMITS.rating]) expect(await heldCode(rawHeld({ ratings: { draw: mark } }))).toBe('ok')
    expect(await heldCode(rawHeld({ ratings: [4, 5] }))).toBe('notMap')
    expect(await heldCode(rawHeld({ ratings: 4 }))).toBe('notMap')
    expect(await heldCode(rawHeld({ ratings: { Draw: 4 } }))).toBe('notWord')
    expect(await heldCode(rawHeld({ ratings: { toString: 4 } }))).toBe('notWord')
    const many = Object.fromEntries(Array.from({ length: JOURNAL_LIMITS.ratings + 1 }, (_, at) => [`mark-${String(at).padStart(2, '0')}`, 3]))
    expect(await heldCode(rawHeld({ ratings: many }))).toBe('tooMany')
  })

  it('refuses minutes that are not a whole number up to a day', async () => {
    for (const minutes of [0, -5, 12.5, '55', null, JOURNAL_LIMITS.minutes + 1, [55]]) {
      expect(await heldCode(rawHeld({ minutes })), JSON.stringify(minutes)).toBe('minutes')
      expect(await makeCode(held({ minutes })), JSON.stringify(minutes)).toBe('minutes')
    }
    expect(await makeCode(held({ minutes: 1 }))).toBe('ok')
    expect(await makeCode(held({ minutes: JOURNAL_LIMITS.minutes }))).toBe('ok')
  })

  it('refuses the old journal entry, which is another document', async () => {
    // What the old form saved: the cigar inline, milliseconds, marks from 0, pretty-printed.
    const old: JournalEntry = {
      cigar: { brand: 'Padrón', line: '1964 Anniversary', name: 'Principe', vitola: 'petit corona', wrapper: 'maduro', origin: 'Nicaragua', strength: 'full' },
      smokedAt: WHEN * 1000,
      durationMinutes: 55,
      flavors: { selected: ['cedar', 'espresso'] },
      ratings: { draw: 4, burn: 5, construction: 4, flavor: 4, overall: 5 },
      notes: 'A slow, even burn.',
      pairings: [{ type: 'coffee', name: 'espresso' }],
      photoSigs: [],
    } as JournalEntry
    expect(await heldCode(utf8(JSON.stringify(old, null, 2)))).toBe('version')
    expect(await heldCode(utf8(JSON.stringify(old)))).toBe('version')
    expect(await postCode(JSON.stringify(old))).toBe('version')
    // Even dressed as the new one it is refused field by field, never mapped across.
    expect(await heldCode(utf8(JSON.stringify({ journal: 1, ...old })))).toBe('unknownField')
    expect(await makeCode(old)).toBe('unknownField')
  })

  it('opens any journal artifact by the same door', async () => {
    const entry = await made(held())
    const opened = await openJournalJson(entry.bytes, JOURNAL_LIMITS.documentBytes, entry.sig)
    expect(opened.ok && opened.sig).toBe(entry.sig)
    expect(opened.ok && opened.doc).toEqual(JSON.parse(text(entry.bytes)))
    const small = await openJournalJson(entry.bytes, 16)
    expect(small).toEqual({ ok: false, refusal: journalRefusal('tooLarge', { max: 16 }) })
    const wrong = await openJournalJson(entry.bytes, JOURNAL_LIMITS.documentBytes, SIG_B)
    expect(wrong.ok ? 'ok' : wrong.refusal.code).toBe('sigMismatch')
  })

  it('says why with a code and what fills it, never with a sentence, and never throws', async () => {
    const refusal = journalRefusal('rating', { field: 'ratings.draw', most: 5 })
    expect(refusal).toEqual({ code: 'rating', key: 'journal.refusal.rating', params: { field: 'ratings.draw', most: 5 } })
    expect(Object.isFrozen(refusal) && Object.isFrozen(refusal.params)).toBe(true)
    const said = await parseJournalDocument(rawHeld({ ratings: { draw: 9 } }))
    expect(said).toEqual({ ok: false, refusal })
    const hostile = Object.create({ when: WHEN, salt: SALT }) as unknown
    for (const value of [hostile, null, undefined, 7, 'entry', [held()], Symbol('x'), new Map()]) {
      expect(await makeCode(value)).toBe('notObject')
      expect(await makePostCode(value)).toBe('notObject')
      expect(sameJournalContent(value as never, held())).toBe(false)
    }
  })
})

describe('every refusal is a listed code', () => {
  it('keeps the codes as a list a reader can walk, each once', () => {
    expect(Object.isFrozen(JOURNAL_REFUSAL_CODES)).toBe(true)
    expect(new Set(JOURNAL_REFUSAL_CODES).size).toBe(JOURNAL_REFUSAL_CODES.length)
    expect([...JOURNAL_REFUSAL_CODES].sort()).toEqual(Object.keys(HOLES).sort())
    for (const code of JOURNAL_REFUSAL_CODES) {
      // One plain word, so it is a sound last part of its sentence's key.
      expect(code).toMatch(/^[a-z][A-Za-z0-9]*$/)
      expect(journalRefusal(code).key).toBe(`journal.refusal.${code}`)
    }
  })

  it('says every listed code, and nothing that is not listed', async () => {
    type Refused = { readonly ok: boolean; readonly refusal?: JournalRefusal }
    // An object that cannot even be asked what it is: the one thing left for 'unread'.
    const unreadable = new Proxy({}, { getPrototypeOf() { throw new Error('unreadable') } }) as never
    const said: Record<JournalRefusalCode, () => Promise<Refused>> = {
      notBytes: () => parseJournalDocument('{}' as never),
      tooLarge: () => parseJournalDocument(new Uint8Array(JOURNAL_LIMITS.documentBytes + 1)),
      notUtf8: () => parseJournalDocument(new Uint8Array([0xff])),
      notJson: () => parseJournalDocument(utf8('{')),
      notObject: () => parseJournalDocument(utf8('[]')),
      sigMismatch: () => parseJournalDocument(journalDocumentBytes(held()), SIG_A),
      version: () => parseJournalDocument(utf8('{}')),
      unknownField: () => parseJournalDocument(rawHeld({ notes: 'x' })),
      when: () => parseJournalDocument(rawHeld({ when: 1.5 })),
      notSignature: () => parseJournalDocument(rawHeld({ cigar: 'padrón-1964' })),
      setting: () => parseJournalDocument(rawHeld({ setting: 'Evening Lounge' })),
      notWordsOnly: () => parseJournalPost(rawPost({ cigar: SIG_A })),
      cigar: () => parseJournalPost(rawPost({ cigar: {} })),
      notProse: () => journalWords(''),
      notMap: () => parseJournalDocument(rawHeld({ aspects: [] })),
      notList: () => parseJournalDocument(rawHeld({ photos: SIG_C })),
      notWord: () => parseJournalDocument(rawHeld({ ratings: { Draw: 4 } })),
      notLine: () => parseJournalDocument(rawHeld({ aspects: { vitola: [' robusto'] } })),
      repeated: () => parseJournalDocument(rawHeld({ photos: [SIG_C, SIG_C] })),
      tooMany: () => parseJournalDocument(rawHeld({ photos: Array.from({ length: JOURNAL_LIMITS.photos + 1 }, () => SIG_C) })),
      rating: () => parseJournalDocument(rawHeld({ ratings: { draw: 0 } })),
      minutes: () => parseJournalDocument(rawHeld({ minutes: 0 })),
      salt: () => parseJournalDocument(rawHeld({ salt: '' })),
      // The one code only a row says (journal-row.ts): the same kind, on the same list.
      name: () => makeJournalRow({ name: '', journal: SIG_A }),
      spelling: () => parseJournalDocument(utf8(`${text(journalDocumentBytes(held()))}\n`)),
      unread: () => makeJournalDocument(unreadable),
    }
    for (const code of JOURNAL_REFUSAL_CODES) {
      const result = await said[code]()
      expect(result.ok || !result.refusal ? 'ok' : listed(result.refusal).code, code).toBe(code)
    }
  })
})
