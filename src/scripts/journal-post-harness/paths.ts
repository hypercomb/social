// scripts/journal-post-harness/paths.ts
//
// Where the harness reads and writes. Everything it writes goes under the
// repository's ignored scratch root, `<repo>/.tmp/W1-09/`, and nowhere else.

import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** This folder. */
export const HARNESS = dirname(fileURLToPath(import.meta.url))
/** The monorepo root (`src/`). */
export const ROOT = resolve(HARNESS, '..', '..')
/** The harness's scratch: bundles and stills. */
export const OUT = resolve(ROOT, '..', '.tmp', 'W1-09')
/** The seat's own dev-shell port (scripts/journal-fixtures/ports.json: W1-09 is ordinal 24). */
export const PORT = 4274

if (!existsSync(resolve(ROOT, 'hypercomb-essentials'))) throw new Error(`journal-post-harness: ${ROOT} is not the monorepo root`)
