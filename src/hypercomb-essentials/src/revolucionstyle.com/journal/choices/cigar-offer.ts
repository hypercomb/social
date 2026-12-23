// revolucionstyle.com/journal/choices/cigar-offer.ts
//
// WHAT IS OFFERED WHEREVER A CIGAR IS CHOSEN (W3-R13): the cigars as cards,
// the few laid nearest, and what choosing one comes to. Pure: no page, no
// renderer, no store, no IoC; whoever calls it hands it the catalog, the
// entries and the words.
//
// ONE OFFER. This is the humidor's offer, in the one place a page, a seal
// and the humidor itself may all read it from (an artifact imports no other
// artifact, and a page imports none). cigar-chooser.ts beside it is the path
// built on it. The copy it was lifted from
// (decor/artifacts/humidor/humidor-offer.ts) and the twins of its query and
// its small helpers in the band book (decor/artifacts/brand/brand-offer.ts)
// are those artifacts' to drop for these.
//
// THE CARDS ARE THE CATALOG (cigar/catalog-sources.ts): the union of the
// cigars the participant wrote and the cigars others offered on the hosts
// they read, one card per record signature. Each card's id is its record's
// signature (CT5), so the entry keeps the cigar itself and never its words.
// Beside them, and only where the chooser says so (cigar-chooser.ts), lie
// the house's own examples (house-cigars.ts), each saying that it is one.
// There is no stock and no brand list (D-25, D-31).
//
// EVERY CARD SAYS WHERE IT CAME FROM, pencilled under it (the picker panel's
// `note`): written by you, offered by others, or both, in the catalog's own
// words (`journal.cigar.source.<source>`); then whatever its caller pencils
// on it (`pencilled`: the humidor writes the vitola's measure from its
// chart), then its wrapper as it was said. NO PRICE AND NO BUY CONTROL: a
// card is a cigar people smoked, never a thing for sale (D-16).
//
// A HOUSE EXAMPLE ALWAYS SAYS THAT IT IS ONE (D-31), whoever holds it since
// (`cameFrom`, by the signatures its caller names as the house's). Chosen
// once, the catalog holds it as the participant's, and it is still the
// house's example: nobody wrote it, so it never says "written by you", and
// where others offer it on their hosts it says that after saying what it is.
// No invented cigar passes for one somebody wrote.
//
// THE SUGGESTIONS are the match engine's (discovery/match.ts) over entries
// the caller hands over, asked with what this entry already says
// (`entryQuery`): cigars whose smokers said the same things, best first.
// Only a cigar the catalog holds is laid nearest, so a suggestion is always
// one of the cards, wearing its sources, with how many people said so and
// what they said. The cigar already chosen is never suggested again, and a
// house example nobody smoked is never suggested at all.
//
// THE DRAWER deals each cigar once: the ones laid nearest go first, under
// their own heading, and are not dealt again among the rest (`cigarDrawer`).
// A maker with more than one cigar is a family, under its name; a maker with
// one cigar is not made a family of one. A card's label always says the
// whole cigar, maker first: it is what the page reads when it is chosen.
//
// CHOOSING a card names its record (`cigarPicked`), by its id, or by its
// words given back (as written, or in the page's language). Words written on
// the blank card that name one cigar and no other name that cigar
// (`cigarNamed`). Other words are read as a cigar's words (`cigarWords`): a
// maker the catalog already knows is read as that maker, what follows it up
// to the vitola as its line, so a new cigar of a known maker is never a maker
// of its own; a vitola said last, in English or in the page's language, is
// its vitola.

import type { DecorChoice, DecorValue } from '../../decor/kit/decor.js'
import { catalogSourceKey, matchCatalog, type CatalogCigar } from '../../cigar/catalog-sources.js'
import { unfoldedWord } from '../../cigar/catalog-view.js'
import type { CigarWords } from '../../cigar/cigar-record.js'
import { foldValue, isValueId } from '../../cigar/cigar-words.js'
import { suggestCigars, type MatchEntry, type MatchOptions, type MatchQuery } from '../../discovery/match.js'
import { MOMENT_WORD } from '../../experience/moment-words.js'
import { FLAVOUR_WORD } from '../../wheel/flavor-data.js'
import { choiceLabelKey } from './choice-list.js'

