// sharing/safety-claim.ts
//
// THE SAFETY CLAIM (documentation/community-safety-index.md, step 2; jwize
// 2026-12-01: the claim is built first, because until people can sign claims
// there is nothing to count).
//
// A safety claim is one person, under their own key, saying what they found
// about the bytes at ONE signature: what the bytes are (`as`), whether they
// are safe (`verdict`), and the most they vouch for (`level`, with `powers`).
// What they did to find out is a resource the claim names by signature
// (`checked`), never text inside the claim (I2).
//
// The claim is a small record on a host, named by its hash, and the claimer
// names it in their OWN signed index as `safety:<subject>`: the signature on
// their index is the signature on the claim, one claim per subject, and a new
// one replaces the old. The host keeps who claimed something about a subject
// as the pool sign('safety:<subject>') (the worker's noteSafetyClaimers).
//
// A POOL LISTING IS NEVER THE CLAIM (P6, M1, M2). It is a host's memory of who
// might have one. Every listed key's index is read and its signature checked,
// the record must hash to the signature that index names, and it must be a
// claim about exactly this subject. The index is the union of those pools
// across EVERY host the hive knows, not one (M3, T9).
//
// A claim is evidence. Nothing here reads requirements (safety-requirements.ts
// keeps them, and safety-of.ts weighs claims by them). The page gate
// (page-safety-gate.ts) asks this reader about a page it holds, and runs the
// page sealed when the claims of the voices your requirements name meet them.
// There is no level for "runs as you": community trust never grants it, so a
// claim cannot say it.
//
// A dependency: it registers nothing. The `safety` queen drives it.

import { SignatureService, get, isMetaEnvelope, metaPayloadOf, mintMetaEnvelope, registerPoolMeaning } from '@hypercomb/core'
import { fetchWithDeadline, mapBounded } from './bounded-fetch.js'
import { hostBase } from './derivation-attestation.js'
import { listCommunityHosts, listZoneBindings } from './community-hosts.js'
import { fetchHiveIndex, setHiveRoot } from './hive-pointer.js'
import { networkHosts } from './network-hosts.js'
import { askPoolListing } from './pool-listing.js'
import { nodesFor } from './publish-branch.js'
import { zoneDoor } from './zone-door.js'

const SIG_RE = /^[a-f0-9]{64}$/
/** A power is named by its word (`keep`, `camera`, `read`, …). */
const POWER_RE = /^[a-z][a-z0-9-]{0,31}$/
/** A claim is a line of JSON; past this it is not one. */
const CLAIM_MAX_BYTES = 4_096
/** The most a host's answer for a claim, its envelope or the words of what was
 *  checked is read to: past this it is none of them, and nothing more is read. */
const SAFETY_BYTES_MAX = 262_144
/** How many claimers one host's pool is read for. */
export const CLAIMERS_PER_HOST = 200
/** How many indexes are asked of one host at once: a reader naming hundreds
 *  of voices asks for them in turn, never all together. */
export const SAFETY_INDEX_READS = 16

export const SAFETY_PREFIX = 'safety:'
export const SAFETY_CLAIM_KIND = 'safety-claim'

/** What the bytes are, so a reader knows which gate a claim speaks to. */
export const SAFETY_SUBJECT_KINDS = ['page', 'script', 'image', 'content', 'template', 'bundle'] as const
export type SafetySubjectKind = (typeof SAFETY_SUBJECT_KINDS)[number]

/** `unsafe` is a flag. */
export const SAFETY_VERDICTS = ['safe', 'unsafe', 'unclear'] as const
export type SafetyVerdict = (typeof SAFETY_VERDICTS)[number]

/** The most a claimer can vouch for. There is no level for running as the
 *  participant: community trust never grants that. */
export const SAFETY_LEVELS = ['shown', 'sealed', 'sealed-with-powers'] as const
export type SafetyLevel = (typeof SAFETY_LEVELS)[number]

