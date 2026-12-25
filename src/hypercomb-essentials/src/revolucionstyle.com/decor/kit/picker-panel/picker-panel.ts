// revolucionstyle.com/decor/kit/picker-panel/picker-panel.ts
//
// THE PICKER PANEL: the one surface every picker opens in.
//
// A DRAWER DRAWN OUT OF THE THING PRESSED. It is a shallow wooden tray, the
// kind a humidor keeps its cards in: a walnut-and-honey rim, a felt-lined well,
// a brass pull on its front lip, and a paper label pinned inside with the
// question written on it. Pressed or set down, a seal draws the drawer out of
// itself: the tray grows from the point that was pressed, its well slides
// open, and the answers are dealt into it as cards, one after another, from
// its back edge. The thing pressed stays in sight at the drawer's leading
// edge: the drawer stands beside it, on the side with room, never over it.
// The seals open it through the choices seam (scene/seams/choices.ts); a
// picker that comes later opens the same drawer, so every picker is handled
// the same way.
//
// THINGS YOU HANDLE, NOT A FORM (art direction, "Rich interaction, not work
// UX"). Every answer is the journal's one paper card (kit/parts/card/card.ts),
// nothing printed round it: its edge is the paper's own, lit at the upper
// left where the window is and showing its thickness at the lower right, with
// a soft shadow under it. A family is a small hand dealt onto the felt, each
// card lying over a part of the one before it at a turn of its own (the same
// turn every time, from its identity), the family's name pencilled on the
// felt above it. Under the pointer a card is picked up: it straightens, rises
// toward the eye and tips toward the pointer, its shadow longer; pressed, it
// sits down. Chosen, a copy of it flies to the sheet in an arc while the card
// itself is pressed into the felt, a gilt frame printed on it and a wax tick
// on its corner. The card is the card's; the drawer only deals it: the hand
// it lies in, the order it comes in, the copy that flies. An answer that
// carries a picture is dealt with a window onto it (`PickerItem.picture`),
// and a caller may dress each card as it is dealt (`PickerAsk.dress`).
// Suggestions are the cards laid nearest, first in the drawer and laid apart,
// each with where it came from pencilled on it like a note. With reduced
// motion nothing travels, rises or tips: every change is a fade at the state
// time, a lift is its shadow alone, and the cards lie as they were dealt.
//
// WRITING IS A BLANK CARD. Beside the label lies a blank ruled card with a
// pen nib on it: "write your own". Pressed (or at any letter typed anywhere in
// the drawer) it becomes the card you write on, in the hand, and what is
// written searches the cards and, where a picker takes them, is offered as an
// answer of its own. Left empty, it is a blank card again. Search stays: type
// at any time.
//
// NEVER A FLAVOUR. Flavours are chosen only in the flavour wheel
// (wheel/flavor-wheel.drone.ts and its service). The choices seam hands the
// flavour aspect to the wheel; should it reach the drawer anyway (no wheel
// listening), the seam says the list is the wheel's (`wheel`) and none of its
// flavours is laid in it. Which list is the wheel's is the caller's to say,
// never guessed from what the list holds.
//
// KEYBOARD FIRST. It opens with the first card focused (where the pointer is
// coarse, the drawer itself, so nothing is lit before a finger chooses). The
// arrow keys, Home and End move among the cards; Enter or Space chooses; a
// letter opens the blank card with that letter written on it; Down from it
// goes back into the cards and Up from the first card goes back up. Enter in
// the writing chooses the card it names, else the first it finds, else the
// words as written, and never while an input method is still composing.
// Escape belongs to the scene (it closes the drawer and gives the focus
// back). While the drawer is out the hive's own shortcuts are held
// (`keymap:suppress`), so a key meant for it never moves, removes or opens
// anything behind it.
//
// TOUCH. Every card and control is at least 2.75rem each way. A press
// chooses; a press anywhere outside the drawer is "that will do" (`away`),
// and so is a tap on its brass pull: the drawer is pushed in by its pull.
//
// VALUES (CT6). An answer keeps its starter id when it has one; words written
// are offered as an answer of their own unless they already name one, in
// which case they ARE that one (picker-match.ts). An answer once chosen shows
// its tick and stays chosen.
//
// LOOK. Every colour is a role of the look (look/journal-look.ts), read
// through the scene's CSS variables with the daylight value behind each one
// for a host that sets none, or a material's own tint from the look (the
// drawer's wood, its brass), laid in the look's recipes (look/surfaces.ts:
// its wood grain, its brass, its paper, its ruled card). No colour is written
// here.
//
// Framework-free DOM, drawn with depth: no second WebGL context, every word a
// word the page holds. Registers nothing; the caller holds what it opens.

import { EffectBus } from '@hypercomb/core'
import {
  EASE, MATERIAL_TINT, MOTION, RADIUS, SMALLEST_TEXT_REM, SPACE, TOUCH_MIN_REM, TYPE, easeCss, fontOf,
} from '../../look/journal-look.js'
import {
  BRASS_BAR, BRASS_HEAD, PAPER_EDGE, len as r, lift, ruled, role, shade, woodGrain,
} from '../../look/surfaces.js'
import { veil } from '../parts/colour-mix.js'
import {
  CARD_CHOSEN, CARD_CLASS, CARD_FRAME_CHOSEN, CARD_GROW, CARD_LIES, CARD_NOTE, CARD_PAPER, CARD_RISE, CARD_TIPPED,
  ON_PAPER, cardRing as ring, cardSheet, makeCard,
} from '../parts/card/card.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import {
  enterChoice, finds, itemKey, offersTyped, saidKey, typedText, wheelFlavour, type PickerItem,
} from './picker-match.js'
import { answerRuler, type AnswerRuler, type RulerStop } from './answer-ruler.js'
import FRAGMENT from './words/words.json'

export type { PickerItem } from './picker-match.js'

