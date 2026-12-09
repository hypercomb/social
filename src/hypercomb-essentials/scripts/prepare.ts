// hypercomb-essentials/scripts/prepare.ts
// production-grade prepare script
// - pre-cleans stale generated files (index.ts, *-keys.ts)
// - generates per-folder index.ts (barrel exports for tsup)
// - generates one master essentials-keys.ts (all IoC keys in one place)
// - drones exported as types only
// - deterministic
// - overwrites generated files
// - signature-cached: skips work when inputs haven't changed

import { createHash } from 'crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'fs'
import { basename, dirname, extname, join, resolve } from 'path'
import ts from 'typescript'
import { fileURLToPath } from 'url'
import { effectSleeper, passiveQueen, sourceDescription, viewSleeper } from './passive-queen.js'
import { byCodeUnit } from './build-determinism.js'

// -------------------------------------------------
// anchors
// -------------------------------------------------

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const SRC_ROOT = resolve(__dirname, '../src')
const TYPES_ROOT = join(SRC_ROOT, 'types')
const CACHE_DIR = resolve(__dirname, '..', 'dist', '.cache')
const PREPARE_CACHE_FILE = join(CACHE_DIR, 'prepare-cache.json')

// -------------------------------------------------
// signature beeline: hash content → skip recomputation
// -------------------------------------------------

const signContent = (content: string): string =>
  createHash('sha256').update(content).digest('hex')

interface PrepareFileCache {
  contentSignature: string
  exports: ExportInfo
}

interface PrepareCache {
  treeSignature: string
  files: Record<string, PrepareFileCache>
}

const loadPrepareCache = (): PrepareCache | null => {
  try {
    return JSON.parse(readFileSync(PREPARE_CACHE_FILE, 'utf8'))
  } catch {
    return null
  }
}

