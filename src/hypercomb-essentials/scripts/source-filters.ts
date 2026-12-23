// hypercomb-essentials/scripts/source-filters.ts
//
// WHICH FILES UNDER src/ ARE THE PACKAGE'S OWN SOURCE. The build decides it
// (build-module.ts discoverSources) and so does the TypeScript the package
// hosts beside itself (typescript-atoms.ts), and the two must never disagree:
// a generated index.ts or a keys file is git-ignored, so carrying one would
// sign a file no other checkout has into the package's root.
//
// This file imports nothing, so anything may import it.

export const isSource = (f: string): boolean =>
  (f.endsWith('.ts') || f.endsWith('.js')) && !f.endsWith('.d.ts')

// exclude test files from artifact pipeline. spec files import vitest;
// when bundled into a namespace dep and loaded in the browser, vitest
// throws "failed to find the runner" at the first beforeEach call,
// crashing every consumer of that namespace. selftest files are NODE
// harnesses (run via tsx) that execute their whole suite at module load
// and may call process.exit — bundling the arkanoid selftest into the
// games/arkanoid namespace dep made the bare `process` throw at import
// time in the browser and took the whole dependency down (the 2026-07-16
// "ReferenceError: process is not defined" dependency-loader failure).
export const isSpecFile = (f: string): boolean =>
  f.endsWith('.spec.ts') || f.endsWith('.spec.js') ||
  f.endsWith('.test.ts') || f.endsWith('.test.js') ||
  f.endsWith('selftest.ts') || f.endsWith('selftest.js')

// exclude key-only files from artifact pipeline
export const isKeysFile = (f: string): boolean => {
  if (f.endsWith('.keys.ts') || f.endsWith('.keys.js') || f.endsWith('-keys.ts') || f.endsWith('-keys.js')) return true
  const base = f.replace(/\\/g, '/').split('/').pop() ?? ''
  return base === 'essentials-keys.ts' || base === 'essentials-keys.js'
}

export const isEntry = (f: string): boolean =>
  f.endsWith('.entry.ts') || f.endsWith('.entry.js')

export const isIndexFile = (f: string): boolean => {
  const base = f.replace(/\\/g, '/').split('/').pop() ?? ''
  return base === 'index.ts' || base === 'index.js'
}

/** WHAT THE BUILD LEAVES OUT, as paths under src/ with forward slashes: a
 *  whole domain (`revolucionstyle.com`), one directory of a domain
 *  (`revolucionstyle.com/lounge`) or one file. A path is left out with
 *  everything beneath it, and nothing that only shares its spelling
 *  (`revolucionstyle.com/lounge-two` is kept). Every rule in
 *  scripts/build-module.ts that asks what the package holds asks
 *  isExcludedRelPath: the vendor scan, the sources the passive rules read,
 *  discovery, the layer tree, the TypeScript the package hosts, and the
 *  closure check.
 *
 *  THE JOURNAL, SCOPED (documentation/cigar-journal-master-plan.md W1-31,
 *  D-9): the cigar journal's directories are in the package (`decor`,
 *  `journal`, `cigar`, `experience`, `discovery`, `wheel`, each an atomized
 *  root in atomized-roots.json, so an artifact's code loads only when its
 *  drone asks), behind the journal queen's prototype flag. Left out: the
 *  lounge and the welcome room, the old dark form and its service, and the
 *  worker nothing uses. The whole domain ships last (W3-15), by deleting
 *  lines here.
 *
 *  Leaving a path out removes its UNITS (its bees, its namespace bundle, its
 *  layer, its hosted TypeScript). It does not remove its BYTES from a unit
 *  that is kept and imports it for a value by a relative path: esbuild
 *  inlines that import. The closure check therefore REFUSES the build when a
 *  compiled unit shows a section of a file under a path left out, and names
 *  the file. A type-only import leaves nothing behind and is not refused. */
export const EXCLUDED_PATHS: readonly string[] = [
  'revolucionstyle.com/journal/cigar-journal.worker.ts',
  'revolucionstyle.com/journal/journal-entry.drone.ts',
  'revolucionstyle.com/journal/journal.service.ts',
  'revolucionstyle.com/lounge',
  'revolucionstyle.com/welcome',
]

/** Is `rel` (a path under src/, forward slashes) under a path the build
 *  leaves out? `paths` defaults to the build's own list; a spec may pass
 *  another to try the rule. */
export const isExcludedRelPath = (rel: string, paths: readonly string[] = EXCLUDED_PATHS): boolean =>
  paths.some(prefix => rel === prefix || rel.startsWith(`${prefix}/`))

/** THE TYPESCRIPT THE PACKAGE HOSTS (owner, 2026-11-16: "Host the package's
 *  TypeScript without installing it, fetched only when a file is opened").
 *  `rel` is a path under src/ with forward slashes. The rule is the build's
 *  own discovery filter and nothing else, so what a person reads is the file
 *  the compiled module came from. A file directly in src/ is not carried, as
 *  the build's discovery drops it: those are the effect barrels
 *  scripts/prepare.ts rewrites, and a publish builds without running prepare,
 *  so a stale one would move the package's root. `excludedPaths` is read by
 *  isExcludedRelPath's rule, so a bare domain name is a path too; the build
 *  passes EXCLUDED_PATHS. The name half of this rule is mirrored for the
 *  device in src/assistant/package-typescript.ts (typescriptCarries);
 *  source-filters.spec.ts holds the two to one answer. */
export const isCarriedSource = (rel: string, excludedPaths: readonly string[]): boolean =>
  rel.includes('/')
  && rel.endsWith('.ts') && isSource(rel) && !isSpecFile(rel) && !isKeysFile(rel) && !isIndexFile(rel) && !isEntry(rel)
  && !rel.startsWith('types/') && !isExcludedRelPath(rel, excludedPaths)
