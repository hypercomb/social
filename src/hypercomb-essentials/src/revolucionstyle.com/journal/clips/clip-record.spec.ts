// revolucionstyle.com/journal/clips/clip-record.spec.ts
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  CLIP_RECORD_KEY, CLIP_RECORD_LIMITS, CLIP_REFUSAL_CODES,
  clipRecordBytes, clipSignatures, isClipType, isPictureClip, isVideoClip, makeClipRecord, parseClipRecord,
  type ClipRecordDocument,
} from './clip-record.js'
import LIMITS from './clips.json'
import { CLIP_WORDS_ENGLISH } from './clip-words.js'
import WORDS from './words/words.json'

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)
const sha256 = (said: string): string => createHash('sha256').update(Buffer.from(said, 'utf8')).digest('hex')
const MEDIA = 'a'.repeat(64)
const STILL = 'b'.repeat(64)

const video: ClipRecordDocument = { type: 'video/mp4', seconds: 24, bytes: 3_817_204, media: MEDIA, still: STILL }
const voice: ClipRecordDocument = { type: 'audio/mp4', seconds: 95, bytes: 760_000, media: MEDIA }
const VIDEO = `{"journal-clip":1,"type":"video/mp4","seconds":24,"bytes":3817204,"media":"${MEDIA}","still":"${STILL}"}`
const VOICE = `{"journal-clip":1,"type":"audio/mp4","seconds":95,"bytes":760000,"media":"${MEDIA}"}`
// A picture at a moment (D-63): no length, and its still is its small copy.
const picture: ClipRecordDocument = { type: 'image/webp', bytes: 412_733, media: MEDIA, still: STILL }
const PICTURE = `{"journal-clip":1,"type":"image/webp","bytes":412733,"media":"${MEDIA}","still":"${STILL}"}`

const code = async (said: string | Uint8Array, expected?: string): Promise<string> => {
  const read = await parseClipRecord(typeof said === 'string' ? utf8(said) : said, expected)
  return read.ok ? 'ok' : read.refusal.code
}
const made = async (doc: unknown): Promise<string> => {
  const result = await makeClipRecord(doc as ClipRecordDocument)
  return result.ok ? 'ok' : result.refusal.code
}
const said = (over: Record<string, unknown>): string => JSON.stringify({ [CLIP_RECORD_KEY]: 1, type: 'video/mp4', seconds: 24, bytes: 10, media: MEDIA, ...over })

