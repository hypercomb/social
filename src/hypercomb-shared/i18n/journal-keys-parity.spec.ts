import { describe, expect, it, vi } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  DESTINATION, PREFIX, findFragments, fragmentProblems, gather, paths, placeholders, shippedLocales,
} from '../../hypercomb-essentials/src/revolucionstyle.com/journal/words/assemble-words.mjs'
import { JOURNAL_WORDS_NAMESPACE, journalWord } from '../../hypercomb-essentials/src/revolucionstyle.com/journal/words/journal-words'
import { effectSleeper, viewSleeper } from '../../hypercomb-essentials/scripts/passive-queen'
import { isCarriedSource, isSource } from '../../hypercomb-essentials/scripts/source-filters'
import { bundledCatalogs, bundledLocales } from '../core/bundled-catalogs'

// THE CIGAR JOURNAL SPEAKS EVERY LANGUAGE THE SHELL DOES.
//
// The journal's words are written as FRAGMENTS, one per package directory
// under essentials' revolucionstyle.com (`words/words.json`, all fourteen
// locales in the one file), and one script gathers them:
// revolucionstyle.com/journal/words/assemble-words.mjs. Nobody writes a
// `journal.` key into a catalog by hand. So this spec holds three things:
//
//   1. every fragment is complete in every locale (WORDS-PARITY);
//   2. every journal word a catalog carries is carried by all fourteen, with
//      every placeholder intact, as recipe's words are;
//   3. a catalog carries no journal word that no fragment names. A key added
//      by hand would be taken out by the next assembly, so it is refused here.
//
// A fragment may be AHEAD of the catalogs between two assemblies (the Words
// steward runs the script once per stage); that is not a failure here. The
// script's own `--check` says whether an assembly is owed.
//
// The second half is the evidence for where the words should live (the
// master plan's decision D-18): the same key by both routes, through the real
// language service, in every locale; and what each route makes the service
// remember as untranslated, which is what `language missing` tells the
// community.

const DIR = __dirname
const ROOT = join(DIR, '..', '..')
const WORDS_DIR = join(ROOT, 'hypercomb-essentials', 'src', 'revolucionstyle.com', 'journal', 'words')

const read = (file: string): Record<string, string> => JSON.parse(readFileSync(join(DIR, file), 'utf8')) as Record<string, string>
const catalogs = readdirSync(DIR).filter(f => f.endsWith('.json'))
const LOCALES = shippedLocales(DIR)
const en = read('en.json')
const KEYS = [...new Set(catalogs.flatMap(file => Object.keys(read(file)).filter(key => key.startsWith(PREFIX))))].sort()
const fragments = findFragments(paths.domain)
const gathered = gather(fragments, LOCALES)

describe('journal words: catalog parity', () => {
  it('finds every catalog, the fragments, and the journal\'s words', () => {
    expect(catalogs).toHaveLength(14)
    expect(LOCALES).toHaveLength(14)
    expect(paths.catalogs.toLowerCase()).toBe(DIR.toLowerCase())   // the script writes where this spec reads
    expect(fragments.length).toBeGreaterThanOrEqual(1)
    expect(KEYS).toContain('journal.name')
  })

  for (const { where, fragment } of fragments) {
    it(`the fragment ${where} is complete in all 14 locales`, () => {
      const problems = fragmentProblems(fragment, LOCALES)
      expect(problems, `${where}: ${problems.slice(0, 8).join('; ')}`).toEqual([])
    })
  }

  it('no key is named by two fragments', () => {
    expect(gathered.problems, gathered.problems.slice(0, 8).join('; ')).toEqual([])
  })

  for (const file of catalogs) {
    it(`${file} carries every journal word, placeholders intact`, () => {
      const json = read(file)
      const missing = KEYS.filter(key => typeof json[key] !== 'string' || json[key].trim() === '')
      expect(missing, `${file} is missing ${missing.length}: ${missing.slice(0, 8).join(', ')}`).toEqual([])
      const lost = KEYS.flatMap(key => placeholders(en[key] ?? '').filter(token => !json[key].includes(token)).map(token => `${key} ${token}`))
      expect(lost, `${file} lost placeholders`).toEqual([])
    })

    it(`${file} carries no journal word that no fragment names`, () => {
      const named = gathered.words[file.slice(0, -'.json'.length)] ?? {}
      const orphans = Object.keys(read(file)).filter(key => key.startsWith(PREFIX) && !Object.hasOwn(named, key))
      expect(orphans, `${file}: written by hand, or its fragment is gone. Run assemble-words.mjs: ${orphans.slice(0, 8).join(', ')}`).toEqual([])
    })
  }
})

