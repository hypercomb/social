// revolucionstyle.com/journal/choices/cigar-chooser.spec.ts
//
// THE ONE PATH TO CHOOSE A CIGAR (W3-R13). Whatever offers cigars asks it:
// the catalog's cigars as cards; the house's examples while the hive has a
// catalog and nobody has written or been offered a cigar, and never where
// there is no catalog at all; the few laid nearest; and a card chosen, or
// words written, kept as a cigar's record with the entry's cigar set to its
// signature, and nothing set where the cigar is not one offered or could not
// be kept. A house example says that it is one for as long as it is dealt,
// chosen or not. A drawer told its journal hands the catalog the cigars that
// journal's entries name. What wears the path is the path; a copy is not.
// The humidor seal, the small way in, deals the same cards.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CatalogCigar, CatalogSource } from '../../cigar/catalog-sources.js'
import { CIGAR_CATALOG_KEY, type CatalogView } from '../../cigar/catalog-view.js'
import { makeCigarRecord, parseCigarRecord, type CigarWords, type MadeCigarRecord } from '../../cigar/cigar-record.js'
import { humidorSeal } from '../../decor/artifacts/seal/seals/humidor.js'
import type { MatchEntry } from '../../discovery/match.js'
import {
  CIGAR_PATH, JOURNAL_NUMBERS_READER_KEY, cigarChooser, cigarOfferEnglish, cigarOfferWord, houseBeside, journalCigars, wearsCigarPath,
} from './cigar-chooser.js'
import { CIGAR_OFFER_KEYS } from './cigar-offer.js'
import { HOUSE_CIGAR_WORDS, houseCigars, houseOffered } from './house-cigars.js'

const here = dirname(fileURLToPath(import.meta.url))
const LOCALES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it']

const record = async (words: CigarWords) => {
  const made = await makeCigarRecord(words)
  if (!made.ok) throw new Error(made.refusal.code)
  return made
}

const cigar = async (words: CigarWords, sources: readonly CatalogSource[] = ['mine'], written = true): Promise<CatalogCigar> => {
  const made = await record(words)
  return { sig: made.sig, record: made.record, ...(written ? { written: words } : {}), sources, hosts: [] }
}

/** A catalog that keeps as the hive's does: the record made, the cigar held from then on. */
const catalogOf = (held: CatalogCigar[] = []) => {
  const keep = vi.fn(async (written: CigarWords): Promise<MadeCigarRecord> => {
    const made = await makeCigarRecord(written)
    if (made.ok && !held.some(one => one.sig === made.sig)) held.push({ sig: made.sig, record: made.record, written, sources: ['mine'], hosts: [] })
    return made
  })
  const view: CatalogView & { keep: typeof keep } = { load: async () => undefined, cigars: () => held, keep }
  return view
}

const draftOf = () => {
  const set = vi.fn((_word: string, _values: readonly unknown[]) => undefined)
  return { set }
}

const quiet = { wanted: () => undefined }

/** The labels the house's examples are dealt with (an empty catalog deals them alone): they
 *  stay offered beside whatever the catalog holds (W3-12 owed 2). */
const houseDealt = async (): Promise<string[]> =>
  (await cigarChooser({ catalog: () => catalogOf(), ...quiet }).choices()).map(card => card.label)

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'ioc')
  vi.restoreAllMocks()
})

