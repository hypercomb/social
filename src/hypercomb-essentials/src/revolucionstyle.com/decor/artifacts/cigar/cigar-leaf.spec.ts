// revolucionstyle.com/decor/artifacts/cigar/cigar-leaf.spec.ts
//
// The leaf the cigar wears, as numbers: which leaf it has and when, how it
// lies on one entry's roll (the same on every opening, another for another
// entry), how large it is laid, and what it is worn with.

import { describe, expect, it } from 'vitest'
import { readLeafSet, type Leaf, type LeafSet } from '../../kit/parts/leaf/leaf-set.js'
import type { LeafPictures, LeafPicturesAsk, LeafSkin } from '../../kit/parts/leaf/leaf-pictures.js'
import RECORD from '../../kit/parts/leaf/leaf-set.json'
import { pictureBytes } from '../../look/materials.js'
import TUNING from '../../../journal/choices/choice-tuning.json'
import {
  CigarLeaves, LEAF_CARD, LEAF_GRAIN, LEAF_HELD, LEAF_LOOK_PLAIN, LEAF_SHEEN, LOOK_NEAR, LeafEase, cigarLeafLie, easeLook, lapOf, layWorn, leafCard, leafLook, leafMapsKey, leafOneSize, leafRollOf, sameLook, skinWithin,
  type CigarLeafReads, type LeafLook,
} from './cigar-leaf.js'
import { cigarMeasure, bodyProfile, CIGAR_VITOLAS } from './cigar-shapes.js'
import TABLE from './cigar-told.json'

/** The set the package ships, every file taken as shipped. */
const SET: LeafSet = readLeafSet(RECORD, name => `sig:${name}`)
const leaf = (id: string): Leaf => SET.leaves[id]!
const picture = (width: number, height: number) => ({ width, height }) as never
const PICTURES: LeafPictures = { colour: picture(1024, 3188), normal: picture(512, 1594), surface: picture(512, 1594) }
const SKIN: LeafSkin = { side: 1024, bytes: new Uint8Array(4), pxPerMm: 42.888 }
const MB = 1024 * 1024

/** Readers that answer when they are told to. */
function reads(over: Partial<CigarLeafReads> = {}) {
  const asked: string[] = []
  const waiting = new Map<string, (pictures: LeafPictures | null) => void>()
  const one: CigarLeafReads = {
    set: async () => SET,
    pictures: row => new Promise(done => { asked.push(row.colour); waiting.set(row.colour, done) }),
    skin: async () => SKIN,
    signature: name => `sig:${name}`,
    ...over,
  }
  return { one, asked, come: (id: string, pictures: LeafPictures | null = PICTURES) => waiting.get(leaf(id).colour)?.(pictures) }
}
const settle = async (): Promise<void> => { for (let i = 0; i < 12; i++) await Promise.resolve() }

/** A canvas that writes down what is drawn on it. */
function recording() {
  const drawn: number[][] = [], said: string[] = []
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (kept, key) => (key in kept ? kept[key] : (...args: unknown[]) => {
      if (key === 'drawImage') drawn.push(args.slice(1) as number[])
      else said.push(`${String(key)}(${args.join(',')})`)
    }),
    set: (kept, key, value) => { kept[key] = value; said.push(`${String(key)}=${String(value)}`); return true },
  })
  return { ctx: ctx as never, drawn, said }
}

/** Readers whose pictures are counted: what is at hand, what was let go, and at what width each was asked. */
function counted() {
  const atHand = new Set<LeafPictures>(), widths: number[] = []
  let made = 0
  const one: CigarLeafReads = {
    set: async () => SET,
    pictures: async (_row, ask: LeafPicturesAsk = {}) => {
      made++
      widths.push(ask.colour ?? 0)
      const wide = ask.colour || 1024
      const got: LeafPictures = {
        colour: picture(wide, Math.round(3188 * (wide / 1024))), normal: picture(512, 1594), surface: picture(512, 1594),
        release: () => { atHand.delete(got) },
      }
      atHand.add(got)
      return got
    },
    skin: async () => SKIN,
    signature: name => `sig:${name}`,
  }
  return { one, atHand, widths, made: () => made }
}

