// revolucionstyle.com/decor/settings/pick/setting-word.ts
//
// THE JOURNAL'S `setting` TRAIT, AS DATA: its word, the one field its tile
// keeps (which room), and the words it is said by.
//
// A journal stands in a room: the daylight desk, the evening lounge, or any
// other setting a module adds to the decoration registry (kit/decor.ts
// `addSetting`). Which one is the journal's own choice, kept on the tile that
// fills its `setting` trait as that tile's settings (W1-29,
// kit/settings/decor-settings.ts): a document `{ artifact: 'setting',
// props: { room } }` in the tile's `decor` slot. Two journals can stand in two
// rooms; a journal that keeps none stands in the daylight desk (D-1).
//
// The room is a word, never a fixed list: the registry is open, and a room a
// participant arranged and kept (W3-01) is one more word. So the field is
// text, and a word no registered room answers to opens the daylight desk.
//
// Pure: no library, no page, no store. The record below is what the settings
// reader reads and keeps against (its word and its schema); it is never
// drawn. What is drawn for the word is setting-pick-decor.ts, brought by the
// registry when the scene asks for it.

import type { DecorArtifact, DecorPropsSchema } from '../../kit/decor.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { DAYLIGHT_DESK_NAME, DESK_ARRANGEMENT_DEFAULT } from '../daylight-desk/daylight-desk.js'
import { en as ENGLISH } from './words/words.json'

/** The trait's word. */
export const SETTING_WORD = 'setting'

/** The room a journal stands in when its tile keeps none (D-1). */
export const SETTING_DEFAULT_ROOM = DAYLIGHT_DESK_NAME

/** What the tile keeps: the word of the room (a room's word is a tile's
 *  word, a setting's `name`, so it is short); which of the room's
 *  arrangements it is laid in, where the room keeps more than one (the
 *  daylight desk: `composed`, jwize's composition, and `set-out`, the full
 *  desk; a word the room has no arrangement for opens its own default); and
 *  what a hand set out of its holders, the words of the things, apart by
 *  spaces, read and kept by the room's layout (scene/seams/layout.ts). One
 *  document, so choosing a room keeps what was set out and setting a thing
 *  out keeps the room. */
export const SETTING_SCHEMA = {
  room: { kind: 'text', default: SETTING_DEFAULT_ROOM, max: 64 },
  arrangement: { kind: 'text', default: DESK_ARRANGEMENT_DEFAULT, max: 32 },
  out: { kind: 'text', default: '', max: 480, oneLine: true },
} as const satisfies DecorPropsSchema

export type SettingSchema = typeof SETTING_SCHEMA

/** The effect a press on the room card sends: "let me choose the room". It is
 *  sent transiently, so a scene that comes up later never hears an old press. */
export const SETTING_CHOOSE = 'journal:setting:choose'

/** The keys the trait and its chooser are said by (words/words.json). */
export const SETTING_KEYS = Object.freeze({
  /** What the room card is called. */
  label: 'journal.setting-pick.label',
  /** What a press on it does. */
  hint: 'journal.setting-pick.hint',
  /** Its one act, for the keys and assistive tools. */
  choose: 'journal.setting-pick.choose',
  /** The chooser's question. */
  title: 'journal.setting-pick.title',
  /** The chooser, for assistive tools. */
  ask: 'journal.setting-pick.ask',
  /** Said once the room is chosen. */
  chosen: 'journal.setting-pick.chosen',
} as const)

/** The English of a key, from this package's own fragment; the key where it
 *  has none. */
export const settingEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** Fill `{token}`s. */
const filled = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{([A-Za-z0-9_]+)\}/g, (all, token: string) => (token in params ? String(params[token]) : all)) : text

/** A key in the participant's language: the journal's word where it has one,
 *  else this package's own English. */
export function settingWord(key: string, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  return said && said !== key ? said : filled(settingEnglish(key), params)
}

/**
 * The trait as the settings reader sees it: the word and what its tile keeps.
 * It is read and kept against, and never made: the room card that is drawn
 * for the word is its own module (setting-pick-decor.ts), brought by the
 * registry.
 */
export const SETTING_RECORD: DecorArtifact<SettingSchema> = Object.freeze({
  name: SETTING_WORD,
  label: settingEnglish(SETTING_KEYS.label),
  labelKey: SETTING_KEYS.label,
  hint: settingEnglish(SETTING_KEYS.hint),
  hintKey: SETTING_KEYS.hint,
  role: 'prop',
  schema: SETTING_SCHEMA,
  make: () => { throw new Error('[setting] the trait\'s record is read and kept, never drawn: the room card is brought by the registry') },
})
