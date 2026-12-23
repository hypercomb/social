// revolucionstyle.com/journal/wall/wall-flavour.spec.ts
//
// THE WHEEL AS THE WALL'S FLAVOUR FILTER, AND ITS TAGS AS THE WALL'S CHIPS (W3-R16).
//
// What is proved here, in jsdom:
//   - an entry's flavours are read from its document, under the wheel's word
//     however it was spelled, each once by the wheel's key (`flavoursOf`);
//   - the wall shows only what tasted of EVERY flavour chosen on the wheel,
//     an id and the words it reads as being one flavour; the search finds a
//     flavour by its words;
//   - a card's back wears what it tasted of as the wheel's own tags;
//   - the head offers the wheel, small, only where a wheel is there; the
//     flavours it holds lie under the head as its tags, each pressed to take
//     it out; nothing shown under the filter says so and invites no entry;
//   - the mount opens the ONE wheel through the shared hold, rising from the
//     press, filters as it is turned, and lets it go when the wall comes down.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EffectBus } from '@hypercomb/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sourcesState } from '../../../pools/pool-sources.js'
import type { FlavourWheelAsk } from '../../wheel/flavour-wheel-hold.js'
import { flavourOf } from '../../wheel/flavor-data.js'
import { flavoursOf, wallGroups, wallShown, type WallCard } from './wall-read.js'
import { JOURNAL_WALL_STYLE_ID, WALL_CSS } from './wall-table.js'
import { journalWall } from './wall-view.js'
import { JournalWallMount } from './wall-mount.js'

const here = dirname(fileURLToPath(import.meta.url))
const ENGLISH = (JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as { en: Record<string, string> }).en
const say = (key: string, params?: Record<string, string | number>): string => {
  const count = params?.['count']
  const text = (typeof count === 'number' && ENGLISH[`${key}.${count === 1 ? 'one' : 'other'}`]) || ENGLISH[key] || key
  return text.replace(/\{(\w+)\}/g, (hole, name: string) => (params && name in params ? String(params[name]) : hole))
}
const sig = (c: string): string => c.repeat(64)
const card = (over: Partial<WallCard> = {}): WallCard => ({
  sig: sig('a'), name: 'By the window', journal: sig('b'), cigar: sig('c'), cigarSaid: 'Padrón 1964 Torpedo', when: 1_800_000_000,
  writer: { key: sig('1'), host: 'a.example', name: 'Ana' }, nodes: [{ kind: 'domain', id: 'a.example' }], hosts: ['a.example'],
  ...over,
})
const CEDAR = card({ sig: sig('a'), name: 'cedar night', flavours: ['cedar', 'leather'] })
const PEPPER = card({ sig: sig('d'), name: 'pepper night', flavours: ['Black Pepper', 'cedar'] })
const PLAIN = card({ sig: sig('e'), name: 'plain night' })

afterEach(() => {
  document.body.replaceChildren()
  document.getElementById(JOURNAL_WALL_STYLE_ID)?.remove()
})

describe('what an entry tasted of', () => {
  it('is read under the wheel\'s word however it was spelled, each flavour once, in its order', () => {
    expect(flavoursOf({ moment: ['evening'], Flavour: ['cedar', 'Cedar', 'black-pepper'], strength: ['full'] })).toEqual(['cedar', 'black-pepper'])
    expect(flavoursOf({ flavour: ['Black Pepper', 'black-pepper', 'smoked plum'] })).toEqual(['Black Pepper', 'smoked plum'])
    expect(flavoursOf(undefined)).toEqual([])
  })

  it('filters the wall to what tasted of every flavour chosen, an id and its words being one flavour', () => {
    const cards = [CEDAR, PEPPER, PLAIN]
    expect(wallShown(cards).map(one => one.name)).toEqual(['cedar night', 'pepper night', 'plain night'])
    expect(wallShown(cards, { flavours: ['cedar'] }).map(one => one.name)).toEqual(['cedar night', 'pepper night'])
    expect(wallShown(cards, { flavours: ['black-pepper', 'Cedar'] }).map(one => one.name)).toEqual(['pepper night'])
    expect(wallShown(cards, { flavours: ['oak'] })).toEqual([])
    // The search finds a flavour by its words, in the reader's language.
    expect(wallShown(cards, { query: flavourOf('leather').label }).map(one => one.name)).toEqual(['cedar night'])
  })
})

