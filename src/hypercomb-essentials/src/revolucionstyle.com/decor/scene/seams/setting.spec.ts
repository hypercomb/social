// revolucionstyle.com/decor/scene/seams/setting.spec.ts
//
// WHAT THE SETTING SEAM LENDS (W3-R20). Held here, with the room, the stage
// and the settings reader stood in for:
//
//   - depth: how deep a route stands is how many registry words end it (never
//     past DECOR_DEPTH_LIMIT); the room is the tile above them; a depth shows
//     the artifact alone, or the one its depth names (the cigar's, its picker);
//   - lend: every artifact of a stage made with `lent` is lent the level, the
//     way in (its own tile, walked into) and out, one entry in progress for
//     the room, keeping on its own tile, and content by signature; a seat is
//     brought its guest;
//   - the entry in progress is read from the entry, hears a decision set down
//     on the page, and keeps the entry's own fields an artifact sets;
//   - `journal spread` keeps the arrangement on the journal's `setting` tile,
//     once per ask and only while it is fresh, and says what came of it.

import { EffectBus } from '@hypercomb/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openEntries } from '../../../journal/entry/entry-open.js'
import { en as SCENE } from '../words/words.json'
import { sceneEnglish } from '../sub-words.js'

vi.mock('@pixi/3d', () => ({ lentToTheStage: true }))
vi.mock('../../stage/decor-stage.js', () => ({
  DecorStage: { create: vi.fn(async () => ({ ok: false, reason: 'renderer' })) },
}))
vi.mock('../../settings/pick/setting-rooms.js', () => ({
  settingRoom: vi.fn((registered?: { name?: string }, arrangement?: string) => ({
    name: registered?.name ?? 'daylight-desk',
    arrangement,
    look: {},
    setup: vi.fn(async () => ({ p3d: {}, setting: { name: registered?.name ?? 'daylight-desk', anchors: {} } })),
  })),
}))
vi.mock('../../settings/pick/setting-choice.js', () => ({
  settingChoice: {
    read: vi.fn(async () => 'daylight-desk'),
    keep: vi.fn(async () => ({ kept: true })),
    watch: vi.fn(() => () => undefined),
    known: vi.fn(() => undefined),
  },
}))
vi.mock('../chrome/chrome-sheet.js', () => ({ chromeSheet: () => '', paintFrame: () => undefined }))
vi.mock('../../kit/settings/decor-settings.js', async original => ({
  ...(await original<typeof import('../../kit/settings/decor-settings.js')>()),
  decorSettings: { read: vi.fn(), keep: vi.fn() },
}))

const { sceneSetting } = await import('./setting.js')
const { DecorStage } = await import('../../stage/decor-stage.js')
const { decorSettings } = await import('../../kit/settings/decor-settings.js')
const { settingRoom } = await import('../../settings/pick/setting-rooms.js')

const JOURNAL = ['cigar-journal', 'padron-1964']
const SIG = (char: string): string => char.repeat(64)

/** A registry of these words, each with the depth it states. */
function registryOf(depths: Record<string, string | undefined>) {
  return {
    has: (word: string) => Object.hasOwn(depths, word),
    named: (word: string) => (Object.hasOwn(depths, word) ? { name: word, depth: depths[word] } : undefined),
    load: vi.fn(async () => []),
    setting: () => undefined,
    settings: () => ['daylight-desk'],
  }
}

let services: Map<string, unknown>
let said: string[]
let stopSaying: () => void

beforeEach(() => {
  services = new Map()
  ;(window as unknown as { ioc: unknown }).ioc = { get: (key: string) => services.get(key), register: (key: string, value: unknown) => services.set(key, value) }
  said = []
  const told = EffectBus.on<{ message: string }>('activity:log', payload => { said.push(payload.message) })
  said.length = 0
  stopSaying = told
  vi.mocked(DecorStage.create).mockClear()
  vi.mocked(decorSettings.read).mockReset()
  vi.mocked(decorSettings.keep).mockReset()
})

