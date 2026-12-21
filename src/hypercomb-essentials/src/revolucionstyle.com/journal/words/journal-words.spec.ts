// revolucionstyle.com/journal/words/journal-words.spec.ts
//
// THE WORDS CONVENTION (CT8), held to what it says: what a fragment is, how
// fragments are gathered, how a catalog is set without moving anything else,
// how the module registers its words, and how the journal reads one. The
// parity of the shipped catalogs, and both routes through the real language
// service, are in hypercomb-shared/i18n/journal-keys-parity.spec.ts.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import {
  DESTINATION, FRAGMENT_DIRECTORY, FRAGMENT_FILE, PREFIX,
  assembleCatalog, findFragments, fragmentProblems, gather, paths, placeholders, plan, serialize, shippedLocales,
  type Words,
} from './assemble-words.mjs'
import { JOURNAL_WORDS_NAMESPACE, journalWord } from './journal-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const LOCALES = ['en', 'ja', 'de']

/** A sound fragment over three locales, for the rule-by-rule cases. */
const sound = (): Words => ({
  en: { 'journal.sheet.title': 'The sheet', 'journal.sheet.count': '{count} lines' },
  ja: { 'journal.sheet.title': '用紙', 'journal.sheet.count': '{count} 行' },
  de: { 'journal.sheet.title': 'Das Blatt', 'journal.sheet.count': '{count} Zeilen' },
})

describe('a fragment', () => {
  it('is sound when every locale carries the English keys, text and placeholders', () => {
    expect(fragmentProblems(sound(), LOCALES)).toEqual([])
  })

  it('may be empty, and still names every locale', () => {
    expect(fragmentProblems({ en: {}, ja: {}, de: {} }, LOCALES)).toEqual([])
    expect(fragmentProblems({ en: {} }, LOCALES)).toEqual(['lacks the locale ja', 'lacks the locale de'])
  })

  it('is refused when it is not a document keyed by locale', () => {
    expect(fragmentProblems(undefined, LOCALES)).toEqual(['is not an object keyed by locale'])
    expect(fragmentProblems(['journal.name'], LOCALES)).toEqual(['is not an object keyed by locale'])
  })

  it('is refused for a locale the shell does not ship', () => {
    const fragment = { ...sound(), xx: { 'journal.sheet.title': 'x', 'journal.sheet.count': '{count}' } }
    expect(fragmentProblems(fragment, LOCALES)).toEqual(['names xx, which the shell does not ship'])
  })

  it('is refused for a key outside the journal', () => {
    const fragment = { en: { 'view.journal': 'Journal' }, ja: { 'view.journal': 'ジャーナル' }, de: { 'view.journal': 'Journal' } }
    expect(fragmentProblems(fragment, LOCALES)).toEqual(['the key view.journal is not a journal key (journal.<part>.<word>)'])
    expect(fragmentProblems({ en: { 'journal.': 'x' }, ja: { 'journal.': 'x' }, de: { 'journal.': 'x' } }, LOCALES)).toHaveLength(1)
  })

  it('is refused when a locale lacks a key, leaves it empty, or carries one the English lacks', () => {
    const fragment = sound()
    delete fragment.ja['journal.sheet.title']
    fragment.de['journal.sheet.title'] = '   '
    fragment.de['journal.sheet.extra'] = 'Mehr'
    expect(fragmentProblems(fragment, LOCALES)).toEqual([
      'ja lacks journal.sheet.title',
      'de carries journal.sheet.extra, which the English does not',
      'de lacks journal.sheet.title',
    ])
  })

  it('is refused when a translation loses a placeholder or invents one', () => {
    const fragment = sound()
    fragment.ja['journal.sheet.count'] = '行'
    fragment.de['journal.sheet.count'] = '{count} Zeilen von {total}'
    expect(fragmentProblems(fragment, LOCALES)).toEqual([
      'ja lost {count} in journal.sheet.count',
      'de invented {total} in journal.sheet.count',
    ])
    expect(placeholders('{a} and {b} and {a}')).toEqual(['{a}', '{b}'])
  })
})

