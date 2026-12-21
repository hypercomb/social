// scripts/journal-fixtures/lib/spec-scratch.ts
//
// A spec's own scratch root: `<repo>/.tmp/W0-15/spec/<name>-<pid>/`, named to
// the fixtures through JOURNAL_FIXTURES_TMP for as long as the spec runs, so a
// spec never reads or renews the real fixture keys and leaves nothing behind.

import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_TMP } from './paths.js'

export interface SpecScratch {
  readonly dir: string
  /** Remove the folder and give the fixtures their own scratch root back. */
  done(): void
}

export function specScratch(name: string): SpecScratch {
  const dir = join(REPO_TMP, 'W0-15', 'spec', `${name}-${process.pid}`)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const before = process.env['JOURNAL_FIXTURES_TMP']
  process.env['JOURNAL_FIXTURES_TMP'] = dir
  return {
    dir,
    done: () => {
      if (before === undefined) delete process.env['JOURNAL_FIXTURES_TMP']
      else process.env['JOURNAL_FIXTURES_TMP'] = before
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    },
  }
}
