// scripts/journal-fixtures/lib/paths.ts
//
// Where the fixtures live and where they may write. Every file the fixtures
// generate (keys, host content, logs, bundles, browser profiles, reports)
// goes under one scratch root inside the repository's ignored `/.tmp/`:
// by default `<repo>/.tmp/W0-15/`. Nothing generated lands anywhere else.

import { mkdirSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** `ROOT` of the master plan: the monorepo's `src/` folder. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
/** The repository root: the folder that holds `src/` and the ignored `.tmp/`. */
export const REPO = resolve(ROOT, '..')
/** The repository's one scratch root (AGENTS.md; `.gitignore` line `/.tmp/`). */
export const REPO_TMP = join(REPO, '.tmp')
/** This folder: the fixture scripts themselves. */
export const FIXTURES = join(ROOT, 'scripts', 'journal-fixtures')

const inside = (parent: string, child: string): boolean => {
  const rel = relative(parent, child)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

/**
 * The fixtures' scratch root. `JOURNAL_FIXTURES_TMP` may name another folder,
 * and only one inside `<repo>/.tmp/`: anything else is refused, so a typo can
 * never send keys or a browser profile into the source tree.
 */
export function scratchRoot(): string {
  const asked = String(process.env['JOURNAL_FIXTURES_TMP'] ?? '').trim()
  if (!asked) return join(REPO_TMP, 'W0-15')
  const chosen = resolve(asked)
  if (!inside(REPO_TMP, chosen)) {
    throw new Error(`JOURNAL_FIXTURES_TMP must be a folder inside ${REPO_TMP}${sep}; got ${chosen}`)
  }
  return chosen
}

/** A folder under the scratch root, made if it is not there. */
export function scratch(...parts: string[]): string {
  const dir = join(scratchRoot(), ...parts)
  mkdirSync(dir, { recursive: true })
  return dir
}

/** A path under the scratch root whose parent folder is made; the file itself is not. */
export function scratchFile(...parts: string[]): string {
  const file = join(scratchRoot(), ...parts)
  mkdirSync(dirname(file), { recursive: true })
  return file
}

/** Is this path inside the repository's ignored scratch root? */
export const isScratch = (path: string): boolean => inside(REPO_TMP, resolve(path))

/** Forward slashes, for printing a path a Bash line can take as it is. */
export const shown = (path: string): string => path.split(sep).join('/')
