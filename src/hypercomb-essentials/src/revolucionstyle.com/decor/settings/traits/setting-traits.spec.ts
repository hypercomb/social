// revolucionstyle.com/decor/settings/traits/setting-traits.spec.ts
//
// A setting's own traits (W3-05): which words a room keeps as its own, what
// stands in a room, and on which tile each of its own stands, per journal,
// read through the trait provider and kept as typed settings only.

import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { resolveTrait, type TraitCandidate, type TraitResolution, type TraitSpec } from '@hypercomb/core'
import { DECOR_CONTRACT_VERSION, DECOR_SETTINGS_SLOT, type DecorArtifact, type DecorSetting } from '../../kit/decor.js'
import { DecorSettings, type DecorSettingsServices } from '../../kit/settings/decor-settings.js'
import { daylightDesk } from '../daylight-desk/daylight-desk.js'
import { eveningLounge } from '../evening-lounge/rig.js'
import { SETTING_WORD } from '../pick/setting-word.js'
import { roomTile, roomTraitTiles, roomTraitWords, wordsInRoom, type RoomTraitsRecord } from './setting-traits.js'

vi.mock('@pixi/3d', () => ({ lentToTheStage: true }))

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
const textOf = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result ?? ''))
  reader.onerror = () => reject(reader.error)
  reader.readAsText(blob)
})

const VIEW = ['header', 'cigar', 'scroll', 'pen', 'stamp', 'box', 'tray', 'drawer']
const KNOWN = new Set([...VIEW, 'lamp'])
const known = (word: string): boolean => KNOWN.has(word)

const desk: RoomTraitsRecord = { name: 'daylight-desk', traits: ['box', 'tray', 'drawer'] }
const lounge: RoomTraitsRecord = { name: 'evening-lounge', traits: ['lamp'] }

// ── the words a room keeps ────────────────────────────────────────────

describe('the words a room keeps as its own', () => {
  it('are folded, each once, in the room\'s order; what is not a word, and the setting word, are left out', () => {
    expect(roomTraitWords({ traits: [' Box ', 'tray', 'box', 'Drawer'] })).toEqual(['box', 'tray', 'drawer'])
    expect(roomTraitWords({ traits: ['', '9lives', 'has space', 'a_b', SETTING_WORD, 'lamp'] })).toEqual(['lamp'])
    expect(roomTraitWords({ traits: [42, null, { word: 'box' }] as unknown as string[] })).toEqual([])
  })

  it('no room, or a record that states none, keeps nothing', () => {
    expect(roomTraitWords(null)).toEqual([])
    expect(roomTraitWords(undefined)).toEqual([])
    expect(roomTraitWords({ traits: undefined as unknown as string[] })).toEqual([])
  })
})

// ── what stands in a room ─────────────────────────────────────────────

describe('what stands in a room: a room\'s own words only add', () => {
  it('the rooms that ship today keep nothing of their own, so what stands is what stood', () => {
    const rooms: DecorSetting[] = [daylightDesk, eveningLounge]
    for (const room of rooms) {
      expect(roomTraitWords(room)).toEqual([])
      expect(wordsInRoom(VIEW, room, known)).toEqual(VIEW)
    }
  })

  it('every word of the view stands in every room, whatever any room keeps', () => {
    expect(wordsInRoom(VIEW, desk, known)).toEqual(VIEW)
    // The lounge keeps none of the holders and they still stand there: keeping
    // them out is the lounge's own setOut and arrangement, never a list.
    expect(wordsInRoom(VIEW, lounge, known)).toEqual([...VIEW, 'lamp'])
    expect(wordsInRoom(VIEW, null, known)).toEqual(VIEW)
    expect(wordsInRoom(VIEW, undefined, known)).toEqual(VIEW)
  })

  it('a foreign room listing a core word (stamp, cigar, header) takes nothing from the desk or the lounge', () => {
    const foreign: RoomTraitsRecord = { name: 'someones-cellar', traits: ['stamp', 'cigar', 'header'] }
    expect(wordsInRoom(VIEW, foreign, known)).toEqual(VIEW)
    for (const room of [daylightDesk, eveningLounge, desk, lounge]) {
      const words = wordsInRoom(VIEW, room, known)
      for (const word of ['stamp', 'cigar', 'header']) expect(words).toContain(word)
    }
    // The shipped rooms read alongside it are unchanged.
    expect(wordsInRoom(VIEW, daylightDesk, known)).toEqual(VIEW)
    expect(wordsInRoom(VIEW, eveningLounge, known)).toEqual(VIEW)
  })

  it('the room\'s own words come after the view\'s, each once, and only where something answers to them', () => {
    const shelfless = ['header', 'cigar']
    expect(wordsInRoom(shelfless, desk, known)).toEqual(['header', 'cigar', 'box', 'tray', 'drawer'])
    expect(wordsInRoom(shelfless, desk, word => word !== 'drawer')).toEqual(['header', 'cigar', 'box', 'tray'])
    expect(wordsInRoom(['Cigar', 'cigar', ' header '], { traits: ['cigar'] }, known)).toEqual(['cigar', 'header'])
  })
})

