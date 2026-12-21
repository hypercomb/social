// revolucionstyle.com/journal/choices/offer/typed-offer.ts
//
// CHOICES IN THE SEALS: A TYPED ANSWER IS OFFERED TO THE LISTS (W2-20, plan
// section 10 "Flow back").
//
// A seal's drawer (scene/seams/choices.ts, the picker panel) lets the
// participant write an answer of their own. That answer is written on their
// page and stays theirs. It becomes everyone's canned answer ONLY when they
// choose to share it: offer-tag.ts lays a small tag beside the page saying so,
// and only their press on it offers the answer, through the offerer W1-11
// built (../offer-choice.ts `offerChoice`), to the word's shared list on a
// host, under their own key. Nothing is offered by a read, a timer, a model,
// or by choosing an answer that was dealt.
//
// WHICH TYPED ANSWERS ARE OFFERABLE (`typedOfferable`):
//   - the aspect word names a shared list (choice-list.ts `choiceListName`);
//   - it is not the flavour wheel's word: flavours are chosen only in the
//     wheel (wheel/flavor-wheel.drone.ts), with its own selection, and nothing
//     here builds a second flavour list;
//   - the words are an answer someone can read: not empty, no control
//     characters, within the need-list's length (NEED_LIST_VALUE_MAX);
//   - they are not one of the answers the drawer dealt (a starter value, a
//     tile under the seal, what others offered): the drawer already treats
//     such words as that answer, and an answer already on the list has
//     nothing to add.
//
// WHERE IT IS OFFERED (`hostOfStanding`): the first host of the nearest branch
// the participant stands in that names one, deepest first, as `contribute`
// takes the first host of the branch (sharing/contribute.ts). A journal entry
// stands under its journal, so a host set on the journal serves every entry.
// The hive's root is asked last, as `contribute` asks it when the participant
// stands there: a host marked at the root serves every branch that names none.
// No host known: nothing is offerable, and no tag is laid.
//
// Pure apart from the reads and writes handed in (`TypedOfferDeps`);
// `liveTypedOfferDeps` gives the live ones, imported only when asked for.
// Exports; registers nothing.

import { NEED_LIST_VALUE_MAX } from '../../../../sharing/need-lists.js'
import { foldValue, isValueId } from '../../../cigar/cigar-words.js'
import { FLAVOUR_WORD } from '../../../wheel/flavor-data.js'
import type { DecorChoice } from '../../../decor/kit/decor.js'
import {
  CHOICE_LIST_KIND, choiceListName, starterListOf, starterValueOf, valueKey, type StarterList,
} from '../choice-list.js'
import type { ChoiceOfferAsk, ChoiceOfferResult } from '../offer-choice.js'

/** A typed answer, as the scene has it once the drawer handed it over. */
export interface TypedAnswer {
  /** The aspect word it answers (the word its seal was asked for by). */
  readonly word: string
  /** The words as typed. */
  readonly typed: string
  /** The answers the drawer dealt for that word: starter values, tiles under
   *  the seal, what others offered. */
  readonly dealt?: readonly DecorChoice[]
  /** The word's starter list, when the caller holds it. Left out, one is
   *  read from the ids of the answers dealt. */
  readonly starter?: StarterList | null
}

/** Why a typed answer is not offered: there is then no tag. */
export type TypedNotOffered = 'no-list' | 'wheel' | 'no-value' | 'too-long' | 'dealt'

export type TypedOfferable =
  | {
      readonly ok: true
      readonly word: string
      /** The shared list's name. */
      readonly list: string
      /** What would be offered (the words, spacing collapsed). */
      readonly value: string
      readonly starter: StarterList | null
    }
  | { readonly ok: false; readonly why: TypedNotOffered }

/** A character that has no place in an answer someone reads. */
const CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]/u

/** The words with their spacing collapsed, as a shared list carries them. */
const spaced = (text: unknown): string => (typeof text === 'string' ? text : '').trim().replace(/\s+/g, ' ')

/** A starter list read from the ids of the answers dealt, or null when they
 *  carry none or do not make a sound list. */
