// sharing/package-switch.ts
//
// THE ONE PACKAGE SWITCH. A package path goes on or off here, whoever asks:
// the hosts desk's bulb and menu, and any program's own view of its packages
// (the game's look reaches it through IoC at `PACKAGE_SWITCH_IOC_KEY`, never
// by import). There is no second switchboard and no second record: the off set
// lives in the install port, and this is the one door that flips it.
//
// A dependency (atomic-modules-plan.md): it registers nothing. The hosts bee
// registers one instance and lets it go when the bee is disposed.
//
// What it will not do: take a package that does not run here (that is a pick
// from a host, which the desk does with its own gate and its own restart), and
// reload the page. A switch the running hive cannot take while it runs comes
// back `live: false`, and the caller says "after a restart" and offers one.

import {
  EffectBus,
  I18N_IOC_KEY,
  INSTALL_IOC_KEY,
  type I18nProvider,
  type InstallNode,
  type InstallProvider,
} from '@hypercomb/core'
import { PACKAGE_WAY_BACK_WORDS } from '../commands/word-enablement.js'
import { bareBeeSig, beeDocsOf, type BeeDoc } from './bee-meta.js'

export const PACKAGE_SWITCH_IOC_KEY = '@diamondcoreprocessor.com/PackageSwitch'

export interface PackageSwitchOutcome {
  /** The off set was changed and the record rewritten. */
  readonly ok: boolean
  /** The running hive took it at once; false means a restart applies it. */
  readonly live: boolean
  /** Why nothing changed; null when it did. */
  readonly reason: string | null
}

const ioc = <T,>(key: string): T | undefined =>
  (window as { ioc?: { get?: (k: string) => unknown } }).ioc?.get?.(key) as T | undefined

/** A caption, or its plain-English stand-in — the desk's own rule, so the two say one thing. */
const t = (key: string, fallback: string, params?: Record<string, string | number>): string => {
  const fill = (text: string): string =>
    params ? text.replace(/\{(\w+)\}/g, (whole, name) => String(params[name] ?? whole)) : text
  try {
    const text = ioc<I18nProvider>(I18N_IOC_KEY)?.t?.(key, params)
    return text && text !== key && !text.startsWith(`${key}.`) ? text : fill(fallback)
  } catch { return fill(fallback) }
}

const parentOf = (path: string): string =>
  path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''

const within = (path: string, ancestor: string): boolean =>
  ancestor === '' || path === ancestor || path.startsWith(`${ancestor}/`)

/** The nearest branch ABOVE a path that is off, or `''`. */
export const offAbove = (path: string, off: ReadonlySet<string>): string => {
  for (let at = parentOf(path); at; at = parentOf(at)) if (off.has(at)) return at
  return ''
}

/**
 * THE WAY BACK (documentation/beehaviors-and-packages.md). The way-back words a
 * package's bees answer, read from the docs of its own layer and of every layer
 * beneath it, because a path switched off takes everything under it. `unread`
 * lists the layers whose docs are not read yet: until they are, nobody can say
 * the path is safe to switch off.
 */
export const wayBackBeneath = (
  path: string,
  nodes: readonly InstallNode[],
  docsOf: (layer: string) => ReadonlyMap<string, BeeDoc> | undefined,
  words: ReadonlySet<string> = PACKAGE_WAY_BACK_WORDS,
): { words: string[]; unread: string[] } => {
  const found = new Set<string>()
  const unread: string[] = []
  for (const node of nodes) {
    if (!path || !within(node.path, path) || node.bees.length === 0) continue
    const docs = docsOf(node.layerSig)
    if (!docs) { unread.push(node.layerSig); continue }
    for (const bee of node.bees) {
      const doc = docs.get(bareBeeSig(bee))
      if (!doc) continue
      for (const word of [doc.command, ...doc.aliases]) {
        const folded = word.trim().toLowerCase()
        if (words.has(folded)) found.add(folded)
      }
    }
  }
  return { words: [...found].sort(), unread }
}

