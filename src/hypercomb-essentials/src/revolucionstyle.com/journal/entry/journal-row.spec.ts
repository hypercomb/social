// revolucionstyle.com/journal/entry/journal-row.spec.ts
import { describe, expect, it } from 'vitest'
import { SCOPED_POOL_MEANINGS, SignatureService, isSignature, poolKindOfMeaning, spellPoolMeaning } from '@hypercomb/core'
import { offeredListBytes, offeredMembersOf } from '../../../pools/offered-pool.js'
import { ENTRY_LIMITS, isEntryLine } from '../../../pools/open-entries.js'
import { makeCigarRecord } from '../../cigar/cigar-record.js'
import type { JournalEntry } from '../journal-entry.js'
import {
  JOURNAL_REFUSAL_CODES,
  JOURNAL_SLOT,
  journalDocumentBytes,
  journalRefusal,
  journalWords,
  makeJournalDocument,
  makeJournalPost,
  parseJournalDocument,
  type JournalPostDocument,
  type JournalRefusal,
} from './journal-document.js'
import {
  JOURNAL_ENTRY_KEY,
  JOURNAL_ENTRY_MEANING,
  JOURNAL_ENTRY_SLOT,
  JOURNAL_ROW_LIMITS,
  isJournalRowName,
  journalRowBytes,
  journalRowOfPost,
  makeJournalRow,
  parseJournalRow,
  type JournalRowDocument,
} from './journal-row.js'

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

const SIG_A = 'a'.repeat(64)
const SIG_B = 'b'.repeat(64)
const SALT = '0123456789abcdef0123456789abcdef'
const WHEN = 1_765_152_000
const NAME = 'Padrón 1964 on the porch'

/** The old private list of saved entries: another meaning, another pool (journal.service.ts). */
const OLD_ENTRIES_MEANING = 'journal:entries'

// Characters said by number, so the source holds none an editor could fold or hide.
const RLO = String.fromCharCode(0x202e)
const NUL = String.fromCharCode(0)

const row = (over: Partial<Record<keyof JournalRowDocument, unknown>> = {}): JournalRowDocument =>
  ({ name: NAME, journal: SIG_A, ...over }) as JournalRowDocument

/** Bytes as a stranger might spell them: the row's key, then whatever JSON the fields give. */
const raw = (fields: Record<string, unknown>): Uint8Array => utf8(JSON.stringify({ [JOURNAL_ENTRY_KEY]: 1, name: NAME, journal: SIG_A, ...fields }))

const made = async (doc: JournalRowDocument) => {
  const result = await makeJournalRow(doc)
  if (!result.ok) throw new Error(`refused: ${result.refusal.code}`)
  return result
}
/** Every refusal this file is handed passes here: a row is refused with the journal's own listed codes, under their keys. */
const listed = (refusal: JournalRefusal): JournalRefusal => {
  expect(JOURNAL_REFUSAL_CODES).toContain(refusal.code)
  expect(refusal.key).toBe(`journal.refusal.${refusal.code}`)
  return refusal
}
const rowCode = async (bytes: Uint8Array, expectedSig?: string): Promise<string> => {
  const parsed = await parseJournalRow(bytes, expectedSig)
  return parsed.ok ? 'ok' : listed(parsed.refusal).code
}
const makeCode = async (doc: unknown): Promise<string> => {
  const result = await makeJournalRow(doc as JournalRowDocument)
  return result.ok ? 'ok' : listed(result.refusal).code
}

const SHEET = 'First third: cedar and espresso.\nSecond third: it opens up.'
const CIGAR = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Petit Corona' }
const POST: JournalPostDocument = {
  when: WHEN,
  cigar: CIGAR,
  setting: 'evening-lounge',
  words: { text: SHEET },
  aspects: { pairing: ['espresso'], vitola: ['petit-corona'] },
  ratings: { draw: 4, overall: 5 },
  minutes: 55,
  salt: SALT,
}