describe('gathering', () => {
  const other = (): Words => ({
    en: { 'journal.ash.knock': 'Knock the ash off' },
    ja: { 'journal.ash.knock': '灰を落とす' },
    de: { 'journal.ash.knock': 'Asche abklopfen' },
  })

  it('makes one document of every fragment, keys in a fixed order', () => {
    const { words, problems } = gather([
      { where: 'decor/sheet/words/words.json', fragment: sound() },
      { where: 'decor/ash/words/words.json', fragment: other() },
    ], LOCALES)
    expect(problems).toEqual([])
    expect(Object.keys(words)).toEqual(LOCALES)
    for (const locale of LOCALES) {
      expect(Object.keys(words[locale])).toEqual(['journal.ash.knock', 'journal.sheet.count', 'journal.sheet.title'])
    }
    expect(words.ja['journal.ash.knock']).toBe('灰を落とす')
  })

  it('gives the same bytes whatever order the fragments arrive in', () => {
    const one = gather([{ where: 'a', fragment: sound() }, { where: 'b', fragment: other() }], LOCALES).words
    const two = gather([{ where: 'b', fragment: other() }, { where: 'a', fragment: sound() }], LOCALES).words
    expect(serialize(one)).toBe(serialize(two))
  })

  it('refuses a key two fragments name', () => {
    const { problems } = gather([
      { where: 'decor/sheet/words/words.json', fragment: sound() },
      { where: 'journal/flat/words/words.json', fragment: sound() },
    ], LOCALES)
    expect(problems).toEqual([
      'journal/flat/words/words.json: journal.sheet.title is already named by decor/sheet/words/words.json',
      'journal/flat/words/words.json: journal.sheet.count is already named by decor/sheet/words/words.json',
    ])
  })

  it('says which fragment is broken, and takes nothing from it', () => {
    const broken = sound()
    delete broken.de['journal.sheet.count']
    const { words, problems } = gather([
      { where: 'decor/sheet/words/words.json', fragment: broken },
      { where: 'decor/ash/words/words.json', fragment: other() },
    ], LOCALES)
    expect(problems).toEqual(['decor/sheet/words/words.json: de lacks journal.sheet.count'])
    expect(Object.keys(words.en)).toEqual(['journal.ash.knock'])
  })
})

describe('setting a catalog', () => {
  const catalog = (): Record<string, string> => ({
    'editor.save': 'Save',
    'journal.sheet.title': 'An older title',
    'journal.gone': 'A word no fragment names any more',
    'view.journal': 'Journal',
  })
  const words = { 'journal.sheet.title': 'The sheet', 'journal.sheet.count': '{count} lines', 'journal.ash.knock': 'Knock the ash off' }

  it('sets a known key where it stands, drops a stale one, and adds new ones at the end', () => {
    const next = assembleCatalog(catalog(), words)
    expect(Object.entries(next)).toEqual([
      ['editor.save', 'Save'],
      ['journal.sheet.title', 'The sheet'],
      ['view.journal', 'Journal'],
      ['journal.ash.knock', 'Knock the ash off'],
      ['journal.sheet.count', '{count} lines'],
    ])
  })

  it('touches nothing outside the journal prefix', () => {
    const before = catalog()
    const next = assembleCatalog(before, {})
    expect(next).toEqual({ 'editor.save': 'Save', 'view.journal': 'Journal' })
    expect(before['journal.gone']).toBeDefined()   // the input is not changed
    expect(PREFIX).toBe('journal.')
  })

  it('is settled after one run: a second run writes the same bytes', () => {
    const once = assembleCatalog(catalog(), words)
    expect(serialize(assembleCatalog(once, words))).toBe(serialize(once))
  })

  it('writes the catalogs\' own form and keeps the line ending of the file it replaces', () => {
    expect(serialize({ a: 'b' })).toBe('{\n  "a": "b"\n}\n')
    expect(serialize({ a: 'b' }, '{\r\n}\r\n')).toBe('{\r\n  "a": "b"\r\n}\r\n')
  })
})

