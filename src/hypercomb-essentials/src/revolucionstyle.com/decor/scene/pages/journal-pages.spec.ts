// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { JournalPages, type PagesEntries, type PagesEntry, type PagesOther, type PagesRoom, type PagesThing } from './journal-pages.js'
import { forgetStanding, standingNow } from './pages-keep.js'
import { PAGES_ATTRIBUTE } from './pages-sheet.js'
import type { Heard } from './pages-model.js'
import { wordInk } from '../../look/journal-look.js'

const thing = (name: string, called: string, answers: string[], more: Partial<PagesThing> = {}): PagesThing =>
  ({ name, called, ways: [called], tells: true, choices: async () => answers.map(label => ({ label })), ...more })

const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await new Promise(done => setTimeout(done, 0)) }

type Room = PagesRoom & { said: string; opened: string[]; others_: PagesOther[] }
const other = (sig: string, title: string, when: number, words = title): PagesOther & { asked: number } => {
  const one = { sig, title, when, by: 'Ana', asked: 0, read: async () => { one.asked++; return { words, marks: null, pictures: [], picture: async () => null } } }
  return one
}
const own = (name: string, more: Partial<PagesEntry> = {}): PagesEntry => ({ entry: ['journal', name], title: name, when: 5, posted: false, open: false, ...more })
const keeps = (list: () => PagesEntry[], more: Partial<PagesEntries> = {}): PagesEntries => ({
  list: async () => list(), read: async entry => ({ words: `${entry.at(-1)}, whole`, marks: null, pictures: [], picture: async () => null }),
  open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive', ...more,
})

let pages: JournalPages | null = null
function room(more: Partial<PagesRoom> = {}): Room {
  const host = document.createElement('div')
  document.body.append(host)
  const things = [
    thing('cigar', 'Cigar', ['Robusto One'], { names: true }),
    thing('strength', 'Strength', ['Mild', 'Full', 'Mild', 'a', 'b', 'c', 'd', 'e']),
    thing('flavour', 'Flavour', ['Cedar'], { own: true }),
    thing('photo', 'Photo', [], { tells: false }),
  ]
  const made: Room = {
    said: '', opened: [], host, ready: Promise.resolve(),
    things: () => things, aids: () => [], words: () => made.said,
    write: (words: string) => { made.said = words; pages?.changed() },
    open: (name: string) => { made.opened.push(name) },
    choose: (name: string, choice: { label: string }, on: boolean) => {
      const one = things.find(each => each.name === name)!
      const lines = made.said ? made.said.split('\n') : ['']
      if (one.names) lines[0] = choice.label
      else {
        const at = lines.findIndex(line => line.startsWith(`${one.called}:`))
        const now = at < 0 ? [] : lines[at]!.slice(one.called.length + 1).split(',').map(each => each.trim()).filter(Boolean)
        const next = on ? [...now, choice.label] : now.filter(each => each !== choice.label)
        const line = `${one.called}: ${next.join(', ')}`
        if (at < 0) lines.push(line); else if (next.length) lines[at] = line; else lines.splice(at, 1)
      }
      made.write(lines.join('\n'))
    },
    writes: true, leaves: false,
    others: { near: true, read: async () => ({ entries: made.others_, missing: false }) },
    others_: [],
    ...more,
  }
  return made
}
const q = (part: string): HTMLElement | null => document.querySelector(`.hc-journal-pages-${part}`)
const tab = (view: string): void => { document.querySelector<HTMLElement>(`[role="tab"][data-view="${view}"]`)!.click() }
const line = (text: string): HTMLButtonElement => [...document.querySelectorAll<HTMLButtonElement>('.hc-journal-pages-press')].find(one => one.textContent === text)!
const leaves = (): string[] => [...q('strip')!.children].map(one => (one as HTMLElement).dataset['leaf']!)
const shown = (): HTMLElement => [...q('strip')!.children].find(one => !(one as HTMLElement).inert) as HTMLElement
const turn = (by: 1 | -1): void => { q('foot')!.querySelector<HTMLElement>(`[data-by="${by}"]`)!.click() }

beforeEach(() => { forgetStanding() })
afterEach(() => { pages?.drop(); pages = null; document.body.replaceChildren() })

