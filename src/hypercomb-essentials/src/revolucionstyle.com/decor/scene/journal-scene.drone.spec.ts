// revolucionstyle.com/decor/scene/journal-scene.drone.spec.ts
//
// THE THIN SCENE (carve step 3, W0-10c). Held here:
//
//   - the scene's bee imports the seam files and nothing else of the hive's
//     code (CT11): a later package changes a part of the scene by rewriting
//     its seam, never the bee;
//   - each seam exports one small, typed surface;
//   - the bee SLEEPS until the view is entered, by the build's own judge
//     (scripts/passive-queen.ts, over the same sources scripts/prepare.ts
//     reads), and nothing else in the package names its key or imports it;
//   - the generated startup barrel (side-effects.ts) lists the registry's
//     bee, each artifact's small bee, the journal's word and the bee that
//     wires it, and none of the scene's or the artifacts' code; the sleeping
//     table lists the scene, woken by the journal view;
//   - the word's bee brings nothing of the scene, the stage or an artifact;
//   - each directory of the scene has at most one file that registers, and
//     it is that directory's drone (plan 5.2): the scene's bee in scene/,
//     the word's bee in scene/word/.
//
// What the scene does is held by the characterisation specs (../characterisation).

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const DECOR = join(here, '..')
const ESSENTIALS_SRC = join(here, '..', '..', '..')
const rel = (path: string): string => relative(ESSENTIALS_SRC, path).replace(/\\/g, '/')

/** The seam files CT11 names, in its table's order. */
const SEAMS = [
  'draft', 'resolve', 'lifecycle', 'chrome', 'layout', 'choices', 'entry',
  'writing', 'reach', 'setting', 'traits', 'narrow', 'post-press',
]

const parsed = (path: string): ts.SourceFile =>
  ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2022, true)

/** Every module a file imports: static imports, re-exports and `import()`. */
function importsOf(path: string): string[] {
  const out: string[] = []
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      out.push(node.moduleSpecifier.text)
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [first] = node.arguments
      out.push(first && ts.isStringLiteral(first) ? first.text : '<computed>')
    }
    ts.forEachChild(node, visit)
  }
  visit(parsed(path))
  return out
}

/** The source files of the package as scripts/prepare.ts reads them for its
 *  sleeping lane: no spec, no test, no generated barrel. */
function packageSources(): Map<string, string> {
  const generated = new Set(['essentials-keys.ts', 'side-effects.ts', 'preload-effects.ts', 'sleeping-effects.ts', 'index.ts'])
  const out = new Map<string, string>()
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) { if (entry.name !== 'node_modules' && entry.name !== 'dist') walk(path); continue }
      const name = entry.name
      if (!name.endsWith('.ts') || name.endsWith('.d.ts') || generated.has(name)) continue
      if (/\.(spec|test)\.ts$/.test(name) || name.endsWith('selftest.ts')) continue
      out.set(rel(path), readFileSync(path, 'utf8'))
    }
  }
  walk(ESSENTIALS_SRC)
  return out
}

describe('the scene\'s bee', () => {
  const drone = join(here, 'journal-scene.drone.ts')

  it('imports the seam files and nothing else of the hive\'s code', () => {
    const imported = importsOf(drone)
    expect(imported.filter(path => path !== '@hypercomb/core').sort())
      .toEqual(SEAMS.map(seam => `./seams/${seam}.js`).sort())
    // The platform's base class, and nothing brought later by `import()`.
    expect(imported.filter(path => path === '@hypercomb/core')).toHaveLength(1)
  })

  it('declares the journal as the view it renders', () => {
    const source = readFileSync(drone, 'utf8')
    expect(/readonly\s+renders\s*(?::[^=]+)?=\s*\[\s*'journal'\s*\]/.test(source)).toBe(true)
  })

  it('sleeps until the view is entered, by the build\'s own judge', async () => {
    const classifier = pathToFileURL(join(ESSENTIALS_SRC, '..', 'scripts', 'passive-queen.ts')).href
    type Verdict = { sleeps?: boolean; passive?: boolean; renders?: string[]; why?: string }
    type Judge = (file: string, source: string, others: ReadonlyMap<string, string>) => Verdict
    // Loaded at run time: the build's own classifier lives outside this package's rootDir.
    const { passiveQueen, viewSleeper } =
      await import(/* @vite-ignore */ classifier) as { passiveQueen: Judge; viewSleeper: Judge }
    const others = packageSources()
    const file = rel(drone)
    const source = others.get(file)
    expect(source, 'the package sources were read without the scene').toBeDefined()
    expect(passiveQueen(file, source!, others)).toMatchObject({ passive: false })
    expect(viewSleeper(file, source!, others)).toEqual({ sleeps: true, renders: ['journal'] })
  }, 60_000)   // the classifier is loaded inside the test, slow on a busy machine
})

describe('the seams', () => {
  for (const seam of SEAMS) {
    it(`${seam}.ts exports one typed surface`, () => {
      const source = parsed(join(here, 'seams', `${seam}.ts`))
      const values: string[] = []
      for (const statement of source.statements) {
        const exported = ts.canHaveModifiers(statement)
          && ts.getModifiers(statement)?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)
        if (!exported) continue
        if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) values.push(statement.name?.text ?? '<anonymous>')
        if (ts.isVariableStatement(statement)) {
          for (const declaration of statement.declarationList.declarations) {
            // Typed by an interface the seam states, so a rewrite keeps the surface.
            expect(declaration.type, `${seam}: ${declaration.name.getText()} has no stated type`).toBeDefined()
            values.push(declaration.name.getText())
          }
        }
      }
      const surface = `scene${seam.split('-').map(part => part[0]!.toUpperCase() + part.slice(1)).join('')}`
      expect(values).toEqual([surface])
    })
  }
})

