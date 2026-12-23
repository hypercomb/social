// revolucionstyle.com/decor/artifacts/sheaf/sheaf.spec.ts
//
// THE SHEAF, AS AN ARTIFACT DIRECTORY (plan 5.1, W2-01). It states what the
// contract asks (a role, a schema, a still, fixtures, its words) and
// conforms; its bee offers the word with that role and brings the sheaf only
// when the registry is asked to; the bee imports none of the sheaf's code;
// and nothing in the directory reaches into another artifact.
//
// THE SHEETS ARE THE PARTICIPANT'S OWN: read through the entry store from the
// journal they stand in, newest first, never the entry they are in, never a
// tile that is not an entry; a press opens one as the scene opens an entry
// (`view:open-for-tile`) and makes nothing. Every pose of the fan stays in
// the room the sheaf takes, and every face keeps its words inside the sheet,
// saying so when they go on.
//
// Conformance here is what is STATED. Making, stepping and letting go of each
// fixture needs a renderer (`conformDecor` with a lent context) and is run by
// the visual harness, not in this spec.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, JOURNAL_VIEW, conformDecor, decorRole } from '../../kit/decor.js'
import type { TextMeasurer } from '../../kit/text-layout.js'
import { LOOK } from '../../look/journal-look.js'
import type { EntryRead } from '../../../journal/entry/journal-store.js'
import { layoutHungTag } from '../../kit/parts/tag/tag-paint.js'
import { FACE, FACE_FOOT, FACE_MARGIN, FACE_MEASURE, FACE_WHEN_MAX, SLIP, SLIP_PX_PER_UNIT, SLIP_SIZE, faceDatetime, faceDay, layoutFace } from './sheaf-face.js'
import {
  SHEAF_AT_REST, SHEAF_EXTENT, SHEAF_FAN, SHEAF_FLOOR, SHEAF_HOLDS, SHEAF_PIN, fanPlace, pressed, sheetCorners, sheetMiddle, sheetPose,
  slipCorners, stepLifted, type SheafHandling,
} from './sheaf-fan.js'
import { SHEAF_READ, SHEAF_SCHEMA, reachFor, sheafDecor, sheafSpoken, type SheafSight } from './sheaf-decor.js'
import { SHEAF_SPARE, hiveSheaf, journalOf, nameDay, readSheaf, standing, type SheafHive, type SheafSheet } from './sheaf-source.js'
import { SHEAF_KEYS, sheafEnglish, sheafWord } from './sheaf-words.js'
import { sheafFixtures } from './sheaf.fixtures.js'
import WORDS from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/SheafDecorDrone'

/** The hive's IoC as far as a bee asks of it. */
function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    services,
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      const ready = waiting.get(key) ?? []
      waiting.delete(key)
      for (const then of ready) then(value)
    },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

