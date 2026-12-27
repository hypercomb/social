// @vitest-environment jsdom
//
// WHERE, WHEN AND ON WHAT IT WAS MADE IS GONE BEFORE A CLIP IS KEPT (D-55).
// Every file here is made in code (clips-media.selftest.ts) with a known
// place, day and device in every corner such a file has.
import { describe, expect, it } from 'vitest'
import { cleanChosen, cleanClip, clipBytes, clipContainerOf, type CleanedClip } from './clips-clean.js'
import {
  TOLD, TOLD_ALL, TOLD_DATE, be16, be32, box, cat, holds, le16, le32, movie, mp3, mp3Frame, phoneTracks, pictureEntry, pictureSamples, recordedPieces, recordedWebm, soundEntry, wav,
  MP3_FRAME_BYTES, type Bytes, type MadeMovie, type MadeTrack,
} from './clips-media.selftest.js'

const ROOM = { maxBytes: 8 * 1024 * 1024 }
const u32 = (bytes: Bytes, at: number): number => ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0
const word = (bytes: Bytes, at: number): string => String.fromCharCode(...bytes.subarray(at, at + 4))

/** Every box of a file, at any depth, by its type. */
function boxes(bytes: Bytes, from = 0, to = bytes.length, out: { type: string; at: number; end: number }[] = []): { type: string; at: number; end: number }[] {
  const HOLDERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'dinf', 'edts'])
  for (let at = from; at + 8 <= to;) {
    const size = u32(bytes, at)
    if (size < 8 || at + size > to) break
    const type = word(bytes, at + 4)
    out.push({ type, at, end: at + size })
    if (HOLDERS.has(type)) boxes(bytes, at + 8, at + size, out)
    at += size
  }
  return out
}
const named = (bytes: Bytes, type: string): { at: number; end: number }[] => boxes(bytes).filter(one => one.type === type)
const cleaned = (bytes: Bytes, recorded = false): CleanedClip => {
  const out = cleanClip(bytes, { ...ROOM, recorded })
  if (!out.ok) throw new Error(`refused: ${out.refusal}`)
  return out
}
/** What the fixture tells, of the words a spec looks for: a check that finds nothing in a file that never held it proves nothing. */
const tells = (bytes: Bytes): string[] => TOLD_ALL.filter(one => holds(bytes, one))

describe('what a file is, by its bytes', () => {
  it('knows the four kinds and nothing by a name', () => {
    expect(clipContainerOf(movie().bytes)).toBe('boxes')
    expect(clipContainerOf(movie({ brand: '' }).bytes)).toBe('boxes')
    expect(clipContainerOf(mp3().bytes)).toBe('mp3')
    expect(clipContainerOf(mp3().sound)).toBe('mp3')
    expect(clipContainerOf(wav().bytes)).toBe('wav')
    expect(clipContainerOf(recordedWebm().bytes)).toBe('webm')
    expect(clipContainerOf(cat('%PDF-1.7 not a clip at all, however it is named'))).toBeNull()
    expect(clipContainerOf(cat('RIFF', [0, 0, 0, 0], 'AVI LIST'))).toBeNull()
  })
})