describe('the journal\u2019s first leaf', () => {
  it('opens on the chat, over the room, and takes itself down whole', async () => {
    const at = room()
    pages = new JournalPages(at)
    await settle()
    expect(at.host.hasAttribute(PAGES_ATTRIBUTE)).toBe(true)
    expect(shown().dataset['leaf']).toBe('add')
    expect(q('chat')!.hidden).toBe(false)
    pages.drop(); pages = null
    expect(at.host.hasAttribute(PAGES_ATTRIBUTE)).toBe(false)
    expect(q('strip')).toBeNull()
  })

  it('says how to begin, a line for each thing, and how to read the others', async () => {
    pages = new JournalPages(room())
    await settle()
    const said = [...q('said')!.querySelectorAll('.hc-journal-pages-lines>*')].map(one => one.textContent)
    expect(said).toEqual([
      'Welcome to the cigar journal. Here is what you can do:', 'Add a new journal entry', 'Use the app instead',
      'Swipe left or right, or use the arrows, to read the other entries. Choose \u201cMy entries\u201d or \u201cAll entries\u201d at the bottom.',
    ])
    line('Use the app instead').click()
    expect(q('app')!.hidden).toBe(false)
    expect(document.querySelector('[data-view="app"]')!.getAttribute('aria-selected')).toBe('true')
    expect(standingNow().add).toBe('app')
  })

  it('begins a new entry, or carries on with the one on the page', async () => {
    const at = room()
    at.said = 'Robusto One'
    const open = vi.fn(async () => { at.said = '' })
    pages = new JournalPages({ ...at, words: () => at.said, entries: keeps(() => [], { open }) })
    await settle()
    line('Carry on with \u201cRobusto One\u201d').click(); await settle()
    expect(open).not.toHaveBeenCalled()
    expect(q('log')!.lastElementChild!.textContent).toBe('How strong was it?')
    pages.drop()
    pages = new JournalPages({ ...at, words: () => at.said, entries: keeps(() => [], { open }) })
    await settle()
    line('Add a new journal entry').click(); await settle()
    expect(open).toHaveBeenCalledExactlyOnceWith(null)
    expect(q('log')!.lastElementChild!.textContent).toBe('Which cigar was it?')
  })

  it('puts what is typed before anything is chosen on a new entry, never on an older one', async () => {
    const at = room()
    at.said = 'Robusto One\nStrength: Mild'
    const open = vi.fn(async () => { at.said = '' })
    pages = new JournalPages({ ...at, entries: keeps(() => [], { open }) })
    await settle()
    q('tell')!.querySelector('textarea')!.value = 'It tasted of cedar'
    q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect(open).toHaveBeenCalledOnce()
    expect(at.said).toBe('\nIt tasted of cedar')
  })

  it('has an icon for every thing, each opening its own, and marks what the page says', async () => {
    const at = room()
    pages = new JournalPages(at)
    await settle()
    tab('app')
    const icons = [...q('grid')!.querySelectorAll<HTMLElement>('button')]
    expect(icons.map(one => one.dataset['name'])).toEqual(['cigar', 'strength', 'flavour', 'photo'])
    icons[3]!.click()
    expect(at.opened).toEqual(['photo'])
    at.write('Robusto One')
    expect(icons.map(one => one.hasAttribute('data-said'))).toEqual([true, false, false, false])
    expect(line('Adding to \u201cRobusto One\u201d')).toBeTruthy()
  })

  it('never calls an entry by a third\u2019s heading: its first line that is none, else untitled (D-55)', async () => {
    const at = room()
    pages = new JournalPages(at)
    await settle()
    tab('app')
    at.write('\nFirst third:\nFlavour: Cedar\nSweet from the start.')
    expect(line('Adding to \u201cFlavour: Cedar\u201d')).toBeTruthy()
    at.write('Erstes Drittel:\n\nLetztes Drittel\uff1a')
    expect(line('Adding to \u201cUntitled\u201d')).toBeTruthy()
    at.write('First third: cedar all the way')
    expect(line('Adding to \u201cFirst third: cedar all the way\u201d')).toBeTruthy()
  })

  it('nor by the heading of any other point of its smoke: a measure, a named point, a smoker\u2019s own word with its measure', async () => {
    const at = room()
    pages = new JournalPages(at)
    await settle()
    tab('app')
    at.write('\n25 min:\nBurn: Canoed\nIt ran down one side.')
    expect(line('Adding to \u201cBurn: Canoed\u201d')).toBeTruthy()
    at.write('Halfway:\n\nThe band came off, 60%:')
    expect(line('Adding to \u201cUntitled\u201d')).toBeTruthy()
    // A heading nobody can place is a line like any other, as it ever was.
    at.write('Retrohale:\nOily')
    expect(line('Adding to \u201cRetrohale:\u201d')).toBeTruthy()
  })

  it('a story told to the chat is the whole smoke\u2019s, never the last point\u2019s comment', async () => {
    const hear = vi.fn(async (): Promise<Heard> => ({ name: '', parts: [], story: 'A long night.', ask: '' }))
    const at = room({ hear, fixed: () => true })
    at.said = 'Lancero\nStrength: Mild\n\n25 min:\nStrength: Full'
    pages = new JournalPages(at)
    await settle()
    q('tell')!.querySelector('textarea')!.value = 'It was a long night'
    q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect(at.said).toBe('Lancero\nStrength: Mild\n\nA long night.\n\n25 min:\nStrength: Full')
  })

  it('puts no pen down until it is asked for, and then over all of it', async () => {
    const at = room()
    pages = new JournalPages(at)
    await settle()
    const box = (): HTMLTextAreaElement | null => document.querySelector('.hc-journal-pages-edit textarea')
    expect(box()).toBeNull()
    tab('app')
    line('Write on the page').click()
    expect(document.activeElement).toBe(box())
    box()!.value = 'Robusto One\nStrength: Full\n\nSlow.'
    box()!.dispatchEvent(new Event('input'))
    expect(q('inks')!.textContent, 'what is read is what is typed').toBe(box()!.value)
    pages.back()
    expect(at.said).toBe('Robusto One\nStrength: Full\n\nSlow.')
    expect(shown().dataset['leaf']).toBe('page')
  })

  it('interviews: an answer pressed or typed is on the page, and the next thing is asked', async () => {
    const at = room()
    pages = new JournalPages(at)
    await settle()
    line('Add a new journal entry').click(); await settle()
    line('Robusto One').click(); await settle()
    expect(at.said).toBe('Robusto One')
    q('tell')!.querySelector('textarea')!.value = 'quite full, then mild'
    q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect(at.said).toBe('Robusto One\nStrength: quite full, then mild')
  })

  it('writes what a model heard, where there is one', async () => {
    const hear = vi.fn(async (): Promise<Heard> => ({ name: 'Lancero', parts: [], story: 'A long night.', ask: 'How strong?' }))
    const at = room({ hear })
    pages = new JournalPages(at)
    await settle()
    q('tell')!.querySelector('textarea')!.value = 'A Lancero, a long night'
    q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect(at.said).toBe('Lancero\n\nA long night.')
    expect(q('log')!.lastElementChild!.textContent).toBe('How strong?')
  })
})