describe('a journal row: an entry as someone offers it (CT4)', () => {
  it('is a name and the entry by signature, under its own key', async () => {
    const offered = await made(row())
    expect(text(offered.bytes)).toBe(`{"journal:entry":1,"name":"${NAME}","journal":"${SIG_A}"}`)
    expect(offered.row).toEqual({ name: NAME, journal: SIG_A, sig: offered.sig })
    expect(isSignature(offered.sig)).toBe(true)
    expect(offered.sig).toBe(await sha(offered.bytes))
    expect(Object.isFrozen(offered.row)).toBe(true)
  })

  it('carries a cover when there is one, last', async () => {
    const offered = await made(row({ cover: SIG_B }))
    expect(text(offered.bytes)).toBe(`{"journal:entry":1,"name":"${NAME}","journal":"${SIG_A}","cover":"${SIG_B}"}`)
    expect(offered.sig).not.toBe((await made(row())).sig)
  })

  it('reads back what it wrote', async () => {
    const offered = await made(row({ cover: SIG_B }))
    expect(await parseJournalRow(offered.bytes, offered.sig)).toEqual({ ok: true, row: offered.row, sig: offered.sig })
    // A row that was read may be offered again: the signature it carried is not content.
    const again = await made(offered.row)
    expect(again.bytes).toEqual(offered.bytes)
    expect(again.sig).toBe(offered.sig)
  })

  it('names its table, its key and its slot', () => {
    expect(JOURNAL_ENTRY_MEANING).toBe('journal:entry')
    expect(JOURNAL_ENTRY_KEY).toBe(JOURNAL_ENTRY_MEANING)
    // The funnel every pool address passes through leaves the meaning alone.
    expect(spellPoolMeaning(JOURNAL_ENTRY_MEANING)).toBe(JOURNAL_ENTRY_MEANING)
    // The core seeds this table: a set of rows, one per signature, that travel.
    expect(SCOPED_POOL_MEANINGS).toContain(JOURNAL_ENTRY_MEANING)
    expect(poolKindOfMeaning(JOURNAL_ENTRY_MEANING)?.kind).toBe('set')
    expect(poolKindOfMeaning(JOURNAL_ENTRY_MEANING)?.replicates).toBe(true)
    // Two slots on a kept tile: the entry, and the maker's row beside it.
    expect(JOURNAL_ENTRY_SLOT).toBe('journal-entry')
    expect(JOURNAL_ENTRY_SLOT).not.toBe(JOURNAL_SLOT)
  })
})

describe('journal:entry never mixes with the old journal:entries', () => {
  it('is another meaning at another address', async () => {
    expect(JOURNAL_ENTRY_MEANING).not.toBe(OLD_ENTRIES_MEANING)
    expect(await sha(utf8(JOURNAL_ENTRY_MEANING))).not.toBe(await sha(utf8(OLD_ENTRIES_MEANING)))
    // The old one is the pool the core has always known by that spelling: one private document.
    expect(SCOPED_POOL_MEANINGS).toContain(OLD_ENTRIES_MEANING)
    expect(poolKindOfMeaning(OLD_ENTRIES_MEANING)?.kind).toBe('document')
    expect(poolKindOfMeaning(OLD_ENTRIES_MEANING)?.replicates).toBe(false)
    // The table is seeded beside it, as its own meaning, and is never that kind.
    expect(SCOPED_POOL_MEANINGS).toContain(JOURNAL_ENTRY_MEANING)
    expect(poolKindOfMeaning(JOURNAL_ENTRY_MEANING)?.kind).toBe('set')
    // Neither spelling folds into the other on its way to an address.
    expect(spellPoolMeaning(OLD_ENTRIES_MEANING)).toBe(OLD_ENTRIES_MEANING)
    expect(spellPoolMeaning(JOURNAL_ENTRY_MEANING)).not.toBe(spellPoolMeaning(OLD_ENTRIES_MEANING))
  })

  it('is never read out of a list offered under the other meaning', () => {
    const members = [SIG_A, SIG_B]
    expect(offeredMembersOf(offeredListBytes(JOURNAL_ENTRY_MEANING, members), JOURNAL_ENTRY_MEANING)).toEqual(members)
    expect(offeredMembersOf(offeredListBytes(OLD_ENTRIES_MEANING, members), JOURNAL_ENTRY_MEANING)).toBeNull()
    expect(offeredMembersOf(offeredListBytes(JOURNAL_ENTRY_MEANING, members), OLD_ENTRIES_MEANING)).toBeNull()
  })

  it('refuses the old document as a row, and the old entry as a row or an entry', async () => {
    // What the old pool holds: one bare list of entry signatures.
    const oldList = utf8(JSON.stringify([SIG_A, SIG_B]))
    expect(await rowCode(oldList)).toBe('notObject')
    expect(await rowCode(utf8('[]'))).toBe('notObject')
    const asEntry = await parseJournalDocument(oldList)
    expect(asEntry.ok ? 'ok' : asEntry.refusal.code).toBe('notObject')
    // What each of those signatures names: the old entry, saved pretty-printed.
    const oldEntry = {
      cigar: { brand: 'Padrón', line: '1964 Anniversary', name: 'Principe', vitola: 'petit corona', wrapper: 'maduro', origin: 'Nicaragua', strength: 'full' },
      smokedAt: WHEN * 1000,
      flavors: { selected: ['cedar'] },
      ratings: { draw: 4, burn: 5, construction: 4, flavor: 4, overall: 5 },
      notes: 'A slow, even burn.',
      pairings: [],
      photoSigs: [],
    } satisfies JournalEntry
    expect(await rowCode(utf8(JSON.stringify(oldEntry, null, 2)))).toBe('version')
    // A row spelled under the old meaning is not a row.
    expect(await rowCode(utf8(JSON.stringify({ [OLD_ENTRIES_MEANING]: 1, name: NAME, journal: SIG_A })))).toBe('version')
    expect(await rowCode(raw({ [OLD_ENTRIES_MEANING]: 1 }))).toBe('unknownField')
  })

  it('gives the old reader nothing to take: a row and an entry are never a list', async () => {
    const offered = await made(row())
    const entry = journalDocumentBytes({ when: WHEN, salt: SALT })
    // The old document is read as a JSON list of signatures, and as nothing otherwise.
    for (const bytes of [offered.bytes, entry]) expect(Array.isArray(JSON.parse(text(bytes)))).toBe(false)
    expect(text(offered.bytes)).not.toContain(`"${OLD_ENTRIES_MEANING}"`)
  })
})