/** What the panel is asked to offer. */
export interface PickerAsk<T extends PickerItem = PickerItem> {
  /** The surface it comes up on. It is laid over it, absolutely placed. */
  readonly host: HTMLElement
  /** The question, as its title. */
  readonly title: string
  /** What it is called, for assistive tools. Left out, the title. */
  readonly label?: string
  /** The answers, in the order offered. Runs of one `group` are one family. */
  readonly items: readonly T[]
  /** A row offered ahead of the answers while nothing is searched. */
  readonly suggestions?: readonly T[]
  /** What is already said: labels, ids or typed words. Each answer they name
   *  comes up chosen. */
  readonly chosen?: readonly string[]
  /** One decision only (a name), so the answers are not a multiple choice. */
  readonly one?: boolean
  /** Whether words typed may be the answer. Left out, they may. */
  readonly typed?: boolean
  /** The caller says these answers are the flavour wheel's (the flavour
   *  aspect, with no wheel to hand it to): none of the wheel's flavours is
   *  dealt, only the participant's own words. Left out, every answer is. */
  readonly wheel?: boolean
  /** Extra class names for the panel's parts: `<name>` on the panel,
   *  `<name>-title`, `<name>-group` on a family's heading and `<name>-row` on
   *  a family's answers. Lets a caller (or its specs) address them. */
  readonly name?: string
  /** An answer was chosen: one offered, or (`typed`) the words as typed. */
  chose(item: T | PickerItem, how: { readonly typed: boolean }): void
  /** An answer already chosen was pressed again: it is let go of. Left out,
   *  an answer once chosen stays chosen. */
  unchose?(item: T | PickerItem): void
  /** The stops an answer comes in, from the least to the most, and which of
   *  them it stands at; null for one that comes in none. While it is chosen
   *  they lie under it as a ruler (answer-ruler.ts), and are never offered as
   *  answers. */
  tuning?(item: T | PickerItem): { readonly stops: readonly RulerStop[]; readonly at: number } | null
  /** Its ruler was moved. `settled`: let go of there. */
  tuned?(item: T | PickerItem, stop: RulerStop, settled: boolean): void
  /** A press outside the panel: "that will do". */
  away(): void
  /** A row of the caller's own, laid at the back of the drawer under the
   *  blank card, ahead of the answers: something chosen another way than
   *  among them (a picture of the thing itself). The caller makes it, hears
   *  it and lets go of it; the drawer only gives it its place. */
  readonly ahead?: HTMLElement
  /** Each answer's card, as it is dealt, for a caller that dresses its cards
   *  further (a room's colours under its window). The card is the answer's
   *  own: the caller never finds it by its words. */
  dress?(item: T, card: HTMLButtonElement): void
}

/** A panel that is up. */
export interface PickerPanel {
  readonly element: HTMLElement
  /** Whether it is still up. */
  readonly open: boolean
  /** Search as if these words were typed. */
  search(text: string): void
  /** Take it down. The focus goes back to where it was, if it was inside. */
  close(): void
}

/** Where a panel comes up: beside a thing on the surface, level with a point. */
export interface PickerPlace {
  /** The thing it decides for, centred at `x` (and `y`, when known) and this
   *  wide. A chosen answer flies toward its middle. */
  readonly beside?: { readonly x: number; readonly y?: number; readonly width: number } | undefined
  /** Where the participant was, on the surface: the drawer is drawn out of
   *  it. When it was a thing pressed, its spot: centred there and `width`
   *  wide, and the drawer stands beside it, never over it. */
  readonly at?: { readonly x: number; readonly y: number; readonly width?: number } | null
}

/** Room kept between the panel and the surface's edges, and between it and
 *  what it stands beside, in CSS pixels (the surface is measured in them). */
const MARGIN = 8
const GAP = 12
/** The narrowest a drawer is drawn beside the thing pressed, in rem. With
 *  less room on either side of it, the drawer comes up as it would for a
 *  point. */
const NARROWEST = 17

/** Where a chosen answer flies, for each panel put in its place. */
const TOWARD = new WeakMap<HTMLElement, { readonly x: number; readonly y: number }>()

/** What keeps each panel on its surface once it is put in its place. */
const KEEPING = new WeakMap<HTMLElement, ResizeObserver>()

/** Stop keeping a panel on its surface: it is down, or put in place again. */
const letGo = (panel: HTMLElement): void => {
  KEEPING.get(panel)?.disconnect()
  KEEPING.delete(panel)
}

/**
 * Keep a panel on its surface as its size changes after it is put in place:
 * its words' own faces arriving after it was measured (the first drawer on a
 * cold page grows when they do), a card of the participant's own words laid
 * in, the surface turned or narrowed. It only ever comes back in, up or
 * toward the start edge, never away from where it was put.
 */
function keepInside(panel: HTMLElement, host: HTMLElement): void {
  letGo(panel)
  if (typeof ResizeObserver !== 'function') return
  const keep = new ResizeObserver(() => {
    if (!panel.isConnected) { letGo(panel); return }
    const lowest = Math.max(MARGIN, host.clientHeight - panel.offsetHeight - MARGIN)
    const furthest = Math.max(MARGIN, Math.round(host.clientWidth - panel.offsetWidth - MARGIN))
    if (parseFloat(panel.style.top) > lowest) panel.style.top = `${lowest}px`
    if (parseFloat(panel.style.left) > furthest) panel.style.left = `${furthest}px`
  })
  keep.observe(panel)
  KEEPING.set(panel, keep)
}

/**
 * Put a panel up where it belongs: beside the thing it decides for, not over
 * it, so the line can be watched as it fills; with no room beside it, kept to
 * the surface's right edge. Level with where the participant was. Never off
 * the surface. It is drawn out of the point pressed, and a chosen answer flies
 * toward the middle of the thing beside it.
 *
 * Drawn out of a thing pressed (a seal: `at` carries its width), the drawer
 * keeps that thing in sight at its leading edge: it stands just past the
 * thing, on the side away from the page where there is room, else on the
 * other side, drawn narrower if it must, never narrower than `NARROWEST`.
 */
export function placePickerPanel(panel: HTMLElement, host: HTMLElement, place: PickerPlace): void {
  const room = host.clientWidth
  panel.style.removeProperty('width')
  let wide = panel.offsetWidth
  const at = place.at ?? null
  const page = place.beside ? place.beside.x + place.beside.width / 2 + GAP : 0
  let x = Math.max(MARGIN, Math.min(room - wide - MARGIN, place.beside ? page : room))
  const thing = at && typeof at.width === 'number' && at.width > 0 ? at.width : 0
  if (at && thing) {
    const after = Math.max(page, at.x + thing / 2 + GAP)
    const before = at.x - thing / 2 - GAP
    const least = Math.min(wide, NARROWEST * remPixels())
    const right = room - MARGIN - after, left = before - MARGIN
    const fit = (space: number): number => Math.round(Math.min(wide, space))
    if (right >= least) {
      if (right < wide) panel.style.width = `${(wide = fit(right))}px`
      x = after
    } else if (left >= least) {
      if (left < wide) panel.style.width = `${(wide = fit(left))}px`
      x = before - wide
    }
  }
  const tall = panel.offsetHeight
  const y = Math.max(MARGIN, Math.min(host.clientHeight - tall - MARGIN, (at?.y ?? host.clientHeight / 2) - tall / 2))
  panel.style.left = `${Math.round(x)}px`
  panel.style.top = `${y}px`
  // The point it is drawn out of, in its own terms: where the press was, else
  // its near edge, the side the page is on.
  const from = place.at ? { x: place.at.x - x, y: place.at.y - y } : { x: 0, y: tall / 2 }
  panel.style.setProperty('--hc-picker-origin', `${Math.round(from.x)}px ${Math.round(from.y)}px`)
  if (place.beside) TOWARD.set(panel, { x: place.beside.x, y: place.beside.y ?? place.at?.y ?? y + tall / 2 })
  else TOWARD.delete(panel)
  keepInside(panel, host)
}

// How a card lies in the drawer is the card's (kit/parts/lie.ts, `LIE.hand`):
// a turn and a nudge from its identity, so the same answer lies the same way
// every time it is dealt, for every reader, none of them straight.

// ── words ─────────────────────────────────────────────────────────────

