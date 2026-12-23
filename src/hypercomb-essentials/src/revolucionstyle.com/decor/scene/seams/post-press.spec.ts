// revolucionstyle.com/decor/scene/seams/post-press.spec.ts
//
// THE STAMP'S PRESS, ANSWERED (W2-17). The protocol is the stamp's
// (artifacts/stamp/stamp-press.ts); these cases hold the seam's half of it:
//   - a standing record for the entry the scene stands at, sent at once and
//     whole, never `posted: 'me'`;
//   - every press answered with its `stamp` and `seq`: `busy` while it is
//     carried out, then a standing record, `failed` where nothing changed;
//   - published = the tile lit and every lit pool published, put back when
//     the journal's own pool did not go (whatever any other pool did), and
//     published again where another pool went meanwhile; circle = shared
//     with the room, anything wider taken back first and only once the room
//     can take it, and put back when the room refuses; a take is back to
//     only me, the room's share and the published post both; a press for
//     another entry, or by a visitor, does nothing;
//   - the count of others follows from the wall, only above zero, and never
//     counts the participant's own cards;
//   - the standing is told before `stand` answers, so the scene can wait for
//     it before it makes a stage;
//   - the row of the wall lies in the room once the entry is posted, its top
//     card lifts, and its press opens the wall.
// Every means is stood in for (`using`): nothing here reaches a host.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { JOURNAL_ENTRY_MEANING } from '../../../journal/entry/journal-row.js'
import type { WallCard } from '../../../journal/wall/wall-read.js'
import { bandPrint, makerBandStyle } from '../../kit/parts/band/band.js'
import type { PostPressIo, PostPressPublished, PostPressWall, ScenePostPress } from './post-press.js'

const ENTRY = ['cigar-journal', 'padron-1964-2026-12-11-a1b2c3']
const KEY = ENTRY.join('/')
const PRESS = 'journal:stamp:press'
const NEWS = 'journal:stamp:news'

type Bus = typeof import('@hypercomb/core').EffectBus

/** A hive the seam works with: what is lit, the room, the wall, and every call made. */
class Hive {
  lit = false
  /** A lit branch above holds the light: it cannot be put out from here. */
  held = false
  joined = true
  inRoom = false
  /** Whether the journal's own pool goes when every lit pool is published. */
  publishes = true
  /** Whether the other lit pools (another table the tiles feed) go. */
  othersGo = true
  shares = true
  visitor = false
  hasEntry = true
  wall: PostPressWall = { others: 0, pile: null }
  readonly calls: string[] = []

  /** What publishing every lit pool comes to: the pools that went, each with
   *  what it holds now (the journal's row only while the tile is lit). */
  published(): PostPressPublished {
    const pools = [
      ...(this.publishes ? [{ meaning: JOURNAL_ENTRY_MEANING, count: this.lit ? 1 : 0 }] : []),
      ...(this.othersGo ? [{ meaning: 'recipe:card', count: 2 }] : []),
    ]
    return { ok: this.publishes && this.othersGo, pools }
  }

  io(): PostPressIo {
    return {
      visitor: async () => this.visitor,
      lit: async () => this.lit,
      light: async (_route, on) => {
        this.calls.push(on ? 'light' : 'unlight')
        if (!on && this.held) return false
        this.lit = on
        return true
      },
      publish: async () => { this.calls.push(`publish:${this.lit ? 'lit' : 'unlit'}`); return this.published() },
      row: async () => (this.hasEntry ? { ok: true, sig: 'r'.repeat(64), journal: 'j'.repeat(64) } : { ok: false }),
      circle: async () => (this.joined ? { joined: true, room: 'Lounge' } : { joined: false }),
      inCircle: async () => this.inRoom,
      share: async (_route, on) => {
        this.calls.push(on ? 'share' : 'unshare')
        if (this.shares) this.inRoom = on
        return this.shares
      },
      wall: async () => this.wall,
    }
  }
}

let bus: Bus
let seam: ScenePostPress
let hive: Hive
let news: Record<string, unknown>[]
let stop: () => void

beforeEach(async () => {
  vi.resetModules()
  Reflect.deleteProperty(globalThis, '__hypercombEffectBus')
  bus = (await import('@hypercomb/core')).EffectBus
  seam = (await import('./post-press.js')).scenePostPress
  hive = new Hive()
  seam.using(hive.io())
  news = []
  stop = bus.on<Record<string, unknown>>(NEWS, payload => { news.push(payload) })
})

afterEach(() => {
  stop()
  seam.using(null)
  document.body.replaceChildren()
})

const press = (kind: 'open' | 'post' | 'take', reach: 'me' | 'circle' | 'published', seq = 1, entry: string | null = KEY): void => {
  bus.emitTransient(PRESS, { stamp: 'stamp-1', seq, kind, reach, entry })
}

