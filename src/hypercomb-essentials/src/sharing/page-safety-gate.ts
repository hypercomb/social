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
// `sealed-with-powers`, so a claim cannot ask for one. A vouch is for these
// bytes only: the parts another tile would seat into the page run only when
// each may run on its own (site-view.drone.ts #mountSealedPage).
//
// FAIL CLOSED. No requirements, requirements that cannot be read whole, no
// host to ask, a host that could not be read for a voice you named, hosts that
// do not answer within PAGE_SAFETY_DEADLINE_MS, an answer about other bytes or
// another kind of thing, an answer whose level its own why does not bear out:
// all `shown`. A flag from any voice you listed, at any level, holds the page
// back however many vouch (heldBy: any-flag), and a flag any host still holds
// for that voice counts (safety-claim.ts SafetyReading.flags). Claimers you did
// not name count for nothing, so the gate never reads them.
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
import { safetyOf, type SafetyAnswer } from './safety-of.js'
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
  /** A host could not be read for a voice you named, or the hosts did not
   *  answer in time: `unread` names the hosts when they are known. */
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
  /** The signature of the requirements document this was decided under, or
   *  '' when none was read. A surface keeps a page running on your voices'
   *  word only while this stays the same. */
  readonly requirements: string
  /** The hosts that could not be read for a voice you named. */
  readonly unread: readonly string[]
}

const SHOWN = (subject: string, why: PageSafetyWhy, answer: SafetyAnswer | null = null, requirements = '', unread: readonly string[] = []): PageSafetyDecision =>
  ({ subject, level: 'shown', runs: false, powers: [], why, answer, requirements, unread })

/**
 * THE DECISION, pure. From the answer `safetyOf` gave about `subject` as a
 * page, the most the page may do. Everything the answer claims is checked
 * against its own why: a level is taken only when the answer is about these
 * bytes, as a page, and that level is required, met and held back by no flag,
 * and no voice listed at any other level flagged it either.
 */
export const pageSafetyDecision = (subject: string, answer: SafetyAnswer | null, requirements = ''): PageSafetyDecision => {
  const sig = String(subject ?? '').trim().toLowerCase()
  if (!SIG_RE.test(sig) || !answer) return SHOWN(sig, 'unread', answer, requirements)
  if (answer.subject !== sig || answer.as !== 'page') return SHOWN(sig, 'unread', null, requirements)
  // A flag says the bytes are unsafe, not unsafe at one level: one from a
  // voice you listed anywhere holds the page, whatever another level's voices say.
  if (answer.levels.some(level => level.held || level.flagged.length > 0)) return SHOWN(sig, 'weighed', answer, requirements)
  const met = answer.met ? answer.levels.find(level => level.level === answer.met) : undefined
  if (!met || answer.level !== met.level || !met.required || !met.met) return SHOWN(sig, 'weighed', answer, requirements)
  if (met.level === 'sealed-with-powers' && met.powers.length === 0) return SHOWN(sig, 'weighed', answer, requirements)
  return {
    subject: sig, level: met.level, runs: true, powers: met.level === 'sealed-with-powers' ? [...met.powers] : [],
    why: 'weighed', answer, requirements, unread: [],
  }
}

// ── asking, live ───────────────────────────────────────────────────────────

export interface PageSafetyDeps {
  readonly store: SafetyRequirementsDeps
  readonly read: SafetyReadDeps
  hosts(): Promise<string[]>
  now(): number
  /** How long one ask may take; PAGE_SAFETY_DEADLINE_MS when not given. */
  readonly deadlineMs?: number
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

/** How long an answer that could not be read whole is reused: it holds the
 *  page, so reusing it never lets anything run, and a surface that reconciles
 *  on every pass does not ask every host each time. The hosts are asked again
 *  after this. */
export const PAGE_SAFETY_RETRY_MS = 15_000

/** How long one ask may take, every host together. Each fetch has its own
 *  deadline (bounded-fetch.ts); this bounds them all, so a host that never
 *  answers holds the page, never the gate. */
export const PAGE_SAFETY_DEADLINE_MS = 20_000

type Asked = { readonly at: number; readonly keep: number; readonly decision: Promise<PageSafetyDecision>; readonly answered: { done: boolean } }
const asked = new Map<string, Asked>()

/** Forget every answer this tab is reusing. */
export const forgetPageSafety = (): void => { asked.clear() }

/** Reused only inside its window. A clock that stepped back is no reason to
 *  keep an answer longer: an age below zero is no age. */
const fresh = (entry: Asked, now: number): boolean => {
  const age = now - entry.at
  return age >= 0 && age < entry.keep
}

const withDeadline = <T>(work: Promise<T>, ms: number): Promise<T> => new Promise<T>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('the hosts did not answer in time')), ms)
  work.then(value => { clearTimeout(timer); resolve(value) }, error => { clearTimeout(timer); reject(error) })
})

