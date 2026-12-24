// sharing/safety.queen.ts
//
// `safety` — read who has vouched for a signature and what that means FOR
// YOU, sign your own claim about it, or say what you require
// (documentation/community-safety-index.md, steps 2 and 3).
//
//   safety <subject>                     who has claimed what about these bytes,
//                                        asked of EVERY host this hive knows,
//                                        then weighed by your requirements
//   safety <subject> <as>                the same, answered for one kind of thing
//   safety <subject> on <host>           the same, asking THAT HOST ONLY (jwize
//                                        2026-12-03): a host you name is the
//                                        whole of who is asked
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
//   safety requirements                  what you require, level by level
//   safety require <level> voice <key|me> [of <domain>]
//                                        count this key's claims at that level,
//                                        for the domain you say it speaks for
//   safety require <level> need <number> how many counted voices must vouch
//   safety require <level> colony <keeper domain>:<name> domains <number> [flags <number>]
//   safety require <level> community <keeper domain>:<name> domains <number> [flags <number>]
//                                        take a count from a colony or community
//                                        (kept; not counted until tallies exist)
//   safety drop <level> voice <key|me>   stop counting a voice
//   safety drop <level> colony <keeper domain>:<name>
//   safety drop <level>                  require nothing at that level again
//   safety requirements publish on <host>
//   safety requirements withdraw on <host>
//                                        your requirements are private until you
//                                        publish them; nothing else ever does
//
// A claim is evidence. The page gate (page-safety-gate.ts) asks the same
// reading about a page it holds for review, and runs it sealed, never as you,
// only when your requirements are met; nothing else runs because of a claim or
// an answer. What you checked is kept as a resource the claim names by
// signature. Every argument is a typed field; no line carries code.

import { EffectBus, I18N_IOC_KEY, QueenBee, get, type I18nProvider } from '@hypercomb/core'
import { publisherKeyHex } from './key-list.client.js'
import {
  SAFETY_LEVELS, SAFETY_SUBJECT_KINDS, SAFETY_VERDICTS, knownSafetyHosts, safetyHostsOf, signSafetyClaim,
  type SafetyLevel, type SafetySubjectKind, type SafetyVerdict,
} from './safety-claim.js'
import { readSafetyOf, type SafetyAnswer } from './safety-of.js'
import {
  REQUIRED_SAFETY_LEVELS, SAFETY_NEED_MAX, SAFETY_NODE_FAMILIES, SAFETY_TALLIES_MAX, SAFETY_VOICES_MAX,
  hasSafetyRequirements, heldSafetyRequirements, keepSafetyRequirements, publishSafetyRequirements, safetyLevelFull,
  safetyNodeMeaning, safetyTally, safetyVoice, sealSafetyRequirements, withSafetyNeed, withSafetyTally, withSafetyVoice,
  withdrawSafetyRequirements, withoutSafetyLevel, withoutSafetyTally, withoutSafetyVoice,
  type RequiredSafetyLevel, type SafetyRequirements, type SafetyVoice,
} from './safety-requirements.js'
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

/** What a `require` or `drop` line is about. */
export type SafetyRequireWhat = 'voice' | 'need' | 'node' | 'level' | ''

export type SafetyLine =
  | { readonly verb: 'read'; readonly subject: string; readonly host: string; readonly as: SafetySubjectKind | '' }
  | { readonly verb: 'requirements'; readonly act: 'show' | 'publish' | 'withdraw' | ''; readonly host: string }
  | {
    readonly verb: 'require' | 'drop'; readonly level: RequiredSafetyLevel | ''; readonly what: SafetyRequireWhat
    /** A key (64 hex), `me`, or '' when none was said. */
    readonly key: string; readonly domain: string
    /** 0 when no whole number was said. */
    readonly need: number
    /** `<family>:<keeper domain>:<name>`, or '' when it is not one. */
    readonly node: string; readonly minDomains: number; readonly maxFlaggingDomains: number
    /** A host said on the line, as said. Requirements are changed in this
     *  hive only, so a line that names one changes nothing. */
    readonly host: string
  }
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
  const verb = parts[0]?.toLowerCase()
  if (verb === 'requirements') {
    const act = parts[1]?.toLowerCase()
    return { verb, act: parts.length === 1 ? 'show' : parts.length === 2 && (act === 'publish' || act === 'withdraw') ? act : '', host }
  }
  if (verb === 'require' || verb === 'drop') return { ...parseRequireArgs(verb, parts.slice(1)), host: named.trim() }
  const claiming = verb === 'claim'
  if (claiming) parts = parts.slice(1)
  const subject = SIG_RE.test(parts[0]?.toLowerCase() ?? '') ? parts[0]!.toLowerCase() : ''
  if (!claiming) return { verb: 'read', subject, host, as: subject ? among(SAFETY_SUBJECT_KINDS, parts[1]?.toLowerCase()) : '' }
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

