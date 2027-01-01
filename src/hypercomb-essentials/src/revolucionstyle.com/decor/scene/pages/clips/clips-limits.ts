// revolucionstyle.com/decor/scene/pages/clips/clips-limits.ts
//
// HOW MUCH A CLIP MAY BE. The numbers are data, kept with the clip's own
// format (journal/clips/clips.json): how many bytes a clip that will be
// published may have, how many a visitor's own device keeps, how long a
// video and a voice note run, what a recording asks of the camera, and how
// large a picture and its small copy are drawn.
// Nothing else in this directory reads that file: change how it is read
// here, and only here.

import LIMITS from '../../../../journal/clips/clips.json'

/** What is being added. A picture is chosen, never recorded here. */
export type ClipKind = 'picture' | 'video' | 'voice'
/** What a sheet can take, in the order it is offered. */
export const CLIP_KINDS: readonly ClipKind[] = Object.freeze(['voice', 'video', 'picture'] as const)
/** Where what is kept stays: with the participant until they publish, or on a visitor's own device. */
export type ClipStays = 'hive' | 'device'

/** The longest a clip's record can say it runs, in seconds (the format's own rule, journal/clips). */
export const CLIP_FORMAT_SECONDS = 600

/** How a chosen picture is drawn again before it is kept. */
export interface ClipPictureRules {
  /** The longest its long edge is kept, in pixels. It is never drawn larger than it came. */
  readonly edge: number
  /** The long edge of its small copy, in pixels: never more than the picture's own. */
  readonly stillEdge: number
  /** The most bytes a chosen file may have. */
  readonly droppedBytes: number
  /** The most bytes the picture that is kept may have: what a published clip may, wherever it stays. */
  readonly bytes: number
}

export interface ClipLimits {
  /** The most bytes one clip may have where it stays. */
  readonly bytes: number
  /** A recording stops by itself once it holds this many. */
  readonly stopBytes: number
  /** How long a recording of each kind runs, in seconds. */
  readonly seconds: Readonly<Record<'video' | 'voice', number>>
  /** What a recording asks for: the picture's height, and bits a second. */
  readonly height: number
  readonly videoBitsPerSecond: number
  readonly audioBitsPerSecond: number
  /** How a picture is drawn again. */
  readonly picture: ClipPictureRules
}

type Loose = Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>>
const inside = (value: unknown): Readonly<Record<string, unknown>> =>
  (value && typeof value === 'object' ? value : {}) as Readonly<Record<string, unknown>>
const whole = (value: unknown, otherwise: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 1 ? Math.floor(value) : otherwise

/** The limits for a clip kept there. A number the file does not give is the design's own. */
export function clipLimits(stays: ClipStays, from: unknown = LIMITS): ClipLimits {
  const data = (from && typeof from === 'object' ? from : {}) as Loose
  const published = whole(data['published']?.['bytes'], 8 * 1024 * 1024)
  const bytes = stays === 'hive' ? published : whole(data['device']?.['bytes'], published)
  const edge = whole(data['picture']?.['edge'], 2048)
  const stop = whole(data['recording']?.['stopBytes'], Math.floor(published * 0.9375))
  return Object.freeze({
    bytes,
    // The same share of what may be kept, wherever it is kept.
    stopBytes: Math.min(bytes, Math.floor(bytes * Math.min(1, stop / published))),
    seconds: Object.freeze({
      video: Math.min(CLIP_FORMAT_SECONDS, whole(data['video']?.['seconds'], 30)),
      voice: Math.min(CLIP_FORMAT_SECONDS, whole(data['voice']?.['seconds'], 120)),
    }),
    height: whole(data['recording']?.['height'], 720),
    videoBitsPerSecond: whole(data['recording']?.['videoBitsPerSecond'], 1_200_000),
    audioBitsPerSecond: whole(data['recording']?.['audioBitsPerSecond'], 64_000),
    picture: Object.freeze({
      edge,
      stillEdge: Math.min(edge, whole(inside(data['picture']?.['still'])['edge'], 480)),
      droppedBytes: whole(inside(data['picture']?.['dropped'])['bytes'], 32 * 1024 * 1024),
      // A picture is published with its entry: it is no larger on a device than on a hive.
      bytes: published,
    }),
  })
}

/**
 * The most bytes a picture may have to be shown small FROM ITSELF, where its
 * record names no small copy. Drawing a clip is no press: nothing heavier
 * than a small copy is read for it. A picture over this that names no small
 * copy shows the kind's own mark until it is pressed.
 */
export function clipOwnSmallBytes(from: unknown = LIMITS): number {
  const data = (from && typeof from === 'object' ? from : {}) as Loose
  return whole(inside(data['picture']?.['still'])['ownBytes'], 1024 * 1024)
}

/** Which of the three a clip is, by what its record says it is. */
export function clipKindOf(record: { readonly type: string }): ClipKind {
  const type = String(record?.type ?? '')
  return type.startsWith('video/') ? 'video' : type.startsWith('image/') ? 'picture' : 'voice'
}

/** A length as it is said everywhere: `0:42`, `2:00`. */
export function clipTime(seconds: number): string {
  const all = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0))
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`
}
