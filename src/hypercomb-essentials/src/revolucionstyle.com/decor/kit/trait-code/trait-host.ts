// revolucionstyle.com/decor/kit/trait-code/trait-host.ts
//
// THE TRAIT, HOSTED: SWAP THE TILE'S CODE AND THE TRAIT REPAINTS IN PLACE
// (W2-00, D-38).
//
// What a frame is handed for a word is the word's artifact as it stands on
// the tile (trait-code.ts `resolveTraitCode`): the module the filling tile names
// where it is admitted, the package's own otherwise, with the tile's own
// version of it. A frame makes it and keeps it; it never learns where it
// came from. So that changing the code a tile names repaints that one trait
// and nothing else, the frame is handed a HOSTED artifact:
//
//   - it answers to the same word, in the same role, and says what the
//     artifact standing now says (its label, its hint, its aspect, its
//     schema, its still), asked each time;
//   - what it makes is a holder: a node of its own with the standing
//     artifact's node inside, whose size, rest, page, acts and words
//     (`spoken`) are the standing one's, read each time, which says what it
//     shows (`showing`), and which hands on every notice, press, word and set;
//   - while anything it made is alive it listens for the tile changing (a
//     commit, the head moving, a decoration given or taken). It resolves the
//     word again, and where other code now stands it makes the new artifact,
//     hands it what the old one had been told (its words, hovered, carried),
//     and lets the old one go; where only the settings changed it `set`s
//     them. A frame reads the size each step, so it follows. Removing the
//     signature from the tile brings the package's artifact back the same
//     way.
//
// A frame that hands its own props to `make` (a picker showing one cigar
// among many) keeps them: the tile's settings then never override them, and
// a swap checks them against the new artifact's schema.
//
// Nothing here throws at a frame, registers anything, or runs at load.

import type * as P from '@pixi/3d'
import { EffectBus } from '@hypercomb/core'
import { journalWord } from '../../../journal/words/journal-words.js'
import {
  decorProps, decorRole,
  type DecorArtifact, type DecorAsk, type DecorContext, type DecorInstance, type DecorProps, type DecorRegistry,
} from '../decor.js'
import { resolveTraitCode, traitCodeSaying, type TraitResolved } from './trait-code.js'
import { en as ENGLISH } from './words/words.json'

// ── what it asks of the hive ──────────────────────────────────────────

/** After these a tile may name other code or hold other settings: a commit
 *  (a marker written), its head moving (undo, redo, another tab), a
 *  decoration or a trait given or taken. */
export const TRAIT_HOST_WATCHED: readonly string[] = Object.freeze([
  'history:marker-wrote', 'history:head-changed', 'history:head-external', 'decorations:changed',
])

export interface TraitHostServices {
  /** What stands for the word on the tile (trait-code.ts `resolveTraitCode`). */
  resolve(registry: Pick<DecorRegistry, 'module'> | null, fallback: DecorArtifact, at: readonly string[]): Promise<TraitResolved>
  /** Be told when a tile may have changed. Answers the way to stop. */
  watch(change: () => void): () => void
  /** Say a quiet notice: a key of this directory's words and its values. */
  say(key: string, params: Readonly<Record<string, string>>): void
}

/** The icon the journal's notices wear. */
const ICON = 'local_fire_department'

/** A key's English, its `{tokens}` filled: what is said where no language
 *  service answers (a spec, a page with no hive). */
const english = (key: string, params: Readonly<Record<string, string>>): string =>
  ((ENGLISH as Record<string, string>)[key] ?? key).replace(/\{([A-Za-z0-9_]+)\}/g, (all, name: string) => params[name] ?? all)

/** The hive's own: the resolver, the effects a tile changes by, and the
 *  activity log the journal's quiet notices go to. */
export const HIVE_TRAIT_HOST_SERVICES: TraitHostServices = {
  resolve: (registry, fallback, at) => resolveTraitCode(registry, fallback, at),
  watch: change => {
    const stops = TRAIT_HOST_WATCHED.map(effect => EffectBus.on(effect, change))
    return () => { for (const stop of stops) stop() }
  },
  say: (key, params) => {
    const said = journalWord(key, { ...params })
    EffectBus.emit('activity:log', { message: said !== key ? said : english(key, params), icon: ICON })
  },
}

