// games/solomon/engine/constants.spec.ts
//
// EVERY TUNING NUMBER IS IN A CONSTANTS FILE. Inside its code, any other
// engine file writes only the plain numbers of geometry and counting: 0, a
// half (a cell's centre), 1 and 2, and -1 as a sentinel. A module constant may
// hold a number other than 0 only when it is numerical care named below: the
// room fingerprint's hash numbers and the smoothstep curve's cubic. A speed,
// time, distance, chance, count, size or offset a designer would tune belongs
// in constants.ts (or the constants file of the lane that owns it).
//
// The numerical-care list is closed: its length is pinned, and an entry may
// only ever be removed.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { CANDLE_LOW, CAST_FLASH_T, DROP_KILL, LIFE_FULL, MIRROR_FIRST_CD, MOVE_SPEED, PLAYER_W, TILE } from './constants.js'

const ENGINE = dirname(fileURLToPath(import.meta.url))

/** Numbers of geometry and counting: none, a half, one, a pair. */
const PLAIN = new Set([0, 0.5, 1, 2])

/** Module constants that are numerical care, not tuning, by file. */
const NUMERICAL_CARE: Readonly<Record<string, readonly string[]>> = {
  'hush.ts': ['SMOOTHSTEP_CUBIC'],
  'world.ts': ['FNV_OFFSET', 'FNV_PRIME'],
}

/** How many numerical-care names there are. It may only go down. */
const NUMERICAL_CARE_COUNT = 3

/** The constants files hold the numbers; random.ts's are its generator's own. */
const EXEMPT = new Set(['constants.ts', 'random.ts', 'rules-constants.ts', 'danger-constants.ts', 'boss-constants.ts'])

const sourceFiles = (): string[] =>
  readdirSync(ENGINE)
    .filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.test.ts') && file !== 'index.ts')
    .sort()

const readEngine = (file: string): string => readFileSync(join(ENGINE, file), 'utf8')

/** The module constant (a top-level const that is not a function) a node sits in, if any. */
function moduleConstantOf(node: ts.Node): ts.VariableDeclaration | null {
  for (let at: ts.Node = node; at.parent; at = at.parent) {
    if (!ts.isVariableDeclaration(at)) continue
    const statement = at.parent.parent
    if (!statement || !ts.isVariableStatement(statement) || !ts.isSourceFile(statement.parent)) return null
    const value = at.initializer
    if (value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))) return null
    return at
  }
  return null
}

function inType(node: ts.Node): boolean {
  for (let at = node.parent; at; at = at.parent) if (ts.isTypeNode(at)) return true
  return false
}

/** Every number in a file's text that breaks the rule, as `file:line: what`. */
function strayNumbers(file: string, text: string, care: readonly string[]): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isNumericLiteral(node) && !inType(node)) {
      const value = Number(node.text)
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
      const constant = moduleConstantOf(node)
      if (constant) {
        const name = constant.name.getText(source)
        if (value !== 0 && !care.includes(name)) found.push(`${file}:${line}: ${name} holds ${node.text}`)
      } else if (!PLAIN.has(value)) {
        found.push(`${file}:${line}: ${node.text}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

const strayInEngine = (file: string): string[] => strayNumbers(file, readEngine(file), NUMERICAL_CARE[file] ?? [])

describe('the engine keeps its tuning in constants.ts', () => {
  it('no other engine file writes a tuning number', () => {
    const checked = sourceFiles().filter(file => !EXEMPT.has(file))
    expect(checked).toEqual(expect.arrayContaining(['engine.ts', 'foes.ts', 'hush.ts', 'player.ts', 'snapshot.ts', 'step.ts', 'world.ts']))
    expect(checked.flatMap(strayInEngine)).toEqual([])
  })

  it('the numerical-care list stays as small as it was seeded', () => {
    expect(Object.values(NUMERICAL_CARE).flat().length).toBe(NUMERICAL_CARE_COUNT)
  })

  it('every numerical-care name is still a module constant of its file', () => {
    for (const [file, names] of Object.entries(NUMERICAL_CARE)) {
      for (const name of names) expect(readEngine(file), `${file} ${name}`).toMatch(new RegExp(`^const ${name} = `, 'm'))
    }
  })

  it('moved the numbers without changing them, keeping each derived one in its expression form', () => {
    expect([TILE, MOVE_SPEED, CAST_FLASH_T, LIFE_FULL, CANDLE_LOW]).toEqual([32, 105, 0.18, 10000, 2000])
    expect(PLAYER_W).toBe(TILE * 0.7)
    expect(DROP_KILL).toBe(TILE * 1.6)
    expect(MIRROR_FIRST_CD).toBe(2.4 * 0.6)
  })

  it('finds a number in code and in a module constant, and passes plain numbers, types and numerical care', () => {
    const sample = [
      'const EPSILON = 0.001',
      'const STILL = { vx: 0, vy: 0 }',
      'const REACH = 24',
      'const HALF = 0.5',
      'const ease = (t: number): number => 1 - t * 0.5',
      'type Slot = 0 | 1 | 7',
      'export function f(t: number): number { return t * 2 + 0.12 }',
    ].join('\n')
    expect(strayNumbers('sample.ts', sample, ['EPSILON'])).toEqual([
      'sample.ts:3: REACH holds 24',
      'sample.ts:4: HALF holds 0.5',
      'sample.ts:7: 0.12',
    ])
  })
})
