// scripts/journal-harness/paths.ts
//
// WHERE THE HARNESS READS AND WRITES. Everything it makes lands under the
// repository's ignored `/.tmp/journal-harness/`; nothing is written beside the
// sources. Resolved from the working directory (these files run as CJS under
// tsx and as ESM under vitest, so neither `__dirname` nor `import.meta` is
// there in both): run from the monorepo root (`src/`).

import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const ENTRY = 'scripts/journal-harness/scene-entry.ts'

function findRoot(): string {
  const from = process.cwd()
  const found = [from, resolve(from, '..'), resolve(from, '..', '..')].find(dir => existsSync(resolve(dir, ENTRY)))
  if (!found) throw new Error(`journal-harness: ${ENTRY} not found from ${from}; run from the monorepo root (src/)`)
  return found
}

/** The monorepo root (`src/`). */
export const ROOT = findRoot()
export const HARNESS = resolve(ROOT, 'scripts/journal-harness')
/** The repository's scratch root is one level above `src/`. */
export const OUT = resolve(ROOT, '..', '.tmp', 'journal-harness')
export const BUNDLE_DIR = resolve(OUT, 'bundle')

/** The loopback port the bundle is served on. Never 4250, 7777 or 4297. */
export const PORT = 4352
export const HOST = '127.0.0.1'

/** Folders under OUT that are not a run's label. */
const RESERVED = new Set(['bundle', 'baseline', 'sheets'])
/** Endings a run's folder wears while it is being taken or swapped
 *  (run-folder.ts). A label may not end in one, or it would be another
 *  label's unfinished run. */
const IN_PASSING = /\.(partial|replaced)$/

/** A run's folder. A label is a plain lower-case word. */
export function labelDir(label: string): string {
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(label) || RESERVED.has(label) || IN_PASSING.test(label)) {
    throw new Error(`journal-harness: "${label}" is not a usable label (lower-case letters, digits, . _ -; not ${[...RESERVED].join(', ')}; not ending in .partial or .replaced)`)
  }
  return resolve(OUT, label)
}

/** Refuse to write anywhere git would see. Read-only: `git check-ignore`. */
export function assertIgnored(path: string): void {
  try {
    execFileSync('git', ['check-ignore', '-q', '--', path], { cwd: ROOT, stdio: 'ignore' })
  } catch {
    throw new Error(`journal-harness: ${path} is not ignored by git; nothing was written`)
  }
}
