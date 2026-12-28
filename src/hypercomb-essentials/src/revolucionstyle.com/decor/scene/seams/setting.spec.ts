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
import {
  JOURNAL_LIMITS, clipsWord, makeJournalDocument, newJournalSalt, sameJournalContent, type Journal, type JournalDocument,
} from '../../../journal/entry/journal-document.js'
import { visitorEntries } from '../../../journal/entry/visitor-entries.js'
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

// ── the clips an entry names (D-55; the journal screen's bar) ─────────────

/**
 * An entry's store as far as the seam asks one: one entry a tile, and every
 * keep checked, salted and signed by the entry's own format before it is
 * written (journal-document.ts `makeJournalDocument`), as JournalStore.keep
 * does: what the format refuses is refused here, and an entry that says the
 * same already is not written again.
 */
function entryStore() {
  const held = new Map<string, Journal>()
  const key = (at: readonly string[]): string => at.join('/')
  const put = async (at: readonly string[], fields: Record<string, unknown>) => {
    const { salt: _salt, sig: _sig, ...content } = fields
    const made = await makeJournalDocument({ ...content, salt: newJournalSalt() } as unknown as JournalDocument)
    if (!made.ok) return { ok: false as const, refusal: made.refusal }
    const now = held.get(key(at))
    if (now && sameJournalContent(now, made.journal)) return { ok: true as const, changed: false, sig: now.sig, journal: now }
    held.set(key(at), made.journal)
    return { ok: true as const, changed: true, sig: made.sig, journal: made.journal }
  }
  const read = vi.fn(async (at: readonly string[]): Promise<unknown> => {
    const journal = held.get(key(at))
    return journal ? { from: 'journal', sig: journal.sig, journal, text: '', wordsHeld: true } : { from: 'none' }
  })
  const keep = vi.fn(async (at: readonly string[], change: { fields: Record<string, unknown> }): Promise<unknown> => put(at, change.fields))
  return {
    read, keep, put,
    /** The entry as its tile names it now. */
    at: (room: readonly string[]): Journal | undefined => held.get(key(room)),
    /** What was handed to each keep of an entry. */
    asked: (room: readonly string[]): Record<string, unknown>[] => keep.mock.calls.filter(([at]) => key(at) === key(room)).map(([, change]) => change.fields),
  }
}

