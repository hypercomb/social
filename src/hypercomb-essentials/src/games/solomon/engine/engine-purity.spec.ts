// games/solomon/engine/engine-purity.spec.ts
//
// THE SAME INPUTS PLAY THE SAME GAME. The engine, the rooms and the parts are
// pure: no chance from Math.random, no clock, no page or browser global, and
// no import from outside the game. Time comes from the fixed steps the shell
// counts out. The check reads each file's syntax tree, so a comment or a
// string that names one of them is fine, and so is a local of the same name.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, posix, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as ts from 'typescript'
import { describe, expect, it } from 'vitest'

const HERE = dirname(fileURLToPath(import.meta.url))
const GAME = join(HERE, '..')
const PURE_FOLDERS = ['engine', 'rooms', 'parts']

const BANNED = new Set([
  'Date', 'performance', 'document', 'window', 'globalThis', 'self', 'HTMLElement', 'HTMLCanvasElement',
  'requestAnimationFrame', 'cancelAnimationFrame', 'localStorage', 'sessionStorage', 'crypto', 'setTimeout',
  'setInterval', 'navigator', 'fetch',
])

/** True when the identifier is a name being declared or a member name, not a use of a global. */
function isNameNotUse(node: ts.Identifier): boolean {
  const parent = node.parent
  // `const { self } = thing` declares self; `const { self: own } = thing` reads the property self.
  if ((ts.isVariableDeclaration(parent) || ts.isParameter(parent) || ts.isBindingElement(parent)
    || ts.isFunctionDeclaration(parent) || ts.isClassDeclaration(parent)) && parent.name === node) return true
  if (ts.isBindingElement(parent) && parent.propertyName === node) return true
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return true
  if (ts.isQualifiedName(parent) && parent.right === node) return true
  if ((ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent) || ts.isPropertySignature(parent)
    || ts.isMethodDeclaration(parent) || ts.isMethodSignature(parent) || ts.isGetAccessorDeclaration(parent)
    || ts.isSetAccessorDeclaration(parent) || ts.isEnumMember(parent)) && parent.name === node) return true
  for (let up: ts.Node | undefined = parent; up; up = up.parent) if (ts.isTypeNode(up)) return true
  return false
}

/** True when an import leaves the game: a package name, or a relative path that climbs above the game folder. */
function leavesTheGame(fileName: string, imported: string): boolean {
  if (!imported.startsWith('.')) return true
  const target = posix.normalize(posix.join(posix.dirname(fileName), imported))
  return target === '..' || target.startsWith('../')
}

/**
 * Asks, for a name in the file, whether it is bound inside the file (a local
 * variable, parameter, function or class of that name), so `self` the
 * parameter is not taken for `self` the global. The file is checked alone,
 * with no library and no imports followed, so a real global has no binding.
 */
function boundInFile(source: ts.SourceFile): (node: ts.Identifier) => boolean {
  const options: ts.CompilerOptions = { noLib: true, noResolve: true, types: [], target: ts.ScriptTarget.ES2022 }
  const host = ts.createCompilerHost(options)
  host.getSourceFile = name => (name === source.fileName ? source : undefined)
  host.fileExists = name => name === source.fileName
  host.readFile = name => (name === source.fileName ? source.text : undefined)
  const checker = ts.createProgram({ rootNames: [source.fileName], options, host }).getTypeChecker()
  return node => {
    const parent = node.parent
    const symbol = ts.isShorthandPropertyAssignment(parent) && parent.name === node
      ? checker.getShorthandAssignmentValueSymbol(parent)
      : checker.getSymbolAtLocation(node)
    return symbol?.declarations?.some(declaration => declaration.getSourceFile() === source) ?? false
  }
}

