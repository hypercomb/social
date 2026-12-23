// revolucionstyle.com/journal/wall/wall-view.spec.ts
//
// The wall as it is drawn: a table of the entries' own cards (the kit's card,
// W3-R12) that turn over; every card named in one shape, never a tile's
// machine name; counts only above zero; an invitation to be the first with
// one press when it is empty, and none while a source did not answer; Hide
// only on the slip under a turned row of the reader's own pool, saying what it
// does, with Undo after; focus never lost on a redraw; Escape turns a card
// back before it leaves the table; and no colour that is not a role of the
// look.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bandPrint, makerBandStyle } from '../../decor/kit/parts/band/band.js'
import type { WallCard, WallGroup } from './wall-read.js'
import {
  ENTRY_CARD_CSS, entryCard, entryCardName, entryCigar, entryOwnName, entryPaper, forTheEye, isDayName, isMachineName,
  wallCountWords, wallDay, wallLie, wallWriterWords,
} from './wall-card.js'
import { JOURNAL_WALL_STYLE_ID, WALL_CSS } from './wall-table.js'
import { WALL_WORDS, journalWall } from './wall-view.js'

const here = dirname(fileURLToPath(import.meta.url))
const ENGLISH = (JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as { en: Record<string, string> }).en

/** The fragment's English, plurals and holes as the language service fills them. */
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
const group = (cards: readonly WallCard[], over: Partial<WallGroup> = {}): WallGroup => ({
  cigar: sig('c'), label: 'Padrón 1964 Torpedo', cards, writers: new Set(cards.map(one => one.writer.key)).size, hosts: 1, ...over,
})

afterEach(() => { document.body.replaceChildren(); document.getElementById(JOURNAL_WALL_STYLE_ID)?.remove() })

const mounted = (actions: Parameters<typeof journalWall>[0] = { close: () => undefined }) => {
  const view = journalWall(actions, say)
  document.body.append(view.element)
  return view
}
const text = (root: HTMLElement, selector: string): string[] => [...root.querySelectorAll(selector)].map(node => node.textContent ?? '')
/** What each card's face is named: the words printed first on it. */
const names = (root: HTMLElement): string[] => [...root.querySelectorAll('.hc-journal-wall-face')].map(face => face.firstChild?.textContent ?? '')
/** The name the fixture's card is printed with: its cigar and its day, in one shape. */
const PRINTED = entryCardName(say, card(), 'Padrón 1964 Torpedo')

describe('counts are said only above zero', () => {
  it('a count of zero is no words at all', () => {
    expect(wallCountWords(say, 'journal.wall.count.entries', 0)).toBe('')
    expect(wallCountWords(say, 'journal.wall.count.entries', Number.NaN)).toBe('')
    expect(wallCountWords(say, 'journal.wall.count.entries', 1)).toBe('1 entry')
    expect(wallCountWords(say, 'journal.wall.count.writers', 3)).toBe('3 writers')
  })

  it('a group says its entries and its writers; the head says the total', () => {
    const view = mounted()
    view.update({ groups: [group([card(), card({ sig: sig('d'), writer: { key: sig('2'), host: 'b.example', name: 'Ben' } })])], loading: false, unsourced: false })
    expect(text(view.element, '.hc-journal-wall-counts')).toEqual(['2 entries · 2 writers'])
    expect(text(view.element, '.hc-journal-wall-total')).toEqual(['2 entries'])
    expect(text(view.element, '.hc-journal-wall-lead')).toEqual([ENGLISH['journal.wall.lead']])
    expect(text(view.element, '.hc-journal-wall-group-name')).toEqual(['Padrón 1964 Torpedo'])
  })

  it('nothing on the wall says no number: the lead is words', () => {
    const view = mounted()
    view.update({ groups: [], loading: false, unsourced: false })
    expect(view.element.textContent).not.toMatch(/\b0\b/)
    expect(text(view.element, '.hc-journal-wall-lead')).toEqual([ENGLISH['journal.wall.lead']])
    expect(text(view.element, '.hc-journal-wall-total')).toEqual([''])
  })
})

