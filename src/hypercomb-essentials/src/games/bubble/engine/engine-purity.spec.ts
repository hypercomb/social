// games/bubble/engine/engine-purity.spec.ts
//
// THE SAME SEED PLAYS THE SAME GAME. Chance comes only from random.ts and
// time only from the fixed steps the shell counts out, so no engine or round
// file may reach for Math.random, Date or performance. Comments may name them.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const HERE = dirname(fileURLToPath(import.meta.url))
const FOLDERS = [HERE, join(HERE, '..', 'rounds')]
const OUTSIDE_THE_SEED = /\bMath\.random\b|\bDate\b|\bperformance\b/
/** The page, the hive and the store: none of them is the engine's to reach. */
const OUTSIDE_THE_ENGINE = /\bcrypto\b|\bwindow\b|\bioc\b|\blocalStorage\b|\bgetPool\b/
/** The parts files that plan a run: pure like the engine (§0 rule 8). The
 *  parts folder is laid by foundation-parts; once it is there, every one of
 *  them must be. */
const PURE_PARTS = ['parts/plan.ts', 'parts/compose.ts', 'parts/run-seed.ts']

/** The pure parts files under `base` (the game's folder): none before the
 *  parts folder is laid; once it is, each of `list`, and `missing` names any
 *  that is not there, so a renamed or lost file fails the scan, never skips it. */
function pureParts(base: string, list: readonly string[] = PURE_PARTS): { files: string[]; missing: string[] } {
  if (!existsSync(join(base, 'parts'))) return { files: [], missing: [] }
  return {
    files: list.filter(file => existsSync(join(base, file))),
    missing: list.filter(file => !existsSync(join(base, file))),
  }
}

/** A file's code without its comments. */
function code(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

/** Every engine and round file the game runs (no specs, no test helpers), by its path from the game's folder. */
function sources(): string[] {
  return FOLDERS.flatMap(folder => readdirSync(folder)
    .filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts') && !name.endsWith('.test.ts'))
    .map(name => relative(join(HERE, '..'), join(folder, name)).replace(/\\/g, '/')))
}

describe('the engine and the rounds', () => {
  it('never use Math.random, Date or performance', () => {
    const files = sources()
    expect(files).toContain('engine/game.ts')
    expect(files).toContain('rounds/round-format.ts')
    const found = files.filter(file => OUTSIDE_THE_SEED.test(code(readFileSync(join(HERE, '..', file), 'utf8'))))
    expect(found).toEqual([])
  })

  it('the check finds each of them in code, and passes over them in comments', () => {
    expect(OUTSIDE_THE_SEED.test(code('const x = Math.random()'))).toBe(true)
    expect(OUTSIDE_THE_SEED.test(code('const at = Date.now()'))).toBe(true)
    expect(OUTSIDE_THE_SEED.test(code('const at = new Date()'))).toBe(true)
    expect(OUTSIDE_THE_SEED.test(code('const at = performance.now()'))).toBe(true)
    expect(OUTSIDE_THE_SEED.test(code('const x = 1 // never Math.random\n/* nor Date, nor performance */'))).toBe(false)
  })
})

describe('the engine, the rounds and the plan reach nothing outside themselves', () => {
  /** Every file the scan reads: the engine, the rounds and the pure parts files. */
  const scanned = (): string[] => [...sources(), ...pureParts(join(HERE, '..')).files]

  it('once the parts folder is laid, every pure parts file is there, held to the seed', () => {
    const { files, missing } = pureParts(join(HERE, '..'))
    expect(missing).toEqual([])
    const found = files.filter(file => OUTSIDE_THE_SEED.test(code(readFileSync(join(HERE, '..', file), 'utf8'))))
    expect(found).toEqual([])
  })

  it('a pure parts file that is missing once the folder is laid is named, never skipped', () => {
    const base = mkdtempSync(join(tmpdir(), 'bubble-purity-'))
    try {
      expect(pureParts(base)).toEqual({ files: [], missing: [] })
      mkdirSync(join(base, 'parts'))
      writeFileSync(join(base, 'parts', 'plan.ts'), 'export const plan = 1\n')
      expect(pureParts(base)).toEqual({ files: ['parts/plan.ts'], missing: ['parts/compose.ts', 'parts/run-seed.ts'] })
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })

  it('never name crypto, window, ioc, localStorage or getPool', () => {
    const files = scanned()
    expect(files).toEqual(expect.arrayContaining(['engine/compass.ts', 'engine/reed.ts', 'engine/climb.ts', 'engine/passives.ts']))
    const found = files.filter(file => OUTSIDE_THE_ENGINE.test(code(readFileSync(join(HERE, '..', file), 'utf8'))))
    expect(found).toEqual([])
  })

  it('the compass, the reed and the climb are held to the seed too', () => {
    const files = sources()
    for (const file of ['engine/compass.ts', 'engine/reed.ts', 'engine/climb.ts']) {
      expect(files).toContain(file)
      expect(OUTSIDE_THE_SEED.test(code(readFileSync(join(HERE, '..', file), 'utf8'))), file).toBe(false)
    }
  })

  it('the check finds each word in code, and passes over it in comments', () => {
    for (const line of [
      'const id = crypto.randomUUID()', 'const w = window.innerWidth', 'const s = ioc.get(key)',
      'localStorage.getItem(key)', 'await store.getPool(name)',
    ]) expect(OUTSIDE_THE_ENGINE.test(code(line)), line).toBe(true)
    expect(OUTSIDE_THE_ENGINE.test(code('const x = 1 // never window or ioc\n/* nor crypto, localStorage, getPool */'))).toBe(false)
    expect(OUTSIDE_THE_ENGINE.test(code('const windowed = 1; const iocKey = 2'))).toBe(false)
  })
})
