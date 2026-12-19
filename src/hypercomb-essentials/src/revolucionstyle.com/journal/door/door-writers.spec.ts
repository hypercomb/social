// revolucionstyle.com/journal/door/door-writers.spec.ts
//
// THE WRITERS OUTSIDE THE SCENE'S SEAMS KEEP NOTHING ON A DOOR. The scene's
// seams are not the only way a door's page could write: the kit's settings
// (every keep and every name of an artifact's tile goes through one commit),
// the cigar catalog (a cigar kept or added) and the cigar chooser's own hold
// (where no catalog keeps) each write to the hive too. On a door (a published
// visitor shell, or a shell started read-only) each asks the door's light
// question (door-reads.ts) and keeps nothing; off a door each keeps as before.
//
// Those files are not the door's: each case here turns itself on once its
// writer asks the door (it imports door-reads.js), or when JOURNAL_DOOR_SCENE=1
// forces it (with the integration's edits applied in memory).

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { DecorArtifact, DecorPropsSchema } from '../../decor/kit/decor.js'
import type { DecorSettingsServices } from '../../decor/kit/settings/decor-settings.js'

const here = dirname(fileURLToPath(import.meta.url))
const forced = process.env['JOURNAL_DOOR_SCENE'] === '1'
/** Whether a writer asks the door, as the file stands on disk. */
const asks = (...path: string[]): boolean =>
  /from\s+['"](?:\.\.?\/)+(?:journal\/)?door\/door-reads\.js['"]/.test(readFileSync(join(here, ...path), 'utf8'))
const SETTINGS = forced || asks('..', '..', 'decor', 'kit', 'settings', 'decor-settings.ts')
const CATALOG = forced || asks('..', '..', 'cigar', 'cigar-catalog.service.ts')
const CHOOSER = forced || asks('..', 'choices', 'cigar-chooser.ts')

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')

/** The two marks a shell is a door by. */
const asVisitor = (): void => { document.documentElement.dataset['hypercombMode'] = 'visitor' }
const asReadOnly = (): void => { (globalThis as { __HC_READONLY__?: unknown }).__HC_READONLY__ = true }
afterEach(() => {
  delete document.documentElement.dataset['hypercombMode']
  delete (globalThis as { __HC_READONLY__?: unknown }).__HC_READONLY__
})

// ── one store for every writer: what was put in it ────────────────────

const puts: string[] = []
const pools = new Map<string, ArrayBuffer>()
const store = {
  getPool: async (meaning: string) => ({ name: meaning }),
  openPool: async (meaning: string) => (pools.has(meaning) ? { name: meaning } : null),
  getPoolDoc: async (pool: { name: string } | undefined) => (pool ? pools.get(pool.name) ?? null : null),
  putPoolDoc: async (pool: { name: string }, bytes: ArrayBuffer) => { pools.set(pool.name, bytes); return sha(pool.name) },
  putResource: async (_blob: Blob) => { const sig = sha(`put ${puts.length}`); puts.push(sig); return sig },
  getResource: async (_sig: string) => null,
}

type Settings = typeof import('../../decor/kit/settings/decor-settings.js')
type Catalog = typeof import('../../cigar/cigar-catalog.service.js')
type Chooser = typeof import('../choices/cigar-chooser.js')
let settings: Settings
let catalog: Catalog
let chooser: Chooser

beforeAll(async () => {
  Object.defineProperty(window, 'ioc', {
    configurable: true,
    value: {
      get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined),
      register: () => undefined,
      whenReady: (key: string, cb: (value: unknown) => void) => { if (key === '@hypercomb.social/Store') cb(store) },
    },
  })
  // Loaded here, after the hive's services are there, and not inside a case:
  // on a busy machine the first load alone can outlast a case's time limit.
  ;[settings, catalog, chooser] = await Promise.all([
    import('../../decor/kit/settings/decor-settings.js'),
    import('../../cigar/cigar-catalog.service.js'),
    import('../choices/cigar-chooser.js'),
  ])
}, 120_000)

// ── the kit's settings ────────────────────────────────────────────────

const PEN_SCHEMA = { nib: { kind: 'choice', default: 'medium', options: ['fine', 'medium', 'broad'] } } as const satisfies DecorPropsSchema
const PEN: DecorArtifact<typeof PEN_SCHEMA> = {
  name: 'pen', label: 'pen', role: 'tool', schema: PEN_SCHEMA,
  make: () => { throw new Error('never made here') },
}

