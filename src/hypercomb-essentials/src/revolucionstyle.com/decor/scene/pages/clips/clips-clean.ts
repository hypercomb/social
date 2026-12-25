// revolucionstyle.com/decor/scene/pages/clips/clips-clean.ts
//
// WHERE, WHEN AND ON WHAT A CLIP WAS MADE IS TAKEN OUT BEFORE IT IS KEPT
// (D-55). A video from a phone says where it was filmed, on which day and
// with which phone; a voice memo names its recorder. A smoke is published
// for everyone, and the place someone smokes is not.
//
// A FILE IS JUDGED BY WHAT IT IS: its first bytes, never its name and never
// the type it claims. Its name is not read at all, so it cannot be kept.
//
// ONLY WHAT IS READ FIELD BY FIELD STAYS. A box this knows is kept as far as
// its own fields and its own counts go; what lies after them inside it is
// blanked. A box this does not know, and a second one where a file has one,
// becomes free space filled with nothing.
//
//   MP4, MOV, M4A  the boxes a player needs stay where they are, so every
//                  place a sample is found at still holds. Everything else
//                  goes: the boxes that carry a place, a date, a maker or a
//                  model; a second description of the movie, of a track, of
//                  its media or of its samples, and a second saying of what
//                  kind of file it is; every track that is neither picture
//                  nor sound, and every picture and every sound after the
//                  first (a clip is one picture and one sound); the groups a
//                  table sorts its samples into; a colour profile, which
//                  names the device it was made for and its day; and every
//                  byte of the sound and picture data that no kept track
//                  names. Dates are set to none, the names a camera writes
//                  into a track are blanked, and of the kinds a file says it
//                  is only those that are a kind stay: a maker's own four
//                  letters become the plain one.
//                  A picture coded as H.264 or HEVC must be what it says it
//                  is, each sample its units one behind another. Words laid
//                  where a picture should be are refused.
//   MP3            only the sound's own frames are kept: every tag before,
//                  after and between them is dropped, and so is the frame an
//                  encoder writes about itself (its name and its settings).
//   WAV            written again with the known fields of its format and its
//                  sound, and nothing else. Only plain sound is kept (PCM,
//                  float, a-law, mu-law). A sound whose length was never
//                  written or does not fit the file, and a sound in more
//                  than one piece, is refused: what follows it could not be
//                  told from it.
//
// WHAT CANNOT BE CLEANED IS REFUSED, never kept as it came. So is a chosen
// WebM and a chosen fragmented MP4 (the samples of those are not found by
// the tables this reads), anything else, and a file over the limit: nothing
// is ever shrunk or encoded again.
//
// WHAT THIS CANNOT SEE is the sound and the picture themselves. A note an
// encoder leaves inside a coded frame, words burnt into the picture, what
// somebody says aloud, the numbers of a table chosen to spell something,
// what a decoder is set up from, and the samples of a sound (or of a picture
// coded any other way) are kept as they came. Nothing here decodes a frame.
//
// A RECORDING MADE HERE comes from the browser itself and names no place and
// no device, but its muxer may write the day. `recorded` lets a fragmented
// MP4 or a WebM through and blanks those dates; what cannot be read of a
// recording is left as the browser wrote it.

import { CLIP_FORMAT_SECONDS } from './clips-limits.js'

/** Why a file was not kept. The sheet says each in words; these are not words. */
export type CleanRefusal = 'large' | 'kind' | 'unreadable' | 'private'

export interface CleanedClip {
  readonly ok: true
  readonly bytes: Uint8Array
  /** What it is, as its record will say: `video/mp4`, `audio/mpeg`. */
  readonly type: string
  /** How long it runs, whole seconds, at least one; 0 where a recording does not say. */
  readonly seconds: number
  /** It has a picture: a video. Otherwise it is sound alone. */
  readonly picture: boolean
}
export type Cleaned = CleanedClip | { readonly ok: false; readonly refusal: CleanRefusal }

export interface CleanOptions {
  /** The most bytes it may have. */
  readonly maxBytes: number
  /** It was recorded here, by this browser: see the head of this file. */
  readonly recorded?: boolean
}

const refuse = (refusal: CleanRefusal): Cleaned => ({ ok: false, refusal })

// ── reading bytes ─────────────────────────────────────────────────────

const text = (bytes: Uint8Array, at: number, length: number): string => {
  let out = ''
  for (let i = at; i < at + length && i < bytes.length; i++) out += String.fromCharCode(bytes[i]!)
  return out
}
const u16 = (bytes: Uint8Array, at: number): number => (bytes[at]! << 8) | bytes[at + 1]!
const u32 = (bytes: Uint8Array, at: number): number => ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0
const u64 = (bytes: Uint8Array, at: number): number => u32(bytes, at) * 2 ** 32 + u32(bytes, at + 4)
const u16le = (bytes: Uint8Array, at: number): number => bytes[at]! | (bytes[at + 1]! << 8)
const u32le = (bytes: Uint8Array, at: number): number => (bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16) | (bytes[at + 3]! << 24)) >>> 0
const writeText = (bytes: Uint8Array, at: number, word: string): void => { for (let i = 0; i < word.length; i++) bytes[at + i] = word.charCodeAt(i) }

/** What kind of file these bytes are, by their first bytes. */
export type ClipContainer = 'boxes' | 'mp3' | 'wav' | 'webm'

const FIRST_BOXES = new Set(['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot', 'styp'])

export function clipContainerOf(bytes: Uint8Array): ClipContainer | null {
  if (bytes.length < 12) return null
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'webm'
  if (text(bytes, 0, 4) === 'RIFF') return text(bytes, 8, 4) === 'WAVE' ? 'wav' : null
  if (FIRST_BOXES.has(text(bytes, 4, 4)) && (u32(bytes, 0) >= 8 || u32(bytes, 0) === 1)) return 'boxes'
  if (text(bytes, 0, 3) === 'ID3') return 'mp3'
  return frameChain(bytes, 0, 2) ? 'mp3' : null
}