/** This package's own English, for a hive whose words do not carry the key
 *  yet (a shell older than the package, a page with no language service). */
const ENGLISH = (FRAGMENT as { readonly en: Readonly<Record<string, string>> }).en

/** The journal's word for a key; this package's English when nobody knows it. */
const word = (key: string, params?: Record<string, string | number>): string => {
  const said = journalWord(key, params)
  if (said !== key) return said
  const english = ENGLISH[key] ?? key
  return params ? english.replace(/\{(\w+)\}/g, (whole, token: string) => (token in params ? String(params[token]) : whole)) : english
}

const WORDS = {
  search: () => word('journal.picker.search'),
  searchHint: (typed: boolean) => word(typed ? 'journal.picker.search-hint' : 'journal.picker.search'),
  write: (typed: boolean) => word(typed ? 'journal.picker.write' : 'journal.picker.search'),
  suggested: () => word('journal.picker.suggested'),
  typed: (text: string) => word('journal.picker.typed', { text }),
  yours: () => word('journal.picker.yours'),
  noMatch: (text: string) => word('journal.picker.no-match', { text }),
  empty: (typed: boolean) => word(typed ? 'journal.picker.empty' : 'journal.picker.empty-closed'),
  matches: (count: number) => word(count === 1 ? 'journal.picker.matches.one' : 'journal.picker.matches.other', { count }),
  keys: () => word('journal.picker.keys'),
}

/**
 * Whether a click on the drawer is the one the browser makes for the press
 * that opened it (a finger's tap on the thing under the drawer, before the
 * drawer was out): from a pointer (a click the keys make carries no count),
 * made by the browser, with no press begun inside the drawer since it opened.
 * Such a click chooses nothing and turns no card.
 */
export function openingClick(pressedInside: boolean, click: { readonly isTrusted: boolean; readonly detail: number }): boolean {
  return !pressedInside && click.isTrusted && click.detail > 0
}

// ── the panel ─────────────────────────────────────────────────────────

let made = 0

const asks = (query: string): boolean => typeof matchMedia === 'function' && !!matchMedia(query)?.matches

/** A pointer that cannot hover with precision: a finger. */
const coarse = (): boolean => asks('(pointer: coarse)')

/** The participant asked for less motion. */
const reduced = (): boolean => asks('(prefers-reduced-motion: reduce)')

/** How many cards are dealt one after another before the rest come at once. */
const DEALT = 12

/** How high a chosen card is carried on its way to the sheet, in rem. */
const ARC = SPACE.xxl
/** How long a chosen card is carried to the sheet: the step into depth, and
 *  its settling where it was put. */
const FLIGHT = MOTION.depth + MOTION.settle

/** One answer on show, with where it stands. */
interface Shown<T> {
  readonly item: T | PickerItem
  readonly key: string
  readonly button: HTMLButtonElement
  /** A suggestion: shown only while nothing is searched. */
  readonly suggested: boolean
}