describe('an empty wall is an invitation', () => {
  it('with sources on, it says how a smoke gets here', () => {
    const view = mounted()
    view.update({ groups: [], loading: false, unsourced: false })
    expect(text(view.element, '.hc-journal-wall-note-title')).toEqual([ENGLISH['journal.wall.empty.title']])
    expect(text(view.element, '.hc-journal-wall-note-body')).toEqual([ENGLISH['journal.wall.empty.body']])
  })

  it('with no source on, it says how to get one', () => {
    const view = mounted()
    view.update({ groups: [], loading: false, unsourced: true })
    expect(text(view.element, '.hc-journal-wall-note-body')).toEqual([say('journal.wall.empty.unsourced', { ...WALL_WORDS })])
    // The words a participant types are named as they are typed.
    const body = text(view.element, '.hc-journal-wall-note-body')[0] ?? ''
    for (const word of Object.values(WALL_WORDS)) expect(body).toContain(word)
  })

  it('has one press that begins the first entry, where writing is allowed', () => {
    const write = vi.fn()
    const view = mounted({ close: () => undefined, write })
    view.update({ groups: [], loading: false, unsourced: true })
    const press = view.element.querySelector<HTMLButtonElement>('.hc-journal-wall-write')
    expect(press?.textContent).toBe(ENGLISH['journal.wall.empty.write'])
    press?.click()
    expect(write).toHaveBeenCalledTimes(1)

    const reader = mounted({ close: () => undefined })
    reader.update({ groups: [], loading: false, unsourced: false })
    expect(reader.element.querySelector('.hc-journal-wall-write')).toBeNull()
  })

  it('invites nothing while a source did not answer: it names what is missing and offers to read again', () => {
    const retry = vi.fn()
    const view = mounted({ close: () => undefined, retry })
    view.update({ groups: [], loading: false, unsourced: false, unreached: ['a.example', 'b.example'] })
    expect(view.element.querySelector('.hc-journal-wall-note')).toBeNull()
    const trouble = view.element.querySelector<HTMLElement>('.hc-journal-wall-trouble-text')?.textContent ?? ''
    expect(trouble).toContain('a.example')
    expect(trouble).toContain('b.example')
    const again = view.element.querySelector<HTMLButtonElement>('.hc-journal-wall-retry')
    expect(again?.closest('[hidden]')).toBeNull()
    again?.click()
    expect(retry).toHaveBeenCalledTimes(1)

    view.update({ groups: [], loading: false, unsourced: false, failed: true })
    expect(view.element.querySelector('.hc-journal-wall-note')).toBeNull()
    expect(text(view.element, '.hc-journal-wall-trouble-text')).toEqual([ENGLISH['journal.wall.error.failed']])

    view.update({ groups: [], loading: false, unsourced: false })
    expect(view.element.querySelector('.hc-journal-wall-trouble')?.closest('[hidden]')).not.toBeNull()
    expect(view.element.querySelector('.hc-journal-wall-note')).not.toBeNull()
  })

  it('a source that did not answer is said beside the cards of those that did', () => {
    const view = mounted({ close: () => undefined, retry: () => undefined })
    view.update({ groups: [group([card()])], loading: false, unsourced: false, unreached: ['gone.example'] })
    expect(names(view.element)).toEqual([PRINTED])
    expect(text(view.element, '.hc-journal-wall-trouble-text')[0]).toContain('gone.example')
  })

  it('while it is still reading, it says so and invites nothing yet', () => {
    const view = mounted()
    view.update({ groups: [], loading: true, unsourced: false })
    expect(view.element.querySelector('.hc-journal-wall-note')).toBeNull()
    expect(text(view.element, '.hc-journal-wall-loading')).toEqual([ENGLISH['journal.wall.loading']])
    expect(view.element.getAttribute('aria-busy')).toBe('true')
  })
})

describe('the cards', () => {
  it('a row that names no cigar stands under its own heading', () => {
    const view = mounted()
    view.update({ groups: [group([card({ cigar: '', cigarSaid: undefined })], { cigar: '', label: '' })], loading: false, unsourced: false })
    expect(text(view.element, '.hc-journal-wall-group-name')).toEqual([ENGLISH['journal.wall.group.unnamed']])
  })

  it('says who wrote it: the profile, else the name as typed, else where it came from', () => {
    expect(wallWriterWords(say, card())).toBe('by Ana')
    expect(wallWriterWords(say, card({ writer: { key: sig('1'), host: 'lounge.example', typed: 'Cy' } }))).toBe('signed “Cy”')
    expect(wallWriterWords(say, card({ writer: { key: sig('1'), host: 'a.example', domain: true } }))).toBe('from a.example')
    expect(wallWriterWords(say, card({ writer: { key: sig('1'), host: 'a.example' } }))).toBe('by someone on a.example')
  })

  it('offers Hide only under a turned row of a pool this reader opened, and only where hiding is allowed', () => {
    const hide = vi.fn()
    const posted = card({ sig: sig('e'), hosts: ['lounge.example'], posted: { pool: sig('9'), host: 'leader.example', page: 'https://lounge.example', signer: sig('1'), line: sig('8') } })
    const view = mounted({ close: () => undefined, hide })
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false })
    const buttons = view.element.querySelectorAll<HTMLButtonElement>('.hc-journal-wall-hide')
    expect(buttons).toHaveLength(1)
    // It lies on the slip under the card: not reachable until the card is turned over.
    expect(buttons[0]?.closest('[inert]')).not.toBeNull()
    expect(buttons[0]?.closest('.hc-journal-card-turn')).toBeNull()
    // It says what it does in words that are seen, not only in a tooltip.
    expect(buttons[0]?.textContent).toBe(ENGLISH['journal.wall.card.hide'])
    const note = document.getElementById(buttons[0]?.getAttribute('aria-describedby') ?? '')
    expect(note?.textContent).toBe(say('journal.wall.card.hide-note', { page: 'lounge.example' }))
    buttons[0]?.click()
    expect(hide).toHaveBeenCalledWith(posted)

    // Busy, it is marked and keeps its focus, and a second press does nothing.
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false, hiding: new Set([posted.sig]) })
    const busy = view.element.querySelector<HTMLButtonElement>('.hc-journal-wall-hide')
    expect(busy?.disabled).toBe(false)
    expect(busy?.getAttribute('aria-disabled')).toBe('true')
    expect(busy?.textContent).toBe(ENGLISH['journal.wall.card.hiding'])
    busy?.click()
    expect(hide).toHaveBeenCalledTimes(1)

    const reader = mounted({ close: () => undefined })
    reader.update({ groups: [group([posted])], loading: false, unsourced: false })
    expect(reader.element.querySelector('.hc-journal-wall-hide')).toBeNull()
  })

  it('a cigar known only by the folded words of its record is set in capitals for the eye, its words untouched', () => {
    const view = mounted()
    view.update({ groups: [group([card()], { label: 'arturo fuente opus x', folded: true }), group([card({ sig: sig('d') })], { cigar: sig('e') })], loading: false, unsourced: false })
    const heads = [...view.element.querySelectorAll<HTMLElement>('.hc-journal-wall-group-name')]
    expect(heads.map(head => [head.textContent, 'folded' in head.dataset])).toEqual([['arturo fuente opus x', true], ['Padrón 1964 Torpedo', false]])
  })

  it('a long name is never cut: it is all there, the cigar on the face and the writer\'s own on the back', () => {
    const long = 'A long evening on the porch with an old friend, '.repeat(4).trim()
    const cigar = 'Arturo Fuente Opus X Lost City Double Robusto Edición Especial'
    const view = mounted()
    view.update({ groups: [group([card({ name: long, cigarSaid: cigar })], { label: cigar })], loading: false, unsourced: false })
    expect(names(view.element)[0]).toContain(cigar)
    expect(text(view.element, '.hc-journal-wall-back-name')).toEqual([long])
  })
})