// ── MP4, MOV, M4A ─────────────────────────────────────────────────────

interface Box {
  readonly type: string
  readonly start: number
  /** Where what it holds begins. */
  readonly inside: number
  readonly end: number
}

/** The boxes from `from` up to `to`, and where the reading stopped: at `to` when all of it was boxes. */
function boxesIn(bytes: Uint8Array, from: number, to: number, last = false): { readonly boxes: Box[]; readonly rest: number } {
  const boxes: Box[] = []
  let at = from
  while (at + 8 <= to) {
    let size = u32(bytes, at), head = 8
    if (size === 1) {
      if (at + 16 > to) break
      size = u64(bytes, at + 8)
      head = 16
    } else if (size === 0) {
      // To the end of the file: only the last box of all may say so.
      if (!last) break
      size = to - at
    }
    if (size < head || at + size > to) break
    boxes.push({ type: text(bytes, at + 4, 4), start: at, inside: at + head, end: at + size })
    at += size
  }
  return { boxes, rest: at }
}

/** A span of bytes that stays as it is. */
type Span = readonly [from: number, to: number]

class BoxCleaner {
  readonly bytes: Uint8Array
  /** What may not be blanked: the samples of the tracks that are kept. */
  keeps: Span[] = []
  constructor(bytes: Uint8Array) { this.bytes = bytes }

  zero(from: number, to: number): void {
    if (to > from) this.bytes.fill(0, Math.max(0, from), Math.min(this.bytes.length, to))
  }

  /** Blank a span but for what is kept inside it. */
  zeroBut(from: number, to: number): void {
    let at = from
    for (const [keepFrom, keepTo] of this.keeps) {
      if (keepTo <= at) continue
      if (keepFrom >= to) break
      this.zero(at, keepFrom)
      at = Math.max(at, keepTo)
    }
    this.zero(at, to)
  }

  /** A box nobody needs to play it: free space, holding nothing. */
  free(box: Box): void {
    writeText(this.bytes, box.start + 4, 'free')
    this.zero(box.inside, box.end)
  }

  /** A box kept as far as its own fields go: `length` bytes of what it holds. What lies after them is blanked. */
  trim(box: Box, length: number): void {
    this.zero(box.inside + Math.max(0, length), box.end)
  }

  /**
   * The first box of each of these kinds. Every other box, and every second
   * one of a kind, becomes free space: a file says a thing once.
   */
  only(boxes: readonly Box[], kinds: ReadonlySet<string>): Map<string, Box> {
    const found = new Map<string, Box>()
    for (const box of boxes) {
      if (kinds.has(box.type) && !found.has(box.type)) found.set(box.type, box)
      else this.free(box)
    }
    return found
  }
}

/** Boxes with a version and a pair of dates at their head: when it was made, when it was changed. */
function zeroDates(cleaner: BoxCleaner, box: Box): void {
  if (box.inside + 4 > box.end) return
  const wide = cleaner.bytes[box.inside] === 1
  cleaner.zero(box.inside + 4, Math.min(box.end, box.inside + 4 + (wide ? 16 : 8)))
}

/** How long a header with a timescale and a duration says it runs, in seconds; 0 where it does not say. */
function secondsOf(bytes: Uint8Array, box: Box): number {
  const wide = bytes[box.inside] === 1
  const at = box.inside + 4 + (wide ? 16 : 8)
  if (at + (wide ? 12 : 8) > box.end) return 0
  const scale = u32(bytes, at)
  const length = wide ? u64(bytes, at + 4) : u32(bytes, at + 4)
  // All ones: the header does not know.
  if (!scale || (!wide && length === 0xffffffff)) return 0
  return length / scale
}

/**
 * The kinds a file may say it is. A camera's own four letters (its maker's
 * name, its model's) are not among them.
 */
const BRANDS = new Set([
  'isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6', 'iso7', 'iso8', 'iso9', 'mp41', 'mp42', 'avc1', 'hvc1', 'hev1', 'av01',
  'M4A ', 'M4V ', 'qt  ', '3gp4', '3gp5', '3gp6', '3gp7', '3g2a', 'dash', 'msdh', 'cmfc', 'mmp4',
])

/** What kind of file it says it is: the kinds that are a kind stay, anything else there becomes the plain one. */
function cleanKinds(cleaner: BoxCleaner, box: Box): void {
  const { bytes } = cleaner
  if (box.inside + 8 > box.end) { cleaner.zero(box.inside, box.end); return }
  const first = text(bytes, box.inside, 4)
  const plain = BRANDS.has(first) ? first : 'isom'
  writeText(bytes, box.inside, plain)
  // A number its writer chose: for a MOV it is a date.
  cleaner.zero(box.inside + 4, box.inside + 8)
  let at = box.inside + 8
  for (; at + 4 <= box.end; at += 4) if (!BRANDS.has(text(bytes, at, 4))) writeText(bytes, at, plain)
  cleaner.zero(at, box.end)
}

/** The movie's own header: its dates go, and what a player last looked at in it (a preview, a poster, a selection). */
function cleanMovieHeader(cleaner: BoxCleaner, box: Box): void {
  const wide = cleaner.bytes[box.inside] === 1
  const length = wide ? 112 : 100
  zeroDates(cleaner, box)
  cleaner.zero(box.inside + length - 28, Math.min(box.end, box.inside + length - 4))
  cleaner.trim(box, length)
}

