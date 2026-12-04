// sharing/page-safety-gate.ts
//
// THE PAGE GATE'S THIRD WAY THROUGH (documentation/community-safety-index.md,
// step 3, second half; "5. The gates ask it" and "6. It says so").
//
// A page from elsewhere that you have not reviewed, whose domain you do not
// trust and that sits under no root you allowed (feature-availability.ts
// featureNeedsReview) used to have one answer: shown, nothing runs. Now the
// gate also asks your requirements (safetyOf, safety-of.ts) about the page's
// signature, as a `page`, and takes the most they allow:
//
//   shown               nothing met, or nothing required: the page does not run
//   sealed              it runs in the sealed frame (page-run-gate.ts)
//   sealed-with-powers  it runs in the same sealed frame. A sealed page is not
//                       given powers yet, so it runs with none; the line says so
//
// NEVER AS YOU. No answer from this file lets a page run in the hive's own
// document: the surfaces that ask it mount a page it lets through only in the
// sealed frame, whatever else is true of the page. There is no level above
// `sealed-with-powers`, so a claim cannot ask for one.
//
// FAIL CLOSED. No requirements, requirements that cannot be read whole, no
// host to ask, a read that fails, an answer about other bytes or another kind
// of thing, an answer whose level its own why does not bear out: all `shown`.
// A flag from a voice you listed holds the page back however many vouch
// (heldBy: any-flag), and a flag any host still holds for that voice counts
// (safety-claim.ts SafetyReading.flags). Claimers you did not name count for
// nothing (safetyOf `unlisted`).
//
// IT SAYS SO. `vouchedByLine` is the one sentence a surface shows beside the
// page: which of your voices vouched and which rule that met, or how far short
// it fell and who flagged it.
//
// Nothing ships: no requirement, voice or root is derived (jwize 2026-12-03).
// A hive that set nothing asks no host anything here, opens no pool, and shows
// no line: until its participant names a voice, a held page looks exactly as
// it did before this gate existed.

import { I18N_IOC_KEY, get, type I18nProvider } from '@hypercomb/core'
import { knownSafetyHosts, liveSafetyReadDeps, readSafetyClaims, type SafetyLevel, type SafetyReadDeps } from './safety-claim.js'
import { safetyOf, type SafetyAnswer, type SafetyLevelAnswer } from './safety-of.js'
import {
  hasSafetyRequirements, heldSafetyRequirements, liveSafetyRequirementsDeps, namedSafetyVoices,
  type SafetyRequirementsDeps, type SafetyVoice,
} from './safety-requirements.js'

const SIG_RE = /^[a-f0-9]{64}$/

/** Why the gate decided what it did. */
export type PageSafetyWhy =
  /** You set no requirements: nobody's word lets anything run. */
  | 'no-requirements'
  /** A requirements document is kept and could not be read whole. */
  | 'unreadable'
  /** This hive knows no host to ask. */
  | 'no-hosts'
  /** The hosts could not be read. */
  | 'unread'
  /** Your requirements were weighed: `answer` says how. */
  | 'weighed'

export interface PageSafetyDecision {
  readonly subject: string
  /** The most the page may do: `shown` unless your requirements are met. */
  readonly level: SafetyLevel
  /** The page may run, sealed. False exactly when `level` is `shown`. */
  readonly runs: boolean
  /** The powers your voices vouched for at sealed-with-powers. Named, never
   *  granted: no sealed frame takes powers yet. */
  readonly powers: readonly string[]
  readonly why: PageSafetyWhy
  /** The answer weighed, when there was one. */
  readonly answer: SafetyAnswer | null
}

const SHOWN = (subject: string, why: PageSafetyWhy, answer: SafetyAnswer | null = null): PageSafetyDecision =>
  ({ subject, level: 'shown', runs: false, powers: [], why, answer })

/**
 * THE DECISION, pure. From the answer `safetyOf` gave about `subject` as a
 * page, the most the page may do. Everything the answer claims is checked
 * against its own why: a level is taken only when the answer is about these
 * bytes, as a page, and that level is required, met and held back by no flag.
 */