// ── hosting ───────────────────────────────────────────────────────────

const HOST = Symbol('trait-code.host')

/** The host behind a hosted artifact; undefined for any other artifact. */
export const traitHostOf = (artifact: DecorArtifact | null | undefined): TraitHost | undefined =>
  (artifact as unknown as Record<symbol, TraitHost | undefined> | null | undefined)?.[HOST]

/** The artifact that stands now behind a hosted one (whose schema its
 *  settings are kept against); any other artifact is its own. */
export const standingOf = (artifact: DecorArtifact): DecorArtifact => traitHostOf(artifact)?.resolved.artifact ?? artifact

const sameProps = (one: DecorProps, other: DecorProps): boolean => {
  const keys = Object.keys(one)
  return keys.length === Object.keys(other).length
    && keys.every(key => Object.prototype.hasOwnProperty.call(other, key) && Object.is(one[key], other[key]))
}

/** The props a holder makes its artifact with: the frame's own where it
 *  gave some (checked against this artifact's schema), the tile's otherwise. */
const propsFor = (resolved: TraitResolved, given: DecorProps | undefined): DecorProps =>
  given ? decorProps(resolved.artifact.schema, given).props : resolved.props

/**
 * HOSTS EACH WORD ON A TILE. One instance serves every scene; a notice is
 * said once a page for each word, module and reason.
 */
export class TraitHosting {
  readonly #services: TraitHostServices
  readonly #said = new Set<string>()

  constructor(services: TraitHostServices = HIVE_TRAIT_HOST_SERVICES) {
    this.#services = services
  }

  /** Host the word `fallback` answers to, on the tile at `at`: resolved now. */
  async host(registry: Pick<DecorRegistry, 'module'> | null, fallback: DecorArtifact, at: readonly string[]): Promise<TraitHost> {
    const place = [...at]
    const resolved = await this.resolve(registry, fallback, place)
    return new TraitHost(this, registry, fallback, place, resolved)
  }

  /** Each of them hosted, in the same order: what a frame is handed. */
  async hostAll(registry: Pick<DecorRegistry, 'module'> | null, artifacts: readonly DecorArtifact[], at: readonly string[]): Promise<DecorArtifact[]> {
    return Promise.all(artifacts.map(async artifact => (await this.host(registry, artifact, at)).artifact))
  }