describe('an MP4 from a phone', () => {
  const made = movie()

  it('the fixture tells the place, the day, the device, the maker and the person, everywhere such a file can', () => {
    expect(tells(made.bytes)).toEqual([...TOLD_ALL])
    for (const type of ['udta', 'meta', 'uuid', 'free', 'tref', 'subs']) expect(named(made.bytes, type).length, type).toBeGreaterThan(0)
    expect(u32(made.bytes, named(made.bytes, 'mvhd')[0]!.at + 12)).toBe(TOLD_DATE)
  })

  it('comes out the same length, with none of it', () => {
    const out = cleaned(made.bytes)
    expect(out.bytes.length).toBe(made.bytes.length)
    expect(tells(out.bytes)).toEqual([])
    expect([out.type, out.picture, out.seconds]).toEqual(['video/mp4', true, 2])
  })

  it('never changes what it was given', () => {
    const before = made.bytes.slice()
    cleaned(made.bytes)
    expect(made.bytes).toEqual(before)
  })

  it('has no date left: the movie\'s, each track\'s and each track\'s media', () => {
    const out = cleaned(made.bytes).bytes
    for (const type of ['mvhd', 'tkhd', 'mdhd']) {
      const all = named(out, type)
      // The track that said where the phone was is gone with its headers.
      expect(all.length, type).toBe(type === 'mvhd' ? 1 : 2)
      for (const one of all) expect([u32(out, one.at + 12), u32(out, one.at + 16)], type).toEqual([0, 0])
    }
    // How long it runs is still said.
    const header = named(out, 'mvhd')[0]!
    expect([u32(out, header.at + 20), u32(out, header.at + 24)]).toEqual([1000, 2000])
  })

  it('keeps the picture and the sound byte for byte where they were, and the places they are found at', () => {
    const out = cleaned(made.bytes).bytes
    for (const index of [0, 1]) {
      for (const [from, to] of made.spans[index]!) expect(out.subarray(from, to)).toEqual(made.bytes.subarray(from, to))
    }
    const places = named(out, 'stco')
    expect(places).toHaveLength(2)
    expect(u32(out, places[0]!.at + 16)).toBe(made.spans[0]![0]![0])
    expect(u32(out, places[1]!.at + 16)).toBe(made.spans[1]![0]![0])
  })

  it('blanks the samples of the track that is neither, and the bytes no track names', () => {
    const out = cleaned(made.bytes).bytes
    for (const [from, to] of [...made.spans[2]!, made.stray]) {
      expect(made.bytes.subarray(from, to).some(byte => byte !== 0)).toBe(true)
      expect(out.subarray(from, to).every(byte => byte === 0)).toBe(true)
    }
  })

  it('leaves only boxes a player needs: the rest is free space holding nothing', () => {
    const out = cleaned(made.bytes).bytes
    const KEPT = new Set(['ftyp', 'mdat', 'moov', 'mvhd', 'trak', 'tkhd', 'edts', 'mdia', 'mdhd', 'hdlr', 'minf', 'vmhd', 'smhd', 'dinf', 'stbl', 'stsd', 'stts', 'stsc', 'stsz', 'stco', 'free', 'elst', 'dref'])
    const found = boxes(out)
    expect(found.filter(one => !KEPT.has(one.type)).map(one => one.type)).toEqual([])
    for (const free of found.filter(one => one.type === 'free')) expect(out.subarray(free.at + 8, free.end).every(byte => byte === 0)).toBe(true)
    // Two tracks are left, of the three.
    expect(named(out, 'trak')).toHaveLength(2)
    expect(named(out, 'hdlr').map(one => word(out, one.at + 16))).toEqual(['vide', 'soun'])
  })

  it('blanks who made the encoder and what it is called, and keeps what the decoder is set up from', () => {
    const out = cleaned(made.bytes).bytes
    const [picture, sound] = named(out, 'stsd')
    const entry = picture!.at + 16
    expect(word(out, entry + 4)).toBe('avc1')
    expect(out.subarray(entry + 20, entry + 24).every(byte => byte === 0)).toBe(true)
    expect(out.subarray(entry + 50, entry + 82).every(byte => byte === 0)).toBe(true)
    expect([u32(out, entry + 32) >>> 16, u32(out, entry + 32) & 0xffff]).toEqual([64, 48])
    expect(word(out, entry + 86 + 4)).toBe('avcC')
    expect(out.subarray(entry + 86, entry + 86 + 15)).toEqual(made.bytes.subarray(entry + 86, entry + 86 + 15))
    expect(word(out, sound!.at + 16 + 36 + 4)).toBe('esds')
  })

  it('reads the long forms as well: long dates, long places, sizes packed small, a long box, the description first', () => {
    const variants: MadeMovie[] = [{ long: true }, { longPlaces: true }, { packedSizes: true }, { movieFirst: true }, { long: true, longPlaces: true, packedSizes: true, movieFirst: true }]
    for (const variant of variants) {
      const one = movie(variant)
      const out = cleaned(one.bytes)
      expect(tells(out.bytes), JSON.stringify(variant)).toEqual([])
      expect(out.seconds).toBe(2)
      for (const index of [0, 1]) for (const [from, to] of one.spans[index]!) expect(out.bytes.subarray(from, to)).toEqual(one.bytes.subarray(from, to))
      for (const [from, to] of [...one.spans[2]!, one.stray]) expect(out.bytes.subarray(from, to).every(byte => byte === 0)).toBe(true)
      if (variant.long) {
        const header = named(out.bytes, 'mvhd')[0]!
        expect(out.bytes.subarray(header.at + 12, header.at + 28).every(byte => byte === 0)).toBe(true)
      }
    }
  })

  it('blanks what trails the last box', () => {
    const trailing = cat(made.bytes, `seen at ${TOLD.street}`)
    const out = cleaned(trailing)
    expect(holds(out.bytes, TOLD.street)).toBe(false)
    expect(out.bytes.length).toBe(trailing.length)
  })
})

describe('a MOV and an M4A', () => {
  it('a MOV is cleaned the same way, its handlers\' and its alias\'s names with it, and is said to be one', () => {
    for (const brand of ['qt  ', '']) {
      const tracks = phoneTracks()
      const made = movie({ brand, tracks: [tracks[0]!, { ...tracks[1]!, entry: soundEntry('sowt', 1, [box('wave', box('frma', 'sowt'), box('enda', [0, 1]), box('note', TOLD.device), [0, 0, 0, 8, 0, 0, 0, 0])]) }, tracks[2]!] })
      expect(tells(made.bytes)).toEqual([...TOLD_ALL])
      const out = cleaned(made.bytes)
      expect(tells(out.bytes), brand).toEqual([])
      expect([out.type, out.picture, out.seconds]).toEqual(['video/quicktime', true, 2])
      for (const index of [0, 1]) for (const [from, to] of made.spans[index]!) expect(out.bytes.subarray(from, to)).toEqual(made.bytes.subarray(from, to))
      // The sound's own description keeps how its samples are read, and its end mark.
      const wave = out.bytes.findIndex((_, at) => word(out.bytes, at) === 'wave')
      expect([word(out.bytes, wave + 8), word(out.bytes, wave + 20), word(out.bytes, wave + 30)]).toEqual(['frma', 'enda', 'free'])
      expect([u32(out.bytes, wave + 34 + TOLD.device.length), u32(out.bytes, wave + 38 + TOLD.device.length)]).toEqual([8, 0])
    }
  })

  it('an M4A is sound alone', () => {
    const made = movie({ brand: 'M4A ', tracks: [phoneTracks()[1]!] })
    expect(tells(made.bytes).length).toBeGreaterThan(5)
    const out = cleaned(made.bytes)
    expect(tells(out.bytes)).toEqual([])
    expect([out.type, out.picture, out.seconds]).toEqual(['audio/mp4', false, 2])
    for (const [from, to] of made.spans[0]!) expect(out.bytes.subarray(from, to)).toEqual(made.bytes.subarray(from, to))
  })
})