describe('what it holds of a leaf\'s decoded maps', () => {
  const AT_512 = (512 * 1594 + 512 * 1594 * 2) * 4

  it('lets the last leaf\'s maps go the moment another is had: one leaf\'s worth, however many are worn in turn', async () => {
    const { one, atHand } = counted()
    const leaves = new CigarLeaves(undefined, one, () => ({ colour: 512, maps: 512 }))
    for (let i = 0; i < 20; i++) {
      leaves.want(['maduro', 'claro', 'oscuro', 'habano'][i % 4]!)
      await settle()
      expect(atHand.size, `after leaf ${i}`).toBe(1)
      expect(leaves.bytes, `after leaf ${i}`).toBe(AT_512)
    }
  })

  it('counts what is at hand, and nothing once it is spared: the leaf is still the one had', async () => {
    const { one, atHand } = counted()
    const leaves = new CigarLeaves(undefined, one, () => ({ colour: 512, maps: 512 }))
    expect(leaves.bytes).toBe(0)
    leaves.want('maduro'); await settle()
    expect(leaves.bytes).toBe(AT_512)
    expect(leaves.held).toBe(true)
    leaves.spare()
    expect(atHand.size).toBe(0)
    expect(leaves.bytes).toBe(0)
    expect(leaves.had?.id).toBe('maduro')
    expect(leaves.had?.pictures).toBeNull()
    expect(leaves.held).toBe(false)
    // Spared twice is spared once.
    leaves.spare()
    expect(leaves.had?.id).toBe('maduro')
  })

  it('asks for them again to lay it anew, once, and tells when they are at hand', async () => {
    const { one, atHand, made } = counted()
    let told = 0
    const leaves = new CigarLeaves(() => { told++ }, one, () => ({ colour: 512, maps: 512 }))
    leaves.want('maduro'); await settle()
    leaves.spare()
    const before = told
    leaves.hold(); leaves.hold(); leaves.hold()
    await settle()
    expect(made()).toBe(2)
    expect(leaves.held).toBe(true)
    expect(atHand.size).toBe(1)
    expect(told).toBe(before + 1)
    // At hand already: nothing is asked.
    leaves.hold(); await settle()
    expect(made()).toBe(2)
  })

  it('asks no wider than they are laid now, and wider when they are to be laid wider', async () => {
    const { one, atHand, widths } = counted()
    let wide = 512
    const leaves = new CigarLeaves(undefined, one, () => ({ colour: wide, maps: 512 }))
    leaves.want('maduro'); await settle()
    expect(widths).toEqual([512])
    expect(leaves.held).toBe(true)
    // Near, it is laid twice as fine: what is at hand is too narrow.
    wide = 1024
    expect(leaves.held).toBe(false)
    leaves.hold(); await settle()
    expect(widths).toEqual([512, 1024])
    expect(leaves.held).toBe(true)
    // The narrower ones were let go as the wider came.
    expect(atHand.size).toBe(1)
    expect(leaves.bytes).toBe((1024 * 3188 + 512 * 1594 * 2) * 4)
    // Back to small: wider than wanted is wide enough.
    wide = 512
    expect(leaves.held).toBe(true)
  })

  it('lets go what comes for a leaf no longer wanted, what comes after it is gone, and all of it when none is wanted', async () => {
    const { one, atHand } = counted()
    const leaves = new CigarLeaves(undefined, one, () => ({ colour: 512, maps: 512 }))
    leaves.want('maduro')
    leaves.want('claro')
    await settle()
    expect(leaves.had?.id).toBe('claro')
    expect(atHand.size).toBe(1)
    leaves.want('')
    expect(atHand.size).toBe(0)
    expect(leaves.bytes).toBe(0)
    leaves.want('habano')
    leaves.dispose()
    await settle()
    expect(atHand.size).toBe(0)
    // Asked again as it goes: what comes is nobody's.
    const late = new CigarLeaves(undefined, one, () => ({ colour: 512, maps: 512 }))
    late.want('maduro'); await settle()
    late.spare(); late.hold(); late.dispose()
    await settle()
    expect(atHand.size).toBe(0)
  })

  it('a leaf whose maps do not come again is none: the painter draws it', async () => {
    let come = true
    const { one } = counted()
    const leaves = new CigarLeaves(undefined, { ...one, pictures: async (row, ask) => (come ? one.pictures(row, ask) : null) }, () => ({ colour: 512 }))
    leaves.want('maduro'); await settle()
    leaves.spare()
    come = false
    leaves.hold(); await settle()
    expect(leaves.had).toBeNull()
  })

  it('keeps the grain only as wide as it is worn, counts it, and lets it go', async () => {
    const whole: LeafSkin = { side: 4, bytes: new Uint8Array(4 * 4 * 4).fill(200), pxPerMm: 40 }
    const { one } = counted()
    const leaves = new CigarLeaves(undefined, { ...one, skin: async () => whole }, () => ({}))
    leaves.want('maduro'); await settle()
    const got0 = leaves.bytes
    expect(leaves.skin(2)).toBeNull()
    await settle()
    const tile = leaves.skin(2)!
    expect(tile.side).toBe(2)
    expect(tile.bytes.byteLength).toBe(2 * 2 * 4)
    // The tile as it is worn is what is held: not the wider one it was read from.
    expect(leaves.bytes - got0).toBe(2 * 2 * 4)
    leaves.spareSkin()
    expect(leaves.bytes).toBe(got0)
    expect(leaves.skin(2)).toBeNull()
  })

  it('holds a leaf\'s decoded maps a second past their laying, no longer', () => {
    expect(LEAF_HELD).toBeGreaterThan(0)
    expect(LEAF_HELD).toBeLessThanOrEqual(1)
  })
})

