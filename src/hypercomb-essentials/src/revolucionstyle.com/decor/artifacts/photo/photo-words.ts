// revolucionstyle.com/decor/artifacts/photo/photo-words.ts
//
// THE PHOTO FRAME'S WORDS, AND NOTHING ELSE: what it is called, what a press
// does, what its empty, waiting and missing pictures say, which of the
// entry's pictures it shows ("2 of 3", pencilled on its mat), how each of its
// props reads ("walnut frame", "with a paper mat"), and what is said when a
// dropped picture is not kept (the refusals of kit/pictures.ts
// `holdPicture`, which come back as codes, not words). Its own fragment is
// words/words.json (CT8).
//
// Pure: no library, no page, no store. What a key says in the participant's
// language is handed in (the scene's `t`, kit/scene.ts).

import { en as ENGLISH } from './words/words.json'
import type { PictureRefusal } from '../../kit/pictures.js'
import type { PhotoMoulding, PhotoShape } from './photo-shape.js'

/** The keys the frame is named, explained and pressed by. */
export const PHOTO_KEYS = Object.freeze({
  label: 'journal.photo.label',
  short: 'journal.photo.short',
  hint: 'journal.photo.hint',
  look: 'journal.photo.act.look',
  next: 'journal.photo.act.next',
  choose: 'journal.photo.act.choose',
  count: 'journal.photo.count',
} as const)

/** What the picture in the frame is while there is no picture to show. */
export type PhotoWaiting = 'empty' | 'loading' | 'missing'

/** The key the frame's picture says while it waits: an invitation where the
 *  entry holds no picture, a quiet word while one is on its way, and where
 *  the hive does not hold it yet. */
export const photoWaitingKey = (waiting: PhotoWaiting): string => `journal.photo.${waiting}`

/** The key one value of one prop is said by: `journal.photo.moulding.walnut`,
 *  `journal.photo.mat.on`. */
export function photoChoiceKey(field: 'moulding', option: PhotoMoulding): string
export function photoChoiceKey(field: 'shape', option: PhotoShape): string
export function photoChoiceKey(field: 'mat', option: boolean): string
export function photoChoiceKey(field: 'moulding' | 'shape' | 'mat', option: string | boolean): string {
  return field === 'mat' ? `journal.photo.mat.${option ? 'on' : 'off'}` : `journal.photo.${field}.${String(option)}`
}

/** The key a refused picture is told by (kit/pictures.ts `PictureRefusal`). */
export const photoRefusalKey = (refusal: PictureRefusal): string => `journal.photo.refused.${refusal}`

/** A word of the journal by its key: the scene's `t`. It answers the key
 *  itself when nobody has the word. `{token}` is filled from `params`. */
export type PhotoSay = (key: string, params?: Record<string, string | number>) => string

/** The English of a key, from the frame's own fragment; the key where it has none. */
export const photoEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** `{token}` in `text` filled from `params`; a token it is not handed stays. */
const filled = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, token: string) => (Object.hasOwn(params, token) ? String(params[token]) : whole)) : text

/** A key in the participant's language: the scene's word where it has one,
 *  else the frame's own English, `{token}` filled from `params` either way.
 *  Never a bare key. */
export function photoWord(key: string, say?: PhotoSay, params?: Record<string, string | number>): string {
  let said: string | undefined
  try { said = say?.(key, params) } catch { said = undefined }
  return filled(typeof said === 'string' && said && said !== key ? said : photoEnglish(key), params)
}

/** Which of the entry's pictures the frame shows, as it is pencilled on the
 *  mat: "2 of 3". Counted from 1. */
export const photoCount = (at: number, count: number, say?: PhotoSay): string =>
  photoWord(PHOTO_KEYS.count, say, { at: at + 1, count })

/** How the frame is set, in words: its moulding, its mat, which way up. */
export function photoDescribed(props: { readonly moulding: PhotoMoulding; readonly mat: boolean; readonly shape: PhotoShape }, say?: PhotoSay): string {
  return [photoChoiceKey('moulding', props.moulding), photoChoiceKey('mat', props.mat), photoChoiceKey('shape', props.shape)]
    .map(key => photoWord(key, say))
    .join(', ')
}