// ── where a journal word reaches ─────────────────────────────────────────────

type Service = {
  locale: string
  setLocale(locale: string): void
  t(key: string, params?: Record<string, string | number>, namespace?: string): string
  registerTranslations(namespace: string, locale: string, catalog: Record<string, string>): void
  registerOverrides(namespace: string, locale: string, catalog: Record<string, string>): void
  missingKeys(locale: string): string[]
}
type Hive = { get<T>(key: string): T | undefined }

/** A fresh hive with the real language service in it, as every shell has. */
const hive = async (): Promise<{ ioc: Hive; i18n: Service }> => {
  vi.resetModules()
  ;(window as unknown as { ioc?: unknown }).ioc = undefined
  localStorage.clear()
  localStorage.setItem('hc:locale', 'en')
  await import('../../hypercomb-runtime/src/ioc.web')
  await import('../../hypercomb-runtime/src/i18n.service')
  const ioc = (window as unknown as { ioc: Hive }).ioc
  return { ioc, i18n: ioc.get<Service>('@hypercomb.social/I18n')! }
}

/** What both Angular shells do at boot: the bundled catalogs, under `app`. */
const shellRoute = async (i18n: Service): Promise<void> => {
  for (const locale of bundledLocales()) i18n.registerTranslations('app', locale, (await bundledCatalogs(locale))!)
}

/** A shell older than the package: the same catalogs, without the journal's words. */
const olderShellRoute = async (i18n: Service): Promise<void> => {
  for (const locale of bundledLocales()) {
    const catalog = (await bundledCatalogs(locale))!
    const older = Object.fromEntries(Object.entries(catalog).filter(([key]) => !key.startsWith(PREFIX)))
    expect(Object.keys(older).length, locale).toBeGreaterThan(0)
    i18n.registerTranslations('app', locale, older)
  }
}

/** What loading the module does: its one words bee registers its own. */
const moduleRoute = async (): Promise<void> => {
  await import('../../hypercomb-essentials/src/revolucionstyle.com/journal/words/journal-words.drone')
}

const said = (locale: string): string => gathered.words[locale]['journal.name']

describe('journal words: the two routes', () => {
  it('the shells\' bundled catalogs carry the word in every locale they ship', async () => {
    expect([...bundledLocales()].sort()).toEqual([...LOCALES].sort())
    for (const locale of bundledLocales()) {
      const catalog = await bundledCatalogs(locale)
      expect(catalog?.['journal.name'], locale).toBe(said(locale))
    }
  })

  it('by the shell catalogs, the service answers in every locale, under the shell\'s namespace', async () => {
    const { i18n } = await hive()
    await shellRoute(i18n)
    for (const locale of LOCALES) {
      i18n.setLocale(locale)
      expect(i18n.t('journal.name'), locale).toBe(said(locale))
      expect(journalWord('journal.name'), locale).toBe(said(locale))
      // The module has not loaded: its namespace knows nothing.
      expect(i18n.t('journal.name', undefined, JOURNAL_WORDS_NAMESPACE), locale).toBe('journal.name')
    }
  })

  it('by the module, the service answers in every locale, under the module\'s namespace', async () => {
    const { i18n } = await hive()
    await moduleRoute()
    for (const locale of LOCALES) {
      i18n.setLocale(locale)
      expect(i18n.t('journal.name', undefined, JOURNAL_WORDS_NAMESPACE), locale).toBe(said(locale))
      expect(journalWord('journal.name'), locale).toBe(said(locale))
      // No shell catalog was loaded: a bare read, which is how every shell
      // template and every other module reads, does not find the module's word.
      expect(i18n.t('journal.name'), locale).toBe('journal.name')
    }
  })

  it('the module registers whether it loads before the service or after it', async () => {
    vi.resetModules()
    ;(window as unknown as { ioc?: unknown }).ioc = undefined
    localStorage.clear()
    localStorage.setItem('hc:locale', 'ja')
    await import('../../hypercomb-runtime/src/ioc.web')
    await moduleRoute()
    await import('../../hypercomb-runtime/src/i18n.service')
    const i18n = (window as unknown as { ioc: Hive }).ioc.get<Service>('@hypercomb.social/I18n')!
    expect(i18n.locale).toBe('ja')
    expect(i18n.t('journal.name', undefined, JOURNAL_WORDS_NAMESPACE)).toBe(said('ja'))
  })

  it('a participant\'s own wording reaches the word through the shell\'s namespace only', async () => {
    const { i18n } = await hive()
    await shellRoute(i18n)
    await moduleRoute()
    // The override word and the override pool both write under `app`
    // (runtime-initializer.ts, commands/i18n-override.queen.ts).
    i18n.registerOverrides('app', 'en', { 'journal.name': 'My smokes' })
    expect(i18n.t('journal.name')).toBe('My smokes')
    expect(journalWord('journal.name')).toBe('My smokes')
    expect(i18n.t('journal.name', undefined, JOURNAL_WORDS_NAMESPACE)).toBe('Cigar Journal')
  })
})

