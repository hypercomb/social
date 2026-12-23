// revolucionstyle.com/journal/post/journal-post-page.ts
//
// THE PAGE A PHONE POSTS A SMOKE FROM (W1-09). Someone in the room scans the
// leader's code and lands on the leader's page with `#post=`; the post bee
// (journal-post.drone.ts) reads the pool and hands this file what to draw.
//
//   THE FORM   the owner's posting pattern (pools/entry-parts-tray.ts): a rail
//              of parts beside a surface that starts EMPTY and holds only what
//              is put on it, by a drag or by the add press in a part's details.
//              The parts: the name the poster goes by, the cigar, each aspect
//              the form offers (the moment first, by default), a few lines,
//              and the ratings (the room's board drawn flat, journal/marks,
//              by the board's own model and words). An aspect part is answered by HANDLING, not
//              typing (journal-art-direction.md, "Rich interaction, not work
//              UX"): the answers people in the room already chose lie there
//              as paper tags that lift under the pointer; pressing one flies
//              it onto the part, where it sits chosen, and pressing it there
//              sends it back. The text field is behind "Write your own",
//              never first. A tag carries the answer's stored spelling (the
//              starter id), so what is posted is the value, whatever the
//              language the tag was read in (CT6). Every tag is the kit's
//              paper tag (decor/kit/parts/tag/tag-page.ts).
//   FLAVOUR    is chosen on the ONE wheel (W3-R16), never on chips of the
//              page's own: the flavour part wears the wheel, small; pressed,
//              the wheel rises from it (`options.wheel`, which the post bee
//              hands in: wheel/flavour-wheel-hold.ts), and what it holds lies
//              on the part as the wheel's own tags (wheel/flavour-tag.ts),
//              each of which opens the wheel again. Words the wheel does not
//              hold are written behind "Write your own". Where no wheel can
//              be had, the part falls back to the room's tags and the words.
//   THE STAMP  posts it (W3-R17): the stamp set out on a page (stamp-page.ts),
//              the same stamp the flat page and the wall set out. Pressed,
//              its card turns up: who can read the smoke and what the host
//              keeps; pressed again, the smoke is posted; the wax that lands
//              on the room's token, pressed, takes it back. No button of the
//              page's own posts anything.
//   THE ROOM   under the form, read back from the host: tonight's posts, the
//              ones of the same cigar as the one typed, and the choices used.
//
// Every move has its keyboard and touch path (each tag and press is a button)
// and its reduced-motion form (the tag is simply there, nothing flies).
//
// PURE DOM. No IoC, no network, no EffectBus, no registration. Every word is
// handed in or read through journal-post-words.ts; every listener belongs to
// the page and goes with it. Words reach the page as text only.

import { entryPartsTray, type EntryPartDrop } from '../../../pools/entry-parts-tray.js'
import { ENTRY_LIMITS } from '../../../pools/open-entries.js'
import { CIGAR_RECORD_FIELDS, CIGAR_RECORD_LIMITS, type CigarField } from '../../cigar/cigar-record.js'
import { foldValue } from '../../cigar/cigar-words.js'
import { cardSheet } from '../../decor/kit/parts/card/card.js'
import { LIE } from '../../decor/kit/parts/lie.js'
import { TAG_WORDS_CLASS, flyTagFrom, handleTag, makeTag, tagSheet } from '../../decor/kit/parts/tag/tag-page.js'
import { FLAVOUR_WORD, flavourOf } from '../../wheel/flavor-data.js'
import { flavourTag, flavourWheelMark } from '../../wheel/flavour-tag.js'
import { WHEEL_GROUND, type FlavourWheelHold, type FlavourWheelOpener } from '../../wheel/flavour-wheel-hold.js'
import { JOURNAL_LIMITS } from '../entry/journal-document.js'
import { markPegs, markRow, marksHint, type MarkRowHandle } from '../marks/marks-flat.js'
import { markName, marksWord } from '../marks/marks-words.js'
import { entryCard, entryPaper } from '../wall/wall-card.js'
import { journalWord } from '../words/journal-words.js'
import type { JournalFormDocument } from '../offer/journal-form.js'
import { POST_PART, aspectPart, type JournalPostFields } from './journal-post-entry.js'
import { ensureJournalPostStyles } from './journal-post-style.js'
import { postLabel, postWord, type PostWordKey } from './journal-post-words.js'
import { stampPage, type StampPageView } from './stamp-page.js'

// ── what the page is handed ─────────────────────────────────────────────────

/** One posted smoke as a card shows it: every word already in the reader's language. */
export interface RoomCard {
  readonly member: string
  /** Its row's signature, as the wall knows it: how its card lies. Left out, its member's. */
  readonly sig?: string
  /** The title it was posted under, and its day: with the cigar, what its card is named by, as the wall names it. */
  readonly title?: string
  readonly when?: number
  /** The cigar as the wall writes it (journal/wall/wall-read.ts `cigarLine`), or '' for none. */
  readonly cigar: string
  /** The name the poster typed. */
  readonly by: string
  readonly own: boolean
  readonly lines?: string
  /** Each aspect answered: its label and its answers' labels. */
  readonly answers: readonly { readonly label: string; readonly values: readonly string[] }[]
  /** Each mark: its label and the mark (read by the one model of marks, journal/marks). */
  readonly marks: readonly { readonly label: string; readonly mark: number }[]
}

/** One answer people chose: how it reads, how many chose it, and what pressing it adds (its stored spelling: the starter id, or the text). */
export interface RoomChip {
  readonly label: string
  readonly stored: string
  readonly count: number
}

