// revolucionstyle.com/decor/artifacts/brand/brand-offer.ts
//
// WHAT THE BAND BOOK OFFERS: the makers people wrote about, as cards, the
// few laid nearest, and which bands lie on its pad. Pure: no page, no
// renderer, no store, no IoC; whoever calls it hands it the catalog, the
// entries and the words.
//
// THE MAKERS ARE DERIVED, NEVER SHIPPED (D-25: no brand list ships). Every
// maker here is the brand of a cigar the catalog heard
// (cigar/catalog-sources.ts): a cigar the participant wrote (their entries,
// the cigars they kept: `mine`) or a row of the `cigars:record` table someone
// offered on a host they read (`shared`). One maker is one fold of its name
// (the record's `brand`, already its fold, CT5/CT6), so a name written by
// you and the same name in capitals offered by others is ONE maker wearing both labels. A
// catalog nobody has written into has no maker at all: the book then holds
// one blank band and the drawer only its blank card, "write your own".
//
// EVERY CARD SAYS WHERE IT CAME FROM, pencilled under it (the picker panel's
// `note`): written by you, offered by others, or both, in the catalog's own
// words (`journal.cigar.source.<source>`), and how many of its cigars people
// wrote about. The makers you wrote about are dealt first, as a family under
// the catalog's word for you; then the ones only others offered. NO PRICE,
// NO BUY CONTROL, NO STOCK (D-16, D-31).
//
// A MAKER IS A COMMUNITY VALUE (CT6): there is no starter list of makers, so
// a card carries no id, and the entry keeps the maker's words as written on
// the page's line (`Brand: <the words>`). Values join across people by the fold,
// the one the record's `brand` already is.
//
// THE SUGGESTIONS, laid nearest: the maker of the cigar this entry already
// names (draft word `cigar`, a record's signature) first, then the makers of
// the cigars the match engine (discovery/match.ts) suggests for what this
// entry already says, best first, each once, each wearing its sources.

import type { DecorValue } from '../../kit/decor.js'
import { CATALOG_SOURCES, catalogSourceKey, type CatalogCigar, type CatalogSource } from '../../../cigar/catalog-sources.js'
import { foldValue, isValueId } from '../../../cigar/cigar-words.js'
import { choiceLabelKey } from '../../../journal/choices/choice-list.js'
import { suggestCigars, type MatchEntry, type MatchOptions, type MatchQuery } from '../../../discovery/match.js'
import { MOMENT_WORD } from '../../../experience/moment-words.js'
import { FLAVOUR_WORD } from '../../../wheel/flavor-data.js'
import { BRAND_KEYS, type BrandSay } from './brand-words.js'

/** The word the band book is asked for by, and the word its line keeps
 *  under in the entry (the page's `Brand:` line, read back by aspect word). */
export const BRAND_WORD = 'brand'
/** The draft word the entry's cigar is held under: a record's signature. */
export const BRAND_CIGAR_WORD = 'cigar'

/** The words a suggestion is asked with, where the entry holds anything
 *  under them: what it tasted of, the moment, how strong, the pairing. */
export const BRAND_ASKS: readonly string[] = Object.freeze([FLAVOUR_WORD, MOMENT_WORD, 'strength', 'pairing'])

/** How many makers are laid nearest, at the most. */
export const BRAND_SUGGESTIONS_MAX = 3

/** What goes between two things pencilled on one card. */
const APART = ' · '
const SIG = /^[0-9a-f]{64}$/

/** A code-unit comparison, so an order is the same in every locale. */
const byUnits = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** A record's folded word as words: hyphens to spaces, each word begun with
 *  its capital, as a maker's name is written. */