/**
 * MAY THIS PAGE RUN, SEALED, ON YOUR VOICES' WORD? Asked only for a page the
 * gate would otherwise hold (featureNeedsReview). Never throws: any failure
 * is `shown`.
 *
 * `asking` is told the signature of your requirements just before the hosts
 * are asked, and when a pass joins an ask still waiting on them; never when an
 * answer already given is reused. A surface keeping a page up on an answer
 * given under other requirements takes it down then, and says that your
 * voices are being asked.
 */
export const askPageSafety = async (
  subject: string, deps: PageSafetyDeps = livePageSafetyDeps, asking?: (requirements: string) => void,
): Promise<PageSafetyDecision> => {
  const sig = String(subject ?? '').trim().toLowerCase()
  if (!SIG_RE.test(sig)) return SHOWN(sig, 'unread')
  const held = await heldSafetyRequirements(deps.store).catch(() => ({ ok: false }) as const)
  if (!held.ok) return SHOWN(sig, 'unreadable')
  if (!hasSafetyRequirements(held.requirements)) return SHOWN(sig, 'no-requirements')
  const requirements = held.requirements
  const key = `${sig}\n${held.sig}`
  const now = deps.now()
  const reuse = asked.get(key)
  if (reuse && fresh(reuse, now)) {
    // Joining an ask another pass started: this pass is under these
    // requirements too, and nothing has answered to them yet.
    if (!reuse.answered.done) { try { asking?.(held.sig) } catch { /* a surface's trouble is not the gate's */ } }
    return reuse.decision
  }
  for (const [old, entry] of asked) if (!fresh(entry, now)) asked.delete(old)
  try { asking?.(held.sig) } catch { /* a surface's trouble is not the gate's */ }
  const decision = (async (): Promise<PageSafetyDecision> => {
    const hosts = await deps.hosts().catch(() => [] as string[])
    if (!hosts.length) return SHOWN(sig, 'no-hosts', null, held.sig)
    // Weighed by the very requirements this answer is kept under, read once
    // above: what you require cannot change between the key and the answer.
    // Only your voices are read: nobody else's word can change the decision.
    const reading = await withDeadline(
      readSafetyClaims(sig, hosts, deps.read, namedSafetyVoices(requirements), { voicesOnly: true }),
      deps.deadlineMs ?? PAGE_SAFETY_DEADLINE_MS,
    ).catch(() => null)
    if (!reading) return SHOWN(sig, 'unread', null, held.sig)
    // What one of your voices said somewhere could not be read: it may be a
    // flag, or the withdrawal of a vouch. Nothing runs on their word then.
    if (reading.unread.length) return SHOWN(sig, 'unread', null, held.sig, reading.unread)
    return pageSafetyDecision(sig, safetyOf(sig, 'page', [...reading.claims, ...reading.flags], requirements), held.sig)
  })()
  const answered = { done: false }
  const entry: Asked = { at: now, keep: PAGE_SAFETY_REUSE_MS, decision, answered }
  asked.set(key, entry)
  const decided = await decision
  answered.done = true
  // An answer that could not be read whole holds the page, and is asked again
  // soon: counted from when it came, since an ask that waited out the hosts
  // took longer than the window itself.
  if (decided.why === 'unread' && asked.get(key) === entry) asked.set(key, { ...entry, at: deps.now(), keep: PAGE_SAFETY_RETRY_MS })
  return decided
}