// ── a small hive ──────────────────────────────────────────────────────

const pathOf = (segments: readonly string[]): string => '/' + segments.join('/')
type Layer = Record<string, unknown>

/** A hive that commits leaf-only, as the real one does. Every tile opens as
 *  the journal view does (the setting tile has no mark of its own, so it
 *  takes its journal's): it has the view's traits, every registered word,
 *  resolved by core's rule among its own children. `fills` are fillers
 *  chosen on a tile with the `fill` word. */
class Hive {
  readonly heads = new Map<string, string>()
  readonly layers = new Map<string, Layer>()
  readonly resources = new Map<string, Blob>()
  readonly fills = new Map<string, { word: string; sig: string }[]>()
  readonly asked: string[] = []
  readonly specs: TraitSpec[] = [SETTING_WORD, ...VIEW].map(word => ({ word, own: true }))

  tile(...segments: string[]): string {
    const sig = this.hold(segments, { name: segments.at(-1) ?? '' })
    const parent = segments.slice(0, -1)
    if (!parent.length) return sig
    const held = this.layerAt(parent) ?? { name: parent.at(-1) ?? '' }
    const children = Array.isArray(held['children']) ? held['children'] as string[] : []
    this.hold(parent, { ...held, children: [...children, sig] })
    return sig
  }

  hold(segments: readonly string[], layer: Layer): string {
    const sig = sha(JSON.stringify(layer))
    this.layers.set(sig, layer)
    this.heads.set(pathOf(segments), sig)
    return sig
  }

  /** Declare a word as one with no working version of its own. */
  needs(word: string): void {
    const at = this.specs.findIndex(spec => spec.word === word)
    if (at >= 0) this.specs[at] = { word, own: false }
  }

  sigAt(segments: readonly string[]): string { return this.heads.get(pathOf(segments)) ?? '' }
  layerAt(segments: readonly string[]): Layer | undefined { return this.layers.get(this.sigAt(segments)) }

  resolve(at: readonly string[]): TraitResolution[] {
    this.asked.push(pathOf(at))
    const listed = (this.layerAt(at)?.['children'] as string[] | undefined) ?? []
    const children = listed.map(sig => {
      const name = String(this.layers.get(sig)?.['name'] ?? '')
      return { name, sig, segments: [...at, name] }
    })
    const inside = pathOf(at) + '/'
    const offers = (word: string): TraitCandidate[] => [...this.heads]
      .filter(([path]) => path.split('/').at(-1) === word && !path.startsWith(inside))
      .map(([path, sig]) => ({ sig, route: path.slice(1).split('/') }))
    const fills = this.fills.get(pathOf(at)) ?? []
    return this.specs.map(spec => resolveTrait(spec, { fills, children, hive: offers(spec.word) }))
  }

  readonly provider = { resolveAt: async (at: readonly string[]) => this.resolve(at) }

