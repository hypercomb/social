// revolucionstyle.com/journal/wall/door/door-face.spec.ts
//
// The wall as a published door's face (W2-22): it reads the door's own zone
// and nothing else, through the wall's own reader; it is the wall's own
// table and the entries' own cards (W3-R12: journal/wall/wall-table.ts and
// wall-card.ts, never the wall written again), each card's window its still,
// fetched by signature from the hosts that offered the row, believed only by
// its hash and shown only when it is a picture; groups are by cigar; a count
// is said only above zero; an empty wall invites the first smoke, and does
// not while the zone did not answer; it is read only; a card turns over and
// back by press and by Escape; and its words and colours are the journal's.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, SignatureService } from '@hypercomb/core'
import { HOST_CONCURRENCY } from '../../../../sharing/bounded-fetch.js'
import { offeredListBytes, offeredRootKey, type OfferedReadIo } from '../../../../pools/offered-pool.js'
import { TYPE } from '../../../decor/look/journal-look.js'
import { PICTURE_HELD_BYTES } from '../../../decor/kit/pictures.js'
import { makeCigarRecord, type CigarWords } from '../../../cigar/cigar-record.js'
import { makeJournalDocument, newJournalSalt } from '../../entry/journal-document.js'
import { JOURNAL_ENTRY_MEANING, makeJournalRow } from '../../entry/journal-row.js'
import { fragmentProblems, paths, shippedLocales } from '../../words/assemble-words.mjs'
import type { WallCard, WallGroup } from '../wall-read.js'
import {
  JournalDoorCovers,
  journalDoorCover,
  journalDoorTally,
  journalDoorZone,
  readJournalDoor,
} from './door-face-read.js'
import { entryCardName } from '../wall-card.js'
import { JOURNAL_WALL_STYLE_ID, STILL_SHAPE, WALL_CSS } from '../wall-table.js'
import { STILL_CARD } from '../../../decor/kit/still.js'
import { journalDoorHeadWords, journalDoorWall } from './door-face-view.js'
import { JOURNAL_DOOR_HOST_ID, JournalDoorFace } from './door-face.js'

const here = dirname(fileURLToPath(import.meta.url))
const fragmentOf = (path: string): Record<string, Record<string, string>> => JSON.parse(readFileSync(path, 'utf8'))
const DOOR_WORDS = fragmentOf(join(here, 'words', 'words.json'))
const WALL_WORDS = fragmentOf(join(here, '..', 'words', 'words.json'))
const ENGLISH: Record<string, string> = { ...WALL_WORDS['en'], ...DOOR_WORDS['en'] }

/** The fragments' English, plurals and holes as the language service fills them; a key it lacks is itself. */
const asked: string[] = []
const say = (key: string, params?: Record<string, string | number>): string => {
  asked.push(key)
  const count = params?.['count']
  const text = (typeof count === 'number' && ENGLISH[`${key}.${count === 1 ? 'one' : 'other'}`]) || ENGLISH[key] || key
  return text.replace(/\{(\w+)\}/g, (hole, name: string) => (params && name in params ? String(params[name]) : hole))
}

const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const key = (c: string): string => c.repeat(64)
const settle = async (): Promise<void> => { for (let i = 0; i < 8; i++) await Promise.resolve(); await new Promise(resolve => setTimeout(resolve, 0)) }
/** Settle until `done` holds (a signature is hashed off the thread, and a loaded machine takes its time), or give up after a while. */
const until = async (done: () => boolean): Promise<void> => { for (let i = 0; i < 200 && !done(); i++) await settle() }

/** The first bytes of a PNG, and some more: enough to be a picture by what it is. */
const png = (n: number): Uint8Array => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, n, n, n, n])

const card = (over: Partial<WallCard> = {}): WallCard => ({
  sig: key('a'), name: 'By the window', journal: key('b'), cigar: key('c'), cigarSaid: 'Padrón 1964 Torpedo', when: 1_800_000_000,
  writer: { key: key('1'), host: 'door.example', name: 'Ana' }, nodes: [{ kind: 'domain', id: 'door.example' }], hosts: ['door.example'],
  ...over,
})
const group = (cards: readonly WallCard[], over: Partial<WallGroup> = {}): WallGroup => ({
  cigar: key('c'), label: 'Padrón 1964 Torpedo', cards, writers: new Set(cards.map(one => one.writer.key)).size, hosts: 1, ...over,
})
const text = (root: ParentNode, selector: string): string[] => [...root.querySelectorAll(selector)].map(node => node.textContent ?? '')
/** The faces of the cards laid, and the picture each shows in its window ('' for none yet). */
const faces = (root: ParentNode): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('.hc-journal-wall-face')]
const pictureOf = (face: HTMLElement): string => face.style.getPropertyValue('--hc-card-picture')
const pictured = (root: ParentNode): string[] => faces(root).map(pictureOf).filter(Boolean)