/** What the switch rule reads about one path. */
export interface SwitchFacts {
  readonly path: string
  /** The shell runs its working tree: nothing turns on or off here. */
  readonly fromSource: boolean
  readonly off: ReadonlySet<string>
  /** The way-back words beneath the path while it is on (empty when it is off). */
  readonly wayBack: { readonly words: readonly string[]; readonly unread: readonly string[] }
  /** Another switch is under way. */
  readonly busy: boolean
  /** The package this hive runs; null when nothing is installed. */
  readonly trunk: string | null
  /** The path runs here (its layer is held). */
  readonly held: boolean
  /** What to say of a path that does not run here; `''` when the caller takes it from a host itself. */
  readonly notHeld: string
}

/** THE RULE, one for every door: null when the path can be switched now,
 *  else the sentence why not, in this order — runs from source, a parent is
 *  off, it carries the way back, busy, no trunk, only a host carries it. */
export const switchRefusal = (facts: SwitchFacts): string | null => {
  if (facts.fromSource) return t('hosts.from-source', 'This shell loads its packages from source, so turning them on or off and picking revisions happens on a hive.')
  const above = offAbove(facts.path, facts.off)
  if (above) return t('hosts.blocked', 'Turn on {name} first', { name: above })
  if (facts.wayBack.words.length) return t('hosts.way-back', '{name} carries the way back ({words}), so it stays on', { name: facts.path, words: facts.wayBack.words.join(', ') })
  if (facts.wayBack.unread.length) return t('hosts.way-back-reading', 'Reading what {name} carries…', { name: facts.path })
  if (facts.busy) return t('packages.switch-busy', 'Another package is switching; try again in a moment')
  if (!facts.trunk) return t('packages.switch-no-trunk', 'Nothing is installed here, so there is nothing to switch')
  if (!facts.held && facts.notHeld) return facts.notHeld
  return null
}

/** How many layer docs are kept; a layer is immutable, so a kept one is never stale. */
const DOCS_KEPT = 300

export class PackageSwitch {

  #busy = false
  #refusal = ''
  #docs = new Map<string, ReadonlyMap<string, BeeDoc>>()

