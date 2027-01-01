// revolucionstyle.com/decor/scene/pages/clips/clips-limits.spec.ts
//
// How much a clip may be. What is held here: the numbers that are shipped,
// the design's own where the file does not give one, which of the three a
// record is, and what a sheet can take.

import { describe, expect, it } from 'vitest'
import { CLIP_KINDS, clipKindOf, clipLimits, type ClipKind } from './clips-limits.js'

const MIB = 1024 * 1024

describe('how a picture is drawn again', () => {
  it('the shipped numbers: 2048 on its long edge, a small copy of 480, a chosen file of 32 MiB at most', () => {
    expect(clipLimits('hive').picture).toEqual({ edge: 2048, stillEdge: 480, droppedBytes: 32 * MIB, bytes: 8 * MIB })
  })

  it('a kept picture is no larger on a visitor\'s device than on a hive', () => {
    const hive = clipLimits('hive'), device = clipLimits('device')
    expect(device.bytes).toBe(100 * MIB)
    expect(device.picture).toEqual(hive.picture)
    expect(device.picture.bytes).toBe(hive.bytes)
  })

  it.each([
    ['nothing at all', {}],
    ['no file', null],
    ['a block that is no block', { picture: 7 }],
    ['numbers that are none', { picture: { edge: 'wide', still: { edge: -1 }, dropped: { bytes: Number.NaN } } }],
    ['parts that are no parts', { picture: { still: 'small', dropped: [] } }],
  ])('the design\'s own where the file gives %s', (_what, from) => {
    expect(clipLimits('hive', from).picture).toEqual({ edge: 2048, stillEdge: 480, droppedBytes: 32 * MIB, bytes: 8 * MIB })
  })

  it('reads what the file gives, and the small copy is never larger than the picture', () => {
    const from = { published: { bytes: 1000 }, device: { bytes: 5000 }, picture: { edge: 300, still: { edge: 480 }, dropped: { bytes: 2000 } } }
    expect(clipLimits('hive', from).picture).toEqual({ edge: 300, stillEdge: 300, droppedBytes: 2000, bytes: 1000 })
    expect(clipLimits('device', from).picture.bytes).toBe(1000)
    expect(clipLimits('hive', { picture: { edge: 1000, still: { edge: 200 } } }).picture.stillEdge).toBe(200)
  })

  it('is frozen, and leaves every other number as it was', () => {
    const limits = clipLimits('hive')
    expect(Object.isFrozen(limits)).toBe(true)
    expect(Object.isFrozen(limits.picture)).toBe(true)
    expect(limits.bytes).toBe(8 * MIB)
    expect(limits.seconds).toEqual({ video: 30, voice: 120 })
    expect(limits.stopBytes).toBe(7864320)
    expect(limits.height).toBe(720)
  })
})

describe('which of the three a clip is', () => {
  it.each<[string, ClipKind]>([
    ['video/mp4', 'video'],
    ['video/quicktime', 'video'],
    ['image/webp', 'picture'],
    ['image/jpeg', 'picture'],
    ['image/png', 'picture'],
    ['audio/mp4', 'voice'],
    ['audio/mpeg', 'voice'],
    ['', 'voice'],
    ['application/octet-stream', 'voice'],
  ])('%s is a %s', (type, kind) => {
    expect(clipKindOf({ type })).toBe(kind)
  })

  it('never throws for a record that says nothing', () => {
    expect(clipKindOf({} as { type: string })).toBe('voice')
    expect(clipKindOf(null as unknown as { type: string })).toBe('voice')
  })
})

describe('what a sheet can take', () => {
  it('a voice note, a video and a picture, in the order offered, and nothing can be put among them', () => {
    expect(CLIP_KINDS).toEqual(['voice', 'video', 'picture'])
    expect(Object.isFrozen(CLIP_KINDS)).toBe(true)
    expect(() => { (CLIP_KINDS as ClipKind[]).push('voice') }).toThrow()
  })
})
