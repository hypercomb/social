// revolucionstyle.com/journal/entry/journal-cover.spec.ts
//
// THE RECORD THAT NAMES AN ENTRY'S COVER. It is one spelling under one
// signature, it names two signatures and nothing else, and its reader is as
// strict as the row's: what the format does not say is refused with a code of
// the journal's own kind, never mended.

import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { JOURNAL_REFUSAL_CODES } from './journal-document.js'
import {
  JOURNAL_COVER_KEY, JOURNAL_COVER_LIMITS, JOURNAL_COVER_SLOT, journalCoverBytes, makeJournalCover, parseJournalCover,
} from './journal-cover.js'
import { JOURNAL_ENTRY_SLOT } from './journal-row.js'
import { JOURNAL_SLOT } from './journal-document.js'

const encoder = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

const sigOf = (text: string): Promise<string> => sha(encoder.encode(text))

describe('a cover record', () => {
  it('is spelled one way: the key, the entry, the picture, no whitespace', async () => {
    const journal = await sigOf('an entry'), picture = await sigOf('a picture')
    const text = new TextDecoder().decode(journalCoverBytes({ journal, picture }))
    expect(text).toBe(`{"journal:cover":1,"journal":"${journal}","picture":"${picture}"}`)
    expect(JOURNAL_COVER_KEY).toBe('journal:cover')
  })

  it('is made with the signature of its own bytes, and reads back as it was made', async () => {
    const journal = await sigOf('an entry'), picture = await sigOf('a picture')
    const made = await makeJournalCover({ journal, picture })
    if (!made.ok) throw new Error('not made')
    expect(made.sig).toBe(await sha(made.bytes))
    expect(made.cover).toEqual({ journal, picture, sig: made.sig })
    const read = await parseJournalCover(made.bytes, made.sig)
    expect(read).toEqual({ ok: true, cover: made.cover, sig: made.sig })
    // A cover that was read may be handed back: its sig is not content.
    expect(await makeJournalCover(made.cover)).toMatchObject({ ok: true, sig: made.sig })
  })

  it('is the same record for the same picture of the same entry, and another for another', async () => {
    const journal = await sigOf('an entry'), picture = await sigOf('a picture')
    const one = await makeJournalCover({ journal, picture })
    const again = await makeJournalCover({ picture, journal })
    const other = await makeJournalCover({ journal: await sigOf('the entry, changed'), picture })
    if (!one.ok || !again.ok || !other.ok) throw new Error('not made')
    expect(again.sig).toBe(one.sig)
    expect(other.sig).not.toBe(one.sig)
  })

  it('is small, and its slot is its own', () => {
    expect(JOURNAL_COVER_LIMITS.bytes).toBeLessThanOrEqual(512)
    expect(JOURNAL_COVER_SLOT).toBe('journal-cover')
    expect(new Set([JOURNAL_COVER_SLOT, JOURNAL_SLOT, JOURNAL_ENTRY_SLOT]).size).toBe(3)
  })
})

describe('what is not a cover record', () => {
  const refusal = async (bytes: Uint8Array, expected?: string): Promise<string> => {
    const read = await parseJournalCover(bytes, expected)
    return read.ok ? 'ok' : read.refusal.code
  }
  const json = (value: unknown): Uint8Array => encoder.encode(JSON.stringify(value))

  it('is refused with a code the journal has a sentence for, never mended', async () => {
    const journal = await sigOf('an entry'), picture = await sigOf('a picture')
    const cases: [Uint8Array, string][] = [
      [json({ journal, picture }), 'version'],
      [json({ 'journal:cover': 2, journal, picture }), 'version'],
      [json({ 'journal:entry': 1, name: 'A row', journal }), 'version'],
      [json({ 'journal:cover': 1, journal, picture, name: 'x' }), 'unknownField'],
      [json({ 'journal:cover': 1, journal: 'not a signature', picture }), 'notSignature'],
      [json({ 'journal:cover': 1, journal }), 'notSignature'],
      [json({ 'journal:cover': 1, journal, picture: journal.toUpperCase() }), 'notSignature'],
      [json([journal, picture]), 'notObject'],
      [encoder.encode('not json'), 'notJson'],
      // Another order, or whitespace, is another spelling.
      [json({ 'journal:cover': 1, picture, journal }), 'spelling'],
      [encoder.encode(`{ "journal:cover": 1, "journal": "${journal}", "picture": "${picture}" }`), 'spelling'],
      [encoder.encode(JSON.stringify({ 'journal:cover': 1, journal, picture }).padEnd(JOURNAL_COVER_LIMITS.bytes + 1, ' ')), 'tooLarge'],
    ]
    for (const [bytes, code] of cases) {
      expect(await refusal(bytes), new TextDecoder().decode(bytes).slice(0, 60)).toBe(code)
      expect(JOURNAL_REFUSAL_CODES).toContain(code)
    }
  })

  it('is refused when its bytes are not the ones the signature names', async () => {
    const made = await makeJournalCover({ journal: await sigOf('an entry'), picture: await sigOf('a picture') })
    if (!made.ok) throw new Error('not made')
    expect(await refusal(made.bytes, await sigOf('something else'))).toBe('sigMismatch')
  })

  it('is never made of what would not read', async () => {
    const journal = await sigOf('an entry')
    expect(await makeJournalCover({ journal, picture: 'a picture' })).toMatchObject({ ok: false, refusal: { code: 'notSignature', params: { field: 'picture' } } })
    expect(await makeJournalCover({ journal: '', picture: journal })).toMatchObject({ ok: false, refusal: { code: 'notSignature', params: { field: 'journal' } } })
    expect(await makeJournalCover({ journal, picture: journal, extra: 1 } as never)).toMatchObject({ ok: false, refusal: { code: 'unknownField' } })
    expect(await makeJournalCover(null as never)).toMatchObject({ ok: false, refusal: { code: 'notObject' } })
  })
})