let urls = 0
const revoked: string[] = []
beforeEach(() => {
  urls = 0
  revoked.length = 0
  asked.length = 0
  ;(URL as unknown as { createObjectURL: (blob: Blob) => string }).createObjectURL = () => `blob:door/${++urls}`
  ;(URL as unknown as { revokeObjectURL: (url: string) => void }).revokeObjectURL = (url: string) => { revoked.push(url) }
})
afterEach(() => {
  document.body.replaceChildren()
  document.getElementById(JOURNAL_WALL_STYLE_ID)?.remove()
  delete document.documentElement.dataset['hypercombMode']
  EffectBus.clear()
})

// ── a zone that offers smokes, as the offered-pool reader sees it ─────────

const PADRON: CigarWords = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }
const OPUS: CigarWords = { brand: 'Arturo Fuente', line: 'Opus X', vitola: 'Robusto' }

const world = () => {
  const keys = new Map<string, string[]>()
  const roots = new Map<string, Record<string, string>>()
  const atoms = new Map<string, Uint8Array>()
  const asked: string[] = []
  const io: OfferedReadIo = {
    keysOf: async host => { asked.push(host); return keys.get(host) ?? [] },
    offerersOf: async () => [],
    indexOf: async (host, pubkey) => roots.get(`${host}|${pubkey}`) ?? null,
    atom: async (host, sig) => atoms.get(`${host}|${sig}`) ?? null,
    own: async () => null,
  }
  const serve = async (host: string, bytes: Uint8Array): Promise<string> => {
    const sig = await sha(bytes)
    atoms.set(`${host}|${sig}`, bytes)
    return sig
  }
  const offer = async (host: string, pubkey: string, smokes: readonly { name: string; cigar: CigarWords | null; cover?: Uint8Array; when?: number }[]): Promise<string[]> => {
    const rows: string[] = []
    for (const one of smokes) {
      const record = one.cigar ? await makeCigarRecord(one.cigar) : null
      if (record && !record.ok) throw new Error(record.refusal.code)
      if (record?.ok) await serve(host, record.bytes)
      const doc = await makeJournalDocument({ when: one.when ?? 1_800_000_000, ...(record?.ok ? { cigar: record.sig } : {}), salt: newJournalSalt() })
      if (!doc.ok) throw new Error(doc.refusal.code)
      await serve(host, doc.bytes)
      const cover = one.cover ? await serve(host, one.cover) : undefined
      const row = await makeJournalRow({ name: one.name, journal: doc.sig, ...(cover ? { cover } : {}) })
      if (!row.ok) throw new Error(row.refusal.code)
      await serve(host, row.bytes)
      rows.push(row.sig)
    }
    keys.set(host, [...new Set([...(keys.get(host) ?? []), pubkey])])
    roots.set(`${host}|${pubkey}`, { [offeredRootKey(JOURNAL_ENTRY_MEANING)]: await serve(host, offeredListBytes(JOURNAL_ENTRY_MEANING, rows)) })
    return rows
  }
  return { io, asked, offer, atoms }
}

describe('the door reads its own zone, and nothing else', () => {
  it('reads the zone the page was served from, only on a published door', () => {
    expect(journalDoorZone()).toBe('')
    document.documentElement.dataset['hypercombMode'] = 'visitor'
    expect(journalDoorZone()).toBe(location.host.toLowerCase())
  })

  it('no zone: nothing is asked, and that is a read that failed, never an empty zone', async () => {
    const posted = vi.fn(async () => [])
    const read = await readJournalDoor('', { wall: { posted } })
    expect(read).toEqual({ groups: [], zone: '', failed: true })
    expect(posted).not.toHaveBeenCalled()
  })

  it('gathers the zone\'s rows by cigar, never asks another zone, never reads a pool for posts', async () => {
    const hosts = world()
    await hosts.offer('door.example', key('1'), [
      { name: 'Rain on the porch', cigar: PADRON, when: 1_800_000_300 },
      { name: 'After the wedding', cigar: PADRON, when: 1_800_000_100 },
      { name: 'Sunday with my father', cigar: OPUS },
      { name: 'Just the evening', cigar: null },
    ])
    await hosts.offer('elsewhere.example', key('2'), [{ name: 'Not at this door', cigar: PADRON }])
    const posted = vi.fn(async () => [])
    const read = await readJournalDoor('content.door.example', { wall: { offered: hosts.io, posted, profileName: async () => null } })
    expect(read.zone).toBe('door.example')
    expect(hosts.asked).toEqual(['door.example'])
    expect(posted).not.toHaveBeenCalled()
    expect(read.groups.map(one => one.cards.map(row => row.name))).toEqual([
      ['Rain on the porch', 'After the wedding'],
      ['Sunday with my father'],
      ['Just the evening'],
    ])
    expect(read.groups.at(-1)?.cigar).toBe('')
    expect(journalDoorTally(read.groups)).toEqual({ entries: 4, cigars: 2 })
    expect(read.unreached).toBeUndefined()
  })

  it('a cover is the row\'s, by signature', async () => {
    const hosts = world()
    const still = png(7)
    await hosts.offer('door.example', key('1'), [{ name: 'With a still', cigar: PADRON, cover: still }])
    const read = await readJournalDoor('door.example', { wall: { offered: hosts.io, profileName: async () => null } })
    expect(read.groups[0]?.cards[0]?.cover).toBe(await sha(still))
  })
})

