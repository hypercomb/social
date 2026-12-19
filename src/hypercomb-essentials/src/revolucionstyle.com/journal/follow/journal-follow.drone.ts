// revolucionstyle.com/journal/follow/journal-follow.drone.ts
//
// THE JOURNAL'S FOLLOW BEE (W3-09). The one bee of recommend and follow. It
// says two things to the hive, once, at load:
//
//   · THE POOL CONTRIBUTION (pools/pool-contributions.ts): the signed
//     interests that stand leave with the participant's own Publish, as the
//     members of `pheromones:deposits` at their root domain
//     (journal-interest-offer.ts).
//   · THE SEAM a surface says an interest through, so the wall, an entry's
//     page or a writer's card needs no import of this directory:
//
//       journal:interest-say   { at, word, target, on, writer?, who?, host?, stands? }
//       journal:interest-said  { at, word, target, ok, on, changed, refusal?, line, host? }
//       journal:interest-host  { at, zone }
//       journal:interest-host-read { at, zone, line }
//
//     `word` is `recommend` (target: the entry document's signature; `writer`
//     the key that wrote it) or `follow` (target: the writer's key; `who`
//     their name as the surface shows it; `host` where their entries were
//     read from). A writer's key is the one a wall card names
//     (`card.writer.key`, journal/wall/wall-read.ts): for a writer whose
//     device publishes for an anchor that is the anchor's key, and it is the
//     key their interests are read back under. The answer carries the
//     sentence to show, already in the language spoken. When a followed
//     writer's host is one the participant does not follow, the answer says
//     so (`host`), and reading it is the participant's own second gesture:
//     `journal:interest-host`. A host they follow and switched off on the
//     shelf is theirs to switch back on, and is never offered to be added.
//     A taking back may carry `stands`: whether the word stands for the
//     participant in the view the surface shows (`interestSaid(view, word,
//     target).you`). What another device of theirs said reaches this one only
//     through a host, so the view, not this device's bucket, knows it stands.
//
//     A gesture is a write, so where the participant's key is a signer
//     extension's and was not asked yet this session, the gesture asks it;
//     with no answer the refusal is `signer` and nothing is claimed.
//
//     Both asks are GESTURES, sent transient (`EffectBus.emitTransient`), and
//     each is answered once by its `at`: an ask heard twice is one ask.
//
// It stays awake (no `renders`, no `wakesOn`): a participant may publish
// without ever opening the journal. It brings none of the keeping at load:
// the deposit module, the verifier and the reads are imported when a gesture
// or a Publish first needs them. It does nothing when pulsed.
//
// It adds no decoration kind, so it seeds no cohort. It draws nothing.

import { Drone, EffectBus } from '@hypercomb/core'
import { registerPoolContribution } from '../../../pools/pool-contributions.js'
import { hostAct, hostAsk, hostDone, interestDone, interestRefused } from './journal-follow-words.js'
import { journalInterestContribution } from './journal-interest-offer.js'

const JOURNAL_FOLLOW_DRONE_KEY = '@revolucionstyle.com/JournalFollowDrone'

/** The gesture: say an interest, or take it back. Sent transient. */
export const JOURNAL_INTEREST_SAY = 'journal:interest-say'
/** The answer to one gesture, by its `at`. Transient. */
export const JOURNAL_INTEREST_SAID = 'journal:interest-said'
/** The second gesture: begin reading the host a followed writer's entries come from. Sent transient. */
export const JOURNAL_INTEREST_HOST = 'journal:interest-host'
/** The answer to it, by its `at`. Transient. */
export const JOURNAL_INTEREST_HOST_READ = 'journal:interest-host-read'

/** What a surface asks. */
export interface InterestAsked {
  /** When the gesture was made: the answer carries it back, and it is answered once. */
  readonly at: number
  readonly word: string
  /** The entry document's signature, or the writer's key. */
  readonly target: string
  /** True to say it, false to take it back. */
  readonly on: boolean
  /** For a recommendation: the key that wrote the entry. */
  readonly writer?: string
  /** For a follow: the writer's name as the surface shows it. */
  readonly who?: string
  /** For a follow: the host the writer's entries were read from. */
  readonly host?: string
  /** For a taking back: whether the word stands for the participant in the view the surface shows. */
  readonly stands?: boolean
}

