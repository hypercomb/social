// revolucionstyle.com/decor/scene/pages/clips/clips-media.selftest.ts
//
// MEDIA MADE IN CODE, for the specs and the harness of this directory: the
// smallest MP4, MOV, M4A, MP3 and WAV that are shaped as a phone writes
// them, each carrying a known place, a known day and a known device in every
// corner such a file has, so a spec can prove they are gone. Nothing here is
// downloaded and nothing here ships (the build and the barrels leave a
// `selftest.ts` out, and no module imports this file).

export type Bytes = Uint8Array
type Part = Bytes | readonly number[] | string

/** What a phone writes into a file beside the sound and the picture. */
export const TOLD = Object.freeze({
  place: '+48.8566+002.3522+035.000/',
  day: '2026-12-19T18:22:11+0100',
  device: 'iPhone 15 Pro',
  maker: 'GoPro AVC encoder',
  person: 'Jules Verne',
  street: 'Rue de Rivoli',
  /** A file's own name, which is never read. */
  name: 'Rue-de-Rivoli-with-Jules.mp4',
})
/** Every one of them, as a spec looks for them. */
export const TOLD_ALL: readonly string[] = Object.freeze([TOLD.place, TOLD.day, TOLD.device, TOLD.maker, TOLD.person, TOLD.street, '2026-12-19', 'Apple'])

/** The day above as an MP4 writes it: seconds since 1904. */
export const TOLD_DATE = Math.floor(Date.UTC(2026, 11, 19, 17, 22, 11) / 1000) + 2082844800

export const ascii = (word: string): number[] => [...word].map(letter => letter.charCodeAt(0) & 0xff)
export const be16 = (n: number): number[] => [(n >>> 8) & 255, n & 255]
export const be32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
export const be64 = (n: number): number[] => [...be32(Math.floor(n / 2 ** 32)), ...be32(n >>> 0)]
export const le16 = (n: number): number[] => [n & 255, (n >>> 8) & 255]
export const le32 = (n: number): number[] => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]
const zeros = (count: number): number[] => new Array<number>(count).fill(0)

export function cat(...parts: Part[]): Bytes {
  const all = parts.map(part => typeof part === 'string' ? Uint8Array.from(ascii(part)) : part instanceof Uint8Array ? part : Uint8Array.from(part))
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of all) { out.set(part, at); at += part.length }
  return out
}

/** Whether these bytes hold a word anywhere, as plain letters or two bytes a letter. */
export function holds(bytes: Bytes, word: string): boolean {
  const plain = ascii(word), wide = plain.flatMap(code => [0, code])
  const within = (needle: number[]): boolean => {
    outer: for (let at = 0; at + needle.length <= bytes.length; at++) {
      for (let i = 0; i < needle.length; i++) if (bytes[at + i] !== needle[i]) continue outer
      return true
    }
    return false
  }
  return within(plain) || within(wide)
}

// ── MP4, MOV, M4A ─────────────────────────────────────────────────────