describe('an MP3', () => {
  const made = mp3(100)

  it('the fixture hangs every kind of tag on it', () => {
    expect(tells(made.bytes)).toEqual(TOLD_ALL.filter(one => one !== TOLD.maker && one !== 'Apple'))
    for (const mark of ['ID3', 'APETAGEX', 'LYRICSBEGIN', 'LYRICS200', 'TAG']) expect(holds(made.bytes, mark), mark).toBe(true)
  })

  it('is its frames of sound and nothing else', () => {
    const out = cleaned(made.bytes)
    expect(out.bytes).toEqual(made.sound)
    expect(out.bytes.length).toBe(100 * MP3_FRAME_BYTES)
    expect(tells(out.bytes)).toEqual([])
    expect([out.type, out.picture, out.seconds]).toEqual(['audio/mpeg', false, 3])
  })

  it('with no tag at all it is kept as it is', () => {
    expect(cleaned(made.sound).bytes).toEqual(made.sound)
  })

  it('tags alone, with no sound in them, are refused', () => {
    const tags = made.bytes.subarray(0, made.bytes.indexOf(0xff))
    expect(cleanClip(tags, ROOM)).toEqual({ ok: false, refusal: 'unreadable' })
  })
})

describe('a WAV', () => {
  const made = wav(2)

  it('the fixture carries a recorder\'s notes before and after the sound', () => {
    expect(tells(made.bytes)).toEqual(TOLD_ALL.filter(one => one !== TOLD.maker && one !== 'Apple'))
  })

  it('is written again with its format and its sound, and nothing else', () => {
    const out = cleaned(made.bytes)
    expect(out.bytes).toEqual(cat('RIFF', [36 + made.sound.length & 255, (36 + made.sound.length) >> 8 & 255, (36 + made.sound.length) >> 16 & 255, 0], 'WAVE',
      'fmt ', [16, 0, 0, 0], made.format, 'data', [made.sound.length & 255, made.sound.length >> 8 & 255, made.sound.length >> 16 & 255, 0], made.sound))
    expect(tells(out.bytes)).toEqual([])
    expect([out.type, out.picture, out.seconds]).toEqual(['audio/wav', false, 2])
  })

  it('without a format or without a sound it is refused', () => {
    const parts = made.bytes.subarray(0, made.bytes.findIndex((_, at) => word(made.bytes, at) === 'fmt '))
    expect(cleanClip(cat(parts), ROOM)).toEqual({ ok: false, refusal: 'unreadable' })
  })
})

describe('what cannot be cleaned is refused, never kept as it came', () => {
  const refusal = (bytes: Bytes, room = ROOM): string => {
    const out = cleanClip(bytes, room)
    return out.ok ? 'kept' : out.refusal
  }

  it('a chosen WebM and a chosen MP4 in pieces: that kind is not kept here', () => {
    expect(refusal(recordedWebm().bytes)).toBe('kind')
    expect(refusal(recordedPieces().bytes)).toBe('kind')
    // In pieces by what follows the description, even where the description does not say so.
    expect(refusal(cat(movie().bytes, box('moof', box('mfhd', be32(0), be32(1)))))).toBe('kind')
  })

  it('anything that is not one of the five', () => {
    expect(refusal(cat('%PDF-1.7 not a clip at all, however it is named'))).toBe('kind')
    expect(refusal(cat('OggS', new Uint8Array(64)))).toBe('kind')
    // A picture in the same kind of boxes: it has no movie in it.
    expect(refusal(cat(box('ftyp', 'heic', be32(0), 'mif1'), box('meta', be32(0), box('hdlr', be32(0), be32(0), 'pict')), box('mdat', new Uint8Array(32))))).toBe('kind')
    // A movie whose only track is neither picture nor sound.
    expect(refusal(movie({ tracks: [phoneTracks()[2]!] }).bytes)).toBe('kind')
    expect(refusal(new Uint8Array(0))).toBe('unreadable')
  })

  it('over the limit, before and after: nothing is made smaller', () => {
    const made = movie()
    expect(refusal(made.bytes, { maxBytes: made.bytes.length - 1 })).toBe('large')
    expect(refusal(made.bytes, { maxBytes: made.bytes.length })).toBe('kept')
    // Longer than a clip's record can say.
    const tracks = phoneTracks()
    expect(refusal(movie({ tracks: [{ ...tracks[0]!, delta: 600 * 200 }] }).bytes)).toBe('large')
  })

  it('a movie whose description is packed, or holds a box that runs past its holder: the place could not be taken out', () => {
    expect(refusal(movie({ more: [box('cmov', new Uint8Array(12))] }).bytes)).toBe('private')
    const made = movie()
    const broken = made.bytes.slice()
    const inside = named(broken, 'stbl')[0]!.at + 8
    broken.set(be32(0x00ffffff), inside)
    expect(refusal(broken)).toBe('private')
    // The same in a sample's own description.
    const entryBroken = movie({ tracks: [{ ...phoneTracks()[0]!, entry: pictureEntry('avc1', [cat(be32(4000), 'avcC', [1, 2, 3, 4])]) }] }).bytes
    expect(refusal(entryBroken)).toBe('private')
  })

  it('a movie whose samples are in another file, outside its data, or not found at all', () => {
    expect(refusal(movie({ elsewhere: true }).bytes)).toBe('unreadable')
    const made = movie()
    const moved = made.bytes.slice()
    // The first place of the picture now points into the description of the movie.
    moved.set(be32(named(moved, 'moov')[0]!.at + 40), named(moved, 'stco')[0]!.at + 16)
    expect(refusal(moved)).toBe('unreadable')
    const tableless = made.bytes.slice()
    tableless.set([0x78, 0x78, 0x78, 0x78], named(tableless, 'stsz')[0]!.at + 4)
    expect(refusal(tableless)).toBe('unreadable')
    // A description cut off in the middle.
    expect(refusal(made.bytes.subarray(0, named(made.bytes, 'moov')[0]!.at + 300))).toBe('kind')
  })
})