describe('the house\'s examples', () => {
  it('are few, the house\'s own by their maker, and each a whole cigar record', async () => {
    const house = await houseCigars()
    expect(house.length).toBeGreaterThanOrEqual(3)
    expect(house.length).toBeLessThanOrEqual(6)
    expect(house.length).toBe(HOUSE_CIGAR_WORDS.length)
    expect(new Set(house.map(one => one.sig)).size).toBe(house.length)
    for (const one of house) {
      // No maker's name but the house's: no brand list ships.
      expect(one.words.brand).toBe('Revolución')
      const made = await record(one.words)
      expect(made.sig).toBe(one.sig)
      expect((await parseCigarRecord(made.bytes, one.sig)).ok).toBe(true)
    }
  })

  it('are offered wearing no source: nothing passes for a cigar somebody wrote or offered', async () => {
    for (const one of await houseCigars()) expect(houseOffered(one).sources).toEqual([])
  })

  it('lie beside any catalog, whatever it holds, and never where there is none (W3-12 owed 2)', async () => {
    const house = await houseCigars()
    const padron = await cigar({ brand: 'Padrón' })
    expect(houseBeside([], house, true)).toEqual(house)
    expect(houseBeside([], house, false)).toEqual([])
    // A cigar of the participant's own chosen: the examples stay offered beside it.
    expect(houseBeside([padron], house, true)).toEqual(house)
    // One of them chosen is held by the catalog now: it is dealt once, from there, and the rest stay.
    const chosen = houseOffered(house[1]!)
    expect(houseBeside([{ ...chosen, sources: ['mine'] }], house, true)).toEqual(house.filter(one => one.sig !== house[1]!.sig))
  })
})