export function starterOfDealt(word: string, dealt: readonly DecorChoice[] | undefined): StarterList | null {
  const list = choiceListName(word)
  if (!list || !dealt?.length) return null
  const ids = [...new Set(dealt.map(choice => choice?.id).filter((id): id is string => isValueId(id)))]
  if (!ids.length) return null
  return starterListOf({ kind: CHOICE_LIST_KIND, word: list, values: ids.map(id => ({ id })) }, list)
}

/** Whether, and what, a typed answer offers to its word's shared list. */
export function typedOfferable(answer: TypedAnswer): TypedOfferable {
  const word = spaced(answer.word)
  const list = choiceListName(word)
  if (!list) return { ok: false, why: 'no-list' }
  if (list === choiceListName(FLAVOUR_WORD)) return { ok: false, why: 'wheel' }
  const value = spaced(answer.typed)
  if (!foldValue(value) || CONTROL.test(value)) return { ok: false, why: 'no-value' }
  if (value.length > NEED_LIST_VALUE_MAX) return { ok: false, why: 'too-long' }
  const starter = answer.starter && answer.starter.word === list ? answer.starter : starterOfDealt(list, answer.dealt)
  // A starter value typed in other words is that value, not an answer of its own.
  if (starterValueOf(starter, value)) return { ok: false, why: 'dealt' }
  const key = valueKey(starter, value)
  const dealt = (answer.dealt ?? []).some(choice =>
    (isValueId(choice?.id) && choice.id === key) || foldValue(choice?.label) === key)
  if (dealt) return { ok: false, why: 'dealt' }
  return { ok: true, word, list, value, starter }
}

/** The reads and writes an offer of a typed answer needs. */
export interface TypedOfferDeps {
  /** The host the participant's answers go to; '' when none is known. */
  hostOf(): Promise<string>
  /** Offer one answer (../offer-choice.ts `offerChoice` with live deps). */
  offer(ask: ChoiceOfferAsk): Promise<ChoiceOfferResult>
}

/**
 * The host for where the participant stands: the first host named by the
 * nearest branch that names one, deepest first, the hive's root ([]) last.
 * '' when none does.
 */
export async function hostOfStanding(
  segments: readonly string[],
  hostsOf: (segments: readonly string[]) => Promise<readonly string[]>,
): Promise<string> {
  for (let depth = segments.length; depth >= 0; depth--) {
    const hosts = await hostsOf(segments.slice(0, depth)).catch(() => [] as readonly string[])
    const first = hosts.map(host => String(host ?? '').trim().toLowerCase()).find(Boolean)
    if (first) return first
  }
  return ''
}

/** Offer a typed answer that is offerable, on `host`. Never throws. */
export async function offerTyped(
  offerable: Extract<TypedOfferable, { ok: true }>,
  host: string,
  deps: Pick<TypedOfferDeps, 'offer'>,
): Promise<ChoiceOfferResult> {
  try {
    return await deps.offer({ host, word: offerable.list, typed: offerable.value, starter: offerable.starter })
  } catch (error) {
    return { ok: false, reason: 'failed', value: offerable.value, host, detail: String((error as Error)?.message ?? error) }
  }
}

/** The live reads and writes: the hive's own branch hosts, and the offerer
 *  with the live index reads and guarded stamp (../live-choices.ts). */
export const liveTypedOfferDeps = (): TypedOfferDeps => ({
  hostOf: async () => {
    const [{ standingSegments }, { hostsOfBranch }] = await Promise.all([
      import('../../../../sharing/contribute.js'),
      import('../../../../sharing/community-hosts.js'),
    ])
    return hostOfStanding(standingSegments(), hostsOfBranch)
  },
  offer: async ask => {
    const [{ liveChoiceOfferDeps }, { offerChoice }] = await Promise.all([
      import('../live-choices.js'),
      import('../offer-choice.js'),
    ])
    const deps = liveChoiceOfferDeps()
    if (!deps) {
      return { ok: false, reason: 'failed', value: spaced(ask.typed), host: ask.host, detail: 'the store or the host service is not loaded' }
    }
    return offerChoice(ask, deps)
  },
})
