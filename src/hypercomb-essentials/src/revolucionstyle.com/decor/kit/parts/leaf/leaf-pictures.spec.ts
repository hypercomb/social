// revolucionstyle.com/decor/kit/parts/leaf/leaf-pictures.spec.ts
//
// A leaf's pictures as they are fetched, held and let go, and how a leaf
// lies on a roll. The delivery and the decoder are stood in for by a few
// counters; the proof page (the leaf on a lit roll) shows them drawn. The
// page's own decoder (`liveLeafReads`) is held to what it asks of the
// browser: the cut, the size, and the map's numbers left as the file has them.

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  LEAF_AS_HELD, LeafMaps, cutOf, fitOf, layLeaf, leafLie, leafNearLie, leafTexture, liveLeafReads, skinTile,
  type LeafPicture, type LeafReads,
} from './leaf-pictures.js'
import type { Leaf, LeafNear } from './leaf-set.js'

const leaf = (id: string, own: Partial<Record<'colour' | 'normal' | 'surface', string>> = {}, more: Partial<Leaf> = {}): Leaf => ({
  colour: `sets/${own.colour ?? id}/colour.webp`,
  normal: `sets/${own.normal ?? id}/normal.webp`,
  surface: `sets/${own.surface ?? id}/surface.webp`,
  mm: [62.341, 194.09], texels: [1024, 3188], from: 'grown', licence: 'ours',
  ...more,
})

const MADURO = leaf('maduro', {}, { lap: [46.4, 0.71], skin: [1.15, 0.17, 0.22] })
const OILY = leaf('maduro-oily', { colour: 'maduro', normal: 'maduro', surface: 'maduro' }, { tint: [0.6, 0.6, 0.6], rougher: -0.1 })
const RUSTIC = leaf('maduro-rustic')
const HABANO = leaf('habano')

/** Readers that count what they are asked, and miss what they are told to. */
function reads(missing: Set<string> = new Set()) {
  const asked: string[] = [], decoded: string[] = [], cuts: number[] = [], widest: number[] = [], closed: string[] = []
  const made: LeafReads = {
    signature: name => (name.includes('unshipped') ? null : `sig(${name})`),
    bytes: async name => {
      asked.push(name)
      if (missing.has(name)) return null
      if (name.includes('throws')) throw new Error('the host fell over')
      // The bytes are stood in for by their name: no reader here opens them.
      return { name } as unknown as Blob
    },
    decode: async (blob, apron, most) => {
      const name = (blob as unknown as { name: string }).name
      decoded.push(name)
      cuts.push(apron)
      widest.push(most)
      return { width: 4, height: name.includes('skin') ? 8 : 12, name } as unknown as LeafPicture
    },
    texels: picture => new Uint8Array(picture.width * picture.height * 4).map((_, at) => (at < picture.width * picture.width * 4 ? 200 : 60)),
    close: picture => { closed.push((picture as unknown as { name: string }).name) },
  }
  return { made, asked, decoded, cuts, widest, closed }
}
const settle = async (): Promise<void> => { for (let i = 0; i < 12; i++) await Promise.resolve() }

