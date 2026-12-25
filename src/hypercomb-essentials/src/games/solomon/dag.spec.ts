// games/solomon/dag.spec.ts
//
// THE FOLDERS STAND IN ORDER. Each folder has a rank, and a file imports only
// from a lower rank or from its own folder:
//
//   0    identity.ts, rooms/room-format.ts   (import nothing at all)
//   1    engine/
//   1.5  parts/
//   2    rooms/
//   3    places/
//   4    art/, sound/                         (siblings: never each other)
//   5    hive/
//   6    shell/
//   7    the bees at the top (solomon.drone.ts, solomon.queen.ts), packs/
//
// Outside the game a folder reaches only the files its row below names. A
// spec sits beside the highest folder it imports, and may also use vitest,
// node's own modules and the typescript package. Files that run when they
// are loaded never import each other in a ring.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, posix, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { importsOf } from './import-graph.test.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const ESSENTIALS_SRC = join(HERE, '..', '..')
/** Where the game sits, from the essentials source folder. */
const GAME = 'games/solomon'

const RANK: Readonly<Record<string, number>> = {
  engine: 1, parts: 1.5, rooms: 2, places: 3, art: 4, sound: 4, hive: 5, shell: 6, top: 7, packs: 7,
}
const IMPORTS_NOTHING = new Set(['identity.ts', 'rooms/room-format.ts'])

/** What each folder may import from outside the game: a package name, an
 *  essentials file, or an essentials folder (ending in a slash). */
const EXTERNAL: Readonly<Record<string, readonly string[]>> = {
  hive: [
    '@hypercomb/core', 'preferences/participant-document.ts', 'concealment/', 'assistant/llm-dispatch.ts',
    'pools/content-gather.ts', 'pools/offered-pool.ts', 'pools/note-members.ts',
  ],
  shell: [
    '@hypercomb/core', 'games/audio.ts', 'games/juice.ts', 'keyboard/typing-focus.ts', 'games/game-guards.ts',
    'games/kit/options-panel.ts', 'games/look/game-look.ts',
  ],
  sound: ['games/audio.ts', 'games/kit/music.ts'],
  top: ['@hypercomb/core', 'games/game-enablement.ts', 'games/lazy-overlay.ts', 'pools/note-members.ts', 'pools/pool-contributions.ts'],
  packs: ['@hypercomb/core'],
}
const SPEC_EXTRA: readonly (string | RegExp)[] = ['vitest', /^node:/, 'typescript']
/** The hive's history specs commit through the real history service. */
const SPEC_EXTRA_BY_FOLDER: Readonly<Record<string, readonly string[]>> = { hive: ['history/'] }

const isSpec = (file: string): boolean => /\.(spec|test)\.ts$/.test(file)
const folderOf = (file: string): string => (file.includes('/') ? file.slice(0, file.indexOf('/')) : 'top')
const rankOf = (file: string): number | undefined => (IMPORTS_NOTHING.has(file) ? 0 : RANK[folderOf(file)])

const allowedOutside = (file: string, target: string): boolean => {
  if (IMPORTS_NOTHING.has(file)) return false
  const row = [...(EXTERNAL[folderOf(file)] ?? []), ...(isSpec(file) ? SPEC_EXTRA_BY_FOLDER[folderOf(file)] ?? [] : [])]
  if (row.some(entry => (entry.endsWith('/') ? target.startsWith(entry) : target === entry))) return true
  return isSpec(file) && SPEC_EXTRA.some(entry => (typeof entry === 'string' ? entry === target : entry.test(target)))
}

interface FolderReport {
  readonly edges: number
  readonly problems: string[]
  readonly rings: string[][]
}

/** Checks a game tree given as `path from the game folder → text`.
 *  `outsideExists` answers for a file outside the game, by its path from the
 *  essentials source folder. */