describe('the numbers a worn leaf has, at rest', () => {
  const A: LeafLook = { tint: [1, 1, 1], rougher: 0, shine: 0.4, grain: 0.1, glint: 0.2 }
  const B: LeafLook = { tint: [0.8, 0.9, 1.1], rougher: 0.1, shine: 0.8, grain: 0.2, glint: 0.3 }

  it('moves toward what is told and comes to rest ON it, in under a second at the rate it is followed', () => {
    const ease = new LeafEase()
    ease.have(A)
    expect(ease.step(A, 0.2)).toBe(false)
    let frames = 0
    while (ease.step(B, 1 - Math.exp(-14 / 60)) && frames < 600) frames++
    expect(frames).toBeGreaterThan(5)
    expect(frames).toBeLessThan(60)
    // At rest it IS what is told, not a hair off it.
    expect(ease.now).toBe(B)
  })

  it('at rest it works nothing out and makes nothing: the same aim, or one of the same numbers, moves nothing', () => {
    const ease = new LeafEase()
    ease.have(B)
    const at = ease.now
    for (let i = 0; i < 100; i++) expect(ease.step(B, 0.2)).toBe(false)
    // Another object of the same numbers is the same aim.
    expect(ease.step({ ...B, tint: [...B.tint] as [number, number, number] }, 0.2)).toBe(false)
    expect(ease.now).toBe(at)
    // Nothing told: as it stands.
    expect(ease.step(null, 0.2)).toBe(false)
    expect(ease.now).toBe(at)
  })

  it('another aim moves it again; told all the way, it is there at once', () => {
    const ease = new LeafEase()
    ease.have(A)
    expect(ease.step(B, 0.5)).toBe(true)
    expect(ease.now.shine).toBeCloseTo(0.6, 9)
    expect(ease.step(A, 1)).toBe(true)
    expect(ease.now).toBe(A)
    expect(ease.step(A, 0.5)).toBe(false)
  })

  it('two looks are one where no number is further apart than the eye tells', () => {
    expect(sameLook(A, { ...A, shine: A.shine + LOOK_NEAR / 2 })).toBe(true)
    expect(sameLook(A, { ...A, shine: A.shine + LOOK_NEAR * 2 })).toBe(false)
    expect(sameLook(A, { ...A, tint: [1, 1, 1 + LOOK_NEAR * 2] })).toBe(false)
    expect(sameLook(A, A, 0)).toBe(true)
    expect(easeLook(A, B, 0)).toEqual(A)
    expect(LEAF_LOOK_PLAIN.grain).toBe(0)
  })
})

