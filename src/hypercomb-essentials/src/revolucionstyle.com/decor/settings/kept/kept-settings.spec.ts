// revolucionstyle.com/decor/settings/kept/kept-settings.spec.ts
//
// THE ROOMS A HIVE KEPT (W3-01): kept as members of `journal:setting` (the
// record and its picture as resources, the table as one list document saved
// as the participant's own, every list before it kept); the same room kept
// twice is one; the table is bounded and never written over when it does
// not read; taking one off hides it. And the gestures: keeping the room as
// the stage shows it, with a picture; dealing the kept rooms as cards; the
// card chosen; laying a kept room on a journal through the room chooser's
// own keep; the room laid as it comes again; keeping on a narrow surface
// (which seats nothing) without forgetting where a hand put things; the keep
// card's own face and the fresh print dealt after a keep; and every word
// said in fourteen languages, every colour a look's.

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import { LOOK, lookWith } from '../../look/journal-look.js'
import { KEPT_SETTING_MEANING, keptSettingDocument, makeKeptSetting, type KeptSettingDocument } from './kept-setting.js'
import {
  KEPT_KEEP_WORD, KEPT_KEYS, KEPT_MARKS, KEPT_SETTINGS_MAX, KEPT_SHEET, KeptSettings, forgetKeptSetting, keepKeptSetting, keptCss, keptLabel, keptPicture,
  keptSheet, listKeptSettings, readKeptSetting, type KeptOnTile, type KeptStage, type KeptStore,
} from './kept-settings.js'
import { SETTING_CHOOSER_CLASS } from '../pick/setting-chooser.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const bytesOf = (blob: Blob): Promise<Uint8Array> => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
  reader.onerror = () => reject(reader.error)
  reader.readAsArrayBuffer(blob)
})
const dec = new TextDecoder()

/** A store as the hive's answers: resources by the signature of their
 *  bytes, and pools whose documents keep every version (a save). */
class Store implements KeptStore {
  readonly resources = new Map<string, Blob>()
  readonly pools = new Map<string, { name: string; versions: ArrayBuffer[] }>()
  refuseWrites = false
  async getPool(meaning: string): Promise<object> {
    let pool = this.pools.get(meaning)
    if (!pool) this.pools.set(meaning, (pool = { name: meaning, versions: [] }))
    return pool
  }
  async openPool(meaning: string): Promise<object | null> { return this.pools.get(meaning) ?? null }
  async getPoolDoc(pool: object): Promise<ArrayBuffer | null> { return (pool as { versions: ArrayBuffer[] }).versions.at(-1) ?? null }
  async putPoolDoc(pool: object, bytes: ArrayBuffer): Promise<string | null> {
    if (this.refuseWrites) return null
    ;(pool as { versions: ArrayBuffer[] }).versions.push(bytes)
    return sha(new Uint8Array(bytes))
  }
  async putResource(blob: Blob): Promise<string> {
    const sig = sha(await bytesOf(blob))
    this.resources.set(sig, blob)
    return sig
  }
  async getResourceLocal(sig: string): Promise<Blob | null> { return this.resources.get(sig) ?? null }
  async getResource(sig: string): Promise<Blob | null> { return this.resources.get(sig) ?? null }
  /** The members the table's current list names. */
  members(): string[] {
    const last = this.pools.get(KEPT_SETTING_MEANING)?.versions.at(-1)
    return last ? (JSON.parse(dec.decode(last)) as { members: string[] }).members : []
  }
}

const desk = (more: Partial<Parameters<typeof keptSettingDocument>[0]> = {}): KeptSettingDocument => keptSettingDocument({
  room: 'daylight-desk', arrangement: 'composed', out: ['wrapper'],
  seats: [{ guest: 'burn', holder: 'box', seat: 'place-2' }], ...more,
})
/** A small PNG's worth of bytes: what a picture is, to the store. */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
/** The picture held, as keeping a room is given it: by its signature. */
const PIC = sha(PNG)
const holding = async (store: Store): Promise<string> => store.putResource(new Blob([PNG], { type: 'image/png' }))

// ── the table ─────────────────────────────────────────────────────────