export const box = (type: string, ...parts: Part[]): Bytes => {
  const inside = cat(...parts)
  return cat(be32(8 + inside.length), type, inside)
}
/** A box with the long size a large file writes. */
export const wideBox = (type: string, ...parts: Part[]): Bytes => {
  const inside = cat(...parts)
  return cat(be32(1), type, be64(16 + inside.length), inside)
}
const full = (type: string, version: number, flags: number, ...parts: Part[]): Bytes =>
  box(type, [version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...parts)

const MATRIX = [...be32(0x10000), ...zeros(12), ...be32(0x10000), ...zeros(12), ...be32(0x40000000)]
/** The two dates at a header's head, short or long. */
const dates = (long: boolean): number[] => long ? [...be64(TOLD_DATE), ...be64(TOLD_DATE + 60)] : [...be32(TOLD_DATE), ...be32(TOLD_DATE + 60)]
const span = (long: boolean, scale: number, length: number): number[] => [...be32(scale), ...(long ? be64(length) : be32(length))]

export interface MadeTrack {
  /** `vide`, `soun`, or anything else a camera adds (`meta`: where it was, moment by moment). */
  readonly handler: string
  /** Its samples' description, whole. */
  readonly entry: Bytes
  readonly samples: readonly Bytes[]
  readonly scale: number
  /** How long one sample lasts, in the track's own time. */
  readonly delta: number
  /** How many samples lie together in a chunk. */
  readonly together?: number
  readonly width?: number
  readonly height?: number
}

export interface MadeMovie {
  /** `isom`, `qt  `, `M4A `; '' for the oldest kind of MOV, which has no such box. */
  readonly brand?: string
  readonly tracks?: readonly MadeTrack[]
  /** Dates and lengths in the long form. */
  readonly long?: boolean
  /** Chunk places in the long form. */
  readonly longPlaces?: boolean
  /** Sizes packed small (`stz2`), for a track whose samples all fit in a byte. */
  readonly packedSizes?: boolean
  /** The movie's description before its data, as a file made for the web has it. */
  readonly movieFirst?: boolean
  /** Its samples are in another file. */
  readonly elsewhere?: boolean
  /** Extra boxes inside the movie's description. */
  readonly more?: readonly Bytes[]
  /** Extra boxes after everything. */
  readonly after?: readonly Bytes[]
}

/** The description of a picture's samples as a phone writes it: who made the encoder and what it is called ride along. */
export const pictureEntry = (type = 'avc1', inside: Part[] = [box('avcC', [1, 0x42, 0xe0, 0x1e, 0xff, 0xe0, 0])], width = 64, height = 48): Bytes => {
  const name = ascii(TOLD.maker)
  return box(type, zeros(6), be16(1), be16(0), be16(0), 'appl', be32(0), be32(0), be16(width), be16(height), be32(0x480000), be32(0x480000), be32(0), be16(1),
    [name.length, ...name, ...zeros(31 - name.length)], be16(0x18), [0xff, 0xff], ...inside,
    box('uuid', zeros(16), `made at ${TOLD.street} on ${TOLD.device}`))
}
/** The description of a sound's samples, in any of the three forms a MOV writes. */
export const soundEntry = (type = 'mp4a', version = 0, inside: Part[] = [box('esds', be32(0), [3, 2, 0, 0])]): Bytes =>
  box(type, zeros(6), be16(1), be16(version), be16(0), 'appl', be16(1), be16(16), be16(0), be16(0), be32(44100 * 65536),
    version === 1 ? zeros(16) : version === 2 ? zeros(36) : [], ...inside)

const filled = (count: number, size: number, with_: number): Bytes[] =>
  Array.from({ length: count }, (_, at) => new Uint8Array(size).fill((with_ + at) & 255 || 1))
/** A picture's samples as H.264 lays them: each one unit, behind the four bytes that say how long it is. */
export const pictureSamples = (count: number, size: number, with_: number): Bytes[] =>
  filled(count, size - 4, with_).map(unit => cat(be32(unit.length), unit))

/** A picture track, a sound track and the track that says where the phone was. */
export const phoneTracks = (): MadeTrack[] => [
  { handler: 'vide', entry: pictureEntry(), samples: pictureSamples(6, 40, 0xa0), scale: 600, delta: 200, together: 2, width: 64, height: 48 },
  { handler: 'soun', entry: soundEntry(), samples: filled(8, 12, 0xb0), scale: 44100, delta: 11025, together: 4 },
  { handler: 'meta', entry: box('mebx', zeros(6), be16(1), box('keys', `com.apple.quicktime.location.ISO6709 ${TOLD.device}`)),
    samples: [cat(TOLD.place), cat(`${TOLD.place} ${TOLD.day}`)], scale: 600, delta: 600 },
]

export interface Made {
  readonly bytes: Bytes
  /** Where each track's samples lie, in the order the tracks were given. */
  readonly spans: readonly (readonly (readonly [number, number])[])[]
  /** Where the bytes no track names lie. */
  readonly stray: readonly [number, number]
}

/** A movie file, with everything a phone tells written into it. */
export function movie(made: MadeMovie = {}): Made {
  const brand = made.brand ?? 'isom'
  const long = !!made.long
  const tracks = made.tracks ?? phoneTracks()
  const old = brand === 'qt  ' || brand === ''
  const head = brand ? box('ftyp', brand, be32(0x200), brand, old ? '' : 'mp42') : cat(box('wide'))
  const stray = cat(`thumbnail of ${TOLD.person} at ${TOLD.street}`)

  const build = (dataAt: number): { movie: Bytes; data: Bytes; spans: [number, number][][]; stray: [number, number] } => {
    let at = dataAt + 8
    const spans: [number, number][][] = tracks.map(() => [])
    const order: Bytes[] = []
    // Chunks of the tracks follow one another, as a camera interleaves them.
    const left = tracks.map(track => [...track.samples])
    for (let more = true; more;) {
      more = false
      tracks.forEach((track, index) => {
        const chunk = left[index]!.splice(0, track.together ?? 1)
        for (const sample of chunk) { spans[index]!.push([at, at + sample.length]); order.push(sample); at += sample.length }
        if (left[index]!.length) more = true
      })
    }
    const strayAt: [number, number] = [at, at + stray.length]
    const data = box('mdat', ...order, stray)

    const boxes = tracks.map((track, index) => {
      const together = track.together ?? 1
      const length = track.samples.length * track.delta
      const starts = spans[index]!.filter((_, sample) => sample % together === 0).map(one => one[0])
      const places = made.longPlaces
        ? full('co64', 0, 0, be32(starts.length), ...starts.map(be64))
        : full('stco', 0, 0, be32(starts.length), ...starts.map(be32))
      const sizes = made.packedSizes && track.samples.every(sample => sample.length < 256)
        ? full('stz2', 0, 0, [0, 0, 0, 8], be32(track.samples.length), track.samples.map(sample => sample.length))
        : full('stsz', 0, 0, be32(0), be32(track.samples.length), ...track.samples.map(sample => be32(sample.length)))
      const picture = track.handler === 'vide', sound = track.handler === 'soun'
      const called = picture ? `Core Media Video ${TOLD.device}` : sound ? `Core Media Audio ${TOLD.device}` : `Core Media Metadata ${TOLD.place}`
      return box('trak',
        full('tkhd', long ? 1 : 0, 3, dates(long), be32(index + 1), be32(0), long ? be64(length) : be32(length), zeros(8), be16(0), be16(0), be16(sound ? 0x100 : 0), be16(0), MATRIX,
          be32((track.width ?? 0) << 16), be32((track.height ?? 0) << 16)),
        box('edts', full('elst', 0, 0, be32(1), be32(length), be32(0), be32(0x10000))),
        box('tref', box('cdsc', be32(1))),
        box('udta', box('name', `${TOLD.person}'s ${TOLD.device}`)),
        box('mdia',
          full('mdhd', long ? 1 : 0, 0, dates(long), span(long, track.scale, length), be16(0x55c4), be16(0)),
          full('hdlr', 0, 0, old ? 'mhlr' : be32(0), track.handler, 'appl', be32(0), be32(0), called, [0]),
          box('minf',
            picture ? full('vmhd', 0, 1, zeros(8)) : sound ? full('smhd', 0, 0, zeros(4)) : box('gmhd', box('gmin', zeros(16))),
            ...(old ? [full('hdlr', 0, 0, 'dhlr', 'alis', 'appl', be32(0), be32(0), `Apple Alias Data Handler ${TOLD.device}`, [0])] : []),
            box('dinf', full('dref', 0, 0, be32(1), made.elsewhere
              ? full('url ', 0, 0, `file:///Users/${TOLD.person}/Movies/clip.mov`, [0])
              : full(old ? 'alis' : 'url ', 0, 1, old ? `Macintosh HD:Users:${TOLD.person}` : []))),
            box('stbl',
              full('stsd', 0, 0, be32(1), track.entry),
              full('stts', 0, 0, be32(1), be32(track.samples.length), be32(track.delta)),
              full('stsc', 0, 0, be32(1), be32(1), be32(together), be32(1)),
              sizes, places,
              full('subs', 0, 0, be32(0), `sub-sample notes by ${TOLD.person}`)))))
    })
    const longest = Math.max(0, ...tracks.map(track => track.samples.length * track.delta / track.scale))
    const movie = box('moov',
      full('mvhd', long ? 1 : 0, 0, dates(long), span(long, 1000, Math.round(longest * 1000)), be32(0x10000), be16(0x100), zeros(10), MATRIX, zeros(24), be32(tracks.length + 1)),
      ...boxes,
      box('udta',
        box('\u00a9xyz', be16(TOLD.place.length), be16(0x15c7), TOLD.place),
        box('\u00a9day', be16(TOLD.day.length), be16(0x15c7), TOLD.day),
        box('\u00a9mak', be16(5), be16(0x15c7), 'Apple'),
        box('\u00a9mod', be16(TOLD.device.length), be16(0x15c7), TOLD.device),
        box('meta', be32(0), box('ilst', box('\u00a9too', box('data', be32(1), be32(0), `Voice Memos on ${TOLD.device}`)), box('\u00a9nam', box('data', be32(1), be32(0), `Evening at ${TOLD.street}`))))),
      box('meta', box('keys', be32(0), be32(2), 'com.apple.quicktime.location.ISO6709', 'com.apple.quicktime.creationdate'), box('ilst', TOLD.place, TOLD.day)),
      ...(made.more ?? []))
    return { movie, data, spans, stray: strayAt }
  }

  // With the description first, the data's place depends on the description's length: build it twice.
  let first = build(head.length)
  if (made.movieFirst) first = build(head.length + first.movie.length)
  const tail = cat(
    box('uuid', [0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac],
      `<x:xmpmeta><exif:GPSLatitude>48,51.396N</exif:GPSLatitude> ${TOLD.place} <xmp:CreateDate>${TOLD.day}</xmp:CreateDate> ${TOLD.device}</x:xmpmeta>`),
    box('free', `left behind by ${TOLD.device}`),
    ...(made.after ?? []))
  const bytes = made.movieFirst ? cat(head, first.movie, first.data, tail) : cat(head, first.data, first.movie, tail)
  return { bytes, spans: first.spans, stray: first.stray }
}

/** A recording as a browser writes it in pieces: the description, then a piece of sound and picture at a time. */
export function recordedPieces(): { readonly bytes: Bytes; readonly pieces: Bytes } {
  const track = (index: number, handler: string, entry: Bytes): Bytes => box('trak',
    full('tkhd', 0, 3, dates(false), be32(index), be32(0), be32(0), zeros(8), be16(0), be16(0), be16(0), be16(0), MATRIX, be32(0), be32(0)),
    box('mdia', full('mdhd', 0, 0, dates(false), span(false, 1000, 0), be16(0x55c4), be16(0)),
      full('hdlr', 0, 0, be32(0), handler, zeros(12), 'Handler', [0]),
      box('minf', handler === 'vide' ? full('vmhd', 0, 1, zeros(8)) : full('smhd', 0, 0, zeros(4)),
        box('dinf', full('dref', 0, 0, be32(1), full('url ', 0, 1))),
        box('stbl', full('stsd', 0, 0, be32(1), entry), full('stts', 0, 0, be32(0)), full('stsc', 0, 0, be32(0)), full('stsz', 0, 0, be32(0), be32(0)), full('stco', 0, 0, be32(0))))))
  const pieces = cat(
    box('moof', full('mfhd', 0, 0, be32(1)), box('traf', full('tfhd', 0, 0x20000, be32(1)), full('trun', 0, 1, be32(1), be32(0)))),
    box('mdat', new Uint8Array(64).fill(0xc7)))
  const bytes = cat(
    box('ftyp', 'iso5', be32(1), 'iso5', 'mp41'),
    box('moov',
      full('mvhd', 0, 0, dates(false), span(false, 1000, 0), be32(0x10000), be16(0x100), zeros(10), MATRIX, zeros(24), be32(3)),
      track(1, 'vide', box('avc1', zeros(6), be16(1), zeros(70), box('avcC', [1, 0x42, 0xe0, 0x1e]))),
      track(2, 'soun', soundEntry()),
      box('mvex', full('trex', 0, 0, be32(1), be32(1), be32(0), be32(0), be32(0)), full('trex', 0, 0, be32(2), be32(1), be32(0), be32(0), be32(0)))),
    pieces)
  return { bytes, pieces }
}

// ── MP3 ───────────────────────────────────────────────────────────────

const syncsafe = (n: number): number[] => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]

