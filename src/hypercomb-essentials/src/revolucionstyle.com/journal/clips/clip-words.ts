// revolucionstyle.com/journal/clips/clip-words.ts
//
// THE SENTENCES OF HOW A CLIP IS HELD AND HOW IT TRAVELS (D-55), said in the
// hive's language (words/words.json beside this file, gathered by
// journal/words/assemble-words.mjs), else in the English here: a sentence is
// never shown as its key, and the journal answers before its words arrive
// (journal/offer/journal-form.ts `offerWord`, the same rule).
//
// What each is for:
//   · journal.entries.newer      a row for an entry this build cannot read.
//   · journal.offer.left.*       after a publish, where media did not go.
//   · journal.offer.stayed.*     after a publish, where media could not go
//                                from this device at all.
//   · journal.sent.clip.room     when an entry with clips is shared with a room.
//
// The sheet that makes a clip and the player that shows one have their own
// words (decor/scene/pages/clips/words/, `journal.clips.`): a clip that was
// never sent (`journal.clips.unsent`) and one taken off a published entry
// (`journal.clips.off.posted`) are said there, once.

import { journalWord } from '../words/journal-words.js'

export const CLIP_WORDS_ENGLISH = Object.freeze({
  'journal.entries.newer': 'This one needs a newer version of the journal.',
  'journal.offer.left.one': 'A video or voice note did not go with it. Publish again to send it.',
  'journal.offer.left.other': '{count} videos or voice notes did not go with them. Publish again to send them.',
  'journal.offer.stayed.one': 'A picture, video or voice note stayed behind: it is too large to publish, or it is not on this device.',
  'journal.offer.stayed.other': '{count} pictures, videos or voice notes stayed behind: they are too large to publish, or they are not on this device.',
  'journal.sent.clip.room': 'Videos and voice notes are not sent to a room. Everything else is.',
})

export type ClipWordKey = keyof typeof CLIP_WORDS_ENGLISH

/** One of these sentences, in the hive's language where the journal's words are there, else in English. */
export function clipWord(key: ClipWordKey, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  if (said !== key) return said
  return CLIP_WORDS_ENGLISH[key].replace(/\{(\w+)\}/g, (hole, name: string) => params && name in params ? String(params[name]) : hole)
}

/** What a publish says of `count` videos or voice notes that did not go with it. */
export const clipsLeftSaid = (count: number): string =>
  clipWord(count === 1 ? 'journal.offer.left.one' : 'journal.offer.left.other', { count })

/** What is said where an entry with videos or voice notes is shared with a room. */
export const clipsRoomSaid = (): string => clipWord('journal.sent.clip.room')

/** What a publish says of `count` pictures, videos or voice notes that could not go from this device at all. */
export const clipsStayedSaid = (count: number): string =>
  clipWord(count === 1 ? 'journal.offer.stayed.one' : 'journal.offer.stayed.other', { count })
