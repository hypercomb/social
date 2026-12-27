// revolucionstyle.com/decor/scene/seams/choices.ts
//
// SEAM (CT11): offer an aspect's answers. Owned by W1-07.
//
// THE ONE CODE PATH that offers an aspect's answers. An aspect is an artifact
// that tells a page something (kit/decor.ts `DecorAspect`). Set down on a
// page, or pressed, it offers its answers in the picker panel
// (kit/picker-panel/), beside the page it writes on; each one chosen is
// written into the page's words as that part's line. Seals and pickers call
// this; none replaces it.
//
//   answers  what an aspect offers: the tiles under its own tile first, then
//            the ones it came with, then what other people offered for its
//            word, each answer once. "Once" is CT6's rule:
//            a starter value is its id, anything else the fold of its words
//            (cigar/cigar-words.ts), so a tile `petit-corona` and a shipped
//            "Petit Corona" are one answer; and a tile that says a shipped
//            answer's words gives way to it even where its id is not the
//            fold of those words (`mild-to-medium` and `mild-medium`).
//   offer    draw the drawer out (the picker panel): its answers dealt as
//            cards, suggestions laid nearest with where they came from
//            written on them, the participant's own words on a blank card
//            that also searches, keyboard first. An aspect that names the
//            entry is one decision, unless the caller says. Pressed, the
//            drawer stands beside the thing pressed (`at`, its spot), which
//            stays in sight at its leading edge.
//   said     what a page already says for an aspect's part: the answers on
//            its line, as written. The caller hands them to `offer` as
//            `chosen`, so the drawer and the wheel open on the page.
//   unsaid   the page's words with one answer taken off its part's line,
//            the counterpart of kit/decor.ts `writeAspect` (a line left with
//            nothing on it goes). The contract has no such writer yet (CT1);
//            until it has, this is the one.
//   share    the answers on a published entry that are the participant's
//            own words, offered to their words' shared lists on a host.
//   using    work with other means (a spec, a fixture).
//
// WHAT OTHERS OFFERED (W3-R21). A word's answers are a shared list
// (journal/choices/): each participant offers theirs on their own host, under
// their own key, and a reader joins what the hosts it draws from hold. The
// drawer reads that list for the aspect's word from the hosts the wall draws
// from (the participant's home host, then the hosts they follow and have not
// switched off, pools/pool-sources.ts), and deals what other people offered
// after the aspect's own answers: read by the fold, so an answer someone
// typed that is one the aspect ships, or a tile of the participant's, is not
// dealt twice. The hosts are waited for ONE MOMENT AT A TIME, never a moment
// for each word: the first word asked of them begins the wait, and every word
// asked before it is over waits no longer than it does (a journal laid flat
// asks each of its words in turn, and waits one moment in all). A host that
// is slow leaves a word with what was heard by then; hosts that were still
// reading when the moment was over are not waited for again, so a word first
// asked after it is dealt without what others offered, and its read goes on
// behind for the opening after. Only hosts that answered within a moment the
// last time they were read are given another moment, for a word first asked
// once the one before is over (a drawer opened later in the room). Every
// opening of a word heard before is dealt what was last heard, at once, and
// where that is older than a little while the hosts are read again behind the
// open drawer, for the opening after. With no host to draw from nothing is
// read and nothing is waited for. Never the wheel's flavours, and never the
// aspect that names the cigar: its answers are the participant's cigars, not
// a word's list.
//
// WHAT THE PARTICIPANT OFFERS (`share`). An answer becomes one others are
// dealt only when its entry is published: the stamp's press, the
// participant's own (./post-press.ts), hands the entry's answers here once
// the host holds the entry. Each one that is not an answer its artifact
// ships (however it was spelled) and not a flavour is offered to its word's
// list on that host, under the participant's own key, through the offerer
// the lists already have (journal/choices/offer-choice.ts, by
// offer/typed-offer.ts): an answer they already offered there writes
// nothing. What an artifact ships is what the drawer last dealt for the
// word, else what its artifact says now (the registry); where neither is
// known, an answer that reads as an id is left, since it may be one it
// ships. Nothing is offered for an entry kept to only me or shared with a
// room, by a read, or by choosing an answer.
//
// FLAVOURS ARE THE WHEEL'S. Flavours are chosen only in the flavour wheel
// (wheel/flavor-wheel.drone.ts and its service), never dealt in the drawer.
// Which aspect is the wheel's is said by its identity, never guessed from
// its answers: the artifact asked for by the word the wheel answers
// (`FLAVOUR_WORD`, the flavour seal). A pairing whose tiles happen to be
// Espresso and Tea is a pairing, and its drawer deals them.
//
// The flavour aspect is handed to the wheel: `wheel:open` with what the page
// already says, and from then on the page says what the wheel says. The
// wheel's whole selection is the aspect's answer: a flavour it selects is
// written, by its id, and one it lets go of is taken off the page again
// (`unchose`), each compared by the wheel's own identity (choice-list.ts
// `valueKey`). It lets go of the wheel when the scene closes it
// (`wheel:close`), when the wheel is closed by its own hand (its Done, its
// backdrop: the scene hears `away`), and when the surface it was opened on is
// taken away (it closes the wheel). With no wheel listening, the drawer opens
// with not a single flavour in it: the participant's own words only.

