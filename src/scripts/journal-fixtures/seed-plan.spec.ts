// @vitest-environment node
// scripts/journal-fixtures/seed-plan.spec.ts
//
// The seeding as a plan: which origin may be seeded, the steps, the fixture
// they come from, and what a seeded hive must read back as. No browser.
// Then three contracts with the tree the fixture stands on, each read from
// the module that owns it.

import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  ENTRIES, JOURNAL_MARK_TODAY, JOURNAL_PAGE, JOURNAL_TILE, JOURNAL_TRAITS_TODAY, JOURNAL_VIEW, PAGE_PARTS, entryTileName, fixtureHive, pageWords, tileName,
} from './fixture.js'
import { FIXTURES, ROOT } from './lib/paths.js'
import { JOURNAL_ENTRY_MEANING, fixtureJournalRow, sha256Hex } from './lib/protocol.js'
import { describePlan, fingerprint, markStep, seedOrigin, seedPlan, treeProblems, type SeededTree } from './lib/seed-plan.js'

/** The tree a hive reads back as when it holds exactly the fixture. */
const seededTree = (hive = fixtureHive()): SeededTree => ({
  at: [hive.journal],
  exists: true,
  view: { declared: [...hive.traits], has: [...hive.traits], opens: true },
  resolves: hive.traits.map(word => ({ word, rung: 'child' })),
  ownPage: { hasPage: false, text: '' },
  children: [
    ...hive.traits.map(name => name === hive.pageTrait ? { name, hasPage: true, text: pageWords(hive.page) } : { name, hasPage: false, text: '' }),
    ...hive.entries.map(entry => ({ name: entryTileName(entry), hasPage: true, text: pageWords(entry) })),
  ],
})

