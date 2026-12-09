// revolucionstyle.com/journal/choices/offer-choice.ts
//
// CANNED ANSWERS THAT FLOW BACK: THE OFFERER (W1-11, plan section 10 "Flow back").
//
// Your answer becomes everyone's canned answer by the convention `contribute`
// already uses (sharing/contribute.ts, sharing/need-lists.ts): a list record
// for the word's shared list (choice-list.ts `choiceListName`), shipped to a
// host and named in YOUR OWN signed index there under `list:<m>`. Nothing new
// on the wire; any reader of need-lists reads it (shared-choices.ts here, the
// `explore` view, the assistant's hive reads).
//
// ONE LIST PER PERSON PER WORD. An index holds one record per key, so offering
// one answer must carry the ones offered before it: the offerer reads the
// record its own index names on that host, adds the answer, and offers the
// whole list again. When that earlier record cannot be read, nothing is
// offered: writing then would drop answers this person already gave.
//
// COMPARE AND SWAP. Two tabs of one hive, or two devices publishing as one
// anchor, can both read the same earlier list. So the index is stamped only
// while it still names the record that was read (`stampExpecting`, live
// `setHiveRoot(..., { expect })`); when it moved, the offerer reads again and
// offers once more on top of what is there now. Moved twice, it writes nothing
// and says so (`moved`). Either way no answer is lost.
//
// WHAT IS OFFERED is what an entry keeps (choice-list.ts `storedValue`): the
// id for a starter value, so that a Japanese and an English reader offering
// the same strength join at one key whatever their labels say, and otherwise
// the text as typed.
//
// The participant's own act: call it only from their press or their typed
// word, never from a read, a timer or a model. Offers to the same list on the
// same host run one after another, so two quick answers both land.
//
// Pure apart from the reads and writes handed in (`ChoiceOfferDeps`);
// live-choices.ts gives the live ones. Exports; registers nothing.

import type { HostOfferDeps } from '../../../sharing/host-offer.js'
import {
  NEED_LIST_VALUE_MAX, NEED_LIST_VALUES_MAX, needListKey, needListValues, offerNeedList,
} from '../../../sharing/need-lists.js'
import { foldValue } from '../../cigar/cigar-words.js'
import { journalWord } from '../words/journal-words.js'
import { choiceListName, storedValue, valueKey, type StarterList } from './choice-list.js'
import type { ChoiceSay } from './shared-choices.js'

/** What this person's own index names for a list on a host. */
export type OfferedHere =
  /** Nothing yet: the index names no list there, or there is no index. */
  | { readonly state: 'none' }
  /** The values of the list it names, read and checked, and the record's
   *  signature: the root the index named when it was read. */
  | { readonly state: 'held'; readonly values: readonly string[]; readonly sig: string }
  /** It could not be read: the host did not answer, or the record is not one. */
  | { readonly state: 'unread' }

/** What a stamp that expects a root answers. `moved`: the key named
 *  something other than the expected root, and nothing was signed. */
export type ChoiceStampResult = { readonly ok: boolean; readonly reason?: string; readonly moved?: boolean }

/** The offer's reads and writes. The unguarded `stamp` of HostOfferDeps is
 *  left out on purpose: every stamp the offerer makes expects a root. */
export interface ChoiceOfferDeps extends Omit<HostOfferDeps, 'stamp'> {
  /** The list this person's own index names under `key` (`list:<m>`) on
   *  `host`, where `m` is the molecule address the key carries. */
  offered(host: string, key: string, molecule: string): Promise<OfferedHere>
  /** Name `sig` under `key` in this person's own index on `host`, only while
   *  the key still names `expect` (null: names nothing). */
  stampExpecting(host: string, key: string, sig: string, expect: string | null): Promise<ChoiceStampResult>
}

/** What one offer is asked. */
export interface ChoiceOfferAsk {
  /** The host the list is offered on. */
  readonly host: string
  /** The aspect word whose answer it is. */
  readonly word: string
  /** The answer, as typed or as chosen. */
  readonly typed: string
  /** The word's starter list, so a starter value is offered as its id. */
  readonly starter?: StarterList | null
}

export type ChoiceOfferFailure =
  | 'no-host' | 'no-list' | 'no-value' | 'too-long' | 'unread' | 'moved' | 'failed'

/** How many times the offerer reads again when the index moved under it. */
const MOVED_RETRIES = 1

