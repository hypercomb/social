// @vitest-environment node
//
// source-filters.spec.ts — which files are the package's own source. The
// build and the TypeScript the package hosts ask the same rule, and that rule
// must never keep a file git ignores: it would be signed into the root from
// one checkout and be absent from the next.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { EXCLUDED_PATHS, isCarriedSource, isEntry, isExcludedRelPath, isIndexFile, isKeysFile, isSource, isSpecFile } from './source-filters.js'
import { typescriptCarries, typescriptPaths } from '../src/assistant/package-typescript.js'

const ESSENTIALS = resolve(dirname(fileURLToPath(import.meta.url)), '..')
/** A sample list for the filter's own contract. What the build really leaves
 *  out is EXCLUDED_PATHS, imported above from the file the build imports. */
const EXCLUDED = ['revolucionstyle.com']

describe('isCarriedSource — the TypeScript the package hosts', () => {
  it('keeps a plain source file in a folder, at any depth', () => {
    for (const rel of ['assistant/a.ts', 'games/solomon/labyrinth.ts', 'sharing/host.service.ts', 'move/move.drone.ts']) {
      expect(isCarriedSource(rel, EXCLUDED), rel).toBe(true)
    }
  })

  it('refuses a file directly in src/: the build compiles none, and prepare.ts rewrites the barrels there', () => {
    for (const rel of ['a.ts', 'side-effects.ts', 'preload-effects.ts', 'sleeping-effects.ts']) {
      expect(isCarriedSource(rel, EXCLUDED), rel).toBe(false)
    }
  })

  it('refuses specs, declarations, generated barrels, keys, entries, types and excluded domains', () => {
    for (const rel of [
      'assistant/a.spec.ts', 'assistant/a.test.ts', 'assistant/a.d.ts', 'assistant/x-keys.ts', 'assistant/x.keys.ts',
      'assistant/essentials-keys.ts', 'assistant/a.entry.ts', 'assistant/a.js',
      'a.spec.ts', 'a.test.ts', 'games/arkanoid/xselftest.ts', 'a.d.ts', 'index.ts', 'assistant/index.ts',
      'x-keys.ts', 'x.keys.ts', 'essentials-keys.ts', 'a.entry.ts', 'types/a.ts', 'types',
      'revolucionstyle.com/a.ts', 'a.json', 'a.js', 'commands/beehive.words.json',
    ]) {
      expect(isCarriedSource(rel, EXCLUDED), rel).toBe(false)
    }
  })

  it('is the build\'s own filters and nothing looser', () => {
    expect(isSource('a.ts') && isSource('a.js') && !isSource('a.d.ts')).toBe(true)
    expect(isSpecFile('a.spec.js') && isSpecFile('selftest.ts')).toBe(true)
    expect(isKeysFile('dir\\essentials-keys.js')).toBe(true)
    expect(isEntry('a.entry.js')).toBe(true)
    expect(isIndexFile('dir\\index.js')).toBe(true)
  })
})

