// revolucionstyle.com/journal/flat/flat-journal-mount.spec.ts
//
// The flat journal on screen, against the journal's own seams handed in: it
// reads the entry through the store and draws it; a press is kept through the
// store as the entry's next fields and shown at once; changes are kept in
// order and the last one asked decides what the page shows; words on their
// way ride with every change made meanwhile; a change the store does not keep
// is taken back off the page and can be tried again; the aspects are the
// room's, found through the resolve seam as they stand on the tile (a trait
// the tile was given, a module the tile names), and their drawer is the
// choices seam's; the cigar is chosen the one way a cigar is chosen anywhere
// (the humidor's offer: the catalog's cards, the few laid nearest, the
// house's examples while nobody has written one), in that same drawer, and
// is kept as its record with the entry naming it; that one way is asked of
// the artifact naming the entry only where it wears the path, never of a
// copy; a card that could not be kept names nothing; the drawer is asked on
// the tile's journal, so the cigars written before are heard;
// nothing out for one tile answers into another; Escape closes a drawer
// before the page and gives the focus back to the line; a reader changes
// nothing; the hive's keys are held while the page is up; a language heard
// at once on opening is not a change; "Begin an entry" keeps the page up and
// opens it on the tile the entry seam made.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import type { CatalogCigar } from '../../cigar/catalog-sources.js'
import { makeCigarRecord, type CigarWords, type MadeCigarRecord } from '../../cigar/cigar-record.js'
import type { DecorArtifact, DecorChoice } from '../../decor/kit/decor.js'
import { sceneChoices, type SceneChoicesAsk } from '../../decor/scene/seams/choices.js'
import { sceneResolve } from '../../decor/scene/seams/resolve.js'
import { sceneTraits } from '../../decor/scene/seams/traits.js'
import type { MatchEntry } from '../../discovery/match.js'
import { cigarChooser } from '../choices/cigar-chooser.js'
import { houseCigars } from '../choices/house-cigars.js'
import type { Journal } from '../entry/journal-document.js'
import type { EntryKept, EntryRead, JournalFields } from '../entry/journal-store.js'
import { FLAT_JOURNAL_HOST_ID, FLAT_JOURNAL_OWNER, FlatJournalMount, type FlatJournalDeps } from './flat-journal-mount.js'
import { keyed } from './flat-journal-page.js'
import { FlatStills, stillDraft, stillKey } from './flat-journal-stills.js'
import { flatEnglish } from './flat-journal-words.js'

const ENTRY_SIG = 'e'.repeat(64)
const WORDS_SIG = 'a'.repeat(64)
const WHEN = Date.UTC(2026, 11, 11, 21, 40) / 1000

afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); document.head.replaceChildren() })

const flush = async (): Promise<void> => { for (let turn = 0; turn < 6; turn++) await new Promise(done => setTimeout(done, 0)) }

const journal = (fields: JournalFields): Journal => ({ ...fields, salt: 's'.repeat(32), sig: ENTRY_SIG } as Journal)

const artifact = (name: string, role: string | undefined, aspect?: DecorArtifact['aspect']): DecorArtifact =>
  ({ name, label: name, ...(aspect ? { aspect } : {}), ...(role ? { role } : {}) } as DecorArtifact)

const STRENGTH: DecorChoice[] = [{ label: 'Mild', id: 'mild' }, { label: 'Full', id: 'full' }]
const PAIRING: DecorChoice[] = [{ label: 'Espresso' }, { label: 'Port wine' }]

/** A keep the spec answers by hand. */
interface Held { readonly change: { fields: JournalFields; text?: string }; land(kept?: EntryKept): void }

function setup(over: {
  read?: EntryRead
  kept?: (fields: JournalFields) => EntryKept
  hand?: boolean
  readOnly?: boolean
  catalog?: FlatJournalDeps['catalog']
  resolve?: FlatJournalDeps['resolve']
  /** The entries the cards laid nearest are found among. */
  entries?: FlatJournalDeps['entries']
  /** What the artifact naming the entry offers, in place of the seal's bare aspect. */
  namer?: DecorArtifact['aspect']
  /** The one path, handed in whole. */
  chooser?: FlatJournalDeps['chooser']
  /** Put the room's real drawer up, in place of the one the spec answers by hand. */
  drawer?: boolean
  /** The artifacts' pictures, handed in; with them the view has a cigar beside its header. */
  stills?: FlatJournalDeps['stills']
  prints?: FlatJournalDeps['prints']
} = {}) {
  let held: JournalFields = { when: WHEN, aspects: { strength: ['full'] } }
  const read = vi.fn(async (_at: readonly string[], _options?: unknown): Promise<EntryRead> =>
    over.read ?? { from: 'journal', sig: ENTRY_SIG, journal: journal(held), text: 'Even burn.', wordsHeld: true })
  const hands: Held[] = []
  const keep = vi.fn((_at: readonly string[], change: { fields: JournalFields; text?: string }): Promise<EntryKept> => {
    const landed = (): EntryKept => {
      held = change.text !== undefined ? { ...change.fields, words: WORDS_SIG } : change.fields
      return { ok: true, changed: true, sig: ENTRY_SIG, journal: journal(held) }
    }
    if (over.hand) return new Promise(done => hands.push({ change, land: kept => done(kept ?? landed()) }))
    if (over.kept) return Promise.resolve(over.kept(change.fields))
    return Promise.resolve(landed())
  })
  const artifacts = [
    artifact('card', 'header'),
    artifact('humidor', 'seal', over.namer ?? { part: 'Cigar', names: true, choices: () => [] }),
    artifact('strength', 'prop', { part: 'Strength', choices: () => STRENGTH }),
    artifact('pairing', 'prop', { part: 'Pairing', choices: () => PAIRING }),
    artifact('flavour', 'tool', { part: 'Flavour', choices: () => [] }),
    artifact('lamp', 'prop'),
    ...(over.stills ? [artifact('cigar', 'beside-header')] : []),
  ]
  const load = vi.fn(async (names: readonly string[]) => artifacts.filter(one => names.includes(one.name)))
  const registry = {
    names: () => artifacts.map(one => one.name),
    has: (name: string) => artifacts.some(one => one.name === name),
    roleOf: (name: string) => artifacts.find(one => one.name === name)?.role as never,
    load,
  }
  // The room's seam, as a hive without a trait provider answers: the view's words, brought as they are.
  const resolve = over.resolve ?? {
    words: vi.fn(async (from: unknown) => sceneTraits.of(from as never)),
    bring: vi.fn(async (_from: unknown, words: readonly string[]) => load(words)),
  }
  const asks: SceneChoicesAsk[] = []
  const closed = vi.fn()
  const choices = {
    answers: vi.fn(async (_carried: string, aspect: NonNullable<DecorArtifact['aspect']>) => [...await aspect.choices()]),
    offer: vi.fn((ask: SceneChoicesAsk) => { asks.push(ask); return over.drawer ? sceneChoices.offer(ask) : { close: closed } }),
  }
  const begin = vi.fn()
  const deps: FlatJournalDeps = {
    store: () => ({ read, keep }),
    registry: () => registry as never,
    resolve: resolve as never,
    choices,
    ...(over.catalog ? { catalog: over.catalog } : { catalog: () => undefined }),
    ...(over.entries ? { entries: over.entries } : {}),
    ...(over.chooser ? { chooser: over.chooser } : {}),
    ...(over.stills ? { stills: over.stills } : {}),
    ...(over.prints ? { prints: over.prints } : {}),
    resource: async () => null,
    hold: async () => 'h'.repeat(64),
    ratingWords: async () => ['draw', 'burn'],
    readOnly: () => over.readOnly === true,
    say: flatEnglish,
    locale: () => 'en',
    begin,
  }
  const mount = new FlatJournalMount(deps)
  return { mount, read, keep, load, choices, asks, closed, begin, hands, registry, artifacts }
}