// ── the line ───────────────────────────────────────────────────────────────

const t = (key: string, fallback: string, params: Record<string, string | number> = {}): string => {
  const value = get<I18nProvider>(I18N_IOC_KEY)?.t?.(key, params)
  return value && value !== key ? value : fallback.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''))
}

/** A voice as the `safety` word names it: its domain, and enough of its key to tell. */
export const safetyVoiceName = (voice: SafetyVoice): string => {
  const key = `${voice.key.slice(0, 12)}…`
  return voice.domain ? `${voice.domain} (${key})` : key
}

/** Names as the line gives them, one domain once: a domain you put several
 *  keys on is one voice, named by the domain alone; a voice with no domain
 *  by the start of its key. */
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

export interface VouchedByLine {
  /** `runs`: community trust lets the page run, sealed. `held`: it does not. */
  readonly tone: 'runs' | 'held'
  readonly text: string
}

/** The line while your voices are being asked: the page stays held until they answer. */
export const pageSafetyAskingLine = (): VouchedByLine =>
  ({ tone: 'held', text: t('safety.gate.asking', 'Asking the voices you named whether it may run, sealed…') })

/** The line for a page your voices let run whose bytes are not in this hive:
 *  there is nothing here to run yet. */
export const pageSafetyNotHereLine = (): VouchedByLine =>
  ({ tone: 'held', text: t('safety.gate.nothere', 'Your voices vouched for this page, but its bytes are not in this hive yet, so it cannot be opened.') })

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
  const unread = (): VouchedByLine => decision.unread.length
    ? held(t('safety.gate.unreadhosts', 'Not run on anyone\'s word: {hosts} could not be read just now, and a voice you named may have spoken there.', { hosts: decision.unread.join(', ') }))
    : held(t('safety.gate.unread', 'Not run on anyone\'s word: the hosts could not be read just now.'))
  switch (decision.why) {
    case 'no-requirements':
      return null
    case 'unreadable':
      return held(t('safety.gate.unreadable', 'Not run on anyone\'s word: your safety requirements could not be read whole, so nothing counts.'))
    case 'no-hosts':
      return held(t('safety.gate.nohosts', 'Not run on anyone\'s word: this hive knows no host to ask who has vouched for it.'))
    case 'unread':
      return unread()
  }
  const answer = decision.answer
  const met = decision.runs && answer ? answer.levels.find(level => level.level === decision.level) : undefined
  if (met) {
    const params = { who: named(met.vouched), need: met.need, of: met.counted.of, level: met.level, powers: decision.powers.join(', ') }
    return {
      tone: 'runs',
      text: decision.level === 'sealed-with-powers'
        ? t('safety.gate.runs.powers', 'Runs sealed: vouched for by {who}, which meets your rule of {need} of your {of} voices for {level}, and enough of them name the powers {powers}. A sealed page is not given powers yet, so it runs with none.', params)
        : t('safety.gate.runs', 'Runs sealed: vouched for by {who}, which meets your rule of {need} of your {of} voices for {level}.', params),
    }
  }
  // Held, measured against the lowest level you require; every voice that
  // flagged it is named, at whatever level you listed them.
  const level = answer ? [...answer.levels].reverse().find(each => each.required) : undefined
  if (!answer || !level) return unread()
  const parts = [t('safety.gate.held', 'Held: {vouch} of the {need} voices you require for {level}.', { vouch: level.counted.vouch, need: level.need, level: level.level })]
  const flagged = answer.levels.flatMap(each => each.flagged)
  if (flagged.length) parts.push(t('safety.gate.flagged', 'Flagged by {who}.', { who: named(flagged) }))
  if (level.level === 'sealed-with-powers' && level.counted.vouch >= level.need && !level.powers.length && !flagged.length) {
    parts.push(t('safety.gate.powers.apart', 'The voices that vouch name different powers.'))
  }
  for (const tally of level.unread) parts.push(t('safety.gate.unreadtally', 'The count you take from {name} is not read yet.', { name: tally.name }))
  return held(parts.join(' '))
}