describe('a clip record', () => {
  it('is spelled in the one order, the still left out when there is none', async () => {
    expect(text(clipRecordBytes(video))).toBe(VIDEO)
    expect(text(clipRecordBytes(voice))).toBe(VOICE)
    const record = await makeClipRecord(video)
    if (!record.ok) throw new Error(record.refusal.code)
    expect(text(record.bytes)).toBe(VIDEO)
    expect(record.sig).toBe(sha256(VIDEO))
    expect(record.record).toEqual({ ...video, sig: sha256(VIDEO) })
  })

  it('reads back what was made, and a record read may be made again as the same record', async () => {
    const read = await parseClipRecord(utf8(VOICE), sha256(VOICE))
    if (!read.ok) throw new Error(read.refusal.code)
    expect(read.record).toEqual({ ...voice, sig: sha256(VOICE) })
    const again = await makeClipRecord(read.record)
    expect(again.ok && again.sig).toBe(sha256(VOICE))
  })

  it('says what it names, and whether it is a video', () => {
    expect(clipSignatures(video)).toEqual([MEDIA, STILL])
    expect(clipSignatures(voice)).toEqual([MEDIA])
    expect(isVideoClip(video)).toBe(true)
    expect(isVideoClip(voice)).toBe(false)
  })

  it('takes any video or audio type as written, with no list of codecs', () => {
    for (const type of ['video/mp4', 'video/quicktime', 'video/webm', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-m4a', 'audio/vnd.wave']) expect(isClipType(type)).toBe(true)
    // A picture is a clip as well, by its type as written: no list of picture formats either.
    for (const type of ['image/jpeg', 'image/webp', 'image/png']) expect(isClipType(type)).toBe(true)
    for (const type of [
      'video/', 'Video/mp4', 'Image/png', 'image/', 'video/mp4; codecs=avc1', 'image/png; q=1', 'video/mp 4', 'image/p ng',
      `audio/${'a'.repeat(41)}`, `image/${'a'.repeat(41)}`, 'text/html', '', 7, null,
    ]) expect(isClipType(type)).toBe(false)
    expect(isClipType(`image/${'a'.repeat(40)}`)).toBe(true)
  })

  it('a picture\'s record says no length, and its still is its small copy', async () => {
    expect(text(clipRecordBytes(picture))).toBe(PICTURE)
    const record = await makeClipRecord(picture)
    if (!record.ok) throw new Error(record.refusal.code)
    expect(text(record.bytes)).toBe(PICTURE)
    expect(record.sig).toBe(sha256(PICTURE))
    expect(record.record).toEqual({ ...picture, sig: sha256(PICTURE) })
    expect('seconds' in record.record).toBe(false)
    expect(Object.keys(record.record)).toEqual(['type', 'bytes', 'media', 'still', 'sig'])

    const read = await parseClipRecord(utf8(PICTURE), sha256(PICTURE))
    if (!read.ok) throw new Error(read.refusal.code)
    expect(read.record).toEqual({ ...picture, sig: sha256(PICTURE) })
    expect('seconds' in read.record).toBe(false)
    // A record read may be made again as the same record.
    const again = await makeClipRecord(read.record)
    expect(again.ok && again.sig).toBe(sha256(PICTURE))

    expect(isPictureClip(picture)).toBe(true)
    expect(isVideoClip(picture)).toBe(false)
    expect(isPictureClip(video)).toBe(false)
    expect(isPictureClip(voice)).toBe(false)
    expect(clipSignatures(picture)).toEqual([MEDIA, STILL])

    // With no small copy (a picture no larger than one), the record is the type, the size and the media.
    const bare = `{"journal-clip":1,"type":"image/jpeg","bytes":9000,"media":"${MEDIA}"}`
    const small = await makeClipRecord({ type: 'image/jpeg', bytes: 9000, media: MEDIA })
    expect(small.ok && text(small.bytes)).toBe(bare)
    expect(small.ok && small.sig).toBe(sha256(bare))
    expect(await code(bare, sha256(bare))).toBe('ok')
  })

  it('a video\'s and a voice note\'s records are spelled as they always were', async () => {
    // Written out here, never taken from `clipRecordBytes`: these records are signed and published
    // already, so their bytes, and the names an entry holds them by, must not move.
    const spelled: readonly (readonly [ClipRecordDocument, string, string])[] = [
      [
        { type: 'video/mp4', seconds: 24, bytes: 3_817_204, media: 'a'.repeat(64), still: 'b'.repeat(64) },
        '{"journal-clip":1,"type":"video/mp4","seconds":24,"bytes":3817204,"media":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","still":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}',
        'c78c36663c3e5498880654bd19812e3c87dbde7dfa1f83b3d50c3da3d69e7b3e',
      ],
      [
        { type: 'video/quicktime', seconds: 600, bytes: 104_857_600, media: 'a'.repeat(64) },
        '{"journal-clip":1,"type":"video/quicktime","seconds":600,"bytes":104857600,"media":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}',
        'b1ce06a1d4b935145665efcc4abb9918a31a833870d9711215586facbdca4f64',
      ],
      [
        { type: 'audio/mp4', seconds: 95, bytes: 760_000, media: 'a'.repeat(64) },
        '{"journal-clip":1,"type":"audio/mp4","seconds":95,"bytes":760000,"media":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}',
        '5ed2ed281a5f216294a74e0532bfc21d639d5c0fcda00e388db03572710f3368',
      ],
    ]
    for (const [doc, bytes, sig] of spelled) {
      expect(sha256(bytes)).toBe(sig)
      expect(text(clipRecordBytes(doc))).toBe(bytes)
      const record = await makeClipRecord(doc)
      if (!record.ok) throw new Error(record.refusal.code)
      expect(text(record.bytes)).toBe(bytes)
      expect(record.sig).toBe(sig)
      const read = await parseClipRecord(utf8(bytes), sig)
      expect(read.ok && read.record).toEqual({ ...doc, sig })
    }
  })

  it('admits media up to 100 MiB and ten minutes; what is kept today is less, and is data', async () => {
    expect(CLIP_RECORD_LIMITS).toEqual({ recordBytes: 1024, seconds: 600, bytes: 104_857_600 })
    expect(await made({ ...voice, bytes: 104_857_600, seconds: 600 })).toBe('ok')
    expect(LIMITS.published.bytes).toBe(8 * 1_048_576)
    expect(LIMITS.video.seconds).toBe(30)
    expect(LIMITS.voice.seconds).toBe(120)
    expect(LIMITS.device.bytes).toBeGreaterThan(LIMITS.published.bytes)
    expect(LIMITS.device.bytes).toBeLessThanOrEqual(CLIP_RECORD_LIMITS.bytes)
    expect(LIMITS.recording.stopBytes).toBeLessThan(LIMITS.published.bytes)
  })
})

describe('a clip record: every refusal', () => {
  it('walks every code it can say', () => {
    expect([...CLIP_REFUSAL_CODES]).toEqual([
      'notBytes', 'tooLarge', 'notUtf8', 'notJson', 'notObject', 'sigMismatch',
      'version', 'unknownField', 'type', 'seconds', 'bytes', 'notSignature', 'still', 'spelling', 'unread',
    ])
  })

  it('what is not a record at all', async () => {
    const notBytes = await parseClipRecord({ length: 3 } as unknown as Uint8Array)
    expect(notBytes.ok ? 'ok' : notBytes.refusal.code).toBe('notBytes')
    expect(await code(said({ type: `video/${'a'.repeat(40)}`, still: STILL }) + ' '.repeat(1024))).toBe('tooLarge')
    expect(await code(new Uint8Array([0xff, 0xfe, 0x7b]))).toBe('notUtf8')
    expect(await code('{"journal-clip":1,')).toBe('notJson')
    expect(await code('[1]')).toBe('notObject')
    expect(await code(VIDEO, sha256(VOICE))).toBe('sigMismatch')
    expect(await made(null)).toBe('notObject')
    expect(await made([video])).toBe('notObject')
  })

  it('another version, or bytes that do not say they are a clip', async () => {
    expect(await code(said({ [CLIP_RECORD_KEY]: 2 }))).toBe('version')
    expect(await code(`{"journal":1,"when":1765152000,"salt":"${'0'.repeat(32)}"}`)).toBe('version')
  })

  it('a field the format does not say', async () => {
    expect(await code(said({ codec: 'avc1' }))).toBe('unknownField')
    expect(await made({ ...video, name: 'holiday.mp4' })).toBe('unknownField')
  })

  it('a type that is no media type', async () => {
    // A picture's type is a media type now; what is refused is everything that is not video, audio or image as written.
    for (const type of ['video/mp4; codecs=avc1', 'VIDEO/MP4', 'IMAGE/PNG', 'image/', 'text/html', 'application/pdf', '', 7]) expect(await code(said({ type }))).toBe('type')
    expect(await made({ ...voice, type: 'application/octet-stream' })).toBe('type')
    expect(await made({ ...picture, type: 'Image/webp' })).toBe('type')
  })

  it('a picture that says a length, and a video or a voice note that says none', async () => {
    // A picture has no length: one that claims any is refused, never mended.
    expect(await made({ ...picture, seconds: 3 })).toBe('seconds')
    expect(await made({ ...picture, seconds: 0 })).toBe('seconds')
    expect(await made({ ...picture, seconds: null })).toBe('seconds')
    expect(await code(`{"journal-clip":1,"type":"image/webp","seconds":3,"bytes":412733,"media":"${MEDIA}","still":"${STILL}"}`)).toBe('seconds')
    expect(await code(`{"journal-clip":1,"type":"image/jpeg","seconds":1,"bytes":10,"media":"${MEDIA}"}`)).toBe('seconds')
    expect(await code(`{"journal-clip":1,"type":"image/jpeg","seconds":null,"bytes":10,"media":"${MEDIA}"}`)).toBe('seconds')
    // A video and a voice note must say theirs.
    expect(await made({ type: 'video/mp4', bytes: 10, media: MEDIA })).toBe('seconds')
    expect(await made({ type: 'audio/mp4', bytes: 10, media: MEDIA })).toBe('seconds')
    expect(await code(`{"journal-clip":1,"type":"video/mp4","bytes":10,"media":"${MEDIA}"}`)).toBe('seconds')
    expect(await code(`{"journal-clip":1,"type":"audio/mp4","bytes":10,"media":"${MEDIA}"}`)).toBe('seconds')
  })

  it('a length that is not whole seconds from 1 to 600', async () => {
    for (const seconds of [0, 601, 1.5, -3, '24', null]) expect(await code(said({ seconds }))).toBe('seconds')
    expect(await made({ ...voice, seconds: 0 })).toBe('seconds')
  })

  it('a size that is not 1 byte to 100 MiB', async () => {
    for (const bytes of [0, 104_857_601, 2.5, '10']) expect(await code(said({ bytes }))).toBe('bytes')
    expect(await made({ ...voice, bytes: CLIP_RECORD_LIMITS.bytes + 1 })).toBe('bytes')
  })

  it('media or a still that is not a signature', async () => {
    expect(await code(said({ media: MEDIA.slice(1) }))).toBe('notSignature')
    expect(await code(said({ media: MEDIA.toUpperCase() }))).toBe('notSignature')
    expect(await code(said({ still: 'cover.jpg' }))).toBe('notSignature')
    expect(await made({ type: 'video/mp4', seconds: 3, bytes: 9 })).toBe('notSignature')
  })

  it('a still on a voice note, or a still that is the media itself', async () => {
    expect(await code(said({ type: 'audio/mpeg', still: STILL }))).toBe('still')
    expect(await code(said({ still: MEDIA }))).toBe('still')
    expect(await made({ ...voice, still: STILL })).toBe('still')
  })

  it('a picture whose small copy is the picture itself; a still on audio is refused as it was', async () => {
    expect(await made({ ...picture, still: MEDIA })).toBe('still')
    expect(await code(`{"journal-clip":1,"type":"image/webp","bytes":412733,"media":"${MEDIA}","still":"${MEDIA}"}`)).toBe('still')
    expect(await code(`{"journal-clip":1,"type":"audio/mp4","seconds":95,"bytes":760000,"media":"${MEDIA}","still":"${STILL}"}`)).toBe('still')
    expect(await made({ type: 'audio/mpeg', seconds: 3, bytes: 10, media: MEDIA, still: STILL })).toBe('still')
    // The picture's own order of keys: a still before the media is another spelling.
    expect(await code(`{"journal-clip":1,"type":"image/webp","bytes":412733,"still":"${STILL}","media":"${MEDIA}"}`)).toBe('spelling')
  })

  it('the right record spelled another way', async () => {
    expect(await code(`{"journal-clip":1,"seconds":24,"type":"video/mp4","bytes":10,"media":"${MEDIA}"}`)).toBe('spelling')
    expect(await code(`{"journal-clip":1, "type":"video/mp4","seconds":24,"bytes":10,"media":"${MEDIA}"}`)).toBe('spelling')
    expect(await code(`{"journal-clip":1,"type":"video/mp4","seconds":24.0,"bytes":10,"media":"${MEDIA}"}`)).toBe('spelling')
  })
})

describe('the sentences of how a clip travels', () => {
  const locales = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it']
  const words = WORDS as Readonly<Record<string, Readonly<Record<string, string>>>>
  const holes = (said: string): string[] => [...said.matchAll(/\{(\w+)\}/g)].map(found => found[1]!).sort()

  it('the English said in code is the English of the fragment', () => {
    expect(words['en']).toEqual({ ...CLIP_WORDS_ENGLISH })
  })

  it('every language says every sentence, with the same placeholders, and none of the sheet\'s own keys', () => {
    expect(Object.keys(words).sort()).toEqual([...locales].sort())
    for (const locale of locales) {
      expect(Object.keys(words[locale]!).sort()).toEqual(Object.keys(words['en']!).sort())
      for (const [key, said] of Object.entries(words[locale]!)) {
        expect(key.startsWith('journal.')).toBe(true)
        expect(key.startsWith('journal.clips.')).toBe(false)
        expect(said.trim()).not.toBe('')
        expect(holes(said)).toEqual(holes(words['en']![key]!))
      }
    }
  })

  it('Portuguese says "entrada", never "registro"', () => {
    const said = Object.values(words['pt']!).join(' ').toLowerCase()
    expect(said).toContain('entrada')
    expect(said).not.toContain('registro')
  })
})