const savePrepareCache = (cache: PrepareCache): void => {
  mkdirSync(CACHE_DIR, { recursive: true })
  writeFileSync(PREPARE_CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8')
}

/** Write file only if content differs from what's on disk */
const writeIfChanged = (filePath: string, content: string): boolean => {
  if (existsSync(filePath)) {
    const existing = readFileSync(filePath, 'utf8')
    if (existing === content) return false
  }
  writeFileSync(filePath, content, 'utf8')
  return true
}

// -------------------------------------------------
// helpers
// -------------------------------------------------

const isTestFile = (f: string) =>
  f.endsWith('.spec.ts') || f.endsWith('.test.ts') || f.endsWith('.spec.js') || f.endsWith('.test.js')
  || f.endsWith('selftest.ts') || f.endsWith('selftest.js')
// Vitest files are run in place from src — they are NEVER package source.
// Barreling one drags it into the tsup bundle (a spec's top-level await
// breaks the CJS pass); side-effect-importing one boots test scaffolding
// inside the dev shell.
// selftest.ts files are NODE harnesses (run via tsx) that execute their whole
// suite at module load and may call process.exit — barreling one shipped the
// arkanoid selftest inside the browser bee bundle, where the bare `process`
// threw at import time and took the entire dependency down (the 2026-07-16
// "ReferenceError: process is not defined" dependency-loader failure on
// hypercomb.io, which cascaded into broken tile creation).
const isSource = (f: string) => (f.endsWith('.ts') || f.endsWith('.js')) && !f.endsWith('.d.ts') && !isTestFile(f)
const isBee = (f: string) =>
  f.endsWith('.drone.ts') || f.endsWith('.drone.js') ||
  f.endsWith('.worker.ts') || f.endsWith('.worker.js')
const SIDE_EFFECT_SUFFIXES = [
  '.drone.ts', '.queen.ts', '.worker.ts',
  '.input.ts', '.view.ts', '.atomizer.ts',
  '.nurse.ts',
] as const

// Module-level side-effect patterns — files containing any of these at
// module scope self-register or wire global listeners on first import.
// `EffectBus.on<T>(` and `register<T>(` allow an optional TS type argument.
//
// The `?.` forms are NOT optional to match. A module that registers
// boot-order-safely — `window.ioc?.register?.(…)`, the form recommended after
// a bare register took the dev shell down — is exactly as much a side-effect
// module as one that registers bare, but it used to read as none: the regex
// knew only `window.ioc.register(`, so the file was dropped from the barrel
// on the next regeneration and its registration silently stopped happening.
// That is how the whole Common Tongue reader (utterance-reader.ts, which
// matches no naming suffix either) went dead between two unrelated commits.
// Defence in depth against a repeat: the barrel's own generation is now the
// only thing that has to be right, and it recognises both spellings.
const SIDE_EFFECT_PATTERN =
  /^[ \t]*(register(?:<[^>]*>)?\(|window\.ioc\??\.register(?:\?\.)?\(|EffectBus\.on(?:<[^>]*>)?\()/m

const hasSideEffectBySuffix = (f: string): boolean =>
  SIDE_EFFECT_SUFFIXES.some(suffix => f.endsWith(suffix))

const hasSideEffectByContent = (f: string): boolean => {
  if (!f.endsWith('.ts')) return false
  try { return SIDE_EFFECT_PATTERN.test(readFileSync(f, 'utf8')) }
  catch { return false }
}

const isSideEffectModule = (f: string): boolean =>
  hasSideEffectBySuffix(f) || hasSideEffectByContent(f)
const isGenerated = (f: string) =>
  f.endsWith('-keys.ts') || f.endsWith('.d.ts') || basename(f) === 'index.ts'
  || basename(f) === 'side-effects.ts' || basename(f) === 'preload-effects.ts'
  || basename(f) === 'sleeping-effects.ts'

const relFrom = (root: string, full: string) =>
  full.replace(root, '').replace(/^[\\/]/, '').replace(/\\/g, '/')

const toPascal = (name: string) =>
  name
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map(p => p[0].toUpperCase() + p.slice(1))
    .join('')

const toCamel = (name: string) => {
  const pascal = toPascal(name)
  return pascal[0].toLowerCase() + pascal.slice(1)
}

// Folder name → a valid JS identifier usable as an `export * as <ns>` namespace.
const toNamespace = (name: string) => {
  const id = name.replace(/[^a-zA-Z0-9_$]/g, '_')
  return /^[0-9]/.test(id) ? `_${id}` : id
}

// -------------------------------------------------
// walking
// -------------------------------------------------

const safeStat = (path: string) => {
  try {
    return statSync(path)
  } catch (error: any) {
    if (error && error.code === 'ENOENT') return null
    throw error
  }
}

const walkDirs = (dir: string): string[] => {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name)
    const st = safeStat(full)
    if (st?.isDirectory()) {
      out.push(full)
      out.push(...walkDirs(full))
    }
  }
  return out
}

const walkFiles = (dir: string): string[] => {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name)
    const st = safeStat(full)
    if (!st) continue
    if (st.isDirectory()) out.push(...walkFiles(full))
    else if (st.isFile()) out.push(full)
  }
  return out
}

// -------------------------------------------------
// pre-clean: remove all generated files before regenerating
// -------------------------------------------------

const preClean = () => {
  let removed = 0
  // Root entrypoints are rewritten from complete in-memory content below.
  // Never unlink them first: Angular watches the linked source package and
  // can rebuild in the gap, producing a fatal unresolved side-effects import.
  // If preparation is interrupted after cleanup, that transient gap becomes
  // permanent until another prepare run. Keeping the old valid root outputs
  // until writeIfChanged replaces them makes regeneration atomic from every
  // consumer's point of view.
  const preservedRootOutputs = new Set([
    join(SRC_ROOT, 'index.ts'),
    join(SRC_ROOT, 'side-effects.ts'),
    join(SRC_ROOT, 'preload-effects.ts'),
    join(SRC_ROOT, 'sleeping-effects.ts'),
    join(SRC_ROOT, 'essentials-keys.ts'),
  ])
  for (const file of walkFiles(SRC_ROOT)) {
    if (preservedRootOutputs.has(file)) continue
    const name = basename(file)
    if (name === 'index.ts' || name === 'side-effects.ts' || name.endsWith('-keys.ts')) {
      rmSync(file, { force: true })
      removed++
    }
  }
  if (removed) console.log(`[prepare] cleaned ${removed} stale generated file(s)`)
}