describe('a row over 2 KB is refused', () => {
  it('refuses the bytes before it reads them', async () => {
    expect(JOURNAL_ROW_LIMITS.bytes).toBe(2 * 1024)
    const over = raw({ name: 'x'.repeat(JOURNAL_ROW_LIMITS.bytes) })
    expect(over.byteLength).toBeGreaterThan(JOURNAL_ROW_LIMITS.bytes)
    expect(await parseJournalRow(over)).toEqual({ ok: false, refusal: journalRefusal('tooLarge', { max: JOURNAL_ROW_LIMITS.bytes }) })
    // One byte over, however it got there; at the limit the size is not what refuses it.
    const padded = (length: number): Uint8Array => {
      const bytes = new Uint8Array(length).fill(0x20)
      bytes.set(journalRowBytes(row()))
      return bytes
    }
    expect(await rowCode(padded(JOURNAL_ROW_LIMITS.bytes + 1))).toBe('tooLarge')
    expect(await rowCode(padded(JOURNAL_ROW_LIMITS.bytes))).toBe('spelling')
  })

  it('never makes one', async () => {
    expect(await makeCode(row({ name: 'x'.repeat(JOURNAL_ROW_LIMITS.bytes) }))).toBe('name')
    // The largest row the rules allow is well inside the limit.
    const widest = await made(row({ name: '語'.repeat(JOURNAL_ROW_LIMITS.name), cover: SIG_B }))
    expect(widest.bytes.byteLength).toBeLessThanOrEqual(JOURNAL_ROW_LIMITS.bytes)
    expect(await rowCode(widest.bytes, widest.sig)).toBe('ok')
  })
})

