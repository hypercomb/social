// revolucionstyle.com/decor/artifacts/glass/glass-words.ts
//
// THE GLASS'S WORDS AND ITS ANSWERS: what it is called, what a press does,
// the word its line on the page opens with, and what it offers to be
// decided as (CT6).
//
// WHAT IT OFFERS is a STARTER LIST, the data resource beside it
// (`pairing-starter.json`): what is had with a cigar, with stable ids in the
// order they are offered and their families, carrying no display text. Each
// reads by its catalog label (`journal.choice.pairing.<id>`, in this
// directory's fragment), in the hive's language, and the entry keeps the id.
// The answers open through the choices seam (scene/seams/choices.ts), which
// also deals the tiles under the glass's own tile and what people offered;
// nothing here draws, lists or chooses. The ids are those the moment list
// gives the same drinks (experience/moment-starter.json), so the two read
// alike across entries; the list is the pairing's own because an aspect's
// answers are kept under its own word.
//
// WHAT THE ENTRY SAYS. The glass shows what the entry holds under its word,
// as the cigar shows the cigar chosen: the last answer, read as a starter
// value (its id, or a spelling of it), or as a label in the language the
// page was written in. Words of the participant's own that are no drink the
// glass knows leave it as its tile sets it.
//
// Pure: no library, no page, no store.

import type { DecorAspect, DecorChoice, DecorValue } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { choiceGroupKey, choiceLabelKey, starterListOf, starterValueOf, type StarterList } from '../../../journal/choices/choice-list.js'
import { foldValue } from '../../../cigar/cigar-words.js'
import STARTER from './pairing-starter.json'
import { en as ENGLISH } from './words/words.json'

/** The word the glass is asked for by: the aspect it tells the page. */
export const GLASS_NAME = 'pairing'

/** The keys the glass is named and explained by. */
export const GLASS_KEYS = Object.freeze({
  label: 'journal.glass.label',
  hint: 'journal.glass.hint',
  part: 'journal.glass.part',
  pour: 'journal.glass.pour',
} as const)

/** A word of the journal by its key: the scene's `t`. It answers the key
 *  itself when nobody has the word. */
export type GlassSay = (key: string) => string

/** The English of a key, from the glass's own fragment; the key where it has none. */
export const glassEnglish = (key: string): string => (ENGLISH as Readonly<Record<string, string>>)[key] ?? key

/** A key in the participant's language: the scene's word where it has one,
 *  then the journal's, else the glass's own English. Never a bare key. */
export function glassWord(key: string, say?: GlassSay): string {
  const told = say?.(key)
  if (told && told !== key) return told
  const said = journalWord(key)
  return said && said !== key ? said : glassEnglish(key)
}

/** The keys this fragment carries, in its order. */
export const GLASS_WORD_KEYS: readonly string[] = Object.freeze(Object.keys(ENGLISH))

// ── what it offers ────────────────────────────────────────────────────

/** The pairing's starter list, checked; it throws when the resource is not one. */
export function pairingStarter(raw: unknown = STARTER): StarterList {
  const list = starterListOf(raw, GLASS_NAME)
  if (!list) throw new Error('the glass\'s starter list is not a sound choice list')
  return list
}

/** The list the glass ships, read once. */
export const PAIRING_STARTER: StarterList = pairingStarter()

/** The answers a starter list offers, as the choices seam takes them: each
 *  by its catalog label in the hive's language, with its id and its family. */
export function pairingAnswers(list: StarterList = PAIRING_STARTER, say?: GlassSay): DecorChoice[] {
  return list.values.map(value => ({
    label: glassWord(choiceLabelKey(list.word, value.id), say),
    id: value.id,
    ...(value.group ? { group: glassWord(choiceGroupKey(list.word, value.group), say) } : {}),
  }))
}

/** The glass's aspect: the line `Pairing: …`, decided among the list's
 *  answers, read when it is pressed or set down, so the labels are in
 *  whatever language the hive speaks then. */
export const GLASS_ASPECT: DecorAspect = Object.freeze({
  part: glassEnglish(GLASS_KEYS.part),
  partKey: GLASS_KEYS.part,
  choices: (): readonly DecorChoice[] => pairingAnswers(),
})

// ── what the entry says ───────────────────────────────────────────────

/** The id of the answer a text is, if it is one of the list's: its id, a
 *  spelling of it, or its label in this language or in English. */
export function pairingOf(text: unknown, list: StarterList = PAIRING_STARTER, say?: GlassSay): string | undefined {
  const value = starterValueOf(list, text)
  if (value) return value.id
  const fold = foldValue(text)
  if (!fold) return undefined
  for (const each of list.values) {
    const key = choiceLabelKey(list.word, each.id)
    if (foldValue(glassWord(key, say)) === fold || foldValue(glassEnglish(key)) === fold) return each.id
  }
  return undefined
}

/** The last answer held under the word, as the id of an answer the list has. */
export function pairingHeld(values: readonly DecorValue[], list: StarterList = PAIRING_STARTER, say?: GlassSay): string | undefined {
  for (let i = values.length - 1; i >= 0; i--) {
    const value = values[i]
    if (typeof value !== 'string' || !value) continue
    return pairingOf(value, list, say)
  }
  return undefined
}

/**
 * Follow what the entry holds under the glass's word. `show` is called with
 * the drink it names now (or undefined), at once, and again whenever that
 * changes. Answers the way to stop following. Without a scene, or one that
 * lends no draft, there is nothing to follow and nothing is called.
 */
export function followPairing(scene: DecorScene | undefined, show: (drink: string | undefined) => void): () => void {
  const draft = scene?.draft
  if (!draft) return () => {}
  const say = (key: string): string => (typeof scene?.t === 'function' ? scene.t(key) : key)
  let last: string | undefined
  let gone = false
  const tell = (): void => {
    if (gone) return
    let held: readonly DecorValue[] = []
    try { held = draft.read(GLASS_NAME) } catch { held = [] }
    const drink = pairingHeld(held, PAIRING_STARTER, say)
    if (drink === last) return
    last = drink
    show(drink)
  }
  // Told at once only when the entry names one; otherwise the tile's own stands.
  try {
    const now = pairingHeld(draft.read(GLASS_NAME), PAIRING_STARTER, say)
    if (now !== undefined) { last = now; show(now) }
  } catch { /* a draft that cannot be read says nothing */ }
  let stop: () => void = () => {}
  try { stop = draft.watch(word => { if (word === GLASS_NAME) tell() }) } catch { stop = () => {} }
  return () => {
    if (gone) return
    gone = true
    try { stop() } catch { /* already stopped */ }
  }
}
