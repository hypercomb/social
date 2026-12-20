// revolucionstyle.com/journal/wall/wall-card.ts
//
// ONE ENTRY CARD (W3-R12). The card an entry is dealt as, wherever entries
// are dealt: the wall, a published door, the room's pile and the phone's
// slips. It is the kit's card (decor/kit/parts/card/card.ts, R04), never a
// card drawn again: paper with its own edge, lying as its row lies, picked up
// under the pointer, turned over on its long edge. What this file adds is
// only what an ENTRY puts on that card:
//
//   - ITS NAME, IN ONE SHAPE. A card is named by the cigar and the day, in
//     the reader's language (`entryCardName`), the shape the hive names an
//     entry by when it is made (entry/entry-create.ts `entryTitle`), on every
//     surface, and that is what a reader is read. UNDER A BAND that already
//     says the cigar (a pile on the wall, a door, the room), the face prints
//     only the day: the cigar's words are still the card's, kept for a
//     reader, but the eye is not shown the band's words again (`banded`).
//   - THE NAME ITS WRITER GAVE IT, pencilled under that, where it is one a
//     person gave: never the tile's machine name (`2026-12-18-d5aaa7`), and
//     never a day (an older build titled entries with their day and hour),
//     which the card already says (`entryOwnName`).
//   - WHO WROTE IT, pencilled under the name (`wallWriterWords`).
//   - ITS COVER STILL, in the card's window, where the row offers one.
//   - ITS BACK, turned to by a press: the writer's name signed in the hand,
//     the name they gave it, the cigar, the day in a gilt postmark, and
//     every place it was offered. The whole back is the press that turns it
//     face up.
//   - THE BAND a pile of one cigar's cards lies under (`entryBand`): the
//     maker's band of the band part (decor/kit/parts/band/band.ts, R07),
//     the cigar's name and its counts on the cartouche.
//
// A card laid inside something that is itself pressed (the room's pile is one
// press; a phone's slip is not pressed at all) is the same card laid as paper
// (`entryPaper`): a press inside a press is not a thing HTML has. Paper laid
// so is not handled: it neither lifts nor straightens under the pointer
// (`ENTRY_CARD_CSS`), so it never offers a press it does not have.
//
// Framework-free DOM. Registers nothing, reads nothing. Every colour is a
// role of the look, laid in the look's recipes.

import { BAND_ROOT, bandPrint, makerBandElement } from '../../decor/kit/parts/band/band.js'
import { CARD_CLASS, CARD_LIES, CARD_PAPER, makeCard, type CardSize, type PageCard } from '../../decor/kit/parts/card/card.js'
import { LIE, lie, type LieRange } from '../../decor/kit/parts/lie.js'
import { fontOf, type TypeStyle, TYPE } from '../../decor/look/journal-look.js'
import { PAPER_EDGE, lift, role } from '../../decor/look/surfaces.js'
import type { WallCard, WallGroup } from './wall-read.js'
import { flavourTag } from '../../wheel/flavour-tag.js'
import FRAGMENT from './words/words.json'

export type WallSay = (key: string, params?: Record<string, string | number>) => string

/** The class every part an entry writes on a card is named under. */
export const ENTRY_CARD = 'hc-journal-wall'

/** A count in words, or '' when there is none to say. Never "0 entries". */
export function wallCountWords(say: WallSay, key: string, count: number): string {
  return Number.isFinite(count) && count > 0 ? say(key, { count }) : ''
}

/** Who a card is by, in one line: the profile name, else the name a poster typed (said as typed), else where it came from. */
export function wallWriterWords(say: WallSay, card: Pick<WallCard, 'writer'> & { readonly hosts?: readonly string[] }): string {
  const writer = card.writer
  if (writer.name) return say('journal.wall.card.by', { name: writer.name })
  if (writer.typed) return say('journal.wall.card.typed', { name: writer.typed })
  const host = card.hosts?.[0] ?? writer.host
  return writer.domain ? say('journal.wall.card.from', { host }) : say('journal.wall.card.someone', { host })
}

/** How a card lies on the table: a small turn and a small nudge, the same for every reader of the same row. */
export function wallLie(sig: string): { turn: number; nudge: number } {
  return lie(sig, LIE.table)
}

const lang = (): string | undefined => (typeof document !== 'undefined' && document.documentElement.lang) || undefined