/** What a sample's own description may hold beside its fixed fields: what a decoder is set up from, how the picture is shown. */
const ENTRY_KEEPS = new Set([
  'avcC', 'hvcC', 'lhvC', 'av1C', 'vpcC', 'esds', 'dOps', 'dfLa', 'dac3', 'dec3', 'dac4', 'alac', 'd263', 'damr', 'pcmC',
  'colr', 'pasp', 'clap', 'btrt', 'fiel', 'gama', 'mdcv', 'clli', 'amve', 'dvcC', 'dvvC', 'dvwC', 'chan', 'wave', 'frma', 'enda', 'srat',
])
const WAVE_KEEPS = new Set(['frma', 'enda', 'esds', 'mp4a', 'chan', 'alac', 'dac3', 'dec3'])
/** Of those, the ones that are a few numbers and nothing else: how many bytes each is. */
const SETUP_LENGTHS: Readonly<Record<string, number>> = {
  pasp: 8, clap: 32, btrt: 12, fiel: 2, gama: 4, mdcv: 24, clli: 4, amve: 8, dvcC: 24, dvvC: 24, dvwC: 24,
  frma: 4, enda: 2, srat: 8, dac3: 3, d263: 7, damr: 9, pcmC: 6, mp4a: 4,
}
const TRACK_KEEPS = new Set(['tkhd', 'mdia', 'edts', 'tapt'])
const MEDIA_KEEPS = new Set(['mdhd', 'hdlr', 'minf'])
const INFO_KEEPS = new Set(['vmhd', 'smhd', 'hdlr', 'dinf', 'stbl'])
const DATA_KEEPS = new Set(['dref'])
const EDIT_KEEPS = new Set(['elst'])
const APERTURE_KEEPS = new Set(['clef', 'prof', 'enof'])
/** The tables a track's samples are found and timed by. The groups a table sorts them into are not among them. */
const TABLE_KEEPS = new Set(['stsd', 'stts', 'ctts', 'cslg', 'stsc', 'stsz', 'stz2', 'stco', 'co64', 'stss', 'stps', 'sdtp'])

type Fail = Exclude<CleanRefusal, 'large'>
/** One of a file's tracks, as it was found. */
interface Track {
  readonly picture: boolean
  readonly seconds: number
  /** Where its samples lie, chunk by chunk. */
  readonly spans: Span[]
  /** Where each sample lies. */
  readonly each: Span[]
  /** How many bytes say how long one unit of a sample is; 0 where its samples cannot be looked into, null where it should say and does not. */
  readonly unit: number | null
}

/** The boxes inside one, all of it or a refusal: a box that runs past its holder is a file not understood. */
function inside(cleaner: BoxCleaner, from: number, to: number): Box[] | null {
  const { boxes, rest } = boxesIn(cleaner.bytes, from, to)
  // A few bytes that are no box: nothing a player reads.
  if (to - rest >= 8) return null
  cleaner.zero(rest, to)
  return boxes
}

/** One part of a description as MPEG-4 writes it: a tag, then its length seven bits a byte. */
function describedAt(bytes: Uint8Array, at: number, end: number): { readonly tag: number; readonly inside: number; readonly end: number } | null {
  if (at + 2 > end) return null
  let length = 0, next = at + 1
  for (let i = 0; i < 4 && next < end; i++) {
    const byte = bytes[next++]!
    length = length * 128 + (byte & 0x7f)
    if (!(byte & 0x80)) return next + length <= end ? { tag: bytes[at]!, inside: next, end: next + length } : null
  }
  return null
}

/**
 * How a sound's stream is described (`esds`): the stream, what its decoder
 * is and is set up from, and how it is kept in step. Anything else in it,
 * and whatever follows it, is blanked.
 */
function cleanStream(cleaner: BoxCleaner, box: Box): Fail | null {
  const { bytes } = cleaner
  const stream = describedAt(bytes, box.inside + 4, box.end)
  if (!stream || stream.tag !== 3) return 'private'
  cleaner.zero(stream.end, box.end)
  // Its number, then what else it says of itself.
  if (stream.inside + 3 > stream.end) return null
  const says = bytes[stream.inside + 2]!
  // It names an address where the stream is: not a file that is its own.
  if (says & 0x40) return 'private'
  let at = stream.inside + 3 + (says & 0x80 ? 2 : 0) + (says & 0x20 ? 2 : 0)
  let decoder = false, step = false
  while (at < stream.end) {
    const part = describedAt(bytes, at, stream.end)
    if (!part) { cleaner.zero(at, stream.end); break }
    if (part.tag === 4 && !decoder) {
      decoder = true
      let setup = false
      for (let within = part.inside + 13; within < part.end;) {
        const one = describedAt(bytes, within, part.end)
        if (!one) { cleaner.zero(within, part.end); break }
        if (one.tag === 5 && !setup) setup = true
        else cleaner.zero(one.inside, one.end)
        within = one.end
      }
    } else if (part.tag === 6 && !step && part.end - part.inside <= 16) step = true
    else cleaner.zero(part.inside, part.end)
    at = part.end
  }
  return null
}

/** One box a sample's description keeps: kept as far as it is known. */
function cleanSetup(cleaner: BoxCleaner, box: Box): Fail | null {
  const { bytes } = cleaner
  if (box.type === 'esds') return cleanStream(cleaner, box)
  if (box.type === 'colr') {
    // How colours are meant, as three or four numbers. A whole colour profile names a device and a day: the picture is shown without it.
    const kind = text(bytes, box.inside, 4)
    const length = kind === 'nclx' ? 11 : kind === 'nclc' ? 10 : 0
    if (!length || box.inside + length > box.end) cleaner.free(box)
    else cleaner.trim(box, length)
    return null
  }
  if (box.type === 'chan') {
    // Which speaker each channel is: a layout, then one description a channel.
    if (box.inside + 16 <= box.end) cleaner.trim(box, 16 + u32(bytes, box.inside + 12) * 20)
    return null
  }
  const length = SETUP_LENGTHS[box.type]
  if (length !== undefined) cleaner.trim(box, length)
  return null
}

