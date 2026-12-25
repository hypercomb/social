// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { JournalPages, type PagesEntry, type PagesIndex, type PagesIndexRow, type PagesOther, type PagesRoom } from './journal-pages.js'
import { forgetStanding } from './pages-keep.js'

const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await new Promise(done => setTimeout(done, 0)) }

const other = (sig: string, title: string, when: number, more: Partial<PagesOther> = {}): PagesOther =>
  ({ sig, title, when, by: 'ines.example', read: async () => ({ words: title, marks: null, pictures: [], picture: async () => null }), ...more })

interface Laid { rows: readonly PagesIndexRow[]; state: string }
let pages: JournalPages | null = null

function room(more: Partial<PagesRoom> = {}): { room: PagesRoom; index: PagesIndex; laid: Laid[] } {
  const host = document.createElement('div')
  document.body.append(host)
  const laid: Laid[] = []
  const index: PagesIndex = { element: document.createElement('div'), lay: (rows, state) => { laid.push({ rows, state }) } }
  index.element.className = 'the-list'
  const made: PagesRoom = {
    host, ready: Promise.resolve(), things: () => [], aids: () => [], words: () => '',
    write: () => undefined, open: () => undefined, choose: () => undefined,
    writes: true, leaves: false, index,
    others: { near: false, read: async () => ({ entries: [other('b'.repeat(64), 'Ines', 20), other('c'.repeat(64), 'Sam', 30)], missing: false }) },
    ...more,
  }
  return { room: made, index, laid }
}

const leaves = (): string[] => [...document.querySelector('.hc-journal-pages-strip')!.children].map(one => (one as HTMLElement).dataset['leaf']!)
const shown = (): HTMLElement => [...document.querySelector('.hc-journal-pages-strip')!.children].find(one => !(one as HTMLElement).inert) as HTMLElement
const tab = (view: string): void => { document.querySelector<HTMLElement>(`[role="tab"][data-view="${view}"]`)!.click() }

beforeEach(() => { forgetStanding() })
afterEach(() => { pages?.drop(); pages = null; document.body.replaceChildren() })

describe('a room that lists everyone\u2019s entries', () => {
  it('has the list as the leaf All entries opens on, with every entry on it, newest first', async () => {
    const at = room()
    pages = new JournalPages(at.room)
    await settle()
    expect(leaves().slice(0, 2)).toEqual(['add', 'index'])
    tab('all')
    await settle()
    expect(shown().dataset['leaf']).toBe('index')
    expect(shown().querySelector('.the-list')).toBe(at.index.element)
    const last = at.laid.at(-1)!
    expect(last.state).toBe('')
    expect(last.rows.map(one => [one.title, one.by, one.mine, one.posted, one.sig.slice(0, 1)])).toEqual([
      ['Sam', 'ines.example', false, true, 'c'], ['Ines', 'ines.example', false, true, 'b'],
    ])
    // The list is something to turn to: no leaf says there is nothing.
    expect(leaves()).toEqual(['add', 'index', 'all', 'all'])
  })

  it('turns to an entry\u2019s own page when the room says a row was pressed', async () => {
    const at = room()
    pages = new JournalPages(at.room)
    await settle()
    tab('all')
    await settle()
    at.laid.at(-1)!.rows[1]!.go()
    expect(shown().dataset['leaf']).toBe('all')
    expect(shown().textContent).toContain('Ines')
    tab('all')
    expect(shown().dataset['leaf']).toBe('index')
  })

  it('lists the participant\u2019s own with the rest, the one on the page among them, and says while it still asks', async () => {
    const mine: PagesEntry[] = [
      { entry: ['a', 'one'], title: 'Mine, open', when: 40, posted: false, open: true, sig: 'd'.repeat(64) },
      { entry: ['a', 'two'], title: 'Mine, shared', when: 10, posted: true, open: false, sig: 'e'.repeat(64) },
    ]
    let answer: (read: { entries: PagesOther[]; missing: boolean }) => void = () => undefined
    const at = room({
      words: () => 'Mine, open',
      entries: { list: async () => mine, read: async () => null, open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive' },
      others: { near: false, read: () => new Promise(done => { answer = done }) },
    })
    pages = new JournalPages(at.room)
    await settle()
    tab('all')
    await settle()
    expect(at.laid.at(-1)!.state).toBe('busy')
    expect(at.laid.at(-1)!.rows.map(one => [one.title, one.mine, one.posted])).toEqual([['Mine, open', true, false], ['Mine, shared', true, true]])
    answer({ entries: [other('b'.repeat(64), 'Ines', 20)], missing: true })
    await settle()
    expect(at.laid.at(-1)!.state).toBe('unreached')
    expect(at.laid.at(-1)!.rows.map(one => one.title)).toEqual(['Mine, open', 'Ines', 'Mine, shared'])
    at.laid.at(-1)!.rows[0]!.go()
    expect(shown().dataset['leaf']).toBe('page')
  })

  it('is only there for everyone\u2019s entries, and a room without one is swiped as before', async () => {
    const at = room({ entries: { list: async () => [], read: async () => null, open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive' } })
    pages = new JournalPages(at.room)
    await settle()
    tab('mine')
    await settle()
    expect(leaves()).not.toContain('index')
    pages.drop(); pages = null
    document.body.replaceChildren()
    forgetStanding()
    const { index: _none, ...plain } = room().room
    pages = new JournalPages(plain)
    await settle()
    tab('all')
    await settle()
    expect(leaves()).toEqual(['add', 'all', 'all'])
  })
})