describe('the leaves it asks for', () => {
  it('has none until its maps have come, then that one', async () => {
    const { one, asked, come } = reads()
    let told = 0
    const leaves = new CigarLeaves(() => { told++ }, one)
    expect(leaves.had).toBeNull()
    leaves.want('maduro')
    await settle()
    expect(leaves.had).toBeNull()
    expect(asked).toEqual([leaf('maduro').colour])
    // Its row is known before its maps are.
    expect(leaves.row('maduro-oily')?.tint).toEqual(leaf('maduro-oily').tint)
    come('maduro')
    await settle()
    expect(leaves.had?.id).toBe('maduro')
    expect(leaves.had?.pictures).toBe(PICTURES)
    expect(leaves.held).toBe(true)
    expect(leaves.had?.maps).toBe(leafMapsKey(leaf('maduro'), name => `sig:${name}`))
    expect(told).toBeGreaterThan(0)
  })

  it('keeps the last one had while another is on its way, and the newest asked for wins', async () => {
    const { one, come } = reads()
    const leaves = new CigarLeaves(undefined, one)
    expect(leaves.pending).toBe(false)
    leaves.want('maduro'); await settle()
    expect(leaves.pending).toBe(true)
    come('maduro'); await settle()
    expect(leaves.pending).toBe(false)
    leaves.want('claro'); await settle()
    expect(leaves.had?.id).toBe('maduro')
    expect(leaves.pending).toBe(true)
    leaves.want('oscuro'); await settle()
    // The one no longer wanted comes: it is nobody's, and the one wanted is still on its way.
    come('claro'); await settle()
    expect(leaves.had?.id).toBe('maduro')
    expect(leaves.pending).toBe(true)
    come('oscuro'); await settle()
    expect(leaves.had?.id).toBe('oscuro')
    expect(leaves.pending).toBe(false)
  })

  it('is on its way no longer once it is known not to be had, once none is wanted, or once it is gone', async () => {
    const { one, come } = reads()
    const leaves = new CigarLeaves(undefined, one)
    leaves.want('habano'); await settle()
    come('habano', null); await settle()
    expect(leaves.pending).toBe(false)
    leaves.want('no-such-leaf'); await settle()
    expect(leaves.pending).toBe(false)
    leaves.want('maduro'); await settle()
    expect(leaves.pending).toBe(true)
    leaves.want('')
    expect(leaves.pending).toBe(false)
    leaves.want('claro'); await settle()
    leaves.dispose()
    expect(leaves.pending).toBe(false)
  })

  it('has none at once when none is wanted, and none where a leaf does not come or the set holds none', async () => {
    const { one, come } = reads()
    const leaves = new CigarLeaves(undefined, one)
    leaves.want('maduro'); await settle(); come('maduro'); await settle()
    leaves.want('')
    expect(leaves.had).toBeNull()
    leaves.want('habano'); await settle(); come('habano', null); await settle()
    expect(leaves.had).toBeNull()
    leaves.want('no-such-leaf'); await settle()
    expect(leaves.had).toBeNull()
    // The readers failing is no leaf either: it is painted.
    const failing = new CigarLeaves(undefined, { ...one, set: async () => { throw new Error('gone') } })
    failing.want('maduro'); await settle()
    expect(failing.had).toBeNull()
  })

  it('is the same maps for a stop that only moves numbers, and other maps for a stop with its own', () => {
    const key = (id: string): string => leafMapsKey(leaf(id), name => `sig:${name}`)
    expect(key('maduro-oily')).toBe(key('maduro'))
    expect(key('maduro-mellow')).toBe(key('maduro'))
    expect(key('maduro-rustic')).not.toBe(key('maduro'))
    expect(key('claro')).not.toBe(key('maduro'))
  })

  it('asks for the grain once, again after a miss, and for nothing once it is let go', async () => {
    let asks = 0, answer: LeafSkin | null = null
    const { one } = reads({ skin: async () => { asks++; return answer } })
    const leaves = new CigarLeaves(undefined, one)
    // Before the set is known there is no grain to ask for.
    expect(leaves.skin()).toBeNull()
    expect(asks).toBe(0)
    leaves.want('maduro'); await settle()
    expect(leaves.skin()).toBeNull()
    expect(leaves.skin()).toBeNull()
    await settle()
    expect(asks).toBe(1)
    answer = SKIN
    expect(leaves.skin()).toBeNull()
    await settle()
    expect(asks).toBe(2)
    expect(leaves.skin()).toBe(SKIN)
    expect(leaves.skin()).toBe(SKIN)
    expect(asks).toBe(2)
    leaves.dispose()
    expect(leaves.had).toBeNull()
    expect(leaves.skin()).toBeNull()
    leaves.want('claro'); await settle()
    expect(leaves.wanted).toBe('maduro')
  })
})

