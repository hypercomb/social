// sharing/safety.queen.ts
//
// `safety` — read who has vouched for a signature, or sign your own claim
// about it (documentation/community-safety-index.md, step 2).
//
//   safety <subject>                     who has claimed what about these bytes,
//                                        asked of EVERY host this hive knows
//   safety <subject> on <host>           the same, asking that host as well
//   safety claim <subject> <as> <verdict> [<level>] [with <power>,<power>]
//          <how you checked it…> on <host>
//                                        sign a claim with your key: it is
//                                        named in your own index on that host
//                                        as `safety:<subject>`, and replaces
//                                        the one you held there
//
//   <as>       page · script · image · content · template · bundle
//   <verdict>  safe · unsafe (a flag) · unclear
//   <level>    shown · sealed · sealed-with-powers (the most you vouch for;
//              sealed when you say safe and name none)
//
// The host is said the way `derive … on <host>` says it; `@<host>` is read
// too. There is no default host (jwize 2026-10-11): a claim line that names
// none signs nothing.
//
// A claim is evidence, and nothing runs because of one: no gate reads claims
// until requirements exist (step 3). What you checked is kept as a resource
// the claim names by signature.

import { EffectBus, I18N_IOC_KEY, QueenBee, get, type I18nProvider } from '@hypercomb/core'
import {
  SAFETY_LEVELS, SAFETY_SUBJECT_KINDS, SAFETY_VERDICTS, knownSafetyHosts, readSafetyClaims, safetyHostsOf, signSafetyClaim,
  type SafetyLevel, type SafetySubjectKind, type SafetyVerdict,
} from './safety-claim.js'
import { zoneDoor } from './zone-door.js'

const SIG_RE = /^[a-f0-9]{64}$/
const short = (sig: string): string => `${sig.slice(0, 12)}…`

const t = (key: string, fallback: string, params: Record<string, string | number> = {}): string => {
  const value = get<I18nProvider>(I18N_IOC_KEY)?.t?.(key, params)
  return value && value !== key ? value : fallback.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''))
}
const say = (message: string): void => { EffectBus.emit('activity:log', { message, icon: 'verified_user' }) }
const tell = (type: 'success' | 'warning' | 'error' | 'info', message: string): void => {
  EffectBus.emit('toast:show', { type, title: 'safety', message, duration: 8000 })
}

export type SafetyLine =
  | { readonly verb: 'read'; readonly subject: string; readonly host: string }
  | {
    readonly verb: 'claim'; readonly subject: string; readonly host: string
    readonly as: SafetySubjectKind | ''; readonly verdict: SafetyVerdict | ''; readonly level: SafetyLevel | ''
    readonly powers: readonly string[]; readonly how: string
  }

const among = <T extends string>(allowed: readonly T[], word: string | undefined): T | '' =>
  allowed.includes(word as T) ? word as T : ''

/** The words of a `safety` line. The fields come in one order (subject, what
 *  it is, verdict, level, powers) and whatever follows them is how it was
 *  checked, kept as said. */
export const parseSafetyArgs = (args: string): SafetyLine => {
  let parts = args.trim().split(/\s+/).filter(Boolean)
  let named = ''
  // The host closes the line (`… on example.com`), or is an @word anywhere.
  if (parts.length >= 2 && parts[parts.length - 2]!.toLowerCase() === 'on') {
    named = parts[parts.length - 1]!
    parts = parts.slice(0, -2)
  } else {
    const at = parts.findIndex(part => part.startsWith('@') && part.length > 1)
    if (at >= 0) { named = parts[at]!.slice(1); parts = parts.filter((_, i) => i !== at) }
  }
  const host = zoneDoor(named)
  const claiming = parts[0]?.toLowerCase() === 'claim'
  if (claiming) parts = parts.slice(1)
  const subject = SIG_RE.test(parts[0]?.toLowerCase() ?? '') ? parts[0]!.toLowerCase() : ''
  if (!claiming) return { verb: 'read', subject, host }
  let rest = subject ? parts.slice(1) : parts
  const as = among(SAFETY_SUBJECT_KINDS, rest[0]?.toLowerCase())
  if (as) rest = rest.slice(1)
  const verdict = among(SAFETY_VERDICTS, rest[0]?.toLowerCase())
  if (verdict) rest = rest.slice(1)
  const level = among(SAFETY_LEVELS, rest[0]?.toLowerCase())
  if (level) rest = rest.slice(1)
  let powers: string[] = []
  if (rest[0]?.toLowerCase() === 'with' && rest[1]) {
    powers = rest[1].toLowerCase().split(',').map(power => power.trim()).filter(Boolean)
    rest = rest.slice(2)
  }
  return { verb: 'claim', subject, host, as, verdict, level, powers, how: rest.join(' ') }
}

