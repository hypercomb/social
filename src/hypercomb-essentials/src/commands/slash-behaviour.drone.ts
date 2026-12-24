// ui/slash-behaviour/slash-behaviour.drone.ts
import {
  EffectBus, get, hypercomb, I18N_IOC_KEY, type I18nProvider,
  registerCommandRoot, commandRoot, type CommandObject, type CommandMember, type KeyMapLayer,
} from '@hypercomb/core'
import { ReceiptBuilder, describeReceipt } from '../assistant/receipt.js'
import { BREAK_APART_SKIP_LABELS } from '../assistant/reshape.js'
import type { SlashBehaviour, SlashBehaviourMatch, SlashBehaviourProvider } from './slash-behaviour.provider.js'
import { readNamedTarget } from './named-target.js'
import { readAccentTarget } from './accent-target.js'
import { UtteranceReader } from './utterance/utterance-reader.js'
import {
  DEFAULT_HINT_PLACE, HINT_PLACE, HINT_PLACE_WORDS, hintPlaceOf, keepHintPlace, otherHintPlace, type HintPlace,
} from '../presentation/tiles/hint-place.js'
import { gameWords, isWordDark, sayWordDark } from './word-enablement.js'
import { ENABLEMENT_CHANGED } from '../sharing/behavior-enablement.js'

/** One word of the census, as Beehaviors lists it (word-enablement.ts). */
export type WordCensusEntry = {
  readonly word: string
  readonly description: string
  readonly namespace?: string
  readonly dark: boolean
  /** Concealed from the palette on purpose (typed in full). Still a word,
   *  still switchable — the roster is where words are managed. */
  readonly hidden: boolean
}

/** Participant-local lens: whether the prototypes filter is open. Read live
 *  on every presentation so `/prototypes` takes effect on the next keystroke
 *  with no event plumbing. */
export const PROTOTYPES_SHOWN_KEY = 'hc:prototypes-shown'

const prototypesShown = (): boolean => {
  try { return localStorage.getItem(PROTOTYPES_SHOWN_KEY) === 'on' } catch { return false }
}

export class SlashBehaviourDrone extends EventTarget {
  #providers: SlashBehaviourProvider[] = []
  /** Sorted by priority on the next read, not on every add: boot adds a
   *  provider per queen, and one sort after the batch is all that is owed. */
  #sorted = true

  /** THE CENSUS VERSION. Bumped when a provider comes or goes, and when the
   *  census changes shape from outside (a locale, a catalog, a given alias —
   *  see the subscriptions at the foot of this file). Everything derived from
   *  the providers — the name set, each behaviour's names, the entries the
   *  utterance reader reads — is computed once per version, never per queen
   *  at boot or per keystroke at the command line. */
  #version = 0
  get version(): number { return this.#version }

  /** Say the census changed for a reason the registry cannot see. */
  invalidate(): void { this.#version++ }

  /** THE DARK SET — the canonical names whose light is out, once per census
   *  version (a roster flip bumps it, see the foot of this file). A game's
   *  word is never in it: the game's own row is that word's switch, and its
   *  queen refuses for itself. */
  #darkVersion = -1
  #darkHeld = new Set<string>()
  #isDark(behaviour: SlashBehaviour): boolean {
    if (this.#darkVersion !== this.#version) {
      const games = gameWords()
      const dark = new Set<string>()
      for (const provider of this.#ordered()) {
        for (const held of provider.behaviours) {
          const word = held.name.toLowerCase().trim()
          if (!word || games.has(word)) continue
          if (isWordDark(word, held.namespace)) dark.add(word)
        }
      }
      this.#darkHeld = dark
      this.#darkVersion = this.#version
    }
    return this.#darkHeld.has(behaviour.name.toLowerCase().trim())
  }

  /** EVERY WORD, for Beehaviors — the primary name of each behaviour once
   *  (the first provider wins, as it does at the door), dark ones included,
   *  because the roster is where a dark word comes back. A concealed
   *  prototype stays concealed here as everywhere; a game's word is the
   *  game's row and is left to it. */
  wordCensus(): WordCensusEntry[] {
    const games = gameWords()
    const seen = new Set<string>()
    const out: WordCensusEntry[] = []
    for (const provider of this.#ordered()) {
      for (const behaviour of provider.behaviours) {
        const word = behaviour.name.toLowerCase().trim()
        if (!word || seen.has(word)) continue
        seen.add(word)
        if (games.has(word)) continue
        if (behaviour.prototype && !prototypesShown()) continue
        out.push({
          word,
          description: this.#localize(behaviour).description,
          ...(behaviour.namespace ? { namespace: behaviour.namespace } : {}),
          dark: this.#isDark(behaviour),
          hidden: behaviour.hidden === true,
        })
      }
    }
    return out
  }

  #ordered(): readonly SlashBehaviourProvider[] {
    if (!this.#sorted) {
      this.#providers.sort((a, b) => b.priority - a.priority)
      this.#sorted = true
    }
    return this.#providers
  }

  addProvider(provider: SlashBehaviourProvider): void {
    this.#providers.push(provider)
    this.#sorted = false
    this.#version++
  }

  /** A stand-in leaves when the one it stood in for arrives (a sleeping
   *  queen's provider, replaced by her own when she wakes). */
  removeProvider(provider: SlashBehaviourProvider): void {
    this.#providers = this.#providers.filter(held => held !== provider)
    this.#version++
  }