// ── what each route tells `language missing` ─────────────────────────────────
//
// The service remembers every key a non-English locale could not answer from
// the namespace it was asked in, once that namespace has any catalog at all
// (hypercomb-runtime/src/i18n.service.ts, `#resolve`). `language missing`
// (essentials commands/language.queen.ts) shows that list and, to a host the
// participant names, publishes it under `i18n-missing:<locale>`. `journalWord`
// asks the shell first, so where the shell's catalogs lack a journal word the
// shell is asked, cannot answer, and the word is on the list before the module
// answers it in that same locale. The two cases above that load one route
// alone never reach that path; these do.

describe('journal words: what the locale is recorded as lacking', () => {
  /** Every shipped locale the service has recorded as lacking something, with what. */
  const lacked = (i18n: Service): Record<string, string[]> => {
    const all: Record<string, string[]> = {}
    for (const locale of LOCALES) {
      const keys = i18n.missingKeys(locale)
      if (keys.length) all[locale] = keys
    }
    return all
  }

  it('with the word in the shell catalogs, reading it records nothing, in any locale', async () => {
    const { i18n } = await hive()
    await shellRoute(i18n)
    await moduleRoute()
    for (const locale of LOCALES) {
      i18n.setLocale(locale)
      expect(journalWord('journal.name'), locale).toBe(said(locale))
    }
    expect(lacked(i18n)).toEqual({})
  })

  it('with the word in the module alone, on a shell that has catalogs, every locale but English is recorded as lacking a word it has', async () => {
    const { i18n } = await hive()
    await olderShellRoute(i18n)
    await moduleRoute()
    for (const locale of LOCALES) {
      i18n.setLocale(locale)
      expect(i18n.missingKeys(locale), `${locale} before`).toEqual([])
      // The reader is right: the participant sees the word in their language.
      expect(journalWord('journal.name'), locale).toBe(said(locale))
    }
    // The record is wrong: thirteen locales "lack" a word each of them carries.
    // English is the fallback, and the fallback is never recorded.
    const all = lacked(i18n)
    expect(Object.keys(all).sort()).toEqual(LOCALES.filter(locale => locale !== 'en').sort())
    for (const keys of Object.values(all)) expect(keys).toEqual(['journal.name'])
  })

  it('the false record comes from the shell ask alone; the module\'s namespace records only what is truly untranslated', async () => {
    const { i18n } = await hive()
    await olderShellRoute(i18n)
    await moduleRoute()
    i18n.setLocale('ja')
    // What a module-first reader would do: one ask, answered, nothing recorded.
    expect(i18n.t('journal.name', undefined, JOURNAL_WORDS_NAMESPACE)).toBe(said('ja'))
    expect(i18n.missingKeys('ja')).toEqual([])
    // What every shell template and `journalWord` do first: the bare ask.
    expect(i18n.t('journal.name')).toBe('journal.name')
    expect(i18n.missingKeys('ja')).toEqual(['journal.name'])
    // A language nobody ships is answered in English and recorded, truthfully.
    expect(LOCALES).not.toContain('nl')
    i18n.setLocale('nl')
    expect(i18n.t('journal.name', undefined, JOURNAL_WORDS_NAMESPACE)).toBe(said('en'))
    expect(i18n.missingKeys('nl')).toEqual(['journal.name'])
  })

  it('while D-18 is open both destinations are written and the reader asks the shell first', () => {
    // A TRIPWIRE, meant to fail once. When D-18 is settled and DESTINATION in
    // assemble-words.mjs changes, change `journalWord` as the header of
    // journal-words.ts says (catalogs: the single shell read; module: the
    // module first), then rewrite this case and the one above it that pins
    // the false record to say what the settled reader does.
    expect(DESTINATION, 'D-18 is settled: journalWord must change with it, see journal-words.ts').toBe('both')
    const reader = readFileSync(join(WORDS_DIR, 'journal-words.ts'), 'utf8')
    expect(reader).toMatch(/const shell = i18n\.t\(key, params\)\s+return shell !== key \? shell : i18n\.t\(key, params, JOURNAL_WORDS_NAMESPACE\)/)
  })
})

