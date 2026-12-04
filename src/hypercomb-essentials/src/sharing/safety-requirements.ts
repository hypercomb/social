// sharing/safety-requirements.ts
//
// YOUR REQUIREMENTS (documentation/community-safety-index.md, step 3, "Your
// requirements"; documentation/leaf-up-consensus.md, "Edge, not centre").
//
// A safety claim is evidence, and the consumer decides. Your requirements are
// the document that says how: for each level of access, WHOSE claims count
// (the voices: keys you name, each with the domain you say it speaks for),
// HOW MANY you need, and what holds a subject back (a flag from any voice you
// listed). They are yours:
//
//   - PRIVATE BY DEFAULT. The document is kept in this hive, in the pool
//     `safety:requirements`, and nothing here sends it anywhere.
//   - PUBLISHED ONLY BY YOUR OWN ACT. `publishSafetyRequirements` is the one
//     way out: it puts the document's signature in your own signed index as
//     `safety:requirements` on the host you name. Nothing calls it but the
//     word you type, and no feature, host or community may require it.
//   - NOTHING SHIPS. There is no default document, no default voice and no
//     default root. A hive that has set nothing holds no requirements, and
//     nothing counts as safe for it on anyone's word.
//
// A voice list is its own resource, named by signature (I2), so a list can be
// shared: two levels that count the same people hold one list (A6).
//
// A colony or community you take a count from is named by its group mark
// (A3): sign('group:colony:<keeper domain>:<name>'). It is kept here so your
// requirements can say it, and NOTHING COUNTS IT YET: sealed enumerations and
// tallies are not built, and a count nobody can re-derive is never read as a
// count (M1). `safetyOf` reports such an entry as unread.
//
// A dependency: it registers nothing. The `safety` queen drives it.

import { SignatureService, get, groupSignature } from '@hypercomb/core'
import { siteSlug } from '../pheromones/enrollment.js'
import { clearHiveRoot, fetchHiveIndex } from './hive-pointer.js'
import { liveSafetySignDeps, type SafetySignDeps } from './safety-claim.js'
import { HOST_DOMAIN_RE, bareHost } from './zone-door.js'

const SIG_RE = /^[a-f0-9]{64}$/
/** A requirements document or voice list is small; past this it is not one.
 *  Room for the most voices, each with the longest domain, so a list the word
 *  can build is always one the reader opens; `keepSafetyRequirements` refuses
 *  anything larger rather than keep what it could not read back. */
export const SAFETY_REQUIREMENTS_MAX_BYTES = 262_144
/** The most voices one list names, and the most counts one level takes. */
export const SAFETY_VOICES_MAX = 500
export const SAFETY_TALLIES_MAX = 50
export const SAFETY_NEED_MAX = 1_000

/** The local pool that keeps the document, and the index key that names it
 *  once its owner publishes it. */
export const SAFETY_REQUIREMENTS_MEANING = 'safety:requirements'
export const SAFETY_REQUIREMENTS_KIND = 'safety-requirements'
export const SAFETY_VOICES_KIND = 'safety-voices'

/** The levels a requirement is set for. `shown` needs none: nothing runs
 *  there. There is no level for running as you, here or in a claim. */
export const REQUIRED_SAFETY_LEVELS = ['sealed', 'sealed-with-powers'] as const
export type RequiredSafetyLevel = (typeof REQUIRED_SAFETY_LEVELS)[number]

/** What holds a subject back: one flag from any voice you listed. */
export const SAFETY_HELD_BY = 'any-flag'

/** The two kinds of node a count can be taken from. */
export const SAFETY_NODE_FAMILIES = ['community', 'colony'] as const
export type SafetyNodeFamily = (typeof SAFETY_NODE_FAMILIES)[number]

/** One voice: a key whose claims count, and the domain YOU say it speaks for
 *  ('' when you name none). Voices on one domain count once. */
export interface SafetyVoice {
  readonly key: string
  readonly domain: string
}

/** A count you take from a community or colony. Kept, never counted yet. */
export interface SafetyTallyRequirement {
  /** The group mark: sign('group:' + name). */
  readonly node: string
  /** The meaning the mark is the signature of: `<family>:<keeper domain>:<name>`. */
  readonly name: string
  readonly minDomains: number
  readonly maxFlaggingDomains: number
}