/** A day in the reader's language, '' for none. */
export function wallDay(seconds: number | undefined, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  if (!Number.isSafeInteger(seconds) || (seconds as number) <= 0) return ''
  try {
    return new Intl.DateTimeFormat(lang(), options).format(new Date((seconds as number) * 1000))
  } catch { return '' }
}

/** Several hosts in one phrase, as the language joins a list. */
export function wallList(items: readonly string[]): string {
  try { return new Intl.ListFormat(lang(), { style: 'long', type: 'conjunction' }).format(items) } catch { return items.join(', ') }
}

/** A tile's machine name, as the journal mints one (entry/entry-name.ts):
 *  the cigar's words, the day and six hex. Never a name to show. */
const MACHINE_NAME = /^(?:[\p{L}\p{N}]+-)*\d{4}-\d{2}-\d{2}-[0-9a-f]{6}$/u

/** Whether a row's name is the tile's machine name, not one a person gave it. */
export const isMachineName = (name: string): boolean => MACHINE_NAME.test(String(name ?? '').trim())

/** A digit of any script, as its value: Unicode keeps every script's decimal
 *  digits in runs of ten, nought to nine, so a digit's value is how far it
 *  stands from the start of its run. */
const asciiDigit = (digit: string): string => {
  const at = digit.codePointAt(0) ?? 0
  let start = at
  while (at - start < 60 && /\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--
  return String((at - start) % 10)
}

/** Words as a name is compared: marks and format marks off, every digit in
 *  ASCII, every run of spaces one space, lowercase. */
const foldName = (text: string): string =>
  String(text ?? '').normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '').replace(/\p{Nd}/gu, asciiDigit)
    .replace(/\s+/gu, ' ').toLocaleLowerCase()

/** The languages the hive speaks: the locales of the wall's own words. */
const SPOKEN = Object.keys(FRAGMENT)

/** How a day was written as an entry's title (entry/entry-create.ts
 *  `entryTitle`), in a language: the day, and the day with its hour. */
const dayForms = new Map<string, readonly Intl.DateTimeFormat[]>()
const formsIn = (locale: string): readonly Intl.DateTimeFormat[] => {
  let forms = dayForms.get(locale)
  if (!forms) {
    try {
      forms = [new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }), new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })]
    } catch { forms = [] }
    dayForms.set(locale, forms)
  }
  return forms
}

/** An hour as a clock writes it, and the most letters a clock puts by it (am, 오전, 午前, Uhr). */
const HOUR = /\d{1,2}[:.]\d{2}/gu
const HOUR_LETTERS = 4

/**
 * Whether a row's name says nothing but its day (and perhaps its hour),
 * after the cigar's words: the title an older build gave every entry, in
 * any language the hive speaks ("Dec 18, 2026", "18 déc. 2026, 11:46",
 * "2026年12月18日", "Padrón 1964 Torpedo, Dec 18, 2026"). Its own day is
 * looked for as each language writes it, and the day either side of it,
 * where the writer's clock stood in another zone; what is left may be an
 * hour, in any zone. A name a person gave says more.
 */
export function isDayName(name: string, when: number | undefined, cigar = ''): boolean {
  if (!Number.isSafeInteger(when) || (when as number) <= 0) return false
  let rest = foldName(name)
  const said = foldName(cigar).trim()
  if (said) rest = rest.split(said).join(' ')
  const locales = [...new Set([lang(), ...SPOKEN].filter((one): one is string => !!one))]
  const bare = (text: string): boolean => {
    const left = text.replace(HOUR, ' ')
    return !/\p{N}/u.test(left) && (left.match(/\p{L}/gu) ?? []).length <= (left === text ? 0 : HOUR_LETTERS)
  }
  for (const days of [0, -1, 1]) {
    const at = new Date(((when as number) + days * 86_400) * 1000)
    for (const locale of locales) {
      for (const form of formsIn(locale)) {
        let day = ''
        try { day = foldName(form.format(at)).trim() } catch { day = '' }
        if (day && rest.includes(day) && bare(rest.replace(day, ' '))) return true
      }
    }
  }
  return false
}

/** The cigar a card is of, as it is written: the row's own words, else its
 *  pile's heading. `folded`: they are a record's lowercase words. */
export interface EntryCigar {
  readonly said: string
  readonly folded: boolean
}