afterEach(() => {
  stopSaying()
  delete (window as unknown as { ioc?: unknown }).ioc
})

/** The lending of a stage made at `at`, showing these words. */
async function lentAt(at: readonly string[], words: readonly string[], registry = registryOf({ cigar: undefined, scroll: undefined, loupe: 'loupe', humidor: undefined })) {
  services.set('@revolucionstyle.com/DecorRegistry', registry)
  const depth = await sceneSetting.depth(registry as never, at, words)
  const back = vi.fn()
  const bring = vi.fn(async (word: string) => ({ name: word }) as never)
  const host = document.createElement('div')
  await sceneSetting.stage(host, depth.words.map(name => ({ name }) as never), { depth, back, bring })
  const setup = vi.mocked(DecorStage.create).mock.calls.at(-1)![0] as unknown as {
    lend: (word: string) => {
      level: number; enter(): boolean; back(): void
      draft: { read(word: string): readonly unknown[]; add(word: string, value: unknown): void; set(word: string, values: readonly unknown[]): void; watch(listener: (word: string) => void): () => void }
      keep(props: Record<string, unknown>): void
      resource(sig: string): Promise<Blob | null>
    }
    bring?: (word: string) => unknown
  }
  return { depth, back, bring, setup }
}

describe('where the scene stands among depths', () => {
  it('stands in the room where the route ends in no registry word', async () => {
    const depth = await sceneSetting.depth(registryOf({ cigar: undefined }) as never, JOURNAL, ['cigar', 'scroll'])
    expect(depth).toEqual({ at: JOURNAL, level: 0, room: JOURNAL, words: ['cigar', 'scroll'] })
  })

  it('stands one in on an artifact\'s own tile, shown alone; another\'s depth shows that one', async () => {
    const registry = registryOf({ loupe: 'loupe', cigar: 'humidor', humidor: undefined })
    expect(await sceneSetting.depth(registry as never, [...JOURNAL, 'loupe'], ['loupe']))
      .toEqual({ at: [...JOURNAL, 'loupe'], level: 1, room: JOURNAL, words: ['loupe'] })
    // The cigar's depth is its picker: the humidor.
    expect(await sceneSetting.depth(registry as never, [...JOURNAL, 'cigar'], ['cigar']))
      .toEqual({ at: [...JOURNAL, 'cigar'], level: 1, room: JOURNAL, words: ['humidor'] })
  })

  it('never stands deeper than the limit', async () => {
    const registry = registryOf({ a: 'a', b: 'b', c: 'c' })
    const depth = await sceneSetting.depth(registry as never, ['journal', 'a', 'b', 'c'], ['c'])
    expect(depth.level).toBe(2)
    expect(depth.room).toEqual(['journal', 'a'])
  })
})