  readonly services: DecorSettingsServices = {
    traits: () => this.provider,
    history: () => ({
      getLayerBySig: async sig => this.layers.get(sig) ?? null,
      sign: async lineage => pathOf(lineage.explorerSegments()),
      currentLayerAt: async location => {
        const head = this.heads.get(location)
        return head ? this.layers.get(head) ?? null : null
      },
    }),
    store: () => ({
      getResource: async sig => this.resources.get(sig) ?? null,
      putResource: async blob => {
        const sig = sha(await textOf(blob))
        this.resources.set(sig, blob)
        return sig
      },
    }),
    committer: () => ({
      update: async (segments, layer) => {
        const { name, ...slots } = layer
        return this.hold(segments, { ...this.layerAt(segments), name, ...slots })
      },
    }),
  }

  async documentAt(segments: readonly string[]): Promise<unknown> {
    const held = this.layerAt(segments)?.[DECOR_SETTINGS_SLOT]
    if (!Array.isArray(held)) return undefined
    return JSON.parse(await textOf(this.resources.get(held.at(-1) as string)!))
  }
}

/** A holder's record as the settings reader reads it: its word and its
 *  typed fields. Never drawn here. */
const BOX: DecorArtifact<{ lining: { kind: 'choice'; default: 'paper'; options: readonly ['paper', 'cedar', 'leather'] }; places: { kind: 'number'; default: 9; min: 1; max: 12 } }> = {
  name: 'box',
  label: 'Box',
  role: 'prop',
  schema: {
    lining: { kind: 'choice', default: 'paper', options: ['paper', 'cedar', 'leather'] },
    places: { kind: 'number', default: 9, min: 1, max: 12 },
  },
  make: () => { throw new Error('read, never drawn') },
}

const MODULE = 'a'.repeat(64)

// ── on which tile ─────────────────────────────────────────────────────