export interface SafetyClaimRecord {
  readonly kind: typeof SAFETY_CLAIM_KIND
  /** The signature of the bytes the claim is about. */
  readonly subject: string
  readonly as: SafetySubjectKind
  readonly verdict: SafetyVerdict
  readonly level: SafetyLevel
  /** The powers vouched for, by their words; empty unless the level carries powers. */
  readonly powers: readonly string[]
  /** A signature: what was read, run or derived, and how. Never inline text. */
  readonly checked: string
  readonly at: number
}

export type SafetyClaimProblem = 'subject' | 'as' | 'verdict' | 'level' | 'powers' | 'checked' | 'at'

const oneOf = <T extends string>(allowed: readonly T[], value: unknown): value is T => allowed.includes(value as T)

/** The index key a claim about `subject` lives at, or '' when it is not a signature. */
export const safetyKey = (subject: unknown): string => {
  const sig = String(subject ?? '').trim().toLowerCase()
  return SIG_RE.test(sig) ? `${SAFETY_PREFIX}${sig}` : ''
}

/** The level a claim takes when none is said: sealed for a safe claim, and
 *  nothing running for a flag or an unclear reading. */
export const defaultSafetyLevel = (verdict: SafetyVerdict): SafetyLevel => (verdict === 'safe' ? 'sealed' : 'shown')

/** One claim, checked field by field, or which field is wrong. */
export const safetyClaimRecord = (input: {
  readonly subject: unknown; readonly as: unknown; readonly verdict: unknown; readonly level?: unknown
  readonly powers?: unknown; readonly checked: unknown; readonly at: unknown
}): { ok: true; record: SafetyClaimRecord } | { ok: false; problem: SafetyClaimProblem } => {
  const subject = String(input.subject ?? '').toLowerCase()
  if (!SIG_RE.test(subject)) return { ok: false, problem: 'subject' }
  if (!oneOf(SAFETY_SUBJECT_KINDS, input.as)) return { ok: false, problem: 'as' }
  if (!oneOf(SAFETY_VERDICTS, input.verdict)) return { ok: false, problem: 'verdict' }
  const level = input.level === undefined || input.level === '' ? defaultSafetyLevel(input.verdict) : input.level
  if (!oneOf(SAFETY_LEVELS, level)) return { ok: false, problem: 'level' }
  const raw = input.powers === undefined ? [] : input.powers
  if (!Array.isArray(raw) || raw.some(power => typeof power !== 'string' || !POWER_RE.test(power))) return { ok: false, problem: 'powers' }
  const powers = [...new Set(raw as string[])].sort()
  // Powers are named exactly when the level carries them, and never otherwise.
  if ((level === 'sealed-with-powers') !== (powers.length > 0)) return { ok: false, problem: 'powers' }
  const checked = String(input.checked ?? '').toLowerCase()
  if (typeof input.checked !== 'string' || !SIG_RE.test(checked)) return { ok: false, problem: 'checked' }
  if (typeof input.at !== 'number' || !Number.isFinite(input.at) || input.at <= 0) return { ok: false, problem: 'at' }
  return { ok: true, record: { kind: SAFETY_CLAIM_KIND, subject, as: input.as, verdict: input.verdict, level, powers, checked, at: input.at } }
}

/** The record's bytes as text: one spelling, fields in one order. */
export const safetyClaimText = (record: SafetyClaimRecord): string => JSON.stringify({
  kind: record.kind, subject: record.subject, as: record.as, verdict: record.verdict,
  level: record.level, powers: record.powers, checked: record.checked, at: record.at,
})

/** A claim about exactly `subject`, or nothing. A record that says anything
 *  a claim cannot say (a level that is not one, inline text where `checked`
 *  holds a signature) is not a claim. */
export const parseSafetyClaim = (text: string, subject: string): SafetyClaimRecord | null => {
  if (typeof text !== 'string' || text.length > CLAIM_MAX_BYTES) return null
  try {
    const raw = JSON.parse(text) as Record<string, unknown> | null
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    if (raw['kind'] !== SAFETY_CLAIM_KIND || raw['subject'] !== String(subject ?? '').toLowerCase()) return null
    // A stored record always names its level and its powers.
    if (typeof raw['level'] !== 'string' || !Array.isArray(raw['powers'])) return null
    const read = safetyClaimRecord({
      subject: raw['subject'], as: raw['as'], verdict: raw['verdict'], level: raw['level'],
      powers: raw['powers'], checked: raw['checked'], at: raw['at'],
    })
    return read.ok ? read.record : null
  } catch { return null }
}

