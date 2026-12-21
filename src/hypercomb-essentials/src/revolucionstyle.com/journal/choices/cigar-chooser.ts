// revolucionstyle.com/journal/choices/cigar-chooser.ts
//
// THE ONE PATH TO CHOOSE A CIGAR (W3-R13). Wherever a cigar is chosen (the
// humidor, its seal, the flat page, a page that comes later), this is what is
// asked: what to deal in the drawer, which few to lay nearest, and what a
// card chosen (or words written) comes to on the entry.
//
// It is the humidor's own way of offering, kept whole, in a place every
// surface may call it from: the cards and the reading of written words are
// cigar-offer.ts beside this file, the catalog is the one shim
// (cigar/catalog-view.ts), the suggestions are the match engine's
// (discovery/match.ts). The humidor's seal and the flat page ask it; the
// humidor artifact is to wear it as its aspect in place of the copy it still
// keeps (decor/artifacts/humidor/humidor-offer.ts, its own unit's to drop).
//
//   choices      every cigar of the catalog as a card, by its record's
//                signature. Where the hive has a catalog and nobody has
//                written or been offered a cigar yet, the house's own
//                examples lie there too (house-cigars.ts); they go the day a
//                cigar someone really wrote or offered is heard. A house
//                example says that it is one on every card it is dealt on,
//                the one chosen once and held by the catalog since included:
//                it never reads as a cigar somebody wrote (D-31). Where
//                there is no catalog at all (a bare stage, a still, a
//                harness) nothing is dealt: no cigar is made up to fill a
//                picture
//   suggestions  the cards laid nearest: the match engine over the entries
//                handed in, asked with what this entry already says, each a
//                cigar of the catalog, labelled by its source
//   drawer       the drawer with each cigar once: the nearest first, the
//                rest without them. It also says a chooser is opening, so
//                the cigars others offered are gathered for the next time;
//                and, told which journal the entry is in (`journal`), it
//                first hands the catalog the cigars that journal's entries
//                name, so the cigars the participant wrote before are theirs
//                to choose again after a reload (the catalog keeps what is
//                theirs in memory only). Waited for a moment and no longer
//   chose        a card chosen, or words written on the blank card: the
//                cigar is kept as its record (the catalog's `keep`: its
//                bytes held under its signature, the cigar the participant's
//                from now on), and the entry's cigar is set to that
//                signature through the draft lent (`set('cigar', [sig])`).
//                A card's id is the cigar and is never made again from its
//                words; written words that name one cigar offered are that
//                cigar; other words are read as a cigar's own and kept as a
//                record of the participant's. Answers the signature, or null
//                where no cigar could be named OR THE CIGAR COULD NOT BE
//                KEPT: a card whose id names no cigar offered here, or whose
//                record could not be held, sets nothing on the entry, so an
//                entry never names a record whose bytes are in no store
//   written      the words written on the blank card, read as a cigar's:
//                for a page that lets them be finished on a band first
//   kept         keep a cigar written out in full (a band), as its record
//
// WHOEVER WEARS IT IS THE PATH (`CIGAR_PATH`, `wearsCigarPath`). An artifact
// that names the entry offers this path by spreading it into its aspect; a
// surface handed an aspect asks it for a drawer and a choosing only where it
// wears the mark, and asks the path itself otherwise. So a copy of the offer
// kept somewhere else is never a second way a cigar is chosen.
//
// Everything it reaches is handed in or asked for when it is used, so a
// catalog that arrives late is found and a spec hands its own in. It
// registers nothing.

import type { DecorChoice, DecorValue } from '../../decor/kit/decor.js'
import type { CatalogCigar } from '../../cigar/catalog-sources.js'
import {
  catalogNow, cigarCatalog, hearOwnCigars, keepCigar, recordWords, wantSharedCigars, type CatalogView, type OwnCigarEntry,
} from '../../cigar/catalog-view.js'
import type { CigarWords, MadeCigarRecord } from '../../cigar/cigar-record.js'
import type { MatchEntry, MatchOptions } from '../../discovery/match.js'
import { en as CATALOG_ENGLISH } from '../../cigar/words/words.json'
import { journalDoorRefuses } from '../door/door-reads.js'
import { journalWord } from '../words/journal-words.js'
import {
  CIGAR_WORD, cigarCards, cigarDrawer, cigarNamed, cigarPicked, cigarSuggestions, cigarWords, entryQuery,
  type CigarCard, type CigarOfferParams, type CigarOfferSaid, type CigarSay,
} from './cigar-offer.js'
import { houseCigars, houseOffered, type HouseCigar } from './house-cigars.js'
import { en as ENGLISH } from './words/words.json'

/** What a suggestion is asked with: the entries the match engine reads, and
 *  how this entry is read (by word, as the scene's draft reads it). */
