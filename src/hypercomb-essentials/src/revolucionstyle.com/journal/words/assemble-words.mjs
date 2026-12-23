// revolucionstyle.com/journal/words/assemble-words.mjs
//
// THE JOURNAL'S WORDS, GATHERED (CT8 of documentation/cigar-journal-master-plan.md).
//
// THE CONVENTION
//
//   A FRAGMENT is the file `words/words.json` in a package's own directory,
//   anywhere under revolucionstyle.com (this directory's `words.json` is the
//   fragment of `journal/` itself). One fragment per directory. Its shape is
//   the shape a theme's words and a participant's overrides already have:
//
//     { "en": { "journal.<part>.<word>": "text" }, "ja": { … }, … }
//
//   - every locale the shell ships is there (the catalogs in
//     hypercomb-shared/i18n are the one list), English first;
//   - every key begins with `journal.`, and every locale carries exactly the
//     keys the English carries;
//   - a text is never empty, and it keeps exactly the `{placeholders}` the
//     English has;
//   - a key belongs to ONE fragment. Two fragments naming one key is refused.
//
//   A package writes its English, translators fill the other locales in the
//   same file, and NOBODY ELSE COPIES A WORD ANYWHERE: this file is the only
//   thing that moves a word out of a fragment. The Words steward runs it once
//   per stage.
//
// THE DESTINATION (owner decision D-18)
//
//   `catalogs`  the fourteen shell catalogs hypercomb-shared/i18n/<locale>.json,
//               read under the shell's namespace `app`, as recipe's words are.
//               The `journal.` prefix there is OWNED by this file: a key no
//               fragment names is taken out, a key it names is set in place,
//               a new key is added at the end. Nothing else in a catalog moves.
//   `module`    journal-words.gathered.json beside this file, which
//               journal-words.drone.ts registers under `revolucionstyle.com`
//               when the module loads.
//
//   While D-18 is open both are written, so both routes stay provable. When it
//   is settled, two lines change together: DESTINATION below, and the order
//   `journalWord` asks in (journal-words.ts says which way, and why it matters
//   to `language missing`).
//
// THE DOORS (W0-09's door half, read from the code on 2026-12-08; the cases
// under "the doors" in journal-words.spec.ts fail when one of these changes)
//
//   A door or subdomain that runs the minimal host (hypercomb-shim: the host
//   card, a try- door, a managed site door) takes the shell's words from ITS
//   OWN ORIGIN: main.ts passes `catalogs: signatureCatalogs`, which reads that
//   origin's /locales.json, and the resolver replaces the shipped catalogs
//   (runtime-initializer.ts). build.mjs bakes /locales.json from
//   hypercomb-shared/i18n when the shim itself is built. So `catalogs` puts a
//   journal word on such a door only after the shim is rebuilt and its origin
//   redeployed, a step apart from the package; publishing a revision does not
//   carry it.
//   The same host imports the language service (main.ts), so `module` works
//   there as soon as the package carrying journal-words.drone.ts is installed,
//   whatever the origin's catalogs say. A read-only site door runs the Angular
//   visitor build, whose catalogs and package ship in one worker deploy, so
//   there the two routes arrive together.
//   Not proven on screen: the shadow build carries the domain but not this
//   directory, and the journal scene cannot open on the minimal host yet (its
//   queen needs @hypercomb.social/ViewMode, which only hypercomb-shared
//   registers). The door half is re-run at W1-31, which must carry words/.
//   Until then D-18's default stands, and DESTINATION stays 'both': the
//   catalogs for the participant shell, the module for a door whose origin is
//   older than the package.
//
// WHY A .mjs IN A MODULE DIRECTORY. The package's build takes only `.ts` and
// `.js` under src/ (scripts/source-filters.ts `isSource`), and nothing in the
// module imports this file, so it never ships and never runs in a browser.
// It is plain Node with no dependency:
//
//   node hypercomb-essentials/src/revolucionstyle.com/journal/words/assemble-words.mjs
//   node …/assemble-words.mjs --check           (writes nothing; exit 1 when a destination is behind)
//   node …/assemble-words.mjs --to=catalogs     (or module, or both)

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Every journal key begins with this, and the prefix is the journal's alone. */
export const PREFIX = 'journal.'