describe('a leaf\'s pictures', () => {
  it('are its three maps, each asked for once', async () => {
    const { made, asked } = reads(), maps = new LeafMaps(made)
    const got = (await maps.pictures(MADURO))!
    expect((got.colour as unknown as { name: string }).name).toBe(MADURO.colour)
    expect((got.normal as unknown as { name: string }).name).toBe(MADURO.normal)
    expect((got.surface as unknown as { name: string }).name).toBe(MADURO.surface)
    expect(asked.sort()).toEqual([MADURO.colour, MADURO.normal, MADURO.surface].sort())
  })

  it('are cut to size: the same share of every map is its apron, and a leaf with none is cut nowhere', async () => {
    const wide = reads(), maps = new LeafMaps(wide.made)
    await maps.pictures({ ...MADURO, apron: 18 })
    expect(wide.cuts).toHaveLength(3)
    // 18 columns of a file 1060 wide; 9 of one 530 wide.
    for (const cut of wide.cuts) expect(cut).toBeCloseTo(18 / 1060, 12)
    const plain = reads()
    await new LeafMaps(plain.made).pictures(MADURO)
    expect(plain.cuts).toEqual([0, 0, 0])
  })

  it('a stop that is its answer in other numbers fetches and decodes nothing, while its answer is held', async () => {
    const { made, asked, decoded } = reads(), maps = new LeafMaps(made)
    const plain = await maps.pictures(MADURO), oily = await maps.pictures(OILY)
    expect(oily!.colour).toBe(plain!.colour)
    expect(oily!.surface).toBe(plain!.surface)
    expect(asked).toHaveLength(3)
    expect(decoded).toHaveLength(3)
  })

  it('are decoded no wider than the asker lays them: its colour by one width, its other two by another', async () => {
    const { made, widest, decoded } = reads(), maps = new LeafMaps(made)
    await maps.pictures(MADURO, { colour: 512, maps: 256 })
    expect(widest).toEqual([512, 256, 256])
    // Nothing asked: as the files are.
    const plain = reads()
    await new LeafMaps(plain.made).pictures(MADURO)
    expect(plain.widest).toEqual([0, 0, 0])
    // Another width is another picture: it is decoded again, never stretched.
    await maps.pictures(MADURO, { colour: 1024, maps: 256 })
    expect(decoded.filter(name => name === MADURO.colour)).toHaveLength(2)
    expect(decoded.filter(name => name === MADURO.normal)).toHaveLength(1)
  })

  it('two askers at once share one fetch', async () => {
    const { made, asked } = reads(), maps = new LeafMaps(made)
    const [a, b] = await Promise.all([maps.pictures(HABANO), maps.pictures(HABANO)])
    expect(a!.colour).toBe(b!.colour)
    expect(asked).toHaveLength(3)
  })

  it('all three or none: one map missing is no leaf, the two that came are closed, and it is asked for again', async () => {
    const missing = new Set([HABANO.normal])
    const { made, asked, closed } = reads(missing), maps = new LeafMaps(made)
    expect(await maps.pictures(HABANO)).toBeNull()
    expect(asked).toHaveLength(3)
    await settle()
    // Nobody holds half a leaf.
    expect(closed.sort()).toEqual([HABANO.colour, HABANO.surface].sort())
    expect(maps.bytes).toBe(0)
    expect(maps.count).toBe(0)
    missing.clear()
    expect(await maps.pictures(HABANO)).not.toBeNull()
    expect(asked).toHaveLength(6)
  })

  it('never rejects: a host that fails is a leaf that is not there', async () => {
    const { made } = reads(), maps = new LeafMaps(made)
    await expect(maps.pictures(leaf('throws'))).resolves.toBeNull()
    await expect(maps.pictures(leaf('unshipped'))).resolves.toBeNull()
  })

  it('a picture the package does not ship is not asked for', async () => {
    const { made, asked } = reads(), maps = new LeafMaps(made)
    expect(await maps.pictures({ ...MADURO, colour: 'unshipped/colour.webp' })).toBeNull()
    expect(asked).not.toContain('unshipped/colour.webp')
  })
})

