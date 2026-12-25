// @vitest-environment node
// revolucionstyle.com/journal/clips/clip-backup.spec.ts
//
// WHAT A PARTICIPANT'S OWN BACKUP TAKES WITH A KEPT ENTRY (D-55, ruling 1).
// Keeping a clip announces nothing (clip-store.spec.ts). But a participant
// who has switched their backup on has every tile they keep followed by it:
// the tile's layer, the entry's document, and everything that document names,
// one step down (sharing/host-sync.service.ts, the walk of a layer's refs;
// sharing/decoration-closure.ts `nestedResourceSigs`). This pins what that
// step finds in an entry with a clip, so the report can say it as seen:
// the clip's RECORD is named there, as the words and the pictures are. The
// media and a video's still are named only by the record, which that walk
// stages and does not open.
import { describe, expect, it } from 'vitest'
import { nestedResourceSigs } from '../../../sharing/decoration-closure.js'
import { makeJournalDocument } from '../entry/journal-document.js'
import { makeClipRecord } from './clip-record.js'

const sig = (letter: string): string => letter.repeat(64)
const WHEN = 1_796_000_000
const SALT = 'd'.repeat(32)

describe('what a backup\'s walk finds in a kept entry', () => {
  it('names the clip\'s record with the words and the pictures, and neither its media nor its still', async () => {
    const clip = await makeClipRecord({ type: 'video/mp4', seconds: 12, bytes: 4_000_000, media: sig('a'), still: sig('b') })
    if (!clip.ok) throw new Error(clip.refusal.code)
    const entry = await makeJournalDocument({ when: WHEN, words: sig('7'), photos: [sig('9')], clips: { final: [clip.sig] }, salt: SALT })
    if (!entry.ok) throw new Error(entry.refusal.code)
    const named = nestedResourceSigs(entry.bytes)
    expect(new Set(named)).toEqual(new Set([sig('7'), sig('9'), clip.sig]))
    // One step further is the record, which does name them.
    expect(new Set(nestedResourceSigs(clip.bytes))).toEqual(new Set([sig('a'), sig('b')]))
  })

  it('finds in an entry with no clip exactly what it found', async () => {
    const entry = await makeJournalDocument({ when: WHEN, words: sig('7'), photos: [sig('9')], salt: SALT })
    if (!entry.ok) throw new Error(entry.refusal.code)
    expect(new Set(nestedResourceSigs(entry.bytes))).toEqual(new Set([sig('7'), sig('9')]))
  })
})
