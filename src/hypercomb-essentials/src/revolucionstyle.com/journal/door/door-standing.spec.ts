// revolucionstyle.com/journal/door/door-standing.spec.ts
//
// Where the journal stands on a door (W3-10): a published door and a shell
// started read-only are both doors, and read only; every writing press is
// refused there and no reading press is; a writer's own door is a door whose
// root opens as the journal, its root as deep as the publisher's mount, else
// the first level stood on (the hive's root itself when standing there), and
// the scene offers no way out at that root; a door whose root opens as
// anything else holds nowhere; the door's journal is lit unless its publisher
// withheld it; and nothing is lit, seeded or written to answer.

import { afterEach, describe, expect, it } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import type { DecorAsk } from '../../decor/kit/decor.js'
import { JOURNAL_VIEW } from '../../decor/kit/decor.js'
import { JOURNAL_WRITING_PRESSES, journalDoorRefuses, journalReadsOnly } from './door-reads.js'
import { JOURNAL_DOOR_PREVIEW, journalDoorMount, journalDoorStanding } from './door-standing.js'

const visitor = (on: boolean): void => {
  if (on) document.documentElement.dataset['hypercombMode'] = 'visitor'
  else delete document.documentElement.dataset['hypercombMode']
}
const readOnly = (on: boolean): void => {
  ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = on ? true : undefined
}
const READING = ['enter', 'back', 'read', 'turn', 'lift', 'open', 'gather', 'spread', 'next', 'previous']
const views = (opens: Record<string, string>) => (segments: readonly string[]): string => {
  // The hive's cascade: a place's own mark, else the nearest ancestor's.
  for (let depth = segments.length; depth >= 0; depth--) {
    const view = opens[segments.slice(0, depth).join('/')]
    if (view) return view
  }
  return ''
}

afterEach(() => {
  visitor(false)
  readOnly(false)
  EffectBus.emit(JOURNAL_DOOR_PREVIEW, null)
})

describe('a shell that only reads', () => {
  it('a participant\'s own hive writes: nothing is refused, and there is no door', () => {
    expect(journalReadsOnly()).toBe(false)
    for (const press of JOURNAL_WRITING_PRESSES) expect(journalDoorRefuses(press), press).toBe(false)
    expect(journalDoorStanding(['cigar-journal'])).toEqual({ door: false, root: null, own: false, lit: true, sealed: false })
  })

  it('a published door is a door, and its desk is the visitor\'s for the visit: only a post is refused, no reading press is', () => {
    visitor(true)
    expect(journalReadsOnly()).toBe(true)
    for (const press of JOURNAL_WRITING_PRESSES) expect(journalDoorRefuses(press), press).toBe(press === 'post')
    for (const press of READING) expect(journalDoorRefuses(press), press).toBe(false)
  })

  it('a shell started read-only is a door too: the minimal host sets only that mark', () => {
    readOnly(true)
    expect(journalReadsOnly()).toBe(true)
    expect(journalDoorRefuses('write')).toBe(true)
    const deps = { mount: () => null, viewOf: views({ 'cigar-journal': JOURNAL_VIEW }), dormant: () => false }
    expect(journalDoorStanding(['cigar-journal'], deps)).toEqual({ door: true, root: ['cigar-journal'], own: true, lit: true, sealed: true })
    expect(journalDoorStanding(['cigar-journal', 'padron-2026-12-18-a1'], deps)).toMatchObject({ door: true, own: true, sealed: false })
  })

  it('every ask the stage brings is a writing press (kit/decor.ts DecorAsk), and so is every keep', () => {
    const asks: readonly DecorAsk[] = ['write', 'use']
    for (const ask of asks) expect(JOURNAL_WRITING_PRESSES as readonly string[]).toContain(ask)
    expect(JOURNAL_WRITING_PRESSES).toEqual(expect.arrayContaining(['drop', 'keep', 'setting', 'post', 'new', 'still', 'catalog']))
  })

  it('a standing that cannot be read is taken to read only: a press refused by mistake writes nothing', () => {
    const broken = { visitor: () => { throw new Error('no document') } }
    expect(journalReadsOnly(broken)).toBe(true)
    expect(journalDoorRefuses('keep', broken)).toBe(true)
    expect(journalDoorRefuses('catalog', broken)).toBe(true)
    expect(journalDoorRefuses('turn', broken)).toBe(false)
    // Nothing is laid over a page whose standing cannot be read.
    expect(journalDoorStanding(['cigar-journal'], broken).door).toBe(false)
  })
})