  /**
   * PARTICIPANT-GIVEN names for a behaviour — the other half of the "one
   * name in code" doctrine. Queens carry theirs on the instance already
   * (ParticipantAliases rewrites `queen.aliases` in place, and the auto-wrap
   * captured that same array), so this fold is what reaches the MANUAL
   * providers no queen stands behind. Read live on every walk: a name given
   * in the aliases window works on the very next keystroke.
   */
  #given(command: string): readonly string[] {
    const held = get('@diamondcoreprocessor.com/ParticipantAliases') as
      { aliasesFor?: (command: string) => readonly string[] } | undefined
    return held?.aliasesFor?.(command) ?? []
  }

  /** Every name that reaches `behaviour`: canonical first, then declared-seam
   *  and participant-given names, deduped (queens hold the given ones on the
   *  seam already, so the two sources overlap on purpose). Held per census
   *  version: `aliases:changed` bumps it, so a name given in the aliases
   *  window still works on the very next keystroke. */
  #namesVersion = -1
  #namesHeld = new Map<SlashBehaviour, string[]>()
  #names(behaviour: SlashBehaviour): string[] {
    if (this.#namesVersion !== this.#version) {
      this.#namesHeld = new Map()
      this.#namesVersion = this.#version
    }
    let names = this.#namesHeld.get(behaviour)
    if (names) return names
    names = [behaviour.name, ...(behaviour.aliases ?? [])]
    for (const name of this.#given(behaviour.name)) {
      if (!names.includes(name)) names.push(name)
    }
    this.#namesHeld.set(behaviour, names)
    return names
  }

  /** Every name any provider answers to — one set per census version. */
  #allNamesVersion = -1
  #allNames = new Set<string>()
  #everyName(): ReadonlySet<string> {
    if (this.#allNamesVersion !== this.#version) {
      const names = new Set<string>()
      for (const provider of this.#ordered()) {
        for (const behaviour of provider.behaviours) {
          for (const name of this.#names(behaviour)) names.add(name)
        }
      }
      this.#allNames = names
      this.#allNamesVersion = this.#version
    }
    return this.#allNames
  }

  all(): SlashBehaviour[] {
    const results: SlashBehaviour[] = []
    for (const provider of this.#ordered()) {
      for (const behaviour of provider.behaviours) {
        const presented = this.#present(behaviour)
        results.push(presented)
        for (const alias of this.#names(behaviour).slice(1)) {
          results.push({ ...presented, name: alias })
        }
      }
    }
    return results
  }

  /** Primary behaviours only (every reachable extra name folded onto each
   *  entry's `aliases` field, so the display surfaces show what works).
   *  THE LEXICON: the utterance reader reads this on every keystroke, so it
   *  is built once per census version (and per prototypes-filter state) and
   *  the same array is handed back until something changes — the reader
   *  keys its own compiled word table on that identity. */
  #entriesKey = ''
  #entries: SlashBehaviour[] = []
  entries(): SlashBehaviour[] {
    const key = `${this.#version}|${prototypesShown() ? 'p' : ''}`
    if (key !== this.#entriesKey) {
      this.#entries = this.#ordered().flatMap(p => p.behaviours)
        .map(b => ({ ...this.#present(b), aliases: this.#names(b).slice(1) }))
      this.#entriesKey = key
    }
    return this.#entries
  }

  match(query: string): SlashBehaviourMatch[] {
    const q = query.toLowerCase().trim()
    const results: SlashBehaviourMatch[] = []

    for (const provider of this.#ordered()) {
      for (const behaviour of provider.behaviours) {
        // Behaviours flagged hidden are still invokable via execute()
        // but never surface in autocomplete suggestions. Used for
        // destructive / dev-only commands the user must type in full.
        // A CONCEALED PROTOTYPE presents as hidden (see #present), so the
        // workshop shelf vanishes here too until /prototypes opens it.
        const presented = this.#present(behaviour)
        if (presented.hidden) continue
        const names = this.#names(behaviour)
        const row = { ...presented, aliases: names.slice(1) }

        for (const name of names) {
          if (!q || name.startsWith(q)) {
            // each matching name (primary or alias) becomes its own entry
            // so autocomplete sees every reachable name, not just the primary
            results.push({
              behaviour: name === behaviour.name
                ? row
                : { ...row, name },
              provider,
            })
          }
        }
      }
    }

    return results
  }

  /** A behaviour's description in the participant's language. Its declared
   *  key first; with none declared, the key the convention gives every
   *  behaviour, `slash.<name>`. A sleeping queen's stand-in is built from the
   *  build's table, which carries her word and English only, so without the
   *  convention every word asleep read English while its catalog line sat
   *  unused (35 of 48 sleeping words, audited 2026-11-26). A key the catalog
   *  lacks changes nothing. */
  #localize(behaviour: SlashBehaviour): SlashBehaviour {
    const key = behaviour.descriptionKey || `slash.${behaviour.name}`
    const i18n = get(I18N_IOC_KEY) as I18nProvider | undefined
    if (!i18n) return behaviour
    const translated = i18n.t(key)
    if (!translated || translated === key) return behaviour
    return { ...behaviour, description: translated }
  }

  /** The ONE presentation seam: localization, plus the prototype stage.
   *  A prototype with the filter closed presents as `hidden`, so every
   *  listing surface conceals it the same way; with the filter open it
   *  rides through carrying `prototype: true` for the dimmed rendering.
   *  Invocation paths (execute/has/complete) read the raw behaviours and
   *  are untouched — a prototype is in the global either way. */
  #present(behaviour: SlashBehaviour): SlashBehaviour {
    const localized = this.#localize(behaviour)
    // A SWITCHED-OFF word presents as hidden, the same seam a concealed
    // prototype uses: the palette, the autocomplete and the reading of prose
    // all leave it out. Typed in full it still reaches the door, which says
    // why it will not run (execute, below).
    if (this.#isDark(behaviour)) return { ...localized, hidden: true, dark: true }
    if (localized.prototype && !prototypesShown()) return { ...localized, hidden: true }
    return localized
  }

  complete(behaviourName: string, args: string): readonly string[] {
    const name = behaviourName.toLowerCase().trim()

    for (const provider of this.#ordered()) {
      for (const behaviour of provider.behaviours) {
        if (this.#names(behaviour).includes(name) && provider.complete) {
          // Off means off: nothing is offered past a dark word.
          if (this.#isDark(behaviour)) return []
          return provider.complete(behaviour.name, args)
        }
      }
    }
    return []
  }

  execute(behaviourName: string, args: string): Promise<void> | void {
    const name = behaviourName.toLowerCase().trim()

    for (const provider of this.#ordered()) {
      for (const behaviour of provider.behaviours) {
        if (this.#names(behaviour).includes(name)) {
          // THE DOOR. Every word reaches its behaviour through here, so this
          // is where a switched-off word refuses — once, out loud, with the
          // way to its light (word-enablement.ts).
          if (this.#isDark(behaviour)) { sayWordDark(behaviour.name); return }
          return provider.execute(behaviour.name, args)
        }
      }
    }
  }

  /** Execute one public PRIMARY name only. Machine-authored grammar uses this
   * seam so a participant alias (or a hidden/prototype collision) can never
   * redirect an allowlisted canonical command to a different provider. */
  executePublicCanonical(behaviourName: string, args: string): Promise<void> | void {
    const name = behaviourName.toLowerCase().trim()

    for (const provider of this.#ordered()) {
      for (const behaviour of provider.behaviours) {
        if (behaviour.name.toLowerCase().trim() !== name) continue
        // Asked before the hidden check, which a dark word also answers: a
        // model's call to a switched-off word is refused out loud, not lost.
        if (this.#isDark(behaviour)) { sayWordDark(behaviour.name); return }
        const presented = this.#present(behaviour)
        if (presented.hidden === true || presented.prototype === true) continue
        return provider.execute(behaviour.name, args)
      }
    }
  }

  /** True when some provider (manual or auto-wrapped queen) claims the
   *  command name or one of its aliases. The command line uses this to
   *  route unknown `/name` input to the create-goto built-in instead of
   *  swallowing it. */
  has(behaviourName: string): boolean {
    const name = behaviourName.toLowerCase().trim()
    return this.#everyName().has(name)
  }

  #retired = new Map<string, RetiredWord>()
  #retiredKinds = new Map<string, RetiredWord>()

  /** RETIRE A WORD — said in code by the module that retired it, the way a
   *  view keeps its `legacyKinds`. Not a pool and not a list anyone can add to
   *  at runtime: a record a stranger could append would be a record that could
   *  switch off a live word, and here nothing can (see `retired`). */
  retire(record: RetiredWord): void {
    const word = record.word.toLowerCase().trim()
    if (!word) return
    const kept = { ...record, word }
    this.#retired.set(word, kept)
    for (const kind of record.kinds ?? []) {
      const folded = String(kind ?? '').trim()
      if (folded) this.#retiredKinds.set(folded, kept)
    }
  }

  /** The retirement that names a decoration kind, or undefined. A retired
   *  view leaves its mark on every tile that wore it AND in the participant's
   *  lit-list, which is never rewritten — so the Beehaviors pool would list
   *  the mark forever as a foreign behaviour waiting on a module that will
   *  never arrive. Read by a lister only after no live bee answered for the
   *  kind: a module that brings the kind back is live, and live always wins. */
  retiredKind(kind: string): RetiredWord | undefined {
    const folded = String(kind ?? '').trim()
    return folded ? this.#retiredKinds.get(folded) : undefined
  }

  /** What a word that no longer runs used to be, or undefined. For a door
   *  whose lookup MISSED, and only then: a word any live provider claims — a
   *  primary name, a declared alias, a participant's own — answers undefined,
   *  so live always wins. A retired word given back, or aliased by the
   *  participant, simply runs again; its old record is never read. */
  retired(behaviourName: string): RetiredWord | undefined {
    const name = behaviourName.toLowerCase().trim()
    if (!name || this.has(name)) return undefined
    return this.#retired.get(name)
  }

  /** Does this word keep everything after it verbatim (`QueenBee.rawArgs`)?
   *  The command line asks before it reads a line as anything else — tag
   *  grammar, a sentence — because that reading happens before the behaviour
   *  is handed a thing. False for every word that never said so. A queen
   *  still asleep answers what her stand-in was told: true when the sleeper
   *  table carried the flag, false when it carried her word and description
   *  only — a caller that can wait asks `rawArgsAwake` instead. */
  rawArgs(behaviourName: string): boolean {
    const name = behaviourName.toLowerCase().trim()
    for (const provider of this.#ordered()) {
      for (const behaviour of provider.behaviours) {
        if (this.#names(behaviour).includes(name)) return (behaviour as RawArgsBehaviour).rawArgs === true
      }
    }
    return false
  }

  /** The same question, for a caller that can wait. A line that arrives whole
   *  — the phone's add sheet, the bridge, a recalled line — never ran a
   *  completion, so nothing woke the queen it names, and her stand-in may not
   *  know the answer: the tag extractor then read `/models add x/y:free` as
   *  `label:tag` on the first such line of every session. So a queen still
   *  asleep is woken before she is asked. That only moves earlier the wake
   *  the slash dispatch performs a moment later for the same word; a word
   *  that is awake, or was never asleep, is answered without a wake. */
  async rawArgsAwake(behaviourName: string): Promise<boolean> {
    const name = behaviourName.toLowerCase().trim()
    if (this.rawArgs(name)) return true
    for (const provider of this.#ordered()) {
      for (const behaviour of provider.behaviours) {
        if (!this.#names(behaviour).includes(name)) continue
        if (sleepers.get(behaviour.name) !== provider) return false
        // A wake that fails leaves her asleep, and the answer her stand-in gave.
        try { await wakeQueenFor(behaviour.name) } catch { /* still asleep */ }
        return this.rawArgs(name)
      }
    }
    return false
  }
}

/** A word that no longer runs: what does it now (`by`), or why nothing does
 *  (`note`). Read by the doors only after their own lookup missed. `kinds`
 *  are the decoration kinds the word's view wore — a tile keeps the mark,
 *  but no list offers it as a behaviour (see `retiredKind`). */
export type RetiredWord = {
  readonly word: string
  readonly by?: string
  readonly note?: string
  readonly kinds?: readonly string[]
}

/** A behaviour as the auto-wrap carries it: the queen's `rawArgs` rides beside
 *  the declared fields. */
type RawArgsBehaviour = SlashBehaviour & { readonly rawArgs?: boolean }

// ── starter providers ───────────────────────────────────

class HelpProvider implements SlashBehaviourProvider {
  readonly name = 'help-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'help', description: 'Open the reference sheet of keyboard shortcuts', descriptionKey: 'slash.help',
      examples: [{ input: '/help', result: 'Opens the keyboard shortcut reference sheet' }] }
  ]

  execute(): void {
    EffectBus.emitTransient('keymap:invoke', { cmd: 'ui.shortcutSheet', binding: null, event: null })
  }
}

class ClearProvider implements SlashBehaviourProvider {
  readonly name = 'clear-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'clear', description: 'Clear the active filter so every tile shows again', descriptionKey: 'slash.clear',
      examples: [{ input: '/clear', result: 'Clears the active search filter so all tiles show' }] }
  ]

  execute(): void {
    EffectBus.emit('search:filter', { keyword: '' })
    void new hypercomb().act()
  }
}

// ── MACHINE ARGUMENT RULES ────────────────────────────────────────────
//
// A behaviour that offers itself to a machine states what it CANNOT act on.
// These rules live beside the behaviours rather than in the grammar module,
// because the person who wrote the parser is the only one who knows them —
// that separation is the whole reason the old shell-side allowlist drifted
// until a participant was told Hypercomb has no way to delete a tile.
//
// Native parsers are forgiving: they normalize bad input into a no-op. A clean
// no-op earns the model a receipt claiming work that never happened, and a
// receipt must never lie. So each rule refuses what would silently do nothing.

const HEX_COLOUR = /^#[0-9a-f]{3}(?:[0-9a-f]|[0-9a-f]{3}|[0-9a-f]{5})?$/i
const ACCENT_PRESETS = new Set(['glacier', 'bloom', 'aurora', 'ember', 'nebula'])

/** `[a, b, c]` or a single bare item — the list shape the tag and tile verbs share. */
const bracketItems = (raw: string): string[] => {
  const trimmed = raw.trim()
  const bracket = trimmed.match(/^\[(.*)\]$/s)
  return (bracket ? bracket[1].split(',') : [trimmed]).map(part => part.trim()).filter(Boolean)
}

const refuseKeyword = (args: string): string | undefined => {
  const items = bracketItems(args)
  if (!items.length) return '/keyword needs at least one tag'
  for (const item of items) {
    const body = item.startsWith('~') ? item.slice(1).trim() : item
    const match = body.match(/^([^()\[\],~]+?)(?:\(([^)]+)\))?$/)
    if (!match?.[1].trim()) return '/keyword needs tag names'
    if (match[2] !== undefined && !HEX_COLOUR.test(match[2].trim())) {
      return '/keyword colours are hexadecimal, like urgent(#c0392b)'
    }
  }
  return undefined
}

const refuseAccent = (args: string): string | undefined => {
  const normalized = args.trim().toLowerCase()
  if (normalized.startsWith('~')) {
    return normalized.slice(1).trim() ? undefined : '/accent needs a tag name after ~'
  }
  const bracket = normalized.match(/^\[([^\]]+)\]\s+(\S+)$/)
  if (bracket) {
    const tags = bracket[1].split(',').map(tag => tag.trim()).filter(Boolean)
    if (tags.length && ACCENT_PRESETS.has(bracket[2])) return undefined
  } else {
    const parts = normalized.split(/\s+/)
    if ((parts.length === 1 && ACCENT_PRESETS.has(parts[0]))
      || (parts.length === 2 && !!parts[0] && ACCENT_PRESETS.has(parts[1]))) return undefined
  }
  return '/accent needs a known preset: glacier, bloom, aurora, ember, or nebula'
}

