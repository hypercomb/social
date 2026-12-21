// revolucionstyle.com/journal/wall/wall-mount.spec.ts
//
// The wall on screen, in step with the domain shelf: a source switched off is
// read no more and shown no more, a node switched off is shown no more, the
// shelf is put up only when the reader asks to choose sources, the wall reads
// as loading (never empty) until its sources are known, a source that did not
// answer is said and read again on request, Hide goes through the pool's own
// Hide list and can be undone, the invitation asks `journal new`, and the bee
// answers each ask once.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { DOMAIN_SHELF_WANTED, SOURCES_CHANGED, SOURCES_COUNTED, SOURCES_NODES, type SourcesState } from '../../../pools/lights-contract.js'
import { sourcesState, sourcesStateOf } from '../../../pools/pool-sources.js'
import type { WallCard, WallRead, WallSources } from './wall-read.js'
import { JOURNAL_WALL_HOST_ID, JournalWallMount } from './wall-mount.js'
import { JOURNAL_WALL_COVERS } from '../../decor/scene/sub-words.js'

const registered: Record<string, unknown> = {}
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { registered[key] = value },
  get: (key: string) => registered[key],
  has: (key: string) => key in registered,
  whenReady: () => undefined,
}
;(globalThis as unknown as { ioc: unknown }).ioc = window.ioc

const sig = (c: string): string => c.repeat(64)
const say = (key: string, params?: Record<string, string | number>): string => (params ? `${key} ${JSON.stringify(params)}` : key)
const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await Promise.resolve(); await new Promise(resolve => setTimeout(resolve, 0)) }

const card = (name: string, zone: string, over: Partial<WallCard> = {}): WallCard => ({
  sig: sig(name[0] as string), name, journal: sig('f'), cigar: sig('c'), writer: { key: sig('1'), host: zone, domain: true },
  nodes: [{ kind: 'domain', id: zone }], hosts: [zone], ...over,
})
const A = card('a-row', 'a.example')
const B = card('b-row', 'b.example')

/** A read that offers A's row from a.example and B's from b.example, and remembers what it was asked. */
const reader = () => {
  const asked: WallSources[] = []
  const read = async (sources: WallSources): Promise<WallRead> => {
    asked.push(sources)
    return { cards: [A, B].filter(one => sources.zones.includes(one.hosts[0] as string)), pools: 0 }
  }
  return { asked, read }
}

let open: JournalWallMount | null = null
afterEach(() => {
  open?.close()
  open = null
  EffectBus.clear()
  document.body.replaceChildren()
})

const mount = (deps: ConstructorParameters<typeof JournalWallMount>[0]): JournalWallMount => {
  open = new JournalWallMount({ say, readOnly: () => false, sources: async () => sourcesState([], [], ''), ...deps })
  return open
}
const shownNames = (wall: JournalWallMount): string[] => wall.shown.map(one => one.name).sort()

describe('a switched-off source does not appear', () => {
  it('a domain switched off is read no more and shown no more', async () => {
    const { asked, read } = reader()
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example', 'b.example'], [], ''))
    const wall = mount({ read })
    wall.open()
    await settle()
    expect(asked.at(-1)?.zones).toEqual(['a.example', 'b.example'])
    expect(shownNames(wall)).toEqual(['a-row', 'b-row'])

    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example', 'b.example'], ['b.example'], ''))
    await settle()
    expect(asked.at(-1)?.zones).toEqual(['a.example'])
    expect(shownNames(wall)).toEqual(['a-row'])
    expect(document.getElementById(JOURNAL_WALL_HOST_ID)?.textContent).not.toContain('b-row')
  })

  it('a node switched off is hidden without a new read', async () => {
    const { asked, read } = reader()
    const guest = sig('3')
    const both = async (sources: WallSources): Promise<WallRead> => {
      await read(sources)
      return { cards: [A, card('guest-row', 'a.example', { nodes: [{ kind: 'participant', id: guest, host: 'a.example' }], writer: { key: guest, host: 'a.example' } })], pools: 0 }
    }
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesStateOf([{ kind: 'domain', id: 'a.example' }], [], [], ''))
    const wall = mount({ read: both })
    wall.open()
    await settle()
    expect(shownNames(wall)).toEqual(['a-row', 'guest-row'])
    const reads = asked.length

    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesStateOf(
      [{ kind: 'domain', id: 'a.example' }], [{ kind: 'participant', id: guest, host: 'a.example' }], [`participant:${guest}`], ''))
    await settle()
    expect(asked.length).toBe(reads)
    expect(shownNames(wall)).toEqual(['a-row'])
  })

  it('with no shelf on this shell, the kept off-list is read and honoured', async () => {
    const { asked, read } = reader()
    const wall = mount({ read, sources: async () => sourcesState(['a.example', 'b.example'], ['b.example'], '') })
    wall.open()
    await settle()
    expect(asked.at(-1)?.zones).toEqual(['a.example'])
    expect(shownNames(wall)).toEqual(['a-row'])
  })
})