describe('this stage\'s words', () => {
  const run = plan('both')

  it('finds the journal\'s own fragment, and every fragment under the domain is sound', () => {
    const found = findFragments(paths.domain)
    expect(found.map(f => f.where)).toContain(`journal/${FRAGMENT_DIRECTORY}/${FRAGMENT_FILE}`)
    expect(run.problems).toEqual([])
  })

  it('reads the locale list from the shell catalogs, English first', () => {
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(locales[0]).toBe('en')
    expect(run.locales).toEqual(locales)
  })

  it('has the journal\'s name assembled in both destinations, in every locale', () => {
    expect(['catalogs', 'module', 'both']).toContain(DESTINATION)
    const gathered = JSON.parse(readFileSync(paths.gathered, 'utf8')) as Words
    for (const locale of run.locales) {
      const said = run.words[locale]['journal.name']
      expect(said, locale).toBeTruthy()
      expect(gathered[locale]['journal.name'], `gathered ${locale}`).toBe(said)
      const catalog = JSON.parse(readFileSync(join(paths.catalogs, `${locale}.json`), 'utf8')) as Record<string, string>
      expect(catalog['journal.name'], `catalog ${locale}`).toBe(said)
    }
    expect(run.words.en['journal.name']).toBe('Cigar Journal')
  })

  it('says the name fourteen ways: no locale was left holding another\'s text', () => {
    const names = run.locales.map(locale => run.words[locale]['journal.name'])
    expect(new Set(names).size).toBe(run.locales.length)
  })
})

