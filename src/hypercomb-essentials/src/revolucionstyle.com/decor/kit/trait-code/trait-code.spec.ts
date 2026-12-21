// revolucionstyle.com/decor/kit/trait-code/trait-code.spec.ts
//
// W2-00: A TRAIT IS REPLACED BY SWAPPING THE TILE'S CODE (D-38). Held here:
//
//   - the resolution order: the module the filling tile names (found as the
//     settings reader finds the filler), then the package's artifact for the
//     word; each shown with the tile's own settings read against its OWN
//     schema; two tiles, two answers, one registry;
//   - it fails closed, every way: a signature not in the hive's own bees
//     pool, bytes that are not the signature's, code the brood holds, a brood
//     that cannot be asked, one of the hive's own bees (not marked as an
//     artifact module, or already run by the hive's loader), a module that
//     offers nothing, throws, never finishes, offers late after it was given
//     up on, or offers the word in another place. The package's artifact
//     stands, a quiet notice says why in words, and what was refused before
//     it ran never runs;
//   - it is not heard while the hive's bees still arrive, and a shipped bee
//     offering another word meanwhile keeps that word;
//   - the live swap: naming a module on the tile (through the settings, as
//     the hive does) repaints that trait where it stands, renaming swaps
//     again, removing it brings the package's back, a new version is a new
//     signature, only settings changing only sets, and what the old one had
//     been told is handed to the new;
//   - the fixture: a second cigar of its own look and schema, offered by its
//     own module exactly as a shipped artifact offers itself;
//   - the words and the hive's own doors.

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EffectBus } from '@hypercomb/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import {
  DECOR_REGISTRY_KEY, DecorRegistry, conformDecor,
  type DecorArtifact, type DecorContext, type DecorInstance, type DecorProps, type DecorPropsSchema, type DecorRole,
} from '../decor.js'
import { DecorSettings, settingsDocumentText, type DecorSettingsServices } from '../settings/decor-settings.js'
import { PRESSED_CIGAR_KEYS, pressedCigar, pressedCigarFixtures } from './fixture/pressed-cigar.test.js'
import {
  HIVE_TRAIT_CODE_SERVICES, TRAIT_CODE_KEYS, TRAIT_CODE_MARK, TRAIT_CODE_SETTLE_MS, TraitCode, resolveTraitCode, traitCodeMarked, traitCodeSaying,
  type TraitCodeServices, type TraitResolveServices,
} from './trait-code.js'
import { HIVE_TRAIT_HOST_SERVICES, TRAIT_HOST_WATCHED, TraitHosting, standingOf, traitHostOf, type TraitHostServices } from './trait-host.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

const sha = (bytes: Uint8Array | string): string => createHash('sha256').update(bytes).digest('hex')
const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

// ── the stand-ins ─────────────────────────────────────────────────────

/** A node as far as a holder asks of one. */
class Node {
  parent: Node | null = null
  readonly children: Node[] = []
  destroyed = false
  constructor(readonly label = '') {}
  addChild(child: Node): Node { child.parent?.removeChild(child); this.children.push(child); child.parent = this; return child }
  removeChild(child: Node): Node { const at = this.children.indexOf(child); if (at >= 0) this.children.splice(at, 1); child.parent = null; return child }
  destroy(): void { this.destroyed = true; this.parent?.removeChild(this) }
}

/** What a frame lends, as far as a holder and a stand-in artifact ask. */
const lent = { pixi: {}, p3d: { Container3D: Node } } as unknown as DecorContext

/** One thing a stand-in artifact made, and everything it was told. */
interface Made extends DecorInstance {
  readonly node: Node & DecorInstance['node']
  readonly props: DecorProps | undefined
  readonly told: string[]
  disposed: boolean
}

/** An artifact as small as the contract allows, which remembers what it made. */
function standIn(name: string, role: DecorRole, schema: DecorPropsSchema, look: string, size = 1): DecorArtifact & { readonly made: Made[] } {
  const made: Made[] = []
  return {
    name, role, schema, made,
    label: `${look} ${name}`,
    still: { at: 1 },
    make: (_context: DecorContext, props?: DecorProps): DecorInstance => {
      const told: string[] = []
      const instance: Made = {
        node: new Node(look) as unknown as Made['node'],
        props, told, disposed: false,
        extent: { x: size, y: 1, z: 1 },
        update: () => undefined,
        set: next => { told.push(`set ${JSON.stringify(next)}`) },
        write: (words, invitation) => { told.push(`write ${words} ${invitation ?? ''}`.trim()) },
        hovered: on => { told.push(`hovered ${on}`) },
        carried: on => { told.push(`carried ${on}`) },
        tap: () => 'use',
        dispose: () => { instance.disposed = true; (instance.node as unknown as Node).destroy() },
      }
      made.push(instance)
      return instance
    },
  }
}

const CIGAR_SCHEMA = {
  vitola: { kind: 'choice', default: 'robusto', options: ['robusto', 'churchill', 'torpedo'] },
  shade: { kind: 'choice', default: 'habano', options: ['claro', 'habano', 'maduro'] },
  band: { kind: 'text', default: 'HYPERCOMB', max: 14 },
} as const satisfies DecorPropsSchema
const OTHER_SCHEMA = {
  shade: { kind: 'choice', default: 'oscuro', options: ['maduro', 'oscuro'] },
  pressed: { kind: 'flag', default: true },
} as const satisfies DecorPropsSchema

