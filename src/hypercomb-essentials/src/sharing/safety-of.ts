// sharing/safety-of.ts
//
// ONE READING: safetyOf (documentation/community-safety-index.md, step 3,
// "One reading"). The claims read about a signature, weighed by YOUR
// requirements, give one answer: the highest level your requirements are met
// for, and why — which voices counted, which flagged, which said nothing.
//
// IT IS A PURE DERIVATION (D1, M1). The same claims and the same requirements
// give the same answer for anyone, with no clock, no host and no store asked.
// It is the only place requirements are interpreted, so no caller keeps its
// own copy of the rule.
//
// IT ANSWERS SAFETY, AND NOTHING ELSE. The page gate (page-safety-gate.ts)
// asks it and decides; this file decides nothing. An answer is never truth and
// is never kept (D2).
//
// WHAT RULES IS THE DOMAIN, where you named one (jwize 2026-11-29: "count
// domains"). Voices you put on one domain count once: the domain vouches when
// at least one of its keys vouches and none flags, and flags when any does. A
// voice you named no domain for counts as itself. Key counts are carried
// beside it and are shown, never ruled on.
//
// HELD BY A FLAG. One `unsafe` claim from any voice you listed, at any level,
// holds the subject back at every level you require, however many vouch
// (heldBy: any-flag): a flag says the bytes are unsafe, not unsafe at one
// level, and each level runs everything the one below it does (2026-12-03).
// A flag counts whatever the flagger took the bytes to be; a vouch counts
// only for what it says the bytes are.
//
// A dependency: it registers nothing. The `safety` queen drives it.

import {
  liveSafetyReadDeps, readSafetyClaims,
  type SafetyClaimRead, type SafetyLevel, type SafetyReadDeps, type SafetyReading, type SafetySubjectKind,
} from './safety-claim.js'
import {
  REQUIRED_SAFETY_LEVELS, heldSafetyRequirements, liveSafetyRequirementsDeps, namedSafetyVoices,
  type RequiredSafetyLevel, type SafetyRequirements, type SafetyRequirementsDeps, type SafetyTallyRequirement, type SafetyVoice,
} from './safety-requirements.js'

const RANK: Readonly<Record<SafetyLevel, number>> = { shown: 0, sealed: 1, 'sealed-with-powers': 2 }
const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** One level of your requirements, read against the claims. */
export interface SafetyLevelAnswer {
  readonly level: RequiredSafetyLevel
  /** You hold a requirement for this level. Without one it is never met. */
  readonly required: boolean
  readonly met: boolean
  /** How many counted voices you need, and how many more are missing: at
   *  sealed-with-powers, more behind one power. 0 when enough vouch (a flag
   *  may still hold the level back), and with no requirement at all. */
  readonly need: number
  readonly short: number
  /** A flag from a voice you listed, here or at another level, holds the
   *  subject back here. Never for a level you do not require. */
  readonly held: boolean
  /** Your voices, by what each said that counts at this level. `silent` said
   *  nothing that does: no claim, a claim about another kind of thing, or a
   *  vouch for less than this level. */
  readonly vouched: readonly SafetyVoice[]
  readonly flagged: readonly SafetyVoice[]
  readonly unclear: readonly SafetyVoice[]
  readonly silent: readonly SafetyVoice[]
  /** What rules: each domain once, a voice with no domain as itself. */
  readonly counted: { readonly vouch: number; readonly flag: number; readonly of: number }
  /** How many keys stood behind that. Shown, never ruled on. */
  readonly keys: { readonly vouch: number; readonly flag: number; readonly unclear: number; readonly of: number }
  /** The powers enough of your voices vouch for; empty below sealed-with-powers. */
  readonly powers: readonly string[]
  /** Counts you take from a community or colony. Not read: tallies are not
   *  built, so they add nothing to this answer. */
  readonly unread: readonly SafetyTallyRequirement[]
}

export interface SafetyAnswer {
  readonly subject: string
  readonly as: SafetySubjectKind
  /** The highest level your requirements are met for; `shown` when none is. */
  readonly level: SafetyLevel
  /** Which requirement that was, or null. */
  readonly met: RequiredSafetyLevel | null
  /** Every level, highest first: the why. */
  readonly levels: readonly SafetyLevelAnswer[]
  /** Claimers your requirements do not name. A number, and nothing more. */
  readonly unlisted: number
}