// ── signing a claim ────────────────────────────────────────────────────────

const encode = (text: string): Uint8Array => new TextEncoder().encode(text)
const signBytes = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

export interface SafetyClaimInput {
  readonly subject: string
  readonly as: SafetySubjectKind
  readonly verdict: SafetyVerdict
  readonly level?: SafetyLevel
  readonly powers?: readonly string[]
  /** What was read, run or derived, and how, in the claimer's words. It
   *  becomes a resource; the claim holds its signature. */
  readonly how: string
}

/** What signing reaches: the host's heap and the claimer's own index. */
export interface SafetySignDeps {
  publish(host: string, atoms: ReadonlyMap<string, Uint8Array>): Promise<{ ok: true } | { ok: false; error: string }>
  stamp(host: string, key: string, sig: string): Promise<{ ok: boolean; reason?: string }>
  now(): number
}

type HostSyncLike = Parameters<typeof nodesFor>[1] & {
  publishAtoms?: (host: string, sigs: readonly string[], bytesOf: (sig: string) => Promise<Uint8Array | null>) =>
    Promise<{ ok: true } | { ok: false; error: string }>
}
const HOST_SYNC_KEY = '@diamondcoreprocessor.com/HostSyncService'

export const liveSafetySignDeps: SafetySignDeps = {
  publish: async (host, atoms) => {
    const sync = get<HostSyncLike>(HOST_SYNC_KEY)
    if (!sync?.publishAtoms) return { ok: false, error: 'host sync is not available here' }
    return sync.publishAtoms(host, [...atoms.keys()], async sig => atoms.get(sig) ?? null)
  },
  stamp: (host, key, sig) => setHiveRoot(host, key, sig),
  now: Date.now,
}

export type SafetySignResult =
  | { ok: true; sig: string; record: SafetyClaimRecord }
  | { ok: false; problem: SafetyClaimProblem | 'how' }
  | { ok: false; error: string }

/**
 * Sign a claim with this hive's key and make it public: the words of what was
 * checked become a resource, an envelope names it (L2), the claim names the
 * envelope, all three go to the host, and the claim is named in the claimer's
 * own index as `safety:<subject>`. A claim already there is replaced.
 */
export const signSafetyClaim = async (host: string, input: SafetyClaimInput, deps: SafetySignDeps = liveSafetySignDeps): Promise<SafetySignResult> => {
  const how = String(input.how ?? '').trim()
  if (!how) return { ok: false, problem: 'how' }
  const howBytes = encode(how)
  const howSig = await signBytes(howBytes)
  const hopBytes = encode(JSON.stringify(mintMetaEnvelope({ resource: howSig, relation: 'checked' })))
  const hopSig = await signBytes(hopBytes)
  const made = safetyClaimRecord({ ...input, checked: hopSig, at: deps.now() })
  if (!made.ok) return { ok: false, problem: made.problem }
  const claimBytes = encode(safetyClaimText(made.record))
  const sig = await signBytes(claimBytes)
  const published = await deps.publish(host, new Map([[howSig, howBytes], [hopSig, hopBytes], [sig, claimBytes]]))
  if (!published.ok) return { ok: false, error: published.error }
  const stamped = await deps.stamp(host, safetyKey(made.record.subject), sig)
  if (!stamped.ok) return { ok: false, error: stamped.reason ?? 'the claim was not signed into your index' }
  return { ok: true, sig, record: made.record }
}

// ── reading the index ──────────────────────────────────────────────────────

/** What the reader asks of a host. Every answer is checked again here.
 *
 *  Each says "nothing here" with null and "this host could not be read" by
 *  throwing, because the two are read differently: a host that holds nothing
 *  for a voice says nothing for them, while a host that did not answer may
 *  still hold their flag (fail closed, SafetyReading.unread). */