/** A hive with one pen tile at /a/pen, and every commit made to it. */
function penHive(): { services: DecorSettingsServices; commits: string[] } {
  const commits: string[] = []
  const services: DecorSettingsServices = {
    traits: () => undefined,
    history: () => ({
      getLayerBySig: async () => null,
      sign: async lineage => '/' + lineage.explorerSegments().join('/'),
      currentLayerAt: async location => (location === '/a/pen' ? ({ name: 'pen' } as never) : null),
    }),
    store: () => store,
    committer: () => ({ update: async segments => { commits.push(segments.join('/')); return sha(`commit ${commits.length}`) } }),
  }
  return { services, commits }
}

describe.skipIf(!SETTINGS)('the kit\'s settings on a door', () => {
  it('off a door a pen\'s nib is kept on its tile', async () => {
    const hive = penHive()
    const before = puts.length
    const kept = await new settings.DecorSettings(hive.services).keep(['a', 'pen'], PEN, { nib: 'fine' })
    expect(kept).toMatchObject({ kept: true, tile: ['a', 'pen'] })
    expect(hive.commits).toEqual(['a/pen'])
    expect(puts.length).toBe(before + 1)
  })

  it.each([['a published door', asVisitor], ['a shell started read-only', asReadOnly]])('on %s nothing is kept or named, nothing put, nothing committed', async (_door, mark) => {
    mark()
    const hive = penHive()
    const before = puts.length
    const kit = new settings.DecorSettings(hive.services)
    const kept = await kit.keep(['a', 'pen'], PEN, { nib: 'fine' })
    expect(kept).toMatchObject({ kept: false, why: 'unavailable', props: { nib: 'medium' } })
    const named = await kit.name(['a', 'pen'], PEN, sha('another pen'))
    expect(named).toMatchObject({ kept: false, why: 'unavailable' })
    expect(hive.commits).toEqual([])
    expect(puts.length).toBe(before)
    // What it answers is said as the kit says an unkept setting.
    expect(settings.decorSettingsSaying('pen', kept)?.key).toBe('journal.settings.not-kept')
  })
})

// ── the cigar catalog ─────────────────────────────────────────────────

describe.skipIf(!CATALOG)('the cigar catalog on a door', () => {
  it('off a door a cigar written is kept: its bytes are held', async () => {
    const before = puts.length
    const made = await new catalog.CigarCatalogService().keep({ brand: 'Padron', line: '1964' })
    expect(made.ok).toBe(true)
    expect(puts.length).toBe(before + 1)
  })

  it.each([['a published door', asVisitor], ['a shell started read-only', asReadOnly]])('on %s a cigar written is read as a record and nothing is held, mine or added', async (_door, mark) => {
    mark()
    const before = puts.length
    const kept = new catalog.CigarCatalogService()
    const made = await kept.keep({ brand: 'Padron', line: '1964' })
    // The record is a pure hash of the words: it is made, and only that.
    expect(made.ok).toBe(true)
    expect(kept.cigars().map(cigar => cigar.sig)).toEqual([])
    expect(await kept.add({ brand: 'Padron', line: '1964', name: 'Anniversary', vitola: 'Robusto', wrapper: 'Maduro', origin: 'Nicaragua', strength: 'full' } as never)).toBe('')
    expect(puts.length).toBe(before)
  })
})

// ── the cigar chooser's own hold ──────────────────────────────────────

describe.skipIf(!CHOOSER)('the cigar chooser\'s hold on a door', () => {
  it('off a door, where no catalog keeps, the record\'s bytes are held', async () => {
    const before = puts.length
    const made = await chooser.cigarChooser({ catalog: () => null }).kept({ brand: 'Oliva', line: 'Serie V' })
    expect(made.ok).toBe(true)
    expect(puts.length).toBe(before + 1)
  })

  it.each([['a published door', asVisitor], ['a shell started read-only', asReadOnly]])('on %s nothing is held', async (_door, mark) => {
    mark()
    const before = puts.length
    const made = await chooser.cigarChooser({ catalog: () => null }).kept({ brand: 'Oliva', line: 'Serie V' })
    expect(made.ok).toBe(true)
    expect(puts.length).toBe(before)
  })
})
