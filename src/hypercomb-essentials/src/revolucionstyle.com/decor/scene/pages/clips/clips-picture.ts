// revolucionstyle.com/decor/scene/pages/clips/clips-picture.ts
//
// A CHOSEN PICTURE IS DRAWN AGAIN BEFORE IT IS KEPT (D-63).
//
//   ONLY CANVAS PIXELS ARE KEPT. A photograph from a phone says where it was
//   taken, when, and with what. None of that is read here and none of it is
//   copied: the file is decoded, painted on a canvas no larger than the rule
//   allows, and what is kept is what the canvas writes. So where and when it
//   was made is gone, and the picture stands the way it was held, because
//   the turn is painted in, not noted beside it.
//
//   THE FILE ITSELF IS NEVER KEPT. A picture that cannot be drawn again is
//   refused; it is not kept as it came. What is answered is always something
//   the drawing made, never the chosen file.
//
//   WHAT IT IS, IS READ FROM ITS BYTES: the chosen file's, and then the drawn
//   picture's own. No name and no claimed type is believed.
//
//   TOO LARGE IS SAID OF PIXELS AS OF BYTES. A sound picture with more
//   pixels than one is ever drawn from (kit/pictures.ts
//   `PICTURE_MAX_PIXELS`) is refused as too large, never as one that could
//   not be read: the person is told to choose a smaller one.
//
//   A SMALL COPY is drawn from the picture that is kept, for where it is
//   shown small. It is left out where the picture is no larger than it, and
//   where it would not be lighter than the picture.
//
// The encoding is the journal's one rule for every picture it holds
// (kit/pictures.ts `redrawPicture`); the numbers are the clips' own data
// (clips-limits.ts). This file holds no store and never throws.

import { HELD_KINDS, PICTURE_DROPPED_BYTES, PICTURE_HELD_BYTES, PICTURE_MAX_PIXELS, pictureKindOfBlob, redrawPicture } from '../../../kit/pictures.js'
import type { ClipPictureRules } from './clips-limits.js'

/** Why a chosen file was not kept: it is no picture, it is too large, or it could not be drawn again. */
export type ClipPictureRefusal = 'notPicture' | 'tooLarge' | 'unreadable'

type Written = typeof HELD_KINDS[number]

export type ClipPictureDrawn =
  | { readonly ok: true; readonly media: Blob; readonly type: 'image/webp' | 'image/jpeg' | 'image/png'; readonly still?: Blob }
  | { readonly ok: false; readonly refusal: ClipPictureRefusal }

/** What reads and draws a picture; the kit's own where one is left out. */
export interface ClipPictureDeps {
  /** What these bytes are, by their first ones; nothing where they are no picture. */
  kindOf?(blob: Blob): Promise<string | null>
  /** The picture drawn again, its long edge no more than `edge`; nothing where it cannot be. */
  redraw?(blob: Blob, kind: string, edge: number): Promise<Blob | null>
  /** How wide and tall a picture is, in pixels. */
  sizeOf?(blob: Blob): Promise<{ readonly width: number; readonly height: number } | null>
}

const refused = (refusal: ClipPictureRefusal): ClipPictureDrawn => Object.freeze({ ok: false, refusal })
const written = (kind: string | null): kind is Written => kind !== null && (HELD_KINDS as readonly string[]).includes(kind)
const typed = (blob: Blob, type: Written): Blob => (blob.type === type ? blob : new Blob([blob], { type }))

/** A picture's size as the browser decodes it; nothing where it cannot. */
async function decodedSize(blob: Blob): Promise<{ readonly width: number; readonly height: number } | null> {
  if (typeof createImageBitmap !== 'function') return null
  const bitmap = await createImageBitmap(blob)
  try { return { width: bitmap.width, height: bitmap.height } } finally { try { bitmap.close() } catch { /* already let go */ } }
}

/**
 * Draw a chosen picture again, and its small copy. Answers what is to be
 * kept, or why nothing is. It never throws, and never answers the file it
 * was given.
 */
export async function clipPictureDrawn(file: Blob, rules: ClipPictureRules, deps: ClipPictureDeps = {}): Promise<ClipPictureDrawn> {
  try {
    const kindOf = deps.kindOf ?? pictureKindOfBlob
    const redraw = deps.redraw ?? ((blob: Blob, kind: string, edge: number) => redrawPicture(blob, kind as Parameters<typeof redrawPicture>[1], edge))
    const sizeOf = deps.sizeOf ?? decodedSize

    if (!file || !(file.size > 0)) return refused('notPicture')
    if (file.size > Math.min(rules.droppedBytes, PICTURE_DROPPED_BYTES)) return refused('tooLarge')
    const kind = await kindOf(file)
    if (!kind) return refused('notPicture')

    const made = await redraw(file, kind, rules.edge)
    // What was chosen is never what is kept, whatever answered it. One that was not drawn because it has too many pixels is sound, and too large.
    if (!made) return refused(await tooManyPixels(file, sizeOf) ? 'tooLarge' : 'unreadable')
    if (made === file || !(made.size > 0)) return refused('unreadable')
    const type = await kindOf(made)
    if (!written(type)) return refused('unreadable')
    if (made.size > Math.min(rules.bytes, PICTURE_HELD_BYTES)) return refused('tooLarge')
    const media = typed(made, type)

    const still = await smallCopy(media, type, rules.stillEdge, { kindOf, redraw, sizeOf })
    return Object.freeze({ ok: true, media, type, ...(still ? { still } : {}) })
  } catch {
    return refused('unreadable')
  }
}

/** Whether a picture has more pixels than one is ever drawn from. False where its size cannot be told. */
async function tooManyPixels(file: Blob, sizeOf: Required<ClipPictureDeps>['sizeOf']): Promise<boolean> {
  try {
    const size = await sizeOf(file)
    return !!size && size.width * size.height > PICTURE_MAX_PIXELS
  } catch { return false }
}

/** The small copy of a kept picture; nothing where the picture is small already, or the copy would be no lighter. */
async function smallCopy(media: Blob, type: Written, edge: number, deps: Required<ClipPictureDeps>): Promise<Blob | null> {
  try {
    const size = await deps.sizeOf(media)
    if (!size || !(Math.max(size.width, size.height) > edge)) return null
    const made = await deps.redraw(media, type, edge)
    if (!made || made === media || !(made.size > 0) || !(made.size < media.size)) return null
    const kind = await deps.kindOf(made)
    return written(kind) ? typed(made, kind) : null
  } catch {
    // The picture is kept all the same: it is shown from itself.
    return null
  }
}