/** A fragment is `<package directory>/words/words.json`. */
export const FRAGMENT_DIRECTORY = 'words'
export const FRAGMENT_FILE = 'words.json'

/** Where the gathered words go: 'catalogs', 'module' or 'both' (D-18). */
export const DESTINATION = 'both'

const KEY = /^journal(?:\.[A-Za-z0-9-]+)+$/
const SKIPPED = new Set(['node_modules', 'dist'])

const here = dirname(fileURLToPath(import.meta.url))

/** The places this file reads and writes, from where it stands. */
export const paths = {
  /** Every fragment is under here. */
  domain: resolve(here, '..', '..'),
  /** The shell catalogs, one file per locale. */
  catalogs: resolve(here, '..', '..', '..', '..', '..', 'hypercomb-shared', 'i18n'),
  /** What the module registers. */
  gathered: join(here, 'journal-words.gathered.json'),
}

const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value)

/** The `{tokens}` a text carries, once each, in order of appearance. */
export const placeholders = text => [...new Set(String(text).match(/\{[A-Za-z0-9_]+\}/g) ?? [])]

/**
 * What is wrong with one fragment, as sentences; empty when it is sound.
 * `locales` is the list the shell ships, English included.
 */
export const fragmentProblems = (fragment, locales) => {
  if (!isRecord(fragment)) return ['is not an object keyed by locale']
  const problems = []
  for (const locale of locales) if (!isRecord(fragment[locale])) problems.push(`lacks the locale ${locale}`)
  for (const locale of Object.keys(fragment)) if (!locales.includes(locale)) problems.push(`names ${locale}, which the shell does not ship`)
  const english = fragment.en
  if (!isRecord(english)) return problems
  const keys = Object.keys(english)
  for (const key of keys) if (!KEY.test(key)) problems.push(`the key ${key} is not a journal key (journal.<part>.<word>)`)
  for (const locale of locales) {
    const words = fragment[locale]
    if (!isRecord(words)) continue
    for (const key of Object.keys(words)) if (!Object.hasOwn(english, key)) problems.push(`${locale} carries ${key}, which the English does not`)
    for (const key of keys) {
      const text = words[key]
      if (typeof text !== 'string' || text.trim() === '') { problems.push(`${locale} lacks ${key}`); continue }
      const wanted = placeholders(english[key])
      const held = placeholders(text)
      for (const token of wanted) if (!held.includes(token)) problems.push(`${locale} lost ${token} in ${key}`)
      for (const token of held) if (!wanted.includes(token)) problems.push(`${locale} invented ${token} in ${key}`)
    }
  }
  return problems
}

/**
 * Every fragment's words as one document, `{ locale: { key: text } }`, keys in
 * code-unit order so two runs over the same fragments write the same bytes.
 * A problem in any fragment, or one key named twice, comes back in `problems`
 * and the caller writes nothing.
 */
export const gather = (fragments, locales) => {
  const problems = []
  const owner = new Map()
  const loose = Object.fromEntries(locales.map(locale => [locale, {}]))
  for (const { where, fragment } of fragments) {
    const own = fragmentProblems(fragment, locales)
    for (const problem of own) problems.push(`${where}: ${problem}`)
    if (own.length) continue
    for (const key of Object.keys(fragment.en)) {
      const first = owner.get(key)
      if (first) { problems.push(`${where}: ${key} is already named by ${first}`); continue }
      owner.set(key, where)
      for (const locale of locales) loose[locale][key] = fragment[locale][key]
    }
  }
  const words = {}
  for (const locale of locales) {
    words[locale] = {}
    for (const key of Object.keys(loose[locale]).sort()) words[locale][key] = loose[locale][key]
  }
  return { words, problems }
}

/**
 * One catalog with the journal's words set in it. Only `journal.` keys are
 * touched: a stale one leaves, a known one is set where it stands, a new one
 * is added at the end. Every other key keeps its place and its text.
 */