describe('the rooms a hive keeps, in journal:setting', () => {
  it('keeps the record and its picture as resources, and the table as a list saved as the participant\'s own', async () => {
    const store = new Store()
    const kept = await keepKeptSetting(store, desk(), await holding(store))
    expect(kept.ok).toBe(true)
    if (!kept.ok) return
    expect(kept.added).toBe(true)
    expect(kept.setting.picture).toBe(PIC)
    expect(store.resources.has(PIC)).toBe(true)
    expect(store.members()).toEqual([kept.setting.sig])
    // The list is the one shape every table of members is kept in.
    expect(JSON.parse(dec.decode(store.pools.get(KEPT_SETTING_MEANING)!.versions[0]!))).toEqual({ meaning: 'journal:setting', members: [kept.setting.sig] })
    expect(await readKeptSetting(store, kept.setting.sig)).toEqual(kept.setting)
    expect((await listKeptSettings(store)).kept).toEqual([kept.setting])
  })

  it('keeps one room once: the same arrangement kept again answers the first and writes nothing', async () => {
    const store = new Store()
    const first = await keepKeptSetting(store, desk(), await holding(store))
    const again = await keepKeptSetting(store, desk({ name: 'Sunday desk' }), 'f'.repeat(64))
    expect(again).toEqual({ ok: true, setting: (first as { setting: unknown }).setting, added: false })
    expect(store.pools.get(KEPT_SETTING_MEANING)!.versions).toHaveLength(1)
    const other = await keepKeptSetting(store, desk({ out: [] }))
    expect(other.ok && other.added).toBe(true)
    // Each change is a new list; every list before it is kept.
    expect(store.pools.get(KEPT_SETTING_MEANING)!.versions).toHaveLength(2)
    expect(store.members()).toHaveLength(2)
  })

  it('keeps at most one page of rooms', async () => {
    const store = new Store()
    for (let i = 0; i < KEPT_SETTINGS_MAX; i++) expect((await keepKeptSetting(store, desk({ out: [`thing-${i}`] }))).ok).toBe(true)
    expect(await keepKeptSetting(store, desk({ out: ['one-more'] }))).toEqual({ ok: false, problem: 'full' })
  }, 30_000)

  it('never writes over a list that does not read, and says when there is no store', async () => {
    const store = new Store()
    const pool = await store.getPool(KEPT_SETTING_MEANING) as { versions: ArrayBuffer[] }
    pool.versions.push(new TextEncoder().encode('{"meaning":"journal:setting","members":"no"}').buffer as ArrayBuffer)
    expect(await keepKeptSetting(store, desk())).toEqual({ ok: false, problem: 'unreadable' })
    expect(pool.versions).toHaveLength(1)
    expect(await listKeptSettings(store)).toEqual({ kept: [], problem: 'unreadable' })
    expect(await keepKeptSetting(undefined, desk())).toEqual({ ok: false, problem: 'no-store' })
    expect(await listKeptSettings({})).toEqual({ kept: [], problem: 'no-store' })
  })

  it('says a list it could not write was not kept', async () => {
    const store = new Store()
    store.refuseWrites = true
    expect(await keepKeptSetting(store, desk())).toEqual({ ok: false, problem: 'unwritten' })
  })

  it('leaves out a member whose bytes are not a kept room, and reads only what this device holds', async () => {
    const store = new Store()
    const kept = await keepKeptSetting(store, desk())
    const stranger = await store.putResource(new Blob(['{"journal:setting":2}']))
    const pool = await store.getPool(KEPT_SETTING_MEANING) as { versions: ArrayBuffer[] }
    const members = [(kept as { setting: { sig: string } }).setting.sig, stranger, 'c'.repeat(64)]
    pool.versions.push(new TextEncoder().encode(JSON.stringify({ meaning: KEPT_SETTING_MEANING, members })).buffer as ArrayBuffer)
    expect((await listKeptSettings(store)).kept.map(one => one.sig)).toEqual([members[0]])
  })

  it('hides a room taken off the list: its record and picture stay', async () => {
    const store = new Store()
    const kept = await keepKeptSetting(store, desk(), await holding(store))
    const sig = (kept as { setting: { sig: string } }).setting.sig
    expect(await forgetKeptSetting(store, sig)).toBe(true)
    expect(store.members()).toEqual([])
    expect(store.resources.has(sig)).toBe(true)
    expect(store.resources.has(PIC)).toBe(true)
    expect(await forgetKeptSetting(store, 'not a signature')).toBe(false)
  })

  it('names no picture that is not one', async () => {
    const store = new Store()
    const kept = await keepKeptSetting(store, desk(), 'not a signature')
    expect(kept.ok && kept.setting.picture).toBeUndefined()
  })

  it('takes no picture where the stage takes no frame, or the page cannot draw one again', async () => {
    const store = new Store()
    expect(await keptPicture(stageOf({}), store)).toBeNull()
    // A frame, but no engine here draws it again: nothing is held that was not looked at.
    const frame = `data:image/png;base64,${Buffer.from(PNG).toString('base64')}`
    expect(await keptPicture(stageOf({}, () => frame), store)).toBeNull()
    expect(store.resources.size).toBe(0)
    expect(await keptPicture(stageOf({}, () => frame), undefined)).toBeNull()
  })
})

