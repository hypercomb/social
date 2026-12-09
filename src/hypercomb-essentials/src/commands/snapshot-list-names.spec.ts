// commands/snapshot-list-names.spec.ts
//
// A LIST THAT POINTS SOMEWHERE ELSE IS NOT A LIST.
//
// `/snapshot list` and a bare `/restore` used to say "see the activity
// log" and carry only a count. They could not keep that promise: the
// activity log dismisses its own entries after ten seconds (four on a
// phone, where it shows ONE at a time), so the lines were gone before the
// toast was read. jwize hit exactly this on 2026-12-08 — "snapshot list
// show a mesage but no list", then "if they are autonamed it makes no
// sense", which is the sharper half: a bare `/snapshot` auto-names
// `snapshot-N`, `/restore <name>` needs that word as an argument, and the
// only gesture that could have taught it to you was the one that already
// needed you to know it.
//
// So these tests hold one line: the words a participant has to TYPE are in
// the message itself, in every language, and completions know them before
// the command has ever been run.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..', '..')
const catalogDir = join(root, 'hypercomb-shared', 'i18n')

const registrations = new Map<string, unknown>()
const ioc = {
  register: (key: string, value: unknown) => registrations.set(key, value),
  get: (key: string) => registrations.get(key),
  whenReady: () => { /* unused here */ },
}
;(globalThis as unknown as { window: unknown }).window = { ioc }
;(globalThis as unknown as { ioc: unknown }).ioc = ioc

type Rec = { seal: string; label: string; at: number }
let records: Rec[] = []
let reads = 0

// The real `snapshotNames` — only the READ is stubbed, so the formatting
// under test is the shipped formatting.
vi.mock('../history/snapshots-slot.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../history/snapshots-slot.js')>()
  return { ...actual, readSnapshots: vi.fn(async () => { reads++; return records }) }
})
vi.mock('../history/seal-restore.js', () => ({ applySealAt: vi.fn(async () => ({ changed: 0, failed: 0 })) }))

const { EffectBus, I18N_IOC_KEY } = await import('@hypercomb/core')
const { snapshotNames, SNAPSHOT_NAMES_SHOWN } = await import('../history/snapshots-slot.js')
const { inWords, fill } = await import('./in-words.js')
const { SnapshotQueenBee } = await import('./snapshot.queen.js')
const { RestoreQueenBee } = await import('./restore.queen.js')

const rec = (label: string, seal = 'a'): Rec => ({ label, seal: seal.repeat(64).slice(0, 64), at: 0 })

const toasts: string[] = []
beforeEach(() => {
  EffectBus.clear()
  toasts.length = 0
  records = []
  reads = 0
  registrations.delete(I18N_IOC_KEY)
  registrations.set('@hypercomb.social/Lineage', { explorerSegments: () => [] })
  EffectBus.on<{ message: string }>('toast:show', ({ message }) => { toasts.push(message) })
})

describe('snapshotNames', () => {
  it('says the newest first, because that is the one being reached for', () => {
    const { names, more } = snapshotNames([rec('oldest'), rec('middle'), rec('newest')])
    expect(names).toBe('newest, middle, oldest')
    expect(more).toBe(0)
  })

  it('counts the rest rather than running off the end of a one-line toast', () => {
    const many = Array.from({ length: SNAPSHOT_NAMES_SHOWN + 3 }, (_, i) => rec(`snapshot-${i + 1}`))
    const { names, more } = snapshotNames(many)
    expect(names.split(', ')).toHaveLength(SNAPSHOT_NAMES_SHOWN)
    expect(names.split(', ')[0]).toBe(`snapshot-${many.length}`)
    expect(more).toBe(3)
  })

  it('shows an unlabelled record by its seal instead of hiding that it exists', () => {
    const { names } = snapshotNames([rec('  ', 'b')])
    expect(names).toBe('b'.repeat(8))
  })

  it('never claims more than it shows when the list is short', () => {
    expect(snapshotNames([rec('one')]).more).toBe(0)
  })
})

describe('/snapshot list', () => {
  it('puts the names in the message, not a pointer at a log that fades', async () => {
    records = [rec('before the redesign'), rec('snapshot-2')]
    await new SnapshotQueenBee().invoke('list')
    const said = toasts.join(' ')
    expect(said).toContain('snapshot-2')
    expect(said).toContain('before the redesign')
    expect(said.toLowerCase()).not.toContain('activity log')
  })

  it('still says plainly when there are none', async () => {
    await new SnapshotQueenBee().invoke('list')
    expect(toasts.join(' ')).toContain('No snapshots yet')
  })
})