describe('a card is named in one shape', () => {
  it('the cigar and the day in the reader\'s words, whatever name the row came with', () => {
    // The three names a wall was seen to print (MS2): the day, the day and the hour, the tile's machine name.
    const shapes = ['Dec 18, 2026', 'Dec 18, 2026, 11:46 AM', '2026-12-18-d5aaa7'].map(name => entryCardName(say, card({ name }), 'Padrón 1964 Torpedo'))
    expect(new Set(shapes).size).toBe(1)
    expect(shapes[0]).toBe(new Intl.ListFormat(undefined, { style: 'short', type: 'unit' }).format(['Padrón 1964 Torpedo', new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(1_800_000_000_000))]))
    // No cigar named: the day alone.
    expect(entryCardName(say, card({ name: '2026-12-18-d5aaa7' }), '')).toBe(new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(1_800_000_000_000)))
  })

  it('never the tile\'s machine name: with no day, the cigar stands instead, else "An entry"', () => {
    for (const name of ['2026-12-18-d5aaa7', 'padron-1964-torpedo-2026-12-18-0a1b2c', 'cohiba-2026-12-18-ffffff']) expect(isMachineName(name), name).toBe(true)
    for (const name of ['By the window', 'Dec 18, 2026', '2026-12-18']) expect(isMachineName(name), name).toBe(false)
    const undated = { name: '2026-12-18-d5aaa7', when: undefined }
    expect(entryCardName(say, undated, 'Padrón 1964 Torpedo')).toBe('Padrón 1964 Torpedo')
    expect(entryCardName(say, undated, '')).toBe(ENGLISH['journal.wall.card.entry'])
    expect(entryCardName(say, { name: 'By the window', when: undefined }, '')).toBe('By the window')
  })

  it('a cover the wall cannot fetch leaves no empty window waiting on the card', () => {
    const view = mounted()
    view.update({ groups: [group([card({ cover: sig('f') })])], loading: false, unsourced: false })
    expect(view.element.querySelector('.hc-journal-card-window')).toBeNull()
    // Its words stand alone: the cigar and the day, by whom.
    expect(names(view.element)).toEqual([PRINTED])
  })

  it('a cigar known by its record\'s folded words is printed in capitals for the eye', () => {
    const row = card({ cigarSaid: 'arturo fuente opus x', cigarFolded: true })
    expect(forTheEye(entryCigar(row))).toBe('Arturo Fuente Opus X')
    const view = mounted()
    view.update({ groups: [group([row], { label: 'arturo fuente opus x', folded: true })], loading: false, unsourced: false })
    expect(names(view.element)[0]).toContain('Arturo Fuente Opus X')
    expect(view.element.textContent).not.toContain('2026-12-18-d5aaa7')
  })

  it('the back keeps the name the writer gave it, never the machine\'s, and says the cigar, the day and where it was offered', () => {
    const view = mounted()
    view.update({ groups: [group([card(), card({ sig: sig('d'), name: '2026-12-18-d5aaa7' })])], loading: false, unsourced: false })
    expect(text(view.element, '.hc-journal-wall-back-name')).toEqual(['By the window'])
    expect(text(view.element, '.hc-journal-wall-back-cigar')).toEqual(['Padrón 1964 Torpedo', 'Padrón 1964 Torpedo'])
    expect(text(view.element, '.hc-journal-wall-back-sign')).toEqual(['by Ana', 'by Ana'])
    const stamp = view.element.querySelector('.hc-journal-wall-postmark')!
    expect(stamp.getAttribute('aria-label')).toMatch(/2027/)
    expect(stamp.querySelectorAll('span')).toHaveLength(3)
    expect(text(view.element, '.hc-journal-wall-back-where')[0]).toBe(say('journal.wall.card.where', { hosts: 'a.example' }))
  })
})