/** The modules a source runs at load; type-only imports are left out. */
function loadedAtLoad(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const out: string[] = []
  for (const m of code.matchAll(/^\s*(import|export)\s+(type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    if (m[2]) continue
    const named = /^\{([^}]*)\}$/.exec(m[3]!.trim())
    const typesOnly = m[1] === 'import' && !!named
      && named[1]!.split(',').map(part => part.trim()).filter(Boolean).every(part => part.startsWith('type '))
    if (!typesOnly) out.push(m[4]!)
  }
  for (const m of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) out.push(m[1]!)
  return out
}

/** Every module a source names, at load or later. */
const named = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

// ── the artifact ──────────────────────────────────────────────────────

describe('the sheaf', () => {
  it('states its role, its schema and its still, and conforms with its fixtures', () => {
    expect(sheafDecor.name).toBe('sheaf')
    expect(sheafDecor.role).toBe('stack')
    expect(decorRole(sheafDecor)).toBe('stack')
    expect(sheafDecor.depth).toBe('sheaf')
    expect(sheafDecor.still).toEqual({ at: 2 })
    expect(Object.keys(SHEAF_SCHEMA).sort()).toEqual(['order', 'pin', 'shown'])
    expect(SHEAF_SCHEMA.shown.max).toBe(SHEAF_HOLDS)
    expect(conformDecor(sheafDecor, sheafFixtures)).toEqual([])
  })

  it('reads in its own words, by its keys', () => {
    expect(sheafDecor.label).toBe('a sheaf of earlier sheets')
    expect(sheafDecor.labelKey).toBe(SHEAF_KEYS.label)
    expect(sheafDecor.hintKey).toBe(SHEAF_KEYS.hint)
    expect(sheafDecor.hint).toBe(sheafEnglish(SHEAF_KEYS.hint))
    expect(sheafDecor.aspect).toBeUndefined()
  })

  it('is shown in both orders, with both pins, and with the fewest and the most sheets', () => {
    const props = sheafFixtures.map(fixture => fixture.props ?? {})
    expect(props.some(p => p.order === 'oldest')).toBe(true)
    expect(props.some(p => p.pin === 'leather')).toBe(true)
    expect(props.some(p => p.shown === 1)).toBe(true)
    expect(props.some(p => p.shown === SHEAF_HOLDS)).toBe(true)
  })
})

// ── the fan ───────────────────────────────────────────────────────────

describe('the sheets, as they are handled', () => {
  const handlings = (count: number): SheafHandling[] => {
    const out: SheafHandling[] = [SHEAF_AT_REST, { ...SHEAF_AT_REST, riffled: true }]
    for (let lifted = -1; lifted < count; lifted++) {
      out.push({ riffled: false, fanned: true, lifted: lifted < 0 ? null : lifted, opening: null })
      if (lifted >= 0) out.push({ riffled: false, fanned: true, lifted, opening: lifted })
    }
    return out
  }

  it('never leave the room the sheaf takes, however many there are and however they are handled', () => {
    for (let count = 1; count <= SHEAF_HOLDS; count++) {
      for (const handling of handlings(count)) {
        for (let i = 0; i < count; i++) {
          // The most the block under them can be.
          const pose = sheetPose(i, count, handling, 0.42)
          for (const corner of sheetCorners(pose)) {
            expect(Math.abs(corner.x), `${count} ${JSON.stringify(handling)} ${i}`).toBeLessThanOrEqual(SHEAF_EXTENT.x / 2)
            expect(Math.abs(corner.y), `${count} ${JSON.stringify(handling)} ${i}`).toBeLessThanOrEqual(SHEAF_EXTENT.y / 2)
          }
          expect(SHEAF_FLOOR + pose.rise).toBeLessThanOrEqual(SHEAF_EXTENT.z / 2)
          expect(pose.rise).toBeGreaterThan(0)
        }
      }
    }
    // The slip hangs from the pin inside it too, wherever the hand has moved it.
    for (const corner of [...slipCorners(), ...slipCorners(SHEAF_FAN.shift)]) {
      expect(Math.abs(corner.x)).toBeLessThanOrEqual(SHEAF_EXTENT.x / 2)
      expect(Math.abs(corner.y)).toBeLessThanOrEqual(SHEAF_EXTENT.y / 2)
    }
  })

  it('draw the sheet being read up past the eyelet, so the pin shows below its foot', () => {
    for (let count = 1; count <= SHEAF_HOLDS; count++) {
      for (let lifted = 0; lifted < count; lifted++) {
        for (const opening of [null, lifted]) {
          const pose = sheetPose(lifted, count, { riffled: false, fanned: true, lifted, opening }, 0.6)
          const [footLeft, footRight] = sheetCorners(pose)
          // How far the pin lies below the line of the sheet's foot.
          const dx = footRight!.x - footLeft!.x, dy = footRight!.y - footLeft!.y
          const below = ((SHEAF_PIN.x + SHEAF_FAN.shift - footLeft!.x) * dy - (SHEAF_PIN.y - footLeft!.y) * dx) / Math.hypot(dx, dy)
          expect(below, `${count} ${lifted} ${opening}`).toBeGreaterThan(0.3)
        }
      }
    }
  })

  it('fan out as one ordered hand, wide enough that the head of every sheet shows past the one over it', () => {
    const n = 5
    const fanned = (lifted: number): SheafHandling => ({ riffled: false, fanned: true, lifted, opening: null })
    // The sheet being read is at the right-hand end; the ones after it lie to its left in order.
    expect([0, 1, 2, 3, 4].map(i => fanPlace(i, n, 0))).toEqual([0, 1, 2, 3, 4])
    // Stepped on, the one that was read goes to the back of the hand, on the left with the others.
    expect([0, 1, 2, 3, 4].map(i => fanPlace(i, n, 1))).toEqual([4, 0, 1, 2, 3])
    const after = [0, 1, 2, 3, 4].map(i => sheetPose(i, n, fanned(1)).turn)
    expect(after[0]).toBeGreaterThan(Math.max(after[2]!, after[3]!, after[4]!))
    for (let count = 2; count <= SHEAF_HOLDS; count++) {
      // The head of every sheet of the hand stands off the head of the sheet
      // over it by more than a fifth of a sheet's width.
      const heads = Array.from({ length: count }, (_, i) => sheetCorners(sheetPose(i, count, fanned(0), 0.3))[3]!)
      for (let i = 2; i < count; i++) {
        const over = heads[i - 1]!, own = heads[i]!
        expect(Math.hypot(over.x - own.x, over.y - own.y), `${count} ${i}`).toBeGreaterThan(1.28)
      }
      // The hand lies nearly on the desk: no sheet but the one read stands far off it.
      for (let i = 1; i < count; i++) expect(sheetPose(i, count, fanned(0)).rise).toBeLessThan(0.5)
    }
  })

  it('lie with the top sheet nearest the viewer, and fan out with it on the right', () => {
    for (const handling of [SHEAF_AT_REST, { riffled: false, fanned: true, lifted: null, opening: null }]) {
      const rises = Array.from({ length: 5 }, (_, i) => sheetPose(i, 5, handling).rise)
      for (let i = 1; i < 5; i++) expect(rises[i - 1]!).toBeGreaterThan(rises[i]!)
    }
    const fanned = { riffled: false, fanned: true, lifted: null, opening: null }
    // Turned clockwise, its head to the right; the bottom one's to the left.
    expect(sheetMiddle(sheetPose(0, 5, fanned)).x).toBeGreaterThan(0)
    expect(sheetMiddle(sheetPose(4, 5, fanned)).x).toBeLessThan(0)
  })

  it('spread on a press, lift the sheet pressed, and open it on a second press', () => {
    const spread = pressed(SHEAF_AT_REST, 0, 4)
    expect(spread.open).toBeNull()
    expect(spread.next).toEqual({ riffled: false, fanned: true, lifted: 0, opening: null })
    const other = pressed(spread.next, 2, 4)
    expect(other.open).toBeNull()
    expect(other.next.lifted).toBe(2)
    const opened = pressed(other.next, 2, 4)
    expect(opened.open).toBe(2)
    expect(opened.next.opening).toBe(2)
    // A press on the pin or the block gathers them.
    expect(pressed(other.next, null, 4)).toEqual({ next: SHEAF_AT_REST, open: null })
    // A sheaf with nothing on it opens nothing, however it is pressed.
    expect(pressed(SHEAF_AT_REST, 0, 0)).toEqual({ next: SHEAF_AT_REST, open: null })
    // A sheet that is opening is never opened again, however often it is pressed.
    const opening = { riffled: false, fanned: true, lifted: 2, opening: 2 }
    expect(pressed(opening, 2, 4)).toEqual({ next: opening, open: null })
    expect(pressed(opening, 1, 4).open).toBeNull()
  })

  it('step the lifted sheet round from the ends', () => {
    expect(stepLifted(SHEAF_AT_REST, 3, 1).lifted).toBe(0)
    expect(stepLifted(SHEAF_AT_REST, 3, -1).lifted).toBe(2)
    expect(stepLifted({ riffled: false, fanned: true, lifted: 2, opening: null }, 3, 1).lifted).toBe(0)
    expect(stepLifted({ riffled: false, fanned: true, lifted: 0, opening: null }, 3, -1).lifted).toBe(2)
  })
})

// ── the sheets, read ──────────────────────────────────────────────────

/** A signature for a stand-in, made at run time. */
const sigOf = (n: number): string => n.toString(16).padStart(64, '0')

interface StandIn { hive: SheafHive; emitted: { effect: string; payload: unknown }[]; reads: string[] }

/**
 * A journal `cigars` holding four entries, one of which cannot be read, a
 * tile that is not an entry, and the participant standing on the sheaf's own
 * tile under the second entry.
 */
function standInHive(here: readonly string[] = ['cigars', 'padron-2026-12-02-aa11bb', 'sheaf']): StandIn {
  const entries = [
    { name: 'padron-2026-11-30-0a0b0c', when: 1_796_000_000, cigar: 1, text: 'Cedar, then cocoa.' },
    { name: 'padron-2026-12-02-aa11bb', when: 1_796_200_000, cigar: 1, text: 'The one I stand in.' },
    { name: 'oliva-2026-12-05-c0ffee', when: 1_796_500_000, cigar: 2, text: 'Pepper on the retrohale.' },
    { name: 'davidoff-2026-12-07-123abc', when: 1_796_700_000, cigar: 3, text: '' },
    { name: 'arturo-2026-12-08-fedcba', when: 1_796_800_000, cigar: 0, text: '', unread: true },
  ]
  const bySig = new Map<string, Record<string, unknown>>()
  const byPath = new Map<string, Record<string, unknown>>()
  const kids: string[] = []
  entries.forEach((entry, i) => {
    const layer = { name: entry.name, journal: [sigOf(100 + i)] }
    bySig.set(sigOf(10 + i), layer)
    byPath.set(`cigars/${entry.name}`, layer)
    kids.push(sigOf(10 + i))
  })
  const notes = { name: 'notes' }
  bySig.set(sigOf(9), notes)
  kids.push(sigOf(9))
  byPath.set('cigars', { name: 'cigars', children: kids })
  byPath.set('', { children: [sigOf(8)] })
  bySig.set(sigOf(8), byPath.get('cigars')!)
  const reads: string[] = []
  const emitted: StandIn['emitted'] = []
  const hive: SheafHive = {
    here: () => [...here],
    history: {
      sign: async lineage => `path:${lineage.explorerSegments().join('/')}`,
      currentLayerAt: async sig => byPath.get(sig.slice('path:'.length)) ?? null,
      getLayerBySig: async sig => bySig.get(sig) ?? null,
    },
    bytes: { getResource: async () => null },
    store: {
      read: async (at): Promise<EntryRead> => {
        reads.push(at.join('/'))
        const entry = entries.find(one => `cigars/${one.name}` === at.join('/'))
        if (!entry) return { from: 'none' }
        if (entry.unread) return { from: 'unread', sig: sigOf(200), refusal: 'notHeld' } as unknown as EntryRead
        return {
          from: 'journal', sig: sigOf(300 + entries.indexOf(entry)), text: entry.text, wordsHeld: true,
          journal: { when: entry.when, salt: '0'.repeat(32), sig: sigOf(300), ...(entry.cigar ? { cigar: sigOf(entry.cigar) } : {}) },
        } as EntryRead
      },
    },
    catalog: {
      cigars: () => [
        { sig: sigOf(1), record: { brand: 'padron', line: '1964-anniversary', vitola: 'torpedo', sig: sigOf(1) }, written: { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' } },
        { sig: sigOf(2), record: { brand: 'oliva', line: 'serie-v', vitola: 'robusto', sig: sigOf(2) } },
      ],
    },
    emit: (effect, payload) => { emitted.push({ effect, payload }) },
    locale: () => 'en',
  }
  return { hive, emitted, reads }
}

/** A journal at `home` holding exactly `entries`, in that order, every one readable. */
function listedHive(home: readonly string[], entries: readonly { name: string; when: number; cigar?: number }[]): StandIn {
  const bySig = new Map<string, Record<string, unknown>>()
  const byPath = new Map<string, Record<string, unknown>>()
  const kids = entries.map((entry, i) => {
    const layer = { name: entry.name, journal: [sigOf(5000 + i)] }
    bySig.set(sigOf(1000 + i), layer)
    byPath.set([...home, entry.name].join('/'), layer)
    return sigOf(1000 + i)
  })
  byPath.set(home.join('/'), { name: home.at(-1), children: kids })
  const reads: string[] = []
  const emitted: StandIn['emitted'] = []
  return {
    reads, emitted,
    hive: {
      here: () => [...home],
      history: {
        sign: async lineage => `path:${lineage.explorerSegments().join('/')}`,
        currentLayerAt: async sig => byPath.get(sig.slice('path:'.length)) ?? null,
        getLayerBySig: async sig => bySig.get(sig) ?? null,
      },
      bytes: { getResource: async () => null },
      store: {
        read: async (at): Promise<EntryRead> => {
          reads.push(at.join('/'))
          const entry = entries.find(one => [...home, one.name].join('/') === at.join('/'))
          if (!entry) return { from: 'none' }
          return {
            from: 'journal', sig: sigOf(9000), text: 'Cedar.', wordsHeld: true,
            journal: { when: entry.when, salt: '0'.repeat(32), sig: sigOf(9001), ...(entry.cigar ? { cigar: sigOf(entry.cigar) } : {}) },
          } as unknown as EntryRead
        },
      },
      catalog: { cigars: () => [] },
      emit: (effect, payload) => { emitted.push({ effect, payload }) },
      locale: () => 'en',
    },
  }
}

describe('the earlier sheets', () => {
  it('are found in the journal of the entry the participant stands in', async () => {
    const { hive } = standInHive()
    expect(standing(['cigars', 'x', 'sheaf'])).toEqual(['cigars', 'x'])
    expect(standing(['cigars', 'x', 'Sheaf'])).toEqual(['cigars', 'x'])
    expect(await journalOf(['cigars', 'padron-2026-12-02-aa11bb', 'sheaf'], hive.history!)).toEqual({
      home: ['cigars'], entry: ['cigars', 'padron-2026-12-02-aa11bb'],
    })
    // Standing in the journal itself, every entry in it is earlier.
    expect(await journalOf(['cigars'], hive.history!)).toEqual({ home: ['cigars'], entry: null })
  })

  it('are the journal\'s entries, newest first, less the one stood in and the ones that cannot be read', async () => {
    const { hive, reads } = standInHive()
    const read = await readSheaf(hive, { order: 'newest', shown: 5 })
    // Four entries besides the one stood in; one of them cannot be read.
    expect(read.count).toBe(4)
    expect(read.sheets.map(sheet => sheet.segments.at(-1))).toEqual([
      'davidoff-2026-12-07-123abc', 'oliva-2026-12-05-c0ffee', 'padron-2026-11-30-0a0b0c',
    ])
    expect(reads).not.toContain('cigars/padron-2026-12-02-aa11bb')
    expect(reads).not.toContain('cigars/notes')
    // The cigar as written where it was written, as the record folds it where not, and none where neither.
    expect(read.sheets.map(sheet => sheet.cigar)).toEqual(['', 'oliva serie v robusto', 'Padrón 1964 Anniversary Torpedo'])
  })

  it('read only as many as are shown, the oldest first when asked', async () => {
    const { hive, reads } = standInHive()
    const read = await readSheaf(hive, { order: 'oldest', shown: 1 })
    expect(read.sheets.map(sheet => sheet.segments.at(-1))).toEqual(['padron-2026-11-30-0a0b0c'])
    expect(read.count).toBe(4)
    expect(reads.length).toBeLessThanOrEqual(1 + SHEAF_SPARE)
  })

  it('put a new smoke with no cigar yet on top, among many named ones', async () => {
    const named = Array.from({ length: 9 }, (_, i) => ({ name: `oliva-2026-11-${String(10 + i).padStart(2, '0')}-${(0xa0 + i).toString(16)}0b0c`, when: 1_795_000_000 + i * 86_400 }))
    const newest = { name: '2026-12-09-3f9a1c', when: 1_796_000_000 }
    const { hive } = listedHive(['cigars'], [newest, ...named])
    const read = await readSheaf(hive, { order: 'newest', shown: 5 })
    expect(read.sheets[0]!.segments.at(-1)).toBe('2026-12-09-3f9a1c')
    expect(read.count).toBe(10)
    const oldest = await readSheaf(hive, { order: 'oldest', shown: 1 })
    expect(oldest.sheets[0]!.segments.at(-1)).toBe(named[0]!.name)
  })

  it('look at every entry of a large journal, the newest last in its order, and count them all', async () => {
    const many = Array.from({ length: 450 }, (_, i) => {
      const day = new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)
      return { name: `padron-${day}-${(0x1000 + i).toString(16)}`, when: 1_735_689_600 + i * 86_400 }
    })
    const { hive, reads } = listedHive(['cigars'], many)
    const read = await readSheaf(hive, { order: 'newest', shown: 3 })
    expect(read.count).toBe(450)
    expect(read.sheets.map(sheet => sheet.segments.at(-1))).toEqual([many[449]!.name, many[448]!.name, many[447]!.name])
    // Only what is shown (and the spare) is read through the store.
    expect(reads.length).toBeLessThanOrEqual(3 + SHEAF_SPARE)
  })

  it('ask the scene for a cigar\'s record where it lends content, and never the store', async () => {
    const { hive } = listedHive(['cigars'], [{ name: 'padron-2026-12-01-0a0b0c', when: 1_796_000_000, cigar: 7 }])
    const asked: string[] = []
    let store = 0
    const lent: SheafHive = {
      ...hive,
      catalog: null,
      bytes: { ...hive.bytes!, getResource: async () => { store++; return null } },
      resource: async sig => { asked.push(sig); return null },
    }
    const read = await readSheaf(lent, { order: 'newest', shown: 5 })
    expect(read.sheets).toHaveLength(1)
    expect(asked).toEqual([sigOf(7)])
    expect(store).toBe(0)
    // Where no scene lends content, the store is asked.
    const { resource: _lent, ...bare } = lent
    await readSheaf(bare, { order: 'newest', shown: 5 })
    expect(store).toBe(1)
  })

  it('are none where the hive is not there, and never throw', async () => {
    expect(await readSheaf({ here: () => ['a'], emit: () => undefined, locale: () => 'en' }, { order: 'newest', shown: 5 })).toEqual({ sheets: [], count: 0 })
    const { hive } = standInHive()
    const broken: SheafHive = { ...hive, history: { ...hive.history!, currentLayerAt: async () => { throw new Error('gone') } } }
    expect(await readSheaf(broken, { order: 'newest', shown: 5 })).toEqual({ sheets: [], count: 0 })
  })

  it('open an entry as the scene opens one, and make nothing', async () => {
    const { hive, emitted } = standInHive()
    const source = hiveSheaf(hive)
    expect(source.held({ order: 'newest', shown: 5 })).toBeNull()
    const read = await source.read({ order: 'newest', shown: 5 })
    expect(source.held({ order: 'newest', shown: 5 })).toEqual(read)
    expect(emitted).toEqual([])
    source.open(read.sheets[1]!)
    expect(emitted).toHaveLength(1)
    expect(emitted[0]!.effect).toBe('view:open-for-tile')
    expect(emitted[0]!.payload).toMatchObject({ view: JOURNAL_VIEW, segments: ['cigars', 'oliva-2026-12-05-c0ffee'] })
    expect(typeof (emitted[0]!.payload as { at: unknown }).at).toBe('number')
  })

  it('write the day as one run, with none of the marks that scatter a date written right to left', () => {
    const said = faceDay(1_796_000_000, 'ar')
    expect(said).not.toMatch(/[\u061c\u200e\u200f]/)
    expect(said.length).toBeGreaterThan(0)
  })

  it('know the day an entry is named for, with a cigar or with none yet', () => {
    expect(nameDay('padron-2026-12-02-aa11bb')).toBe(20261202)
    expect(nameDay('2026-12-09-3f9a1c')).toBe(20261209)
    expect(nameDay('notes')).toBe(0)
  })
})

// ── a face ────────────────────────────────────────────────────────────

/** A brush's measure, faked: every letter half an em. */
const pxOf = (font: string): number => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 10)
const halfEm: TextMeasurer = { width: (text, font) => Array.from(text).length * 0.5 * pxOf(font) }
const say = (key: string, params?: Record<string, string | number>): string => sheafWord(key, params)

const sheet = (over: Partial<SheafSheet> = {}): SheafSheet => ({
  segments: ['cigars', 'x'], sig: sigOf(1), when: 1_796_500_000, cigar: 'Oliva Serie V Robusto', text: 'Pepper.', wordsHeld: true, ...over,
})

describe('a sheet\'s face', () => {
  it('says the day, the cigar and the words, inside the sheet and above its foot', () => {
    const face = layoutFace(sheet(), halfEm, say, 'en')
    expect(face.lines.map(line => line.role)).toEqual(['day', 'cigar', 'words'])
    expect(face.lines[0]!.text).toBe(faceDay(1_796_500_000, 'en'))
    expect(face.lines[1]!.text).toBe('Oliva Serie V Robusto')
    expect(face.lines[2]!.text).toBe('Pepper.')
    expect(face.more).toBe(false)
    expect(face.rule).not.toBeNull()
    expect(face.lines[1]!.ink).toBe(LOOK.inkLoud)
    expect(face.lines[2]!.ink).toBe(LOOK.inkPlain)
  })

  it('never cuts the words silently: a sheet that goes on ends in the words\' own "…"', () => {
    const long = Array.from({ length: 80 }, (_, i) => `word${i}`).join(' ')
    const face = layoutFace(sheet({ text: long }), halfEm, say, 'en')
    expect(face.more).toBe(true)
    const last = face.lines.at(-1)!
    expect(last.text.endsWith('…')).toBe(true)
    for (const line of face.lines) {
      expect(line.width, line.text).toBeLessThanOrEqual(FACE_MEASURE + 1e-6)
      expect(line.x).toBeGreaterThanOrEqual(FACE_MARGIN)
      expect(line.x + line.width).toBeLessThanOrEqual(FACE.wide - FACE_MARGIN + 1e-6)
      expect(line.baseline).toBeLessThanOrEqual(FACE.tall - FACE_FOOT)
    }
  })

  it('says so when it has no cigar, no words, or words this hive does not hold', () => {
    const unnamed = layoutFace(sheet({ cigar: '' }), halfEm, say, 'en')
    expect(unnamed.lines.find(line => line.role === 'cigar')!.text).toBe(sheafEnglish(SHEAF_KEYS.unnamed))
    expect(unnamed.lines.find(line => line.role === 'cigar')!.ink).toBe(LOOK.inkPlain)
    const note = (face: ReturnType<typeof layoutFace>): string => face.lines.filter(line => line.role === 'note').map(line => line.text).join(' ')
    expect(note(layoutFace(sheet({ text: '' }), halfEm, say, 'en'))).toBe(sheafEnglish(SHEAF_KEYS.blank))
    expect(note(layoutFace(sheet({ wordsHeld: false, text: '' }), halfEm, say, 'en'))).toBe(sheafEnglish(SHEAF_KEYS.unheld))
  })

  it('invites the first sheet where there is none yet', () => {
    const empty = layoutFace(null, halfEm, say, 'en')
    expect(empty.lines.map(line => line.text).join(' ')).toBe(sheafEnglish(SHEAF_KEYS.empty))
    expect(empty.lines.every(line => line.ink === LOOK.inkLoud)).toBe(true)
  })

  it('sets nothing in the quiet ink: an earlier sheet is read small', () => {
    for (const face of [layoutFace(sheet(), halfEm, say, 'en'), layoutFace(sheet({ cigar: '', text: '' }), halfEm, say, 'en'), layoutFace(null, halfEm, say, 'en')]) {
      for (const line of face.lines) expect([LOOK.inkLoud, LOOK.inkPlain], line.text).toContain(line.ink)
    }
  })

  it('sets a right-to-left line from the right', () => {
    const face = layoutFace(sheet({ text: 'نكهة الأرز ثم الكاكاو' }), halfEm, say, 'ar')
    const words = face.lines.find(line => line.role === 'words')!
    expect(words.direction).toBe('rtl')
    expect(words.x + words.width).toBeCloseTo(FACE.wide - FACE_MARGIN, 6)
  })
})

// ── the slip ──────────────────────────────────────────────────────────

describe('the slip on the pin, the kit\'s paper tag hung from its top', () => {
  const room = SLIP.wide - 40
  const layoutSlip = (count: string, words: string, measurer: TextMeasurer) => {
    const laid = layoutHungTag(count, words, measurer, SLIP_PX_PER_UNIT, SLIP_SIZE)
    return { count: laid.words, words: laid.note, wide: laid.wide, tall: laid.tall }
  }

  it('is as large as the slip the sheaf hangs on its pin', () => {
    const slip = layoutSlip('9', 'Earlier sheets', halfEm)
    expect([slip.wide, slip.tall]).toEqual([SLIP.wide, SLIP.tall])
  })
  const widthOf = (text: string, font: string): number => halfEm.width(text, font)

  it('sets the count large and what it counts under it, inside the slip', () => {
    const slip = layoutSlip('9', 'Earlier sheets', halfEm)
    expect(slip.count.text).toBe('9')
    expect(slip.count.px).toBeGreaterThan(slip.words.px)
    expect(slip.words.lines.join(' ')).toBe('Earlier sheets')
    for (const baseline of [slip.count.baseline, ...slip.words.baselines]) expect(baseline).toBeLessThan(SLIP.tall)
  })

  it('leaves a full line between the two lines of what it counts, so a tall script does not touch itself', () => {
    const slip = layoutSlip('120', 'Feuilles précédentes', halfEm)
    expect(slip.words.lines).toHaveLength(2)
    expect(slip.words.baselines[1]! - slip.words.baselines[0]!).toBeGreaterThanOrEqual(slip.words.px * 1.15)
  })

  it('breaks a long language onto a second line rather than squeezing it below its floor', () => {
    for (const words of ['Feuilles précédentes', 'Lembaran terdahulu', 'Frühere Blätter', 'الأوراق السابقة']) {
      const slip = layoutSlip('120', words, halfEm)
      expect(slip.words.lines.length, words).toBeLessThanOrEqual(2)
      expect(slip.words.px, words).toBeGreaterThanOrEqual(50)
      for (const line of slip.words.lines) expect(widthOf(line, slip.words.font), line).toBeLessThanOrEqual(room + 1e-6)
      expect(widthOf(slip.count.text, slip.count.font)).toBeLessThanOrEqual(room + 1e-6)
    }
  })
})

// ── brought up to be read ─────────────────────────────────────────────

describe('the sheaf, brought up to be read', () => {
  /** A screen seen straight on through a pinhole: the sheaf stands with its
   *  middle at (x, y) on the screen, `unit` CSS pixels to one of its units,
   *  `distance` of its units from the eye. */
  const screen = (width: number, height: number, x: number, y: number, unit: number, distance = 300): SheafSight => ({
    width, height,
    project: (px, py, pz) => {
      // Where the point is from the eye's axis, in the sheaf's units, and
      // how much nearer the eye it is.
      const across = (x - width / 2) / unit + px, up = (height / 2 - y) / unit + py
      const k = distance / (distance - pz)
      return { x: width / 2 + across * unit * k, y: height / 2 - up * unit * k }
    },
  })
  // The hand of five with the top one drawn up, and that one with the slip, as the sheaf boxes them.
  const boxOf = (points: readonly { x: number; y: number }[]) => ({
    x0: Math.min(...points.map(p => p.x)), y0: Math.min(...points.map(p => p.y)),
    x1: Math.max(...points.map(p => p.x)), y1: Math.max(...points.map(p => p.y)),
  })
  const hand: SheafHandling = { riffled: false, fanned: true, lifted: 0, opening: null }
  const poses = Array.from({ length: 5 }, (_, i) => sheetPose(i, 5, hand, 0.3))
  const fanBox = boxOf([...poses.flatMap(pose => sheetCorners(pose)), ...slipCorners(SHEAF_FAN.shift)])
  const readBox = boxOf([...sheetCorners(poses[0]!), ...slipCorners(SHEAF_FAN.shift)])
  const placed = (sight: SheafSight, reach: NonNullable<ReturnType<typeof reachFor>>, box: typeof fanBox) => {
    const a = sight.project(reach.x + box.x0 * reach.scale, reach.y + box.y1 * reach.scale, reach.z)!
    const b = sight.project(reach.x + box.x1 * reach.scale, reach.y + box.y0 * reach.scale, reach.z)!
    const o = sight.project(reach.x, reach.y, reach.z)!, one = sight.project(reach.x + reach.scale, reach.y, reach.z)!
    return { left: a.x, top: a.y, right: b.x, bottom: b.y, unit: one.x - o.x }
  }

  it('draws a sheaf from the shelf at reading size, whole on a wide screen, wherever it stood', () => {
    for (const [x, y] of [[720, 450], [1300, 840], [60, 60]] as const) {
      const sight = screen(1440, 900, x, y, 4.5)
      const reach = reachFor(sight, fanBox, readBox)!
      const at = placed(sight, reach, fanBox)
      expect(at.unit, `${x},${y}`).toBeGreaterThanOrEqual(SHEAF_READ.least - 1e-6)
      expect(at.left).toBeGreaterThanOrEqual(0)
      expect(at.right).toBeLessThanOrEqual(1440)
      expect(at.top).toBeGreaterThanOrEqual(0)
      expect(at.bottom).toBeLessThanOrEqual(900)
      expect(reach.z).toBeGreaterThan(0)
    }
  })

  it('keeps the sheet being read and the slip whole on a phone, the hand running off the sides', () => {
    const sight = screen(375, 812, 330, 700, 2.5)
    const reach = reachFor(sight, fanBox, readBox)!
    const at = placed(sight, reach, readBox)
    expect(at.unit).toBeGreaterThanOrEqual(SHEAF_READ.least - 1e-6)
    expect(at.left).toBeGreaterThanOrEqual(0)
    expect(at.right).toBeLessThanOrEqual(375)
    expect(at.top).toBeGreaterThanOrEqual(0)
    expect(at.bottom).toBeLessThanOrEqual(812)
  })

  it('is never drawn smaller than where it stands', () => {
    const sight = screen(1440, 900, 720, 450, 80)
    expect(reachFor(sight, fanBox, readBox)!.scale).toBe(1)
  })
})

// ── the bee ───────────────────────────────────────────────────────────

describe('the sheaf\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the word with its role, and brings the sheaf only when the registry is asked to', async () => {
    await import('./sheaf.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['sheaf'])
    expect(registry.roleOf('sheaf')).toBe('stack')
    expect(registry.named('sheaf')).toBeUndefined()

    const [brought] = await registry.load(['sheaf'])
    expect(brought?.name).toBe('sheaf')
    expect(decorRole(brought!)).toBe('stack')
    expect(registry.named('sheaf')).toBe(brought)
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./sheaf.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.SheafDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

// ── the directory ─────────────────────────────────────────────────────

describe('the sheaf\'s directory', () => {
  it('has the parts every artifact has', () => {
    const names = readdirSync(here)
    for (const part of ['sheaf.drone.ts', 'sheaf-decor.ts', 'sheaf.fixtures.ts', 'sheaf.spec.ts']) expect(names).toContain(part)
  })

  it('has its words/ fragment in all fourteen locales, every key under journal.sheaf and every text said', () => {
    const fragment = WORDS as Record<string, Record<string, string>>
    expect(Object.keys(fragment).sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    const keys = Object.keys(fragment.en!).sort()
    expect(keys).toEqual(Object.values(SHEAF_KEYS).sort())
    const tokens = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]!).sort()
    for (const [locale, words] of Object.entries(fragment)) {
      expect(Object.keys(words).sort(), locale).toEqual(keys)
      for (const key of keys) {
        expect(key.startsWith('journal.sheaf.')).toBe(true)
        expect(words[key]!.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
        expect(tokens(words[key]!), `${locale} ${key}`).toEqual(tokens(fragment.en![key]!))
        // Translated, not copied: only the bare "…" line may read as the English does.
        if (locale !== 'en' && key !== SHEAF_KEYS.more) expect(words[key], `${locale} ${key}`).not.toBe(fragment.en![key])
      }
    }
    // Never a bare key: where nobody has the word, its English.
    expect(sheafWord(SHEAF_KEYS.slip, undefined, key => key)).toBe('Earlier sheets')
    expect(sheafWord(SHEAF_KEYS.label, undefined, () => 'un fajo de hojas anteriores')).toBe('un fajo de hojas anteriores')
  })

  it('names no colour of its own: every colour is the look\'s', () => {
    for (const path of sourcesHere().filter(path => !/\.spec\.ts$/.test(path))) {
      const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(code, path).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/)
    }
  })

  it('registers from its bee only, and the bee brings the sheaf\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'sheaf.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./sheaf-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
  })

  it('never makes an entry: nothing in it writes, commits or creates', () => {
    for (const path of sourcesHere().filter(path => !/\.spec\.ts$/.test(path))) {
      const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(code, path).not.toMatch(/\b(createEntry|keep\(|putResource|importTree|commit\w*\()/)
    }
  })
})

// ── what it says ──────────────────────────────────────────────────────

describe('what the sheaf says it painted (milestone 2: it said nothing)', () => {
  const four = { sheets: [sheet({ cigar: 'Monte Verde Corona' }), sheet(), sheet(), sheet()], count: 4 }

  it('says what it is while its sheets are read, and invites the first sheet where there is none', () => {
    expect(sheafSpoken(null, SHEAF_AT_REST, say, 'en').title).toBe(sheafEnglish(SHEAF_KEYS.label))
    expect(sheafSpoken({ sheets: [], count: 0 }, SHEAF_AT_REST, say, 'en').title).toBe(sheafEnglish(SHEAF_KEYS.empty))
  })

  it('says how many sheets it holds, at rest, in the participant\'s numbers', () => {
    expect(sheafSpoken(four, SHEAF_AT_REST, say, 'en').title).toBe('Earlier sheets: 4')
    expect(sheafSpoken({ ...four, count: 1200 }, SHEAF_AT_REST, say, 'de').title).toBe('Earlier sheets: 1.200')
  })

  it('names the sheet a press drew up, its day, and that a second press opens its entry', () => {
    const spread = pressed(SHEAF_AT_REST, 0, 4)
    const said = sheafSpoken(four, spread.next, say, 'en')
    expect(said.title).toBe(sheafEnglish(SHEAF_KEYS.reading, { cigar: 'Monte Verde Corona' }))
    expect(said.date).toBe(faceDay(four.sheets[0]!.when, 'en'))
    expect(said.datetime).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // A sheet with no cigar is said as the sheet says it.
    expect(sheafSpoken({ ...four, sheets: [sheet({ cigar: '' })] }, spread.next, say, 'en').title)
      .toBe(sheafEnglish(SHEAF_KEYS.reading, { cigar: sheafEnglish(SHEAF_KEYS.unnamed) }))
    // Pressed again, it opens the entry it holds, and says so.
    const opened = pressed(spread.next, 0, 4)
    expect(opened.open).toBe(0)
    expect(sheafSpoken(four, opened.next, say, 'en').title).toBe(sheafEnglish(SHEAF_KEYS.opening, { cigar: 'Monte Verde Corona' }))
  })

  it('never throws on a time an entry carries, however far off: there is just no day', () => {
    const spread = pressed(SHEAF_AT_REST, 0, 1).next
    for (const when of [1e13, Number.POSITIVE_INFINITY, Number.NaN, FACE_WHEN_MAX + 1, -5]) {
      expect(faceDay(when, 'en'), String(when)).toBe('')
      expect(faceDatetime(when), String(when)).toBe('')
      const said = sheafSpoken({ sheets: [sheet({ when, cigar: 'Monte Verde Corona' })], count: 1 }, spread, say, 'en')
      expect(said).toEqual({ title: sheafEnglish(SHEAF_KEYS.reading, { cigar: 'Monte Verde Corona' }) })
      expect(() => layoutFace(sheet({ when }), halfEm, say, 'en')).not.toThrow()
    }
    expect(faceDatetime(FACE_WHEN_MAX)).toMatch(/^9999-12-31$|^10000-01-01$|^9999-12-3[01]$/)
  })

  it('gives the day it writes for a machine as the same local day, near midnight too', () => {
    const was = process.env['TZ']
    try {
      for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC']) {
        process.env['TZ'] = zone
        for (const [hour, minute] of [[0, 30], [23, 30]] as const) {
          const when = new Date(2026, 11, 18, hour, minute).getTime() / 1000
          expect(faceDatetime(when), `${zone} ${hour}:${minute}`).toBe('2026-12-18')
          const said = sheafSpoken({ sheets: [sheet({ when })], count: 1 }, pressed(SHEAF_AT_REST, 0, 1).next, say, 'en')
          expect(said.datetime, zone).toBe('2026-12-18')
          expect(said.date, zone).toBe(faceDay(when, 'en'))
          expect(said.date, zone).toContain('18')
        }
      }
    } finally {
      if (was === undefined) delete process.env['TZ']
      else process.env['TZ'] = was
    }
  })

  it('says it in every locale it has words for', () => {
    for (const [locale, words] of Object.entries(WORDS as Record<string, Record<string, string>>)) {
      for (const key of [SHEAF_KEYS.holds, SHEAF_KEYS.reading, SHEAF_KEYS.opening]) expect(words[key], `${locale} ${key}`).toBeTruthy()
      expect(words[SHEAF_KEYS.holds], locale).toContain('{count}')
      expect(words[SHEAF_KEYS.reading], locale).toContain('{cigar}')
      expect(words[SHEAF_KEYS.opening], locale).toContain('{cigar}')
    }
  })
})

describe('a press is never lost (milestone 2: pressed in the room, the sheaf did nothing)', () => {
  // The press itself is proven live by a pointer on the real stage
  // (.tmp/W3-R03/sheaf-drive.ts): a sheaf made before the hive's entry store
  // came read nothing and, pressed, only riffled. Here the code keeps the
  // three ways it now answers such a press from being taken out unseen.
  const code = readFileSync(join(here, 'sheaf-decor.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  it('answers a press with nothing to show by riffling and reading again, then carries it out when the sheets come', () => {
    expect(code).toMatch(/if \(n === 0\) \{ nudge\(\); return \}/)
    expect(code).toMatch(/const nudge = \(\): void => \{[\s\S]{0,400}reread\(\)/)
    expect(code).toMatch(/waitingSince >= 0 && now - waitingSince <= WAIT_FOR_SHEETS/)
  })

  it('reads again when a hand comes near a sheaf that read nothing', () => {
    expect(code).toMatch(/hovered\(on: boolean\): void \{[\s\S]{0,200}if \(on && !gone && readable\(\) === 0\) reread\(\)/)
  })

  it('carries out a press the scene took as a way in that led nowhere', () => {
    expect(code).toMatch(/scene\?\.enter\?\.\(\)\) \{ enteredAt = now; return \}/)
    expect(code).toMatch(/now - enteredAt >= ENTER_GRACE/)
  })
})