/** Open the panel on its host. Place it with `placePickerPanel`. */
export function openPickerPanel<T extends PickerItem>(ask: PickerAsk<T>): PickerPanel {
  const { host } = ask
  const typedAllowed = ask.typed !== false
  const id = `hc-journal-picker-${++made}`
  const extra = (part: string): string => (ask.name ? ` ${ask.name}${part}` : '')
  pickerSheet(host)

  // The wheel's flavours are never dealt here (see the head of this file).
  const wheel = ask.wheel === true
  if (wheel) console.warn('[picker-panel] flavours are chosen in the flavour wheel; the drawer deals none of them')
  const items = wheel ? ask.items.filter(item => !wheelFlavour(item)) : ask.items
  const suggestions = wheel ? (ask.suggestions ?? []).filter(item => !wheelFlavour(item)) : (ask.suggestions ?? [])

  const panel = document.createElement('div')
  panel.className = `hc-journal-picker${extra('')}`
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', ask.label ?? ask.title)
  panel.setAttribute('aria-describedby', `${id}-keys`)
  panel.tabIndex = -1

  // The back of the drawer: the label with the question, and the blank card.
  const head = document.createElement('div')
  head.className = 'hc-journal-picker-head'
  const title = document.createElement('div')
  title.className = `hc-journal-picker-title${extra('-title')}`
  title.id = `${id}-title`
  title.textContent = ask.title
  head.appendChild(title)

  // The blank card: "write your own". A letter typed anywhere turns it too.
  const write = document.createElement('button')
  write.type = 'button'
  write.className = 'hc-journal-picker-write'
  write.textContent = WORDS.write(typedAllowed)
  write.setAttribute('aria-controls', `${id}-search`)
  write.setAttribute('aria-expanded', 'false')
  head.appendChild(write)

  // The card written on: the blank card once it is turned.
  const field = document.createElement('input')
  field.type = 'search'
  field.id = `${id}-search`
  field.className = 'hc-journal-picker-search'
  field.hidden = true
  field.setAttribute('aria-label', WORDS.search())
  field.placeholder = WORDS.searchHint(typedAllowed)
  field.autocomplete = 'off'
  field.spellcheck = false
  field.setAttribute('enterkeyhint', 'done')
  field.setAttribute('aria-controls', `${id}-list`)
  head.appendChild(field)
  if (ask.ahead) {
    ask.ahead.classList.add('hc-journal-picker-ahead')
    head.appendChild(ask.ahead)
  }
  panel.appendChild(head)

  // The felt-lined well the cards are dealt into.
  const list = document.createElement('div')
  list.className = 'hc-journal-picker-list'
  list.id = `${id}-list`
  list.setAttribute('role', 'listbox')
  list.setAttribute('aria-labelledby', title.id)
  if (!ask.one) list.setAttribute('aria-multiselectable', 'true')
  panel.appendChild(list)

  const note = document.createElement('p')
  note.className = 'hc-journal-picker-empty'
  note.hidden = true
  list.appendChild(note)

  // The drawer's front lip, with its brass pull. Wood, not words.
  const pull = document.createElement('div')
  pull.className = 'hc-journal-picker-pull'
  pull.setAttribute('aria-hidden', 'true')
  panel.appendChild(pull)

  const keys = document.createElement('div')
  keys.className = 'hc-journal-picker-quiet'
  keys.id = `${id}-keys`
  keys.textContent = WORDS.keys()
  panel.appendChild(keys)
  const status = document.createElement('div')
  status.className = 'hc-journal-picker-quiet'
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  panel.appendChild(status)

  const shown: Shown<T>[] = []
  const chosen = new Set((ask.chosen ?? []).map(saidKey).filter(Boolean))
  /** The answer Tab lands on in the list, and the arrows move from. */
  let current: HTMLButtonElement | null = null
  let open = true
  let headings = 0

  const section = (heading: string | undefined, headingClass: string, rowClass: string, sectionClass = ''): HTMLElement => {
    const group = document.createElement('div')
    group.className = `hc-journal-picker-section${sectionClass}`
    group.setAttribute('role', 'group')
    if (heading) {
      const label = document.createElement('div')
      label.className = `hc-journal-picker-heading${headingClass}`
      label.id = `${id}-h${++headings}`
      label.textContent = heading
      group.setAttribute('aria-labelledby', label.id)
      group.appendChild(label)
    }
    const row = document.createElement('div')
    row.className = `hc-journal-picker-row${rowClass}`
    group.appendChild(row)
    list.appendChild(group)
    return row
  }

  const button = (item: T | PickerItem, typed: boolean): HTMLButtonElement => {
    // The journal's card, lying as it always lies (by its identity), dealt
    // after the cards before it.
    const answer = makeCard({
      title: item.label,
      note: item.note,
      picture: item.picture,
      lie: itemKey(item) || item.label,
      className: 'hc-journal-picker-option',
      noteClass: 'hc-journal-picker-note',
    }).face
    answer.setAttribute('role', 'option')
    answer.tabIndex = -1
    answer.style.setProperty('--hc-deal', String(Math.min(shown.length, DEALT)))
    answer.addEventListener('click', () => choose(item, answer, typed))
    answer.addEventListener('focus', () => roam(answer))
    ask.dress?.(item as T, answer)
    return answer
  }

  const add = (item: T | PickerItem, row: HTMLElement, suggested: boolean): Shown<T> => {
    const one: Shown<T> = { item, key: itemKey(item), button: button(item, false), suggested }
    row.appendChild(one.button)
    shown.push(one)
    return one
  }

  // The suggestions, laid nearest; then the answers family by family. A
  // family is a run of answers behind one tab; answers with none sit in a
  // run of their own.
  if (suggestions.length) {
    const row = section(WORDS.suggested(), '', ' hc-journal-picker-suggested', ' hc-journal-picker-nearest')
    for (const item of suggestions) add(item, row, true)
  }
  let family: string | undefined
  let row: HTMLElement | null = null
  for (const item of items) {
    if (!row || item.group !== family) {
      family = item.group
      row = section(family, extra('-group'), extra('-row'))
    }
    add(item, row, false)
  }

  // The words written, offered as an answer of their own, made only while
  // they are; and every written answer chosen, kept in a run of its own.
  let typedRow: HTMLElement | null = null
  let typedButton: HTMLButtonElement | null = null
  let yoursRow: HTMLElement | null = null

  /** Said already: by its identity, or by its words (a page written before
   *  this build holds the words, not the id). */
  const said = (one: Shown<T>): boolean => chosen.has(one.key) || chosen.has(saidKey(one.item.label))
  /** Chosen: it, and every answer on show that is it by its id or its words
   *  (a suggestion carrying only the words of an answer with an id). */
  const mark = (item: PickerItem): void => {
    const keys = [itemKey(item), saidKey(item.label)].filter(Boolean)
    for (const key of keys) chosen.add(key)
    for (const one of shown) if (keys.includes(one.key) || keys.includes(saidKey(one.item.label))) paint(one.button, true)
  }
  const unmark = (item: PickerItem): void => {
    const keys = [itemKey(item), saidKey(item.label)].filter(Boolean)
    for (const key of keys) chosen.delete(key)
    for (const one of shown) if (keys.includes(one.key) || keys.includes(saidKey(one.item.label))) paint(one.button, false)
  }
  const paint = (answer: HTMLButtonElement, on: boolean): void => {
    answer.setAttribute('aria-selected', on ? 'true' : 'false')
    answer.classList.toggle(CARD_CHOSEN, on)
    rule(answer, on)
  }
  /** The ruler under each answer that has one, while it is chosen. */
  const rulers = new Map<HTMLButtonElement, AnswerRuler>()
  function rule(answer: HTMLButtonElement, on: boolean): void {
    const one = shown.find(each => each.button === answer)
    if (!one || one.suggested || !ask.tuning) return
    if (!on) { rulers.get(answer)?.node.remove(); rulers.delete(answer); return }
    if (rulers.has(answer)) return
    const tuning = ask.tuning(one.item)
    if (!tuning || tuning.stops.length < 2) return
    const ruler = answerRuler({
      host, called: one.item.label, ...tuning,
      moving: stop => { if (open) ask.tuned?.(one.item, stop, false) },
      settled: stop => { if (open) ask.tuned?.(one.item, stop, true) },
    })
    rulers.set(answer, ruler)
    answer.after(ruler.node)
  }
  for (const one of shown) paint(one.button, said(one))
  // What was chosen before is come back to with its ruler in reach.
  if (rulers.size) globalThis.requestAnimationFrame?.(() => { if (open) [...rulers.values()][0]?.node.scrollIntoView?.({ block: 'nearest' }) })

  /** The answers a press or a key can reach now, in order on the screen. */
  const reachable = (): HTMLButtonElement[] =>
    [...list.querySelectorAll<HTMLButtonElement>('button.hc-journal-picker-option')]
      .filter(answer => !answer.hidden && !answer.closest('[hidden]'))

  function roam(answer: HTMLButtonElement | null): void {
    if (current && current !== answer) current.tabIndex = -1
    current = answer
    if (answer) answer.tabIndex = 0
  }

  /** The hint on the card written on fits it (V10): its letters drawn
   *  smaller, never below the look's smallest text, rather than cut; where
   *  even that would cut it, the shorter word stands (milestone MS3: at 375
   *  "Search, or write your o…" was cut). Measured as the page sets it. */
  const fitHint = (): void => {
    field.style.removeProperty('--hc-hint-size')
    field.placeholder = WORDS.searchHint(typedAllowed)
    if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return
    const style = getComputedStyle(field)
    // A hair inside the card, so a letter rounded up is never the one cut.
    const room = field.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0) - 2
    const size = parseFloat(style.fontSize)
    if (!(room > 0) || !(size > 0)) return
    let ctx: CanvasRenderingContext2D | null = null
    try { ctx = document.createElement('canvas').getContext('2d') } catch { ctx = null }
    if (!ctx) return
    ctx.font = style.font || `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`
    // The tracking is set in rem: it stays as wide when the letters are drawn smaller.
    const spacing = parseFloat(style.letterSpacing) || 0
    const least = SMALLEST_TEXT_REM * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)
    for (const text of typedAllowed ? [field.placeholder, WORDS.search()] : [field.placeholder]) {
      const letters = ctx.measureText(text).width, gaps = spacing * text.length
      if (letters + gaps <= room) { field.placeholder = text; return }
      const fits = Math.floor(size * ((room - gaps) / letters) * 10) / 10
      if (fits >= least) { field.placeholder = text; field.style.setProperty('--hc-hint-size', `${fits}px`); return }
    }
  }
  /** Turn the blank card into the one written on, and give it the keys. */
  const reveal = (): void => {
    if (field.hidden) {
      field.hidden = false
      write.hidden = true
      write.setAttribute('aria-expanded', 'true')
      fitHint()
    }
    field.focus({ preventScroll: true })
  }
  /** A blank card again, once it holds nothing and is left. */
  const conceal = (): void => {
    if (field.hidden || field.value) return
    field.hidden = true
    write.hidden = false
    write.setAttribute('aria-expanded', 'false')
  }

  const filter = (): void => {
    const search = field.value
    const searching = !!saidKey(search)
    let count = 0
    for (const one of shown) {
      const on = one.suggested ? !searching : finds(one.item, search)
      one.button.hidden = !on
      const ruler = rulers.get(one.button)
      if (ruler) ruler.node.hidden = !on
      if (on && !one.suggested) count++
    }
    for (const group of list.querySelectorAll<HTMLElement>('.hc-journal-picker-section')) {
      if (group === typedRow) continue
      group.hidden = ![...group.querySelectorAll<HTMLButtonElement>('button')].some(answer => !answer.hidden)
    }

    // Weighed against the answers a search can find. A suggestion is hidden
    // while searching, so words naming only a suggestion are offered as typed,
    // and choosing them chooses that suggestion (`chooseTyped`).
    const offered = offersTyped(shown.filter(one => !one.suggested).map(one => one.item), search, typedAllowed)
    if (offered) {
      if (!typedRow) {
        typedRow = document.createElement('div')
        typedRow.className = 'hc-journal-picker-section hc-journal-picker-typed'
        typedRow.setAttribute('role', 'group')
        typedButton = document.createElement('button')
        typedButton.type = 'button'
        typedButton.className = `${CARD_CLASS} hc-journal-picker-option hc-journal-picker-use`
        typedButton.setAttribute('role', 'option')
        typedButton.setAttribute('aria-selected', 'false')
        typedButton.tabIndex = -1
        const use = typedButton
        use.addEventListener('click', () => chooseTyped(field.value))
        use.addEventListener('focus', () => roam(use))
        typedRow.appendChild(use)
        // Last: the answers on offer come first, and with none it lies
        // right under the words that say so.
        list.appendChild(typedRow)
      }
      typedButton!.textContent = WORDS.typed(typedText(search))
    } else if (typedRow) {
      if (current === typedButton) roam(null)
      typedRow.remove()
      typedRow = typedButton = null
    }

    note.hidden = searching ? count > 0 : shown.length > 0
    note.textContent = searching ? WORDS.noMatch(typedText(search)) : WORDS.empty(typedAllowed)
    status.textContent = searching ? (count ? WORDS.matches(count) : WORDS.noMatch(typedText(search))) : ''

    // What Enter chooses stands lifted and wears a mark, so the key is never
    // a guess.
    const next = enter()
    for (const answer of list.querySelectorAll('.hc-journal-picker-next')) answer.classList.remove('hc-journal-picker-next')
    if (searching && next) next.classList.add('hc-journal-picker-next')

    const reach = reachable()
    if (!current || !reach.includes(current)) roam(reach[0] ?? null)
  }

  /** The answer Enter in the search would choose, as it stands on screen. */
  const enter = (): HTMLButtonElement | null => {
    const found = shown.filter(one => !one.suggested && !one.button.hidden)
    const picked = enterChoice(found.map(one => one.item), field.value, typedAllowed)
    if (!picked) return null
    if ('typed' in picked) return typedButton
    return found.find(one => one.item === picked.item)?.button ?? null
  }

  function choose(item: T | PickerItem, answer: HTMLButtonElement, typed: boolean): void {
    if (!open) return
    if (ask.unchose && answer.getAttribute('aria-selected') === 'true') {
      unmark(item)
      ask.unchose(item)
      return
    }
    fly(answer)
    // Told first: where a ruler stands is read from what is said once it is.
    ask.chose(item, { typed })
    if (!open) return
    mark(item)
    paint(answer, true)
    rulers.get(answer)?.node.scrollIntoView?.({ block: 'nearest' })
  }

  function chooseTyped(raw: string): void {
    if (!open) return
    const text = typedText(raw)
    if (!saidKey(text)) return
    // Words that name an answer on offer are that answer.
    const same = shown.find(one => one.key === saidKey(text) || saidKey(one.item.label) === saidKey(text))
    // Words already chosen stay chosen: only a press on the answer lets go of it.
    if (same) { if (same.button.getAttribute('aria-selected') !== 'true') choose(same.item, same.button, false); return }
    // Words that name a stop are its answer, standing there.
    for (const one of shown) {
      const stops = one.suggested ? undefined : ask.tuning?.(one.item)?.stops
      const at = stops ? stops.findIndex(stop => saidKey(stop.label) === saidKey(text)) : -1
      if (at < 0) continue
      if (one.button.getAttribute('aria-selected') !== 'true') choose(one.item, one.button, false)
      if (!open) return
      rulers.get(one.button)?.stand(at)
      ask.tuned?.(one.item, stops![at]!, true)
      field.value = ''
      filter()
      return
    }
    const item: PickerItem = { label: text }
    if (typedButton) fly(typedButton)
    if (!ask.one) {
      if (!yoursRow) yoursRow = section(WORDS.yours(), '', ' hc-journal-picker-yours')
      add(item, yoursRow, false)
      mark(item)
    }
    field.value = ''
    filter()
    if (open) field.focus({ preventScroll: true })
    ask.chose(item, { typed: true })
  }

  /** A chosen card's copy is carried to the sheet in an arc and set down
   *  there, while the card itself is pressed into the felt. Nothing travels
   *  with reduced motion, or where the surface cannot animate, or with
   *  nowhere to fly. */
  function fly(answer: HTMLButtonElement): void {
    const toward = TOWARD.get(panel)
    if (!toward || reduced() || typeof answer.animate !== 'function' || !host.isConnected) return
    const from = answer.getBoundingClientRect(), on = host.getBoundingClientRect()
    const left = from.left - on.left - host.clientLeft + host.scrollLeft
    const top = from.top - on.top - host.clientTop + host.scrollTop
    const copy = answer.cloneNode(true) as HTMLButtonElement
    copy.removeAttribute('id')
    copy.removeAttribute('role')
    copy.removeAttribute('aria-selected')
    copy.classList.remove('hc-journal-picker-next')
    copy.classList.add('chosen', 'hc-journal-picker-flight')
    copy.setAttribute('aria-hidden', 'true')
    copy.tabIndex = -1
    copy.inert = true
    copy.style.left = `${left}px`
    copy.style.top = `${top}px`
    copy.style.width = `${from.width}px`
    host.appendChild(copy)
    const dx = Math.round(toward.x - (left + from.width / 2)), dy = Math.round(toward.y - (top + from.height / 2))
    const arc = Math.round(ARC * remPixels())
    // Each leg eases on its own (the whole runs straight through): it is
    // picked up quickly and carried high, brought down onto the sheet, set
    // there whole, and only then sinks into it.
    const flight = copy.animate([
      { transform: 'translate(0px,0px) rotate(0deg) scale(1)', opacity: 1, easing: easeCss(EASE.arrive) },
      { transform: `translate(${Math.round(dx * 0.42)}px,${Math.round(dy * 0.42) - arc}px) rotate(-7deg) scale(1.06)`, opacity: 1, offset: 0.42, easing: easeCss(EASE.camera) },
      { transform: `translate(${dx}px,${dy}px) rotate(-4deg) scale(0.62)`, opacity: 1, offset: 0.82 },
      { transform: `translate(${dx}px,${dy}px) rotate(-4deg) scale(0.55)`, opacity: 0 },
    ], { duration: FLIGHT, easing: 'linear', fill: 'forwards' })
    const gone = (): void => copy.remove()
    flight.addEventListener?.('finish', gone)
    flight.addEventListener?.('cancel', gone)
  }

  // ── the pointer ─────────────────────────────────────────────────────
  //
  // The answers lie as rows of a list (`ROWS`): none tips toward the pointer.

  const cardAt = (event: Event): HTMLButtonElement | null =>
    (event.target as Element | null)?.closest?.('button.hc-journal-picker-option') as HTMLButtonElement | null

  // ── keys ────────────────────────────────────────────────────────────

  write.addEventListener('click', reveal)
  field.addEventListener('input', filter)
  field.addEventListener('blur', conceal)
  field.addEventListener('keydown', event => {
    // An input method still composing owns its keys: the Enter that commits
    // a conversion is not a choice, and Down is not a move.
    if (event.isComposing || event.keyCode === 229) return
    if (event.key === 'ArrowDown') {
      const reach = reachable()
      const to = current && reach.includes(current) ? current : reach[0]
      if (to) { event.preventDefault(); to.focus() }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const next = enter()
      if (!next) return
      if (next.getAttribute('aria-selected') !== 'true') next.click()
      // A choice made from the search clears it for the next one.
      if (open && field.value) { field.value = ''; filter() }
      if (open) field.focus({ preventScroll: true })
    }
  })
  write.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown') return
    const to = current && reachable().includes(current) ? current : reachable()[0]
    if (to) { event.preventDefault(); to.focus() }
  })
  list.addEventListener('keydown', event => {
    const answer = cardAt(event)
    if (!answer) return
    const reach = reachable()
    const at = reach.indexOf(answer)
    const go = (to: HTMLElement | undefined): void => { event.preventDefault(); to?.focus() }
    switch (event.key) {
      case 'ArrowDown': case 'ArrowRight': go(reach[Math.min(reach.length - 1, at + 1)]); return
      case 'ArrowLeft': go(reach[Math.max(0, at - 1)]); return
      case 'ArrowUp':
        if (at <= 0) go(field.hidden ? write : field)
        else go(reach[at - 1])
        return
      case 'Home': go(reach[0]); return
      case 'End': go(reach[reach.length - 1]); return
    }
  })
  panel.addEventListener('keydown', event => {
    // Escape is the scene's, and it hears it first.
    if (event.key === 'Escape') return
    // Kept from listeners further out as well as from the keymap (held below).
    event.stopPropagation()
    if (event.target === field || event.defaultPrevented || (event.target as Element).closest?.('[role="slider"]')) return
    // An input method starting to compose writes on the card.
    if (event.isComposing || event.keyCode === 229 || event.key === 'Process') { reveal(); return }
    if (event.key === 'Backspace') {
      event.preventDefault()
      if (field.hidden) return
      field.value = field.value.slice(0, -1)
      reveal()
      filter()
      return
    }
    // A letter typed anywhere in the drawer is written on the card.
    if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      field.value += event.key
      reveal()
      filter()
    }
  })

  // ── the hive's shortcuts are held while it is out ───────────────────
  //
  // The keymap listens on the window before anything here hears a key, and a
  // focused card is not a text field, so without this an arrow would move
  // the hive's selection and Backspace remove its tiles behind the drawer.

  EffectBus.emit('keymap:suppress', { reason: id })
  let held = true
  let watch: MutationObserver | null = null
  /** Let go of everything the drawer holds outside itself. Once. */
  const release = (): void => {
    open = false
    window.removeEventListener('pointerdown', outside, true)
    watch?.disconnect()
    letGo(panel)
    if (held) { held = false; EffectBus.emit('keymap:unsuppress', { reason: id }) }
  }

  // ── a press outside ─────────────────────────────────────────────────

  const outside = (event: PointerEvent): void => {
    if (!panel.isConnected) { release(); return }
    if (panel.contains(event.target as Node)) return
    window.removeEventListener('pointerdown', outside, true)
    ask.away()
  }
  window.addEventListener('pointerdown', outside, true)

  // THE PRESS THAT OPENED IT IS NOT A CHOICE. A finger's tap on the thing
  // that opens the drawer is followed by the click the browser makes for
  // it, where the finger was, and by then the drawer is out under it: on a
  // phone that click turned the blank card and gave the keys to the field
  // before anything was chosen (milestone MS3, the cigar's picker at 375).
  // A click from a pointer counts only once a press has begun inside the
  // drawer; a click from the keys (no pointer) always counts.
  let pressedInside = false
  panel.addEventListener('pointerdown', () => { pressedInside = true }, true)
  panel.addEventListener('click', event => {
    if (!openingClick(pressedInside, event)) return
    event.preventDefault()
    event.stopPropagation()
  }, true)

  // A tap on the pull pushes the drawer in: "that will do", by touch as by
  // the mouse (the pull is wood, not a control the keys reach; Escape is).
  let pushed = false
  pull.addEventListener('click', () => {
    if (pushed || !open || !panel.isConnected) return
    pushed = true
    window.removeEventListener('pointerdown', outside, true)
    ask.away()
  })

  const before = document.activeElement as HTMLElement | null
  host.appendChild(panel)
  filter()
  if (coarse()) panel.focus({ preventScroll: true })
  else (current ?? write).focus({ preventScroll: true })

  // A drawer taken off its surface by whoever holds the surface (the scene
  // tearing down) lets go too, without waiting for a press.
  if (typeof MutationObserver === 'function') {
    watch = new MutationObserver(() => { if (!panel.isConnected) release() })
    watch.observe(document, { childList: true, subtree: true })
  }

  return {
    element: panel,
    get open() { return open && panel.isConnected },
    search(text: string) {
      field.value = text
      if (text) { field.hidden = false; write.hidden = true; write.setAttribute('aria-expanded', 'true') }
      filter()
    },
    close() {
      if (!open) return
      release()
      const had = panel.contains(document.activeElement)
      panel.remove()
      if (had && before?.isConnected && typeof before.focus === 'function') before.focus({ preventScroll: true })
    },
  }
}