describe('a card\'s still is fetched by its signature, and believed by its bytes', () => {
  it('only from the hosts that offered the row, the first that serves the picture', async () => {
    const still = png(3)
    const sig = await sha(still)
    const asked: string[] = []
    const cover = vi.fn(async (host: string, at: string, limit: number) => {
      asked.push(host)
      expect(at).toBe(sig)
      expect(limit).toBe(PICTURE_HELD_BYTES)
      return host === 'b.example' ? still : null
    })
    const picture = await journalDoorCover({ cover: sig, hosts: ['https://content.a.example/', 'b.example', 'c.example'] }, { cover })
    expect(picture?.kind).toBe('image/png')
    expect(asked).toEqual(['a.example', 'b.example'])
  })

  it('bytes that do not hash to the signature are not believed, and words are not a picture', async () => {
    const still = png(4)
    const sig = await sha(still)
    expect(await journalDoorCover({ cover: sig, hosts: ['a.example'] }, { cover: async () => png(5) })).toBeNull()
    const words = new TextEncoder().encode('{"not":"a picture"}')
    expect(await journalDoorCover({ cover: await sha(words), hosts: ['a.example'] }, { cover: async () => words })).toBeNull()
    expect(await journalDoorCover({ hosts: ['a.example'] }, { cover: async () => still })).toBeNull()
    expect(await journalDoorCover({ cover: 'not-a-signature', hosts: ['a.example'] }, { cover: async () => still })).toBeNull()
  })

  it('a cover that got no answer is asked again after forgetMisses; one served wrong is not', async () => {
    const still = png(8)
    const sig = await sha(still)
    let silent = true
    const cover = vi.fn(async () => { if (silent) throw new Error('offline'); return still })
    const covers = new JournalDoorCovers({ cover })
    expect(await covers.urlFor({ cover: sig, hosts: ['a.example'] })).toBeNull()
    // Not asked again by itself: a pile scrolled past a silent host does not hammer it.
    expect(await covers.urlFor({ cover: sig, hosts: ['a.example'] })).toBeNull()
    expect(cover).toHaveBeenCalledTimes(1)
    silent = false
    covers.forgetMisses()
    expect(await covers.urlFor({ cover: sig, hosts: ['a.example'] })).toBe('blob:door/1')
    expect(cover).toHaveBeenCalledTimes(2)

    const wrong = vi.fn(async () => png(9))
    const strict = new JournalDoorCovers({ cover: wrong })
    expect(await strict.urlFor({ cover: sig, hosts: ['a.example'] })).toBeNull()
    strict.forgetMisses()
    expect(await strict.urlFor({ cover: sig, hosts: ['a.example'] })).toBeNull()
    expect(wrong).toHaveBeenCalledTimes(1)
  })

  it('one read per signature, shared, and every URL let go together', async () => {
    const still = png(6)
    const sig = await sha(still)
    const cover = vi.fn(async () => still)
    const covers = new JournalDoorCovers({ cover })
    const [one, two] = await Promise.all([covers.urlFor({ cover: sig, hosts: ['a.example'] }), covers.urlFor({ cover: sig, hosts: ['a.example'] })])
    expect(one).toBe('blob:door/1')
    expect(two).toBe(one)
    expect(await covers.urlFor({ cover: sig, hosts: ['a.example'] })).toBe(one)
    expect(covers.known(sig)).toBe(one)
    expect(cover).toHaveBeenCalledTimes(1)
    covers.dispose()
    expect(revoked).toEqual(['blob:door/1'])
    expect(await covers.urlFor({ cover: sig, hosts: ['a.example'] })).toBeNull()
  })
})