const pressOn = (mount: FlatJournalMount, key: string): HTMLElement => {
  const found = keyed(mount.page!.element, key)
  if (!found) throw new Error(`nothing drawn under ${key}`)
  found.click()
  return found
}

const escape = (mount: FlatJournalMount): void => {
  ;(document.activeElement ?? mount.page!.element).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
}

describe('reading', () => {
  it('reads the entry on the tile and draws it, holding the hive\'s keys while it is up', async () => {
    const said: unknown[] = []
    const off = EffectBus.on<{ reason: string }>('keymap:hold', hold => said.push(hold))
    const { mount, read } = setup()
    mount.open(['cigars', 'friday'])
    await flush()
    expect(read.mock.calls[0]![0]).toEqual(['cigars', 'friday'])
    expect(document.getElementById(FLAT_JOURNAL_HOST_ID)).toBeTruthy()
    expect(mount.page!.element.textContent).toContain('Even burn.')
    expect(keyed(mount.page!.element, 'off-strength-full')?.textContent).toContain('Full')
    expect(said).toContainEqual({ reason: FLAT_JOURNAL_OWNER })
    off()
    mount.close()
  })

  it('offers the room\'s aspects: not the ones it draws itself, nor the one naming the cigar', async () => {
    const { mount, load } = setup()
    mount.open(['cigars', 'friday'])
    await flush()
    expect(load.mock.calls[0]![0]).not.toContain('card')
    const shelf = [...mount.page!.element.querySelectorAll<HTMLElement>('[data-key^="shelf-"]')].map(tag => tag.dataset['key'])
    expect(shelf).toEqual(['shelf-aspect:pairing', 'shelf-aspect:flavour', 'shelf-ratings', 'shelf-minutes'])
    mount.close()
  })

  it('finds the aspects through the room\'s resolve seam, naming the tile, when none is handed in', async () => {
    const words = vi.spyOn(sceneResolve, 'words').mockResolvedValue(['strength'])
    const bring = vi.spyOn(sceneResolve, 'bring').mockResolvedValue([artifact('strength', 'prop', { part: 'Strength', choices: () => STRENGTH })])
    // Made without a seam handed in: the room's own is the one asked.
    const bare = new FlatJournalMount({
      store: () => ({ read: async () => ({ from: 'none' }) as EntryRead, keep: async () => ({ ok: false, unkept: 'hive' }) as EntryKept }),
      registry: () => ({ roleOf: () => 'prop' }) as never,
      choices: { answers: async () => [], offer: () => ({ close: () => undefined }) },
      ratingWords: async () => [],
      readOnly: () => false,
      say: flatEnglish,
      locale: () => 'en',
    })
    bare.open(['cigars', 'friday'])
    await flush()
    expect(words).toHaveBeenCalledWith(expect.anything(), ['cigars', 'friday'])
    expect(bring).toHaveBeenCalledWith(expect.anything(), ['strength'], ['cigars', 'friday'])
    bare.close()
  })

  it('offers what stands on the tile: a trait the tile was given, and the module the tile names in place of the package\'s', async () => {
    // The tile was given `pairing` with the `trait` word, and its filling tile names its own module for `strength`.
    const SWAPPED: DecorChoice[] = [{ label: 'Smooth', id: 'smooth' }, { label: 'Punchy', id: 'punchy' }]
    const given = artifact('pairing', 'prop', { part: 'Pairing', choices: () => PAIRING })
    const swapped = artifact('strength', 'prop', { part: 'Body', choices: () => SWAPPED })
    const resolve = {
      words: vi.fn(async () => ['card', 'strength', 'pairing']),
      bring: vi.fn(async (_registry: unknown, words: readonly string[]) => [swapped, given].filter(one => words.includes(one.name))),
    }
    const { mount, asks } = setup({ resolve })
    mount.open(['cigars', 'friday'])
    await flush()
    expect(resolve.words).toHaveBeenCalledWith(expect.anything(), ['cigars', 'friday'])
    expect(resolve.bring).toHaveBeenCalledWith(expect.anything(), ['strength', 'pairing'], ['cigars', 'friday'])
    // The swapped module's part names the line, and its answers are the ones offered.
    expect(keyed(mount.page!.element, 'line-strength')?.textContent).toContain('Body')
    expect(keyed(mount.page!.element, 'shelf-aspect:pairing')).toBeTruthy()
    pressOn(mount, 'line-strength')
    expect(asks[0]!.choices).toEqual(SWAPPED)
    expect(asks[0]!.artifact.label).toBe('Body')
    mount.close()
  })

  it('says a tile with no entry has none, asks the journal to begin one, and opens on the tile it made', async () => {
    const { mount, begin, read } = setup({ read: { from: 'none' } as EntryRead })
    mount.open(['cigars'])
    await flush()
    expect(mount.page!.element.textContent).toContain('No entry on this tile yet')
    pressOn(mount, 'begin')
    expect(begin).toHaveBeenCalledWith(['cigars'])
    expect(mount.isOpen).toBe(true)
    expect(mount.page!.element.textContent).toContain('Beginning an entry')
    // Another view opening, or an old ask, is not the made tile.
    EffectBus.emit('view:open-for-tile', { view: 'site', segments: ['elsewhere'], at: Date.now() })
    expect(mount.at).toEqual(['cigars'])
    EffectBus.emit('view:open-for-tile', { view: 'journal', segments: ['cigars', 'smoke-1'], at: Date.now() })
    await flush()
    expect(mount.isOpen).toBe(true)
    expect(mount.at).toEqual(['cigars', 'smoke-1'])
    expect(read.mock.calls.at(-1)![0]).toEqual(['cigars', 'smoke-1'])
    mount.close()
  })

  it('shows an old page as it was kept, and changes nothing on it', async () => {
    const { mount, keep } = setup({ read: { from: 'page', at: ['cigars'], pageSig: 'p'.repeat(64), text: 'An old page.', held: true, aspects: { strength: ['mild'] } } as never })
    mount.open(['cigars'])
    await flush()
    expect(mount.page!.element.textContent).toContain('An old page.')
    expect(mount.page!.element.textContent).toContain('written before entries had a place of their own')
    expect(keyed(mount.page!.element, 'sheet')).toBeNull()
    expect(keep).not.toHaveBeenCalled()
    mount.close()
  })

  it('does not take the language the bus hands it on opening for a change: the page keeps its focus and is read once', async () => {
    EffectBus.emit('locale:changed', { locale: 'en' })
    const { mount, read } = setup()
    mount.open(['cigars', 'friday'])
    expect(mount.page!.element.contains(document.activeElement)).toBe(true)
    await flush()
    expect(read).toHaveBeenCalledOnce()
    expect(mount.page!.element.contains(document.activeElement)).toBe(true)
    // A language chosen while it is up draws it again.
    EffectBus.emit('locale:changed', { locale: 'de' })
    await flush()
    expect(read).toHaveBeenCalledTimes(2)
    mount.close()
  })
})