/** The page's rem in CSS pixels, for the one move measured in them. */
const remPixels = (): number => {
  try { return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 } catch { return 16 }
}

// ── the sheet ─────────────────────────────────────────────────────────
//
// The drawer's own manners: its wood, its label, the blank card, the felt
// well, the front lip and its pull, and how its cards lie in it (a hand, the
// suggestions laid apart, the one Enter will choose). The cards themselves
// are the card's (kit/parts/card/card.ts `CARD_CSS`), given to the surface
// first, so the drawer has the last word on how they lie in it. Its label,
// its blank card and its note are paper too, and paper is the daylight stock
// in every room (`ON_PAPER`): in the evening the wood and the felt are the
// room's, and everything printed in the drawer is still a card.

const WOOD = MATERIAL_TINT.wood

/** The hand, small: a note pencilled on a card, or a family's name on the felt. */
const NOTE = CARD_NOTE

const TOUCH = r(TOUCH_MIN_REM)
const STATE = `${MOTION.state}ms`
const SETTLE = `${MOTION.settle}ms`
const DEPTH = `${MOTION.depth}ms`
const ARRIVE = easeCss(EASE.arrive)
/** How far a card rises toward the eye when it is picked up (the card's). */
const RISE = r(CARD_RISE)
/** How near a card being dealt is seen from. */
const NEAR = r(12)
/** How far a card in a family's hand lies over the one before it, in rem:
 *  about a sixth of a short card. Each card has that much more paper on both
 *  sides of its words, so neither the card lying over it nor a card picked up
 *  beside it ever hides a letter, and the part still showing is more than a
 *  finger's width. */