const readLevel = (
  level: RequiredSafetyLevel, as: SafetySubjectKind, said: ReadonlyMap<string, SafetyClaimRead>,
  flaggedAnywhere: ReadonlySet<string>, requirements: SafetyRequirements | null, flaggedByYours: boolean,
): SafetyLevelAnswer => {
  const rule = requirements?.levels[level]
  const voices = [...(rule?.voices ?? [])].sort((a, b) => byCode(a.key, b.key))
  const vouched: SafetyVoice[] = [], flagged: SafetyVoice[] = [], unclear: SafetyVoice[] = [], silent: SafetyVoice[] = []
  for (const voice of voices) {
    const claim = said.get(voice.key)?.claim
    if (claim?.verdict === 'unsafe' || flaggedAnywhere.has(voice.key)) flagged.push(voice)
    else if (claim?.as === as && claim.verdict === 'safe' && RANK[claim.level] >= RANK[level]) vouched.push(voice)
    else if (claim?.as === as && claim.verdict === 'unclear') unclear.push(voice)
    else silent.push(voice)
  }
  const unit = (voice: SafetyVoice): string => voice.domain || voice.key
  const units = new Set(voices.map(unit))
  const flagging = new Set(flagged.map(unit))
  const vouching = new Set(vouched.map(unit).filter(each => !flagging.has(each)))
  // The rule is read here and nowhere else, so its floor is held here too: a
  // need that is not a whole number of at least one is no rule that can be
  // met, however the requirements were made.
  const ruled = !!rule && Number.isInteger(rule.need) && rule.need >= 1
  const need = ruled ? rule!.need : rule ? Math.max(1, Math.ceil(Number(rule.need) || 1)) : 0
  // A power counts when enough counted voices name it, each once.
  const behind = new Map<string, Set<string>>()
  const powered = level === 'sealed-with-powers'
  if (powered) {
    for (const voice of vouched) {
      if (!vouching.has(unit(voice))) continue
      for (const power of said.get(voice.key)?.claim.powers ?? []) behind.set(power, (behind.get(power) ?? new Set()).add(unit(voice)))
    }
  }
  const powers = [...behind].filter(([, by]) => ruled && by.size >= need).map(([power]) => power).sort(byCode)
  const held = !!rule && flaggedByYours
  const enough = ruled && vouching.size >= need && (!powered || powers.length > 0)
  // At sealed-with-powers what is missing is voices behind ONE power: those
  // that vouch for different powers do not add up.
  const most = powered ? Math.max(0, ...[...behind.values()].map(by => by.size)) : vouching.size
  return {
    level, required: !!rule, met: enough && !held, need, short: !rule || enough ? 0 : Math.max(1, need - most), held,
    vouched, flagged, unclear, silent,
    counted: { vouch: vouching.size, flag: flagging.size, of: units.size },
    keys: { vouch: vouched.length, flag: flagged.length, unclear: unclear.length, of: voices.length },
    powers, unread: [...(rule?.tallies ?? [])],
  }
}

/**
 * Is `subject` safe FOR YOU, as this kind of thing, and at what level?
 *
 * Pure: from the claims read and your requirements, and nothing else. With no
 * requirements nothing is met and the level is `shown`, where nothing runs.
 */
export const safetyOf = (
  subject: string, as: SafetySubjectKind, claims: readonly SafetyClaimRead[], requirements: SafetyRequirements | null,
): SafetyAnswer => {
  const sig = String(subject ?? '').toLowerCase()
  // One claim per claimer: the newest their index was signed with. But a
  // flag fails closed: a claimer with ANY unsafe claim about this subject
  // among the reads (another host's index still names it) is a flag, whatever
  // their newest index says (safety-claim.ts SafetyReading.flags).
  const said = new Map<string, SafetyClaimRead>()
  const flaggedAnywhere = new Set<string>()
  for (const read of [...claims].sort((a, b) => a.signedAt - b.signedAt || byCode(a.record, b.record))) {
    if (read.claim.subject !== sig) continue
    said.set(read.pubkey, read)
    if (read.claim.verdict === 'unsafe') flaggedAnywhere.add(read.pubkey)
  }
  const named = new Set(namedSafetyVoices(requirements))
  // One flag from any voice you listed holds every level you require.
  const flaggedByYours = [...named].some(key => flaggedAnywhere.has(key))
  const levels = [...REQUIRED_SAFETY_LEVELS].sort((a, b) => RANK[b] - RANK[a]).map(level => readLevel(level, as, said, flaggedAnywhere, requirements, flaggedByYours))
  const met = levels.find(level => level.met)?.level ?? null
  return { subject: sig, as, level: met ?? 'shown', met, levels, unlisted: [...said.keys()].filter(key => !named.has(key)).length }
}

// ── reading, then answering ────────────────────────────────────────────────

export interface SafetyOfReading {
  readonly reading: SafetyReading
  /** Your requirements, or null when a kept document could not be read
   *  whole: then nothing counts, and the caller says so. */
  readonly requirements: SafetyRequirements | null
  /** The answer for one kind of thing, derived from the two above. */
  answer(as: SafetySubjectKind): SafetyAnswer
}

/**
 * Read the claims about `subject`, then weigh them. The voices your
 * requirements name are read BY KEY, each from its own signed index on every
 * host asked, so a listing cut short or flooded with junk keys cannot hide
 * one of them. A host's listing stays what it was: a way to discover who else
 * has spoken.
 */
export const readSafetyOf = async (
  subject: string, hosts: readonly string[],
  deps: SafetyReadDeps = liveSafetyReadDeps, store: SafetyRequirementsDeps = liveSafetyRequirementsDeps,
): Promise<SafetyOfReading> => {
  const held = await heldSafetyRequirements(store)
  const requirements = held.ok ? held.requirements : null
  const reading = await readSafetyClaims(subject, hosts, deps, namedSafetyVoices(requirements))
  return { reading, requirements, answer: as => safetyOf(reading.subject, as, [...reading.claims, ...reading.flags], requirements) }
}