describe('a writer\'s own door', () => {
  it('its root opens as the journal: the scene offers no way out at the root, and does below it', () => {
    const deps = { visitor: () => true, mount: () => ['cigar-journal'], viewOf: views({ 'cigar-journal': JOURNAL_VIEW }), dormant: () => false }
    const root = journalDoorStanding(['cigar-journal'], deps)
    expect(root).toEqual({ door: true, root: ['cigar-journal'], own: true, lit: true, sealed: true })
    expect(journalDoorStanding(['cigar-journal', 'padron-1964-2026-12-18-a1b2c3'], deps).sealed).toBe(false)
  })

  it('the root is as deep as the publisher\'s mount, said by the visit engine', () => {
    EffectBus.emit(JOURNAL_DOOR_PREVIEW, { active: true, segments: ['journals', 'cigar-journal'], label: 'door' })
    expect(journalDoorMount()).toEqual(['journals', 'cigar-journal'])
    const deps = { visitor: () => true, viewOf: views({ 'journals/cigar-journal': JOURNAL_VIEW }), dormant: () => false }
    expect(journalDoorStanding(['journals', 'cigar-journal'], deps)).toMatchObject({ root: ['journals', 'cigar-journal'], own: true, sealed: true })
    // A visit that ended says no mount.
    EffectBus.emit(JOURNAL_DOOR_PREVIEW, { active: false })
    expect(journalDoorMount()).toBeNull()
  })

  it('with no mount said, the root is the first level stood on', () => {
    const deps = { visitor: () => true, mount: () => null, viewOf: views({ 'cigar-journal': JOURNAL_VIEW }), dormant: () => false }
    expect(journalDoorStanding(['cigar-journal', 'entry'], deps).root).toEqual(['cigar-journal'])
    expect(journalDoorStanding(['cigar-journal'], deps).sealed).toBe(true)
  })

  it('standing at the hive\'s root with no mount said: the root is the hive\'s, held where the hive opens as the journal', () => {
    const journalAtRoot = { visitor: () => true, mount: () => null, viewOf: views({ '': JOURNAL_VIEW }), dormant: () => false }
    expect(journalDoorStanding([], journalAtRoot)).toEqual({ door: true, root: [], own: true, lit: true, sealed: true })
    // Below the hive's root, the first level is the root; it opens as the journal by the cascade, so that is the door's root.
    expect(journalDoorStanding(['entry'], journalAtRoot)).toMatchObject({ root: ['entry'], own: true, sealed: true })
    const hexagons = { visitor: () => true, mount: () => null, viewOf: views({}), dormant: () => false }
    expect(journalDoorStanding([], hexagons)).toEqual({ door: true, root: [], own: false, lit: true, sealed: false })
  })

  it('a door whose root opens as anything else (the section of a site) holds nowhere', () => {
    const deps = { visitor: () => true, mount: () => ['revolucion'], viewOf: views({ revolucion: 'site', 'revolucion/cigar-journal': JOURNAL_VIEW }), dormant: () => false }
    expect(journalDoorStanding(['revolucion', 'cigar-journal'], deps)).toMatchObject({ door: true, own: false, sealed: false })
    expect(journalDoorStanding(['revolucion'], deps).sealed).toBe(false)
  })

  it('it arrives lit unless its publisher withheld the journal; the live answer on a visit asks only the publisher', () => {
    const withheld = { visitor: () => true, mount: () => ['cigar-journal'], viewOf: () => JOURNAL_VIEW, dormant: () => true }
    expect(journalDoorStanding(['cigar-journal'], withheld).lit).toBe(false)
    visitor(true)
    // No publisher withheld anything: the door's journal is lit, with no roster to consult.
    expect(journalDoorStanding(['cigar-journal'], { mount: () => ['cigar-journal'], viewOf: () => JOURNAL_VIEW }).lit).toBe(true)
  })

  it('answering lights, seeds and writes nothing', () => {
    visitor(true)
    const before = JSON.stringify({ ...localStorage })
    journalDoorStanding(['cigar-journal'], { mount: () => ['cigar-journal'], viewOf: () => JOURNAL_VIEW })
    journalDoorRefuses('write')
    expect(JSON.stringify({ ...localStorage })).toBe(before)
  })
})