describe('the barrels the generator writes', () => {
  const startup = readFileSync(join(ESSENTIALS_SRC, 'side-effects.ts'), 'utf8')
  const sleeping = readFileSync(join(ESSENTIALS_SRC, 'sleeping-effects.ts'), 'utf8')
  const decor = (path: string): string => `./revolucionstyle.com/decor/${path}`

  it('start the registry\'s bee, each artifact\'s small bee and the journal\'s word, and nothing else of the journal\'s decor', () => {
    const named = [...startup.matchAll(/^import '(\.\/revolucionstyle\.com\/decor\/[^']+)'/gm)].map(match => match[1])
    // Every artifact directory, read from the tree: a new one is started by
    // its own bee once the generator lists it, with no list here to edit.
    const artifacts = readdirSync(join(DECOR, 'artifacts'), { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => `artifacts/${entry.name}/${entry.name}.drone`)
    // The reading saw the artifacts the carve made.
    expect(artifacts).toEqual(expect.arrayContaining(['cigar', 'scroll', 'seal'].map(word => `artifacts/${word}/${word}.drone`)))
    expect(named.sort()).toEqual([
      ...artifacts,
      'kit/registry.drone',
      // The word, and the bee that wires it and the view the hive lists.
      'scene/word/journal-word.drone',
      'scene/journal.queen',
    ].map(decor).sort())
    // Never the scene, an artifact's code, a seam, the stage or a setting.
    expect(startup).not.toMatch(/decor\/scene\/journal-scene\.drone/)
    expect(startup).not.toMatch(/decor\/(?:scene\/(?:seams|writing)|stage|settings)\//)
    expect(startup).not.toMatch(/-decor'|\/seals\//)
  })

  it('wake the scene when the journal view is entered', () => {
    expect(sleeping).toContain(`{ renders: ["journal"], load: () => import('${decor('scene/journal-scene.drone')}') },`)
    expect(sleeping.match(/revolucionstyle\.com\/decor\//g)).toHaveLength(1)
  })
})

describe('the word\'s bee', () => {
  /** Every file of the package a file reaches by its imports, itself included. */
  function reached(from: string): string[] {
    const seen = new Set<string>()
    const visit = (path: string): void => {
      if (seen.has(path)) return
      seen.add(path)
      for (const specifier of importsOf(path)) {
        if (!specifier.startsWith('.')) continue
        const next = join(dirname(path), specifier.replace(/\.js$/, '.ts'))
        if (existsSync(next)) visit(next)
      }
    }
    visit(from)
    return [...seen].map(path => relative(DECOR, path).replace(/\\/g, '/'))
  }

  it('brings the queen and nothing of the scene, the stage or any artifact', () => {
    const files = reached(join(here, 'word', 'journal-word.drone.ts'))
    expect(files).toContain('scene/journal.queen.ts')
    expect(files).toContain('scene/seams/traits.ts')
    const inside = files.filter(path => !path.startsWith('..'))
    expect(inside.filter(path => /^(?:stage|artifacts|settings|scene\/writing)\//.test(path))).toEqual([])
    expect(inside.filter(path => path.startsWith('scene/seams/') && path !== 'scene/seams/traits.ts')).toEqual([])
    expect(inside).not.toContain('scene/journal-scene.drone.ts')
  })
})

describe('one bee registers in each directory of the scene', () => {
  /** A registration at module scope: `ioc.register(`, or a `whenReady` that
   *  registers or adds once its registry is there. Comments are not code. */
  const registers = (path: string): boolean => {
    const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
    return /\bioc\s*\??\.\s*register\s*(?:<[^>]*>)?\s*\(|\bwhenReady\s*(?:<[^>]*>)?\s*\([\s\S]{0,400}?\.(?:register|add)\s*\(/.test(code)
  }

  /** Each directory of the scene, with the source files in it that register. */
  function registering(): Map<string, string[]> {
    const out = new Map<string, string[]>()
    const walk = (dir: string): void => {
      const found: string[] = []
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) { walk(path); continue }
        if (!entry.name.endsWith('.ts') || /\.(spec|test|d)\.ts$/.test(entry.name) || entry.name === 'index.ts') continue
        if (registers(path)) found.push(entry.name)
      }
      out.set(relative(DECOR, dir).replace(/\\/g, '/'), found)
    }
    walk(here)
    return out
  }

  it('is the scene\'s bee in scene/ and the word\'s bee in scene/word/, and no other file registers', () => {
    const found = registering()
    // The reading saw the directories it judges.
    expect([...found.keys()]).toEqual(expect.arrayContaining(['scene', 'scene/seams', 'scene/word', 'scene/writing']))
    expect(Object.fromEntries([...found].filter(([, files]) => files.length))).toEqual({
      'scene': ['journal-scene.drone.ts'],
      'scene/word': ['journal-word.drone.ts'],
    })
  })
})