describe('the door\'s wall, drawn', () => {
  const mounted = (actions: Parameters<typeof journalDoorWall>[0] = {}) => {
    const view = journalDoorWall(actions, say)
    document.body.append(view.element)
    return view
  }

  it('counts only above zero: the head, and each band', () => {
    const view = mounted()
    view.update({
      groups: [group([card(), card({ sig: key('d'), writer: { key: key('2'), host: 'door.example', name: 'Ben' } })]), group([card({ sig: key('e'), cigar: '' })], { cigar: '', label: '' })],
      zone: 'door.example', loading: false,
    })
    expect(text(view.element, '.hc-journal-wall-total')).toEqual(['3 entries · 1 cigar'])
    expect(text(view.element, '.hc-journal-wall-counts')).toEqual(['2 entries · 2 writers', '1 entry · 1 writer'])
    expect(text(view.element, '.hc-journal-wall-lead')).toEqual(['Smokes shared on door.example, gathered by cigar.'])
    expect(text(view.element, '.hc-journal-wall-group-name')).toEqual(['Padrón 1964 Torpedo', ENGLISH['journal.wall.group.unnamed']])
    expect(journalDoorHeadWords(say, '', []).total).toBe('')
    view.update({ groups: [], zone: 'door.example', loading: false })
    expect(view.element.textContent).not.toMatch(/\b0\b/)
    expect(text(view.element, '.hc-journal-wall-total')).toEqual([''])
  })

  it('an empty wall is a pinned card: pressed as a whole to begin an entry where it can, inviting nothing where it cannot', () => {
    const write = vi.fn()
    const view = mounted({ write })
    view.update({ groups: [], zone: 'door.example', loading: false })
    expect(text(view.element, '.hc-journal-wall-note-title')).toEqual([ENGLISH['journal.wall.door.empty.title']])
    expect(text(view.element, '.hc-journal-wall-note-body')).toEqual([say('journal.wall.door.empty.body', { zone: 'door.example' })])
    view.element.querySelector<HTMLButtonElement>('[data-part="write"]')?.click()
    expect(write).toHaveBeenCalledTimes(1)
    view.element.querySelector<HTMLElement>('.hc-journal-wall-note-body')!.click()
    expect(write).toHaveBeenCalledTimes(2)
    expect(view.element.querySelector('.hc-journal-wall-note')!.classList.contains('hc-journal-wall-pressable')).toBe(true)
    const quiet = mounted()
    quiet.update({ groups: [], zone: 'door.example', loading: false })
    expect(text(quiet.element, '.hc-journal-wall-note-title')).toEqual([ENGLISH['journal.wall.door.quiet.title']])
    expect(text(quiet.element, '.hc-journal-wall-note-body')).toEqual([say('journal.wall.door.quiet.body', { zone: 'door.example' })])
    expect(quiet.element.querySelector('[data-part="write"]')).toBeNull()
    expect(quiet.element.querySelector('.hc-journal-wall-note')!.classList.contains('hc-journal-wall-pressable')).toBe(false)
    quiet.update({ groups: [], zone: '', loading: false })
    expect(text(quiet.element, '.hc-journal-wall-note-body')).toEqual([ENGLISH['journal.wall.door.quiet.body-here']])
  })

  it('the ruled card rules every line of its words: the rule pitch is the line of the lead', () => {
    const line = TYPE.lead.size * TYPE.lead.line
    const rule = WALL_CSS.match(/\.hc-journal-wall-note-body\{[^}]*\}/)?.[0] ?? ''
    expect(rule).toContain(`${line}rem`)
    expect(rule).toMatch(/font:400 1\.125rem\/1\.5 /)
  })

  it('never empty while reading, nor while the zone did not answer: then a slip with Try again', () => {
    const retry = vi.fn()
    const view = mounted({ retry })
    view.update({ groups: [], zone: 'door.example', loading: true })
    expect(view.element.querySelector('.hc-journal-wall-note')).toBeNull()
    expect(text(view.element, '.hc-journal-wall-loading')).toEqual([ENGLISH['journal.wall.loading']])
    view.update({ groups: [], zone: 'door.example', loading: false, unreached: ['door.example'] })
    expect(view.element.querySelector('.hc-journal-wall-note')).toBeNull()
    expect((view.element.querySelector('.hc-journal-wall-notice') as HTMLElement).hidden).toBe(false)
    expect(text(view.element, '.hc-journal-wall-trouble-text')).toEqual([say('journal.wall.error.unreached', { hosts: 'door.example' })])
    view.element.querySelector<HTMLButtonElement>('[data-part="retry"]')?.click()
    expect(retry).toHaveBeenCalledTimes(1)
    // The note is pressed as a whole, and it is paper sealed in wax, not a banner with a glyph.
    view.element.querySelector<HTMLElement>('.hc-journal-wall-trouble-text')!.click()
    expect(retry).toHaveBeenCalledTimes(2)
    expect(view.element.querySelector('.hc-journal-wall-wax')?.getAttribute('aria-hidden')).toBe('true')
    expect(view.element.querySelector('.hc-journal-wall-trouble')?.textContent).not.toContain('!')
    view.update({ groups: [], zone: 'door.example', loading: false, failed: true })
    expect(text(view.element, '.hc-journal-wall-trouble-text')).toEqual([ENGLISH['journal.wall.error.failed']])
  })

  it('a card carries its words, and its window the still once it arrives, shown in place', () => {
    const cover = key('f')
    // The door asks for its stills (door-face.ts): a window is kept only where a still can come.
    const view = mounted({ want: () => undefined })
    view.update({ groups: [group([card({ cover }), card({ sig: key('d') })])], zone: 'door.example', loading: false })
    const laid = faces(view.element)
    // Named in the one shape every entry card is: its cigar and its day.
    const printed = entryCardName(say, card(), 'Padrón 1964 Torpedo')
    expect(laid.map(face => face.firstChild?.textContent)).toEqual([printed, printed])
    expect(text(view.element, '.hc-journal-wall-by')).toEqual(['by Ana', 'by Ana'])
    // A still on its way keeps its window; a card with no still has none.
    expect(laid.map(face => !!face.querySelector('.hc-journal-card-window'))).toEqual([true, false])
    expect(pictured(view.element)).toEqual([])
    const first = view.element.querySelector('.hc-journal-wall-card')
    view.picture(cover, 'blob:door/still')
    expect(pictureOf(laid[0]!)).toContain('blob:door/still')
    expect(pictureOf(laid[1]!)).toBe('')
    // Shown in place: nothing was drawn again.
    expect(view.element.querySelector('.hc-journal-wall-card')).toBe(first)
    // A redraw keeps the picture it knows.
    view.update({ groups: [group([card({ cover })])], zone: 'door.example', loading: false, pictures: new Map([[cover, 'blob:door/still']]) })
    expect(pictured(view.element)).toHaveLength(1)
    expect(pictured(view.element)[0]).toContain('blob:door/still')
  })

  it('a card whose still never came is a card of words in its own right', () => {
    const cover = key('f')
    const view = mounted()
    view.update({ groups: [group([card({ cover }), card({ sig: key('d') })])], zone: 'door.example', loading: false })
    const places = () => [...view.element.querySelectorAll<HTMLElement>('.hc-journal-wall-place')]
    expect(places().map(place => place.classList.contains('is-words'))).toEqual([false, false])
    expect(text(view.element, '.hc-journal-wall-back-cigar')).toEqual(['Padrón 1964 Torpedo', 'Padrón 1964 Torpedo'])
    view.missing(cover)
    expect(places().map(place => place.classList.contains('is-words'))).toEqual([true, false])
    // Drawn again, it stays a card of words; the picture coming after all puts it in the window again.
    view.update({ groups: [group([card({ cover }), card({ sig: key('d') })])], zone: 'door.example', loading: false })
    expect(places()[0]!.classList.contains('is-words')).toBe(true)
    view.picture(cover, 'blob:door/late')
    expect(places()[0]!.classList.contains('is-words')).toBe(false)
    expect(WALL_CSS).toContain('.hc-journal-wall-place.is-words .hc-journal-card-window{display:none;}')
  })

  it('every card wears its day in the page\'s words, never the tile\'s machine name', () => {
    const view = mounted()
    view.update({ groups: [group([card({ name: 'Dec 18, 2026' }), card({ sig: key('d'), name: '2026-12-18-d5aaa7' })])], zone: 'door.example', loading: false })
    const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(1_800_000_000_000))
    const names = faces(view.element).map(face => face.firstChild?.textContent ?? '')
    expect(new Set(names).size).toBe(1)
    expect(names[0]).toContain(day)
    expect(names[0]).toContain('Padrón 1964 Torpedo')
    expect(view.element.textContent).not.toContain('2026-12-18-d5aaa7')
  })

  it('the door and the wall lay the same card: one fixture, one drawing', async () => {
    const { journalWall } = await import('../wall-view.js')
    const groups = [group([card({ cover: key('f') }), card({ sig: key('d'), writer: { key: key('2'), host: 'door.example', name: 'Ben' } })])]
    const door = mounted()
    door.update({ groups, zone: 'door.example', loading: false })
    const wall = journalWall({ close: () => undefined }, say)
    document.body.append(wall.element)
    wall.update({ groups, loading: false, unsourced: false })
    const drawn = (root: HTMLElement): string[] => [...root.querySelectorAll<HTMLElement>('.hc-journal-wall-pile')].map(pile => pile.innerHTML)
    expect(drawn(door.element)).toEqual(drawn(wall.element))
    expect(door.element.classList.contains('hc-journal-wall')).toBe(true)
    wall.dispose()
  })

  it('the press that turns a card over is named by the entry, who wrote it and when', () => {
    const view = mounted({ want: () => undefined })
    view.update({ groups: [group([card({ cover: key('f') })])], zone: 'door.example', loading: false })
    const press = view.element.querySelector<HTMLButtonElement>('[data-part="front"]')!
    expect(press.textContent).toContain(entryCardName(say, card(), 'Padrón 1964 Torpedo'))
    expect(press.textContent).toContain('by Ana')
    expect(press.querySelector('.hc-journal-card-window')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('pressed, a card turns over; Escape and Turn back turn it face up; one at a time', () => {
    const open = vi.fn()
    const view = mounted({ open })
    view.update({ groups: [group([card(), card({ sig: key('d') })])], zone: 'door.example', loading: false })
    const [first, second] = [...view.element.querySelectorAll<HTMLElement>('.hc-journal-wall-card')]
    first!.querySelector<HTMLButtonElement>('[data-part="front"]')!.click()
    expect(first!.classList.contains('is-turned')).toBe(true)
    expect(first!.parentElement!.classList.contains('is-open')).toBe(true)
    expect(document.activeElement?.getAttribute('data-part')).toBe('open')
    expect(text(first!, '.hc-journal-wall-back-where')).toEqual([say('journal.wall.card.where', { hosts: 'door.example' })])
    // The back says what the front does not: the cigar, the whole day, every place it was offered.
    expect(text(first!, '.hc-journal-wall-back-sign')).toEqual(['by Ana'])
    expect(text(first!, '.hc-journal-wall-back-cigar')).toEqual(['Padrón 1964 Torpedo'])
    const stamp = first!.querySelector('.hc-journal-wall-postmark')!
    expect(stamp.getAttribute('aria-label')).toMatch(/2027/)
    expect(stamp.querySelectorAll('span')).toHaveLength(3)
    // Open lies on the slip under the card, not on the card.
    first!.parentElement!.querySelector<HTMLButtonElement>('[data-part="open"]')!.click()
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ sig: key('a') }))
    // Opening is not turning back.
    expect(first!.classList.contains('is-turned')).toBe(true)
    // The whole back is the press that turns it face up.
    first!.querySelector<HTMLElement>('.hc-journal-wall-back-name')!.click()
    expect(first!.classList.contains('is-turned')).toBe(false)
    first!.querySelector<HTMLButtonElement>('[data-part="front"]')!.click()
    second!.querySelector<HTMLButtonElement>('[data-part="front"]')!.click()
    expect(first!.classList.contains('is-turned')).toBe(false)
    expect(second!.classList.contains('is-turned')).toBe(true)
    second!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(second!.classList.contains('is-turned')).toBe(false)
    expect(document.activeElement?.getAttribute('data-part')).toBe('front')
    second!.querySelector<HTMLButtonElement>('[data-part="front"]')!.click()
    second!.querySelector<HTMLButtonElement>('[data-part="turn-back"]')!.click()
    expect(second!.classList.contains('is-turned')).toBe(false)
  })

  it('read only: no Hide, no sources, and no Close unless it may be left', () => {
    const view = mounted()
    view.update({ groups: [group([card()])], zone: 'door.example', loading: false })
    for (const part of ['hide', 'sources', 'close', 'undo', 'open']) expect(view.element.querySelector(`[data-part="${part}"]`), part).toBeNull()
    view.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    const close = vi.fn()
    const leavable = mounted({ close })
    leavable.element.querySelector<HTMLButtonElement>('[data-part="close"]')!.click()
    leavable.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(close).toHaveBeenCalledTimes(2)
  })

  it('focus survives a redraw', () => {
    const view = mounted()
    const groups = [group([card(), card({ sig: key('d') })])]
    view.update({ groups, zone: 'door.example', loading: false })
    view.element.querySelectorAll<HTMLButtonElement>('[data-part="front"]')[1]!.focus()
    view.update({ groups, zone: 'door.example', loading: false })
    expect((document.activeElement?.closest('.hc-journal-wall-card') as HTMLElement | null)?.dataset['sig']).toBe(key('d'))
  })

  it('anything pressed is at least the touch size, and a still is shown whole, at its own shape', () => {
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-mark,\.hc-journal-wall-press\{[^}]*min-width:2\.75rem;min-height:2\.75rem/)
    // An act on a turned card is a tag at least the touch size below the card it is tucked under.
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-act\{min-height:3\.5rem;[^}]*padding-top:1rem;/)
    // The window is cut to the still's own shape (decor/kit/still.ts STILL_CARD), so cover never slices it.
    const [wide, tall] = STILL_SHAPE.split('/').map(Number)
    expect(wide! / tall!).toBeCloseTo(STILL_CARD.width / STILL_CARD.height, 6)
    expect(WALL_CSS).toMatch(/\.hc-journal-wall-face\[data-size="full"\] \.hc-journal-card-window\{[^}]*aspect-ratio:4\/5;[^}]*background-size:cover;background-position:50% 50%;/)
    expect(WALL_CSS).not.toMatch(/background-position:50% 0;/)
    expect(WALL_CSS).toContain('@media (prefers-reduced-motion:reduce)')
  })
})

