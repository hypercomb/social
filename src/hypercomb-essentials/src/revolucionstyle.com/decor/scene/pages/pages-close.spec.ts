// @vitest-environment jsdom
//
// THE CLOSE-UP (D-57): the band grown over the surface, the story wound beside
// it, and the pages under it as they were.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { tunedTo, tuningOf } from '../../../journal/choices/choice-tuning.js'
import type { DecorDraft } from '../../kit/scene.js'
import { JournalPages, type PagesEntries, type PagesRoom, type PagesThing } from './journal-pages.js'
import { roomBeside } from './pages-close.js'
import { nearSpots, reading, smokeSpots, type PagesSmokeStage } from './pages-smoke.js'
import { PAGES_CSS } from './pages-sheet.js'
import { forgetStanding } from './pages-keep.js'

const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise(done => setTimeout(done, 0)) }
let pages: JournalPages | null = null
beforeEach(() => {
  forgetStanding()
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? 135 : 0 })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? 390 : 0 })
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
})
afterEach(() => { pages?.drop(); pages = null; document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function stand(words = '', more: Partial<PagesRoom> = {}) {
  const host = document.createElement('div')
  document.body.append(host)
  const faced: (string | null)[] = [], opened: string[] = [], tuned: string[] = []
  const stage: PagesSmokeStage = { onLost: null, spot: () => {}, aside: () => {}, rest: () => {}, dispose: () => {}, face: (_: string, word: string | null) => { faced.push(word); return !!word } }
  const at = { words, draft: null as DecorDraft | null }
  const thing = (name: string, called: string, names = false): PagesThing => ({ name, called, ways: [called], tells: true, ...(names ? { names } : {}), choices: async () => [{ label: 'Canoed', id: 'canoed' }] })
  const things = [thing('cigar', 'Cigar', true), thing('wrapper', 'Wrapper'), thing('burn', 'Burn'), thing('pairing', 'Pairing')]
  const room: PagesRoom = {
    host, ready: Promise.resolve(), things: () => things, aids: () => [], words: () => at.words,
    write: next => { at.words = next; pages?.changed() }, open: name => { opened.push(name) }, choose: (name, choice) => room.write(`${at.words}\nBurn: ${choice.id ?? choice.label}`), writes: true, leaves: false,
    others: { near: true, read: async () => ({ entries: [], missing: false }) },
    stops: (name, answer, held) => { const one = tuningOf(name, answer, held); return one && { stops: one.stops.map(id => ({ id, label: id })), at: one.at } },
    tune: (name, answer, stop) => { tuned.push(stop.id); room.write(at.words.replace(/^Burn:.*$/m, `Burn: ${tunedTo(name, answer, stop.id, [answer]).join(', ')}`)) },
    smoke: async (_, draft) => { at.draft = draft; return { stage, name: 'cigar', called: 'a lit cigar', beside: { name: 'pairing', told: told => !!told.get('pairing')?.length } } },
    ...more,
  }
  pages = new JournalPages(room)
  return { host, at, room, stage, faced, lost: () => stage.onLost?.(), opened, tuned, read: (word: string) => at.draft!.read(word) }
}
const q = (part: string): HTMLElement | null => document.querySelector(`.hc-journal-pages-${part}`)
const open = (): void => { q('near')!.click() }
const steps = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.hc-journal-pages-step')]
const now = (): string => steps().filter(one => one.hasAttribute('data-now')).map(one => one.dataset['key']).join()
const key = (name: string, on: Element = document.activeElement!): void => { on.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })) }
const TOLD = 'A quiet evening\nWrapper: Maduro\nBurn: canoed\nPairing: Tea\n\nBy the fire.'