import { EffectBus } from '@hypercomb/core'
import { titleForLabel } from '../../../../commands/decoration-kind-index.js'
import { childNamesAt } from '../../../../commands/trait-read.js'
import { followedZones, readSourcesOff, sourcesState } from '../../../../pools/pool-sources.js'
import { foldValue, isValueId } from '../../../cigar/cigar-words.js'
import { choiceLabelKey, choiceListName, valueKey, type StarterList } from '../../../journal/choices/choice-list.js'
import { tunedAnswer, tunedTo, tuningOf } from '../../../journal/choices/choice-tuning.js'
import type { ChoiceOfferAsk, ChoiceOfferResult } from '../../../journal/choices/offer-choice.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { FLAVOR_INDEX, FLAVOUR_STARTER, FLAVOUR_WORD } from '../../../wheel/flavor-data.js'
import { DECOR_REGISTRY_KEY, type DecorAspect, type DecorChoice, type DecorRegistry } from '../../kit/decor.js'
import { itemKey, saidKey, typedText } from '../../kit/picker-panel/picker-match.js'
import { openPickerPanel, placePickerPanel } from '../../kit/picker-panel/picker-panel.js'
import { OWN_BAND } from '../../kit/parts/band/band-own.js'
import { bandPick } from '../../kit/parts/band/band-pick.js'
import { holdPicture } from '../../kit/pictures.js'
import type { DecorSpot } from '../../stage/decor-stage.js'
import { answerOf } from '../pages/pages-told.js'
import { sceneService } from '../scene-host.js'
import { journalDoorRefuses } from '../../../journal/door/door-reads.js'

export type SceneChoice = DecorChoice

/** What the panel is asked to offer. */
export interface SceneChoicesAsk {
  readonly host: HTMLElement
  /** The aspect's artifact: what it is called, and what a press does; each
   *  said in the hive's language when it states its key. */
  readonly artifact: {
    /** The word it is asked for by: the wheel's word goes to the wheel. */
    readonly name?: string
    readonly label: string
    readonly hint?: string
    readonly labelKey?: string
    readonly hintKey?: string
    /** Its aspect, as far as the panel needs it: one that names the entry
     *  is one decision. */
    readonly aspect?: { readonly names?: boolean }
  }
  /** What the panel asks, in place of what a press on the thing does: where
   *  the thing itself is not in sight. */
  readonly asks?: string
  readonly choices: readonly DecorChoice[]
  /** Answers offered in a row of their own, ahead of the rest, while nothing
   *  is searched (what others chose, what matches this cigar). */
  readonly suggestions?: readonly DecorChoice[]
  /** What the page already says for this part: labels, ids or words. Each
   *  answer they name comes up chosen. */
  readonly chosen?: readonly string[]
  /** One decision only. Left out, the artifact's aspect says: one that
   *  names the entry is one. */
  readonly one?: boolean
  /** Whether the participant's own words may be the answer. Left out, they may. */
  readonly typed?: boolean
  /** The spot of the page it writes on, when known. */
  readonly beside: DecorSpot | undefined
  /** Where on the surface it was set down; pressed, the spot of the thing
   *  pressed (with its `width`), which the drawer keeps in sight. */
  readonly at: { readonly x: number; readonly y: number; readonly width?: number } | null
  /** An answer was chosen: one offered, or words as typed (a choice with a
   *  label and nothing else, kept as typed). */
  chose(choice: DecorChoice): void
  /** An answer was taken back: the wheel let go of a flavour the page says
   *  (its words as the page says them, and its id). The page loses it
   *  (`unsaid`). Left out, nothing is taken off the page, and a flavour let
   *  go of on the wheel stays written. */
  unchose?(choice: DecorChoice): void
  /** An answer that comes in stops was moved on its ruler to one of them;
   *  `settled` where it was let go of there, and is to be kept (D-56). Left
   *  out, no ruler lies under an answer. */
  tuned?(choice: DecorChoice, stop: DecorChoice, settled: boolean): void
  /** A press anywhere else, or the wheel closed by its own hand: "that will do". */
  away(): void
  /**
   * The aspect offers a picture of the thing itself beside its answers (its
   * `wears`: the band of the cigar that was smoked): what the entry wears
   * now, by its picture's signature, and the way to wear another or none.
   * The row that chooses it is laid ahead of the answers; the picture is
   * taken from the device's own picker, kept as a resource, and worn at once.
   */
  readonly wears?: { worn(): string | null; wear(sig: string | null): void }
}

