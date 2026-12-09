// revolucionstyle.com/decor/artifacts/seal/seal.spec.ts
//
// THE SEALS, AS AN ARTIFACT DIRECTORY (plan 5.1). One maker (seal-decor.ts)
// and one data file per seal (seals/<word>.ts), so a seal is changed by
// editing its own file. Each seal states what the contract asks (a role, a
// schema, a still, fixtures) and conforms; reads exactly as it did before the
// carve; the bee offers the eight words as seals, in their order, and brings
// a seal's maker and data file only when the registry is asked to; the bee
// imports none of the seals' code; and nothing in the directory reaches into
// another artifact.
//
// Conformance here is what is STATED. Making, stepping and letting go of a
// seal needs a renderer (`conformDecor` with a lent context) and is not run
// in this spec.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorRole } from '../../kit/decor.js'
import { FLAVOR_CATEGORIES } from '../../../wheel/flavor-data.js'
import { sealDecor, type SealSpec } from './seal-decor.js'
import { sealFixtures } from './seal.fixtures.js'
import { burnSeal } from './seals/burn.js'
import { drawSeal } from './seals/draw.js'
import { flavourSeal } from './seals/flavour.js'
import { humidorSeal } from './seals/humidor.js'
import { pairingSeal } from './seals/pairing.js'
import { strengthSeal } from './seals/strength.js'
import { vitolaSeal } from './seals/vitola.js'
import { wrapperSeal } from './seals/wrapper.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/SealDecorDrone'

/** The seals in the order the shelf has always held them. */
const SEALS: readonly SealSpec[] = [humidorSeal, flavourSeal, strengthSeal, wrapperSeal, vitolaSeal, burnSeal, drawSeal, pairingSeal]
const WORDS = ['humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']

/** Every seal as it read before the carve (decor/aspect-decor.ts): its word,
 *  label, hint, wax, the tone its letter sinks to, the part its line opens
 *  with, whether it names the entry, and the decisions it offers with no
 *  cigar kept. */
const BEFORE = [
  ['humidor', 'Cigar', 'Which cigar this was, from the ones you have kept.', '#8f1d1d', '#4f0c0c', 'Cigar', true, []],
  ['flavour', 'Flavour', 'What it tasted of.', '#6b3a8f', '#3a1c52', 'Flavour', false,
    FLAVOR_CATEGORIES.flatMap(family => family.flavors.map(note => ({ label: note.label, group: family.label })))],
  ['strength', 'Strength', 'How strong it was.', '#a8580a', '#5f2f02', 'Strength', false,
    ['Mild', 'Mild to medium', 'Medium', 'Medium to full', 'Full'].map(label => ({ label }))],
  ['wrapper', 'Wrapper', 'The leaf it was wrapped in.', '#4d6418', '#28350a', 'Wrapper', false,
    ['Claro', 'Connecticut', 'Natural', 'Colorado', 'Colorado maduro', 'Habano', 'Sumatra', 'Maduro', 'Oscuro'].map(label => ({ label }))],
  ['vitola', 'Vitola', 'Its shape and size.', '#1f5673', '#0e2e40', 'Vitola', false,
    ['Petit corona', 'Corona', 'Robusto', 'Toro', 'Gordo', 'Churchill', 'Lonsdale', 'Lancero', 'Panatela', 'Belicoso', 'Torpedo', 'Perfecto'].map(label => ({ label }))],
  ['burn', 'Burn', 'How it burned.', '#b23a12', '#651a04', 'Burn', false,
    ['Razor even', 'Even', 'A little wavy', 'Canoed', 'Needed relighting'].map(label => ({ label }))],
  ['draw', 'Draw', 'How it drew.', '#0f6257', '#06362f', 'Draw', false,
    ['Tight', 'Firm', 'Just right', 'Easy', 'Loose'].map(label => ({ label }))],
  ['pairing', 'Pairing', 'What you had with it, in your own words.', '#34408f', '#1a2152', 'Pairing', false, []],
] as const

/** The hive's IoC as far as a bee asks of it: the first registration of a
 *  key wins, and `whenReady` waits for a key that is not there yet. */
function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    services,
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      const ready = waiting.get(key) ?? []
      waiting.delete(key)
      for (const then of ready) then(value)
    },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

