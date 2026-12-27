// revolucionstyle.com/decor/kit/parts/leaf/leaf-set.spec.ts
//
// The set of leaves the package ships: that its record names a leaf for
// every answer and stop of the wrapper and nothing else, that every file it
// names is in the source tree at the size it says, that a stop which is its
// answer in other numbers ships no picture, and that a row taken out (or a
// file not shipped) leaves that leaf to the painter.
//
// The files are looked for on disk, beside this spec, and not in the shipped
// table: the table is written by the build and a spec must not need a build.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import TUNING from '../../../../journal/choices/choice-tuning.json'
import { EMPTY_LEAF_SET, LEAF_SET_KIND, leafKey, leafOf, leafSet, readLeafSet, type Leaf } from './leaf-set.js'
import RECORD from './leaf-set.json'

const here = dirname(fileURLToPath(import.meta.url))
/** `…/hypercomb-essentials/src`: what a shipped name is a path from. */
const root = join(here, '..', '..', '..', '..', '..')
const file = (name: string): string => join(root, ...name.split('/'))
/** A name's signature, stood in for by the name, where the file is there. */
const onDisk = (name: string): string | null => (existsSync(file(name)) ? `held:${name}` : null)

const SET = readLeafSet(RECORD, onDisk)
const WRAPPER: Readonly<Record<string, readonly string[]>> = (TUNING as unknown as { wrapper: Record<string, string[]> }).wrapper
const STOPS = Object.values(WRAPPER).flat()
const answerOf = (id: string): string => Object.keys(WRAPPER).find(answer => WRAPPER[answer]!.includes(id))!
const maps = (leaf: Leaf): string[] => [leaf.colour, leaf.normal, leaf.surface]

/** The size a lossy WebP says it is (its first frame's header). */
function webpSize(name: string): [number, number] {
  const bytes = readFileSync(file(name))
  expect(bytes.toString('latin1', 0, 4)).toBe('RIFF')
  expect(bytes.toString('latin1', 8, 16)).toBe('WEBPVP8 ')
  return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff]
}

