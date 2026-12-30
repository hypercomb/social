// games/solomon/hive/options-doc.spec.ts
//
// The options record: a bad field falls back to its default and nothing else
// is lost; the document is the one place it is kept.

import { describe, expect, it } from 'vitest'
import { DEFAULT_OPTIONS, OPTIONS_MEANING, optionsDoc, readOptions, rulesFrom } from './options-doc.js'
import type { TowerRunDoc } from '../places/tower-run.js'

/** A climb in a room of world `world`, holding the given charms and offers. */
function climb(world: number, charms: TowerRunDoc['charms'], held: TowerRunDoc['held'], active = true): TowerRunDoc {
  return {
    version: 1, active, seed: 7, plan: { storeys: [], shop: [] }, network: 'none',
    phase: { kind: 'room', world, slot: 0 }, score: 0, lives: 3, wisps: 0, ammo: [], ammoCap: 0,
    kit: [], weapon: null, spell: null, glintsFound: 0, glintsSpent: 0, charms, queued: [], held,
    counters: { crush: 0, drop: 0, deep: 0, clean: 0, wick: 0 }, pieces: [], vaultUsed: [], bought: [],
  }
}

describe('Solomon\'s Kingdom options', () => {
  it('applies only enabled pickup charms on a live climb, by effect even for offered ids', () => {
    const run = climb(1, [
      { id: 'night', from: 'skill', effect: 'key-moon' },
      { id: 'day', from: 'skill', effect: 'gem-sun' },
      { id: 'fire', from: 'skill', effect: 'purse-ember' },
    ], [])
    expect(rulesFrom(DEFAULT_OPTIONS, run)).toMatchObject({ keyMoon: true, gemSun: true, purseEmber: true })
    expect(rulesFrom({ ...DEFAULT_OPTIONS, charms: { night: false } }, run).keyMoon).toBeFalsy()
    expect(rulesFrom(DEFAULT_OPTIONS, { ...run, active: false }).gemSun).toBeFalsy()
  })

  it('keeps a well-formed record as it is', () => {
    const stored = {
      version: 1, aimAssist: true, dowsing: false, hush: false, motion: false,
      charms: { 'plumb-bob': false }, burn: 75, music: 0, effects: 100,
    }
    expect(readOptions(stored)).toEqual(stored)
  })

  it('gives each bad field its default and keeps the rest', () => {
    const read = readOptions({
      version: 1, aimAssist: 'yes', dowsing: false, hush: 1, motion: null,
      charms: { 'plumb-bob': false, 'slow-wick': 'off' }, burn: 40, music: Number.NaN, effects: 101,
    })
    expect(read).toEqual({
      ...DEFAULT_OPTIONS, dowsing: false, charms: { 'plumb-bob': false },
    })
  })

  it('reads anything that is not a version 1 record as the defaults', () => {
    for (const raw of [null, undefined, 3, 'x', [], {}, { version: 2, burn: 60 }]) expect(readOptions(raw)).toBe(DEFAULT_OPTIONS)
  })

  it('takes missing fields from the base it is given', () => {
    const base = { ...DEFAULT_OPTIONS, motion: false }
    expect(readOptions({ version: 1, burn: 90 }, base)).toEqual({ ...base, burn: 90 })
  })

  it('keeps the burn between 50 and 100 and the levels between 0 and 100', () => {
    expect(readOptions({ version: 1, burn: 50 }).burn).toBe(50)
    expect(readOptions({ version: 1, burn: 49 }).burn).toBe(100)
    expect(readOptions({ version: 1, music: -1, effects: 0 })).toMatchObject({ music: 70, effects: 0 })
  })

  it('is one document on solomon:options, starting from the defaults', () => {
    expect(OPTIONS_MEANING).toBe('solomon:options')
    const doc = optionsDoc()
    expect(optionsDoc()).toBe(doc)
    expect(doc.value).toEqual(DEFAULT_OPTIONS)
  })

  it('turns the options into rules that only ease a room', () => {
    expect(rulesFrom(DEFAULT_OPTIONS, null)).toEqual({ candleBurn: 1, dowsing: true, hushSlow: true })
    expect(rulesFrom({ ...DEFAULT_OPTIONS, burn: 50, dowsing: false, hush: false, aimAssist: true }, null))
      .toEqual({ candleBurn: 0.5, dowsing: false, hushSlow: false })
  })

  it('slows the candle by a Damp Wick held for the world under way, and only that world', () => {
    const dampWick = [{ offer: 'offer-slow-sand', world: 2, effect: 'slow-sand' as const }]
    expect(rulesFrom(DEFAULT_OPTIONS, climb(2, [], dampWick)).candleBurn).toBeCloseTo(0.8)
    expect(rulesFrom(DEFAULT_OPTIONS, climb(1, [], dampWick)).candleBurn).toBe(1)
  })

  it('slows the candle by the Slow Wick while its switch is on', () => {
    const slowWick = [{ id: 'slow-wick', from: 'skill' as const, effect: 'candle-slow' as const }]
    expect(rulesFrom(DEFAULT_OPTIONS, climb(0, slowWick, [])).candleBurn).toBeCloseTo(0.9)
    expect(rulesFrom({ ...DEFAULT_OPTIONS, charms: { 'slow-wick': false } }, climb(0, slowWick, [])).candleBurn).toBe(1)
  })

  it('never lets the candle burn slower than the floor', () => {
    const run = climb(3, [{ id: 'slow-wick', from: 'skill', effect: 'candle-slow' }], [{ offer: 'offer-slow-sand', world: 3, effect: 'slow-sand' }])
    expect(rulesFrom({ ...DEFAULT_OPTIONS, burn: 50 }, run).candleBurn).toBe(0.4)
    expect(rulesFrom({ ...DEFAULT_OPTIONS, burn: 100 }, run).candleBurn).toBeCloseTo(0.72)
  })

  it('gives the Plumb Bob its short drop and the Hazel Fork its wide hum while their switches are on', () => {
    const charms = [
      { id: 'plumb-bob', from: 'skill' as const, effect: 'drop-short' as const },
      { id: 'hazel-fork', from: 'skill' as const, effect: 'dowse-wide' as const },
    ]
    expect(rulesFrom(DEFAULT_OPTIONS, climb(0, charms, []))).toMatchObject({ dropKillTiles: 1, resonanceCells: 3 })
    const off = rulesFrom({ ...DEFAULT_OPTIONS, charms: { 'plumb-bob': false, 'hazel-fork': false } }, climb(0, charms, []))
    expect(off.dropKillTiles).toBeUndefined()
    expect(off.resonanceCells).toBeUndefined()
  })

  it('banks one parry for each Unsinged Glove switched on and each Ward Stone held', () => {
    const glove = [{ id: 'unsinged-glove', from: 'skill' as const, effect: 'ward-once' as const }]
    const stones = [
      { offer: 'offer-ward', world: 1, effect: 'ward' as const },
      { offer: 'offer-ward', world: 2, effect: 'ward' as const },
    ]
    expect(rulesFrom(DEFAULT_OPTIONS, climb(0, [], [])).wardCharges).toBe(0)
    expect(rulesFrom(DEFAULT_OPTIONS, climb(2, glove, stones)).wardCharges).toBe(3)
    expect(rulesFrom({ ...DEFAULT_OPTIONS, charms: { 'unsinged-glove': false } }, climb(2, glove, stones)).wardCharges).toBe(2)
  })

  it('reads nothing from a climb that is over', () => {
    const run = climb(1, [{ id: 'plumb-bob', from: 'skill', effect: 'drop-short' }], [{ offer: 'offer-ward', world: 1, effect: 'ward' }], false)
    expect(rulesFrom(DEFAULT_OPTIONS, run)).toEqual({ candleBurn: 1, dowsing: true, hushSlow: true })
  })
})