export interface SafetyReadDeps {
  /** sign(meaning). */
  address(meaning: string): Promise<string>
  /** A pool's listing at a host, or null when the host has no pool there.
   *  Throws when the host did not answer with a listing. */
  listing(host: string, address: string): Promise<string | null>
  /** A key's index from a host, its signature verified, or null when the host
   *  holds none for the key. Throws when the host could not be read, or
   *  served an index that is not the key's. */
  index(host: string, pubkey: string): Promise<{ readonly roots: Readonly<Record<string, string>>; readonly createdAt: number } | null>
  /** The bytes a host serves at a signature, or null when it serves none.
   *  Throws when the host could not be read. */
  bytes(host: string, sig: string): Promise<Uint8Array | null>
}

/** A response's body, or null once it passes `max` bytes: read in pieces, and
 *  the rest never pulled. */
const readAtMost = async (res: Response, max: number): Promise<Uint8Array | null> => {
  const reader = res.body?.getReader?.()
  if (!reader) {
    const whole = new Uint8Array(await res.arrayBuffer())
    return whole.byteLength > max ? null : whole
  }
  const pieces: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) { void reader.cancel().catch(() => void 0); return null }
    pieces.push(value)
  }
  const bytes = new Uint8Array(total)
  let at = 0
  for (const piece of pieces) { bytes.set(piece, at); at += piece.byteLength }
  return bytes
}

/** The bytes a host serves at a signature, within the fetch deadline
 *  (bounded-fetch.ts): a host that takes the request and never answers is a
 *  host that could not be read, never a gate left waiting. Read no further
 *  than SAFETY_BYTES_MAX, whatever length the host says or leaves out. The
 *  two shapes a host may serve bytes at are asked in turn, as readBySig asks
 *  them (derivation-attestation.ts), and bytes are taken only when they are
 *  the signature's: a host that answers one shape with a page of its own (a
 *  site's fallback) is asked the other, and a host that served neither whole
 *  could not be read. */
const readSafetyBytes = async (host: string, sig: string): Promise<Uint8Array | null> => {
  if (!SIG_RE.test(sig)) return null
  let failed = false
  for (const path of [`/content/${sig}`, `/${sig}`]) {
    try {
      // `?held`: a host that knows the flag answers a miss 204, not a 404.
      const res = await fetchWithDeadline(`${hostBase(host)}${path}?held`, { cache: 'force-cache' })
      if (res.status === 204 || res.status === 404 || res.status === 410) continue
      if (!res.ok) { failed = true; continue }
      if (Number(res.headers?.get?.('content-length') ?? 0) > SAFETY_BYTES_MAX) continue
      const bytes = await readAtMost(res, SAFETY_BYTES_MAX)
      if (!bytes) continue
      if (await signBytes(bytes) !== sig) { failed = true; continue }
      return bytes
    } catch { failed = true }
  }
  if (failed) throw new Error('the host could not be read')
  return null
}

export const liveSafetyReadDeps: SafetyReadDeps = {
  address: meaning => registerPoolMeaning(meaning),
  // FRESH, both: a read asked for now sees the host as it is now. The tab's
  // remembered misses (five minutes) would hide a voice's first index on a
  // host that had none a moment ago, and reading voices by key on every host
  // is exactly what fills that memory. A listing remembered absent would hide
  // where a voice's silence withdraws their word.
  listing: async (host, address) => {
    const said = await askPoolListing(hostBase(host), address, { fresh: true })
    if (said.state === 'silent') throw new Error('the host did not answer with a listing')
    return said.state === 'listed' ? said.text : null
  },
  index: async (host, pubkey) => {
    const read = await fetchHiveIndex(host, pubkey, undefined, { fresh: true })
    if (read.ok) return { roots: read.manifest.roots, createdAt: read.manifest.createdAt }
    if (read.reason === 'http' && read.status === 404) return null
    throw new Error(`the index could not be read: ${read.reason}`)
  },
  bytes: readSafetyBytes,
}