/** The news that answered a press, in order. */
const answers = (seq: number): Record<string, unknown>[] => news.filter(one => one['seq'] === seq)
const standings = (): Record<string, unknown>[] => news.filter(one => 'posted' in one)
const settled = async (seq: number): Promise<Record<string, unknown>> => {
  await vi.waitFor(() => { expect(answers(seq).some(one => 'posted' in one || one['failed'] === true)).toBe(true) }, { timeout: 2000, interval: 2 })
  // Let what it learns afterwards land too.
  await new Promise(resolve => setTimeout(resolve, 10))
  return answers(seq).find(one => 'posted' in one) ?? answers(seq).at(-1)!
}

describe('the press is the stamp\'s', () => {
  it('answers that the stamp\'s "use" is taken here, and nothing else\'s', () => {
    expect(seam.pressed('stamp', 'use')).toBe(true)
    expect(seam.pressed('stamp', 'write')).toBe(false)
    expect(seam.pressed('cigar', 'use')).toBe(false)
  })
})

describe('where the entry stands', () => {
  it('is said at once, whole, when the scene stands at it: nowhere posted is null, never "me"', async () => {
    seam.stand(ENTRY)
    await vi.waitFor(() => { expect(standings()).toHaveLength(1) }, { timeout: 2000, interval: 2 })
    expect(standings()[0]).toEqual({ posted: null, entry: KEY, circle: { joined: true, room: 'Lounge' } })
  })

  it('says a lit entry is published, and is said again for each entry the scene walks to', async () => {
    hive.lit = true
    seam.stand(ENTRY)
    await vi.waitFor(() => { expect(standings()).toHaveLength(1) }, { timeout: 2000, interval: 2 })
    expect(standings()[0]).toMatchObject({ posted: 'published', entry: KEY })
    hive.lit = false
    seam.stand(['cigar-journal', 'another'])
    await vi.waitFor(() => { expect(standings()).toHaveLength(2) }, { timeout: 2000, interval: 2 })
    expect(standings()[1]).toMatchObject({ posted: null, entry: 'cigar-journal/another' })
  })

  it('names no entry where the scene stands at none', async () => {
    seam.stand([])
    await vi.waitFor(() => { expect(standings()).toHaveLength(1) }, { timeout: 2000, interval: 2 })
    expect(standings()[0]).toEqual({ posted: null, entry: null })
  })

  it('answers only once the standing has been told, so a stage made after it never reads another entry\'s', async () => {
    let release!: () => void
    const slow = new Promise<void>(resolve => { release = resolve })
    seam.using({ ...hive.io(), lit: async () => { await slow; return true } })
    let toldFirst = false
    const stood = seam.stand(ENTRY).then(() => { toldFirst = standings().some(one => one['entry'] === KEY) })
    await new Promise(resolve => setTimeout(resolve, 20))
    // Still reading whether the tile is lit: nothing told, and `stand` has not answered.
    expect(standings()).toEqual([])
    release()
    await stood
    expect(toldFirst).toBe(true)
    expect(standings().at(-1)).toMatchObject({ posted: 'published', entry: KEY })
  })

  it('answers even where the standing cannot be read, and never rejects', async () => {
    seam.using({ ...hive.io(), lit: async () => { throw new Error('the store is gone') } })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await expect(seam.stand(ENTRY)).resolves.toBeUndefined()
    warn.mockRestore()
  })
})