describe('the shelf is kept in step', () => {
  it('is not put up by opening the wall, only when the reader asks to choose sources; told the counts and the people; given back on close', async () => {
    const wanted: unknown[] = []
    EffectBus.on(DOMAIN_SHELF_WANTED, value => { wanted.push(value) })
    const { read } = reader()
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example'], [], ''))
    const wall = mount({ read })
    wall.open()
    await settle()
    expect(wanted).toEqual([])
    document.querySelector<HTMLButtonElement>('.hc-journal-wall-sources')?.click()
    expect(wanted).toEqual([{ owner: 'journal-wall', wanted: true }])
    let counted: unknown
    EffectBus.on(SOURCES_COUNTED, value => { counted = value })
    expect(counted).toEqual({ meaning: 'journal:entry', counts: { 'a.example': 1 } })

    wall.close()
    expect(wanted.at(-1)).toEqual({ owner: 'journal-wall', wanted: false })
    let nodes: unknown
    EffectBus.on(SOURCES_NODES, value => { nodes = value })
    expect(nodes).toEqual({ nodes: [] })
    expect(document.getElementById(JOURNAL_WALL_HOST_ID)).toBeNull()
  })

  it('a shell that only reads asks no pool, wants no shelf and offers no Hide', async () => {
    const asked: WallSources[] = []
    const wanted: unknown[] = []
    EffectBus.on(DOMAIN_SHELF_WANTED, value => { wanted.push(value) })
    const wall = mount({ readOnly: () => true, read: async sources => { asked.push(sources); return { cards: [], pools: 0 } } })
    wall.open()
    await settle()
    expect(asked.at(-1)?.posted).toBe(false)
    expect(wanted).toEqual([])
  })
})

