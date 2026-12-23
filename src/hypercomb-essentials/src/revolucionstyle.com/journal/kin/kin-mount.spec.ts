// revolucionstyle.com/journal/kin/kin-mount.spec.ts
//
// Your kind on screen: the case reads the wall it is handed (or reads it as
// the wall does), works out kindred and pairings here, and draws them as
// cards and tags; a count is said only above zero; nothing to show says why;
// a card turns over to say what you share and Escape turns it back before it
// puts the case away; a drink pressed names the other cigars people smoked
// with it; the case holds the keys while it is up; the bee answers each ask
// once; and the board's sheet holds no colour of its own.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import type { WallCard, WallRead } from '../wall/wall-read.js'
import { forgetKinDocuments } from './kin-entries.js'
import { JOURNAL_KIN_EFFECT, JOURNAL_KIN_HOST_ID, JOURNAL_KIN_OWNER, JournalKinMount, askKin, type KinMountDeps } from './kin-mount.js'
import { KIN_CLASS, KIN_CSS } from './kin-view.js'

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

const PADRON = sig('c'), OPUS = sig('d')
const card = (c: string, over: Partial<WallCard> & { aspects?: Record<string, string[]> }): WallCard => ({
  sig: sig(c), name: `row-${c}`, journal: sig('f'), cigar: PADRON, writer: { key: `key-${c}`, host: 'a.example' },
  nodes: [{ kind: 'domain', id: 'a.example' }], hosts: ['a.example'], ...over,
} as WallCard)

const WALL: WallCard[] = [
  card('1', { writer: { key: 'me', host: 'mine.example' }, nodes: [{ kind: 'participant', id: 'me', you: true }], aspects: { flavour: ['cedar'], moment: ['evening'] } }),
  card('2', { writer: { key: 'ana', host: 'a.example', name: 'Ana' }, aspects: { flavour: ['cedar', 'leather'], pairing: ['rum'] } }),
  card('3', { writer: { key: 'ana', host: 'a.example', name: 'Ana' }, cigar: OPUS, aspects: { pairing: ['Rum'] } }),
  card('4', { writer: { key: 'ben', host: 'b.example', typed: 'Ben' }, cigar: OPUS, aspects: { moment: ['evening'], pairing: ['rum', 'tea'] } }),
]

let open: JournalKinMount | null = null
afterEach(() => {
  open?.close()
  open = null
  forgetKinDocuments()
  EffectBus.clear()
  document.body.replaceChildren()
})

const mount = (deps: KinMountDeps = {}): JournalKinMount => {
  open = new JournalKinMount({ say, readOnly: () => false, numbers: async () => null, documents: { local: async () => null, atom: async () => null }, ...deps })
  return open
}
const host = (): HTMLElement => document.getElementById(JOURNAL_KIN_HOST_ID)!
const text = (): string => host().textContent ?? ''