/** What a word is filled with. */
export type CigarOfferParams = Readonly<Record<string, string | number>>

/** Say a word: its key, and what fills its `{token}`s. A key nobody can say
 *  comes back as the key, and what it would have said is left out. */
export type CigarSay = (key: string, params?: CigarOfferParams) => string

/** The keys the offer says itself (journal/choices/words/words.json). */
export const CIGAR_OFFER_KEYS = Object.freeze({
  /** Pencilled on a house example in place of a source. */
  house: 'journal.choices.cigar.house',
  /** Why a cigar is laid nearest: how many people who smoked it also said
   *  what this entry says (`.one` and `.other`, by `count`). */
  said: 'journal.choices.cigar.said',
})

/** One cigar as a card in the drawer: its words, its maker (the family it is
 *  dealt in), its record's signature, and what is pencilled under it. */
export interface CigarCard extends DecorChoice {
  readonly label: string
  readonly group?: string
  /** The record's signature (CT5). */
  readonly id: string
  /** Pencilled under it: where it came from, then the rest. */
  readonly note?: string
}

/** How the cards are said and what more is pencilled on them. */
export interface CigarOfferSaid {
  readonly say: CigarSay
  /** More to pencil on a card, after where it came from: each line as it is
   *  to be read, nothing for none. The humidor writes the vitola's measure. */
  pencilled?(cigar: CatalogCigar): readonly (string | null | undefined)[]
  /** The house's examples, by signature: a card of one says that it is one
   *  where its source would be said, whoever holds it since. */
  readonly house?: ReadonlySet<string>
}

/** The draft word the entry's cigar is held under: a record's signature. */
export const CIGAR_WORD = 'cigar'

/** The words a suggestion is asked with, where the entry holds anything
 *  under them: what it tasted of, the moment, how strong, what it was
 *  paired with. */
export const CIGAR_ASKS: readonly string[] = Object.freeze([FLAVOUR_WORD, MOMENT_WORD, 'strength', 'pairing'])

/** How many are laid nearest, at the most. */
export const CIGAR_SUGGESTIONS_MAX = 4

/** What goes between two things pencilled on one card. */
export const PENCIL_APART = ' · '

const SIG = /^[0-9a-f]{64}$/

const saidOf = (said: CigarSay | CigarOfferSaid): CigarOfferSaid => (typeof said === 'function' ? { say: said } : said)

// ── the small helpers every offer of cigars shares ────────────────────

/** The language the page speaks, for numbers and lists. */
export const pageLanguage = (): string => {
  try { return (globalThis as { document?: Document }).document?.documentElement?.lang || 'en' } catch { return 'en' }
}

/** Several things as the page's language lists them. */
export const listedWords = (items: readonly string[]): string => {
  try { return new Intl.ListFormat(pageLanguage(), { type: 'conjunction' }).format(items) } catch { return items.join(', ') }
}

/** A record's folded word as words (written once, beside the catalog's shim). */
export { unfoldedWord }

/** A starter answer's name (`journal.choice.<word>.<id>`), or `fallback`
 *  where the value is no id or nobody has a name for it. */
export const starterName = (say: CigarSay, word: string, value: string, fallback: string): string => {
  const id = foldValue(value)
  if (!isValueId(id)) return fallback
  const key = choiceLabelKey(word, id)
  const said = key ? say(key) : ''
  return said && said !== key ? said : fallback
}

/** A word of a cigar: as someone wrote it where the catalog heard it so,
 *  else its record's fold, unfolded. */
const wordOf = (cigar: CatalogCigar, field: keyof CigarWords): string =>
  cigar.written?.[field]?.trim() || unfoldedWord(cigar.record[field])

/** What an entry holds under the words a suggestion is asked with, as the
 *  match engine's question. Only words the entry says anything under. */