describe('the origin a seeding may touch', () => {
  it('is a dev shell on this machine, with its port written out', () => {
    expect(seedOrigin('http://localhost:4251')).toEqual({ origin: 'http://localhost:4251', host: 'localhost', port: 4251 })
    expect(seedOrigin(' http://127.0.0.1:4322/ ').origin).toBe('http://127.0.0.1:4322')
    expect(seedOrigin('http://[::1]:4260').host).toBe('[::1]')
  })

  it("is never jwize's hive, the machine relay, or any never-used port", () => {
    expect(() => seedOrigin('http://localhost:4250')).toThrow(/port 4250 is never seeded: jwize's own dev shell and hive/)
    expect(() => seedOrigin('http://127.0.0.1:4250')).toThrow(/never seeded/)
    expect(() => seedOrigin('http://localhost:7777')).toThrow(/port 7777 is never seeded/)
    expect(() => seedOrigin('http://localhost:4297')).toThrow(/port 4297 is never seeded/)
  })

  it('is never another host, another scheme, or more than an origin', () => {
    expect(() => seedOrigin('https://localhost:4251')).toThrow(/over http on this machine/)
    expect(() => seedOrigin('http://hypercomb.io:4251')).toThrow(/only a dev shell on this machine/)
    expect(() => seedOrigin('http://192.168.1.20:4251')).toThrow(/only a dev shell on this machine/)
    expect(() => seedOrigin('http://localhost')).toThrow(/write the port out/)
    expect(() => seedOrigin('http://localhost:4251/cigar-journal')).toThrow(/origin alone/)
    expect(() => seedOrigin('http://someone:secret@localhost:4251')).toThrow(/no name or password/)
    expect(() => seedOrigin('4251')).toThrow(/is not an origin/)
  })

  it('is refused by the command before anything else, the dry run included', () => {
    const tsx = pathToFileURL(join(ROOT, 'node_modules', 'tsx', 'dist', 'loader.mjs')).href
    const run = (...args: string[]) => spawnSync(process.execPath, ['--import', tsx, join(FIXTURES, 'seed-hive.ts'), ...args], { encoding: 'utf8', cwd: ROOT })
    const refused = run('--dry-run', '--origin', 'http://localhost:4250')
    expect(refused.status).toBe(1)
    expect(`${refused.stdout}${refused.stderr}`).toContain('port 4250 is never seeded')
    const dry = run('--dry-run')
    expect(dry.status, dry.stderr).toBe(0)
    expect(dry.stdout).toContain('DRY RUN: no browser is started and nothing is touched.')
    expect(dry.stdout).toContain('/create cigar-journal')
    expect(dry.stdout).toContain('/journal here')
    // The hive is a fixture participant by default, ana; only the three names (or none) are taken.
    expect(dry.stdout).toContain('the hive is the fixture participant ana')
    const stranger = run('--dry-run', '--as', 'dora')
    expect(stranger.status).toBe(1)
    expect(`${stranger.stdout}${stranger.stderr}`).toContain('--as takes one of ana, ben, cleo or none')
    expect(run('--dry-run', '--as', 'none').stdout).toContain('a participant of its own making')
  }, 60_000)
})

describe('the fixture', () => {
  it('is one journal tile, a child per trait, and a few entries', () => {
    const hive = fixtureHive()
    expect(hive.journal).toBe('cigar-journal')
    expect(hive.traits).toEqual([...JOURNAL_TRAITS_TODAY])
    expect(hive.traits).toContain(hive.pageTrait)
    expect(hive.entries.length).toBeGreaterThanOrEqual(3)
    // A hive that declares its own traits is given those, in its order.
    expect(fixtureHive(['cigar', 'scroll', 'cut', 'light', 'moment']).traits).toEqual(['cigar', 'scroll', 'cut', 'light', 'moment'])
  })

  it('names each entry tile cigar, date, suffix, within what a tile may be called', () => {
    const names = ENTRIES.map(entryTileName)
    expect(new Set(names).size).toBe(names.length)
    for (const name of names) {
      expect(name).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*-\d{4}-\d{2}-\d{2}-[0-9a-f]{4}$/)
      expect(name.length).toBeLessThanOrEqual(64)
    }
    expect(names[0]).toBe('vega-alta-robusto-2026-11-02-a1f3')
    // A long name gives way to the date and the suffix, never the other way round.
    const long = entryTileName({ cigar: 'A Very Long Cigar Name That Goes On And On Past Any Sensible Length At All', date: '2026-01-02', suffix: 'beef', parts: {} })
    expect(long.length).toBeLessThanOrEqual(64)
    expect(long.endsWith('-2026-01-02-beef')).toBe(true)
    expect(tileName('  Édition Límitada No. 2 ')).toBe('edition-limitada-no-2')
    // No trait word is also an entry's name.
    for (const name of names) expect(JOURNAL_TRAITS_TODAY).not.toContain(name)
  })

  it("writes a page as today's scene does: the cigar, a line per part, then the words", () => {
    expect(pageWords(JOURNAL_PAGE).split('\n')).toEqual([
      'Vega Alta Robusto',
      'Flavour: Cedar, Leather, Espresso',
      'Strength: Medium to full',
      'Wrapper: Habano',
      'Vitola: Robusto',
      'Burn: Even',
      'Draw: Just right',
      'Pairing: Black coffee',
      '',
      'The first third is all cedar. It settles into leather and stays there.',
    ])
    // A page that is only its parts has no trailing blank line; a part with no answer has no line.
    const bare = pageWords(ENTRIES[2]!)
    expect(bare.endsWith('Pairing: Aged rum')).toBe(true)
    expect(pageWords(ENTRIES[3]!).split('\n').slice(0, 4)).toEqual(['Vega Alta Robusto', 'Strength: Medium to full', 'Burn: Needed relighting', 'Draw: Tight'])
    for (const entry of ENTRIES) for (const part of Object.keys(entry.parts)) expect(PAGE_PARTS).toContain(part)
  })
})

