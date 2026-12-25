// revolucionstyle.com/decor/kit/parts/drawn/leaf-maps.spec.ts
//
// A SHIPPED LEAF AS THE DRAWING ROOM OPENS IT: without its apron, its three
// maps on one grid, never wider than its colour was grown, a stop's numbers
// on it. The page's own decoder is held to what it asks of the browser.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { KEPT_LEAVES, OpenedLeaves, ROW_LEAF_TEXELS, liveLeafMapReads, type LeafMapReads, type LeafTexels } from './leaf-maps.js'
import { readLeafSet, type Leaf } from '../leaf/leaf-set.js'
import RECORD from '../leaf/leaf-set.json'

const SET = readLeafSet(RECORD, name => `sig:${name}`)
const leaf = (id: string): Leaf => SET.leaves[id]!

/** Hands that write down what they are asked, and answer a flat picture of the width asked. */
function hands(missing: ReadonlySet<string> = new Set()) {
  const asked: { name: string; width: number; apron: number }[] = []
  const reads: LeafMapReads = {
    read: async name => (missing.has(name) ? null : ({ name } as unknown as Blob)),
    texels: async (bytes, width, apron) => {
      asked.push({ name: (bytes as unknown as { name: string }).name, width, apron })
      const high = Math.round(width * 3)
      return { width, height: high, data: new Uint8ClampedArray(width * high * 4).fill(128) } satisfies LeafTexels
    },
  }
  return { reads, asked }
}

describe('a shipped leaf, opened', () => {
  it('is read without its apron: every map is asked for with the share of it that repeats its other side', async () => {
    const { reads, asked } = hands()
    const opened = await new OpenedLeaves(reads).open(leaf('maduro'))
    expect(opened).not.toBeNull()
    expect(asked.map(one => one.name)).toEqual([leaf('maduro').colour, leaf('maduro').normal, leaf('maduro').surface])
    // 18 columns of 1060 at each side, and the same share of a half-size map.
    for (const one of asked) expect(one.apron).toBeCloseTo(18 / 1060, 12)
    expect(asked[0]!.apron).toBeGreaterThan(0)
  })

  it('brings its three maps to one grid: its colour\'s width, no wider than it was grown, the half-size maps with it', async () => {
    const small = hands()
    await new OpenedLeaves(small.reads).open(leaf('maduro'))
    expect(small.asked.map(one => one.width)).toEqual([ROW_LEAF_TEXELS, ROW_LEAF_TEXELS, ROW_LEAF_TEXELS])
    // The stills are baked at the leaf's own size: its normal and its surface, shipped at half that, come to the same grid.
    const baked = hands()
    const opened = await new OpenedLeaves(baked.reads).open(leaf('maduro'), 1024)
    expect(baked.asked.map(one => one.width)).toEqual([1024, 1024, 1024])
    expect(opened!.levels[0]!.W).toBe(1024)
    // Asked wider than it was grown, it is opened as it was grown.
    const wide = hands()
    await new OpenedLeaves(wide.reads).open(leaf('maduro'), 4096)
    expect(wide.asked.map(one => one.width)).toEqual([1024, 1024, 1024])
  })

  it('covers what its row says: once round a ring of fifty, its own length, a stop\'s numbers on it', async () => {
    const { reads } = hands()
    const leaves = new OpenedLeaves(reads)
    const plain = (await leaves.open(leaf('maduro')))!
    expect(plain.lengthMm).toBeCloseTo(194.09, 6)
    expect(plain.roundMm).toBeCloseTo(62.341, 3)
    const oily = (await leaves.open(leaf('maduro-oily')))!
    // The same maps under other numbers: darker, in linear light.
    const tint = leaf('maduro-oily').tint!
    expect(oily.levels[0]!.d[0]! / plain.levels[0]!.d[0]!).toBeCloseTo(tint[0], 4)
    expect(oily.levels[0]!.d[1]! / plain.levels[0]!.d[1]!).toBeCloseTo(tint[1], 4)
  })

  it('is none where a map is missing or the set has no such leaf, and is asked for afresh', async () => {
    const missing = new Set([leaf('habano').normal])
    const { reads } = hands(missing)
    const leaves = new OpenedLeaves(reads)
    expect(await leaves.open(leaf('habano'))).toBeNull()
    missing.clear()
    await Promise.resolve()
    expect(await leaves.open(leaf('habano'))).not.toBeNull()
  })

  it('keeps the last few opened, and one asked for again is not opened again', async () => {
    const { reads, asked } = hands()
    const leaves = new OpenedLeaves(reads)
    const first = await leaves.open(leaf('maduro'))
    expect(await leaves.open(leaf('maduro'))).toBe(first)
    expect(asked).toHaveLength(3)
    for (const id of ['claro', 'habano', 'oscuro', 'sumatra'].slice(0, KEPT_LEAVES)) await leaves.open(leaf(id))
    await leaves.open(leaf('maduro'))
    expect(asked).toHaveLength(3 * (KEPT_LEAVES + 2))
  })
})

describe('the drawing room\'s own decoder', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  /** A browser that decodes a file `width` by `height`, and a canvas that writes down what is drawn on it. */
  function browser(width: number, height: number) {
    const decoded: unknown[][] = [], drawn: unknown[][] = [], sizes: number[][] = []
    let closed = 0
    vi.stubGlobal('createImageBitmap', async (...args: unknown[]) => { decoded.push(args); return { width, height, close: () => { closed++ } } })
    const canvas = {
      width: 0, height: 0,
      getContext: () => ({
        drawImage: (...args: unknown[]) => { drawn.push(args.slice(1)); sizes.push([canvas.width, canvas.height]) },
        getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      }),
    }
    vi.spyOn(document, 'createElement').mockImplementation((() => canvas) as never)
    return { decoded, drawn, sizes, closed: () => closed }
  }

  it('cuts the apron off both sides and lays what is left as wide as asked', async () => {
    const { decoded, drawn, sizes, closed } = browser(1060, 3188)
    const texels = (await liveLeafMapReads.texels({} as Blob, 256, 18 / 1060))!
    expect([texels.width, texels.height]).toEqual([256, 797])
    // From the file: 18 columns in, 1024 wide, all its rows. Onto the canvas: the whole of it.
    expect(drawn).toEqual([[18, 0, 1024, 3188, 0, 0, 256, 797]])
    expect(sizes).toEqual([[256, 797]])
    // Read as the file holds it, and let go.
    expect(decoded[0]![1]).toMatchObject({ colorSpaceConversion: 'none' })
    expect(closed()).toBe(1)
  })

  it('brings a half-size map up to the grid its colour is on, the same share of it cut', async () => {
    const { drawn } = browser(530, 1594)
    const texels = (await liveLeafMapReads.texels({} as Blob, 1024, 18 / 1060))!
    expect([texels.width, texels.height]).toEqual([1024, 3188])
    expect(drawn).toEqual([[9, 0, 512, 1594, 0, 0, 1024, 3188]])
  })

  it('a map with no apron is laid whole', async () => {
    const { drawn } = browser(1024, 3188)
    await liveLeafMapReads.texels({} as Blob, 256, 0)
    expect(drawn).toEqual([[0, 0, 1024, 3188, 0, 0, 256, 797]])
  })

  it('is no picture where the browser decodes nothing', async () => {
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('not a picture') })
    expect(await liveLeafMapReads.texels({} as Blob, 256, 0)).toBeNull()
    vi.stubGlobal('createImageBitmap', undefined)
    expect(await liveLeafMapReads.texels({} as Blob, 256, 0)).toBeNull()
  })
})