  /** Resolve a word on a tile, and say once why the code it names does not
   *  stand, where it does not. Never throws. */
  async resolve(registry: Pick<DecorRegistry, 'module'> | null, fallback: DecorArtifact, at: readonly string[]): Promise<TraitResolved> {
    let resolved: TraitResolved
    try { resolved = await this.#services.resolve(registry, fallback, at) } catch { resolved = { artifact: fallback, props: {} } }
    const saying = traitCodeSaying(fallback.name, resolved)
    const once = `${fallback.name}\n${resolved.named}\n${resolved.why}`
    if (saying && !this.#said.has(once)) {
      this.#said.add(once)
      try { this.#services.say(saying.key, saying.params) } catch { /* a notice that cannot be said is not a failure */ }
    }
    return resolved
  }

  /** Be told when a tile may have changed. */
  watch(change: () => void): () => void {
    return this.#services.watch(change)
  }
}

/**
 * ONE WORD ON ONE TILE: the hosted artifact a frame is handed, what stands
 * behind it now, and everything it has made that is still alive.
 */
export class TraitHost {
  /** What the frame is handed. */
  readonly artifact: DecorArtifact
  readonly #hosting: TraitHosting
  readonly #registry: Pick<DecorRegistry, 'module'> | null
  readonly #fallback: DecorArtifact
  readonly #at: readonly string[]
  #resolved: TraitResolved
  readonly #live = new Set<Holder>()
  #unwatch: (() => void) | null = null
  /** Nothing was listening for a while: resolve again before trusting it. */
  #stale = false
  #queued = false
  #refreshing: Promise<boolean> = Promise.resolve(false)

  constructor(
    hosting: TraitHosting,
    registry: Pick<DecorRegistry, 'module'> | null,
    fallback: DecorArtifact,
    at: readonly string[],
    resolved: TraitResolved,
  ) {
    this.#hosting = hosting
    this.#registry = registry
    this.#fallback = fallback
    this.#at = at
    this.#resolved = resolved
    const standing = (): DecorArtifact => this.#resolved.artifact
    const hosted = {
      name: fallback.name,
      get label() { return standing().label },
      get labelKey() { return standing().labelKey },
      get hint() { return standing().hint },
      get hintKey() { return standing().hintKey },
      get aspect() { return standing().aspect },
      get role() { return decorRole(standing()) },
      get schema() { return standing().schema },
      get depth() { return standing().depth },
      get still() { return standing().still },
      make: (context: DecorContext, props?: DecorProps): DecorInstance => this.#make(context, props),
      [HOST]: this,
    }
    this.artifact = Object.freeze(hosted) as unknown as DecorArtifact
  }

  /** The word it hosts. */
  get word(): string {
    return this.#fallback.name
  }

  /** What stands for the word on the tile now, and what it is shown with. */
  get resolved(): TraitResolved {
    return this.#resolved
  }

  /** How many things it made are alive. */
  get live(): number {
    return this.#live.size
  }

  /** Resolve the word again and show what stands now in everything alive:
   *  other code is made and stood in place of the old, other settings are
   *  set. One at a time, in order. Answers whether anything changed. */
  refresh(): Promise<boolean> {
    const next = this.#refreshing.then(() => this.#refreshNow(), () => this.#refreshNow())
    this.#refreshing = next
    return next
  }

  async #refreshNow(): Promise<boolean> {
    const before = this.#resolved
    const now = await this.#hosting.resolve(this.#registry, this.#fallback, this.#at)
    this.#resolved = now
    const swapped = now.artifact !== before.artifact
    if (!swapped && sameProps(now.props, before.props)) return false
    for (const holder of [...this.#live]) holder.restand(now, swapped)
    return true
  }

  #make(context: DecorContext, given?: DecorProps): DecorInstance {
    const holder = new Holder(context, given, this.#resolved, gone => this.#let(gone))
    this.#live.add(holder)
    if (this.#live.size === 1) this.#listen()
    return holder
  }

  #let(holder: Holder): void {
    if (!this.#live.delete(holder) || this.#live.size) return
    const stop = this.#unwatch
    this.#unwatch = null
    this.#stale = true
    try { stop?.() } catch { /* already stopped */ }
  }

  #listen(): void {
    // A bus that hands a late listener the last of each effect does so while
    // it is being listened to: that is not the tile changing.
    let joining = true
    try { this.#unwatch = this.#hosting.watch(() => { if (!joining) this.#poke() }) } catch { this.#unwatch = null }
    joining = false
    if (this.#stale) { this.#stale = false; this.#poke() }
  }

  /** A burst of changes resolves once. */
  #poke(): void {
    if (this.#queued) return
    this.#queued = true
    setTimeout(() => { this.#queued = false; void this.refresh() }, 0)
  }
}

/** What a hosted artifact makes: the standing artifact's instance, held. */
class Holder implements DecorInstance {
  readonly node: P.Container3D
  #inner: DecorInstance
  #gone = false
  #said: { words: string; invitation: string | undefined } | null = null
  #hovered: boolean | null = null
  #carried: boolean | null = null
  /** The props the standing artifact was made with, and every set since. */
  #shown: DecorProps

  constructor(
    readonly context: DecorContext,
    readonly given: DecorProps | undefined,
    resolved: TraitResolved,
    readonly onGone: (holder: Holder) => void,
  ) {
    // Made first: an artifact that cannot be made leaves nothing behind, and
    // the frame leaves it out as it would any artifact that throws.
    this.#shown = propsFor(resolved, given)
    this.#inner = resolved.artifact.make(context, this.#shown as never)
    this.node = new context.p3d.Container3D()
    this.node.addChild(this.#inner.node)
  }

  get extent(): DecorInstance['extent'] { return this.#inner.extent }
  get rest(): DecorInstance['rest'] { return this.#inner.rest }
  get portable(): boolean | undefined { return this.#inner.portable }
  get page(): DecorInstance['page'] { return this.#inner.page }
  get acts(): DecorInstance['acts'] { return this.#inner.acts }
  get spoken(): DecorInstance['spoken'] { return this.#inner.spoken }
  /** Where the entry's words show on it (D-57): the standing artifact's own. */
  get places(): DecorInstance['places'] { return this.#inner.places }
  /** Its own measure, where the standing artifact tells one (a thing with a length), as it stands now: passed on as its places are, so a frame that lays it by its measure reads it through this holder as it would off the artifact (kit/progressive.ts passes it on the same way). */
  get measure(): unknown { return (this.#inner as { readonly measure?: unknown }).measure }
  /** What the standing artifact says it shows, else what it was made with
   *  and set to since (contract version 4). */
  get showing(): DecorProps { return this.#inner.showing ?? this.#shown }

  update(seconds: number, time: number): void {
    if (!this.#gone) this.#inner.update(seconds, time)
  }

  /** A press on the holder's own wrapper (a press by name, with no pointer)
   *  is a press on the whole standing artifact: it is handed the artifact's
   *  own node, so its whole-press branch answers. */
  tap(part: P.Container3D): DecorAsk | void {
    if (this.#gone) return undefined
    return this.#inner.tap?.(part === this.node ? this.#inner.node : part)
  }

  /** The seats the standing artifact offers (contract version 5): read
   *  through, so a hosted holder is seen to offer them. */
  get seats(): DecorInstance['seats'] { return this.#gone ? undefined : this.#inner.seats }

  seated(seat: string, guest: string | null): void {
    if (!this.#gone) this.#inner.seated?.(seat, guest)
  }

  tapSeat(seat: string): DecorAsk | void {
    return this.#gone ? undefined : this.#inner.tapSeat?.(seat)
  }

  hovered(on: boolean): void {
    this.#hovered = on
    if (!this.#gone) this.#inner.hovered?.(on)
  }

  carried(on: boolean): void {
    this.#carried = on
    if (!this.#gone) this.#inner.carried?.(on)
  }

  write(words: string, invitation?: string): void {
    this.#said = { words, invitation: invitation ?? this.#said?.invitation }
    if (!this.#gone) this.#inner.write?.(words, invitation)
  }

  set(props: Partial<DecorProps>): void {
    if (this.#gone) return
    this.#shown = { ...this.#shown, ...props } as DecorProps
    this.#inner.set?.(props as never)
  }

  /** The tile changed: show what stands now. Other code is made and stood
   *  in place of the old, which is let go; where it cannot be made, the old
   *  one stays. The same code is only set. */
  restand(resolved: TraitResolved, swapped: boolean): void {
    if (this.#gone) return
    if (!swapped) {
      if (!this.given) {
        this.#shown = resolved.props
        this.#inner.set?.(resolved.props as never)
      }
      return
    }
    let next: DecorInstance
    try {
      next = resolved.artifact.make(this.context, propsFor(resolved, this.given) as never)
    } catch (error) {
      console.warn(`[trait-code] ${resolved.artifact.name} could not be made; what stood stays:`, error)
      return
    }
    const old = this.#inner
    this.#inner = next
    this.#shown = propsFor(resolved, this.given)
    this.node.addChild(next.node)
    if (this.#said) next.write?.(this.#said.words, this.#said.invitation)
    if (this.#hovered !== null) next.hovered?.(this.#hovered)
    if (this.#carried !== null) next.carried?.(this.#carried)
    try {
      old.dispose()
    } catch (error) {
      console.warn('[trait-code] what stood did not let go cleanly:', error)
    } finally {
      if (old.node.parent === this.node) this.node.removeChild(old.node)
    }
  }

  dispose(): void {
    if (this.#gone) return
    this.#gone = true
    const inner = this.#inner
    try {
      inner.dispose()
    } finally {
      if (inner.node.parent === this.node) this.node.removeChild(inner.node)
      try { this.node.destroy({ children: true }) } catch { /* already gone */ }
      this.onGone(this)
    }
  }
}

/** The one hosting the hive's scenes share. */
export const traitHosting = new TraitHosting()