/** The machine seam admits ONLY the named forms of /keyword and /accent, so
 *  the gate reuses each queen's own reader — a gate that re-derives a parser's
 *  rule is a second copy of it, and second copies drift. */
const refuseNamedKeyword = (args: string): string | undefined => {
  const named = readNamedTarget(args)
  if (!named) return '/keyword needs a named tile on this seam: /keyword <cell> = <tag>'
  if ('refuse' in named) return named.refuse
  return refuseKeyword(named.tags)
}

const refuseNamedAccent = (args: string): string | undefined => {
  const named = readAccentTarget(args.toLowerCase())
  if (!named) return '/accent needs a named tile on this seam: /accent <cell> = <preset>'
  return 'refuse' in named ? named.refuse : undefined
}

const refuseTileList = (verb: string) => (args: string): string | undefined => {
  const items = bracketItems(args)
  if (!items.length) return `${verb} needs at least one tile name`
  if (items.some(name => name.includes('/') || name.includes(String.fromCharCode(92)))) {
    return `${verb} names tiles on this page; it does not reach through /`
  }
  return undefined
}

class KeywordProvider implements SlashBehaviourProvider {
  readonly name = 'keyword-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'keyword', description: 'Add or remove keywords (tags) on selected tiles', descriptionKey: 'slash.keyword',
      options: ['<tag>', '<tag>(#hexcolor)', '~<tag>', '[<tag>, ~<tag>, ...]'],
      examples: [
        { input: '/keyword urgent', result: 'Tags the selected tiles with "urgent"' },
        { input: '/keyword ~urgent', result: 'Removes the "urgent" tag from the selected tiles' },
      ],
      // A MACHINE MUST NAME THE TILE. Every other form of /keyword acts on the
      // current selection, which a speaker cannot see: `/keyword urgent` with
      // nothing picked writes only the global tag registry and still earns a
      // clean receipt for tiles it never touched. `/remove`'s own declaration
      // states the rule; these two broke it while inheriting it from the old
      // five-name table. The participant keeps every form.
      machine: {
        forms: '<cell> = <tag> | <cell> = <tag>(#hexcolor) | <cell> = ~<tag>',
        example: '/keyword roadmap = urgent',
        reach: 'editing',
        scope: 'hive',
        // THE PARTICIPANT'S NOUNS, AND THE WRITE THE OLD TEXT HID (surface
        // audit, items 6). A model asked for a pheromone read "keywords (tags)",
        // said it could not, and told a participant the hive has none. A tag
        // is not a pheromone (documentation/pheromones.md) — so say so, and
        // say where pheromones are; and say that adding a tag also lists it
        // hive-wide, which a per-tile reading of "tags the tile" concealed.
        consequence: 'Tags the named tile, and adds the tag to the hive-wide tag list the participant sees; ~ before a tag takes it off the tile (the list keeps it). A tag is a keyword, not a pheromone: pheromones are signed interest-signals the participant deposits with /deposit.',
        refuse: refuseNamedKeyword,
      } }
  ]

  async execute(_behaviourName: string, args: string): Promise<void> {
    const queen = get('@diamondcoreprocessor.com/KeywordQueenBee') as any
    if (queen?.invoke) {
      await queen.invoke(args)
    }
  }

  complete(_behaviourName: string, args: string): readonly string[] {
    const registry = get('@hypercomb.social/TagRegistry') as { names: string[] } | undefined
    const tagNames = registry?.names ?? []
    const q = args.toLowerCase().trim()
    // strip leading ~ (remove prefix) for matching
    const prefix = q.startsWith('~') ? q.slice(1) : q
    if (!prefix) return tagNames
    return tagNames.filter(t => t.toLowerCase().startsWith(prefix))
  }
}

// DebugProvider removed — DebugQueenBee carries its own description,
// descriptionKey and examples, so auto-discovery below wraps it directly.
// A manual provider that only forwards to `queen.invoke` is pure drift risk.

