// core/pool-kinds.ts
//
// POOL KINDS — a DECORATION, never part of the address.
//
// Four kinds, each answering three questions at once (the table in
// `documentation/address-syntax.md`):
//
//   kind        | shape                      | deletion                    | replicates
//   ------------|----------------------------|-----------------------------|-----------
//   set         | sig-named items            | remove only your own member | yes
//   index       | member named by the sig    | never delete; recompute     | no (derived)
//               | it describes               |                             |
//   document    | one CURRENT record         | keeps every version; the    | no (per-participant)
//               |                            | max 000x marker is current  |
//   succession  | per-author buckets of      | never touch another         | yes
//               | signed claims              | author's bucket             |
//
// KEYED BY MEANING, REACHED BY ADDRESS. The kind is stored against the meaning
// and resolved to an address through the registry, so changing your mind about
// a kind never re-addresses anything: `sign(meaning)` is untouched.
//
// WHY THIS IS CODE AND NOT A POOL. A kind is a DECLARATION by whoever mints the
// pool. It is not derivable from layers, so the optimize phase may not mint it
// (a cold client cannot rebuild "what the author of this module meant by this
// directory" — the optimize-phase.md litmus). And it is not a participant act,
// so it is not truth to commit either. A pool for it would be state nobody
// writes. It belongs beside the registry that already grants meanings,
// self-extending by the same mechanism, and inherently wipe-safe because it is
// source.
//
// ═══════════════════════════════════════════════════════════════════════════
// ADVISORY FOR READING. NEVER AUTHORITATIVE FOR A DELETE.
// ═══════════════════════════════════════════════════════════════════════════
//
// A record that arrived over the wire gets no vote on destroying bytes. This
// module therefore does NOT import `directory-safety.js`, exports no function
// that takes a kind and returns a deletion decision, and — the direction that
// matters — nothing in `directory-safety.ts` names anything here. Destruction
// answers only to the structural guard: THE ENTRY DECIDES, NEVER THE
// DIRECTORY, and a directory may be hard-deleted only if every entry in it is
// a marker. `pool-kinds.spec.ts` proves all three, including a parameterised
// run of every kind against every exported guard asserting the verdicts are
// byte-identical to the no-record run.

import { poolMeaningOf } from './pool-registry.js'

/** The four kinds. */
export type PoolKind = 'set' | 'index' | 'document' | 'succession'

/** What declaring a kind actually tells a READER. Three answers, one lookup. */
export interface PoolKindFacts {
  readonly kind: PoolKind
  /** How a member leaves — a description of intent, never an authorisation.
   *  `directory-safety.ts` decides what may actually be unlinked. A document
   *  pool's `keeps-versions` means NO member leaves on a write: each save adds
   *  an atom and a marker, and history keeps every earlier one. */
  readonly deletion: 'own-member' | 'never-recompute' | 'keeps-versions' | 'own-bucket'
  /** May the whole pool be dropped and rebuilt from what remains? */
  readonly wipeSafe: boolean
  /** Does it travel to a peer? */
  readonly replicates: boolean
}

const FACTS: Readonly<Record<PoolKind, PoolKindFacts>> = Object.freeze({
  set: Object.freeze({ kind: 'set', deletion: 'own-member', wipeSafe: false, replicates: true }),
  index: Object.freeze({ kind: 'index', deletion: 'never-recompute', wipeSafe: true, replicates: false }),
  document: Object.freeze({ kind: 'document', deletion: 'keeps-versions', wipeSafe: false, replicates: false }),
  succession: Object.freeze({ kind: 'succession', deletion: 'own-bucket', wipeSafe: false, replicates: true }),
})

/** The facts behind a kind. */
export const poolKindFacts = (kind: PoolKind): PoolKindFacts | undefined => FACTS[kind]

/**
 * MAY THE COLLECTOR CREDIT A MEMBER'S NAME AS A REFERENCE?
 *
 * A derived cache is keyed BY ITS SOURCE SIGNATURE — that is the whole of its
 * invalidation rule — so its members are NAMED by the very signatures the
 * collector is deciding about. A reference walk that credits member names
 * therefore keeps a layer alive purely because an accelerator was minted for
 * it, and wiping the pool changes what the collector keeps. That is exactly
 * the load-bearing derived cache `documentation/optimize-phase.md` rule 3
 * forbids: "no read path may require them, cold paths must produce identical
 * results without them."
 *
 * So a WIPE-SAFE pool's member is not a reference — NAME or BYTES. Its bytes
 * name the very signatures it derives from (a children manifest, a genome
 * doc), so scanning them pinned every layer an accelerator had been minted
 * for; the member is skipped whole.
 *
 * UNDECLARED IS NOT WIPE-SAFE. `undefined` credits, which is the safe
 * direction: the collector deletes bytes, and a missed reference deletes live
 * content while a spurious one merely keeps dead content.
 */
