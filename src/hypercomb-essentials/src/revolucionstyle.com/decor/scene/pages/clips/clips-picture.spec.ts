// revolucionstyle.com/decor/scene/pages/clips/clips-picture.spec.ts
//
// A chosen picture drawn again. What is held here: each reason it is
// refused; the drawing is asked at the rule's edge and the small copy at
// its own; what is answered is never the chosen file; what it is, is read
// from the drawn bytes; and a small copy is left out where it would add
// nothing. There is no canvas here, so what draws is handed in; and a blob
// here cannot be sliced and read, so the kit's own rule for what bytes are
// is asked of the bytes read whole.

import { describe, expect, it, vi } from 'vitest'
import { pictureKindOf } from '../../../kit/pictures.js'
import { clipBytes } from './clips-clean.js'
import { clipLimits, type ClipPictureRules } from './clips-limits.js'
import { clipPictureDrawn, type ClipPictureDeps } from './clips-picture.js'

const JPEG = [0xff, 0xd8, 0xff, 0xe0]
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const GIF = [...new TextEncoder().encode('GIF89a')]
const WEBP = [...new TextEncoder().encode('RIFF'), 0, 0, 0, 0, ...new TextEncoder().encode('WEBP')]

/** Bytes that begin as that kind of picture does, `size` of them, claiming to be `type`. */
const bytes = (head: readonly number[], size = 64, type = ''): Blob => {
  const out = new Uint8Array(Math.max(size, head.length))
  out.set(head)
  return new Blob([out], { type })
}

/** What the bytes are, by the kit's own rule. */
const kindOf = async (blob: Blob): Promise<string | null> => pictureKindOf(await clipBytes(blob))

const RULES: ClipPictureRules = { edge: 2048, stillEdge: 480, droppedBytes: 4000, bytes: 1000 }

interface Drawn {
  readonly deps: ClipPictureDeps
  readonly redraws: { blob: Blob; kind: string; edge: number }[]
  readonly sized: Blob[]
}

/** What draws: the picture first, then its small copy; and how large the picture is said to be. */
function drawing(media: Blob | null, still: Blob | null = null, size: { width: number; height: number } | null = { width: 2048, height: 1536 }): Drawn {
  const made: Drawn = {
    redraws: [],
    sized: [],
    deps: {
      kindOf,
      redraw: async (blob, kind, edge) => {
        made.redraws.push({ blob, kind, edge })
        return made.redraws.length === 1 ? media : still
      },
      sizeOf: async blob => { made.sized.push(blob); return size },
    },
  }
  return made
}

describe('a chosen file that is not kept', () => {
  it('nothing in it: it is no picture, and nothing is drawn', async () => {
    const at = drawing(bytes(WEBP))
    expect(await clipPictureDrawn(new Blob([]), RULES, at.deps)).toEqual({ ok: false, refusal: 'notPicture' })
    expect(at.redraws).toEqual([])
  })

  it('larger than a chosen file may be: too large, and it is not read', async () => {
    const at = drawing(bytes(WEBP))
    const asked = vi.fn(async () => 'image/jpeg')
    expect(await clipPictureDrawn(bytes(JPEG, 4001), RULES, { ...at.deps, kindOf: asked })).toEqual({ ok: false, refusal: 'tooLarge' })
    expect(asked).not.toHaveBeenCalled()
    expect(at.redraws).toEqual([])
  })

  it('never more than the journal takes of any picture, whatever the rule says', async () => {
    const huge = { size: 32 * 1024 * 1024 + 1 } as Blob
    const at = drawing(bytes(WEBP))
    expect(await clipPictureDrawn(huge, { ...RULES, droppedBytes: Number.MAX_SAFE_INTEGER }, at.deps)).toEqual({ ok: false, refusal: 'tooLarge' })
    expect(at.redraws).toEqual([])
  })

  it('bytes that are no picture, whatever they claim to be: not a picture', async () => {
    const at = drawing(bytes(WEBP))
    const words = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>, and more of it to be sure'], { type: 'image/jpeg' })
    expect(await clipPictureDrawn(words, RULES, at.deps)).toEqual({ ok: false, refusal: 'notPicture' })
    expect(at.redraws).toEqual([])
  })

  it.each([
    ['cannot be drawn again', null],
    ['is drawn as nothing', new Blob([])],
    ['is drawn as something that is no picture', new Blob(['not a picture at all, only words'], { type: 'image/webp' })],
    ['is drawn as a kind that is not kept', bytes(GIF, 64, 'image/webp')],
  ])('one that %s: unreadable, and never kept as it came', async (_why, media) => {
    const at = drawing(media)
    expect(await clipPictureDrawn(bytes(JPEG), RULES, at.deps)).toEqual({ ok: false, refusal: 'unreadable' })
    expect(at.redraws).toHaveLength(1)
  })

  it('a drawing that hands the chosen file back: unreadable', async () => {
    const file = bytes(JPEG, 64, 'image/jpeg')
    expect(await clipPictureDrawn(file, RULES, { kindOf, redraw: async blob => blob, sizeOf: async () => null })).toEqual({ ok: false, refusal: 'unreadable' })
  })

  it('drawn again and still more than may be kept: too large, and no small copy is drawn', async () => {
    const at = drawing(bytes(WEBP, 1001))
    expect(await clipPictureDrawn(bytes(JPEG), RULES, at.deps)).toEqual({ ok: false, refusal: 'tooLarge' })
    expect(at.redraws).toHaveLength(1)
    expect(at.sized).toEqual([])
  })

  it.each([
    ['reads what it is', { kindOf: async (): Promise<string | null> => { throw new Error('no reader') } }],
    ['draws it', { redraw: async (): Promise<Blob | null> => { throw new Error('no canvas') } }],
  ])('what %s fails: unreadable, and nothing is thrown', async (_what, deps) => {
    await expect(clipPictureDrawn(bytes(JPEG), RULES, { kindOf, sizeOf: async () => null, ...deps })).resolves.toEqual({ ok: false, refusal: 'unreadable' })
  })
})