describe('the artifacts\' own pictures, and the prints', () => {
  /** A still-taker that draws nothing: each picture's bytes are its artifact's word. */
  const stillsOf = (taken: string[]): FlatStills => new FlatStills({
    can: () => true,
    parts: async (_registry, _at, wanted) => wanted.map(one => ({ artifact: artifact(one.word, undefined) })),
    setup: async () => ({}) as never,
    take: async (_setup, parts, options) => {
      const word = parts[0]!.artifact.name
      taken.push(`${word}:${String(options.draft?.read('vitola')[0] ?? '')}`)
      return { ok: true, still: { bytes: new TextEncoder().encode(word), signature: 's'.repeat(64), width: 1, height: 1, at: 0, spots: {} } }
    },
    url: bytes => `blob:${new TextDecoder().decode(bytes)}`,
    revoke: () => undefined,
  })

  /** An entry naming a cigar the catalog holds: the cigar is known. */
  const withCigar = async () => {
    const made = await makeCigarRecord({ brand: 'Padrón', line: '1964', vitola: 'Torpedo', wrapper: 'Maduro' })
    if (!made.ok) throw new Error(made.refusal.code)
    const held: CatalogCigar = { sig: made.sig, record: made.record, sources: ['mine'], hosts: [] }
    return {
      read: { from: 'journal', sig: ENTRY_SIG, journal: journal({ when: WHEN, cigar: made.sig, aspects: { strength: ['full'] } }), text: 'Even burn.', wordsHeld: true } as EntryRead,
      catalog: () => ({ load: async () => undefined, cigars: () => [held], keep: async () => made }),
    }
  }

  it('asks for the cigar\'s and the pen\'s stills by their roles once the page is up, lays them as they come, and draws each once', async () => {
    const taken: string[] = []
    const { mount } = setup({ stills: stillsOf(taken), readOnly: true, ...await withCigar() })
    mount.open(['cigars', 'friday'])
    await flush()
    await flush()
    // The fake view's thing beside the header is `cigar`; its tool is `flavour`. No word is named by the page.
    expect(taken.sort()).toEqual(['cigar:torpedo', 'flavour:torpedo'])
    const still = mount.page!.element.querySelector('.hc-jflat-cigar img.hc-jflat-cigar-art.is-still')!
    expect(still.getAttribute('src')).toBe('blob:cigar')
    mount.close()
    mount.open(['cigars', 'friday'])
    await flush()
    await flush()
    expect(taken).toHaveLength(2)
    expect(mount.page!.element.querySelector('.hc-jflat-cigar img.is-still')).toBeTruthy()
    mount.close()
  })

  it('lays the pen\'s still where the sheet is written on, and keeps the cigar\'s stand-in while it asks which cigar it was', async () => {
    const taken: string[] = []
    const { mount } = setup({ stills: stillsOf(taken) })
    mount.open(['cigars', 'friday'])
    await flush()
    await flush()
    expect(mount.page!.element.querySelector('.hc-jflat-pen.is-resting img')!.getAttribute('src')).toBe('blob:flavour')
    expect(keyed(mount.page!.element, 'cigar')!.querySelector('svg.hc-jflat-cigar-art [stroke-dasharray]')).toBeTruthy()
    // No cigar is known: none is drawn for a picture the page would not show.
    expect(taken).toEqual(['flavour:'])
    mount.close()
  })

  it('asks a reader\'s empty tile for no picture at all, and the blank sheet only for the pen', async () => {
    const taken: string[] = []
    const reader = setup({ stills: stillsOf(taken), readOnly: true, read: { from: 'none' } as EntryRead })
    reader.mount.open(['cigars'])
    await flush()
    await flush()
    expect(reader.mount.page!.element.textContent).toContain('This tile holds no entry to read.')
    expect(taken).toEqual([])
    reader.mount.close()
    const writer = setup({ stills: stillsOf(taken), read: { from: 'none' } as EntryRead })
    writer.mount.open(['cigars'])
    await flush()
    await flush()
    expect(taken).toEqual(['flavour:'])
    const blank = keyed(writer.mount.page!.element, 'begin')!
    expect(blank.querySelector('img.hc-jflat-pen-art')!.getAttribute('src')).toBe('blob:flavour')
    expect(blank.querySelector('svg.hc-jflat-cigar-art')).toBeTruthy()
    writer.mount.close()
  })

  it('takes no picture behind the page\'s back where the room\'s own setup answers the low tier, and asks nothing again', async () => {
    const take = vi.fn(async () => ({ ok: false as const, reason: 'empty' as const }))
    const setupOf = vi.fn(async () => ({ tier: 'low' }) as never)
    const stills = new FlatStills({ can: () => true, parts: async () => [{ artifact: artifact('cigar', undefined) }], setup: setupOf, take, url: () => null, revoke: () => undefined })
    const { mount } = setup({ stills, ...await withCigar() })
    mount.open(['cigars', 'friday'])
    await flush()
    await flush()
    expect(take).not.toHaveBeenCalled()
    expect(stills.stopped).toBe(true)
    const asked = setupOf.mock.calls.length
    expect(keyed(mount.page!.element, 'cigar')!.querySelector('svg.hc-jflat-cigar-art .hc-jflat-cigar-bands')).toBeTruthy()
    expect(mount.page!.element.querySelector('.hc-jflat-pen.is-resting svg.hc-jflat-pen-art.is-lying')).toBeTruthy()
    mount.close()
    mount.open(['cigars', 'friday'])
    await flush()
    await flush()
    expect(setupOf.mock.calls.length).toBe(asked)
    expect(take).not.toHaveBeenCalled()
    mount.close()
  })

  it('stops asking for the session where the page cannot draw, and draws the stand-ins', async () => {
    const take = vi.fn(async () => ({ ok: false as const, reason: 'webgl' as const }))
    const stills = new FlatStills({ can: () => true, parts: async () => [{ artifact: artifact('cigar', undefined) }], setup: async () => ({}) as never, take, url: () => null, revoke: () => undefined })
    const { mount } = setup({ stills })
    mount.open(['cigars', 'friday'])
    await flush()
    await flush()
    expect(stills.stopped).toBe(true)
    const calls = take.mock.calls.length
    expect(keyed(mount.page!.element, 'cigar')!.querySelector('svg.hc-jflat-cigar-art')).toBeTruthy()
    mount.close()
    mount.open(['cigars', 'friday'])
    await flush()
    await flush()
    expect(take.mock.calls.length).toBe(calls)
    mount.close()
  })

  it('hands a still the entry read only, the chosen cigar\'s shape and leaf as its record says them', () => {
    const cigar = { line: 'Padron 1964 Torpedo', detail: [], vitola: 'torpedo', wrapper: 'maduro' }
    const draft = stillDraft({ when: WHEN, cigar: 'c'.repeat(64), aspects: { strength: ['full'], wrapper: ['claro'] } }, cigar)
    expect(draft.read('cigar')).toEqual(['c'.repeat(64)])
    expect(draft.read('strength')).toEqual(['full'])
    expect(draft.read('vitola')).toEqual(['torpedo'])
    // The record is the cigar itself: it wins over a seal's answer, as in the room.
    expect(draft.read('wrapper')).toEqual(['maduro'])
    expect(draft.read('nothing')).toEqual([])
    // Another cigar is another picture; the pen's is the same whatever the cigar.
    const ask = { of: 'cigar' as const, word: 'cigar', at: ['a'], fields: null, cigar }
    expect(stillKey(ask)).not.toBe(stillKey({ ...ask, cigar: { ...cigar, vitola: 'robusto' } }))
    expect(stillKey({ ...ask, of: 'pen', word: 'pen' })).toBe(stillKey({ ...ask, of: 'pen', word: 'pen', cigar: null }))
  })

  it('lays the entry\'s pictures held here as prints, each read once while the page is up', async () => {
    const photo = 'f'.repeat(64)
    const urlFor = vi.fn(async (sig: string) => `blob:${sig.slice(0, 4)}`)
    const dispose = vi.fn()
    const { mount } = setup({
      read: { from: 'journal', sig: ENTRY_SIG, journal: journal({ when: WHEN, photos: [photo] }), text: 'Even burn.', wordsHeld: true },
      prints: () => ({ urlFor, dispose }),
    })
    mount.open(['cigars', 'friday'])
    await flush()
    expect(mount.page!.element.querySelector('.hc-jflat-print img')!.getAttribute('src')).toBe('blob:ffff')
    expect(mount.page!.element.querySelector('.hc-jflat-photos')!.textContent).toBe('1 picture of this smoke')
    expect(urlFor).toHaveBeenCalledTimes(1)
    mount.close()
    expect(dispose).toHaveBeenCalledOnce()
  })
})