export const poolCreditsMemberNames = (facts: PoolKindFacts | undefined): boolean =>
  facts?.wipeSafe !== true

/** Is this one of the four? */
export const isPoolKind = (value: unknown): value is PoolKind =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(FACTS, value)

/** meaning → kind. Seeded from the live census, self-extending at runtime. */
const kindByMeaning = new Map<string, PoolKind>()

/**
 * Declare the kind of the pool named by `meaning`.
 *
 * Called beside `registerPoolMeaning`, so a module that mints a pool at runtime
 * says what shape it is in the same breath. First declaration wins: a later
 * caller cannot re-declare someone else's pool into a shape whose sanctioned
 * behaviour is a sibling sweep. (It could not widen a delete anyway — see the
 * header — but a silent re-declaration would still make a READER wrong.)
 *
 * IT SEEDS FIRST, AND THAT IS LOAD-BEARING. `first declaration wins` is only a
 * property if the SEED counts as the first declaration. Without this call the
 * winner is whoever imports earliest: a module declaring at import time would
 * see an empty map, take the slot, and `ensureSeeded` would then decline to
 * overwrite it — turning `roots` (succession, "never touch another author's
 * bucket") into a `document` ("one current record") by module-graph accident.
 */
export const declarePoolKind = (meaning: string, kind: PoolKind): PoolKindFacts | undefined => {
  const key = String(meaning ?? '').trim()
  if (!key || !isPoolKind(kind)) return undefined
  ensureSeeded()
  if (!kindByMeaning.has(key)) kindByMeaning.set(key, kind)
  return FACTS[kindByMeaning.get(key) as PoolKind]
}

