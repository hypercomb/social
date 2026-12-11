// @vitest-environment jsdom
//
// Every pickup in a room has its own picture, and every look a held thing,
// charm, offer or keepsake wears is drawn: by its own painter when the game
// knows the word (in any of its spellings), else as a slate marked with the
// Hexagon, never a plain square.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ITEM_ICON_LOOKS, drawItemIcon, itemIconFor, item_draw } from './item-sprites.js'
import { installCanvasRecorder, recordingContext, type CanvasRecorder } from './canvas-recorder.test.js'
import { ITEM_LOOK_WORDS } from '../parts/content-members.js'

const ITEM_KINDS = [
  'key', 'jewel', 'treasure', 'bell', 'jar', 'superjar', 'scroll', 'hourglass', 'hourglassHalf', 'fairy', 'life', 'seal',
  'zodiac', 'wings', 'pageTime', 'pageSpace', 'princess', 'stele', 'chest', 'barrier',
]

let recorder: CanvasRecorder
beforeEach(() => { recorder = installCanvasRecorder() })
afterEach(() => recorder.restore())

describe('the pickups', () => {
  it('draws every item kind, at rest, revealing and as a hidden ghost', () => {
    for (const kind of ITEM_KINDS) {
      for (const [reveal, ghost] of [[0, false], [0.2, false], [0, true]] as const) {
        const { ctx, calls } = recordingContext()
        expect(() => item_draw(ctx, kind, 3, 4, 1.7, 1, reveal, ghost), kind).not.toThrow()
        expect(calls.length, kind).toBeGreaterThan(5)
      }
    }
  })

  it('draws each pickup in its own colours', () => {
    const colours = (kind: string): string[] => {
      const r = recordingContext()
      item_draw(r.ctx, kind, 3, 4, 0.3, 1, 0, false)
      return r.colors()
    }
    expect(colours('key')).toContain('#d9a441')
    expect(colours('jewel')).toContain('#3fb8a8')
    expect(colours('treasure')).toContain('#8a5a34')
    expect(colours('jar')).toContain('#b5613a')
    expect(colours('scroll')).toContain('#e9dcc0')
    expect(colours('seal')).toContain('#ffd36b')
    expect(colours('zodiac')).toContain('#1f2550')
    expect(colours('wings')).toContain('#c4572e')
    expect(colours('pageSpace')).toContain('#9aa3ad')
    expect(colours('princess')).toContain('#3f5b4a')
  })
})

describe('the part icons', () => {
  it('draws every look word it knows by its own painter, never the marked slate', () => {
    for (const look of ITEM_ICON_LOOKS) {
      const { ctx, colors } = recordingContext()
      expect(() => drawItemIcon(ctx, look, 20, 0.8), look).not.toThrow()
      expect(itemIconFor(look), look).not.toBeNull()
      expect(colors().length, look).toBeGreaterThan(0)
    }
  })

  it('draws charms and keepsakes in their own colours', () => {
    const colours = (look: string): string[] => {
      const r = recordingContext()
      drawItemIcon(r.ctx, look, 20, 0)
      return r.colors()
    }
    expect(colours('masons-thimble')).toContain('#c99a3c')
    expect(colours('plumb-bob')).toContain('#6f7a86')
    expect(colours('ward-stone')).toContain('#7b8c99')
    expect(colours('seed-tin')).toContain('#9aa3ad')
    expect(colours('brass-cog')).toContain('#d9a441')
    expect(colours('sea-glass')).toContain('#9fd8c0')
    expect(colours('glint')).toContain('#ffd166')
  })

  it('draws every look the shipped packs give an item, charm, offer or keepsake by its own painter', () => {
    const packs = join(dirname(fileURLToPath(import.meta.url)), '..', 'packs')
    const looks = new Set<string>()
    for (const pack of readdirSync(packs, { withFileTypes: true })) {
      if (!pack.isDirectory()) continue
      for (const file of readdirSync(join(packs, pack.name))) {
        if (!file.endsWith('.rows.ts')) continue
        const text = readFileSync(join(packs, pack.name, file), 'utf8')
        for (const row of text.matchAll(/solomon:item 1\\n.*?\\nlook ([^\\]+)\\n/g)) looks.add(row[1])
        for (const piece of text.matchAll(/\\npiece [^ ]+ ([^ ]+) /g)) looks.add(piece[1])
      }
    }
    // the offers and charms the held strip shows, at the least
    expect([...looks]).toEqual(expect.arrayContaining([
      'spare-candle', 'ember-jar', 'wax-drop', 'ward-stone', 'key-whistle', 'damp-wick', 'chime',
      'masons-thimble', 'plumb-bob', 'hazel-fork', 'unsinged-glove', 'slow-wick',
    ]))
    for (const look of looks) expect(itemIconFor(look), look).not.toBeNull()
  })

  it('folds a look\'s spelling and its other names onto one picture', () => {
    expect(itemIconFor('Charm Mason’s Thimble')).toBe('masons-thimble')
    expect(itemIconFor("keepsake-jeweller's loupe")).toBe('jewellers-loupe')
    expect(itemIconFor('offer-wax-drop')).toBe('hourglass')
    expect(itemIconFor('sun-dial')).toBe('pageTime')
    expect(itemIconFor('embers')).toBe('ember-shot')
    expect(itemIconFor('hold')).toBe('hold')
    expect(itemIconFor('KEY')).toBe('key')
    expect(itemIconFor('a-thing-nobody-drew')).toBeNull()
  })

  it('draws a look it does not know as a slate marked with the Hexagon', () => {
    const { ctx, colors, count } = recordingContext()
    drawItemIcon(ctx, 'a-thing-nobody-drew', 20, 0)
    expect(colors()).toContain('#5d6178')
    expect(count('lineTo')).toBeGreaterThan(10)
  })

  it('treats a look named like an object built-in as a look it does not know', () => {
    for (const look of ['constructor', 'toString', 'tostring', '__proto__', 'hasOwnProperty', 'valueOf']) {
      expect(itemIconFor(look)).toBeNull()
      const { ctx, colors } = recordingContext()
      expect(() => drawItemIcon(ctx, look, 20, 0)).not.toThrow()
      expect(colors()).toContain('#5d6178')
    }
  })

  it('names no Material icon: no key ending in icon or glyph holds a word', () => {
    // the shells' icon-font subset reads such a key as a ligature it must ship
    // (scripts/icon-names.cjs, rule 3), so an alias spelled `glyph: 'seal'`
    // would ask every shell for a `seal` icon none of them carries
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'item-sprites.ts'), 'utf8')
    const ligatures = [...source.matchAll(/\b[\w$]*(?:[Ii]cons?|[Gg]lyphs?)\s*[:=]\s*['"]([a-z][a-z0-9_]*)['"]/g)].map(m => m[0])
    expect(ligatures).toEqual([])
  })
})

describe('item looks: the member reader and the painter agree', () => {
  it('the member reader takes exactly the looks this painter draws', () => {
    expect([...ITEM_LOOK_WORDS].sort()).toEqual([...ITEM_ICON_LOOKS].sort())
  })
})