/** A panel that is up. */
export interface SceneChoicesPanel {
  close(): void
}

/** One read of what others offered for a word. */
export interface SceneChoicesRead {
  /** The word's shared list, by name (journal/choices/choice-list.ts `choiceListName`). */
  readonly word: string
  /** The hosts asked, in the order the participant draws from them. */
  readonly hosts: readonly string[]
  /** The word's starter list, read from the ids of the aspect's own answers;
   *  null where it ships none. */
  readonly starter: StarterList | null
  /** How long the hosts are waited for, in milliseconds. */
  readonly wait: number
  /** Hears what has been heard so far, each time a host answers. */
  heard(choices: readonly DecorChoice[]): void
}

/** Everything the seam reads and offers shared answers with. The hive's own
 *  stands in for any part a spec or a fixture leaves out. */
export interface SceneChoicesIo {
  /** The hosts the participant draws from: their home host first, then the
   *  hosts they follow and have not switched off. None: nothing is read. */
  hosts(): Promise<readonly string[]>
  /** What other people offered for a word on those hosts, as answers the
   *  drawer deals (none carries an id: a starter value is the aspect's own). */
  read(ask: SceneChoicesRead): Promise<readonly DecorChoice[]>
  /** How long the hosts are waited for at a time: one moment from the first
   *  word asked of them, shared by every word asked before it is over. */
  readonly wait: number
  /** The answers a word's artifact ships, where no drawer dealt them yet;
   *  null where nothing answers to the word. */
  shipped(word: string): Promise<readonly DecorChoice[] | null>
  /** Offer one answer to its word's shared list on a host. */
  offer(ask: ChoiceOfferAsk): Promise<ChoiceOfferResult>
}

/** How one answer of a published entry was offered. */
export interface SceneChoiceShared {
  /** The word's shared list. */
  readonly word: string
  /** What was offered, as the list carries it. */
  readonly value: string
  readonly ok: boolean
  /** It was already on the participant's list there: nothing was written. */
  readonly already?: boolean
  /** Why it was not offered (journal/choices/offer-choice.ts `ChoiceOfferFailure`). */
  readonly reason?: string
}

export interface SceneChoices {
  /** Every answer an aspect offers: the tiles under its own tile first, then
   *  the ones it came with, then what others offered for its word, each
   *  once. `carried` is the word it is asked for by, which names its shared
   *  list (and names it in a warning); `tile` is its own tile, asked for
   *  once its own answers are in. */
  answers(carried: string, aspect: DecorAspect, tile: () => readonly string[]): Promise<DecorChoice[]>
  /** Whether a word's answers are chosen on the flavour wheel, never dealt as rows. */
  wheels(word: string): boolean
  /** Put the panel up. */
  offer(ask: SceneChoicesAsk): SceneChoicesPanel
  /** What a page's words already say for a part: the answers on its line, as
   *  written, in order. None for a page that has no such line. */
  said(words: string | undefined, part: string): string[]
  /** The page's words with one answer taken off its part's line: the one
   *  whose words fold to the choice's, or that is its id. A line left with
   *  nothing on it goes; words with no such answer come back as they were.
   *  With the `word` it answers, the stop it stood at goes with it. */
  unsaid(words: string, part: string, choice: DecorChoice, word?: string): string
  /** The stops an answer of a word comes in, named, and which of them these
   *  answers say; null for one that comes in none. */
  stops(word: string, choice: DecorChoice, held: readonly string[]): { readonly stops: readonly { readonly id: string; readonly label: string }[]; readonly at: number } | null
  /** The answer whose stop a choice names, and that stop; null for a choice
   *  that is no stop. A stop is never written without its answer. */
  stopOf(word: string, choice: DecorChoice): { readonly answer: DecorChoice; readonly stop: DecorChoice } | null
  /** The page's words with an answer of a part standing at a stop: said right
   *  after it, and no other stop of it. */
  tuned(words: string, part: string, word: string, choice: DecorChoice, stop: DecorChoice): string
  /** Offer the answers of a published entry that are the participant's own
   *  words to their words' shared lists on `host`: `aspects` as the entry
   *  keeps them (a starter value by its id, anything else as typed). Says
   *  how each one offered went; what is not theirs to offer is left out.
   *  Never throws. */
  share(aspects: Readonly<Record<string, readonly string[]>> | undefined, host: string): Promise<SceneChoiceShared[]>
  /** Read and offer shared answers with other means (a spec, a fixture);
   *  null puts the hive's own back. What was heard and dealt is forgotten. */
  using(io: Partial<SceneChoicesIo> | null): void
}