describe('the count of others, read from the wall', () => {
  const CIGAR = 'c'.repeat(64)
  const OWN = 'a1'.repeat(32)
  const card = (sig: string, key: string, you = false, journal = sig.replace(/./g, 'f')): WallCard => ({
    sig,
    name: `smoke ${sig.slice(0, 4)}`,
    journal,
    cigar: CIGAR,
    cigarSaid: 'Padrón 1964 Anniversary',
    when: parseInt(sig.slice(0, 4), 16),
    writer: { key, host: 'localhost' },
    nodes: [{ kind: 'domain', id: 'localhost', ...(you ? { you: true } : {}) }],
    hosts: ['localhost'],
  })
  /** This entry's own card: the row the tile offers (`Hive.io().row`). */
  const THIS = card('r'.repeat(64), OWN, false, 'j'.repeat(64))
  let ioc: unknown

  beforeEach(() => {
    ioc = (window as { ioc?: unknown }).ioc
    // The entry document the tile holds names the cigar.
    const store = { getResourceResolvedLocal: async () => ({ arrayBuffer: async () => new ArrayBuffer(0) }) }
    ;(window as { ioc?: unknown }).ioc = { get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined) }
    vi.doMock('../../../journal/entry/journal-document.js', () => ({ parseJournalDocument: async () => ({ ok: true, journal: { cigar: CIGAR } }) }))
    vi.doMock('../../../../pools/pool-sources.js', () => ({
      followedZones: async () => ['localhost'],
      readSourcesOff: async () => [],
      sourcesState: (zones: readonly string[]) => ({ zones }),
    }))
  })

  afterEach(() => {
    vi.doUnmock('../../../journal/entry/journal-document.js')
    vi.doUnmock('../../../../pools/pool-sources.js')
    vi.doUnmock('../../../journal/wall/wall-read.js')
    ;(window as { ioc?: unknown }).ioc = ioc
  })

  /** The count the stamp is told once the card is turned up, the wall holding these cards. */
  async function counted(cards: readonly WallCard[]): Promise<unknown> {
    const read = vi.fn(async () => ({ cards, pools: 0 }))
    vi.doMock('../../../journal/wall/wall-read.js', async original => ({ ...(await original<object>()), readJournalWall: read }))
    // The hive's own reading of the wall, every other means stood in for.
    const { wall: _wall, ...rest } = hive.io()
    seam.using(rest)
    seam.stand(ENTRY)
    press('open', 'me', 1)
    await settled(1)
    await vi.waitFor(() => { expect(read).toHaveBeenCalled() }, { timeout: 5000, interval: 5 })
    await new Promise(resolve => setTimeout(resolve, 30))
    return standings().at(-1)?.['others']
  }

  it('never counts the participant: two smokes of one cigar by one person count nobody', async () => {
    expect(await counted([THIS, card('b'.repeat(64), OWN), card('d'.repeat(64), 'e5'.repeat(32), true)])).toBeUndefined()
  })

  it('lays the entry\'s own card alone in the room where no one else wrote about its cigar, saying it is the first', async () => {
    const read = vi.fn(async () => ({ cards: [], pools: 0 }))
    vi.doMock('../../../journal/wall/wall-read.js', async original => ({ ...(await original<object>()), readJournalWall: read }))
    const { wall: _wall, ...rest } = hive.io()
    seam.using(rest)
    seam.stand(ENTRY)
    const surface = document.createElement('div')
    surface.id = 'hc-journal-scene-host'
    document.body.append(surface)
    seam.offer(surface)
    press('post', 'published', 1)
    await settled(1)
    const row = (): HTMLButtonElement | null => document.querySelector<HTMLButtonElement>('.hc-journal-scene-wall-row')
    await vi.waitFor(() => { expect(row()?.hidden).toBe(false) }, { timeout: 5000, interval: 5 })
    expect(read).toHaveBeenCalled()
    const cards = [...row()!.querySelectorAll('.hc-journal-scene-wall-row-card')]
    expect(cards).toHaveLength(1)
    expect(row()!.querySelector('.hc-band-line')?.textContent).toBe('journal.wall.pile.first')
    // Named in the one shape, never the tile's name: here no day and no cigar words are held, so "An entry".
    expect(cards[0]!.firstChild?.textContent).toBe('journal.wall.card.entry')
  })

  /** The room's row once the entry is published, the wall read as `read` answers. */
  async function laidAlone(read: () => Promise<unknown>): Promise<HTMLButtonElement> {
    const reader = vi.fn(read)
    vi.doMock('../../../journal/wall/wall-read.js', async original => ({ ...(await original<object>()), readJournalWall: reader }))
    const { wall: _wall, ...rest } = hive.io()
    seam.using(rest)
    seam.stand(ENTRY)
    const surface = document.createElement('div')
    surface.id = 'hc-journal-scene-host'
    document.body.append(surface)
    seam.offer(surface)
    press('post', 'published', 1)
    await settled(1)
    const row = (): HTMLButtonElement | null => document.querySelector<HTMLButtonElement>('.hc-journal-scene-wall-row')
    await vi.waitFor(() => { expect(row()?.hidden).toBe(false) }, { timeout: 5000, interval: 5 })
    expect(reader).toHaveBeenCalled()
    return row()!
  }

  it('where the wall could not be read, the entry\'s card lies alone and claims no first', async () => {
    const row = await laidAlone(async () => { throw new Error('no wall') })
    expect(row.querySelectorAll('.hc-journal-scene-wall-row-card')).toHaveLength(1)
    expect(row.querySelector('.hc-band-line')).toBeNull()
    expect(row.getAttribute('aria-label')).not.toContain('journal.wall.pile.first')
  })

  it('where a source did not answer, it claims no first either', async () => {
    const row = await laidAlone(async () => ({ cards: [], pools: 0, unreached: ['localhost'] }))
    expect(row.querySelector('.hc-band-line')).toBeNull()
  })

  it('where the read failed as a whole, it claims no first either', async () => {
    const row = await laidAlone(async () => ({ cards: [], pools: 0, failed: true }))
    expect(row.querySelector('.hc-band-line')).toBeNull()
  })

  it('read in part, the participant\'s own pile says what was read, never that it is the first', async () => {
    const row = await laidAlone(async () => ({ cards: [THIS, card('b'.repeat(64), OWN)], pools: 0, unreached: ['elsewhere.example'] }))
    expect(row.querySelector('.hc-band-line')?.textContent).not.toBe('journal.wall.pile.first')
  })

  it('counts every other writer once', async () => {
    const other = 'b2'.repeat(32), another = 'c3'.repeat(32)
    expect(await counted([
      THIS,
      card('b'.repeat(64), OWN),
      card('d'.repeat(64), 'e5'.repeat(32), true),
      card('1'.repeat(64), other),
      card('2'.repeat(64), other),
      card('3'.repeat(64), another),
    ])).toBe(2)
  })
})

