// games/solomon/hive/options-doc.spec.ts
//
// The options record: a bad field falls back to its default and nothing else
// is lost; the document is the one place it is kept.

import { describe, expect, it } from 'vitest'
import { DEFAULT_OPTIONS, OPTIONS_MEANING, optionsDoc, readOptions, rulesFrom } from './options-doc.js'

describe('Hexwright options', () => {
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
})