/** A hive whose journals each have a cigar tile, found as the trait provider
 *  finds a filler (a `child` resolution), whose settings are documents kept
 *  as resources and named in the tile's `decor` slot. */
class Hive {
  readonly heads = new Map<string, Record<string, unknown>>()
  readonly resources = new Map<string, Blob>()
  readonly asked: string[] = []

  /** A journal with a cigar tile, its settings as given (none: no document). */
  cigar(journal: string, document?: { module?: string; props?: Record<string, string | number | boolean> }): void {
    this.heads.set(`/${journal}`, { name: journal })
    const layer: Record<string, unknown> = { name: 'cigar' }
    if (document) {
      const text = settingsDocumentText('cigar', document.props ?? {}, document.module)
      const sig = sha(text)
      this.resources.set(sig, new Blob([text], { type: 'application/json' }))
      layer['decor'] = [sig]
    }
    this.heads.set(`/${journal}/cigar`, layer)
  }

  readonly services: DecorSettingsServices = {
    traits: () => ({
      resolveAt: async at => {
        this.asked.push(`resolveAt /${at.join('/')}`)
        const layer = this.heads.get(`/${[...at, 'cigar'].join('/')}`)
        return layer
          ? [{ word: 'cigar', rung: 'child', sig: sha(JSON.stringify(layer)), route: [...at, 'cigar'] }]
          : [{ word: 'cigar', rung: 'miss' }]
      },
    }),
    history: () => ({
      getLayerBySig: async () => null,
      sign: async lineage => `/${lineage.explorerSegments().join('/')}`,
      currentLayerAt: async location => this.heads.get(location) ?? null,
    }),
    store: () => ({
      getResource: async sig => this.resources.get(sig) ?? null,
      putResource: async blob => {
        const sig = sha(await textOf(blob))
        this.resources.set(sig, blob)
        return sig
      },
    }),
    // A commit at the tile, and only there; its other slots stay.
    committer: () => ({
      update: async (segments, layer) => {
        const path = `/${segments.join('/')}`
        const next = { ...this.heads.get(path), ...layer }
        this.heads.set(path, next)
        this.commits.push(path)
        return sha(JSON.stringify(next))
      },
    }),
  }

  readonly commits: string[] = []
}

/** A blob's words (the test DOM's blobs have no `text`). */
const textOf = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result ?? ''))
  reader.onerror = () => reject(reader.error)
  reader.readAsText(blob)
})

/** The hive's code: its own bees pool, its brood, the bees its loader runs,
 *  and what running each module does (a module offers as a shipped bee does,
 *  while it runs). The hive's bees have arrived unless a case says not. */
function codeHive(registry: DecorRegistry) {
  const pool = new Map<string, Uint8Array>()
  const held = new Set<string>()
  const loaded = new Set<string>()
  const runs = new Map<string, () => unknown>()
  const asked: string[] = []
  let arrived: Promise<void> = Promise.resolve()
  const services: TraitCodeServices = {
    mayRun: async sig => { asked.push(`brood ${sig.slice(0, 6)}`); return !held.has(sig) },
    bytes: async sig => { asked.push(`pool ${sig.slice(0, 6)}`); return pool.get(sig) ?? null },
    running: sig => loaded.has(sig),
    settled: () => { asked.push('settled'); return arrived },
    evaluate: vi.fn(async (sig: string) => { asked.push(`run ${sig.slice(0, 6)}`); await runs.get(sig)?.() }),
  }
  /** Bytes in the pool under their own signature, and what running them does. */
  const pooled = (text: string, run: () => unknown): string => {
    const bytes = new TextEncoder().encode(text)
    const sig = sha(bytes)
    pool.set(sig, bytes)
    runs.set(sig, run)
    return sig
  }
  /** An artifact module admitted to the pool: marked as one, as its build
   *  heads it (its source path, then the mark). */
  const admit = (source: string, run: () => unknown): string =>
    pooled(`// src/${source.replace(/\W+/g, '-')}.ts\n${TRAIT_CODE_MARK}\n${source}`, run)
  /** A module that offers this artifact for its word, in its role. */
  const offering = (source: string, artifact: DecorArtifact, role: DecorRole = 'beside-header'): string =>
    admit(source, () => registry.offer({ name: artifact.name, role, load: async () => artifact }))
  /** The hive's bees are still arriving until `then` is called. */
  const arriving = (): (() => void) => {
    let then: () => void = () => undefined
    arrived = new Promise<void>(resolve => { then = resolve })
    return then
  }
  return { pool, held, loaded, runs, asked, services, pooled, admit, offering, arriving }
}

/** The hive's IoC, as far as a module asks of it. */
function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      for (const then of waiting.get(key) ?? []) then(value)
      waiting.delete(key)
    },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

// ── the cases ─────────────────────────────────────────────────────────