class RemoveProvider implements SlashBehaviourProvider {
  readonly name = 'remove-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'remove', description: 'Remove tiles from the current directory', descriptionKey: 'slash.remove',
      options: ['<tile name>', '[<tile>, <tile>, ...]'],
      examples: [
        { input: '/remove drafts', result: 'Removes the tile named "drafts" from the current directory' },
        { input: '/remove', result: 'Removes the currently selected tiles' },
      ],
      // DELETION IS SAYABLE — and it is not deletion. `/remove` is ONE
      // `LayerCommitter.update` setting the parent's children slot to the
      // survivors (remove.queen.ts); the tile's bytes, its whole subtree and
      // its history bag all stay exactly where they were, and undoing the
      // commit brings the tile back. The committer's own docstring is the
      // clearest statement of it: "add and remove are special cases of 'the
      // new children list is X'."
      //
      // So the consequence is stated plainly rather than dressed as danger.
      // It also does NOT promise a dialog: `confirmRemoval` skips it whenever
      // nothing is nested beneath the target (remove-confirm.ts), which is the
      // common case, and the catalogue claiming otherwise had a model relaying
      // a confirmation that never happened.
      //
      // A bare `/remove` acts on the current SELECTION, which a machine cannot
      // see and must not guess at, so names are required on this seam.
      machine: {
        forms: '<tile> | [<tile>, <tile>, ...]',
        example: '/remove drafts',
        reach: 'destructive',
        scope: 'page',
        consequence: 'Takes tiles off this page; their content, subtree and history survive and /undo restores them, though a tile regains its auto-assigned art only by re-picking it. Asks first only when other tiles are nested beneath.',
        refuse: refuseTileList('/remove'),
      } }
  ]

  async execute(_behaviourName: string, args: string): Promise<void> {
    const queen = get('@diamondcoreprocessor.com/RemoveQueenBee') as any
    if (queen?.invoke) {
      await queen.invoke(args)
    }
  }

  complete(_behaviourName: string, args: string): readonly string[] {
    const cellProvider = get('@hypercomb.social/CellSuggestionProvider') as { suggestions(): string[] } | undefined
    const cells = cellProvider?.suggestions() ?? []

    // Bracket mode: /remove[cell1,cell2,partial
    const bracketStart = args.indexOf('[')
    if (bracketStart >= 0) {
      const inner = args.slice(bracketStart + 1)
      const lastComma = inner.lastIndexOf(',')
      const fragment = (lastComma >= 0 ? inner.slice(lastComma + 1) : inner).trimStart().toLowerCase()
      const already = new Set<string>()
      for (const item of inner.split(',')) {
        const n = item.trim().toLowerCase()
        if (n && n !== fragment) already.add(n)
      }
      let filtered = cells.filter(n => !already.has(n))
      if (fragment) filtered = filtered.filter(n => n.startsWith(fragment))
      return filtered
    }

    // Space mode
    const q = args.toLowerCase().trim()
    if (!q) return cells
    return cells.filter(n => n.startsWith(q))
  }
}

class AccentProvider implements SlashBehaviourProvider {
  readonly name = 'accent-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'accent', description: 'Set the hover accent color by name', descriptionKey: 'slash.accent',
      // Same rule, and /accent needed it more: one line could write
      // localStorage, the global TagRegistry, OR per-tile properties depending
      // on what happened to be selected. The named form writes exactly one
      // store, so what a model says is what a model does.
      machine: {
        forms: '<cell> = <preset>',
        example: '/accent roadmap = ember',
        reach: 'editing',
        scope: 'tile',
        consequence: "Sets that one tile's accent; presets are glacier, bloom, aurora, ember, nebula.",
        refuse: refuseNamedAccent,
      },
      options: ['glacier', 'bloom', 'aurora', 'ember', 'nebula', '<tag> <preset>', '[<tag>, <tag>] <preset>', '~<tag>'],
      examples: [
        { input: '/accent ember', result: 'Sets the default hover accent to ember' },
        { input: '/accent education aurora', result: 'Tiles tagged "education" glow aurora on hover' },
      ] }
  ]

  async execute(_behaviourName: string, args: string): Promise<void> {
    const queen = get('@diamondcoreprocessor.com/AccentQueenBee') as any
    if (queen?.invoke) await queen.invoke(args)
  }

  complete(_behaviourName: string, args: string): readonly string[] {
    const presets = ['glacier', 'bloom', 'aurora', 'ember', 'nebula']
    const registry = get('@hypercomb.social/TagRegistry') as { names: string[] } | undefined
    const tagNames = registry?.names ?? []

    // Bracket mode: /accent[tag1,tag2,partial
    const bracketStart = args.indexOf('[')
    if (bracketStart >= 0) {
      const bracketClose = args.indexOf(']', bracketStart)
      if (bracketClose < 0) {
        // Inside brackets — suggest tag names, exclude already chosen
        const inner = args.slice(bracketStart + 1)
        const lastComma = inner.lastIndexOf(',')
        const fragment = (lastComma >= 0 ? inner.slice(lastComma + 1) : inner).trimStart().toLowerCase()
        const already = new Set<string>()
        for (const item of inner.split(',')) {
          const n = item.trim().toLowerCase()
          if (n && n !== fragment) already.add(n)
        }
        let tags = tagNames.filter(t => !already.has(t.toLowerCase()))
        if (fragment) tags = tags.filter(t => t.toLowerCase().startsWith(fragment))
        return tags
      }
      // After closed brackets — suggest presets
      const after = args.slice(bracketClose + 1).trimStart().toLowerCase()
      if (!after) return presets
      return presets.filter(p => p.startsWith(after))
    }

    // Space mode: suggest presets + tags
    const all = [...presets, ...tagNames.filter(t => !presets.includes(t))]

    // Two-arg form: first arg done, suggest presets for second
    const parts = args.split(/\s+/)
    if (parts.length >= 2) {
      const q = parts[parts.length - 1].toLowerCase()
      if (!q) return presets
      return presets.filter(p => p.startsWith(q))
    }

    const q = args.toLowerCase().trim()
    if (!q) return all
    return all.filter(n => n.toLowerCase().startsWith(q))
  }
}

class MoveProvider implements SlashBehaviourProvider {
  readonly name = 'move-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'move', description: 'Toggle move mode for drag-reordering tiles', descriptionKey: 'slash.move',
      options: ['(<index>)'],
      examples: [
        { input: '/move', result: 'Toggles drag-reorder move mode' },
        { input: '/move(3)', result: 'Moves the selection to slot 3' },
      ] }
  ]

  async execute(_behaviourName: string, args: string): Promise<void> {
    // /move(index) — commit a move using the current selection
    const indexMatch = args.match(/\((\d+)\)/) || args.match(/\((\d+)$/)
    if (indexMatch) {
      const targetIndex = parseInt(indexMatch[1], 10)
      const selection = get('@diamondcoreprocessor.com/SelectionService') as
        { selected: ReadonlySet<string> } | undefined
      const labels = selection ? Array.from(selection.selected) : []
      if (labels.length > 0) {
        const moveDrone = get('@diamondcoreprocessor.com/MoveDrone') as any
        if (moveDrone) {
          if (moveDrone.moveCommandActive) moveDrone.cancelCommandMove()
          moveDrone.beginCommandMove(labels)
          await moveDrone.commitCommandMoveAt(targetIndex)
        }
      }
      return
    }

    // /move — toggle move mode
    EffectBus.emit('controls:action', { action: 'move' })
  }
}

// BREAK APART — GO DEEPER. Breaks a tile into the pieces that compose it, on
// Claude Haiku's advice, ASKED OVER THE BRIDGE (BreakApartDrone mints a
// `task:'break-apart'` ask — no API key; a bridge-connected session creates
// the parts).
//
// With no selection the drone first asks whether the LAYER is crowded: more
// than a dozen tiles means the page needs a level inserted, so it routes to
// /organize instead. Otherwise the unit is a TILE, applied foreach: selection
// → each selected tile; no selection → each leaf on the current layer.
//
// Not `/organize`,
// which goes the OTHER way — mints no leaves, inserts a level and re-homes
// existing children into groups. Not `/expand`, which grows the CURRENT
// layer sideways with new siblings instead of deepening a leaf.
class BreakApartProvider implements SlashBehaviourProvider {
  readonly name = 'break-apart-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'break-apart',
      description: 'Break tiles into the pieces that compose them, via Claude Haiku', descriptionKey: 'slash.break-apart',
      examples: [
        { input: '/break-apart', result: 'Breaks down each selected tile into the pieces that compose it; with nothing selected, it breaks down every leaf tile on this layer' },
      ] }
  ]

  async execute(_behaviourName: string, _args: string): Promise<void> {
    const selection = get('@diamondcoreprocessor.com/SelectionService') as
      { selected: ReadonlySet<string> } | undefined
    const targets = selection ? Array.from(selection.selected) : []

    // No selection: the drone runs the foreach over the layer's leaves and
    // owns the reporting (it knows what it skipped).
    if (targets.length === 0) {
      EffectBus.emit('break-apart:layer', {})
      return
    }

    const drone = get('@diamondcoreprocessor.com/BreakApartDrone') as
      { breakApartTile?: (label: string) => Promise<string> } | undefined
    if (!drone?.breakApartTile) {
      // Fallback to the quick-menu channel if the drone isn't up yet — it
      // enforces the leaf rule on the same path.
      for (const label of targets) {
        EffectBus.emit('tile:action', { action: 'expand', label, q: 0, r: 0, index: 0 })
      }
      return
    }

    // FOREACH the selection — one ask per tile, each independently
    // answerable and undoable. Mints are serialized inside the drone, which
    // also refuses a tile that already has children and one already queued.
    // Report the REASON, not just the shortfall.
    const receipt = new ReceiptBuilder()
    for (const label of targets) {
      const outcome = await drone.breakApartTile(label)
      if (outcome === 'queued') receipt.landed()
      else receipt.skipped(outcome)
    }

    const r = receipt.build()
    EffectBus.emit('toast:show', {
      type: 'tip',
      message: describeReceipt(r, 'Breaking apart', 'tile', BREAK_APART_SKIP_LABELS)
        + (r.landed ? ' — Haiku is working out the parts.'
           : r.skipped.has('has-children') ? ' Use /organize to group a crowded level.' : ''),
    })
  }
}