describe('a bare /restore', () => {
  it('names what can be restored, so the argument it asks for is knowable', async () => {
    records = [rec('snapshot-1'), rec('before restore to "snapshot-1"')]
    await new RestoreQueenBee().invoke('')
    const said = toasts.join(' ')
    expect(said).toContain('snapshot-1')
    expect(said).toContain('before restore to "snapshot-1"')
    expect(said.toLowerCase()).not.toContain('activity log')
  })

  it('offers completions before the command has ever been run', async () => {
    records = [rec('before the redesign')]
    const restore = new RestoreQueenBee()

    // The first ask is cold — it kicks off the read rather than guessing.
    expect(restore.slashComplete('')).toEqual([])
    await vi.waitFor(() => expect(reads).toBeGreaterThan(0))
    expect(restore.slashComplete('')).toEqual(['before the redesign'])
    expect(restore.slashComplete('before')).toEqual(['before the redesign'])
    expect(restore.slashComplete('zzz')).toEqual([])
  })

  it('does not read once per keystroke while the index is empty', async () => {
    const restore = new RestoreQueenBee()
    restore.slashComplete('a')
    restore.slashComplete('ab')
    restore.slashComplete('abc')
    expect(reads).toBeLessThanOrEqual(1)
  })
})

describe('every catalog', () => {
  const locales = readdirSync(catalogDir).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''))

  it('covers more than English, so this is worth holding', () => {
    expect(locales.length).toBeGreaterThan(1)
  })

  for (const loc of locales) {
    const catalog = JSON.parse(readFileSync(join(catalogDir, `${loc}.json`), 'utf8')) as Record<string, string>

    it(`${loc}: the listing messages carry the names`, () => {
      for (const key of ['snapshot.listed', 'restore.pick']) {
        expect(catalog[key], `${loc} ${key}`).toBeTypeOf('string')
        expect(catalog[key], `${loc} ${key}`).toContain('{names}')
        expect(catalog[key], `${loc} ${key}`).not.toContain('{count}')
      }
      for (const key of ['snapshot.listed-more', 'restore.pick-more']) {
        expect(catalog[key], `${loc} ${key}`).toBeTypeOf('string')
        expect(catalog[key], `${loc} ${key}`).toContain('{names}')
        expect(catalog[key], `${loc} ${key}`).toContain('{more}')
      }
    })
  }
})

describe('inWords', () => {
  it('fills the fallback, because a hive may have no provider yet', () => {
    expect(inWords(undefined, 'snapshot.listed', 'newest first: {names}', { names: 'a, b' }))
      .toBe('newest first: a, b')
  })

  it('prefers the participant’s own wording', () => {
    const i18n = { t: (k: string, p?: Record<string, unknown>) => k === 'x' ? `ja: ${p?.names}` : k }
    expect(inWords(i18n as never, 'x', 'en: {names}', { names: 'a' })).toBe('ja: a')
  })

  it('falls back when a catalog answers with the key itself', () => {
    const i18n = { t: (k: string) => k }
    expect(inWords(i18n as never, 'x', 'en: {names}', { names: 'a' })).toBe('en: a')
  })

  it('leaves a token nobody passed as written, rather than eating the brace', () => {
    expect(fill('{names} and {mystery}', { names: 'a' })).toBe('a and {mystery}')
  })

  // The invariant, not a preference: the fallback must fill BY THE SAME RULE
  // as the catalog, or a hive with a provider and one without say different
  // things — the very split this module exists to close. These three cases
  // are the i18n service's `#interpolate` (hypercomb-runtime), copied as
  // assertions so a drift in either direction fails here.
  it('leaves an undefined value as written, as the catalog does', () => {
    expect(fill('[{names}]', { names: undefined })).toBe('[{names}]')
  })

  it('strings anything else, as the catalog does', () => {
    expect(fill('[{names}]', { names: null })).toBe('[null]')
    expect(fill('[{more}]', { more: 0 })).toBe('[0]')
    expect(fill('[{more}]', { more: false })).toBe('[false]')
  })

  it('fills every occurrence of a token', () => {
    expect(fill('{a} then {a}', { a: 'x' })).toBe('x then x')
  })
})

describe('the live path', () => {
  it('names the snapshots through a real provider too', async () => {
    registrations.set(I18N_IOC_KEY, {
      t: (key: string, params?: Record<string, unknown>) =>
        key === 'snapshot.listed' ? `Tus instantáneas: ${params?.names}` : key,
    })
    records = [rec('uno'), rec('dos')]
    await new SnapshotQueenBee().invoke('list')
    expect(toasts.join(' ')).toBe('Tus instantáneas: dos, uno')
  })
})
