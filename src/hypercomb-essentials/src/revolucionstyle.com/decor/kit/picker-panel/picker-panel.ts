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
// UX"). Every answer is a paper card, nothing printed round it: its edge is
// the paper's own, lit at the upper left where the window is and showing its
// thickness at the lower right, with a soft shadow under it. A family is a
// small hand dealt onto the felt, each card lying over a part of the one
// before it at a turn of its own (the same turn every time, from its
// identity), the family's name pencilled on the felt above it. Under the
// pointer a card is picked up: it straightens, rises toward the eye and tips
// toward the pointer, its shadow longer; pressed, it sits down. Chosen, a copy
// of it flies to the sheet in an arc while the card itself is pressed into
// the felt, a gilt frame printed on it and a wax tick on its corner.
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
// chooses; a press anywhere outside the drawer is "that will do" (`away`).
//
// VALUES (CT6). An answer keeps its starter id when it has one; words written
// are offered as an answer of their own unless they already name one, in
// which case they ARE that one (picker-match.ts). An answer once chosen shows
// its tick and stays chosen.
//
// LOOK. Every colour is a role of the look (look/journal-look.ts), read
// through the scene's CSS variables with the daylight value behind each one
// for a host that sets none, or a material's own tint from the look (the
// drawer's wood, its brass). No colour is written here.
//
// Framework-free DOM, drawn with depth: no second WebGL context, every word a
// word the page holds. Registers nothing; the caller holds what it opens.

import { EffectBus } from '@hypercomb/core'
import {
  EASE, ELEVATION, FOCUS, LOOK, MATERIAL_TINT, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE,
  easeCss, fontOf, lookVar, rem, type ElevationName, type LookToken, type TypeStyle,
} from '../../look/journal-look.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import {
  enterChoice, finds, itemKey, offersTyped, saidKey, typedText, wheelFlavour, type PickerItem,
} from './picker-match.js'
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
  /** A press outside the panel: "that will do". */
  away(): void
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

/** How far a card's turn goes as it lies in a hand, either way, in degrees:
 *  never straight, never so far that its words are hard to read. */
const LIE_TURN = { least: 2, most: 4.5 } as const
/** How far a card lies off its row, either way, in rem. */
const LIE_NUDGE = 0.4

/**
 * How a card lies in the drawer: a turn (degrees) and a nudge (rem), from its
 * identity, so the same answer lies the same way every time it is dealt, for
 * every reader. Dealt by hand: every card is turned a little one way or the
 * other, none of them straight.
 */
export function pickerLie(key: string): { readonly turn: number; readonly nudge: number } {
  let hash = 2166136261
  for (let i = 0; i < key.length; i++) { hash ^= key.charCodeAt(i); hash = Math.imul(hash, 16777619) }
  const unit = (bits: number): number => ((bits >>> 0) % 2001) / 1000 - 1
  const way = unit(hash)
  const turn = Math.sign(way || 1) * (LIE_TURN.least + Math.abs(way) * (LIE_TURN.most - LIE_TURN.least))
  return { turn: Math.round(turn * 100) / 100, nudge: Math.round(unit(hash >>> 11) * LIE_NUDGE * 100) / 100 }
}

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

// ── the panel ─────────────────────────────────────────────────────────

let made = 0

const asks = (query: string): boolean => typeof matchMedia === 'function' && !!matchMedia(query)?.matches

/** A pointer that cannot hover with precision: a finger. */
const coarse = (): boolean => asks('(pointer: coarse)')

/** The participant asked for less motion. */
const reduced = (): boolean => asks('(prefers-reduced-motion: reduce)')

/** How many cards are dealt one after another before the rest come at once. */
const DEALT = 12

/** How far a card picked up tips toward the pointer, in degrees: about its
 *  upright (across) and about its level (down). */
const LEAN = { across: 6, down: 5 } as const
/** How far off a card picked up is seen from, in widths of itself. */
const NEAR_BY = 1.5
/** How deep the shade on the side of a card that dips goes, at the most, in
 *  percent of the setting's shadow. */