export class SafetyQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'safety'
  override description = 'Read who has vouched for a signature across your hosts, or sign your own claim about it'
  override descriptionKey = 'slash.safety'
  override options = ['<subject>', '<subject> on <host>', 'claim <subject> <as> <verdict> [<level>] [with <powers>] <how you checked> on <host>']
  // The arguments are identifiers and the claimer's own words: the line
  // arrives exactly as said, and nothing in it runs as another word.
  override rawArgs = true
  override examples = [
    { input: 'safety <subject>', result: 'Who has claimed what about these bytes, on every host you know' },
    { input: 'safety claim <subject> page safe sealed read every script by hand on example.com', result: 'Sign a claim with your key, in your own index on that host' },
    { input: 'safety claim <subject> script unsafe it posts what you type to another host on example.com', result: 'Sign a flag' },
  ]

  protected async execute(args: string): Promise<void> {
    const line = parseSafetyArgs(args)
    if (!line.subject) { tell('warning', t('safety.nosubject', 'Name the bytes by their signature: safety <signature>, or safety claim <signature> page safe <how you checked> on <host>.')); return }

    if (line.verb === 'claim') {
      if (!line.as) { tell('warning', t('safety.bad.as', 'Say what the bytes are: page, script, image, content, template or bundle.')); return }
      if (!line.verdict) { tell('warning', t('safety.bad.verdict', 'Say what you found: safe, unsafe or unclear.')); return }
      if (!line.host) { tell('warning', t('safety.nohost', 'Name the host your claim is signed on: … on example.com. Nothing was signed.')); return }
      const signed = await signSafetyClaim(line.host, {
        subject: line.subject, as: line.as, verdict: line.verdict,
        ...(line.level ? { level: line.level } : {}), powers: line.powers, how: line.how,
      })
      if (!signed.ok) {
        if ('problem' in signed) {
          tell('warning', signed.problem === 'how'
            ? t('safety.bad.how', 'Say how you checked it, after the verdict: read by hand, ran it sealed and watched, derived it again from source.')
            : signed.problem === 'powers'
              ? t('safety.bad.powers', 'Name powers only with the level sealed-with-powers, and name at least one there: … sealed-with-powers with keep,camera.')
              : t('safety.bad.other', 'That is not a claim this hive can sign ({field}). Nothing was signed.', { field: signed.problem }))
          return
        }
        tell('error', t('safety.unsigned', 'Your claim was not signed: {reason}', { reason: signed.error }))
        return
      }
      const { record } = signed
      tell(record.verdict === 'unsafe' ? 'warning' : 'success', t('safety.signed', 'You claimed {subject} as a {as}: {verdict}, at most {level}. It is signed with your key in your index on {host}. Nothing runs because of a claim yet.', {
        subject: short(record.subject), as: record.as, verdict: record.verdict, level: record.level, host: line.host,
      }))
      EffectBus.emit('safety:claimed', { subject: record.subject, host: line.host, record: signed.sig, verdict: record.verdict, level: record.level })
      return
    }

    const hosts = safetyHostsOf(await knownSafetyHosts(), line.host ? [line.host] : [])
    if (!hosts.length) { tell('warning', t('safety.nohosts', 'This hive knows no host to ask. Name one: safety <signature> on example.com.')); return }
    const reading = await readSafetyClaims(line.subject, hosts)
    if (!reading.claims.length) {
      say(t('safety.none', 'safety: nobody has claimed anything about {subject} on the {hosts} hosts asked', { subject: short(line.subject), hosts: reading.asked.length }))
      return
    }
    const count = (verdict: SafetyVerdict): number => reading.claims.filter(read => read.claim.verdict === verdict).length
    say(t('safety.found', 'safety: {subject} has {safe} safe, {unsafe} unsafe and {unclear} unclear, read from {listed} of the {hosts} hosts asked. Each was read from its claimer\'s own signed index.', {
      subject: short(line.subject), safe: count('safe'), unsafe: count('unsafe'), unclear: count('unclear'), listed: reading.listed.length, hosts: reading.asked.length,
    }))
    for (const read of reading.claims) {
      say(read.claim.powers.length
        ? t('safety.line.powers', 'safety:   {who} says {as} {verdict}, at most {level} with {powers}', { who: short(read.pubkey), as: read.claim.as, verdict: read.claim.verdict, level: read.claim.level, powers: read.claim.powers.join(', ') })
        : t('safety.line', 'safety:   {who} says {as} {verdict}, at most {level}', { who: short(read.pubkey), as: read.claim.as, verdict: read.claim.verdict, level: read.claim.level }))
    }
  }
}

const _safety = new SafetyQueenBee()
window.ioc.register('@diamondcoreprocessor.com/SafetyQueenBee', _safety)