// -------------------------------------------------
// export parsing
// -------------------------------------------------

type ExportInfo = { value: string[]; type: string[] }

/** Parse exports via TypeScript AST — the actual work behind the beeline */
const parseExportsRaw = (file: string, content: string): ExportInfo => {
  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true)
  const out: ExportInfo = { value: [], type: [] }

  source.forEachChild(node => {
    if (ts.canHaveModifiers(node) && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
      if (ts.isClassDeclaration(node) || ts.isFunctionDeclaration(node) || ts.isEnumDeclaration(node)) {
        if (node.name) {
          if (isBee(file)) out.type.push(node.name.text)
          else out.value.push(node.name.text)
        }
      }

      if (ts.isVariableStatement(node)) {
        node.declarationList.declarations.forEach(d => {
          if (ts.isIdentifier(d.name)) out.value.push(d.name.text)
        })
      }

      if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
        out.type.push(node.name.text)
      }
    }

    if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
      node.exportClause.elements.forEach(e => {
        const name = (e.name || e.propertyName)?.text
        if (!name) return
        if (isBee(file)) out.type.push(name)
        else out.value.push(name)
      })
    }
  })

  return {
    value: Array.from(new Set(out.value)).sort(),
    type: Array.from(new Set(out.type)).sort()
  }
}

// beeline: signature → cached exports (skip AST parsing on cache hit)
let prepareCache = loadPrepareCache()
const newFileCache: Record<string, PrepareFileCache> = {}

const parseExports = (file: string): ExportInfo => {
  const content = readFileSync(file, 'utf8')
  const contentSignature = signContent(content)

  // beeline: same content signature → same exports
  const cached = prepareCache?.files[file]
  if (cached && cached.contentSignature === contentSignature) {
    newFileCache[file] = cached
    return cached.exports
  }

  // cache miss — do the work
  const exports = parseExportsRaw(file, content)
  newFileCache[file] = { contentSignature, exports }
  return exports
}

// -------------------------------------------------
// master keys: one file with all IoC keys
// -------------------------------------------------

type FolderSymbols = { folderRel: string; symbols: Map<string, string> }

const collectAllKeys = (domain: string, domainRoot: string): FolderSymbols[] => {
  const allDirs = [domainRoot, ...walkDirs(domainRoot)]
  const result: FolderSymbols[] = []

  for (const dir of allDirs) {
    const folderRel = relFrom(domainRoot, dir)
    const moduleKey = folderRel ? `${domain}/${folderRel}` : `${domain}`
    const bySymbol = new Map<string, string>()

    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name)
      if (!statSync(full).isFile()) continue
      if (!isSource(full)) continue
      if (isGenerated(full)) continue

      const exp = parseExports(full)
      const stem = name.replace(extname(name), '')
      const keyBase = `@${moduleKey}/${stem}`

      for (const sym of [...exp.value, ...exp.type]) bySymbol.set(sym, keyBase)
    }

    if (bySymbol.size) result.push({ folderRel, symbols: bySymbol })
  }

  return result
}

const buildMasterKeysContent = (allDomainKeys: Map<string, FolderSymbols[]>): string => {
  const lines: string[] = [
    '// auto-generated — single facade for all IoC keys',
    '// do not edit manually',
    '',
  ]

  // flat exports: every symbol as a named constant
  const allSymbols = new Map<string, string>()
  for (const [, folders] of allDomainKeys) {
    for (const folder of folders) {
      for (const [sym, key] of folder.symbols) allSymbols.set(sym, key)
    }
  }

  for (const sym of Array.from(allSymbols.keys()).sort()) {
    lines.push(`export const ${sym} = '${allSymbols.get(sym)}'`)
  }

  lines.push('')

  // hierarchical object: EssentialsKeys.domain.folder.Symbol
  lines.push('export const EssentialsKeys = {')
  for (const [domain, folders] of Array.from(allDomainKeys.entries()).sort(([a], [b]) => byCodeUnit(a, b))) {
    const domainProp = toCamel(domain.replace(/\.com$|\.ca$|\.io$/i, ''))
    lines.push(`  ${domainProp}: {`)

    // A folder is named by its last segment, unless two folders of the domain
    // share it (revolucionstyle.com/cigar and decor/artifacts/cigar): then a
    // nested one is named by its whole path, and a top-level one keeps its name.
    const leaf = (rel: string): string => toCamel(rel.split('/').pop()!)
    const leafCount = new Map<string, number>()
    for (const folder of folders) if (folder.folderRel) leafCount.set(leaf(folder.folderRel), (leafCount.get(leaf(folder.folderRel)) ?? 0) + 1)

    for (const folder of folders) {
      const rel = folder.folderRel
      const folderProp = !rel
        ? '_root'
        : (leafCount.get(leaf(rel))! > 1 && rel.includes('/'))
          ? toCamel(rel.split('/').join('-'))
          : leaf(rel)

      const symbols = Array.from(folder.symbols.keys()).sort()
      lines.push(`    ${folderProp}: { ${symbols.join(', ')} },`)
    }

    lines.push('  },')
  }
  lines.push('} as const')
  lines.push('')

  return lines.join('\n')
}