/** What the room says back. */
export interface RoomView {
  readonly tonight: readonly RoomCard[]
  /** `asked`: a cigar is typed; `cards`: others of it. */
  readonly same: { readonly asked: boolean; readonly cards: readonly RoomCard[] }
  /** Per aspect word the form offers: the answers chosen in the room. */
  readonly choices: readonly { readonly word: string; readonly chips: readonly RoomChip[] }[]
  /** One quiet line about the reading ('' for none). */
  readonly note: string
  /** A post can be made here now: only then does an empty room invite one. */
  readonly offered: boolean
}

export interface JournalPostPageOptions {
  /** The pool's title. */
  readonly title: string
  onClose(): void
  /** Something on the surface changed: the caller measures again. */
  onInput(): void
  onPost(): void
  onTakeBack(): void
  /** Try again: ask the host once more for the same code. */
  onRetry?(): void
  /** How the one flavour wheel is opened for the flavour part (wheel/flavour-wheel-hold.ts): null where there is none. */
  wheel?: FlavourWheelOpener
}

export interface JournalPostPageHandle {
  readonly element: HTMLElement
  setTitle(title: string): void
  /** The pool's state as one sentence, and when it ends ('' for no end line). */
  setState(words: string, ends?: string): void
  setRetry(on: boolean): void
  focus(): void
  /** Draw the form for these words, or take it away (null). The same form again keeps what is on the surface. */
  setForm(form: JournalFormDocument | null): void
  /** What is on the surface now. */
  fields(): JournalPostFields
  /** How full the post is: '' says nothing; `near` and `over` are said firmly. */
  setMeasure(words: string, tone?: 'quiet' | 'near' | 'over'): void
  setActions(actions: { readonly post: boolean; readonly takeBack: boolean; readonly posted: boolean; readonly sending?: 'post' | 'back' | null }): void
  /** What a press came to. A refusal naming a part (`at`) is said under that part, or beside its add press when it is not on the surface. */
  setSaid(words: string, tone?: 'plain' | 'good' | 'bad', at?: string): void
  /** The room read back; null takes it away. */
  setRoom(room: RoomView | null): void
  dispose(): void
}

// ── marks ───────────────────────────────────────────────────────────────────

const SVG = 'http://www.w3.org/2000/svg'
/** Each part's icon, as strokes in a 24 box, 1.6 wide (the style rule `.hc-jpost-mark`). */
const MARKS: Readonly<Record<string, readonly string[]>> = {
  [POST_PART.name]: ['M12 12.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5'],
  [POST_PART.cigar]: ['M3 13.5h14.5a2 2 0 0 0 0-4H3Z', 'M7.5 9.5v4', 'M20.5 8c.8-1 .8-2.2 0-3.2', 'M22 9.2c1-1.4 1-3 0-4.4'],
  [POST_PART.lines]: ['M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16Z', 'M13.5 6.5l4 4'],
  [POST_PART.ratings]: ['M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z'],
}

/**
 * The aspects' icons, by the CT6 aspect word, in the same strokes: the moment
 * a crescent, flavour a leaf, strength a flame, pairing a glass. A word the
 * form offers that has none here wears the tag, so the rail never falls back
 * to a bare letter.
 */
const ASPECT_MARKS: Readonly<Record<string, readonly string[]>> = {
  moment: ['M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1Z'],
  flavour: ['M4.5 19.5C4.5 10.6 10.6 4.5 19.5 4.5c0 8.9-6.1 15-15 15Z', 'M4.5 19.5l8.5-8.5'],
  strength: ['M12 21c3.6 0 6-2.4 6-5.8 0-3.6-2.6-5.6-3.6-9.2-1.8 1.6-2.4 3.4-2.4 5-1.4-.8-2-2.2-2-3.6C7.6 9.2 6 11.8 6 15.2 6 18.6 8.4 21 12 21Z'],
  pairing: ['M7 3.5h10l-.8 6.2a4.2 4.2 0 0 1-8.4 0Z', 'M12 14v6', 'M8.5 20.5h7'],
}
const TAG_MARK: readonly string[] = ['M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.1 7.1a1 1 0 0 1-1.4 0Z', 'M8 8h.01']

/** The signs a said line wears (journal-art-direction.md 2.3): alert never alone, and a tick for what went well. */
const SIGNS = {
  alert: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z', 'M12 8v4.6', 'M12 16h.01'],
  tick: ['M5 12.5l4.5 4.5L19 7.5'],
} as const satisfies Record<string, readonly string[]>

const strokes = (paths: readonly string[], className: string): SVGSVGElement => {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', className)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  for (const d of paths) {
    const path = document.createElementNS(SVG, 'path')
    path.setAttribute('d', d)
    svg.append(path)
  }
  return svg
}

/** A sign before a said line: the words beside it are the message, the sign only marks it. */
const signOf = (sign: keyof typeof SIGNS): SVGSVGElement => strokes(SIGNS[sign], 'hc-jpost-mark hc-jpost-sign')

/** A line said with its sign (none for plain): the sign, then the words in a span of their own. */
const signed = (words: string, sign: keyof typeof SIGNS | null): Node[] =>
  words ? [...(sign ? [signOf(sign)] : []), Object.assign(document.createElement('span'), { textContent: words })] : []

const markOf = (key: string): SVGSVGElement | null => {
  const paths = key.startsWith('aspect:') ? ASPECT_MARKS[key.slice('aspect:'.length)] ?? TAG_MARK : MARKS[key]
  if (!paths) return null
  return strokes(paths, 'hc-jpost-mark')
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag)
  if (className) made.className = className
  if (text !== undefined) made.textContent = text
  return made
}

const CIGAR_WORDS: Readonly<Record<CigarField, PostWordKey>> = {
  brand: 'journal.post.cigar.brand',
  line: 'journal.post.cigar.line',
  vitola: 'journal.post.cigar.vitola',
  wrapper: 'journal.post.cigar.wrapper',
  origin: 'journal.post.cigar.origin',
}