describe('the card turned up ("open")', () => {
  it('is answered with the standing, under its stamp and seq, and the count of others follows only above zero', async () => {
    hive.wall = { others: 2, pile: null }
    seam.stand(ENTRY)
    press('open', 'me', 7)
    const answered = await settled(7)
    expect(answered).toMatchObject({ stamp: 'stamp-1', seq: 7, posted: null, entry: KEY })
    await vi.waitFor(() => { expect(standings().at(-1)).toMatchObject({ others: 2, entry: KEY }) }, { timeout: 2000, interval: 2 })

    hive.wall = { others: 0, pile: null }
    press('open', 'me', 8)
    await settled(8)
    await vi.waitFor(() => { expect(standings().at(-1)).not.toHaveProperty('others') }, { timeout: 2000, interval: 2 })
    // An open press posts nothing.
    expect(hive.calls).toEqual([])
  })
})

describe('a post', () => {
  it('published: lights the tile and publishes, says it is busy first, then that it is published', async () => {
    seam.stand(ENTRY)
    press('post', 'published', 2)
    const answered = await settled(2)
    expect(answers(2)[0]).toEqual({ stamp: 'stamp-1', seq: 2, busy: true })
    expect(answered).toMatchObject({ stamp: 'stamp-1', seq: 2, posted: 'published', entry: KEY })
    expect(answered).not.toHaveProperty('failed')
    expect(hive.calls).toEqual(['light', 'publish:lit'])
  })

  it('published, when nothing could be published: the light is put back and nothing changed', async () => {
    hive.publishes = false
    hive.othersGo = false
    seam.stand(ENTRY)
    press('post', 'published', 3)
    const answered = await settled(3)
    expect(answered).toMatchObject({ seq: 3, posted: null, failed: true })
    expect(hive.calls).toEqual(['light', 'publish:lit', 'unlight'])
    expect(hive.lit).toBe(false)
  })

  it('published, when the journal\'s pool fails but another went: the light is put back and every lit pool published again', async () => {
    hive.publishes = false
    seam.stand(ENTRY)
    press('post', 'published', 3)
    const answered = await settled(3)
    expect(answered).toMatchObject({ seq: 3, posted: null, failed: true })
    // The host is made to hold what the lights say again.
    expect(hive.calls).toEqual(['light', 'publish:lit', 'unlight', 'publish:unlit'])
    expect(hive.lit).toBe(false)
  })

  it('published, when another pool fails but the journal\'s went: posted, and the light stays', async () => {
    hive.othersGo = false
    seam.stand(ENTRY)
    press('post', 'published', 3)
    const answered = await settled(3)
    expect(answered).toMatchObject({ seq: 3, posted: 'published', entry: KEY })
    expect(answered).not.toHaveProperty('failed')
    expect(hive.calls).toEqual(['light', 'publish:lit'])
    expect(hive.lit).toBe(true)
  })

  it('to the circle while published: the wider post is taken back first, then the room is told', async () => {
    hive.lit = true
    seam.stand(ENTRY)
    press('post', 'circle', 4)
    const answered = await settled(4)
    expect(hive.calls).toEqual(['unlight', 'publish:unlit', 'share'])
    expect(answered).toMatchObject({ seq: 4, posted: 'circle', circle: { joined: true, room: 'Lounge' } })
  })

  it('to the circle while published, refused by the room: the published post is put back, and nothing changed', async () => {
    hive.lit = true
    hive.shares = false
    seam.stand(ENTRY)
    press('post', 'circle', 4)
    const answered = await settled(4)
    expect(hive.calls).toEqual(['unlight', 'publish:unlit', 'share', 'light', 'publish:lit'])
    expect(answered).toMatchObject({ seq: 4, posted: 'published', failed: true })
    expect(hive.lit).toBe(true)
  })

  it('to the circle with no room joined: nothing wider is taken back', async () => {
    hive.lit = true
    hive.joined = false
    seam.stand(ENTRY)
    press('post', 'circle', 4)
    expect(await settled(4)).toMatchObject({ seq: 4, posted: 'published', failed: true })
    expect(hive.calls).toEqual([])
  })

  it('to the circle, refused by the room: answered failed, and still posted nowhere', async () => {
    hive.shares = false
    seam.stand(ENTRY)
    press('post', 'circle', 5)
    expect(await settled(5)).toMatchObject({ posted: null, failed: true })
  })

  it('of a tile that holds no entry posts nothing', async () => {
    hive.hasEntry = false
    seam.stand(ENTRY)
    press('post', 'published', 6)
    expect(await settled(6)).toMatchObject({ posted: null, failed: true })
    expect(hive.calls).toEqual([])
  })
})