  /** A switch is under way: every other door waits for it. */
  get busy(): boolean { return this.#busy }

  /** Why the running hive would not take the last switch (the preloader's
   *  word: 'holds', 'bundles', 'element'), for a restart to say; '' otherwise. */
  get refusal(): string { return this.#refusal }

  /** Null when the path can be switched here now; else the sentence why not
   *  (runs from source, a parent is off, it carries the way back, busy, no trunk, only a host carries it). */
  async switchable(path: string): Promise<string | null> {
    return switchRefusal(await this.#facts(path, this.#busy))
  }

  /** Flips the path in the off set through the install port, applies, puts the set back when
   *  apply fails, tries ScriptPreloader.recompose(), emits packages:changed and activity:log.
   *  One at a time. Never reloads: live false means a restart applies it. */
  async toggle(path: string): Promise<PackageSwitchOutcome> {
    if (this.#busy) return { ok: false, live: false, reason: switchRefusal(await this.#facts(path, true)) }
    this.#busy = true
    try {
      const facts = await this.#facts(path, false)
      const reason = switchRefusal(facts)
      const install = ioc<InstallProvider>(INSTALL_IOC_KEY)
      if (reason !== null || !install) return { ok: false, live: false, reason: reason ?? t('packages.switch-no-trunk', 'Nothing is installed here, so there is nothing to switch') }
      const before = new Set(install.offUnits())
      const goingOff = !before.has(path)
      const off = new Set(before)
      if (goingOff) off.add(path); else off.delete(path)
      let applied = false
      try {
        install.setOffUnits(off)
        applied = await install.applyUnits()
      } catch { applied = false }
      if (!applied) {
        install.setOffUnits(before)
        return { ok: false, live: false, reason: t('hosts.not-held', 'what runs here could not be read back, so nothing changed') }
      }
      const live = await this.#recompose()
      EffectBus.emit('packages:changed', { off: [...install.offUnits()] })
      EffectBus.emit('activity:log', { message: live
        ? goingOff
          ? t('packages.turned-off', '{name} is off', { name: path })
          : t('packages.turned-on', '{name} is on', { name: path })
        : goingOff
          ? t('packages.off-after-restart', '{name} goes off after a restart', { name: path })
          : t('packages.on-after-restart', '{name} comes on after a restart', { name: path }) })
      return { ok: true, live, reason: null }
    } finally {
      this.#busy = false
    }
  }

  /** The running hive matches the rewritten record, or says why it cannot. */
  async #recompose(): Promise<boolean> {
    const preloader = ioc<{ recompose?: () => Promise<boolean>; refusal?: string }>('@hypercomb.social/ScriptPreloader')
    this.#refusal = ''
    try {
      if ((await preloader?.recompose?.()) === true) return true
      this.#refusal = String(preloader?.refusal ?? '')
      return false
    } catch { return false }
  }

  /** What the rule reads, from the install port and the layers' docs. */
  async #facts(path: string, busy: boolean): Promise<SwitchFacts> {
    const install = ioc<InstallProvider>(INSTALL_IOC_KEY)
    const nothing = { words: [], unread: [] }
    // The dev shell registers its source catalog: its modules are its working tree.
    const fromSource = !!ioc('@hypercomb.social/DevSourceCatalog')
    const off: ReadonlySet<string> = install?.offUnits() ?? new Set()
    if (fromSource || !install) return { path, fromSource, off, wayBack: nothing, busy, trunk: null, held: false, notHeld: '' }
    const recursive = typeof install.selection === 'function' && typeof install.pick === 'function'
    let trunk: string | null = null
    let nodes: readonly InstallNode[] = []
    try {
      if (recursive) {
        const selection = await install.selection()
        trunk = selection.trunk
        nodes = selection.nodes
      } else {
        trunk = install.installedSig()
        nodes = trunk ? await install.nodesOf(trunk, []) : []
      }
    } catch { /* unreadable: no trunk, nothing switches */ }
    const held = nodes.some(node => node.path === path)
    const on = held && !off.has(path) && !offAbove(path, off)
    let wayBack: SwitchFacts['wayBack'] = nothing
    if (on) {
      const layers = nodes.filter(node => node.bees.length > 0 && within(node.path, path)).map(node => node.layerSig)
      const read = new Map(await Promise.all(layers.map(async layer => [layer, await this.#readDocs(layer)] as const)))
      wayBack = wayBackBeneath(path, nodes, layer => read.get(layer))
    }
    const notHeld = t('packages.switch-only-host', 'Only a host carries {name}: take it on the hosts desk', { name: path })
    return { path, fromSource, off, wayBack, busy, trunk, held, notHeld }
  }

  /** A layer's bee docs, read once from what is held here or else from a host. A layer
   *  nobody has reads as no docs, as the desk reads it, and is asked again next time. */
  async #readDocs(layer: string): Promise<ReadonlyMap<string, BeeDoc>> {
    const kept = this.#docs.get(layer)
    if (kept) return kept
    let docs: ReadonlyMap<string, BeeDoc> = new Map()
    try {
      const store = ioc<{ getResource?(sig: string): Promise<Blob | null>; getResourceLocal?(sig: string): Promise<Blob | null> }>('@hypercomb.social/Store')
      const blob = (await store?.getResourceLocal?.(layer)) ?? (await store?.getResource?.(layer))
      if (blob) docs = beeDocsOf(await blob.text())
    } catch { /* no docs: nothing is said of this layer */ }
    if (!docs.size) return docs
    this.#docs.set(layer, docs)
    if (this.#docs.size > DOCS_KEPT) this.#docs.delete(this.#docs.keys().next().value as string)
    return docs
  }
}