describe('over the real source tree', () => {
  const walk = (dir: string, rel = ''): string[] => readdirSync(join(dir, rel)).flatMap(name => {
    const at = rel ? `${rel}/${name}` : name
    return statSync(join(dir, at)).isDirectory() ? walk(dir, at) : [at]
  })

  it('carries no file directly in src/, whatever a checkout has there', () => {
    const top = readdirSync(join(ESSENTIALS, 'src')).filter(name => statSync(join(ESSENTIALS, 'src', name)).isFile())
    expect(top.length).toBeGreaterThan(0)
    expect(top.filter(name => isCarriedSource(name, EXCLUDED))).toEqual([])
  })

  it('the device\'s copy of the name rule gives the build\'s answer for every file, and for the names that try it', () => {
    // The code view draws its TypeScript button by typescriptCarries
    // (package-typescript.ts), which cannot import this build-only file. A
    // button where the atoms carry nothing, or none where they do, is the
    // two rules apart. Excluded domains are the build's alone, so none here.
    const names = [
      ...walk(join(ESSENTIALS, 'src')),
      'a.ts', 'index.ts', 'side-effects.ts', 'essentials-keys.ts', 'types/a.ts', 'types/deep/a.ts', 'mytypes/a.ts', 'assistant/types/a.ts',
      'assistant/a.ts', 'assistant/index.ts', 'assistant/deep/index.ts', 'assistant/reindex.ts', 'assistant/a.spec.ts', 'assistant/a.test.ts',
      'assistant/selftest.ts', 'assistant/xselftest.ts', 'assistant/a.d.ts', 'assistant/x-keys.ts', 'assistant/x.keys.ts', 'assistant/keys.ts',
      'assistant/essentials-keys.ts', 'assistant/a.entry.ts', 'assistant/entry.ts', 'assistant/a.js', 'assistant/a.json', 'assistant/a.tsx',
    ]
    let carried = 0
    for (const rel of new Set(names)) {
      // A name the section grammar refuses is dropped by the bundler too (carriedFiles).
      const built = isCarriedSource(rel, []) && typescriptPaths(`src/${rel}`) !== null
      expect(typescriptCarries(`src/${rel}`), rel).toBe(built)
      if (built) carried++
    }
    expect(carried).toBeGreaterThan(100)
  })

  it('carries no file git ignores: no generated index.ts and no keys file', () => {
    // By the build's own list, so the part of a domain the build takes in is
    // judged too: prepare.ts writes an index.ts into every folder of it.
    const carried = walk(join(ESSENTIALS, 'src')).filter(rel => isCarriedSource(rel, EXCLUDED_PATHS))
    expect(carried.length).toBeGreaterThan(100)
    expect(carried.filter(rel => rel.split('/').pop() === 'index.ts' || rel.endsWith('-keys.ts'))).toEqual([])
  })

  it('.gitignore names exactly the generated source patterns the filter knows', () => {
    // A third generated pattern ignored under src/ means the filter must learn
    // it, or one checkout's generated file is signed into the package.
    const ignored = readFileSync(join(ESSENTIALS, '.gitignore'), 'utf8').split(/\r?\n/).map(line => line.trim()).filter(line => line.startsWith('src/'))
    expect(ignored).toEqual(['src/**/index.ts', 'src/**/*-keys.ts'])
  })
})