describe('a card on the table', () => {
  it('lies a little turned, the same way for every reader of the same row', () => {
    const one = wallLie(sig('a'))
    expect(wallLie(sig('a'))).toEqual(one)
    expect(Math.abs(one.turn)).toBeLessThanOrEqual(2.4)
    expect(Math.abs(wallLie('0'.repeat(64)).turn)).toBeLessThanOrEqual(2.4)
    expect(Math.abs(wallLie('f'.repeat(64)).nudge)).toBeLessThanOrEqual(0.5)
    const view = mounted()
    view.update({ groups: [group([card()])], loading: false, unsourced: false })
    // It is the kit's card, lying as its row lies.
    const lying = view.element.querySelector<HTMLElement>('.hc-journal-wall-face')
    expect(lying?.classList.contains('hc-journal-card')).toBe(true)
    expect(lying?.style.getPropertyValue('--hc-lie')).toBe(`${one.turn}deg`)
    expect(lying?.style.getPropertyValue('--hc-nudge')).toBe(`${one.nudge}rem`)
  })

  it('turns over when pressed, its back taking the focus; Escape turns it back without leaving the table', () => {
    const close = vi.fn()
    const posted = card({ sig: sig('e'), posted: { pool: sig('9'), host: 'leader.example', page: 'https://lounge.example', signer: sig('1'), line: sig('8') } })
    const view = mounted({ close, hide: () => undefined })
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false })
    const turned = (): string[] => [...view.element.querySelectorAll<HTMLElement>('.hc-journal-wall-card.is-turned')].map(one => one.dataset['sig'] ?? '')
    const face = (s: string) => view.element.querySelector<HTMLElement>(`.hc-journal-wall-card[data-sig="${s}"] [data-part="front"]`)

    face(posted.sig)?.click()
    expect(turned()).toEqual([posted.sig])
    expect(document.activeElement?.getAttribute('data-part')).toBe('hide')
    expect(face(posted.sig)?.inert).toBe(true)

    // One card at a time: turning another lays the first face up.
    face(sig('a'))?.click()
    expect(turned()).toEqual([sig('a')])
    expect(document.activeElement?.getAttribute('data-part')).toBe('turn-back')

    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(turned()).toEqual([])
    expect(close).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(face(sig('a')))

    // Face up, Escape leaves the table.
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('stays turned over through a redraw', () => {
    const view = mounted()
    view.update({ groups: [group([card()])], loading: false, unsourced: false })
    view.element.querySelector<HTMLElement>('[data-part="front"]')?.click()
    view.update({ groups: [group([card()])], loading: false, unsourced: false, said: 'x' })
    expect(view.element.querySelector('.hc-journal-wall-card.is-turned')).not.toBeNull()
    expect(document.activeElement?.getAttribute('data-part')).toBe('turn-back')
  })
})