/** One frame of sound: 128 kbit/s at 44.1 kHz, 417 bytes, 1152 samples. */
export const MP3_FRAME_BYTES = 417
export const mp3Frame = (fill: number): Bytes => {
  const frame = new Uint8Array(MP3_FRAME_BYTES).fill(fill & 0x7f)
  frame.set([0xff, 0xfb, 0x90, 0x00])
  return frame
}

/** An MP3 with every kind of tag a recorder or a library hangs on one. */
export function mp3(frames = 100): { readonly bytes: Bytes; readonly sound: Bytes } {
  const id3Frame = (id: string, words: string): Bytes => cat(id, be32(words.length + 1), [0, 0], [0], words)
  const tagFrames = cat(
    id3Frame('TIT2', `Evening at ${TOLD.street}`), id3Frame('TPE1', TOLD.person), id3Frame('TDRC', TOLD.day),
    id3Frame('TENC', `Voice Memos on ${TOLD.device}`), id3Frame('TXXX', `location\0${TOLD.place}`))
  const head = cat('ID3', [3, 0, 0], syncsafe(tagFrames.length), tagFrames)
  const sound = cat(...Array.from({ length: frames }, (_, at) => mp3Frame(at + 1)))
  const item = (key: string, words: string): Bytes => cat(le32(words.length), le32(0), key, [0], words)
  const items = cat(item('Location', TOLD.place), item('Device', TOLD.device))
  const apeEnd = (header: boolean): Bytes => cat('APETAGEX', le32(2000), le32(items.length + 32), le32(2), le32((header ? 0xa0000000 : 0x80000000) >>> 0), zeros(8))
  const lyrics = cat('LYRICSBEGIN', `IND00002 ${TOLD.person} at ${TOLD.street}`)
  const old = cat('TAG', `Evening at ${TOLD.street}`.padEnd(30, '\0'), TOLD.person.padEnd(30, '\0'), TOLD.device.padEnd(30, '\0'), '2026', 'made 2026-12-19'.padEnd(30, '\0'), [12])
  const half = sound.subarray(0, Math.floor(frames / 2) * MP3_FRAME_BYTES), rest = sound.subarray(half.length)
  const bytes = cat(head,
    half,
    // A tag in the middle, as a file joined from two has.
    cat('ID3', [4, 0, 0], syncsafe(tagFrames.length), tagFrames),
    rest,
    apeEnd(true), items, apeEnd(false),
    lyrics, String(lyrics.length).padStart(6, '0'), 'LYRICS200',
    old)
  return { bytes, sound }
}