export function entryQuery(read: (word: string) => readonly DecorValue[], words: readonly string[] = CIGAR_ASKS): MatchQuery {
  const aspects: Record<string, readonly string[]> = {}
  for (const word of words) {
    let values: readonly DecorValue[] = []
    try { values = read(word) ?? [] } catch { values = [] }
    const said = values.filter((value): value is string => typeof value === 'string' && !!value.trim())
    if (said.length) aspects[word] = said
  }
  return { aspects }
}

// ── the cards ─────────────────────────────────────────────────────────

/** What a cigar is called: its maker, its line and its vitola. A vitola
 *  nobody wrote out is said by its starter name, in the page's language. */
export function cigarLabel(cigar: CatalogCigar, say?: CigarSay): string {
  const vitola = wordOf(cigar, 'vitola')
  const fold = cigar.record.vitola
  const vitolaName = fold && say && !cigar.written?.vitola ? starterName(say, 'vitola', fold, vitola) : vitola
  return [wordOf(cigar, 'brand'), wordOf(cigar, 'line'), vitolaName].filter(Boolean).join(' ')
}

/** Where a cigar came from, in the catalog's words: one source or both,
 *  each a label of its own (each begins with its capital, so they are set
 *  apart, never run into one sentence). Nothing for a cigar no source holds. */
export function sourcesNote(cigar: CatalogCigar, say: CigarSay): string {
  return (cigar.sources ?? []).map(source => say(catalogSourceKey(source))).join(PENCIL_APART)
}

/** A cigar's wrapper as it is said: as written, else its starter name in the
 *  page's language, else its fold unfolded. Null where it has none. */
export function wrapperNote(cigar: CatalogCigar, say: CigarSay): string | null {
  const fold = cigar.record.wrapper
  if (!fold) return null
  return cigar.written?.wrapper?.trim() || starterName(say, 'wrapper', fold, unfoldedWord(fold))
}

/**
 * Where a card says its cigar came from: its sources. One of the house's
 * examples says that it is one first, then only the sources that are other
 * people's: choosing an example writes nothing, so it is never "written by
 * you", and it never passes for a cigar somebody wrote (D-31).
 */
export function cameFrom(cigar: CatalogCigar, said: CigarSay | CigarOfferSaid): string {
  const { say, house } = saidOf(said)
  if (!house?.has(cigar.sig)) return sourcesNote(cigar, say)
  const lead = say(CIGAR_OFFER_KEYS.house)
  const others = (cigar.sources ?? []).filter(source => source !== 'mine').map(source => say(catalogSourceKey(source)))
  return [lead === CIGAR_OFFER_KEYS.house ? '' : lead, ...others].filter(Boolean).join(PENCIL_APART)
}

/** One cigar as a card: its whole name; under it where it came from (then
 *  `why`, where it is laid nearest), what its caller pencils, and its
 *  wrapper. Dealt in its maker's family where `family` is given. */
export function cigarCard(cigar: CatalogCigar, said: CigarSay | CigarOfferSaid, why?: string, family?: string): CigarCard {
  const { say, pencilled } = saidOf(said)
  let more: readonly (string | null | undefined)[] = []
  try { more = pencilled?.(cigar) ?? [] } catch { more = [] }
  const note = [cameFrom(cigar, said), why, ...more, wrapperNote(cigar, say)].filter(Boolean).join(PENCIL_APART)
  return Object.freeze({
    label: cigarLabel(cigar, say),
    ...(family ? { group: family } : {}),
    id: cigar.sig,
    ...(note ? { note } : {}),
  })
}

/** Every cigar handed over as a card (the catalog's, and the house's
 *  examples lying beside them where the chooser says so), in the order
 *  given, each maker with more than one cigar dealt as a family under its
 *  name. Nothing handed over deals nothing.
 *
 * ONE HEADING A MAKER (the closing pass): a maker's cigars are dealt
 * together, where its first one falls in the order given, so no maker is
 * headed twice; and once any maker is a family, every maker is dealt under
 * its own name, a maker of one cigar too, so no card lies under another
 * maker's heading. With no family at all (every maker one cigar) nothing is
 * headed. */