describe('keeping', () => {
  it('keeps a mark as the entry\'s next fields, and says it was kept', async () => {
    const { mount, keep } = setup()
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'shelf-ratings')
    pressOn(mount, 'rate-draw-4')
    await flush()
    expect(keep).toHaveBeenCalledOnce()
    expect(keep.mock.calls[0]![1].fields.ratings).toEqual({ draw: 4 })
    expect(mount.fields?.ratings).toEqual({ draw: 4 })
    expect(mount.page!.element.querySelector('[role="status"]')?.textContent).toBe('Kept on this entry.')
    mount.close()
  })

  it('keeps the words written on the sheet', async () => {
    const { mount, keep } = setup()
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'sheet')
    ;(keyed(mount.page!.element, 'box') as HTMLTextAreaElement).value = 'Even burn. Cedar.'
    pressOn(mount, 'pen-down')
    await flush()
    expect(keep.mock.calls[0]![1]).toMatchObject({ text: 'Even burn. Cedar.' })
    mount.close()
  })

  it('carries words on their way with a mark pressed meanwhile, and names the kept words from then on', async () => {
    const { mount, keep, hands } = setup({ hand: true })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'sheet')
    ;(keyed(mount.page!.element, 'box') as HTMLTextAreaElement).value = 'Cedar, then cocoa.'
    pressOn(mount, 'pen-down')
    pressOn(mount, 'shelf-ratings')
    pressOn(mount, 'rate-draw-3')
    expect(keep).toHaveBeenCalledTimes(2)
    // The mark's keep names the words still on their way, never the old ones.
    expect(keep.mock.calls[1]![1]).toMatchObject({ text: 'Cedar, then cocoa.', fields: { ratings: { draw: 3 } } })
    hands[0]!.land()
    await flush()
    hands[1]!.land()
    await flush()
    expect(mount.text).toBe('Cedar, then cocoa.')
    expect(mount.fields?.words).toBe(WORDS_SIG)
    expect(mount.fields?.ratings).toEqual({ draw: 3 })
    // A change after both landed names the kept words, and carries no words again.
    pressOn(mount, 'rate-burn-2')
    expect(keep.mock.calls[2]![1].text).toBeUndefined()
    expect(keep.mock.calls[2]![1].fields.words).toBe(WORDS_SIG)
    hands[2]!.land()
    await flush()
    mount.close()
  })

  it('lets the last change decide: one that failed under a later one that landed is not taken back', async () => {
    const { mount, keep, hands } = setup({ hand: true })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'shelf-ratings')
    pressOn(mount, 'rate-draw-4')
    pressOn(mount, 'rate-burn-2')
    expect(keep).toHaveBeenCalledTimes(2)
    hands[0]!.land({ ok: false, unkept: 'commit' })
    await flush()
    // Still on its way, the later change carries the first: the page is not taken back.
    expect(mount.fields?.ratings).toEqual({ draw: 4, burn: 2 })
    hands[1]!.land()
    await flush()
    expect(mount.fields?.ratings).toEqual({ draw: 4, burn: 2 })
    const region = mount.page!.element.querySelector('[role="status"]')!
    expect(region.textContent).toBe('Kept on this entry.')
    expect(keyed(mount.page!.element, 'again')).toBeNull()
    // The next press is built on what is shown and kept, never on fields taken back.
    pressOn(mount, 'rate-burn-3')
    expect(keep.mock.calls[2]![1].fields.ratings).toEqual({ draw: 4, burn: 3 })
    hands[2]!.land()
    await flush()
    mount.close()
  })

  it('takes a change that was not kept back off the page, says so, and tries it again on a press', async () => {
    let fail = true
    const { mount, keep } = setup({
      kept: fields => fail
        ? { ok: false, unkept: 'commit' }
        : { ok: true, changed: true, sig: ENTRY_SIG, journal: journal(fields) },
    })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'off-strength-full')
    expect(mount.fields?.aspects).toBeUndefined()
    await flush()
    expect(mount.fields?.aspects).toEqual({ strength: ['full'] })
    const region = mount.page!.element.querySelector('[role="status"]')!
    expect(region.textContent).toContain('That change was not kept.')
    fail = false
    pressOn(mount, 'again')
    await flush()
    expect(keep).toHaveBeenCalledTimes(2)
    expect(mount.fields?.aspects).toBeUndefined()
    mount.close()
  })

  it('changes nothing for a reader', async () => {
    const { mount, keep } = setup({ readOnly: true })
    mount.open(['cigars', 'friday'])
    await flush()
    const buttons = [...mount.page!.element.querySelectorAll('button')].map(button => button.dataset['key'])
    expect(buttons).toEqual(['leave'])
    expect(keep).not.toHaveBeenCalled()
    mount.close()
  })
})