describe('what the build leaves out — EXCLUDED_PATHS and isExcludedRelPath, the build\'s own', () => {
  const SRC = join(ESSENTIALS, 'src')
  const DOMAIN = 'revolucionstyle.com'
  const walk = (dir: string, rel = ''): string[] => readdirSync(join(dir, rel)).flatMap(name => {
    const at = rel ? `${rel}/${name}` : name
    return statSync(join(dir, at)).isDirectory() ? walk(dir, at) : [at]
  })
  const ATOMIZED_ROOTS: readonly string[] =
    (JSON.parse(readFileSync(join(ESSENTIALS, 'atomized-roots.json'), 'utf8')) as { roots: string[] }).roots
  const isAtomized = (rel: string): boolean => ATOMIZED_ROOTS.some(root => rel === root || rel.startsWith(`${root}/`))
  /** The domain's files the filter alone would carry: what a list decides. */
  const domainSources = (): string[] => walk(SRC).filter(rel => rel.startsWith(`${DOMAIN}/`) && isCarriedSource(rel, []))

  it('the build imports this list and this rule, and keeps no copy of its own', () => {
    // build-module.ts cannot be imported (importing it runs the build), so
    // this reads its text once, for the one thing a text can show: that the
    // list and the rule the tests below exercise are the ones it asks.
    const build = readFileSync(join(ESSENTIALS, 'scripts/build-module.ts'), 'utf8')
    const imported = /^import \{([^}]*)\} from '\.\/source-filters\.js'$/m.exec(build)?.[1]?.split(',').map(name => name.trim()) ?? []
    expect(imported).toEqual(expect.arrayContaining(['EXCLUDED_PATHS', 'isExcludedRelPath', 'isCarriedSource']))
    expect(build).toContain('isCarriedSource(rel, EXCLUDED_PATHS)')
    // The old list matched a top-level folder name only, so a path below a
    // domain in it excluded nothing and said nothing.
    expect(build).not.toContain('EXCLUDED_DOMAINS')
    expect(build).not.toMatch(/\b(?:const|let|var|function)\s+(?:EXCLUDED_PATHS|isExcludedRelPath)\b/)
  })

  it('a path is left out with everything beneath it, and nothing that only shares its spelling', () => {
    const paths = ['revolucionstyle.com/lounge', 'revolucionstyle.com/journal/journal.service.ts']
    for (const rel of ['revolucionstyle.com/lounge', 'revolucionstyle.com/lounge/lounge.queen.ts', 'revolucionstyle.com/lounge/deep/a.ts', 'revolucionstyle.com/journal/journal.service.ts']) {
      expect(isExcludedRelPath(rel, paths), rel).toBe(true)
    }
    for (const rel of ['revolucionstyle.com', 'revolucionstyle.com/lounge-two/a.ts', 'revolucionstyle.com/decor/kit/decor.ts', 'revolucionstyle.com/journal/journal.service.spec.ts', 'revolucionstyle.com/journal/journal-entry.ts', 'lounge/a.ts']) {
      expect(isExcludedRelPath(rel, paths), rel).toBe(false)
    }
    expect(isExcludedRelPath('revolucionstyle.com/decor/kit/decor.ts', ['revolucionstyle.com'])).toBe(true)
    expect(isExcludedRelPath('revolucionstyle.com/decor/kit/decor.ts', [])).toBe(false)
    // With no list given, the rule is the build's: the same answer as passing EXCLUDED_PATHS.
    for (const rel of ['revolucionstyle.com/lounge/lounge-room.ts', 'revolucionstyle.com/decor/kit/decor.ts', 'games/solomon/labyrinth.ts']) {
      expect(isExcludedRelPath(rel), rel).toBe(isExcludedRelPath(rel, EXCLUDED_PATHS))
    }
    // The hosted TypeScript asks the same rule: a path below a domain is honoured there too.
    expect(isCarriedSource('revolucionstyle.com/lounge/lounge-room.ts', ['revolucionstyle.com/lounge'])).toBe(false)
    expect(isCarriedSource('revolucionstyle.com/decor/kit/decor.ts', ['revolucionstyle.com/lounge'])).toBe(true)
  })

  it('every path the build leaves out names something under src/, written one way, once', () => {
    // A path that names nothing excludes nothing, and the build would not say so.
    expect(EXCLUDED_PATHS.filter(path => !existsSync(join(SRC, path)))).toEqual([])
    expect(EXCLUDED_PATHS.filter(path => path.includes('\\') || path.startsWith('/') || path.endsWith('/') || path !== posix.normalize(path))).toEqual([])
    expect(new Set(EXCLUDED_PATHS).size).toBe(EXCLUDED_PATHS.length)
  })

  it('the journal is in the package, scoped: its directories carried, the lounge, the welcome room, the old form, its service and the unused worker left out', () => {
    // An independent statement of W1-31's scope (cigar-journal-master-plan.md
    // 9.2), checked file by file over the real tree with the real filter.
    const OUT_DIRS = ['lounge', 'welcome']
    const OUT_FILES = ['journal/journal-entry.drone.ts', 'journal/journal.service.ts', 'journal/cigar-journal.worker.ts']
    const IN_DIRS = ['cigar', 'decor', 'discovery', 'experience', 'journal', 'wheel']
    const files = domainSources()
    expect(files.length).toBeGreaterThan(50)
    const wrong: string[] = []
    const carriedIn = new Map<string, number>()
    for (const rel of files) {
      const inner = rel.slice(DOMAIN.length + 1)
      const top = inner.split('/')[0]!
      const out = OUT_DIRS.includes(top) || OUT_FILES.includes(inner)
      const carried = isCarriedSource(rel, EXCLUDED_PATHS)
      if (carried === out) wrong.push(`${rel}: ${carried ? 'carried' : 'left out'}`)
      if (carried) carriedIn.set(top, (carriedIn.get(top) ?? 0) + 1)
    }
    expect(wrong).toEqual([])
    for (const file of OUT_FILES) expect(existsSync(join(SRC, DOMAIN, file)), file).toBe(true)
    expect(IN_DIRS.filter(dir => !carriedIn.get(dir))).toEqual([])
    // A new directory of the domain is decided here, never shipped by default.
    const tops = readdirSync(join(SRC, DOMAIN)).filter(name => statSync(join(SRC, DOMAIN, name)).isDirectory()).sort()
    expect(tops).toEqual([...IN_DIRS, ...OUT_DIRS].sort())
  })

  it('every file of the domain the build carries sits under an atomized root, so the journal\'s code loads lazily', () => {
    // Outside an atomized root a relative import() is inlined into the bee and
    // the same code rides a namespace bundle loaded at startup
    // (documentation/journal-shadow-build-report.md, section 4).
    const notAtomized = domainSources().filter(rel => isCarriedSource(rel, EXCLUDED_PATHS) && !isAtomized(rel))
    expect(notAtomized).toEqual([])
    // A root of the domain names a directory that exists and is not left out.
    const domainRoots = ATOMIZED_ROOTS.filter(root => root === DOMAIN || root.startsWith(`${DOMAIN}/`))
    expect(domainRoots.filter(root => !existsSync(join(SRC, root)) || !statSync(join(SRC, root)).isDirectory() || isExcludedRelPath(root))).toEqual([])
  })

  /** The relative imports of `code` (the file at `rel`) that reach a
   *  left-out path for a value. esbuild inlines what a kept unit imports by a
   *  relative path, so a value import would carry the left-out file's bytes;
   *  the build's closure check refuses that, and this says it before a build
   *  is run. A type-only import leaves nothing behind. */
  const leftOutValueImports = (rel: string, code: string, paths: readonly string[] = EXCLUDED_PATHS): string[] => {
    const IMPORT = /(?:^|[;\n])\s*(import|export)\s+(type\s+)?(?:[^'"]*?\sfrom\s*)?'(\.{1,2}\/[^']+)'|\bimport\(\s*'(\.{1,2}\/[^']+)'\s*\)/g
    const stripped = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
    const leaks: string[] = []
    for (const match of stripped.matchAll(IMPORT)) {
      if (match[2]) continue
      const specifier = match[3] ?? match[4]!
      const target = posix.normalize(posix.join(posix.dirname(rel), specifier)).replace(/\.js$/, '.ts')
      if (isExcludedRelPath(target, paths) || isExcludedRelPath(`${target}.ts`, paths)) leaks.push(`${rel} → ${specifier}`)
    }
    return leaks
  }

  it('the import scan finds a value import of a left-out file and lets a type-only one pass', () => {
    const at = 'revolucionstyle.com/cigar/cigar.ts'
    const paths = ['revolucionstyle.com/journal/journal.service.ts', 'revolucionstyle.com/lounge']
    expect(leftOutValueImports(at, [
      "import type { JournalService } from '../journal/journal.service.js'",
      "export type { LoungeRoom } from '../lounge/lounge-room.js'",
      "// import { JournalService } from '../journal/journal.service.js'",
      "import { Cigar } from '../journal/journal-entry.js'",
      "import { lathe } from '../decor/kit/lathe.js'",
    ].join('\n'), paths)).toEqual([])
    expect(leftOutValueImports(at, [
      "import { JournalService } from '../journal/journal.service.js'",
      "import '../journal/journal.service.js'",
      "export * from '../lounge/lounge-room.js'",
      "import {\n  LoungeRoom,\n} from '../lounge/lounge-room'",
      "const room = await import('../lounge/lounge-room.js')",
    ].join('\n'), paths)).toHaveLength(5)
  })

  it('no file the build carries imports a left-out file for a value', () => {
    const leaks = walk(SRC).filter(at => isCarriedSource(at, EXCLUDED_PATHS))
      .flatMap(rel => leftOutValueImports(rel, readFileSync(join(SRC, rel), 'utf8')))
    expect(leaks).toEqual([])
  })

  it('the journal\'s slash word stays a prototype (D-22: on until MS3)', () => {
    // Only the word is behind the flag. The bees that stay awake are not:
    // the offer bee lists the journal form in every leader's "Collect from
    // phones" card and joins Publish with its contribution, and the wheel bee
    // answers wheel:open, in any hive that carries the package. This test
    // holds the word, and nothing more.
    const queen = readFileSync(join(SRC, DOMAIN, 'decor/scene/journal.queen.ts'), 'utf8')
    expect(queen, 'journal.queen.ts must keep slashPrototype = true while the journal is a prototype in the package').toMatch(/\bslashPrototype\s*=\s*true\b/)
  })
})