describe('the keys stay on the wall while it covers the room (W3-12 F2)', () => {
  const tab = (from: HTMLElement, shiftKey = false): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true })
    from.dispatchEvent(event)
    return event
  }

  it('Tab past the last stop comes round to the first, and Shift+Tab before the first to the last; the room behind is never reached', async () => {
    const room = document.createElement('button')
    room.textContent = 'a thing in the room'
    document.body.append(room)
    const wall = mount({ read: async () => ({ cards: [A, B], pools: 0 }) })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example', 'b.example'], [], ''))
    wall.open()
    await settle()
    const host = document.getElementById(JOURNAL_WALL_HOST_ID)!
    const stops = [...host.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]')]
      .filter(one => one.tabIndex >= 0 && !(one as HTMLButtonElement).disabled && !one.closest('[hidden],[inert],[aria-hidden="true"]'))
    expect(stops.length).toBeGreaterThan(1)
    const first = stops[0]!, last = stops[stops.length - 1]!
    last.focus()
    expect(tab(last).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(first)
    expect(tab(first, true).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(last)
    // Between the ends, Tab is the browser's own.
    if (stops.length > 2) {
      stops[1]!.focus()
      expect(tab(stops[1]!).defaultPrevented).toBe(false)
    }
    // From the wall itself (where it puts the keys when it opens), Shift+Tab goes to its last stop, not the room.
    host.querySelector<HTMLElement>('.hc-journal-wall')!.focus()
    expect(tab(host.querySelector<HTMLElement>('.hc-journal-wall')!, true).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(last)
    expect(document.activeElement).not.toBe(room)
  })

  it('lets Tab go once the wall is down', async () => {
    const wall = mount({ read: async () => ({ cards: [A], pools: 0 }) })
    wall.open()
    await settle()
    const host = document.getElementById(JOURNAL_WALL_HOST_ID)!
    const button = host.querySelector<HTMLElement>('button')!
    wall.close()
    host.append(button)
    expect(tab(button).defaultPrevented).toBe(false)
  })
})

describe('the room stands covered exactly while the wall is up (W3-12F)', () => {
  /** The last word the wall said about covering the room, as a room made now would hear it. */
  const lastCovers = (): boolean | undefined => {
    let said: boolean | undefined
    const off = EffectBus.on<boolean>(JOURNAL_WALL_COVERS, covered => { said = covered })
    off()
    return said
  }

  it('says it covers the room as it goes up, and that it does not as it comes down', async () => {
    const wall = mount({ read: async () => ({ cards: [A], pools: 0 }) })
    wall.open()
    await settle()
    expect(lastCovers()).toBe(true)
    wall.close()
    expect(lastCovers()).toBe(false)
  })

  it('gives the room back, and the keys, even when something on the way down throws', async () => {
    const released: unknown[] = []
    const offRelease = EffectBus.on('keymap:release', payload => { released.push(payload) })
    // The stamp set out on an entry of the participant's own, whose taking down fails.
    const stamp = {
      element: document.createElement('div'), state: 'shut', heard: true,
      face: (): void => undefined, focus: (): void => undefined,
      dispose: (): void => { throw new Error('the stamp would not come down') },
    }
    const wall = mount({
      read: async () => ({ cards: [A], pools: 0 }),
      entry: async () => true,
      post: { stand: async () => undefined },
      stamp: () => stamp as never,
      face: async () => null,
    })
    wall.open(['cigar-journal', 'padron-1964-2026-12-08-0a1b2c'])
    await settle()
    expect(lastCovers()).toBe(true)
    expect(() => wall.close()).toThrow('the stamp would not come down')
    expect(lastCovers()).toBe(false)
    expect(wall.isOpen).toBe(false)
    expect(document.getElementById(JOURNAL_WALL_HOST_ID)).toBeNull()
    expect(released).toHaveLength(1)
    offRelease()
    open = null
  })
})

describe('the wall says what it knows', () => {
  it('reads as loading, never as an empty wall, while the sources are not yet known', async () => {
    const wall = mount({ read: async () => ({ cards: [], pools: 0 }), sources: () => new Promise<SourcesState>(() => undefined) })
    wall.open()
    await settle()
    expect(document.querySelector('.hc-journal-wall-note')).toBeNull()
    expect(document.querySelector('.hc-journal-wall-loading')?.textContent).toBe('journal.wall.loading')
    expect(document.querySelector('.hc-journal-wall')?.getAttribute('aria-busy')).toBe('true')
  })

  it('a source that did not answer is named, the invitation is held back, and Try again reads again', async () => {
    let reads = 0
    const wall = mount({ read: async () => { reads++; return reads === 1 ? { cards: [], pools: 0, unreached: ['b.example'] } : { cards: [A], pools: 0 } } })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example', 'b.example'], [], ''))
    wall.open()
    await settle()
    expect(document.querySelector('.hc-journal-wall-note')).toBeNull()
    expect(document.querySelector('.hc-journal-wall-trouble-text')?.textContent).toBe('journal.wall.error.unreached {"hosts":"b.example"}')
    document.querySelector<HTMLButtonElement>('.hc-journal-wall-retry')?.click()
    await settle()
    expect(reads).toBe(2)
    expect(shownNames(wall)).toEqual(['a-row'])
    expect(document.querySelector('.hc-journal-wall-trouble')?.closest('[hidden]')).not.toBeNull()
  })

  it('a read that fails as a whole says so and invites nothing', async () => {
    const wall = mount({ read: async () => { throw new Error('down') } })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example'], [], ''))
    wall.open()
    await settle()
    expect(document.querySelector('.hc-journal-wall-note')).toBeNull()
    expect(document.querySelector('.hc-journal-wall-trouble-text')?.textContent).toBe('journal.wall.error.failed')
  })

  it('the invitation asks `journal new` on the tile the wall was asked on, and leaves the wall', async () => {
    const asked: unknown[] = []
    EffectBus.on('journal:new', value => { asked.push(value) })
    const wall = mount({ read: async () => ({ cards: [], pools: 1 }) })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example'], [], ''))
    wall.open(['cigars', 'tonight'])
    await settle()
    document.querySelector<HTMLButtonElement>('.hc-journal-wall-write')?.click()
    expect(wall.isOpen).toBe(false)
    expect(asked).toEqual([expect.objectContaining({ word: 'new', segments: ['cigars', 'tonight'], rest: '', at: expect.any(Number) })])
  })
})

describe('a hidden row does not appear', () => {
  it('Hide writes one line of the pool\'s own Hide list, and the row leaves the wall', async () => {
    const posted = card('posted-row', 'lounge.example', {
      nodes: [{ kind: 'participant', id: sig('4') }],
      writer: { key: sig('4'), host: 'lounge.example', typed: 'Cy' },
      posted: { pool: sig('9'), host: 'leader.example', page: 'https://lounge.example', signer: sig('4'), line: sig('8') },
    })
    const hide = vi.fn(async () => ({ ok: true as const, list: { keys: [], pages: [`${sig('4')}:${sig('8')}`] }, sig: sig('7') }))
    const wall = mount({ read: async () => ({ cards: [A, posted], pools: 1 }), hide })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example'], [], ''))
    wall.open()
    await settle()
    expect(shownNames(wall)).toEqual(['a-row', 'posted-row'])

    expect(await wall.hide(posted)).toBe(true)
    expect(hide).toHaveBeenCalledWith({
      host: 'leader.example', pool: sig('9'), page: 'https://lounge.example', hide: true, line: { key: sig('4'), page: sig('8') },
    })
    expect(shownNames(wall)).toEqual(['a-row'])
  })

  it('a Hide just done can be undone: the same line, hide false, and the row is read back', async () => {
    const posted = card('posted-row', 'lounge.example', {
      posted: { pool: sig('9'), host: 'leader.example', page: 'https://lounge.example', signer: sig('4'), line: sig('8') },
    })
    let hidden = false
    const hide = vi.fn(async (input: { hide: boolean }) => { hidden = input.hide; return { ok: true as const, list: { keys: [], pages: [] }, sig: sig('7') } })
    const wall = mount({ read: async () => ({ cards: hidden ? [A] : [A, posted], pools: 1 }), hide })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example'], [], ''))
    wall.open()
    await settle()
    await wall.hide(posted)
    expect(shownNames(wall)).toEqual(['a-row'])
    const undo = document.querySelector<HTMLButtonElement>('.hc-journal-wall-undo')
    expect(undo?.hidden).toBe(false)
    undo?.click()
    await settle()
    expect(hide).toHaveBeenLastCalledWith({
      host: 'leader.example', pool: sig('9'), page: 'https://lounge.example', hide: false, line: { key: sig('4'), page: sig('8') },
    })
    expect(shownNames(wall)).toEqual(['a-row', 'posted-row'])
    expect(document.querySelector('.hc-journal-wall-said')?.textContent).toBe('journal.wall.hide.undone')
    expect(document.querySelector<HTMLButtonElement>('.hc-journal-wall-undo')?.hidden).toBe(true)
  })

  it('a row just hidden lies face down where it lay, counted nowhere, and its own press turns it face up', async () => {
    const posted = card('posted-row', 'lounge.example', {
      posted: { pool: sig('9'), host: 'leader.example', page: 'https://lounge.example', signer: sig('4'), line: sig('8') },
    })
    let hidden = false
    const hide = vi.fn(async (input: { hide: boolean }) => { hidden = input.hide; return { ok: true as const, list: { keys: [], pages: [] }, sig: sig('7') } })
    const wall = mount({ read: async () => ({ cards: hidden ? [A] : [A, posted], pools: 1 }), hide })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example'], [], ''))
    wall.open()
    await settle()
    await wall.hide(posted)
    // Not shown to anyone: only this table keeps it, face down, until the next read.
    expect(shownNames(wall)).toEqual(['a-row'])
    const down = document.querySelector<HTMLElement>(`.hc-journal-wall-card[data-sig="${posted.sig}"]`)
    expect(down?.classList.contains('is-down')).toBe(true)
    expect(down?.querySelector('.hc-journal-wall-stamp')?.textContent).toBe('journal.wall.card.face-down')
    expect(document.querySelector('.hc-journal-wall-total')?.textContent).toBe('journal.wall.count.entries {"count":1}')
    // The press that turns it face up lies on the slip under it.
    down?.parentElement?.querySelector<HTMLButtonElement>('[data-part="face-up"]')?.click()
    await settle()
    expect(hide).toHaveBeenLastCalledWith({
      host: 'leader.example', pool: sig('9'), page: 'https://lounge.example', hide: false, line: { key: sig('4'), page: sig('8') },
    })
    expect(shownNames(wall)).toEqual(['a-row', 'posted-row'])
    expect(document.querySelector('.hc-journal-wall-card.is-down')).toBeNull()
  })

  it('a Hide that fails leaves the row and says why', async () => {
    const posted = card('posted-row', 'lounge.example', {
      posted: { pool: sig('9'), host: 'leader.example', page: 'https://lounge.example', signer: sig('4'), line: sig('8') },
    })
    const wall = mount({ read: async () => ({ cards: [posted], pools: 1 }), hide: async () => ({ ok: false as const, why: 'publish', reason: 'the host refused' }) })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['lounge.example'], [], ''))
    wall.open()
    await settle()
    expect(await wall.hide(posted)).toBe(false)
    expect(shownNames(wall)).toEqual(['posted-row'])
    expect(document.querySelector('.hc-journal-wall-said')?.textContent).toBe('journal.wall.hide.failed {"reason":"the host refused"}')
  })
})

