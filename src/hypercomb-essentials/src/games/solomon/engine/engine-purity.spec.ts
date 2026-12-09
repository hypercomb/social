// games/solomon/engine/engine-purity.spec.ts
//
// THE SAME INPUTS PLAY THE SAME GAME. The engine, the rooms and the parts are
// pure: no chance from Math.random, no clock, no page or browser global, and
// no import from outside the game. Time comes from the fixed steps the shell
// counts out. The check reads each file's syntax tree, so a comment or a
// string that names one of them is fine.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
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
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return true
  if (ts.isQualifiedName(parent) && parent.right === node) return true
  if ((ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent) || ts.isPropertySignature(parent)
    || ts.isMethodDeclaration(parent) || ts.isMethodSignature(parent) || ts.isGetAccessorDeclaration(parent)
    || ts.isSetAccessorDeclaration(parent) || ts.isEnumMember(parent)) && parent.name === node) return true
  for (let up: ts.Node | undefined = parent; up; up = up.parent) if (ts.isTypeNode(up)) return true
  return false
}

/** Everything in a file that reaches outside the pure game. */
function impurities(fileName: string, text: string): string[] {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS)
  const found: string[] = []
  const at = (node: ts.Node): number => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
  const specifier = (node: ts.Node): string | undefined => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) return node.moduleSpecifier.text
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) return node.arguments[0].text
    return undefined
  }
  const visit = (node: ts.Node): void => {
    const imported = specifier(node)
    if (imported !== undefined && !imported.startsWith('.')) found.push(`${fileName}:${at(node)} imports ${imported}`)
    if (ts.isIdentifier(node) && BANNED.has(node.text) && !isNameNotUse(node)) found.push(`${fileName}:${at(node)} uses ${node.text}`)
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
    ].join('\n')
    expect(impurities('sample.ts', clean)).toEqual([])
    const dirty = [
      'const at = Date.now()',
      'const roll = Math.random()',
      "const again = Math['random']()",
      'const width = window.innerWidth',
      'const { now } = performance',
      'setTimeout(() => 0, 1)',
      "import { Container } from 'pixi.js'",
      "const later = import('@hypercomb/core')",
    ].join('\n')
    expect(impurities('sample.ts', dirty)).toEqual([
      'sample.ts:1 uses Date',
      'sample.ts:2 uses Math.random',
      'sample.ts:3 uses Math.random',
      'sample.ts:4 uses window',
      'sample.ts:5 uses performance',
      'sample.ts:6 uses setTimeout',
      'sample.ts:7 imports pixi.js',
      'sample.ts:8 imports @hypercomb/core',
    ])
  })
})
