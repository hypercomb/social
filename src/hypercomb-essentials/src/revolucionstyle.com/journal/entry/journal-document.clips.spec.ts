// revolucionstyle.com/journal/entry/journal-document.clips.spec.ts
//
// The `clips` field of an entry (D-55), and above all what it must never
// change: an entry with no clip is spelled exactly as it always was.
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  JOURNAL_CLIP_PLACES,
  JOURNAL_CLIP_WHOLE,
  JOURNAL_ENTRY_FIELDS,
  JOURNAL_LIMITS,
  clipsWord,
  journalClipPlace,
  journalClipPlaces,
  journalClips,
  journalClipsAt,
  journalDocumentBytes,
  journalSignatures,
  journalWrittenLater,
  makeJournalDocument,
  makeJournalPost,
  parseJournalDocument,
  parseJournalPost,
  placeOfClipsWord,
  type JournalDocument,
} from './journal-document.js'

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)
/** A signature worked out by another hand than the code under test. */
const sha256 = (said: string): string => createHash('sha256').update(Buffer.from(said, 'utf8')).digest('hex')

const sig = (letter: string): string => letter.repeat(64)
const A = sig('a'), B = sig('b'), C = sig('c'), D = sig('d'), E = sig('e'), F = sig('f')
const SALT = '0123456789abcdef0123456789abcdef'
const WHEN = 1_765_152_000

const code = async (bytes: string): Promise<string> => {
  const read = await parseJournalDocument(utf8(bytes))
  return read.ok ? 'ok' : read.refusal.code
}
const refusal = async (bytes: string) => {
  const read = await parseJournalDocument(utf8(bytes))
  if (read.ok) throw new Error('it was read')
  return read.refusal
}
const withClips = (clips: string): string => `{"journal":1,"when":${WHEN},"clips":${clips},"salt":"${SALT}"}`

// ── every entry already written ─────────────────────────────────────────────

/**
 * Entries as builds before clips wrote them, byte for byte: the text is
 * written out here by hand, never made by the code under test.
 */
const TODAY: readonly { readonly name: string; readonly doc: JournalDocument; readonly bytes: string }[] = [
  { name: 'only a time', doc: { when: WHEN, salt: SALT }, bytes: `{"journal":1,"when":${WHEN},"salt":"${SALT}"}` },
  {
    name: 'every field said',
    doc: {
      when: WHEN, cigar: A, setting: 'evening-lounge', words: B,
      aspects: { vitola: ['petit-corona'], pairing: ['espresso', 'Dark rum, neat'] },
      ratings: { overall: 5, draw: 4, burn: 5, flavour: 4 },
      minutes: 55, photos: [C, D], salt: SALT,
    },
    bytes: `{"journal":1,"when":${WHEN},"cigar":"${A}","setting":"evening-lounge","words":"${B}",`
      + '"aspects":{"pairing":["espresso","Dark rum, neat"],"vitola":["petit-corona"]},'
      + '"ratings":{"burn":5,"draw":4,"flavour":4,"overall":5},'
      + `"minutes":55,"photos":["${C}","${D}"],"salt":"${SALT}"}`,
  },
  {
    name: 'words and a picture',
    doc: { when: WHEN, words: B, photos: [C], salt: SALT },
    bytes: `{"journal":1,"when":${WHEN},"words":"${B}","photos":["${C}"],"salt":"${SALT}"}`,
  },
  {
    name: 'a kept setting and answers',
    doc: { when: WHEN, setting: D, aspects: { strength: ['medium'] }, salt: SALT },
    bytes: `{"journal":1,"when":${WHEN},"setting":"${D}","aspects":{"strength":["medium"]},"salt":"${SALT}"}`,
  },
]