const whole = (word: string | undefined): number => (/^\d{1,4}$/.test(word ?? '') ? Number(word) : -1)

/** The words after `require` or `drop`: a level, then what it is about. */
const parseRequireArgs = (verb: 'require' | 'drop', parts: readonly string[]): Extract<SafetyLine, { verb: 'require' | 'drop' }> => {
  const words = parts.map(part => part.toLowerCase())
  const level = among(REQUIRED_SAFETY_LEVELS, words[0])
  const none = { verb, level, key: '', domain: '', need: 0, node: '', minDomains: 0, maxFlaggingDomains: 0, host: '' }
  const about = words[1]
  if (!level) return { ...none, what: '' }
  if (about === undefined) return { ...none, what: verb === 'drop' ? 'level' : '' }
  if (about === 'voice') {
    const key = words[2] === 'me' || SIG_RE.test(words[2] ?? '') ? words[2]! : ''
    const tail = words.slice(3)
    const closed = tail.length === 0 || (verb === 'require' && tail.length === 2 && tail[0] === 'of')
    return { ...none, what: 'voice', key: closed ? key : '', domain: closed ? tail[1] ?? '' : '' }
  }
  if (about === 'need' && verb === 'require') return { ...none, what: 'need', need: words.length === 3 ? Math.max(0, whole(words[2])) : 0 }
  if (among(SAFETY_NODE_FAMILIES, about)) {
    const at = (words[2] ?? '').indexOf(':')
    const node = at > 0 ? safetyNodeMeaning(about, words[2]!.slice(0, at), words[2]!.slice(at + 1)) : ''
    const tail = words.slice(3)
    if (verb === 'drop') return { ...none, what: 'node', node: tail.length ? '' : node }
    const counts = tail[0] === 'domains' && (tail.length === 2 || (tail.length === 4 && tail[2] === 'flags'))
    const minDomains = counts ? whole(tail[1]) : -1
    const maxFlaggingDomains = counts && tail.length === 4 ? whole(tail[3]) : 0
    const said = minDomains >= 1 && maxFlaggingDomains >= 0
    return { ...none, what: 'node', node: said ? node : '', minDomains: said ? minDomains : 0, maxFlaggingDomains: said ? maxFlaggingDomains : 0 }
  }
  return { ...none, what: '' }
}

/** A voice as a line names it: its domain, and enough of its key to tell. */
const voiced = (voice: SafetyVoice): string => (voice.domain ? `${voice.domain} (${short(voice.key)})` : short(voice.key))
const voicedAll = (voices: readonly SafetyVoice[]): string => voices.map(voiced).join(', ')