export function cigarCards(catalog: readonly CatalogCigar[], said: CigarSay | CigarOfferSaid): CigarCard[] {
  const held = catalog.filter(cigar => !!cigar && SIG.test(cigar.sig))
  const makers = new Map<string, CatalogCigar[]>()
  for (const cigar of held) makers.set(cigar.record.brand, [...(makers.get(cigar.record.brand) ?? []), cigar])
  const headed = [...makers.values()].some(cigars => cigars.length > 1)
  return [...makers.values()].flatMap(cigars => cigars.map(cigar => cigarCard(cigar, said, undefined, headed ? wordOf(cigars[0]!, 'brand') : undefined)))
}

/** The drawer, each cigar once: the cards laid nearest, then every other
 *  card, none of the nearest dealt again. */
export function cigarDrawer(cards: readonly CigarCard[], nearest: readonly CigarCard[]): { items: CigarCard[]; suggestions: CigarCard[] } {
  const near = new Set(nearest.map(card => card.id))
  return { items: cards.filter(card => !near.has(card.id)), suggestions: [...nearest] }
}

// ── the suggestions ───────────────────────────────────────────────────

/** What a suggestion is asked with and among. */
export interface CigarSuggestAsk {
  /** The cigars that can be laid nearest: the catalog. */
  readonly catalog: readonly CatalogCigar[]
  /** The entries the match engine reads (CT3 shapes: their cigar, their answers, their writer). */
  readonly entries: Iterable<MatchEntry>
  /** What this entry already says (`entryQuery`). */
  readonly query: MatchQuery
  /** Never laid nearest: the cigar already chosen. */
  readonly exclude?: Iterable<string>
  /** The starter lists, so an old page's words meet the ids they name. */
  readonly lists?: MatchOptions['lists']
  readonly limit?: number
}

/** What a suggestion's smokers said, as the page's language lists it. */
function saidWords(because: Readonly<Record<string, readonly string[]>>, say: CigarSay): string {
  const words: string[] = []
  for (const [word, values] of Object.entries(because)) {
    for (const value of values) words.push(starterName(say, word, value, value))
  }
  return listedWords(words)
}

/**
 * The cards laid nearest: the match engine's suggestions for what this entry
 * says, among the entries handed over, best first, each a cigar the catalog
 * holds and wearing its sources, with how many people said so and what they
 * said. A cigar no catalog source holds is never laid here, however well it
 * matches. Nothing asked, nothing laid.
 */
export function cigarSuggestions(ask: CigarSuggestAsk, said: CigarSay | CigarOfferSaid): CigarCard[] {
  const { say } = saidOf(said)
  const known = new Map(ask.catalog.filter(cigar => !!cigar && SIG.test(cigar.sig)).map(cigar => [cigar.sig, cigar]))
  if (!known.size) return []
  const limit = typeof ask.limit === 'number' && Number.isFinite(ask.limit) && ask.limit >= 0 ? Math.floor(ask.limit) : CIGAR_SUGGESTIONS_MAX
  const ranked = suggestCigars(ask.query, ask.entries, { ...(ask.lists ? { lists: ask.lists } : {}), ...(ask.exclude ? { exclude: ask.exclude } : {}) })
  const out: CigarCard[] = []
  for (const suggestion of ranked) {
    if (out.length >= limit) break
    const cigar = known.get(suggestion.cigar)
    if (!cigar) continue
    const words = saidWords(suggestion.because, say)
    const why = words ? say(CIGAR_OFFER_KEYS.said, { count: suggestion.people, words }) : ''
    out.push(cigarCard(cigar, said, why === CIGAR_OFFER_KEYS.said ? '' : why))
  }
  return out
}

// ── choosing ──────────────────────────────────────────────────────────

/**
 * The record a chosen card names: its id where it is one of the cigars
 * offered; for a card given back with its words alone (written words that
 * name a card), the cigar those words name, as written or as the page's
 * language says it (`say`). Null for words that name no cigar offered.
 */