/** What is answered. */
export interface InterestAnswered {
  readonly at: number
  readonly word: string
  readonly target: string
  readonly ok: boolean
  /** How the word now stands. When it was refused nothing changed, so this is the opposite of what was asked. */
  readonly on: boolean
  /** False when it already stood that way, or was refused. */
  readonly changed: boolean
  /** Why nothing was said: `target`, `visitor`, `own`, `signer` or `store`. */
  readonly refusal?: string
  /** The sentence to show. */
  readonly line: string
  /** Set when a followed writer's host is not one the participant reads: the ask and the gesture's name. */
  readonly host?: { readonly zone: string; readonly ask: string; readonly act: string }
}

const REMEMBERED = 64

export class JournalFollowDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'journal'

  public override description =
    'Recommend an entry and follow a writer, as signed interests that leave with your own Publish and that you can take back.'

  protected override deps = {}
  protected override listens: string[] = [JOURNAL_INTEREST_SAY, JOURNAL_INTEREST_HOST]
  protected override emits: string[] = [JOURNAL_INTEREST_SAID, JOURNAL_INTEREST_HOST_READ, 'journal:interest-changed', 'hosts:add']

  #answered: string[] = []

  protected override sense = (): boolean => false

  constructor() {
    super()
    this.onEffect<Partial<InterestAsked>>(JOURNAL_INTEREST_SAY, asked => { void this.#say(asked) })
    this.onEffect<{ at?: number; zone?: string }>(JOURNAL_INTEREST_HOST, asked => { void this.#host(asked) })
  }

  /** True the first time one ask is heard. */
  #first(effect: string, at: number): boolean {
    if (!Number.isFinite(at)) return false
    const key = `${effect}\n${at}`
    if (this.#answered.includes(key)) return false
    this.#answered.push(key)
    if (this.#answered.length > REMEMBERED) this.#answered.shift()
    return true
  }

  async #say(asked: Partial<InterestAsked> | undefined): Promise<void> {
    const at = Number(asked?.at)
    if (!this.#first(JOURNAL_INTEREST_SAY, at)) return
    const word = String(asked?.word ?? '')
    const target = String(asked?.target ?? '').toLowerCase()
    const on = asked?.on !== false
    const who = typeof asked?.who === 'string' ? asked.who : undefined
    try {
      const { JOURNAL_INTEREST_WORDS } = await import('./journal-interest.js')
      const known = JOURNAL_INTEREST_WORDS.find(candidate => candidate === word)
      // A word that is not the journal's is not answered in the journal's words: it is not this bee's to say.
      if (!known) return
      const keep = await import('./journal-interest-keep.js')
      const writer = typeof asked?.writer === 'string' ? asked.writer : undefined
      const stands = typeof asked?.stands === 'boolean' ? asked.stands : undefined
      const done = await keep.sayInterest(known, target, on, {
        ...(writer ? { about: writer } : {}),
        ...(stands === undefined ? {} : { stands }),
      })
      if (!done.ok) {
        this.#answer({ at, word, target, ok: false, on: !on, changed: false, refusal: done.refusal, line: interestRefused(known, done.refusal) })
        return
      }
      const host = done.on && typeof asked?.host === 'string' ? await this.#unread(asked.host) : ''
      this.#answer({
        at, word, target, ok: true, on: done.on, changed: done.changed,
        line: interestDone(known, done.on, who),
        ...(host ? { host: { zone: host, ask: hostAsk(host), act: hostAct(host) } } : {}),
      })
    } catch {
      // The keeping could not be brought: nothing was said, and the surface is told so, never left waiting.
      const refusal = 'store'
      this.#answer({ at, word, target, ok: false, on: !on, changed: false, refusal, line: interestRefused('recommend', refusal) })
    }
  }

  /** The zone of a host the participant does not follow yet, '' when they do (switched off or not) or when it names none. */
  async #unread(host: string): Promise<string> {
    try {
      const read = await import('./journal-interest-read.js')
      const zone = read.writerZone(host)
      return zone && !(await read.readsHost(zone)) ? zone : ''
    } catch { return '' }
  }

  async #host(asked: { at?: number; zone?: string } | undefined): Promise<void> {
    const at = Number(asked?.at)
    if (!this.#first(JOURNAL_INTEREST_HOST, at)) return
    try {
      const zone = (await import('./journal-interest-read.js')).readHost(asked?.zone)
      if (zone) EffectBus.emitTransient(JOURNAL_INTEREST_HOST_READ, { at, zone, line: hostDone(zone) })
    } catch { /* nothing was asked of any host */ }
  }

  #answer(answer: InterestAnswered): void {
    EffectBus.emitTransient(JOURNAL_INTEREST_SAID, answer)
  }
}

registerPoolContribution(journalInterestContribution())

window.ioc.register(JOURNAL_FOLLOW_DRONE_KEY, new JournalFollowDrone())