describe('what every artifact is lent', () => {
  it('the level, the way out, keeping, content by signature, and a seat\'s guest', async () => {
    const { setup, back, bring } = await lentAt(JOURNAL, ['cigar', 'scroll'])
    const cigar = setup.lend('cigar')
    expect(cigar.level).toBe(0)
    cigar.back()
    expect(back).toHaveBeenCalledTimes(1)
    expect(setup.bring).toBe(bring)
    // Keeping is the artifact's own tile, through the one settings writer.
    vi.mocked(decorSettings.keep).mockResolvedValue({ kept: true, refused: [], props: {} } as never)
    cigar.keep({ length: 'long' })
    expect(decorSettings.keep).toHaveBeenCalledWith(JOURNAL, expect.objectContaining({ name: 'cigar' }), { length: 'long' })
    // Content is asked of the store by signature, and nothing else is.
    const blob = new Blob(['x'])
    const getResource = vi.fn(async () => blob)
    services.set('@hypercomb.social/Store', { getResource })
    expect(await cigar.resource('not a signature')).toBeNull()
    expect(await cigar.resource(SIG('a'))).toBe(blob)
    expect(getResource).toHaveBeenCalledTimes(1)
  })

  it('the way in: its own tile walked into, only where it states a depth and the scene can go deeper', async () => {
    const goRaw = vi.fn()
    const holdSurfaceOnce = vi.fn()
    services.set('@hypercomb.social/Navigation', { goRaw })
    services.set('@diamondcoreprocessor.com/ViewBee', { holdSurfaceOnce })
    const { setup } = await lentAt(JOURNAL, ['cigar', 'loupe'])
    expect(setup.lend('cigar').enter()).toBe(false)
    expect(setup.lend('loupe').enter()).toBe(true)
    await Promise.resolve()
    expect(holdSurfaceOnce).toHaveBeenCalledTimes(1)
    expect(goRaw).toHaveBeenCalledWith([...JOURNAL, 'loupe'])

    // Shown at its depth, it goes no further in.
    const deep = await lentAt([...JOURNAL, 'loupe'], ['loupe'])
    expect(deep.setup.lend('loupe').level).toBe(1)
    expect(deep.setup.lend('loupe').enter()).toBe(false)
  })

  it('a depth showing another artifact keeps it where it stands: in the room, where its own tile is (D-38)', async () => {
    const registry = registryOf({ cigar: 'humidor', humidor: undefined })
    const deep = await lentAt([...JOURNAL, 'cigar'], ['cigar'], registry)
    expect(deep.depth.words).toEqual(['humidor'])
    expect(sceneSetting.standsAt(deep.depth, 'humidor')).toEqual(JOURNAL)
    expect(sceneSetting.standsAt(deep.depth, 'cigar')).toEqual([...JOURNAL, 'cigar'])
    vi.mocked(decorSettings.keep).mockResolvedValue({ kept: true, refused: [], props: {} } as never)
    deep.setup.lend('humidor').keep({ shelf: 'top' })
    expect(decorSettings.keep).toHaveBeenLastCalledWith(JOURNAL, expect.objectContaining({ name: 'humidor' }), { shelf: 'top' })
    // In the room, every word stands on the room.
    expect(sceneSetting.standsAt({ at: JOURNAL, level: 0, room: JOURNAL, words: ['humidor'] }, 'humidor')).toEqual(JOURNAL)
  })

  it('the room is read where the room is, in the arrangement its setting tile keeps', async () => {
    vi.mocked(decorSettings.read).mockResolvedValue({ props: { room: 'daylight-desk', arrangement: 'set-out' } } as never)
    await lentAt([...JOURNAL, 'loupe'], ['loupe'])
    expect(vi.mocked(settingRoom).mock.calls.at(-1)).toEqual([undefined, 'set-out'])
    expect(vi.mocked(decorSettings.read).mock.calls.at(-1)![0]).toEqual(JOURNAL)
  })
})