describe('the plan', () => {
  const steps = seedPlan(fixtureHive())

  it('is what a participant would do, in order', () => {
    const said = steps.filter(step => step.kind === 'say').map(step => step.kind === 'say' ? step.line : '')
    expect(said.slice(0, 4)).toEqual(['/go /', '/create cigar-journal', '/go /cigar-journal', '/journal here'])
    expect(said.slice(4, 14)).toEqual(JOURNAL_TRAITS_TODAY.map(word => `/create ${word}`))
    expect(said.slice(14, -1)).toEqual(ENTRIES.map(entry => `/create ${entryTileName(entry)}`))
    expect(said.at(-1)).toBe('/go /')
    // Every line is a command of the hive, never free text that would make a tile by accident.
    for (const line of said) expect(line).toMatch(/^\/(go|create|journal) /)
  })

  it('reaches the mark the same way whatever the hive declares, so the traits can be asked for after it', () => {
    // The view may sleep until it is entered (plan 5.1): its traits are known only after the mark.
    const mark = markStep(steps)
    expect(steps[mark]).toMatchObject({ kind: 'say', line: '/journal here', done: { is: 'opens', at: [JOURNAL_TILE], view: 'journal', mark: JOURNAL_MARK_TODAY } })
    const other = seedPlan(fixtureHive(['cigar', 'cut']))
    expect(markStep(other)).toBe(mark)
    expect(other.slice(0, mark + 1)).toEqual(steps.slice(0, mark + 1))
  })

  it('makes every tile inside the journal tile, and marks the journal before filling it', () => {
    for (const step of steps) {
      if (step.kind !== 'say' || !step.line.startsWith('/create ') || step.line === `/create ${JOURNAL_TILE}`) continue
      expect(step.at).toEqual([JOURNAL_TILE])
      expect(step.done).toMatchObject({ is: 'child', of: [JOURNAL_TILE] })
    }
    const mark = steps.findIndex(step => step.kind === 'say' && step.line === '/journal here')
    const firstChild = steps.findIndex(step => step.kind === 'say' && step.line === '/create cigar')
    expect(mark).toBeGreaterThan(0)
    expect(mark).toBeLessThan(firstChild)
  })

  it("keeps the journal's words on its scroll and each entry's words on its own tile", () => {
    const words = steps.filter(step => step.kind === 'words')
    expect(words.map(step => step.kind === 'words' ? step.home.join('/') : '')).toEqual([
      'cigar-journal/scroll', ...ENTRIES.map(entry => `cigar-journal/${entryTileName(entry)}`),
    ])
    for (const step of words) if (step.kind === 'words') expect(step.done).toEqual({ is: 'page', at: step.home, text: step.text })
    // A hive whose journal has no scroll child keeps the words on the journal tile itself.
    const noScroll = seedPlan({ ...fixtureHive(['cigar', 'burn']) })
    expect(noScroll.find(step => step.kind === 'words')).toMatchObject({ home: ['cigar-journal'] })
  })

  it('is printed with nothing left out', () => {
    const lines = describePlan(steps)
    expect(lines.length).toBe(steps.length)
    expect(lines.join('\n')).toContain("by the scene's own keep")
  })
})

describe('a seeded hive', () => {
  it('reads back whole, with one fingerprint whatever order its tiles were laid in', () => {
    const tree = seededTree()
    expect(treeProblems(tree, fixtureHive())).toEqual([])
    const shuffled: SeededTree = { ...tree, children: [...tree.children].reverse(), resolves: [...tree.resolves].reverse() }
    expect(fingerprint(shuffled)).toBe(fingerprint(tree))
    expect(fingerprint(tree)).toMatch(/^[0-9a-f]{64}$/)
  })

  it('has another fingerprint when a word differs, and says what is missing', () => {
    const tree = seededTree()
    const hive = fixtureHive()
    const first = entryTileName(ENTRIES[0]!)
    const changed: SeededTree = { ...tree, children: tree.children.map(child => child.name === first ? { ...child, text: `${child.text}!` } : child) }
    expect(fingerprint(changed)).not.toBe(fingerprint(tree))
    expect(treeProblems(changed, hive)).toEqual([`the entry "${first}" does not hold its words`])

    const unmarked: SeededTree = { ...tree, view: { declared: [...hive.traits], has: [], opens: false }, resolves: hive.traits.map(word => ({ word, rung: 'default' })) }
    const said = treeProblems(unmarked, hive)
    expect(said[0]).toMatch(/does not open as the journal scene/)
    expect(said).toContain('the trait "scroll" resolves as default, not by its child')

    const thin: SeededTree = { ...tree, children: tree.children.filter(child => child.name !== 'burn' && child.name !== first) }
    expect(treeProblems(thin, hive)).toEqual(['no child "burn"', `no entry tile "${first}"`])
    expect(treeProblems({ ...tree, exists: false }, hive)).toEqual(['there is no tile at /cigar-journal'])
  })

  it('holds a trait by its child alone when the hive gives the tile no traits of its own (the journal mark only, today)', () => {
    const tree = seededTree()
    const hive = fixtureHive()
    const markOnly: SeededTree = { ...tree, view: { declared: [...hive.traits], has: [], opens: true }, resolves: [] }
    expect(treeProblems(markOnly, hive)).toEqual([])
    expect(fingerprint(markOnly)).not.toBe(fingerprint(tree))
    const thin: SeededTree = { ...markOnly, children: markOnly.children.filter(child => child.name !== 'burn') }
    expect(treeProblems(thin, hive)).toEqual(['no child "burn"'])
  })

  it('says once that a view declaring nothing leaves no trait to resolve', () => {
    const tree = seededTree()
    const silent: SeededTree = { ...tree, view: { declared: [], has: [], opens: true }, resolves: [] }
    expect(treeProblems(silent, fixtureHive())).toEqual(["the hive's journal view declares no traits, so no trait can resolve by its child"])
  })
})