describe('a picture that is kept', () => {
  it('is drawn at the rule\'s edge, and its small copy from what was drawn, at the small copy\'s', async () => {
    const file = bytes(JPEG, 900, 'image/jpeg')
    const media = bytes(WEBP, 600, 'image/webp'), still = bytes(WEBP, 90, 'image/webp')
    const at = drawing(media, still)
    const drawn = await clipPictureDrawn(file, RULES, at.deps)
    expect(drawn).toEqual({ ok: true, media, type: 'image/webp', still })
    expect(at.redraws).toEqual([
      { blob: file, kind: 'image/jpeg', edge: 2048 },
      { blob: media, kind: 'image/webp', edge: 480 },
    ])
    expect(at.sized).toEqual([media])
  })

  it('reads the shipped rules as they are', async () => {
    const at = drawing(bytes(WEBP, 600, 'image/webp'), bytes(WEBP, 90, 'image/webp'))
    await clipPictureDrawn(bytes(PNG, 900), clipLimits('device').picture, at.deps)
    expect(at.redraws.map(one => one.edge)).toEqual([2048, 480])
    expect(at.redraws[0]!.kind).toBe('image/png')
  })

  it('is never the chosen file, nor its small copy', async () => {
    const file = bytes(WEBP, 600, 'image/webp')
    const at = drawing(bytes(WEBP, 500, 'image/webp'), bytes(WEBP, 80, 'image/webp'))
    const drawn = await clipPictureDrawn(file, RULES, at.deps)
    if (!drawn.ok) throw new Error(drawn.refusal)
    expect(drawn.media).not.toBe(file)
    expect(drawn.still).not.toBe(file)
    expect(drawn.media.size).toBe(500)
  })

  it('what it is, is read from the drawn bytes, not from what the blob says of itself', async () => {
    const at = drawing(bytes(JPEG, 300, 'image/webp'), bytes(PNG, 60, ''))
    const drawn = await clipPictureDrawn(bytes(GIF, 900, 'image/png'), RULES, at.deps)
    if (!drawn.ok) throw new Error(drawn.refusal)
    expect(drawn.type).toBe('image/jpeg')
    expect(drawn.media.type).toBe('image/jpeg')
    expect(drawn.media.size).toBe(300)
    expect(drawn.still?.type).toBe('image/png')
    expect(drawn.still?.size).toBe(60)
    // The small copy was asked as the kind the picture was drawn as.
    expect(at.redraws[1]!.kind).toBe('image/jpeg')
  })

  it.each([
    ['its long edge is the small copy\'s', { width: 480, height: 320 }],
    ['it is smaller than that', { width: 200, height: 300 }],
    ['its size cannot be told', null],
  ])('has no small copy where %s, and none is drawn', async (_why, size) => {
    const media = bytes(WEBP, 600, 'image/webp')
    const at = drawing(media, bytes(WEBP, 90), size)
    const drawn = await clipPictureDrawn(bytes(JPEG), RULES, at.deps)
    expect(drawn).toEqual({ ok: true, media, type: 'image/webp' })
    expect(drawn.ok && 'still' in drawn).toBe(false)
    expect(at.redraws).toHaveLength(1)
  })

  it('a tall picture is measured by its long edge', async () => {
    const at = drawing(bytes(WEBP, 600, 'image/webp'), bytes(WEBP, 90, 'image/webp'), { width: 300, height: 481 })
    const drawn = await clipPictureDrawn(bytes(JPEG), RULES, at.deps)
    expect(drawn.ok && drawn.still?.size).toBe(90)
  })

  it.each([
    ['is not smaller in bytes', bytes(WEBP, 600, 'image/webp')],
    ['is heavier', bytes(WEBP, 700, 'image/webp')],
    ['is nothing', new Blob([])],
    ['could not be drawn', null],
    ['is no kind that is kept', bytes(GIF, 90)],
  ])('has no small copy where the copy %s', async (_why, still) => {
    const media = bytes(WEBP, 600, 'image/webp')
    const at = drawing(media, still)
    const drawn = await clipPictureDrawn(bytes(JPEG), RULES, at.deps)
    expect(drawn).toEqual({ ok: true, media, type: 'image/webp' })
    expect(drawn.ok && 'still' in drawn).toBe(false)
  })

  it('is kept without a small copy where measuring it, or drawing the copy, fails', async () => {
    const media = bytes(WEBP, 600, 'image/webp')
    const measured = await clipPictureDrawn(bytes(JPEG), RULES, {
      kindOf,
      redraw: async () => media,
      sizeOf: async () => { throw new Error('no decoder') },
    })
    expect(measured).toEqual({ ok: true, media, type: 'image/webp' })

    let asked = 0
    const copied = await clipPictureDrawn(bytes(JPEG), RULES, {
      kindOf,
      redraw: async () => { if (++asked > 1) throw new Error('no canvas'); return media },
      sizeOf: async () => ({ width: 2048, height: 1024 }),
    })
    expect(copied).toEqual({ ok: true, media, type: 'image/webp' })
  })

  it('with only what reads it handed in and no canvas to draw on, it is unreadable; with nothing handed in it is refused, and nothing is thrown', async () => {
    await expect(clipPictureDrawn(bytes(JPEG, 64, 'image/jpeg'), RULES, { kindOf })).resolves.toEqual({ ok: false, refusal: 'unreadable' })
    const bare = await clipPictureDrawn(bytes(JPEG, 64, 'image/jpeg'), RULES)
    expect(bare.ok).toBe(false)
  })
})