describe('the entry in progress', () => {
  it('is one for the room, shared by every stage made for it, read from the entry as it is kept', async () => {
    const read = vi.fn(async () => ({
      from: 'journal', sig: SIG('1'),
      journal: { when: 1, salt: 's', cigar: SIG('c'), aspects: { strength: ['medium'] }, ratings: { draw: 4 }, minutes: 50, photos: [SIG('p')] },
    }))
    services.set('@revolucionstyle.com/JournalStore', { read, keep: vi.fn() })
    const room = await lentAt(JOURNAL, ['cigar'])
    const draft = room.setup.lend('cigar').draft
    await vi.waitFor(() => { expect(draft.read('cigar')).toEqual([SIG('c')]) })
    expect(draft.read('strength')).toEqual(['medium'])
    expect(draft.read('rating:draw')).toEqual([4])
    expect(draft.read('minutes')).toEqual([50])
    expect(draft.read('photos')).toEqual([SIG('p')])
    // A depth of the same entry lends the same one.
    const deep = await lentAt([...JOURNAL, 'loupe'], ['loupe'])
    expect(deep.setup.lend('loupe').draft).toBe(draft)
  })

  it('lends the entry\u2019s own second: the kept one, or the one it was begun once anything is told', async () => {
    let journal: Record<string, unknown> = { when: 1_700_000_000, salt: 's', aspects: { burn: ['canoed'] } }
    services.set('@revolucionstyle.com/JournalStore', { read: vi.fn(async () => ({ from: 'journal', sig: SIG('1'), journal })), keep: vi.fn() })
    const kept = (await lentAt(['kept-journal'], ['cigar'])).setup.lend('cigar').draft
    await vi.waitFor(() => { expect(kept.read('when')).toEqual([1_700_000_000]) })
    journal = {}
    services.set('@revolucionstyle.com/JournalStore', { read: vi.fn(async () => ({ from: 'none' })), keep: vi.fn() })
    const begun = (await lentAt(['begun-journal'], ['cigar'])).setup.lend('cigar').draft
    expect(begun.read('when'), 'nothing told: no second').toEqual([])
    begun.set('burn', ['canoed'])
    const [when] = begun.read('when')
    expect(when).toBeGreaterThan(1_700_000_000)
    begun.set('burn', ['canoed', 'a-long-run'])
    expect(begun.read('when'), 'the same under their eyes').toEqual([when])
    // What the keep is given is that very second (journal/entry/entry-open.spec.ts), so it is the same read back.
    expect(openEntries.begun(openEntries.at(['begun-journal']))).toBe(when)
  })

  it('hears a decision set down on the page, and tells whoever watches it', async () => {
    const { setup } = await lentAt(['other-journal'], ['cigar'])
    const draft = setup.lend('cigar').draft
    const heard: string[] = []
    draft.watch(word => heard.push(word))
    sceneSetting.decided(['other-journal'], { word: 'vitola', value: 'robusto', names: true, chosen: true })
    sceneSetting.decided(['other-journal'], { word: 'flavour', value: 'cedar', names: false, chosen: true })
    sceneSetting.decided(['other-journal'], { word: 'flavour', value: 'pepper', names: false, chosen: true })
    sceneSetting.decided(['other-journal'], { word: 'flavour', value: 'cedar', names: false, chosen: false })
    expect(draft.read('vitola')).toEqual(['robusto'])
    expect(draft.read('flavour')).toEqual(['pepper'])
    expect(heard).toEqual(['vitola', 'flavour', 'flavour', 'flavour'])
    sceneSetting.decided(['other-journal'], { word: 'vitola', value: 'robusto', names: true, chosen: false })
    expect(draft.read('vitola')).toEqual([])
  })

  it('holds exactly what it is told under a word, and tells whoever reads the entry: the one band it wears, or none', async () => {
    const { setup } = await lentAt(['band-journal'], ['cigar'])
    const draft = setup.lend('cigar').draft
    const { JOURNAL_BAND_WORD } = await import('../../../journal/entry/journal-document.js')
    const heard: string[] = []
    draft.watch(word => heard.push(word))
    const changed = vi.fn()
    const stop = sceneSetting.hears(['band-journal'], changed)
    sceneSetting.sets(['band-journal'], JOURNAL_BAND_WORD, [SIG('b')])
    expect(draft.read(JOURNAL_BAND_WORD)).toEqual([SIG('b')])
    expect(sceneSetting.holds(['band-journal']).get(JOURNAL_BAND_WORD)).toEqual([SIG('b')])
    sceneSetting.sets(['band-journal'], JOURNAL_BAND_WORD, [SIG('d')])
    expect(draft.read(JOURNAL_BAND_WORD)).toEqual([SIG('d')])
    sceneSetting.sets(['band-journal'], JOURNAL_BAND_WORD, [])
    expect(draft.read(JOURNAL_BAND_WORD)).toEqual([])
    expect(heard).toEqual([JOURNAL_BAND_WORD, JOURNAL_BAND_WORD, JOURNAL_BAND_WORD])
    expect(changed).toHaveBeenCalledTimes(3)
    stop()
  })

  it('a word decided here gives way to the entry once the entry has moved on: the page changed, the draft follows', async () => {
    let journal: Record<string, unknown> = { when: 1, salt: 's', aspects: { vitola: ['toro'] } }
    let sig = SIG('1')
    const read = vi.fn(async () => ({ from: 'journal', sig, journal }))
    services.set('@revolucionstyle.com/JournalStore', { read, keep: vi.fn() })
    const first = await lentAt(['fourth-journal'], ['cigar'])
    const draft = first.setup.lend('cigar').draft
    await vi.waitFor(() => { expect(draft.read('vitola')).toEqual(['toro']) })
    sceneSetting.decided(['fourth-journal'], { word: 'vitola', value: 'robusto', names: true, chosen: true })
    expect(draft.read('vitola')).toEqual(['robusto'])
    // Made again on the same entry, unchanged: the decision is newer than it.
    await lentAt(['fourth-journal'], ['cigar'])
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(draft.read('vitola')).toEqual(['robusto'])
    // The page is edited to another vitola, and kept: the entry moves on.
    journal = { ...journal, aspects: { vitola: ['churchill'] } }
    sig = SIG('2')
    await lentAt(['fourth-journal'], ['cigar'])
    await vi.waitFor(() => { expect(draft.read('vitola')).toEqual(['churchill']) })
    // A line taken off the page is let go of too.
    journal = { ...journal, aspects: {} }
    sig = SIG('3')
    await lentAt(['fourth-journal'], ['cigar'])
    await vi.waitFor(() => { expect(draft.read('vitola')).toEqual([]) })
  })

  it('keeps the entry\'s own fields an artifact sets, once the entry stands still, over what it holds', async () => {
    const journal = { when: 1, salt: 's', words: { text: 'Padron' } }
    const read = vi.fn(async () => ({ from: 'journal', sig: SIG('1'), journal }))
    const keep = vi.fn(async () => ({ ok: true }))
    services.set('@revolucionstyle.com/JournalStore', { read, keep })
    const { setup } = await lentAt(['third-journal'], ['timepiece'])
    const draft = setup.lend('timepiece').draft
    draft.set('minutes', [42])
    draft.set('rating:draw', [5])
    draft.set('vitola', ['robusto'])
    await vi.waitFor(() => { expect(keep).toHaveBeenCalledTimes(1) }, { timeout: 3000, interval: 20 })
    expect(keep).toHaveBeenCalledWith(['third-journal'], { fields: { ...journal, minutes: 42, ratings: { draw: 5 } } })
  })
})