/** A word said in the hive's language when it states a key the hive knows,
 *  else as the artifact wrote it. */
const said = (key: string | undefined, written: string): string => {
  if (!key) return written
  const word = journalWord(key)
  return word && word !== key ? word : written
}

/** The class the panel's parts carry for the scene. */
const SCENE_PANEL = 'hc-journal-scene-choices'

/** The hive's store, where a picture chosen is kept and read by its signature. */
const PICTURE_STORE = '@hypercomb.social/Store'

/** The wheel's own effects (wheel/flavor-wheel.drone.ts and its service). */
const WHEEL_OPEN = 'wheel:open'
const WHEEL_CLOSE = 'wheel:close'
const WHEEL_PICKED = 'wheel:selection-changed'

/** The wheel's own service, where the hive has it (registered by
 *  wheel/flavor-wheel.drone.ts): what says whether the wheel is up. */
const WHEEL_SERVICE = '@revolucionstyle.com/FlavorWheelService'

/** Whether an aspect is the flavour wheel's: by its identity, the word the
 *  wheel answers. Never by what its answers happen to say. */
const answeredByWheel = (word: string | undefined): boolean =>
  !!foldValue(word) && foldValue(word) === foldValue(FLAVOUR_WORD)

/** A flavour's identity as the wheel keeps it: its id when it is one of the
 *  wheel's, else the fold of its words (choice-list.ts `valueKey`). */
const wheelKey = (value: unknown): string => valueKey(FLAVOUR_STARTER, value)

/** A flavour as a decision: one of the wheel's by its words, family and id;
 *  anything else as it was written. `words` are kept as the page says them. */
function flavourChoice(value: unknown, words?: string): DecorChoice {
  const found = FLAVOR_INDEX.get(wheelKey(value))
  if (!found) return { label: typedText(words ?? value) }
  return { label: words !== undefined ? typedText(words) : found.note.label, group: found.category.label, id: found.note.id }
}

/** What says whether the wheel is up, as far as the seam reads it. */
interface WheelShown extends EventTarget { readonly visible: boolean }

const wheelService = (): WheelShown | undefined => {
  const found = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(WHEEL_SERVICE)
  return found instanceof EventTarget && 'visible' in found ? found as WheelShown : undefined
}

/**
 * Hand an aspect to the flavour wheel: open it on what the page already
 * says, and from then on keep the page saying what the wheel has selected.
 * Null when no wheel is listening.
 */
function toWheel(ask: SceneChoicesAsk): SceneChoicesPanel | null {
  if (!EffectBus.listens(WHEEL_OPEN)) return null
  // What the page says, by the wheel's key: the decision written for each.
  const written = new Map<string, DecorChoice>()
  for (const said of ask.chosen ?? []) {
    const key = wheelKey(said)
    if (key && !written.has(key)) written.set(key, flavourChoice(said, typeof said === 'string' ? said : undefined))
  }
  const service = wheelService()
  let ready = false
  let up = true
  let watch: MutationObserver | null = null

  /** Let go of the wheel, once; closing it too, unless it closed itself. */
  const release = (closing: boolean): void => {
    if (!up) return
    up = false
    off()
    service?.removeEventListener('change', shut)
    watch?.disconnect()
    if (closing) EffectBus.emitTransient(WHEEL_CLOSE, {})
  }

  // The bus hands a new listener the last selection at once: an older
  // opening's, not this one's, so it is let pass.
  const off = EffectBus.on<{ readonly selected?: readonly unknown[] } | undefined>(WHEEL_PICKED, profile => {
    if (!ready || !up) return
    // Its surface is gone (the scene torn down): nothing is written on a
    // page nobody holds, and the wheel goes with it.
    if (!ask.host.isConnected) { release(true); return }
    const now = new Map<string, unknown>()
    for (const value of profile?.selected ?? []) {
      const key = wheelKey(value)
      if (key && !now.has(key)) now.set(key, value)
    }
    for (const [key, value] of now) {
      if (written.has(key)) continue
      const choice = flavourChoice(value)
      written.set(key, choice)
      ask.chose(choice)
    }
    for (const [key, choice] of [...written]) {
      if (now.has(key)) continue
      written.delete(key)
      ask.unchose?.(choice)
    }
  })

  // The wheel closed by its own hand (its Done, its backdrop) says nothing on
  // the bus; its service says it is no longer up. That will do.
  function shut(): void {
    if (!up || !service || service.visible) return
    release(false)
    ask.away()
  }
  service?.addEventListener('change', shut)

  EffectBus.emitTransient(WHEEL_OPEN, { profile: { selected: [...(ask.chosen ?? [])] } })
  ready = true

  // A surface taken off the page while the wheel is up (the scene torn
  // down) lets go without waiting for a flavour, and takes the wheel down.
  if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
    watch = new MutationObserver(() => { if (!ask.host.isConnected) release(true) })
    watch.observe(document, { childList: true, subtree: true })
  }
  return { close: () => release(true) }
}