const TIP_SHADE = 16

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
    const answer = document.createElement('button')
    answer.type = 'button'
    answer.className = 'hc-journal-picker-option'
    answer.setAttribute('role', 'option')
    answer.tabIndex = -1
    answer.textContent = item.label
    // It lies as it always lies, and is dealt after the cards before it.
    const lie = pickerLie(itemKey(item) || item.label)
    answer.style.setProperty('--hc-lie', `${lie.turn}deg`)
    answer.style.setProperty('--hc-nudge', `${lie.nudge}rem`)
    answer.style.setProperty('--hc-deal', String(Math.min(shown.length, DEALT)))
    if (item.note) {
      const quiet = document.createElement('span')
      quiet.className = 'hc-journal-picker-note'
      quiet.textContent = item.note
      answer.appendChild(quiet)
    }
    answer.addEventListener('click', () => choose(item, answer, typed))
    answer.addEventListener('focus', () => roam(answer))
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
  const paint = (answer: HTMLButtonElement, on: boolean): void => {
    answer.setAttribute('aria-selected', on ? 'true' : 'false')
    answer.classList.toggle('chosen', on)
  }
  for (const one of shown) paint(one.button, said(one))

  /** The answers a press or a key can reach now, in order on the screen. */
  const reachable = (): HTMLButtonElement[] =>
    [...list.querySelectorAll<HTMLButtonElement>('button.hc-journal-picker-option')]
      .filter(answer => !answer.hidden && !answer.closest('[hidden]'))

  function roam(answer: HTMLButtonElement | null): void {
    if (current && current !== answer) current.tabIndex = -1
    current = answer
    if (answer) answer.tabIndex = 0
  }

  /** Turn the blank card into the one written on, and give it the keys. */
  const reveal = (): void => {
    if (field.hidden) {
      field.hidden = false
      write.hidden = true
      write.setAttribute('aria-expanded', 'true')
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
        typedButton.className = 'hc-journal-picker-option hc-journal-picker-use'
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
    fly(answer)
    mark(item)
    paint(answer, true)
    ask.chose(item, { typed })
  }

  function chooseTyped(raw: string): void {
    if (!open) return
    const text = typedText(raw)
    if (!saidKey(text)) return
    // Words that name an answer on offer are that answer.
    const same = shown.find(one => one.key === saidKey(text) || saidKey(one.item.label) === saidKey(text))
    if (same) { choose(same.item, same.button, false); return }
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

  // ── the pointer: a card picked up tips toward it ────────────────────
  //
  // The side under the pointer dips, as a card held at that corner does: up
  // to `LEAN` degrees each way, seen from `NEAR_BY` of its own width so the
  // tip reads on a small card and a large one alike, and the side that dips
  // is shaded as far as it is tipped (`TIP_SHADE`).

  const cardAt = (event: Event): HTMLButtonElement | null =>
    (event.target as Element | null)?.closest?.('button.hc-journal-picker-option') as HTMLButtonElement | null
  const straighten = (card: HTMLButtonElement): void => {
    for (const name of ['--hc-lean-y', '--hc-lean-x', '--hc-near', '--hc-tip', '--hc-tip-at']) card.style.removeProperty(name)
  }
  list.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reduced()) return
    const card = cardAt(event)
    if (!card) return
    const box = card.getBoundingClientRect()
    if (!box.width || !box.height) return
    const across = Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1))
    const down = Math.max(-1, Math.min(1, (event.clientY - box.top) / box.height * 2 - 1))
    card.style.setProperty('--hc-lean-y', `${(across * LEAN.across).toFixed(2)}deg`)
    card.style.setProperty('--hc-lean-x', `${(-down * LEAN.down).toFixed(2)}deg`)
    card.style.setProperty('--hc-near', `${Math.round(card.offsetWidth * NEAR_BY) || 192}px`)
    // Shaded toward where it dips: the way the pointer is from its middle.
    card.style.setProperty('--hc-tip-at', `${Math.round(Math.atan2(across, -down) * 180 / Math.PI)}deg`)
    card.style.setProperty('--hc-tip', `${Math.round(Math.min(1, Math.hypot(across, down)) * TIP_SHADE)}%`)
  })
  list.addEventListener('pointerout', event => {
    const card = cardAt(event)
    if (!card || card.contains(event.relatedTarget as Node | null)) return
    straighten(card)
  })
  // Pressed, a card sits down flat.
  list.addEventListener('pointerdown', event => { const card = cardAt(event); if (card) straighten(card) })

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
      next.click()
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
    if (event.target === field || event.defaultPrevented) return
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