describe('focus is never lost', () => {
  const posted = (c: string) => card({ sig: sig(c), posted: { pool: sig('9'), host: 'leader.example', page: 'https://lounge.example', signer: sig('1'), line: sig('8') } })

  it('Hide pressed from the keyboard: focus stays on the busy press, then moves to the next card when the row leaves', () => {
    const view = mounted({ close: () => undefined, hide: () => undefined })
    const one = posted('e'), two = posted('d')
    view.update({ groups: [group([one, two])], loading: false, unsourced: false })
    view.element.querySelector<HTMLElement>(`.hc-journal-wall-card[data-sig="${one.sig}"] [data-part="front"]`)?.click()
    const press = document.activeElement as HTMLElement
    expect(press.getAttribute('data-part')).toBe('hide')

    view.update({ groups: [group([one, two])], loading: false, unsourced: false, hiding: new Set([one.sig]) })
    expect(view.element.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.getAttribute('data-part')).toBe('hide')
    expect(document.activeElement?.closest<HTMLElement>('.hc-journal-wall-place')?.dataset['sig']).toBe(one.sig)

    view.update({ groups: [group([two])], loading: false, unsourced: false, said: ENGLISH['journal.wall.hide.done'], undoable: true })
    expect(view.element.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.closest<HTMLElement>('.hc-journal-wall-place')?.dataset['sig']).toBe(two.sig)
  })

  it('when the last card leaves, focus goes to the line that says what happened, still inside the table', () => {
    const close = vi.fn()
    const view = mounted({ close, hide: () => undefined })
    const one = posted('e')
    view.update({ groups: [group([one])], loading: false, unsourced: false })
    view.element.querySelector<HTMLElement>('[data-part="front"]')?.click()
    view.update({ groups: [group([one])], loading: false, unsourced: false, hiding: new Set([one.sig]) })
    view.update({ groups: [], loading: false, unsourced: false, said: ENGLISH['journal.wall.hide.done'], undoable: true })
    expect(document.activeElement).toBe(view.element.querySelector('.hc-journal-wall-said'))
    // Escape still reaches the table.
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('with nothing left to hold it and nothing said, the table itself takes focus', () => {
    const view = mounted({ close: () => undefined })
    view.update({ groups: [group([card()])], loading: false, unsourced: false })
    view.element.querySelector<HTMLElement>('[data-part="front"]')?.focus()
    view.update({ groups: [], loading: true, unsourced: false })
    expect(document.activeElement).toBe(view.element)
  })
})

describe('a Hide can be taken back', () => {
  it('Undo stands beside what was said, and only while there is something to undo', () => {
    const undo = vi.fn()
    const view = mounted({ close: () => undefined, undo })
    const press = view.element.querySelector<HTMLButtonElement>('.hc-journal-wall-undo')
    view.update({ groups: [], loading: false, unsourced: false })
    expect(press?.hidden).toBe(true)
    view.update({ groups: [], loading: false, unsourced: false, said: ENGLISH['journal.wall.hide.done'], undoable: true })
    expect(press?.hidden).toBe(false)
    expect(press?.textContent).toBe(ENGLISH['journal.wall.hide.undo'])
    press?.click()
    expect(undo).toHaveBeenCalledTimes(1)
    // Pressed from the keyboard and then gone: focus falls to the line, never out of the table.
    press?.focus()
    view.update({ groups: [], loading: false, unsourced: false, said: ENGLISH['journal.wall.hide.undone'] })
    expect(press?.hidden).toBe(true)
    expect(document.activeElement).toBe(view.element.querySelector('.hc-journal-wall-said'))
  })
})

describe('leaving', () => {
  it('Choose sources is a quiet mark, there only when the reader may choose', () => {
    const sources = vi.fn()
    const view = mounted({ close: () => undefined, sources })
    view.element.querySelector<HTMLButtonElement>('.hc-journal-wall-sources')?.click()
    expect(sources).toHaveBeenCalledTimes(1)
    expect(mounted().element.querySelector('.hc-journal-wall-sources')).toBeNull()
  })

  it('Escape and the close mark both ask to close', () => {
    const close = vi.fn()
    const view = mounted({ close })
    view.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    view.element.querySelector<HTMLButtonElement>('.hc-journal-wall-close')?.click()
    expect(close).toHaveBeenCalledTimes(2)
    view.dispose()
    expect(view.element.isConnected).toBe(false)
  })
})

describe('a pile for each cigar, its band on top', () => {
  const two = (): WallCard[] => [card(), card({ sig: sig('d'), name: 'After dinner', writer: { key: sig('2'), host: 'b.example', name: 'Ben' } })]

  it('lays a cigar\'s cards in one pile under its band, slid one over the next so the part covered holds no words', () => {
    const view = mounted()
    view.update({ groups: [group(two())], loading: false, unsourced: false })
    const pile = view.element.querySelector<HTMLElement>('.hc-journal-wall-group')!
    // The band comes first in the pile, and carries the cigar's name and its counts on its cartouche.
    expect(pile.firstElementChild?.classList.contains('hc-journal-wall-group-head')).toBe(true)
    expect(text(pile, '.hc-journal-wall-group-head .hc-band-cartouche > *')).toEqual(['Padrón 1964 Torpedo', '2 entries · 2 writers'])
    expect(names(pile)).toEqual([PRINTED, PRINTED])
    // Each card after the first is slid up over the foot of the one before, and the band over the first.
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-place\+\.hc-journal-wall-place\{margin-top:calc\(-1 \* var\(--tuck\)\);/)
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-group-head\{z-index:30;margin:0 -0\.75rem -1\.25rem;/)
    // Four piles share a wide table side by side; a pile alone never stretches across it.
    const [, basis, most] = /\.hc-journal-wall-group\{position:relative;flex:1 1 ([\d.]+)rem;min-width:0;max-width:min\(100%,([\d.]+)rem\);\}/.exec(WALL_CSS)!.map(Number)
    const [, width] = /\.hc-journal-wall-groups\{max-width:([\d.]+)rem;/.exec(WALL_CSS)!.map(Number)
    const [, gap] = /\.hc-journal-wall-groups\{[^}]*gap:[\d.]+rem ([\d.]+)rem;/.exec(WALL_CSS)!.map(Number)
    expect(4 * basis! + 3 * gap!).toBeLessThanOrEqual(width!)
    expect(most).toBeLessThan(width! / 2)
    // The small words on a card are written dark enough to hold 4.5 on the still.
    for (const part of ['hint', 'back-cigar']) {
      expect(new RegExp(`\\.hc-journal-wall-${part}\\{[^}]*font:italic 500 0\\.875rem[^}]*color:var\\(--journal-ink-loud\\)`).test(WALL_CSS), part).toBe(true)
    }
    const tail = Number(/--tail:([\d.]+)rem/.exec(WALL_CSS)?.[1])
    const tuck = Number(/--tuck:([\d.]+)rem/.exec(WALL_CSS)?.[1])
    expect(tuck).toBeGreaterThan(0)
    expect(tuck).toBeLessThan(tail)
    // The foot a card after it covers is the face's own padding: its words stand above it.
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-pile \.hc-journal-wall-face\{[^}]*padding-bottom:var\(--tail\);/)
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-place:first-child \.hc-journal-wall-face\{padding-top:2rem;\}/)
  })

  it('the band is the band part\'s maker\'s band, printed as the cigar is, its name and counts on the cartouche', () => {
    const view = mounted()
    view.update({ groups: [group(two()), group([card({ sig: sig('e'), cigar: '' })], { cigar: '', label: '' })], loading: false, unsourced: false })
    const bands = [...view.element.querySelectorAll<HTMLElement>('.hc-journal-wall-group-head')]
    expect(bands.map(band => [band.tagName, band.classList.contains('hc-band'), band.dataset['print']])).toEqual([
      ['HEADER', true, bandPrint('Padrón 1964 Torpedo')],
      ['HEADER', true, 'cream'],
    ])
    expect(bands[0]!.querySelector('h2.hc-band-name')?.textContent).toBe('Padrón 1964 Torpedo')
    expect(WALL_CSS).toContain(makerBandStyle())
  })

  it('opens the pile under a card turned over, so its back is read whole', () => {
    const view = mounted()
    view.update({ groups: [group(two())], loading: false, unsourced: false })
    const places = [...view.element.querySelectorAll<HTMLElement>('.hc-journal-wall-place')]
    places[0]!.querySelector<HTMLElement>('[data-part="front"]')!.click()
    expect(places.map(place => place.classList.contains('is-open'))).toEqual([true, false])
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-place\.is-open\+\.hc-journal-wall-place,\.hc-journal-wall-place\.is-down\+\.hc-journal-wall-place\{margin-top:0\.75rem;\}/)
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(places.map(place => place.classList.contains('is-open'))).toEqual([false, false])
  })

  it('deals a card onto the table once, when it first arrives, one after another', () => {
    const view = mounted()
    view.update({ groups: [group([card()])], loading: false, unsourced: false })
    expect(view.element.querySelector('.hc-journal-wall-card')?.classList.contains('is-new')).toBe(true)
    expect(view.element.querySelector('.hc-journal-wall-group')?.classList.contains('is-new')).toBe(true)
    view.update({ groups: [group(two())], loading: false, unsourced: false })
    const cards = [...view.element.querySelectorAll<HTMLElement>('.hc-journal-wall-card')]
    expect(cards.map(one => one.classList.contains('is-new'))).toEqual([false, true])
    expect(cards[1]!.style.getPropertyValue('--deal')).toBe('0')
    expect(view.element.querySelector('.hc-journal-wall-group')?.classList.contains('is-new')).toBe(false)
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-card\.is-new\{animation:hc-journal-wall-deal 360ms [^;]*backwards;animation-delay:calc\(var\(--deal,0\) \* 60ms \+ 80ms\);\}/)
  })
})