/** The seed census — every pool in the tree whose shape is settled today. */
const SEED: ReadonlyArray<readonly [string, PoolKind]> = Object.freeze([
  // DERIVED CACHES — recomputable, wipe-safe, never sent.
  ['computed:genome', 'index'],
  // A door's landing pack, keyed by the head it was walked from: derived,
  // wipe-safe, rebuilt on a miss (blossom-worker serveContentPack).
  ['content:packs', 'index'],
  ['manifests', 'index'],
  ['system:manifests', 'index'],
  // A package's transfer pack, keyed by its root (pool-registry.ts). Wipe-safe:
  // a missing pack costs a slower install, never a wrong one. Unlike its
  // siblings it is SERVED by hosts — a build ships its members, and a sandbox
  // door answers one from the publisher's signed `pack:<sandbox>` key — but it
  // is never OFFERED as a published pool (published-pools.ts refuses `index`).
  ['transfer:packs', 'index'],
  ['molecule:index', 'index'],
  // Every atom under a layer with its first-marker date, keyed by the layer
  // sig it derives from (history/recents-census.ts). Recomputable.
  ['recents:census', 'index'],
  ['search:index', 'index'],
  ['thumbnails:hex', 'index'],
  // One screen of tile pictures, keyed by the signature of the sorted
  // source-image set (presentation/tiles/boot-sprite.ts). Recomputable.
  ['sprites:boot', 'index'],
  ['visual-optimization', 'index'],
  // Token-compact tile projections, one file per source layer signature
  // (assistant/llm-context.ts). Index, so the member name is not a root.
  ['llm:context', 'index'],
  // Use counts for the derived indexes. One current document whose name is
  // its own hash; index so the signatures written inside it are not roots.
  ['optimization:heat', 'index'],
  // The cigar journal's recomputable caches, keyed by the signature they
  // derive from (essentials revolucionstyle.com). Wipe-safe, never sent.
  ['journal:derived', 'index'],
  // SETS — the participant's own members, and they travel.
  ['backgrounds:saved', 'set'],
  ['comfy:generations', 'set'],
  ['comfy:workflows', 'set'],
  ['comfy:prompts', 'set'],
  // The Comfy form as last left for one model and LoRA set. Working state:
  // one current record, not a history, and not replicated as a library.
  ['comfy:drafts', 'document'],
  ['community:hosts', 'set'],
  // The calendar's meetings and the lists a host has opened (documentation/calendar-events.md).
  ['calendar:events', 'set'],
  ['rsvp:pools', 'set'],
  // What a HOST is offering. The one meaning the directory branch serves
  // (`GET /<sign('host:packages')>/`), reached by an address every client
  // derives for itself — so if any pool must be declared replicable, it is
  // this one. Its sibling `community:hosts` was declared and this was not,
  // which left the pool that EXISTS to be fetched cross-origin reading as
  // undeclared to `registerPublishedPool`.
  ['host:packages', 'set'],
  ['host:offerings', 'set'],
  ['host:adoptions', 'set'],
  ['themes:text', 'set'],
  ['themes:card', 'set'],
  ['menus:quick', 'set'],
  ['pheromones:content', 'set'],
  ['pheromones:deposits', 'set'],
  // The DECLARED VOCABULARY of pheromone kinds this participant has minted or
  // received deposits for — one tiny record per distinct kind, named by its
  // own hash (documentation/pools-across-hosts.md's family:names pattern, a
  // pool of meaning rather than a bespoke index). Never resolve a target's
  // marks from this — it answers "what kinds exist to pick from", never "what
  // does this content carry" (that stays `pheromones:deposits`).
  ['pheromones:names', 'set'],
  ['substrate:references', 'set'],
  ['substrate:sources', 'set'],
  ['websites:menu', 'set'],
  // The recipe templates a hive keeps, and offers (documentation/recipe-templates.md).
  ['recipe:template', 'set'],
  ['recipe:entry', 'set'],
  // The table sets a recipe desk can sit on (essentials recipe/recipe-setting.ts).
  ['recipe:setting', 'set'],
  ['requirements:records', 'set'],
  // The cigar journal's tables (essentials revolucionstyle.com;
  // pool-registry.ts): one smoke offered as a row, the rooms a journal is
  // written in, and the canonical cigar two people join on. Members named by
  // their own signature, and they travel.
  ['journal:entry', 'set'],
  ['journal:setting', 'set'],
  ['cigars:record', 'set'],
  // Entries on their way to a site's owner: an open entry pool's members.
  ['journal:waiting', 'set'],
  // A celebration and its pages (essentials celebration/): the celebration
  // itself, a memory, a message for the family, and a page on its way to a
  // keeper. Members named by their own signature, and they travel.
  ['life:celebration', 'set'],
  ['life:memory', 'set'],
  ['life:condolence', 'set'],
  // A celebration on another host, as a network lists it.
  ['life:listing', 'set'],
  ['celebration:waiting', 'set'],
  // Who takes private messages, by their own signature (essentials messages/).
  ['message:card', 'set'],
  // DOCUMENTS — one CURRENT record, per-participant. Every earlier version of
  // a SAVE is kept and a numbered marker names the current one; a write the
  // software makes on its own keeps only the current (Store.putPoolDoc). They
  // are declared never to replicate: only the genome (current state, no
  // history) travels.
  ['backgrounds:screen', 'document'],
  ['history:marker-meta', 'document'],
  ['facet:minted', 'document'],
  ['substrate:registry', 'document'],
  ['community:offers', 'document'],
  // Which message lists this device has read, and what it saw last. It never travels.
  ['message:kept', 'document'],
  // The named groups of hosts the Publish window opens as one (community-hosts.ts).
  ['community:host-groups', 'document'],
  ['community:followers', 'document'],
  // What you require before a safety claim counts for you (safety-requirements.ts).
  ['safety:requirements', 'document'],
  // Navigation and chrome records moved out of localStorage
  // (hypercomb-shared/core/participant-document.ts): per participant, one
  // current record each, replaced whole on every edit.
  ['entrances:pinned', 'document'],
  ['icons:overrides', 'document'],
  ['locations:saved', 'document'],
  ['portals:recent', 'document'],
  // Routes the participant withholds from outside models (hypercomb-shared/
  // core/ai-withheld.store.ts): one current list, never replicated.
  ['ai:withheld', 'document'],
  // What runs on arrival, per conversation, provider or model (essentials
  // assistant/permit-groups.ts, the `permit` word): one current record.
  ['permit:groups', 'document'],
  // Which anchor this device publishes for (essentials sharing/anchor-binding.ts):
  // one current record, NEVER replicated — a device that merely synced it would
  // publish as an anchor whose list does not name its key.
  ['keys:binding', 'document'],
  // The meeting point a new tab's selector is pre-filled with (hypercomb-
  // shared/core/mesh-session.ts): one current record, never replicated.
  ['mesh:meet-point', 'document'],
  ['presence:strip', 'document'],
  ['roots:saved', 'document'],
  // The tile editor's drawn size (essentials editor/editor-size.ts): one number.
  ['editor:size', 'document'],
  // Which followed hosts the domain shelf has switched off (essentials pools/pool-sources.ts).
  ['pools:sources', 'document'],
  // Which tab of the cigar journal was left standing (essentials revolucionstyle.com decor/scene/pages).
  ['journal:standing', 'document'],
  // Which table set the recipe desk sits on (essentials recipe/recipe-setting-pool.ts).
  ['recipe:desk', 'document'],
  // The entry pools a leader opened, without their nonces (essentials
  // pools/open-entries.ts): one current record, never offered or listed.
  ['entries:opened', 'document'],
  // What participants make, moved out of localStorage the same way
  // (essentials preferences/participant-document.ts).
  ['sequences:palette', 'document'],
  ['patterns:palette', 'document'],
  ['arkanoid:levels', 'document'],
  ['solomon:levels', 'document'],
  // Solomon's Kingdom: the Tower's content families are sets of member texts; the
  // climb, the best climb, the keepsakes and the options are documents.
  ['solomon:patch', 'set'],
  ['solomon:tower-world', 'set'],
  ['solomon:tower-room', 'set'],
  ['solomon:foe', 'set'],
  ['solomon:item', 'set'],
  ['solomon:tune', 'set'],
  ['solomon:world-person', 'set'],
  ['solomon:world-secret', 'set'],
  ['solomon:world-stage', 'set'],
  ['solomon:world-find', 'set'],
  ['solomon:run', 'document'],
  ['solomon:best', 'document'],
  ['solomon:keepsakes', 'document'],
  ['solomon:options', 'document'],
  ['journal:entries', 'document'],
  // Bubblebee's best score (essentials games/bubble/shell/best-score.ts).
  ['bubblebee:best', 'document'],
  // Bubblebee's honey jar (essentials games/bubble/shell/honey-jar.ts).
  ['bubblebee:honey', 'document'],
  // Bubblebee's chosen difficulty (essentials games/bubble/shell/chosen-difficulty.ts)
  ['bubblebee:difficulty', 'document'],
  // Hand-authored insights, one current catalog via putPoolDoc — a PARTICIPANT'S
  // record, not a derivation. It was seeded 'index' (wipe-safe), which told the
  // collector a hand-written catalog could be thrown away.
  ['insights:catalog', 'document'],
  ['overrides', 'document'],
  ['system:overrides', 'document'],
  ['system:translations', 'document'],
  ['registry:bouquets', 'document'],
  ['registry:interests', 'document'],
  ['registry:names', 'document'],
  ['registry:tags', 'document'],
  ['translations', 'document'],
  ['viewport', 'document'],
  // SUCCESSION — per-author buckets of signed claims; they must travel.
  ['host-receipts', 'succession'],
  ['hives:names', 'succession'],
  ['roots', 'succession'],
])