/** Where a part's line starts, as kit/decor.ts `writeAspect` finds it: the
 *  part's word and its colon. */
const PART_HEAD = /^\s*([^:：]{1,28})[:：]/
const partOf = (line: string): string => PART_HEAD.exec(line)?.[1] ?? ''
/** What an id is called in the hive's language. */
const called = (word: string, id: string): string => { const key = choiceLabelKey(word, id as never), name = journalWord(key); return name === key ? id : name }
const samePart = (line: string, part: string): boolean => partOf(line).trim().toLowerCase() === part.trim().toLowerCase()
/** The answers a part's line holds, as written. */
const answersOf = (line: string): string[] =>
  line.replace(/^[^:：]*[:：]/, '').split(',').map(answer => answer.trim()).filter(Boolean)

// ── what others offered, and what the participant offers ───────────────

/** How long the hosts a drawer draws from are waited for at a time: one
 *  moment, shared by every word asked during it. See `othersOffered`. */
const HOSTS_WAIT_MS = 1_500
/** How long what a read heard is dealt again without asking anyone. */
const HEARD_FRESH_MS = 30_000

/** The hive's own means: the hosts the wall draws from, the shared lists'
 *  own reader and offerer, and the registry. Which hosts there are is asked
 *  of the hive itself, with nothing brought first, so a drawer with no host
 *  to draw from opens without waiting on anything; the readers are brought
 *  only when there is a host to read. */
const HIVE: SceneChoicesIo = {
  hosts: async () => {
    const [zones, off] = await Promise.all([
      followedZones().catch((): string[] => []),
      readSourcesOff().catch((): string[] => []),
    ])
    return sourcesState(zones, off, '').zones
  },
  read: async ask => {
    const [{ readSharedChoices, toDecorChoices }, { liveChoiceReadDeps }] = await Promise.all([
      import('../../../journal/choices/shared-choices.js'),
      import('../../../journal/choices/live-choices.js'),
    ])
    // A starter value is the aspect's own answer and carries its id: what is left is what people offered.
    const offered = (shared: Parameters<typeof toDecorChoices>[0]): DecorChoice[] =>
      toDecorChoices(shared).filter(choice => choice.id === undefined)
    const shared = await readSharedChoices(
      { word: ask.word, starter: ask.starter, onChange: joined => ask.heard(offered(joined)) },
      liveChoiceReadDeps(ask.hosts),
      { deadlineMs: ask.wait },
    )
    return offered(shared)
  },
  wait: HOSTS_WAIT_MS,
  shipped: async word => {
    const aspect = sceneService<Pick<DecorRegistry, 'named'>>(DECOR_REGISTRY_KEY)?.named?.(word)?.aspect
    if (!aspect) return null
    return (await aspect.choices()).filter(choice => typeof choice?.label === 'string')
  },
  offer: async ask => (await import('../../../journal/choices/offer/typed-offer.js')).liveTypedOfferDeps().offer(ask),
}

let io: SceneChoicesIo = HIVE

/** The answers each word's aspect came with, as its drawer last dealt them:
 *  what the word's artifact ships, known without asking it again. */
const dealt = new Map<string, readonly DecorChoice[]>()
/** What a read last heard, by word and hosts, and when (0: heard so far by a
 *  read that has not ended). */
const heardOf = new Map<string, { readonly at: number; readonly choices: readonly DecorChoice[] }>()
/** The reads under way, by word and hosts: one at a time for each. */
const reads = new Map<string, Promise<readonly DecorChoice[]>>()
/** When the moment the hosts are waited for is over, by hosts: shared by
 *  every word asked of them before then. */
const waits = new Map<string, number>()
/** The hosts that were still reading when their moment was over, and have
 *  not answered within a moment since: no word waits for them. */
const slow = new Set<string>()