describe('Hide lays the card face down', () => {
  const posted = card({ sig: sig('e'), name: 'On the porch', posted: { pool: sig('9'), host: 'leader.example', page: 'https://lounge.example', signer: sig('1'), line: sig('8') } })

  it('where it lay: back up, stamped, counted nowhere, with a press that turns it face up', () => {
    const undo = vi.fn()
    const view = mounted({ close: () => undefined, hide: () => undefined, undo })
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false, said: ENGLISH['journal.wall.hide.done'], undoable: true, facedown: posted.sig })
    const down = view.element.querySelector<HTMLElement>(`.hc-journal-wall-card[data-sig="${posted.sig}"]`)!
    expect([down.classList.contains('is-turned'), down.classList.contains('is-down'), down.classList.contains('is-laying')]).toEqual([true, true, true])
    expect(down.parentElement?.classList.contains('is-down')).toBe(true)
    expect(down.querySelector<HTMLElement>('.hc-journal-wall-face')?.inert).toBe(true)
    expect(text(down, '.hc-journal-wall-stamp')).toEqual([ENGLISH['journal.wall.card.face-down']])
    expect(down.parentElement!.querySelector('.hc-journal-wall-hide')).toBeNull()
    expect(text(view.element, '.hc-journal-wall-counts')).toEqual(['1 entry · 1 writer'])
    expect(text(view.element, '.hc-journal-wall-total')).toEqual(['1 entry'])
    const up = down.parentElement!.querySelector<HTMLButtonElement>('[data-part="face-up"]')!
    expect(up.textContent).toBe(ENGLISH['journal.wall.card.face-up'])
    expect(up.closest('[inert]')).toBeNull()
    up.click()
    expect(undo).toHaveBeenCalledTimes(1)
    // Set down once: a redraw does not lay it down again.
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false, undoable: true, facedown: posted.sig })
    expect(view.element.querySelector(`.hc-journal-wall-card[data-sig="${posted.sig}"]`)?.classList.contains('is-laying')).toBe(false)
  })

  it('is turned face up only while that can be done', () => {
    const undo = vi.fn()
    const view = mounted({ close: () => undefined, undo })
    view.update({ groups: [group([posted])], loading: false, unsourced: false, undoable: false, facedown: posted.sig })
    const up = view.element.querySelector<HTMLButtonElement>('[data-part="face-up"]')!
    expect(up.getAttribute('aria-disabled')).toBe('true')
    up.click()
    expect(undo).not.toHaveBeenCalled()
    // Alone in its pile and face down, it is still on the table: no invitation, no count.
    expect(view.element.querySelector('.hc-journal-wall-note')).toBeNull()
    expect(text(view.element, '.hc-journal-wall-counts')).toEqual([])
    expect(text(view.element, '.hc-journal-wall-total')).toEqual([''])
  })

  it('from the keyboard: focus stays with the card, on the press that turns it face up', () => {
    const view = mounted({ close: () => undefined, hide: () => undefined, undo: () => undefined })
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false })
    view.element.querySelector<HTMLElement>(`.hc-journal-wall-card[data-sig="${posted.sig}"] [data-part="front"]`)?.click()
    expect(document.activeElement?.getAttribute('data-part')).toBe('hide')
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false, hiding: new Set([posted.sig]) })
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false, said: ENGLISH['journal.wall.hide.done'], undoable: true, facedown: posted.sig })
    expect(document.activeElement?.getAttribute('data-part')).toBe('face-up')
    expect(document.activeElement?.closest<HTMLElement>('.hc-journal-wall-place')?.dataset['sig']).toBe(posted.sig)
  })

  it('stays face down when another card is turned over, and Escape on it leaves the table', () => {
    const close = vi.fn()
    const view = mounted({ close, undo: () => undefined })
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false, undoable: true, facedown: posted.sig })
    view.element.querySelector<HTMLElement>(`.hc-journal-wall-card[data-sig="${sig('a')}"] [data-part="front"]`)?.click()
    view.element.querySelector<HTMLElement>(`.hc-journal-wall-card[data-sig="${sig('a')}"] [data-part="turn-back"]`)?.click()
    const down = view.element.querySelector<HTMLElement>(`.hc-journal-wall-card[data-sig="${posted.sig}"]`)!
    expect(down.classList.contains('is-turned')).toBe(true)
    down.parentElement!.querySelector<HTMLElement>('[data-part="face-up"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(close).toHaveBeenCalledTimes(1)
    expect(down.classList.contains('is-turned')).toBe(true)
  })

  it('lies flat to the cloth: back up, its shadow a contact shadow, stamped in the name red', () => {
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-card\.is-down \.hc-journal-card-back\{cursor:default;box-shadow:inset [^}]*;\}/)
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-stamp\{[^}]*color:var\(--journal-name-red\);/)
  })
})

