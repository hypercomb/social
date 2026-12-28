// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PagesIndexRow } from '../revolucionstyle.com/decor/scene/pages/journal-pages.js'
import { makeCelebrationPage, type CelebrationDocument, type CelebrationPage } from './celebration-document.js'
import type { EntryType } from './celebration-entry.js'
import { fakeHive, type FakeHive } from './celebration-fake-hive.js'
import { celebrationKind } from './celebration-kinds.js'
import { celebrationList, initialOf, listedSays, type ListedPage } from './celebration-list.js'
import type { SharedPage } from './celebration-pool.js'
import { celebrationRoom } from './celebration-room.js'

const WORDS = { none: 'Nobody yet.', busy: 'One moment', unreached: 'Not reached.', shared: 'Published', untitled: 'Untitled' }
const row = (over: Partial<PagesIndexRow> = {}): PagesIndexRow => ({ title: 'Tom Marsh', when: 1_800_000_000, by: '', mine: true, posted: false, sig: 'a'.repeat(64), go: () => undefined, ...over })
const settle = (): Promise<void> => new Promise(done => setTimeout(done, 0))

afterEach(() => { document.body.replaceChildren() })

describe('the list of every page', () => {
  it('is a row for each: a face, who signed it, a line of it, and what it is, its day and who offers it', () => {
    const about: ListedPage = { kind: 'Memory', says: 'She taught me\nto row   on the lake.' }
    const list = celebrationList({ about: () => about, pictureSrc: async () => '', words: WORDS, locale: 'en' })
    list.lay([row(), row({ title: 'The Okafor family', sig: 'b'.repeat(64), by: 'ines.example', mine: false, posted: true })], '')
    const rows = [...list.element.querySelectorAll('li button')]
    expect(rows).toHaveLength(2)
    expect(rows[0]!.querySelector('.hc-cel-face')?.textContent).toBe('T')
    expect(rows[0]!.querySelector('.hc-cel-entry-name')?.textContent).toBe('Tom Marsh')
    expect(rows[0]!.querySelector('.hc-cel-entry-says')?.textContent).toBe('She taught me to row on the lake.')
    expect(rows[0]!.querySelector('.hc-cel-entry-where')?.textContent).toMatch(/^Memory · .*2027/)
    expect(rows[1]!.querySelector('.hc-cel-entry-where')?.textContent).toMatch(/ · ines\.example$/)
    expect(list.element.querySelector('.hc-cel-list-said')).toBeNull()
  })

  it('turns to a page when its row is pressed', () => {
    const go = vi.fn()
    const list = celebrationList({ about: () => null, pictureSrc: async () => '', words: WORDS })
    list.lay([row({ go })], '')
    list.element.querySelector<HTMLButtonElement>('button')!.click()
    expect(go).toHaveBeenCalledTimes(1)
  })

  it('shows a page\'s first picture as its face, asked for once however often it is laid', async () => {
    const pictureSrc = vi.fn(async () => 'blob:one')
    const about = (): ListedPage => ({ kind: 'Memory', says: 'Hers.', picture: 'c'.repeat(64), hosts: ['tom.example'] })
    const list = celebrationList({ about, pictureSrc, words: WORDS })
    list.lay([row()], 'busy')
    list.lay([row()], '')
    await settle()
    expect(pictureSrc).toHaveBeenCalledTimes(1)
    expect(pictureSrc).toHaveBeenCalledWith('c'.repeat(64), ['tom.example'])
    expect(list.element.querySelector<HTMLImageElement>('.hc-cel-face img')?.getAttribute('src')).toBe('blob:one')
  })

  it('says so when there are none, when they are still asked for, and when hosts did not answer', () => {
    const list = celebrationList({ about: () => null, pictureSrc: async () => '', words: WORDS })
    list.lay([], 'busy')
    expect(list.element.textContent).toBe('One moment')
    list.lay([], '')
    expect(list.element.textContent).toBe('Nobody yet.')
    list.lay([row({ title: '', sig: '' })], 'unreached')
    expect(list.element.querySelector('.hc-cel-entry-name')?.textContent).toBe('Untitled')
    expect(list.element.querySelector('.hc-cel-list-said')?.textContent).toBe('Not reached.')
  })

  it('is not drawn again while it says the same, and one of the keeper\'s own that is shared says so', () => {
    const list = celebrationList({ about: () => null, pictureSrc: async () => '', words: WORDS })
    list.lay([row({ posted: true })], '')
    const first = list.element.querySelector('button')
    list.lay([row({ posted: true })], '')
    expect(list.element.querySelector('button')).toBe(first)
    expect(first?.querySelector('.hc-cel-entry-where')?.textContent).toMatch(/ · Published$/)
  })

  it('cuts a long page to a line, and marks a face with the first letter of the name', () => {
    expect([...listedSays('a'.repeat(400))]).toHaveLength(161)
    expect(listedSays('a'.repeat(400)).endsWith('\u2026')).toBe(true)
    expect(initialOf('  élise ')).toBe('É')
    expect(initialOf('')).toBe('')
  })
})