function checkFolders(files: ReadonlyMap<string, string>, outsideExists: (path: string) => boolean): FolderReport {
  const problems: string[] = []
  const runs = new Map<string, string[]>()
  let edges = 0
  for (const [file, text] of files) {
    const from = rankOf(file)
    if (from === undefined) { problems.push(`${file}: its folder has no rank`); continue }
    runs.set(file, [])
    for (const { specifier, kind } of importsOf(file, text)) {
      edges++
      if (!specifier.startsWith('.')) {
        if (!allowedOutside(file, specifier)) problems.push(`${file}: imports ${specifier}, which its folder may not`)
        continue
      }
      const joined = posix.normalize(posix.join(GAME, posix.dirname(file), specifier)).replace(/\.js$/, '.ts')
      const resolved = joined.endsWith('.ts') ? joined : `${joined}/index.ts`
      if (!resolved.startsWith(`${GAME}/`)) {
        if (!outsideExists(resolved)) problems.push(`${file}: imports ${specifier}, which is not there`)
        else if (!allowedOutside(file, resolved)) problems.push(`${file}: imports ${resolved}, which its folder may not`)
        continue
      }
      const target = resolved.slice(GAME.length + 1)
      if (!files.has(target)) { problems.push(`${file}: imports ${specifier}, which is not there`); continue }
      const to = rankOf(target)
      const inOrder = to !== undefined && (to < from || (to === from && folderOf(file) === folderOf(target)))
      if (IMPORTS_NOTHING.has(file) || !inOrder) {
        problems.push(`${file} (rank ${from}) imports ${target} (rank ${to ?? 'none'})`)
      }
      if (kind === 'static') runs.get(file)!.push(target)
    }
  }
  return { edges, problems, rings: ringsOf(runs) }
}

/** Every ring among the imports that run when a file loads, each found once. */
function ringsOf(runs: ReadonlyMap<string, readonly string[]>): string[][] {
  const rings: string[][] = []
  const state = new Map<string, 'open' | 'done'>()
  const path: string[] = []
  const walk = (file: string): void => {
    state.set(file, 'open')
    path.push(file)
    for (const next of runs.get(file) ?? []) {
      if (state.get(next) === 'open') rings.push([...path.slice(path.indexOf(next)), next])
      else if (!state.has(next)) walk(next)
    }
    path.pop()
    state.set(file, 'done')
  }
  for (const file of [...runs.keys()].sort()) if (!state.has(file)) walk(file)
  return rings
}

/** Every game file except the generated barrels, by its path from the game folder. */
function gameFiles(): Map<string, string> {
  const out = new Map<string, string>()
  const walk = (folder: string): void => {
    for (const name of readdirSync(folder)) {
      const full = join(folder, name)
      if (statSync(full).isDirectory()) walk(full)
      else if (name.endsWith('.ts') && name !== 'index.ts') {
        out.set(relative(HERE, full).replace(/\\/g, '/'), readFileSync(full, 'utf8'))
      }
    }
  }
  walk(HERE)
  return out
}

describe('the game folders stand in rank order', () => {
  it('every import goes down a rank or stays in its folder, and none runs in a ring', () => {
    const files = gameFiles()
    expect(files.has('engine/engine.ts')).toBe(true)
    expect(files.has('shell/overlay.ts')).toBe(true)
    const report = checkFolders(files, path => existsSync(join(ESSENTIALS_SRC, path)))
    expect(report.edges).toBeGreaterThan(300)
    expect(report.problems).toEqual([])
    expect(report.rings).toEqual([])
  })

  it('the check sees an import up the ranks, a sibling, a stray outside file and a ring', () => {
    const sample = new Map<string, string>([
      ['engine/x.ts', "// import '../shell/z.js' is only a comment\nimport { y } from '../shell/y.js'\nexport const x = y + 'from \\'../art/a.js\\''\n"],
      ['shell/y.ts', "import { GameAudio } from '../../audio.js'\nexport const y = 1\n"],
      ['art/a.ts', "import '../sound/s.js'\nexport const a = 1\n"],
      ['sound/s.ts', "import { readFileSync } from 'node:fs'\nexport const s = 1\n"],
      ['places/p.ts', "import { q } from './q.js'\nexport const p = 1\n"],
      ['places/q.ts', "import { p } from './p.js'\nimport type { Nothing } from './r.js'\nexport const q = 1\n"],
      ['rooms/room-format.ts', "import { x } from '../engine/x.js'\n"],
    ])
    const report = checkFolders(sample, path => path === 'games/audio.ts')
    expect(report.problems).toEqual([
      'engine/x.ts (rank 1) imports shell/y.ts (rank 6)',
      'art/a.ts (rank 4) imports sound/s.ts (rank 4)',
      'sound/s.ts: imports node:fs, which its folder may not',
      "places/q.ts: imports ./r.js, which is not there",
      'rooms/room-format.ts (rank 0) imports engine/x.ts (rank 1)',
    ])
    expect(report.rings).toEqual([['places/p.ts', 'places/q.ts', 'places/p.ts']])
  })
})