describe('how it lies on one entry\'s roll', () => {
  const roll = leafRollOf(0.992, 9.1)

  it('measures the roll in millimetres', () => {
    expect(roll.around).toBeCloseTo(2 * Math.PI * 9.92, 6)
    expect(roll.long).toBeCloseTo(91, 6)
  })

  it('is the same for the same entry, on every opening', () => {
    const a = cigarLeafLie(leaf('maduro'), roll, 123456, 0.3), b = cigarLeafLie(leaf('maduro'), roll, 123456, 0.3)
    expect(a).toEqual(b)
  })

  it('turns the leaf, moves it along and winds it either way, by the entry', () => {
    const lies = Array.from({ length: 40 }, (_, i) => cigarLeafLie(leaf('maduro'), roll, 1000 + i * 7919, 0.3))
    expect(new Set(lies.map(lie => lie.lie.turn.toFixed(3))).size).toBeGreaterThan(30)
    expect(new Set(lies.map(lie => lie.along.toFixed(3))).size).toBeGreaterThan(30)
    expect(new Set(lies.map(lie => lie.lie.mirror)).size).toBe(2)
    for (const lie of lies) {
      // The part taken never runs past the maps' end.
      expect(lie.along).toBeGreaterThanOrEqual(0)
      expect(lie.along + lie.long).toBeLessThanOrEqual(1 + 1e-9)
      expect(lie.long).toBeCloseTo(91 / 194.09, 6)
      expect(lie.lie.around).toBe(1)
    }
    // How far it is moved along is its own chance, not the turn's.
    expect(lies.some(lie => Math.abs(lie.along / (1 - lie.long) - lie.lie.turn) > 0.2)).toBe(true)
  })

  it('has nowhere to move on a roll as long as its maps, and keeps the splice on the roll', () => {
    const long = cigarLeafLie(leaf('maduro'), leafRollOf(0.992, 30), 99, 0.3)
    expect(long.long).toBe(1)
    expect(long.along).toBe(0)
    expect(cigarLeafLie(leaf('maduro'), roll, 99, -4).splice).toBe(0)
    expect(cigarLeafLie(leaf('maduro'), roll, 99, 7).splice).toBe(1)
    expect(cigarLeafLie(leaf('maduro'), roll, 99, Number.NaN).splice).toBe(0)
  })

  it('winds the roll\'s own lap along the one the maps draw: the head\'s first, then the part moved along', () => {
    for (const seed of [5, 6, 7, 8, 9, 10, 11, 12]) {
      const lie = cigarLeafLie(leaf('maduro'), roll, seed, 0.3), lap = lapOf(leaf('maduro'), roll, lie)!
      const drawn = lie.lie.lap!
      expect(lap.way).toBe(lie.lie.mirror ? 1 : -1)
      expect(lap.at(0)).toBeCloseTo(drawn.atHead, 9)
      // A turn for every 46.4 mm of leaf, before the splice and after it.
      expect(Math.abs(lap.at(0.2) - lap.at(0.1))).toBeCloseTo(9.1 / 46.4, 6)
      expect(Math.abs(lap.at(0.9) - lap.at(0.8))).toBeCloseTo(9.1 / 46.4, 6)
      // Past the splice it is the lap of the rows the seed moved to.
      const moved = lie.along * 194.09
      expect(lap.at(0.3) - lap.at(0.3 - 1e-9)).toBeCloseTo(drawn.turnsPerMm * moved, 6)
    }
    const { lap: _none, ...bare } = leaf('maduro')
    expect(lapOf(bare as Leaf, roll, cigarLeafLie(bare as Leaf, roll, 5, 0.3))).toBeNull()
  })

  it('lays only the leaf not yet burnt: the head\'s rows, then the rows the entry moved to, once round', () => {
    const lie = cigarLeafLie(leaf('maduro'), roll, 4242, 0.25)
    const { ctx, drawn } = recording()
    layWorn(ctx, PICTURES.colour, lie, 512, 800, 'colour')
    const head = drawn.filter(call => call[5] === 0), rest = drawn.filter(call => call[5] !== 0)
    expect(head.length).toBeGreaterThan(0)
    expect(rest.length).toBeGreaterThan(0)
    for (const [sx, sy, sw, sh, dx, dy, dw, dh] of head as number[][]) {
      expect([sx, sy, sw]).toEqual([0, 0, 1024])
      expect(dy).toBe(0)
      expect(dh).toBe(200)
      expect(dw).toBe(512)
      expect(dx).toBeLessThan(512)
      // To scale: the roll's first quarter is a quarter of the roll's part of the maps.
      expect(sh).toBeCloseTo(0.25 * lie.long * 3188, 6)
    }
    for (const [, sy, , sh, , dy, , dh] of rest as number[][]) {
      expect(dy).toBe(200)
      expect(dh).toBe(600)
      expect(sy).toBeCloseTo((0.25 * lie.long + lie.along) * 3188, 6)
      expect(sh).toBeCloseTo(0.75 * lie.long * 3188, 6)
      expect(sy + sh).toBeLessThanOrEqual(3188 + 1e-6)
    }
    // Round the roll once, closed: what starts left of the card is drawn again to its right edge.
    const across = head.map(call => call[4]!).sort((a, b) => a - b)
    expect(across[0]!).toBeLessThanOrEqual(0)
    expect(across.at(-1)! + 512).toBeGreaterThanOrEqual(512)
  })

  it('turns a normal map\'s red about its middle when the leaf is wound the other way, and nothing else', () => {
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    const mirrored = seeds.find(seed => cigarLeafLie(leaf('maduro'), roll, seed, 0.3).lie.mirror)!
    const plain = seeds.find(seed => !cigarLeafLie(leaf('maduro'), roll, seed, 0.3).lie.mirror)!
    const said = (seed: number, kind: 'colour' | 'normal' | 'surface'): string[] => {
      const { ctx, said } = recording()
      layWorn(ctx, PICTURES.normal, cigarLeafLie(leaf('maduro'), roll, seed, 0.3), 256, 400, kind)
      return said
    }
    expect(said(mirrored, 'normal')).toContain('globalCompositeOperation=difference')
    expect(said(mirrored, 'normal').some(line => line.startsWith('scale(-1,1)'))).toBe(true)
    expect(said(mirrored, 'colour')).not.toContain('globalCompositeOperation=difference')
    expect(said(mirrored, 'surface')).not.toContain('globalCompositeOperation=difference')
    expect(said(plain, 'normal')).not.toContain('globalCompositeOperation=difference')
    expect(said(plain, 'normal').some(line => line.startsWith('scale('))).toBe(false)
  })
})