describe('the case, over the wall', () => {
  it('works out the people from the cards it is handed, and never you', async () => {
    const kin = mount()
    kin.open({ cards: WALL, place: 'wall' })
    await settle()
    expect(kin.kindred.map(one => one.key)).toEqual(['ana', 'ben'])
    const cards = host().querySelectorAll('[data-kin]')
    expect([...cards].map(one => one.getAttribute('data-kin'))).toEqual(['ana', 'ben'])
    expect(text()).toContain('Ana')
    expect(text()).toContain('journal.kin.person.typed {"name":"Ben"}')
    expect(text()).toContain('journal.kin.count {"count":2}')
    expect(text()).not.toContain('mine.example')
  })

  it('counts everyone who shares your smokes, and deals only the first few', async () => {
    const many = Array.from({ length: 11 }, (_, at) => card(`k${at}`, { sig: sig(String.fromCharCode(103 + at)), writer: { key: `kin-${at}`, host: 'a.example' }, aspects: { flavour: ['cedar'] } }))
    const kin = mount()
    kin.open({ cards: [WALL[0]!, ...many], place: 'wall' })
    await settle()
    expect(kin.kindred.length).toBe(11)
    expect(host().querySelectorAll('[data-kin]').length).toBe(8)
    expect(text()).toContain('journal.kin.count {"count":11}')
  })

  it('keeps the writer of a row your host only carries as kin, and adds nothing of theirs to your side', async () => {
    const carried = card('7', {
      writer: { key: 'cleo', host: 'c.example', domain: true },
      hosts: ['c.example', 'mine.example'],
      nodes: [{ kind: 'domain', id: 'c.example' }, { kind: 'domain', id: 'mine.example', you: true }],
      cigar: OPUS, aspects: { flavour: ['cedar'] },
    })
    // Dan shares only the carried row's cigar: kin only if that row were wrongly yours.
    const dan = card('8', { writer: { key: 'dan', host: 'd.example' }, cigar: OPUS, aspects: {} })
    const kin = mount()
    kin.open({ cards: [WALL[0]!, carried, dan], place: 'wall' })
    await settle()
    expect(kin.kindred.map(one => one.key)).toEqual(['cleo'])
  })

  it('reads the wall itself when no cards are handed in, from the sources that are on', async () => {
    const read = vi.fn(async (): Promise<WallRead> => ({ cards: WALL, pools: 0 }))
    const kin = mount({ read, sources: async () => ({ zones: ['a.example'], all: ['a.example'], query: '' }) })
    kin.open({})
    await settle()
    expect(read).toHaveBeenCalledTimes(1)
    expect((read.mock.calls[0] as unknown as [{ zones: string[] }])[0].zones).toEqual(['a.example'])
    expect(kin.kindred.length).toBe(2)
  })

  it('says the wall could not be read, and reads it again on "Try again"', async () => {
    let fail = true
    const read = vi.fn(async (): Promise<WallRead> => (fail ? { cards: [], pools: 0, failed: true } : { cards: WALL, pools: 0 }))
    const kin = mount({ read, sources: async () => ({ zones: ['a.example'], all: ['a.example'], query: '' }) })
    kin.open({})
    await settle()
    expect(text()).toContain('journal.kin.failed')
    expect(text()).not.toContain('journal.kin.count')
    fail = false
    const again = [...host().querySelectorAll('button')].find(one => one.textContent?.includes('journal.kin.retry'))!
    again.click()
    await settle()
    expect(read).toHaveBeenCalledTimes(2)
    expect(kin.kindred.length).toBe(2)
  })

  it('says why when there is nothing to show: nothing of yours yet, or nobody shares it yet, and never a zero', async () => {
    const strangers = WALL.slice(1)
    const kin = mount()
    kin.open({ cards: strangers, place: 'wall' })
    await settle()
    expect(text()).toContain('journal.kin.unknown.title')
    expect(text()).not.toMatch(/"count":0/)
    kin.close()
    const lonely = mount()
    lonely.open({ cards: [WALL[0]!, card('9', { cigar: sig('e'), writer: { key: 'zed', host: 'z.example' }, aspects: { flavour: ['hay'] } })], place: 'wall' })
    await settle()
    expect(text()).toContain('journal.kin.none.title')
    expect(text()).not.toContain('journal.kin.count')
  })

  it('takes your side from your numbers too, off the room', async () => {
    const numbers = vi.fn(async () => ({ cigars: [{ cigar: OPUS }], aspects: [] }))
    const kin = mount({ numbers })
    kin.open({ cards: WALL.slice(1), segments: ['journal'], place: 'wall' })
    await settle()
    expect(numbers).toHaveBeenCalledWith(['journal'])
    expect(kin.kindred.map(one => one.key).sort()).toEqual(['ana', 'ben'])
  })
})