/**
 * What other people offered for a word, on the hosts the participant draws
 * from. None with no host. Never throws.
 *
 * THE HOSTS ARE WAITED FOR ONE MOMENT AT A TIME (`io.wait`), never a moment
 * for each word. A word never heard waits for its read until the hosts'
 * moment is over and no longer: the first word asked of them begins it, and
 * every word asked before it is over shares it, so words asked one after
 * another (a journal laid flat asks each in turn) wait one moment in all. A
 * slow host leaves a word with what was heard by then. Hosts still reading
 * when their moment was over are not waited for again: a word first asked
 * after it is dealt what was heard by then (often nothing), and its read goes
 * on behind for the opening after. Hosts whose last read ended within a
 * moment are given another moment, once the one before is over, for a word
 * they were never asked (a drawer opened later). A word heard before is
 * dealt what was last heard, at once; where that is older than a while the
 * hosts are read again behind the drawer, for the opening after. Finding
 * which hosts to read is this word's own, and is waited for no longer than
 * one moment from when the word was asked.
 */
async function othersOffered(word: string, came: readonly DecorChoice[]): Promise<readonly DecorChoice[]> {
  const since = Date.now()
  const wait = Math.max(0, io.wait)
  // What is dealt when the wait is over: what this read heard so far, else what the last one did.
  const known: { now: readonly DecorChoice[] } = { now: [] }
  // When this word stops waiting: one moment from when it was asked, while its hosts are not known;
  // then no later than the moment those hosts share.
  let over = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let wake = (): void => undefined
  const late = new Promise<null>(resolve => { wake = () => resolve(null) })
  const until = (end: number): void => {
    if (over) return
    clearTimeout(timer)
    timer = setTimeout(wake, Math.max(0, end - Date.now()))
  }
  until(since + wait)
  /** The hosts this word waits on a read of, once it does. */
  let waiting = ''
  const asked = (async (): Promise<readonly DecorChoice[]> => {
    const hosts = [...await io.hosts()]
    if (!hosts.length) return []
    const drawn = hosts.join('\n')
    const at = `${word}\n${drawn}`
    const last = heardOf.get(at)
    if (last) known.now = last.choices
    if (last && Date.now() - last.at < HEARD_FRESH_MS) return last.choices
    let reading = reads.get(at)
    if (!reading) {
      const { starterOfDealt } = await import('../../../journal/choices/offer/typed-offer.js')
      const heard = (choices: readonly DecorChoice[]): void => {
        known.now = [...choices]
        if (!heardOf.get(at)?.at) heardOf.set(at, { at: 0, choices: known.now })
      }
      const begun = Date.now()
      const read = Promise.resolve()
        .then(() => io.read({ word, hosts, starter: starterOfDealt(word, came), wait, heard }))
        .then(choices => {
          const all = [...choices]
          heardOf.set(at, { at: Date.now(), choices: all })
          // The hosts answered within a moment: they may be waited for again.
          if (Date.now() - begun < wait) slow.delete(drawn)
          return all
        })
        .finally(() => { if (reads.get(at) === read) reads.delete(at) })
      reads.set(at, read)
      reading = read
    }
    if (!last) {
      // Never heard: it waits for the read within the hosts' moment. The first word asked of them begins it;
      // once it is over another begins only for hosts that answered within their last.
      let end = waits.get(drawn)
      if (end === undefined || (end <= Date.now() && !slow.has(drawn))) waits.set(drawn, end = since + wait)
      waiting = drawn
      until(Math.min(since + wait, end))
      return reading
    }
    // Heard before: dealt at once, and this read is for the opening after.
    reading.catch(error => { console.warn(`[journal-scene] what others offered for ${word} could not be read again:`, error) })
    return last.choices
  })()
  try {
    // A read that fails is as one that never answered: what was heard by then stands.
    const failed = (error: unknown): null => {
      console.warn(`[journal-scene] what others offered for ${word} could not be read:`, error)
      return null
    }
    const answered = await Promise.race([asked.catch(failed), late])
    // Still reading when the moment was over: these hosts are not waited for again until they answer within one.
    if (answered === null && waiting && reads.has(`${word}\n${waiting}`)) slow.add(waiting)
    return answered ?? known.now
  } finally {
    over = true
    clearTimeout(timer)
  }
}