function cleanEntryChildren(cleaner: BoxCleaner, from: number, to: number, keeps: ReadonlySet<string>): Fail | null {
  if (from > to) return 'unreadable'
  const boxes = inside(cleaner, from, to)
  if (!boxes) return 'private'
  const seen = new Set<string>()
  for (const box of boxes) {
    // A MOV ends such a list with a box that has no name: it stays the end mark.
    if (u32(cleaner.bytes, box.start + 4) === 0) { cleaner.zero(box.inside, box.end); continue }
    if (!keeps.has(box.type) || seen.has(box.type)) { cleaner.free(box); continue }
    seen.add(box.type)
    const failed = box.type === 'wave' ? cleanEntryChildren(cleaner, box.inside, box.end, WAVE_KEEPS) : cleanSetup(cleaner, box)
    if (failed) return failed
  }
  return null
}

/** One sample description: the maker's name and the encoder's are blanked, and only what a decoder needs is left inside. */
function cleanEntry(cleaner: BoxCleaner, entry: Box, picture: boolean): Fail | null {
  const { bytes } = cleaner
  const at = entry.start
  if (picture) {
    if (entry.end - at < 86) return 'unreadable'
    cleaner.zero(at + 8, at + 14)
    cleaner.zero(at + 18, at + 32)   // who made the encoder, and how good it thought its work
    cleaner.zero(at + 44, at + 48)
    cleaner.zero(at + 50, at + 82)   // the encoder's name
    return cleanEntryChildren(cleaner, at + 86, entry.end, ENTRY_KEEPS)
  }
  if (entry.end - at < 36) return 'unreadable'
  cleaner.zero(at + 8, at + 14)
  cleaner.zero(at + 18, at + 24)
  const version = u16(bytes, at + 16)
  const head = version === 1 ? 52 : version === 2 ? 72 : 36
  return cleanEntryChildren(cleaner, at + head, entry.end, ENTRY_KEEPS)
}

/** The pictures whose samples are units one behind another, each after its own length: where the setup says how long that length is. */
const UNIT_SETUPS: Readonly<Record<string, readonly [setup: string, at: number]>> = {
  avc1: ['avcC', 4], avc3: ['avcC', 4], dva1: ['avcC', 4], dvav: ['avcC', 4],
  hvc1: ['hvcC', 21], hev1: ['hvcC', 21], dvh1: ['hvcC', 21], dvhe: ['hvcC', 21],
}

/** See `Track.unit`. */
function unitOf(bytes: Uint8Array, entry: Box): number | null {
  const rule = UNIT_SETUPS[text(bytes, entry.start + 4, 4)]
  if (!rule) return 0
  const setup = boxesIn(bytes, entry.start + 86, entry.end).boxes.find(box => box.type === rule[0])
  return setup && setup.inside + rule[1] < setup.end ? (bytes[setup.inside + rule[1]]! & 3) + 1 : null
}

/** Whether a sample is units one behind another and nothing else, each after `unit` bytes that say how long it is. */
function unitsFill(bytes: Uint8Array, from: number, to: number, unit: number): boolean {
  let at = from
  while (at < to) {
    if (at + unit > to) return false
    let length = 0
    for (let i = 0; i < unit; i++) length = length * 256 + bytes[at + i]!
    at += unit + length
  }
  return at === to
}

/** Where a track's samples lie in the file: chunk by chunk, and one by one. */
function samplesOf(bytes: Uint8Array, table: ReadonlyMap<string, Box>): { readonly spans: Span[]; readonly each: Span[]; readonly count: number } | null {
  const sizesBox = table.get('stsz') ?? table.get('stz2')
  const chunksBox = table.get('stco') ?? table.get('co64')
  const runsBox = table.get('stsc')
  if (!sizesBox || !chunksBox || !runsBox) return null

  let sizeOf: (index: number) => number, samples = 0
  if (sizesBox.type === 'stsz') {
    if (sizesBox.inside + 12 > sizesBox.end) return null
    const fixed = u32(bytes, sizesBox.inside + 4)
    samples = u32(bytes, sizesBox.inside + 8)
    if (!fixed && sizesBox.inside + 12 + samples * 4 > sizesBox.end) return null
    sizeOf = fixed ? () => fixed : index => u32(bytes, sizesBox.inside + 12 + index * 4)
  } else {
    if (sizesBox.inside + 12 > sizesBox.end) return null
    const field = bytes[sizesBox.inside + 7]!
    samples = u32(bytes, sizesBox.inside + 8)
    const base = sizesBox.inside + 12
    if (field !== 4 && field !== 8 && field !== 16) return null
    if (base + Math.ceil(samples * field / 8) > sizesBox.end) return null
    sizeOf = field === 16 ? index => u16(bytes, base + index * 2)
      : field === 8 ? index => bytes[base + index]!
      : index => (bytes[base + (index >> 1)]! >> (index % 2 ? 0 : 4)) & 15
  }

  if (chunksBox.inside + 8 > chunksBox.end || runsBox.inside + 8 > runsBox.end) return null
  const wide = chunksBox.type === 'co64'
  const chunks = u32(bytes, chunksBox.inside + 4)
  if (chunksBox.inside + 8 + chunks * (wide ? 8 : 4) > chunksBox.end) return null
  const runs = u32(bytes, runsBox.inside + 4)
  if (runsBox.inside + 8 + runs * 12 > runsBox.end) return null

  const spans: Span[] = [], each: Span[] = []
  let sample = 0, run = 0
  for (let chunk = 0; chunk < chunks; chunk++) {
    while (run + 1 < runs && u32(bytes, runsBox.inside + 8 + (run + 1) * 12) <= chunk + 1) run++
    const inChunk = runs ? u32(bytes, runsBox.inside + 8 + run * 12 + 4) : 0
    const from = wide ? u64(bytes, chunksBox.inside + 8 + chunk * 8) : u32(bytes, chunksBox.inside + 8 + chunk * 4)
    let length = 0
    for (let i = 0; i < inChunk && sample < samples; i++, sample++) {
      const size = sizeOf(sample)
      if (size) each.push([from + length, from + length + size])
      length += size
    }
    if (length) spans.push([from, from + length])
  }
  return { spans, each, count: samples }
}