// EXPAND — GO WIDER. The third structural verb next to break-apart (deeper) and
// organize (shallower): it asks Claude Haiku over the bridge (ExpandDrone
// mints a `task:'expand'` ask — no API key) to look at what the CURRENT layer
// already holds and CREATE the sibling tiles its subject is still missing.
// The unit is the layer, never a single tile — deepening one tile is
// /break-apart. An optional argument narrows the direction of interest.
class ExpandProvider implements SlashBehaviourProvider {
  readonly name = 'expand-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'expand',
      description: 'Grow this layer with new tiles that extend its subject, via Claude Haiku', descriptionKey: 'slash.expand',
      examples: [
        { input: '/expand', result: 'Haiku looks at this layer\'s tiles and adds the aspects the subject is missing' },
        { input: '/expand growing techniques', result: 'Same, but steered toward the interest you named' },
      ] }
  ]

  async execute(_behaviourName: string, args: string): Promise<void> {
    EffectBus.emit('expand:layer', { focus: args.trim() })
  }
}

// SwirlProvider removed — the index-spiral layout has been phased out.
// Pinned is the only layout mode and cell positions are owned by
// per-cell indices stored in 0000 properties.

// ArrangeProvider removed — same reason as DebugProvider: ArrangeQueenBee
// declares everything the provider was repeating, and auto-discovery wraps it.

class VoiceProvider implements SlashBehaviourProvider {
  readonly name = 'voice-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'voice', description: 'Toggle voice input (speech-to-text)', descriptionKey: 'slash.voice',
      examples: [{ input: '/voice', result: 'Toggles speech-to-text input' }] }
  ]

  async execute(): Promise<void> {
    const svc = get('@hypercomb.social/VoiceInputService') as { toggle?: () => void } | undefined
    svc?.toggle?.()
  }
}

class PushToTalkProvider implements SlashBehaviourProvider {
  readonly name = 'push-to-talk-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'push-to-talk', description: 'Toggle push-to-talk mic button', descriptionKey: 'slash.push-to-talk',
      examples: [{ input: '/push-to-talk', result: 'Shows or hides the hold-to-talk mic button' }] }
  ]

  async execute(): Promise<void> {
    const current = localStorage.getItem('hc:push-to-talk') === 'true'
    const next = !current
    localStorage.setItem('hc:push-to-talk', String(next))
    EffectBus.emit('push-to-talk:toggle', { enabled: next })
  }
}

/** BIG HEAD MODE — the tile names wear the genesis screen's treatment: the
 *  same monospace face they always wear, but uppercase, wide-tracked and much
 *  larger, so a hive reads across a room. Names still never shrink to fit;
 *  a long one wraps.
 *
 *  A STICKY MODE (Jaime, 2026-09-09): the mode is how the hive is being read,
 *  not a thing done once, so it survives a reload. `hc:big-head` is the truth
 *  — the provider holds no `#active` of its own, so the switch and the names
 *  can never drift apart (tile-name.drone.ts seeds itself from the same key). */