describe('the set the package ships', () => {
  it('is a leaf set, with a leaf for every answer and stop of the wrapper and no other', () => {
    expect(SET.kind).toBe(LEAF_SET_KIND)
    expect(Object.keys(SET.leaves).sort()).toEqual([...STOPS].sort())
    expect(STOPS).toHaveLength(28)
  })

  it('names shipped files only: under this folder, in the letters a shipped name may have', () => {
    for (const leaf of Object.values(SET.leaves)) {
      for (const name of maps(leaf)) {
        expect(name).toMatch(/^revolucionstyle\.com\/decor\/kit\/parts\/leaf\/sets\/[a-z0-9-]+\/(colour|normal|surface)\.webp$/)
        expect(existsSync(file(name))).toBe(true)
      }
    }
  })

  it('every leaf is to scale: a 50 ring round, 194 mm long, as fine along as around', () => {
    const around = Math.PI * (50 / 64) * 25.4
    for (const leaf of Object.values(SET.leaves)) {
      expect(leaf.mm[0]).toBeCloseTo(around, 1)
      expect(leaf.mm[1]).toBeGreaterThan(193.5)
      expect(leaf.mm[1]).toBeLessThan(194.5)
      expect(leaf.texels[0] / leaf.mm[0]).toBeCloseTo(leaf.texels[1] / leaf.mm[1], 2)
      expect(leaf.from).toBe('grown')
      expect(leaf.licence.length).toBeGreaterThan(0)
    }
  })

  it('every colour map is the size its row says and its apron wider, and its other maps the same shape', () => {
    const seen = new Map<string, [number, number]>()
    const size = (name: string): [number, number] => seen.get(name) ?? seen.set(name, webpSize(name)).get(name)!
    for (const leaf of Object.values(SET.leaves)) {
      const apron = leaf.apron ?? 0
      expect(size(leaf.colour)).toEqual([leaf.texels[0] + 2 * apron, leaf.texels[1]])
      for (const name of [leaf.normal, leaf.surface]) {
        const [width, height] = size(name)
        // The same share of its width is apron, and it comes to whole columns.
        const cut = width * apron / (leaf.texels[0] + 2 * apron)
        expect(cut).toBeCloseTo(Math.round(cut), 9)
        expect(width - 2 * cut).toBeGreaterThanOrEqual(256)
        expect(Math.abs(height / (width - 2 * cut) - leaf.texels[1] / leaf.texels[0])).toBeLessThan(0.01)
      }
    }
  })

  it('every map closes round the roll through a lossy file: it has an apron, cut inside a block of the codec', () => {
    for (const leaf of Object.values(SET.leaves)) {
      expect(leaf.apron).toBeGreaterThanOrEqual(8)
      // A cut on a block's edge would itself be a step; a map a whole number
      // of sixteens wide is coded as the same blocks either side of each cut.
      expect(leaf.apron! % 4).not.toBe(0)
      expect(leaf.texels[0] % 16).toBe(0)
    }
  })

  it('a plain answer is its own three pictures, under no numbers', () => {
    for (const answer of Object.keys(WRAPPER)) {
      const leaf = leafOf(SET, answer)!
      expect(maps(leaf)).toEqual(['colour', 'normal', 'surface'].map(map => `revolucionstyle.com/decor/kit/parts/leaf/sets/${answer}/${map}.webp`))
      expect(leaf.tint).toBeUndefined()
      expect(leaf.rougher).toBeUndefined()
    }
  })

  it('a stop ships a picture only where it is its own: the rest are its answer\'s, under numbers', () => {
    const own: string[] = []
    for (const id of STOPS) {
      const answer = answerOf(id), leaf = leafOf(SET, id)!, plain = leafOf(SET, answer)!
      if (id === answer) continue
      const [colour, normal, surface] = maps(leaf).map((name, at) => name !== maps(plain)[at])
      // What is its own is under its own word, and nothing is anyone else's.
      for (const name of maps(leaf)) expect([`/sets/${id}/`, `/sets/${answer}/`].some(part => name.includes(part))).toBe(true)
      if (colour || normal || surface) own.push(id)
      // A colour that is the answer's is tinted; a colour of its own never is.
      if (colour) expect(leaf.tint).toBeUndefined()
      else expect(leaf.tint).toBeDefined()
      // A surface of its own holds its roughness; `rougher` is only over the answer's.
      if (surface) expect(leaf.rougher).toBeUndefined()
    }
    // Both claro stops are grown, not tinted (on a pale leaf a tint read as dyed chamois), and so is the dry
    // oscuro (twice its answer's light is more than a tint may do).
    expect(own.sort()).toEqual(['claro-golden', 'claro-straw', 'connecticut-silky', 'connecticut-veined', 'maduro-rustic', 'natural-sun-browned', 'oscuro-dry', 'sumatra-fine', 'sumatra-toothy'])
  })

  it('a tint is three amounts that move the colour, never to nothing; an oily stop is less rough than a mellow one', () => {
    for (const leaf of Object.values(SET.leaves)) {
      if (!leaf.tint) continue
      expect(leaf.tint).toHaveLength(3)
      for (const part of leaf.tint) {
        expect(part).toBeGreaterThan(0.3)
        expect(part).toBeLessThan(2)
      }
    }
    const rougher = (id: string): number => leafOf(SET, id)!.rougher ?? 0
    expect(rougher('maduro-oily')).toBeLessThan(rougher('maduro'))
    expect(rougher('maduro')).toBeLessThan(rougher('maduro-mellow'))
    expect(rougher('oscuro-oily')).toBeLessThan(rougher('oscuro-dry'))
    expect(rougher('habano-oily')).toBeLessThan(rougher('habano-satin'))
    expect(rougher('claro-golden')).toBeLessThan(rougher('claro-straw'))
    // An oily stop is its answer darker, and WARMER: its red is kept more than its green and its blue, so
    // the room's pale light on a smooth dark leaf does not leave it grey.
    for (const id of ['maduro-oily', 'oscuro-oily', 'habano-oily', 'colorado-maduro-oily']) {
      const [red, green, blue] = leafOf(SET, id)!.tint!
      expect(red, id).toBeLessThan(1)
      expect(red, id).toBeGreaterThan(green + 0.03)
      expect(red, id).toBeGreaterThan(blue + 0.03)
      // Smoother than its answer, and no mirror: at a fifth less rough the lamp's streak on a dark leaf was patent leather.
      expect(rougher(id), id).toBeLessThanOrEqual(-0.1)
      expect(rougher(id), id).toBeGreaterThanOrEqual(-0.15)
    }
  })

  it('weighs under 8 MB in all, no file over what one shipped file may be', () => {
    const files = new Set<string>(Object.values(SET.leaves).flatMap(maps))
    expect(SET.near.tile).not.toBe('')
    files.add(SET.near.tile)
    let total = 0
    for (const name of files) {
      const bytes = statSync(file(name)).size
      expect(bytes).toBeLessThan(1024 * 1024)
      total += bytes
    }
    // Nine answers and nine stops with pictures of their own (the last three a colour each), and the grain.
    expect(files.size).toBe(9 * 3 + 2 + 2 + 1 + 2 + 2 + 3 + 1 + 3)
    expect(total).toBeLessThan(8 * 1024 * 1024)
  })

  it('says where its grain came from, and ships none of the photograph', () => {
    const grain = (RECORD as unknown as { grain: Record<string, string> }).grain
    expect(grain['page']).toMatch(/^https:\/\//)
    expect(grain['licence']).toBe('CC0')
    expect(Object.values(SET.leaves).every(leaf => leaf.from === 'grown')).toBe(true)
  })

  it('types no signature into the source: neither the record nor the note beside the leaves holds 64 hex digits', () => {
    const hex = /[0-9a-f]{64}/i
    expect(hex.test(JSON.stringify(RECORD))).toBe(false)
    expect(hex.test(readFileSync(join(here, 'sets', 'about.txt'), 'utf8'))).toBe(false)
    expect((RECORD as unknown as { grain: Record<string, string> }).grain).not.toHaveProperty('sha256')
  })

  it('says how each leaf\'s lap runs and how its grain lies', () => {
    for (const leaf of Object.values(SET.leaves)) {
      expect(leaf.lap![0]).toBeGreaterThan(30)
      expect(leaf.lap![0]).toBeLessThan(70)
      expect(leaf.lap![1]).toBeGreaterThanOrEqual(0)
      expect(leaf.lap![1]).toBeLessThan(1)
      expect(leaf.skin![0]).toBeGreaterThan(0)
    }
    // A stop winds as its answer does: they are one leaf.
    for (const id of STOPS) expect(leafOf(SET, id)!.lap).toEqual(leafOf(SET, answerOf(id))!.lap)
  })

  it('is what `leafSet` answers, once, and never rejects', async () => {
    const first = await leafSet()
    expect(first.kind).toBe(LEAF_SET_KIND)
    expect(await leafSet()).toBe(first)
    // Whatever the build's table holds, a leaf it answers is whole.
    for (const leaf of Object.values(first.leaves)) expect(maps(leaf).every(name => name.endsWith('.webp'))).toBe(true)
  })
})

describe('a leaf the set does not hold is left to the painter', () => {
  const without = (id: string): unknown => {
    const copy = JSON.parse(JSON.stringify(RECORD)) as { leaves: Record<string, unknown> }
    delete copy.leaves[id]
    return copy
  }

  it('a row taken out: that leaf is null, every other stands', () => {
    const set = readLeafSet(without('maduro'), onDisk)
    expect(leafOf(set, 'maduro')).toBeNull()
    expect(Object.keys(set.leaves)).toHaveLength(27)
    // Its stops name its pictures themselves, so they stand without its row.
    expect(leafOf(set, 'maduro-oily')).toEqual(leafOf(SET, 'maduro-oily'))
    expect(leafOf(set, 'habano')).toEqual(leafOf(SET, 'habano'))
  })

  it('a picture the package does not ship: the rows that name it are absent, whole', () => {
    const gone = 'revolucionstyle.com/decor/kit/parts/leaf/sets/claro/normal.webp'
    const set = readLeafSet(RECORD, name => (name === gone ? null : onDisk(name)))
    for (const id of WRAPPER['claro']!) expect(leafOf(set, id)).toBeNull()
    expect(leafOf(set, 'connecticut')).not.toBeNull()
    expect(Object.keys(set.leaves)).toHaveLength(25)
  })

  it('a package that ships nothing: the empty set, and no grain', () => {
    const set = readLeafSet(RECORD, () => null)
    expect(Object.keys(set.leaves)).toEqual([])
    expect(set.near).toEqual(EMPTY_LEAF_SET.near)
  })

  it('a row that is not whole holds nothing', () => {
    const row = (RECORD as unknown as { leaves: Record<string, Record<string, unknown>> }).leaves['claro']!
    const broken: Record<string, unknown>[] = [
      { ...row, mm: [0, 194] }, { ...row, mm: [62] }, { ...row, mm: 'wide' }, { ...row, texels: [1024.5, 3188] }, { ...row, texels: [0, 0] },
      { ...row, from: 'found' }, { ...row, licence: ' ' }, { ...row, colour: '' }, { ...row, surface: 7 }, { ...row, normal: undefined },
    ]
    // An apron that is no count of columns is no apron: the leaf stands, cut nowhere.
    for (const apron of [0, -4, 2.5, 'wide', 99999]) expect(leafOf(readLeafSet({ ...RECORD, leaves: { claro: { ...row, apron } } }, onDisk), 'claro')!.apron).toBeUndefined()
    for (const one of broken) {
      const set = readLeafSet({ ...RECORD, leaves: { claro: one } }, onDisk)
      expect(leafOf(set, 'claro')).toBeNull()
    }
    // Numbers that are not numbers are left out; the leaf stands as its pictures.
    const odd = leafOf(readLeafSet({ ...RECORD, leaves: { claro: { ...row, tint: [1, 'two', 3], rougher: Number.NaN, shine: -1, lap: [0, 0.2], skin: 'fine' } } }, onDisk), 'claro')!
    expect(odd.tint).toBeUndefined()
    expect(odd.rougher).toBeUndefined()
    expect(odd.shine).toBeUndefined()
    expect(odd.lap).toBeUndefined()
    expect(odd.skin).toBeUndefined()
  })

  it('what is not a set is the empty one', () => {
    for (const not of [null, undefined, 7, 'leaf-set', [], {}, { kind: 'leaf-set' }, { kind: 'other', leaves: {} }, { kind: 'leaf-set', leaves: null }]) {
      expect(readLeafSet(not, onDisk)).toBe(EMPTY_LEAF_SET)
    }
    expect(Object.isFrozen(EMPTY_LEAF_SET)).toBe(true)
    expect(Object.isFrozen(EMPTY_LEAF_SET.leaves)).toBe(true)
  })

  it('a leaf is asked for by any word someone typed, and only a row answers', () => {
    for (const word of ['', 'constructor', 'toString', '__proto__', 'hasOwnProperty', 'Maduro', 'maduro ', 'cordovan']) expect(leafOf(SET, word)).toBeNull()
    expect(leafOf(SET, undefined as unknown as string)).toBeNull()
    expect(leafOf(SET, 'maduro')).not.toBeNull()
  })
})

describe('a set of another size', () => {
  // Better photographs come at their own size: a strip 40 mm round and 100 long.
  const other = readLeafSet({
    kind: 'leaf-set', folder: 'photographs/',
    near: { tile: 'grain.webp', pxPerMm: 60 },
    leaves: { maduro: { colour: 'm/c.webp', normal: 'm/n.webp', surface: 'm/s.webp', mm: [40, 100], texels: [2048, 5120], from: 'photograph', licence: 'CC0' } },
  }, name => `held:${name}`)

  it('is read as it says: its own files, its own lengths, its own grain', () => {
    const leaf = leafOf(other, 'maduro')!
    expect(maps(leaf)).toEqual(['photographs/m/c.webp', 'photographs/m/n.webp', 'photographs/m/s.webp'])
    expect(leaf.mm).toEqual([40, 100])
    expect(leaf.texels).toEqual([2048, 5120])
    expect(leaf.from).toBe('photograph')
    expect(other.near).toEqual({ tile: 'photographs/grain.webp', pxPerMm: 60 })
    expect(leafOf(other, 'claro')).toBeNull()
  })
})

describe('what a leaf is kept under', () => {
  it('is the same for the same leaf, and another for a stop of other numbers on the same pictures', () => {
    const plain = leafOf(SET, 'maduro')!, oily = leafOf(SET, 'maduro-oily')!
    expect(leafKey(plain, onDisk)).toBe(leafKey(leafOf(SET, 'maduro')!, onDisk))
    expect(maps(oily)).toEqual(maps(plain))
    expect(leafKey(oily, onDisk)).not.toBe(leafKey(plain, onDisk))
    expect(leafKey(leafOf(SET, 'maduro-rustic')!, onDisk)).not.toBe(leafKey(plain, onDisk))
  })

  it('follows what the files are, not what they are called: a swapped file is another leaf', () => {
    const leaf = leafOf(SET, 'habano')!
    expect(leafKey(leaf, name => `first:${name}`)).not.toBe(leafKey(leaf, name => `second:${name}`))
  })
})