/** The modules a source runs at load: every value `import`/`export … from`
 *  and every bare `import '…'`. Type-only imports are erased and left out. */
function loadedAtLoad(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const out: string[] = []
  for (const m of code.matchAll(/^\s*(import|export)\s+(type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    if (m[2]) continue
    const named = /^\{([^}]*)\}$/.exec(m[3]!.trim())
    const typesOnly = m[1] === 'import' && !!named
      && named[1]!.split(',').map(part => part.trim()).filter(Boolean).every(part => part.startsWith('type '))
    if (!typesOnly) out.push(m[4]!)
  }
  for (const m of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) out.push(m[1]!)
  return out
}

/** Every module a source names, at load or later. */
const named = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

describe('the seals', () => {
  it('each states its role, its schema and its still, and conforms with the fixtures', () => {
    for (const spec of SEALS) {
      const seal = sealDecor(spec)
      expect(seal.role, spec.name).toBe('seal')
      expect(decorRole(seal), spec.name).toBe('seal')
      expect(seal.schema, spec.name).toEqual({})
      expect(seal.still, spec.name).toEqual({ at: 0 })
      expect(conformDecor(seal, sealFixtures), spec.name).toEqual([])
    }
  })

  it('each reads exactly as it did before the carve, and offers the same decisions', async () => {
    const now = await Promise.all(SEALS.map(async spec => {
      const seal = sealDecor(spec)
      return [
        seal.name, seal.label, seal.hint, spec.wax, spec.deep,
        seal.aspect?.part, !!seal.aspect?.names, await seal.aspect?.choices(),
      ]
    }))
    expect(now).toEqual(BEFORE.map(row => [...row]))
  })

  it('makes each seal from its own data file, named for its word', () => {
    expect(SEALS.map(spec => spec.name)).toEqual(WORDS)
    // The generator writes an index.ts beside them (scripts/prepare.ts); it
    // is not a seal.
    const files = readdirSync(join(here, 'seals')).filter(name => name.endsWith('.ts') && name !== 'index.ts').sort()
    expect(files).toEqual(WORDS.map(word => `${word}.ts`).sort())
  })
})

describe('the seals\' bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the eight words as seals, in their order, and brings each only when the registry is asked to', async () => {
    await import('./seal.drone.js')
    // The registry's own bee may load after this one.
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(WORDS)
    for (const word of WORDS) {
      expect(registry.roleOf(word), word).toBe('seal')
      expect(registry.named(word), word).toBeUndefined()
    }

    const brought = await registry.load(WORDS)
    expect(brought.map(seal => seal.name)).toEqual(WORDS)
    expect(brought.map(seal => [seal.label, seal.hint, seal.aspect?.part])).toEqual(SEALS.map(spec => [spec.label, spec.hint, spec.aspect.part]))
    for (const seal of brought) expect(registry.named(seal.name)).toBe(seal)
  })

  it('stands aside for a dedicated artifact of the same word, as a seal does', async () => {
    await import('./seal.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    const wheel = { name: 'flavour', label: 'a flavour wheel', role: 'tool' as const, make: () => { throw new Error('not made here') } }
    registry.add(wheel)
    await registry.load(['flavour'])
    expect(registry.named('flavour')).toBe(wheel)
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./seal.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.SealDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the seals\' directory', () => {
  it('has the parts every artifact has', () => {
    const names = readdirSync(here)
    for (const part of ['seal.drone.ts', 'seal-decor.ts', 'seal.fixtures.ts', 'seal.spec.ts', 'seals']) expect(names).toContain(part)
  })

  // The fifth part, words/words.json in the format of journal/words (CT8),
  // is not here yet: the carve kept every seal's English as it found it. The
  // seals' own package writes the fragment, states labelKey, hintKey and
  // aspect.partKey, and opens the choices through the choices seam.
  it.todo('has its words/ fragment, with labelKey, hintKey and aspect.partKey stated (owed by W1-23)')

  it('registers from its bee only, and the bee brings a seal\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'seal.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./seal-decor.js\')')
    for (const word of WORDS) expect(bee).toContain(`import('./seals/${word}.js')`)

    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
  })
})