describe('a file somebody chose', () => {
  class Named extends File {
    read = 0
    override get name(): string { this.read++; return super.name }
  }

  it('is kept as a new blob with no name, and its name is never read', async () => {
    const file = new Named([movie().bytes as BlobPart], TOLD.name, { type: 'application/x-ignored' })
    const out = await cleanChosen(file, { ...ROOM, kind: 'video' })
    if (!out.ok) throw new Error(out.refusal)
    expect(file.read).toBe(0)
    expect(out.media).not.toBeInstanceOf(File)
    expect('name' in out.media).toBe(false)
    expect([out.media.type, out.type, out.seconds]).toEqual(['video/mp4', 'video/mp4', 2])
    const bytes = await clipBytes(out.media)
    expect(holds(bytes, 'Rivoli')).toBe(false)
    expect(tells(bytes)).toEqual([])
  })

  it('is what its bytes are, whatever it calls itself', async () => {
    const lying = new File([wav().bytes as BlobPart], 'holiday.mp4', { type: 'video/mp4' })
    expect(await cleanChosen(lying, { ...ROOM, kind: 'video' })).toEqual({ ok: false, refusal: 'kind' })
    const out = await cleanChosen(lying, { ...ROOM, kind: 'voice' })
    expect(out.ok && out.type).toBe('audio/wav')
  })

  it('a voice note is never a video, nor a video sound alone', async () => {
    expect(await cleanChosen(new Blob([movie().bytes as BlobPart]), { ...ROOM, kind: 'voice' })).toEqual({ ok: false, refusal: 'kind' })
    expect(await cleanChosen(new Blob([mp3().bytes as BlobPart]), { ...ROOM, kind: 'video' })).toEqual({ ok: false, refusal: 'kind' })
    expect((await cleanChosen(new Blob([mp3().bytes as BlobPart]), { ...ROOM, kind: 'voice' })).ok).toBe(true)
  })

  it('too large is refused before a byte of it is read', async () => {
    const bytes = movie().bytes
    const file = new Blob([bytes as BlobPart])
    let read = 0
    file.arrayBuffer = () => { read++; return Promise.resolve(bytes.buffer as ArrayBuffer) }
    expect(await cleanChosen(file, { maxBytes: bytes.length - 1, kind: 'video' })).toEqual({ ok: false, refusal: 'large' })
    expect(read).toBe(0)
    expect(await cleanChosen(new Blob([]), { ...ROOM, kind: 'video' })).toEqual({ ok: false, refusal: 'unreadable' })
  })
})

describe('a recording this browser made', () => {
  it('in pieces: its dates go, its pieces stay as they were written', () => {
    const made = recordedPieces()
    expect(u32(made.bytes, named(made.bytes, 'mvhd')[0]!.at + 12)).toBe(TOLD_DATE)
    const out = cleaned(made.bytes, true)
    expect(out.bytes.length).toBe(made.bytes.length)
    for (const type of ['mvhd', 'tkhd', 'mdhd']) {
      for (const one of named(out.bytes, type)) expect([u32(out.bytes, one.at + 12), u32(out.bytes, one.at + 16)], type).toEqual([0, 0])
    }
    expect(out.bytes.subarray(out.bytes.length - made.pieces.length)).toEqual(made.pieces)
    expect(named(out.bytes, 'trak')).toHaveLength(2)
  })

  it('a WebM: the day and the names in its own description go, its sound and picture stay', () => {
    const made = recordedWebm()
    expect(holds(made.bytes, TOLD.device) && holds(made.bytes, TOLD.street)).toBe(true)
    const out = cleaned(made.bytes, true)
    expect(out.bytes.length).toBe(made.bytes.length)
    expect([holds(out.bytes, TOLD.device), holds(out.bytes, TOLD.street)]).toEqual([false, false])
    const date = made.bytes.findIndex((byte, at) => byte === 0x44 && made.bytes[at + 1] === 0x61)
    expect(made.bytes.subarray(date + 4, date + 12).some(byte => byte !== 0)).toBe(true)
    expect(out.bytes.subarray(date + 4, date + 12).every(byte => byte === 0)).toBe(true)
    expect(out.bytes.subarray(out.bytes.length - made.cluster.length)).toEqual(made.cluster)
  })

  it('what cannot be read of it is left exactly as the browser wrote it, and too much is still refused', () => {
    const odd = cat(box('ftyp', 'iso5', be32(1)), box('moov', be32(0x00ffffff), 'trak'), new Uint8Array(40).fill(9))
    expect(cleaned(odd, true).bytes).toEqual(odd)
    expect(cleanClip(odd, { maxBytes: 10, recorded: true })).toEqual({ ok: false, refusal: 'large' })
  })
})