export const assembleCatalog = (catalog, words) => {
  const next = {}
  for (const [key, text] of Object.entries(catalog)) {
    if (!key.startsWith(PREFIX)) next[key] = text
    else if (Object.hasOwn(words, key)) next[key] = words[key]
  }
  for (const key of Object.keys(words).sort()) if (!Object.hasOwn(next, key)) next[key] = words[key]
  return next
}

/** The bytes a document is written as: the catalogs' own form (two spaces, a
 *  final newline), keeping the line ending of the file it replaces. */
export const serialize = (value, like = '') => {
  const text = JSON.stringify(value, null, 2) + '\n'
  return like.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text
}

/** The locales the shell ships: one per catalog file, English first. */
export const shippedLocales = catalogDirectory => {
  const found = readdirSync(catalogDirectory)
    .filter(name => name.endsWith('.json'))
    .map(name => name.slice(0, -'.json'.length))
    .sort()
  return found.includes('en') ? ['en', ...found.filter(locale => locale !== 'en')] : found
}

/** Every fragment under a directory, by path, in a stable order. A file that
 *  is not JSON comes back as `undefined`, which `fragmentProblems` refuses. */
export const findFragments = directory => {
  const found = []
  const visit = at => {
    for (const entry of readdirSync(at, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (!entry.isDirectory() || SKIPPED.has(entry.name)) continue
      const inside = join(at, entry.name)
      if (entry.name === FRAGMENT_DIRECTORY) {
        const file = join(inside, FRAGMENT_FILE)
        if (existsSync(file)) {
          let fragment
          try { fragment = JSON.parse(readFileSync(file, 'utf8')) } catch { fragment = undefined }
          found.push({ where: relative(directory, file).replace(/\\/g, '/'), fragment })
        }
      }
      visit(inside)
    }
  }
  visit(directory)
  return found
}

/**
 * What a run would write, without writing it: for each destination file, the
 * bytes it holds now and the bytes the fragments say it should hold.
 */
export const plan = (to = DESTINATION, at = paths) => {
  const locales = shippedLocales(at.catalogs)
  const fragments = findFragments(at.domain)
  const { words, problems } = gather(fragments, locales)
  const files = []
  if (to === 'catalogs' || to === 'both') {
    for (const locale of locales) {
      const file = join(at.catalogs, `${locale}.json`)
      const now = readFileSync(file, 'utf8')
      files.push({ file, now, next: serialize(assembleCatalog(JSON.parse(now), words[locale]), now) })
    }
  }
  if (to === 'module' || to === 'both') {
    const now = existsSync(at.gathered) ? readFileSync(at.gathered, 'utf8') : ''
    files.push({ file: at.gathered, now, next: serialize(words, now) })
  }
  return { locales, fragments, words, problems, files }
}

const main = argv => {
  const check = argv.includes('--check')
  const to = argv.find(arg => arg.startsWith('--to='))?.slice('--to='.length) ?? DESTINATION
  if (!['catalogs', 'module', 'both'].includes(to)) {
    console.error(`[journal words] --to=${to} is not a destination: catalogs, module or both`)
    return 2
  }
  const { locales, fragments, words, problems, files } = plan(to)
  const count = Object.keys(words.en ?? {}).length
  console.log(`[journal words] ${fragments.length} fragment(s), ${count} key(s), ${locales.length} locales, to ${to}`)
  if (problems.length) {
    for (const problem of problems) console.error(`[journal words] ${problem}`)
    console.error('[journal words] nothing was written')
    return 1
  }
  const behind = files.filter(({ now, next }) => now !== next)
  for (const { file } of behind) console.log(`[journal words] ${check ? 'behind' : 'wrote'} ${relative(process.cwd(), file).replace(/\\/g, '/')}`)
  if (check) {
    if (behind.length) console.error('[journal words] the fragments are ahead of what is assembled: run this without --check')
    else console.log('[journal words] every destination says what the fragments say')
    return behind.length ? 1 : 0
  }
  for (const { file, next } of behind) writeFileSync(file, next, 'utf8')
  if (!behind.length) console.log('[journal words] nothing to write')
  return 0
}

const invoked = process.argv[1] ? resolve(process.argv[1]) : ''
if (invoked && invoked.toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  process.exitCode = main(process.argv.slice(2))
}