/** A role as CSS: the scene's variable, with the daylight value behind it for
 *  a surface that sets none. */
const role = (token: LookToken): string => lookVar(token).replace(/\)$/, `,${LOOK[token]})`)

/** A length in rem, rounded so the sheet reads cleanly. */
const r = (amount: number): string => rem(Math.round(amount * 10000) / 10000)

/** A colour with some of what is behind it showing through. */
const veil = (colour: string, percent: number): string => `color-mix(in srgb,${colour} ${Math.round(percent)}%,transparent)`

/** Two colours mixed, `percent` of the first. */
const blend = (one: string, other: string, percent: number): string => `color-mix(in srgb,${one} ${Math.round(percent)}%,${other})`

/** The look's shadow at a strength, through the scene's variable, so an
 *  evening setting's shadow is the one thrown. */
const shade = (alpha: number): string => veil(role('shadow'), alpha * 100)

/** An elevation as a `box-shadow`, thrown in the setting's shadow. */
const lift = (level: ElevationName): string =>
  ELEVATION[level].map(layer => `${r(layer.x)} ${r(layer.y)} ${r(layer.blur)} ${r(layer.spread)} ${shade(layer.alpha)}`).join(',')

const WOOD = MATERIAL_TINT.wood
const BRASS = MATERIAL_TINT.brass

/** The hand, small: a note pencilled on a card. */
const NOTE: TypeStyle = { ...TYPE.hand, size: 0.9375, line: 1.4, tracking: 0.03 }
/** A card's printed word: the look's answer type. */
const CARD: TypeStyle = TYPE.control

const TOUCH = r(TOUCH_MIN_REM)
const STATE = `${MOTION.state}ms`
const SETTLE = `${MOTION.settle}ms`
const DEPTH = `${MOTION.depth}ms`
const ARRIVE = easeCss(EASE.arrive)
/** How far a card rises toward the eye when it is picked up. */
const RISE = r(SPACE.md)
/** How much larger a card lifted toward the eye looks. */
const GROW = 1.04
/** How near a card is seen from until the pointer says (a card picked up
 *  is seen from about its own width and a half, `--hc-near`), so a card
 *  tipped toward the pointer reads as tipped whatever its size. */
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

/** Paper, lit from the window at the upper left: the sheet's own tint, a
 *  little deeper away from the light. */
const PAPER = `linear-gradient(160deg,${role('plate')} 0%,${role('plate')} 48%,${blend(role('plate'), role('sunk'), 45)} 100%)`
/** A ruled card, for writing on. */
const RULED = `repeating-linear-gradient(180deg,transparent 0 ${r(1.3125)},${veil(role('hairline'), 50)} ${r(1.3125)} ${r(1.375)})`
/** The side of a card picked up that dips toward the pointer, turned from
 *  the window's light: shaded as far as it is tipped (`--hc-tip`, toward
 *  `--hc-tip-at`). */
const TIPPED = `linear-gradient(var(--hc-tip-at,180deg),transparent 30%,color-mix(in srgb,${role('shadow')} var(--hc-tip,0%),transparent) 100%)`
/** The paper's own edge, nothing printed round it: lit at the upper left,
 *  where the window is, and its thickness at the lower right. */
const EDGE = `inset ${r(SPACE.hair)} ${r(SPACE.hair)} 0 ${role('plate')},inset -${r(SPACE.hair)} -${r(SPACE.hair)} 0 ${shade(0.18)}`
/** The frame printed on a card once it is chosen, past a margin of plate:
 *  gilt marks the chosen card, and focus, nothing else. */
const FRAME_CHOSEN = `inset 0 0 0 ${r(SPACE.xs)} ${role('plate')},inset 0 0 0 ${r(SPACE.xs + FOCUS.width)} ${role('gilt')}`
/** A pencilled stroke under a family's name on the felt. */
const PENCIL = `linear-gradient(${veil(role('inkQuiet'), 55)},${veil(role('inkQuiet'), 55)})`
/** Brass, as a small round head (a pin) or a bar (the pull). */
const BRASS_ROUND = `radial-gradient(circle at 35% 30%,${BRASS.bright} 0%,${BRASS.base} 55%,${BRASS.shade} 100%)`
const BRASS_BAR = `linear-gradient(180deg,${BRASS.bright} 0%,${BRASS.base} 55%,${BRASS.shade} 100%)`
/** The drawer's wood: honey boards with a walnut grain, lighter where the
 *  window's light falls, deeper toward the front. */
