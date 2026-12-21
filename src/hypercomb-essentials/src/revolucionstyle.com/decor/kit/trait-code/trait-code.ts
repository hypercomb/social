// revolucionstyle.com/decor/kit/trait-code/trait-code.ts
//
// A TRAIT IS REPLACED BY SWAPPING THE TILE'S CODE (W2-00, owner decision
// D-38; jwize 2026-12-09: "we should be able to replace traits by swapping the
// tile code").
//
// The tile that fills a word (the journal's `cigar` child) may name, in its
// settings document, the SIGNATURE of the artifact module it runs for that
// word (kit/decor.ts `DecorSettingsDocument.module`). A reference, never code.
// This file answers what stands for the word on a tile, in this order:
//
//   1. the module the filling tile names, found as the settings reader finds
//      the filler (kit/settings/decor-settings.ts: the trait provider's
//      `resolveAt` through core's `traitFiller`, which is what `fillerAt`
//      answers), where it is admitted and offers an artifact for the word;
//   2. the artifact the package offers for the word (the registry's).
//
// Either way it is shown with the TILE'S OWN VERSION, read against its OWN
// schema: the document is read once against the package's artifact to learn
// the module it names, and again against the module's artifact, so a field
// only the module's artifact has is taken and one it does not have is
// refused. A new version of an artifact is a new signature.
//
// ONLY ADMITTED CODE RUNS, AND ONLY AS THE HIVE RUNS IT. Asked in the order
// the hive's own loader asks (hypercomb-runtime script-preloader
// `#tryLoadBee`):
//
//   held      the brood (core `mayRunBee`) holds or refused it: nothing more
//             is read, nothing runs;
//   unknown   it is not in the hive's OWN bees pool (`sign('bees')`, read
//             through the store's `getBeeBytes`), or the bytes there are not
//             the signature's (checked here as well as there): nothing runs.
//             A signature a visitor's host could serve, or a peer could send,
//             is not enough; it must already be installed or admitted
//             (documentation/code-admission.md);
//   bee       it is one of the hive's bees and not an artifact module: its
//             bytes do not begin with the artifact module's mark
//             (`TRAIT_CODE_MARK`, which no shipped bee carries), or the
//             hive's loader already runs it (or tried to). A tile, which may
//             come from anyone's shared content, never makes the hive run one
//             of its own bees a second time: nothing runs;
//   then, once the hive's own bees have arrived (`loader:bees-done`, waited
//   for at most `TRAIT_CODE_SETTLE_MS`, so a module is not heard while the
//   package's artifacts are still offering themselves), it is run by the
//   hive's own evaluator (the store's `getBee`), and it offers its artifact
//   to the registry exactly as a shipped bee does. The registry holds that
//   offer as the module's own (kit/decor.ts `DecorRegistry.module`, contract
//   version 4), and goes on hearing it until its evaluation settles:
//   failed    it threw, or did not finish in time (`limit`); what it offers
//             later is dropped;
//   nothing   it offered nothing for the word;
//   mismatch  what it offered stands in another role than the word's own
//             artifact, or what it brings answers to another word.
//
// EVERY REFUSAL FAILS CLOSED: the package's artifact stands, a quiet notice
// says why in the participant's language (`traitCodeSaying`, words/words.json),
// and what was refused before it ran never runs. Nothing here throws.
//
// It registers nothing and runs nothing at load. What it reads of the hive is
// reached through IoC by key, so the kit needs nothing but core.

import { EffectBus, SignatureService, mayRunBee } from '@hypercomb/core'
import {
  DECOR_MODULE_LIMIT_MS, decorRole, isDecorModule,
  type DecorArtifact, type DecorModuleRefusal, type DecorProps, type DecorRegistry, type DecorRole,
  type DecorSettingsRead, type DecorSettingsReader,
} from '../decor.js'
import { decorSettings } from '../settings/decor-settings.js'

// ── what may run, and running it ──────────────────────────────────────

