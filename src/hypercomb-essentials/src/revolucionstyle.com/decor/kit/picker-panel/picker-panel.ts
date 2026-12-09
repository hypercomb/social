// revolucionstyle.com/decor/kit/picker-panel/picker-panel.ts
//
// THE PICKER PANEL: the one surface every picker opens in.
//
// A tray that comes out of the thing pressed, beside what it decides: the
// question as its title, and the answers dealt onto a felt-lined well below
// it as cards, a row of suggestions first when there are any, then the
// answers family by family. The seals open it through the choices seam
// (scene/seams/choices.ts); a picker that comes later opens the same tray, so
// every picker searches, moves and chooses the same way.
//
// THINGS YOU HANDLE, NOT A FORM (art direction, "Rich interaction, not work
// UX"). The tray grows out of the point that was pressed. The answers are
// cards with weight: they rest at a slight turn with a soft shadow, rise and
// tilt toward the pointer, settle when pressed, and the one chosen is set
// down dark with a tick while a copy of it flies to the sheet. No answer wears
// a border; shadow and plate carry its edge, gilt only rings focus. With
// reduced motion nothing travels: every change is a fade at the state time.
//
// WRITING IS BEHIND A GESTURE. The search field is not the first thing seen:
// a quiet "write your own" under the title opens it, and so does any letter
// typed anywhere in the tray. The field searches the answers and, where a
// picker takes them, offers the words typed as an answer of their own.
//
// KEYBOARD FIRST. It opens with the first answer focused (where the pointer
// is coarse, the tray itself, so nothing is lit before a finger chooses). The
// arrow keys, Home and End move among the answers; Enter or Space chooses; a
// letter opens the field with that letter in it; Down from the field goes
// back into the answers and Up from the first answer goes back up. Enter in
// the field chooses the answer it names, else the first it finds, else the
// words as typed, and never while an input method is still composing. Escape
// belongs to the scene (it closes the tray and gives the focus back). While
// the tray is up the hive's own shortcuts are held (`keymap:suppress`), so a
// key meant for it never moves, removes or opens anything behind it.
//
// TOUCH. Every answer and control is at least 2.75rem each way. A press
// chooses; a press anywhere outside the tray is "that will do" (`away`).
//
// VALUES (CT6). An answer keeps its starter id when it has one; words typed
// are offered as an answer of their own unless they already name one, in
// which case they ARE that one (picker-match.ts). An answer once chosen shows
// a tick and a dark card, and stays chosen.
//
// LOOK. Every colour is a role of the look (look/journal-look.ts), read
// through the scene's CSS variables, with the daylight value behind each one
// for a host that sets none. No colour is written here.
//
// Framework-free DOM. Registers nothing; the caller holds what it opens.

import { EffectBus } from '@hypercomb/core'
import {
  EASE, ELEVATION, FOCUS, LOOK, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE,
  easeCss, fontOf, lookVar, rem, type ElevationName, type LookToken,
} from '../../look/journal-look.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { enterChoice, finds, itemKey, offersTyped, saidKey, typedText, type PickerItem } from './picker-match.js'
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
  /** Where the participant was, on the surface: the tray grows out of it. */
  readonly at?: { readonly x: number; readonly y: number } | null
}

/** Room kept between the panel and the surface's edges, and between it and
 *  what it stands beside, in CSS pixels (the surface is measured in them). */
const MARGIN = 8
const GAP = 12

/** Where a chosen answer flies, for each panel put in its place. */
const TOWARD = new WeakMap<HTMLElement, { readonly x: number; readonly y: number }>()

/**
 * Put a panel up where it belongs: beside the thing it decides for, not over
 * it, so the line can be watched as it fills; with no room beside it, kept to
 * the surface's right edge. Level with where the participant was. Never off
 * the surface. It grows out of the point pressed, and a chosen answer flies
 * toward the middle of the thing beside it.
 */
