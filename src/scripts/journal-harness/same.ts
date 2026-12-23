// scripts/journal-harness/same.ts
//
// WHETHER TWO RUNS TOOK THE SAME STILLS, byte for byte, by their manifests.
//
//   npx tsx scripts/journal-harness/same.ts before now
//
// Reads `/.tmp/journal-harness/<label>/manifest.sha256` of each run and sets
// their stills side by side (manifest.ts). Exits 1 when any still differs or
// only one run holds it. Starts no browser and writes nothing.
//
// Run from the monorepo root (src/).

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MANIFEST_FILE, compareStills, identical, readManifest } from './manifest.js'
import { labelDir } from './paths.js'

function manifestOfRun(label: string): Map<string, string> {
  const path = resolve(labelDir(label), MANIFEST_FILE)
  if (!existsSync(path)) throw new Error(`journal-harness: the run "${label}" has no ${MANIFEST_FILE} (${path})`)
  return readManifest(readFileSync(path, 'utf8'))
}

function main(): void {
  const labels = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
  if (labels.length !== 2) throw new Error('journal-harness: name two runs, as in: same.ts before now')
  const [first, second] = labels as [string, string]
  const compared = compareStills(manifestOfRun(first), manifestOfRun(second))
  console.log(`${compared.same.length} stills the same in "${first}" and "${second}"`)
  for (const path of compared.differ) console.log(`differs:          ${path}`)
  for (const path of compared.onlyFirst) console.log(`only in ${first}: ${path}`)
  for (const path of compared.onlySecond) console.log(`only in ${second}: ${path}`)
  if (!identical(compared)) process.exitCode = 1
}

try { main() } catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
