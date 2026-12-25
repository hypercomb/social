// @vitest-environment node
// revolucionstyle.com/journal/wall/wall-read.clips.spec.ts
//
// A card's entry read whole from its hosts says which videos and voice notes
// it names (D-55), by place, and fetches nothing of them. An entry with none
// reads exactly as it did.
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { journalWords, makeJournalDocument, makeJournalPost } from '../entry/journal-document.js'
import { readWallEntry } from './wall-read.js'

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const HOST = 'wall.example.test'
const WHEN = 1_796_000_000
const SALT = 'c'.repeat(32)
const sig = (letter: string): string => letter.repeat(64)

/** A host that serves what it was given, and says what it was asked for. */
const host = (atoms: readonly Uint8Array[]) => {
  const held = new Map(atoms.map(bytes => [sha256(bytes), bytes]))
  const asked: string[] = []
  return { asked, atom: async (_host: string, name: string): Promise<Uint8Array | null> => { asked.push(name); return held.get(name) ?? null } }
}

describe('a wall card\'s entry, read whole', () => {
  it('names its clips by place, each by its record, and asks no host for any of them', async () => {
    const words = await journalWords('Cedar first, then cocoa.')
    if (!words.ok) throw new Error('words')
    const clips = { final: [sig('1')], whole: [sig('2'), sig('3')] }
    const doc = await makeJournalDocument({ when: WHEN, words: words.sig, photos: [sig('9')], clips, salt: SALT })
    if (!doc.ok) throw new Error(doc.refusal.code)
    const served = host([doc.bytes, words.bytes])
    const read = await readWallEntry({ journal: doc.sig, hosts: [HOST] }, { atom: served.atom })
    expect(read).toEqual({ said: { when: WHEN, words: { text: 'Cedar first, then cocoa.' } }, photos: [sig('9')], clips })
    expect(served.asked).toEqual([doc.sig, words.sig])
  })

  it('an entry with no clip reads exactly as it did: no word of clips', async () => {
    const doc = await makeJournalDocument({ when: WHEN, photos: [sig('9')], salt: SALT })
    if (!doc.ok) throw new Error(doc.refusal.code)
    const read = await readWallEntry({ journal: doc.sig, hosts: [HOST] }, { atom: host([doc.bytes]).atom })
    expect(read).toEqual({ said: { when: WHEN }, photos: [sig('9')] })
    expect(read && Object.keys(read)).toEqual(['said', 'photos'])
  })

  it('an entry posted as words names none', async () => {
    const post = await makeJournalPost({ when: WHEN, words: { text: 'From a phone.' }, salt: SALT })
    if (!post.ok) throw new Error('post')
    const { salt: _salt, ...said } = post.said
    const read = await readWallEntry({ journal: sig('a'), hosts: [], posted: { said } as never })
    expect(read).toEqual({ said, photos: [] })
  })
})