/** Each table as long as its own count says, and no longer. */
function trimTables(cleaner: BoxCleaner, table: ReadonlyMap<string, Box>, samples: number): void {
  const { bytes } = cleaner
  for (const [type, box] of table) {
    if (type === 'stsd' || box.inside + 8 > box.end) continue
    const count = u32(bytes, box.inside + 4)
    const length = type === 'stts' || type === 'ctts' || type === 'co64' ? 8 + count * 8
      : type === 'stsc' ? 8 + count * 12
      : type === 'stco' || type === 'stss' || type === 'stps' ? 8 + count * 4
      : type === 'cslg' ? (bytes[box.inside] === 1 ? 44 : 24)
      : type === 'sdtp' ? 4 + samples
      // How large each sample is: one number for all of them, or one each.
      : type === 'stsz' ? 12 + (count ? 0 : samples * 4)
      : 12 + Math.ceil(samples * bytes[box.inside + 7]! / 8)
    cleaner.trim(box, length)
  }
}

/**
 * One track. A track that is neither picture nor sound is taken out whole,
 * and so is a picture or a sound after the first; its samples are blanked
 * with everything else no kept track names.
 */
function cleanTrack(cleaner: BoxCleaner, track: Box, has: Set<string>): Track | Fail | null {
  const { bytes } = cleaner
  const parts = inside(cleaner, track.inside, track.end)
  if (!parts) return 'private'
  const media = parts.find(part => part.type === 'mdia')
  const mediaParts = media && inside(cleaner, media.inside, media.end)
  const handler = mediaParts?.find(part => part.type === 'hdlr')
  const kind = handler && handler.inside + 12 <= handler.end ? text(bytes, handler.inside + 8, 4) : ''
  if ((kind !== 'vide' && kind !== 'soun') || has.has(kind)) { cleaner.free(track); return null }
  has.add(kind)
  const picture = kind === 'vide'
  const wide = (box: Box): boolean => bytes[box.inside] === 1

  const kept = cleaner.only(parts, TRACK_KEEPS)
  const header = kept.get('tkhd')
  if (header) { zeroDates(cleaner, header); cleaner.trim(header, wide(header) ? 96 : 84) }
  const edits = kept.get('edts')
  if (edits) {
    // When each stretch of it plays: one list, as long as it says.
    const editParts = inside(cleaner, edits.inside, edits.end)
    if (!editParts) return 'private'
    const list = cleaner.only(editParts, EDIT_KEEPS).get('elst')
    if (list && list.inside + 8 <= list.end) cleaner.trim(list, 8 + u32(bytes, list.inside + 4) * (wide(list) ? 20 : 12))
  }
  const aperture = kept.get('tapt')
  if (aperture) {
    // How much of the picture is shown: a width and a height each, and nothing else.
    const apertureParts = inside(cleaner, aperture.inside, aperture.end)
    if (!apertureParts) return 'private'
    for (const one of cleaner.only(apertureParts, APERTURE_KEEPS).values()) if (one.end - one.inside !== 12) cleaner.free(one)
  }

  const mediaKept = cleaner.only(mediaParts!, MEDIA_KEEPS)
  let seconds = 0
  const mediaHeader = mediaKept.get('mdhd')
  if (mediaHeader) {
    seconds = secondsOf(bytes, mediaHeader)
    zeroDates(cleaner, mediaHeader)
    cleaner.trim(mediaHeader, wide(mediaHeader) ? 36 : 24)
  }
  // Its kind stays; who made the handler, and what they called it, go.
  cleaner.zero(handler!.inside + 12, handler!.end)

  const info = mediaKept.get('minf')
  const infoParts = info && inside(cleaner, info.inside, info.end)
  if (!infoParts) return 'unreadable'
  const infoKept = cleaner.only(infoParts, INFO_KEEPS)
  const shown = infoKept.get('vmhd'), heard = infoKept.get('smhd'), reader = infoKept.get('hdlr')
  if (shown) cleaner.trim(shown, 12)
  if (heard) cleaner.trim(heard, 8)
  if (reader) cleaner.zero(reader.inside + 12, reader.end)
  const data = infoKept.get('dinf')
  if (data) {
    // Where the samples are: in this very file, or it cannot be played from here.
    const dataParts = inside(cleaner, data.inside, data.end)
    const reference = dataParts && cleaner.only(dataParts, DATA_KEEPS).get('dref')
    if (!reference || reference.inside + 8 > reference.end) return 'unreadable'
    const places = inside(cleaner, reference.inside + 8, reference.end)
    if (!places) return 'private'
    for (const place of places) {
      if (place.inside + 4 > place.end || !(bytes[place.inside + 3]! & 1)) return 'unreadable'
      cleaner.zero(place.inside + 4, place.end)
    }
  }
  const tables = infoKept.get('stbl')
  if (!tables) return 'unreadable'
  const tableParts = inside(cleaner, tables.inside, tables.end)
  if (!tableParts) return 'private'
  const table = cleaner.only(tableParts, TABLE_KEEPS)
  const described = table.get('stsd')
  if (!described || described.inside + 8 > described.end) return 'unreadable'
  const entries = inside(cleaner, described.inside + 8, described.end)
  if (!entries) return 'private'
  let unit: number | null = 0
  for (const [index, entry] of entries.entries()) {
    const failed = cleanEntry(cleaner, entry, picture)
    if (failed) return failed
    if (!picture) continue
    const own = unitOf(bytes, entry)
    // Samples described two ways: which sample is which is not read here.
    unit = index === 0 ? own : own === unit ? unit : 0
  }
  const found = samplesOf(bytes, table)
  if (!found) return 'unreadable'
  trimTables(cleaner, table, found.count)
  return { picture, seconds, spans: found.spans, each: found.each, unit }
}

