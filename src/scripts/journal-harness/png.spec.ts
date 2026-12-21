// @vitest-environment node
//
// scripts/journal-harness/png.spec.ts
//
// A still is kept on disk as the PNG the canvas wrote and decoded to be
// measured; the sheet is encoded. Both ways are checked against each other and
// against PNGs put together by hand.

import { describe, expect, it } from 'vitest'
import { deflateSync } from 'node:zlib'
import { decodePng, encodePng, pngFromDataUrl } from './png.js'
import { blank, type Raster } from './raster.js'

/** A picture with something in every channel and no two rows alike. */
function patterned(width: number, height: number): Raster {
  const raster = blank(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      raster.data[i] = (x * 37 + y * 11) & 0xff
      raster.data[i + 1] = (x * x + y * 5) & 0xff
      raster.data[i + 2] = (x ^ (y * 3)) & 0xff
      raster.data[i + 3] = (255 - ((x * y) & 0xff)) & 0xff
    }
  }
  return raster
}

/** A PNG put together by hand: any colour type, one filter byte a row. The
 *  decoder does not check a chunk's checksum, so these carry none. */
function handmade(width: number, height: number, depth: number, kind: number, rows: number[][], extra: [string, number[]][] = [], interlace = 0): Uint8Array {
  const chunk = (type: string, data: Uint8Array): number[] => {
    const length = [data.length >>> 24, (data.length >>> 16) & 255, (data.length >>> 8) & 255, data.length & 255]
    return [...length, ...[...type].map(c => c.charCodeAt(0)), ...data, 0, 0, 0, 0]
  }
  const header = [0, 0, 0, width, 0, 0, 0, height, depth, kind, 0, 0, interlace]
  const raw = rows.flatMap(row => [0, ...row])
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', new Uint8Array(header)),
    ...extra.flatMap(([type, data]) => chunk(type, new Uint8Array(data))),
    ...chunk('IDAT', deflateSync(new Uint8Array(raw))),
    ...chunk('IEND', new Uint8Array(0)),
  ])
}

describe('PNG in and out', () => {
  it('comes back exactly as it went in', () => {
    const picture = patterned(23, 17)
    const back = decodePng(encodePng(picture))
    expect([back.width, back.height]).toEqual([23, 17])
    expect([...back.data]).toEqual([...picture.data])
  })

  it('reads every one of PNG\'s five row filters', () => {
    const picture = patterned(19, 9)
    for (const filter of [0, 1, 2, 3, 4] as const) {
      const bytes = encodePng(picture, filter)
      expect([...decodePng(bytes).data], `filter ${filter}`).toEqual([...picture.data])
    }
  })

  it('writes the same bytes for the same picture', () => {
    const a = encodePng(patterned(12, 12)), b = encodePng(patterned(12, 12))
    expect([...a]).toEqual([...b])
    expect([...a.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  })

  it('reads a PNG out of the data URL a canvas hands over', () => {
    const picture = patterned(5, 4)
    const url = `data:image/png;base64,${Buffer.from(encodePng(picture)).toString('base64')}`
    expect([...decodePng(pngFromDataUrl(url)).data]).toEqual([...picture.data])
    expect(() => pngFromDataUrl('data:image/jpeg;base64,AAAA')).toThrow(/not a PNG data URL/)
  })

  it('reads an opaque RGB picture, as a canvas with no clear pixel may write', () => {
    const png = handmade(2, 1, 8, 2, [[10, 20, 30, 40, 50, 60]])
    expect([...decodePng(png).data]).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
  })

  it('reads grey, grey with alpha, and a palette', () => {
    expect([...decodePng(handmade(2, 1, 8, 0, [[7, 200]])).data]).toEqual([7, 7, 7, 255, 200, 200, 200, 255])
    expect([...decodePng(handmade(1, 1, 8, 4, [[90, 128]])).data]).toEqual([90, 90, 90, 128])
    const palette = handmade(2, 1, 8, 3, [[1, 0]], [['PLTE', [1, 2, 3, 250, 240, 230]], ['tRNS', [0]]])
    expect([...decodePng(palette).data]).toEqual([250, 240, 230, 255, 1, 2, 3, 0])
  })

  it('refuses by name what it does not read', () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3]))).toThrow(/not a PNG/)
    expect(() => decodePng(handmade(1, 1, 16, 2, [[0, 0, 0, 0, 0, 0]]))).toThrow(/16 bits a channel/)
    expect(() => decodePng(handmade(1, 1, 8, 2, [[0, 0, 0]], [], 1))).toThrow(/interlaced/)
    expect(() => decodePng(handmade(1, 1, 8, 3, [[0]]))).toThrow(/no palette/)
    expect(() => encodePng(blank(0, 0))).toThrow(/empty raster/)
  })
})