describe('how large it is laid', () => {
  it('is 512 round the roll on every tier, and twice that for its colour near only where there is room', () => {
    for (const tier of ['low', 'mid', 'high'] as const) expect(LEAF_CARD.small[tier]).toBe(512)
    expect(LEAF_CARD.fine).toEqual({ high: 1024, mid: 512, low: 512 })
    expect([leafOneSize('low'), leafOneSize('mid'), leafOneSize('high')]).toEqual([true, true, false])
    const roll = leafRollOf(0.992, 9.1)
    expect(leafCard('fine', 'high', roll).colour.wide).toBe(1024)
    // Its other two maps are never wider than 512.
    expect(leafCard('fine', 'high', roll).maps).toEqual(leafCard('small', 'high', roll).maps)
    expect(leafCard('fine', 'mid', roll)).toEqual(leafCard('small', 'mid', roll))
  })

  it('is to scale, never taller than twice its width, and never larger than the device takes', () => {
    const roll = leafRollOf(0.992, 9.1)
    const { colour } = leafCard('small', 'mid', roll)
    expect(colour.tall / colour.wide).toBeCloseTo(roll.long / roll.around, 2)
    const long = leafCard('small', 'mid', leafRollOf(0.75, 19))
    expect(long.colour).toEqual({ wide: 512, tall: 1024 })
    expect(leafCard('fine', 'high', roll, 256).colour.wide).toBe(256)
    expect(leafCard('fine', 'high', leafRollOf(0.75, 19), 1024).colour).toEqual({ wide: 1024, tall: 1024 })
  })

  it('keeps every vitola\'s leaf within what the plan gives it: 8.4 MB at 512, 11.1 MB more for its colour near', () => {
    for (const vitola of CIGAR_VITOLAS) for (const lit of [true, false]) {
      const measure = cigarMeasure(vitola, lit), profile = bodyProfile(measure)
      let arc = 0
      for (let i = 1; i < profile.length; i++) arc += Math.hypot(profile[i]!.x - profile[i - 1]!.x, profile[i]!.r - profile[i - 1]!.r)
      const roll = leafRollOf(measure.radius, arc)
      const small = leafCard('small', 'mid', roll), fine = leafCard('fine', 'high', roll)
      const trio = pictureBytes(small.colour.wide, small.colour.tall) + 2 * pictureBytes(small.maps.wide, small.maps.tall)
      expect(trio / MB, `${vitola} ${lit}`).toBeLessThanOrEqual(8.4)
      expect(pictureBytes(fine.colour.wide, fine.colour.tall) / MB, `${vitola} ${lit}`).toBeLessThanOrEqual(11.1)
    }
  })
})

