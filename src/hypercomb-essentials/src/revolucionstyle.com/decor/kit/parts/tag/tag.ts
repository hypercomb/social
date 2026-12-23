// revolucionstyle.com/decor/kit/parts/tag/tag.ts
//
// THE PAPER TAG, DESCRIBED ONCE (W3-R03; documentation/journal-traits-and-
// units.md, 3.1). A tag is a small slip of manila with one word or a short
// line on it: a flavour on the wheel's fan, a seal's name in the box, the
// answer a participant offers, the count on the sheaf's pin. Before this file
// there were seven private builds of it and no shared one. Now there is one
// description and two forms cut from it:
//
//   tag-page.ts   the page form: page elements, for the drawer, the wheel's
//                 fan, the flat page, the phone's post page and the offer
//   tag-paint.ts  the painted form: a picture for a flat quad in the room,
//                 for a seal, the sheaf's slip and (W3-R11) the humidor
//   tag-decor.ts  the trait: a tag standing on its own tile, by its word
//
// WHAT A TAG IS (its props, the same in both forms):
//
//   words    the word or short line it carries
//   note     a second line under it, smaller, as if pencilled
//   hue      a flavour family it is printed for (the wheel's), or none
//   mark     how it hangs: a punched `hole`, a brass `eyelet`, or `none`
//   chosen   whether it is chosen: it stands up and wears the gilt foil
//   cut      its free corners `cut` (die-cut) or `round`
//
// HOW IT LIES. Nothing laid by hand is square: a tag hangs at a small turn
// worked out from its words (kit/parts/lie.ts, `LIE.tag`), the same every
// time, for every reader.
//
// HOW ITS WORDS BREAK. A word is never set smaller than its tag's one size to
// make it fit: it is broken onto two lines at a space, or where a syllable
// opens in the scripts that hyphenate, or anywhere in the scripts that need
// no hyphen; what still does not fit is left whole (`tagLines`).
//
// No colour is written here; no word either.

import { LIE, lie } from '../lie.js'
import type { DecorPropsOf, DecorPropsSchema } from '../../decor.js'

/** How a tag hangs. */
export const TAG_MARKS = Object.freeze(['hole', 'eyelet', 'none'] as const)
export type TagMark = typeof TAG_MARKS[number]

/** Its free corners. */
export const TAG_CUTS = Object.freeze(['cut', 'round'] as const)
export type TagCut = typeof TAG_CUTS[number]

/** What a tag is, in both forms, and on its own tile. Typed fields only. */
export const TAG_SCHEMA = {
  words: { kind: 'text', default: '', max: 80, oneLine: true, cut: true },
  note: { kind: 'text', default: '', max: 80, oneLine: true, cut: true },
  hue: { kind: 'text', default: '', max: 40, oneLine: true, cut: true },
  mark: { kind: 'choice', default: 'hole', options: TAG_MARKS },
  chosen: { kind: 'flag', default: false },
  cut: { kind: 'choice', default: 'cut', options: TAG_CUTS },
} as const satisfies DecorPropsSchema

export type TagProps = DecorPropsOf<typeof TAG_SCHEMA>

/** A tag as a page or a painter is handed it: only `words` is needed. */
export type TagDescription = Pick<TagProps, 'words'> & Partial<Omit<TagProps, 'words'>>

/** The whole description, every field said. */
export const tagOf = (given: TagDescription): TagProps => ({
  words: given.words ?? '',
  note: given.note ?? '',
  hue: given.hue ?? '',
  mark: given.mark ?? 'hole',
  chosen: given.chosen ?? false,
  cut: given.cut ?? 'cut',
})

/** The small turn a tag hangs at, in degrees, from its words (between -4
 *  and 4): the same for the same words, every time. */
export const tagHang = (words: string): number => lie(words, LIE.tag).turn

// ── how its words break ───────────────────────────────────────────────

const VOWEL = /^[aeiouyàáâãäåæèéêëìíîïòóôõöøùúûüýÿœаеёиоуыэюяіїєαεηιουω]$/iu
/** Letters that close a syllable and never open one. */
const CLOSING = /^[ьъй]$/iu
/** What a syllable may open with, where a word is broken: one consonant, a
 *  consonant and l or r, or the clusters that are written for one sound. */
