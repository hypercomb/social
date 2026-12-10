// games/solomon/sound/tune-member.ts
//
// A tune member: a tune written as text, read into the shared sequencer's
// data shape, and drawn as a small strip of notes for the look view. A stub
// until the reader is written: every text is refused.

import type { TuneSpec } from '../../kit/music.js'

/** Reads a tune text; null when it does not read. */
export function readTune(_text: string): TuneSpec | null {
  return null
}

/** What a tune's picture is filled with until its painter is written. */
const TUNE_STRIP_STUB = '#4a6f8a'

/** A tune as a small strip of notes, filling a `size` square. A plain square until it is written. */
export function drawTuneStrip(ctx: CanvasRenderingContext2D, _score: TuneSpec | null, size: number, _time: number): void {
  ctx.fillStyle = TUNE_STRIP_STUB
  ctx.fillRect(0, 0, size, size)
}