describe('what the reviewers found (2026-12-28)', () => {
  it('a sound picture with more pixels than one is ever drawn from is too large, not unreadable', async () => {
    // 12000 by 9000: under the bytes a chosen file may have, and more than the kit draws (64 million pixels).
    const at = drawing(null, null, { width: 12000, height: 9000 })
    const file = bytes(JPEG)
    expect(await clipPictureDrawn(file, RULES, at.deps)).toEqual({ ok: false, refusal: 'tooLarge' })
    // Its size was asked only once it could not be drawn.
    expect(at.redraws).toHaveLength(1)
    expect(at.sized).toEqual([file])
  })

  it.each([
    ['is of a size the kit draws', { width: 4000, height: 3000 }],
    ['has exactly as many pixels as the kit draws', { width: 8192, height: 8192 }],
    ['cannot say its size', null],
  ])('one that could not be drawn and %s is unreadable', async (_why, size) => {
    const at = drawing(null, null, size)
    expect(await clipPictureDrawn(bytes(JPEG), RULES, at.deps)).toEqual({ ok: false, refusal: 'unreadable' })
  })

  it('what measures it may fail: unreadable, and nothing is thrown', async () => {
    await expect(clipPictureDrawn(bytes(JPEG), RULES, { kindOf, redraw: async () => null, sizeOf: async () => { throw new Error('no decoder') } })).resolves.toEqual({ ok: false, refusal: 'unreadable' })
  })
})