export const pageSafetyDecision = (subject: string, answer: SafetyAnswer | null): PageSafetyDecision => {
  const sig = String(subject ?? '').trim().toLowerCase()
  if (!SIG_RE.test(sig) || !answer) return SHOWN(sig, 'unread', answer)
  if (answer.subject !== sig || answer.as !== 'page') return SHOWN(sig, 'unread', null)
  const met = answer.met ? answer.levels.find(level => level.level === answer.met) : undefined
  if (!met || answer.level !== met.level || !met.required || !met.met || met.held || met.flagged.length > 0) return SHOWN(sig, 'weighed', answer)
  if (met.level === 'sealed-with-powers' && met.powers.length === 0) return SHOWN(sig, 'weighed', answer)
  return { subject: sig, level: met.level, runs: true, powers: met.level === 'sealed-with-powers' ? [...met.powers] : [], why: 'weighed', answer }
}

// ── asking, live ───────────────────────────────────────────────────────────

export interface PageSafetyDeps {
  readonly store: SafetyRequirementsDeps
  readonly read: SafetyReadDeps
  hosts(): Promise<string[]>
  now(): number
}

export const livePageSafetyDeps: PageSafetyDeps = {
  store: liveSafetyRequirementsDeps,
  read: liveSafetyReadDeps,
  hosts: knownSafetyHosts,
  now: () => Date.now(),
}

/** How long one tab reuses an answer for the same page under the same
 *  requirements document. A surface reconciles on every navigate and
 *  synchronize; without this each pass would ask every host again. Held in
 *  memory only, never kept (D2), and keyed by the requirements' signature, so
 *  any change to what you require asks again at once. */
export const PAGE_SAFETY_REUSE_MS = 60_000

const asked = new Map<string, { readonly at: number; readonly decision: Promise<PageSafetyDecision> }>()

/** Forget every answer this tab is reusing. */
export const forgetPageSafety = (): void => { asked.clear() }

/**
 * MAY THIS PAGE RUN, SEALED, ON YOUR VOICES' WORD? Asked only for a page the
 * gate would otherwise hold (featureNeedsReview). Never throws: any failure
 * is `shown`.
 */
export const askPageSafety = async (subject: string, deps: PageSafetyDeps = livePageSafetyDeps): Promise<PageSafetyDecision> => {
  const sig = String(subject ?? '').trim().toLowerCase()
  if (!SIG_RE.test(sig)) return SHOWN(sig, 'unread')
  const held = await heldSafetyRequirements(deps.store).catch(() => ({ ok: false }) as const)
  if (!held.ok) return SHOWN(sig, 'unreadable')
  if (!hasSafetyRequirements(held.requirements)) return SHOWN(sig, 'no-requirements')
  const requirements = held.requirements
  const key = `${sig}\n${held.sig}`
  const now = deps.now()
  const reuse = asked.get(key)
  if (reuse && now - reuse.at < PAGE_SAFETY_REUSE_MS) return reuse.decision
  for (const [old, entry] of asked) if (now - entry.at >= PAGE_SAFETY_REUSE_MS) asked.delete(old)
  const decision = (async (): Promise<PageSafetyDecision> => {
    const hosts = await deps.hosts().catch(() => [] as string[])
    if (!hosts.length) return SHOWN(sig, 'no-hosts')
    // Weighed by the very requirements this answer is kept under, read once
    // above: what you require cannot change between the key and the answer.
    const reading = await readSafetyClaims(sig, hosts, deps.read, namedSafetyVoices(requirements)).catch(() => null)
    if (!reading) return SHOWN(sig, 'unread')
    return pageSafetyDecision(sig, safetyOf(sig, 'page', [...reading.claims, ...reading.flags], requirements))
  })()
  const entry = { at: now, decision }
  asked.set(key, entry)
  const decided = await decision
  // A failed read is not reused: the next pass asks again.
  if (decided.why === 'unread' && asked.get(key) === entry) asked.delete(key)
  return decided
}

// ── the line ───────────────────────────────────────────────────────────────