describe('an entry on its scroll', () => {
  it('sets a title and its answers on one line, the title in its own ink, the name in red', async () => {
    const at = room()
    at.said = 'Robusto One\nStrength: Mild, Full\n\nA long evening.'
    pages = new JournalPages(at)
    await settle(); turn(1)
    expect(q('part')!.textContent).toBe('Strength: Mild, Full')
    expect(q('part')!.children, 'the title and its answers, side by side').toHaveLength(2)
    const css = (hex: string): string => { const one = document.createElement('i'); one.style.color = hex; return one.style.color }
    expect((q('part')!.firstElementChild as HTMLElement).style.color).toBe(css(wordInk('Strength')))
    expect(q('sheet')!.querySelectorAll('.hc-journal-pages-roller')).toHaveLength(2)
    expect(q('prose')!.textContent).toBe('A long evening.')
  })

  it('is what a place that is itself an entry opens on', async () => {
    const at = room({ fixed: () => true })
    at.said = 'Robusto One'
    pages = new JournalPages(at)
    await settle()
    expect(shown().dataset['leaf']).toBe('page')
    expect(pages.back()).toBe(false)
  })
})

describe('swiping through the entries', () => {
  it('lies the one being written first, then every other, newest first, each once', async () => {
    const at = room({ entries: keeps(() => [own('open', { open: true }), own('mine', { when: 7, sig: 'm' })]) })
    at.said = 'Robusto One'
    at.others_.push(other('a', 'Older', 3), other('b', 'Newer', 9), other('m', 'mine', 7))
    pages = new JournalPages(at)
    await settle()
    expect(leaves()).toEqual(['add', 'page', 'all', 'mine', 'all'])
    turn(1); turn(1); await settle()
    expect(shown().textContent).toContain('Newer')
    expect(shown().textContent).toContain('Ana')
    turn(1); await settle()
    expect(shown().textContent).toContain('mine, whole')
    turn(-1); turn(-1); turn(-1)
    expect(shown().dataset['leaf']).toBe('add')
    expect(q('foot')!.querySelector<HTMLButtonElement>('[data-by="-1"]')!.disabled).toBe(true)
  })

  it('reads only what is near', async () => {
    const at = room()
    at.others_.push(other('a', 'One', 9), other('b', 'Two', 8), other('c', 'Three', 7))
    pages = new JournalPages(at)
    await settle()
    const asked = (): number[] => at.others_.map(one => (one as ReturnType<typeof other>).asked)
    expect(asked()).toEqual([1, 0, 0])
    turn(1)
    expect(asked()).toEqual([1, 1, 0])
  })

  it('asks no other host for entries until the reader goes to see them', async () => {
    const read = vi.fn(async () => ({ entries: [], missing: false }))
    pages = new JournalPages(room({ others: { near: false, read } }))
    await settle()
    expect(read).not.toHaveBeenCalled()
    turn(1); await settle()
    expect(read).toHaveBeenCalledOnce()
    expect(shown().textContent).toBe('Nobody has published an entry yet.')
  })

  it('shows the participant\u2019s own, or all, and remembers which', async () => {
    const at = room({ entries: keeps(() => [own('mine')]) })
    at.others_.push(other('a', 'Theirs', 9))
    pages = new JournalPages(at)
    await settle()
    expect(leaves()).toEqual(['add', 'all', 'mine'])
    tab('mine'); await settle()
    expect(leaves()).toEqual(['add', 'mine'])
    expect(shown().dataset['leaf']).toBe('mine')
    pages.drop()
    pages = new JournalPages(at)
    await settle()
    expect(leaves()).toEqual(['add', 'mine'])
    expect(shown().dataset['leaf'], 'where an entry is added stands first').toBe('add')
  })

  it('says when some did not answer, and asks again', async () => {
    let missing = true
    const read = vi.fn(async () => ({ entries: [], missing }))
    pages = new JournalPages(room({ others: { near: true, read } }))
    await settle(); turn(1)
    missing = false
    line('Try again').click(); await settle()
    expect(read).toHaveBeenCalledTimes(2)
    expect(line('Try again')).toBeUndefined()
  })

  it('opens another of the participant\u2019s own to be changed', async () => {
    const at = room()
    const open = vi.fn(async () => { at.said = 'mine' })
    pages = new JournalPages({ ...at, entries: keeps(() => [own('mine', { open: at.said === 'mine' })], { open }) })
    await settle(); turn(1); await settle()
    line('Change this entry').click(); await settle()
    expect(open).toHaveBeenCalledExactlyOnceWith(['journal', 'mine'])
    expect(shown().dataset['leaf']).toBe('page')
    expect(leaves().filter(one => one === 'mine')).toHaveLength(0)
  })

  it('can take off a new entry as soon as it is kept', async () => {
    let tell = (): void => undefined, list: PagesEntry[] = []
    const at = room()
    pages = new JournalPages({ ...at, words: () => at.said, entries: keeps(() => list, { made: change => { tell = change; return () => undefined } }) })
    await settle()
    at.said = 'Robusto One'
    pages.changed(); turn(1)
    expect(line('Remove')).toBeUndefined()
    list = [own('robusto', { open: true, title: '' })]
    tell(); await settle()
    line('Remove').click()
    expect(shown().textContent).toContain('Robusto One')
  })

  it('removes one only when asked twice, and puts it back', async () => {
    let list = [own('mine')]
    const remove = vi.fn(async () => { list = []; return {} as never })
    const restore = vi.fn(async () => { list = [own('mine')]; return true })
    pages = new JournalPages(room({ entries: keeps(() => list, { remove, restore }) }))
    await settle(); tab('mine'); await settle()
    line('Remove').click()
    expect(remove).not.toHaveBeenCalled()
    line('Remove').click(); await settle()
    expect(remove).toHaveBeenCalledOnce()
    expect(shown().textContent).toContain('was removed')
    line('Undo').click(); await settle()
    expect(restore).toHaveBeenCalledOnce()
    expect(shown().textContent).toContain('mine, whole')
  })

  it('opened another: what is removed is that one, though the list is still being read', async () => {
    const at = room()
    at.said = 'first'
    const pending = new Promise<PagesEntry[]>(() => undefined)
    let slow = false
    const remove = vi.fn(async () => null), list = [own('first', { open: true }), own('second')]
    const entries = keeps(() => list, { remove, list: () => slow ? pending : Promise.resolve(list), open: async () => { at.said = 'second'; slow = true } })
    pages = new JournalPages({ ...at, words: () => at.said, entries })
    await settle(); turn(1); turn(1); await settle()
    shown().querySelectorAll<HTMLButtonElement>('.hc-journal-pages-press')[0]!.click(); await settle()
    expect(shown().dataset['leaf']).toBe('page')
    const remover = (): HTMLButtonElement => [...shown().querySelectorAll<HTMLButtonElement>('.hc-journal-pages-press')].find(one => one.textContent === 'Remove')!
    remover().click(); remover().click(); await settle()
    expect(remove).toHaveBeenCalledExactlyOnceWith(['journal', 'second'])
  })

  it('stood on the entry itself: typed words are its own, and taking it off makes no other', async () => {
    const at = room({ fixed: () => true })
    at.said = 'Robusto One'
    const open = vi.fn(async () => undefined), remove = vi.fn(async () => ({}) as never)
    pages = new JournalPages({ ...at, words: () => at.said, entries: keeps(() => [own('robusto', { open: true })], { open, remove }) })
    await settle()
    tab('chat')
    q('tell')!.querySelector('textarea')!.value = 'It tasted of cedar'
    q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect(open).not.toHaveBeenCalled()
    expect(at.said).toBe('Robusto One\n\nIt tasted of cedar')
    line('Remove').click(); line('Remove').click(); await settle()
    expect(remove).toHaveBeenCalledOnce()
    expect(open).not.toHaveBeenCalled()
    expect(shown().dataset['leaf']).toBe('gone')
    expect(document.activeElement).toBe(line('Undo'))
  })

  it('a new entry is a new one, though the one open shows no words', async () => {
    const open = vi.fn(async () => undefined)
    pages = new JournalPages(room({ entries: keeps(() => [own('timed', { open: true, title: '' })], { open }) }))
    await settle()
    line('Add a new journal entry').click(); await settle()
    expect(open).toHaveBeenCalledExactlyOnceWith(null)
  })

  it('what is typed while the page is still being read waits for it', async () => {
    let read = (): void => undefined
    const at = room({ ready: new Promise<void>(done => { read = done }) })
    const open = vi.fn(async () => { at.said = '' })
    pages = new JournalPages({ ...at, words: () => at.said, entries: keeps(() => [], { open }) })
    await settle()
    q('tell')!.querySelector('textarea')!.value = 'It tasted of cedar'
    q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect(at.said).toBe('')
    at.said = 'An older one'
    read(); await settle()
    expect(open).toHaveBeenCalledOnce()
    expect(at.said).toBe('\nIt tasted of cedar')
  })

  it('says it is also taken back from everyone, once it is posted', async () => {
    let tell = (): void => undefined, posted = false
    const at = room({ watch: change => { tell = change; return () => undefined } })
    at.said = 'Robusto One'
    const said = (): ReadonlySet<string> => new Set(posted ? ['stamp'] : [])
    pages = new JournalPages({ ...at, words: () => at.said, kept: () => ({ marks: null, pictures: { name: 'photo', sigs: [] }, said: said() }), entries: keeps(() => [own('robusto', { open: true, posted })]) })
    await settle(); turn(1)
    posted = true
    tell(); await settle()
    line('Remove').click()
    expect(shown().textContent).toContain('also takes it back from everyone')
  })

  it('shows an entry of one\u2019s own once, changed since it was published or taken off', async () => {
    let list = [own('mine', { when: 7, sig: 'new' })]
    const at = room({ entries: keeps(() => list, { remove: async () => { list = []; return {} as never } }) })
    at.others_.push({ ...other('old', 'As it was', 7), mine: true }, other('same-second', 'Theirs', 7))
    pages = new JournalPages(at)
    await settle()
    expect(leaves()).toEqual(['add', 'mine', 'all'])
    turn(1); await settle()
    line('Remove').click(); line('Remove').click(); await settle()
    expect(leaves()).toEqual(['add', 'gone', 'all'])
    turn(1); await settle()
    expect(shown().textContent).toContain('Theirs')
  })

  it('keeps the focus on what was pressed at the foot', async () => {
    const at = room({ entries: keeps(() => [own('mine')]) })
    pages = new JournalPages(at)
    await settle()
    q('foot')!.querySelector<HTMLElement>('[data-view="mine"]')!.focus()
    tab('mine'); await settle()
    expect((document.activeElement as HTMLElement).dataset['view']).toBe('mine')
    q('foot')!.querySelector<HTMLElement>('[data-by="-1"]')!.focus(); turn(-1)
    expect((document.activeElement as HTMLElement).dataset['by']).toBe('1')
  })

  it('escape goes back to where an entry is added, then is the scene\u2019s', async () => {
    const at = room()
    at.said = 'Robusto One'
    pages = new JournalPages(at)
    await settle(); turn(1)
    expect(pages.back()).toBe(true)
    expect(shown().dataset['leaf']).toBe('add')
    expect(pages.back()).toBe(false)
  })

  it('a reader who may not write has the entries, and nothing to add', async () => {
    const at = room({ writes: false })
    at.others_.push(other('a', 'Theirs', 9))
    pages = new JournalPages(at)
    await settle()
    expect(leaves()).toEqual(['all'])
    expect(document.querySelector('[data-view="chat"]')).toBeNull()
    expect(line('Remove')).toBeUndefined()
  })
})