describe('each card shows its cover still, as a published door shows it', () => {
  /** The first bytes of a PNG, and some more: a picture by what it is. */
  const png = (n: number): Uint8Array => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, n, n, n, n])
  const sha = async (bytes: Uint8Array): Promise<string> =>
    [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice().buffer as ArrayBuffer))].map(byte => byte.toString(16).padStart(2, '0')).join('')
  const pictured = (): string[] => [...document.querySelectorAll<HTMLElement>('.hc-journal-wall-face')]
    .map(face => face.style.getPropertyValue('--hc-card-picture')).filter(Boolean)
  let urls = 0
  const revoked: string[] = []
  const made = (URL as unknown as { createObjectURL?: unknown }).createObjectURL
  const gone = (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL
  afterEach(() => {
    ;(URL as unknown as { createObjectURL?: unknown }).createObjectURL = made
    ;(URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL = gone
  })
  const stubUrls = (): void => {
    urls = 0
    revoked.length = 0
    ;(URL as unknown as { createObjectURL: (blob: Blob) => string }).createObjectURL = () => `blob:wall/${++urls}`
    ;(URL as unknown as { revokeObjectURL: (url: string) => void }).revokeObjectURL = (url: string) => { revoked.push(url) }
  }

  it('a row with a cover gets its still in its window, from this device first, and lets it go when the wall comes down', async () => {
    stubUrls()
    const still = png(7)
    const cover = await sha(still)
    const local = vi.fn(async (asked: string) => (asked === cover ? still : null))
    const hosts = vi.fn(async () => null)
    const wall = mount({ read: async () => ({ cards: [card('c-row', 'a.example', { cover })], pools: 0 }), covers: { local, cover: hosts } })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example'], [], ''))
    wall.open()
    for (let i = 0; i < 100 && !pictured().length; i++) await settle()
    expect(pictured()).toEqual(['url("blob:wall/1")'])
    expect(local).toHaveBeenCalledWith(cover)
    // Held here, so no host was asked for it.
    expect(hosts).not.toHaveBeenCalled()
    wall.close()
    expect(revoked).toEqual(['blob:wall/1'])
  })

  it('a still this device does not hold is asked of the hosts that offered the row; one that never comes leaves the card as words', async () => {
    stubUrls()
    const still = png(8)
    const cover = await sha(still)
    const missing = sig('9')
    const hosts = vi.fn(async (_host: string, asked: string) => (asked === cover ? still : null))
    const wall = mount({
      read: async () => ({ cards: [card('d-row', 'a.example', { cover }), card('e-row', 'a.example', { cover: missing })], pools: 0 }),
      covers: { local: async () => null, cover: hosts },
    })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, sourcesState(['a.example'], [], ''))
    wall.open()
    for (let i = 0; i < 100 && (!pictured().length || !document.querySelector('.hc-journal-wall-place.is-words')); i++) await settle()
    expect(pictured()).toEqual(['url("blob:wall/1")'])
    expect(hosts.mock.calls.some(([host, asked]) => host === 'a.example' && asked === cover)).toBe(true)
    expect(document.querySelector<HTMLElement>(`.hc-journal-wall-place.is-words`)?.dataset['sig']).toBe(sig('e'))
  })
})

describe('the bee', () => {
  it('sleeps until `journal:wall`, and answers each ask once', async () => {
    const { JournalWallDrone } = await import('./journal-wall.drone.js')
    const drone = registered['@revolucionstyle.com/JournalWallDrone'] as InstanceType<typeof JournalWallDrone>
    expect(drone).toBeInstanceOf(JournalWallDrone)
    expect(drone.wakesOn).toEqual(['journal:wall'])
    const opened = vi.fn()
    drone.wall = { open: opened } as unknown as JournalWallMount
    EffectBus.emit('journal:wall', { word: 'wall', segments: [], rest: '', at: 101 })
    EffectBus.emit('journal:wall', { word: 'wall', segments: [], rest: '', at: 101 })
    // A later subscriber hears the replay of an ask already answered: nothing happens again.
    EffectBus.on('journal:wall', () => undefined)
    EffectBus.emit('journal:wall', { word: 'wall', segments: [], rest: '', at: 102 })
    expect(opened).toHaveBeenCalledTimes(2)
    // The tile it was asked on goes with it.
    EffectBus.emit('journal:wall', { word: 'wall', segments: ['a', 'b'], rest: '', at: 103 })
    expect(opened).toHaveBeenLastCalledWith(['a', 'b'])
  })
})