describe('the grain finer than a texel', () => {
  it('is worn whole where there is room, at half its side on a middling device, and never on a small one', () => {
    expect(LEAF_GRAIN.side).toEqual({ high: 1024, mid: 512, low: 0 })
    // Laid where a texel covers more than a pixel; let go a little below, so it does not come and go.
    expect(LEAF_GRAIN.from).toBe(1)
    expect(LEAF_GRAIN.until).toBeLessThan(LEAF_GRAIN.from)
    expect(pictureBytes(LEAF_GRAIN.side.mid, LEAF_GRAIN.side.mid) / (1024 * 1024)).toBeLessThan(1.5)
  })

  it('is made smaller by taking every other texel: the same leaf covered, its grain as strong', () => {
    const side = 8, bytes = new Uint8Array(side * side * 4)
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) bytes.set([x * 10, y * 10, 128, 255], (y * side + x) * 4)
    const whole: LeafSkin = { side, bytes, pxPerMm: 40 }
    expect(skinWithin(whole, 8)).toBe(whole)
    expect(skinWithin(whole, 1024)).toBe(whole)
    const half = skinWithin(whole, 4)
    expect(half.side).toBe(4)
    expect(half.pxPerMm).toBe(20)
    // As many millimetres across as it was.
    expect(half.side / half.pxPerMm).toBe(whole.side / whole.pxPerMm)
    expect([...half.bytes.subarray(0, 8)]).toEqual([0, 0, 128, 255, 20, 0, 128, 255])
    expect([...half.bytes.subarray(4 * 4 * 1, 4 * 4 * 1 + 4)]).toEqual([0, 20, 128, 255])
    // Its strongest and its weakest texel are still among them: picked, never mixed.
    expect(Math.max(...half.bytes.filter((_, i) => i % 4 === 0))).toBe(60)
    expect(skinWithin(whole, 2).side).toBe(2)
    expect(skinWithin(whole, 3).side).toBe(2)
    // A side that does not halve is left as it is.
    expect(skinWithin({ side: 3, bytes: new Uint8Array(36), pxPerMm: 9 }, 2).side).toBe(3)
    expect(whole.bytes.length).toBe(side * side * 4)
    // The same tile asked the same thing again is the answer it gave: nothing is picked twice.
    expect(skinWithin(whole, 4)).toBe(skinWithin(whole, 4))
    // Bytes that do not lie on a texel's boundary are picked the same.
    const shifted = new Uint8Array(side * side * 4 + 1)
    shifted.set(bytes, 1)
    expect([...skinWithin({ side, bytes: shifted.subarray(1), pxPerMm: 40 }, 4).bytes]).toEqual([...skinWithin(whole, 4).bytes])
  })
})