// ── the gestures ──────────────────────────────────────────────────────

/** A stage that shows a journal laid one way. */
const stageOf = (sits: Record<string, { host: string; seat: string }>, frame?: () => string): KeptStage => ({
  names: ['header', 'scroll', 'wrapper', 'burn', 'cutter', 'box', 'tray', 'drawer', 'setting'],
  seatOf: name => sits[name] ?? null,
  ...(frame ? { debug: { frame } } : {}),
})

function kept(store: Store, tile: KeptOnTile = { arrangement: 'composed', out: ['wrapper'], seats: [] }) {
  const said: string[] = []
  const chosen: unknown[][] = []
  const picture = vi.fn(async () => holding(store))
  const rooms = new KeptSettings({
    store: () => store,
    tile: async () => tile,
    say: message => said.push(message),
    picture,
    choose: async (at, room, also) => {
      chosen.push([at, room, also])
      return { kept: true, room, made: false, saying: null }
    },
  })
  return { rooms, said, chosen, picture }
}

const LABELS: Record<string, string> = { 'daylight-desk': 'The daylight desk', 'evening-lounge': 'The evening lounge' }
const label = (room: string): string => LABELS[room] ?? room

describe('keeping the room as it stands', () => {
  it('takes the room from the stage and the tile, with a picture, and says it is kept', async () => {
    const store = new Store()
    const { rooms, said, picture, chosen } = kept(store)
    const stage = stageOf({ burn: { host: 'box', seat: 'place-2' }, cutter: { host: 'drawer', seat: 'place-1' } })
    const result = await rooms.keepHere(['journal'], 'daylight-desk', stage, label)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.setting).toMatchObject({
      room: 'daylight-desk', arrangement: 'composed', out: ['wrapper'],
      seats: [{ guest: 'burn', holder: 'box', seat: 'place-2' }, { guest: 'cutter', holder: 'drawer', seat: 'place-1' }],
      picture: PIC,
    })
    expect(picture).toHaveBeenCalledTimes(1)
    expect(said).toEqual(['Room kept: The daylight desk, as you laid it. Press the room card to choose it again.'])
    expect(result.said).toBe(said[0])
    // The journal is laid as the room it kept: where each thing waits is told to its tile.
    expect(chosen).toEqual([[['journal'], 'daylight-desk', { arrangement: 'composed', out: 'wrapper', in: 'burn:box:place-2 cutter:drawer:place-1' }]])

    // Kept again as it stands: the room is already kept, and nothing is drawn.
    await rooms.keepHere(['journal'], 'daylight-desk', stage, label)
    expect(picture).toHaveBeenCalledTimes(1)
    expect(said.at(-1)).toBe('Already among your kept rooms: The daylight desk, as you laid it')
  })

  it('says where the room card waits, to choose the kept room again', async () => {
    const said = async (card: { host: string; seat: string } | null, out: string[]): Promise<string> => {
      const store = new Store()
      const { rooms } = kept(store, { arrangement: 'composed', out, seats: [] })
      const result = await rooms.keepHere(['journal'], 'daylight-desk', stageOf(card ? { setting: card } : {}), label)
      return result.said
    }
    expect(await said({ host: 'drawer', seat: 'place-7' }, [])).toBe('Room kept: The daylight desk, as you laid it. Pull out the drawer and press the room card to choose it again.')
    expect(await said({ host: 'box', seat: 'place-1' }, ['burn'])).toBe('Room kept: The daylight desk, as you laid it. Take the room card from where it is put away to choose it again.')
    expect(await said(null, ['wrapper'])).toBe('Room kept: The daylight desk, as you laid it. Press the room card to choose it again.')
  })

  it('on a narrow surface, which seats nothing, keeps where the tile says a hand put each thing, and writes nothing on the tile', async () => {
    const store = new Store()
    const tile: KeptOnTile = {
      arrangement: 'composed', out: ['wrapper'],
      seats: [{ guest: 'burn', holder: 'drawer', seat: 'place-1' }, { guest: 'cutter', holder: 'tray', seat: 'place-2' }],
    }
    const { rooms, chosen } = kept(store, tile)
    // The narrow rows lay everything in the open: the stage says no thing sits anywhere.
    const narrow: KeptStage = { names: ['header', 'wrapper', 'burn', 'cutter', 'box', 'tray', 'drawer'], seatOf: () => null }
    const result = await rooms.keepHere(['journal'], 'daylight-desk', narrow, label)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.setting.seats).toEqual(tile.seats)
    expect(result.setting.out).toEqual(['wrapper'])
    // The tile already says this room: it is not written again, and nothing on it is lost.
    expect(chosen).toEqual([])
    // Chosen later, on a desk, it lays every place a hand chose.
    expect(await rooms.current(['journal'], 'daylight-desk')).toBe(result.setting.sig)
  })

  it('keeps a room without a picture where the stage takes none', async () => {
    const store = new Store()
    const rooms = new KeptSettings({ store: () => store, tile: async () => ({ arrangement: '', out: [], seats: [] }), say: () => undefined })
    // No frame to take, and no page to draw one down on: no picture.
    const result = await rooms.keepHere(['journal'], 'daylight-desk', stageOf({}))
    expect(result.ok && result.setting.picture).toBeUndefined()
  })

  it('says why a room could not be kept', async () => {
    const said: string[] = []
    const rooms = new KeptSettings({ store: () => undefined, tile: async () => ({ arrangement: '', out: [], seats: [] }), say: message => said.push(message), picture: async () => null })
    expect((await rooms.keepHere(['journal'], 'daylight-desk', stageOf({}))).ok).toBe(false)
    expect(said).toEqual(['The room could not be kept: this hive has no store to keep it in'])
  })
})