export interface SafetyClaimRead {
  /** The claimer's key. */
  readonly pubkey: string
  /** The claim record's signature, as the claimer's index names it. */
  readonly record: string
  readonly claim: SafetyClaimRecord
  /** When the index that names it was signed (seconds). */
  readonly signedAt: number
  /** The hosts whose copy of the claimer's index names this claim. */
  readonly hosts: readonly string[]
}

export interface SafetyReading {
  readonly subject: string
  /** One per claimer, by key. */
  readonly claims: readonly SafetyClaimRead[]
  /** FLAGS ELSEWHERE (fail closed, 2026-12-03): an `unsafe` claim about this
   *  subject that some host's current index for a key still names, when that
   *  is not the key's word in `claims`. Indexes are per host and any write
   *  re-signs one, so "the newest index" can be a host where the claimer only
   *  vouched while another host still holds their flag. `safetyOf` holds a
   *  level back for any of these: a flag is withdrawn only by dropping it on
   *  each host that names it. */
  readonly flags: readonly SafetyClaimRead[]
  /** The hosts asked, and the ones that listed anybody. */
  readonly asked: readonly string[]
  readonly listed: readonly string[]
  /** FAIL CLOSED (step 3): the hosts where something that could change what a
   *  voice you named said could not be read. Their index there (no answer, an
   *  error, an index that is not theirs); that host's listing, when their
   *  index there is silent and as new as their word, so the silence may be a
   *  withdrawal; or a record their index names that no host served whole,
   *  which may be a flag. Empty when everything that matters was read. A key
   *  you did not name never adds to it. */
  readonly unread: readonly string[]
}

export interface SafetyReadOptions {
  /** Read only the keys `named`. Each host's listing is still read, so a
   *  voice's silence where a host lists them still withdraws, but nobody
   *  else's index or record is fetched. The page gate reads this way: only
   *  your voices can change what it decides. */
  readonly voicesOnly?: boolean
}

/** Bytes a host served, believed only when they hash to the name asked for. */
const verified = async (deps: SafetyReadDeps, host: string, sig: string): Promise<string | null> => {
  const bytes = await deps.bytes(host, sig).catch(() => null)
  if (!bytes || (await signBytes(bytes)) !== sig) return null
  return new TextDecoder().decode(bytes)
}

/**
 * EVERYONE WHO HAS CLAIMED SOMETHING ABOUT `subject`, across every host given.
 *
 * Each host's pool says only who to ask. For each listed key the reader takes
 * that key's index from the same host (signature checked), and the newest
 * index any host holds for the key is the claimer's word: the last one wins.
 * A newest index that no longer names the subject is a withdrawal, and the
 * claimer is not shown. The record is read by signature from any host and
 * must hash to its name and be a claim about this subject.
 *
 * `named` are keys the reader already knows to ask (the voices its
 * requirements name, step 3). Each is read BY KEY from its own signed index
 * on every host, listed there or not, so a listing cut at CLAIMERS_PER_HOST
 * cannot hide one. An index read only by name can ADD a claim and never
 * withdraw one: a host that never listed the key may hold an index of theirs
 * that simply never named the subject, and that silence is not a withdrawal.
 * Where the host's listing does name the key, past the cut or not, silence is
 * read as it is for anyone listed. At most SAFETY_INDEX_READS indexes are
 * asked of one host at a time, and as many claimers' records are opened at
 * once.
 *
 * FAIL CLOSED for the keys `named`: what could not be read for one of them is
 * never taken as silence. The hosts it happened on are in `unread`, and a
 * reader that weighs this reading (the page gate) lets nothing run on it.
 */