export function entryCigar(row: WallCard, group?: Pick<WallGroup, 'cigar' | 'label' | 'folded'>): EntryCigar {
  const said = row.cigarSaid || (group?.cigar ? group.label : '')
  const folded = row.cigarSaid ? row.cigarFolded === true : group?.folded === true
  return { said, folded: folded && !!said }
}

/** A record's lowercase words set in capitals for the eye: each word's first
 *  letter. The words themselves are untouched wherever they are kept. */
export const forTheEye = (cigar: EntryCigar): string =>
  cigar.folded ? cigar.said.replace(/(^|[\s-])(\p{Ll})/gu, (_all, before: string, letter: string) => before + letter.toLocaleUpperCase(lang())) : cigar.said

/** The cigar and the day as the reader's language joins a short list, in
 *  parts: which words are the cigar's, which the day's, and what joins them. */
function nameParts(said: string, day: string): readonly { readonly text: string; readonly part: 'cigar' | 'day' | 'join' }[] {
  try {
    let element = 0
    return new Intl.ListFormat(lang(), { style: 'short', type: 'unit' }).formatToParts([said, day])
      .map(part => part.type === 'element'
        ? { text: part.value, part: element++ === 0 ? 'cigar' as const : 'day' as const }
        : { text: part.value, part: 'join' as const })
  } catch {
    return [{ text: said, part: 'cigar' }, { text: ', ', part: 'join' }, { text: day, part: 'day' }]
  }
}

/**
 * An entry's name on a card, in ONE shape for every surface: the cigar and
 * the day, joined as the reader's language joins a short list ("Padrón 1964
 * Torpedo, Dec 18, 2026"), or the day alone where no cigar is named. Only a
 * row with no day keeps the name it came with, and then never the tile's
 * machine name: the cigar stands instead, else "An entry".
 */
export function entryCardName(say: WallSay, row: Pick<WallCard, 'name'> & { readonly when?: number | undefined }, cigar: string): string {
  const said = cigar.trim()
  const day = wallDay(row.when)
  if (day) return said ? nameParts(said, day).map(part => part.text).join('') : day
  const name = String(row.name ?? '').trim()
  if (name && !isMachineName(name)) return name
  return said || say('journal.wall.card.entry')
}

/** Whether a name says only the cigar's words (a post is titled by its cigar). */
const onlyCigar = (name: string, cigar: string): boolean => {
  const said = foldName(cigar).trim()
  return !!said && !/[\p{L}\p{N}]/u.test(foldName(name).split(said).join(' '))
}

/** The name a writer gave their entry, where it is one a person gave and the
 *  card does not already say: not the tile's machine name, not the card's own
 *  name, not only its cigar, not only a day. '' for none. */