const OPENING = /^(?:[^aeiouyàáâãäåæèéêëìíîïòóôõöøùúûüýÿœаеёиоуыэюяіїєαεηιουω]|[bcfgkpv][lr]|[dt]r|[бвгкпф][лр]|[дт]р|s?ch|sch[lmnrw]|[stp]h)$/iu
/** Scripts that break a word with a hyphen, and scripts that break anywhere. */
const HYPHENATES = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}'’-]+$/u
const ANYWHERE = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}ー・]+$/u

/** Where a word of a script that hyphenates may be broken: before the
 *  consonants a syllable opens with (`Com-bus-tión`, `Har-mo-ni-za-ção`,
 *  `Kre-post'`), never inside the clusters written for one sound, never
 *  leaving fewer than two letters before the break or three after it. */
export function tagBreaks(word: string): readonly number[] {
  const letters = [...word.toLowerCase()]
  const vowel = (i: number): boolean => VOWEL.test(letters[i] ?? '')
  const breaks: number[] = []
  for (let i = 2; i <= letters.length - 3; i++) {
    if (vowel(i) || CLOSING.test(letters[i]!) || !/\p{L}/u.test(letters[i]!)) continue
    if (!letters.slice(0, i).some((_, k) => vowel(k))) continue
    let j = i
    while (j < letters.length && !vowel(j)) j++
    if (j >= letters.length) continue
    if (!OPENING.test(letters.slice(i, j).join(''))) continue
    // Not inside a cluster written for one sound, nor between a consonant
    // and the l or r it opens a syllable with (`Be-gleitung`, not `Beg-`).
    if (i > 0 && !vowel(i - 1) && j - i === 1 && OPENING.test(letters[i - 1]! + letters[i]!) && letters[i - 1] !== letters[i]) continue
    if (/^(?:[cs]h|ck|[tp]h|s?ch)$/.test(letters.slice(Math.max(0, i - 1), i + 1).join(''))) continue
    breaks.push(i)
  }
  return breaks
}

/**
 * Words in lines no wider than `room` (each line's width by `wide`): one line
 * if they fit; else two, at the space that leaves the two lines most alike,
 * where that fits; else one word broken in two where a syllable opens, with
 * a hyphen, in the scripts that write one (`tagBreaks`), or anywhere in the
 * scripts that need none, the words before it on the first line and those
 * after it on the second, the narrowest that fits; else the space's two
 * lines, a little wide. What cannot be made to fit is left as it is, on one
 * line: never cut, never smaller.
 */
export function tagLines(word: string, wide: (text: string) => number, room: number, most: 1 | 2 = 2): readonly string[] {
  const one = word.trim().replace(/\s+/g, ' ')
  if (!one || wide(one) <= room || most < 2) return [one]
  let best: readonly string[] | null = null
  let bestWide = Infinity
  for (const at of [...one.matchAll(/ /g)].map(m => m.index!)) {
    const two = [one.slice(0, at), one.slice(at + 1)]
    const w = Math.max(...two.map(wide))
    if (w < bestWide) { best = two; bestWide = w }
  }
  // Words apart keep whole: two lines at a space, where that fits.
  if (best && bestWide <= room) return best
  // Else one word broken where a syllable opens, with the words before it on
  // the first line and those after it on the second (ru `Покров-` / `ный
  // лист`, W3-12 F19), the narrowest that fits; where none fits, the space
  // still breaks it, a little wide, and a single word stays whole.
  const words = one.split(' ')
  let broken: readonly string[] | null = null
  let brokenWide = Infinity
  words.forEach((word, n) => {
    const letters = [...word]
    const halves = HYPHENATES.test(word)
      ? tagBreaks(word).map(i => [letters.slice(0, i).join('') + '-', letters.slice(i).join('')])
      : ANYWHERE.test(word)
        ? letters.slice(1).map((_, i) => [letters.slice(0, i + 1).join(''), letters.slice(i + 1).join('')])
        : []
    for (const [head, tail] of halves) {
      const two = [[...words.slice(0, n), head].join(' '), [tail, ...words.slice(n + 1)].join(' ')]
      const w = Math.max(...two.map(wide))
      if (w <= room && w < brokenWide) { broken = two; brokenWide = w }
    }
  })
  return broken ?? best ?? [one]
}