describe('what is dealt', () => {
  it('is nothing where there is no catalog at all: no cigar is made up to fill a picture', async () => {
    const chooser = cigarChooser({ catalog: () => null, ...quiet })
    expect(await chooser.choices()).toEqual([])
    expect(await chooser.drawer()).toEqual({ items: [], suggestions: [] })
    // The hive's own registry, with no catalog registered: the same.
    expect(await cigarChooser(quiet).choices()).toEqual([])
  })

  it('is the house\'s examples where the catalog holds nothing, each saying that it is one', async () => {
    const house = await houseCigars()
    const cards = await cigarChooser({ catalog: () => catalogOf(), ...quiet }).choices()
    expect(cards.map(card => card.id)).toEqual(house.map(one => one.sig))
    for (const card of cards) {
      expect(card.label).toMatch(/^Revolución /)
      expect(card.group).toBe('Revolución')
      expect(card.note).toMatch(/^The house's example · /)
    }
  })

  it('is the catalog\'s cigars first, once someone has written or offered one, with the house\'s examples still beside them (W3-12 owed 2)', async () => {
    const held = [await cigar({ brand: 'Padrón', vitola: 'Torpedo' }), await cigar({ brand: 'Cohiba', line: 'Siglo VI' }, ['shared'])]
    const house = await houseCigars()
    const cards = await cigarChooser({ catalog: () => catalogOf(held), ...quiet }).choices()
    expect(cards.slice(0, 2).map(card => [card.label, card.id, card.note])).toEqual([
      ['Padrón Torpedo', held[0]!.sig, 'Written by you'],
      ['Cohiba Siglo VI', held[1]!.sig, 'Offered by others'],
    ])
    expect(cards.slice(2).map(card => card.id)).toEqual(house.map(one => one.sig))
    for (const card of cards.slice(2)) expect(card.note).toMatch(/^The house's example · /)
  })

  it('finds the hive\'s catalog by its key when none is handed in, each time it is asked', async () => {
    const held: CatalogCigar[] = []
    Object.defineProperty(globalThis, 'ioc', { configurable: true, writable: true, value: { get: (key: string) => (key === CIGAR_CATALOG_KEY ? catalogOf(held) : undefined) } })
    const chooser = cigarChooser(quiet)
    expect((await chooser.choices()).length).toBe((await houseCigars()).length)
    held.push(await cigar({ brand: 'Padrón' }))
    expect((await chooser.choices()).map(card => card.label)).toEqual(['Padrón', ...await houseDealt()])
  })

  it('carries what its caller pencils on a card: the humidor\'s measure', async () => {
    const held = [await cigar({ brand: 'Padrón', vitola: 'Toro' })]
    const cards = await cigarChooser({ catalog: () => catalogOf(held), pencilled: one => [one.record.vitola === 'toro' ? '6 in × 52' : null], ...quiet }).choices()
    expect(cards[0]!.note).toBe('Written by you · 6 in × 52')
  })
})

describe('the drawer', () => {
  const E = (n: number): string => n.toString(16).padStart(64, '0')

  it('lays nearest the cigars whose smokers said what this entry says, and deals each cigar once', async () => {
    const [padron, cohiba, oliva] = [await cigar({ brand: 'Padrón' }), await cigar({ brand: 'Cohiba' }, ['shared']), await cigar({ brand: 'Oliva' })]
    const entries: MatchEntry[] = [
      { sig: E(1), cigar: cohiba.sig, by: 'ana', aspects: { flavour: ['cedar'], strength: ['full'] } },
      { sig: E(2), cigar: oliva.sig, by: 'ben', aspects: { flavour: ['honey'] } },
    ]
    const said: Record<string, readonly string[]> = { flavour: ['cedar'], strength: ['full'] }
    const drawer = await cigarChooser({ catalog: () => catalogOf([padron, cohiba, oliva]), ...quiet }).drawer({ entries, read: word => said[word] ?? [] })
    expect(drawer.suggestions.map(card => card.id)).toEqual([cohiba.sig])
    expect(drawer.suggestions[0]!.note).toMatch(/^Offered by others · One person also said /)
    expect(drawer.items.map(card => card.id)).toEqual([padron.sig, oliva.sig, ...(await houseCigars()).map(one => one.sig)])
  })

  it('never lays the cigar the entry already names, nor a house example nobody smoked', async () => {
    const padron = await cigar({ brand: 'Padrón' })
    const entries: MatchEntry[] = [{ sig: E(1), cigar: padron.sig, by: 'ana', aspects: { flavour: ['cedar'] } }]
    const said: Record<string, readonly string[]> = { flavour: ['cedar'], cigar: [padron.sig] }
    const drawer = await cigarChooser({ catalog: () => catalogOf([padron]), ...quiet }).drawer({ entries, read: word => said[word] ?? [] })
    expect(drawer.suggestions).toEqual([])
    const house = await houseCigars()
    // The house's examples lie beside the catalog's cigar, never laid nearest (nobody smoked them).
    expect(drawer.items.map(card => card.id)).toEqual([padron.sig, ...house.map(one => one.sig)])
    // An empty catalog: the examples are dealt, none laid nearest, whatever the entries say.
    const about: MatchEntry[] = [{ sig: E(2), cigar: house[0]!.sig, by: 'ana', aspects: { flavour: ['cedar'] } }]
    const empty = await cigarChooser({ catalog: () => catalogOf(), ...quiet }).drawer({ entries: about, read: word => (word === 'flavour' ? ['cedar'] : []) })
    expect(empty.suggestions).toEqual([])
    expect(empty.items).toHaveLength(house.length)
  })

  it('says a chooser is opening, so what others offered is gathered; reading the cards alone does not', async () => {
    const wanted = vi.fn()
    const chooser = cigarChooser({ catalog: () => catalogOf(), wanted })
    await chooser.choices()
    await chooser.suggestions()
    expect(wanted).not.toHaveBeenCalled()
    await chooser.drawer()
    expect(wanted).toHaveBeenCalledOnce()
  })
})

describe('a cigar chosen', () => {
  it('with an empty catalog, a house example chosen puts a cigar record on the entry', async () => {
    const catalog = catalogOf()
    const chooser = cigarChooser({ catalog: () => catalog, ...quiet })
    const cards = await chooser.choices()
    const draft = draftOf()
    const sig = await chooser.chose(cards[1]!, draft)
    const house = await houseCigars()
    expect(sig).toBe(house[1]!.sig)
    // The entry's cigar is the record's signature, and the record is kept: its bytes held by the catalog.
    expect(draft.set).toHaveBeenCalledWith('cigar', [house[1]!.sig])
    expect(catalog.keep).toHaveBeenCalledWith(house[1]!.words)
    // The catalog holds it now, and it is still the house's example: it never reads as a cigar the
    // participant wrote. The other examples stay beside it, one family as before.
    const after = await chooser.choices()
    expect(after).toHaveLength(house.length)
    expect(after.find(card => card.id === sig)?.label).toBe(cards[1]!.label)
    for (const card of after) {
      expect(card.note).toMatch(/^The house's example · /)
      expect(card.note).not.toContain('Written by you')
      expect(card.group).toBe('Revolución')
    }
  })

  it('a house example chosen once says that it is one for as long as it is dealt, beside cigars somebody wrote and where others offer it', async () => {
    const house = await houseCigars()
    const catalog = catalogOf()
    const chooser = cigarChooser({ catalog: () => catalog, ...quiet })
    await chooser.chose({ label: '', id: house[1]!.sig })
    await chooser.chose({ label: 'Padrón 1926' })
    // A cigar somebody wrote is in: the chosen example stays, labelled, and the unchosen ones
    // stay offered beside it under the same maker (W3-12 owed 2); the cigar written comes after.
    const cards = await chooser.choices()
    const padron = (await record({ brand: 'Padrón 1926' })).sig
    expect(cards.map(card => card.id)).toEqual([house[1]!.sig, ...house.filter((_, at) => at !== 1).map(one => one.sig), padron])
    expect(cards[0]!.note).toBe('The house\'s example · Maduro')
    for (const card of cards.slice(1, -1)) expect(card.note).toMatch(/^The house's example · /)
    expect(cards.at(-1)!.note).toBe('Written by you')
    // Heard from another hive that offers it: what it is, then that others offer it. Never "written by you".
    const elsewhere = catalogOf([{ ...houseOffered(house[1]!), sources: ['mine', 'shared'], hosts: ['host.example'] }])
    const [card] = await cigarChooser({ catalog: () => elsewhere, ...quiet }).choices()
    expect(card!.note).toBe('The house\'s example · Offered by others · Maduro')
    // Laid nearest, the same.
    const entries: MatchEntry[] = [{ sig: 'e'.repeat(64), cigar: house[1]!.sig, by: 'ana', aspects: { flavour: ['cedar'] } }]
    const near = await cigarChooser({ catalog: () => elsewhere, ...quiet }).suggestions({ entries, read: word => (word === 'flavour' ? ['cedar'] : []) })
    expect(near[0]!.note).toMatch(/^The house's example · Offered by others · One person also said /)
  })

  it('with an empty catalog, a name of your own is kept as a cigar record on the entry', async () => {
    const catalog = catalogOf()
    const chooser = cigarChooser({ catalog: () => catalog, ...quiet })
    const draft = draftOf()
    const sig = await chooser.chose({ label: 'Arturo Fuente Hemingway' }, draft)
    expect(sig).toBe((await record({ brand: 'Arturo Fuente Hemingway' })).sig)
    expect(draft.set).toHaveBeenCalledWith('cigar', [sig])
    expect(catalog.keep).toHaveBeenCalledWith({ brand: 'Arturo Fuente Hemingway' })
    // A cigar someone really wrote is in: the examples stay offered beside it (W3-12 owed 2).
    expect((await chooser.choices()).map(card => card.label)).toEqual(['Arturo Fuente Hemingway', ...await houseDealt()])
  })

  it('a card of the catalog is that cigar: kept by words that make exactly its record', async () => {
    const heard = await cigar({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }, ['shared'], false)
    const catalog = catalogOf([heard])
    const chooser = cigarChooser({ catalog: () => catalog, ...quiet })
    const draft = draftOf()
    const [card] = await chooser.choices()
    expect(await chooser.chose(card!, draft)).toBe(heard.sig)
    expect(draft.set).toHaveBeenCalledWith('cigar', [heard.sig])
    expect(catalog.keep).toHaveBeenCalledOnce()
    expect((await record(catalog.keep.mock.calls[0]![0])).sig).toBe(heard.sig)
  })

  it('words that name one cigar offered are that cigar; other words are a cigar of their own', async () => {
    const held = [await cigar({ brand: 'Padrón', line: '1964 Anniversary' }), await cigar({ brand: 'Padrón', line: '1926' })]
    const catalog = catalogOf(held)
    const chooser = cigarChooser({ catalog: () => catalog, ...quiet })
    expect(await chooser.chose({ label: 'padrón 1964 anniversary' })).toBe(held[0]!.sig)
    // A new cigar of a maker the catalog knows: the maker is that maker, the rest its line.
    const made = await chooser.chose({ label: 'Padrón Family Reserve' })
    expect(made).toBe((await record({ brand: 'Padrón', line: 'Family Reserve' })).sig)
    expect(catalog.keep).toHaveBeenLastCalledWith({ brand: 'Padrón', line: 'Family Reserve' })
  })

  it('holds the record\'s bytes itself where there is no catalog to keep the cigar', async () => {
    const hold = vi.fn(async (_bytes: Uint8Array) => undefined)
    const chooser = cigarChooser({ catalog: () => null, hold, ...quiet })
    const draft = draftOf()
    const sig = await chooser.chose({ label: 'Cohiba Siglo VI' }, draft)
    const made = await record({ brand: 'Cohiba Siglo VI' })
    expect(sig).toBe(made.sig)
    expect([...hold.mock.calls[0]![0]]).toEqual([...made.bytes])
    expect(draft.set).toHaveBeenCalledWith('cigar', [made.sig])
  })

  it('names no cigar, and sets nothing on the entry, where no words were given or the cigar could not be kept', async () => {
    const draft = draftOf()
    expect(await cigarChooser({ catalog: () => catalogOf(), ...quiet }).chose({ label: '   ' }, draft)).toBeNull()
    const failing: CatalogView = { cigars: () => [], keep: async () => { throw new Error('store') } }
    expect(await cigarChooser({ catalog: () => failing, ...quiet }).chose({ label: 'Cohiba' }, draft)).toBeNull()
    expect(draft.set).not.toHaveBeenCalled()
  })

  it('a card whose id names no cigar offered here names nothing: the entry never names a record nobody holds', async () => {
    const catalog = catalogOf([await cigar({ brand: 'Padrón' })])
    const draft = draftOf()
    expect(await cigarChooser({ catalog: () => catalog, ...quiet }).chose({ label: 'Padrón', id: 'c'.repeat(64) }, draft)).toBeNull()
    expect(catalog.keep).not.toHaveBeenCalled()
    // A house example's signature, where there is no catalog for it to lie beside: not offered, so not named.
    const house = await houseCigars()
    const hold = vi.fn(async (_bytes: Uint8Array) => undefined)
    expect(await cigarChooser({ catalog: () => null, hold, ...quiet }).chose({ label: '', id: house[0]!.sig }, draft)).toBeNull()
    expect(hold).not.toHaveBeenCalled()
    expect(draft.set).not.toHaveBeenCalled()
  })

  it('a card of the catalog that could not be kept names nothing, by its id or by its words', async () => {
    const heard = await cigar({ brand: 'Padrón', line: '1964 Anniversary' }, ['shared'])
    const keep = vi.fn(async (_written: CigarWords): Promise<MadeCigarRecord> => { throw new Error('store') })
    const failing: CatalogView = { cigars: () => [heard], keep }
    const chooser = cigarChooser({ catalog: () => failing, ...quiet })
    const draft = draftOf()
    const [card] = await chooser.choices()
    expect(await chooser.chose(card!, draft)).toBeNull()
    expect(keep).toHaveBeenCalledOnce()
    expect(await chooser.chose({ label: 'Padrón 1964 Anniversary' }, draft)).toBeNull()
    // A house example the catalog could not keep: the same.
    const empty: CatalogView = { cigars: () => [], keep }
    const house = await houseCigars()
    expect(await cigarChooser({ catalog: () => empty, ...quiet }).chose({ label: '', id: house[0]!.sig }, draft)).toBeNull()
    expect(draft.set).not.toHaveBeenCalled()
  })

  it('a card of a catalog that cannot keep is held by its bytes, and named only once they are', async () => {
    const heard = await cigar({ brand: 'Padrón', line: '1926' }, ['shared'])
    const bare: CatalogView = { cigars: () => [heard] }
    const hold = vi.fn(async (_bytes: Uint8Array) => undefined)
    const draft = draftOf()
    expect(await cigarChooser({ catalog: () => bare, hold, ...quiet }).chose({ label: '', id: heard.sig }, draft)).toBe(heard.sig)
    expect([...hold.mock.calls[0]![0]]).toEqual([...(await record({ brand: 'Padrón', line: '1926' })).bytes])
    expect(draft.set).toHaveBeenCalledWith('cigar', [heard.sig])
    const dropped = vi.fn(async (_bytes: Uint8Array) => { throw new Error('no store') })
    const second = draftOf()
    expect(await cigarChooser({ catalog: () => bare, hold: dropped, ...quiet }).chose({ label: '', id: heard.sig }, second)).toBeNull()
    expect(second.set).not.toHaveBeenCalled()
  })

  it('reads words written as a cigar\'s, for a page that finishes them on a band, and keeps the band', async () => {
    const catalog = catalogOf([await cigar({ brand: 'Padrón', line: '1964 Anniversary' })])
    const chooser = cigarChooser({ catalog: () => catalog, vitolas: ['robusto', 'toro'], ...quiet })
    expect(await chooser.written('Padrón 1926 Toro')).toEqual({ brand: 'Padrón', line: '1926', vitola: 'Toro' })
    expect(await chooser.written('')).toBeNull()
    const made = await chooser.kept({ brand: 'Padrón', line: '1926', vitola: 'Toro' })
    expect(made.ok && made.sig).toBe((await record({ brand: 'Padrón', line: '1926', vitola: 'Toro' })).sig)
    expect((await chooser.kept({ brand: '' })).ok).toBe(false)
  })
})

describe('the participant\'s own cigars, heard when a drawer opens', () => {
  /** A catalog that hears entries as the hive's does: each cigar named is the participant's from then on. */
  const hearing = async (known: CatalogCigar[]) => {
    const held: CatalogCigar[] = []
    const hearEntries = vi.fn(async (entries: readonly { readonly cigar?: string }[]) => {
      let read = 0
      for (const entry of entries) {
        const found = known.find(one => one.sig === entry.cigar)
        if (!found) continue
        read++
        if (!held.some(one => one.sig === found.sig)) held.push(found)
      }
      return read
    })
    const view: CatalogView & { hearEntries: typeof hearEntries } = { cigars: () => held, hearEntries }
    return view
  }

  it('hands the catalog the cigars the journal\'s entries name, so they are dealt after the catalog was made anew, ahead of the examples', async () => {
    const [padron, cohiba] = [await cigar({ brand: 'Padrón' }), await cigar({ brand: 'Cohiba' })]
    const catalog = await hearing([padron, cohiba])
    const own = vi.fn(async (_journal: readonly string[]) => [{ cigar: padron.sig }, { cigar: padron.sig }, { cigar: cohiba.sig }, {}])
    const chooser = cigarChooser({ catalog: () => catalog, own, ...quiet })
    // Not told its journal, nothing is heard: the catalog is empty, and the examples are dealt.
    expect((await chooser.drawer()).items).toHaveLength((await houseCigars()).length)
    expect(own).not.toHaveBeenCalled()
    const drawer = await chooser.drawer({ journal: ['cigars'] })
    expect(own).toHaveBeenCalledWith(['cigars'])
    // Each cigar once, however many entries name it.
    expect(catalog.hearEntries).toHaveBeenCalledWith([{ cigar: padron.sig }, { cigar: cohiba.sig }])
    expect(drawer.items.map(card => card.label)).toEqual(['Padrón', 'Cohiba', ...await houseDealt()])
  })

  it('hands over only what is new the next time, and tries again what the catalog could not read', async () => {
    const [padron, cohiba, oliva] = [await cigar({ brand: 'Padrón' }), await cigar({ brand: 'Cohiba' }), await cigar({ brand: 'Oliva' })]
    const known = [padron]
    const catalog = await hearing(known)
    const named = [{ cigar: padron.sig }]
    const chooser = cigarChooser({ catalog: () => catalog, own: async () => named, ...quiet })
    await chooser.drawer({ journal: ['cigars'] })
    await chooser.drawer({ journal: ['cigars'] })
    expect(catalog.hearEntries).toHaveBeenCalledOnce()
    // A new entry names another cigar: only that one is handed over. Its bytes are not held yet, so it is not read.
    named.push({ cigar: cohiba.sig })
    await chooser.drawer({ journal: ['cigars'] })
    expect(catalog.hearEntries).toHaveBeenLastCalledWith([{ cigar: cohiba.sig }])
    // Still unread, it is tried again, with whatever else is new; once read, it is not handed over again.
    known.push(cohiba, oliva)
    named.push({ cigar: oliva.sig })
    await chooser.drawer({ journal: ['cigars'] })
    expect(catalog.hearEntries).toHaveBeenLastCalledWith([{ cigar: cohiba.sig }, { cigar: oliva.sig }])
    await chooser.drawer({ journal: ['cigars'] })
    expect(catalog.hearEntries).toHaveBeenCalledTimes(3)
  })

  it('waits a moment and no longer: a journal slow to list never keeps the drawer shut', async () => {
    const padron = await cigar({ brand: 'Padrón' })
    const catalog = await hearing([padron])
    let listed: (own: readonly { cigar?: string }[]) => void = () => undefined
    const own = () => new Promise<readonly { cigar?: string }[]>(done => { listed = done })
    const chooser = cigarChooser({ catalog: () => catalog, own, ownWait: 5, ...quiet })
    const drawer = await chooser.drawer({ journal: ['cigars'] })
    expect(drawer.items).toHaveLength((await houseCigars()).length)
    // What was listed late is in the catalog the next time it is read.
    listed([{ cigar: padron.sig }])
    await new Promise(done => setTimeout(done, 0))
    expect((await chooser.choices()).map(card => card.label)).toEqual(['Padrón', ...await houseDealt()])
  })

  it('hears nothing where the journal cannot be listed, the catalog cannot hear, or the listing fails', async () => {
    const catalog = await hearing([])
    await cigarChooser({ catalog: () => catalog, own: async () => null, ...quiet }).drawer({ journal: ['cigars'] })
    await cigarChooser({ catalog: () => catalog, own: async () => { throw new Error('history') }, ...quiet }).drawer({ journal: ['cigars'] })
    expect(catalog.hearEntries).not.toHaveBeenCalled()
    const own = vi.fn(async () => [{ cigar: 'a'.repeat(64) }])
    const deaf = catalogOf()
    expect((await cigarChooser({ catalog: () => deaf, own, ...quiet }).drawer({ journal: ['cigars'] })).items.length).toBeGreaterThan(0)
    expect(own).not.toHaveBeenCalled()
  })

  it('asks the hive\'s reader of a journal\'s numbers for them, by its key, and says so where there is none', async () => {
    expect(await journalCigars(['cigars'])).toBeNull()
    const at = vi.fn(async (_journal: readonly string[]) => ({ numbers: { cigars: [{ cigar: 'a'.repeat(64), smoked: 3 }, { cigar: 'b'.repeat(64), smoked: 1 }] } }))
    Object.defineProperty(globalThis, 'ioc', { configurable: true, writable: true, value: { get: (key: string) => (key === JOURNAL_NUMBERS_READER_KEY ? { at } : undefined) } })
    expect(await journalCigars(['cigars'])).toEqual([{ cigar: 'a'.repeat(64) }, { cigar: 'b'.repeat(64) }])
    expect(at).toHaveBeenCalledWith(['cigars'])
    // A journal it cannot list is "could not say", never "names none".
    at.mockResolvedValueOnce(null as never)
    expect(await journalCigars(['elsewhere'])).toBeNull()
  })
})

describe('what wears the path', () => {
  it('is the path itself, and an aspect it was spread into; a copy of the offer is not', () => {
    const path = cigarChooser(quiet)
    expect(wearsCigarPath(path)).toBe(true)
    const aspect = { part: 'Cigar', names: true, ...path }
    expect(aspect[CIGAR_PATH]).toBe(true)
    expect(wearsCigarPath(aspect)).toBe(true)
    // The same members, kept somewhere else: a way of its own, never asked as the path.
    const copy = { part: 'Cigar', names: true, choices: path.choices, drawer: path.drawer, chose: path.chose }
    expect(wearsCigarPath(copy)).toBe(false)
    expect(wearsCigarPath({ [CIGAR_PATH]: true, choices: path.choices })).toBe(false)
    expect(wearsCigarPath(null)).toBe(false)
    expect(wearsCigarPath(undefined)).toBe(false)
  })
})

describe('the humidor seal, the small way in', () => {
  it('keeps no list of its own: it deals what the one path deals', async () => {
    const held = [await cigar({ brand: 'Padrón', vitola: 'Torpedo' })]
    Object.defineProperty(globalThis, 'ioc', { configurable: true, writable: true, value: { get: (key: string) => (key === CIGAR_CATALOG_KEY ? catalogOf(held) : undefined) } })
    const aspect = humidorSeal.aspect!
    expect(aspect.names).toBe(true)
    expect(await aspect.choices()).toEqual(await cigarChooser(quiet).choices())
    expect((await aspect.choices()).map(card => card.id)).toEqual([held[0]!.sig, ...(await houseCigars()).map(one => one.sig)])
  })

  it('offers the house\'s examples where the hive\'s catalog is empty, and nothing where the hive has none', async () => {
    expect(await humidorSeal.aspect!.choices()).toEqual([])
    Object.defineProperty(globalThis, 'ioc', { configurable: true, writable: true, value: { get: (key: string) => (key === CIGAR_CATALOG_KEY ? catalogOf() : undefined) } })
    const cards = await humidorSeal.aspect!.choices()
    expect(cards.map(card => card.id)).toEqual((await houseCigars()).map(one => one.sig))
  })

  it('reads no catalog and folds no cigar itself', () => {
    const source = readFileSync(join(here, '..', '..', 'decor', 'artifacts', 'seal', 'seals', 'humidor.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(source).not.toMatch(/CigarCatalogService|\.cigars\(|\.search\(|ioc/)
    expect(source).toContain('journal/choices/cigar-chooser.js')
  })
})

describe('its words', () => {
  const fragment = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
  const keys = [CIGAR_OFFER_KEYS.house, `${CIGAR_OFFER_KEYS.said}.one`, `${CIGAR_OFFER_KEYS.said}.other`]

  it('are in the fragment of this directory, in every one of the fourteen languages, with their tokens', () => {
    expect(Object.keys(fragment).sort()).toEqual([...LOCALES].sort())
    for (const locale of LOCALES) {
      for (const key of keys) expect(fragment[locale]![key], `${locale} ${key}`).toBeTruthy()
      expect(fragment[locale]![`${CIGAR_OFFER_KEYS.said}.one`]).toContain('{words}')
      expect(fragment[locale]![`${CIGAR_OFFER_KEYS.said}.other`]).toContain('{words}')
      expect(fragment[locale]![`${CIGAR_OFFER_KEYS.said}.other`]).toContain('{count}')
      expect(Object.keys(fragment[locale]!).sort()).toEqual(Object.keys(fragment['en']!).sort())
    }
    // Translated: no language but English says the English.
    for (const locale of LOCALES.filter(one => one !== 'en')) {
      for (const key of keys) expect(fragment[locale]![key], `${locale} ${key}`).not.toBe(fragment['en']![key])
    }
  })

  it('fall back to the English of the fragment that owns the key, with its plural', () => {
    expect(cigarOfferEnglish(CIGAR_OFFER_KEYS.house)).toBe('The house\'s example')
    expect(cigarOfferEnglish(CIGAR_OFFER_KEYS.said, { count: 1, words: 'Cedar' })).toBe('One person also said Cedar')
    expect(cigarOfferEnglish(CIGAR_OFFER_KEYS.said, { count: 3, words: 'Cedar' })).toBe('3 people also said Cedar')
    expect(cigarOfferEnglish('journal.cigar.source.mine')).toBe('Written by you')
    expect(cigarOfferEnglish('journal.nobody.has.this')).toBe('journal.nobody.has.this')
    expect(cigarOfferWord(CIGAR_OFFER_KEYS.house)).toBeTruthy()
  })
})