export function entryOwnName(row: Pick<WallCard, 'name'> & { readonly when?: number | undefined }, shown: string, cigar = ''): string {
  const name = String(row.name ?? '').trim()
  return name && !isMachineName(name) && name !== shown && !onlyCigar(name, cigar) && !isDayName(name, row.when, cigar) ? name : ''
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** What an entry tasted of, on its back: each flavour as the wheel's own tag
 *  (wheel/flavour-tag.ts), the same tag it is chosen as on the post page and
 *  shown as on the flat page, tied on in its order. Read, never pressed: the
 *  whole back is the press that turns the card. None where it tasted of nothing. */
function flavoursOnBack(flavours: readonly string[] | undefined): HTMLElement[] {
  if (!flavours?.length) return []
  const list = make('span', `${ENTRY_CARD}-back-flavours`)
  for (const one of flavours) list.append(flavourTag(document, one))
  return [list]
}

/** The day on a card's back, as a postmark: the weekday, the day and month, the year. Empty where there is no day. */
function postmark(when: number | undefined): HTMLElement {
  const mark = make('span', `${ENTRY_CARD}-postmark`)
  const parts = [['day', wallDay(when, { weekday: 'long' })], ['date', wallDay(when, { day: 'numeric', month: 'long' })], ['year', wallDay(when, { year: 'numeric' })]] as const
  if (parts.every(([, text]) => !text)) return mark
  mark.setAttribute('role', 'img')
  mark.setAttribute('aria-label', wallDay(when, { dateStyle: 'full' }))
  for (const [part, text] of parts) {
    if (!text) continue
    const line = make('span', `${ENTRY_CARD}-postmark-${part}`, text)
    line.setAttribute('aria-hidden', 'true')
    mark.append(line)
  }
  return mark
}

/**
 * Under a band, the name printed as the day alone: the card's first words,
 * its whole name in one shape, are split into the cigar's part and the
 * day's, and the cigar's (with what joins it to the day) is kept for a
 * reader and not shown, since the band says it. A name with no cigar or no
 * day is printed as it is.
 */
function underBand(face: HTMLElement, said: string, day: string): void {
  const title = face.firstChild
  if (!said || !day || !(title instanceof Text)) return
  const name = make('span', `${ENTRY_CARD}-name`)
  for (const part of nameParts(said, day)) {
    const piece = make('span', part.part === 'day' ? `${ENTRY_CARD}-name-day` : `${ENTRY_CARD}-name-said`, part.text)
    name.append(piece)
  }
  if (name.textContent !== title.textContent) return
  face.replaceChild(name, title)
}

/** What an entry is dealt from: its row's name, its day and its key; who wrote it and where it was offered, for a card that turns. */
export type EntryCardRow = Pick<WallCard, 'sig' | 'name'> & {
  readonly when?: number | undefined
  readonly writer?: WallCard['writer']
  readonly hosts?: readonly string[]
  /** What it tasted of, as the entry keeps it: written on its back as the wheel's own tags. */
  readonly flavours?: readonly string[]
}

/** How an entry is dealt. */
export interface EntryCardOptions {
  readonly say: WallSay
  /** The cigar, as the card writes it (`entryCigar`). */
  readonly cigar: EntryCigar
  /** How large: `full` on a wall or a door, `small` in a pile or on a slip. */
  readonly size: CardSize
  /** How far from square it lies. Left out: as a card on a table. */
  readonly lieRange?: LieRange
  /** Whether it can be turned over to its back. */
  readonly back?: boolean
  /** Its cover still: left out, no window; null, a window waiting for its picture; a URL, the picture. */
  readonly picture?: string | null
  /** Who wrote it, in words; left out, the wall's own words for its writer. '' for none. */
  readonly by?: string
  /** It lies under a band that names its cigar: its face prints the day, not the cigar again. */
  readonly banded?: boolean
  /** Extra classes on the card's face. */
  readonly className?: string
  /** Extra classes on who wrote it. */
  readonly byClass?: string
}

/**
 * Deal an entry as a card: the kit's card with the entry's name, the name
 * its writer gave it, who wrote it, its cover still, and (where it turns) its
 * back written. The surface lays `element` and listens on it; the face and
 * the back are the presses.
 */
export function entryCard(row: EntryCardRow, options: EntryCardOptions): PageCard {
  const say = options.say
  const cigar = forTheEye(options.cigar)
  const name = entryCardName(say, row, cigar)
  const by = options.by ?? (row.writer ? wallWriterWords(say, { writer: row.writer, ...(row.hosts ? { hosts: row.hosts } : {}) }) : '')
  const card = makeCard({
    title: name,
    ...(by ? { note: by, noteClass: `${ENTRY_CARD}-by${options.byClass ? ` ${options.byClass}` : ''}` } : {}),
    ...(options.picture !== undefined ? { picture: options.picture } : {}),
    ...(options.back ? { back: true } : {}),
    size: options.size,
    lie: row.sig,
    lieRange: options.lieRange ?? LIE.table,
    className: `${ENTRY_CARD}-face${options.className ? ` ${options.className}` : ''}`,
  })
  const face = card.face
  face.dataset['sig'] = row.sig
  if (options.banded) {
    face.dataset['banded'] = ''
    underBand(face, cigar.trim(), wallDay(row.when))
  }
  const own = entryOwnName(row, name, cigar)
  if (own) face.firstChild?.after(make('span', `${ENTRY_CARD}-own`, own))
  if (card.back) {
    // A face that turns over says so at its foot, under its words: the face
    // keeps the room the hint takes (`data-turns`), so the two never lie one
    // over the other.
    face.dataset['turns'] = ''
    face.append(make('span', `${ENTRY_CARD}-hint`, say('journal.wall.card.turn')))
    const back = card.back
    const sign = make('span', `${ENTRY_CARD}-back-sign`)
    if (by) sign.append(make('bdi', '', by))
    const hosts = row.hosts?.length ? row.hosts : row.writer ? [row.writer.host] : []
    back.append(
      sign,
      ...(own ? [make('span', `${ENTRY_CARD}-back-name`, own)] : []),
      make('span', `${ENTRY_CARD}-back-cigar`, cigar),
      ...flavoursOnBack(row.flavours),
      postmark(row.when),
      ...(hosts.length ? [make('span', `${ENTRY_CARD}-back-where`, say('journal.wall.card.where', { hosts: wallList(hosts) }))] : []),
      make('span', `${ENTRY_CARD}-back-hint`, say('journal.wall.card.turn-back')),
    )
  }
  return card
}

/** The mark paper laid by `entryPaper` wears: it is read, never handled. */
export const ENTRY_PAPER = 'paper'

/**
 * The same card laid as paper, not pressed: for a card inside something that
 * is itself the press (the room's pile), or that is not pressed at all (a
 * phone's slip). Its face's words, window, size and lie, on an element of
 * `tag`. A card with a back is never laid as paper: it is turned by a press.
 */
export function entryPaper(card: PageCard, tag: 'span' | 'div' | 'li' = 'span'): HTMLElement {
  const face = card.face
  const paper = document.createElement(tag)
  paper.className = face.className
  for (const [key, value] of Object.entries(face.dataset)) if (value !== undefined) paper.dataset[key] = value
  paper.dataset['laid'] = ENTRY_PAPER
  paper.style.cssText = face.style.cssText
  paper.append(...face.childNodes)
  return paper
}

/** The name a writer gave, pencilled small under the card's own. */
const OWN: TypeStyle = { ...TYPE.caption, weight: 500 }

/**
 * What every surface that deals entry cards lays beside the card's own sheet
 * (`cardSheet`), after it: the name under a band printed as its day alone,
 * the cigar's words kept for a reader; the name the writer gave, pencilled;
 * and paper laid by `entryPaper` left as it lies under the pointer and a
 * press (the kit's card is lifted, straightened and sat down by them, and
 * paper is none of those): no lift, no straightening, no rise over the cards
 * beside it, no pointer.
 */
export const ENTRY_CARD_CSS = [
  `.${ENTRY_CARD}-name-said{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}`,
  `.${ENTRY_CARD}-own{display:block;flex-basis:100%;margin-top:0.125rem;font:${fontOf(OWN)};color:${role('inkPlain')};overflow-wrap:anywhere}`,
  `.${CARD_CLASS}[data-laid="${ENTRY_PAPER}"]{cursor:inherit}`,
  `@media (hover:hover){.${CARD_CLASS}[data-laid="${ENTRY_PAPER}"]:hover{--hc-turn:${CARD_LIES};--hc-rise:0rem;scale:none;z-index:auto;background-image:${CARD_PAPER};box-shadow:${PAPER_EDGE},${lift('rest')}}}`,
  `.${CARD_CLASS}[data-laid="${ENTRY_PAPER}"]:active{--hc-rise:0rem;scale:none;box-shadow:${PAPER_EDGE},${lift('rest')}}`,
].join('\n')

/** The cigar a pile is of, as its band says it: its heading, set in capitals
 *  for the eye where it is a record's lowercase words. */
export function entryBandName(say: WallSay, group: Pick<WallGroup, 'cigar' | 'label' | 'folded'>): string {
  if (!group.cigar) return say('journal.wall.group.unnamed')
  return group.label || say('journal.wall.group.unspelled')
}

/**
 * The band a pile of one cigar's cards lies under: the maker's band, its
 * print the cigar's own, and on its cartouche the cigar's name and its
 * counts ('' for none). `tag`: a `header` over a pile on a page (its name a
 * heading), a `span` inside a press. Its look is the band part's
 * (`makerBandStyle`), laid once by the surface.
 */
export function entryBand(
  say: WallSay,
  group: Pick<WallGroup, 'cigar' | 'label' | 'folded'>,
  counts: string,
  tag: 'header' | 'span',
  className: string,
): HTMLElement {
  const phrasing = tag === 'span'
  const name = make(phrasing ? 'span' : 'h2', `${BAND_ROOT}-name ${ENTRY_CARD}-group-name`, entryBandName(say, group))
  if (!group.cigar) name.dataset['unnamed'] = ''
  // A heading all in lowercase is set in capitals for the eye; the words themselves are untouched.
  else if (group.folded && group.label) name.dataset['folded'] = ''
  const content: Node[] = [name]
  if (counts) content.push(make(phrasing ? 'span' : 'p', `${BAND_ROOT}-line ${ENTRY_CARD}-counts`, counts))
  return makerBandElement({ print: group.cigar ? bandPrint(group.label) : 'cream', tag, className }, ...content)
}