export class SafetyQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'safety'
  override description = 'Read who has vouched for a signature and whether that meets your requirements, sign your own claim, or say what you require'
  override descriptionKey = 'slash.safety'
  override options = [
    '<subject>', '<subject> <as>', '<subject> on <host>', 'claim <subject> <as> <verdict> [<level>] [with <powers>] <how you checked> on <host>',
    'requirements', 'require <level> voice <key|me> [of <domain>]', 'require <level> need <number>',
    'require <level> colony <keeper domain>:<name> domains <number> [flags <number>]', 'drop <level> voice <key|me>', 'drop <level>',
    'requirements publish on <host>', 'requirements withdraw on <host>',
  ]
  // The arguments are identifiers and the claimer's own words: the line
  // arrives exactly as said, and nothing in it runs as another word.
  override rawArgs = true
  override examples = [
    { input: 'safety <subject>', result: 'Who has claimed what about these bytes, on every host you know, and whether that meets your requirements' },
    { input: 'safety <subject> on theirdomain.com', result: 'The same, asking that host only' },
    { input: 'safety require sealed voice <key> of theirdomain.com', result: 'Count that key at the level sealed, for the domain you say it speaks for' },
    { input: 'safety requirements', result: 'What you require, level by level. Kept in this hive until you publish it' },
    { input: 'safety claim <subject> page safe sealed read every script by hand on yourdomain.com', result: 'Sign a claim with your key, in your own index on that host' },
    { input: 'safety claim <subject> script unsafe it posts what you type to another host on yourdomain.com', result: 'Sign a flag' },
  ]

  protected async execute(args: string): Promise<void> {
    const line = parseSafetyArgs(args)
    if (line.verb === 'requirements') { await this.#requirements(line); return }
    if (line.verb !== 'read' && line.verb !== 'claim') { await this.#require(line); return }
    if (!line.subject) { tell('warning', t('safety.nosubject', 'Name the bytes by their signature: safety <signature>, or safety claim <signature> page safe <how you checked> on <host>.')); return }

    if (line.verb === 'claim') {
      if (!line.as) { tell('warning', t('safety.bad.as', 'Say what the bytes are: page, script, image, content, template or bundle.')); return }
      if (!line.verdict) { tell('warning', t('safety.bad.verdict', 'Say what you found: safe, unsafe or unclear.')); return }
      if (!line.host) { tell('warning', t('safety.nohost', 'Name the host your claim is signed on: … on yourdomain.com. Nothing was signed.')); return }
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
      tell(record.verdict === 'unsafe' ? 'warning' : 'success', t('safety.signed', 'You claimed {subject} as a {as}: {verdict}, at most {level}. It is signed with your key in your index on {host}. It counts only for readers who name you as a voice: a vouch can let a page they hold for review run sealed, never as them, and a flag holds it back.', {
        subject: short(record.subject), as: record.as, verdict: record.verdict, level: record.level, host: line.host,
      }))
      EffectBus.emit('safety:claimed', { subject: record.subject, host: line.host, record: signed.sig, verdict: record.verdict, level: record.level })
      return
    }

    // A host you name is the only one asked; with none named, every host this hive knows.
    const hosts = line.host ? safetyHostsOf([line.host]) : await knownSafetyHosts()
    if (!hosts.length) { tell('warning', t('safety.nohosts', 'This hive knows no host to ask. Name one: safety <signature> on theirdomain.com.')); return }
    const read = await readSafetyOf(line.subject, hosts)
    const { reading } = read
    if (!reading.claims.length && !reading.flags.length) {
      say(t('safety.none', 'safety: nobody has claimed anything about {subject} on the {hosts} hosts asked', { subject: short(line.subject), hosts: reading.asked.length }))
      this.#answer(read.requirements, line.as ? [read.answer(line.as)] : [], reading.unread)
      return
    }
    // A flag another host still names is counted as the unsafe word it is (#261).
    const count = (verdict: SafetyVerdict): number => reading.claims.filter(read => read.claim.verdict === verdict).length
      + (verdict === 'unsafe' ? reading.flags.length : 0)
    // The hosts that hold a claim or a flag read: a voice read by key counts
    // its host whether or not that host listed anyone.
    const holding = new Set([...reading.claims, ...reading.flags].flatMap(read => read.hosts)).size
    say(t('safety.found', 'safety: {subject} has {safe} safe, {unsafe} unsafe and {unclear} unclear, read from {listed} of the {hosts} hosts asked. Each was read from its claimer\'s own signed index.', {
      subject: short(line.subject), safe: count('safe'), unsafe: count('unsafe'), unclear: count('unclear'), listed: holding, hosts: reading.asked.length,
    }))
    for (const read of reading.claims) {
      say(read.claim.powers.length
        ? t('safety.line.powers', 'safety:   {who} says {as} {verdict}, at most {level} with {powers}', { who: short(read.pubkey), as: read.claim.as, verdict: read.claim.verdict, level: read.claim.level, powers: read.claim.powers.join(', ') })
        : t('safety.line', 'safety:   {who} says {as} {verdict}, at most {level}', { who: short(read.pubkey), as: read.claim.as, verdict: read.claim.verdict, level: read.claim.level }))
    }
    // A flag another host still names counts beside the claimer's newest
    // word (fail closed, #261), so the list says so too.
    for (const flag of reading.flags) {
      say(t('safety.line.flagheld', 'safety:   {who} still says {as} unsafe on {hosts}: a flag holds until it is dropped on every host that names it', {
        who: short(flag.pubkey), as: flag.claim.as, hosts: flag.hosts.join(', '),
      }))
    }
    const kinds = line.as ? [line.as] : SAFETY_SUBJECT_KINDS.filter(kind => [...reading.claims, ...reading.flags].some(each => each.claim.as === kind))
    this.#answer(read.requirements, kinds.map(kind => read.answer(kind)), reading.unread)
  }

  /** What the claims mean for you: each level you require, met or not, and
   *  why. `unread` are the hosts where something one of your voices said
   *  could not be read: nothing runs on this answer then (page-safety-gate.ts). */
  #answer(requirements: SafetyRequirements | null, answers: readonly SafetyAnswer[], unread: readonly string[] = []): void {
    if (!requirements) { say(t('safety.requirements.unreadable', 'safety: your requirements are kept but could not be read whole, so nothing counts as safe for you.')); return }
    if (!hasSafetyRequirements(requirements)) {
      say(t('safety.answer.norequirements', 'safety: you have set no requirements, so nothing counts as safe for you on anyone\'s word. Name a voice: safety require sealed voice <key> of <domain>.'))
      return
    }
    const unreadLine = (): void => {
      if (unread.length) say(t('safety.answer.unreadhosts', 'safety: {hosts} could not be read just now, and a voice you named may have spoken there, so nothing runs on this answer until they can be.', { hosts: unread.join(', ') }))
    }
    if (!answers.length) { say(t('safety.answer.nothing', 'safety: nothing here meets your requirements: none of your voices has spoken.')); unreadLine(); return }
    for (const answer of answers) {
      // One flag from a voice you listed at any level holds every level you
      // require (safety-of.ts), so each held level names every one of them.
      const flaggers = [...new Map(answer.levels.flatMap(level => level.flagged).map(voice => [voice.key, voice] as const)).values()]
      for (const level of answer.levels) {
        if (!level.required) continue
        const params = { as: answer.as, level: level.level, vouch: level.counted.vouch, need: level.need, keys: level.keys.vouch, who: voicedAll(level.vouched), powers: level.powers.join(', ') }
        if (level.met) {
          say(level.powers.length
            ? t('safety.answer.met.powers', 'safety: as a {as} it meets your rule for {level} with {powers}: {vouch} of the {need} voices you need ({who})', params)
            : t('safety.answer.met', 'safety: as a {as} it meets your rule for {level}: {vouch} of the {need} voices you need ({who})', params))
        } else {
          say(t('safety.answer.unmet', 'safety: as a {as} it does not meet your rule for {level}: {vouch} of the {need} voices you need', params))
        }
        if (!level.met && !level.held && level.level === 'sealed-with-powers' && level.counted.vouch >= level.need) {
          say(t('safety.answer.powers.short', 'safety:   the voices that vouch name different powers: no one power has {need} of them behind it', { need: level.need }))
        }
        if (level.held) say(t('safety.answer.flagged', 'safety:   held back at {level}: flagged by {who}', { level: level.level, who: voicedAll(flaggers) }))
        if (!level.met && level.silent.length) say(t('safety.answer.silent', 'safety:   said nothing that counts at {level}: {who}', { level: level.level, who: voicedAll(level.silent) }))
        for (const tally of level.unread) say(t('safety.answer.unread', 'safety:   the count you take from {name} is not read yet: tallies are not built', { name: tally.name }))
      }
      if (answer.unlisted) say(t('safety.answer.unlisted', 'safety: {count} who claimed are not voices you named. They count for nothing here.', { count: answer.unlisted }))
      say(t('safety.answer.level', 'safety: for you, as a {as}, this is {level}. A page held for review runs sealed when it reaches sealed, never as you; nothing else runs because of this answer yet.', { as: answer.as, level: answer.level }))
    }
    unreadLine()
  }

  /** Show what you require, or publish or withdraw it on the host you name. */
  async #requirements(line: Extract<SafetyLine, { verb: 'requirements' }>): Promise<void> {
    if (!line.act) { tell('warning', t('safety.requirements.usage', 'Say safety requirements to see what you require, or safety requirements publish on <host>, or safety requirements withdraw on <host>.')); return }
    if (line.act === 'show') {
      const held = await heldSafetyRequirements()
      if (!held.ok) { say(t('safety.requirements.unreadable', 'safety: your requirements are kept but could not be read whole, so nothing counts as safe for you.')); return }
      if (!hasSafetyRequirements(held.requirements)) {
        say(t('safety.requirements.none', 'safety: you have set no requirements. Nothing counts as safe for you on anyone\'s word until you name a voice: safety require sealed voice <key> of <domain>.'))
        return
      }
      for (const level of REQUIRED_SAFETY_LEVELS) {
        const rule = held.requirements.levels[level]
        if (!rule) continue
        say(t('safety.requirements.level', 'safety: {level} needs {need} of these {of} voices: {voices}. One flag from any voice you named, at any level, holds it back.', {
          level, need: rule.need, of: rule.voices.length, voices: voicedAll(rule.voices) || '-',
        }))
        for (const tally of rule.tallies) {
          say(t('safety.requirements.node', 'safety:   and a count from {name}: at least {min} domains, at most {max} flagging. Kept, and not counted until tallies are built.', {
            name: tally.name, min: tally.minDomains, max: tally.maxFlaggingDomains,
          }))
        }
      }
      say(t('safety.requirements.private', 'safety: these are kept in this hive. A host holds only what you last published there with safety requirements publish on <host>.'))
      return
    }
    if (!line.host) { tell('warning', t('safety.requirements.nohost', 'Name the host: safety requirements {act} on yourdomain.com. Nothing was changed.', { act: line.act })); return }
    if (line.act === 'withdraw') {
      const withdrawn = await withdrawSafetyRequirements(line.host)
      if (!withdrawn.ok) { tell('error', t('safety.requirements.unwithdrawn', 'Your requirements were not withdrawn: {reason}', { reason: withdrawn.error })); return }
      tell('success', withdrawn.changed
        ? t('safety.requirements.withdrawn', 'Your index on {host} no longer names your requirements. Copies others already hold stay as they are.', { host: line.host })
        : t('safety.requirements.notpublished', 'Your index on {host} names no requirements. Nothing was changed.', { host: line.host }))
      return
    }
    const published = await publishSafetyRequirements(line.host)
    if (!published.ok) {
      if ('problem' in published) {
        tell('warning', published.problem === 'none'
          ? t('safety.requirements.nothing', 'You have set no requirements, so there is nothing to publish.')
          : t('safety.requirements.unreadable.publish', 'Your requirements could not be read whole. Nothing was published.'))
        return
      }
      tell('error', t('safety.requirements.unpublished', 'Your requirements were not published: {reason}', { reason: published.error }))
      return
    }
    tell('success', t('safety.requirements.published', 'Your requirements are public on {host}: your own signed index names them as safety:requirements. Anyone can read whose judgement you rely on.', { host: line.host }))
    EffectBus.emit('safety:requirements-published', { host: line.host, sig: published.sig })
  }

  /** Change what you require. Kept in this hive, and nowhere else. */
  async #require(line: Extract<SafetyLine, { verb: 'require' | 'drop' }>): Promise<void> {
    const { level } = line
    // A host on this line is never dropped quietly: `voice <key> on <host>`
    // is not `of <domain>`, and `drop sealed on <host>` must not empty a level.
    if (line.host) { tell('warning', t('safety.require.host', 'What you require is changed in this hive only, so a require or drop line names no host ({host}). Say a voice\'s domain with of: voice <key> of theirdomain.com. Nothing was changed.', { host: line.host })); return }
    if (!level) { tell('warning', t('safety.require.nolevel', 'Name the level: sealed or sealed-with-powers.')); return }
    if (!line.what) {
      tell('warning', line.verb === 'require'
        ? t('safety.require.what', 'Say what to require: voice <key> of <domain>, need <number>, or colony <keeper domain>:<name> domains <number>.')
        : t('safety.drop.what', 'Say what to drop: voice <key>, colony <keeper domain>:<name>, or nothing more to require nothing at that level.'))
      return
    }
    const held = await heldSafetyRequirements()
    if (!held.ok) { tell('error', t('safety.requirements.unreadable.change', 'Your requirements are kept but could not be read whole. Nothing was changed.')); return }
    let next: SafetyRequirements = held.requirements
    if (line.what === 'voice') {
      const key = line.key === 'me' ? await publisherKeyHex().catch(() => '') : line.key
      if (line.key === 'me' && !key) { tell('warning', t('safety.require.nokey', 'This hive has no key to call me yet.')); return }
      const voice = safetyVoice(key, line.domain)
      if (!voice) { tell('warning', t('safety.require.badvoice', 'Name the voice by its key (64 hex) or me, and its domain as a bare host name: voice <key> of theirdomain.com.')); return }
      next = line.verb === 'require' ? withSafetyVoice(next, level, voice) : withoutSafetyVoice(next, level, voice.key)
    } else if (line.what === 'need') {
      if (!line.need || line.need > SAFETY_NEED_MAX || !next.levels[level]) {
        tell('warning', t('safety.require.badneed', 'Say how many voices as a whole number from 1 to {max}, at a level you have named a voice for: need 2.', { max: SAFETY_NEED_MAX }))
        return
      }
      next = withSafetyNeed(next, level, line.need)
    } else if (line.what === 'node') {
      const tally = await safetyTally(line.node, line.verb === 'require' ? line.minDomains : 1, line.maxFlaggingDomains)
      if (!tally) { tell('warning', t('safety.require.badnode', 'Name the colony or community by its keeper\'s domain and its name, and how many domains: colony theirdomain.com:makers domains 5.')); return }
      next = line.verb === 'require' ? withSafetyTally(next, level, tally) : withoutSafetyTally(next, level, tally.node)
    } else {
      next = withoutSafetyLevel(next, level)
    }
    // A line that changes nothing says so, and keeps nothing.
    if ((await sealSafetyRequirements(next)).sig === (await sealSafetyRequirements(held.requirements)).sig) {
      const adding = line.verb === 'require' && (line.what === 'voice' || line.what === 'node')
      tell('warning', adding && safetyLevelFull(held.requirements, level, line.what as 'voice' | 'node')
        ? t('safety.require.full', '{level} already holds as many as it may ({voices} voices, {nodes} counts). Drop one first. Nothing was changed.', { level, voices: SAFETY_VOICES_MAX, nodes: SAFETY_TALLIES_MAX })
        : t('safety.require.unchanged', 'That changes nothing you require for {level}. Nothing was changed.', { level }))
      return
    }
    if (!(await keepSafetyRequirements(next))) { tell('error', t('safety.require.unkept', 'Your requirements could not be kept. Nothing was changed.')); return }
    const rule = next.levels[level]
    tell('success', rule
      ? t('safety.require.kept', 'For {level} you now need {need} of {of} voices, and take {nodes} counts. Kept in this hive: a host holds only what you last published there.', { level, need: rule.need, of: rule.voices.length, nodes: rule.tallies.length })
      : t('safety.require.nothing', 'You require nothing for {level} now, so nothing reaches it on anyone\'s word. Kept in this hive: a host holds only what you last published there.', { level }))
    EffectBus.emit('safety:requirements-changed', { level })
  }
}

const _safety = new SafetyQueenBee()
window.ioc.register('@diamondcoreprocessor.com/SafetyQueenBee', _safety)