describe('a leaf\'s pictures, held and let go', () => {
  const EACH = 4 * 12 * 4

  it('are held while their asker holds them, counted, and closed when it lets go', async () => {
    const { made, closed } = reads(), maps = new LeafMaps(made)
    const got = (await maps.pictures(MADURO))!
    expect(maps.bytes).toBe(3 * EACH)
    expect(maps.count).toBe(3)
    expect(closed).toEqual([])
    got.release!()
    await settle()
    expect(closed.sort()).toEqual([MADURO.colour, MADURO.normal, MADURO.surface].sort())
    expect(maps.bytes).toBe(0)
    expect(maps.count).toBe(0)
    // Let go twice is let go once.
    got.release!()
    await settle()
    expect(closed).toHaveLength(3)
  })

  it('nothing decoded outlives its askers: twenty leaves worn one after another leave none held', async () => {
    const { made, closed, decoded } = reads(), maps = new LeafMaps(made)
    let last = (await maps.pictures(MADURO))!
    for (let i = 0; i < 20; i++) {
      // As a cigar does: the next leaf is had before the last is let go.
      const next = (await maps.pictures([HABANO, RUSTIC, MADURO][i % 3]!))!
      last.release!()
      last = next
      await settle()
      expect(maps.count, `after change ${i}`).toBe(3)
      expect(maps.bytes, `after change ${i}`).toBe(3 * EACH)
    }
    // Taken off: nothing is held at all.
    last.release!()
    await settle()
    expect(maps.bytes).toBe(0)
    expect(maps.count).toBe(0)
    expect(closed).toHaveLength(decoded.length)
  })

  it('a picture two askers hold is closed when the last of them lets go, and not before', async () => {
    const { made, closed } = reads(), maps = new LeafMaps(made)
    const plain = (await maps.pictures(MADURO))!, oily = (await maps.pictures(OILY))!
    expect(maps.bytes).toBe(3 * EACH)
    plain.release!()
    await settle()
    expect(closed).toEqual([])
    // Still the other's: it may be drawn.
    expect(maps.count).toBe(3)
    oily.release!()
    await settle()
    expect(closed).toHaveLength(3)
  })

  it('let go, a leaf worn again is decoded again from its file: nothing is drawn from a closed picture', async () => {
    const { made, decoded } = reads(), maps = new LeafMaps(made)
    const first = (await maps.pictures(MADURO))!
    first.release!()
    await settle()
    const again = (await maps.pictures(MADURO))!
    expect(again.colour).not.toBe(first.colour)
    expect(decoded).toHaveLength(6)
  })

  it('let go while it is still on its way, a picture is closed as it comes and answered to nobody', async () => {
    const { made, closed } = reads()
    let come!: () => void
    const waiting = new Promise<void>(done => { come = done })
    const slow: LeafReads = { ...made, decode: async (blob, apron, most) => { await waiting; return made.decode(blob, apron, most) } }
    const maps = new LeafMaps(slow)
    const asking = maps.pictures(MADURO)
    await settle()
    // Its asker cannot let go what it has not been answered; a second asker comes and goes meanwhile.
    const other = maps.pictures(MADURO)
    come()
    const [one, two] = await Promise.all([asking, other])
    two!.release!()
    await settle()
    expect(closed).toEqual([])
    one!.release!()
    await settle()
    expect(closed).toHaveLength(3)
    expect(maps.count).toBe(0)
  })
})

