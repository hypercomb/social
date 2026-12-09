// revolucionstyle.com/journal/wall/wall-view.spec.ts
//
// The wall as it is drawn: a table of cards that turn over; counts only above
// zero; an invitation with one press when it is empty, and none while a source
// did not answer; Hide only on the back of a row of the reader's own pool,
// saying what it does, with Undo after; focus never lost on a redraw; Escape
// turns a card back before it leaves the table; and no colour that is not a
// role of the look.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { WallCard, WallGroup } from './wall-read.js'
import { JOURNAL_WALL_STYLE_ID, WALL_WORDS, journalWall, wallCountWords, wallLie, wallWriterWords } from './wall-view.js'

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
    expect(text(view.element, '.hc-journal-wall-card-name')).toEqual(['By the window'])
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

  it('offers Hide only on the back of a row of a pool this reader opened, and only where hiding is allowed', () => {
    const hide = vi.fn()
    const posted = card({ sig: sig('e'), hosts: ['lounge.example'], posted: { pool: sig('9'), host: 'leader.example', page: 'https://lounge.example', signer: sig('1'), line: sig('8') } })
    const view = mounted({ close: () => undefined, hide })
    view.update({ groups: [group([card(), posted])], loading: false, unsourced: false })
    const buttons = view.element.querySelectorAll<HTMLButtonElement>('.hc-journal-wall-hide')
    expect(buttons).toHaveLength(1)
    // It lies on the card's back: not reachable until the card is turned over.
    expect(buttons[0]?.closest('[inert]')).not.toBeNull()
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

  it('a long name is never cut: it is all there', () => {
    const long = 'A long evening on the porch with an old friend, '.repeat(4).trim()
    const view = mounted()
    view.update({ groups: [group([card({ name: long })])], loading: false, unsourced: false })
    expect(text(view.element, '.hc-journal-wall-card-name')).toEqual([long])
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
    const lying = view.element.querySelector<HTMLElement>('.hc-journal-wall-card')
    expect(lying?.style.getPropertyValue('--turn')).toBe(`${one.turn}deg`)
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
    expect(face(posted.sig)?.closest('[inert]')).not.toBeNull()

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
    expect(document.activeElement?.closest<HTMLElement>('.hc-journal-wall-card')?.dataset['sig']).toBe(one.sig)

    view.update({ groups: [group([two])], loading: false, unsourced: false, said: ENGLISH['journal.wall.hide.done'], undoable: true })
    expect(view.element.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.closest<HTMLElement>('.hc-journal-wall-card')?.dataset['sig']).toBe(two.sig)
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