// -------------------------------------------------
// index planning (so folder exports don't stop after the first)
// -------------------------------------------------

type DirMeta = { children: string[]; exportFiles: string[] }

const buildDirMeta = (root: string): Map<string, DirMeta> => {
  const dirs = [root, ...walkDirs(root)]
  const map = new Map<string, DirMeta>()

  for (const dir of dirs) {
    const children: string[] = []
    const exportFiles: string[] = []

    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name)
      const st = statSync(full)

      if (st.isDirectory()) {
        children.push(full)
        continue
      }

      if (!st.isFile()) continue
      if (!isSource(full)) continue
      if (isGenerated(full)) continue

      const base = name.replace(extname(name), '')
      if (base === 'index') continue

      exportFiles.push(full)
    }

    map.set(dir, { children, exportFiles })
  }

  return map
}

const computeHasDeepSources = (meta: Map<string, DirMeta>) => {
  const cache = new Map<string, boolean>()

  const hasDeep = (dir: string): boolean => {
    const hit = cache.get(dir)
    if (hit !== undefined) return hit

    const m = meta.get(dir)
    if (!m) {
      cache.set(dir, false)
      return false
    }

    if (m.exportFiles.length) {
      cache.set(dir, true)
      return true
    }

    for (const child of m.children) {
      if (hasDeep(child)) {
        cache.set(dir, true)
        return true
      }
    }

    cache.set(dir, false)
    return false
  }

  return hasDeep
}

// -------------------------------------------------
// folder index (exports subfolders + files)
// -------------------------------------------------

type BarrelResult = { lines: string[]; names: Set<string> }

/** Compute a folder's barrel: the `export …` lines AND the set of names it
 *  re-exports FLATLY (namespace-aware, recursing into sub-folders, memoised).
 *
 *  `export *` from two siblings that export the same name is an ambiguous
 *  re-export (TS2308 — e.g. three sibling games each exporting Engine/Renderer).
 *  We detect that per folder and namespace ONLY the colliding children
 *  (`export * as <ns>`); everything else stays a flat `export *`. The flat-name
 *  set a folder contributes upward reflects that namespacing (a namespaced child
 *  contributes just its `<ns>` name, not its inner names), so the collision
 *  check stays correct at every level — no special-casing of any folder. */