describe('the page\'s own decoder', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  /** A browser that decodes: every call written down, and what it closed. */
  function browser(width: number, height: number) {
    const calls: unknown[][] = [], closed: unknown[] = []
    const bitmap = (w: number, h: number, of: string) => { const one = { width: w, height: h, of, close: () => { closed.push(one) } }; return one }
    vi.stubGlobal('createImageBitmap', async (...args: unknown[]) => {
      calls.push(args)
      if (args.length <= 2) return bitmap(width, height, 'whole')
      const options = args[5] as ImageBitmapOptions
      return bitmap(options.resizeWidth ?? (args[3] as number), options.resizeHeight ?? (args[4] as number), 'cut')
    })
    return { calls, closed }
  }
  const BLOB = {} as Blob

  it('cuts a file\'s apron off both sides: what is answered is the leaf alone, and the whole file is closed', async () => {
    const { calls, closed } = browser(1060, 3188)
    const picture = (await liveLeafReads.decode(BLOB, 18 / 1060, 0))!
    expect([picture.width, picture.height]).toEqual([1024, 3188])
    expect((picture as unknown as { of: string }).of).toBe('cut')
    expect(calls).toHaveLength(2)
    expect(calls[1]!.slice(1, 5)).toEqual([18, 0, 1024, 3188])
    // The file as it came is done with.
    expect(closed).toHaveLength(1)
    expect((closed[0] as { of: string }).of).toBe('whole')
    // A half-size map loses half as many columns: the same share.
    const half = browser(530, 1594)
    const small = (await liveLeafReads.decode(BLOB, 18 / 1060, 0))!
    expect([small.width, small.height]).toEqual([512, 1594])
    expect(half.calls[1]!.slice(1, 5)).toEqual([9, 0, 512, 1594])
  })

  it('reads a map as its file holds it, cut or not: no screen\'s colours are a map\'s numbers', async () => {
    expect(LEAF_AS_HELD).toEqual({ colorSpaceConversion: 'none' })
    const cut = browser(1060, 3188)
    await liveLeafReads.decode(BLOB, 18 / 1060, 512)
    expect(cut.calls[0]![1]).toMatchObject({ colorSpaceConversion: 'none' })
    expect(cut.calls[1]![5]).toMatchObject({ colorSpaceConversion: 'none' })
    const plain = browser(1024, 3188)
    await liveLeafReads.decode(BLOB, 0, 0)
    expect(plain.calls).toHaveLength(1)
    expect(plain.calls[0]![1]).toMatchObject({ colorSpaceConversion: 'none' })
  })

  it('a file with no apron, wanted as wide as it is, is answered as it came', async () => {
    const { calls, closed } = browser(1024, 3188)
    const picture = (await liveLeafReads.decode(BLOB, 0, 1024))!
    expect((picture as unknown as { of: string }).of).toBe('whole')
    expect(calls).toHaveLength(1)
    expect(closed).toEqual([])
  })

  it('brings a wider file down to the width it is wanted at, as tall in proportion, after the cut', async () => {
    const { calls } = browser(1060, 3188)
    const picture = (await liveLeafReads.decode(BLOB, 18 / 1060, 512))!
    expect([picture.width, picture.height]).toEqual([512, 1594])
    expect(calls[1]!.slice(1, 5)).toEqual([18, 0, 1024, 3188])
    expect(calls[1]![5]).toMatchObject({ resizeWidth: 512, resizeHeight: 1594, resizeQuality: 'high' })
    // One wanted wider than it is is never stretched.
    const narrow = browser(530, 1594)
    const kept = (await liveLeafReads.decode(BLOB, 18 / 1060, 2048))!
    expect([kept.width, kept.height]).toEqual([512, 1594])
    expect(narrow.calls[1]![5]).not.toHaveProperty('resizeWidth')
  })

  it('closes a picture nobody holds, and answers null where the browser decodes nothing', async () => {
    const closed = vi.fn()
    liveLeafReads.close({ width: 1, height: 1, close: closed } as unknown as LeafPicture)
    expect(closed).toHaveBeenCalledTimes(1)
    // A canvas has nothing to close.
    expect(() => liveLeafReads.close({ width: 1, height: 1 } as unknown as LeafPicture)).not.toThrow()
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('not a picture') })
    expect(await liveLeafReads.decode(BLOB, 0, 0)).toBeNull()
    vi.stubGlobal('createImageBitmap', undefined)
    expect(await liveLeafReads.decode(BLOB, 0, 0)).toBeNull()
  })

  it('the cut and the size, as numbers', () => {
    expect(cutOf(1060, 18 / 1060)).toBe(18)
    expect(cutOf(530, 18 / 1060)).toBe(9)
    expect(cutOf(1024, 0)).toBe(0)
    // A cut that would leave nothing is no cut.
    expect(cutOf(8, 0.5)).toBe(0)
    expect(fitOf(1024, 3188, 512)).toEqual({ width: 512, height: 1594 })
    expect(fitOf(1024, 3188, 768)).toEqual({ width: 768, height: 2391 })
    expect(fitOf(512, 1594, 1024)).toEqual({ width: 512, height: 1594 })
    expect(fitOf(512, 1594, 0)).toEqual({ width: 512, height: 1594 })
  })
})