describe('the door\'s wall on screen', () => {
  const sigOf = async (bytes: Uint8Array) => sha(bytes)

  it('reads the zone, draws it, fetches each still once and shows it, and lets every picture go', async () => {
    const still = png(9)
    const cover = await sigOf(still)
    const fetched = vi.fn(async () => still)
    const zones: string[] = []
    const face = new JournalDoorFace({
      say,
      zone: () => 'door.example',
      io: { cover: fetched },
      read: async zone => { zones.push(zone); return { zone, groups: [group([card({ cover }), card({ sig: key('d'), cover })])] } },
    })
    const held: unknown[] = []
    EffectBus.on('keymap:hold', reason => held.push(reason))
    face.open()
    expect(document.getElementById(JOURNAL_DOOR_HOST_ID)).not.toBeNull()
    await until(() => pictured(document).length === 2)
    expect(zones).toEqual(['door.example'])
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(pictured(document).map(url => url.includes('blob:door/1'))).toEqual([true, true])
    expect(document.querySelector('[data-part="close"]')).toBeNull()
    face.close()
    expect(document.getElementById(JOURNAL_DOOR_HOST_ID)).toBeNull()
    expect(revoked).toEqual(['blob:door/1'])
    expect(held).toEqual([{ reason: 'journal-door' }])
  })

  it('asks for at most HOST_CONCURRENCY covers at once, and asks for every one in the end', async () => {
    const stills = await Promise.all(Array.from({ length: 20 }, (_, n) => png(20 + n)).map(async bytes => ({ bytes, sig: await sha(bytes) })))
    const bySig = new Map(stills.map(one => [one.sig, one.bytes]))
    let inFlight = 0
    let most = 0
    const waiting: (() => void)[] = []
    const fetched = vi.fn(async (_host: string, sig: string) => {
      inFlight++
      most = Math.max(most, inFlight)
      await new Promise<void>(resolve => waiting.push(resolve))
      inFlight--
      return bySig.get(sig) ?? null
    })
    const cards = stills.map((one, n) => card({ sig: (n + 1).toString(16).padStart(64, 'a'), cover: one.sig }))
    const face = new JournalDoorFace({ say, zone: () => 'door.example', io: { cover: fetched }, read: async zone => ({ zone, groups: [group(cards)] }) })
    face.open()
    await settle()
    expect(fetched).toHaveBeenCalledTimes(HOST_CONCURRENCY)
    expect(face.asking).toBe(HOST_CONCURRENCY)
    const shown = () => pictured(document).length
    for (let round = 0; round < 60 && (waiting.length || shown() < 20); round++) {
      for (const go of waiting.splice(0)) go()
      await settle()
      expect(inFlight).toBeLessThanOrEqual(HOST_CONCURRENCY)
      expect(face.asking).toBeLessThanOrEqual(HOST_CONCURRENCY)
    }
    expect(most).toBe(HOST_CONCURRENCY)
    expect(fetched).toHaveBeenCalledTimes(20)
    expect(pictured(document)).toHaveLength(20)
    face.close()
  })

  it('asks only for the stills of cards near the window', async () => {
    const watchers: { callback: IntersectionObserverCallback; seen: Element[] }[] = []
    class Watcher {
      readonly seen: Element[] = []
      constructor(readonly callback: IntersectionObserverCallback) { watchers.push(this) }
      observe(target: Element): void { this.seen.push(target) }
      unobserve(target: Element): void { this.seen.splice(this.seen.indexOf(target), 1) }
      disconnect(): void { this.seen.length = 0 }
    }
    vi.stubGlobal('IntersectionObserver', Watcher)
    try {
      const stills = await Promise.all([png(41), png(42), png(43)].map(async bytes => ({ bytes, sig: await sha(bytes) })))
      const fetched = vi.fn(async (_host: string, sig: string) => stills.find(one => one.sig === sig)?.bytes ?? null)
      const cards = stills.map((one, n) => card({ sig: (n + 1).toString(16).padStart(64, 'a'), cover: one.sig }))
      const face = new JournalDoorFace({ say, zone: () => 'door.example', io: { cover: fetched }, read: async zone => ({ zone, groups: [group(cards)] }) })
      face.open()
      await settle()
      expect(fetched).not.toHaveBeenCalled()
      const watcher = watchers.at(-1)!
      expect(watcher.seen).toHaveLength(3)
      const near = watcher.seen[1]!
      watcher.callback([{ isIntersecting: true, target: near } as unknown as IntersectionObserverEntry], watcher as unknown as IntersectionObserver)
      await settle()
      expect(fetched).toHaveBeenCalledTimes(1)
      expect(fetched.mock.calls[0]![1]).toBe(stills[1]!.sig)
      expect(watcher.seen).toHaveLength(2)
      face.close()
      expect(watcher.seen).toHaveLength(0)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('Try again asks again for a still that got no answer, and shows it', async () => {
    const still = png(50)
    const cover = await sha(still)
    let silent = true
    const fetched = vi.fn(async () => { if (silent) throw new Error('offline'); return still })
    const face = new JournalDoorFace({ say, zone: () => 'door.example', io: { cover: fetched }, read: async zone => ({ zone, groups: [group([card({ cover })])] }) })
    face.open()
    await settle()
    expect(fetched).toHaveBeenCalledTimes(1)
    const place = () => document.querySelector<HTMLElement>('.hc-journal-wall-place')!
    expect(place().classList.contains('is-words')).toBe(true)
    silent = false
    face.retry()
    await until(() => pictured(document).length === 1)
    expect(fetched).toHaveBeenCalledTimes(2)
    expect(pictured(document)[0]).toContain('blob:door/1')
    expect(place().classList.contains('is-words')).toBe(false)
    face.close()
  })

  it('with no zone it does not go up unless it can be left, and then never calls the wall empty', async () => {
    const read = vi.fn(async (zone: string) => ({ zone, groups: [] }))
    const held: unknown[] = []
    EffectBus.on('keymap:hold', reason => held.push(reason))
    const stuck = new JournalDoorFace({ say, zone: () => '', read })
    stuck.open()
    expect(stuck.isOpen).toBe(false)
    expect(document.getElementById(JOURNAL_DOOR_HOST_ID)).toBeNull()
    expect(held).toEqual([])
    const leavable = new JournalDoorFace({ say, zone: () => '', leavable: true, read })
    leavable.open()
    await settle()
    expect(leavable.isOpen).toBe(true)
    expect(read).not.toHaveBeenCalled()
    expect(document.querySelector('.hc-journal-wall-note')).toBeNull()
    expect(text(document, '.hc-journal-wall-trouble-text')).toEqual([ENGLISH['journal.wall.error.failed']])
    expect(document.querySelector('[data-part="close"]')).not.toBeNull()
    leavable.close()
  })

  it('a zone that did not answer is read again on Try again; then the invitation', async () => {
    let answer: 'none' | 'empty' = 'none'
    const face = new JournalDoorFace({
      say, zone: () => 'door.example',
      read: async zone => answer === 'none' ? { zone, groups: [], unreached: [zone] } : { zone, groups: [] },
    })
    face.open()
    await settle()
    expect(document.querySelector('.hc-journal-wall-note')).toBeNull()
    answer = 'empty'
    document.querySelector<HTMLButtonElement>('[data-part="retry"]')!.click()
    await settle()
    expect(document.querySelector('.hc-journal-wall-note')).not.toBeNull()
    face.close()
  })

  it('leavable, it has Close and Escape, and gives focus back', async () => {
    const before = document.createElement('button')
    document.body.append(before)
    before.focus()
    const face = new JournalDoorFace({ say, zone: () => '', leavable: true, read: async zone => ({ zone, groups: [] }) })
    face.open()
    await settle()
    document.querySelector<HTMLElement>('.hc-journal-door')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(face.isOpen).toBe(false)
    expect(document.activeElement).toBe(before)
  })
})

describe('the door says only the journal\'s words', () => {
  it('its fragment is sound in every locale the shell ships', () => {
    const locales = shippedLocales(paths.catalogs)
    expect(locales.length).toBe(14)
    expect(fragmentProblems(DOOR_WORDS, locales)).toEqual([])
    for (const locale of locales.filter(one => one !== 'en')) {
      for (const [word, english] of Object.entries(DOOR_WORDS['en']!)) expect(DOOR_WORDS[locale]![word], `${locale} ${word}`).not.toBe(english)
    }
  })

  it('every word it says is a key a fragment carries', async () => {
    const view = journalDoorWall({ close: () => undefined, retry: () => undefined, open: () => undefined, write: () => undefined }, say)
    document.body.append(view.element)
    view.update({ groups: [group([card(), card({ sig: key('d'), writer: { key: key('2'), host: 'x.example', typed: 'Cy' } })]), group([card({ sig: key('e'), cigar: '' })], { cigar: '', label: '' })], zone: 'door.example', loading: false })
    view.update({ groups: [], zone: 'door.example', loading: false, unreached: ['door.example'] })
    view.update({ groups: [], zone: '', loading: false })
    const mute = journalDoorWall({}, say)
    mute.update({ groups: [], zone: 'door.example', loading: false })
    mute.update({ groups: [], zone: '', loading: false })
    view.update({ groups: [], zone: 'door.example', loading: true })
    const known = new Set(Object.keys(ENGLISH).map(word => word.replace(/\.(one|other)$/, '')))
    for (const word of new Set(asked)) expect(known.has(word), word).toBe(true)
  })
})

describe('colour lives in the look', () => {
  it('no file of the door carries a colour literal', () => {
    // index.ts is the generated barrel (run-prepare, git-ignored): not a file of the door.
    const sources = readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts') && name !== 'index.ts')
    expect(sources.length).toBe(3)
    for (const name of sources) {
      const code = readFileSync(join(here, name), 'utf8')
      expect(code, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![0-9a-zA-Z_-])/)
      expect(code, name).not.toMatch(/\brgba?\(|\bhsla?\(/)
    }
  })
})