/** Why the module a tile names does not stand: before it ran (`held`,
 *  `unknown`, `bee`), or after (`failed`, `nothing`, `mismatch`). */
export type TraitCodeRefusal = 'unknown' | 'held' | 'bee' | DecorModuleRefusal

/**
 * THE MARK OF AN ARTIFACT MODULE: a line of its own among the comment lines
 * its bytes begin with (`TRAIT_CODE_MARK_LINES` of them at most), written by
 * whatever builds it (a banner). It tells an artifact module from every other
 * bee in the pool, none of which carries it, so naming an ordinary bee on a
 * tile never runs that bee again. It is not a permission: the pool and the
 * brood decide what may run, and the mark only says what kind of code it is.
 */
export const TRAIT_CODE_MARK = '// decor-module'
/** How many comment lines at the start of a module are looked through for
 *  the mark (a build heads a module with its source path, then the banner). */
export const TRAIT_CODE_MARK_LINES = 8

/** Whether a module's bytes carry the mark among the comment lines they
 *  begin with. Reads at most the first kilobyte; never runs anything. */
export function traitCodeMarked(bytes: Uint8Array): boolean {
  let head = ''
  try { head = new TextDecoder('utf-8').decode(bytes.subarray(0, 1024)) } catch { return false }
  const lines = head.replace(/^﻿/, '').split('\n').map(line => line.replace(/\r$/, '').trim())
  for (const line of lines.slice(0, TRAIT_CODE_MARK_LINES)) {
    if (line === TRAIT_CODE_MARK) return true
    if (line && !line.startsWith('//')) return false
  }
  return false
}

/** What the hive is asked, each by its own door. */
export interface TraitCodeServices {
  /** Whether the participant lets this code run (core `mayRunBee`): a
   *  signature the brood has no record of may, one it holds or refused may
   *  not. Asked first, so held code's bytes are not even read. */
  mayRun(module: string): Promise<boolean>
  /** The module's bytes from the hive's own bees pool; null when they are
   *  not there. */
  bytes(module: string): Promise<Uint8Array | null>
  /** Whether the hive's own loader already runs this signature as one of its
   *  bees, or tried to: such code is never run a second time here. */
  running(module: string): boolean
  /** Settles once the hive's own bees have arrived, or after a while: a
   *  module is not heard while the package's artifacts still offer
   *  themselves. */
  settled(): Promise<void>
  /** Run the module, by the hive's own evaluator: settles when its
   *  evaluation does. */
  evaluate(module: string, bytes: Uint8Array): Promise<unknown>
}

type StoreShape = {
  getBeeBytes?(signature: string): Promise<Uint8Array | null>
  getBee?(signature: string, buffer: ArrayBuffer): Promise<unknown>
}

type LoaderShape = {
  resolveBySignature?(signature: string): unknown
  readonly failedBees?: ReadonlyMap<string, unknown>
}

const STORE_KEY = '@hypercomb.social/Store'
const LOADER_KEY = '@hypercomb.social/ScriptPreloader'
const service = <T,>(key: string): T | undefined =>
  (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined

/** The bytes exactly, as a buffer of their own. */
const exactly = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** How long a module waits, at most, for the hive's bees to arrive (as the
 *  history service and the visit door wait for `loader:bees-done`). */
export const TRAIT_CODE_SETTLE_MS = 10_000

/** The hive's bees, arrived: once a page. */
let beesArrived: Promise<void> | null = null

/** The hive's own doors: the brood, the bees pool, the loader, the store's
 *  evaluator. */