const computeBarrel = (
  dir: string,
  meta: Map<string, DirMeta>,
  hasDeep: (dir: string) => boolean,
  cache: Map<string, BarrelResult>,
): BarrelResult => {
  const hit = cache.get(dir)
  if (hit) return hit

  const names = new Set<string>()
  const m = meta.get(dir)
  if (!m) { const r: BarrelResult = { lines: [], names }; cache.set(dir, r); return r }

  // Loose files — always flat re-exports. (`export type *` for bees.)
  const fileLines: string[] = []
  const fileNames = new Set<string>()
  for (const full of m.exportFiles.sort()) {
    const base = basename(full).replace(extname(basename(full)), '')
    const rel = `./${base}`
    const exp = parseExports(full)
    if (isBee(full)) { fileLines.push(`export type * from '${rel}'`); exp.type.forEach(n => fileNames.add(n)) }
    else { fileLines.push(`export * from '${rel}'`); exp.value.forEach(n => fileNames.add(n)); exp.type.forEach(n => fileNames.add(n)) }
  }

  // Child sub-folders + the flat names each contributes (recursive).
  const childInfos = m.children.sort()
    .filter(child => hasDeep(child))
    .map(child => ({ base: basename(child), names: computeBarrel(child, meta, hasDeep, cache).names }))

  // How many barrels export each name (loose files as one group + each child).
  const counts = new Map<string, number>()
  fileNames.forEach(n => counts.set(n, (counts.get(n) ?? 0) + 1))
  for (const ci of childInfos) ci.names.forEach(n => counts.set(n, (counts.get(n) ?? 0) + 1))

  // Namespace a child only when one of its names is exported elsewhere too.
  const childLines: string[] = []
  for (const ci of childInfos) {
    const collides = [...ci.names].some(n => (counts.get(n) ?? 0) > 1)
    if (collides) { const ns = toNamespace(ci.base); childLines.push(`export * as ${ns} from './${ci.base}'`); names.add(ns) }
    else { childLines.push(`export * from './${ci.base}'`); ci.names.forEach(n => names.add(n)) }
  }
  fileNames.forEach(n => names.add(n))

  const result: BarrelResult = { lines: [...childLines, ...fileLines], names }
  cache.set(dir, result)
  return result
}

const writeFolderIndex = (
  dir: string,
  meta: Map<string, DirMeta>,
  hasDeep: (dir: string) => boolean,
  cache: Map<string, BarrelResult>,
) => {
  if (!hasDeep(dir)) return

  const { lines } = computeBarrel(dir, meta, hasDeep, cache)
  if (!lines.length) return

  const content = `// auto-generated
// do not edit manually

${lines.join('\n')}
`

  writeFileSync(join(dir, 'index.ts'), content, 'utf8')
}

// -------------------------------------------------
// main
// -------------------------------------------------

// compute source tree signature: sorted list of all non-generated source files + their mtimes
// this is the top-level beeline — if tree structure hasn't changed, skip everything
const computeTreeSignature = (): string => {
  const sourceFiles = walkFiles(SRC_ROOT)
    .filter(f => isSource(f) && !isGenerated(f))
    .sort()
  const parts = sourceFiles.map(f => {
    const st = safeStat(f)
    return `${relFrom(SRC_ROOT, f)}:${st?.mtimeMs ?? 0}`
  })
  // The generator's own shape rides in the signature: a change to WHAT is
  // generated must regenerate even when no source file moved.
  return signContent([GENERATOR_SHAPE, ...parts].join('\n'))
}

/** Bump with any change to what prepare generates. sleepers:1 = the
 *  sleeping-effects lane (queens, views, effect sleepers load on demand).
 *  sleepers:2 = a queen registering a service by a named key stays awake.
 *  sleepers:3 = a queen that declares a machine block stays awake.
 *  keys:1 = folders of a domain sharing a last name are told apart. */
const GENERATOR_SHAPE = 'sleepers:3;keys:1'

const treeSignature = computeTreeSignature()

// beeline: if tree signature unchanged AND all generated files still exist, skip entirely
if (prepareCache?.treeSignature === treeSignature) {
  // verify generated output still exists (not wiped externally)
  const masterKeysFile = join(SRC_ROOT, 'essentials-keys.ts')
  const rootIndexFile = join(SRC_ROOT, 'index.ts')
  const sideEffectsFile = join(SRC_ROOT, 'side-effects.ts')
  const preloadEffectsFile = join(SRC_ROOT, 'preload-effects.ts')
  const sleepingEffectsFile = join(SRC_ROOT, 'sleeping-effects.ts')
  if (existsSync(masterKeysFile) && existsSync(rootIndexFile)
    && existsSync(sideEffectsFile) && existsSync(preloadEffectsFile) && existsSync(sleepingEffectsFile)) {
    console.log('[prepare] tree signature unchanged — skipping (beeline)')
    process.exit(0)
  }
  console.log('[prepare] tree signature unchanged but output missing — regenerating')
}