let pagesMade = 0

/** Build the page. Its caller reads the pool, mounts it, and acts on what a press asks. */
export function journalPostPage(options: JournalPostPageOptions): JournalPostPageHandle {
  const doc = document
  ensureJournalPostStyles(doc)
  // Every answer is the kit's paper tag: its sheet, once.
  tagSheet(doc)
  // The room's slips are the entry's card: its sheet, once.
  cardSheet(doc.head ?? doc.documentElement)
  const serial = `hc-jpost-${++pagesMade}`
  let disposed = false
  let form: JournalFormDocument | null = null
  const offs: (() => void)[] = []
  const on = (target: EventTarget, type: string, handler: (event: Event) => void): void => {
    target.addEventListener(type, handler)
    offs.push(() => target.removeEventListener(type, handler))
  }
  const changed = (): void => { if (!disposed) options.onInput() }

  // ── the frame ───────────────────────────────────────────────────────────

  // The page is a dialog over the shell. Opening focus lands on the dialog itself, never on its
  // heading: a ring drawn on a title nobody can act on is the first thing a guest would see.
  const root = el('section', 'hc-jpost')
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-labelledby', `${serial}-title`)
  root.tabIndex = -1
  // The page owns its surface: without this the hive's wheel handler takes the wheel and nothing scrolls.
  root.setAttribute('data-consumes-wheel', '')
  // Set aside under the flavour wheel while it is up over the page.
  root.setAttribute(WHEEL_GROUND, '')
  const heading = el('h1', 'hc-jpost-title', options.title)
  heading.id = `${serial}-title`
  const closeWords = postWord('journal.post.close')
  const close = el('button', 'hc-jpost-tool', '×')
  close.type = 'button'
  close.title = closeWords
  close.setAttribute('aria-label', closeWords)
  on(close, 'click', () => options.onClose())
  const head = el('header', 'hc-jpost-head')
  head.append(heading, close)

  const state = el('p', 'hc-jpost-state')
  state.setAttribute('role', 'status')
  const ends = el('p', 'hc-jpost-quiet')
  ends.hidden = true
  const retry = el('button', 'hc-jpost-btn hc-jpost-retry', postWord('journal.post.retry'))
  retry.type = 'button'
  retry.hidden = true
  on(retry, 'click', () => {
    if (retry.hidden) return
    retry.hidden = true
    root.focus({ preventScroll: true })
    options.onRetry?.()
  })

  // ── a part ──────────────────────────────────────────────────────────────

  interface Part {
    readonly key: string
    readonly label: string
    readonly description: string
    readonly how: string
    readonly box: HTMLElement
    /** Where focus goes when it is added, and where a refusal about it is said. */
    readonly first: HTMLElement
  }

  /** One aspect the form offers: its chosen tags, the room's, and the words behind "Write your own". */
  interface Aspect {
    readonly word: string
    /** The wheel's word: answered on the one wheel. */
    readonly wheel: boolean
    /** The small wheel the part wears, its press; null where the part is not the wheel's. */
    readonly opener: HTMLButtonElement | null
    /** The wheel, while it is up for this part. */
    hold: FlavourWheelHold | null
    /** No wheel could be had: the part answers as any other. */
    wheelless: boolean
    picked: { readonly stored: string; readonly label: string }[]
    room: readonly RoomChip[]
    readonly pickedList: HTMLElement
    readonly offeredList: HTMLElement
    /** The room's tags and their caption, hidden when the room used none the part has not chosen. */
    readonly used: HTMLElement
    readonly write: HTMLButtonElement
    readonly writing: HTMLElement
    readonly field: HTMLInputElement
  }

  const bringIntoView = (element: HTMLElement): void => {
    try { element.scrollIntoView?.({ block: 'center', behavior: 'smooth' }) } catch { /* a page that cannot scroll says it where it stands */ }
  }

  /** A part's box: its icon and name, the press that takes it out, what it is for, then what it holds. */
  const partBox = (key: string, label: string, hint: string, body: readonly HTMLElement[], labelFor?: HTMLElement): HTMLElement => {
    const box = el('div', 'hc-jpost-part')
    box.dataset['part'] = key
    const caption = el(labelFor ? 'label' : 'span', 'hc-jpost-label', label)
    if (labelFor && caption instanceof HTMLLabelElement) {
      labelFor.id ||= `${serial}-${key.replace(/[^a-z0-9-]/gi, '-')}`
      caption.htmlFor = labelFor.id
    }
    const outWords = postWord('journal.post.parts.remove', { label })
    const out = el('button', 'hc-jpost-tool hc-jpost-out', '×')
    out.type = 'button'
    out.title = outWords
    out.setAttribute('aria-label', outWords)
    on(out, 'click', () => removePart(key))
    const top = el('div', 'hc-jpost-part-head')
    const mark = markOf(key)
    if (mark) top.append(mark)
    top.append(caption, out)
    box.append(top)
    if (hint) {
      const said = el('p', 'hc-jpost-hint', hint)
      said.id = `${serial}-${key.replace(/[^a-z0-9-]/gi, '-')}-hint`
      labelFor?.setAttribute('aria-describedby', said.id)
      box.append(said)
    }
    box.append(...body)
    return box
  }

  const lineField = (max: number, autocomplete: string): HTMLInputElement => {
    const field = el('input', 'hc-jpost-field')
    field.type = 'text'
    field.maxLength = max
    field.setAttribute('autocomplete', autocomplete)
    field.setAttribute('autocapitalize', 'words')
    on(field, 'input', () => { unmark(field); changed() })
    return field
  }

  // THE NAME
  const nameField = lineField(ENTRY_LIMITS.name, 'nickname')
  const nameLabel = postWord('journal.post.name')
  const namePart: Part = {
    key: POST_PART.name, label: nameLabel, description: postWord('journal.post.name.about'), how: '', first: nameField,
    box: partBox(POST_PART.name, nameLabel, postWord('journal.post.name.about'), [nameField], nameField),
  }

  // THE CIGAR: its five words, the brand first.
  const cigarFields = new Map<CigarField, HTMLInputElement>()
  const cigarGrid = el('div', 'hc-jpost-cigar')
  for (const field of CIGAR_RECORD_FIELDS) {
    const input = lineField(CIGAR_RECORD_LIMITS.word, 'off')
    input.dataset['cigar'] = field
    const label = el('label', '')
    label.append(el('span', 'hc-jpost-sub', postWord(CIGAR_WORDS[field])), input)
    cigarGrid.append(label)
    cigarFields.set(field, input)
  }
  const cigarLabel = postWord('journal.post.cigar')
  const cigarPart: Part = {
    key: POST_PART.cigar, label: cigarLabel, description: postWord('journal.post.cigar.about'), how: '',
    first: cigarFields.get('brand') as HTMLInputElement,
    box: partBox(POST_PART.cigar, cigarLabel, postWord('journal.post.cigar.about'), [cigarGrid]),
  }

  // A FEW LINES
  const linesField = el('textarea', 'hc-jpost-field')
  linesField.rows = 5
  linesField.maxLength = JOURNAL_LIMITS.text
  on(linesField, 'input', () => { unmark(linesField); changed() })
  const linesLabel = postWord('journal.post.lines')
  const linesPart: Part = {
    key: POST_PART.lines, label: linesLabel, description: postWord('journal.post.lines.about'), how: '', first: linesField,
    box: partBox(POST_PART.lines, linesLabel, postWord('journal.post.lines.about'), [linesField], linesField),
  }

  /** The surface: the post itself. It starts empty and holds only what was put on it. */
  const surface = el('div', 'hc-jpost-surface')
  surface.setAttribute('aria-label', postWord('journal.post.surface'))
  const emptyWords = el('p', 'hc-jpost-empty', postWord('journal.post.surface.empty'))

  /** Every part the form offers, in the rail's order; built again when the form changes, keeping what was typed. */
  let parts = new Map<string, Part>()
  let added: string[] = []
  const aspects = new Map<string, Aspect>()
  const marks = new Map<string, number>()
  const markRows = new Map<string, MarkRowHandle>()
  let saidAtTray = false

  const tray = entryPartsTray({
    title: postWord('journal.post.parts.title'),
    pick: postWord('journal.post.parts.pick'),
    add: postWord('journal.post.parts.add'),
    remove: postWord('journal.post.parts.take-out'),
    inEntry: postWord('journal.post.parts.in'),
    close: postWord('journal.post.close'),
    draw: key => markOf(key),
    surface,
    onAdd: (key, drop) => addPart(key, drop),
    onRemove: key => removePart(key),
  })
  offs.push(() => tray.dispose())

  const arrange = (): void => {
    const here = added.flatMap(key => { const one = parts.get(key); return one ? [one] : [] })
    surface.replaceChildren(...(here.length ? here.map(one => one.box) : [emptyWords]))
    surface.classList.toggle('is-empty', !here.length)
    tray.update([...parts.values()].map(one => ({ key: one.key, label: one.label, description: one.description, how: one.how, in: added.includes(one.key) })))
  }
  const dropIndex = (y: number): number => {
    for (const [index, key] of added.entries()) {
      const box = parts.get(key)?.box.getBoundingClientRect()
      if (box && y < box.top + box.height / 2) return index
    }
    return added.length
  }
  const addPart = (key: string, drop?: EntryPartDrop): void => {
    const one = parts.get(key)
    if (disposed || !one || added.includes(key)) return
    added.splice(drop ? dropIndex(drop.y) : added.length, 0, key)
    tray.say('')
    if (saidAtTray) { saidAtTray = false; clearSaid() }
    if (!drop) tray.choose(null)
    arrange()
    one.first.focus({ preventScroll: true })
    bringIntoView(one.box)
    changed()
  }
  const removePart = (key: string): void => {
    const one = parts.get(key)
    if (disposed || !one || !added.includes(key)) return
    if (wrong && one.box.contains(wrong.field)) unmark()
    added = added.filter(other => other !== key)
    arrange()
    if (!tray.focus(key)) root.focus({ preventScroll: true })
    changed()
  }

  // ── an aspect: tags handled, words written behind a press ──────────────

  /** A tag is one answer by its identity: the stored spelling folded. */
  const tagKey = (stored: string): string => foldValue(stored) || stored.trim().toLowerCase()

  /** Whether a part is answered on the one wheel now: its word is the wheel's, a wheel is handed in, and one could be had. */
  const onWheel = (one: Aspect): boolean => one.wheel && !!options.wheel && !one.wheelless

  /** An answer as the paper tag it lies as: a flavour as the wheel's own tag, anything else as the kit's, its words as given. */
  const tagOf = (one: Aspect, stored: string, words: string, as: 'button' | 'span', chosen: boolean): HTMLElement => {
    const tag = one.wheel ? flavourTag(doc, stored, { as, chosen }) : makeTag(doc, { words, chosen }, { as })
    if (one.wheel) {
      const said = tag.querySelector(`.${TAG_WORDS_CLASS}`)
      if (said) said.textContent = words
    }
    tag.classList.add('hc-jpost-token')
    tag.dataset['stored'] = stored
    if (as === 'button') handleTag(tag)
    return tag
  }

  /** Draw an aspect's tags: the chosen ones on the part, the room's others below them (never for a part on the wheel: the wheel offers every flavour). */
  const drawAspect = (one: Aspect): void => {
    const chosen = new Set(one.picked.map(tag => tagKey(tag.stored)))
    const wheel = onWheel(one)
    one.pickedList.replaceChildren(...one.picked.map(tag => {
      const item = el('li', '')
      const label = one.wheel ? flavourOf(tag.stored).label : tag.label
      const press = tagOf(one, tag.stored, label, 'button', true)
      press.classList.add('is-picked')
      if (wheel) {
        // A flavour is the wheel's to let go of: pressing it brings the wheel up again, rising from it.
        press.setAttribute('aria-label', postWord('journal.post.flavour.change', { value: label }))
        press.setAttribute('aria-haspopup', 'dialog')
        on(press, 'click', () => openWheel(one, press))
      } else {
        press.setAttribute('aria-label', postWord('journal.post.parts.remove', { label }))
        on(press, 'click', () => unpick(one, tag.stored, press.getBoundingClientRect()))
      }
      item.append(press)
      return item
    }))
    one.pickedList.hidden = !one.picked.length
    const offered = wheel ? [] : one.room.filter(chip => !chosen.has(tagKey(chip.stored)))
    one.offeredList.replaceChildren(...offered.map(chip => {
      const item = el('li', '')
      const press = tagOf(one, chip.stored, postWord('journal.post.room.chosen', { value: chip.label, count: chip.count }), 'button', false)
      press.setAttribute('aria-label', postWord('journal.post.aspect.use', { value: chip.label }))
      on(press, 'click', () => pick(one, chip, press.getBoundingClientRect()))
      item.append(press)
      return item
    }))
    one.used.hidden = !offered.length
    if (one.opener) one.opener.hidden = !wheel
  }

  /**
   * Bring the one wheel up for a part, rising from `from` (the small wheel,
   * or a chosen flavour's tag), on what the part already says. While it is up
   * the part lies as the wheel holds it; set down, the keys come back. Where
   * no wheel can be had, the part answers as any other, and its words open.
   */
  const openWheel = (one: Aspect, from: HTMLElement): void => {
    if (disposed || !options.wheel) return
    one.hold?.close()
    const hold = options.wheel({
      chosen: one.picked.map(tag => tag.stored),
      from: from.getBoundingClientRect(),
      changed: selected => {
        if (disposed) return
        const had = new Map(one.picked.map(tag => [tagKey(tag.stored), tag]))
        one.picked = selected.map(stored => had.get(tagKey(stored)) ?? { stored, label: flavourOf(stored).label })
        drawAspect(one)
        unmark()
        changed()
      },
      away: () => {
        one.hold = null
        if (disposed) return
        const back = from.isConnected ? from : one.picked.length ? tagIn(one.pickedList, one.picked[one.picked.length - 1]!.stored) : one.opener
        const lost = !document.activeElement || document.activeElement === document.body || !root.contains(document.activeElement)
        if (lost) (back ?? one.opener)?.focus({ preventScroll: true })
      },
    })
    if (hold) { one.hold = hold; return }
    one.wheelless = true
    drawAspect(one)
    openWriting(one)
  }

  const tagIn = (list: HTMLElement, stored: string): HTMLElement | null =>
    [...list.querySelectorAll<HTMLElement>('button')].find(press => tagKey(press.dataset['stored'] ?? '') === tagKey(stored)) ?? null

  /** Choose a tag the room used: it flies onto the part and sits there chosen. */
  const pick = (one: Aspect, chip: RoomChip, from: DOMRect | null): void => {
    if (disposed || one.picked.some(tag => tagKey(tag.stored) === tagKey(chip.stored))) return
    one.picked.push({ stored: chip.stored, label: chip.label })
    drawAspect(one)
    const landed = tagIn(one.pickedList, chip.stored)
    flyTagFrom(landed, from)
    landed?.focus({ preventScroll: true })
    unmark()
    changed()
  }

  /** Send a chosen tag back: to the room's tags when the room used it, else it is gone. */
  const unpick = (one: Aspect, stored: string, from: DOMRect | null): void => {
    if (disposed) return
    one.picked = one.picked.filter(tag => tagKey(tag.stored) !== tagKey(stored))
    drawAspect(one)
    const back = tagIn(one.offeredList, stored)
    flyTagFrom(back, from)
    ;(back ?? one.write).focus({ preventScroll: true })
    changed()
  }

  /** Open the words behind "Write your own" (or, when open with words in it, go to them). */
  const openWriting = (one: Aspect): void => {
    if (disposed) return
    if (!one.writing.hidden && !one.field.value.trim()) {
      one.writing.hidden = true
      one.write.setAttribute('aria-expanded', 'false')
      return
    }
    one.writing.hidden = false
    one.write.setAttribute('aria-expanded', 'true')
    one.field.focus({ preventScroll: true })
    bringIntoView(one.field)
  }

  /** The aspect parts and the ratings part for this form, built again only when the words change. */
  const drawForm = (next: JournalFormDocument): void => {
    const kept = parts
    parts = new Map<string, Part>([[POST_PART.name, namePart], [POST_PART.cigar, cigarPart]])
    for (const word of next.aspects) {
      const key = aspectPart(word)
      const before = kept.get(key)
      if (before) { parts.set(key, before); continue }
      const label = postLabel('aspect', word)
      const how = postWord('journal.post.aspect.about')
      const field = lineField(JOURNAL_LIMITS.value * 4, 'off')
      field.dataset['aspect'] = word
      field.id = `${serial}-${key.replace(/[^a-z0-9-]/gi, '-')}-words`
      field.setAttribute('aria-label', label)
      const hint = el('p', 'hc-jpost-hint', how)
      hint.id = `${field.id}-hint`
      field.setAttribute('aria-describedby', hint.id)
      const writing = el('div', 'hc-jpost-writing')
      writing.id = `${field.id}-box`
      writing.hidden = true
      writing.append(field, hint)
      const write = el('button', 'hc-jpost-write')
      write.type = 'button'
      write.setAttribute('aria-expanded', 'false')
      write.setAttribute('aria-controls', writing.id)
      write.append(strokes(MARKS[POST_PART.lines] as readonly string[], 'hc-jpost-mark'), el('span', '', postWord('journal.post.aspect.write')))
      const pickedList = el('ul', 'hc-jpost-tokens is-picked')
      pickedList.hidden = true
      const used = el('div', 'hc-jpost-used')
      const offeredList = el('ul', 'hc-jpost-tokens')
      used.append(el('p', 'hc-jpost-chips-label', postWord('journal.post.aspect.used')), offeredList)
      used.hidden = true
      // The wheel's word wears the wheel, small: the one way flavours are chosen.
      const wheel = foldValue(word) === foldValue(FLAVOUR_WORD)
      let opener: HTMLButtonElement | null = null
      if (wheel && options.wheel) {
        opener = el('button', 'hc-jpost-wheel')
        opener.type = 'button'
        opener.setAttribute('aria-haspopup', 'dialog')
        opener.append(flavourWheelMark(doc), el('span', '', postWord('journal.post.flavour.wheel')))
      }
      const one: Aspect = { word, wheel, opener, hold: null, wheelless: false, picked: [], room: [], pickedList, offeredList, used, write, writing, field }
      on(write, 'click', () => openWriting(one))
      if (opener) on(opener, 'click', () => openWheel(one, opener as HTMLButtonElement))
      aspects.set(word, one)
      const body = opener ? [pickedList, opener, used, write, writing] : [pickedList, used, write, writing]
      parts.set(key, { key, label, description: '', how, first: opener ?? write, box: partBox(key, label, '', body) })
      drawAspect(one)
    }
    parts.set(POST_PART.lines, linesPart)
    if (next.ratings.length) {
      const before = kept.get(POST_PART.ratings)
      const same = before && form && form.ratings.join(' ') === next.ratings.join(' ')
      if (same && before) parts.set(POST_PART.ratings, before)
      else {
        markRows.clear()
        const rows = el('div', 'hc-jpost-marks')
        // How to mark, in the board's own words, said once for every row.
        const hint = el('p', 'hc-marks-quiet', marksHint(journalWord))
        hint.id = `${serial}-marks-hint`
        rows.append(hint)
        // The board's rows, drawn flat (journal/marks/marks-flat.ts): a press sets a mark, a press on the mark held takes it back.
        for (const word of next.ratings) {
          const row = markRow({
            word,
            name: markName(word, journalWord),
            mark: marks.get(word) ?? 0,
            say: journalWord,
            describedBy: hint.id,
            onMark: mark => {
              if (mark) marks.set(word, mark)
              else marks.delete(word)
              paintMarks()
              changed()
            },
          })
          markRows.set(word, row)
          rows.append(row.element)
        }
        const label = postWord('journal.post.ratings')
        const how = postWord('journal.post.ratings.about')
        parts.set(POST_PART.ratings, {
          key: POST_PART.ratings, label, description: '', how,
          first: markRows.get(next.ratings[0] as string)?.holes[0] ?? rows,
          box: partBox(POST_PART.ratings, label, how, [rows]),
        })
        paintMarks()
      }
    }
    added = added.filter(key => parts.has(key))
    arrange()
  }

  const paintMarks = (): void => {
    for (const [word, row] of markRows) row.set(marks.get(word) ?? 0)
  }

  // ── the press, and what it came to ──────────────────────────────────────

  const measure = el('p', 'hc-jpost-measure')
  measure.setAttribute('aria-live', 'polite')
  measure.hidden = true
  // THE STAMP (W3-R17): the smoke is posted by the stamp set out on the page (stamp-page.ts), the same stamp
  // the flat page and the wall set out, never a button of this page's own. Its first press turns its card up:
  // who can read the smoke (the one reach a phone has, this room, with what the host keeps and for how long);
  // the second posts it, or posts the change; the wax that lands on the room's token, pressed, takes it back.
  // What it posts with is this room's own post (`onPost`, `onTakeBack`): a phone posts into a leader's pool,
  // not to a reach of a journal of its own, so the stamp's bus protocol has no seam to answer it here.
  let stage: 'shut' | 'open' = 'shut'
  let acts: { post: boolean; takeBack: boolean; posted: boolean; sending: 'post' | 'back' | null } =
    { post: false, takeBack: false, posted: false, sending: null }
  const stampView = (): StampPageView => {
    const sending = acts.sending
    const status = sending === 'post' ? postWord('journal.post.posting-press')
      : sending === 'back' ? postWord('journal.post.taking-back-press')
      : stage === 'shut' ? postWord('journal.post.stamp.open')
      : acts.post ? postWord(acts.posted ? 'journal.post.stamp.change' : 'journal.post.stamp.post')
      : acts.posted ? postWord('journal.post.stamp.posted') : ''
    return {
      stage: sending ? 'pressing' : stage,
      title: postWord('journal.post.stamp.title'),
      lines: [{ key: 'room', label: heading.textContent || postWord('journal.post.untitled'), chosen: true, open: true, posted: acts.posted }],
      sentence: postWord('journal.post.notice'),
      others: '',
      status,
      alert: false,
      stays: '',
      stands: acts.posted && !sending ? postWord('journal.post.stamp.stands') : '',
      act: sending ? status : stage === 'shut' ? postWord('journal.post.stamp.turn') : postWord(acts.posted ? 'journal.post.change' : 'journal.post.post'),
      take: postWord('journal.post.take-back'),
      fold: postWord('journal.post.stamp.fold'),
      ready: !sending && (stage === 'shut' || acts.post),
      takeable: !sending && acts.takeBack,
    }
  }
  const stamp = stampPage({
    stamp: () => {
      if (acts.sending) return
      if (stage === 'shut') { stage = 'open'; paintStamp(); return }
      if (acts.post) options.onPost()
    },
    // One reach: the room. There is nothing else to choose.
    choose: () => undefined,
    take: () => { if (!acts.sending && acts.posted && acts.takeBack) options.onTakeBack() },
    fold: () => { if (stage === 'open' && !acts.sending) { stage = 'shut'; paintStamp() } },
  }, doc)
  offs.push(() => stamp.dispose())
  function paintStamp(): void { if (!disposed) stamp.update(stampView()) }
  paintStamp()
  const actions = el('div', 'hc-jpost-actions')
  actions.append(stamp.element)
  const said = el('p', 'hc-jpost-said')
  said.setAttribute('role', 'status')

  let wrong: { field: HTMLElement; line: HTMLElement } | null = null
  const clearSaid = (): void => {
    said.replaceChildren()
    said.classList.remove('is-good', 'is-bad')
  }
  function unmark(field?: HTMLElement): void {
    if (!wrong || (field && wrong.field !== field)) return
    if (said.textContent === wrong.line.textContent) clearSaid()
    wrong.field.removeAttribute('aria-invalid')
    wrong.line.remove()
    wrong = null
  }

  const entry = el('div', 'hc-jpost-entry')
  // What the host keeps, and for how long, is said on the stamp's card, read before anything is posted.
  entry.append(surface, measure, actions, said)
  const formBox = el('div', 'hc-jpost-form')
  formBox.setAttribute('role', 'form')
  formBox.setAttribute('aria-label', postWord('journal.post.surface'))
  formBox.append(tray.rail, entry, tray.details)
  formBox.hidden = true

  // ── the room ────────────────────────────────────────────────────────────

  const room = el('section', 'hc-jpost-room')
  room.setAttribute('aria-labelledby', `${serial}-room`)
  room.hidden = true
  const roomTitle = el('h2', 'hc-jpost-room-title', postWord('journal.post.room.title'))
  roomTitle.id = `${serial}-room`
  const roomNote = el('p', 'hc-jpost-quiet')
  const section = (titleKey: PostWordKey): { box: HTMLElement; body: HTMLElement } => {
    const box = el('section', 'hc-jpost-section')
    const title = el('h3', 'hc-jpost-section-title', postWord(titleKey))
    const body = el('div', '')
    box.append(title, body)
    return { box, body }
  }
  const tonight = section('journal.post.room.tonight')
  const same = section('journal.post.room.same')
  const choices = section('journal.post.room.choices')
  room.append(roomTitle, roomNote, tonight.box, same.box, choices.box)

  const cardOf = (card: RoomCard): HTMLElement => {
    // The entry's card (journal/wall/wall-card.ts), laid as paper: a slip is read, never pressed. Named in the one shape
    // the wall names the same post by (its cigar and its day), and lying as its row lies there.
    const item = entryPaper(entryCard({ sig: card.sig || card.member, name: card.title ?? '', when: card.when }, {
      say: journalWord,
      cigar: { said: card.cigar, folded: false },
      by: postWord('journal.post.room.by', { name: card.by }),
      byClass: 'hc-jpost-card-by',
      size: 'small',
      lieRange: LIE.pile,
      className: 'hc-jpost-card',
    }), 'li')
    item.dataset['member'] = card.member
    // The participant's own, sealed with the card's wax dot.
    if (card.own) item.querySelector('.hc-jpost-card-by')?.append(el('span', 'hc-jpost-card-yours', postWord('journal.post.room.yours')))
    if (card.answers.length || card.marks.length) {
      const facts = el('dl', 'hc-jpost-card-facts')
      for (const answer of card.answers) {
        const row = el('div', '')
        row.append(el('dt', '', answer.label), el('dd', '', answer.values.join(', ')))
        facts.append(row)
      }
      for (const mark of card.marks) {
        const row = el('div', 'hc-jpost-card-marked')
        // The board's pegs, small, and the mark in words beside them.
        const dd = el('dd', 'hc-jpost-card-mark')
        dd.append(markPegs(mark.mark, { small: true }), el('span', '', marksWord('journal.marks.of', journalWord, { mark: mark.mark })))
        row.append(el('dt', '', mark.label), dd)
        facts.append(row)
      }
      item.append(facts)
    }
    if (card.lines) item.append(el('p', 'hc-jpost-card-lines', card.lines))
    return item
  }
  const cardsOf = (cards: readonly RoomCard[]): HTMLElement => {
    const list = el('ul', 'hc-jpost-cards')
    list.append(...cards.map(cardOf))
    return list
  }

  const drawRoom = (view: RoomView): void => {
    roomNote.textContent = view.note
    roomNote.hidden = !view.note
    tonight.body.replaceChildren(view.tonight.length ? cardsOf(view.tonight)
      : el('p', 'hc-jpost-quiet', postWord(view.offered ? 'journal.post.room.none' : 'journal.post.room.none-closed')))
    same.body.replaceChildren(!view.same.asked
      ? el('p', 'hc-jpost-quiet', postWord('journal.post.room.same.ask'))
      : view.same.cards.length ? cardsOf(view.same.cards) : el('p', 'hc-jpost-quiet', postWord('journal.post.room.same.none')))
    // Nothing chosen yet is said by the absence of the section: a count shows only above zero.
    const answered = view.choices.filter(one => one.chips.length)
    choices.box.hidden = !answered.length
    choices.body.replaceChildren(...answered.map(one => {
      const box = el('div', 'hc-jpost-choice')
      box.append(el('p', 'hc-jpost-chips-label', postLabel('aspect', one.word)))
      const list = el('ul', 'hc-jpost-tokens is-shown')
      const wheel = foldValue(one.word) === foldValue(FLAVOUR_WORD)
      for (const chip of one.chips) {
        const item = el('li', '')
        const words = postWord('journal.post.room.chosen', { value: wheel ? flavourOf(chip.stored).label : chip.label, count: chip.count })
        const tag = wheel ? flavourTag(doc, chip.stored) : makeTag(doc, { words }, { as: 'span' })
        if (wheel) { const said = tag.querySelector(`.${TAG_WORDS_CLASS}`); if (said) said.textContent = words }
        tag.classList.add('hc-jpost-token')
        item.append(tag)
        list.append(item)
      }
      box.append(list)
      return box
    }))
    // The same answers, as tags to handle, on each aspect's own part.
    for (const one of aspects.values()) {
      one.room = view.choices.find(choice => choice.word === one.word)?.chips ?? []
      drawAspect(one)
    }
  }

  const column = el('main', 'hc-jpost-column')
  column.append(state, ends, retry, formBox, room)
  const scroll = el('div', 'hc-jpost-scroll')
  scroll.append(column)
  root.append(head, scroll)
  parts = new Map<string, Part>([[POST_PART.name, namePart], [POST_PART.cigar, cigarPart], [POST_PART.lines, linesPart]])
  arrange()

  return {
    element: root,
    setTitle: title => { heading.textContent = title; paintStamp() },
    setState: (words, end = '') => {
      state.textContent = words
      ends.textContent = end
      ends.hidden = !end
    },
    setRetry: shown => { retry.hidden = !shown || !options.onRetry },
    focus: () => { if (!disposed) root.focus({ preventScroll: true }) },
    setForm: next => {
      if (disposed) return
      if (!next) { formBox.hidden = true; return }
      const sameWords = form && form.aspects.join(' ') === next.aspects.join(' ') && form.ratings.join(' ') === next.ratings.join(' ')
      if (!sameWords) drawForm(next)
      form = next
      formBox.hidden = false
    },
    fields: () => {
      const has = (key: string): boolean => added.includes(key)
      const answers: Record<string, string> = {}
      for (const [word, one] of aspects) {
        if (!has(aspectPart(word))) continue
        // The chosen tags by their stored spelling (an id stays an id), then whatever was written.
        answers[word] = [...one.picked.map(tag => tag.stored), one.field.value].filter(text => text.trim()).join(', ')
      }
      const ratings: Record<string, number> = {}
      for (const word of form?.ratings ?? []) { const mark = marks.get(word); if (mark) ratings[word] = mark }
      const cigar: Partial<Record<CigarField, string>> = {}
      for (const [field, input] of cigarFields) cigar[field] = input.value
      return {
        name: has(POST_PART.name) ? nameField.value : '',
        aspects: answers,
        ...(has(POST_PART.cigar) ? { cigar } : {}),
        ...(has(POST_PART.lines) ? { lines: linesField.value } : {}),
        ...(has(POST_PART.ratings) ? { ratings } : {}),
      }
    },
    setMeasure: (words, tone = 'quiet') => {
      // Over is a failure: alert ink, so never alone (journal-art-direction.md 2.3).
      measure.replaceChildren(...signed(words, tone === 'over' ? 'alert' : null))
      measure.hidden = !words
      measure.classList.toggle('is-near', tone === 'near')
      measure.classList.toggle('is-over', tone === 'over')
    },
    setActions: next => {
      const sending = next.sending ?? null
      acts = { post: next.post, takeBack: next.takeBack, posted: next.posted, sending }
      paintStamp()
      actions.setAttribute('aria-busy', String(sending !== null))
    },
    setSaid: (words, tone = 'plain', at) => {
      unmark()
      tray.say('')
      saidAtTray = false
      // A refusal wears the alert sign beside its words; what went well wears a tick, in plain ink.
      said.replaceChildren(...signed(words, tone === 'bad' ? 'alert' : tone === 'good' ? 'tick' : null))
      said.classList.toggle('is-good', tone === 'good')
      said.classList.toggle('is-bad', tone === 'bad')
      if (disposed || !words || tone === 'plain') return
      // A refusal about a part not on the surface (or about holding none) is said where that part is offered.
      const missing = tone !== 'bad' || !at ? null
        : at === POST_PART.parts ? [...parts.keys()].find(key => key !== POST_PART.name && !added.includes(key)) ?? null
          : parts.has(at) && !added.includes(at) ? at : null
      if (missing) {
        saidAtTray = true
        tray.choose(missing)
        tray.say(words)
        tray.details.querySelector('.hc-parts-said')?.prepend(signOf('alert'))
        tray.focus(missing)
        bringIntoView(tray.details)
        return
      }
      const field = tone !== 'bad' || !at ? null : parts.get(at)?.first ?? null
      if (!field || !field.isConnected) { bringIntoView(said); return }
      const line = el('p', 'hc-jpost-wrong')
      line.append(...signed(words, 'alert'))
      line.setAttribute('role', 'alert')
      field.setAttribute('aria-invalid', 'true')
      ;(parts.get(at as string)?.box ?? field).append(line)
      wrong = { field, line }
      field.focus({ preventScroll: true })
      bringIntoView(field)
    },
    setRoom: view => {
      if (disposed) return
      if (!view) { room.hidden = true; return }
      drawRoom(view)
      room.hidden = false
    },
    dispose: () => {
      if (disposed) return
      disposed = true
      for (const one of aspects.values()) { one.hold?.close(); one.hold = null }
      for (const off of offs.splice(0)) off()
      root.remove()
    },
  }
}