const OVERLAP = 0.875
/** The paper on each side of a card's words: its margin, and the part of it
 *  a neighbour may lie over. */
const SIDE = r(SPACE.md + OVERLAP)
/** The drawer's rim, all round but the front. */
const RIM = r(SPACE.sm + SPACE.hair * 2)

/** Paper, lit from the window at the upper left: the card's stock. */
const PAPER = CARD_PAPER
/** A ruled card, for writing on. */
const RULED = ruled(1.375)
/** The paper's own edge. */
const EDGE = PAPER_EDGE
/** A pencilled stroke under a family's name on the felt. */
const PENCIL = `linear-gradient(${veil(role('inkQuiet'), 55)},${veil(role('inkQuiet'), 55)})`
/** The drawer's wood: honey boards with a walnut grain, lighter where the
 *  window's light falls, deeper toward the front. */
const GRAIN = woodGrain('drawer')

const P = '.hc-journal-picker'

/**
 * THE ANSWERS ARE ROWS OF A LIST (jwize, 2026-12-21: "make the selectors
 * normal row list items"). Each answer is one full-width row, one under the
 * other, upright, at least a touch tall, its words starting at the leading
 * edge: nothing overlaps, leans or is dealt at an angle. They are still the
 * kit's cards (the paper, the edge, the chosen frame, the focus ring), laid
 * as a list. Stated after the card's own manners so it is what holds.
 */
