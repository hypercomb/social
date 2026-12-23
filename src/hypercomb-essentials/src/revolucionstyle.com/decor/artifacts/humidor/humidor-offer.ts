// revolucionstyle.com/decor/artifacts/humidor/humidor-offer.ts
//
// WHAT THE HUMIDOR OFFERS: the cigars in it as cards, the few laid nearest,
// and what choosing one comes to. Pure: no page, no renderer, no store, no
// IoC; whoever calls it hands it the catalog, the entries and the words.
//
// THE CARDS ARE THE CATALOG (cigar/catalog-sources.ts): the union of the
// cigars the participant wrote and the cigars others offered on the hosts
// they read, one card per record signature. Nothing else is ever dealt. A
// cigar nobody wrote is never a card, there is no stock and no starter list
// (D-25, D-31), and an empty catalog deals no card: the drawer then has its
// blank card only, "write your own". Each card's id is its record's
// signature (CT5), so the entry keeps the cigar itself and never its words.
//
// EVERY CARD SAYS WHERE IT CAME FROM, pencilled under it (the picker panel's
// `note`): written by you, offered by others, or both, in the catalog's own
// words (`journal.cigar.source.<source>`); then the vitola's measure, to
// scale, where its words name one of the twelve (the one size table,
// cigar/cigar-form.ts), and
// the wrapper's shade where they name one of the nine. NO PRICE AND NO BUY
// CONTROL: a card is a cigar people smoked, never a thing for sale (D-16).
//
// THE SUGGESTIONS are the match engine's (discovery/match.ts) over entries
// the caller hands over, asked with what this entry already says
// (`humidorQuery`): cigars whose smokers said the same things, best first.
// Only a cigar the catalog holds is laid nearest, so a suggestion is always
// one of the cards, wearing its sources, with how many people said so and
// what they said. The cigar already chosen is never suggested again.
//
// THE DRAWER deals each cigar once: the ones laid nearest go first, under
// their own heading, and are not dealt again among the rest
// (`humidorDrawer`). A maker the catalog holds more than one cigar of is a
// family, under its name; a maker with one cigar is not made a family of one.
// A card's label always says the whole cigar, maker first: it is what the
// page's first line reads when the card is chosen.
//
// CHOOSING a card names its record (`humidorPicked`), by its id, or by its
// words given back (as written, or in the page's language). Words written on
// the blank card that name one cigar of the catalog and no other name that
// cigar (`humidorNamed`). Other words are read as a cigar's words
// (`humidorWords`): a maker the catalog already knows is read as that maker,
// what follows it up to the vitola as its line, so a new cigar of a known
// maker is never a maker of its own; a vitola said last, in English or in the
// page's language, is its vitola.

import type { DecorChoice, DecorValue } from '../../kit/decor.js'
import { catalogSourceKey, matchCatalog, type CatalogCigar } from '../../../cigar/catalog-sources.js'
import type { CigarWords } from '../../../cigar/cigar-record.js'
import { foldValue, isValueId } from '../../../cigar/cigar-words.js'
import { choiceLabelKey } from '../../../journal/choices/choice-list.js'
import { suggestCigars, type MatchEntry, type MatchOptions, type MatchQuery } from '../../../discovery/match.js'
import { MOMENT_WORD } from '../../../experience/moment-words.js'
import { FLAVOUR_WORD } from '../../../wheel/flavor-data.js'
import { HUMIDOR_KEYS, type HumidorSay } from './humidor-words.js'
import { CIGAR_VITOLAS, CIGAR_VITOLA_SIZES, shadeOf, vitolaOf } from '../../../cigar/cigar-form.js'

/** One cigar as a card in the drawer: its words, its maker (the family it is
 *  dealt in), its record's signature, and where it came from. */
export interface HumidorCard extends DecorChoice {
  readonly label: string
  readonly group?: string
  /** The record's signature (CT5). */
  readonly id: string
  /** Pencilled under it: its sources, its measure, its shade. */
  readonly note?: string
}

/** The draft word the entry's cigar is held under: a record's signature. */
export const HUMIDOR_CIGAR_WORD = 'cigar'

/** The words a suggestion is asked with, where the entry holds anything
 *  under them: what it tasted of, the moment, how strong, what it was
 *  paired with. */
export const HUMIDOR_ASKS: readonly string[] = Object.freeze([FLAVOUR_WORD, MOMENT_WORD, 'strength', 'pairing'])