describe('what it is worn with', () => {
  it('is the leaf\'s own row with what the wrapper told adds', () => {
    expect(leafLook(leaf('maduro'), { rough: 0, shine: 1, tooth: 1 })).toEqual({ tint: [1, 1, 1], rougher: 0, shine: LEAF_SHEEN, grain: 0.17, glint: 0.22 })
    const oily = leafLook(leaf('maduro-oily'), { rough: 0, shine: 1.8, tooth: 1 })
    expect(oily.tint).toEqual(leaf('maduro-oily').tint)
    expect(oily.rougher).toBeCloseTo(leaf('maduro-oily').rougher!, 9)
    expect(oily.rougher).toBeLessThan(0)
    // An oily stop gives back that much more than its answer; the room shows a part of either.
    expect(oily.shine).toBeCloseTo(1.8 * LEAF_SHEEN, 9)
    expect(LEAF_SHEEN).toBeGreaterThan(0)
    expect(LEAF_SHEEN).toBeLessThan(1)
    expect(LEAF_LOOK_PLAIN.shine).toBe(LEAF_SHEEN)
    const rustic = leafLook(leaf('maduro-rustic'), { rough: 0.05, shine: 0.85, tooth: 1.6 })
    expect(rustic.rougher).toBeCloseTo(0.05, 9)
    expect(rustic.grain).toBeCloseTo(0.17 * 1.6, 9)
    expect(rustic.glint).toBeCloseTo(0.22 * 1.6, 9)
    // A row that says nothing of its skin has no grain, however toothy it is told.
    const { skin: _none, ...smooth } = leaf('maduro')
    expect(leafLook(smooth as Leaf, { rough: 0, shine: 1, tooth: 3 }).grain).toBe(0)
  })

  it('goes from one to another by parts, and no further than there', () => {
    const to = leafLook(leaf('maduro-oily'), { rough: 0, shine: 1.8, tooth: 1 })
    expect(easeLook(LEAF_LOOK_PLAIN, to, 0)).toEqual({ ...LEAF_LOOK_PLAIN, tint: [1, 1, 1] })
    expect(easeLook(LEAF_LOOK_PLAIN, to, 1)).toEqual(to)
    expect(easeLook(LEAF_LOOK_PLAIN, to, 7)).toEqual(to)
    const half = easeLook(LEAF_LOOK_PLAIN, to, 0.5)
    expect(half.shine).toBeCloseTo(1.4 * LEAF_SHEEN, 9)
    expect(half.tint[0]).toBeCloseTo((1 + leaf('maduro-oily').tint![0]) / 2, 9)
  })

  it('has a leaf in the set for every wrapper the journal offers and every stop of one', () => {
    const rows = TABLE.wrapper as Record<string, { leaf: string }>
    const offered = Object.entries(TUNING.wrapper).flatMap(([answer, stops]) => [answer, ...stops])
    expect(Object.keys(rows).sort()).toEqual([...new Set(offered)].sort())
    expect(Object.keys(rows).length).toBe(28)
    for (const [id, row] of Object.entries(rows)) {
      expect(row.leaf, id).toBe(id)
      expect(SET.leaves[row.leaf], id).toBeDefined()
    }
  })
})