describe('an entry with no clip is the entry it always was', () => {
  for (const one of TODAY) {
    it(`${one.name}: the same bytes and the same signature`, async () => {
      expect(text(journalDocumentBytes(one.doc))).toBe(one.bytes)
      const made = await makeJournalDocument(one.doc)
      if (!made.ok) throw new Error(made.refusal.code)
      expect(text(made.bytes)).toBe(one.bytes)
      expect(made.sig).toBe(sha256(one.bytes))
      expect('clips' in made.journal).toBe(false)

      const read = await parseJournalDocument(utf8(one.bytes), sha256(one.bytes))
      if (!read.ok) throw new Error(read.refusal.code)
      expect(read.sig).toBe(sha256(one.bytes))
      expect('clips' in read.journal).toBe(false)
      expect(text(journalDocumentBytes(read.journal))).toBe(one.bytes)
      expect(journalClips(read.journal)).toEqual([])
      expect(journalClipPlaces(read.journal)).toEqual([])
    })
  }

  it('names what it named: clips add nothing to an entry that has none', () => {
    expect(journalSignatures(TODAY[1]!.doc)).toEqual([A, B, C, D])
  })

  it('a words-only post is spelled as it was, and reads back the same', async () => {
    const said = `{"journal":1,"when":${WHEN},"words":{"text":"A slow one."},"aspects":{"strength":["medium"]},"salt":"${SALT}"}`
    const made = await makeJournalPost({ when: WHEN, words: { text: 'A slow one.' }, aspects: { strength: ['medium'] }, salt: SALT })
    if (!made.ok) throw new Error(made.refusal.code)
    expect(made.content).toBe(said)
    expect((await parseJournalPost(said)).ok).toBe(true)
  })

  it('clips given as nothing, or as places with nothing in them, are left out', async () => {
    const bare = `{"journal":1,"when":${WHEN},"salt":"${SALT}"}`
    const nothing: (Record<string, readonly string[]> | undefined)[] = [undefined, {}, { whole: [] }, { first: [], final: [] }]
    for (const clips of nothing) {
      const made = await makeJournalDocument({ when: WHEN, salt: SALT, ...(clips ? { clips } : {}) })
      if (!made.ok) throw new Error(made.refusal.code)
      expect(text(made.bytes)).toBe(bare)
      expect(made.sig).toBe(sha256(bare))
    }
  })
})

// ── the field ───────────────────────────────────────────────────────────────

describe('clips: videos and voice notes, by where in the smoke', () => {
  it('is spelled between photos and salt, its places in order, each list as given', async () => {
    const made = await makeJournalDocument({
      when: WHEN, photos: [A], clips: { whole: [B], final: [D, C], first: [E] }, salt: SALT,
    })
    if (!made.ok) throw new Error(made.refusal.code)
    const said = `{"journal":1,"when":${WHEN},"photos":["${A}"],"clips":{"final":["${D}","${C}"],"first":["${E}"],"whole":["${B}"]},"salt":"${SALT}"}`
    expect(text(made.bytes)).toBe(said)
    expect(made.sig).toBe(sha256(said))
    const read = await parseJournalDocument(made.bytes, made.sig)
    if (!read.ok) throw new Error(read.refusal.code)
    expect(read.journal.clips).toEqual({ final: [D, C], first: [E], whole: [B] })
  })

  it('a place this build does not know is kept as it is, and shown with the whole smoke', async () => {
    const said = withClips(`{"after":["${A}"],"whole":["${B}"]}`)
    const read = await parseJournalDocument(utf8(said))
    if (!read.ok) throw new Error(read.refusal.code)
    expect(read.journal.clips).toEqual({ after: [A], whole: [B] })
    expect(text(journalDocumentBytes(read.journal))).toBe(said)
    expect(journalClipPlaces(read.journal)).toEqual(['whole', 'after'])
    expect(journalClipPlace('after')).toBe(JOURNAL_CLIP_WHOLE)
    expect(journalClipsAt(read.journal, 'whole')).toEqual([B, A])
    expect(journalClipsAt(read.journal, 'final')).toEqual([])
  })

  it('answers its clips: all of them, and those of one place', () => {
    const doc: JournalDocument = { when: WHEN, clips: { whole: [A], first: [B], second: [C], final: [D, E] }, salt: SALT }
    expect(JOURNAL_CLIP_PLACES).toEqual(['whole', 'first', 'second', 'final'])
    expect(new Set(journalClips(doc))).toEqual(new Set([A, B, C, D, E]))
    for (const place of JOURNAL_CLIP_PLACES) expect(journalClipPlace(place)).toBe(place)
    expect(journalClipsAt(doc, 'final')).toEqual([D, E])
    expect(journalClipsAt(doc, 'whole')).toEqual([A])
  })

  it('an entry names its clips by their records, among everything else it names', () => {
    const named = journalSignatures({ when: WHEN, cigar: A, words: B, photos: [C], clips: { final: [D], whole: [E] }, salt: SALT })
    expect(named.slice(0, 3)).toEqual([A, B, C])
    expect(new Set(named.slice(3))).toEqual(new Set([D, E]))
    expect(named).toHaveLength(5)
  })

  it('is a field of an entry a draft can say', () => {
    expect(JOURNAL_ENTRY_FIELDS.clips).toBe('clips')
    expect(clipsWord('final')).toBe('clips:final')
    expect(placeOfClipsWord('clips:final')).toBe('final')
    expect(placeOfClipsWord(clipsWord('whole'))).toBe('whole')
    for (const word of ['clips', 'clips:', 'photos', 'clip:final', 'clips:Final', 'clips:a b', '']) expect(placeOfClipsWord(word)).toBeNull()
  })
})