describe('sending an entry to the site, and what waits for its owner (D-52)', () => {
  it('sends nothing before it is asked and answered, and then says where it stands', async () => {
    const at = room()
    at.said = 'Robusto One'
    let standing: 'waiting' | null = null
    const send = vi.fn(async () => { standing = 'waiting'; return 'sent' as const })
    pages = new JournalPages({ ...at, sends: { at: async () => ({ host: 'site.example', standing }), send } })
    await settle(); turn(1)
    const first = q('finish')!.querySelector('button')!
    first.click()
    expect(send).not.toHaveBeenCalled()
    expect(q('read'), 'asking opens no pen').toBeTruthy()
    const asked = q('finish')!.querySelectorAll('button')
    expect(asked).toHaveLength(2)
    asked[0]!.click()
    await settle()
    expect(send).toHaveBeenCalledOnce()
    expect(q('finish')!.querySelector('[data-main]'), 'there is nothing left to send').toBeNull()
    expect(q('finish')!.textContent).toContain('Sent to site.example')
  })

  it('says why it did not go, and keeps the way back', async () => {
    const at = room()
    at.said = 'Robusto One'
    pages = new JournalPages({ ...at, sends: { at: async () => ({ host: 'site.example', standing: null }), send: async () => 'full' as const } })
    await settle(); turn(1)
    q('finish')!.querySelector('button')!.click()
    q('finish')!.querySelector('button')!.click()
    await settle()
    q('finish')!.querySelector('button')!.click()
    await settle()
    expect(q('finish')!.querySelectorAll('button')).toHaveLength(1)
  })

  it('from what waits, the page is still reached', async () => {
    const at = room({ waiting: { read: async () => ({ state: 'unpublished', page: '', entries: [], closed: false }) } as never })
    at.said = 'Robusto One'
    pages = new JournalPages(at)
    await settle(); tab('waiting'); await settle()
    expect(leaves()).toEqual(['add', 'waiting'])
    tab('app'); line('Adding to \u201cRobusto One\u201d').click()
    expect(shown().dataset['leaf']).toBe('page')
  })

  it('has no waiting list but the owner\'s', async () => {
    pages = new JournalPages(room())
    await settle()
    expect(document.querySelector('[data-view="waiting"]')).toBeNull()
  })

  it('shows the owner what waits, whole, and publishes only by a press', async () => {
    const one = { title: 'Cedar', when: 1_798_000_000, words: 'Robusto One\nA long evening', marks: null }
    const publish = vi.fn(async () => ({ ok: true as const }))
    const waits = vi.fn(async () => ({ ok: true as const }))
    const waiting = {
      read: async () => ({ state: 'open' as const, page: 'https://site.example', until: 1_799_000_000, entries: [one], closed: 0 }),
      take: async () => ({ ok: true as const }), stop: vi.fn(async () => ({ ok: true as const })), publish, waits,
    }
    pages = new JournalPages(room({ waiting }))
    await settle()
    const view = document.querySelector<HTMLElement>('[data-view="waiting"]')!
    expect(view).toBeTruthy()
    view.click()
    await settle()
    q('entry-read')!.click()
    expect(q('read')!.textContent).toContain('A long evening')
    expect(publish).not.toHaveBeenCalled()
    expect(q('read')!.querySelector('textarea')).toBeNull()
    const acts = (): NodeListOf<HTMLElement> => q('finish')!.querySelectorAll('button')
    acts()[1]!.click()
    await settle()
    expect(waits).toHaveBeenLastCalledWith(one, false)
    acts()[0]!.click()
    await settle()
    expect(waits).toHaveBeenLastCalledWith(one, true)
    acts()[0]!.click()
    await settle()
    expect(publish).toHaveBeenCalledExactlyOnceWith(one)
    // Back at the list, the row is for inviting people; stopping is under it, and is asked about first.
    acts()[0]!.click()
    await settle()
    expect(acts()[0]!.textContent).toBe('Share the link with visitors')
    acts()[1]!.click()
    expect(waiting.stop).not.toHaveBeenCalled()
    acts()[0]!.click()
    await settle()
    expect(waiting.stop).toHaveBeenCalledOnce()
  })

  it('says whom the owner follows and who follows them, and each can be left', async () => {
    const held = new Map([['ines.example', { follows: true, followsBack: true }], ['tom.example', { follows: false, followsBack: true }]])
    const following = {
      read: async () => [...held].map(([host, at]) => ({ host, ...at })),
      follow: vi.fn(async (typed: string) => { held.set(typed, { follows: true, followsBack: held.get(typed)?.followsBack ?? false }); return { came: 'followed' as const, host: typed, own: '' } }),
      unfollow: vi.fn(async (host: string) => { held.set(host, { ...held.get(host)!, follows: false }); return true }),
    }
    pages = new JournalPages(room({ following }))
    await settle()
    const icon = document.querySelector<HTMLElement>('[data-view="following"]')!
    expect([icon.textContent, icon.getAttribute('aria-label')]).toEqual(['', 'Following'])
    icon.click(); await settle()
    const rows = (): string[] => [...document.querySelectorAll<HTMLElement>('[data-leaf="following"] .hc-journal-pages-entry')].map(one => one.textContent!)
    expect(rows()).toEqual(['ines.exampleYou follow each otherStop following', 'tom.exampleFollows youFollow'])
    document.querySelector<HTMLElement>('[data-leaf="following"] .hc-journal-pages-entry button')!.click(); await settle()
    expect(following.unfollow).toHaveBeenCalledExactlyOnceWith('ines.example')
    expect(rows()[0]).toBe('ines.exampleFollows youFollow')
    const form = document.querySelector<HTMLFormElement>('[data-leaf="following"] form')!
    form.querySelector('input')!.value = 'ada.example'
    form.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect(following.follow).toHaveBeenCalledExactlyOnceWith('ada.example')
    expect(rows()[2]).toBe('ada.exampleYou follow themStop following')
  })

  it('shows a visitor nobody to follow', async () => {
    pages = new JournalPages(room())
    await settle()
    expect(document.querySelector('[data-view="following"]')).toBeNull()
  })

  it('gives the owner\'s link, and opens the AI by it only when the owner says so', async () => {
    let at: 'none' | 'off' | 'on' = 'none'
    const ai = vi.fn(async (on: boolean) => { at = on ? 'on' : 'off'; return { ok: true as const } })
    const done = async () => ({ ok: true as const })
    const waiting = {
      read: async () => ({ state: 'open' as const, page: 'https://site.example', link: 'https://site.example/a#post=x', ai: at, until: 1_799_000_000, entries: [], closed: 0 }),
      take: done, stop: done, publish: done, waits: done, ai,
    }
    pages = new JournalPages(room({ waiting }))
    await settle()
    const open = async (): Promise<string[]> => {
      document.querySelector<HTMLElement>('[data-view="waiting"]')!.click()
      await settle()
      return [...q('finish')!.querySelectorAll('button')].map(one => one.textContent!)
    }
    const press = async (text: string): Promise<void> => {
      [...q('finish')!.querySelectorAll('button')].find(one => one.textContent === text)!.click()
      await settle()
    }
    expect(await open(), 'a host with no AI to share offers none').toEqual(['Share the link with visitors', 'Show a code to scan', 'Stop taking entries'])
    at = 'off'
    pages.drop(); pages = new JournalPages(room({ waiting }))
    await settle()
    expect(await open()).toEqual(['Share the link with visitors', 'Show a code to scan', 'Let the link open the AI chat', 'Stop taking entries'])
    await press('Let the link open the AI chat')
    expect(ai).not.toHaveBeenCalled()
    expect(q('finish')!.textContent).toContain('site.example pays for it')
    await press('Let the link open the AI chat')
    expect(ai).toHaveBeenLastCalledWith(true)
    expect(q('finish')!.textContent).toContain('The link opens the AI chat too.')
    await press('Turn the AI chat off')
    expect(ai).toHaveBeenLastCalledWith(false)
  })

  it('tells a visitor that an AI reads what they type, before they type it', async () => {
    pages = new JournalPages(room({ hear: async () => null, hearsByLink: async () => true }))
    await settle()
    expect(document.body.textContent).toContain('An AI reads what you type here')
    pages.drop(); pages = new JournalPages(room({ hear: async () => null, hearsByLink: async () => false }))
    await settle()
    expect(document.body.textContent).not.toContain('An AI reads what you type here')
  })
})