export interface SafetyLevelRequirement {
  readonly voices: readonly SafetyVoice[]
  /** How many counted voices must vouch. */
  readonly need: number
  readonly heldBy: typeof SAFETY_HELD_BY
  readonly tallies: readonly SafetyTallyRequirement[]
}

export interface SafetyRequirements {
  readonly levels: Readonly<Partial<Record<RequiredSafetyLevel, SafetyLevelRequirement>>>
}

/** What every hive holds until its participant says otherwise: nothing. */
export const NO_SAFETY_REQUIREMENTS: SafetyRequirements = Object.freeze({ levels: Object.freeze({}) })

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
const isRequiredLevel = (level: unknown): level is RequiredSafetyLevel =>
  (REQUIRED_SAFETY_LEVELS as readonly unknown[]).includes(level)
const wholeIn = (value: unknown, low: number, high: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high

// ── voices ─────────────────────────────────────────────────────────────────

/** A voice as it may be kept, or null: a key, and a bare domain or none. */
export const safetyVoice = (key: unknown, domain: unknown = ''): SafetyVoice | null => {
  const clean = String(key ?? '').trim().toLowerCase()
  if (!SIG_RE.test(clean)) return null
  const said = String(domain ?? '').trim()
  if (!said) return { key: clean, domain: '' }
  const zone = bareHost(said)
  return HOST_DOMAIN_RE.test(zone) ? { key: clean, domain: zone } : null
}

/** One list from many voices: each key once (the last said wins), by key. */
const voiceSet = (voices: readonly SafetyVoice[]): SafetyVoice[] =>
  [...new Map(voices.map(voice => [voice.key, voice])).values()].sort((a, b) => byCode(a.key, b.key))

/** A voice list's bytes as text: one spelling, by key, each key once. */
export const safetyVoicesText = (voices: readonly SafetyVoice[]): string => JSON.stringify({
  kind: SAFETY_VOICES_KIND,
  voices: voiceSet(voices).map(voice => (voice.domain ? { key: voice.key, domain: voice.domain } : { key: voice.key })),
})

/** A voice list, or null. A list spelled any other way is not one (M4). */
export const parseSafetyVoices = (text: string): SafetyVoice[] | null => {
  if (typeof text !== 'string' || text.length > SAFETY_REQUIREMENTS_MAX_BYTES) return null
  try {
    const raw = JSON.parse(text) as Record<string, unknown> | null
    if (!raw || typeof raw !== 'object' || raw['kind'] !== SAFETY_VOICES_KIND || !Array.isArray(raw['voices'])) return null
    if (raw['voices'].length > SAFETY_VOICES_MAX) return null
    const voices: SafetyVoice[] = []
    for (const row of raw['voices'] as unknown[]) {
      const entry = row as Record<string, unknown> | null
      if (!entry || typeof entry !== 'object' || typeof entry['key'] !== 'string') return null
      if (entry['domain'] !== undefined && typeof entry['domain'] !== 'string') return null
      const voice = safetyVoice(entry['key'], entry['domain'] ?? '')
      if (!voice) return null
      voices.push(voice)
    }
    return safetyVoicesText(voices) === text ? voices : null
  } catch { return null }
}

// ── the communities and colonies a count is taken from ─────────────────────

/** `colony`, `example.com`, `Makers` → `colony:example.com:makers`, or ''.
 *  The meaning is scoped by the keeper's domain and always carries a name. */
export const safetyNodeMeaning = (family: unknown, keeperDomain: unknown, name: unknown): string => {
  if (!(SAFETY_NODE_FAMILIES as readonly unknown[]).includes(family)) return ''
  const domain = bareHost(keeperDomain)
  const slug = siteSlug(String(name ?? ''))
  return HOST_DOMAIN_RE.test(domain) && slug ? `${String(family)}:${domain}:${slug}` : ''
}

/** A meaning, spelled again: itself when it is one, else ''. */
const foldNodeMeaning = (meaning: unknown): string => {
  const [family, domain, ...rest] = String(meaning ?? '').split(':')
  return rest.length === 1 ? safetyNodeMeaning(family, domain, rest[0]) : ''
}

/** A count to take from a node, or null. The mark is derived from the
 *  meaning, never typed in. */
export const safetyTally = async (
  meaning: unknown, minDomains: unknown, maxFlaggingDomains: unknown = 0,
): Promise<SafetyTallyRequirement | null> => {
  const name = foldNodeMeaning(meaning)
  if (!name || name !== meaning) return null
  if (!wholeIn(minDomains, 1, SAFETY_NEED_MAX) || !wholeIn(maxFlaggingDomains, 0, SAFETY_NEED_MAX)) return null
  return { node: await groupSignature(name), name, minDomains, maxFlaggingDomains }
}

// ── changing what you require ──────────────────────────────────────────────

/** A level that names no voice and takes no count requires nothing, and is
 *  not kept. */
const settled = (
  requirements: SafetyRequirements, level: RequiredSafetyLevel, next: SafetyLevelRequirement | null,
): SafetyRequirements => {
  const levels: Partial<Record<RequiredSafetyLevel, SafetyLevelRequirement>> = {}
  for (const each of REQUIRED_SAFETY_LEVELS) {
    const held = each === level ? next : requirements.levels[each] ?? null
    if (held && (held.voices.length || held.tallies.length)) levels[each] = held
  }
  return { levels }
}

const levelOf = (requirements: SafetyRequirements, level: RequiredSafetyLevel): SafetyLevelRequirement =>
  requirements.levels[level] ?? { voices: [], need: 1, heldBy: SAFETY_HELD_BY, tallies: [] }

/** Count this voice at a level. A key already listed there is said again. A
 *  level already holding SAFETY_VOICES_MAX voices takes no new key: nothing is
 *  ever dropped to make room, and the requirements come back unchanged. */
export const withSafetyVoice = (requirements: SafetyRequirements, level: RequiredSafetyLevel, voice: SafetyVoice): SafetyRequirements => {
  const held = levelOf(requirements, level)
  if (held.voices.length >= SAFETY_VOICES_MAX && !held.voices.some(each => each.key === voice.key)) return requirements
  return settled(requirements, level, { ...held, voices: voiceSet([...held.voices, voice]) })
}

/** A level holds as many voices, or counts, as it may: a new one would be refused. */
export const safetyLevelFull = (requirements: SafetyRequirements, level: RequiredSafetyLevel, what: 'voice' | 'node'): boolean => {
  const held = requirements.levels[level]
  return what === 'voice' ? (held?.voices.length ?? 0) >= SAFETY_VOICES_MAX : (held?.tallies.length ?? 0) >= SAFETY_TALLIES_MAX
}

/** Stop counting a key at a level. */
export const withoutSafetyVoice = (requirements: SafetyRequirements, level: RequiredSafetyLevel, key: string): SafetyRequirements => {
  const held = levelOf(requirements, level)
  return settled(requirements, level, { ...held, voices: held.voices.filter(voice => voice.key !== key) })
}

/** How many voices a level needs. A level you require nothing at keeps none:
 *  name a voice first. */
export const withSafetyNeed = (requirements: SafetyRequirements, level: RequiredSafetyLevel, need: number): SafetyRequirements => {
  const held = requirements.levels[level]
  return held && wholeIn(need, 1, SAFETY_NEED_MAX) ? settled(requirements, level, { ...held, need }) : requirements
}

/** Take a count from a community or colony at a level. A level already taking
 *  SAFETY_TALLIES_MAX counts takes no new one, and nothing is dropped. */
export const withSafetyTally = (requirements: SafetyRequirements, level: RequiredSafetyLevel, tally: SafetyTallyRequirement): SafetyRequirements => {
  const held = levelOf(requirements, level)
  if (held.tallies.length >= SAFETY_TALLIES_MAX && !held.tallies.some(each => each.node === tally.node)) return requirements
  const tallies = [...held.tallies.filter(each => each.node !== tally.node), tally].sort((a, b) => byCode(a.node, b.node))
  return settled(requirements, level, { ...held, tallies })
}

/** Stop taking a count from a node at a level: following is the only sanction. */
export const withoutSafetyTally = (requirements: SafetyRequirements, level: RequiredSafetyLevel, node: string): SafetyRequirements => {
  const held = levelOf(requirements, level)
  return settled(requirements, level, { ...held, tallies: held.tallies.filter(each => each.node !== node) })
}

/** Require nothing at a level again. */
export const withoutSafetyLevel = (requirements: SafetyRequirements, level: RequiredSafetyLevel): SafetyRequirements =>
  settled(requirements, level, null)

/** Every key your requirements name, each once, by key. */
export const namedSafetyVoices = (requirements: SafetyRequirements | null | undefined): string[] =>
  [...new Set(REQUIRED_SAFETY_LEVELS.flatMap(level => (requirements?.levels[level]?.voices ?? []).map(voice => voice.key)))].sort(byCode)

export const hasSafetyRequirements = (requirements: SafetyRequirements | null | undefined): boolean =>
  REQUIRED_SAFETY_LEVELS.some(level => !!requirements?.levels[level])

// ── the document ───────────────────────────────────────────────────────────

const encode = (text: string): Uint8Array => new TextEncoder().encode(text)
const signBytes = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

export interface SealedSafetyRequirements {
  /** The document's signature. */
  readonly sig: string
  readonly bytes: Uint8Array
  /** The voice lists the document names, by signature. */
  readonly lists: ReadonlyMap<string, Uint8Array>
}

/** The document's bytes: one spelling, levels in one order, each voice list
 *  named by its signature. The same requirements are the same signature. */
export const sealSafetyRequirements = async (requirements: SafetyRequirements): Promise<SealedSafetyRequirements> => {
  const lists = new Map<string, Uint8Array>()
  const levels: Record<string, unknown> = {}
  for (const level of REQUIRED_SAFETY_LEVELS) {
    const held = requirements.levels[level]
    if (!held || !(held.voices.length || held.tallies.length)) continue
    const listBytes = encode(safetyVoicesText(held.voices))
    const list = await signBytes(listBytes)
    lists.set(list, listBytes)
    const tallies = [...held.tallies].sort((a, b) => byCode(a.node, b.node))
      .map(tally => ({ node: tally.node, name: tally.name, minDomains: tally.minDomains, maxFlaggingDomains: tally.maxFlaggingDomains }))
    levels[level] = { voices: list, need: held.need, heldBy: held.heldBy, ...(tallies.length ? { tallies } : {}) }
  }
  const bytes = encode(JSON.stringify({ kind: SAFETY_REQUIREMENTS_KIND, levels }))
  return { sig: await signBytes(bytes), bytes, lists }
}

/**
 * A requirements document, read back, or null. It is believed only whole:
 * every voice list must be held and hash to the name the document gives it
 * (S3), every node must be the mark of the meaning beside it, and a rule this
 * reader does not know (`heldBy` other than any-flag) is not a rule it may
 * loosen by guessing. The document must also be spelled exactly as
 * `sealSafetyRequirements` spells what was read from it (M4): a field this
 * reader does not know, such as a rule a newer build added to tighten a
 * level, is never dropped to read the rest as looser. A document that fails
 * is no requirements at all, and then nothing counts.
 */
export const openSafetyRequirements = async (
  bytes: Uint8Array, resource: (sig: string) => Promise<Uint8Array | null>,
): Promise<SafetyRequirements | null> => {
  if (!bytes || bytes.byteLength > SAFETY_REQUIREMENTS_MAX_BYTES) return null
  let raw: Record<string, unknown> | null
  try { raw = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown> | null } catch { return null }
  if (!raw || typeof raw !== 'object' || raw['kind'] !== SAFETY_REQUIREMENTS_KIND) return null
  const said = raw['levels'] as Record<string, unknown> | null
  if (!said || typeof said !== 'object' || Array.isArray(said)) return null
  const levels: Partial<Record<RequiredSafetyLevel, SafetyLevelRequirement>> = {}
  for (const [level, value] of Object.entries(said)) {
    const entry = value as Record<string, unknown> | null
    if (!isRequiredLevel(level) || !entry || typeof entry !== 'object') return null
    if (entry['heldBy'] !== SAFETY_HELD_BY || !wholeIn(entry['need'], 1, SAFETY_NEED_MAX)) return null
    const list = String(entry['voices'] ?? '')
    if (!SIG_RE.test(list)) return null
    const listBytes = await resource(list).catch(() => null)
    if (!listBytes || (await signBytes(listBytes)) !== list) return null
    const voices = parseSafetyVoices(new TextDecoder().decode(listBytes))
    if (!voices) return null
    const rows = entry['tallies'] === undefined ? [] : entry['tallies']
    if (!Array.isArray(rows) || rows.length > SAFETY_TALLIES_MAX) return null
    const tallies: SafetyTallyRequirement[] = []
    for (const row of rows as (Record<string, unknown> | null)[]) {
      const tally = row && typeof row === 'object' ? await safetyTally(row['name'], row['minDomains'], row['maxFlaggingDomains']) : null
      if (!tally || tally.node !== row?.['node']) return null
      tallies.push(tally)
    }
    if (!voices.length && !tallies.length) return null
    levels[level] = { voices, need: entry['need'], heldBy: SAFETY_HELD_BY, tallies }
  }
  const read: SafetyRequirements = { levels }
  const again = (await sealSafetyRequirements(read)).bytes
  return again.byteLength === bytes.byteLength && again.every((byte, at) => byte === bytes[at]) ? read : null
}

/** A sealed document this hive can read back: every piece within the reader's limit. */
const fitsSafetyRequirements = (sealed: SealedSafetyRequirements): boolean =>
  sealed.bytes.byteLength <= SAFETY_REQUIREMENTS_MAX_BYTES
  && [...sealed.lists.values()].every(list => list.byteLength <= SAFETY_REQUIREMENTS_MAX_BYTES)

// ── kept in this hive ──────────────────────────────────────────────────────

/** Where the document is kept. Every piece goes through the store. */
export interface SafetyRequirementsDeps {
  /** The current document's bytes, or null when none was ever kept. */
  document(): Promise<Uint8Array | null>
  keepDocument(bytes: Uint8Array): Promise<boolean>
  /** A voice list's bytes by signature, or null. */
  resource(sig: string): Promise<Uint8Array | null>
  keepResource(bytes: Uint8Array): Promise<string | null>
}

type RequirementsStore = {
  initialize?: () => Promise<void>
  getPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
  /** The read-only open: never creates the pool (hypercomb-runtime store.ts). */
  openPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
  putPoolDoc?: (pool: FileSystemDirectoryHandle, bytes: ArrayBuffer) => Promise<string | null>
  getPoolDoc?: (pool: FileSystemDirectoryHandle | undefined) => Promise<ArrayBuffer | null>
  putResource?: (blob: Blob, options?: { emit?: boolean }) => Promise<string>
  getResource?: (sig: string) => Promise<Blob | null>
}
const STORE_KEY = '@hypercomb.social/Store'

/** The requirements pool. A WRITER opens it with `getPool`, which creates it;
 *  a READER opens it read-only (`openPool`), so asking what a hive requires
 *  never mints the pool on a hive that never set any. The page gate asks on
 *  every held page, so a creating read would grow an empty
 *  `sign('safety:requirements')` on every hive that ever saw a foreign page. */
const requirementsPool = async (write: boolean): Promise<{ store: RequirementsStore; pool: FileSystemDirectoryHandle | null } | null> => {
  const store = get<RequirementsStore>(STORE_KEY)
  if (!store?.getPool) return null
  try { await store.initialize?.() } catch { return null }
  try {
    if (!write && store.openPool) return { store, pool: await store.openPool(SAFETY_REQUIREMENTS_MEANING) }
    const pool = await store.getPool(SAFETY_REQUIREMENTS_MEANING)
    return pool ? { store, pool } : null
  } catch { return null }
}
const buffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

export const liveSafetyRequirementsDeps: SafetyRequirementsDeps = {
  document: async () => {
    const held = await requirementsPool(false)
    if (!held?.store.getPoolDoc) throw new Error('the store is not open')
    // No pool here: this hive never kept requirements.
    if (!held.pool) return null
    const bytes = await held.store.getPoolDoc(held.pool)
    return bytes ? new Uint8Array(bytes) : null
  },
  keepDocument: async bytes => {
    const held = await requirementsPool(true)
    if (!held?.pool || !held.store.putPoolDoc) return false
    try { return !!(await held.store.putPoolDoc(held.pool, buffer(bytes))) } catch { return false }
  },
  resource: async sig => {
    const blob = await get<RequirementsStore>(STORE_KEY)?.getResource?.(sig)
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null
  },
  // SILENT (emit: false). A put that announces `content:wrote` reads as the
  // participant authoring something, and the opt-in host backup sends every
  // announced resource to a host. A voice list is private until its owner
  // publishes it, so it is kept without the announcement.
  keepResource: async bytes => {
    const store = get<RequirementsStore>(STORE_KEY)
    if (!store?.putResource) return null
    try { return await store.putResource(new Blob([buffer(bytes)]), { emit: false }) } catch { return null }
  },
}

export type HeldSafetyRequirements =
  /** What you require; nothing, when you never set any. `sig` is the kept
   *  document's signature, '' when there is none. */
  | { readonly ok: true; readonly requirements: SafetyRequirements; readonly sig: string }
  /** A document is kept and could not be read whole. Nothing counts. */
  | { readonly ok: false }

/** What this hive requires. A hive that never set any requires nothing. */
export const heldSafetyRequirements = async (deps: SafetyRequirementsDeps = liveSafetyRequirementsDeps): Promise<HeldSafetyRequirements> => {
  let bytes: Uint8Array | null
  try { bytes = await deps.document() } catch { return { ok: false } }
  if (!bytes) return { ok: true, requirements: NO_SAFETY_REQUIREMENTS, sig: '' }
  const requirements = await openSafetyRequirements(bytes, deps.resource)
  return requirements ? { ok: true, requirements, sig: await signBytes(bytes) } : { ok: false }
}

/** Keep these as what this hive requires: the voice lists as resources, then
 *  the document. Local only. Returns the document's signature, or null; a
 *  document this hive could not read back is never kept. */
export const keepSafetyRequirements = async (
  requirements: SafetyRequirements, deps: SafetyRequirementsDeps = liveSafetyRequirementsDeps,
): Promise<string | null> => {
  const sealed = await sealSafetyRequirements(requirements)
  if (!fitsSafetyRequirements(sealed)) return null
  for (const [sig, bytes] of sealed.lists) if ((await deps.keepResource(bytes)) !== sig) return null
  return (await deps.keepDocument(sealed.bytes)) ? sealed.sig : null
}

// ── publishing, by your own act ────────────────────────────────────────────

/** What publishing reaches: the host's heap and your own index. */
export interface SafetyPublishDeps extends Pick<SafetySignDeps, 'publish' | 'stamp'> {
  clear(host: string, key: string): Promise<{ ok: boolean; reason?: string }>
}

export const liveSafetyPublishDeps: SafetyPublishDeps = {
  publish: liveSafetySignDeps.publish,
  stamp: liveSafetySignDeps.stamp,
  // A FRESH read: a miss this tab remembered must never answer "your index
  // names no requirements" while the host's index still names them.
  clear: (host, key) => clearHiveRoot(host, key, { fetchIndex: (at, pubkey) => fetchHiveIndex(at, pubkey, undefined, { fresh: true }) }),
}

export type SafetyPublishResult =
  | { ok: true; sig: string }
  | { ok: false; problem: 'none' | 'unreadable' }
  | { ok: false; error: string }

/**
 * PUBLISH YOUR REQUIREMENTS on one host, because you said so: the document
 * and its voice lists go to the host, and your own signed index there names
 * the document as `safety:requirements`. The last one you publish wins.
 * Anyone can then read whose judgement you rely on, and check their spot in
 * it. Nothing reads this to decide anything about you.
 */
export const publishSafetyRequirements = async (
  host: string, deps: SafetyPublishDeps = liveSafetyPublishDeps, store: SafetyRequirementsDeps = liveSafetyRequirementsDeps,
): Promise<SafetyPublishResult> => {
  const held = await heldSafetyRequirements(store)
  if (!held.ok) return { ok: false, problem: 'unreadable' }
  if (!hasSafetyRequirements(held.requirements)) return { ok: false, problem: 'none' }
  const sealed = await sealSafetyRequirements(held.requirements)
  const published = await deps.publish(host, new Map([...sealed.lists, [sealed.sig, sealed.bytes]]))
  if (!published.ok) return { ok: false, error: published.error }
  const stamped = await deps.stamp(host, SAFETY_REQUIREMENTS_MEANING, sealed.sig)
  if (!stamped.ok) return { ok: false, error: stamped.reason ?? 'your index was not signed' }
  return { ok: true, sig: sealed.sig }
}

/** Take your requirements out of your index on one host. Copies others
 *  already hold stay valid bytes (H2); your index stops naming them. */
export const withdrawSafetyRequirements = async (
  host: string, deps: Pick<SafetyPublishDeps, 'clear'> = liveSafetyPublishDeps,
): Promise<{ ok: true; changed: boolean } | { ok: false; error: string }> => {
  const cleared = await deps.clear(host, SAFETY_REQUIREMENTS_MEANING)
  if (cleared.ok) return { ok: true, changed: cleared.reason !== 'unchanged' }
  return { ok: false, error: cleared.reason ?? 'your index was not signed' }
}