describe('the wall\'s flavour tags and its filter', () => {
  const mounted = (actions: Partial<Parameters<typeof journalWall>[0]> = {}) => {
    const view = journalWall({ close: () => undefined, ...actions }, say)
    document.body.append(view.element)
    return view
  }

  it('writes what a card tasted of on its back, as the wheel\'s own tags, and nothing on a card that tasted of nothing', () => {
    const view = mounted()
    view.update({ groups: wallGroups([CEDAR, PLAIN]), loading: false, unsourced: false })
    const backs = [...view.element.querySelectorAll<HTMLElement>('.hc-journal-wall-card')]
    const tagged = backs.find(one => one.dataset['sig'] === CEDAR.sig)!
    const tags = [...tagged.querySelectorAll<HTMLElement>('.hc-journal-wall-back-flavours .hc-flavour-tag')]
    expect(tags.map(tag => tag.dataset['flavour'])).toEqual(['cedar', 'leather'])
    expect(tags.every(tag => tag.classList.contains('hc-journal-tag') && tag.tagName === 'SPAN')).toBe(true)
    expect(tags.map(tag => tag.textContent)).toEqual([flavourOf('cedar').label, flavourOf('leather').label])
    expect(backs.find(one => one.dataset['sig'] === PLAIN.sig)!.querySelector('.hc-journal-wall-back-flavours')).toBeNull()
  })

  it('offers the wheel, small, only where a wheel is there, and lays the flavours it holds under the head, each pressed to take it out', () => {
    const flavour = vi.fn()
    const unflavour = vi.fn()
    const view = mounted({ flavour, unflavour })
    const mark = view.element.querySelector<HTMLButtonElement>('[data-part="flavour"]')!
    view.update({ groups: wallGroups([CEDAR]), loading: false, unsourced: false })
    expect(mark.hidden).toBe(true)
    view.update({ groups: wallGroups([CEDAR]), loading: false, unsourced: false, flavourable: true })
    expect(mark.hidden).toBe(false)
    expect(mark.textContent).toBe(ENGLISH['journal.wall.flavour.filter'])
    expect(mark.querySelector('.hc-flavour-wheel-mark')).not.toBeNull()
    expect(mark.getAttribute('aria-haspopup')).toBe('dialog')
    // The small wheel lies on the head card's foot beside its tally, never a
    // bordered button in the head's row of marks (Sources and Close keep theirs).
    expect(mark.closest('.hc-journal-wall-heading')).not.toBeNull()
    expect(mark.closest('.hc-journal-wall-marks')).toBeNull()
    expect(mark.classList.contains('hc-journal-wall-mark')).toBe(false)
    expect(mark.parentElement!.querySelector('.hc-journal-wall-total')).not.toBeNull()
    // Its disc is a thing to take hold of: at least the touch minimum, unboxed, leaning toward the pointer.
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-taste\{--hc-flavour-mark:3rem;[^}]*min-width:2\.75rem;min-height:2\.75rem;[^}]*border:0;[^}]*background:transparent;/)
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-taste:focus-visible\{[^}]*outline/)
    expect(WALL_CSS).toMatch(/prefers-reduced-motion:reduce\)\{[\s\S]*\.hc-journal-wall-taste>\.hc-flavour-wheel-mark[^{]*\{transform:none;transition:none;\}/)
    const disc = mark.querySelector<HTMLElement>('.hc-flavour-wheel-mark')!
    disc.getBoundingClientRect = () => ({ left: 0, top: 0, width: 48, height: 48, right: 48, bottom: 48, x: 0, y: 0, toJSON: () => ({}) })
    mark.dispatchEvent(Object.assign(new MouseEvent('pointermove', { bubbles: true, clientX: 48, clientY: 0 }), { pointerType: 'mouse' }))
    expect(parseFloat(disc.style.getPropertyValue('--tilt-y'))).toBeGreaterThan(0)
    expect(parseFloat(disc.style.getPropertyValue('--tilt-x'))).toBeGreaterThan(0)
    mark.dispatchEvent(new MouseEvent('pointerleave'))
    expect(disc.style.getPropertyValue('--tilt-y')).toBe('')
    mark.click()
    expect(flavour).toHaveBeenCalledWith(mark)
    const tasting = view.element.querySelector<HTMLElement>('.hc-journal-wall-tasting')!
    expect(tasting.hidden).toBe(true)
    view.update({ groups: wallGroups([CEDAR, PEPPER]), loading: false, unsourced: false, flavourable: true, flavours: ['cedar'] })
    expect(tasting.hidden).toBe(false)
    expect(tasting.querySelector('.hc-journal-wall-tasted')!.textContent).toBe(say('journal.wall.flavour.tasted', { flavours: flavourOf('cedar').label }))
    const chosen = tasting.querySelector<HTMLButtonElement>('button.hc-flavour-tag')!
    expect(chosen.dataset['chosen']).toBe('true')
    expect(chosen.getAttribute('aria-label')).toBe(say('journal.wall.flavour.off', { value: flavourOf('cedar').label }))
    chosen.click()
    expect(unflavour).toHaveBeenCalledWith('cedar')
  })

  it('says which flavours found nothing, and invites no entry under the filter', () => {
    const view = mounted({ write: () => undefined, flavour: () => undefined })
    view.update({ groups: [], loading: false, unsourced: false, flavourable: true, flavours: ['oak'] })
    const note = view.element.querySelector<HTMLElement>('.hc-journal-wall-note')!
    expect(note.querySelector('.hc-journal-wall-note-title')!.textContent).toBe(ENGLISH['journal.wall.flavour.none.title'])
    expect(note.querySelector('.hc-journal-wall-note-body')!.textContent).toBe(say('journal.wall.flavour.none', { flavours: flavourOf('oak').label }))
    expect(note.querySelector('[data-part="write"]')).toBeNull()
  })
})