export const PICKER_ROWS_CSS = `
${P}-row,${P}-nearest ${P}-row{flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:${r(SPACE.xs)};padding-block:${r(SPACE.sm)} ${r(SPACE.xs)};padding-inline:0}
${P}-row ${P}-option,${P}-nearest ${P}-row ${P}-option{display:flex;align-items:center;justify-content:flex-start;box-sizing:border-box;width:100%;min-width:0;min-height:${r(Math.max(TOUCH_MIN_REM, 3))};margin:0;padding:${r(SPACE.sm)} ${r(SPACE.lg)};text-align:start;transform:none!important;rotate:none!important;scale:none!important;animation:hc-journal-picker-fade ${STATE} linear backwards;animation-delay:0ms}
${P}-heading{transform:none}
`

/** The panel's manners, given to its surface once, after the card's. */
export const PICKER_CSS = `
${P}-title,${P}-write,${P}-search,${P}-empty{${ON_PAPER}}
${P}{position:absolute;z-index:4;box-sizing:border-box;display:flex;flex-direction:column;width:min(27rem,calc(100% - 1rem));max-height:min(78%,44rem);margin:0;padding:${RIM} ${RIM} 0;overflow:hidden;border:0;border-radius:${RADIUS.floating};background-color:${WOOD.honey};background-image:${GRAIN};box-shadow:${lift('lifted')},inset 0 ${r(SPACE.hair)} 0 ${veil(WOOD.pale, 70)},inset 0 -${r(SPACE.hair)} 0 ${veil(WOOD.walnut, 60)};color:${role('inkPlain')};font:${fontOf('body')};text-align:start;transform-origin:var(--hc-picker-origin,0 50%);animation:hc-journal-picker-in ${DEPTH} ${ARRIVE} both}
${P}:focus{outline:none}
${P}:focus-visible{${ring(lift('lifted'))}}
${P} [hidden]{display:none!important}
${P}-head{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:${r(SPACE.sm)} ${r(SPACE.md)};padding:${r(SPACE.xs)} ${r(SPACE.xs)} ${r(SPACE.md)}}
${P}-title{position:relative;flex:1 1 11rem;min-width:0;margin:0;padding:${r(SPACE.sm)} ${r(SPACE.lg + SPACE.xs)};border-radius:${RADIUS.control};background-color:${role('plate')};background-image:${PAPER};box-shadow:${lift('rest')};font:${fontOf('title')};color:${role('inkLoud')};overflow-wrap:anywhere;transform:rotate(-0.6deg)}
${P}-title::before,${P}-title::after{content:"";position:absolute;top:${r(SPACE.sm)};width:${r(0.4375)};height:${r(0.4375)};border-radius:${RADIUS.round};background-image:${BRASS_HEAD};box-shadow:${r(SPACE.hair)} ${r(SPACE.hair)} ${r(SPACE.hair)} ${shade(0.32)}}
${P}-title::before{inset-inline-start:${r(SPACE.sm)}}
${P}-title::after{inset-inline-end:${r(SPACE.sm)}}
${P}-write{position:relative;box-sizing:border-box;flex:0 1 auto;display:inline-flex;align-items:center;gap:${r(SPACE.xs)};min-height:${TOUCH};min-width:${TOUCH};max-width:100%;margin:0;padding:${r(SPACE.sm)} ${r(SPACE.md)};border:0;border-radius:${RADIUS.card};background-color:${role('plate')};background-image:${RULED},${PAPER};background-position:0 ${r(0.25)},0 0;box-shadow:${EDGE},${lift('rest')};color:${role('inkPlain')};font:${fontOf(NOTE)};letter-spacing:${r(NOTE.size * (NOTE.tracking ?? 0))};text-align:start;overflow-wrap:anywhere;cursor:pointer;-webkit-tap-highlight-color:transparent;transform:rotate(1.4deg);transition:transform ${STATE} ${ARRIVE},box-shadow ${STATE} ease}
${P}-write::before{content:"\\2712";flex:none;font-style:normal;color:${role('inkLoud')}}
@media (hover:hover){${P}-write:hover{transform:translateY(-${RISE}) rotate(0deg);box-shadow:${EDGE},${lift('lifted')};color:${role('inkLoud')}}}
${P}-write:active{transform:rotate(0deg);box-shadow:${EDGE},${lift('contact')}}
${P}-write:focus{outline:none}
${P}-write:focus-visible{${ring(`${EDGE},${lift('lifted')}`)}}
${P}-search{box-sizing:border-box;flex:1 1 100%;width:100%;min-height:${TOUCH};margin:0;padding:0 ${r(SPACE.md)};border:0;border-radius:${RADIUS.card};background-color:${role('plate')};background-image:${RULED};background-position:0 ${r(0.5)};box-shadow:${EDGE},${lift('rest')};color:${role('inkLoud')};font:${fontOf('hand')};letter-spacing:${r(TYPE.hand.size * (TYPE.hand.tracking ?? 0))};-webkit-appearance:none;appearance:none;animation:hc-journal-picker-write ${SETTLE} ${ARRIVE} both}
${P}-search::-webkit-search-cancel-button,${P}-search::-webkit-search-decoration{-webkit-appearance:none;appearance:none}
${P}-search::placeholder{color:${role('inkQuiet')};opacity:1;font-size:var(--hc-hint-size,1em)}
${P}-search:focus{${ring(`${EDGE},${lift('rest')}`)}}
${P}-list{position:relative;flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;margin:0;padding:${r(SPACE.xs)} ${r(SPACE.md)} ${r(SPACE.lg)};border-radius:${RADIUS.control};background-color:${role('sunk')};background-image:radial-gradient(130% 90% at 18% 0%,${veil(role('plate'), 55)} 0%,transparent 62%);box-shadow:inset 0 ${r(0.3125)} ${r(SPACE.md)} -${r(0.125)} ${shade(0.26)},inset 0 ${r(SPACE.hair)} ${r(0.125)} ${shade(0.2)},inset 0 -${r(SPACE.hair)} 0 ${veil(WOOD.pale, 60)};animation:hc-journal-picker-slide ${SETTLE} ${ARRIVE} backwards;animation-delay:${Math.round(MOTION.state * 0.6)}ms}
${P}-pull{position:relative;flex:none;height:${r(1.625)};cursor:pointer;touch-action:manipulation;margin:0 -${RIM};box-shadow:inset 0 ${r(0.125)} ${r(0.1875)} -${r(SPACE.hair)} ${shade(0.3)},inset 0 -${r(SPACE.hair)} 0 ${veil(WOOD.walnut, 55)}}
${P}-pull::before{content:"";position:absolute;left:0;right:0;top:-${r(0.5625)};bottom:-${r(0.5625)}}
${P}-pull::after{content:"";position:absolute;left:50%;top:50%;width:${r(3.5)};height:${r(SPACE.sm)};margin:-${r(0.1875)} 0 0 -${r(1.75)};border-radius:${RADIUS.pill};background-image:${BRASS_BAR};box-shadow:${r(SPACE.hair)} ${r(0.125)} ${r(0.1875)} ${shade(0.35)}}
${P}-section{position:relative;margin-top:${r(SPACE.md)}}
${P}-heading{position:relative;display:block;width:max-content;max-width:100%;box-sizing:border-box;margin:0;padding:0 ${r(SPACE.xs)} ${r(SPACE.hair * 2)};background-image:${PENCIL};background-size:100% ${r(SPACE.hair)};background-position:0 100%;background-repeat:no-repeat;font:${fontOf(NOTE)};letter-spacing:${r(NOTE.size * (NOTE.tracking ?? 0))};color:${role('inkPlain')};overflow-wrap:anywhere;transform:rotate(-1.5deg);transform-origin:0 100%}
${P}-row{display:flex;flex-wrap:wrap;align-items:flex-start;gap:${r(SPACE.md)} 0;padding-block:${r(SPACE.lg)} ${r(SPACE.xs)};padding-inline:${r(SPACE.xs)} ${r(SPACE.xs + OVERLAP)}}
${P}-nearest ${P}-row{gap:${r(SPACE.md)} ${r(SPACE.md)};padding-inline-end:${r(SPACE.xs)}}
${P}-option{min-width:${r(TOUCH_MIN_REM + OVERLAP)};margin-inline-end:-${r(OVERLAP)};padding-inline:${SIDE};animation:hc-journal-picker-deal ${SETTLE} ${ARRIVE} backwards;animation-delay:calc(${MOTION.state}ms + var(--hc-deal,0) * 28ms)}
${P}-nearest ${P}-option{--hc-lie-scale:0.5;margin-inline-end:0;padding:${r(SPACE.sm + SPACE.xs)} ${r(SPACE.lg)}}
@media (hover:hover){${P}-use:hover{background-image:${CARD_TIPPED},${RULED}}}
${P}-next{--hc-turn:0deg;--hc-rise:-${RISE};scale:${CARD_GROW};z-index:2;padding-inline-end:${r(SPACE.xl + SPACE.md + OVERLAP)};box-shadow:${EDGE},${lift('lifted')}}
${P}-next::after{content:"\\21B5";position:absolute;bottom:${r(SPACE.sm)};inset-inline-end:${r(SPACE.sm + SPACE.xs + OVERLAP)};font:${fontOf('label')};color:${role('inkQuiet')}}
${P}-use{background-color:${role('plate')};background-image:${RULED};background-position:0 ${r(0.4)};font:${fontOf(NOTE)};font-size:${r(1.0625)};color:${role('inkLoud')}}
${PICKER_ROWS_CSS}
${P}-row .hc-journal-ruler{margin-block:-${r(SPACE.xs)} ${r(SPACE.sm)};border-radius:0 0 ${RADIUS.card} ${RADIUS.card};background-color:${role('plate')};background-image:${PAPER};box-shadow:${EDGE},${lift('contact')};${ON_PAPER}}
${P}-empty{max-width:22rem;margin:${r(SPACE.lg)} ${r(SPACE.xs)} 0;padding:${r(SPACE.sm)} ${r(SPACE.md)};border-radius:${RADIUS.control};background-color:${role('plate')};background-image:${PAPER};box-shadow:${lift('contact')};font:${fontOf(NOTE)};color:${role('inkPlain')};overflow-wrap:anywhere;transform:rotate(-0.8deg)}
${P}-quiet{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
${P}-option${P}-flight{position:absolute;z-index:5;margin:0;pointer-events:none;animation:none;transform:none;background-color:${role('plate')};background-image:${PAPER};box-shadow:${CARD_FRAME_CHOSEN},${lift('lifted')}}
@keyframes hc-journal-picker-in{from{opacity:0;transform:perspective(60rem) rotateX(28deg) scale(0.22)}40%{opacity:1}to{opacity:1;transform:none}}
@keyframes hc-journal-picker-slide{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes hc-journal-picker-deal{from{opacity:0;transform:perspective(${NEAR}) translate(-${r(SPACE.xl)},-${r(SPACE.xxl + SPACE.xs)}) rotate(-16deg) scale(0.9)}}
@keyframes hc-journal-picker-write{from{opacity:0;transform:rotate(1.4deg) scale(0.94)}to{opacity:1;transform:none}}
@keyframes hc-journal-picker-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){${P}{animation:hc-journal-picker-fade ${STATE} linear both}${P}-list{animation:none}${P}-title,${P}-write,${P}-write:hover,${P}-write:active,${P}-heading,${P}-empty{transform:none}${P}-write{transition:box-shadow ${STATE} linear}${P}-search{animation:hc-journal-picker-fade ${STATE} linear both}${P}-next{--hc-turn:${CARD_LIES};--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;scale:none}${P}-option{animation:hc-journal-picker-fade ${STATE} linear backwards;animation-delay:0ms}${P}-flight{display:none}}
`

/** Give the surface the card's sheet and then the panel's, once. */
function pickerSheet(host: HTMLElement): void {
  cardSheet(host)
  if (host.querySelector('style[data-journal-sheet="picker"]')) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = 'picker'
  style.textContent = PICKER_CSS
  host.appendChild(style)
}
