// scripts/journal-harness/manifest.ts
//
// WHAT A RUN HOLDS, BY SIGNATURE. A whole run writes `manifest.sha256` beside
// its report: every file under the run's folder and its SHA-256, one line
// each, sorted, in the shape `sha256sum -c` reads (`<hex>  <path>`). The
// manifest does not list itself.
//
// Two runs' stills are the same when their stills' signatures are: that is
// how a run is shown to be byte stable, and how a later run is set against the
// archived `before`. Only stills are compared (`<fixture>/<file>.png`). The
// report holds times, and a run's own sheets carry its label, so those differ
// between any two runs of the same code.

import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'

export const MANIFEST_FILE = 'manifest.sha256'

/** Every file under `dir`, as paths relative to it with forward slashes. */
function filesUnder(dir: string, root: string = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(dir, entry.name)
    if (entry.isDirectory()) return filesUnder(path, root)
    return entry.isFile() ? [relative(root, path).replace(/\\/g, '/')] : []
  })
}

/** The manifest of a run's folder, as text. Pure over what is on disk. */
export function manifestOf(dir: string): string {
  const lines = filesUnder(dir)
    .filter(path => path !== MANIFEST_FILE)
    .sort()
    .map(path => `${createHash('sha256').update(readFileSync(resolve(dir, path))).digest('hex')}  ${path}`)
  return lines.length ? `${lines.join('\n')}\n` : ''
}

/** Write the manifest of a run's folder into it. Answers its file name. */
export function writeManifest(dir: string): string {
  writeFileSync(resolve(dir, MANIFEST_FILE), manifestOf(dir))
  return MANIFEST_FILE
}

/** A manifest's lines, path to signature. A line that is not one is refused. */
export function readManifest(text: string): Map<string, string> {
  const files = new Map<string, string>()
  for (const line of text.split('\n')) {
    if (!line) continue
    const hit = /^([0-9a-f]{64}) {2}(.+)$/.exec(line)
    if (!hit) throw new Error(`journal-harness: not a manifest line: ${line}`)
    files.set(hit[2]!, hit[1]!)
  }
  return files
}

/** A still, smoke-off or not: a PNG inside a fixture's folder. */
export const isStill = (path: string): boolean => /^[^/]+\/[^/]+\.png$/.test(path)

export interface StillsCompared {
  /** Stills both runs hold, byte for byte the same. */
  readonly same: readonly string[]
  /** Stills both runs hold, with different bytes. */
  readonly differ: readonly string[]
  /** Stills only one of the two holds. */
  readonly onlyFirst: readonly string[]
  readonly onlySecond: readonly string[]
}

/** Set two runs' stills side by side by signature. */
export function compareStills(first: ReadonlyMap<string, string>, second: ReadonlyMap<string, string>): StillsCompared {
  const same: string[] = [], differ: string[] = [], onlyFirst: string[] = [], onlySecond: string[] = []
  for (const [path, sig] of first) {
    if (!isStill(path)) continue
    const other = second.get(path)
    if (other === undefined) onlyFirst.push(path)
    else (other === sig ? same : differ).push(path)
  }
  for (const path of second.keys()) if (isStill(path) && !first.has(path)) onlySecond.push(path)
  return { same, differ, onlyFirst, onlySecond }
}

/** Whether two runs hold the same stills and nothing else between them. */
export const identical = (compared: StillsCompared): boolean =>
  compared.same.length > 0 && !compared.differ.length && !compared.onlyFirst.length && !compared.onlySecond.length