export const readSafetyClaims = async (
  subject: string, hosts: readonly string[], deps: SafetyReadDeps = liveSafetyReadDeps, named: readonly string[] = [],
  options: SafetyReadOptions = {},
): Promise<SafetyReading> => {
  const key = safetyKey(subject)
  const asked = [...new Set(hosts.map(host => String(host ?? '').trim()).filter(Boolean))]
  if (!key) return { subject: '', claims: [], flags: [], asked, listed: [], unread: [] }
  const sig = key.slice(SAFETY_PREFIX.length)
  const pool = await deps.address(key)
  const voices = [...new Set(named.map(voice => String(voice ?? '').trim().toLowerCase()).filter(voice => SIG_RE.test(voice)))]
  const isVoice = new Set(voices)
  const unread = new Set<string>()

  type Seen = { host: string; pubkey: string; record: string; createdAt: number }
  /** A voice's index that is silent where the host's listing could not be
   *  read: a withdrawal, or a host that never held their claim. */
  type Quiet = { host: string; pubkey: string; createdAt: number }
  const quiet: Quiet[] = []
  const perHost = await Promise.all(asked.map(async (host): Promise<{ host: string; listed: boolean; seen: Seen[] }> => {
    // undefined: the host did not answer with a listing.
    const text = await deps.listing(host, pool).then(listing => listing, () => undefined)
    const lines = new Set(typeof text === 'string' ? text.split(/\r?\n/).map(line => line.trim().toLowerCase()).filter(line => SIG_RE.test(line)) : [])
    const listed = new Set([...lines].slice(0, CLAIMERS_PER_HOST))
    const keys = options.voicesOnly ? voices : [...new Set([...listed, ...voices])]
    const seen = await mapBounded(keys, SAFETY_INDEX_READS, async (pubkey): Promise<Seen | null> => {
      let index: Awaited<ReturnType<SafetyReadDeps['index']>>
      try { index = await deps.index(host, pubkey) } catch {
        // What a voice you named holds here is unknown: never their silence.
        if (isVoice.has(pubkey)) unread.add(host)
        return null
      }
      if (!index || !Number.isFinite(index.createdAt)) return null
      const record = String(index.roots?.[key] ?? '').toLowerCase()
      if (SIG_RE.test(record)) return { host, pubkey, record, createdAt: index.createdAt }
      // Silence withdraws only where the host lists the key: the whole
      // listing, so a voice past the cut withdraws as anyone listed does.
      if (lines.has(pubkey)) return { host, pubkey, record: '', createdAt: index.createdAt }
      if (text === undefined && isVoice.has(pubkey)) quiet.push({ host, pubkey, createdAt: index.createdAt })
      return null
    })
    return { host, listed: listed.size > 0, seen: seen.filter((entry): entry is Seen => !!entry) }
  }))

  const byKey = new Map<string, Seen[]>()
  for (const { seen } of perHost) for (const entry of seen) byKey.set(entry.pubkey, [...(byKey.get(entry.pubkey) ?? []), entry])

  /** The claim a record names, read from the hosts that name it first, then
   *  any. `unread` when no host served bytes that hash to it. */
  const open = async (record: string, holders: readonly string[]): Promise<SafetyClaimRecord | 'not-a-claim' | 'unread'> => {
    for (const host of [...holders, ...asked.filter(other => !holders.includes(other))]) {
      const text = await verified(deps, host, record)
      if (text === null) continue
      // The bytes are the record whoever served them: what they say is final.
      return parseSafetyClaim(text, sig) ?? 'not-a-claim'
    }
    return 'unread'
  }

  const entries = [...byKey]
  const read = await mapBounded(entries, SAFETY_INDEX_READS, async ([pubkey, seen]): Promise<{ claim: SafetyClaimRead | null; flags: SafetyClaimRead[] }> => {
    const voice = isVoice.has(pubkey)
    const newest = Math.max(...seen.map(entry => entry.createdAt))
    // A silence as new as their word, where the listing could not be read,
    // may be the withdrawal of that word.
    for (const each of quiet) if (each.pubkey === pubkey && each.createdAt >= newest) unread.add(each.host)
    const current = seen.filter(entry => entry.createdAt === newest)
    // The claimer's newest word, wherever it was read: an index that dropped
    // the key withdrew the claim, whatever an older copy elsewhere still says.
    const record = current.find(entry => entry.record)?.record ?? ''
    const agreed = !!record && !current.some(entry => entry.record !== record)
    const holders = current.map(entry => entry.host)
    const opened = agreed ? await open(record, holders) : null
    if (opened === 'unread' && voice) for (const host of holders) unread.add(host)
    const found = opened && typeof opened === 'object' ? opened : null
    const claim: SafetyClaimRead | null = found ? { pubkey, record, claim: found, signedAt: newest, hosts: holders } : null
    // Their newest word already flags it: nothing older can say more.
    if (found?.verdict === 'unsafe') return { claim, flags: [] }
    // Every other record a host's current index still names for this key: a
    // flag there is read whatever the newest index says (fail closed).
    const others = new Map<string, Seen[]>()
    for (const entry of seen) if (entry.record && !(agreed && entry.record === record)) others.set(entry.record, [...(others.get(entry.record) ?? []), entry])
    const flags: SafetyClaimRead[] = []
    for (const [other, where] of others) {
      const said = await open(other, where.map(entry => entry.host))
      // Unread, it may be a flag: for a voice, nothing is decided on their word.
      if (said === 'unread') { if (voice) for (const entry of where) unread.add(entry.host); continue }
      if (said === 'not-a-claim' || said.verdict !== 'unsafe') continue
      flags.push({ pubkey, record: other, claim: said, signedAt: Math.max(...where.map(entry => entry.createdAt)), hosts: where.map(entry => entry.host) })
    }
    return { claim, flags }
  })
  // A claimer whose read failed outright is unknown: for a voice, every host
  // that holds an index of theirs is unread.
  read.forEach((each, at) => {
    const [pubkey, seen] = entries[at]!
    if (!each && isVoice.has(pubkey)) for (const entry of seen) unread.add(entry.host)
  })
  const done = read.filter((each): each is { claim: SafetyClaimRead | null; flags: SafetyClaimRead[] } => !!each)
  const byPubkey = (a: SafetyClaimRead, b: SafetyClaimRead): number => a.pubkey.localeCompare(b.pubkey) || a.record.localeCompare(b.record)
  const claims = done.map(each => each.claim).filter((entry): entry is SafetyClaimRead => entry !== null).sort(byPubkey)
  const flags = done.flatMap(each => each.flags).sort(byPubkey)

  return { subject: sig, claims, flags, asked, listed: perHost.filter(host => host.listed).map(host => host.host), unread: [...unread].sort() }
}