describe('"journal spread"', () => {
  const ask = (at: number, segments: readonly string[] = JOURNAL, rest = ''): void =>
    EffectBus.emit('journal:spread', { word: 'spread', segments, rest, at })

  it('lays the desk out in full where it keeps the composition, and back again, saying each', async () => {
    services.set('@revolucionstyle.com/DecorRegistry', registryOf({}))
    vi.mocked(decorSettings.read).mockResolvedValue({ props: { room: 'daylight-desk', arrangement: 'composed' } } as never)
    vi.mocked(decorSettings.keep).mockResolvedValue({ kept: true, refused: [], props: {} } as never)
    const told = vi.fn()
    const stop = sceneSetting.watch(told)
    try {
      ask(Date.now())
      await vi.waitFor(() => { expect(said).toHaveLength(1) })
      expect(decorSettings.keep).toHaveBeenCalledWith(JOURNAL, expect.objectContaining({ name: 'setting' }), { arrangement: 'set-out' })
      expect(said).toEqual([sceneEnglish(SCENE, 'journal.scene.spread.out').replace('{command}', 'journal spread')])
      expect(told).toHaveBeenCalledTimes(1)

      vi.mocked(decorSettings.read).mockResolvedValue({ props: { room: 'daylight-desk', arrangement: 'set-out' } } as never)
      ask(Date.now() + 1)
      await vi.waitFor(() => { expect(said).toHaveLength(2) })
      expect(vi.mocked(decorSettings.keep).mock.calls.at(-1)![2]).toEqual({ arrangement: 'composed' })
      expect(said[1]).toBe(sceneEnglish(SCENE, 'journal.scene.spread.composed').replace('{command}', 'journal spread'))
    } finally {
      stop()
    }
  })

  it('takes the arrangement named after the word', async () => {
    services.set('@revolucionstyle.com/DecorRegistry', registryOf({}))
    vi.mocked(decorSettings.read).mockResolvedValue({ props: { arrangement: 'composed' } } as never)
    vi.mocked(decorSettings.keep).mockResolvedValue({ kept: false, why: 'unchanged', refused: [], props: {} } as never)
    ask(Date.now() + 2, JOURNAL, 'composed')
    await vi.waitFor(() => { expect(said).toHaveLength(1) })
    expect(vi.mocked(decorSettings.keep).mock.calls.at(-1)![2]).toEqual({ arrangement: 'composed' })
  })

  it('answers each ask once, and never one gone stale', async () => {
    services.set('@revolucionstyle.com/DecorRegistry', registryOf({}))
    vi.mocked(decorSettings.read).mockResolvedValue({ props: {} } as never)
    vi.mocked(decorSettings.keep).mockResolvedValue({ kept: true, refused: [], props: {} } as never)
    const at = Date.now() + 3
    ask(at)
    ask(at)
    ask(Date.now() - 60_000)
    await vi.waitFor(() => { expect(said).toHaveLength(1) })
    await new Promise(resolve => setTimeout(resolve, 30))
    expect(decorSettings.keep).toHaveBeenCalledTimes(1)
  })

  it('at the hive\'s root keeps nothing, and says to step into a journal first', async () => {
    services.set('@revolucionstyle.com/DecorRegistry', registryOf({}))
    ask(Date.now() + 4, [])
    await vi.waitFor(() => { expect(said).toHaveLength(1) })
    expect(said[0]).toBe(sceneEnglish(SCENE, 'journal.scene.spread.root').replace('{command}', 'journal spread'))
    expect(decorSettings.keep).not.toHaveBeenCalled()
  })

  it('says why, where the tile does not take the arrangement', async () => {
    services.set('@revolucionstyle.com/DecorRegistry', registryOf({}))
    vi.mocked(decorSettings.read).mockResolvedValue({ props: {} } as never)
    vi.mocked(decorSettings.keep).mockResolvedValue({ kept: false, why: 'refused', refused: [{ field: 'arrangement' }], props: {} } as never)
    ask(Date.now() + 5)
    await vi.waitFor(() => { expect(said).toHaveLength(1) })
    expect(said[0]).toMatch(/arrangement/)
  })

  // Last: it loads the seam a second time, as the sleeping scene first loads it.
  it('hears the ask that woke the scene, though the wake took longer than a press stays fresh; never an older one', async () => {
    services.set('@revolucionstyle.com/DecorRegistry', registryOf({}))
    services.set('@hypercomb.social/ViewMode', { mode: 'journal' })
    const wake = async (at: number) => {
      ask(at)
      said.length = 0
      vi.resetModules()
      const { decorSettings: settings } = await import('../../kit/settings/decor-settings.js')
      vi.mocked(settings.read).mockResolvedValue({ props: { arrangement: 'composed' } } as never)
      vi.mocked(settings.keep).mockReset().mockResolvedValue({ kept: true, refused: [], props: {} } as never)
      await import('./setting.js')
      return settings
    }
    // Asked 9 seconds before the seam was loaded (a cold wake), with the journal up.
    const woke = await wake(Date.now() - 9_000)
    await vi.waitFor(() => { expect(said).toHaveLength(1) })
    expect(said[0]).toBe(sceneEnglish(SCENE, 'journal.scene.spread.out').replace('{command}', 'journal spread'))
    expect(woke.keep).toHaveBeenCalledTimes(1)
    // An ask from long before is the bus replaying it: nothing is kept.
    const stale = await wake(Date.now() - 60_000)
    await new Promise(resolve => setTimeout(resolve, 30))
    expect(said).toEqual([])
    expect(stale.keep).not.toHaveBeenCalled()
  })
})