// A NEWCOMER FINISHES THE SAME WAY WHEREVER THEY WROTE: one row, along the bottom, over the bar.
describe('the row a page is finished on', () => {
  const finish = (): string[] => [...q('finish')!.querySelectorAll('button')].map(one => one.textContent!)
  const sends = (more: Partial<{ standing: 'waiting' | null }> = {}) => {
    const at = { standing: null as 'waiting' | null, ...more }
    return { at: async () => ({ host: 'site.example', standing: at.standing }), send: vi.fn(async () => { at.standing = 'waiting'; return 'sent' as const }) }
  }

  it('stands between the pages and the bar, and holds nothing until there is something to finish', async () => {
    const at = room()
    pages = new JournalPages({ ...at, sends: { at: async () => null, send: async () => 'sent' as const } })
    await settle()
    expect(q('finish')!.nextElementSibling).toBe(q('foot'))
    expect(finish(), 'how to begin is a line in the chat, not a button here').toEqual([])
    expect([...q('said')!.querySelectorAll('button')].map(one => one.textContent)).toEqual(['Add a new journal entry', 'Use the app instead'])
    tab('app'); await settle()
    expect(finish()).toEqual([])
  })

  it('offers to send under the app and on the page, the same button', async () => {
    const at = room()
    at.said = 'Robusto One'
    pages = new JournalPages({ ...at, sends: sends() })
    await settle(); tab('app'); await settle()
    expect(finish()).toEqual(['Send it to site.example'])
    expect(q('finish')!.textContent).toContain('Only you can see this until you send it.')
    const button = q('finish')!.querySelector('button')
    turn(1)
    expect(q('finish')!.querySelector('button')).toBe(button)
  })

  it('stays out of the way while the chat is asking, and is there when it has asked everything', async () => {
    const at = room()
    const things = [thing('cigar', 'Cigar', [], { names: true }), thing('strength', 'Strength', [])]
    pages = new JournalPages(Object.assign(at, { things: () => things, sends: sends() }))
    await settle(); line('Add a new journal entry').click(); await settle()
    const box = q('tell')!.querySelector('textarea')!
    const say = async (text: string): Promise<void> => { box.value = text; q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle() }
    await say('Robusto One')
    expect(finish(), 'a question is still open').toEqual([])
    await say('Mild')
    expect(finish()).toEqual(['Send it to site.example'])
    const ends = (): number => [...q('log')!.children].filter(one => one.textContent!.startsWith('That is everything I ask')).length
    await say('It rained all evening.'); await say('We stayed out anyway.')
    expect(ends(), 'the end is said once').toBe(1)
    expect(q('log')!.lastElementChild!.textContent).toBe('That is on the page.')
    expect(at.said).toContain('We stayed out anyway.')
  })

  it('asks again for what the page cannot go without, with no way round it', async () => {
    const at = room()
    const things = [thing('cigar', 'Cigar', [], { names: true }), thing('strength', 'Strength', [])]
    pages = new JournalPages(Object.assign(at, { things: () => things, sends: sends(), lacks: () => at.said && !at.said.includes('Strength') ? ['strength'] : [] }))
    await settle(); line('Add a new journal entry').click(); await settle()
    const box = q('tell')!.querySelector('textarea')!
    box.value = 'Robusto One'; q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    line('Skip').click(); await settle()
    expect(q('log')!.lastElementChild!.textContent).toContain('One more thing before this can be sent.')
    expect(line('Skip')).toBeUndefined()
    // In the app the same thing is the row's own button.
    tab('app'); await settle()
    expect(finish()).toEqual(['Next: Strength'])
    q('finish')!.querySelector('button')!.click()
    expect(at.opened).toEqual(['strength'])
  })

  it('once sent says so, and begins another', async () => {
    const at = room({ entries: keeps(() => []) })
    at.said = 'Robusto One'
    const going = sends()
    pages = new JournalPages(Object.assign(at, { sends: going }))
    await settle(); tab('app'); await settle()
    q('finish')!.querySelector('button')!.click()
    expect(finish()).toEqual(['Send', 'Not now'])
    q('finish')!.querySelector('button')!.click(); await settle()
    expect(going.send).toHaveBeenCalledOnce()
    expect(q('finish')!.querySelector('[data-done]')!.textContent).toBe('Sent to site.example. Its owner will read it.')
    expect(finish()).toEqual(['Add a new journal entry'])
  })

  it('an entry kept and never sent says so, and is sent from where it is read', async () => {
    const open = vi.fn(async () => { at.said = 'Kept' })
    const at = room({ entries: keeps(() => [own('Kept')], { open }) })
    pages = new JournalPages(Object.assign(at, { sends: sends() }))
    await settle(); tab('mine'); await settle()
    expect(shown().textContent).toContain('Not sent yet')
    expect(finish()).toEqual(['Send this'])
    q('finish')!.querySelector('button')!.click(); await settle()
    expect(open).toHaveBeenCalledWith(['journal', 'Kept'])
    expect(finish()).toEqual(['Send', 'Not now'])
  })

  it('where nobody has written yet, a visitor is offered to', async () => {
    const at = room({ entries: keeps(() => []) })
    pages = new JournalPages(Object.assign(at, { sends: { at: async () => null, send: async () => 'sent' as const } }))
    await settle(); tab('all'); await settle()
    expect(shown().dataset['leaf']).toBe('last')
    expect(finish()).toEqual([])
    ;[...shown().querySelectorAll('button')].find(one => one.textContent === 'Add a new journal entry')!.click(); await settle()
    expect(shown().dataset['leaf']).toBe('add')
    expect(q('log')!.textContent).toContain('Which cigar was it?')
  })
})