// ── every refusal ───────────────────────────────────────────────────────────

describe('clips: every refusal, by today\'s codes', () => {
  it('not a map of places', async () => {
    for (const wrong of [`["${A}"]`, `"${A}"`, '7', 'null']) {
      expect(await refusal(withClips(wrong))).toEqual({ code: 'notMap', key: 'journal.refusal.notMap', params: { field: 'clips' } })
    }
  })

  it('a place that is not a word', async () => {
    for (const place of ['Final', 'the end', '', 'a'.repeat(JOURNAL_LIMITS.word + 1), '__proto__']) {
      expect((await refusal(withClips(`{${JSON.stringify(place)}:["${A}"]}`))).code).toBe('notWord')
    }
  })

  it('a place whose clips are not a list', async () => {
    expect(await refusal(withClips(`{"final":"${A}"}`))).toMatchObject({ code: 'notList', params: { field: 'clips.final' } })
    expect((await refusal(withClips('{"final":{}}'))).code).toBe('notList')
  })

  it('an item that is not a signature', async () => {
    expect(await refusal(withClips(`{"final":["${A}","${A.slice(1)}"]}`))).toMatchObject({ code: 'notSignature', params: { field: 'clips.final[1]' } })
    expect((await refusal(withClips('{"final":[7]}'))).code).toBe('notSignature')
    expect((await refusal(withClips(`{"final":["${A.toUpperCase()}"]}`))).code).toBe('notSignature')
  })

  it('more than eight clips in the entry, wherever they are', async () => {
    expect(JOURNAL_LIMITS.clips).toBe(8)
    const nine = [...'123456789'].map(sig)
    expect(await code(withClips(`{"whole":${JSON.stringify(nine.slice(0, 8))}}`))).toBe('ok')
    expect(await refusal(withClips(`{"whole":${JSON.stringify(nine)}}`))).toMatchObject({ code: 'tooMany', params: { field: 'clips', max: 8 } })
    expect((await refusal(withClips(`{"final":${JSON.stringify(nine.slice(5))},"first":${JSON.stringify(nine.slice(0, 5))}}`))).code).toBe('tooMany')
  })

  it('the same clip twice, in one place or in two', async () => {
    expect(await refusal(withClips(`{"final":["${A}","${A}"]}`))).toMatchObject({ code: 'repeated', params: { field: 'clips' } })
    expect((await refusal(withClips(`{"final":["${A}"],"first":["${A}"]}`))).code).toBe('repeated')
  })

  it('never in a words-only post', async () => {
    const posted = await parseJournalPost(`{"journal":1,"when":${WHEN},"clips":{"final":["${A}"]},"salt":"${SALT}"}`)
    expect(posted.ok).toBe(false)
    if (!posted.ok) expect(posted.refusal).toMatchObject({ code: 'notWordsOnly', params: { field: 'clips' } })
    const made = await makeJournalPost({ when: WHEN, salt: SALT, clips: { final: [A] } } as never)
    expect(made.ok).toBe(false)
  })

  it('an empty list written out, places out of order, or the field out of its place', async () => {
    expect(await code(withClips('{"final":[]}'))).toBe('spelling')
    expect(await code(withClips('{}'))).toBe('spelling')
    expect(await code(withClips(`{"whole":["${A}"],"final":["${B}"]}`))).toBe('spelling')
    expect(await code(`{"journal":1,"when":${WHEN},"salt":"${SALT}","clips":{"final":["${A}"]}}`)).toBe('spelling')
    expect(await code(`{"journal":1,"when":${WHEN},"clips":{"final":["${A}"]},"photos":["${F}"],"salt":"${SALT}"}`)).toBe('spelling')
  })

  it('the code that makes a document refuses what the code that reads one refuses', async () => {
    const make = async (clips: unknown): Promise<string> => {
      const made = await makeJournalDocument({ when: WHEN, salt: SALT, clips } as never)
      return made.ok ? 'ok' : made.refusal.code
    }
    expect(await make([A])).toBe('notMap')
    expect(await make({ 'the end': [A] })).toBe('notWord')
    expect(await make({ final: A })).toBe('notList')
    expect(await make({ final: ['x'] })).toBe('notSignature')
    expect(await make({ final: [A, A] })).toBe('repeated')
    expect(await make({ final: [...'123456789'].map(sig) })).toBe('tooMany')
  })

  it('a document with a field this build does not know is refused as such, never read without it', async () => {
    expect(await code(`{"journal":1,"when":${WHEN},"later":1,"salt":"${SALT}"}`)).toBe('unknownField')
    expect(await code(`{"journal":2,"when":${WHEN},"salt":"${SALT}"}`)).toBe('version')
  })
})

