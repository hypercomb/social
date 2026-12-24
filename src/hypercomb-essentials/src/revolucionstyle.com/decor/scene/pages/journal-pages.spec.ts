// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { JournalPages, type PagesRoom, type PagesThing } from './journal-pages.js'
import { forgetStanding, standingNow } from './pages-keep.js'
import { PAGES_ATTRIBUTE } from './pages-sheet.js'
import type { Heard } from './pages-model.js'

const thing = (name: string, called: string, answers: string[], more: Partial<PagesThing> = {}): PagesThing =>
  ({ name, called, ways: [called], tells: true, choices: async () => answers.map(label => ({ label })), ...more })

const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await new Promise(done => setTimeout(done, 0)) }

let pages: JournalPages | null = null
function room(more: Partial<PagesRoom> = {}): PagesRoom & { said: string; opened: string[]; down: number } {
  const host = document.createElement('div')
  document.body.append(host)
  const things = [
    thing('cigar', 'Cigar', ['Robusto One'], { names: true }),
    thing('strength', 'Strength', ['Mild', 'Full', 'Mild', 'a', 'b', 'c', 'd', 'e']),
    thing('flavour', 'Flavour', ['Cedar'], { own: true }),
    thing('photo', 'Photo', [], { tells: false }),
  ]
  const made: PagesRoom & { said: string; opened: string[]; down: number } = {
    said: '', opened: [], down: 0, host, place: 'journal', ready: Promise.resolve(),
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
    everyone: async (parent: HTMLElement) => { parent.append('the public list'); return () => { made.down++ } },
    ...more,
  }
  return made
}
const q = (part: string): HTMLElement | null => document.querySelector(`.hc-journal-pages-${part}`)
const tab = (view: string): void => { document.querySelector<HTMLElement>(`[role="tab"][data-view="${view}"]`)!.click() }
const row = (label: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.hc-journal-pages-row')].find(one => one.lastElementChild?.textContent === label)!

beforeEach(() => { forgetStanding() })
afterEach(() => { pages?.drop(); pages = null; document.body.replaceChildren() })

describe('the journal at phone width', () => {
  it('opens on the page, over the room, and takes itself down whole', async () => {
    const at = room()
    pages = new JournalPages(at)
    expect(at.host.hasAttribute(PAGES_ATTRIBUTE)).toBe(true)
    expect(q('read')).toBeTruthy()
    pages.drop(); pages = null
    expect(at.host.hasAttribute(PAGES_ATTRIBUTE)).toBe(false)
    expect(q('read')).toBeNull()
  })

  it('shows the page or the buttons, never both, and puts no pen down until the words are pressed', async () => {
    const at = room()
    at.said = 'Robusto One'
    pages = new JournalPages(at)
    await settle()
    const boxes = (): number => document.querySelectorAll('.hc-journal-pages textarea').length
    expect(document.querySelectorAll('.hc-journal-pages-icon')).toHaveLength(0)
    expect(boxes()).toBe(0)
    tab('icons')
    expect(document.querySelectorAll('.hc-journal-pages-icon')).toHaveLength(4)
    expect(q('read')).toBeNull()
    tab('page')
    expect(document.querySelectorAll('.hc-journal-pages-icon')).toHaveLength(0)
    expect(boxes()).toBe(0)
    expect(document.activeElement?.tagName).not.toBe('TEXTAREA')
    q('read')!.click()
    expect(boxes()).toBe(1)
    expect(document.activeElement?.tagName).toBe('TEXTAREA')
  })

  it('neither calls the page empty nor asks about it before its words are here', async () => {
    let here = (): void => undefined
    const at = room({ ready: new Promise<void>(done => { here = done }) })
    pages = new JournalPages(at)
    await settle()
    expect(q('invite')).toBeNull()
    tab('community'); tab('chat')
    expect(q('said')!.childElementCount).toBe(0)
    at.said = 'Robusto One'
    here(); await settle()
    expect(q('said')!.lastElementChild!.textContent).toBe('How strong was it?')
  })

  it('has an icon for every thing, each opening its own', () => {
    const at = room()
    pages = new JournalPages(at)
    tab('icons')
    const icons = [...q('grid')!.querySelectorAll<HTMLElement>('button')]
    expect(icons.map(one => one.dataset['name'])).toEqual(['cigar', 'strength', 'flavour', 'photo'])
    icons[3]!.click()
    expect(at.opened).toEqual(['photo'])
  })

  it('ticks and lets go of answers in the list, and Done is the page again', async () => {
    const at = room({})
    pages = new JournalPages(at)
    tab('list'); await settle()
    row('Robusto One').click()
    row('Full').click()
    expect(at.said).toBe('Robusto One\nStrength: Full')
    expect(row('Full').getAttribute('aria-checked')).toBe('true')
    row('Full').click()
    expect(at.said).toBe('Robusto One')
    row('Mild').click()
    q('finish')!.querySelector('button')!.click()
    expect(q('name')!.textContent).toBe('Robusto One')
    expect(q('part')!.textContent).toBe('StrengthMild')
  })

  it('deals the first answers, once each, and all of them when asked; the wheel is opened, never dealt', async () => {
    pages = new JournalPages(room())
    tab('list'); await settle()
    const group = document.querySelector<HTMLElement>('[data-name="strength"]')!
    expect(group.querySelectorAll('[role="checkbox"]')).toHaveLength(6)
    group.querySelector<HTMLElement>('[data-more]')!.click()
    expect(group.querySelectorAll('[role="checkbox"]')).toHaveLength(7)
    expect(document.querySelectorAll('[data-name="flavour"] [role="checkbox"]')).toHaveLength(0)
  })

  it('keeps the tab and its view, and opens community on everyone', async () => {
    const at = room()
    pages = new JournalPages(at)
    tab('community'); await settle()
    expect(q('everyone')!.textContent).toContain('the public list')
    tab('chat')
    expect(at.down).toBe(1)
    pages.drop()
    pages = new JournalPages(at)
    expect(standingNow('journal')).toMatchObject({ tab: 'community', community: 'chat' })
    expect(q('said')).toBeTruthy()
  })

  it('reads an entry opened from everyone as its page, and finds the list again on the way back', () => {
    pages = new JournalPages(room())
    tab('community')
    pages.drop()
    pages = new JournalPages(room({ place: 'journal/an-entry' }))
    expect(q('read')).toBeTruthy()
    pages.drop()
    pages = new JournalPages(room())
    expect(q('everyone')).toBeTruthy()
  })

  it('interviews: an answer pressed or typed is on the page, and the next thing is asked', async () => {
    const at = room()
    pages = new JournalPages(at)
    tab('community'); tab('chat'); await settle()
    q('answers')!.querySelector('button')!.click(); await settle()
    expect(at.said).toBe('Robusto One')
    const box = q('tell')!.querySelector('textarea')!
    box.value = 'quite full, then mild'
    q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect(at.said).toBe('Robusto One\nStrength: quite full, then mild')
  })

  it('writes what a model heard, where there is one', async () => {
    const hear = vi.fn(async (): Promise<Heard> => ({ name: 'Lancero', parts: [], story: 'A long night.', ask: 'How strong?' }))
    const at = room({ hear })
    pages = new JournalPages(at)
    tab('community'); tab('chat'); await settle()
    q('tell')!.querySelector('textarea')!.value = 'A Lancero, a long night'
    q('tell')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect(at.said).toBe('Lancero\n\nA long night.')
    expect(q('said')!.lastElementChild!.textContent).toBe('How strong?')
  })

  it('escape goes to the page, then is the scene\u2019s', () => {
    pages = new JournalPages(room())
    tab('icons')
    expect(pages.back()).toBe(true)
    expect(q('read')).toBeTruthy()
    expect(pages.back()).toBe(false)
  })

  it('a reader who may not write is offered nothing to add', async () => {
    pages = new JournalPages(room({ writes: false }))
    expect(q('read')!.querySelector('button')).toBeNull()
    tab('community'); await settle()
    expect(q('strip')).toBeNull()
  })
})

describe('sending an entry to the site, and what waits for its owner (D-52)', () => {
  it('sends nothing before it is asked and answered, and then says where it stands', async () => {
    const at = room()
    at.said = 'Robusto One'
    let standing: 'waiting' | null = null
    const send = vi.fn(async () => { standing = 'waiting'; return 'sent' as const })
    pages = new JournalPages({ ...at, sends: { at: async () => ({ host: 'site.example', standing }), send } })
    await settle()
    const first = q('send')!.querySelector('button')!
    first.click()
    expect(send).not.toHaveBeenCalled()
    expect(q('read'), 'asking opens no pen').toBeTruthy()
    const asked = q('send')!.querySelectorAll('button')
    expect(asked).toHaveLength(2)
    asked[0]!.click()
    await settle()
    expect(send).toHaveBeenCalledOnce()
    expect(q('send')!.querySelectorAll('button')).toHaveLength(0)
    expect(q('send')!.textContent).toBeTruthy()
  })

  it('says why it did not go, and keeps the way back', async () => {
    const at = room()
    at.said = 'Robusto One'
    pages = new JournalPages({ ...at, sends: { at: async () => ({ host: 'site.example', standing: null }), send: async () => 'full' as const } })
    await settle()
    q('send')!.querySelector('button')!.click()
    q('send')!.querySelector('button')!.click()
    await settle()
    q('send')!.querySelector('button')!.click()
    await settle()
    expect(q('send')!.querySelectorAll('button')).toHaveLength(1)
  })

  it('has no waiting list but the owner\'s', async () => {
    pages = new JournalPages(room())
    tab('community')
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
    tab('community')
    await settle()
    const view = document.querySelector<HTMLElement>('[data-view="waiting"]')!
    expect(view).toBeTruthy()
    view.click()
    await settle()
    q('entry-read')!.click()
    expect(q('read')!.textContent).toContain('A long evening')
    expect(publish).not.toHaveBeenCalled()
    expect(q('read')!.querySelector('textarea')).toBeNull()
    const acts = (): NodeListOf<HTMLElement> => q('send')!.querySelectorAll('button')
    acts()[1]!.click()
    await settle()
    expect(waits).toHaveBeenLastCalledWith(one, false)
    acts()[0]!.click()
    await settle()
    expect(waits).toHaveBeenLastCalledWith(one, true)
    acts()[0]!.click()
    await settle()
    expect(publish).toHaveBeenCalledExactlyOnceWith(one)
    // Stopping is asked about first.
    acts()[0]!.click()
    await settle()
    acts()[0]!.click()
    expect(waiting.stop).not.toHaveBeenCalled()
    acts()[0]!.click()
    await settle()
    expect(waiting.stop).toHaveBeenCalledOnce()
  })
})