// WHAT A FILE CAN HIDE BESIDE WHAT A PHONE WRITES. Each file below is built
// to carry a place, a day and a device where a cleaner that only knows the
// usual corners would not look: in a second copy of a box, after the last
// field of a box that is kept, in a box that is kept without being read.
describe('only what is read field by field stays', () => {
  const HID = { place: '+40.7128-074.0060/', day: '2025-07-04T21:15:00', device: 'Pixel 9 Pro XL' }
  const hidden = `HIDDEN ${HID.place} ${HID.day} ${HID.device}`
  const found = (bytes: Bytes): string[] => Object.values(HID).filter(one => holds(bytes, one))
  const full = (type: string, version: number, flags: number, ...parts: (Bytes | readonly number[] | string)[]): Bytes =>
    box(type, [version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...parts)
  const zeros = (count: number): number[] => new Array<number>(count).fill(0)
  /** It went in with all three, and comes out kept with none of them. */
  const gone = (name: string, source: Bytes): CleanedClip => {
    expect(found(source), `${name}: went in`).toEqual(Object.values(HID))
    const out = cleanClip(source, ROOM)
    if (!out.ok) throw new Error(`${name}: refused (${out.refusal})`)
    expect(found(out.bytes), name).toEqual([])
    expect(out.bytes.length, name).toBe(source.length)
    return out
  }
  const refused = (source: Bytes): string => {
    const out = cleanClip(source, ROOM)
    return out.ok ? `kept, holding ${found(out.bytes).length}` : out.refusal
  }

  const kids = (bytes: Bytes, from: number, to: number): { type: string; at: number; end: number }[] => {
    const list: { type: string; at: number; end: number }[] = []
    for (let at = from; at + 8 <= to;) {
      const size = u32(bytes, at)
      if (size < 8 || at + size > to) break
      list.push({ type: word(bytes, at + 4), at, end: at + size })
      at += size
    }
    return list
  }
  /**
   * `extra` set at the end of the box `path` leads to (or at its head), every
   * holder on the way grown by as much. The movie's description lies after
   * its data here, so no sample moves.
   */
  const insertInto = (bytes: Bytes, path: readonly string[], extra: Bytes, head = false): Bytes => {
    const holders: { at: number; end: number }[] = []
    let to = bytes.length
    for (const type of path) {
      const last = holders.at(-1)
      // A list of descriptions holds a count before its boxes.
      const skip = last && ['stsd', 'dref'].includes(word(bytes, last.at + 4)) ? 8 : 0
      const one = kids(bytes, (last ? last.at + 8 : 0) + skip, to).find(kid => kid.type === type)
      if (!one) throw new Error(`no ${type} in ${path.join('/')}`)
      holders.push(one)
      to = one.end
    }
    const last = holders.at(-1)!
    const at = head ? last.at + 8 : last.end
    const grown = cat(bytes.subarray(0, at), extra, bytes.subarray(at))
    for (const holder of holders) grown.set(be32(holder.end - holder.at + extra.length), holder.at)
    return grown
  }
  const base = movie()
  const told = (...types: string[]): Bytes[] => [
    box(types[0]!, be16(HID.place.length), be16(0x15c7), HID.place), box(types[1]!, be16(HID.day.length), be16(0x15c7), HID.day), box(types[2]!, be16(HID.device.length), be16(0x15c7), HID.device)]

  it('a second description of the movie, and a second saying of what kind of file it is', () => {
    const second = box('moov', full('mvhd', 0, 0, be32(0xdead0001), be32(0xdead0002), be32(1000), be32(2000), zeros(80)), box('udta', ...told('\u00a9xyz', '\u00a9day', '\u00a9mod')))
    const out = gone('a second moov', movie({ after: [second] }).bytes)
    expect(named(out.bytes, 'moov')).toHaveLength(1)
    const twice = gone('a second ftyp', movie({ after: [box('ftyp', 'isom', be32(0), hidden)] }).bytes)
    expect(kids(twice.bytes, 0, twice.bytes.length).filter(one => one.type === 'ftyp')).toHaveLength(1)
  })

  it('the kinds a file says it is: a maker\'s four letters become the plain kind, the kinds that are one stay', () => {
    const made = movie({ movieFirst: true })
    const first = kids(made.bytes, 0, made.bytes.length)[0]!
    // The same length as the fixture's own, so no sample moves: a camera's name first, then words where kinds go.
    const maker = cat(be32(first.end - first.at), 'ftyp', 'CAEP', be32(0x20250704), 'mp42', 'PIXL')
    const source = cat(maker, made.bytes.subarray(first.end))
    const out = cleaned(source)
    expect([word(out.bytes, 8), u32(out.bytes, 12), word(out.bytes, 16), word(out.bytes, 20)]).toEqual(['isom', 0, 'mp42', 'isom'])
    for (const index of [0, 1]) for (const [from, to] of made.spans[index]!) expect(out.bytes.subarray(from, to)).toEqual(made.bytes.subarray(from, to))
    // A MOV stays one.
    expect(word(cleaned(movie({ brand: 'qt  ' }).bytes).bytes, 8)).toBe('qt  ')
  })

  it('a box set inside one that is kept: in the edits, beside where the samples are said to be, in how much of the picture is shown', () => {
    gone('in edts', insertInto(base.bytes, ['moov', 'trak', 'edts'], box('udta', hidden)))
    gone('in dinf', insertInto(base.bytes, ['moov', 'trak', 'mdia', 'minf', 'dinf'], box('udta', hidden)))
    gone('in tapt', insertInto(base.bytes, ['moov', 'trak'], box('tapt', box('clef', hidden))))
    // What a camera really writes there stays: a width and a height.
    const aperture = box('tapt', full('clef', 0, 0, be32(64 << 16), be32(48 << 16)), full('prof', 0, 0, be32(64 << 16), be32(48 << 16)))
    const out = cleaned(insertInto(base.bytes, ['moov', 'trak'], aperture)).bytes
    const kept = out.findIndex((_, at) => word(out, at) === 'tapt')
    expect(out.subarray(kept - 4, kept - 4 + aperture.length)).toEqual(aperture)
  })

  it('a second one of a box a track has one of: its media, what its media is, its samples\' description', () => {
    gone('a second mdia', insertInto(base.bytes, ['moov', 'trak'],
      box('mdia', full('mdhd', 0, 0, be32(0xdead0001), be32(0xdead0002), be32(600), be32(1200), be16(0x55c4), be16(0)), full('hdlr', 0, 0, be32(0), 'vide', zeros(12), hidden, [0]))))
    gone('a second minf', insertInto(base.bytes, ['moov', 'trak', 'mdia'], box('minf', box('udta', hidden))))
    gone('a second stsd', insertInto(base.bytes, ['moov', 'trak', 'mdia', 'minf', 'stbl'],
      full('stsd', 0, 0, be32(1), pictureEntry('avc1', [box('avcC', [1, 0x42, 0xe0, 0x1e, 0xff, 0xe0, 0]), box('note', hidden)]))))
    gone('a second stbl', insertInto(base.bytes, ['moov', 'trak', 'mdia', 'minf'], box('stbl', box('udta', hidden))))
  })

  it('what lies after the last field of a box that is kept: the three headers, the picture\'s own, a table', () => {
    for (const path of [['moov', 'mvhd'], ['moov', 'trak', 'tkhd'], ['moov', 'trak', 'mdia', 'mdhd'], ['moov', 'trak', 'mdia', 'minf', 'vmhd'], ['moov', 'trak', 'edts', 'elst']]) {
      const out = gone(path.join('/'), insertInto(base.bytes, path, cat(hidden))).bytes
      // What was there before the words is what the fixture wrote, but for its dates.
      expect(out.length).toBe(base.bytes.length + hidden.length)
    }
    for (const type of ['stts', 'stsc', 'stsz', 'stco']) {
      const out = gone(type, insertInto(base.bytes, ['moov', 'trak', 'mdia', 'minf', 'stbl', type], cat(hidden)))
      expect(out.seconds, type).toBe(2)
    }
    gone('stss', insertInto(base.bytes, ['moov', 'trak', 'mdia', 'minf', 'stbl'], full('stss', 0, 0, be32(1), be32(1), hidden)))
    // The long forms end where they say as well.
    const long = movie({ long: true, longPlaces: true, packedSizes: true })
    for (const path of [['moov', 'mvhd'], ['moov', 'trak', 'tkhd'], ['moov', 'trak', 'mdia', 'mdhd'], ['moov', 'trak', 'mdia', 'minf', 'stbl', 'co64'], ['moov', 'trak', 'mdia', 'minf', 'stbl', 'stz2']]) {
      gone(`long ${path.join('/')}`, insertInto(long.bytes, path, cat(hidden)))
    }
  })

  it('the movie\'s header forgets what a player last looked at in it', () => {
    const source = base.bytes.slice()
    const header = named(source, 'mvhd')[0]!
    // Where a MOV keeps its preview, its poster and its selection: 24 bytes before the last number.
    source.set(cat('seen 2025-07-04 on Pixel'), header.at + 8 + 72)
    expect(holds(source, 'on Pixel')).toBe(true)
    const out = cleaned(source).bytes
    expect(out.subarray(header.at + 8 + 72, header.at + 8 + 96).every(byte => byte === 0)).toBe(true)
    expect(u32(out, header.at + 8 + 96)).toBe(4)
  })

  it('the groups a table sorts its samples into are taken out, with what they say of them', () => {
    const groups = cat(full('sgpd', 1, 0, 'roll', be32(hidden.length), be32(1), hidden), full('sbgp', 0, 0, 'roll', be32(1), be32(6), be32(1)))
    const out = gone('sgpd', insertInto(base.bytes, ['moov', 'trak', 'mdia', 'minf', 'stbl'], groups))
    expect([named(out.bytes, 'sgpd'), named(out.bytes, 'sbgp')]).toEqual([[], []])
  })

  it('a colour profile is taken out; how colours are meant in three numbers stays, and no longer than they are', () => {
    const tracks = phoneTracks()
    const setup = box('avcC', [1, 0x42, 0xe0, 0x1e, 0xff, 0xe0, 0])
    const pictured = (colour: Bytes): Bytes => movie({ tracks: [{ ...tracks[0]!, entry: pictureEntry('avc1', [setup, colour]) }, tracks[1]!, tracks[2]!] }).bytes
    const profile = gone('a profile', pictured(box('colr', 'prof', hidden)))
    expect(profile.bytes.findIndex((_, at) => word(profile.bytes, at) === 'colr')).toBe(-1)
    const numbers = gone('three numbers', pictured(box('colr', 'nclx', be16(1), be16(1), be16(1), [0x80], hidden)))
    const at = numbers.bytes.findIndex((_, i) => word(numbers.bytes, i) === 'colr')
    expect([word(numbers.bytes, at + 4), u32(numbers.bytes, at + 8), numbers.bytes[at + 14]]).toEqual(['nclx', 0x00010001, 0x80])
  })

  it('how a sound\'s stream is described ends where it says: what follows it, and what is no part of it, is blanked', () => {
    const tracks = phoneTracks()
    const sounding = (stream: Bytes): Bytes => movie({ tracks: [tracks[0]!, { ...tracks[1]!, entry: soundEntry('mp4a', 0, [stream]) }, tracks[2]!] }).bytes
    gone('after it', sounding(box('esds', be32(0), [3, 2, 0, 0], hidden)))
    // A whole one, as a phone writes it, with a note set in as a part nobody knows and another beside the decoder's setup.
    const long = (length: number): number[] => length < 128 ? [length] : [0x80 | (length >> 7), length & 0x7f]
    const note = cat([0x7f, hidden.length], hidden)
    const decoder = cat([0x40, 0x15, 0, 0, 0], be32(128000), be32(96000), [5, 2, 0x12, 0x10], note)
    const stream = cat(be16(1), [0], [4, ...long(decoder.length)], decoder, [6, 1, 2], note)
    const whole = cat([3, ...long(stream.length)], stream)
    const out = gone('inside it', sounding(box('esds', be32(0), whole))).bytes
    const at = out.findIndex((_, i) => word(out, i) === 'esds') + 8
    // The stream, its decoder, what the decoder is set up from and how it is kept in step are as they were; the notes are nothing.
    const kept = whole.slice()
    for (let from = 0; from + hidden.length <= kept.length; from++) {
      if (kept.subarray(from, from + hidden.length).every((byte, i) => byte === hidden.charCodeAt(i))) kept.fill(0, from, from + hidden.length)
    }
    expect(out.subarray(at, at + whole.length)).toEqual(kept)
    expect(kept.filter(byte => byte !== 0).length).toBeGreaterThan(20)
    // One that names an address its stream is at, or is not a description at all, is not kept.
    expect(refused(sounding(box('esds', be32(0), [3, 4, 0, 1, 0x40, 0], hidden)))).toBe('private')
    expect(refused(sounding(box('esds', be32(0), hidden)))).toBe('private')
  })

  it('a clip is one picture and one sound: a second of either is taken out with its samples', () => {
    const tracks = phoneTracks()
    const words: MadeTrack = { handler: 'vide', entry: pictureEntry(), samples: [cat(hidden)], scale: 600, delta: 600, width: 2, height: 2 }
    const made = movie({ tracks: [tracks[0]!, tracks[1]!, words, { ...tracks[1]!, samples: [cat(hidden)] }] })
    const out = gone('a second picture and a second sound', made.bytes)
    expect(named(out.bytes, 'trak')).toHaveLength(2)
    for (const index of [2, 3]) for (const [from, to] of made.spans[index]!) expect(out.bytes.subarray(from, to).every(byte => byte === 0)).toBe(true)
    for (const index of [0, 1]) for (const [from, to] of made.spans[index]!) expect(out.bytes.subarray(from, to)).toEqual(made.bytes.subarray(from, to))
  })

  it('a picture must be what it says it is: words laid where its samples should be are refused', () => {
    const tracks = phoneTracks()
    const words = (entry: Bytes): Bytes => movie({ tracks: [{ ...tracks[0]!, entry, samples: [cat(hidden), ...pictureSamples(5, 40, 0xa0)] }, tracks[1]!] }).bytes
    expect(refused(words(pictureEntry()))).toBe('private')
    expect(refused(words(pictureEntry('hvc1', [box('hvcC', zeros(21), [0xff, 0])])))).toBe('private')
    // A sample cut short, or with bytes left over after its last unit.
    const short = (sample: Bytes): string => refused(movie({ tracks: [{ ...tracks[0]!, samples: [sample] }, tracks[1]!] }).bytes)
    expect(short(cat(be32(36), new Uint8Array(30).fill(7)))).toBe('private')
    expect(short(cat(be32(8), new Uint8Array(8).fill(7), [1, 2]))).toBe('private')
    // Two units, and a length said in two bytes: both are a picture's.
    expect(short(cat(be32(8), new Uint8Array(8).fill(7), be32(2), [9, 9]))).toMatch(/^kept/)
    const narrow = pictureEntry('avc1', [box('avcC', [1, 0x42, 0xe0, 0x1e, 0xfd, 0xe0, 0])])
    expect(refused(movie({ tracks: [{ ...tracks[0]!, entry: narrow, samples: [cat(be16(6), new Uint8Array(6).fill(7))] }, tracks[1]!] }).bytes)).toMatch(/^kept/)
    // H.264 that does not say how its units are laid cannot be looked into: it is not kept.
    expect(refused(movie({ tracks: [{ ...tracks[0]!, entry: pictureEntry('avc1', [box('pasp', be32(1), be32(1))]) }, tracks[1]!] }).bytes)).toBe('unreadable')
  })
})

describe('an MP3 an encoder wrote about itself in', () => {
  const HID = 'LAME3.100 +40.7128-074.0060/ 2025-07-04 Pixel 9 Pro XL'
  const sound = cat(...Array.from({ length: 30 }, (_, at) => mp3Frame(at + 1)))
  const about = (mark: string, at: number): Bytes => {
    const frame = new Uint8Array(MP3_FRAME_BYTES)
    frame.set([0xff, 0xfb, 0x90, 0x00])
    frame.set(cat(mark, be32(0), HID), at)
    return frame
  }

  it('the frame that names the encoder and its settings is no sound: it is dropped, wherever it stands', () => {
    for (const [mark, at] of [['Xing', 36], ['Info', 36], ['Info', 21], ['Xing', 13], ['VBRI', 36]] as const) {
      for (const source of [cat(about(mark, at), sound), cat(sound.subarray(0, 10 * MP3_FRAME_BYTES), about(mark, at), sound.subarray(10 * MP3_FRAME_BYTES))]) {
        expect(holds(source, 'Pixel 9 Pro XL')).toBe(true)
        const out = cleaned(source)
        expect(out.bytes, `${mark} at ${at}`).toEqual(sound)
        expect(out.seconds).toBe(1)
      }
    }
  })
})

describe('a WAV that says more than its sound', () => {
  const HID = '+40.7128-074.0060/ 2025-07-04 Pixel 9 Pro XL'
  const made = wav(1)
  const chunk = (id: string, ...parts: (Bytes | readonly number[] | string)[]): Bytes => { const inside = cat(...parts); return cat(id, le32(inside.length), inside, inside.length & 1 ? [0] : []) }
  const riff = (...parts: Bytes[]): Bytes => { const all = cat('WAVE', ...parts); return cat('RIFF', le32(all.length), all) }
  const notes = chunk('LIST', 'INFO', chunk('ICMT', HID))
  const plain = riff(chunk('fmt ', made.format), chunk('data', made.sound))
  const refusal = (bytes: Bytes): string => { const out = cleanClip(bytes, ROOM); return out.ok ? `kept${holds(out.bytes, 'Pixel') ? ', holding it' : ''}` : out.refusal }

  it('a sound whose length was never written, or says more than the file holds, is refused: what follows could not be told from it', () => {
    expect(refusal(riff(chunk('fmt ', made.format), cat('data', le32(0), made.sound), notes))).toBe('private')
    expect(refusal(riff(chunk('fmt ', made.format), cat('data', le32(0xffffffff), made.sound), notes))).toBe('private')
    expect(refusal(riff(chunk('fmt ', made.format), cat('data', le32(made.sound.length + notes.length + 1), made.sound), notes))).toBe('private')
    // The same sound with its length written is kept, the notes after it dropped.
    expect(cleaned(riff(chunk('fmt ', made.format), chunk('data', made.sound), notes)).bytes).toEqual(plain)
    // No sound at all is a file that cannot be read.
    expect(refusal(riff(chunk('fmt ', made.format), cat('data', le32(0))))).toBe('unreadable')
  })

  it('a sound in more than one piece is refused, whichever piece the words are in', () => {
    expect(refusal(riff(chunk('fmt ', made.format), chunk('data', HID), chunk('data', made.sound)))).toBe('private')
    expect(refusal(riff(chunk('fmt ', made.format), chunk('data', made.sound), chunk('data', HID)))).toBe('private')
  })

  it('of its format only the fields a player reads are written again', () => {
    const longer = riff(chunk('fmt ', made.format, le16(44), HID), chunk('data', made.sound))
    expect(holds(longer, 'Pixel')).toBe(true)
    expect(cleaned(longer).bytes).toEqual(plain)
  })

  it('the wider format is kept as long as it is and no longer; a sound that is not plain is not kept here', () => {
    const rest = [0x00, 0x00, 0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71]
    const wider = (kind: number, tail: readonly number[] = rest): Bytes => cat(le16(0xfffe), made.format.subarray(2), le16(22), le16(16), le32(4), le16(kind), tail)
    const out = cleaned(riff(chunk('fmt ', wider(1), HID), chunk('data', made.sound), notes)).bytes
    expect(out).toEqual(riff(chunk('fmt ', wider(1)), chunk('data', made.sound)))
    // What names the kind of sound is the kind's number and always the same bytes: words set there are not a kind.
    expect(refusal(riff(chunk('fmt ', wider(1, [...'Pixel 9 Pro XL'].map(letter => letter.charCodeAt(0)))), chunk('data', made.sound)))).toBe('kind')
    expect(refusal(riff(chunk('fmt ', wider(2)), chunk('data', made.sound)))).toBe('kind')
    // A sound packed by a recorder's own method: nothing here plays it.
    expect(refusal(riff(chunk('fmt ', le16(2), made.format.subarray(2), le16(32), HID.slice(0, 32)), chunk('data', made.sound)))).toBe('kind')
    for (const kind of [3, 6, 7]) expect(refusal(riff(chunk('fmt ', le16(kind), made.format.subarray(2)), chunk('data', made.sound)))).toBe('kept')
  })
})