/** How many are laid nearest, at the most. */
export const HUMIDOR_SUGGESTIONS_MAX = 4

/** What goes between two things pencilled on one card. */
const APART = ' · '

const SIG = /^[0-9a-f]{64}$/

/** The language the page speaks, for numbers and lists. */
const pageLanguage = (): string => {
  try { return (globalThis as { document?: Document }).document?.documentElement?.lang || 'en' } catch { return 'en' }
}

/** A number as the page's language writes it (4.5, 4,5). */
const numeral = (value: number): string => {
  try { return new Intl.NumberFormat(pageLanguage(), { maximumFractionDigits: 2 }).format(value) } catch { return String(value) }
}

/** Several things as the page's language lists them. */
const listed = (items: readonly string[]): string => {
  try { return new Intl.ListFormat(pageLanguage(), { type: 'conjunction' }).format(items) } catch { return items.join(', ') }
}

/** A record's folded word as words: hyphens to spaces, each word begun with
 *  its capital, as a maker's name is written. */
const unfolded = (fold: string | undefined): string =>
  (fold ?? '').split('-').filter(Boolean).map(word => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(' ')

/** A word of a cigar: as someone wrote it where the catalog heard it so,
 *  else its record's fold, unfolded. */
const wordOf = (cigar: CatalogCigar, field: keyof CigarWords): string =>
  cigar.written?.[field]?.trim() || unfolded(cigar.record[field])

/** A starter answer's name (`journal.choice.<word>.<id>`), or `fallback`. */
const named = (say: HumidorSay, word: string, id: string, fallback: string): string => {
  if (!isValueId(id)) return fallback
  const key = choiceLabelKey(word, id)
  const said = key ? say(key) : ''
  return said && said !== key ? said : fallback
}

/** What a cigar is called: its maker, its line and its vitola. */
export function cigarLabel(cigar: CatalogCigar, say?: HumidorSay): string {
  const vitola = wordOf(cigar, 'vitola')
  const shaped = vitolaOf(cigar.record.vitola)
  const vitolaName = shaped && say && !cigar.written?.vitola ? named(say, 'vitola', shaped, vitola) : vitola
  return [wordOf(cigar, 'brand'), wordOf(cigar, 'line'), vitolaName].filter(Boolean).join(' ')
}

/** What a cigar is called for short, as a shop's ticket tucked under its
 *  band prints it: its line, else its maker. */
export function cigarShortName(cigar: CatalogCigar): string {
  return wordOf(cigar, 'line') || wordOf(cigar, 'brand')
}

/** Where a cigar came from, in the catalog's words: one source or both,
 *  each a label of its own (each begins with its capital, so they are set
 *  apart, never run into one sentence). */
export function sourcesNote(cigar: CatalogCigar, say: HumidorSay): string {
  return cigar.sources.map(source => say(catalogSourceKey(source))).join(APART)
}

/** A cigar's measure, where its words name one of the twelve vitolas: its
 *  length in inches and its ring gauge. Null where they name none. */
export function measureNote(cigar: CatalogCigar, say: HumidorSay): string | null {
  const vitola = vitolaOf(cigar.record.vitola)
  const size = vitola ? CIGAR_VITOLA_SIZES[vitola] : null
  return size ? say(HUMIDOR_KEYS.measure, { length: numeral(size.inches), ring: size.ring }) : null
}

/** A cigar's wrapper, where its words mean one of the nine shades (the
 *  form's one reader: the last shade said wins). */
export function wrapperNote(cigar: CatalogCigar, say: HumidorSay): string | null {
  const shade = shadeOf(cigar.record.wrapper)
  if (!shade) return null
  return named(say, 'wrapper', shade, cigar.written?.wrapper?.trim() || unfolded(shade))
}

/** One cigar as a card: its whole name, its sources first under it, then
 *  what it measures. Dealt in its maker's family where `family` is given. */
export function humidorCard(cigar: CatalogCigar, say: HumidorSay, lead?: string, family?: string): HumidorCard {
  const note = [lead ?? sourcesNote(cigar, say), measureNote(cigar, say), wrapperNote(cigar, say)].filter(Boolean).join(APART)
  return Object.freeze({
    label: cigarLabel(cigar, say),
    ...(family ? { group: family } : {}),
    id: cigar.sig,
    ...(note ? { note } : {}),
  })
}

/** Every cigar in the catalog as a card, in the catalog's order, each maker
 *  with more than one cigar dealt as a family under its name. A catalog with
 *  nothing in it deals nothing.
 *
 * ONE HEADING A MAKER (the closing pass): a maker's cigars are dealt
 * together, where its first one falls in the order given, so no maker is
 * headed twice; and once any maker is a family, every maker is dealt under
 * its own name, a maker of one cigar too, so no card lies under another
 * maker's heading. With no family at all (every maker one cigar) nothing is
 * headed. */
export function humidorCards(catalog: readonly CatalogCigar[], say: HumidorSay): HumidorCard[] {
  const held = catalog.filter(cigar => !!cigar && SIG.test(cigar.sig))
  const makers = new Map<string, CatalogCigar[]>()
  for (const cigar of held) makers.set(cigar.record.brand, [...(makers.get(cigar.record.brand) ?? []), cigar])
  const headed = [...makers.values()].some(cigars => cigars.length > 1)
  return [...makers.values()].flatMap(cigars => cigars.map(cigar => humidorCard(cigar, say, undefined, headed ? wordOf(cigars[0]!, 'brand') : undefined)))
}

/** The drawer, each cigar once: the cards laid nearest, then every other
 *  card, none of the nearest dealt again. */
export function humidorDrawer(cards: readonly HumidorCard[], nearest: readonly HumidorCard[]): { items: HumidorCard[]; suggestions: HumidorCard[] } {
  const near = new Set(nearest.map(card => card.id))
  return { items: cards.filter(card => !near.has(card.id)), suggestions: [...nearest] }
}

/** What an entry holds under the words a suggestion is asked with, as the
 *  match engine's question. Only words the entry says anything under. */
export function humidorQuery(read: (word: string) => readonly DecorValue[], words: readonly string[] = HUMIDOR_ASKS): MatchQuery {
  const aspects: Record<string, readonly string[]> = {}
  for (const word of words) {
    let values: readonly DecorValue[] = []
    try { values = read(word) ?? [] } catch { values = [] }
    const said = values.filter((value): value is string => typeof value === 'string' && !!value.trim())
    if (said.length) aspects[word] = said
  }
  return { aspects }
}

/** What a suggestion is asked with and among. */
export interface HumidorSuggestAsk {
  /** The cigars that can be laid nearest: the catalog. */
  readonly catalog: readonly CatalogCigar[]
  /** The entries the match engine reads (CT3 shapes: their cigar, their answers, their writer). */
  readonly entries: Iterable<MatchEntry>
  /** What this entry already says (`humidorQuery`). */
  readonly query: MatchQuery
  /** Never laid nearest: the cigar already chosen. */
  readonly exclude?: Iterable<string>
  /** The starter lists, so an old page's words meet the ids they name. */
  readonly lists?: MatchOptions['lists']
  readonly limit?: number
}

/** What a suggestion's smokers said, as the page's language lists it. */
function saidWords(because: Readonly<Record<string, readonly string[]>>, say: HumidorSay): string {
  const words: string[] = []
  for (const [word, values] of Object.entries(because)) {
    for (const value of values) words.push(named(say, word, foldValue(value), value))
  }
  return listed(words)
}

/**
 * The cards laid nearest: the match engine's suggestions for what this entry
 * says, among the entries handed over, best first, each a cigar the catalog
 * holds and wearing its sources, with how many people said so and what they
 * said. A cigar no catalog source holds is never laid here, however well it
 * matches. Nothing asked, nothing laid.
 */
export function humidorSuggestions(ask: HumidorSuggestAsk, say: HumidorSay): HumidorCard[] {
  const known = new Map(ask.catalog.filter(cigar => !!cigar && SIG.test(cigar.sig)).map(cigar => [cigar.sig, cigar]))
  if (!known.size) return []
  const limit = typeof ask.limit === 'number' && Number.isFinite(ask.limit) && ask.limit >= 0 ? Math.floor(ask.limit) : HUMIDOR_SUGGESTIONS_MAX
  const ranked = suggestCigars(ask.query, ask.entries, { ...(ask.lists ? { lists: ask.lists } : {}), ...(ask.exclude ? { exclude: ask.exclude } : {}) })
  const out: HumidorCard[] = []
  for (const suggestion of ranked) {
    if (out.length >= limit) break
    const cigar = known.get(suggestion.cigar)
    if (!cigar) continue
    const words = saidWords(suggestion.because, say)
    const why = words ? say(HUMIDOR_KEYS.said, { count: suggestion.people, words }) : ''
    out.push(humidorCard(cigar, say, [sourcesNote(cigar, say), why].filter(Boolean).join(APART)))
  }
  return out
}

/**
 * The record a chosen card names: its id where the catalog holds it; for a
 * card given back with its words alone (written words that name a card),
 * the cigar those words name, as written or as the page's language says it
 * (`say`). Null for words that name no cigar in it.
 */
export function humidorPicked(choice: Pick<DecorChoice, 'label' | 'id'> | null | undefined, catalog: readonly CatalogCigar[], say?: HumidorSay): string | null {
  const id = choice?.id
  if (typeof id === 'string' && SIG.test(id) && catalog.some(cigar => cigar.sig === id)) return id
  const key = foldValue(choice?.label ?? '')
  if (!key) return null
  // Its vitola in the page's language, even where it was written in another.
  const spoken = (cigar: CatalogCigar): CatalogCigar =>
    cigar.written?.vitola ? { ...cigar, written: { ...cigar.written, vitola: undefined as unknown as string } } : cigar
  return catalog.find(cigar => foldValue(cigarLabel(cigar)) === key
    || (!!say && (foldValue(cigarLabel(cigar, say)) === key || foldValue(cigarLabel(spoken(cigar), say)) === key)))?.sig ?? null
}

/**
 * The one cigar of the catalog written words name, or null: the words hold
 * at least its maker and its line (where it has one), and no other cigar of
 * the catalog is named by them. `Montecristo No. 2` names the catalog's one
 * Montecristo No. 2; `Padrón` alone names none of several, nor the only
 * Padrón whose line it does not say.
 */
export function humidorNamed(typed: unknown, catalog: readonly CatalogCigar[]): string | null {
  const text = typeof typed === 'string' ? typed.trim() : ''
  const folded = foldValue(text)
  if (!folded) return null
  const found = matchCatalog(catalog, text).filter(cigar => {
    const named = [cigar.record.brand, cigar.record.line].filter(Boolean).join('-')
    return folded === named || folded.startsWith(`${named}-`)
  })
  return found.length === 1 ? found[0]!.sig : null
}

/** The vitola words that end `words` name, in one word or two, in English
 *  or in the page's language: how many words it took, and the vitola. */
function vitolaSaidLast(words: readonly string[], say?: HumidorSay): { take: number; word: string } | null {
  for (const take of [2, 1]) {
    if (words.length <= take) continue
    const said = words.slice(-take).join(' ')
    const vitola = vitolaOf(said)
    if (vitola) return { take, word: said }
    if (!say) continue
    const folded = foldValue(said)
    const local = CIGAR_VITOLAS.find(one => foldValue(named(say, 'vitola', one, '')) === folded)
    // Said in the page's language: kept as the vitola's own word, so the
    // same cigar written in two languages is one record.
    if (local) return { take, word: unfolded(local) }
  }
  return null
}

/**
 * Words written on the blank card, as a cigar's words. A vitola said last
 * (one of the twelve, in one word or two, in English or in the page's
 * language, `say`) is its vitola. Before it: where the words begin with a
 * maker the catalog already holds (the longest such), that is the maker and
 * the rest its line; else everything is the maker, as written. Null for no
 * words.
 */
export function humidorWords(typed: unknown, catalog: readonly CatalogCigar[] = [], say?: HumidorSay): CigarWords | null {
  const text = typeof typed === 'string' ? typed.trim().replace(/\s+/g, ' ') : ''
  if (!text) return null
  const words = text.split(' ')
  const last = vitolaSaidLast(words, say)
  const before = last ? words.slice(0, -last.take) : words
  const makers = new Set(catalog.map(cigar => cigar.record.brand).filter(Boolean))
  let brand = before.length
  for (let take = before.length - 1; take >= 1; take--) {
    if (makers.has(foldValue(before.slice(0, take).join(' ')))) { brand = take; break }
  }
  const line = before.slice(brand).join(' ')
  return {
    brand: before.slice(0, brand).join(' '),
    ...(line ? { line } : {}),
    ...(last ? { vitola: last.word } : {}),
  }
}