export interface CigarChooserAsk {
  /** What OTHER people wrote: the entries the match engine reads. A card
   *  laid nearest says how many other people said so, so the participant's
   *  own entries are never handed in here. */
  readonly entries?: Iterable<MatchEntry>
  /** The journal the entry is in, as the path to its tile: the cigars its
   *  entries name are heard by the catalog as the participant's before the
   *  drawer is dealt. Left out, nothing is heard. */
  readonly journal?: readonly string[]
  read?(word: string): readonly DecorValue[]
  readonly lists?: MatchOptions['lists']
  readonly limit?: number
}

/** The draft an entry's cigar is set through, as far as the path asks of it
 *  (decor/kit/scene.ts `DecorDraft`). */
export interface CigarDraft {
  set(word: string, values: readonly DecorValue[]): void
}

/** What the path does its work with. Every part optional: the hive's own
 *  stands in for any left out. */
export interface CigarChooserDeps {
  /** The catalog, asked each time; null where there is none. */
  catalog?(): CatalogView | null | undefined
  /** How a word is said. */
  say?: CigarSay
  /** More to pencil on a card (the humidor writes the vitola's measure). */
  pencilled?: CigarOfferSaid['pencilled']
  /** The house's examples. */
  house?(): Promise<readonly HouseCigar[]>
  /** Hold a record's bytes where no catalog can keep the cigar. */
  hold?(bytes: Uint8Array): Promise<unknown>
  /** The vitolas there are, by id: with them a vitola written in the page's
   *  language is heard as one (cigar-offer.ts `cigarWords`). */
  readonly vitolas?: readonly string[]
  /** Say a chooser is opening. Left out, the shared catalog is asked for. */
  wanted?(): void
  /** The participant's own entries of a journal, as far as the catalog hears
   *  them (the cigar each names); null where they cannot be listed. Left
   *  out, the hive's reader of a journal's numbers is asked. */
  own?(journal: readonly string[]): Promise<readonly OwnCigarEntry[] | null>
  /** How long a drawer waits for them, in milliseconds. */
  readonly ownWait?: number
}

/** What the one path wears. Spread into an aspect, it goes with it; said by
 *  its name, so two bundles of this file agree on it. */
export const CIGAR_PATH: unique symbol = Symbol.for('revolucionstyle.com/journal/choices/cigar-path')

/** The one path, as whoever offers cigars asks it. */
export interface CigarChooser {
  readonly [CIGAR_PATH]?: true
  choices(): Promise<CigarCard[]>
  suggestions(ask?: CigarChooserAsk): Promise<CigarCard[]>
  drawer(ask?: CigarChooserAsk): Promise<{ items: CigarCard[]; suggestions: CigarCard[] }>
  chose(choice: Pick<DecorChoice, 'label' | 'id'>, draft?: CigarDraft | null): Promise<string | null>
  written(typed: unknown): Promise<CigarWords | null>
  kept(words: CigarWords): Promise<MadeCigarRecord>
}

const SIG = /^[0-9a-f]{64}$/

const english: Readonly<Record<string, string>> = { ...CATALOG_ENGLISH, ...ENGLISH }

const fill = (text: string, params?: CigarOfferParams): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : whole)) : text

/** The English of a key the offer says or borrows from the catalog, from the
 *  fragment that owns it; with a count, its `.one` or `.other`, as the
 *  language service picks them. The key where neither fragment has it. */
export function cigarOfferEnglish(key: string, params?: CigarOfferParams): string {
  const count = params?.['count']
  const plural = typeof count === 'number'
    ? (count === 1 && english[`${key}.one`] !== undefined ? english[`${key}.one`] : english[`${key}.other`])
    : undefined
  const text = plural ?? english[key]
  return text === undefined ? key : fill(text, params)
}

/** A key in the hive's language: the journal's word where someone has it,
 *  else the English of the fragment that owns it. */
export const cigarOfferWord: CigarSay = (key, params) => {
  const said = journalWord(key, params ? { ...params } : undefined)
  return said && said !== key ? said : cigarOfferEnglish(key, params)
}

/** Hold a record's bytes in the hive's store, where it has one. */
const liveHold = async (bytes: Uint8Array): Promise<unknown> => {
  // A shell that only reads (a door) holds nothing.
  if (journalDoorRefuses('catalog')) return null
  const store = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc
    ?.get?.('@hypercomb.social/Store') as { putResource?(blob: Blob): Promise<string> } | undefined
  if (!store?.putResource) throw new Error('no store')
  const copy = bytes.slice()
  return store.putResource(new Blob([copy.buffer as ArrayBuffer], { type: 'application/json' }))
}

/** Whether this offers the one path for choosing a cigar (an aspect it was
 *  spread into, or the path itself), and not a copy of it. */
