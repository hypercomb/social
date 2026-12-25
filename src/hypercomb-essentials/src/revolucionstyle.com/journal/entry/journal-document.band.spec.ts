// revolucionstyle.com/journal/entry/journal-document.band.spec.ts
//
// The `band` field of an entry: the band of the cigar that was smoked, one
// picture by signature. And what it must never change: an entry with no band
// is spelled exactly as it always was.
import { describe, expect, it } from 'vitest'
import {
  JOURNAL_BAND_WORD,
  JOURNAL_ENTRY_FIELDS,
  journalDocumentBytes,
  journalSignatures,
  parseJournalDocument,
  parseJournalPost,
  sameJournalContent,
  type JournalDocument,
} from './journal-document.js'

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)
const sig = (letter: string): string => letter.repeat(64)
const A = sig('a'), B = sig('b'), C = sig('c'), D = sig('d')
const SALT = '0123456789abcdef0123456789abcdef'
const WHEN = 1_765_152_000

describe('an entry names the band it wore, by signature', () => {
  it('spells an entry with no band exactly as before', () => {
    const doc: JournalDocument = { when: WHEN, cigar: A, photos: [C], clips: { whole: [D] }, salt: SALT }
    expect(text(journalDocumentBytes(doc))).toBe(`{"journal":1,"when":${WHEN},"cigar":"${A}","photos":["${C}"],"clips":{"whole":["${D}"]},"salt":"${SALT}"}`)
  })
  it('spells the band between the clips and the salt, and reads it back', async () => {
    const doc: JournalDocument = { when: WHEN, cigar: A, photos: [C], clips: { whole: [D] }, band: B, salt: SALT }
    const bytes = `{"journal":1,"when":${WHEN},"cigar":"${A}","photos":["${C}"],"clips":{"whole":["${D}"]},"band":"${B}","salt":"${SALT}"}`
    expect(text(journalDocumentBytes(doc))).toBe(bytes)
    const read = await parseJournalDocument(utf8(bytes))
    expect(read.ok).toBe(true)
    if (read.ok) expect(read.journal.band).toBe(B)
  })
  it('refuses a band that is not a signature: never a picture inline, never a name', async () => {
    for (const band of ['"a band"', '"data:image/png;base64,AAAA"', '7', `["${B}"]`, 'null', '""']) {
      const read = await parseJournalDocument(utf8(`{"journal":1,"when":${WHEN},"band":${band},"salt":"${SALT}"}`))
      expect(read.ok, band).toBe(false)
      if (!read.ok) expect(read.refusal.code, band).toBe('notSignature')
    }
  })
  it('counts the band among what a reader must hold to show the entry', () => {
    expect(journalSignatures({ when: WHEN, cigar: A, band: B, salt: SALT }).sort()).toEqual([A, B])
  })
  it('is another entry with another band, and the same entry but for the salt', () => {
    const a: JournalDocument = { when: WHEN, band: B, salt: SALT }
    expect(sameJournalContent(a, { ...a, salt: 'f'.repeat(32) })).toBe(true)
    expect(sameJournalContent(a, { ...a, band: C })).toBe(false)
    expect(sameJournalContent(a, { when: WHEN, salt: SALT })).toBe(false)
  })
  it('is never in the words-only form: a post names no signature', async () => {
    const read = await parseJournalPost(utf8(`{"journal":1,"when":${WHEN},"band":"${B}","salt":"${SALT}"}`))
    expect(read.ok).toBe(false)
    if (!read.ok) expect(read.refusal.code).toBe('notWordsOnly')
  })
  it('is held in a draft under a word no tile can be named', () => {
    expect(JOURNAL_ENTRY_FIELDS.band).toBe('band')
    expect(JOURNAL_BAND_WORD).toBe('band:picture')
    expect(JOURNAL_BAND_WORD).toContain(':')
  })
})