/** What a claim says was checked, in the claimer's words: the resource its
 *  envelope names, read by signature from the first host that serves it. */
export const readChecked = async (claim: Pick<SafetyClaimRecord, 'checked'>, hosts: readonly string[], deps: Pick<SafetyReadDeps, 'bytes'> = liveSafetyReadDeps): Promise<string | null> => {
  const read = async (sig: string): Promise<string | null> => {
    for (const host of hosts) {
      const text = await verified(deps as SafetyReadDeps, host, sig)
      if (text !== null) return text
    }
    return null
  }
  const text = await read(claim.checked)
  if (text === null) return null
  let value: unknown = null
  try { value = JSON.parse(text) } catch { return text }
  if (!isMetaEnvelope(value)) return text
  const payload = metaPayloadOf(value)
  return payload?.kind === 'resource' ? read(payload.sig) : null
}

// ── the hosts the hive knows ───────────────────────────────────────────────

/** One list from several, folded to zone doors, each once, in order. */
export const safetyHostsOf = (...lists: readonly (readonly unknown[])[]): string[] =>
  [...new Set(lists.flat().map(host => zoneDoor(host)).filter(Boolean))].sort()

/**
 * EVERY HOST THIS HIVE KNOWS: the hosts it can ask (the community hosts it
 * carries, the ones its broker reads from, the public content host) and the
 * hosts it publishes to (its standing targets and the zones it holds). The
 * global index is the union of the claim pools across all of them.
 */
export const knownSafetyHosts = async (): Promise<string[]> => {
  const [network, carried, marked, bound] = await Promise.all([
    networkHosts().catch(() => [] as string[]),
    listCommunityHosts().catch(() => [] as string[]),
    nodesFor([], get<HostSyncLike>(HOST_SYNC_KEY)).catch(() => [] as string[]),
    listZoneBindings().then(bindings => bindings.map(binding => binding.zone)).catch(() => [] as string[]),
  ])
  return safetyHostsOf(network, carried, marked, bound)
}