describe('the grain finer than a texel', () => {
  const near: LeafNear = { tile: 'near/skin.webp', pxPerMm: 42.888 }

  it('is the tile\'s two halves side by side in one texel: red the brown, green the shine', async () => {
    const { made } = reads(), maps = new LeafMaps(made)
    const skin = (await maps.skin(near))!
    expect(skin.side).toBe(4)
    expect(skin.pxPerMm).toBe(42.888)
    expect(skin.bytes).toHaveLength(4 * 4 * 4)
    expect([...skin.bytes.slice(0, 4)]).toEqual([200, 60, 128, 255])
  })

  it('is one read for two askers at once, asked for again where it did not come, and not kept here', async () => {
    const missing = new Set([near.tile])
    const { made, asked, closed } = reads(missing), maps = new LeafMaps(made)
    expect(await maps.skin(near)).toBeNull()
    missing.clear()
    const [first, second] = await Promise.all([maps.skin(near), maps.skin(near)])
    expect(first).not.toBeNull()
    expect(second).toBe(first)
    expect(asked).toHaveLength(2)
    // The picture its bytes were read off is closed; the tile is its asker's to keep.
    expect(closed).toEqual([near.tile])
    expect(maps.bytes).toBe(0)
    expect(await maps.skin(near)).not.toBe(first)
    expect(asked).toHaveLength(3)
  })

  it('a set with no tile has none, and nothing is asked', async () => {
    const { made, asked } = reads(), maps = new LeafMaps(made)
    expect(await maps.skin({ tile: '', pxPerMm: 0 })).toBeNull()
    expect(await maps.skin({ tile: 'unshipped.webp', pxPerMm: 40 })).toBeNull()
    expect(asked).toEqual([])
  })

  it('a picture that is not twice as tall as wide is no tile', () => {
    expect(skinTile(new Uint8Array(4 * 4 * 4), 4, 4, 40)).toBeNull()
    expect(skinTile(new Uint8Array(4 * 8 * 4), 4, 8, 0)).toBeNull()
    expect(skinTile(new Uint8Array(7), 4, 8, 40)).toBeNull()
    expect(skinTile(new Uint8Array(4 * 8 * 4), 4, 8, 40)).not.toBeNull()
  })
})

describe('how a leaf lies on a roll', () => {
  const robusto = { around: Math.PI * (50 / 64) * 25.4, long: 124 }

  it('is to scale: the roll takes as much of the maps from the head as it is long', () => {
    const lie = leafLie(MADURO, robusto, 41)
    expect(lie.around).toBe(1)
    expect(lie.long).toBeCloseTo(124 / 194.09, 6)
    expect(lie.uv[3]).toBe(lie.long)
    expect(lie.uv[5]).toBe(0)
    expect(Math.abs(lie.uv[0])).toBe(1)
    expect(lie.uv[1]).toBe(0)
    expect(lie.uv[2]).toBe(0)
    // A longer cigar shows more of the same leaf, at the same size.
    expect(leafLie(MADURO, { ...robusto, long: 178 }, 41).long).toBeCloseTo(178 / 194.09, 6)
  })

  it('goes a whole number of times round, the nearest to true, so it closes', () => {
    expect(leafLie(MADURO, { around: 47.9, long: 124 }, 1).around).toBe(1) // a 38 ring
    expect(leafLie(MADURO, { around: 74.8, long: 124 }, 1).around).toBe(1) // a 60 ring
    expect(leafLie(MADURO, { around: 125, long: 124 }, 1).around).toBe(2)
    expect(leafLie(MADURO, { around: 4, long: 124 }, 1).around).toBe(1)
  })

  it('a set of another size lies as true: its own millimetres say how', () => {
    const strip = leaf('strip', {}, { mm: [40, 100], texels: [2048, 5120] })
    const lie = leafLie(strip, robusto, 41)
    expect(lie.around).toBe(2)
    expect(lie.long).toBeCloseTo(1.24, 6)
    // One millimetre of roll is one millimetre of leaf along it, whatever the set.
    expect(lie.long * strip.mm[1]).toBeCloseTo(leafLie(MADURO, robusto, 41).long * MADURO.mm[1], 6)
  })

  it('the entry\'s seed turns it and says which way it is wound: the same seed the same leaf', () => {
    const one = leafLie(MADURO, robusto, 41)
    expect(leafLie(MADURO, robusto, 41)).toEqual(one)
    const turns = new Set<number>(), ways = new Set<boolean>()
    for (let seed = 0; seed < 40; seed++) {
      const lie = leafLie(MADURO, robusto, seed)
      expect(lie.turn).toBeGreaterThanOrEqual(0)
      expect(lie.turn).toBeLessThan(1)
      turns.add(Math.round(lie.turn * 1000))
      ways.add(lie.mirror)
    }
    expect(turns.size).toBeGreaterThan(30)
    expect(ways.size).toBe(2)
    // A seed that is no number is the first seed.
    expect(leafLie(MADURO, robusto, Number.NaN)).toEqual(leafLie(MADURO, robusto, 0))
  })

  it('what is asked stands over the seed', () => {
    const lie = leafLie(MADURO, robusto, 41, { turn: 0.25, mirror: true })
    expect(lie.turn).toBe(0.25)
    expect(lie.mirror).toBe(true)
    expect(lie.uv).toEqual([-1, 0, 0, lie.long, 0.25, 0])
    expect(leafLie(MADURO, robusto, 41, { turn: 1.25, mirror: false }).turn).toBeCloseTo(0.25, 9)
  })

  it('says where the lap drawn in the maps lands on the roll', () => {
    const still = leafLie(MADURO, robusto, 41, { turn: 0, mirror: false })
    expect(still.lap!.atHead).toBeCloseTo(0.71, 9)
    expect(still.lap!.turnsPerMm).toBeCloseTo(-1 / 46.4, 9)
    // Turned a quarter, its edge is a quarter further back.
    expect(leafLie(MADURO, robusto, 41, { turn: 0.25, mirror: false }).lap!.atHead).toBeCloseTo(0.46, 9)
    // Wound the other way, it winds the other way.
    const other = leafLie(MADURO, robusto, 41, { turn: 0, mirror: true })
    expect(other.lap!.turnsPerMm).toBeCloseTo(1 / 46.4, 9)
    expect(other.lap!.atHead).toBeCloseTo(0.29, 9)
    // A row that says nothing of its lap: null.
    expect(leafLie(HABANO, robusto, 41).lap).toBeNull()
  })
})