describe('the close-up', () => {
  it('is opened by a named button, over the very same band, the pages under it out of reach', async () => {
    const { host } = stand(TOLD); await settle()
    const band = q('smoke'), leaf = q('strip')!.firstElementChild
    expect([q('near')!.tagName, q('near')!.getAttribute('aria-label')]).toEqual(['BUTTON', expect.stringMatching(/./)])
    q('near')!.focus(); open()
    expect(q('close')!.getAttribute('role')).toBe('dialog')
    expect(q('close')!.contains(document.activeElement)).toBe(true)
    expect([q('smoke') === band, q('body')!.inert, q('top')!.inert, host.hasAttribute('data-journal-near')]).toEqual([true, true, true, true])
    expect(pages!.back(), 'Back closes it and nothing more').toBe(true)
    expect([q('close'), q('body')!.inert, q('strip')!.firstElementChild === leaf, host.hasAttribute('data-journal-near')]).toEqual([null, false, true, false])
    expect(document.activeElement).toBe(q('near'))
    expect(pages!.near).toBe(false)
  })

  it('reads as a story, the cigar turned to each thing as it is come to', async () => {
    const { faced } = stand(TOLD); await settle(); open()
    expect(steps().map(one => one.dataset['key'])).toEqual(['whole', 'wrapper', 'burn', 'pairing', 'words'])
    expect(now()).toBe('whole')
    key('ArrowDown'); expect([now(), faced.at(-1)]).toEqual(['wrapper', 'wrapper'])
    key('ArrowDown'); expect([now(), faced.at(-1)]).toEqual(['burn', 'burn'])
    key('ArrowDown'); expect([now(), faced.at(-1)], 'the drink comes forward itself').toEqual(['pairing', null])
    key('End'); expect([now(), faced.at(-1)]).toEqual(['words', null])
    expect(steps().at(-1)!.textContent).toContain('By the fire.')
    steps()[1]!.click(); expect(now()).toBe('wrapper')
  })

  it('is wound a step by a notch of the wheel over the paper, and lets long words be read through first', async () => {
    stand(TOLD); await settle()
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-reel' ? 300 : 135 })
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.dataset['key'] === 'words' ? 1200 : 80 })
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return this.dataset['key'] === 'words' ? 400 : 0 })
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1750)
    open(); key('End'); key('ArrowUp')
    const reel = q('reel')!
    /** Whether the paper is left to go by itself. */
    const notch = (deltaY: number, at: number): boolean => {
      const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })
      Object.defineProperty(event, 'timeStamp', { value: at })
      return reel.dispatchEvent(event)
    }
    expect([now(), notch(100, 5000), now()]).toEqual(['pairing', false, 'words'])
    reel.scrollTop = 370
    expect([notch(100, 6000), now()], 'read through').toEqual([true, 'words'])
    reel.scrollTop = 1328
    expect([notch(-100, 7000), now()]).toEqual([true, 'words'])
    reel.scrollTop = 370
    expect([notch(-100, 8000), now()], 'from its head, back').toEqual([false, 'pairing'])
  })

  it('stands and turns them again in the room there is once the paper is another size', async () => {
    const sized: { of: Element[]; tell: () => void }[] = []
    vi.stubGlobal('ResizeObserver', class {
      readonly of: Element[] = []
      constructor(readonly tell: () => void) { sized.push(this) }
      observe(one: Element): void { this.of.push(one) }
      disconnect(): void {}
    })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(844)
    const { stage } = stand(TOLD); await settle(); open(); key('ArrowDown')
    const spot = vi.spyOn(stage, 'spot'), face = vi.spyOn(stage, 'face')
    sized.find(one => one.of.includes(q('reel')!))!.tell()
    expect(spot).toHaveBeenCalled()
    expect(face).toHaveBeenLastCalledWith('cigar', 'wrapper', expect.anything())
  })

  it('keeps the focus inside', async () => {
    stand(TOLD); await settle(); open()
    for (let i = 0; i < 5; i++) { key('Tab'); expect(q('close')!.contains(document.activeElement)).toBe(true) }
  })

  it('holds the hive\u2019s keys while it is up', async () => {
    const said: string[] = []
    const emit = vi.spyOn(EffectBus, 'emit').mockImplementation(((name: string) => { said.push(name) }) as never)
    stand(TOLD); await settle(); open(); pages!.back()
    expect(said.filter(one => one.startsWith('keymap'))).toEqual(['keymap:suppress', 'keymap:unsuppress'])
    emit.mockRestore()
  })

  it('opens the picker of the line in the middle, and shows the answer there at once', async () => {
    const { opened, room } = stand('One\nWrapper: Maduro'); await settle(); open(); key('ArrowDown')
    steps()[1]!.querySelector<HTMLElement>('button')!.click()
    expect(opened).toEqual(['wrapper'])
    pages!.about('wrapper')
    room.write('One\nWrapper: Claro')
    expect(steps()[1]!.textContent).toContain('Claro')
    expect(now()).toBe('wrapper')
    room.write('One')
    expect(steps().map(one => one.dataset['key'])).toEqual(['whole'])
    expect(now()).toBe('whole')
  })

  it('invites the first answer where one may be written, and says there is nothing where not', async () => {
    const { opened } = stand(); await settle(); open()
    expect(steps()).toHaveLength(1)
    steps()[0]!.querySelector<HTMLElement>('button')!.click()
    expect(opened).toEqual(['cigar'])
    pages!.drop()
    stand('', { writes: false }); await settle(); open()
    expect(document.querySelector('.hc-journal-pages-step button')).toBeNull()
  })

  it('reads another entry only', async () => {
    const entries: PagesEntries = {
      list: async () => [{ entry: ['journal', 'one'], title: 'One', when: 9, posted: false, open: false }],
      read: async () => ({ words: 'One\nBurn: canoed', marks: null, pictures: [], picture: async () => null }),
      open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive',
    }
    stand('Now\nWrapper: Claro', { entries }); await settle()
    for (let i = 0; i < 2; i++) document.querySelector<HTMLElement>('.hc-journal-pages-turn[data-by="1"]')!.click()
    await settle(); open()
    expect(steps().map(one => one.textContent!.replace(/\s+/g, ' ').trim())[1]).toContain('canoed')
    expect(document.querySelector('.hc-journal-pages-step button, .hc-journal-ruler')).toBeNull()
  })

  it('has the ruler under an answer that comes in stops: seen as it moves, kept when it is let go of', async () => {
    const { tuned, read } = stand('One\nBurn: canoed'); await settle(); open(); key('ArrowDown')
    const slider = steps()[1]!.querySelector<HTMLElement>('[role="slider"]')!
    pages!.tries('burn', 'canoed', 'a-long-run')
    expect(read('burn'), 'before anything is kept').toEqual(['canoed', 'a-long-run'])
    expect(tuned).toEqual([])
    pages!.about(null)
    expect(read('burn')).toEqual(['canoed'])
    slider.focus(); key('End', slider)
    expect(tuned).toEqual(['ran-right-down-one-side'])
    expect(read('burn')).toEqual(['canoed', 'ran-right-down-one-side'])
    expect(steps()[1]!.querySelector('[role="slider"]'), 'the same one, still held').toBe(slider)
    expect(now()).toBe('burn')
    expect(steps()[1]!.querySelector('button')!.textContent, 'the ruler says the stop, the line does not').not.toContain('ran-right-down-one-side')
  })

  it('goes with the pages, and with its cigar', async () => {
    const { host } = stand(TOLD); await settle(); open()
    pages!.edit(); expect(q('close')).toBeNull()
    pages!.back(); open(); pages!.drop(); pages = null
    expect([q('close'), host.hasAttribute('data-journal-near')]).toEqual([null, false])
  })
})