describe('what the room tells the list of a page', () => {
  const ID = 'a'.repeat(32)
  let hive: FakeHive
  let doc: CelebrationDocument
  let types: EntryType[]

  beforeEach(async () => {
    hive = fakeHive()
    hive.layers.set('family', { name: 'family', children: ['family/ada'] })
    hive.layers.set('family/ada', { name: 'Ada Marsh' })
    const kind = await celebrationKind()
    doc = { id: ID, title: 'Ada Marsh', words: '', templates: kind.templates.map(one => one.sig) }
    types = [
      { template: kind.templates[0]!.template, ways: { memory: ['Memory'] } },
      { template: kind.templates[1]!.template, ways: { message: ['Message'] } },
    ]
  })

  it('is its kind, what it says and its first picture, for the pages kept here and the pages others offer', async () => {
    const page: CelebrationPage = { of: ID, meaning: 'life:condolence', values: { message: 'Thinking of you all.', signature: 'Ines' }, when: 1_800_000_000, salt: 'c'.repeat(16), pictures: ['d'.repeat(64)] }
    const made = await makeCelebrationPage(page)
    if (!made.ok) throw new Error('refused')
    const shared: SharedPage[] = [{ sig: made.sig, bytes: made.bytes, page: made.page, hosts: ['ines.example'] }]
    let about: ((sig: string) => ListedPage | null) | null = null
    const index = { element: document.createElement('div'), lay: () => undefined }
    const room = celebrationRoom({
      host: document.createElement('div'), route: ['family', 'ada'], celebration: doc, types, reads: false, writes: true, hive,
      called: () => '', shared: async () => shared, ownHost: async () => '', fetched: async () => null, edit: () => undefined, pick: async () => null,
      list: tells => { about = tells; return index },
    })
    expect(room.index).toBe(index)
    expect(about!(made.sig)).toBeNull()

    await room.others.read()
    expect(about!(made.sig)).toEqual({ kind: 'Message', says: 'Thinking of you all.', picture: 'd'.repeat(64), hosts: ['ines.example'] })

    room.write('Tom\nMemory: She taught me to row.')
    await room.settled()
    const mine = (await room.entries.list())[0]!
    expect(about!(mine.sig!)).toEqual({ kind: 'Memory', says: 'She taught me to row.' })
  })

  it('is left out where the celebration does not list', () => {
    const room = celebrationRoom({
      host: document.createElement('div'), route: ['family', 'ada'], celebration: doc, types, reads: false, writes: true, hive,
      called: () => '', shared: async () => [], ownHost: async () => '', fetched: async () => null, edit: () => undefined, pick: async () => null,
    })
    expect('index' in room).toBe(false)
  })
})
