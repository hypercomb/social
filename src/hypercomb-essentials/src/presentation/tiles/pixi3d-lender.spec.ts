// presentation/tiles/pixi3d-lender.spec.ts
//
// The lender lends the 3D library, and apart from it the extended library,
// only where the extras build on the very library lent. Each claim is checked
// against the real packages where it can be: the classes they export, and the
// reaches the extras make into the library, which the package's build sends
// to the lent library by name (scripts/build-module.ts `lentCoreReaches`).

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Pixi3DLender, sharesLentCore } from './pixi3d-lender.js'

const here = dirname(fileURLToPath(import.meta.url))
const src = resolve(here, '../../../..')
const packageDir = (name: string): string => {
  const found = [resolve(src, 'hypercomb-essentials/node_modules', name), resolve(src, 'node_modules', name)].find(dir => existsSync(dir))
  if (!found) throw new Error(`${name} is not installed`)
  return found
}

// Loaded cold, Pixi, `@pixi/3d` and the extras take seconds (about two on an
// idle machine, past four when it is busy), close to the five vitest gives one
// test. They are loaded once, here, with time to spare, so each test times
// only itself and the lender finds them already loaded.
let p3d: typeof import('@pixi/3d')
let extras: typeof import('@pixi/3d/extras')
beforeAll(async () => {
  [, p3d, extras] = await Promise.all([import('pixi.js'), import('@pixi/3d'), import('@pixi/3d/extras')])
}, 60_000)

describe('sharesLentCore', () => {
  it('holds for the extras the package ships, on the library it ships', () => {
    expect(sharesLentCore(p3d, extras)).toBe(true)
  })

  it('is refused for extras that carry a copy of the library', () => {
    class Material {}
    class CopiedMaterial {}
    class Toon extends CopiedMaterial {}
    expect(sharesLentCore({ Material }, { Toon })).toBe(false)
    expect(sharesLentCore({ Material }, { Toon: class extends Material {} })).toBe(true)
  })

  it('finds the library however deep the extras build on it, and under any name', () => {
    class Container {}
    class Particles extends Container {}
    // A minified atom renames every class: identity is all that is read.
    const renamed = { a: class extends class extends Particles {} {} }
    expect(sharesLentCore({ b: Particles }, renamed)).toBe(true)
  })

  it('is refused for extras that build on nothing', () => {
    expect(sharesLentCore({ Material: class {} }, { helper: () => 1, value: 2 })).toBe(false)
  })
})

describe('the lender', () => {
  afterEach(() => {
    vi.doUnmock('@pixi/3d/extras')
    vi.resetModules()
    vi.restoreAllMocks()
  })

  it('lends the extras the package ships, and they are made of the library lend() lends', async () => {
    const lender = new Pixi3DLender()
    const [{ p3d: lent }, lentExtras] = await Promise.all([lender.lend(), lender.lendExtras()])
    expect(lent).toBe(p3d)
    expect(lentExtras).toBe(extras)
    expect(lentExtras!.ToonMaterial.prototype).toBeInstanceOf(lent.BaseMaterial3D)
    expect(lentExtras!.ParticleSystem3D.prototype).toBeInstanceOf(lent.ParticleContainer3D)
    expect(lentExtras!.BloomEffect.prototype).toBeInstanceOf(lent.PostEffect)
  })

  it('lends nothing, and says why, where the extras cannot be loaded', async () => {
    vi.doMock('@pixi/3d/extras', () => { throw new Error('no such module in this page') })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { Pixi3DLender: Fresh } = await import('./pixi3d-lender.js')
    await expect(new Fresh().lendExtras()).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
  })

  it('lends nothing where the extras carry a library of their own', async () => {
    vi.doMock('@pixi/3d/extras', () => ({ ToonMaterial: class extends class BaseMaterial3D {} {} }))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { Pixi3DLender: Fresh } = await import('./pixi3d-lender.js')
    await expect(new Fresh().lendExtras()).resolves.toBeUndefined()
    expect(String(warn.mock.calls[0]?.[0])).toContain('of its own')
  })
})

describe('what the build leans on', () => {
  // The package's build leaves every reach of the extras past their own
  // folder to the lent library, imported by the same name. That is sound
  // only while each name it takes is one the library's main entry exports,
  // FROM THE SAME MODULE: a name the entry does not export fails to link on
  // every host, and a name the entry takes from elsewhere is another thing.
  it('every name the extras take from the library is one its entry exports, from the module the extras take it from', () => {
    const dist = resolve(packageDir('@pixi/3d'), 'dist')
    const extrasDir = join(dist, 'extras')
    const entry = readFileSync(join(dist, 'index.mjs'), 'utf8')
    const importedFrom = new Map<string, { file: string; name: string }>()
    for (const m of entry.matchAll(/import\s*\{([^}]*)\}\s*from\s*"(\.[^"]+)"/g)) {
      for (const part of m[1]!.split(',').map(p => p.trim()).filter(Boolean)) {
        const [name, local = name] = part.split(/\s+as\s+/) as [string, string?]
        importedFrom.set(local, { file: resolve(dist, m[2]!), name })
      }
    }
    const exported = new Map<string, string>()
    for (const m of entry.matchAll(/export\s*\{([^}]*)\}/g)) {
      for (const part of m[1]!.split(',').map(p => p.trim()).filter(Boolean)) {
        const [local, name = local] = part.split(/\s+as\s+/) as [string, string?]
        exported.set(name, local)
      }
    }
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
      .flatMap(item => item.isDirectory() ? files(join(dir, item.name)) : item.name.endsWith('.mjs') ? [join(dir, item.name)] : [])
    const outside = (target: string): boolean => relative(extrasDir, target).split(sep)[0] === '..'

    const wrong: string[] = []
    let reaches = 0
    for (const file of files(extrasDir)) {
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*"(\.[^"]+)"/g)) {
        const target = resolve(dirname(file), m[2]!)
        if (!outside(target)) continue
        for (const name of m[1]!.split(',').map(p => p.trim().split(/\s+as\s+/)[0]!).filter(Boolean)) {
          reaches++
          const local = exported.get(name)
          const source = local === undefined ? undefined : importedFrom.get(local)
          if (!source || source.file !== target || source.name !== name) wrong.push(`${name} (${relative(dist, file)})`)
        }
      }
      // A reach for a module's side effects only: the library's entry runs it.
      for (const m of text.matchAll(/^import\s*"(\.[^"]+)"/gm)) {
        const target = resolve(dirname(file), m[1]!)
        if (outside(target) && ![...importedFrom.values()].some(source => source.file === target)) wrong.push(`side effects of ${relative(dist, target)}`)
      }
      // Nothing is reached in a way the build cannot send by name.
      expect(text, relative(dist, file)).not.toMatch(/import\(\s*"\.|import\s*\*\s*as\s+\w+\s*from\s*"\.\.|export\s*\*\s*from\s*"\.\./)
    }
    expect(reaches).toBeGreaterThan(0)
    expect(wrong, 'the extras take what the lent library does not export as they take it').toEqual([])
  })

  it('the extras reach nothing outside the library but Pixi', () => {
    const extrasDir = resolve(packageDir('@pixi/3d'), 'dist/extras')
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
      .flatMap(item => item.isDirectory() ? files(join(dir, item.name)) : item.name.endsWith('.mjs') ? [join(dir, item.name)] : [])
    const bare = new Set(files(extrasDir).flatMap(file =>
      [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*"([^".][^"]*)"/g)].map(m => m[1]!)))
    expect([...bare]).toEqual(['pixi.js'])
  })
})