describe('the way back, and what is pressed on it', () => {
  /** The surface moves: frames are kept until they are asked for. */
  const moving = () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
    const frames: ((now: number) => void)[] = []
    vi.stubGlobal('requestAnimationFrame', (act: (now: number) => void) => frames.push(act))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    return (later = 5000): void => { for (const act of frames.splice(0)) act(performance.now() + later) }
  }
  const leave = (host: HTMLElement): { button: HTMLElement; left: () => number } => {
    const button = document.createElement('button')
    button.className = 'hc-journal-scene-close'
    let left = 0
    button.addEventListener('click', () => { left++ })
    host.append(button)
    return { button, left: () => left }
  }
  const tap = (on: Element): void => { on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })) }

  it('keeps the way out of the journal under it until the cigar is back in its band', async () => {
    const run = moving(), { host } = stand(TOLD); await settle()
    open(); run()
    q('close-out')!.click()
    expect([pages!.near, host.hasAttribute('data-journal-near')]).toEqual([false, true])
    run()
    expect(host.hasAttribute('data-journal-near')).toBe(false)
  })

  it('takes a second press where it was closed for its own, and a later one, or a key, for the journal\u2019s', async () => {
    const { host } = stand(TOLD); await settle(); open()
    const { button, left } = leave(host)
    vi.useFakeTimers()
    try {
      q('close-out')!.click()
      tap(button); expect(left()).toBe(0)
      button.click(); expect(left(), 'Enter on it is meant').toBe(1)
      vi.advanceTimersByTime(500)
      tap(button); expect(left()).toBe(2)
    } finally { vi.useRealTimers() }
  })

  it('opened again on its way back is near and nothing else; a press on the band then is let pass', async () => {
    const run = moving(); stand(TOLD); await settle()
    const root = document.querySelector<HTMLElement>('.hc-journal-pages')!
    open(); run(); pages!.back()
    expect([root.dataset['near'], root.dataset['far']]).toEqual(['', ''])
    const press = (type: string): void => { q('smoke')!.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX: 9, clientY: 9 }), { pointerId: 1 })) }
    press('pointerdown'); press('pointerup'); press('click')
    expect(pages!.near, 'on its way it takes no press').toBe(false)
    pages!.comeNear()
    expect([root.dataset['near'], root.dataset['far']]).toEqual(['', undefined])
    run()
    expect([root.dataset['near'], root.dataset['far'], pages!.near]).toEqual(['', undefined, true])
  })

  it('leaves no place for a band that is lost while it is near', async () => {
    const { host, lost } = stand(TOLD); await settle(); open()
    const root = document.querySelector<HTMLElement>('.hc-journal-pages')!
    lost()
    expect([q('smoke'), q('close'), root.dataset['near'], root.dataset['far'], host.hasAttribute('data-journal-near'), q('body')!.inert]).toEqual([null, null, undefined, undefined, false, false])
  })

  it('winds to a line that is pressed, and opens it only when it was being read', async () => {
    const { opened } = stand(TOLD); await settle(); open()
    const line = steps()[2]!.querySelector<HTMLElement>('button')!
    // As a finger does it: the press takes the focus, then is let go of.
    const press = (): void => { line.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); line.focus(); tap(line) }
    press(); expect([now(), opened]).toEqual(['burn', []])
    press(); expect(opened).toEqual(['burn'])
    line.click(); expect(opened, 'Enter on the line that is read').toEqual(['burn', 'burn'])
  })

  it('lets go of a ruler still held when it is closed', async () => {
    const { read } = stand('One\nBurn: canoed'); await settle(); open(); key('ArrowDown')
    pages!.tries('burn', 'canoed', 'a-long-run')
    expect(read('burn')).toEqual(['canoed', 'a-long-run'])
    pages!.back()
    expect(read('burn')).toEqual(['canoed'])
  })

  it('says an entry still being read is, by its own name and with a plain cigar', async () => {
    let come: (one: unknown) => void = () => {}
    const entries: PagesEntries = {
      list: async () => [{ entry: ['journal', 'one'], title: 'Slow one', when: 9, posted: false, open: false }],
      read: () => new Promise(done => { come = done as never }),
      open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive',
    }
    const { read } = stand('Now\nWrapper: Claro', { entries }); await settle()
    for (let i = 0; i < 2; i++) document.querySelector<HTMLElement>('.hc-journal-pages-turn[data-by="1"]')!.click()
    expect(read('wrapper'), 'over the strip the last one stays').toEqual(['Claro'])
    open()
    expect(steps().map(one => one.textContent)).toEqual([expect.stringContaining('Slow one')])
    expect(steps()[0]!.textContent).toContain('One moment')
    expect(read('wrapper')).toEqual([])
    come({ words: 'Slow one\nBurn: canoed', marks: null, pictures: [], picture: async () => null }); await settle()
    expect([steps().length, read('burn')]).toEqual([2, ['canoed']])
  })

  it('draws what is not read smaller inside its own box, and never paler', () => {
    const rules = PAGES_CSS.split('\n').filter(one => /-step(\[data-long\])?(:not\(\[data-now\]\))?\{/.test(one))
    expect(rules.length).toBeGreaterThan(0)
    for (const rule of rules) expect(rule).not.toMatch(/transform|opacity/)
  })
})