const GRAIN = [
  `linear-gradient(180deg,${veil(WOOD.pale, 38)} 0%,transparent 35%,transparent 70%,${veil(WOOD.walnut, 22)} 100%)`,
  `repeating-linear-gradient(1.5deg,transparent 0 ${r(0.85)},${veil(WOOD.walnut, 16)} ${r(0.85)} ${r(0.95)},transparent ${r(0.95)} ${r(2.2)},${veil(WOOD.pale, 34)} ${r(2.2)} ${r(2.32)})`,
  `repeating-linear-gradient(-0.8deg,transparent 0 ${r(3.1)},${veil(WOOD.walnut, 10)} ${r(3.1)} ${r(3.55)})`,
].join(',')

/** The focus ring, cased in plate so it holds on wood, felt and a chosen
 *  card alike; the thing's own edge and height kept under it. */
const ring = (beneath?: string): string => `outline:${r(FOCUS.width)} solid ${role('gilt')};outline-offset:${r(FOCUS.offset)};`
  + `box-shadow:0 0 0 ${r(FOCUS.offset + FOCUS.width + FOCUS.casing)} ${role('plate')}${beneath ? `,${beneath}` : ''}`
const P = '.hc-journal-picker'

/** The panel's manners, given to its surface once. */
export const PICKER_CSS = `
${P}{position:absolute;z-index:4;box-sizing:border-box;display:flex;flex-direction:column;width:min(27rem,calc(100% - 1rem));max-height:min(78%,44rem);margin:0;padding:${RIM} ${RIM} 0;overflow:hidden;border:0;border-radius:${RADIUS.floating};background-color:${WOOD.honey};background-image:${GRAIN};box-shadow:${lift('lifted')},inset 0 ${r(SPACE.hair)} 0 ${veil(WOOD.pale, 70)},inset 0 -${r(SPACE.hair)} 0 ${veil(WOOD.walnut, 60)};color:${role('inkPlain')};font:${fontOf('body')};text-align:start;transform-origin:var(--hc-picker-origin,0 50%);animation:hc-journal-picker-in ${DEPTH} ${ARRIVE} both}
${P}:focus{outline:none}
${P}:focus-visible{${ring(lift('lifted'))}}
${P} [hidden]{display:none!important}
${P}-head{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:${r(SPACE.sm)} ${r(SPACE.md)};padding:${r(SPACE.xs)} ${r(SPACE.xs)} ${r(SPACE.md)}}
${P}-title{position:relative;flex:1 1 11rem;min-width:0;margin:0;padding:${r(SPACE.sm)} ${r(SPACE.lg + SPACE.xs)};border-radius:${RADIUS.control};background-color:${role('plate')};background-image:${PAPER};box-shadow:${lift('rest')};font:${fontOf('title')};color:${role('inkLoud')};overflow-wrap:anywhere;transform:rotate(-0.6deg)}
${P}-title::before,${P}-title::after{content:"";position:absolute;top:${r(SPACE.sm)};width:${r(0.4375)};height:${r(0.4375)};border-radius:${RADIUS.round};background-image:${BRASS_ROUND};box-shadow:${r(SPACE.hair)} ${r(SPACE.hair)} ${r(SPACE.hair)} ${shade(0.32)}}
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
${P}-search::placeholder{color:${role('inkQuiet')};opacity:1}
${P}-search:focus{${ring(`${EDGE},${lift('rest')}`)}}
${P}-list{position:relative;flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;margin:0;padding:${r(SPACE.xs)} ${r(SPACE.md)} ${r(SPACE.lg)};border-radius:${RADIUS.control};background-color:${role('sunk')};background-image:radial-gradient(130% 90% at 18% 0%,${veil(role('plate'), 55)} 0%,transparent 62%);box-shadow:inset 0 ${r(0.3125)} ${r(SPACE.md)} -${r(0.125)} ${shade(0.26)},inset 0 ${r(SPACE.hair)} ${r(0.125)} ${shade(0.2)},inset 0 -${r(SPACE.hair)} 0 ${veil(WOOD.pale, 60)};animation:hc-journal-picker-slide ${SETTLE} ${ARRIVE} backwards;animation-delay:${Math.round(MOTION.state * 0.6)}ms}
${P}-pull{position:relative;flex:none;height:${r(1.625)};margin:0 -${RIM};box-shadow:inset 0 ${r(0.125)} ${r(0.1875)} -${r(SPACE.hair)} ${shade(0.3)},inset 0 -${r(SPACE.hair)} 0 ${veil(WOOD.walnut, 55)}}
${P}-pull::after{content:"";position:absolute;left:50%;top:50%;width:${r(3.5)};height:${r(SPACE.sm)};margin:-${r(0.1875)} 0 0 -${r(1.75)};border-radius:${RADIUS.pill};background-image:${BRASS_BAR};box-shadow:${r(SPACE.hair)} ${r(0.125)} ${r(0.1875)} ${shade(0.35)}}
${P}-section{position:relative;margin-top:${r(SPACE.md)}}
${P}-heading{position:relative;display:block;width:max-content;max-width:100%;box-sizing:border-box;margin:0;padding:0 ${r(SPACE.xs)} ${r(SPACE.hair * 2)};background-image:${PENCIL};background-size:100% ${r(SPACE.hair)};background-position:0 100%;background-repeat:no-repeat;font:${fontOf(NOTE)};letter-spacing:${r(NOTE.size * (NOTE.tracking ?? 0))};color:${role('inkPlain')};overflow-wrap:anywhere;transform:rotate(-1.5deg);transform-origin:0 100%}
${P}-row{display:flex;flex-wrap:wrap;align-items:flex-start;gap:${r(SPACE.md)} 0;padding-block:${r(SPACE.lg)} ${r(SPACE.xs)};padding-inline:${r(SPACE.xs)} ${r(SPACE.xs + OVERLAP)}}
${P}-nearest ${P}-row{gap:${r(SPACE.md)} ${r(SPACE.md)};padding-inline-end:${r(SPACE.xs)}}
${P}-option{--hc-turn:var(--hc-lie,0deg);--hc-nudge:0rem;--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;position:relative;box-sizing:border-box;display:inline-flex;flex-flow:row wrap;align-items:center;min-height:${TOUCH};min-width:${r(TOUCH_MIN_REM + OVERLAP)};max-width:100%;margin:0;margin-inline-end:-${r(OVERLAP)};padding-block:${r(SPACE.sm + SPACE.xs)};padding-inline:${SIDE};border:0;border-radius:${RADIUS.card};background-color:${role('plate')};background-image:${PAPER};box-shadow:${EDGE},${lift('rest')};color:${role('inkLoud')};font:${fontOf(CARD)};text-align:start;overflow-wrap:anywhere;cursor:pointer;-webkit-tap-highlight-color:transparent;transform:perspective(var(--hc-near,${NEAR})) translateY(calc(var(--hc-nudge) + var(--hc-rise))) rotate(var(--hc-turn)) rotateX(var(--hc-lean-x)) rotateY(var(--hc-lean-y));transition:transform ${STATE} ${ARRIVE},scale ${STATE} ${ARRIVE},box-shadow ${STATE} ease,background-color ${STATE} ease;animation:hc-journal-picker-deal ${SETTLE} ${ARRIVE} backwards;animation-delay:calc(${MOTION.state}ms + var(--hc-deal,0) * 28ms)}
${P}-nearest ${P}-option{--hc-turn:calc(var(--hc-lie,0deg) / 2);margin-inline-end:0;padding:${r(SPACE.sm + SPACE.xs)} ${r(SPACE.lg)}}
@media (hover:hover){${P}-option:hover{--hc-turn:0deg;--hc-rise:-${RISE};scale:${GROW};z-index:3;background-image:${TIPPED},${PAPER};box-shadow:${EDGE},${lift('lifted')}}${P}-use:hover{background-image:${TIPPED},${RULED}}}
${P}-next{--hc-turn:0deg;--hc-rise:-${RISE};scale:${GROW};z-index:2;padding-inline-end:${r(SPACE.xl + SPACE.md + OVERLAP)};box-shadow:${EDGE},${lift('lifted')}}
${P}-option:active{--hc-rise:0rem;scale:1;box-shadow:${EDGE},${lift('contact')};transition-duration:${Math.round(MOTION.state / 2)}ms}
${P}-option.chosen{--hc-rise:${r(SPACE.hair)};background-color:${role('sunk')};background-image:none;box-shadow:${FRAME_CHOSEN},${lift('contact')}}
${P}-option.chosen::before{content:"\\2713";position:absolute;z-index:1;top:-${r(SPACE.md)};inset-inline-start:-${r(SPACE.sm)};display:grid;place-items:center;width:${r(1.625)};height:${r(1.625)};border-radius:47% 53% 50% 48% / 52% 46% 54% 48%;background-image:radial-gradient(circle at 35% 30%,${blend(role('nameRed'), role('plate'), 80)} 0%,${role('nameRed')} 55%,${blend(role('nameRed'), role('shadow'), 72)} 100%);box-shadow:0 0 0 ${r(0.125)} ${veil(role('nameRed'), 35)},${lift('contact')};color:${role('plate')};font:${fontOf('label')};font-style:normal;line-height:1}
${P}-next::after{content:"\\21B5";position:absolute;bottom:${r(SPACE.sm)};inset-inline-end:${r(SPACE.sm + SPACE.xs + OVERLAP)};font:${fontOf('label')};color:${role('inkQuiet')}}
${P}-option:focus{outline:none}
${P}-option:focus-visible{z-index:3;${ring(`${EDGE},${lift('lifted')}`)}}
${P}-option.chosen:focus-visible{${ring(`${FRAME_CHOSEN},${lift('contact')}`)}}
${P}-use{background-color:${role('plate')};background-image:${RULED};background-position:0 ${r(0.4)};font:${fontOf(NOTE)};font-size:${r(1.0625)};color:${role('inkLoud')}}
${P}-note{display:block;flex-basis:100%;margin-top:${r(SPACE.xs)};padding-top:${r(SPACE.xs)};border-top:${r(SPACE.hair)} dotted ${role('hairline')};font:${fontOf(NOTE)};letter-spacing:${r(NOTE.size * (NOTE.tracking ?? 0))};color:${role('inkLoud')}}
${P}-empty{max-width:22rem;margin:${r(SPACE.lg)} ${r(SPACE.xs)} 0;padding:${r(SPACE.sm)} ${r(SPACE.md)};border-radius:${RADIUS.control};background-color:${role('plate')};background-image:${PAPER};box-shadow:${lift('contact')};font:${fontOf(NOTE)};color:${role('inkPlain')};overflow-wrap:anywhere;transform:rotate(-0.8deg)}
${P}-quiet{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
${P}-option${P}-flight{position:absolute;z-index:5;margin:0;pointer-events:none;animation:none;transform:none;background-color:${role('plate')};background-image:${PAPER};box-shadow:${FRAME_CHOSEN},${lift('lifted')}}
@keyframes hc-journal-picker-in{from{opacity:0;transform:perspective(60rem) rotateX(28deg) scale(0.22)}40%{opacity:1}to{opacity:1;transform:none}}
@keyframes hc-journal-picker-slide{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes hc-journal-picker-deal{from{opacity:0;transform:perspective(${NEAR}) translate(-${r(SPACE.xl)},-${r(SPACE.xxl + SPACE.xs)}) rotate(-16deg) scale(0.9)}}
@keyframes hc-journal-picker-write{from{opacity:0;transform:rotate(1.4deg) scale(0.94)}to{opacity:1;transform:none}}
@keyframes hc-journal-picker-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){${P}{animation:hc-journal-picker-fade ${STATE} linear both}${P}-list{animation:none}${P}-title,${P}-write,${P}-write:hover,${P}-write:active,${P}-heading,${P}-empty{transform:none}${P}-write{transition:box-shadow ${STATE} linear}${P}-search{animation:hc-journal-picker-fade ${STATE} linear both}${P}-option,${P}-option:hover,${P}-option:active,${P}-next{--hc-turn:var(--hc-lie,0deg);--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;scale:none}${P}-nearest ${P}-option{--hc-turn:calc(var(--hc-lie,0deg) / 2)}${P}-option{transition:box-shadow ${STATE} linear,background-color ${STATE} linear;animation:hc-journal-picker-fade ${STATE} linear backwards;animation-delay:0ms}${P}-flight{display:none}}
`

/** Give the surface the panel's sheet, once. */
function pickerSheet(host: HTMLElement): void {
  if (host.querySelector('style[data-journal-sheet="picker"]')) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = 'picker'
  style.textContent = PICKER_CSS
  host.appendChild(style)
}