// step 0: pre-clean stale generated files
preClean()

rmSync(TYPES_ROOT, { recursive: true, force: true })
mkdirSync(TYPES_ROOT, { recursive: true })

const domains = readdirSync(SRC_ROOT)
  .filter(n => n !== 'types' && n !== 'essentials-keys.ts' && statSync(join(SRC_ROOT, n)).isDirectory())
  .sort()

const rootExports: string[] = []
const allDomainKeys = new Map<string, FolderSymbols[]>()
let filesWritten = 0
let filesSkipped = 0

for (const domain of domains) {
  const domainRoot = join(SRC_ROOT, domain)

  const meta = buildDirMeta(domainRoot)
  const hasDeep = computeHasDeepSources(meta)

  if (hasDeep(domainRoot)) {
    rootExports.push(domain.includes('.')
      ? `export * from './${domain}'`
      : `export * as ${toNamespace(domain)} from './${domain}'`)
  }

  // collect keys for master file
  allDomainKeys.set(domain, collectAllKeys(domain, domainRoot))

  // generate index files only (no per-folder keys)
  const allDirs = [domainRoot, ...walkDirs(domainRoot)]
  const barrelCache = new Map<string, BarrelResult>()
  for (const dir of allDirs) {
    writeFolderIndex(dir, meta, hasDeep, barrelCache)
  }
}

// write one master keys file (with beeline: skip if content unchanged)
{
  const masterKeysContent = buildMasterKeysContent(allDomainKeys)
  if (writeIfChanged(join(SRC_ROOT, 'essentials-keys.ts'), masterKeysContent)) filesWritten++
  else filesSkipped++
}

rootExports.push(`export { EssentialsKeys } from './essentials-keys'`)

const rootIndex = `// auto-generated
// package root entrypoint
// do not edit manually

${rootExports.sort().join('\n')}
`

if (writeIfChanged(join(SRC_ROOT, 'index.ts'), rootIndex)) filesWritten++
else filesSkipped++