const BIG_HEAD_KEY = 'hc:big-head'
const readBigHead = (fallback = false): boolean => {
  try { return localStorage.getItem(BIG_HEAD_KEY) === '1' } catch { return fallback }
}
class BigHeadModeProvider implements SlashBehaviourProvider {
  readonly name = 'big-head-mode-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'big-head-mode', description: 'Tile names in the genesis screen\'s big uppercase type', descriptionKey: 'slash.big-head-mode',
      examples: [{ input: '/big-head-mode', result: 'Names go large and uppercase and stay that way; repeat to restore' }] }
  ]

  /** Mirrors the key so the toggle still flips where storage is blocked. */
  #on = readBigHead()

  execute(): void {
    this.#on = !readBigHead(this.#on)
    try { localStorage.setItem(BIG_HEAD_KEY, this.#on ? '1' : '0') } catch { /* storage blocked — mode is session-only */ }
    EffectBus.emit('render:big-head-mode', { on: this.#on })
  }
}

/** HINTS — where a tile icon's explanation is said. Resting the pointer on an
 *  icon says what it does: ON THE TILE, in the label that carries the tile's
 *  name (the default), or at the TOP, in the caption under the command line.
 *  `hints` flips between them; `hints tile` and `hints top` say which. Sticky,
 *  kept in the store (presentation/tiles/hint-place.ts).
 *
 *  The one copy of the choice is the bus's: the overlay recalls the stored
 *  record at boot and says it, so a bare `hints` flips from where it really is
 *  and this word holds no state that could drift from the picture. */
class HintPlaceProvider implements SlashBehaviourProvider {
  readonly name = 'hint-place-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'hints', description: 'Say what a tile icon does on the tile, or at the top', descriptionKey: 'slash.hints',
      examples: [
        { input: '/hints', result: 'Flip between the tile\'s own label and the top of the screen' },
        { input: '/hints top', result: 'Say it at the top, under the command line' },
        { input: '/hints tile', result: 'Say it on the tile, in the label that carries its name (the default)' },
      ] }
  ]

  #place: HintPlace = DEFAULT_HINT_PLACE

  constructor() {
    EffectBus.on<{ place?: HintPlace } | undefined>(HINT_PLACE, p => {
      const place = hintPlaceOf(p?.place)
      if (place) this.#place = place
    })
  }

  complete(_name: string, args: string): readonly string[] {
    const q = args.trim().toLowerCase()
    return q ? HINT_PLACE_WORDS.filter(w => w.startsWith(q)) : HINT_PLACE_WORDS
  }

  execute(_name: string, args: string): void {
    const word = args.trim()
    const asked = hintPlaceOf(word)
    const i18n = get(I18N_IOC_KEY) as I18nProvider | undefined
    const say = (key: string, fallback: string): string => {
      const said = i18n?.t(key)
      return said && said !== key ? said : fallback
    }
    if (word && !asked) {
      EffectBus.emit('toast:show', { type: 'warning', message: say('hints.usage', 'Say "hints tile" or "hints top".') })
      return
    }
    const next = asked ?? otherHintPlace(this.#place)
    this.#place = next
    EffectBus.emit(HINT_PLACE, { place: next })
    void keepHintPlace(next)
    EffectBus.emit('toast:show', {
      type: 'info',
      message: next === 'tile'
        ? say('hints.tile', 'Icon hints show on the tile.')
        : say('hints.top', 'Icon hints show at the top.'),
    })
  }
}

/** COMMAND LINE ON DEMAND — the command line leaves the bar until it is asked
 *  for. Typing a stance sigil from anywhere summons it wearing that stance (`/`
 *  commands, `?` finds, `>` names tiles), clicking away sends it off again,
 *  and the icon rail on the bar never moves. The tile's command icon stays the
 *  one pointer door (command-line.component.ts owns the showing).
 *
 *  OFF BY DEFAULT, STICKY ONCE ON (Jaime, 2026-09-10): a participant who never
 *  asks for it keeps the line they can see and click, so nobody is left
 *  hunting for a box that is not there. `hc:command-line-on-demand` is the
 *  truth — the line seeds itself from the same key. While on, bare `/` belongs
 *  to the line, so the shortcut sheet steps to Ctrl+/ — the one binding this
 *  layer overrides, because the keymap resolves layers per command, not per key. */
const COMMAND_LINE_ON_DEMAND_KEY = 'hc:command-line-on-demand'
const readCommandLineOnDemand = (fallback = false): boolean => {
  try { return localStorage.getItem(COMMAND_LINE_ON_DEMAND_KEY) === '1' } catch { return fallback }
}
const COMMAND_LINE_ON_DEMAND_LAYER: KeyMapLayer = {
  id: 'command-line-on-demand',
  priority: 10,
  bindings: [
    { cmd: 'ui.commandLineCommandStance', sequence: [[{ key: '/', ctrl: false, meta: false, alt: false }]], description: 'Open the command line for a command', descriptionKey: 'keymap.command-line-command-stance', category: 'Navigation' },
    { cmd: 'ui.commandLineFindStance', sequence: [[{ key: '?', ctrl: false, meta: false, alt: false }]], description: 'Open the command line to find', descriptionKey: 'keymap.command-line-find-stance', category: 'Navigation' },
    { cmd: 'ui.commandLineTilesStance', sequence: [[{ key: '>', ctrl: false, meta: false, alt: false }]], description: 'Open the command line to name tiles', descriptionKey: 'keymap.command-line-tiles-stance', category: 'Navigation' },
    { cmd: 'ui.shortcutSheet', sequence: [[{ key: '/', primary: true }]], description: 'Show keyboard shortcuts', descriptionKey: 'keymap.shortcuts', category: 'Navigation' },
  ],
}
class CommandLineOnDemandProvider implements SlashBehaviourProvider {
  readonly name = 'command-line-on-demand-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'command-line-on-demand', description: 'Hide the command line until you type / ? or >', descriptionKey: 'slash.command-line-on-demand',
      examples: [{ input: '/command-line-on-demand', result: 'The line hides until a sigil calls it and stays that way; repeat to keep it showing' }] }
  ]

  /** Mirrors the key so the toggle still flips where storage is blocked. */
  #on = readCommandLineOnDemand()

  constructor() { this.#applyLayer() }

  execute(): void {
    this.#on = !readCommandLineOnDemand(this.#on)
    try { localStorage.setItem(COMMAND_LINE_ON_DEMAND_KEY, this.#on ? '1' : '0') } catch { /* storage blocked — mode is session-only */ }
    this.#applyLayer()
    EffectBus.emit('command-line:on-demand', { on: this.#on })
  }

  #applyLayer(): void {
    window.ioc.whenReady<{ addLayer(layer: KeyMapLayer): void; removeLayer(id: string): void }>(
      '@diamondcoreprocessor.com/KeyMapService',
      keymap => this.#on ? keymap.addLayer(COMMAND_LINE_ON_DEMAND_LAYER) : keymap.removeLayer(COMMAND_LINE_ON_DEMAND_LAYER.id),
    )
  }
}

class TextOnlyProvider implements SlashBehaviourProvider {
  readonly name = 'text-only-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'text-only', description: 'Toggle text-only mode (hide images)', descriptionKey: 'slash.text-only',
      examples: [{ input: '/text-only', result: 'Tiles render labels only; repeat to restore images' }] }
  ]

  // Tracked from the bus, not from this word alone: the rail button and the
  // image-only queen (which turns text only off when image only comes on) set
  // the same mode, and a count kept here alone drifted from the picture.
  #active = false

  constructor() {
    EffectBus.on<{ textOnly?: boolean } | undefined>('render:set-text-only', p => {
      if (p?.textOnly != null) this.#active = p.textOnly
    })
  }

  execute(): void {
    this.#active = !this.#active
    EffectBus.emit('render:set-text-only', { textOnly: this.#active })
  }
}

// ORGANIZE — the inverse of break-apart. Mints no leaves: it inserts a level and
// re-homes the layer's existing children into named groups, so a crowded page
// becomes a handful of groups. Haiku plans the clusters over the bridge; the
// hive performs the moves (OrganizeDrone.applyPlan) because a membership
// rewrite is the one op that can lose a tile.
class OrganizeProvider implements SlashBehaviourProvider {
  readonly name = 'organize-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'organize',
      description: 'Group a crowded layer into subfolders via Claude Haiku', descriptionKey: 'slash.organize',
      options: ['preview', 'apply'],
      examples: [
        { input: '/organize', result: 'Haiku groups this layer\'s tiles; each group becomes a tile they move into' },
        { input: '/organize preview', result: 'Shows the grouping it would make and holds it — nothing moves' },
        { input: '/organize apply', result: 'Runs the plan that /organize preview held' },
      ] }
  ]

  async execute(_behaviourName: string, args: string): Promise<void> {
    const arg = args.trim().toLowerCase()

    // PLAN BEFORE APPLY: `preview` validates a real plan against the live
    // layer and reports it without moving anything; `apply` runs the held one.
    if (arg === 'apply') {
      const drone = get('@diamondcoreprocessor.com/OrganizeDrone') as
        { applyHeldPlan?: () => Promise<number> } | undefined
      if (drone?.applyHeldPlan) await drone.applyHeldPlan()
      return
    }

    EffectBus.emit('organize:layer', { preview: arg === 'preview' })
  }

  complete(_behaviourName: string, args: string): readonly string[] {
    const q = args.toLowerCase().trim()
    return ['preview', 'apply'].filter(s => s.startsWith(q))
  }
}

class DocsProvider implements SlashBehaviourProvider {
  readonly name = 'docs-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'docs', description: 'Browse project documentation', descriptionKey: 'slash.docs',
      options: ['<page>'],
      examples: [{ input: '/docs', result: 'Opens the documentation browser' }] }
  ]

  execute(_behaviourName: string, args: string): void {
    EffectBus.emit('docs:open', { page: args.trim() || '' })
  }
}

// The domain queen (commands/domain.queen.ts) is the source of truth for her
// word — its forms, examples and completions. This provider still holds the
// name (a manual provider wins the tie, so her auto-wrap never runs), and it
// reads all three from her live rather than keeping a copy: the copy that
// was here offered only the relay forms, so `domain cl` completed to `clear`
// (wipe every relay) and never to `claim`.
type DomainQueenLike = {
  description?: string
  options?: readonly string[]
  examples?: SlashBehaviour['examples']
  invoke?: (args: string) => Promise<void> | void
  slashComplete?: (args: string) => readonly string[]
}
const domainQueen = (): DomainQueenLike | undefined =>
  get('@diamondcoreprocessor.com/DomainQueenBee') as DomainQueenLike | undefined

class DomainProvider implements SlashBehaviourProvider {
  readonly name = 'domain-provider'
  readonly priority = 100

  get behaviours(): SlashBehaviour[] {
    const queen = domainQueen()
    return [{
      name: 'domain',
      description: queen?.description ?? 'Claim a domain with one word, or add, remove, or list mesh relay domains',
      descriptionKey: 'slash.domain',
      options: [...(queen?.options ?? ['claim <domain> [@<host>]', '<ws:// or wss:// url>', 'remove <url>', 'list', 'clear'])],
      examples: queen?.examples ?? [{ input: '/domain claim yourdomain.com', result: 'Claims the domain: set the two nameservers it names at your registrar' }],
    }]
  }

  async execute(_behaviourName: string, args: string): Promise<void> {
    const queen = domainQueen()
    if (queen?.invoke) await queen.invoke(args)
  }

  complete(_behaviourName: string, args: string): readonly string[] {
    const queen = domainQueen()
    if (queen?.slashComplete) return queen.slashComplete(args)
    const q = args.toLowerCase().trim()
    return ['claim ', 'list', 'remove ', 'clear'].filter(word => !q || (word.startsWith(q) && word.trim() !== q))
  }
}

class ObserveProvider implements SlashBehaviourProvider {
  readonly name = 'observe-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'observe', description: 'Observe the swarm — who is here and what they share', descriptionKey: 'slash.observe',
      examples: [{ input: '/observe', result: 'Opens the swarm observe panel' }] }
  ]

  execute(): void {
    EffectBus.emit('observe:toggle', {})
  }
}

// ── registration ────────────────────────────────────────

// THE BEE WIRES (atomic-modules-plan.md): how a typed or spoken sentence is
// read — the command line reaches it here.
window.ioc.register('@diamondcoreprocessor.com/UtteranceReader', new UtteranceReader())

const _slashBehaviours = new SlashBehaviourDrone()
// THE DOOR TO THE WORKSHOP SHELF. Prototype behaviours are in the global —
// registered, invokable — but concealed from the everyday palette. This
// filter opens and closes that shelf; open, prototypes list at the bottom,
// dimmed, each wearing the stage chip. The state is a participant-local
// lens (localStorage), read live, so the very next `/` reflects it.
class PrototypesProvider implements SlashBehaviourProvider {
  readonly name = 'prototypes-provider'
  readonly priority = 100
  readonly behaviours: SlashBehaviour[] = [
    { name: 'prototypes',
      description: 'Open or close the workshop shelf — behaviours still being played into shape',
      descriptionKey: 'slash.prototypes',
      options: ['on', 'off'],
      examples: [
        { input: '/prototypes on', result: 'Prototype behaviours join the palette, dimmed, at the bottom' },
        { input: '/prototypes off', result: 'The shelf closes — the everyday palette again' },
      ] }
  ]