export const wearsCigarPath = (value: unknown): value is Pick<CigarChooser, 'drawer' | 'chose'> => {
  const offered = value as Partial<CigarChooser> | null | undefined
  return !!offered && typeof offered === 'object' && offered[CIGAR_PATH] === true
    && typeof offered.drawer === 'function' && typeof offered.chose === 'function'
}

/** The key the reader of a journal's numbers is registered under
 *  (journal/kin/stats/journal-numbers.drone.ts). Asked by its key, so its
 *  module is never loaded from here. */
export const JOURNAL_NUMBERS_READER_KEY = '@revolucionstyle.com/JournalNumbers'

/** How long a drawer waits for the participant's own cigars to be heard. */
export const OWN_CIGARS_WAIT_MS = 1200

/**
 * The cigars the entries of a journal name, from the hive's reader of a
 * journal's numbers: it lists the journal's entries and tallies them by cigar
 * (one pool read where the tally is kept, every entry read where it is not;
 * local reads only). Null where the hive has no such reader or it cannot list
 * the journal, so "could not say" is never taken for "names none".
 */
export async function journalCigars(journal: readonly string[]): Promise<readonly OwnCigarEntry[] | null> {
  type Reader = { at?(journal: readonly string[]): Promise<{ numbers?: { cigars?: readonly OwnCigarEntry[] } } | null> }
  let reader: Reader | undefined
  try { reader = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(JOURNAL_NUMBERS_READER_KEY) as Reader | undefined } catch { reader = undefined }
  if (typeof reader?.at !== 'function') return null
  const cigars = (await reader.at(journal))?.numbers?.cigars
  return Array.isArray(cigars) ? cigars.map(one => ({ cigar: one?.cigar })) : null
}

/** The cigars each catalog was already handed as the participant's own, so
 *  a drawer opened again hands over only what is new. */
const handedTo = new WeakMap<object, Set<string>>()

/** The house's examples that lie beside this catalog: none where there is no
 *  catalog, and never one the catalog already holds (chosen once, it is dealt
 *  from the catalog, still saying that it is the house's example). The rest
 *  STAY OFFERED BESIDE whatever the catalog holds, the participant's own
 *  cigars and others' too (W3-12 owed 2): choosing a cigar never takes the
 *  house's examples away. */
export function houseBeside(held: readonly CatalogCigar[], house: readonly HouseCigar[], hasCatalog: boolean): HouseCigar[] {
  if (!hasCatalog || !house.length) return []
  const have = new Set(held.map(cigar => cigar.sig))
  return house.filter(one => !have.has(one.sig))
}