describe('the assembler never ships', () => {
  // That it is no source of the package by the build's own filter is held in
  // hypercomb-shared/i18n/journal-keys-parity.spec.ts, which may import the
  // build scripts; a spec under src/ may not (they are outside its rootDir).
  it('is imported by nothing the package builds', () => {
    const sources = readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.d.ts') && !name.endsWith('.spec.ts'))
    // The essentials generator writes an index.ts (and a *-keys.ts) into every
    // folder; both are git-ignored and are not this folder's source, but the
    // build compiles them, so they are checked for the assembler all the same.
    const generated = (name: string): boolean => name === 'index.ts' || name.endsWith('-keys.ts')
    expect(sources.filter(name => !generated(name)).sort()).toEqual(['journal-words.drone.ts', 'journal-words.ts'])
    for (const name of sources) expect(readFileSync(join(here, name), 'utf8'), name).not.toMatch(/from\s+['"][^'"]*assemble-words/)
  })
})

// ── the module route ─────────────────────────────────────────────────────────

type Registration = { namespace: string; locale: string; words: Record<string, string> }

const provider = (answers: Record<string, Record<string, string>> = {}) => {
  const registered: Registration[] = []
  return {
    registered,
    locale: 'en',
    t: (key: string, _params?: Record<string, string | number>, namespace = 'app'): string => answers[namespace]?.[key] ?? key,
    registerTranslations: (namespace: string, locale: string, words: Record<string, string>): void => { registered.push({ namespace, locale, words }) },
    registerOverrides: (): void => {},
    resolveCell: (name: string): string => name,
    setLocale: (): void => {},
  }
}

const hive = () => {
  const held = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  const ioc = {
    held,
    register: (key: string, value: unknown): void => {
      held.set(key, value)
      for (const callback of waiting.get(key) ?? []) callback(value)
      waiting.delete(key)
    },
    get: <T>(key: string): T | undefined => held.get(key) as T | undefined,
    whenReady: (key: string, callback: (value: unknown) => void): void => {
      if (held.has(key)) callback(held.get(key))
      else waiting.set(key, [...(waiting.get(key) ?? []), callback])
    },
  }
  ;(globalThis as { ioc?: unknown }).ioc = ioc
  return ioc
}

const loadDrone = async (): Promise<void> => {
  vi.resetModules()
  await import('./journal-words.drone.js')
}

describe('the module registers its own words', () => {
  afterEach(() => { delete (globalThis as { ioc?: unknown }).ioc })

  const expectEveryLocale = (registered: Registration[]): void => {
    const gathered = JSON.parse(readFileSync(paths.gathered, 'utf8')) as Words
    expect(registered.map(r => r.locale).sort()).toEqual(Object.keys(gathered).sort())
    expect(registered).toHaveLength(14)
    for (const { namespace, locale, words } of registered) {
      expect(namespace).toBe('revolucionstyle.com')
      expect(words).toEqual(gathered[locale])
      expect(words['journal.name'], locale).toBeTruthy()
    }
  }

  it('in every locale, when the language service is already there', async () => {
    const ioc = hive()
    const i18n = provider()
    ioc.register(I18N_IOC_KEY, i18n)
    await loadDrone()
    expectEveryLocale(i18n.registered)
  })

  it('in every locale, when the language service arrives after the module', async () => {
    const ioc = hive()
    await loadDrone()
    const i18n = provider()
    expect(i18n.registered).toEqual([])
    ioc.register(I18N_IOC_KEY, i18n)
    expectEveryLocale(i18n.registered)
  })

  it('as one bee under the module\'s own key, and it never pulses', async () => {
    const ioc = hive()
    await loadDrone()
    const bee = ioc.get<{ namespace: string; iocKey: string }>('@revolucionstyle.com/JournalWordsDrone')
    expect(bee?.namespace).toBe(JOURNAL_WORDS_NAMESPACE)
    expect(bee?.iocKey).toBe('@revolucionstyle.com/JournalWordsDrone')
  })

  it('and loading it where there is no hive does nothing', async () => {
    await expect(loadDrone()).resolves.toBeUndefined()
  })
})

describe('reading a journal word', () => {
  afterEach(() => { delete (globalThis as { ioc?: unknown }).ioc })

  it('asks the shell first, so a participant\'s own wording wins', () => {
    hive().register(I18N_IOC_KEY, provider({
      app: { 'journal.name': 'My smokes' },
      [JOURNAL_WORDS_NAMESPACE]: { 'journal.name': 'Cigar Journal' },
    }))
    expect(journalWord('journal.name')).toBe('My smokes')
  })

  it('falls to the module\'s own words on a shell that does not know the key', () => {
    hive().register(I18N_IOC_KEY, provider({ [JOURNAL_WORDS_NAMESPACE]: { 'journal.name': 'Cigar Journal' } }))
    expect(journalWord('journal.name')).toBe('Cigar Journal')
  })

  it('answers the key itself when nobody knows it, or there is no language service', () => {
    hive().register(I18N_IOC_KEY, provider())
    expect(journalWord('journal.unknown')).toBe('journal.unknown')
    delete (globalThis as { ioc?: unknown }).ioc
    expect(journalWord('journal.name')).toBe('journal.name')
  })
})

// ── the doors (D-18) ─────────────────────────────────────────────────────────
// The door half of the words proof was settled by reading the minimal host
// (assemble-words.mjs, THE DOORS). Each case is one fact that finding rests on;
// when one fails, the finding is stale and D-18 is read again.

const ROOT = join(here, '..', '..', '..', '..', '..')
const source = (path: string): string => readFileSync(join(ROOT, path), 'utf8')

describe('the doors (D-18), as the minimal host stands today', () => {
  it('runs the language service, so the module\'s own words register there', () => {
    expect(source('hypercomb-shim/src/main.ts')).toContain("import '@hypercomb/runtime/i18n.service'")
  })

  it('takes the shell\'s words from its own origin, never from the package', () => {
    expect(source('hypercomb-shim/src/main.ts')).toMatch(/initializeRuntime\(\{[^}]*catalogs:\s*signatureCatalogs/)
    expect(source('hypercomb-shim/src/locales.ts')).toContain("const LOCALES_INDEX = '/locales.json'")
    expect(source('hypercomb-runtime/src/runtime-initializer.ts')).toContain("if (catalog) i18n.registerTranslations('app', locale, catalog)")
  })

  it('bakes those words in when the host itself is built, from the shell catalogs', () => {
    const build = source('hypercomb-shim/build.mjs')
    expect(build).toContain("resolve(here, '..', 'hypercomb-shared', 'i18n')")
    expect(build).toContain("resolve(dist, 'locales.json')")
  })
})