describe('on which tile a room\'s own word stands, per journal', () => {
  it('the room\'s own tile is the journal\'s setting tile', () => {
    expect(roomTile(['work', 'journal'])).toEqual(['work', 'journal', SETTING_WORD])
    const journal = ['j']
    roomTile(journal).push('x')
    expect(journal).toEqual(['j'])
  })

  it('a child of the setting tile fills the word there, and a word no tile fills is born there too', async () => {
    const hive = new Hive()
    hive.tile('a'); hive.tile('a', SETTING_WORD); hive.tile('a', SETTING_WORD, 'box')
    hive.tile('b'); hive.tile('b', SETTING_WORD)
    const a = await roomTraitTiles(['a'], ['box', 'tray', 'drawer'], hive.provider)
    expect(Object.fromEntries(a)).toEqual({ box: ['a', SETTING_WORD], tray: ['a', SETTING_WORD], drawer: ['a', SETTING_WORD] })
    // Asked once at each tile, for every word.
    expect([...hive.asked].sort()).toEqual(['/a', '/a/setting'])
    // The other journal fills nothing of its own anywhere: its box is born on
    // its own setting tile. The `box` under `a` is never b's.
    const b = await roomTraitTiles(['b'], ['box'], hive.provider)
    expect(Object.fromEntries(b)).toEqual({ box: ['b', SETTING_WORD] })
  })

  it('a fresh journal with no tile anywhere, not even its setting tile, answers the setting tile', async () => {
    const hive = new Hive()
    hive.tile('fresh')
    const tiles = await roomTraitTiles(['fresh'], ['box', 'drawer'], hive.provider)
    expect(Object.fromEntries(tiles)).toEqual({ box: ['fresh', SETTING_WORD], drawer: ['fresh', SETTING_WORD] })
  })

  it('a filler chosen on the setting tile is the tile\'s own; one found elsewhere in the hive is no one\'s here', async () => {
    const hive = new Hive()
    hive.tile('a'); hive.tile('a', SETTING_WORD)
    hive.tile('elsewhere'); hive.tile('elsewhere', 'tray')
    hive.fills.set('/a/setting', [{ word: 'drawer', sig: MODULE }])
    // A word with no version of its own resolves to the one tile of its name
    // in the hive, at both tiles: neither fills it itself.
    hive.needs('tray')
    expect(hive.resolve(roomTile(['a'])).find(resolution => resolution.word === 'tray')?.rung).toBe('hive')
    expect(hive.resolve(['a']).find(resolution => resolution.word === 'tray')?.rung).toBe('hive')
    const tiles = await roomTraitTiles(['a'], ['drawer', 'tray'], hive.provider)
    expect(Object.fromEntries(tiles)).toEqual({ drawer: ['a', SETTING_WORD], tray: ['a', SETTING_WORD] })
  })

  it('data never heals: a journal that kept its own version on the journal tile keeps standing there', async () => {
    const hive = new Hive()
    hive.tile('old'); hive.tile('old', 'box'); hive.tile('old', SETTING_WORD)
    hive.fills.set('/old', [{ word: 'drawer', sig: MODULE }])
    const tiles = await roomTraitTiles(['old'], ['box', 'drawer', 'tray'], hive.provider)
    expect(Object.fromEntries(tiles)).toEqual({ box: ['old'], drawer: ['old'], tray: ['old', SETTING_WORD] })
  })

  it('where both tiles fill the word, the setting tile\'s own wins', async () => {
    const hive = new Hive()
    hive.tile('both'); hive.tile('both', 'box'); hive.tile('both', SETTING_WORD); hive.tile('both', SETTING_WORD, 'box')
    const tiles = await roomTraitTiles(['both'], ['box'], hive.provider)
    expect(Object.fromEntries(tiles)).toEqual({ box: ['both', SETTING_WORD] })
  })

  it('never rejects: no provider, or either tile unreadable, leaves every word on the journal', async () => {
    const all = { box: ['j'], tray: ['j'] }
    expect(Object.fromEntries(await roomTraitTiles(['j'], ['box', 'tray'], null))).toEqual(all)
    expect(Object.fromEntries(await roomTraitTiles(['j'], ['box', 'tray'], { resolveAt: async () => { throw new Error('down') } }))).toEqual(all)
    expect(Object.fromEntries(await roomTraitTiles(['j'], ['box', 'tray'], { resolveAt: async () => null as unknown as TraitResolution[] }))).toEqual(all)
    // One tile read, the other not: nothing is decided on half an answer.
    const half = (fails: string) => ({
      resolveAt: async (at: readonly string[]) => {
        if (pathOf(at) === fails) throw new Error('cold')
        return [] as TraitResolution[]
      },
    })
    expect(Object.fromEntries(await roomTraitTiles(['j'], ['box', 'tray'], half('/j')))).toEqual(all)
    expect(Object.fromEntries(await roomTraitTiles(['j'], ['box', 'tray'], half('/j/setting')))).toEqual(all)
    const asked = vi.fn(async () => [] as TraitResolution[])
    expect((await roomTraitTiles(['j'], [], { resolveAt: asked })).size).toBe(0)
    expect(asked).not.toHaveBeenCalled()
  })

  it('only words are answered, folded; the setting word itself stays on the journal and asks nothing', async () => {
    const tiles = await roomTraitTiles(['j'], [' Box ', 'not a word', ''], null)
    expect(Object.fromEntries(tiles)).toEqual({ box: ['j'] })
    const asked = vi.fn(async () => [] as TraitResolution[])
    expect(Object.fromEntries(await roomTraitTiles(['j'], [SETTING_WORD], { resolveAt: asked }))).toEqual({ [SETTING_WORD]: ['j'] })
    expect(asked).not.toHaveBeenCalled()
  })
})

// ── kept on the tile, typed fields only ───────────────────────────────

