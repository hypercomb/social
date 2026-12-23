// revolucionstyle.com/wheel/flavour-tag.ts
//
// A FLAVOUR, SHOWN (W3-R16). Wherever a chosen flavour is shown (the phone's
// post page, the wall's cards and its filter, the flat page's flavour line)
// it is the one paper tag (decor/kit/parts/tag/tag-page.ts, R03): its
// leading corners cut, a hole punched at its leading end, its words in the
// loud ink in the reader's language, and its family's hue printed as the
// rule along its leading end. One reading of a stored flavour
// (flavor-data.ts `flavourOf`), one look: no page keeps flavour chips or
// flavour tags of its own.
//
// A page gives its root the tag's sheet once (`tagSheet` or `TAG_CSS`), then
// makes a tag here (`flavourTag`) or dresses one it built (`dressFlavourTag`).
// Every colour is the look's (`flavourHue`); every word is the wheel's.

import { TAG_NOTE_CLASS, TAG_WORDS_CLASS, dressTag } from '../decor/kit/parts/tag/tag-page.js'
import { MATERIAL_TINT, flavourHue, rem } from '../decor/look/journal-look.js'
import { PAPER_EDGE, lift } from '../decor/look/surfaces.js'
import { FLAVOR_CATEGORIES, TOTAL_FLAVORS, flavourOf, type FlavourRead } from './flavor-data.js'

/** The class every flavour tag wears beside the tag's own. */
export const FLAVOUR_TAG_CLASS = 'hc-flavour-tag'

/** How a flavour tag is made. */
export interface FlavourTagOptions {
  /** A `button` (pressed) or a plain `span` (shown). Default: a span. */
  readonly as?: 'button' | 'span'
  /** It stands up and wears the foil. */
  readonly chosen?: boolean
  /** A line under its words (how many chose it). */
  readonly note?: string
}

/** Dress an element a page made as a flavour's tag: the tag's look, the
 *  flavour's hue, its stored spelling and its id kept on it. Its words are
 *  the page's (`flavourTag` writes them). */
export function dressFlavourTag<E extends HTMLElement>(element: E, stored: string, chosen = false): E {
  const flavour = flavourOf(stored)
  element.classList.add(FLAVOUR_TAG_CLASS)
  element.dataset['stored'] = flavour.stored
  if (flavour.id) element.dataset['flavour'] = flavour.id
  else delete element.dataset['flavour']
  return dressTag(element, { words: flavour.label, mark: 'hole', cut: 'cut', chosen, ...(flavour.family ? { hue: flavour.family } : {}) }, { hueOf: flavourHue })
}

/** A stored flavour, as the tag it is shown as. */
export function flavourTag(document: Document, stored: string, options: FlavourTagOptions = {}): HTMLElement {
  const flavour: FlavourRead = flavourOf(stored)
  const element = document.createElement(options.as ?? 'span')
  if (element instanceof HTMLButtonElement) element.type = 'button'
  const words = document.createElement('span')
  words.className = TAG_WORDS_CLASS
  words.textContent = flavour.label
  element.append(words)
  if (options.note) {
    const note = document.createElement('span')
    note.className = TAG_NOTE_CLASS
    note.textContent = options.note
    element.append(note)
  }
  return dressFlavourTag(element, stored, !!options.chosen)
}

// ── the wheel, small ──────────────────────────────────────────────────

/** The rivet's brass: the look's. */
const BRASS = MATERIAL_TINT.brass

/** The class the wheel worn small wears. */
export const FLAVOUR_WHEEL_MARK_CLASS = 'hc-flavour-wheel-mark'

/**
 * The wheel, small: the way into it on a page that asks for flavour (the
 * phone's post page, the wall's filter), the same disc the wheel rises as,
 * worn as a button's face. Each family's share printed in its hue, round a
 * brass rivet, paper's edge round it and a brass bezel round that. Drawn in
 * its own style attribute, so it needs no sheet; it says nothing (its button
 * says what it does).
 */
export function flavourWheelMark(document: Document): HTMLElement {
  const mark = document.createElement('span')
  mark.className = FLAVOUR_WHEEL_MARK_CLASS
  mark.setAttribute('aria-hidden', 'true')
  const whole = Math.max(1, TOTAL_FLAVORS)
  let at = 0
  const stops = FLAVOR_CATEGORIES.map(family => {
    const from = (at / whole) * 360
    at += family.flavors.length
    return `${flavourHue(family.id)} ${from.toFixed(2)}deg ${((at / whole) * 360).toFixed(2)}deg`
  })
  mark.setAttribute('style', [
    'display:inline-block', 'flex:0 0 auto', 'width:var(--hc-flavour-mark,1.75rem)', 'height:var(--hc-flavour-mark,1.75rem)', 'border-radius:50%',
    `background:radial-gradient(circle at 47% 45%,${BRASS.bright} 0%,${BRASS.base} 11%,${BRASS.shade} 20%,transparent 21%),conic-gradient(${stops.join(',')})`,
    // A brass bezel round the paper, lit on its outer edge's shade: a thing to take hold of.
    `box-shadow:0 0 0 ${rem(0.125)} ${BRASS.base},0 0 0 ${rem(0.1875)} ${BRASS.shade},${PAPER_EDGE},${lift('contact')}`,
  ].join(';'))
  return mark
}