describe('the kept rooms, dealt in the chooser', () => {
  it('deals each kept room the scene can lay, named and pictured, in the order kept; and the card that keeps the room', async () => {
    const store = new Store()
    const first = await keepKeptSetting(store, desk(), await holding(store))
    const second = await keepKeptSetting(store, desk({ out: [] }))
    const named = await keepKeptSetting(store, desk({ out: ['burn'], name: 'Sunday desk' }))
    const lounge = await keepKeptSetting(store, desk({ room: 'evening-lounge' }))
    const { rooms } = kept(store)
    const made: Blob[] = []
    const urls = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL }
    URL.createObjectURL = (blob: Blob | MediaSource): string => { made.push(blob as Blob); return `blob:kept/${made.length}` }
    URL.revokeObjectURL = (): void => undefined
    onTestFinished(() => { Object.assign(URL, urls) })
    const evening = lookWith({ ground: '#101010' })
    const cards = await rooms.cards({ label, look: room => (room === 'evening-lounge' ? evening : LOOK), shows: room => room === 'daylight-desk' })
    const sig = (one: typeof first): string => (one as { setting: { sig: string } }).setting.sig
    expect(cards.map(card => [card.name, card.label])).toEqual([
      [sig(first), 'The daylight desk, as you laid it'],
      [sig(second), 'The daylight desk, as you laid it (2)'],
      [sig(named), 'Sunday desk'],
    ])
    // Laid as the shell lays any picture on a page: an object URL over its bytes.
    expect(cards[0]!.picture).toBe('blob:kept/1')
    expect(sha(await bytesOf(made[0]!))).toBe(PIC)
    // Kept with no picture: none is given, and the card shows its room's.
    expect(cards[1]!.picture).toBeUndefined()
    expect('picture' in cards[1]!).toBe(false)
    expect(cards.every(card => card.look === LOOK && card.room === 'daylight-desk')).toBe(true)
    expect(rooms.isKept(cards[0]!.name)).toBe(true)
    expect(rooms.isKept('daylight-desk')).toBe(false)
    expect(sig(lounge)).toBeTruthy()

    const keep = rooms.keepCard(LOOK)
    // Its own face, never a room's picture: an empty window its sheet draws in.
    expect(keep).toEqual({ name: KEPT_KEEP_WORD, label: 'Keep the room as it stands', look: LOOK, picture: null })
    expect(rooms.isKept(keep.name)).toBe(false)
  })

  it('shows chosen the kept room the journal is laid as, else the room it stands in', async () => {
    const store = new Store()
    const one = await keepKeptSetting(store, desk())
    const laid = kept(store, { arrangement: 'composed', out: ['wrapper'], seats: [{ guest: 'burn', holder: 'box', seat: 'place-2' }] })
    expect(await laid.rooms.current(['journal'], 'daylight-desk')).toBe((one as { setting: { sig: string } }).setting.sig)
    const moved = kept(store, { arrangement: 'composed', out: [], seats: [] })
    expect(await moved.rooms.current(['journal'], 'daylight-desk')).toBe('daylight-desk')
  })

  it('names a kept room by its room in the participant\'s words, counting only unnamed ones of that room', async () => {
    const a = (await makeKeptSetting(desk()))!.setting
    const b = (await makeKeptSetting(desk({ room: 'evening-lounge' })))!.setting
    const c = (await makeKeptSetting(desk({ out: [] })))!.setting
    expect(keptLabel([a, b, c], c, label)).toBe('The daylight desk, as you laid it (2)')
    expect(keptLabel([a, b, c], b, label)).toBe('The evening lounge, as you laid it')
  })
})