describe('where they stand close up', () => {
  it('keeps clear of the paper on the side where it lies, and uses the rest of the room', () => {
    // The paper on the right, on the left, and under it on a phone.
    const right = reading({ x: 0, y: 0, width: 900, height: 900 }, 1440), left = reading({ x: 540, y: 0, width: 900, height: 900 }, 1440)
    expect([right.x, 900 - right.x - right.width].map(Math.round)).toEqual([36, 135])
    expect([left.x - 540, 1440 - left.x - left.width].map(Math.round)).toEqual([135, 36])
    const phone = reading({ x: 0, y: 0, width: 390, height: 420 }, 390)
    expect(phone.x).toBeCloseTo(390 - phone.x - phone.width, 6)
    expect(phone.width).toBeGreaterThan(390 * 0.9)
  })

  it('stands under the way out where that is much of the surface, and beside it where it is not', () => {
    const paper = { x: 8, y: 500, width: 374, height: 300 }
    expect(roomBeside({ width: 390, height: 844 }, paper, { x: 334, y: 12, width: 44, height: 44 })).toEqual({ x: 0, y: 0, width: 390, height: 500 })
    // Twice the size of text.
    expect(roomBeside({ width: 390, height: 844 }, paper, { x: 278, y: 24, width: 88, height: 88 })).toEqual({ x: 0, y: 112, width: 390, height: 388 })
    expect(roomBeside({ width: 1440, height: 900 }, { x: 900, y: 80, width: 500, height: 780 }, { x: 1380, y: 12, width: 44, height: 44 })).toEqual({ x: 0, y: 0, width: 900, height: 900 })
  })

  it('fills the room it is given, the drink beside it smaller than half the cigar, both inside', () => {
    for (const room of [{ x: 0, y: 0, width: 390, height: 480 }, { x: 0, y: 0, width: 920, height: 900 }, { x: 0, y: 0, width: 844, height: 300 }]) {
      for (const forward of [false, true]) {
        const { main, beside } = nearSpots(room, true, forward)
        expect(main.x - main.width / 2).toBeGreaterThanOrEqual(room.x)
        expect(beside!.x + beside!.width / 2).toBeLessThanOrEqual(room.x + room.width)
        // A glass is about half as wide as a cigar is long: no thimble beside it, and no bucket.
        // Come forward it is larger, and still a drink beside a cigar.
        expect(beside!.width).toBeLessThan(main.width * (forward ? 0.62 : 0.5))
        expect(beside!.width).toBeGreaterThan(main.width * (forward ? 0.52 : 0.38))
      }
    }
    const { main, beside } = smokeSpots({ width: 390, height: 135 }, true)
    expect(beside!.width / main.width).toBeLessThan(0.36)
  })
})