describe('a map laid on the wearer\'s canvas', () => {
  /** A brush that writes down what it was asked. */
  function brush() {
    const calls: unknown[][] = []
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (kept, word: string) => (word in kept ? kept[word] : (...args: unknown[]) => { calls.push([word, ...args]) }),
      set: (kept, word: string, value) => { kept[word] = value; calls.push(['set', word, value]); return true },
    })
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
  }
  const picture = { width: 1024, height: 3188 } as unknown as LeafPicture
  const robusto = { around: 62.341, long: 124 }

  it('covers the canvas once round, with as many rows as the roll is long', () => {
    const { ctx, calls } = brush()
    layLeaf(ctx, picture, leafLie(MADURO, robusto, 1, { turn: 0, mirror: false }), 512, 1018)
    const drawn = calls.filter(call => call[0] === 'drawImage')
    expect(drawn).toHaveLength(1)
    const [, , sx, sy, sw, sh, dx, dy, dw, dh] = drawn[0]!
    expect([sx, sy, sw]).toEqual([0, 0, 1024])
    expect(sh as number).toBeCloseTo(3188 * (124 / 194.09), 6)
    expect([Math.abs(dx as number), dy, dw, dh]).toEqual([0, 0, 512, 1018])
  })

  it('turned, it is drawn twice so the canvas is whole across its seam', () => {
    const { ctx, calls } = brush()
    layLeaf(ctx, picture, leafLie(MADURO, robusto, 1, { turn: 0.25, mirror: false }), 512, 1018)
    const xs = calls.filter(call => call[0] === 'drawImage').map(call => call[6])
    expect(xs).toEqual([-128, 384])
  })

  it('wound the other way it is mirrored, and a normal map\'s red is turned with it', () => {
    const colour = brush()
    layLeaf(colour.ctx, picture, leafLie(MADURO, robusto, 1, { turn: 0, mirror: true }), 512, 1018, 'colour')
    expect(colour.calls.some(call => call[0] === 'scale' && call[1] === -1 && call[2] === 1)).toBe(true)
    expect(colour.calls.some(call => call[0] === 'fillRect')).toBe(false)

    const normal = brush()
    layLeaf(normal.ctx, picture, leafLie(MADURO, robusto, 1, { turn: 0, mirror: true }), 512, 1018, 'normal')
    expect(normal.calls.some(call => call[0] === 'set' && call[1] === 'globalCompositeOperation' && call[2] === 'difference')).toBe(true)
    expect(normal.calls.filter(call => call[0] === 'fillRect')).toEqual([['fillRect', 0, 0, 512, 1018]])

    const plain = brush()
    layLeaf(plain.ctx, picture, leafLie(MADURO, robusto, 1, { turn: 0, mirror: false }), 512, 1018, 'normal')
    expect(plain.calls.some(call => call[0] === 'fillRect')).toBe(false)
  })

  it('a roll longer than the maps wears them again below', () => {
    const { ctx, calls } = brush()
    layLeaf(ctx, picture, leafLie(MADURO, { around: 62.341, long: 388.18 }, 1, { turn: 0, mirror: false }), 512, 2000)
    const drawn = calls.filter(call => call[0] === 'drawImage')
    expect(drawn.map(call => call[7])).toEqual([0, 1000])
    expect(drawn.every(call => call[5] === 3188)).toBe(true)
  })
})