export function cigarPicked(choice: Pick<DecorChoice, 'label' | 'id'> | null | undefined, offered: readonly CatalogCigar[], say?: CigarSay): string | null {
  const id = choice?.id
  if (typeof id === 'string' && SIG.test(id) && offered.some(cigar => cigar.sig === id)) return id
  const key = foldValue(choice?.label ?? '')
  if (!key) return null
  // Its vitola in the page's language, even where it was written in another.
  const spoken = (cigar: CatalogCigar): CatalogCigar =>
    cigar.written?.vitola ? { ...cigar, written: { ...cigar.written, vitola: undefined as unknown as string } } : cigar
  return offered.find(cigar => foldValue(cigarLabel(cigar)) === key
    || (!!say && (foldValue(cigarLabel(cigar, say)) === key || foldValue(cigarLabel(spoken(cigar), say)) === key)))?.sig ?? null
}

/**
 * The one cigar written words name, or null: the words hold at least its
 * maker and its line (where it has one), and no other cigar offered is named
 * by them. `Montecristo No. 2` names the catalog's one Montecristo No. 2;
 * `Padrón` alone names none of several, nor the only Padrón whose line it
 * does not say.
 */
export function cigarNamed(typed: unknown, offered: readonly CatalogCigar[]): string | null {
  const text = typeof typed === 'string' ? typed.trim() : ''
  const folded = foldValue(text)
  if (!folded) return null
  const found = matchCatalog(offered, text).filter(cigar => {
    const named = [cigar.record.brand, cigar.record.line].filter(Boolean).join('-')
    return folded === named || folded.startsWith(`${named}-`)
  })
  return found.length === 1 ? found[0]!.sig : null
}

/** How written words are read as a cigar's. */
export interface CigarWordsRead {
  /** The makers already known: a cigar of one is read as that maker's. */
  readonly catalog?: readonly CatalogCigar[]
  readonly say?: CigarSay
  /** The vitolas there are, by id (a starter list's): with them a vitola is
   *  also heard in the page's language. Left out, a vitola is one the
   *  page's words have a starter name for. */
  readonly vitolas?: readonly string[]
}

/** The vitola words that end `words` name, in one word or two, in English
 *  or in the page's language: how many words it took, and the vitola. */
function vitolaSaidLast(words: readonly string[], read: CigarWordsRead): { take: number; word: string } | null {
  const { say, vitolas } = read
  const known = (fold: string): boolean =>
    vitolas ? vitolas.includes(fold) : !!say && isValueId(fold) && starterName(say, 'vitola', fold, '') !== ''
  // Words that are a vitola and nothing more name no maker: they are left whole.
  if (known(foldValue(words.join(' ')))) return null
  for (const take of [2, 1]) {
    if (words.length <= take) continue
    const said = words.slice(-take).join(' ')
    const folded = foldValue(said)
    if (known(folded)) return { take, word: said }
    if (!say || !vitolas) continue
    const local = vitolas.find(id => foldValue(starterName(say, 'vitola', id, '')) === folded)
    // Said in the page's language: kept as the vitola's own word, so the
    // same cigar written in two languages is one record.
    if (local) return { take, word: unfoldedWord(local) }
  }
  return null
}

/**
 * Words written on the blank card, as a cigar's words. A vitola said last
 * (in one word or two, in English or in the page's language) is its vitola.
 * Before it: where the words begin with a maker the catalog already holds
 * (the longest such), that is the maker and the rest its line; else
 * everything is the maker, as written. Null for no words.
 */
export function cigarWords(typed: unknown, read: CigarWordsRead = {}): CigarWords | null {
  const text = typeof typed === 'string' ? typed.trim().replace(/\s+/g, ' ') : ''
  if (!text) return null
  const words = text.split(' ')
  const last = vitolaSaidLast(words, read)
  const before = last ? words.slice(0, -last.take) : words
  const makers = new Set((read.catalog ?? []).map(cigar => cigar.record.brand).filter(Boolean))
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