let seeded = false
const ensureSeeded = (): void => {
  if (seeded) return
  seeded = true
  for (const [meaning, kind] of SEED) if (!kindByMeaning.has(meaning)) kindByMeaning.set(meaning, kind)
}

/** The declared kind behind a MEANING, or `undefined` when nobody has said.
 *  Undefined is the honest answer, not a default — a pool whose shape nobody
 *  declared must be read conservatively, and never swept. */
export const poolKindOfMeaning = (meaning: string): PoolKindFacts | undefined => {
  ensureSeeded()
  const kind = kindByMeaning.get(String(meaning ?? '').trim())
  return kind ? FACTS[kind] : undefined
}

/**
 * The declared kind behind an ADDRESS. Resolves through the registry's own
 * `poolMeaningOf`, so the kind stays keyed by meaning and is merely REACHED by
 * address — which is what makes changing a kind free of any re-addressing.
 *
 * A `undefined` answer covers both "not a pool this process has heard of" and
 * "a pool whose shape nobody declared". Neither is licence to do anything.
 */
export const poolKindOfAddress = async (address: string): Promise<PoolKindFacts | undefined> => {
  const meaning = await poolMeaningOf(String(address ?? ''))
  return meaning ? poolKindOfMeaning(meaning) : undefined
}

/** Every declared kind, for diagnostics. Snapshot — callers must not mutate. */
export const poolKinds = (): ReadonlyMap<string, PoolKind> => {
  ensureSeeded()
  return new Map(kindByMeaning)
}

// ---------------------------------------------------------------------------
// WIRE CLAIMS
// ---------------------------------------------------------------------------
//
// A peer may DECLARE the shape of a pool it holds. Declaration is inert;
// placement is an act. `readClaim` validates and returns the claim as DATA —
// there is deliberately no function anywhere that turns one into a deletion.

/** A kind as claimed by someone else. Parse it, read it, trust it with nothing. */
export interface PoolKindClaim {
  readonly address: string
  readonly kind: PoolKind
  /** Who said so, when the wire carried it. Provenance, not authority. */
  readonly by?: string
}

const ADDRESS = /^[0-9a-f]{64}$/i

/**
 * Validate a claim that arrived from outside. Returns the claim or `null`; it
 * has NO side effect — reading a stranger's claim does not declare anything
 * locally, because a local declaration is what a reader of THIS hive believes.
 */
export const readClaim = (raw: unknown): PoolKindClaim | null => {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>
  const address = String(record['address'] ?? '')
  if (!ADDRESS.test(address)) return null
  const kind = record['kind']
  if (!isPoolKind(kind)) return null
  const by = typeof record['by'] === 'string' ? record['by'] : undefined
  return Object.freeze({ address: address.toLowerCase(), kind, ...(by ? { by } : {}) })
}