describe('an entry\u2019s videos and voice notes (D-55)', () => {
  const CLIP = 'a'.repeat(64)

  it('a clip alone is an entry: its page is there while the entry names one, and goes with the last of them', async () => {
    let clips: Record<string, string[]> = { whole: [CLIP] }
    const at = room()
    pages = new JournalPages({ ...at, kept: () => ({ marks: null, pictures: { name: 'photo', sigs: [] }, said: new Set<string>(), ...(Object.keys(clips).length ? { clips } : {}) }) })
    await settle()
    expect(leaves()).toContain('page')
    // And where an entry is added, it is one being added to: never offered as a new one.
    tab('app')
    expect(line('Start a new entry')).toBeUndefined()
    clips = {}
    pages.changed(); await settle()
    expect(leaves()).not.toContain('page')
  })

  it('a room that keeps no clips is the journal it ever was', async () => {
    const at = room()
    at.said = 'Robusto One'
    pages = new JournalPages({ ...at, kept: () => ({ marks: null, pictures: { name: 'photo', sigs: [] }, said: new Set<string>() }) })
    await settle()
    expect(leaves()).toEqual(['add', 'page'])
    expect(pages.back()).toBe(false)
    pages.rest()
    expect(document.querySelector('.hc-journal-clips-take')).toBeNull()
    expect(document.querySelector('.hc-journal-clip')).toBeNull()
  })
})