describe('the room as it comes, again', () => {
  it('lays the room it stands in with nothing a hand set out or put away, and says so', async () => {
    const store = new Store()
    const { rooms, said, chosen } = kept(store)
    await rooms.plain(['journal'], 'daylight-desk', label)
    expect(chosen).toEqual([[['journal'], 'daylight-desk', { out: '', in: '' }]])
    expect(said).toEqual(['The room is laid as it comes: The daylight desk'])
  })

  it('says why it could not be laid as it comes', async () => {
    const said: string[] = []
    const refusing = new KeptSettings({
      store: () => new Store(), say: message => said.push(message),
      choose: async (_at, room) => ({ kept: false, room, made: false, saying: { key: 'journal.settings.no-tile', params: { word: 'setting' } } }),
    })
    await refusing.plain(['journal'], 'daylight-desk', label)
    expect(said).toEqual(['The room could not be laid as it comes: There is no setting tile here to keep its settings on'])
  })
})

describe('the keep card, and the print it makes', () => {
  /** A drawer as the chooser deals it: the room cards and the keep card. */
  const drawer = (words: readonly string[]): HTMLElement => {
    const panel = document.createElement('div')
    panel.className = SETTING_CHOOSER_CLASS
    for (const word of words) {
      const card = document.createElement('button')
      card.className = `${SETTING_CHOOSER_CLASS}-room`
      card.dataset['room'] = word
      panel.appendChild(card)
    }
    document.body.appendChild(panel)
    onTestFinished(() => panel.remove())
    return panel
  }

  it('wears a face of its own: a blank print set apart from the rooms, the shutter on a press, the fresh print developing; and stays still for reduced motion', () => {
    const css = keptCss()
    const keep = `.${SETTING_CHOOSER_CLASS}-room[data-room="${KEPT_KEEP_WORD}"]`
    // Set apart, its window a dashed pencilled print with a viewfinder's marks, in the room's own colours.
    expect(css).toContain(`${keep}{margin-inline-start:`)
    expect(css).toContain(`${keep} .hc-journal-card-window{border-style:dashed;border-color:var(--hc-room-desk-edge);background-color:var(--hc-room-sheet);`)
    expect(css.match(/linear-gradient\(var\(--hc-room-desk-edge\),var\(--hc-room-desk-edge\)\)/g)?.length).toBe(10)
    expect(css).toContain('data-kept-keeping')
    expect(css).toContain('@keyframes hc-journal-kept-develop')
    expect(css).toContain('@keyframes hc-journal-kept-arrive')
    // The drawer dealt again is already out: it does not come in again.
    expect(css).toContain(`.${SETTING_CHOOSER_CLASS}[data-kept-again],`)
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion:reduce)'))
    expect(reduced).toContain('[data-kept-keeping] .hc-journal-card-window{animation:none}')
    expect(reduced).toContain('animation:hc-journal-kept-appear')
    expect(reduced).not.toContain('translate')
  })

  it('lays its sheet once on a surface', () => {
    const host = document.createElement('div')
    keptSheet(host)
    keptSheet(host)
    const sheets = host.querySelectorAll(`style[data-journal-sheet="${KEPT_SHEET}"]`)
    expect(sheets).toHaveLength(1)
    expect(sheets[0]!.textContent).toBe(keptCss())
  })

  it('pressed, its print flashes while the room is kept; the drawer dealt again marks the fresh print and says what was kept in its polite voice', async () => {
    const store = new Store()
    const { rooms } = kept(store)
    const first = drawer(['daylight-desk', KEPT_KEEP_WORD])
    // The drawer marks a pressed card chosen, as it marks any.
    const keepCard = first.querySelector<HTMLElement>(`[data-room="${KEPT_KEEP_WORD}"]`)!
    keepCard.classList.add('chosen')
    keepCard.setAttribute('aria-selected', 'true')
    rooms.keeping(first)
    expect(keepCard.dataset[KEPT_MARKS.keeping]).toBe('')
    // Keeping is an act, not a choice: the keep card is not left chosen.
    expect(keepCard.classList.contains('chosen')).toBe(false)
    expect(keepCard.getAttribute('aria-selected')).toBe('false')
    expect(first.getAttribute('aria-busy')).toBe('true')

    const sig = 'd'.repeat(64)
    const again = drawer(['daylight-desk', sig, KEPT_KEEP_WORD])
    rooms.dealt(again, sig, 'Room kept: The daylight desk, as you laid it.')
    expect(again.dataset[KEPT_MARKS.again]).toBe('')
    expect(again.querySelector<HTMLElement>(`[data-room="${sig}"]`)!.dataset[KEPT_MARKS.fresh]).toBe('')
    expect(again.querySelector<HTMLElement>('[data-room="daylight-desk"]')!.dataset[KEPT_MARKS.fresh]).toBeUndefined()
    const voice = again.querySelector<HTMLElement>('[role="status"][aria-live="polite"]')!
    expect(voice.textContent).toBe('')
    await new Promise(done => setTimeout(done, 0))
    expect(voice.textContent).toBe('Room kept: The daylight desk, as you laid it.')
  })
})