describe('journal words: what the shells load', () => {
  const source = (...at: string[]): string => readFileSync(join(ROOT, ...at), 'utf8')

  it('the words bee is one the startup barrel lists and never puts to sleep', () => {
    const file = 'revolucionstyle.com/journal/words/journal-words.drone.ts'
    const drone = readFileSync(join(WORDS_DIR, 'journal-words.drone.ts'), 'utf8')
    // scripts/prepare.ts lists every *.drone.ts, and leaves out only what
    // declares `renders` (a view) or `wakesOn` (an effect sleeper).
    expect(file.endsWith('.drone.ts')).toBe(true)
    expect(viewSleeper(file, drone, new Map()).sleeps).toBe(false)
    expect(effectSleeper(file, drone, new Map()).sleeps).toBe(false)
  })

  it('the script that assembles the words is no source of the package, so it never ships', () => {
    // The build takes what scripts/source-filters.ts calls a source, and the
    // package hosts what it calls carried. A fragment is data nothing imports.
    for (const name of ['assemble-words.mjs', 'assemble-words.d.mts', 'words.json']) {
      expect(readdirSync(WORDS_DIR), name).toContain(name)
      expect(isSource(name), name).toBe(false)
      expect(isCarriedSource(`revolucionstyle.com/journal/words/${name}`, []), name).toBe(false)
    }
    expect(isSource('journal-words.drone.ts')).toBe(true)
  })

  it('the dev shell and the web shell register the bundled catalogs; the dev shell imports the module barrel', () => {
    expect(source('hypercomb-dev', 'src', 'main.ts')).toMatch(/initializeRuntime\(\{[^}]*catalogs:\s*bundledCatalogs/)
    expect(source('hypercomb-web', 'src', 'main.ts')).toMatch(/initializeRuntime\(\{[^}]*catalogs:\s*bundledCatalogs/)
    expect(source('hypercomb-dev', 'src', 'app', 'app.ts')).toMatch(/import\s+['"][^'"]*hypercomb-essentials\/src\/side-effects['"]/)
    expect(source('hypercomb-runtime', 'src', 'runtime-initializer.ts')).toMatch(/registerTranslations\('app',\s*locale,\s*catalog\)/)
  })

  it('a door publishes these same catalogs as content when the minimal host is built', () => {
    // hypercomb-shim/build.mjs writes each file of this directory to the host
    // under its own signature and names it in locales.json; the host resolves
    // a locale from there (src/locales.ts) and bundles none.
    const build = source('hypercomb-shim', 'build.mjs')
    expect(build).toMatch(/resolve\(here,\s*'\.\.',\s*'hypercomb-shared',\s*'i18n'\)/)
    expect(build).toMatch(/locales\.json/)
    expect(source('hypercomb-shim', 'src', 'main.ts')).toMatch(/initializeRuntime\(\{[^}]*catalogs:\s*signatureCatalogs/)
  })
})