export const HIVE_TRAIT_CODE_SERVICES: TraitCodeServices = {
  mayRun: module => mayRunBee(module),
  bytes: async module => {
    const store = service<StoreShape>(STORE_KEY)
    return store?.getBeeBytes ? await store.getBeeBytes(module) : null
  },
  running: module => {
    const loader = service<LoaderShape>(LOADER_KEY)
    return !!loader?.resolveBySignature?.(module) || !!loader?.failedBees?.has?.(module)
  },
  settled: () => {
    // No loader, no bees arriving through it.
    if (!service<LoaderShape>(LOADER_KEY)) return Promise.resolve()
    return beesArrived ??= new Promise<void>(resolve => {
      const timer = setTimeout(() => { stop(); resolve() }, TRAIT_CODE_SETTLE_MS)
      // `once`: the effect replays at once where it has already been said.
      const stop = EffectBus.once('loader:bees-done', () => { clearTimeout(timer); resolve() })
    })
  },
  evaluate: async (module, bytes) => {
    const store = service<StoreShape>(STORE_KEY)
    if (!store?.getBee) throw new Error('the hive has no evaluator to run it with')
    await store.getBee(module, exactly(bytes))
  },
}

/** How long a module has to run before it is given up on. */
export const TRAIT_CODE_LIMIT_MS = DECOR_MODULE_LIMIT_MS

export interface TraitCodeOptions {
  /** Milliseconds a module has to run. Left out, `TRAIT_CODE_LIMIT_MS`. */
  readonly limit?: number
  /** Milliseconds, at most, a module is heard after it began (the
   *  registry's `DECOR_MODULE_HEARING_MS` where left out). */
  readonly hearing?: number
}

/** What bringing a tile's module answered. */
export type TraitCodeBrought =
  | { readonly ok: true; readonly artifact: DecorArtifact }
  | { readonly ok: false; readonly why: TraitCodeRefusal }

/**
 * BRINGS THE MODULE A TILE NAMES, only where the hive would run it. One
 * instance serves every scene. Never throws.
 */
export class TraitCode {
  readonly #services: TraitCodeServices
  readonly #limit: number
  readonly #hearing: number | undefined

  constructor(services: TraitCodeServices = HIVE_TRAIT_CODE_SERVICES, options: TraitCodeOptions = {}) {
    this.#services = services
    const positive = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0
    this.#limit = positive(options.limit) ? options.limit : TRAIT_CODE_LIMIT_MS
    this.#hearing = positive(options.hearing) ? options.hearing : undefined
  }