describe('the room\'s own version is kept on the journal\'s setting tile, typed fields only', () => {
  it('two journals in one room hold two boxes, each read through the filler on its own setting tile', async () => {
    const hive = new Hive()
    for (const journal of ['a', 'b']) { hive.tile(journal); hive.tile(journal, SETTING_WORD); hive.tile(journal, SETTING_WORD, 'box') }
    const settings = new DecorSettings(hive.services)

    expect((await settings.keep(roomTile(['a']), BOX, { lining: 'cedar', places: 8 })).kept).toBe(true)
    expect((await settings.keep(roomTile(['b']), BOX, { lining: 'leather' })).kept).toBe(true)
    expect((await settings.name(roomTile(['b']), BOX, MODULE)).kept).toBe(true)

    const a = await settings.read(roomTile(['a']), BOX)
    const b = await settings.read(roomTile(['b']), BOX)
    expect(a.props).toEqual({ lining: 'cedar', places: 8 })
    expect(a.module).toBeUndefined()
    expect(b.props).toEqual({ lining: 'leather', places: 9 })
    // Swapping the box's code for one journal's room is a commit on that
    // journal's own `setting/box` tile (D-38).
    expect(b.module).toBe(MODULE)
    expect(await hive.documentAt(['a', SETTING_WORD, 'box'])).toEqual({
      version: DECOR_CONTRACT_VERSION, artifact: 'box', props: { lining: 'cedar', places: 8 },
    })
    // Nothing was written on the setting tiles themselves or on the journals.
    expect(hive.layerAt(['a', SETTING_WORD])?.[DECOR_SETTINGS_SLOT]).toBeUndefined()
    expect(hive.layerAt(['a'])?.[DECOR_SETTINGS_SLOT]).toBeUndefined()
  })

  it('a field that is not a typed value, or one the schema does not have, is refused and the default stands', async () => {
    const hive = new Hive()
    hive.tile('a'); hive.tile('a', SETTING_WORD); hive.tile('a', SETTING_WORD, 'box')
    const settings = new DecorSettings(hive.services)
    const kept = await settings.keep(roomTile(['a']), BOX, { lining: 'velvet', places: '() => 1', run: 'alert(1)' })
    expect(kept.refused.map(refusal => refusal.field).sort()).toEqual(['lining', 'places', 'run'])
    const read = await settings.read(roomTile(['a']), BOX)
    expect(read.props).toEqual({ lining: 'paper', places: 9 })
    // A module that is not a signature is refused, and nothing is written.
    expect((await settings.name(roomTile(['a']), BOX, 'javascript:alert(1)')).kept).toBe(false)
    expect((await settings.read(roomTile(['a']), BOX)).module).toBeUndefined()
  })

  it('a fresh journal\'s first keep is born on its own setting tile; another journal\'s box is never written', async () => {
    const hive = new Hive()
    hive.tile('a'); hive.tile('a', SETTING_WORD); hive.tile('a', SETTING_WORD, 'box')
    hive.tile('b'); hive.tile('b', SETTING_WORD)
    const settings = new DecorSettings(hive.services)
    await settings.keep(roomTile(['a']), BOX, { lining: 'cedar' })
    // b fills nothing of its own: the box stands on b's setting tile, read at
    // the box's defaults, never a's.
    const [standsOn] = (await roomTraitTiles(['b'], ['box'], hive.provider)).values()
    expect(standsOn).toEqual(['b', SETTING_WORD])
    expect((await settings.read(standsOn!, BOX)).props).toEqual({ lining: 'paper', places: 9 })
    // Keeping makes no tile: it answers 'no-tile', the keep path's cue to make
    // the `box` child under that setting tile (integration), then keep again.
    const first = await settings.keep(standsOn!, BOX, { lining: 'leather' })
    expect(first).toMatchObject({ kept: false, why: 'no-tile' })
    hive.tile('b', SETTING_WORD, 'box')
    expect((await settings.keep(standsOn!, BOX, { lining: 'leather' })).kept).toBe(true)
    expect(await hive.documentAt(['b', SETTING_WORD, 'box'])).toMatchObject({ props: { lining: 'leather' } })
    expect(await hive.documentAt(['a', SETTING_WORD, 'box'])).toMatchObject({ props: { lining: 'cedar' } })
    // Once born there, it keeps standing there.
    expect(Object.fromEntries(await roomTraitTiles(['b'], ['box'], hive.provider))).toEqual({ box: ['b', SETTING_WORD] })
  })
})