describe('a take', () => {
  it('from the circle tells the room it is gone', async () => {
    hive.inRoom = true
    seam.stand(ENTRY)
    press('open', 'me', 1)
    await settled(1)
    await vi.waitFor(() => { expect(standings().at(-1)).toMatchObject({ posted: 'circle' }) }, { timeout: 2000, interval: 2 })
    press('take', 'circle', 2)
    expect(await settled(2)).toMatchObject({ posted: null })
    expect(hive.calls).toEqual(['unshare'])
  })

  it('published, held by a lit branch above: nothing changes', async () => {
    hive.lit = true
    hive.held = true
    seam.stand(ENTRY)
    press('take', 'published', 3)
    expect(await settled(3)).toMatchObject({ posted: 'published', failed: true })
    expect(hive.calls).toEqual(['unlight'])
  })

  it('is back to only me: published and in the room at once, both are taken back', async () => {
    hive.lit = true
    hive.inRoom = true
    seam.stand(ENTRY)
    press('take', 'published', 3)
    expect(await settled(3)).toMatchObject({ seq: 3, posted: null })
    expect(hive.calls).toEqual(['unshare', 'unlight', 'publish:unlit'])
    expect(hive.inRoom).toBe(false)
    expect(hive.lit).toBe(false)
  })

  it('to the circle, then published, then only me: posted nowhere at the end', async () => {
    seam.stand(ENTRY)
    press('post', 'circle', 1)
    expect(await settled(1)).toMatchObject({ posted: 'circle' })
    press('post', 'published', 2)
    expect(await settled(2)).toMatchObject({ posted: 'published' })
    // The stamp takes back at the reach it last heard: published.
    press('take', 'published', 3)
    expect(await settled(3)).toMatchObject({ posted: null })
    expect(answers(3).find(one => 'posted' in one)).not.toHaveProperty('failed')
    expect(hive.inRoom).toBe(false)
    expect(hive.lit).toBe(false)
  })

  it('when the published post cannot be taken back, the room\'s share is made again: nothing changed', async () => {
    hive.lit = true
    hive.held = true
    hive.inRoom = true
    seam.stand(ENTRY)
    press('take', 'published', 3)
    expect(await settled(3)).toMatchObject({ posted: 'published', failed: true })
    expect(hive.calls).toEqual(['unshare', 'unlight', 'share'])
    expect(hive.inRoom).toBe(true)
  })

  it('when the journal\'s pool cannot be published without the row, the light is put back and the pools published again', async () => {
    hive.lit = true
    seam.stand(ENTRY)
    hive.publishes = false
    press('take', 'published', 3)
    expect(await settled(3)).toMatchObject({ posted: 'published', failed: true })
    expect(hive.calls).toEqual(['unlight', 'publish:unlit', 'light', 'publish:lit'])
    expect(hive.lit).toBe(true)
  })
})

describe('what is refused', () => {
  it('a press naming another entry: failed, then the standing, and nothing done', async () => {
    seam.stand(ENTRY)
    press('post', 'published', 9, 'cigar-journal/someone-else')
    await vi.waitFor(() => { expect(answers(9)).toContainEqual({ stamp: 'stamp-1', seq: 9, failed: true }) }, { timeout: 2000, interval: 2 })
    await vi.waitFor(() => { expect(standings().length).toBeGreaterThanOrEqual(2) }, { timeout: 2000, interval: 2 })
    expect(hive.calls).toEqual([])
  })

  it('a press that names no entry is taken for the one the scene stands at', async () => {
    seam.stand(ENTRY)
    press('post', 'published', 10, null)
    expect(await settled(10)).toMatchObject({ posted: 'published' })
  })

  it('"me" is never a post', async () => {
    seam.stand(ENTRY)
    press('post', 'me', 11)
    await vi.waitFor(() => { expect(answers(11)).toContainEqual({ stamp: 'stamp-1', seq: 11, failed: true }) }, { timeout: 2000, interval: 2 })
    expect(hive.calls).toEqual([])
  })

  it('a visitor posts nothing', async () => {
    hive.visitor = true
    seam.stand(ENTRY)
    press('post', 'published', 12)
    expect(await settled(12)).toMatchObject({ posted: null, failed: true })
    expect(hive.calls).toEqual([])
  })

  it('a press is never replayed: one said before the scene stood anywhere is not answered', async () => {
    press('post', 'published', 13)
    seam.stand(ENTRY)
    await vi.waitFor(() => { expect(standings()).toHaveLength(1) }, { timeout: 2000, interval: 2 })
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(answers(13)).toEqual([])
    expect(hive.calls).toEqual([])
  })

  it('presses are carried out one at a time, in order', async () => {
    seam.stand(ENTRY)
    press('post', 'published', 14)
    press('take', 'published', 15)
    await settled(15)
    expect(hive.calls).toEqual(['light', 'publish:lit', 'unlight', 'publish:unlit'])
    expect(answers(15).find(one => 'posted' in one)).toMatchObject({ posted: null })
  })
})