describe('drawers', () => {
  it('opens an aspect\'s drawer through the choices seam, keeps what is chosen, and Escape closes the drawer before the page', async () => {
    const { mount, asks, closed, keep } = setup()
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'line-strength')
    expect(asks).toHaveLength(1)
    expect(asks[0]!.host).toBe(mount.page!.surface)
    expect(asks[0]!.choices).toEqual(STRENGTH)
    expect(asks[0]!.chosen).toEqual(['full'])
    expect(mount.page!.element.classList.contains('has-drawer')).toBe(true)
    asks[0]!.chose({ label: 'Mild', id: 'mild' })
    await flush()
    expect(keep.mock.calls[0]![1].fields.aspects).toEqual({ strength: ['full', 'mild'] })
    mount.page!.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(closed).toHaveBeenCalled()
    expect(mount.isOpen).toBe(true)
    expect(mount.page!.element.classList.contains('has-drawer')).toBe(false)
    mount.page!.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(mount.isOpen).toBe(false)
  })

  it('gives the focus back to the line a part came onto when its drawer from the shelf is closed by Escape', async () => {
    const { mount, asks } = setup()
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'shelf-aspect:pairing')
    asks[0]!.chose({ label: 'Espresso' })
    await flush()
    expect(keyed(mount.page!.element, 'shelf-aspect:pairing')).toBeNull()
    escape(mount)
    expect(mount.isOpen).toBe(true)
    expect((document.activeElement as HTMLElement).dataset['key']).toBe('line-pairing')
    // And the page still hears the next Escape.
    escape(mount)
    expect(mount.isOpen).toBe(false)
  })

  it('hands the flavour aspect to the same seam, which gives it to the wheel', async () => {
    const { mount, asks } = setup()
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'shelf-aspect:flavour')
    expect(asks[0]!.artifact.name).toBe('flavour')
    mount.close()
  })

  it('lets a drawer out for one tile answer nothing into another', async () => {
    const { mount, asks, closed, keep } = setup()
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'line-strength')
    mount.open(['cigars', 'saturday'])
    expect(closed).toHaveBeenCalled()
    await flush()
    asks[0]!.chose({ label: 'Mild', id: 'mild' })
    asks[0]!.unchose?.({ label: 'Full', id: 'full' })
    await flush()
    expect(keep).not.toHaveBeenCalled()
    mount.close()
  })

  it('names a cigar kept after the page went to another tile on no entry', async () => {
    const made = await makeCigarRecord({ brand: 'Padrón', vitola: 'Torpedo' })
    if (!made.ok) throw new Error('record')
    let done: (value: MadeCigarRecord) => void = () => undefined
    const catalog = { load: async () => undefined, cigars: () => [], keep: vi.fn(() => new Promise<MadeCigarRecord>(resolve => { done = resolve })) }
    const { mount, keep } = setup({ catalog: () => catalog, drawer: true })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    document.querySelector<HTMLElement>('.hc-journal-picker-write')!.click()
    const field = document.querySelector<HTMLInputElement>('.hc-journal-picker-search')!
    field.value = 'Padrón'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    ;[...document.querySelectorAll<HTMLElement>('.hc-journal-picker-option')].find(one => one.textContent?.includes('Padrón'))!.click()
    await flush()
    pressOn(mount, 'band-keep')
    await flush()
    expect(catalog.keep).toHaveBeenCalledOnce()
    mount.open(['cigars', 'saturday'])
    await flush()
    done(made)
    await flush()
    expect(keep).not.toHaveBeenCalled()
    mount.close()
  })
})

