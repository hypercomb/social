// revolucionstyle.com/decor/kit/parts/letters.ts
//
// A RUN OF WORDS AS THE LETTERS A READER SEES.
//
// Letter spacing is added once a letter, a line is shortened by whole
// letters, and a caret steps over one. "A letter" is what a reader takes for
// one character: a base with its marks, a conjunct, an emoji with its
// joiners. Counting code units instead splits every one of those.
//
// This is the one splitter. Line breaking (kit/text-layout.ts), the sheet's
// typesetting, the writing box, a slip's count and a card's width all ask
// here, so they agree on how long a run is.

const SEGMENTER = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined

/** Where there is no segmenter: a line end, or a character with the marks
 *  that follow it and anything joined to it by a zero-width joiner. */
const CLUSTER = /\r\n|(?:\P{M}|^\p{M})(?:\p{M}|\u200d\P{M}\p{M}*)*/gsu

/** The text as its letters, in order. Joined back, they are the text. */
export function letters(text: string): string[] {
  if (SEGMENTER) return Array.from(SEGMENTER.segment(text), part => part.segment)
  return text.match(CLUSTER) ?? []
}

/** How many letters a reader sees in a run. */
export const letterCount = (text: string): number => letters(text).length