/** Everything in a file that reaches outside the pure game. fileName is the file's path from the game folder. */
function impurities(fileName: string, text: string): string[] {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS)
  const isBound = boundInFile(source)
  const found: string[] = []
  const at = (node: ts.Node): number => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
  const specifier = (node: ts.Node): string | undefined => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) return node.moduleSpecifier.text
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) return node.arguments[0].text
    return undefined
  }
  const visit = (node: ts.Node): void => {
    const imported = specifier(node)
    if (imported !== undefined && leavesTheGame(fileName, imported)) found.push(`${fileName}:${at(node)} imports ${imported}`)
    if (ts.isIdentifier(node) && BANNED.has(node.text) && !isNameNotUse(node) && !isBound(node)) found.push(`${fileName}:${at(node)} uses ${node.text}`)
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Math' && node.name.text === 'random') {
      found.push(`${fileName}:${at(node)} uses Math.random`)
    }
    if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Math'
      && ts.isStringLiteralLike(node.argumentExpression) && node.argumentExpression.text === 'random') {
      found.push(`${fileName}:${at(node)} uses Math.random`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

/** Every file the pure folders run (no specs, test helpers or generated barrels), by its path from the game folder. */
function pureFiles(): string[] {
  const out: string[] = []
  const walk = (folder: string): void => {
    for (const name of readdirSync(folder)) {
      const full = join(folder, name)
      if (statSync(full).isDirectory()) walk(full)
      else if (name.endsWith('.ts') && name !== 'index.ts' && !/\.(spec|test)\.ts$/.test(name)) {
        out.push(relative(GAME, full).replace(/\\/g, '/'))
      }
    }
  }
  for (const folder of PURE_FOLDERS) if (existsSync(join(GAME, folder))) walk(join(GAME, folder))
  return out.sort()
}

describe('the engine, the rooms and the parts are pure', () => {
  it('use no chance, clock or browser global, and import nothing from outside the game', () => {
    const files = pureFiles()
    expect(files).toContain('engine/engine.ts')
    expect(files).toContain('rooms/room-format.ts')
    expect(files.flatMap(file => impurities(file, readFileSync(join(GAME, file), 'utf8')))).toEqual([])
  })

  it('the check finds each kind in code and passes over comments, strings and member names', () => {
    const clean = [
      '// window, Date and Math.random are only named here',
      "const label = 'Date' + \"performance\" + `window`",
      'const wand = { window: 0.3, self: 1 }',
      'wand.window = wand.self',
      "import { WALL } from '../rooms/room-format.js'",
      'type Ticks = typeof globalThis',
      'function f(self: number) { return self }',
      'const crypto = 1; let window = 2',
      'class Date {}',
      'const { self: own } = { self: 2 }',
    ].join('\n')
    expect(impurities('engine/sample.ts', clean)).toEqual([])
    const dirty = [
      'const at = Date.now()',
      'const roll = Math.random()',
      "const again = Math['random']()",
      'const width = window.innerWidth',
      'const { now } = performance',
      'setTimeout(() => 0, 1)',
      "import { Container } from 'pixi.js'",
      "const later = import('@hypercomb/core')",
      "import { GameAudio } from '../../audio.js'",
      "export * from '../../../index.js'",
      'const packed = { self }',
      'function g(own: number) { return crypto }',
    ].join('\n')
    expect(impurities('engine/sample.ts', dirty)).toEqual([
      'engine/sample.ts:1 uses Date',
      'engine/sample.ts:2 uses Math.random',
      'engine/sample.ts:3 uses Math.random',
      'engine/sample.ts:4 uses window',
      'engine/sample.ts:5 uses performance',
      'engine/sample.ts:6 uses setTimeout',
      'engine/sample.ts:7 imports pixi.js',
      'engine/sample.ts:8 imports @hypercomb/core',
      'engine/sample.ts:9 imports ../../audio.js',
      'engine/sample.ts:10 imports ../../../index.js',
      'engine/sample.ts:11 uses self',
      'engine/sample.ts:12 uses crypto',
    ])
  })
})