  /** The artifact `module` offers for `word`, in `role`; or why not. */
  async bring(registry: Pick<DecorRegistry, 'module'>, module: string, word: string, role: DecorRole): Promise<TraitCodeBrought> {
    if (!isDecorModule(module)) return { ok: false, why: 'unknown' }
    let may = false
    try { may = await this.#services.mayRun(module) === true } catch { may = false }
    if (!may) return { ok: false, why: 'held' }
    let bytes: Uint8Array | null = null
    try { bytes = await this.#services.bytes(module) } catch { bytes = null }
    if (!bytes?.byteLength || !(await this.#same(module, bytes))) return { ok: false, why: 'unknown' }
    // One of the hive's own bees, never an artifact module: not run again.
    if (!traitCodeMarked(bytes) || this.#running(module)) return { ok: false, why: 'bee' }
    // Not heard while the package's artifacts are still offering themselves.
    try { await this.#services.settled() } catch { /* waited as long as could be */ }
    const found = bytes
    const limits = this.#hearing === undefined ? { limit: this.#limit } : { limit: this.#limit, hearing: this.#hearing }
    try {
      const answer = await registry.module(module, word, role, () => this.#services.evaluate(module, found), limits)
      return answer.artifact ? { ok: true, artifact: answer.artifact } : { ok: false, why: answer.why }
    } catch {
      return { ok: false, why: 'failed' }
    }
  }

  /** The bytes are the signature's: whatever read them, they are checked. */
  async #same(module: string, bytes: Uint8Array): Promise<boolean> {
    try { return await SignatureService.sign(exactly(bytes)) === module } catch { return false }
  }

  /** Whether the hive's loader already runs it; a loader that cannot be
   *  asked is read as one that does (nothing runs twice by doubt). */
  #running(module: string): boolean {
    try { return this.#services.running(module) === true } catch { return true }
  }
}

// ── what stands for a word on a tile ──────────────────────────────────

/** A word on a tile, resolved: what stands, and what it is shown with. */
export interface TraitResolved {
  /** What stands: the artifact of the module the tile names where it was
   *  brought, the package's own otherwise. */
  readonly artifact: DecorArtifact
  /** The tile's own version of it, read against `artifact`'s own schema;
   *  its defaults where the tile carries none. */
  readonly props: DecorProps
  /** The module that stands, where one does. */
  readonly module?: string
  /** The module the tile names, whether or not it stands. */
  readonly named?: string
  /** Why the module the tile names does not stand. */
  readonly why?: TraitCodeRefusal
}

export interface TraitResolveServices {
  /** The tile's settings, read as the scene reads them. */
  readonly settings: DecorSettingsReader
  /** The module the tile names, brought where it may run. */
  readonly code: Pick<TraitCode, 'bring'>
}

/** The one loader the hive's scenes share. */
export const traitCode = new TraitCode()

/** The hive's own: the settings reader and the loader every scene shares. */
export const HIVE_TRAIT_RESOLVE: TraitResolveServices = { settings: decorSettings, code: traitCode }

/** The tile's settings for an artifact; its defaults where they cannot be
 *  read (a reader that throws is read as one that found nothing). */
async function settingsOf(settings: DecorSettingsReader, at: readonly string[], artifact: DecorArtifact): Promise<DecorSettingsRead> {
  try { return await settings.read(at, artifact) } catch { return { props: {}, refused: [], has: false } }
}

/**
 * WHAT STANDS FOR A WORD ON THE TILE AT `at`: the module the filling tile
 * names, where it is admitted and offers the word in its place; else the
 * package's artifact (`fallback`, what the registry brought for the word).
 * Each is shown with the tile's own version, read against its own schema.
 * Never throws.
 */
export async function resolveTraitCode(
  registry: Pick<DecorRegistry, 'module'> | null | undefined,
  fallback: DecorArtifact,
  at: readonly string[],
  services: TraitResolveServices = HIVE_TRAIT_RESOLVE,
): Promise<TraitResolved> {
  const own = await settingsOf(services.settings, at, fallback)
  const named = own.module
  if (!named || !isDecorModule(named)) return { artifact: fallback, props: own.props }
  let brought: TraitCodeBrought
  try {
    brought = registry ? await services.code.bring(registry, named, fallback.name, decorRole(fallback)) : { ok: false, why: 'unknown' }
  } catch {
    brought = { ok: false, why: 'failed' }
  }
  if (!brought.ok) return { artifact: fallback, props: own.props, named, why: brought.why }
  // The same tile, read again against the module's own schema.
  const swapped = await settingsOf(services.settings, at, brought.artifact)
  return { artifact: brought.artifact, props: swapped.props, module: named, named }
}

// ── saying it ─────────────────────────────────────────────────────────

/** The key each refusal is said by, in this directory's words. */
export const TRAIT_CODE_KEYS: Readonly<Record<TraitCodeRefusal, string>> = Object.freeze({
  unknown: 'journal.trait-code.unknown',
  held: 'journal.trait-code.held',
  bee: 'journal.trait-code.bee',
  failed: 'journal.trait-code.failed',
  nothing: 'journal.trait-code.nothing',
  mismatch: 'journal.trait-code.mismatch',
})

/** How much of a signature a notice shows: enough to tell it apart by eye.
 *  It is never offered as something to type: the brood today reads a key
 *  that begins with digits as a row number, so a held notice points at the
 *  brood, where the code is accepted by its row. */
export const TRAIT_CODE_SHOWN = 8

/** What to say when the module a tile names does not stand, as a key and
 *  the values of its `{tokens}`; null when there is nothing to say. */
export function traitCodeSaying(
  word: string,
  resolved: Pick<TraitResolved, 'named' | 'why'>,
): { readonly key: string; readonly params: Readonly<Record<string, string>> } | null {
  if (!resolved.named || !resolved.why) return null
  return { key: TRAIT_CODE_KEYS[resolved.why], params: { word, code: resolved.named.slice(0, TRAIT_CODE_SHOWN) } }
}
