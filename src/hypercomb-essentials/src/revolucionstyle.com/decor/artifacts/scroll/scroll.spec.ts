// revolucionstyle.com/decor/artifacts/scroll/scroll.spec.ts
//
// THE SCROLL, AS AN ARTIFACT DIRECTORY (plan 5.1). It states what the
// contract asks (a role, a schema, a still, fixtures) and conforms; its bee
// offers the word with that role and brings the scroll only when the
// registry is asked to; the bee imports none of the scroll's code; and
// nothing in the directory reaches into another artifact.
//
// Conformance here is what is STATED. Making, stepping, writing on and
// letting go of each fixture needs a renderer (`conformDecor` with a lent
// context) and is not run in this spec.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorRole } from '../../kit/decor.js'
import { scrollDecor } from './scroll-decor.js'
import { scrollFixtures } from './scroll.fixtures.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/ScrollDecorDrone'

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

describe('the scroll', () => {
  it('states its role, its schema and its still, and conforms with its fixtures', () => {
    expect(scrollDecor.role).toBe('surface')
    expect(scrollDecor.schema).toEqual({})
    expect(scrollDecor.still).toEqual({ at: 4 })
    expect(scrollFixtures.some(fixture => !!fixture.words)).toBe(true)
    expect(conformDecor(scrollDecor, scrollFixtures)).toEqual([])
  })

  it('reads as it always has', () => {
    expect(scrollDecor.name).toBe('scroll')
    expect(scrollDecor.label).toBe('a parchment scroll')
    expect(scrollDecor.hint).toBe('Press the page to write on it; press a roller to roll it up.')
    expect(scrollDecor.aspect).toBeUndefined()
  })
})

describe('the scroll\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the word with its role, and brings the scroll only when the registry is asked to', async () => {
    await import('./scroll.drone.js')
    // The registry's own bee may load after this one.
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['scroll'])
    expect(registry.roleOf('scroll')).toBe('surface')
    expect(registry.named('scroll')).toBeUndefined()

    const [brought] = await registry.load(['scroll'])
    expect(brought?.name).toBe('scroll')
    expect(brought?.label).toBe(scrollDecor.label)
    expect(decorRole(brought!)).toBe('surface')
    expect(registry.named('scroll')).toBe(brought)
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./scroll.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.ScrollDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the scroll\'s directory', () => {
  it('has the parts every artifact has', () => {
    const names = readdirSync(here)
    for (const part of ['scroll.drone.ts', 'scroll-decor.ts', 'scroll.fixtures.ts', 'scroll.spec.ts']) expect(names).toContain(part)
  })

  // The fifth part, words/words.json in the format of journal/words (CT8),
  // is not here yet: the carve kept today's English as it found it. The
  // sheet's own package writes the fragment and states labelKey and hintKey.
  it.todo('has its words/ fragment, with labelKey and hintKey stated (owed by W1-22)')

  it('registers from its bee only, and the bee brings the scroll\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'scroll.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./scroll-decor.js\')')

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