describe('written by a newer version of the journal, or no entry at all', () => {
  const later = async (said: string): Promise<boolean> => journalWrittenLater(utf8(said), await code(said))

  it('a later format number, or this format with a field this build does not know, is a newer entry', async () => {
    expect(await later(`{"journal":2,"when":${WHEN},"salt":"${SALT}"}`)).toBe(true)
    expect(await later(`{"journal":17,"anything":"at all"}`)).toBe(true)
    expect(await later(`{"journal":1,"when":${WHEN},"later":1,"salt":"${SALT}"}`)).toBe(true)
  })

  it('bytes that do not declare an entry are refused with the same word, and are not one', async () => {
    for (const said of ['{"note":"some other record"}', '{}', '{"journal":"2"}', '{"journal":0}', '{"journal":-3}', '{"journal":1.5}', '{"journal":null}', '{"journal":true}']) {
      expect(await code(said), said).toBe('version')
      expect(await later(said), said).toBe(false)
    }
    // What is no record at all is not one either, whatever word refuses it.
    for (const said of ['[1,2,3]', '7', '"journal"', 'null']) expect(await later(said), said).toBe(false)
    // A number no whole format could have.
    expect(journalWrittenLater(utf8('{"journal":1e400}'), 'version')).toBe(false)
  })

  it('an entry that is simply wrong is not a newer one, whatever it is refused for', async () => {
    expect(await later('{"journal":1,')).toBe(false)
    expect(await later(`{"journal":1,"when":"yesterday","salt":"${SALT}"}`)).toBe(false)
    expect(journalWrittenLater(utf8(`{"journal":2,"when":${WHEN}}`), 'spelling')).toBe(false)
    expect(journalWrittenLater(new Uint8Array([0xff, 0xfe, 0x00]), 'version')).toBe(false)
  })
})