// -------------------------------------------------
// side-effects barrel: bare-import every self-registering module so the
// dev shell can opt in to the whole module graph with one import.
// Drones, queens, workers, inputs, views, and atomizers all run
// window.ioc.register(...) at module load — the barrel makes that implicit.
// -------------------------------------------------
{
  const sideEffectFiles = walkFiles(SRC_ROOT)
    .filter(f => isSideEffectModule(f) && !isGenerated(f) && !isTestFile(f))
    .sort()

  // Games are useful but never render-critical. Keep their self-registering
  // modules out of the initial dev bundle and preload their generated chunk
  // after the first settled render. Classification is path-derived so adding
  // a new game requires no barrel or signature upkeep.
  //
  // EXCEPT the frame that makes a game a PLACE. `game-view.drone` and
  // `game.queen` are not a game — they are the view a tile can OPEN AS, and
  // the arrival arbitration that decides that runs PRE-PAINT. Left in the
  // lazy lane they deadlock: the post-render preload waits for
  // `render:cell-count`, an arrival face SKIPS the hexagon paint that emits
  // it, so the view would never register and a published game would open on
  // bare hexagons. The games themselves stay lazy — the frame pulls the
  // chunk in on demand when a tile actually names one.
  const RENDER_CRITICAL_GAME_MODULES = [
    'games/game-view.drone.ts',
    'games/game.queen.ts',
  ]
  const isPreload = (f: string): boolean => {
    const rel = relFrom(SRC_ROOT, f)
    if (RENDER_CRITICAL_GAME_MODULES.includes(rel)) return false
    return rel.startsWith('games/')
  }
  const preloadFiles = sideEffectFiles.filter(isPreload)

  // THE SLEEPING LANE (scripts/passive-queen.ts). What the packaged runtime
  // leaves asleep — queens until their word, views until entered, bees until
  // their effect — the dev shell leaves asleep too: out of the startup
  // barrel, into a table of loaders the preloader wakes by the same triggers.
  // The same rules over the same sources, so dev runs what ships.
  const generatedNames = new Set(['essentials-keys.ts', 'side-effects.ts', 'preload-effects.ts', 'sleeping-effects.ts', 'index.ts'])
  const packageSources = new Map<string, string>(
    walkFiles(SRC_ROOT)
      .filter(file => file.endsWith('.ts') && !file.endsWith('.d.ts') && !isTestFile(file) && !generatedNames.has(basename(file)))
      .map(file => [relFrom(SRC_ROOT, file), readFileSync(file, 'utf8')]),
  )
  const COMMAND_RE = /readonly\s+command\s*=\s*['"]([^'"]+)['"]/
  const sleeperEntries: string[] = []
  const sleeping = new Set<string>()
  for (const file of sideEffectFiles.filter(f => !isPreload(f))) {
    const rel = relFrom(SRC_ROOT, file)
    const source = packageSources.get(rel) ?? readFileSync(file, 'utf8')
    const load = `load: () => import('./${rel.replace(/\.ts$/, '')}')`
    if (passiveQueen(rel, source, packageSources).passive) {
      const command = COMMAND_RE.exec(source)?.[1]
      if (!command) continue
      const description = sourceDescription(source) ?? command
      sleeperEntries.push(`  { command: ${JSON.stringify(command)}, description: ${JSON.stringify(description)}, ${load} },`)
      sleeping.add(file)
      continue
    }
    const view = viewSleeper(rel, source, packageSources)
    if (view.sleeps) {
      sleeperEntries.push(`  { renders: ${JSON.stringify(view.renders)}, ${load} },`)
      sleeping.add(file)
      continue
    }
    const effect = effectSleeper(rel, source, packageSources)
    if (effect.sleeps) {
      sleeperEntries.push(`  { wakesOn: ${JSON.stringify(effect.wakesOn)}, ${load} },`)
      sleeping.add(file)
    }
  }
  const startupFiles = sideEffectFiles.filter(f => !isPreload(f) && !sleeping.has(f))

  const sleepingEffectsContent = `// auto-generated
// sleeping lane — self-registering modules that load on demand: a queen on
// her word, a view when entered, a bee on its effect (scripts/passive-queen.ts).
// The dev shell hands this table to the preloader (useSleepers).
// do not edit manually

export type Sleeper = {
  readonly load: () => Promise<unknown>
  readonly command?: string
  readonly description?: string
  readonly renders?: readonly string[]
  readonly wakesOn?: readonly string[]
}

export const sleepers: readonly Sleeper[] = [
${sleeperEntries.join('\n')}
]
`
  if (writeIfChanged(join(SRC_ROOT, 'sleeping-effects.ts'), sleepingEffectsContent)) filesWritten++
  else filesSkipped++

  const lines = startupFiles.map(f => {
    const rel = relFrom(SRC_ROOT, f).replace(/\.ts$/, '')
    return `import './${rel}'`
  })

  const sideEffectsContent = `// auto-generated
// side-effect barrel — imports every self-registering module
// (*.drone.ts, *.queen.ts, *.worker.ts, *.input.ts, *.view.ts, *.atomizer.ts, *.nurse.ts)
// so one \`import '@hypercomb/essentials/side-effects'\` boots the full graph.
// do not edit manually

${lines.join('\n')}
`

  if (writeIfChanged(join(SRC_ROOT, 'side-effects.ts'), sideEffectsContent)) filesWritten++
  else filesSkipped++

  const preloadImports = preloadFiles.map(f => {
    const rel = relFrom(SRC_ROOT, f).replace(/\.ts$/, '')
    return `  import('./${rel}')`
  })
  const preloadEffectsContent = `// auto-generated
// post-render preload lane — non-critical self-registering modules
// Classification is derived from source paths; do not edit manually.

let loading: Promise<void> | undefined

export function preloadEffects(): Promise<void> {
  return loading ??= Promise.all([
${preloadImports.join(',\n')}
  ]).then(() => undefined)
}
`
  if (writeIfChanged(join(SRC_ROOT, 'preload-effects.ts'), preloadEffectsContent)) filesWritten++
  else filesSkipped++
}

// persist cache for next run
savePrepareCache({ treeSignature, files: newFileCache })

console.log(`[prepare] complete (${filesWritten} written, ${filesSkipped} unchanged)`)