const t = (key: string, fallback: string, params: Record<string, string | number> = {}): string => {
  const value = get<I18nProvider>(I18N_IOC_KEY)?.t?.(key, params)
  return value && value !== key ? value : fallback.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''))
}

/** A voice as a line names it: its domain, and enough of its key to tell. */
export const safetyVoiceName = (voice: SafetyVoice): string => {
  const key = `${voice.key.slice(0, 12)}…`
  return voice.domain ? `${voice.domain} (${key})` : key
}

/** Names, one domain once: a domain you put several keys on is one voice. */
const named = (voices: readonly SafetyVoice[]): string => {
  const seen = new Set<string>()
  const out: string[] = []
  for (const voice of voices) {
    const unit = voice.domain || voice.key
    if (seen.has(unit)) continue
    seen.add(unit)
    out.push(voice.domain || safetyVoiceName(voice))
  }
  return out.join(', ')
}

/** The level a held page is measured against: the lowest one you require. */
const heldAgainst = (answer: SafetyAnswer): SafetyLevelAnswer | undefined =>
  [...answer.levels].reverse().find(level => level.required)

export interface VouchedByLine {
  /** `runs`: community trust lets the page run, sealed. `held`: it does not. */
  readonly tone: 'runs' | 'held'
  readonly text: string
}

/**
 * THE "VOUCHED BY" LINE (design section 6): one plain sentence that says which
 * of your voices vouched and which of your rules that met, or why the page is
 * held. A surface shows it beside the page.
 *
 * Null when you set no requirements: there is no voice of yours to name, and
 * a hive that has not opted in sees its held pages exactly as before.
 */
export const vouchedByLine = (decision: PageSafetyDecision): VouchedByLine | null => {
  const held = (text: string): VouchedByLine => ({ tone: 'held', text })
  switch (decision.why) {
    case 'no-requirements':
      return null
    case 'unreadable':
      return held(t('safety.gate.unreadable', 'Not run on anyone\'s word: your safety requirements could not be read whole, so nothing counts.'))
    case 'no-hosts':
      return held(t('safety.gate.nohosts', 'Not run on anyone\'s word: this hive knows no host to ask who has vouched for it.'))
    case 'unread':
      return held(t('safety.gate.unread', 'Not run on anyone\'s word: the hosts could not be read just now.'))
  }
  const answer = decision.answer
  const met = decision.runs && answer ? answer.levels.find(level => level.level === decision.level) : undefined
  if (met) {
    const params = { who: named(met.vouched.filter(voice => !met.flagged.includes(voice))), need: met.need, of: met.counted.of, level: met.level, powers: decision.powers.join(', ') }
    return {
      tone: 'runs',
      text: decision.level === 'sealed-with-powers'
        ? t('safety.gate.runs.powers', 'Runs sealed: vouched for by {who} with the powers {powers}, which meets your rule of {need} of your {of} voices for {level}. A sealed page is not given powers yet, so it runs with none.', params)
        : t('safety.gate.runs', 'Runs sealed: vouched for by {who}, which meets your rule of {need} of your {of} voices for {level}.', params),
    }
  }
  const level = answer ? heldAgainst(answer) : undefined
  if (!level) return held(t('safety.gate.unread', 'Not run on anyone\'s word: the hosts could not be read just now.'))
  const parts = [t('safety.gate.held', 'Held: {vouch} of the {need} voices you require for {level}.', { vouch: level.counted.vouch, need: level.need, level: level.level })]
  if (level.flagged.length) parts.push(t('safety.gate.flagged', 'Flagged by {who}.', { who: named(level.flagged) }))
  if (level.level === 'sealed-with-powers' && level.counted.vouch >= level.need && !level.powers.length && !level.flagged.length) {
    parts.push(t('safety.gate.powers.apart', 'The voices that vouch name different powers.'))
  }
  for (const tally of level.unread) parts.push(t('safety.gate.unreadtally', 'The count you take from {name} is not read yet.', { name: tally.name }))
  if (answer?.unlisted) parts.push(t('safety.gate.unlisted', '{count} who are not your voices also spoke; they count for nothing here.', { count: answer.unlisted }))
  return held(parts.join(' '))
}