describe('choosing the cigar: the one way a cigar is chosen', () => {
  const E = (n: number): string => n.toString(16).padStart(64, '0')

  const record = async (words: CigarWords) => {
    const made = await makeCigarRecord(words)
    if (!made.ok) throw new Error(made.refusal.code)
    return made
  }

  /** A catalog that keeps as the hive's does: the record made, and the cigar held from then on. */
  const catalogOf = (held: CatalogCigar[] = []) => {
    const keep = vi.fn(async (written: CigarWords): Promise<MadeCigarRecord> => {
      const made = await makeCigarRecord(written)
      if (made.ok && !held.some(one => one.sig === made.sig)) held.push({ sig: made.sig, record: made.record, written, sources: ['mine'], hosts: [] })
      return made
    })
    return { load: vi.fn(async () => undefined), cigars: () => held, keep }
  }

  it('keeps a cigar chosen from the catalog as its record, and the entry names it', async () => {
    const made = await record({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', wrapper: 'Maduro' })
    const cigar: CatalogCigar = { sig: made.sig, record: made.record, sources: ['mine'], hosts: [] }
    const kept = vi.fn(async (_written: CigarWords): Promise<MadeCigarRecord> => made)
    const catalog = { load: async () => undefined, cigars: () => [cigar], keep: kept }
    const { mount, keep } = setup({ catalog: () => catalog, drawer: true })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'cigar')
    await flush()
    const card = [...document.querySelectorAll<HTMLElement>('.hc-journal-picker-option')].find(one => one.textContent?.includes('Padrón 1964 Anniversary Torpedo'))
    expect(card, 'the cigar is dealt in the drawer').toBeTruthy()
    // It says where it came from, and its wrapper, under its name.
    expect(card!.textContent).toContain('Written by you')
    expect(card!.textContent).toContain('Maduro')
    card!.click()
    await flush()
    // Kept by words that make exactly its record: nothing is held under another signature.
    expect(kept).toHaveBeenCalledOnce()
    expect((await record(kept.mock.calls[0]![0])).sig).toBe(made.sig)
    expect(keep.mock.calls.at(-1)![1].fields.cigar).toBe(made.sig)
    expect(keyed(mount.page!.element, 'band')?.textContent?.toLowerCase()).toContain('padrón')
    // The cigar wears its bands now.
    expect(mount.page!.element.querySelector('.hc-jflat-cigar-bands')).toBeTruthy()
    mount.close()
  })

  it('opens the same drawer the aspects open, on the one path\'s offer, with the cigar the entry names chosen', async () => {
    const [padron, cohiba] = [await record({ brand: 'Padrón', vitola: 'Torpedo' }), await record({ brand: 'Cohiba', line: 'Siglo VI' })]
    const held: CatalogCigar[] = [
      { sig: padron.sig, record: padron.record, written: { brand: 'Padrón', vitola: 'Torpedo' }, sources: ['mine'], hosts: [] },
      { sig: cohiba.sig, record: cohiba.record, written: { brand: 'Cohiba', line: 'Siglo VI' }, sources: ['shared'], hosts: [] },
    ]
    const catalog = catalogOf(held)
    const { mount, asks, choices } = setup({
      catalog: () => catalog,
      read: { from: 'journal', sig: ENTRY_SIG, journal: journal({ when: WHEN, cigar: padron.sig }), text: '', wordsHeld: true },
    })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    expect(choices.offer).toHaveBeenCalledOnce()
    const ask = asks[0]!
    expect(ask.artifact).toMatchObject({ name: 'humidor', label: flatEnglish('journal.flat.cigar.title'), aspect: { names: true } })
    expect(ask.one).toBe(true)
    expect(ask.chosen).toEqual([padron.sig])
    // What is dealt is what the path deals for this catalog: no list of the page's own.
    expect(ask.choices).toEqual(await cigarChooser({ catalog: () => catalog }).choices())
    expect(ask.choices.slice(0, 2).map(card => [card.label, card.id])).toEqual([['Padrón Torpedo', padron.sig], ['Cohiba Siglo VI', cohiba.sig]])
    expect((ask.choices.slice(0, 2) as readonly { note?: string }[]).map(card => card.note)).toEqual(['Written by you', 'Offered by others'])
    // The house's examples stay offered after them (W3-12 owed 2).
    expect(ask.choices.slice(2).map(card => card.id)).toEqual((await houseCigars()).map(one => one.sig))
    mount.close()
  })

  it('lays the suggestions nearest, from the same offer: cigars whose smokers said what this entry says', async () => {
    const [padron, cohiba, oliva] = [
      await record({ brand: 'Padrón', vitola: 'Torpedo' }), await record({ brand: 'Cohiba', line: 'Siglo VI' }), await record({ brand: 'Oliva', line: 'Serie V' }),
    ]
    const held: CatalogCigar[] = [padron, cohiba, oliva].map(made => ({ sig: made.sig, record: made.record, sources: ['shared'], hosts: [] }))
    held[1] = { ...held[1]!, written: { brand: 'Cohiba', line: 'Siglo VI' } }
    const catalog = catalogOf(held)
    // The entry says `strength: full`: two people who smoked the Cohiba said so too, nobody who smoked the others.
    const entries: MatchEntry[] = [
      { sig: E(1), cigar: cohiba.sig, by: 'ana', aspects: { strength: ['full'] } },
      { sig: E(2), cigar: cohiba.sig, by: 'ben', aspects: { strength: ['full'] } },
      { sig: E(3), cigar: padron.sig, by: 'cleo', aspects: { strength: ['mild'] } },
    ]
    const { mount, asks } = setup({ catalog: () => catalog, entries: () => entries, drawer: true })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    const ask = asks[0]!
    expect(ask.suggestions?.map(card => card.id)).toEqual([cohiba.sig])
    expect((ask.suggestions![0] as { note?: string }).note).toBe('Offered by others · 2 people also said full')
    // Each cigar once: the one laid nearest is not dealt again among the rest.
    expect(ask.choices.map(card => card.id)).toEqual([padron.sig, oliva.sig, ...(await houseCigars()).map(one => one.sig)])
    // The very drawer the path deals, asked the same way.
    const same = await cigarChooser({ catalog: () => catalog, wanted: () => undefined })
      .drawer({ entries, read: word => (word === 'strength' ? ['full'] : []) })
    expect({ choices: ask.choices, suggestions: ask.suggestions }).toEqual({ choices: same.items, suggestions: same.suggestions })
    // On the page: under the drawer's own heading for what is laid nearest.
    const nearest = document.querySelector<HTMLElement>('.hc-journal-picker-nearest')
    expect(nearest, 'the suggestions have a row of their own').toBeTruthy()
    expect(nearest!.textContent).toContain('Cohiba Siglo VI')
    expect(nearest!.textContent).toContain('2 people also said full')
    expect(nearest!.textContent).not.toContain('Padrón')
    mount.close()
  })

  it('with a catalog nobody has written a cigar in, offers the house\'s examples, and choosing one puts a cigar record on the entry', async () => {
    const catalog = catalogOf()
    const { mount, keep } = setup({ catalog: () => catalog, drawer: true })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'cigar')
    await flush()
    const house = await houseCigars()
    const cards = [...document.querySelectorAll<HTMLElement>('.hc-journal-picker-option')]
    expect(cards.length).toBe(house.length)
    for (const card of cards) {
      expect(card.textContent).toContain('Revolución')
      // Each says that it is the house's example: none passes for a cigar somebody wrote or offered.
      expect(card.textContent).toContain('The house\'s example')
      expect(card.textContent).not.toContain('Written by you')
      expect(card.textContent).not.toContain('Offered by others')
    }
    // A way to name your own stands beside them.
    expect(document.querySelector('.hc-journal-picker-write')).toBeTruthy()
    const toro = house.find(one => one.words.vitola === 'Toro')!
    cards.find(card => card.textContent?.includes('Toro'))!.click()
    await flush()
    expect(catalog.keep).toHaveBeenCalledWith(toro.words)
    expect(keep).toHaveBeenCalledOnce()
    expect(keep.mock.calls[0]![1].fields.cigar).toBe(toro.sig)
    expect(toro.sig).toMatch(/^[0-9a-f]{64}$/)
    expect(keyed(mount.page!.element, 'band')?.textContent).toContain('Revolución')
    expect(mount.page!.element.querySelector('.hc-jflat-cigar-bands')).toBeTruthy()
    // Opened again, the catalog holds the one chosen: it and the others are all still there, each still
    // saying that it is the house's example. None vanished, and none reads as a cigar the participant wrote.
    pressOn(mount, 'band')
    await flush()
    const again = [...document.querySelectorAll<HTMLElement>('.hc-journal-picker-option')]
    expect(again.length).toBe(house.length)
    for (const card of again) {
      expect(card.textContent).toContain('The house\'s example')
      expect(card.textContent).not.toContain('Written by you')
    }
    mount.close()
  })

  it('makes up no cigar where the hive has no catalog: the drawer still opens, on the blank card', async () => {
    const { mount, asks } = setup({ drawer: true })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'cigar')
    await flush()
    expect(asks).toHaveLength(1)
    expect(asks[0]!.choices).toEqual([])
    expect(asks[0]!.suggestions).toBeUndefined()
    expect(document.querySelector('.hc-journal-picker-write')).toBeTruthy()
    mount.close()
  })

  it('asks the path of the artifact naming the entry on this tile where it wears it: the same offer, with what that artifact pencils', async () => {
    const made = await record({ brand: 'Tatuaje', line: 'Black', vitola: 'Toro' })
    const catalog = catalogOf([{ sig: made.sig, record: made.record, written: { brand: 'Tatuaje', line: 'Black', vitola: 'Toro' }, sources: ['mine'], hosts: [] }])
    // The tile's own humidor: the one path, spread into its aspect, pencilling its vitola's measure.
    const worn = cigarChooser({ catalog: () => catalog, pencilled: () => ['6 in × 50'], wanted: () => undefined })
    const drawer = vi.fn(worn.drawer)
    const chose = vi.fn(worn.chose)
    const { mount, asks, keep } = setup({ catalog: () => catalog, namer: { part: 'Cigar', names: true, ...worn, drawer, chose } as never })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    // Asked with what this entry says, as the room's draft reads it, and on the journal the entry is in.
    const asked = drawer.mock.calls[0]![0]!
    expect(asked.read!('strength')).toEqual(['full'])
    expect(asked.read!('cigar')).toEqual([])
    expect(asked.journal).toEqual(['cigars'])
    expect(asks[0]!.choices.slice(0, 1).map(card => [card.label, card.id, (card as { note?: string }).note])).toEqual([['Tatuaje Black Toro', made.sig, 'Written by you · 6 in × 50']])
    // The house's examples stay offered after it (W3-12 owed 2).
    expect(asks[0]!.choices.slice(1).map(card => card.id)).toEqual((await houseCigars()).map(one => one.sig))
    asks[0]!.chose({ label: 'Tatuaje Black Toro', id: made.sig })
    await flush()
    expect(chose).toHaveBeenCalledOnce()
    expect(keep.mock.calls.at(-1)![1].fields.cigar).toBe(made.sig)
    mount.close()
  })

  it('never asks a copy of the offer an artifact keeps: one that does not wear the path is passed over for the path itself', async () => {
    const made = await record({ brand: 'Tatuaje', line: 'Black' })
    const drawer = vi.fn(async (_ask?: unknown) => ({ items: [{ label: 'Tatuaje Black', id: made.sig, note: 'from a copy' }], suggestions: [] }))
    const chose = vi.fn(async (choice: DecorChoice) => String(choice.id))
    const catalog = catalogOf()
    const { mount, asks, keep } = setup({ catalog: () => catalog, namer: { part: 'Cigar', names: true, choices: () => [], drawer, chose } as never })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    const house = await houseCigars()
    expect(asks[0]!.choices.map(card => card.id)).toEqual(house.map(one => one.sig))
    asks[0]!.chose({ label: asks[0]!.choices[0]!.label, id: house[0]!.sig })
    await flush()
    expect(drawer).not.toHaveBeenCalled()
    expect(chose).not.toHaveBeenCalled()
    expect(keep.mock.calls.at(-1)![1].fields.cigar).toBe(house[0]!.sig)
    mount.close()
  })

  it('names nothing on the entry, and says so, where the cigar chosen could not be kept', async () => {
    const made = await record({ brand: 'Padrón', line: '1926' })
    const failing = {
      load: async () => undefined,
      cigars: (): CatalogCigar[] => [{ sig: made.sig, record: made.record, sources: ['shared'], hosts: [] }],
      keep: vi.fn(async (_written: CigarWords): Promise<MadeCigarRecord> => { throw new Error('store') }),
    }
    const { mount, asks, keep } = setup({ catalog: () => failing })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    asks[0]!.chose({ label: asks[0]!.choices[0]!.label, id: made.sig })
    await flush()
    expect(failing.keep).toHaveBeenCalledOnce()
    expect(keep).not.toHaveBeenCalled()
    expect(mount.fields?.cigar).toBeUndefined()
    expect(mount.page!.element.querySelector('[role="alert"], [role="status"]')?.textContent).toContain(flatEnglish('journal.flat.state.failed'))
    // A card whose id names no cigar offered here: the same, from a drawer opened again.
    pressOn(mount, 'band')
    await flush()
    expect(asks).toHaveLength(2)
    asks[1]!.chose({ label: 'Nobody', id: 'c'.repeat(64) })
    await flush()
    expect(failing.keep).toHaveBeenCalledOnce()
    expect(keep).not.toHaveBeenCalled()
    expect(mount.fields?.cigar).toBeUndefined()
    mount.close()
  })

  it('opens the drawer on the tile\'s journal: the cigars its entries name are heard as the participant\'s, and dealt', async () => {
    const made = await record({ brand: 'Oliva', line: 'Serie V' })
    const held: CatalogCigar[] = []
    const hearEntries = vi.fn(async (entries: readonly { readonly cigar?: string }[]) => {
      if (entries.some(entry => entry.cigar === made.sig) && !held.length) held.push({ sig: made.sig, record: made.record, sources: ['mine'], hosts: [] })
      return entries.length
    })
    const catalog = { ...catalogOf(held), hearEntries }
    const own = vi.fn(async (_journal: readonly string[]) => [{ cigar: made.sig }])
    const { mount, asks } = setup({ catalog: () => catalog, chooser: cigarChooser({ catalog: () => catalog, own, wanted: () => undefined }) })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    // The journal is the entry's parent. After a reload the catalog held nothing: what the entries name is back.
    expect(own).toHaveBeenCalledWith(['cigars'])
    expect(hearEntries).toHaveBeenCalledWith([{ cigar: made.sig }])
    expect(asks[0]!.choices.map(card => card.id)).toEqual([made.sig, ...(await houseCigars()).map(one => one.sig)])
    mount.close()
  })

  it('takes words written on the drawer\'s blank card to the band, and puts the band written there on', async () => {
    const { mount, keep } = setup({ drawer: true })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    document.querySelector<HTMLElement>('.hc-journal-picker-write')!.click()
    const field = document.querySelector<HTMLInputElement>('.hc-journal-picker-search')!
    field.value = 'Arturo Fuente'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    const typed = [...document.querySelectorAll<HTMLElement>('.hc-journal-picker-option')].find(one => one.textContent?.includes('Arturo Fuente'))
    expect(typed, 'the words written are offered as the answer').toBeTruthy()
    typed!.click()
    await flush()
    const brand = keyed(mount.page!.element, 'band-brand') as HTMLInputElement
    expect(brand.value).toBe('Arturo Fuente')
    expect(document.activeElement).toBe(brand)
    ;(keyed(mount.page!.element, 'band-vitola') as HTMLInputElement).value = 'Hemingway'
    pressOn(mount, 'band-keep')
    await flush()
    expect(keep.mock.calls.at(-1)![1].fields.cigar).toMatch(/^[0-9a-f]{64}$/)
    expect(keyed(mount.page!.element, 'band')?.textContent?.toLowerCase()).toContain('arturo fuente')
    mount.close()
  })

  it('puts the band written on in the print it was written in: one maker, one print, never the whole line\'s', async () => {
    const { mount } = setup({ drawer: true, catalog: () => catalogOf() })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    document.querySelector<HTMLElement>('.hc-journal-picker-write')!.click()
    const field = document.querySelector<HTMLInputElement>('.hc-journal-picker-search')!
    field.value = 'Padrón'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    ;[...document.querySelectorAll<HTMLElement>('.hc-journal-picker-option')].find(one => one.textContent?.includes('Padrón'))!.click()
    await flush()
    ;(keyed(mount.page!.element, 'band-line') as HTMLInputElement).value = '1964'
    ;(keyed(mount.page!.element, 'band-vitola') as HTMLInputElement).value = 'Torpedo'
    const written = mount.page!.element.querySelector<HTMLElement>('.hc-jflat-band-face')!.dataset['print']
    pressOn(mount, 'band-keep')
    await flush()
    const ring = keyed(mount.page!.element, 'band')!.querySelector<HTMLElement>('.hc-jflat-band-ring')!
    expect(ring.textContent).toContain('Padrón 1964 Torpedo')
    expect(ring.dataset['print']).toBe(written)
    mount.close()
  })

  it('reads the words written as a cigar\'s: a maker the catalog knows, then its line', async () => {
    const padron = await record({ brand: 'Padrón', line: '1964 Anniversary' })
    const catalog = catalogOf([{ sig: padron.sig, record: padron.record, written: { brand: 'Padrón', line: '1964 Anniversary' }, sources: ['mine'], hosts: [] }])
    const { mount, asks, keep } = setup({ catalog: () => catalog })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    asks[0]!.chose({ label: 'Padrón 1926 Serie' })
    await flush()
    expect((keyed(mount.page!.element, 'band-brand') as HTMLInputElement).value).toBe('Padrón')
    expect((keyed(mount.page!.element, 'band-line') as HTMLInputElement).value).toBe('1926 Serie')
    // Nothing is kept until the band is put on.
    expect(catalog.keep).not.toHaveBeenCalled()
    expect(keep).not.toHaveBeenCalled()
    mount.close()
  })

  it('lets a cigar drawer out for one tile answer nothing into another', async () => {
    const catalog = catalogOf()
    const { mount, asks, keep } = setup({ catalog: () => catalog })
    mount.open(['cigars', 'friday'])
    await flush()
    pressOn(mount, 'band')
    await flush()
    mount.open(['cigars', 'saturday'])
    await flush()
    asks[0]!.chose({ label: asks[0]!.choices[0]!.label, id: asks[0]!.choices[0]!.id! })
    await flush()
    expect(catalog.keep).not.toHaveBeenCalled()
    expect(keep).not.toHaveBeenCalled()
    mount.close()
  })

  it('keeps no list of cigars of its own, and no shim onto the catalog', () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'flat-journal-mount.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(source).not.toContain('CigarCatalogService')
    expect(source).not.toMatch(/\.cigars\(/)
    expect(source).not.toMatch(/openPickerPanel|catalogSourceKey|cigarLine|makeCigarRecord/)
  })
})