function cleanBoxes(source: Uint8Array, recorded: boolean): Cleaned {
  const cleaner = new BoxCleaner(source.slice())
  const { bytes } = cleaner
  const { boxes: top, rest } = boxesIn(bytes, 0, bytes.length, true)
  const movie = top.find(box => box.type === 'moov')
  // Boxes with no movie in them: a picture, a piece of a stream, a file cut short.
  if (!movie) return refuse('kind')
  const movieParts = inside(cleaner, movie.inside, movie.end)
  if (!movieParts) return refuse('private')
  // A movie packed small cannot be read here, so it cannot be cleaned.
  if (movieParts.some(part => part.type === 'cmov')) return refuse('private')
  const fragmented = top.some(box => box.type === 'moof') || movieParts.some(part => part.type === 'mvex')
  if (fragmented && !recorded) return refuse('kind')

  let seconds = 0, headed = false
  const tracks: Track[] = []
  const has = new Set<string>()
  for (const part of movieParts) {
    if (part.type === 'mvhd' && !headed) { headed = true; seconds = secondsOf(bytes, part); cleanMovieHeader(cleaner, part); continue }
    if (part.type === 'mvex' && fragmented) continue
    if (part.type !== 'trak') { cleaner.free(part); continue }
    const track = cleanTrack(cleaner, part, has)
    if (typeof track === 'string') return refuse(track)
    if (track) tracks.push(track)
  }
  if (!tracks.length) return refuse('kind')

  if (!fragmented) {
    // Only what a kept track names stays of the sound and picture data, and it must lie where such data lies.
    const data = top.filter(box => box.type === 'mdat')
    const spans = tracks.flatMap(track => track.spans).sort((a, b) => a[0] - b[0])
    for (const [from, to] of spans) {
      if (!data.some(box => from >= box.inside && to <= box.end)) return refuse('unreadable')
    }
    // A picture is what it says it is, or the place could be anywhere in it.
    for (const track of tracks) {
      if (!track.picture || track.unit === 0) continue
      if (track.unit === null) return refuse('unreadable')
      for (const [from, to] of track.each) if (!unitsFill(bytes, from, to, track.unit)) return refuse('private')
    }
    const merged: [number, number][] = []
    for (const [from, to] of spans) {
      const last = merged.at(-1)
      if (last && from <= last[1]) last[1] = Math.max(last[1], to)
      else merged.push([from, to])
    }
    cleaner.keeps = merged
    let kinds = false
    for (const box of top) {
      if (box === movie) continue
      if (box.type === 'mdat') cleaner.zeroBut(box.inside, box.end)
      else if (box.type === 'free' || box.type === 'skip' || box.type === 'wide') cleaner.zero(box.inside, box.end)
      else if (box.type === 'ftyp' && !kinds) { kinds = true; cleanKinds(cleaner, box) }
      // Anything else, a second description of the movie and a second saying of its kind among them.
      else cleaner.free(box)
    }
    // What follows the last box is nothing a player reads.
    cleaner.zero(rest, bytes.length)
  } else {
    for (const box of top) {
      if (box.type === 'free' || box.type === 'skip') cleaner.zero(box.inside, box.end)
      else if (box.type === 'uuid' || box.type === 'meta' || box.type === 'udta') cleaner.free(box)
    }
  }

  const picture = tracks.some(track => track.picture)
  const quicktime = top[0]!.type !== 'ftyp' || text(bytes, top[0]!.inside, 4) === 'qt  '
  const runs = seconds || Math.max(0, ...tracks.map(track => track.seconds))
  if (!recorded) {
    if (!(runs > 0)) return refuse('unreadable')
    if (runs > CLIP_FORMAT_SECONDS) return refuse('large')
  }
  return {
    ok: true, bytes, picture,
    type: picture ? (quicktime ? 'video/quicktime' : 'video/mp4') : 'audio/mp4',
    seconds: runs > 0 ? Math.max(1, Math.round(runs)) : 0,
  }
}

// ── MP3 ───────────────────────────────────────────────────────────────

const BIT_RATES: readonly (readonly number[])[] = [
  [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],   // version 1, layer I
  [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],      // version 1, layer II
  [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],       // version 1, layer III
  [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],      // version 2, layer I
  [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],           // version 2, layers II and III
]
const SAMPLE_RATES: Readonly<Record<number, readonly number[]>> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] }

/** One frame of sound, read from its four bytes; null where these are not a frame's. */
function frameAt(bytes: Uint8Array, at: number): { readonly length: number; readonly samples: number; readonly rate: number } | null {
  if (at + 4 > bytes.length || bytes[at] !== 0xff || (bytes[at + 1]! & 0xe0) !== 0xe0) return null
  const version = (bytes[at + 1]! >> 3) & 3, layer = (bytes[at + 1]! >> 1) & 3
  const bitIndex = bytes[at + 2]! >> 4, rateIndex = (bytes[at + 2]! >> 2) & 3
  if (version === 1 || layer === 0 || bitIndex === 0 || bitIndex === 15 || rateIndex === 3) return null
  const first = version === 3
  const row = first ? 3 - layer : layer === 3 ? 3 : 4
  const bits = BIT_RATES[row]![bitIndex]! * 1000, rate = SAMPLE_RATES[version]![rateIndex]!
  const padding = (bytes[at + 2]! >> 1) & 1
  const length = layer === 3 ? (Math.floor(12 * bits / rate) + padding) * 4
    : Math.floor((layer === 2 || first ? 144 : 72) * bits / rate) + padding
  const samples = layer === 3 ? 384 : layer === 2 || first ? 1152 : 576
  return length >= 24 ? { length, samples, rate } : null
}

/** Whether `count` frames follow one another from here. */
function frameChain(bytes: Uint8Array, at: number, count: number): boolean {
  for (let i = 0; i < count; i++) {
    const frame = frameAt(bytes, at)
    if (!frame || at + frame.length > bytes.length) return false
    at += frame.length
  }
  return true
}