// The fixture stands on three things other packages own. Each is read from its owner; a module
// that cannot be loaded at all (half-written while the wave is being built) skips, loudly.
// Loading an owner's module loads what it imports, which is all of core the first time: slow once.
describe('contracts with the tree', () => {
  const load = async (path: string): Promise<Record<string, unknown> | null> => {
    try { return await import(/* @vite-ignore */ pathToFileURL(join(ROOT, path)).href) as Record<string, unknown> } catch { return null }
  }

  it("the hive's own rule calls every fixture tile what the fixture calls it", async ctx => {
    const core = await load('hypercomb-core/src/cell.ts')
    if (!core) return ctx.skip('hypercomb-core/src/cell.ts did not load')
    const normalizeCell = core['normalizeCell'] as (name: string) => string
    const isValidCell = core['isValidCell'] as (name: string) => boolean
    for (const name of [JOURNAL_TILE, ...JOURNAL_TRAITS_TODAY, ...ENTRIES.map(entryTileName)]) {
      expect(normalizeCell(name)).toBe(name)
      expect(isValidCell(name)).toBe(true)
    }
  }, 120_000)

  it("the fallback trait list is the journal view's list today", async ctx => {
    const decor = await load('hypercomb-essentials/src/revolucionstyle.com/decor/kit/decor.ts')
    if (!decor?.['JOURNAL_TRAITS']) return ctx.skip('decor/kit/decor.ts did not load or names no JOURNAL_TRAITS')
    // The plan may add trait words (cut, light, moment); today's ten stay, in their order.
    const declared = [...decor['JOURNAL_TRAITS'] as readonly string[]]
    expect(declared.filter(word => (JOURNAL_TRAITS_TODAY as readonly string[]).includes(word))).toEqual([...JOURNAL_TRAITS_TODAY])
    // The fallback mark is the one `/journal here` writes.
    expect(decor['JOURNAL_KIND']).toBe(JOURNAL_MARK_TODAY)
    expect(decor['JOURNAL_VIEW']).toBe(JOURNAL_VIEW)
  }, 120_000)

  it('a fixture row is a journal:entry row as its own module reads one (CT4)', async ctx => {
    const rowModule = await load('hypercomb-essentials/src/revolucionstyle.com/journal/entry/journal-row.ts')
    if (!rowModule?.['parseJournalRow']) return ctx.skip('journal/entry/journal-row.ts did not load')
    expect(rowModule['JOURNAL_ENTRY_MEANING']).toBe(JOURNAL_ENTRY_MEANING)
    const journal = sha256Hex('a journal document')
    const cover = sha256Hex('a cover')
    for (const doc of [{ name: 'fixture-robusto', journal }, { name: 'fixture-robusto', journal, cover }]) {
      const bytes = fixtureJournalRow(doc)
      // The same bytes the owner spells, so the same signature on every host.
      expect(Buffer.from(bytes).toString('utf8')).toBe(Buffer.from((rowModule['journalRowBytes'] as (doc: unknown) => Uint8Array)(doc)).toString('utf8'))
      const parsed = await (rowModule['parseJournalRow'] as (bytes: Uint8Array, sig?: string) => Promise<{ ok: boolean }>)(bytes, sha256Hex(bytes))
      expect(parsed.ok).toBe(true)
    }
  }, 120_000)
})