export const sceneChoices: SceneChoices = {
  wheels: answeredByWheel,

  async answers(carried, aspect, tile) {
    // A door reads only: an aspect set down offers nothing to write.
    if (journalDoorRefuses('use')) return []
    let choices: readonly DecorChoice[] = []
    try { choices = await aspect.choices() } catch (error) { console.warn(`[journal-scene] ${carried} has nothing to offer:`, error) }
    // THE CHOICES ARE TILES TOO: every tile under the aspect's own tile is an
    // answer it offers, ahead of the ones it came with. Add one among the
    // hexagons and it is here the next time the seal is set down.
    const own = await childNamesAt(tile()).catch(() => [] as string[])
    // What it came with is kept as it came (a word may stand in two
    // families); a tile that names one of those gives way to it, and its id,
    // rather than standing in for it, and two tiles that are one answer are
    // offered once.
    const came = choices.filter(choice => typeof choice?.label === 'string')
    // Each shipped answer is known by its id AND by the fold of its words, so
    // a tile named for the words of an answer whose id is not their fold
    // (`mild-to-medium`, shipped as "Mild to medium" with id `mild-medium`)
    // is that answer, not a second one.
    const have = new Set(came.flatMap(choice => [itemKey(choice), saidKey(choice.label)]).filter(Boolean))
    const mine: DecorChoice[] = []
    for (const name of own) {
      const label = (titleForLabel(name) || name.replace(/[-_]+/g, ' ')).trim()
      const key = itemKey({ label })
      if (!key || have.has(key) || have.has(saidKey(name))) continue
      have.add(key)
      mine.push({ label })
    }
    // WHAT OTHERS OFFERED for the aspect's word comes last, each answer the
    // drawer does not already hold. Flavours are the wheel's, and the aspect
    // that names the cigar has no word's list.
    const word = choiceListName(carried)
    const theirs: DecorChoice[] = []
    if (word && !answeredByWheel(carried) && !aspect.names) {
      dealt.set(word, came)
      for (const choice of await othersOffered(word, came)) {
        const label = typedText(choice?.label)
        const key = itemKey({ label })
        // A stop is on its answer's ruler, never an answer beside it.
        if (!key || have.has(key) || tunedAnswer(word, answerOf(word, label))) continue
        have.add(key)
        theirs.push({ label, ...(typeof choice.group === 'string' && choice.group ? { group: choice.group } : {}) })
      }
    }
    return [...mine, ...came, ...theirs]
  },

  offer(ask) {
    const { host, artifact } = ask
    // Flavours are the wheel's. With no wheel to hand them to, the drawer is
    // told the list is the wheel's, and deals none of its flavours.
    const wheel = answeredByWheel(artifact.name)
    if (wheel) {
      const handed = toWheel(ask)
      if (handed) return handed
    }
    const label = said(artifact.labelKey, artifact.label)
    const word = artifact.name ?? ''
    const idOf = (item: { readonly label: string; readonly id?: string }): string => item.id ?? answerOf(word, item.label)
    /** What the page says now, for where a ruler stands. */
    let held = (ask.chosen ?? []).map(one => answerOf(word, one))
    // A picture of the thing itself, where the aspect offers one: taken whole, drawn again no larger than a band is ever shown, and kept by the store.
    const store = (): { putResource?(blob: Blob): Promise<string>; getResource?(sig: string): Promise<Blob | null> } | undefined => sceneService(PICTURE_STORE)
    const own = ask.wears && !journalDoorRefuses('keep') ? bandPick(host, {
      worn: ask.wears.worn,
      wear: ask.wears.wear,
      picture: async sig => (await store()?.getResource?.(sig)) ?? null,
      take: async picture => {
        const kept = store()
        const held = await holdPicture(kept?.putResource ? { putResource: blob => kept.putResource!(blob) } : null, picture, { edge: OWN_BAND.most })
        return held.ok ? held.sig : null
      },
    }) : null
    const panel = openPickerPanel<DecorChoice>({
      host,
      ...(own ? { ahead: own.element } : {}),
      title: ask.asks ? ask.asks : artifact.hint !== undefined ? said(artifact.hintKey, artifact.hint) : label,
      label,
      items: ask.choices,
      ...(ask.suggestions ? { suggestions: ask.suggestions } : {}),
      ...(ask.chosen ? { chosen: ask.chosen } : {}),
      one: ask.one ?? !!artifact.aspect?.names,
      ...(ask.typed !== undefined ? { typed: ask.typed } : {}),
      ...(wheel ? { wheel } : {}),
      name: SCENE_PANEL,
      chose: (item, how) => { held = [...held, idOf(item)]; ask.chose(how.typed ? { label: item.label } : choiceOf(item)) },
      ...(ask.unchose ? {
        unchose: (item: DecorChoice | { readonly label: string }) => {
          const gone = idOf(item)
          held = held.filter(one => one !== gone && tunedAnswer(word, one) !== gone)
          ask.unchose!(choiceOf(item))
        },
      } : {}),
      ...(ask.tuned ? {
        tuning: (item: DecorChoice | { readonly label: string }) => sceneChoices.stops(word, choiceOf(item), held),
        tuned: (item: DecorChoice | { readonly label: string }, stop: { readonly id: string; readonly label: string }, settled: boolean) => {
          if (settled) held = tunedTo(word, idOf(item), stop.id, held)
          ask.tuned!(choiceOf(item), stop, settled)
        },
      } : {}),
      away: () => ask.away(),
    })
    placePickerPanel(panel.element, host, { beside: ask.beside, at: ask.at })
    return { close: () => { own?.dispose(); panel.close() } }
  },

  said(words, part) {
    if (typeof words !== 'string' || !part.trim()) return []
    const line = words.split(/\r?\n/).find(one => samePart(one, part))
    return line === undefined ? [] : answersOf(line)
  },

  stops(word, choice, held) {
    const answer = choice.id ?? answerOf(word, choice.label)
    const tuning = tuningOf(word, answer, held.map(one => answerOf(word, one)))
    return tuning && { stops: tuning.stops.map(id => ({ id, label: called(word, id) })), at: tuning.at }
  },

  stopOf(word, choice) {
    const id = choice.id ?? answerOf(word, choice.label)
    const answer = tunedAnswer(word, id)
    return !answer || answer === id ? null : { answer: { id: answer, label: called(word, answer) }, stop: { id, label: called(word, id) } }
  },

  tuned(words, part, word, choice, stop) {
    const lines = words.split(/\r?\n/)
    const at = lines.findIndex(one => samePart(one, part))
    if (at < 0) return words
    const answer = choice.id ?? answerOf(word, choice.label)
    const had = new Map(answersOf(lines[at]!).map(one => [saidKey(one) === saidKey(choice.label) ? answer : answerOf(word, one), one] as const))
    if (!had.has(answer)) return words
    const now = tunedTo(word, answer, stop.id ?? answerOf(word, stop.label), [...had.keys()])
    lines[at] = `${PART_HEAD.exec(lines[at]!)?.[0] ?? `${part}:`} ${now.map(id => had.get(id) ?? called(word, id)).join(', ')}`
    return lines.join('\n')
  },

  unsaid(words, part, choice, word) {
    const lines = words.split(/\r?\n/)
    const at = lines.findIndex(one => samePart(one, part))
    if (at < 0) return words
    const gone = new Set([saidKey(choice.label), choice.id ?? ''].filter(Boolean))
    const had = answersOf(lines[at]!)
    const answer = word ? choice.id ?? answerOf(word, choice.label) : ''
    const kept = had.filter(one => {
      const id = answer ? answerOf(word!, one) : ''
      return !gone.has(saidKey(one)) && !(answer && (id === answer || tunedAnswer(word!, id) === answer))
    })
    if (kept.length === had.length) return words
    if (kept.length) lines[at] = `${PART_HEAD.exec(lines[at]!)?.[0] ?? `${part}:`} ${kept.join(', ')}`
    else lines.splice(at, 1)
    return lines.join('\n')
  },

  async share(aspects, host) {
    const shared: SceneChoiceShared[] = []
    const at = String(host ?? '').trim().toLowerCase()
    if (!at || !aspects || typeof aspects !== 'object') return shared
    try {
      const { offerTyped, typedOfferable } = await import('../../../journal/choices/offer/typed-offer.js')
      for (const [said, answers] of Object.entries(aspects)) {
        const word = choiceListName(said)
        if (!word || answeredByWheel(word) || !Array.isArray(answers)) continue
        // What the word's artifact ships: as its drawer last dealt it, else as the artifact says now.
        const shipped = dealt.get(word) ?? await Promise.resolve().then(() => io.shipped(word)).catch(() => null)
        for (const answer of answers) {
          // Not known what it ships: an answer that reads as an id may be one of its own, and is left.
          if (!shipped && isValueId(answer)) continue
          // A stop is the answer's before it, on a list already.
          if (tunedAnswer(word, answerOf(word, answer))) continue
          const offerable = typedOfferable({ word, typed: answer, dealt: shipped ?? [] })
          if (!offerable.ok) continue
          const result = await offerTyped(offerable, at, { offer: ask => io.offer(ask) })
          shared.push(result.ok
            ? { word, value: result.value, ok: true, already: result.already }
            : { word, value: result.value, ok: false, reason: result.reason })
        }
      }
    } catch (error) {
      console.warn('[journal-scene] the answers of a published entry could not be offered:', error)
    }
    return shared
  },

  using(next) {
    io = next ? { ...HIVE, ...next } : HIVE
    dealt.clear()
    heardOf.clear()
    reads.clear()
    waits.clear()
    slow.clear()
  },
}

/** An answer as a decision: its words, its family and its id, nothing else. */
const choiceOf = (item: DecorChoice & { readonly note?: string }): DecorChoice => ({
  label: item.label,
  ...(item.group !== undefined ? { group: item.group } : {}),
  ...(item.id !== undefined ? { id: item.id } : {}),
})