  execute(_behaviourName: string, args: string): void {
    const want = args.trim().toLowerCase()
    const next = want === 'on' ? true : want === 'off' ? false : !prototypesShown()
    try { localStorage.setItem(PROTOTYPES_SHOWN_KEY, next ? 'on' : 'off') } catch { /* private-browsing */ }
    EffectBus.emit('toast:show', {
      title: 'Prototypes',
      message: next
        ? 'The workshop shelf is open — prototypes list at the bottom of the palette.'
        : 'The workshop shelf is closed.',
      type: 'info',
    })
  }

  complete(_behaviourName: string, args: string): readonly string[] {
    const q = args.trim().toLowerCase()
    return ['on', 'off'].filter(o => !q || o.startsWith(q))
  }
}

_slashBehaviours.addProvider(new PrototypesProvider())
_slashBehaviours.addProvider(new HelpProvider())
_slashBehaviours.addProvider(new ClearProvider())
_slashBehaviours.addProvider(new KeywordProvider())
_slashBehaviours.addProvider(new RemoveProvider())
_slashBehaviours.addProvider(new AccentProvider())
_slashBehaviours.addProvider(new MoveProvider())
_slashBehaviours.addProvider(new BreakApartProvider())
_slashBehaviours.addProvider(new ExpandProvider())
_slashBehaviours.addProvider(new OrganizeProvider())
_slashBehaviours.addProvider(new VoiceProvider())
_slashBehaviours.addProvider(new PushToTalkProvider())
_slashBehaviours.addProvider(new BigHeadModeProvider())
_slashBehaviours.addProvider(new HintPlaceProvider())
_slashBehaviours.addProvider(new CommandLineOnDemandProvider())
_slashBehaviours.addProvider(new TextOnlyProvider())
_slashBehaviours.addProvider(new DocsProvider())
_slashBehaviours.addProvider(new DomainProvider())
_slashBehaviours.addProvider(new ObserveProvider())

// WORDS THAT NO LONGER RUN, and what to say instead. Each was sayable after
// it went — over the bridge as an unknown word the operator may say, at the
// keyboard in tiles stance as a tile minted after it (`/delete drafts` made
// delete-drafts and walked in). Read only on a miss; any live claim wins.
//
// Renamed to /remove (52539a37f). Not an alias: no code may declare one, and
// a participant who wants the old word back gives it in the aliases window.
_slashBehaviours.retire({ word: 'delete', by: 'remove' })
_slashBehaviours.retire({ word: 'del', by: 'remove' })
// Retired with their act (ed034fc5c, 2026-09-04) — /flatten was born /compact.
for (const word of ['flatten', 'compact', 'collapse-history']) {
  _slashBehaviours.retire({ word, note: 'archiving the middle of a history publishes less than you had' })
}
// Retired with the habits it emptied (2026-10-04): the line kept a tally of
// what you ran and how you said it, and we keep no tally of anyone.
_slashBehaviours.retire({ word: 'forget', note: 'the command line no longer learns your habits, so there is nothing to forget' })
// Retired 2026-10-15: it saved and read named orders in per-level folders that
// no longer exist, so none of its parts did anything.
_slashBehaviours.retire({ word: 'layout', note: 'arrange keeps the layouts you had on each page — press it to step back through them' })
// Retired 2026-10-16 with the three document views they opened (jwize): the
// Living Brief, the Evidence Atlas and the Knowledge Studio. A tile that wore
// one keeps its mark and every note it read; nothing renders the mark now.
// Each record names the mark too, so the Beehaviors pool — which lists every
// lit kind nobody declares as a foreign behaviour waiting on its module —
// stops offering a view that is not coming back (jwize, same day).
_slashBehaviours.retire({ word: 'brief', note: 'the Living Brief view is retired — your tiles and notes are all still here', kinds: ['visual:document:living-brief'] })
_slashBehaviours.retire({ word: 'atlas', note: 'the Evidence Atlas view is retired — your tiles and notes are all still here', kinds: ['visual:document:evidence-atlas'] })
_slashBehaviours.retire({ word: 'studio', note: 'the Knowledge Studio view is retired — your tiles and notes are all still here', kinds: ['visual:document:knowledge-studio'] })

// ── auto-discovery of QueenBees ─────────────────────────
//
// The queen class IS the source of truth. SlashBehaviourDrone auto-wraps
// any registered QueenBee into a provider at call time, reading fields
// live from the queen instance — so there is no way for a provider to
// drift out of sync with its queen. New queens don't need a mirror class;
// they just register in IoC.
//
// Precedence: manual providers (above) win if they declare the same command
// name. This lets legacy queens keep their manual provider until migrated.

const autoWrappedCommands = new Set<string>()
/** Each auto-wrapped queen's provider, so a queen who leaves takes it along. */
const wrappedQueens = new Map<object, SlashBehaviourProvider>()

const isQueen = (value: unknown): value is {
  command: string
  aliases?: readonly string[]
  description?: string
  descriptionKey?: string
  slashHidden?: boolean
  slashPrototype?: boolean
  rawArgs?: boolean
  machine?: SlashBehaviour['machine']
  invoke: (args: string) => Promise<void> | void
  slashComplete?: (args: string) => readonly string[]
} => {
  return !!value
    && typeof (value as any).command === 'string'
    && typeof (value as any).invoke === 'function'
}

/** One set lookup per queen — the name set is built once per census version,
 *  not a full alias-expanded census per queen (boot was quadratic). */
const alreadyDeclared = (command: string): boolean => _slashBehaviours.has(command)

const wrapQueen = (queen: ReturnType<typeof isQueen> extends true ? never : any): SlashBehaviourProvider => ({
  name: `auto-${queen.command}`,
  priority: 50, // below manual providers — they win on command-name ties
  behaviours: [{
    name: queen.command,
    description: queen.description ?? queen.command,
    descriptionKey: queen.descriptionKey,
    aliases: queen.aliases ?? [],
    hidden: queen.slashHidden === true,
    prototype: queen.slashPrototype === true,
    // Structured usage docs (QueenBee.options / .examples) ride through so
    // every reference surface gets them without parsing descriptions.
    options: queen.options,
    examples: queen.examples,
    // The machine declaration rides the same wire as the usage docs: one
    // authoring surface on the queen, every reader downstream — the model
    // census included — reading what the author actually wrote.
    machine: queen.machine,
    // Whose word it is decides how its light reads (word-enablement.ts).
    ...(typeof queen.namespace === 'string' && queen.namespace ? { namespace: queen.namespace } : {}),
    // "Everything after my word is mine, verbatim" — asked of the census by
    // the command line (`rawArgs()` above) before it reads the line itself.
    // Present only on a word that said so; every other row is as it was.
    ...(queen.rawArgs === true ? { rawArgs: true } : {}),
    // Listed, but run only as the first word of a line (a sub-word elsewhere).
    ...(queen.lineStart === true ? { lineStart: true } : {}),
  }],
  execute(_behaviourName: string, args: string): Promise<void> | void {
    // The walk hands back a dotted path; the behaviour parses spaces. This is
    // where the two meet, and it refuses to touch a dot it cannot account for.
    return queen.invoke(dottedToSpaced(queen, args))
  },
  complete: typeof queen.slashComplete === 'function'
    ? (_behaviourName: string, args: string) => queen.slashComplete(args)
    : undefined,
} as SlashBehaviourProvider)

// ── DOT SYNTAX FOR EVERY BEEHAVIOUR ───────────────────────────────────
//
// `/background` was the first citizen of the command-object protocol and for a
// while the only one, which made the dot a feature of ONE behaviour rather
// than of the language. Everything else still answered a flat string it split
// on spaces, so the same question — WHAT CAN COME NEXT HERE? — was answered
// one way in one place and its own way everywhere else.
//
// A behaviour already declares what may follow it, twice over: `slashComplete`
// (what it offers as you type, in context) and `options` (the forms it
// documents). That IS membership, already written down. So a behaviour gets a
// command object derived from what it already says, and walks with dots for
// free — no per-behaviour edit, and none possible to forget.
//
// A behaviour that registered its OWN root keeps it. A hand-written object
// knows things a derivation cannot — that a reach stops being a member once a
// picture is pinned — and a derivation must never overwrite that.
//
// It is derived only for queens this file also wraps, and deliberately so:
// completion and execution have to move together. A behaviour whose execution
// still goes through a hand-written provider would be offered dotted paths its
// own space-splitting parser cannot read, which is a dropdown that writes a
// line the behaviour then rejects.

/** The one word that follows `path` in `offer`, or null when `offer` is not
 *  about this path at all. */
const segmentAfter = (path: readonly string[], offer: string): string | null => {
  const tokens = offer.toLowerCase().split(/[.\s]+/).filter(Boolean)
  if (tokens.length <= path.length) return null
  for (let i = 0; i < path.length; i++) if (tokens[i] !== path[i]) return null
  return tokens[path.length] ?? null
}