describe('the words-only variant is the same row', () => {
  it('canonicalises a phone post to the row the room would offer, by the same signature', async () => {
    // The room: the cigar and the words held as resources, the entry naming them, the row naming the entry.
    const cigar = await makeCigarRecord(CIGAR)
    const words = await journalWords(SHEET)
    if (!cigar.ok || !words.ok) throw new Error('fixture refused')
    const entry = await makeJournalDocument({ ...POST, cigar: cigar.sig, words: words.sig })
    if (!entry.ok) throw new Error(`refused: ${entry.refusal.code}`)
    const room = await made({ name: NAME, journal: entry.sig })

    // The phone: a title and the entry in words. It stored nothing and names no signature.
    const phone = await makeJournalPost(POST)
    if (!phone.ok) throw new Error(`refused: ${phone.refusal.code}`)
    expect(/[0-9a-f]{64}/.test(phone.content)).toBe(false)
    const posted = await journalRowOfPost({ title: NAME, content: phone.content })
    if (!posted.ok) throw new Error(`refused: ${posted.refusal.code}`)

    expect(posted.bytes).toEqual(room.bytes)
    expect(posted.sig).toBe(room.sig)
    expect(posted.row).toEqual(room.row)
    expect(Object.keys(JSON.parse(text(posted.bytes)) as object)).toEqual([JOURNAL_ENTRY_KEY, 'name', 'journal'])
    expect(await rowCode(posted.bytes, posted.sig)).toBe('ok')
  })

  it('answers the entry with it: all a hive keeps to bring the post home', async () => {
    const phone = await makeJournalPost(POST)
    if (!phone.ok) throw new Error('fixture refused')
    const posted = await journalRowOfPost({ title: NAME, content: utf8(phone.content) })
    if (!posted.ok) throw new Error(`refused: ${posted.refusal.code}`)
    expect(posted.row.journal).toBe(posted.entry.sig)
    expect(await sha(posted.entry.bytes)).toBe(posted.entry.sig)
    expect(posted.entry.closure.map(atom => atom.of)).toEqual(['cigar', 'words'])
    for (const atom of posted.entry.closure) expect(await sha(atom.bytes)).toBe(atom.sig)
    // A post carries no picture, so its row has no cover.
    expect(posted.row.cover).toBeUndefined()
  })

  it('refuses a post whose title or entry would not read', async () => {
    const phone = await makeJournalPost(POST)
    if (!phone.ok) throw new Error('fixture refused')
    const code = async (title: unknown, content: string | Uint8Array): Promise<string> => {
      const posted = await journalRowOfPost({ title, content })
      return posted.ok ? 'ok' : listed(posted.refusal).code
    }
    expect(await code(NAME, phone.content)).toBe('ok')
    for (const title of ['', '   ', 'two\nlines', 'x'.repeat(JOURNAL_ROW_LIMITS.name + 1), 7, null, undefined]) expect(await code(title, phone.content), String(title)).toBe('name')
    expect(await code(NAME, ` ${phone.content}`)).toBe('spelling')
    expect(await code(NAME, phone.content.replace(`"salt":"${SALT}"`, '"salt":""'))).toBe('salt')
    expect(await code(NAME, JSON.stringify({ journal: 1, when: WHEN, cigar: SIG_A, salt: SALT }))).toBe('notWordsOnly')
    expect(await code(NAME, JSON.stringify([SIG_A]))).toBe('notObject')
    expect(await code(NAME, 'not json')).toBe('notJson')
    expect(await code(NAME, 7 as never)).toBe('notBytes')
    expect((await journalRowOfPost(null as never)).ok).toBe(false)
    expect((await journalRowOfPost(undefined as never)).ok).toBe(false)
  })
})

describe('the canonical form is stable under key order', () => {
  it('writes one spelling however the row was put together', async () => {
    const one = await made({ name: NAME, journal: SIG_A, cover: SIG_B })
    const shuffled = await made({ cover: SIG_B, journal: SIG_A, name: NAME })
    expect(shuffled.bytes).toEqual(one.bytes)
    expect(shuffled.sig).toBe(one.sig)
    expect(journalRowBytes({ journal: SIG_A, name: NAME })).toEqual(journalRowBytes({ name: NAME, journal: SIG_A }))
  })

  it('refuses bytes that spell the same row another way', async () => {
    const offered = await made(row({ cover: SIG_B }))
    expect(await rowCode(offered.bytes)).toBe('ok')
    expect(await rowCode(utf8(JSON.stringify({ [JOURNAL_ENTRY_KEY]: 1, journal: SIG_A, name: NAME, cover: SIG_B })))).toBe('spelling')
    expect(await rowCode(utf8(JSON.stringify({ name: NAME, journal: SIG_A, [JOURNAL_ENTRY_KEY]: 1 })))).toBe('spelling')
    expect(await rowCode(utf8(JSON.stringify(JSON.parse(text(offered.bytes)), null, 2)))).toBe('spelling')
    expect(await rowCode(utf8(`${text(offered.bytes)}\n`))).toBe('spelling')
    expect(await rowCode(utf8(text(offered.bytes).replace('"name":', '"name":"first","name":')))).toBe('spelling')
    expect(await rowCode(utf8(text(offered.bytes).replace('ó', '\\u00f3')))).toBe('spelling')
  })
})

