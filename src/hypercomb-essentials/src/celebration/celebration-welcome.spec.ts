// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WrittenLine, chunks } from './celebration-line.js'
import { celebrationCover, celebrationStory, type Welcome } from './celebration-welcome.js'
import { CELEBRATION_WORDS } from './celebration-words.js'

let up: Welcome | null = null
afterEach(() => { up?.dispose(); up = null; document.body.replaceChildren() })
const settle = (): Promise<void> => new Promise(done => setTimeout(done, 0))
const show = (one: Welcome): HTMLElement => { up = one; document.body.append(one.element); return one.element }
const buttons = (at: HTMLElement): string[] => [...at.querySelectorAll('button')].map(one => one.textContent ?? '')
const named = (at: HTMLElement, text: string): HTMLButtonElement => [...at.querySelectorAll('button')].find(one => one.textContent?.startsWith(text))!

describe('the story a network is met with', () => {
  const story = (people: { title: string; says: string; go(): void }[], over: { all?: () => void; find?: () => void } = {}): HTMLElement => show(celebrationStory({
    look: null, people: Promise.resolve(people), all: { label: 'All of them', go: over.all ?? (() => undefined) },
    own: { says: 'Kept by its own family.', lines: [{ label: 'Open a hive', go: () => undefined }] }, ways: [{ label: 'Find someone', go: over.find ?? (() => undefined) }],
  }))

  it('is all there as words, one heading to a step, and the way in stands from the first moment', () => {
    const find = vi.fn(), at = story([], { find })
    expect(at.querySelectorAll('h1')).toHaveLength(1)
    expect(at.querySelectorAll('h2')).toHaveLength(6)
    for (const drawn of at.querySelectorAll('canvas')) expect(drawn.getAttribute('aria-hidden')).toBe('true')
    named(at, 'Find someone').click()
    expect(find).toHaveBeenCalledOnce()
  })

  it('tells how one is begun only where it is asked', () => {
    const at = story([])
    expect(at.textContent).not.toContain('Kept by its own family.')
    named(at, CELEBRATION_WORDS['celebration.story.own.how']).click()
    expect(at.textContent).toContain('Kept by its own family.')
    expect(buttons(at)).toContain('Open a hive')
  })

  it('ends on the people who are here, a few by name and the rest behind one press', async () => {
    const went = vi.fn(), all = vi.fn()
    const at = story(Array.from({ length: 7 }, (_, i) => ({ title: `Person ${i}`, says: '', go: () => went(i) })), { all })
    await settle()
    expect(at.querySelectorAll('li')).toHaveLength(5)
    named(at, 'Person 2').click()
    expect(went).toHaveBeenCalledWith(2)
    named(at, 'All of them').click()
    expect(all).toHaveBeenCalledOnce()
  })

  it('says so where nobody is here yet', async () => {
    const at = story([])
    await settle()
    expect(at.textContent).toContain(CELEBRATION_WORDS['celebration.network.none'])
  })
})

describe('the cover of one celebration', () => {
  const cover = (voices: { words: string; by: string }[], writes = true): HTMLElement => show(celebrationCover({
    look: null, title: 'Ada Marsh', words: '1931 to 2026\nA gardener.', picture: Promise.resolve(''), writes, voices: Promise.resolve(voices), ways: [{ label: 'Add', go: () => undefined }], read: { label: 'Read', go: () => undefined },
  }))

  it('says whose it is and how many have written, as text and never as markup', async () => {
    const at = cover([{ words: '<b>Hello</b>', by: 'Tom' }, { words: 'She sang.', by: 'Ines' }])
    await settle()
    expect(at.querySelector('h1')?.textContent).toBe('Ada Marsh')
    expect(at.textContent).toContain('2 pages so far')
    expect(at.querySelector('b')).toBeNull()
    expect(buttons(at)).toEqual(['Add', 'Read'])
  })

  it('asks for the first words only where a page may be written', async () => {
    let at = cover([])
    await settle()
    expect(at.textContent).toContain(CELEBRATION_WORDS['celebration.cover.none'])
    // There is nothing to read yet, so nothing offers it.
    expect(buttons(at)).toEqual(['Add'])
    up!.dispose()
    at = cover([], false)
    await settle()
    expect(at.textContent).not.toContain(CELEBRATION_WORDS['celebration.cover.none'])
  })
})

describe('the line', () => {
  it('cuts long writing between words, and never through a character', () => {
    const text = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ')
    expect(chunks(text).length).toBeGreaterThan(3)
    expect(chunks(text).join('')).toBe(text)
    const faces = '\u{1F33B}'.repeat(120)
    expect(chunks(faces).join('')).toBe(faces)
    expect(chunks(faces).every(one => [...one].every(each => each === '\u{1F33B}'))).toBe(true)
    expect(chunks('  \n ')).toEqual([])
  })

  it('measures along itself there and back', () => {
    const line = new WrittenLine({ voices: [], inner: 40, outer: 400, fill: false, rtl: false, family: 'serif', grain: 1 })
    for (const round of [0, 1, 7.5, 40]) expect(line.place(line.along(round))).toBeCloseTo(round, 6)
    expect(line.whole).toBe(true)
    expect(line.hit(60, 0)).toBeNull()
  })
})