describe('handled, not filled in', () => {
  it('a card turns over to say what you share; Escape turns it back, then puts the case away and gives the keys back', async () => {
    const held: string[] = []
    EffectBus.on<{ reason: string }>('keymap:hold', one => held.push(`hold ${one.reason}`))
    EffectBus.on<{ reason: string }>('keymap:release', one => held.push(`release ${one.reason}`))
    const before = document.createElement('button')
    document.body.appendChild(before)
    before.focus()
    const kin = mount()
    kin.open({ cards: WALL, place: 'wall' })
    await settle()
    const ana = kin.board!.cards.get('ana')!
    // At rest it says it turns, in words and to a screen reader.
    expect(ana.face.textContent).toContain('journal.kin.person.turn')
    expect(ana.face.getAttribute('aria-expanded')).toBe('false')
    ana.face.click()
    expect(ana.turned).toBe(true)
    expect(ana.face.getAttribute('aria-expanded')).toBe('true')
    expect(ana.back!.textContent).toContain('journal.kin.person.shared')
    expect(ana.back!.textContent).toContain('journal.kin.person.entries {"count":2}')
    expect(ana.back!.textContent).toContain('journal.kin.person.turn-back')
    const ben = kin.board!.cards.get('ben')!
    ben.face.click()
    expect(ana.turned).toBe(false)
    expect(ana.face.getAttribute('aria-expanded')).toBe('false')
    const root = host().querySelector(`.${KIN_CLASS}`)!
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(ben.turned).toBe(false)
    expect(kin.isOpen).toBe(true)
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(kin.isOpen).toBe(false)
    expect(document.getElementById(JOURNAL_KIN_HOST_ID)).toBeNull()
    expect(held).toEqual([`hold ${JOURNAL_KIN_OWNER}`, `release ${JOURNAL_KIN_OWNER}`])
    expect(document.activeElement).toBe(before)
  })

  it('lays the pairings under each cigar, and a drink pressed names the other cigars smoked with it', async () => {
    const kin = mount()
    kin.open({ cards: WALL, place: 'wall' })
    await settle()
    expect(kin.pairings.map(one => one.cigar).sort()).toEqual([OPUS, PADRON].sort())
    const rum = host().querySelector<HTMLElement>(`[data-pairing="rum"]`)!
    expect(rum.textContent).toContain('journal.kin.pairing.people')
    rum.click()
    expect(rum.getAttribute('aria-expanded')).toBe('true')
    expect(text()).toContain('journal.kin.pairing.also')
    rum.click()
    expect(rum.getAttribute('aria-expanded')).toBe('false')
  })
})

describe('in the room', () => {
  it('your side is the smoke in hand, and the pairings are its cigar\'s', async () => {
    const kin = mount()
    kin.open({ cards: WALL, place: 'room', cigar: OPUS, aspects: { moment: ['evening'] } })
    await settle()
    expect(kin.kindred.map(one => one.key)).toContain('ben')
    expect(kin.pairings.map(one => one.cigar)).toEqual([OPUS])
    expect(text()).toContain('journal.kin.lead.room')
    // In the room the count is about this smoke, and the veil is the room's lighter one.
    expect(text()).toContain('journal.kin.count.room {"count":')
    expect(host().querySelector(`.${KIN_CLASS}`)!.getAttribute('data-place')).toBe('room')
  })
})

describe('the bee', () => {
  it('answers each ask once', async () => {
    await import('./journal-kin.drone.js')
    const drone = registered['@revolucionstyle.com/JournalKinDrone'] as { kin: JournalKinMount }
    const opened = vi.fn()
    drone.kin = { open: opened } as unknown as JournalKinMount
    askKin({ cards: [], place: 'wall' })
    expect(opened).toHaveBeenCalledTimes(1)
    EffectBus.emit(JOURNAL_KIN_EFFECT, { at: 7, cards: [] })
    EffectBus.emit(JOURNAL_KIN_EFFECT, { at: 7, cards: [] })
    expect(opened.mock.calls.filter(call => (call[0] as { at: number }).at === 7)).toHaveLength(1)
  })
})

describe('the look', () => {
  it('holds no colour of its own: every colour is a role or a recipe of the look', () => {
    // The sheet is built only of the look's roles and recipes (decor/look/), which carry their own fallbacks;
    // the board's own source spells no colour at all.
    for (const file of ['kin-view.ts', 'kin-mount.ts']) {
      const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), file), 'utf8')
      expect(source, file).not.toMatch(/#[0-9a-f]{3,8}\b/i)
      expect(source, file).not.toMatch(/\b(?:rgb|hsl)a?\(/i)
      expect(source, file).not.toMatch(/\b(?:white|black|red|gold|transparent)\b/)
    }
    expect(KIN_CSS).toContain('var(--journal-plate')
  })
})