describe('malformed input is refused, not repaired', () => {
  it('refuses bytes that are not a row, each with its code', async () => {
    const offered = await made(row())
    expect(await rowCode(text(offered.bytes) as never)).toBe('notBytes')
    expect(await rowCode(undefined as never)).toBe('notBytes')
    expect(await rowCode(new Uint8Array([0xff, 0xfe, 0x7b]))).toBe('notUtf8')
    expect(await rowCode(utf8('{"journal:entry":1,'))).toBe('notJson')
    expect(await rowCode(utf8(''))).toBe('notJson')
    expect(await rowCode(utf8('null'))).toBe('notObject')
    expect(await rowCode(utf8(`"${SIG_A}"`))).toBe('notObject')
    expect(await rowCode(utf8(JSON.stringify({ name: NAME, journal: SIG_A })))).toBe('version')
    for (const version of [0, 2, '1', true, null]) expect(await rowCode(raw({ [JOURNAL_ENTRY_KEY]: version })), String(version)).toBe('version')
    // A recipe's row and an entry document are other artifacts.
    expect(await rowCode(utf8(JSON.stringify({ 'recipe:entry': 1, name: NAME, recipe: SIG_A })))).toBe('version')
    expect(await rowCode(journalDocumentBytes({ when: WHEN, salt: SALT }))).toBe('version')
    expect(await rowCode(offered.bytes, offered.sig)).toBe('ok')
    expect(await rowCode(offered.bytes, SIG_B)).toBe('sigMismatch')
  })

  it('refuses a field the format does not say, and never strips it', async () => {
    for (const extra of ['sig', 'by', 'when', 'recipe', 'title', 'salt', 'tags']) expect(await rowCode(raw({ [extra]: 'x' })), extra).toBe('unknownField')
    expect(await makeCode({ ...row(), by: 'someone' })).toBe('unknownField')
    expect(await parseJournalRow(raw({ by: 'someone' }))).toEqual({ ok: false, refusal: journalRefusal('unknownField', { key: 'by' }) })
  })

  it('refuses a name the host would not admit as a title, and takes every one it would', async () => {
    expect(JOURNAL_ROW_LIMITS.name).toBe(ENTRY_LIMITS.title)
    const names: unknown[] = [
      NAME, 'x', ' padded ', 'a\tb', '葉巻の夜', 'x'.repeat(JOURNAL_ROW_LIMITS.name),
      '', '   ', 'two\nlines', 'two\r\nlines', `nul${NUL}l`, `over${RLO}ride`, 'x'.repeat(JOURNAL_ROW_LIMITS.name + 1), 7, null, undefined, [NAME], { text: NAME },
    ]
    for (const name of names) {
      const admitted = isEntryLine(name, ENTRY_LIMITS.title)
      expect(isJournalRowName(name), JSON.stringify(name)).toBe(admitted)
      expect(await makeCode(row({ name })), JSON.stringify(name)).toBe(admitted ? 'ok' : 'name')
      if (name !== undefined) expect(await rowCode(raw({ name })), JSON.stringify(name)).toBe(admitted ? 'ok' : 'name')
    }
    expect(await rowCode(utf8(JSON.stringify({ [JOURNAL_ENTRY_KEY]: 1, journal: SIG_A })))).toBe('name')
    expect(await parseJournalRow(raw({ name: '' }))).toEqual({ ok: false, refusal: journalRefusal('name', { max: JOURNAL_ROW_LIMITS.name }) })
    // Never trimmed into shape: a name the host admits is carried exactly as it was given.
    expect((await made(row({ name: ' padded ' }))).row.name).toBe(' padded ')
  })

  it('refuses a reference that is not a signature', async () => {
    for (const notSig of ['an-entry', '', SIG_A.toUpperCase(), SIG_A.slice(1), `${SIG_A}a`, 7, null, [SIG_A], { sig: SIG_A }]) {
      const journal = await parseJournalRow(raw({ journal: notSig }))
      expect(journal, JSON.stringify(notSig)).toEqual({ ok: false, refusal: journalRefusal('notSignature', { field: 'journal' }) })
      const cover = await parseJournalRow(raw({ cover: notSig }))
      expect(cover, JSON.stringify(notSig)).toEqual({ ok: false, refusal: journalRefusal('notSignature', { field: 'cover' }) })
      expect(await makeCode(row({ journal: notSig }))).toBe('notSignature')
      expect(await makeCode(row({ cover: notSig }))).toBe('notSignature')
    }
    expect(await rowCode(utf8(JSON.stringify({ [JOURNAL_ENTRY_KEY]: 1, name: NAME })))).toBe('notSignature')
    // The entry itself inline is not a reference to it.
    expect(await rowCode(raw({ journal: { journal: 1, when: WHEN, salt: SALT } }))).toBe('notSignature')
  })

  it('never throws, whatever it is handed', async () => {
    const hostile = Object.create({ name: NAME, journal: SIG_A }) as unknown
    for (const value of [hostile, null, undefined, 7, NAME, [row()], Symbol('x'), new Map()]) expect(await makeCode(value)).toBe('notObject')
    expect(await rowCode(new Uint8Array(0))).toBe('notJson')
  })
})