describe('a trait is replaced by swapping the tile\'s code', () => {
  let registry: DecorRegistry
  let hive: Hive
  let code: ReturnType<typeof codeHive>
  let shipped: ReturnType<typeof standIn>
  let resolveWith: TraitResolveServices
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    registry = new DecorRegistry()
    const ioc = standInIoc()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    hive = new Hive()
    code = codeHive(registry)
    shipped = standIn('cigar', 'beside-header', CIGAR_SCHEMA, 'shipped', 13.7)
    registry.offer({ name: 'cigar', role: 'beside-header', load: async () => shipped })
    resolveWith = { settings: new DecorSettings(hive.services), code: new TraitCode(code.services, { limit: 10_000 }) }
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    warn.mockRestore()
    Reflect.deleteProperty(window, 'ioc')
    vi.restoreAllMocks()
  })

  const resolveOn = async (journal: string) => {
    const [own] = await registry.load(['cigar'])
    return resolveTraitCode(registry, own!, [journal], resolveWith)
  }

  describe('the resolution order', () => {
    it('with nothing on the tile, the package\'s artifact stands at its defaults, and no code is asked about', async () => {
      hive.cigar('journal')
      const resolved = await resolveOn('journal')
      expect(resolved).toEqual({ artifact: shipped, props: { vitola: 'robusto', shade: 'habano', band: 'HYPERCOMB' } })
      expect(code.asked).toEqual([])
      // Found as the settings reader finds a filler: by the trait provider.
      expect(hive.asked).toEqual(['resolveAt /journal'])
    })

    it('with settings and no module, the package\'s artifact stands with the tile\'s own version', async () => {
      hive.cigar('journal', { props: { vitola: 'churchill', band: 'MINE' } })
      const resolved = await resolveOn('journal')
      expect(resolved.artifact).toBe(shipped)
      expect(resolved.props).toEqual({ vitola: 'churchill', shade: 'habano', band: 'MINE' })
      expect(resolved.named).toBeUndefined()
      expect(code.asked).toEqual([])
    })

    it('the module the tile names stands first, run from the bees pool, its settings read against its own schema', async () => {
      // The fixture's own module: run, it offers the box-pressed cigar exactly
      // as a shipped bee offers its artifact.
      const module = code.admit('the pressed cigar module', async () => {
        vi.resetModules()
        await import('./fixture/pressed-cigar.module.test.js')
      })
      hive.cigar('journal', { module, props: { vitola: 'churchill', shade: 'maduro', pressed: false } })
      const resolved = await resolveOn('journal')

      expect(resolved.artifact).not.toBe(shipped)
      expect(resolved.artifact.name).toBe('cigar')
      expect(resolved.artifact.labelKey).toBe(PRESSED_CIGAR_KEYS.label)
      expect(resolved.module).toBe(module)
      expect(resolved.named).toBe(module)
      expect(resolved.why).toBeUndefined()
      // Read against its own schema: `vitola` is not its field, `pressed` is.
      expect(resolved.props).toEqual({ shade: 'maduro', pressed: false })
      // Asked in the hive's order: the brood, the pool, the hive's bees
      // arrived, then it runs.
      expect(code.asked).toEqual([`brood ${module.slice(0, 6)}`, `pool ${module.slice(0, 6)}`, 'settled', `run ${module.slice(0, 6)}`])
      // The package's artifact is still the word's, for every other tile.
      expect(registry.named('cigar')).toBe(shipped)
      expect(registry.names()).toEqual(['cigar'])
    })

    it('two tiles, two answers, one registry: the one that names code runs it, the other shows the package\'s', async () => {
      const other = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other')
      const module = code.offering('another cigar', other)
      hive.cigar('mine', { module, props: { shade: 'maduro' } })
      hive.cigar('yours', { props: { shade: 'claro' } })
      const mine = await resolveOn('mine')
      const yours = await resolveOn('yours')
      expect(mine.artifact).toBe(other)
      expect(mine.props).toEqual({ shade: 'maduro', pressed: true })
      expect(yours.artifact).toBe(shipped)
      expect(yours.props).toEqual({ vitola: 'robusto', shade: 'claro', band: 'HYPERCOMB' })
    })

    it('a module is run once a page, however many tiles name it', async () => {
      const other = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other')
      const module = code.offering('another cigar', other)
      hive.cigar('a', { module })
      hive.cigar('b', { module })
      expect((await resolveOn('a')).artifact).toBe(other)
      expect((await resolveOn('b')).artifact).toBe(other)
      expect(code.services.evaluate).toHaveBeenCalledTimes(1)
    })
  })

  describe('it fails closed', () => {
    /** The package's artifact stands, why is said, and nothing of it ran. */
    const closed = async (journal: string, why: string, ran: boolean) => {
      const resolved = await resolveOn(journal)
      expect(resolved.artifact).toBe(shipped)
      expect(resolved.module).toBeUndefined()
      expect(resolved.why).toBe(why)
      expect(code.services.evaluate).toHaveBeenCalledTimes(ran ? 1 : 0)
      expect(registry.named('cigar')).toBe(shipped)
      return resolved
    }

    it('a signature that is not in the hive\'s own bees pool never runs', async () => {
      hive.cigar('journal', { module: sha('a module nobody installed'), props: { shade: 'maduro' } })
      const resolved = await closed('journal', 'unknown', false)
      // Its settings still stand, read against the package's schema.
      expect(resolved.props).toEqual({ vitola: 'robusto', shade: 'maduro', band: 'HYPERCOMB' })
    })

    it('bytes in the pool that are not the signature\'s never run', async () => {
      const module = code.offering('a cigar', standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other'))
      code.pool.set(module, new TextEncoder().encode('something else entirely'))
      hive.cigar('journal', { module })
      await closed('journal', 'unknown', false)
    })

    it('code the brood holds never runs, and its bytes are not even read', async () => {
      const module = code.offering('a held cigar', standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other'))
      code.held.add(module)
      hive.cigar('journal', { module })
      await closed('journal', 'held', false)
      expect(code.asked).toEqual([`brood ${module.slice(0, 6)}`])
    })

    it('a brood that cannot be asked holds it', async () => {
      const module = code.offering('a cigar', standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other'))
      code.services.mayRun = async () => { throw new Error('no brood here') }
      hive.cigar('journal', { module })
      await closed('journal', 'held', false)
    })

    it('a module that offers nothing for the word', async () => {
      hive.cigar('journal', { module: code.admit('an empty module', () => undefined) })
      await closed('journal', 'nothing', true)
    })

    it('a module that throws, and one that never finishes', async () => {
      hive.cigar('a', { module: code.admit('a broken module', () => { throw new Error('it broke') }) })
      await closed('a', 'failed', true)
      hive.cigar('b', { module: code.admit('a module that hangs', () => new Promise(() => undefined)) })
      // Waited for no longer than the limit (the hive's is five seconds).
      resolveWith = { ...resolveWith, code: new TraitCode(code.services, { limit: 50 }) }
      const resolved = await resolveOn('b')
      expect(resolved.artifact).toBe(shipped)
      expect(resolved.why).toBe('failed')
    })

    it('a module that offers the word in another place than the word\'s own', async () => {
      hive.cigar('journal', { module: code.offering('a cigar as a prop', standIn('cigar', 'prop', OTHER_SCHEMA, 'other'), 'prop') })
      await closed('journal', 'mismatch', true)
    })

    it('one of the hive\'s own bees, not marked as an artifact module, never runs again', async () => {
      // An ordinary drone in the pool: its bytes are the signature's, the
      // brood lets it run, and it would offer a cigar if it ran.
      const other = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other')
      const module = code.pooled('// src/commands/some.drone.ts\nexport class SomeDrone {}', () => registry.offer({ name: 'cigar', role: 'beside-header', load: async () => other }))
      hive.cigar('journal', { module })
      await closed('journal', 'bee', false)
      // Refused before the hive's bees were even waited for.
      expect(code.asked).toEqual([`brood ${module.slice(0, 6)}`, `pool ${module.slice(0, 6)}`])
    })

    it('a bee the hive\'s loader already runs, or tried to, is not run a second time, marked or not', async () => {
      const module = code.offering('a cigar shipped as a bee', standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other'))
      code.loaded.add(module)
      hive.cigar('journal', { module })
      await closed('journal', 'bee', false)
    })

    it('a loader that cannot be asked is read as one that runs it', async () => {
      const module = code.offering('a cigar', standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other'))
      code.services.running = () => { throw new Error('no loader here') }
      hive.cigar('journal', { module })
      await closed('journal', 'bee', false)
    })

    it('the mark is a comment line of its own at the very start, and nowhere else', () => {
      const bytes = (text: string): Uint8Array => new TextEncoder().encode(text)
      expect(traitCodeMarked(bytes(`${TRAIT_CODE_MARK}\nexport {}`))).toBe(true)
      expect(traitCodeMarked(bytes(`﻿// src/a.ts\r\n${TRAIT_CODE_MARK}\r\nexport {}`))).toBe(true)
      expect(traitCodeMarked(bytes(`// src/a.ts\n\n  ${TRAIT_CODE_MARK}  \nexport {}`))).toBe(true)
      // After code, inside a line, or past the head: not a mark.
      expect(traitCodeMarked(bytes(`export {}\n${TRAIT_CODE_MARK}\n`))).toBe(false)
      expect(traitCodeMarked(bytes(`const mark = '${TRAIT_CODE_MARK}'\n`))).toBe(false)
      expect(traitCodeMarked(bytes(`${TRAIT_CODE_MARK} cigar\nexport {}`))).toBe(false)
      expect(traitCodeMarked(bytes(`${'// a line\n'.repeat(8)}${TRAIT_CODE_MARK}\n`))).toBe(false)
      expect(traitCodeMarked(bytes(''))).toBe(false)
    })

    it('is not heard while the hive\'s bees are still arriving', async () => {
      const other = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other')
      const module = code.offering('another cigar', other)
      const arrived = code.arriving()
      hive.cigar('journal', { module })
      const resolving = resolveOn('journal')
      await settle(); await settle()
      expect(code.services.evaluate).not.toHaveBeenCalled()
      arrived()
      expect((await resolving).artifact).toBe(other)
      expect(code.services.evaluate).toHaveBeenCalledTimes(1)
    })

    it('a module given up on at the limit that offers late never takes the word', async () => {
      const late = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'late')
      const module = code.admit('a slow cigar', async () => {
        await new Promise(resolve => setTimeout(resolve, 80))
        registry.offer({ name: 'cigar', role: 'beside-header', load: async () => late })
      })
      hive.cigar('journal', { module })
      resolveWith = { ...resolveWith, code: new TraitCode(code.services, { limit: 20 }) }
      // The package's cigar is here first, as the scene brings it.
      await registry.load(['cigar'])
      let changes = 0
      registry.addEventListener('change', () => { changes++ })
      const resolved = await resolveOn('journal')
      expect(resolved.artifact).toBe(shipped)
      expect(resolved.why).toBe('failed')
      // It finishes after it was given up on, and offers the word then.
      await new Promise(resolve => setTimeout(resolve, 150))
      expect(registry.named('cigar')).toBe(shipped)
      expect(await registry.load(['cigar'])).toEqual([shipped])
      expect(changes).toBe(0)
      // Asked again, it is still failed: it is not run twice.
      expect((await resolveOn('journal')).why).toBe('failed')
      expect(code.services.evaluate).toHaveBeenCalledTimes(1)
    })

    it('a shipped bee that offers another word while a module is heard keeps that word', async () => {
      const other = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other')
      const pen = standIn('pen', 'tool', {}, 'shipped')
      const module = code.admit('another cigar', async () => {
        registry.offer({ name: 'cigar', role: 'beside-header', load: async () => other })
        // A shipped bee arriving at the same moment.
        registry.offer({ name: 'pen', role: 'tool', load: async () => pen })
      })
      hive.cigar('journal', { module })
      expect((await resolveOn('journal')).artifact).toBe(other)
      expect(registry.has('pen')).toBe(true)
      expect(await registry.load(['pen', 'cigar'])).toEqual([pen, shipped])
    })

    it('a document that names something other than a signature is refused by the reader: nothing is asked, nothing said', async () => {
      hive.heads.set('/journal', { name: 'journal' })
      const text = JSON.stringify({ version: 4, artifact: 'cigar', module: './cigar.js', props: { shade: 'maduro' } })
      const sig = sha(text)
      hive.resources.set(sig, new Blob([text]))
      hive.heads.set('/journal/cigar', { name: 'cigar', decor: [sig] })
      const resolved = await resolveOn('journal')
      expect(resolved).toEqual({ artifact: shipped, props: { vitola: 'robusto', shade: 'maduro', band: 'HYPERCOMB' } })
      expect(code.asked).toEqual([])
    })

    it('says why quietly, in words, once a page for each word, module and reason', async () => {
      const module = sha('a module nobody installed')
      expect(traitCodeSaying('cigar', { named: module, why: 'unknown' }))
        .toEqual({ key: 'journal.trait-code.unknown', params: { word: 'cigar', code: module.slice(0, 8) } })
      for (const why of ['unknown', 'held', 'failed', 'nothing', 'mismatch'] as const) {
        expect(traitCodeSaying('pen', { named: module, why })?.key).toBe(TRAIT_CODE_KEYS[why])
      }
      expect(traitCodeSaying('cigar', {})).toBeNull()
      expect(traitCodeSaying('cigar', { named: module })).toBeNull()

      hive.cigar('a', { module })
      hive.cigar('b', { module })
      const said: [string, Readonly<Record<string, string>>][] = []
      const hosting = new TraitHosting({
        resolve: (r, fallback, at) => resolveTraitCode(r, fallback, at, resolveWith),
        watch: () => () => undefined,
        say: (key, params) => { said.push([key, params]) },
      })
      const [own] = await registry.load(['cigar'])
      await hosting.host(registry, own!, ['a'])
      await hosting.host(registry, own!, ['b'])
      expect(said).toEqual([['journal.trait-code.unknown', { word: 'cigar', code: module.slice(0, 8) }]])
    })
  })

  describe('the live swap', () => {
    let watchers: Set<() => void>
    let said: string[]
    let hosting: TraitHosting

    beforeEach(() => {
      watchers = new Set()
      said = []
      const services: TraitHostServices = {
        resolve: (r, fallback, at) => resolveTraitCode(r, fallback, at, resolveWith),
        watch: change => { watchers.add(change); return () => { watchers.delete(change) } },
        say: key => { said.push(key) },
      }
      hosting = new TraitHosting(services)
    })

    /** The tile changes (a commit): every listener is told. */
    const commit = (): void => { for (const change of [...watchers]) change() }

    const hostOn = async (journal: string) => {
      const [own] = await registry.load(['cigar'])
      return hosting.host(registry, own!, [journal])
    }

    it('the hive swaps the code through the tile\'s settings: name it, rename it, take it off', async () => {
      const settings = resolveWith.settings as DecorSettings
      hive.cigar('journal', { props: { shade: 'maduro' } })
      const one = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'one', 16)
      const two = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'two', 17)
      const first = code.offering('the cigar, carved once', one)
      const second = code.offering('the cigar, carved again', two)
      const host = await hostOn('journal')
      const made = host.artifact.make(lent) as DecorInstance & { node: Node }
      expect(made.node.children.map(child => child.label)).toEqual(['shipped'])

      // Named on the tile: a new settings document, committed, and the trait
      // repaints where it stands. The artifact handed over is the hosted one
      // (its schema is what stands now), so the tile's fields go with it.
      const named = await settings.name(['journal'], host.artifact, first)
      expect(named).toMatchObject({ kept: true, refused: [], tile: ['journal', 'cigar'] })
      commit()
      await vi.waitFor(() => expect(made.node.children.map(child => child.label)).toEqual(['one']))
      expect(one.made[0]!.props).toEqual({ shade: 'maduro', pressed: true })

      // Renamed: a new version is a new signature.
      expect(await settings.name(['journal'], host.artifact, second)).toMatchObject({ kept: true })
      commit()
      await vi.waitFor(() => expect(made.node.children.map(child => child.label)).toEqual(['two']))
      expect(one.made[0]!.disposed).toBe(true)

      // Taken off: the package's cigar is back, the tile's fields still on it.
      expect(await settings.name(['journal'], host.artifact, null)).toMatchObject({ kept: true })
      commit()
      await vi.waitFor(() => expect(made.node.children.map(child => child.label)).toEqual(['shipped']))
      expect(shipped.made.at(-1)!.props).toEqual({ vitola: 'robusto', shade: 'maduro', band: 'HYPERCOMB' })
      expect(hive.commits).toEqual(['/journal/cigar', '/journal/cigar', '/journal/cigar'])
      // Every module ran once, and nothing was refused.
      expect(code.services.evaluate).toHaveBeenCalledTimes(2)
      expect(said).toEqual([])
    })

    it('naming a module on the tile repaints that trait where it stands; removing it brings the package\'s back', async () => {
      hive.cigar('journal', { props: { shade: 'maduro' } })
      const other = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other', 16)
      const module = code.offering('another cigar', other)
      const host = await hostOn('journal')
      const artifact = host.artifact
      expect(traitHostOf(artifact)).toBe(host)
      expect(artifact.name).toBe('cigar')
      expect(artifact.role).toBe('beside-header')
      expect(artifact.label).toBe('shipped cigar')

      const made = artifact.make(lent) as DecorInstance & { node: Node }
      expect(shipped.made).toHaveLength(1)
      expect(shipped.made[0]!.props).toEqual({ vitola: 'robusto', shade: 'maduro', band: 'HYPERCOMB' })
      expect(made.node.children.map(child => child.label)).toEqual(['shipped'])
      expect(made.extent.x).toBe(13.7)

      // The tile now names the module (a new settings document, committed).
      hive.cigar('journal', { module, props: { shade: 'maduro' } })
      commit()
      await vi.waitFor(() => expect(other.made).toHaveLength(1))
      expect(other.made[0]!.props).toEqual({ shade: 'maduro', pressed: true })
      expect(shipped.made[0]!.disposed).toBe(true)
      expect(made.node.children.map(child => child.label)).toEqual(['other'])
      // A frame reading it now reads the module's artifact.
      expect(made.extent.x).toBe(16)
      expect(artifact.label).toBe('other cigar')
      expect(standingOf(artifact)).toBe(other)
      expect(made.tap?.(made.node as never)).toBe('use')

      // The signature is taken off the tile: the package's artifact is back.
      hive.cigar('journal', { props: { shade: 'maduro' } })
      commit()
      await vi.waitFor(() => expect(shipped.made).toHaveLength(2))
      expect(other.made[0]!.disposed).toBe(true)
      expect(made.node.children.map(child => child.label)).toEqual(['shipped'])
      expect(standingOf(artifact)).toBe(shipped)
      // A swap is not a refusal: nothing was said.
      expect(said).toEqual([])
    })

    it('a new version is a new signature: the tile names it, and it stands', async () => {
      const one = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'one')
      const two = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'two')
      const first = code.offering('the cigar, version one', one)
      const second = code.offering('the cigar, version two', two)
      expect(first).not.toBe(second)
      hive.cigar('journal', { module: first })
      const host = await hostOn('journal')
      const made = host.artifact.make(lent) as DecorInstance & { node: Node }
      expect(made.node.children.map(child => child.label)).toEqual(['one'])
      hive.cigar('journal', { module: second })
      expect(await host.refresh()).toBe(true)
      expect(made.node.children.map(child => child.label)).toEqual(['two'])
      expect(one.made[0]!.disposed).toBe(true)
    })

    it('where only the settings change, the same artifact is set and not made again', async () => {
      hive.cigar('journal', { props: { shade: 'maduro' } })
      const host = await hostOn('journal')
      host.artifact.make(lent)
      hive.cigar('journal', { props: { shade: 'claro' } })
      expect(await host.refresh()).toBe(true)
      expect(shipped.made).toHaveLength(1)
      expect(shipped.made[0]!.told).toEqual([`set ${JSON.stringify({ vitola: 'robusto', shade: 'claro', band: 'HYPERCOMB' })}`])
      // Nothing changed on the tile: nothing is done.
      expect(await host.refresh()).toBe(false)
      expect(shipped.made[0]!.told).toHaveLength(1)
    })

    it('hands the new one what the old had been told: its words, hovered, carried', async () => {
      const other = standIn('cigar', 'beside-header', OTHER_SCHEMA, 'other')
      const module = code.offering('another cigar', other)
      hive.cigar('journal')
      const host = await hostOn('journal')
      const made = host.artifact.make(lent)
      made.write?.('a long draw', 'write here')
      made.hovered?.(true)
      made.carried?.(false)
      hive.cigar('journal', { module })
      await host.refresh()
      expect(other.made[0]!.told).toEqual(['write a long draw write here', 'hovered true', 'carried false'])
    })

    it('a frame\'s own props are kept: the tile\'s settings never override them', async () => {
      hive.cigar('journal', { props: { shade: 'maduro' } })
      const host = await hostOn('journal')
      host.artifact.make(lent, { vitola: 'torpedo', shade: 'claro', band: 'FRAME' })
      expect(shipped.made[0]!.props).toEqual({ vitola: 'torpedo', shade: 'claro', band: 'FRAME' })
      hive.cigar('journal', { props: { shade: 'habano' } })
      await host.refresh()
      expect(shipped.made[0]!.told).toEqual([])
    })

    it('one that cannot be made leaves what stood standing', async () => {
      const broken: DecorArtifact = { name: 'cigar', label: 'broken', role: 'beside-header', make: () => { throw new Error('cannot') } }
      const module = code.offering('a broken cigar', broken)
      hive.cigar('journal')
      const host = await hostOn('journal')
      const made = host.artifact.make(lent) as DecorInstance & { node: Node }
      hive.cigar('journal', { module })
      await host.refresh()
      expect(made.node.children.map(child => child.label)).toEqual(['shipped'])
      expect(shipped.made[0]!.disposed).toBe(false)
    })

    it('a press by name (the holder\'s own node, no pointer) reaches the standing artifact\'s whole-press branch, across a swap', async () => {
      // The stamp, the box, the drawer and the sheaf each test a press for
      // their own node: the whole thing was pressed. The frame presses a
      // hosted artifact by name on the holder's wrapper, so the holder must
      // hand on the standing artifact's node, never its own.
      const whole = (look: string): DecorArtifact => ({
        name: 'cigar', label: look, role: 'beside-header',
        make: () => {
          const node = new Node(look) as unknown as DecorInstance['node']
          return {
            node, extent: { x: 1, y: 1, z: 1 }, update: () => undefined, dispose: () => undefined,
            tap: (part: DecorInstance['node']) => (part === node ? 'use' : undefined),
          }
        },
      })
      const other = code.offering('another whole cigar', whole('other'))
      hive.cigar('journal')
      const host = await hostOn('journal')
      const made = host.artifact.make(lent) as DecorInstance & { node: Node }
      // The tile names code that tells its own node from its parts: what
      // stands now is asked, whatever stood when the holder was made.
      hive.cigar('journal', { module: other })
      expect(await host.refresh()).toBe(true)
      expect(made.node.children.map(child => child.label)).toEqual(['other'])
      expect(made.tap?.(made.node as never)).toBe('use')
      // A part that is not the whole is handed on as it is.
      expect(made.tap?.(new Node('a part') as never)).toBeUndefined()
    })

    it('listens only while something it made is alive; a bus replaying on joining is not a change', async () => {
      hive.cigar('journal')
      const replaying: TraitHostServices = {
        resolve: vi.fn((r, fallback, at) => resolveTraitCode(r, fallback, at, resolveWith)),
        // The bus hands a late listener the last of each effect, at once.
        watch: change => { change(); watchers.add(change); return () => { watchers.delete(change) } },
        say: () => undefined,
      }
      const host = await new TraitHosting(replaying).host(registry, (await registry.load(['cigar']))[0]!, ['journal'])
      expect(watchers.size).toBe(0)
      const one = host.artifact.make(lent)
      const two = host.artifact.make(lent)
      expect(watchers.size).toBe(1)
      expect(host.live).toBe(2)
      await settle()
      expect(replaying.resolve).toHaveBeenCalledTimes(1)
      one.dispose()
      expect(watchers.size).toBe(1)
      two.dispose()
      two.dispose()
      expect(watchers.size).toBe(0)
      expect(host.live).toBe(0)
      // Made again after a while unheard: it looks at the tile again first.
      host.artifact.make(lent)
      await vi.waitFor(() => expect(replaying.resolve).toHaveBeenCalledTimes(2))
    })

    it('a burst of changes resolves once', async () => {
      hive.cigar('journal')
      const counting: TraitHostServices = {
        resolve: vi.fn((r, fallback, at) => resolveTraitCode(r, fallback, at, resolveWith)),
        watch: change => { watchers.add(change); return () => { watchers.delete(change) } },
        say: () => undefined,
      }
      const host = await new TraitHosting(counting).host(registry, (await registry.load(['cigar']))[0]!, ['journal'])
      host.artifact.make(lent)
      commit(); commit(); commit()
      await vi.waitFor(() => expect(counting.resolve).toHaveBeenCalledTimes(2))
      await settle()
      expect(counting.resolve).toHaveBeenCalledTimes(2)
    })
  })

  describe('the fixture', () => {
    it('is a second cigar: the shipped word and role, a schema and a look of its own', () => {
      expect(pressedCigar.name).toBe('cigar')
      expect(pressedCigar.role).toBe('beside-header')
      expect(Object.keys(pressedCigar.schema)).toEqual(['shade', 'pressed'])
      expect(Object.keys(pressedCigar.schema)).not.toContain('vitola')
      expect(conformDecor(pressedCigar, pressedCigarFixtures)).toEqual([])
      for (const key of Object.values(PRESSED_CIGAR_KEYS)) expect(FRAGMENT['en']).toHaveProperty([key])
    })

    it('is offered by its own module exactly as a shipped artifact offers itself, and nothing else', () => {
      const code = (file: string): string => readFileSync(join(here, 'fixture', file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
      const module = code('pressed-cigar.module.test.ts')
      expect(module).toMatch(/window\.ioc\.whenReady<DecorRegistry>\(DECOR_REGISTRY_KEY,/)
      expect(module).toMatch(/registry\.offer\(\{ name: 'cigar', role: 'beside-header', load: async \(\) => pressedCigar \}\)/)
      expect(module).not.toMatch(/\bregister\(|EffectBus/)
      // It imports no renderer: the libraries are lent.
      const artifact = code('pressed-cigar.test.ts')
      for (const line of artifact.split('\n').filter(text => /^import /.test(text) && /pixi/.test(text))) expect(line).toMatch(/^import type /)
    })
  })

  describe('the words', () => {
    it('are a sound fragment in every locale the shell ships, under this directory\'s part', () => {
      expect(fragmentProblems(FRAGMENT, shippedLocales(paths.catalogs))).toEqual([])
      for (const key of Object.keys(FRAGMENT['en']!)) expect(key.startsWith('journal.trait-code.'), key).toBe(true)
      for (const key of Object.values(TRAIT_CODE_KEYS)) expect(FRAGMENT['en']).toHaveProperty([key])
    })
  })
})

// ── the hive's own doors ──────────────────────────────────────────────

describe('the hive\'s own doors', () => {
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('read the bees pool and run by the store\'s own evaluator, reached by its key', async () => {
    const bytes = new TextEncoder().encode('export {}')
    const store = { getBeeBytes: vi.fn(async () => bytes), getBee: vi.fn(async () => null) }
    ;(window as unknown as { ioc: unknown }).ioc = { get: (key: string) => key === '@hypercomb.social/Store' ? store : undefined }
    const sig = sha(bytes)
    expect(await HIVE_TRAIT_CODE_SERVICES.bytes(sig)).toBe(bytes)
    expect(store.getBeeBytes).toHaveBeenCalledWith(sig)
    await HIVE_TRAIT_CODE_SERVICES.evaluate(sig, bytes)
    const [named, buffer] = store.getBee.mock.calls[0] as unknown as [string, ArrayBuffer]
    expect(named).toBe(sig)
    expect(buffer.byteLength).toBe(bytes.byteLength)
    expect([...new Uint8Array(buffer)]).toEqual([...bytes])
  })

  it('without a store, find nothing and run nothing', async () => {
    ;(window as unknown as { ioc: unknown }).ioc = { get: () => undefined }
    expect(await HIVE_TRAIT_CODE_SERVICES.bytes(sha('x'))).toBeNull()
    await expect(HIVE_TRAIT_CODE_SERVICES.evaluate(sha('x'), new Uint8Array([1]))).rejects.toThrow()
  })

  it('listen for a commit, the head moving and a decoration changing, and stop', () => {
    const heard: number[] = []
    let count = 0
    const stop = HIVE_TRAIT_HOST_SERVICES.watch(() => { heard.push(++count) })
    const before = heard.length
    for (const effect of TRAIT_HOST_WATCHED) EffectBus.emitTransient(effect, {})
    expect(heard.length - before).toBe(TRAIT_HOST_WATCHED.length)
    expect([...TRAIT_HOST_WATCHED].sort()).toEqual(['decorations:changed', 'history:head-changed', 'history:head-external', 'history:marker-wrote'])
    stop()
    for (const effect of TRAIT_HOST_WATCHED) EffectBus.emitTransient(effect, {})
    expect(heard.length - before).toBe(TRAIT_HOST_WATCHED.length)
  })

  it('say a notice in the activity log, in English where no language service answers', () => {
    const logged: unknown[] = []
    const stop = EffectBus.on('activity:log', payload => { logged.push(payload) })
    logged.length = 0
    HIVE_TRAIT_HOST_SERVICES.say('journal.trait-code.held', { word: 'cigar', code: 'abcdef01' })
    stop()
    expect(logged).toEqual([{
      message: 'The code abcdef01 named on this cigar tile is held. Type brood to open what your hive is holding and accept it there; until then cigar is shown as usual',
      icon: 'local_fire_department',
    }])
  })

  it('never offer a prefix to type: a held notice points at the brood, where the code is accepted by its row', () => {
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      expect(words['journal.trait-code.held'], locale).toContain('brood')
      expect(words['journal.trait-code.held'], locale).not.toMatch(/brood accept/)
    }
  })

  it('ask the hive\'s loader whether it already runs a signature, or tried to', () => {
    const ran = sha('a bee the loader ran'), broke = sha('a bee the loader could not load')
    const loader = { resolveBySignature: (sig: string) => sig === ran ? { signature: sig, name: 'bee' } : undefined, failedBees: new Map([[broke, new Error('no')]]) }
    ;(window as unknown as { ioc: unknown }).ioc = { get: (key: string) => key === '@hypercomb.social/ScriptPreloader' ? loader : undefined }
    expect(HIVE_TRAIT_CODE_SERVICES.running(ran)).toBe(true)
    expect(HIVE_TRAIT_CODE_SERVICES.running(broke)).toBe(true)
    expect(HIVE_TRAIT_CODE_SERVICES.running(sha('an artifact module'))).toBe(false)
    ;(window as unknown as { ioc: unknown }).ioc = { get: () => undefined }
    expect(HIVE_TRAIT_CODE_SERVICES.running(ran)).toBe(false)
  })

  it('wait for the hive\'s bees to arrive once a page, at most a while; with no loader, not at all', async () => {
    expect(TRAIT_CODE_SETTLE_MS).toBe(10_000)
    ;(window as unknown as { ioc: unknown }).ioc = { get: () => undefined }
    await HIVE_TRAIT_CODE_SERVICES.settled()
    ;(window as unknown as { ioc: unknown }).ioc = { get: (key: string) => key === '@hypercomb.social/ScriptPreloader' ? {} : undefined }
    let arrived = false
    const waiting = HIVE_TRAIT_CODE_SERVICES.settled().then(() => { arrived = true })
    await settle()
    // Said before (the bus replays it) or now: either way it is heard.
    EffectBus.emit('loader:bees-done', { loaded: 1, failed: 0, total: 1 })
    await waiting
    expect(arrived).toBe(true)
    // Once a page: asked again, it has arrived.
    await HIVE_TRAIT_CODE_SERVICES.settled()
  })
})