const syncsafe = (bytes: Uint8Array, at: number): number =>
  ((bytes[at]! & 0x7f) << 21) | ((bytes[at + 1]! & 0x7f) << 14) | ((bytes[at + 2]! & 0x7f) << 7) | (bytes[at + 3]! & 0x7f)

/** How long a tag that begins here is; 0 where none does. */
function tagAt(bytes: Uint8Array, at: number, end: number): number {
  if (at + 10 <= end && text(bytes, at, 3) === 'ID3') return 10 + syncsafe(bytes, at + 6) + (bytes[at + 5]! & 0x10 ? 10 : 0)
  if (at + 32 <= end && text(bytes, at, 8) === 'APETAGEX') return 32 + u32le(bytes, at + 12)
  if (at + 4 <= end && text(bytes, at, 4) === 'TAG+') return 227
  if (at + 3 <= end && text(bytes, at, 3) === 'TAG') return 128
  return 0
}

/** Where the sound ends: before every tag that hangs after it. */
function soundEnd(bytes: Uint8Array): number {
  let end = bytes.length
  for (let again = true; again;) {
    again = false
    if (end >= 128 && text(bytes, end - 128, 3) === 'TAG') { end -= 128; again = true }
    if (end >= 227 && text(bytes, end - 227, 4) === 'TAG+') { end -= 227; again = true }
    if (end >= 32 && text(bytes, end - 32, 8) === 'APETAGEX') {
      const size = u32le(bytes, end - 20), headed = !!(u32le(bytes, end - 12) & 0x80000000)
      end = Math.max(0, end - size - (headed ? 32 : 0)); again = true
    }
    if (end >= 15 && text(bytes, end - 9, 9) === 'LYRICS200') {
      const size = Number(text(bytes, end - 15, 6))
      end = Number.isFinite(size) ? Math.max(0, end - 15 - size) : end - 15; again = true
    }
    if (end >= 10 && text(bytes, end - 10, 3) === '3DI') { end = Math.max(0, end - 20 - syncsafe(bytes, end - 4)); again = true }
  }
  return end
}

/**
 * A frame an encoder writes about itself: its name, its settings and a table
 * to seek by, where the sound of a frame would be. It is no sound.
 */
function aboutItself(bytes: Uint8Array, from: number, to: number): boolean {
  // Where the word stands depends on how the frame is coded; it is looked for in each such place.
  for (const at of [13, 15, 21, 23, 36, 38]) {
    if (from + at + 4 > to) continue
    const word = text(bytes, from + at, 4)
    if (word === 'Xing' || word === 'Info' || word === 'VBRI') return true
  }
  return false
}

function cleanMp3(bytes: Uint8Array): Cleaned {
  const end = soundEnd(bytes)
  const frames: Span[] = []
  let at = 0, samples = 0, rate = 0, kept = 0
  while (at < end) {
    const tag = tagAt(bytes, at, end)
    if (tag) { at += tag; continue }
    const frame = frameAt(bytes, at)
    const next = frame ? at + frame.length : 0
    // A frame is believed when another, a tag or the end of the sound follows it: never four bytes alone.
    if (frame && next <= end && (next + 4 > end || frameAt(bytes, next) || tagAt(bytes, next, end))) {
      if (!aboutItself(bytes, at, next)) {
        frames.push([at, next])
        samples += frame.samples
        rate ||= frame.rate
        kept += frame.length
      }
      at = next
    } else at++
  }
  if (frames.length < 3 || !rate) return refuse('unreadable')
  const out = new Uint8Array(kept)
  let into = 0
  for (const [from, to] of frames) { out.set(bytes.subarray(from, to), into); into += to - from }
  const seconds = samples / rate
  if (seconds > CLIP_FORMAT_SECONDS) return refuse('large')
  return { ok: true, bytes: out, type: 'audio/mpeg', seconds: Math.max(1, Math.round(seconds)), picture: false }
}

// ── WAV ───────────────────────────────────────────────────────────────

/** Plain sound, as a format names it: PCM, float, a-law, mu-law. */
const PLAIN_SOUND = new Set([1, 3, 6, 7])
/** A format that says more of the same plain sound: how many of its bits count, and which speaker each channel is. */
const WIDER_FORMAT = 0xfffe
/** How that wider format names the kind of sound: the kind's own number, then always these bytes. */
const WIDER_KIND_REST = [0x00, 0x00, 0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71]

function cleanWav(bytes: Uint8Array): Cleaned {
  let format: Span | null = null, sound: Span | null = null
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = text(bytes, at, 4), size = u32le(bytes, at + 4)
    if (id === 'data') {
      // A length never written, or one that says more than the file holds: what follows the sound cannot be told from it.
      if (at + 8 + size > bytes.length || (!size && at + 8 < bytes.length)) return refuse('private')
      // A sound in two pieces: which is the sound is not for this to guess.
      if (sound) return refuse('private')
      sound = [at + 8, at + 8 + size]
    } else {
      if (at + 8 + size > bytes.length) break
      if (id === 'fmt ' && !format) format = [at + 8, at + 8 + size]
    }
    at += 8 + size + (size & 1)
  }
  if (!format || !sound) return refuse('unreadable')
  const soundSize = sound[1] - sound[0]
  if (format[1] - format[0] < 16 || !soundSize) return refuse('unreadable')
  // Of its format only the fields a player reads are written again: what a recorder adds after them is not.
  const kind = u16le(bytes, format[0])
  let formatSize = 16
  if (kind === WIDER_FORMAT) {
    const rest = format[0] + 26
    if (format[1] - format[0] < 40 || u16le(bytes, format[0] + 16) !== 22 || !PLAIN_SOUND.has(u16le(bytes, format[0] + 24))
      || WIDER_KIND_REST.some((byte, at) => bytes[rest + at] !== byte)) return refuse('kind')
    formatSize = 40
  } else if (!PLAIN_SOUND.has(kind)) return refuse('kind')
  const rate = u32le(bytes, format[0] + 8)
  if (!rate) return refuse('unreadable')
  const seconds = soundSize / rate
  if (seconds > CLIP_FORMAT_SECONDS) return refuse('large')

  const out = new Uint8Array(12 + 8 + formatSize + 8 + soundSize + (soundSize & 1))
  const view = new DataView(out.buffer)
  writeText(out, 0, 'RIFF'); view.setUint32(4, out.length - 8, true); writeText(out, 8, 'WAVE')
  writeText(out, 12, 'fmt '); view.setUint32(16, formatSize, true)
  out.set(bytes.subarray(format[0], format[0] + formatSize), 20)
  const at = 20 + formatSize
  writeText(out, at, 'data'); view.setUint32(at + 4, soundSize, true)
  out.set(bytes.subarray(sound[0], sound[1]), at + 8)
  return { ok: true, bytes: out, type: 'audio/wav', seconds: Math.max(1, Math.round(seconds)), picture: false }
}