// ── WAV ───────────────────────────────────────────────────────────────

const chunk = (id: string, ...parts: Part[]): Bytes => {
  const inside = cat(...parts)
  return cat(id, le32(inside.length), inside, inside.length & 1 ? [0] : [])
}

/** A WAV as a field recorder writes it. `tone`: a real 440 Hz tone, to be heard. */
export function wav(seconds = 1, tone = false): { readonly bytes: Bytes; readonly format: Bytes; readonly sound: Bytes } {
  const rate = 8000
  const sound = new Uint8Array(rate * 2 * seconds)
  for (let at = 0; at < rate * seconds; at++) {
    const level = tone ? Math.round(Math.sin(at / rate * 2 * Math.PI * 440) * 9000) : (at * 37) % 2000 - 1000
    sound[at * 2] = level & 255
    sound[at * 2 + 1] = (level >> 8) & 255
  }
  const format = cat(le16(1), le16(1), le32(rate), le32(rate * 2), le16(2), le16(16))
  const parts = cat('WAVE',
    chunk('LIST', 'INFO', chunk('IART', TOLD.person), chunk('ICRD', '2026-12-19'), chunk('ISFT', `Voice Memos on ${TOLD.device}`), chunk('ICMT', `at ${TOLD.street} ${TOLD.place}`)),
    chunk('bext', `ZOOM H5 of ${TOLD.person}`.padEnd(256, '\0'), TOLD.device.padEnd(32, '\0'), 'USID0001'.padEnd(32, '\0'), '2026-12-19', '18:22:11', zeros(8)),
    chunk('fmt ', format),
    chunk('data', sound),
    chunk('iXML', `<BWFXML><NOTE>${TOLD.street} ${TOLD.day}</NOTE></BWFXML>`),
    chunk('id3 ', 'ID3', [3, 0, 0], syncsafe(20), `TIT2 ${TOLD.place}`.padEnd(20, '\0')))
  return { bytes: cat('RIFF', le32(parts.length), parts), format, sound }
}

// ── WebM, as a browser records it ─────────────────────────────────────

const element = (id: readonly number[], ...parts: Part[]): Bytes => {
  const inside = cat(...parts)
  return cat(id, [0x40 | (inside.length >> 8), inside.length & 255], inside)
}

export function recordedWebm(): { readonly bytes: Bytes; readonly cluster: Bytes } {
  const cluster = cat([0x1f, 0x43, 0xb6, 0x75], [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], new Uint8Array(48).fill(0x5a), `not a tag: ${TOLD.day}`)
  const info = element([0x15, 0x49, 0xa9, 0x66],
    element([0x2a, 0xd7, 0xb1], [0x0f, 0x42, 0x40]),
    element([0x44, 0x61], be64(TOLD_DATE)),
    element([0x4d, 0x80], `Muxer on ${TOLD.device}`),
    element([0x57, 0x41], `Writer on ${TOLD.device}`),
    element([0x7b, 0xa9], `Evening at ${TOLD.street}`))
  const header = element([0x1a, 0x45, 0xdf, 0xa3], element([0x42, 0x82], 'webm'))
  const bytes = cat(header, [0x18, 0x53, 0x80, 0x67], [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], info, cluster)
  return { bytes, cluster }
}