/** The words a behaviour offers after `path`, from what it already says. */
const derivedMembers = (queen: any, path: readonly string[]): CommandMember[] => {
  const out = new Map<string, CommandMember>()

  // Its own completer first: it answers IN CONTEXT, which `options` cannot.
  if (typeof queen.slashComplete === 'function') {
    // A trailing separator is what says "this segment is complete" to every
    // completer in the codebase, this derived walk included.
    const asked = path.length ? path.join(' ') + ' ' : ''
    let offered: readonly string[] = []
    try { offered = queen.slashComplete(asked) ?? [] } catch { offered = [] }
    for (const offer of offered) {
      const next = segmentAfter(path, String(offer))
      if (next && !out.has(next)) out.set(next, { name: next })
    }
  }

  // The documented forms fill in for a behaviour with no completer at all.
  if (Array.isArray(queen.options)) {
    for (const form of queen.options as readonly string[]) {
      const next = segmentAfter(path, String(form))
      // `<name>` is a placeholder for something the participant supplies, not
      // a word they can pick — offering it would type the brackets into the
      // line.
      if (!next || next.startsWith('<') || out.has(next)) continue
      out.set(next, { name: next, description: form })
    }
  }
  return [...out.values()]
}

const deriveCommandRoot = (queen: any): void => {
  const name = String(queen.command ?? '').trim().toLowerCase()
  if (!name || commandRoot(name)) return
  // A word that keeps its arguments verbatim is not walked: the walk splits
  // on dots, and a dot is PART of what such a word is handed (a model id ends
  // `-4.5`, so its completion was cut to `-4` and then rejected on arrival).
  // With no root the command line asks her `slashComplete` with the real
  // arguments, which is the completer she wrote.
  if (queen.rawArgs === true) return
  registerCommandRoot(name, { members: path => derivedMembers(queen, path) } as CommandObject)
}

/**
 * Dots, turned back into the spaces a behaviour's own parser expects — but
 * ONLY when every segment is a word that behaviour actually offers.
 *
 * This is the half that makes the walk real rather than decorative: the
 * dropdown can complete `substrate.set.steel` all day, and if the string handed
 * to the behaviour still has dots in it the command fails on arrival. It
 * cannot simply replace every dot, because a dot is load-bearing in the
 * arguments people actually pass — `susan.hypercomb.com`, `1.5`, `notes.md`.
 * So the segments are CHECKED against the walk, and a string with even one
 * segment the behaviour does not offer is passed through exactly as typed.
 */
const dottedToSpaced = (queen: any, args: string): string => {
  // Verbatim means verbatim: no walk was offered, so no dot is a walk.
  if (queen.rawArgs === true) return args
  if (!args.includes('.')) return args
  const segments = args.trim().split('.')
  if (segments.length < 2) return args
  const walked: string[] = []
  for (const segment of segments) {
    const word = segment.toLowerCase()
    // An empty or spaced segment is prose with a full stop in it, not a walk.
    if (!word || /\s/.test(word)) return args
    if (!derivedMembers(queen, walked).some(member => member.name === word)) return args
    walked.push(word)
  }
  return walked.join(' ')
}

// ── queens asleep until their word ──────────────────────────────────────
//
// The runtime leaves a queen unloaded when loading her would only ready her
// word (hypercomb-runtime script-preloader.ts, essentials
// scripts/passive-queen.ts). Her word and description come from the
// package's docs, so she is listed and offered like any other; using her —
// running the word or completing past it — wakes her, and her own provider
// replaces the stand-in the moment she registers.

const sleepers = new Map<string, SlashBehaviourProvider>()

const wakeQueenFor = async (command: string): Promise<any | null> => {
  const preloader = get('@hypercomb.social/ScriptPreloader') as { wakeWord?: (word: string) => Promise<unknown> } | undefined
  await preloader?.wakeWord?.(command)
  for (const key of window.ioc.list()) {
    const value = window.ioc.get(key)
    if (isQueen(value) && value.command === command) return value
  }
  return null
}

const wrapSleeper = (entry: { command: string; description: string; rawArgs?: boolean }): SlashBehaviourProvider => ({
  name: `asleep-${entry.command}`,
  priority: 50,
  behaviours: [{
    name: entry.command, description: entry.description, aliases: [],
    // A table that says she keeps her arguments verbatim lets her stand-in
    // answer `rawArgs()` while she sleeps — the same row her own provider
    // carries once she wakes. A table that does not say is the row it was.
    ...(entry.rawArgs === true ? { rawArgs: true } : {}),
  }],
  async execute(_behaviourName: string, args: string): Promise<void> {
    const queen = await wakeQueenFor(entry.command)
    if (queen) await queen.invoke(dottedToSpaced(queen, args))
  },
  complete: (_behaviourName: string, _args: string) => {
    void wakeQueenFor(entry.command)
    return []
  },
} as SlashBehaviourProvider)

EffectBus.on<{ words?: Array<{ command?: string; description?: string; rawArgs?: boolean }> }>('loader:sleeping', (payload) => {
  // The list is whole every time. A stand-in it no longer names belongs to a
  // package turned off while the hive runs (runtime script-preloader.ts
  // recompose): her word goes with her.
  const listed = new Set((payload?.words ?? []).map(entry => String(entry?.command ?? '')))
  for (const [command, standIn] of [...sleepers]) {
    if (listed.has(command)) continue
    _slashBehaviours.removeProvider(standIn)
    sleepers.delete(command)
  }
  for (const entry of payload?.words ?? []) {
    const command = String(entry?.command ?? '')
    if (!command || sleepers.has(command) || autoWrappedCommands.has(command) || alreadyDeclared(command)) continue
    const provider = wrapSleeper({ command, description: String(entry?.description ?? command), rawArgs: entry?.rawArgs === true })
    sleepers.set(command, provider)
    _slashBehaviours.addProvider(provider)
  }
})

const considerQueen = (value: unknown): void => {
  if (!isQueen(value)) return
  if ((value as any).slashSkipAutoWrap === true) return
  if (autoWrappedCommands.has(value.command)) return
  // She woke: her own provider takes the stand-in's place.
  const standIn = sleepers.get(value.command)
  if (standIn) {
    _slashBehaviours.removeProvider(standIn)
    sleepers.delete(value.command)
  }
  if (alreadyDeclared(value.command)) return
  autoWrappedCommands.add(value.command)
  deriveCommandRoot(value)
  const provider = wrapQueen(value)
  wrappedQueens.set(value, provider)
  _slashBehaviours.addProvider(provider)
}

// A queen disposed while the hive runs — her package was turned off in the
// hosts window — takes her word with her; loaded again, she is wrapped again.
EffectBus.on<{ iocKey?: string }>('bee:disposed', (payload) => {
  for (const [queen, provider] of [...wrappedQueens]) {
    if ((queen as { iocKey?: string }).iocKey !== payload?.iocKey || (queen as { state?: string }).state !== 'disposed') continue
    _slashBehaviours.removeProvider(provider)
    autoWrappedCommands.delete((queen as { command: string }).command)
    wrappedQueens.delete(queen)
  }
})

// Scan queens that registered before the drone itself was set up.
for (const key of window.ioc.list()) {
  considerQueen(window.ioc.get(key))
}

// Subscribe to future registrations so dynamically-loaded queens auto-wire too.
window.ioc.onRegister((_key, value) => considerQueen(value))

// The census changes shape outside the registry too — a given alias, a
// locale, a catalog arriving, the alias ledger itself registering. Each says
// so once here, and the held census is rebuilt on the next read.
EffectBus.on('aliases:changed', () => _slashBehaviours.invalidate())
EffectBus.on('locale:changed', () => _slashBehaviours.invalidate())
// A light flipped in Beehaviors changes which words are dark; a game arriving
// changes which words are a game's and not a word row of their own.
EffectBus.on(ENABLEMENT_CHANGED, () => _slashBehaviours.invalidate())
window.ioc.onRegister((key, value) => {
  if (key === '@diamondcoreprocessor.com/ParticipantAliases') _slashBehaviours.invalidate()
  else if ((value as { genotype?: unknown } | undefined)?.genotype === 'game') _slashBehaviours.invalidate()
})
;(window.ioc as { whenReady?: (key: string, cb: (value: unknown) => void) => void }).whenReady?.(I18N_IOC_KEY, (i18n) => {
  (i18n as Partial<EventTarget>).addEventListener?.('change', () => _slashBehaviours.invalidate())
})
window.ioc.register('@diamondcoreprocessor.com/SlashBehaviourDrone', _slashBehaviours)