export type ChoiceOfferResult =
  | {
      readonly ok: true
      /** What was offered: the id or the text (`storedValue`). */
      readonly value: string
      readonly host: string
      /** True when this person had already offered it there; nothing was written. */
      readonly already: boolean
      /** The list record now named in their index (absent when `already`). */
      readonly sig?: string
      /** The whole list as it now stands for this person on that host. */
      readonly values: readonly string[]
    }
  | {
      readonly ok: false
      readonly reason: ChoiceOfferFailure
      readonly value: string
      readonly host: string
      /** What the lower layers said, for logs and callers; English, never shown
       *  to a reader (the message is the reason's own catalog key). */
      readonly detail?: string
    }

/** A character that has no place in an answer someone reads. */
const CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]/u

const spaced = (text: unknown): string => (typeof text === 'string' ? text : '').trim().replace(/\s+/g, ' ')

/** Offers in flight, by host and list key: the next one waits for the last. */
const queue = new Map<string, Promise<unknown>>()

const inTurn = <T,>(at: string, job: () => Promise<T>): Promise<T> => {
  const before = queue.get(at) ?? Promise.resolve()
  const run = before.then(job, job)
  const settled = run.catch(() => undefined)
  queue.set(at, settled)
  void settled.then(() => { if (queue.get(at) === settled) queue.delete(at) })
  return run
}

/**
 * Offer one answer to a word's shared list on a host, under this person's own
 * key, keeping every answer they offered there before. Never throws.
 */
export async function offerChoice(ask: ChoiceOfferAsk, deps: ChoiceOfferDeps): Promise<ChoiceOfferResult> {
  const host = String(ask.host ?? '').trim().toLowerCase()
  const value = storedValue(ask.starter, spaced(ask.typed))
  const fail = (reason: ChoiceOfferFailure, detail?: string): ChoiceOfferResult =>
    ({ ok: false, reason, value, host, ...(detail ? { detail } : {}) })

  const list = choiceListName(ask.word)
  if (!list) return fail('no-list')
  if (!foldValue(value) || CONTROL.test(value)) return fail('no-value')
  if (value.length > NEED_LIST_VALUE_MAX) return fail('too-long')
  if (!host) return fail('no-host')
  const key = await needListKey(list)
  if (!key) return fail('no-list')
  const molecule = key.slice(key.indexOf(':') + 1)
  const starter = ask.starter && ask.starter.word === list ? ask.starter : null

  return inTurn(`${host}\u0000${key}`, async (): Promise<ChoiceOfferResult> => {
    try {
      const wanted = valueKey(starter, value)
      for (let attempt = 0; ; attempt++) {
        const here = await deps.offered(host, key, molecule)
        if (here.state === 'unread') return fail('unread')
        const before = here.state === 'held' ? needListValues(here.values) : []
        if (before.some(held => valueKey(starter, held) === wanted)) {
          return { ok: true, value, host, already: true, values: before }
        }
        // The oldest answers give way when the list is full: the newest is kept.
        const values = needListValues([...before, value].slice(-NEED_LIST_VALUES_MAX))
        const expect = here.state === 'held' ? here.sig : null
        let moved = false
        const done = await offerNeedList(host, list, values, {
          ...deps,
          stamp: async (h, k, s) => {
            const stamped = await deps.stampExpecting(h, k, s, expect)
            moved = !stamped.ok && stamped.moved === true
            return stamped
          },
        })
        if (done.ok) return { ok: true, value, host, already: false, sig: done.sig, values: done.record.values }
        if (!moved) return fail('failed', done.error)
        if (attempt >= MOVED_RETRIES) return fail('moved', done.error)
      }
    } catch (error) {
      return fail('failed', String((error as Error)?.message ?? error))
    }
  })
}


/** The catalog key that says how an offer went. */
export const choiceOfferMessageKey = (result: ChoiceOfferResult): string =>
  result.ok ? (result.already ? 'journal.choices.already' : 'journal.choices.offered') : `journal.choices.${result.reason}`

/** How an offer went, in the hive's language. The lower layers' `detail` is
 *  English and is never put in the sentence; it stays on the result. */
export const choiceOfferMessage = (result: ChoiceOfferResult, say: ChoiceSay = journalWord): string =>
  say(choiceOfferMessageKey(result), {
    value: result.value,
    host: result.host,
    max: NEED_LIST_VALUE_MAX,
  })