/** The one path, asking the hive's catalog (or what is handed in). */
export function cigarChooser(deps: CigarChooserDeps = {}): CigarChooser {
  const catalogOf = (): CatalogView | null => {
    try { return (deps.catalog ? deps.catalog() : cigarCatalog()) ?? null } catch { return null }
  }
  const say = deps.say ?? cigarOfferWord
  const houseOf = async (): Promise<readonly HouseCigar[]> => {
    try { return await (deps.house ?? houseCigars)() } catch { return [] }
  }
  // Every cigar dealt as a card, by its signature: a card chosen after the
  // catalog let it go is still that cigar.
  const dealt = new Map<string, CatalogCigar>()
  const deal = (cigars: readonly CatalogCigar[]): void => { for (const cigar of cigars) if (SIG.test(cigar.sig)) dealt.set(cigar.sig, cigar) }

  /** What stands to be chosen now: the catalog's cigars, the house's
   *  examples lying beside them, and how a card of either is said. */
  const standing = async (): Promise<{
    catalog: CatalogView | null; held: CatalogCigar[]; house: HouseCigar[]; examples: readonly HouseCigar[]; said: CigarOfferSaid
  }> => {
    const catalog = catalogOf()
    const examples = catalog ? await houseOf() : []
    const theirs = new Map(examples.map(one => [one.sig, one]))
    // An example the catalog holds (it was chosen once) is still the house's
    // example: said as one, its vitola and its leaf in the page's language.
    const held = (await catalogNow(catalog)).map(cigar => {
      const example = theirs.get(cigar.sig)
      return example ? { ...cigar, written: houseOffered(example).written } : cigar
    })
    deal(held)
    const said: CigarOfferSaid = { say, ...(deps.pencilled ? { pencilled: deps.pencilled } : {}), house: new Set(theirs.keys()) }
    return { catalog, held, house: houseBeside(held, examples, !!catalog), examples, said }
  }

  const kept = (words: CigarWords): Promise<MadeCigarRecord> => keepCigar(catalogOf(), words, deps.hold ?? liveHold)

  const choices = async (): Promise<CigarCard[]> => {
    const { held, house, said } = await standing()
    return cigarCards([...held, ...house.map(houseOffered)], said)
  }

  const suggestions = async (ask: CigarChooserAsk = {}): Promise<CigarCard[]> => {
    const { held, said } = await standing()
    const read = ask.read ?? ((): readonly DecorValue[] => [])
    let chosen: readonly DecorValue[] = []
    try { chosen = read(CIGAR_WORD) ?? [] } catch { chosen = [] }
    return cigarSuggestions({
      catalog: held,
      entries: ask.entries ?? [],
      query: entryQuery(read),
      exclude: chosen.filter((value): value is string => typeof value === 'string'),
      ...(ask.lists ? { lists: ask.lists } : {}),
      ...(ask.limit !== undefined ? { limit: ask.limit } : {}),
    }, said)
  }

  /** Hand the catalog the cigars this journal's entries name, as the
   *  participant's: only the ones it was not handed before, and remembered
   *  only once it read them all, so one it could not read is tried again. */
  const hearOwn = async (journal: readonly string[]): Promise<void> => {
    const catalog = catalogOf()
    if (!catalog?.hearEntries) return
    const own = await (deps.own ?? journalCigars)(journal)
    if (!own) return
    let handed = handedTo.get(catalog)
    if (!handed) handedTo.set(catalog, handed = new Set())
    const fresh = [...new Set(own.map(entry => entry?.cigar).filter((sig): sig is string => typeof sig === 'string' && SIG.test(sig) && !handed!.has(sig)))]
    if (!fresh.length) return
    const read = await hearOwnCigars(catalog, fresh.map(cigar => ({ cigar })))
    if (read >= fresh.length) for (const sig of fresh) handed.add(sig)
  }

  /** The same, waited for a moment and no longer: a drawer opens on what
   *  the catalog holds by then, and the rest is in it the next time. */
  const ownHeard = async (journal: readonly string[] | undefined): Promise<void> => {
    if (!journal) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const waited = new Promise<void>(done => { timer = setTimeout(done, deps.ownWait ?? OWN_CIGARS_WAIT_MS) })
    await Promise.race([hearOwn(journal).catch(() => undefined), waited])
    clearTimeout(timer)
  }

  return Object.freeze({
    [CIGAR_PATH]: true as const,
    choices,
    suggestions,
    async drawer(ask: CigarChooserAsk = {}): Promise<{ items: CigarCard[]; suggestions: CigarCard[] }> {
      // A chooser is opening: what others offered is gathered for the next time.
      try { (deps.wanted ?? wantSharedCigars)() } catch { /* nobody gathers */ }
      await ownHeard(ask.journal)
      const near = await suggestions(ask)
      return cigarDrawer(await choices(), near)
    },
    async chose(choice: Pick<DecorChoice, 'label' | 'id'>, draft?: CigarDraft | null): Promise<string | null> {
      const { held, house, examples } = await standing()
      // A cigar named: one the catalog holds, one once dealt from it, or one
      // of the house's examples. Its bytes are held before the entry names
      // it, so the entry can be read back: the words kept are ones that make
      // exactly its record (nothing is held under another signature), and it
      // is the participant's from now on. Answers whether it was kept: a
      // signature that names no cigar offered here, or a cigar that could
      // not be kept, is not one the entry may name.
      const hold = async (sig: string): Promise<boolean> => {
        const example = examples.find(one => one.sig === sig)
        const cigar = held.find(one => one.sig === sig) ?? dealt.get(sig)
        const words = example?.words ?? (cigar ? await recordWords(cigar) : null)
        if (!words) return false
        const made = await kept(words)
        return made.ok && made.sig === sig
      }
      let sig: string | null = null
      const id = choice?.id
      if (typeof id === 'string' && SIG.test(id)) {
        // A card's id is the cigar: it is never made again from its words.
        sig = await hold(id) ? id : null
      } else {
        const label = typeof choice?.label === 'string' ? choice.label : ''
        const offered = [...held, ...house.map(houseOffered)]
        const named = cigarPicked(choice, offered, say) ?? cigarNamed(label, offered)
        if (named) sig = await hold(named) ? named : null
        else {
          const words = cigarWords(label, { catalog: held, say, ...(deps.vitolas ? { vitolas: deps.vitolas } : {}) })
          const made = words ? await kept(words) : null
          if (made?.ok) sig = made.sig
        }
      }
      if (sig) {
        try { draft?.set(CIGAR_WORD, [sig]) } catch { /* the surface went */ }
      }
      return sig
    },
    async written(typed: unknown): Promise<CigarWords | null> {
      const { held } = await standing()
      return cigarWords(typed, { catalog: held, say, ...(deps.vitolas ? { vitolas: deps.vitolas } : {}) })
    },
    kept,
  })
}