describe('how the grain lies over a worn leaf', () => {
  const skin = { side: 1024, pxPerMm: 42.888 }
  const robusto = { around: 62.341, long: 124 }

  it('goes a whole number of times round the roll, at its true size on the leaf', () => {
    const lie = leafLie(MADURO, robusto, 41)
    const near = leafNearLie(MADURO, skin, robusto, lie, 41)
    const tile = 1024 / 42.888 / 1.15
    expect(near.repeat[0]).toBe(Math.round(62.341 / tile))
    expect(near.repeat[1]).toBeCloseTo(194.09 / tile, 6)
    expect(near.grain).toBe(0.17)
    expect(near.glint).toBe(0.22)
    for (const part of near.shift) {
      expect(part).toBeGreaterThanOrEqual(0)
      expect(part).toBeLessThan(1)
    }
    expect(leafNearLie(MADURO, skin, robusto, lie, 41)).toEqual(near)
  })

  it('a finer skin repeats more often; a thin roll never less than once', () => {
    const fine = leaf('claro', {}, { skin: [1.7, 0.06, 0.16] })
    expect(leafNearLie(fine, skin, robusto, leafLie(fine, robusto, 1), 1).repeat[0]).toBeGreaterThan(leafNearLie(MADURO, skin, robusto, leafLie(MADURO, robusto, 1), 1).repeat[0])
    expect(leafNearLie(MADURO, skin, { around: 5, long: 20 }, null, 1).repeat[0]).toBe(1)
  })

  it('over maps that go twice round, half as often a map; over the wearer\'s own canvas, by the roll', () => {
    const wide = { around: 125, long: 124 }
    const lie = leafLie(MADURO, wide, 1)
    expect(lie.around).toBe(2)
    const worn = leafNearLie(MADURO, skin, wide, lie, 1), laid = leafNearLie(MADURO, skin, wide, null, 1)
    expect(worn.repeat[0] * 2).toBe(laid.repeat[0])
    expect(Number.isInteger(laid.repeat[0])).toBe(true)
    expect(laid.repeat[1]).toBeCloseTo(124 / (1024 / 42.888 / 1.15), 6)
  })

  it('a leaf whose row says nothing of its skin has no grain', () => {
    const near = leafNearLie(HABANO, skin, robusto, null, 1)
    expect(near.grain).toBe(0)
    expect(near.glint).toBe(0)
    expect(near.repeat[0]).toBeGreaterThanOrEqual(1)
  })
})

describe('a map as a texture', () => {
  class Texture { constructor(readonly options: { source: { options: Record<string, unknown> } }) {} }
  class ImageSource { constructor(readonly options: Record<string, unknown>) {} }
  const lent = { pixi: { Texture, ImageSource } } as unknown as Parameters<typeof leafTexture>[0]

  it('is the picture as it came: repeating, smoothed, with smaller copies', () => {
    const picture = { width: 1024, height: 3188 } as unknown as LeafPicture
    const made = leafTexture(lent, picture) as unknown as Texture
    expect(made.options.source.options).toEqual({
      resource: picture, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8, addressMode: 'repeat',
    })
    expect((leafTexture(lent, picture, { anisotropy: 2 }) as unknown as Texture).options.source.options['maxAnisotropy']).toBe(2)
  })
})