describe('laying a kept room on a journal', () => {
  it('lays its room, arrangement, what is set out and where each thing waits, through the room chooser\'s own keep', async () => {
    const store = new Store()
    const one = await keepKeptSetting(store, desk())
    const sig = (one as { setting: { sig: string } }).setting.sig
    const { rooms, said, chosen } = kept(store)
    await rooms.choose(['journal'], sig, label)
    expect(chosen).toEqual([[['journal'], 'daylight-desk', { arrangement: 'composed', out: 'wrapper', in: 'burn:box:place-2' }]])
    expect(said).toEqual(['The room is laid as you kept it: The daylight desk, as you laid it'])
  })

  it('says why a kept room could not be laid', async () => {
    const store = new Store()
    const { rooms, said, chosen } = kept(store)
    expect(await rooms.choose(['journal'], 'e'.repeat(64), label)).toBeNull()
    expect(chosen).toEqual([])
    expect(said).toEqual(['The kept room could not be laid: it is not on this device'])

    const one = await keepKeptSetting(store, desk())
    const refusing = new KeptSettings({
      store: () => store, say: message => said.push(message),
      choose: async (_at, room) => ({ kept: false, room, made: false, saying: { key: 'journal.settings.no-tile', params: { word: 'setting' } } }),
    })
    await refusing.choose(['journal'], (one as { setting: { sig: string } }).setting.sig, label)
    expect(said.at(-1)).toBe('The kept room could not be laid: There is no setting tile here to keep its settings on')
  })
})

// ── words and colours ─────────────────────────────────────────────────

describe('its words and its colours', () => {
  it('says everything under journal. in all fourteen languages, translated', () => {
    expect(fragmentProblems(FRAGMENT, shippedLocales(paths.catalogs))).toEqual([])
    const english = FRAGMENT['en']!
    for (const key of Object.values(KEPT_KEYS)) expect(english[key], key).toBeTruthy()
    expect(Object.keys(english).sort()).toEqual(Object.values(KEPT_KEYS).sort())
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      if (locale === 'en') continue
      for (const key of Object.keys(english)) {
        expect(words[key], `${locale} ${key}`).not.toBe(english[key])
        // Every token the English carries, the translation carries.
        for (const token of english[key]!.match(/\{[a-z]+\}/g) ?? []) expect(words[key], `${locale} ${key} ${token}`).toContain(token)
      }
    }
  })

  it('writes no colour of its own: every colour is a look\'s', () => {
    for (const name of readdirSync(here).filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts'))) {
      const code = readFileSync(join(here, name), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
      expect(code, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\btransparent\b/)
    }
  })
})