describe('the clips an entry names', () => {
  const [A, B, C, D] = ['a', 'b', 'c', 'd'].map(SIG) as [string, string, string, string]
  const WHEN = 1_700_000_000
  let rooms = 0
  /** A journal nobody has asked about yet: its entry in progress is made by the first ask. */
  const roomOf = (): string[] => ['cigar-journal', `clips-${++rooms}`]
  const shown = (room: readonly string[], place: string): readonly unknown[] => sceneSetting.holds(room).get(clipsWord(place)) ?? []
  const wait = { timeout: 4000, interval: 20 }
  const moment = (ms = 60): Promise<void> => new Promise(done => setTimeout(done, ms))

  /** A store with an entry at `room` that names these clips, and the entry in progress there read from it. */
  async function standing(clips?: Record<string, readonly string[]>) {
    const room = roomOf()
    const store = entryStore()
    await store.put(room, { when: WHEN, ...(clips ? { clips } : {}) })
    services.set('@revolucionstyle.com/JournalStore', store)
    sceneSetting.holds(room)
    await vi.waitFor(() => { expect(store.read).toHaveBeenCalled() }, wait)
    for (const [place, named] of Object.entries(clips ?? {})) await vi.waitFor(() => { expect(shown(room, place)).toEqual(named) }, wait)
    await moment(20)
    return { room, store }
  }

  afterEach(() => {
    delete (globalThis as { __HC_READONLY__?: unknown }).__HC_READONLY__
    delete document.documentElement.dataset['hypercombMode']
    vi.restoreAllMocks()
  })

  it('names a clip under a point of the timeline, and answers true only once the document that names it is written', async () => {
    const { room, store } = await standing()
    let written: () => void = () => {}
    const writing = new Promise<void>(done => { written = done })
    const keep = store.keep.getMockImplementation()!
    store.keep.mockImplementationOnce(async (at, change) => { await writing; return keep(at, change) })

    let answered: boolean | null = null
    const asked = sceneSetting.keepsClips(room, 'min-25', [A]).then(ok => { answered = ok })
    // The write is asked for, and is not over: nothing is answered yet, and the entry names nothing.
    await vi.waitFor(() => { expect(store.keep).toHaveBeenCalledTimes(1) }, wait)
    await moment()
    expect(answered).toBeNull()
    expect(store.at(room)!.clips).toBeUndefined()
    written()
    await asked
    expect(answered).toBe(true)
    // Exactly what was asked, under the point's own id, by signature.
    expect(store.at(room)!.clips).toEqual({ 'min-25': [A] })
    expect(store.asked(room)).toEqual([expect.objectContaining({ when: WHEN, clips: { 'min-25': [A] } })])
    expect(clipsWord('min-25')).toBe('clips:min-25')
    expect(sceneSetting.holds(room).get('clips:min-25')).toEqual([A])
  })

  it('round-trips: an entry in progress read afresh from the entry holds clips:min-25, in the order the entry names them', async () => {
    const { room, store } = await standing()
    expect(await sceneSetting.keepsClips(room, 'min-25', [B, A])).toBe(true)
    expect(await sceneSetting.keepsClips(room, 'whole', [C])).toBe(true)
    // Another journal is stood at, then this one again: nothing is left of what was set by hand.
    sceneSetting.holds(roomOf())
    expect(sceneSetting.holds(room).get('clips:min-25'), 'read from the entry, not remembered').toBeUndefined()
    await vi.waitFor(() => { expect(sceneSetting.holds(room).get('clips:min-25')).toEqual([B, A]) }, wait)
    expect(sceneSetting.holds(room).get('clips:whole')).toEqual([C])
    expect(store.at(room)!.clips).toEqual({ 'whole': [C], 'min-25': [B, A] })
    // Every word it holds for clips is a place the entry names, and no other.
    expect([...sceneSetting.holds(room).keys()].filter(word => word.startsWith('clips:')).sort()).toEqual(['clips:min-25', 'clips:whole'])
  })

  it('asked for what the entry names already, answers true and writes nothing again', async () => {
    const { room, store } = await standing({ first: [A, B] })
    expect(await sceneSetting.keepsClips(room, 'first', [A, B])).toBe(true)
    expect(store.keep).not.toHaveBeenCalled()
    // The same clips in another order is another thing to name.
    expect(await sceneSetting.keepsClips(room, 'first', [B, A])).toBe(true)
    expect(store.at(room)!.clips).toEqual({ first: [B, A] })
    expect(store.keep).toHaveBeenCalledTimes(1)
  })

  it('takes a place out of the entry with its last clip, and leaves an entry with no clip as it always was', async () => {
    const { room, store } = await standing({ 'whole': [A], 'min-25': [B] })
    expect(await sceneSetting.keepsClips(room, 'min-25', [])).toBe(true)
    expect(store.at(room)!.clips).toEqual({ whole: [A] })
    expect(sceneSetting.holds(room).get('clips:min-25') ?? []).toEqual([])
    expect(await sceneSetting.keepsClips(room, 'whole', [])).toBe(true)
    expect(Object.hasOwn(store.at(room)!, 'clips'), 'no clips: the field is not spelled at all').toBe(false)
    // Put back (an Undo): the same ask the other way.
    expect(await sceneSetting.keepsClips(room, 'whole', [A])).toBe(true)
    expect(store.at(room)!.clips).toEqual({ whole: [A] })
  })

  describe('answers false, and never rejects, wherever the keep does not land', () => {
    const unread = { from: 'unread', refusal: { code: 'unread', params: {} } }
    let moving = 0
    const ways: readonly (readonly [string, (store: ReturnType<typeof entryStore>) => void])[] = [
      ['a door, which only reads', () => { (globalThis as { __HC_READONLY__?: unknown }).__HC_READONLY__ = true }],
      ['no store to keep it in', () => { services.delete('@revolucionstyle.com/JournalStore') }],
      ['an entry this hive cannot read', store => { store.read.mockImplementation(async () => unread) }],
      ['no entry, and none could be made', store => { store.read.mockImplementation(async () => ({ from: 'none' })) }],
      ['an entry that never stands still', store => {
        const read = store.read.getMockImplementation()!
        store.read.mockImplementation(async at => ({ ...(await read(at) as object), sig: String(++moving).padStart(64, '0') }))
      }],
      ['a keep the hive did not make (the history rewound, a preview showing)', store => { store.keep.mockImplementation(async () => ({ ok: false, unkept: 'unlanded' })) }],
      ['a keep the entry\u2019s format refuses', store => { store.keep.mockImplementation(async () => ({ ok: false, refusal: { code: 'notSignature', params: {} } })) }],
      ['a store that fails as it is read', store => { store.read.mockImplementation(async () => { throw new Error('the store is away') }) }],
      ['a store that fails as it writes', store => { store.keep.mockImplementation(async () => { throw new Error('the disk is full') }) }],
    ]

    it.each(ways)('%s', async (_way, arrange) => {
      const { room, store } = await standing({ first: [A] })
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const changed = vi.fn()
      const stop = sceneSetting.hears(room, changed)
      const journal = store.at(room)
      arrange(store)
      const asked = sceneSetting.keepsClips(room, 'first', [A, B])
      await expect(asked).resolves.toBe(false)
      // Nothing was written, and nothing is shown that the entry does not name.
      expect(store.at(room)).toBe(journal)
      expect(shown(room, 'first')).toEqual([A])
      // Whoever draws the entry was told each time what it holds changed, and is not left showing the clip.
      expect(changed.mock.calls.length % 2, 'told it was set as often as that it was taken back').toBe(0)
      stop()
    })

    it('at the hive\u2019s root, where no entry is', async () => {
      const store = entryStore()
      services.set('@revolucionstyle.com/JournalStore', store)
      await expect(sceneSetting.keepsClips([], 'whole', [A])).resolves.toBe(false)
      expect(store.keep).not.toHaveBeenCalled()
    })

    it('a place that is no word, a name that is no clip\u2019s, the same clip twice: nothing is asked of the entry, and nothing is dropped to make it fit', async () => {
      const { room, store } = await standing({ whole: [A] })
      const read = (): number => store.read.mock.calls.filter(([at]) => at.join('/') === room.join('/')).length
      const reads = read()
      for (const [place, sigs] of [
        ['Not A Place', [B]], ['', [B]], ['whole:first', [B]],
        ['whole', [A, 'not a signature']], ['whole', [A, B.toUpperCase()]], ['whole', [A, B, A]],
        ['whole', [A, 7 as unknown as string]],
      ] as const) {
        await expect(sceneSetting.keepsClips(room, place, sigs), `${place}: ${sigs.join(',')}`).resolves.toBe(false)
      }
      expect(store.keep).not.toHaveBeenCalled()
      expect(read(), 'the entry was not even read').toBe(reads)
      expect(shown(room, 'whole')).toEqual([A])
      expect(store.at(room)!.clips).toEqual({ whole: [A] })
    })

    it('asked before the entry was ever read here: what is shown afterwards is what the entry names at that place, not nothing', async () => {
      const room = roomOf()
      const store = entryStore()
      await store.put(room, { when: WHEN, clips: { first: [A] } })
      services.set('@revolucionstyle.com/JournalStore', store)
      store.keep.mockImplementation(async () => ({ ok: false, unkept: 'commit' }))
      // The first thing asked of this journal: the entry in progress is made by it, and reads the entry while the keep is on its way.
      await expect(sceneSetting.keepsClips(room, 'first', [A, B])).resolves.toBe(false)
      await vi.waitFor(() => { expect(shown(room, 'first')).toEqual([A]) }, wait)
      await moment()
      expect(shown(room, 'first')).toEqual([A])
    })

    it('and what did not land can be asked again: the second try names it', async () => {
      const { room, store } = await standing({ first: [A] })
      store.keep.mockImplementationOnce(async () => ({ ok: false, unkept: 'commit' }))
      expect(await sceneSetting.keepsClips(room, 'first', [A, B])).toBe(false)
      expect(shown(room, 'first')).toEqual([A])
      expect(await sceneSetting.keepsClips(room, 'first', [A, B])).toBe(true)
      expect(shown(room, 'first')).toEqual([A, B])
      expect(store.at(room)!.clips).toEqual({ first: [A, B] })
    })
  })

  describe('the entry\u2019s limit of 8 is refused, never cut to fit', () => {
    const eight = ['0', '1', '2', '3', '4', '5', '6', '7'].map(SIG)
    const ninth = SIG('8')
    const full = { whole: eight.slice(0, 5), first: eight.slice(5) }

    it('by the entry\u2019s own format, where the entry in progress has not read the entry yet: all nine are handed to the keep, and none is kept', async () => {
      expect(eight).toHaveLength(JOURNAL_LIMITS.clips)
      const room = roomOf()
      const store = entryStore()
      await store.put(room, { when: WHEN, clips: full })
      services.set('@revolucionstyle.com/JournalStore', store)
      const journal = store.at(room)
      // The first thing asked of this journal: nothing of the entry is known here yet.
      expect(await sceneSetting.keepsClips(room, 'second', [ninth])).toBe(false)
      expect(store.asked(room)).toEqual([expect.objectContaining({ clips: { ...full, second: [ninth] } })])
      expect(await store.keep.mock.results[0]!.value).toMatchObject({ ok: false, refusal: { code: 'tooMany' } })
      expect(store.at(room), 'the entry is the one it was').toBe(journal)
      // And the entry in progress shows the eight the entry names, never the ninth.
      await vi.waitFor(() => { expect(shown(room, 'whole')).toEqual(full.whole) }, wait)
      expect(shown(room, 'first')).toEqual(full.first)
      expect(shown(room, 'second')).toEqual([])
    })

    it('and before anything is shown, where the entry in progress knows the entry is full', async () => {
      const { room, store } = await standing(full)
      const changed = vi.fn()
      const stop = sceneSetting.hears(room, changed)
      expect(await sceneSetting.keepsClips(room, 'second', [ninth])).toBe(false)
      expect(await sceneSetting.keepsClips(room, 'whole', [...full.whole, ninth])).toBe(false)
      expect(changed, 'the ninth was never shown for a moment').not.toHaveBeenCalled()
      expect(store.keep).not.toHaveBeenCalled()
      expect(shown(room, 'whole')).toEqual(full.whole)
      stop()
    })

    it('eight is not too many: one taken off and another named in its place is kept', async () => {
      const { room, store } = await standing(full)
      expect(await sceneSetting.keepsClips(room, 'first', [...full.first.slice(1), ninth])).toBe(true)
      expect(store.at(room)!.clips).toEqual({ whole: full.whole, first: [...full.first.slice(1), ninth] })
    })

    it('a clip belongs to one place: named at a second, it is refused and stays where it was', async () => {
      const { room, store } = await standing({ whole: [A], first: [B] })
      expect(await sceneSetting.keepsClips(room, 'first', [B, A])).toBe(false)
      expect(store.keep).not.toHaveBeenCalled()
      expect(store.at(room)!.clips).toEqual({ whole: [A], first: [B] })
      expect([shown(room, 'whole'), shown(room, 'first')]).toEqual([[A], [B]])
    })
  })

  describe('a keep of the words alone leaves the clips as they were', () => {
    it('another field of the entry kept by itself carries every place\u2019s clips unchanged', async () => {
      const clips = { 'whole': [A], 'min-25': [B, C] }
      const { room, store } = await standing(clips)
      sceneSetting.sets(room, 'minutes', [42])
      await vi.waitFor(() => { expect(store.at(room)!.minutes).toBe(42) }, wait)
      expect(store.asked(room)).toEqual([expect.objectContaining({ minutes: 42, clips })])
      expect(store.at(room)!.clips).toEqual(clips)
      expect([shown(room, 'whole'), shown(room, 'min-25')]).toEqual([[A], [B, C]])
    })

    it('the page\u2019s words kept again (the whole document carried, as seams/draft.ts keeps them): the entry still names them, and so does the entry in progress once it has read the entry again', async () => {
      const clips = { 'whole': [A], 'min-25': [B] }
      const { room, store } = await standing()
      expect(await sceneSetting.keepsClips(room, 'whole', [A])).toBe(true)
      expect(await sceneSetting.keepsClips(room, 'min-25', [B])).toBe(true)
      const before = store.at(room)!
      // The words change: the document is carried whole, its words named anew.
      await store.keep(room, { fields: { ...before, words: SIG('e') } })
      expect(store.at(room)!.sig).not.toBe(before.sig)
      expect(store.at(room)!.clips).toEqual(clips)
      // A stage made for the entry reads it again (the entry has moved on since the clips were set here).
      await lentAt(room, ['cigar'])
      await moment(80)
      expect([shown(room, 'whole'), shown(room, 'min-25')]).toEqual([[A], [B]])
      // And a keep of a field after that still carries them.
      sceneSetting.sets(room, 'minutes', [50])
      await vi.waitFor(() => { expect(store.at(room)!.minutes).toBe(50) }, wait)
      expect(store.at(room)).toMatchObject({ words: SIG('e'), minutes: 50, clips })
    })

    it('clips named at one place leave every other place\u2019s as they were', async () => {
      const { room, store } = await standing({ 'whole': [A], 'min-25': [B] })
      expect(await sceneSetting.keepsClips(room, 'first', [C])).toBe(true)
      expect(store.at(room)!.clips).toEqual({ 'whole': [A], 'first': [C], 'min-25': [B] })
      expect(await sceneSetting.keepsClips(room, 'whole', [A, D])).toBe(true)
      expect(store.at(room)!.clips).toEqual({ 'whole': [A, D], 'first': [C], 'min-25': [B] })
    })
  })

  describe('in turn with every other keep of the entry', () => {
    it('two asked back to back land in the order asked, the second over the first', async () => {
      const { room, store } = await standing()
      const [first, second] = await Promise.all([
        sceneSetting.keepsClips(room, 'whole', [A]),
        sceneSetting.keepsClips(room, 'whole', [A, B]),
      ])
      expect([first, second]).toEqual([true, true])
      expect(store.asked(room).map(fields => fields['clips'])).toEqual([{ whole: [A] }, { whole: [A, B] }])
      expect(store.at(room)!.clips).toEqual({ whole: [A, B] })
      expect(shown(room, 'whole')).toEqual([A, B])
    })

    it('where the second does not land, what is shown is what the first left', async () => {
      const { room, store } = await standing()
      const keep = store.keep.getMockImplementation()!
      store.keep.mockImplementationOnce(keep).mockImplementationOnce(async () => ({ ok: false, unkept: 'commit' }))
      const [first, second] = await Promise.all([
        sceneSetting.keepsClips(room, 'whole', [A]),
        sceneSetting.keepsClips(room, 'whole', [A, B]),
      ])
      expect([first, second]).toEqual([true, false])
      expect(store.at(room)!.clips).toEqual({ whole: [A] })
      expect(shown(room, 'whole')).toEqual([A])
    })

    it('a field set just before it is kept before it, and neither undoes the other', async () => {
      const { room, store } = await standing()
      sceneSetting.sets(room, 'minutes', [42])
      expect(await sceneSetting.keepsClips(room, 'whole', [A])).toBe(true)
      expect(store.asked(room).map(fields => [fields['minutes'], fields['clips']])).toEqual([[42, undefined], [42, { whole: [A] }]])
      expect(store.at(room)).toMatchObject({ minutes: 42, clips: { whole: [A] } })
    })

    it('a place\u2019s clips set as any field is (takesOff, sets) are kept on the entry too, with nothing answered', async () => {
      const { room, store } = await standing({ whole: [A, B] })
      sceneSetting.takesOff(room, clipsWord('whole'), A)
      expect(shown(room, 'whole')).toEqual([B])
      await vi.waitFor(() => { expect(store.at(room)!.clips).toEqual({ whole: [B] }) }, wait)
      sceneSetting.sets(room, clipsWord('final'), [C])
      await vi.waitFor(() => { expect(store.at(room)!.clips).toEqual({ whole: [B], final: [C] }) }, wait)
    })
  })

  describe('on a visitor\u2019s desk, where the store is the page\u2019s memory', () => {
    const visitor = (): void => { document.documentElement.dataset['hypercombMode'] = 'visitor' }

    it('answers only once the entry\u2019s row in the browser\u2019s database is written, and lets go of no clip to find out', async () => {
      visitor()
      const { room, store } = await standing()
      let landed: () => void = () => {}
      const landing = new Promise<void>(done => { landed = done })
      vi.spyOn(visitorEntries, 'failed', 'get').mockReturnValue(false)
      const rows = vi.spyOn(visitorEntries, 'landed').mockImplementation(async () => { await landing })
      const letGo = vi.spyOn(visitorEntries, 'dropClips')

      let answered: boolean | null = null
      const asked = sceneSetting.keepsClips(room, 'min-25', [A]).then(ok => { answered = ok })
      // The page's memory names it already; the device does not yet.
      await vi.waitFor(() => { expect(rows).toHaveBeenCalledTimes(1) }, wait)
      await moment()
      expect(store.at(room)!.clips).toEqual({ 'min-25': [A] })
      expect(answered).toBeNull()
      landed()
      await asked
      expect(answered).toBe(true)
      // The rows are only waited for: nothing is asked to be let go to find out.
      expect(rows).toHaveBeenCalledTimes(1)
      expect(letGo).not.toHaveBeenCalled()
    })

    it('answers false where the row could not be written, and still shows what the page\u2019s memory names', async () => {
      visitor()
      const { room, store } = await standing()
      vi.spyOn(visitorEntries, 'failed', 'get').mockReturnValue(true)
      vi.spyOn(visitorEntries, 'landed').mockResolvedValue()
      await expect(sceneSetting.keepsClips(room, 'whole', [A])).resolves.toBe(false)
      expect(store.at(room)!.clips).toEqual({ whole: [A] })
      expect(shown(room, 'whole'), 'the entry on the desk names it, so it is shown').toEqual([A])
    })

    it('answers false, and does not reject, where the rows could not be waited for', async () => {
      visitor()
      const { room } = await standing()
      vi.spyOn(visitorEntries, 'failed', 'get').mockReturnValue(false)
      vi.spyOn(visitorEntries, 'landed').mockRejectedValue(new Error('the database is away'))
      await expect(sceneSetting.keepsClips(room, 'whole', [A])).resolves.toBe(false)
    })

    it('a keep that did not land in the page\u2019s memory is false before any row is waited for', async () => {
      visitor()
      const { room, store } = await standing()
      const rows = vi.spyOn(visitorEntries, 'landed').mockResolvedValue()
      store.keep.mockImplementationOnce(async () => ({ ok: false, unkept: 'commit' }))
      await expect(sceneSetting.keepsClips(room, 'whole', [A])).resolves.toBe(false)
      expect(rows).not.toHaveBeenCalled()
    })

    it('in a hive nothing of the device is asked', async () => {
      const { room } = await standing()
      const rows = vi.spyOn(visitorEntries, 'landed').mockResolvedValue()
      expect(await sceneSetting.keepsClips(room, 'whole', [A])).toBe(true)
      expect(rows).not.toHaveBeenCalled()
    })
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