describe('a row of the wall in the room', () => {
  const PILE: PostPressWall = {
    others: 1,
    pile: {
      cigar: 'c'.repeat(64),
      label: 'Padrón 1964 Anniversary',
      counts: '2 entries · 2 writers',
      cards: [
        { sig: 'a'.repeat(64), name: 'An evening on the porch', by: 'by Ana' },
        { sig: 'b'.repeat(64), name: 'Mine', by: 'by me' },
      ],
    },
  }

  const host = (): HTMLElement => {
    const made = document.createElement('div')
    made.id = 'hc-journal-scene-host'
    document.body.append(made)
    return made
  }
  const row = (): HTMLButtonElement | null => document.querySelector<HTMLButtonElement>('.hc-journal-scene-wall-row')

  it('lies hidden while the entry is posted nowhere, and asks no host for it', async () => {
    const wall = vi.fn(async () => PILE)
    seam.using({ ...hive.io(), wall })
    seam.stand(ENTRY)
    const away = seam.offer(host())
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(row()?.hidden).toBe(true)
    expect(wall).not.toHaveBeenCalled()
    away()
    expect(row()).toBeNull()
  })

  it('shows the cigar\'s pile once the entry is posted, and its press opens the wall where the scene stands', async () => {
    hive.wall = PILE
    seam.stand(ENTRY)
    seam.offer(host())
    press('post', 'published', 1)
    await settled(1)
    await vi.waitFor(() => { expect(row()?.hidden).toBe(false) }, { timeout: 2000, interval: 2 })
    const shown = row()!
    // The entries' own cards, laid as paper in the one press, the newest last (on top).
    const cards = [...shown.querySelectorAll<HTMLElement>('.hc-journal-scene-wall-row-card')]
    expect(cards.map(one => one.firstChild?.textContent)).toEqual(['Mine', 'An evening on the porch'])
    expect(cards.map(one => [one.tagName, one.classList.contains('hc-journal-card')])).toEqual([['SPAN', true], ['SPAN', true]])
    expect(shown.querySelector('.hc-journal-scene-wall-row-pile')?.getAttribute('aria-hidden')).toBe('true')
    expect(shown.querySelectorAll('button')).toHaveLength(0)
    // Under the cigar's band, as the wall bands it.
    const band = shown.querySelector<HTMLElement>('.hc-journal-scene-wall-row-band')!
    expect(band.classList.contains('hc-band')).toBe(true)
    expect(band.dataset['print']).toBe(bandPrint('Padrón 1964 Anniversary'))
    expect(band.querySelector('.hc-band-name')?.textContent).toBe('Padrón 1964 Anniversary')
    expect(band.querySelector('.hc-band-line')?.textContent).toBe('2 entries · 2 writers')
    expect(shown.getAttribute('aria-label')).toBe('Padrón 1964 Anniversary. 2 entries · 2 writers. An evening on the porch, by Ana')
    expect(shown.type).toBe('button')

    const asked: unknown[] = []
    const off = bus.on('journal:wall', payload => { asked.push(payload) })
    asked.length = 0
    shown.click()
    off()
    expect(asked).toEqual([{ word: 'wall', segments: ENTRY, rest: '', at: expect.any(Number) }])
  })

  it('a lone card says the cigar and the card, and no counts where there are none', async () => {
    hive.lit = true
    hive.wall = { others: 0, pile: { cigar: '', label: 'Unnamed', counts: '', cards: [{ sig: 'a'.repeat(64), name: 'Dec 18, 2026', by: '' }] } }
    seam.stand(ENTRY)
    seam.offer(host())
    await vi.waitFor(() => { expect(row()?.hidden).toBe(false) }, { timeout: 2000, interval: 2 })
    expect(row()!.getAttribute('aria-label')).toBe('Unnamed. Dec 18, 2026')
    expect(row()!.querySelector<HTMLElement>('.hc-journal-scene-wall-row-band')?.dataset['print']).toBe('cream')
    expect(row()!.querySelector('.hc-band-line')).toBeNull()
  })

  it('an entry only shared with the room circle is on no wall: its own card never lies alone', async () => {
    hive.wall = { others: 0, pile: { cigar: 'c'.repeat(64), label: 'Padrón 1964 Anniversary', counts: 'journal.wall.pile.first', cards: [{ sig: 'r'.repeat(64), name: '', by: '' }], alone: true } }
    seam.stand(ENTRY)
    seam.offer(host())
    press('post', 'circle', 1)
    await settled(1)
    expect(standings().at(-1)?.['posted']).toBe('circle')
    await seam.settled()
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(row()?.hidden).toBe(true)
  })

  it('an entry shared with the room circle lays the cigar\'s pile where the wall has one', async () => {
    hive.wall = PILE
    seam.stand(ENTRY)
    seam.offer(host())
    press('post', 'circle', 1)
    await settled(1)
    await vi.waitFor(() => { expect(row()?.hidden).toBe(false) }, { timeout: 2000, interval: 2 })
    expect(row()!.querySelector('.hc-band-line')?.textContent).toBe('2 entries · 2 writers')
  })

  it('under the band each card prints its day; the cigar stays in its words for a reader, and it is paper, never handled alone', async () => {
    const when = Date.UTC(2026, 11, 18, 16) / 1000
    hive.lit = true
    hive.wall = { ...PILE, pile: { ...PILE.pile!, cards: [{ sig: 'a'.repeat(64), name: 'An evening on the porch', when, said: 'Padrón 1964 Anniversary', by: 'by Ana' }] } }
    seam.stand(ENTRY)
    const surface = host()
    seam.offer(surface)
    await vi.waitFor(() => { expect(row()?.hidden).toBe(false) }, { timeout: 2000, interval: 2 })
    const card = row()!.querySelector<HTMLElement>('.hc-journal-scene-wall-row-card')!
    const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(when * 1000))
    expect(card.querySelector('.hc-journal-wall-name-day')?.textContent).toBe(day)
    expect(card.querySelector('.hc-journal-wall-name-said')?.textContent).toBe('Padrón 1964 Anniversary')
    // The whole name is still the card's first words, and the pile's label says it.
    expect(card.firstChild?.textContent).toMatch(/^Padrón 1964 Anniversary.+/)
    expect(row()!.getAttribute('aria-label')).toContain(`${card.firstChild?.textContent}, by Ana`)
    // The name its writer gave it is pencilled under the day.
    expect(card.querySelector('.hc-journal-wall-own')?.textContent).toBe('An evening on the porch')
    // Laid as paper: it neither lifts nor straightens alone under the pointer; the pile is the press.
    expect(card.dataset['laid']).toBe('paper')
    const sheet = surface.querySelector('style[data-journal-sheet="wall-row"]')?.textContent ?? ''
    expect(sheet).toMatch(/\.hc-journal-card\[data-laid="paper"\]:hover\{--hc-turn:[^;]+;--hc-rise:0rem;scale:none;z-index:auto;/)
    expect(sheet).toMatch(/\.hc-journal-wall-name-said\{position:absolute;width:1px;height:1px;[^}]*clip-path:inset\(50%\)/)
    // Small, a card is its day alone: who wrote it and its own name are said in the pile's label.
    expect(sheet).toMatch(/\[data-fit="small"\] \.hc-journal-scene-wall-row-card :is\(\.hc-journal-card-note,\.hc-journal-wall-own\)\{display:none\}/)
  })

  it('shows the pile of an entry the room opens on already posted', async () => {
    hive.lit = true
    hive.wall = PILE
    seam.stand(ENTRY)
    seam.offer(host())
    await vi.waitFor(() => { expect(row()?.hidden).toBe(false) }, { timeout: 2000, interval: 2 })
  })

  it('is drawn in the look\'s roles, lifts only where motion is welcome, and holds no colour of its own', () => {
    const surface = host()
    seam.offer(surface)
    const sheet = surface.querySelector('style[data-journal-sheet="wall-row"]')?.textContent ?? ''
    expect(sheet).toContain('var(--journal-ink-plain)')
    expect(sheet).toContain('prefers-reduced-motion: reduce')
    expect(sheet).toContain('prefers-reduced-motion: no-preference')
    expect(sheet).toContain(':focus-visible')
    // The cards are the kit's, drawn by its sheet: the pile has no card style of its own.
    expect(surface.querySelector('style[data-journal-sheet="card"]')).not.toBeNull()
    expect(sheet).not.toMatch(/-row-card\{[^}]*background/)
    // Every colour is a role of the look (the band's are the band part's): the seam writes none.
    expect(sheet).toContain(makerBandStyle())
    expect(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'post-press.ts'), 'utf8')).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/)
  })

  it('lies in the first corner where it covers nothing to press: whole, else small, else out of sight', async () => {
    const box = (x: number, y: number, width: number, height: number): DOMRect =>
      ({ x, y, left: x, top: y, width, height, right: x + width, bottom: y + height, toJSON: () => ({}) }) as DOMRect
    // Where the pile would lie, at each size and corner, on a 375 by 812 surface.
    const lies: Record<string, DOMRect> = {
      'full bottom-left': box(24, 660, 176, 128), 'full bottom-right': box(175, 660, 176, 128), 'full top-left': box(24, 24, 176, 128),
      'small bottom-left': box(12, 740, 120, 60), 'small bottom-right': box(243, 740, 120, 60), 'small top-left': box(12, 12, 120, 60),
    }
    const where = new Map<Element, DOMRect>()
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const element = this as HTMLElement
      if (element.classList.contains('hc-journal-scene-wall-row')) return lies[`${element.dataset['fit']} ${element.dataset['corner']}`] ?? box(0, 0, 0, 0)
      return where.get(element) ?? box(0, 0, 0, 0)
    })
    try {
      hive.lit = true
      hive.wall = PILE
      const surface = host()
      where.set(surface, box(0, 0, 375, 812))
      const handle = (at: DOMRect, tag = 'button'): HTMLElement => {
        const made = document.createElement(tag)
        surface.append(made)
        where.set(made, at)
        return made
      }
      // An artifact's handle where the pile would lie whole in the bottom left.
      const pen = handle(box(20, 640, 120, 120))
      seam.stand(ENTRY)
      seam.offer(surface)
      await vi.waitFor(() => { expect(row()?.hidden).toBe(false) }, { timeout: 2000, interval: 2 })
      const laid = (): string => `${row()!.dataset['fit']} ${row()!.dataset['corner']}`
      expect(laid()).toBe('full bottom-right')

      // The right is taken too, and the header reads across the top: only the small pile fits, above it.
      handle(box(170, 650, 200, 160))
      handle(box(60, 90, 250, 60), 'h1')
      await vi.waitFor(() => { expect(laid()).toBe('small top-left') }, { timeout: 2000, interval: 2 })
      expect(getComputedStyle(row()!).display).not.toBe('none')

      // Nothing is free: it waits out of sight, and comes back when a corner frees.
      const panel = handle(box(0, 0, 160, 90))
      panel.setAttribute('role', 'dialog')
      await vi.waitFor(() => { expect(row()!.dataset['fit']).toBe('none') }, { timeout: 2000, interval: 2 })
      expect(row()!.hidden).toBe(false)
      // (The whole pile in the bottom left would still meet the handle on the right.)
      where.set(pen, box(20, 300, 60, 60))
      pen.style.left = '20px'
      await vi.waitFor(() => { expect(laid()).toBe('small bottom-left') }, { timeout: 2000, interval: 2 })
    } finally {
      rects.mockRestore()
    }
  })

  it('lifts its top card under the pointer and the focus, each card still lying as it lay', async () => {
    hive.lit = true
    hive.wall = PILE
    const surface = host()
    seam.stand(ENTRY)
    seam.offer(surface)
    await vi.waitFor(() => { expect(row()?.hidden).toBe(false) }, { timeout: 2000, interval: 2 })
    const faces = [...row()!.querySelectorAll<HTMLElement>('.hc-journal-scene-wall-row-card')]
    // How each card lies is the kit's lie, its own custom property, never an
    // inline transform (that would beat the sheet's lift); how far it is
    // fanned is its place in the pile.
    for (const face of faces) {
      expect(face.style.transform).toBe('')
      expect(face.style.getPropertyValue('--hc-lie')).toMatch(/^-?[\d.]+deg$/)
    }
    expect(faces.map(face => face.style.getPropertyValue('--fan'))).toEqual(['1', '0'])
    // The same card lies the same way for every reader.
    const again = (await import('../../kit/parts/lie.js')).lie('a'.repeat(64), (await import('../../kit/parts/lie.js')).LIE.pile)
    expect(faces.at(-1)?.style.getPropertyValue('--hc-lie')).toBe(`${again.turn}deg`)
    // The newest is the top card: laid last.
    expect(faces.at(-1)?.textContent).toContain('An evening on the porch')
    const sheet = surface.querySelector('style[data-journal-sheet="wall-row"]')?.textContent ?? ''
    expect(sheet).toMatch(/-row-card\{[^}]*rotate:calc\(var\(--fan,0\) \* -3deg\)/)
    expect(sheet).toMatch(/@media \(prefers-reduced-motion: no-preference\)\{[^{]*:hover \.hc-journal-scene-wall-row-card:last-child,[^{]*:focus-visible \.hc-journal-scene-wall-row-card:last-child\{--hc-rise:/)
    expect(sheet).not.toContain(':first-child')
  })
})