describe('with reduced motion', () => {
  it('nothing is dealt or travels: every change is a fade (the card turning over is the kit\'s cross-fade)', () => {
    const still = WALL_CSS.slice(WALL_CSS.indexOf('@media (prefers-reduced-motion:reduce)'))
    expect(still).toMatch(/\.hc-journal-wall-card\.is-new,\.hc-journal-wall-group\.is-new \.hc-journal-wall-group-head,\.hc-journal-wall-card\.is-laying\{animation:hc-journal-wall-fade 130ms linear backwards;animation-delay:0ms;\}/)
    expect(still).toMatch(/\.hc-journal-wall-place\+\.hc-journal-wall-place\{transition:none;\}/)
  })

  it('a mouse tips a card toward it; with reduced motion a pointer never does', () => {
    const tipped = (): string => {
      const view = mounted()
      view.update({ groups: [group([card()])], loading: false, unsourced: false })
      const one = view.element.querySelector<HTMLElement>('.hc-journal-wall-face')!
      one.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) })
      const event = new MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 0 })
      Object.defineProperty(event, 'pointerType', { value: 'mouse' })
      one.dispatchEvent(event)
      const lean = one.style.getPropertyValue('--hc-lean-y')
      view.dispose()
      return lean
    }
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query }))
    try { expect(tipped()).not.toBe('') } finally { vi.unstubAllGlobals() }
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }))
    try { expect(tipped()).toBe('') } finally { vi.unstubAllGlobals() }
  })
})

describe('under its band a card prints its day', () => {
  it('the band says the cigar: the face shows the day, and keeps the cigar\'s words for a reader', () => {
    const view = mounted()
    view.update({ groups: [group([card()])], loading: false, unsourced: false })
    const face = view.element.querySelector<HTMLElement>('.hc-journal-wall-face')!
    expect(face.dataset['banded']).toBe('')
    // The whole name is still the card's first words: what a reader is read.
    expect(face.firstChild?.textContent).toBe(PRINTED)
    expect(face.querySelector('.hc-journal-wall-name-said')?.textContent).toBe('Padrón 1964 Torpedo')
    expect(face.querySelector('.hc-journal-wall-name-day')?.textContent).toBe(wallDay(card().when))
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-name-said\{position:absolute;width:1px;height:1px;[^}]*clip-path:inset\(50%\)/)
  })

  it('the name its writer gave it is pencilled under the day on its face', () => {
    const view = mounted()
    view.update({ groups: [group([card()])], loading: false, unsourced: false })
    expect(text(view.element, '.hc-journal-wall-face .hc-journal-wall-own')).toEqual(['By the window'])
  })
})

describe('a name that only says its day is no name of the writer\'s', () => {
  const when = Date.UTC(2026, 11, 18, 16, 46) / 1000
  const cigar = 'Padrón 1964 Torpedo'

  it('as an older build titled entries, in any language the hive speaks, its hour in any zone', () => {
    const days = [
      'Dec 18, 2026', 'Dec 18, 2026, 11:46 AM', 'Padrón 1964 Torpedo, Dec 18, 2026', 'Padrón 1964 Torpedo, Dec 17, 2026, 9:46 PM',
      ...['fr', 'de', 'ja', 'zh', 'ko', 'ru', 'ar', 'hi', 'es', 'pt', 'id', 'tr', 'it'].flatMap(locale => [
        new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(when * 1000)),
        new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(when * 1000)),
      ]),
    ]
    for (const name of days) {
      expect(isDayName(name, when, cigar), name).toBe(true)
      expect(entryOwnName({ name, when }, 'shown', cigar), name).toBe('')
    }
  })

  it('a name a person gave says more, and is kept', () => {
    for (const name of ['By the window', 'Christmas 2026', 'Dec 18 on the porch with Ana', 'Porch at 11:46, Dec 18, 2026']) {
      expect(isDayName(name, when, cigar), name).toBe(false)
      expect(entryOwnName({ name, when }, 'shown', cigar), name).toBe(name)
    }
  })

  it('nor is a name that only repeats the cigar (a post is titled by it)', () => {
    expect(entryOwnName({ name: 'Padrón 1964 Torpedo', when }, 'shown', cigar)).toBe('')
    expect(entryOwnName({ name: 'padron 1964  torpedo', when }, 'shown', cigar)).toBe('')
  })
})