describe('the wall mount holds the one wheel as its filter', () => {
  let open: JournalWallMount | null = null
  afterEach(() => { open?.close(); open = null; EffectBus.clear() })

  it('opens the wheel through the shared hold, rising from the press, shows what tasted of what it holds as it turns, and lets it go when the wall comes down', async () => {
    const asks: FlavourWheelAsk[] = []
    const close = vi.fn()
    open = new JournalWallMount({
      say, readOnly: () => true, sources: async () => sourcesState(['a.example'], [], ''),
      read: async () => ({ cards: [CEDAR, PEPPER, PLAIN], pools: 0 }),
      wheelHere: () => true,
      wheel: ask => { asks.push(ask); return { close } },
    })
    open.open()
    for (let i = 0; i < 8; i++) await new Promise(resolve => setTimeout(resolve, 0))
    expect(open.shown).toHaveLength(3)
    const mark = document.querySelector<HTMLButtonElement>('[data-part="flavour"]')!
    expect(mark.hidden).toBe(false)
    mark.click()
    expect(asks).toHaveLength(1)
    expect(asks[0]!.chosen).toEqual([])
    expect(asks[0]!.from).toBeTruthy()
    asks[0]!.changed(['cedar'])
    expect(open.shown.map(one => one.name)).toEqual(['cedar night', 'pepper night'])
    asks[0]!.changed(['cedar', 'leather'])
    expect(open.shown.map(one => one.name)).toEqual(['cedar night'])
    expect(open.flavours).toEqual(['cedar', 'leather'])
    // The wheel set down: the filter stays, its tags under the head.
    asks[0]!.away?.()
    expect([...document.querySelectorAll<HTMLElement>('.hc-journal-wall-tasting .hc-flavour-tag')].map(tag => tag.dataset['flavour'])).toEqual(['cedar', 'leather'])
    // Opened again, on what the filter holds.
    mark.click()
    expect(asks[1]!.chosen).toEqual(['cedar', 'leather'])
    open.unflavour('Leather')
    expect(open.flavours).toEqual(['cedar'])
    open.close()
    open = null
    expect(close).toHaveBeenCalled()
  })
})
