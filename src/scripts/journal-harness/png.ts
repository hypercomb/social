// scripts/journal-harness/png.ts
//
// PNG IN AND OUT, with nothing but Node's zlib. A still arrives from the page
// as a PNG data URL (`canvas.toDataURL`, through `stage.debug.frame`); it is
// kept on disk as those bytes, untouched, and decoded here to be measured.
// The contact sheet is encoded here.
//
// Decodes what a canvas writes and a little more: 8 bits a channel, grey,
// grey with alpha, RGB, RGBA or a palette, not interlaced. Anything else is
// refused by name.

import { deflateSync, inflateSync } from 'node:zlib'
import type { Raster } from './raster.js'

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/** The bytes of a `data:image/png;base64,…` URL. */
export function pngFromDataUrl(url: string): Uint8Array {
  const match = /^data:image\/png;base64,(.*)$/s.exec(url)
  if (!match) throw new Error('not a PNG data URL')
  return new Uint8Array(Buffer.from(match[1]!, 'base64'))
}

export function decodePng(bytes: Uint8Array): Raster {
  if (bytes.length < 8 || SIGNATURE.some((byte, i) => bytes[i] !== byte)) throw new Error('not a PNG')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let width = 0, height = 0, depth = 0, kind = -1, interlace = 0
  let palette: Uint8Array | null = null, clear: Uint8Array | null = null
  const packed: Uint8Array[] = []
  for (let at = 8; at + 12 <= bytes.length;) {
    const length = view.getUint32(at)
    const type = String.fromCharCode(bytes[at + 4]!, bytes[at + 5]!, bytes[at + 6]!, bytes[at + 7]!)
    const data = bytes.subarray(at + 8, at + 8 + length)
    if (type === 'IHDR') {
      width = view.getUint32(at + 8)
      height = view.getUint32(at + 12)
      depth = bytes[at + 16]!
      kind = bytes[at + 17]!
      interlace = bytes[at + 20]!
    } else if (type === 'PLTE') palette = data
    else if (type === 'tRNS') clear = data
    else if (type === 'IDAT') packed.push(data)
    else if (type === 'IEND') break
    at += 12 + length
  }
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[kind]
  if (!width || !height || !channels) throw new Error('PNG has no usable header')
  if (depth !== 8) throw new Error(`PNG is ${depth} bits a channel; only 8 is read`)
  if (interlace) throw new Error('PNG is interlaced; only plain PNGs are read')
  if (kind === 3 && !palette) throw new Error('PNG has a palette colour type and no palette')

  const raw = inflateSync(Buffer.concat(packed))
  const stride = width * channels
  if (raw.length < (stride + 1) * height) throw new Error('PNG data is shorter than its header says')
  const lines = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!
    const from = y * (stride + 1) + 1, to = y * stride, up = to - stride
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? lines[to + x - channels]! : 0
      const b = y > 0 ? lines[up + x]! : 0
      const c = x >= channels && y > 0 ? lines[up + x - channels]! : 0
      const value = raw[from + x]!
      const predicted = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? paeth(a, b, c) : -1
      if (predicted < 0) throw new Error(`PNG row ${y} has filter ${filter}`)
      lines[to + x] = (value + predicted) & 0xff
    }
  }

  const data = new Uint8Array(width * height * 4)
  for (let i = 0, o = 0; i < width * height; i++, o += 4) {
    const at = i * channels
    if (kind === 6) { data[o] = lines[at]!; data[o + 1] = lines[at + 1]!; data[o + 2] = lines[at + 2]!; data[o + 3] = lines[at + 3]! }
    else if (kind === 2) { data[o] = lines[at]!; data[o + 1] = lines[at + 1]!; data[o + 2] = lines[at + 2]!; data[o + 3] = 255 }
    else if (kind === 0) { data[o] = data[o + 1] = data[o + 2] = lines[at]!; data[o + 3] = 255 }
    else if (kind === 4) { data[o] = data[o + 1] = data[o + 2] = lines[at]!; data[o + 3] = lines[at + 1]! }
    else {
      const index = lines[at]!
      data[o] = palette![index * 3] ?? 0; data[o + 1] = palette![index * 3 + 1] ?? 0; data[o + 2] = palette![index * 3 + 2] ?? 0
      data[o + 3] = clear && index < clear.length ? clear[index]! : 255
    }
  }
  return { width, height, data }
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/**
 * A raster as an RGBA PNG. Each row takes whichever of PNG's five filters
 * leaves the smallest numbers (the usual rule of thumb), or the one named in
 * `filter`, which the spec uses to walk the decoder through all five.
 */
export function encodePng(raster: Raster, filter?: 0 | 1 | 2 | 3 | 4): Uint8Array {
  const { width, height, data } = raster
  if (!width || !height) throw new Error('an empty raster has no PNG')
  const stride = width * 4
  const raw = new Uint8Array((stride + 1) * height)
  const tries = [0, 1, 2, 3, 4].map(() => new Uint8Array(stride))
  for (let y = 0; y < height; y++) {
    const row = y * stride, up = row - stride
    let best: number = filter ?? 0, least = Infinity
    for (const kind of filter === undefined ? [0, 1, 2, 3, 4] : [filter]) {
      const line = tries[kind]!
      let sum = 0
      for (let x = 0; x < stride; x++) {
        const a = x >= 4 ? data[row + x - 4]! : 0
        const b = y > 0 ? data[up + x]! : 0
        const c = x >= 4 && y > 0 ? data[up + x - 4]! : 0
        const predicted = kind === 0 ? 0 : kind === 1 ? a : kind === 2 ? b : kind === 3 ? (a + b) >> 1 : paeth(a, b, c)
        const value = (data[row + x]! - predicted) & 0xff
        line[x] = value
        sum += value < 128 ? value : 256 - value
      }
      if (sum < least) { least = sum; best = kind }
    }
    raw[y * (stride + 1)] = best
    raw.set(tries[best]!, y * (stride + 1) + 1)
  }
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header[8] = 8   // bits a channel
  header[9] = 6   // RGBA
  const parts = [new Uint8Array(SIGNATURE), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', new Uint8Array(0))]
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0))
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.length }
  return out
}