const unfolded = (fold: string): string =>
  fold.split('-').filter(Boolean).map(word => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(' ')

// ── the makers ────────────────────────────────────────────────────────

/** One maker people wrote about: its fold, its name as written, where it was
 *  heard, its cigars and the hosts that offered them. */
export interface BrandHeard {
  /** The fold of its name: the record's `brand`. What joins it across people. */
  readonly key: string
  /** Its name as someone wrote it: yours before anyone's; between two
   *  spellings from one source, the one first by code unit; where nobody's
   *  words were heard, its fold, unfolded. */
  readonly label: string
  /** Every source a cigar of it was heard from, in `CATALOG_SOURCES` order. */
  readonly sources: readonly CatalogSource[]
  /** The signatures of its cigars in the catalog, by code unit. */
  readonly cigars: readonly string[]
  /** Every host that offered one of its cigars, once each, by code unit. */
  readonly hosts: readonly string[]
}

/**
 * Every maker the catalog's cigars name, once each, by the fold of its name,
 * in code-unit order of that fold. Nothing depends on the order the catalog
 * holds them in. A cigar with no brand (never a record, CT5) is left out; a
 * catalog with nothing in it names nobody.
 */
export function brandsOf(catalog: readonly CatalogCigar[]): BrandHeard[] {
  const makers = new Map<string, { label?: string; labelBy?: number; sources: Set<CatalogSource>; cigars: string[]; hosts: Set<string> }>()
  for (const cigar of catalog ?? []) {
    const key = typeof cigar?.record?.brand === 'string' ? cigar.record.brand : ''
    if (!key || !SIG.test(cigar.sig)) continue
    let held = makers.get(key)
    if (!held) makers.set(key, held = { sources: new Set(), cigars: [], hosts: new Set() })
    for (const source of cigar.sources ?? []) if ((CATALOG_SOURCES as readonly string[]).includes(source)) held.sources.add(source)
    if (!held.cigars.includes(cigar.sig)) held.cigars.push(cigar.sig)
    for (const host of cigar.hosts ?? []) if (typeof host === 'string' && host) held.hosts.add(host)
    const written = cigar.written?.brand?.trim()
    if (written) {
      // Yours first: a catalog cigar's written words are yours whenever it
      // is yours (catalog-sources.ts `mergeCatalog`).
      const rank = cigar.sources?.includes('mine') ? 0 : 1
      if (held.label === undefined || rank < held.labelBy! || (rank === held.labelBy && byUnits(written, held.label) < 0)) {
        held.label = written
        held.labelBy = rank
      }
    }
  }
  return [...makers]
    .sort(([a], [b]) => byUnits(a, b))
    .map(([key, held]): BrandHeard => Object.freeze({
      key,
      label: held.label ?? unfolded(key),
      sources: Object.freeze(CATALOG_SOURCES.filter(source => held.sources.has(source))),
      cigars: Object.freeze([...held.cigars].sort(byUnits)),
      hosts: Object.freeze([...held.hosts].sort(byUnits)),
    }))
}

/** The makers most written about first: the most cigars, then heard from
 *  the most sources, then by the fold of their names. */
export function brandsByWeight(brands: readonly BrandHeard[]): BrandHeard[] {
  return [...brands].sort((a, b) =>
    b.cigars.length - a.cigars.length || b.sources.length - a.sources.length || byUnits(a.key, b.key))
}

/** The maker of a cigar the catalog holds, by the cigar's signature. */
export function brandOfCigar(brands: readonly BrandHeard[], sig: unknown): BrandHeard | undefined {
  return typeof sig === 'string' && SIG.test(sig) ? brands.find(brand => brand.cigars.includes(sig)) : undefined
}

/** The maker words name, by the fold. */
export function brandNamed(brands: readonly BrandHeard[], words: unknown): BrandHeard | undefined {
  const key = foldValue(words)
  return key ? brands.find(brand => brand.key === key) : undefined
}

// ── the cards ─────────────────────────────────────────────────────────

/** One maker as a card in the drawer: its name, the family it is dealt in,
 *  and what is pencilled under it. No id: a maker is a community value. */
export interface BrandCard {
  readonly label: string
  readonly group?: string
  readonly note?: string
}

/** Where a maker came from, in the catalog's words: one source or both. */
export const brandSources = (brand: BrandHeard, say: BrandSay): string =>
  brand.sources.map(source => say(catalogSourceKey(source))).join(APART)

/** How many of its cigars people wrote about, in the hive's language. */
export const brandCigars = (brand: BrandHeard, say: BrandSay): string =>
  say(BRAND_KEYS.cigars, { count: brand.cigars.length })

/** The family a maker is dealt in: yours, where you wrote about it; else
 *  the others'. Said in the catalog's words. */
export const brandFamily = (brand: BrandHeard, say: BrandSay): string =>
  say(catalogSourceKey(brand.sources.includes('mine') ? 'mine' : 'shared'))

/** One maker as a card: its sources first, then how many cigars. `lead`
 *  stands in place of its sources (why it is laid nearest). */
export function brandCard(brand: BrandHeard, say: BrandSay, lead?: string): BrandCard {
  const note = [lead ?? brandSources(brand, say), brandCigars(brand, say)].filter(Boolean).join(APART)
  return Object.freeze({ label: brand.label, group: brandFamily(brand, say), ...(note ? { note } : {}) })
}

/** Every maker in the order the drawer deals them: the ones you wrote about
 *  first, then the ones only others offered, each run by the fold of its
 *  name. */
export function brandsDealt(brands: readonly BrandHeard[]): BrandHeard[] {
  const yours = brands.filter(brand => brand.sources.includes('mine'))
  const theirs = brands.filter(brand => !brand.sources.includes('mine'))
  return [...yours, ...theirs]
}

/** Every maker as a card, in the order the drawer deals them
 *  (`brandsDealt`). A catalog with nothing in it deals nothing. */
export function brandCards(brands: readonly BrandHeard[], say: BrandSay): BrandCard[] {
  return brandsDealt(brands).map(brand => brandCard(brand, say))
}

// ── the suggestions ───────────────────────────────────────────────────

/** What an entry holds under the words a suggestion is asked with, as the
 *  match engine's question. Only words the entry says anything under. */
export function brandQuery(read: (word: string) => readonly DecorValue[], words: readonly string[] = BRAND_ASKS): MatchQuery {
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
export interface BrandSuggestAsk {
  /** The makers that can be laid nearest: those the catalog's cigars name. */
  readonly brands: readonly BrandHeard[]
  /** The entries the match engine reads (CT3 shapes). */
  readonly entries: Iterable<MatchEntry>
  /** What this entry already says (`brandQuery`). */
  readonly query: MatchQuery
  /** The cigar the entry already names, if any: its maker is laid first. */
  readonly cigar?: string | null
  readonly lists?: MatchOptions['lists']
  readonly limit?: number
}

/** The page's language, for lists. */
const pageLanguage = (): string => {
  try { return (globalThis as { document?: Document }).document?.documentElement?.lang || 'en' } catch { return 'en' }
}

/** Several things as the page's language lists them. */
const listed = (items: readonly string[]): string => {
  try { return new Intl.ListFormat(pageLanguage(), { type: 'conjunction' }).format(items) } catch { return items.join(', ') }
}

/** A starter answer's name (`journal.choice.<word>.<id>`), or the value as it was given. */
const named = (say: BrandSay, word: string, value: string): string => {
  const id = foldValue(value)
  if (!isValueId(id)) return value
  const key = choiceLabelKey(word, id)
  const said = key ? say(key) : ''
  return said && said !== key ? said : value
}

/**
 * The makers laid nearest: the maker of the cigar the entry already names,
 * then the makers of the cigars the match engine suggests for what the entry
 * says, among the entries handed over, best first, each once, each wearing
 * its sources and why it is here. A maker the catalog's cigars do not name is
 * never laid here. Nothing asked and no cigar named, nothing laid.
 */
export function brandSuggestions(ask: BrandSuggestAsk, say: BrandSay): BrandCard[] {
  return brandNearest(ask, say).map(near => near.card)
}

/** The makers laid nearest (`brandSuggestions`), each with its card. */
export function brandNearest(ask: BrandSuggestAsk, say: BrandSay): { brand: BrandHeard; card: BrandCard }[] {
  if (!ask.brands.length) return []
  const limit = typeof ask.limit === 'number' && Number.isFinite(ask.limit) && ask.limit >= 0 ? Math.floor(ask.limit) : BRAND_SUGGESTIONS_MAX
  const out: { brand: BrandHeard; card: BrandCard }[] = []
  const laid = new Set<string>()
  const lay = (brand: BrandHeard | undefined, why: string): void => {
    if (!brand || laid.has(brand.key) || out.length >= limit) return
    laid.add(brand.key)
    out.push({ brand, card: brandCard(brand, say, [brandSources(brand, say), why].filter(Boolean).join(APART)) })
  }
  lay(brandOfCigar(ask.brands, ask.cigar), say(BRAND_KEYS.chosen))
  const ranked = suggestCigars(ask.query, ask.entries, ask.lists ? { lists: ask.lists } : undefined)
  for (const suggestion of ranked) {
    if (out.length >= limit) break
    const words: string[] = []
    for (const [word, values] of Object.entries(suggestion.because)) for (const value of values) words.push(named(say, word, value))
    const why = words.length ? say(BRAND_KEYS.said, { count: suggestion.people, words: listed(words) }) : ''
    lay(brandOfCigar(ask.brands, suggestion.cigar), why)
  }
  return out
}

// ── the bands on the pad ──────────────────────────────────────────────

/** The print a band is in: one of the pen inks on paper, or cream. */
export const BAND_PRINTS = Object.freeze(['cream', 'sepia', 'blueBlack', 'forest'] as const)
export type BandPrint = (typeof BAND_PRINTS)[number]

/** The print a maker's band is in. The same maker always lies in the same
 *  print, in every hive, however its name is typed; nothing here knows any
 *  maker. A blank band is cream. */
export function bandPrint(key: string): BandPrint {
  const fold = foldValue(key)
  if (!fold) return 'cream'
  let sum = 0
  for (const letter of fold) sum = (sum * 31 + letter.codePointAt(0)!) >>> 0
  return BAND_PRINTS[sum % BAND_PRINTS.length]!
}

/** One band on the pad: whose (empty for the blank one), its name as it is
 *  printed, its print, and whether it is the one the entry says. */
export interface BandShown {
  readonly key: string
  readonly label: string
  readonly print: BandPrint
  readonly chosen: boolean
}

/** The most bands a pad holds. */
export const BANDS_MOST = 6

/**
 * The bands that lie on the pad, front first, in the order the drawer beside
 * it deals its cards, so what the hand fans is what the eye finds first: the
 * maker the entry says on top (by its brand line, else by its cigar), then
 * the makers laid nearest (`nearest`, by the fold), then the makers you wrote
 * about, then the ones others offered, as many as `count` (1 to
 * `BANDS_MOST`). A maker the entry says that nobody else wrote about lies
 * there in the participant's own words: they wrote it. With nothing to show,
 * one blank band: no maker is ever made up.
 */
export function bandsShown(brands: readonly BrandHeard[], said: string | null, count: number, nearest: readonly string[] = []): BandShown[] {
  const most = Math.max(1, Math.min(BANDS_MOST, Math.round(Number.isFinite(count) ? count : BANDS_MOST)))
  const out: BandShown[] = []
  const saidKey = foldValue(said ?? '')
  if (saidKey) {
    const known = brands.find(brand => brand.key === saidKey)
    const label = known?.label ?? (said ?? '').trim()
    out.push({ key: saidKey, label, print: bandPrint(saidKey), chosen: true })
  }
  const near = nearest.map(key => brands.find(brand => brand.key === key)).filter((brand): brand is BrandHeard => !!brand)
  for (const brand of [...near, ...brandsDealt(brands)]) {
    if (out.length >= most) break
    if (out.some(band => band.key === brand.key)) continue
    out.push({ key: brand.key, label: brand.label, print: bandPrint(brand.key), chosen: false })
  }
  return out.length ? out : [{ key: '', label: '', print: 'cream', chosen: false }]
}

/**
 * Which maker the entry says now: the last answer on its brand line (the
 * words as written), else the maker of the cigar it names. Null for neither.
 */
export function brandSaid(read: (word: string) => readonly DecorValue[], brands: readonly BrandHeard[]): string | null {
  const last = (word: string): string | null => {
    let values: readonly DecorValue[] = []
    try { values = read(word) ?? [] } catch { values = [] }
    for (let i = values.length - 1; i >= 0; i--) {
      const value = values[i]
      if (typeof value === 'string' && value.trim()) return value.trim()
    }
    return null
  }
  const line = last(BRAND_WORD)
  if (line) return line
  return brandOfCigar(brands, last(BRAND_CIGAR_WORD))?.label ?? null
}