// ── a WebM this browser recorded ──────────────────────────────────────

/** A number as Matroska writes it; `raw` keeps its length marker (an element's name). */
function vint(bytes: Uint8Array, at: number, raw: boolean): { readonly value: number; readonly length: number; readonly open: boolean } | null {
  const first = bytes[at]
  if (first === undefined || first === 0) return null
  const length = Math.clz32(first) - 23
  if (at + length > bytes.length) return null
  let value = raw ? first : first & (0xff >> length), open = (first & (0xff >> length)) === (0xff >> length)
  for (let i = 1; i < length; i++) { value = value * 256 + bytes[at + i]!; open &&= bytes[at + i] === 0xff }
  return { value, length, open }
}

const SEGMENT = 0x18538067, SEGMENT_INFO = 0x1549a966, CLUSTER = 0x1f43b675
/** In a segment's own description: when it was made, what wrote it, what it was called and what files stood beside it. */
const INFO_BLANKS = new Set([0x4461, 0x4d80, 0x5741, 0x7ba9, 0x7384, 0x3c83ab, 0x3e83bb])

/** Blank the day and the names in a WebM's own description, in place. Whatever is not understood is left. */
function blankWebm(bytes: Uint8Array): void {
  const walk = (from: number, to: number, depth: number): void => {
    for (let at = from; at < to;) {
      const id = vint(bytes, at, true), size = id && vint(bytes, at + id.length, false)
      if (!id || !size) return
      const inside = at + id.length + size.length
      const end = size.open ? to : Math.min(to, inside + size.value)
      if (id.value === CLUSTER) return
      if (depth === 0 && id.value === SEGMENT) { walk(inside, end, 1); return }
      if (depth === 1 && id.value === SEGMENT_INFO) walk(inside, end, 2)
      else if (depth === 2 && INFO_BLANKS.has(id.value)) bytes.fill(0, inside, end)
      if (size.open) return
      at = end
    }
  }
  walk(0, Math.min(bytes.length, 1 << 20), 0)
}

// ── the one way in ────────────────────────────────────────────────────

/** Clean a clip's bytes. What is given is never changed: what is answered is a copy. */
export function cleanClip(bytes: Uint8Array, options: CleanOptions): Cleaned {
  if (bytes.length > options.maxBytes) return refuse('large')
  const recorded = !!options.recorded
  let cleaned: Cleaned
  try {
    const container = clipContainerOf(bytes)
    if (container === 'boxes') cleaned = cleanBoxes(bytes, recorded)
    else if (container === 'mp3') cleaned = cleanMp3(bytes)
    else if (container === 'wav') cleaned = cleanWav(bytes)
    else if (container === 'webm' && recorded) {
      const copy = bytes.slice()
      blankWebm(copy)
      // Whether it holds a picture is the recorder's to say.
      cleaned = { ok: true, bytes: copy, type: 'video/webm', seconds: 0, picture: false }
    } else cleaned = refuse(bytes.length ? 'kind' : 'unreadable')
  } catch {
    cleaned = refuse('unreadable')
  }
  // What the browser itself recorded and this cannot read is left exactly as it was written.
  if (recorded && !cleaned.ok && cleaned.refusal !== 'large') return { ok: true, bytes: bytes.slice(), type: '', seconds: 0, picture: false }
  if (cleaned.ok && cleaned.bytes.length > options.maxBytes) return refuse('large')
  return cleaned
}

/** A blob's bytes, also where a blob cannot hand them over itself. */
export function clipBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer().then(buffer => new Uint8Array(buffer))
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

/** What the person asked to add: a video has a picture, a voice note has none. */
export interface ChosenAsk extends CleanOptions { readonly kind: 'video' | 'voice' }
export type ChosenClip =
  | { readonly ok: true; readonly media: Blob; readonly type: string; readonly seconds: number }
  | { readonly ok: false; readonly refusal: CleanRefusal }

/**
 * A file somebody chose, cleaned and ready to keep, or why not. Only its
 * bytes are read: what comes back is a new blob that has no name.
 */
export async function cleanChosen(file: Blob, ask: ChosenAsk): Promise<ChosenClip> {
  if (!file || file.size === 0) return { ok: false, refusal: 'unreadable' }
  if (file.size > ask.maxBytes) return { ok: false, refusal: 'large' }
  let bytes: Uint8Array
  try { bytes = await clipBytes(file) } catch { return { ok: false, refusal: 'unreadable' } }
  const cleaned = cleanClip(bytes, { maxBytes: ask.maxBytes })
  if (!cleaned.ok) return cleaned
  if (cleaned.picture !== (ask.kind === 'video')) return { ok: false, refusal: 'kind' }
  return { ok: true, media: new Blob([cleaned.bytes as BlobPart], { type: cleaned.type }), type: cleaned.type, seconds: cleaned.seconds }
}