export function placePickerPanel(panel: HTMLElement, host: HTMLElement, place: PickerPlace): void {
  const wide = panel.offsetWidth, tall = panel.offsetHeight
  const edge = place.beside ? place.beside.x + place.beside.width / 2 + GAP : host.clientWidth
  const x = Math.max(MARGIN, Math.min(host.clientWidth - wide - MARGIN, edge))
  const y = Math.max(MARGIN, Math.min(host.clientHeight - tall - MARGIN, (place.at?.y ?? host.clientHeight / 2) - tall / 2))
  panel.style.left = `${x}px`
  panel.style.top = `${y}px`
  // The point it grows from, in its own terms: where the press was, else its
  // near edge, the side the page is on.
  const from = place.at ? { x: place.at.x - x, y: place.at.y - y } : { x: 0, y: tall / 2 }
  panel.style.setProperty('--hc-picker-origin', `${Math.round(from.x)}px ${Math.round(from.y)}px`)
  if (place.beside) TOWARD.set(panel, { x: place.beside.x, y: place.beside.y ?? place.at?.y ?? y + tall / 2 })
  else TOWARD.delete(panel)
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

  const panel = document.createElement('div')
  panel.className = `hc-journal-picker${extra('')}`
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', ask.label ?? ask.title)
  panel.setAttribute('aria-describedby', `${id}-keys`)
  panel.tabIndex = -1

  const head = document.createElement('div')
  head.className = 'hc-journal-picker-head'
  const title = document.createElement('div')
  title.className = `hc-journal-picker-title${extra('-title')}`
  title.id = `${id}-title`
  title.textContent = ask.title
  head.appendChild(title)

  // The field waits behind a quiet "write your own"; a letter opens it too.
  const write = document.createElement('button')
  write.type = 'button'
  write.className = 'hc-journal-picker-write'
  write.textContent = WORDS.write(typedAllowed)
  write.setAttribute('aria-controls', `${id}-search`)
  write.setAttribute('aria-expanded', 'false')
  head.appendChild(write)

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

  const section = (heading: string | undefined, headingClass: string, rowClass: string): HTMLElement => {
    const group = document.createElement('div')
    group.className = 'hc-journal-picker-section'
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
    // Dealt one after another, as cards are.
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

  // The suggestions, then the answers family by family. A family is a run of
  // answers under one heading; answers with none sit in a row of their own.
  if (ask.suggestions?.length) {
    const row = section(WORDS.suggested(), '', ' hc-journal-picker-suggested')
    for (const item of ask.suggestions) add(item, row, true)
  }
  let family: string | undefined
  let row: HTMLElement | null = null
  for (const item of ask.items) {
    if (!row || item.group !== family) {
      family = item.group
      row = section(family, extra('-group'), extra('-row'))
    }
    add(item, row, false)
  }

  // The words typed, offered as an answer of their own, made only while they
  // are; and every typed answer chosen, kept in a row of its own.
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

  /** Open the field (it waits behind "write your own"), and give it the keys. */
  const reveal = (): void => {
    if (field.hidden) {
      field.hidden = false
      write.hidden = true
      write.setAttribute('aria-expanded', 'true')
    }
    field.focus({ preventScroll: true })
  }
  /** Put it back behind its gesture once it holds nothing and is left. */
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
        // Last: the answers on offer come first, and with none it stands
        // right under the word that says so.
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

  /** A chosen answer's copy flies to the sheet and is gone, while the answer
   *  itself is set down in the tray. Nothing travels with reduced motion, or
   *  where the surface cannot animate, or with nowhere to fly. */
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
    const dx = toward.x - (left + from.width / 2), dy = toward.y - (top + from.height / 2)
    const flight = copy.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${Math.round(dx * 0.7)}px,${Math.round(dy * 0.7)}px) scale(0.8) rotate(-3deg)`, opacity: 0.9, offset: 0.7 },
      { transform: `translate(${Math.round(dx)}px,${Math.round(dy)}px) scale(0.5) rotate(-5deg)`, opacity: 0 },
    ], { duration: MOTION.depth, easing: easeCss(EASE.arrive), fill: 'forwards' })
    const gone = (): void => copy.remove()
    flight.addEventListener?.('finish', gone)
    flight.addEventListener?.('cancel', gone)
  }

  // ── the pointer: cards lean toward it ───────────────────────────────

  list.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reduced()) return
    const card = (event.target as Element | null)?.closest?.('button.hc-journal-picker-option') as HTMLButtonElement | null
    if (!card) return
    const box = card.getBoundingClientRect()
    if (!box.width || !box.height) return
    const across = Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1))
    const down = Math.max(-1, Math.min(1, (event.clientY - box.top) / box.height * 2 - 1))
    card.style.setProperty('--hc-lean-y', `${(across * 5).toFixed(2)}deg`)
    card.style.setProperty('--hc-lean-x', `${(-down * 6).toFixed(2)}deg`)
  })
  list.addEventListener('pointerout', event => {
    const card = (event.target as Element | null)?.closest?.('button.hc-journal-picker-option') as HTMLButtonElement | null
    if (!card || card.contains(event.relatedTarget as Node | null)) return
    card.style.removeProperty('--hc-lean-y')
    card.style.removeProperty('--hc-lean-x')
  })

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
    const answer = (event.target as Element | null)?.closest?.('button.hc-journal-picker-option') as HTMLButtonElement | null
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
    // An input method starting to compose writes in the field.
    if (event.isComposing || event.keyCode === 229 || event.key === 'Process') { reveal(); return }
    if (event.key === 'Backspace') {
      event.preventDefault()
      if (field.hidden) return
      field.value = field.value.slice(0, -1)
      reveal()
      filter()
      return
    }
    // A letter typed anywhere in the tray opens the field with it.
    if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      field.value += event.key
      reveal()
      filter()
    }
  })

  // ── the hive's shortcuts are held while it is up ────────────────────
  //
  // The keymap listens on the window before anything here hears a key, and a
  // focused answer is not a text field, so without this an arrow would move
  // the hive's selection and Backspace remove its tiles behind the tray.

  EffectBus.emit('keymap:suppress', { reason: id })
  let held = true
  let watch: MutationObserver | null = null
  /** Let go of everything the tray holds outside itself. Once. */
  const release = (): void => {
    open = false
    window.removeEventListener('pointerdown', outside, true)
    watch?.disconnect()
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

  // A tray taken off its surface by whoever holds the surface (the scene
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

// ── the sheet ─────────────────────────────────────────────────────────

/** A role as CSS: the scene's variable, with the daylight value behind it for
 *  a surface that sets none. */
const role = (token: LookToken): string => lookVar(token).replace(/\)$/, `,${LOOK[token]})`)

/** A length in rem, rounded so the sheet reads cleanly. */
const r = (amount: number): string => rem(Math.round(amount * 10000) / 10000)

/** The look's shadow at a strength, through the scene's variable, so an
 *  evening setting's shadow is the one thrown. */
const shade = (alpha: number): string => `color-mix(in srgb,${role('shadow')} ${Math.round(alpha * 100)}%,transparent)`

/** An elevation as a `box-shadow`, thrown in the setting's shadow. */
const lift = (level: ElevationName): string =>
  ELEVATION[level].map(layer => `${r(layer.x)} ${r(layer.y)} ${r(layer.blur)} ${r(layer.spread)} ${shade(layer.alpha)}`).join(',')

const TOUCH = r(TOUCH_MIN_REM)
const STATE = `${MOTION.state}ms`
const SETTLE = `${MOTION.settle}ms`
const DEPTH = `${MOTION.depth}ms`
const ARRIVE = easeCss(EASE.arrive)
const RISE = r(SPACE.xs - SPACE.hair)
/** The focus ring, cased in plate so it holds on a chosen card as on the well;
 *  the thing's own height kept under it. */
const ring = (beneath?: string): string => `outline:${r(FOCUS.width)} solid ${role('gilt')};outline-offset:${r(FOCUS.offset)};`
  + `box-shadow:0 0 0 ${r(FOCUS.offset + FOCUS.width + FOCUS.casing)} ${role('plate')}${beneath ? `,${beneath}` : ''}`
const P = '.hc-journal-picker'

/** The panel's manners, given to its surface once. */
export const PICKER_CSS = `
${P}{position:absolute;z-index:4;box-sizing:border-box;display:flex;flex-direction:column;width:min(24rem,calc(100% - 1rem));max-height:min(70%,40rem);margin:0;padding:0;overflow:hidden;border:0;border-radius:${RADIUS.card};background:${role('plate')};box-shadow:${lift('rest')};color:${role('inkPlain')};font:${fontOf('body')};text-align:start;transform-origin:var(--hc-picker-origin,0 50%);animation:hc-journal-picker-in ${DEPTH} ${ARRIVE} both}
${P}:focus{outline:none}
${P}:focus-visible{${ring(lift('rest'))}}
${P} [hidden]{display:none!important}
${P}-head{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:${r(SPACE.xs)};padding:${r(SPACE.md)} ${r(SPACE.lg)} ${r(SPACE.sm)}}
${P}-title{margin:0;font:${fontOf('title')};color:${role('inkLoud')};overflow-wrap:anywhere}
${P}-write{box-sizing:border-box;display:inline-flex;align-items:center;gap:${r(SPACE.xs)};min-height:${TOUCH};min-width:${TOUCH};max-width:100%;margin:0 0 0 -${r(SPACE.sm)};padding:0 ${r(SPACE.sm)};border:0;border-radius:${RADIUS.control};background:transparent;color:${role('inkPlain')};font:${fontOf('caption')};text-align:start;overflow-wrap:anywhere;text-decoration:underline;text-decoration-color:${role('gilt')};text-underline-offset:${r(SPACE.xs)};cursor:pointer;-webkit-tap-highlight-color:transparent;transition:color ${STATE} ease}
${P}-write::before{content:"\\270E";font-style:normal;text-decoration:none;display:inline-block}
@media (hover:hover){${P}-write:hover{color:${role('inkLoud')}}}
${P}-write:focus{outline:none}
${P}-write:focus-visible{${ring()}}
${P}-search{box-sizing:border-box;width:100%;min-height:${TOUCH};margin:0;padding:0 ${r(SPACE.md)};border:${r(SPACE.hair)} solid ${role('gilt')};border-radius:${RADIUS.control};background:${role('plate')};color:${role('inkLoud')};font:${fontOf('control')};-webkit-appearance:none;appearance:none;animation:hc-journal-picker-fade ${STATE} linear both}
${P}-search::-webkit-search-cancel-button,${P}-search::-webkit-search-decoration{-webkit-appearance:none;appearance:none}
${P}-search::placeholder{color:${role('inkQuiet')};opacity:1}
${P}-search:focus{${ring()}}
${P}-list{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:${r(SPACE.xs)} ${r(SPACE.lg)} ${r(SPACE.lg)};background:${role('sunk')};box-shadow:inset 0 ${r(SPACE.hair * 2)} ${r(SPACE.sm)} ${shade(0.14)},inset 0 -${r(SPACE.hair)} 0 ${shade(0.06)}}
${P}-section{margin-top:${r(SPACE.md)}}
${P}-heading{margin:0 0 ${r(SPACE.sm)};font:${fontOf('label')};letter-spacing:${r(TYPE.label.size * (TYPE.label.tracking ?? 0))};color:${role('inkQuiet')}}
${P}-row{display:flex;flex-wrap:wrap;gap:${r(SPACE.sm)} ${r(SPACE.sm + SPACE.xs)};padding:${r(SPACE.xs)} 0}
${P}-option{--hc-turn:0deg;--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;position:relative;box-sizing:border-box;display:inline-flex;flex-flow:row wrap;align-items:center;min-height:${TOUCH};min-width:${TOUCH};max-width:100%;margin:0;padding:${r(SPACE.sm)} ${r(SPACE.md)};border:0;border-radius:${RADIUS.card};background:${role('plate')};box-shadow:${lift('rest')};color:${role('inkPlain')};font:${fontOf('control')};text-align:start;overflow-wrap:anywhere;cursor:pointer;-webkit-tap-highlight-color:transparent;transform:perspective(24rem) translateY(var(--hc-rise)) rotate(var(--hc-turn)) rotateX(var(--hc-lean-x)) rotateY(var(--hc-lean-y));transition:transform ${STATE} ${ARRIVE},box-shadow ${STATE} ease,background-color ${STATE} ease,color ${STATE} ease;animation:hc-journal-picker-deal ${SETTLE} ${ARRIVE} backwards;animation-delay:calc(${MOTION.state}ms + var(--hc-deal,0) * 24ms)}
${P}-option:nth-child(3n+1){--hc-turn:-0.6deg}
${P}-option:nth-child(3n+2){--hc-turn:0.5deg}
@media (hover:hover){${P}-option:hover{--hc-rise:-${RISE};box-shadow:${lift('lifted')};color:${role('inkLoud')}}}
${P}-next{--hc-rise:-${RISE};box-shadow:${lift('lifted')}}
${P}-option:active{--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;box-shadow:${lift('contact')};transition-duration:${Math.round(MOTION.state / 2)}ms}
${P}-option.chosen{--hc-rise:0rem;background:${role('inkLoud')};color:${role('plate')};box-shadow:${lift('contact')}}
${P}-option.chosen::before{content:"\\2713";margin-inline-end:${r(SPACE.xs)};font-weight:600}
${P}-next::after{content:"\\21B5";margin-inline-start:${r(SPACE.sm)};opacity:0.8}
${P}-option:focus{outline:none}
${P}-option:focus-visible{${ring(lift('lifted'))}}
${P}-use{font-style:italic}
${P}-note{display:block;flex-basis:100%;font:${fontOf('caption')};color:${role('inkQuiet')}}
${P}-option.chosen ${P}-note{color:${role('plate')}}
${P}-empty{margin:${r(SPACE.md)} 0 0;font:${fontOf('caption')};color:${role('inkQuiet')}}
${P}-quiet{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
${P}-flight{position:absolute;z-index:5;margin:0;pointer-events:none;animation:none;box-shadow:${lift('lifted')}}
@keyframes hc-journal-picker-in{from{opacity:0;transform:scale(0.4)}55%{opacity:1}to{opacity:1;transform:none}}
@keyframes hc-journal-picker-deal{from{opacity:0;transform:perspective(24rem) translateY(-${r(SPACE.md)}) rotate(-4deg) scale(0.92)}}
@keyframes hc-journal-picker-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){${P}{animation:hc-journal-picker-fade ${STATE} linear both}${P}-option{transform:none;transition:box-shadow ${STATE} linear,background-color ${STATE} linear,color ${STATE} linear;animation:hc-journal-picker-fade ${STATE} linear backwards;animation-delay:0ms}${P}-flight{display:none}}
`

/** Give the surface the panel's sheet, once. */
function pickerSheet(host: HTMLElement): void {
  if (host.querySelector('style[data-journal-sheet="picker"]')) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = 'picker'
  style.textContent = PICKER_CSS
  host.appendChild(style)
}