describe('what is done with a turned card hangs from it on paper tags', () => {
  it('each act is the kit\'s tag tucked under the card, its eyelet up, pressed as a whole; its button is where the keys stop', () => {
    const hide = vi.fn()
    const posted = card({ posted: { pool: sig('p'), host: 'lounge.example', page: 'lounge.example', signer: sig('9'), line: sig('8') } })
    const view = mounted({ close: () => undefined, hide })
    view.update({ groups: [group([posted])], loading: false, unsourced: false })
    view.element.querySelector<HTMLElement>('[data-part="front"]')!.click()
    const tag = view.element.querySelector<HTMLElement>('.hc-journal-wall-act-hide')!
    expect(tag.classList.contains('hc-journal-tag')).toBe(true)
    expect(tag.dataset['mark']).toBe('eyelet')
    // Sealed with a drop of wax: laying a card face down is done to every reader of the pool.
    expect(tag.querySelector('svg.hc-journal-wax.hc-journal-wall-act-wax')?.getAttribute('aria-hidden')).toBe('true')
    // The note is on the tag, under the act, and names what it does.
    const note = tag.querySelector<HTMLElement>('.hc-journal-wall-acts-note')!
    expect(note.classList.contains('hc-journal-tag-note')).toBe(true)
    expect(tag.querySelector('button')?.getAttribute('aria-describedby')).toBe(note.id)
    // Pressed anywhere on the tag, not only its words.
    note.click()
    expect(hide).toHaveBeenCalledTimes(1)
    // No white bar with a bordered button: the act is written on the tag in the hand, the tag at least the touch size below the card.
    expect(view.element.querySelector('.hc-journal-wall-acts .hc-journal-wall-press')).toBeNull()
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-act-press\{appearance:none;[^}]*background:none;[^}]*font:italic 400 /)
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-act:has\(\.hc-journal-wall-act-press:focus-visible\)\{outline:/)
    expect(WALL_CSS).not.toMatch(/\.hc-journal-wall-acts\{[^}]*background/)
  })
})

describe('a card laid as paper is read, never handled', () => {
  it('it neither lifts nor straightens under the pointer, nor rises over the cards beside it', () => {
    const paper = entryPaper(entryCard({ sig: sig('a'), name: 'By the window' }, { say, cigar: { said: '', folded: false }, size: 'small' }))
    expect(paper.dataset['laid']).toBe('paper')
    expect(paper.classList.contains('hc-journal-card')).toBe(true)
    expect(ENTRY_CARD_CSS).toMatch(/@media \(hover:hover\)\{\.hc-journal-card\[data-laid="paper"\]:hover\{--hc-turn:calc\(var\(--hc-lie,0deg\) \* var\(--hc-lie-scale,1\)\);--hc-rise:0rem;scale:none;z-index:auto;/)
    expect(ENTRY_CARD_CSS).toMatch(/\.hc-journal-card\[data-laid="paper"\]:active\{--hc-rise:0rem;scale:none;/)
    expect(ENTRY_CARD_CSS).toMatch(/\.hc-journal-card\[data-laid="paper"\]\{cursor:inherit\}/)
  })
})

describe('the words', () => {
  it('names every key it says, in every locale of its fragments', () => {
    const fragment = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
    const door = JSON.parse(readFileSync(join(here, 'door', 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
    expect(Object.keys(fragment)).toHaveLength(14)
    const code = ['wall-view.ts', 'wall-table.ts', 'wall-card.ts'].map(name => readFileSync(join(here, name), 'utf8')).join('\n')
    const said = new Set([...code.matchAll(/'(journal\.wall\.[a-z.-]+)'/g)].map(m => m[1]!))
    expect(said.size).toBeGreaterThan(20)
    for (const key of said) {
      if (/\.(?:entries|writers)$/.test(key)) continue
      for (const [locale, words] of Object.entries(fragment)) expect(words[key] ?? door[locale]?.[key], `${locale} ${key}`).toBeTruthy()
    }
    for (const key of ['journal.wall.card.face-down', 'journal.wall.card.face-up', 'journal.wall.card.entry', 'journal.wall.pile.first', 'journal.wall.empty.title']) {
      for (const [locale, words] of Object.entries(fragment)) {
        if (locale !== 'en') expect(words[key], `${locale} ${key}`).not.toBe(fragment['en']![key])
      }
    }
  })
})

describe('colour lives in the look', () => {
  it('no file of the wall carries a colour literal', () => {
    const sources = readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
    expect(sources.length).toBeGreaterThan(2)
    for (const name of sources) {
      const code = readFileSync(join(here, name), 'utf8')
      expect(code, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![0-9a-zA-Z_-])/)
      expect(code, name).not.toMatch(/\brgba?\(|\bhsla?\(/)
    }
  })
})
