// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DecorDraft } from '../../kit/scene.js'
import { JournalPages, type PagesEntries, type PagesRoom, type PagesThing } from './journal-pages.js'
import { forgetStanding } from './pages-keep.js'
import { CHOOSING_ATTRIBUTE } from './pages-sheet.js'
import { smokeSpots, type PagesSmokeMade, type PagesSmokeStage } from './pages-smoke.js'

const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise(done => setTimeout(done, 0)) }

/** The band has a size, as it has wherever its sheet gives it one. */
let tall = 135
beforeEach(() => {
  tall = 135
  forgetStanding()
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? tall : 0 })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? 390 : 0 })
})
let pages: JournalPages | null = null
afterEach(() => { pages?.drop(); pages = null; document.body.replaceChildren(); vi.restoreAllMocks() })

class Stage implements PagesSmokeStage {
  onLost: (() => void) | null = null
  readonly spots = new Map<string, unknown>()
  resting = false
  disposed = 0
  spot(name: string, spot: unknown): void { this.spots.set(name, spot) }
  aside(name: string): void { this.spots.delete(name) }
  rest(resting: boolean): void { this.resting = resting }
  apart = 0
  pace(apart: number): void { this.apart = apart }
  dispose(): void { this.disposed++ }
}

function stand(more: Partial<PagesRoom> = {}, making?: () => Promise<PagesSmokeMade | null>) {
  const host = document.createElement('div')
  document.body.append(host)
  const stage = new Stage()
  const at = { words: '', draft: null as DecorDraft | null, made: 0 }
  const thing = (name: string, called: string, names = false): PagesThing => ({ name, called, ways: [called], tells: true, ...(names ? { names } : {}), choices: async () => [] })
  const things = [thing('cigar', 'Cigar', true), thing('strength', 'Strength'), thing('pairing', 'Pairing')]
  const room: PagesRoom = {
    host, ready: Promise.resolve(), things: () => things, aids: () => [], words: () => at.words,
    write: words => { at.words = words; pages?.changed() }, open: () => {}, choose: () => {}, writes: true, leaves: false,
    others: { near: true, read: async () => ({ entries: [], missing: false }) },
    smoke: async (_band, draft) => {
      at.made++
      at.draft = draft
      if (making) return making()
      return { stage, name: 'cigar', called: 'a lit cigar', beside: { name: 'pairing', told: told => !!told.get('pairing')?.length } }
    },
    ...more,
  }
  pages = new JournalPages(room)
  return { host, stage, at, room, read: (word: string) => at.draft!.read(word) }
}
const band = (): HTMLElement | null => document.querySelector('.hc-journal-pages-smoke')
const turn = (by: 1 | -1): void => document.querySelector<HTMLElement>(`.hc-journal-pages-turn[data-by="${by}"]`)!.click()

const entries = (reads: Record<string, Promise<{ words: string; held?: ReadonlyMap<string, readonly string[]> } | null>>): PagesEntries => ({
  list: async () => Object.keys(reads).map((name, at) => ({ entry: ['journal', name], title: name, when: 9 - at, posted: false, open: false })),
  read: async entry => { const one = await reads[entry.at(-1)!]!; return one && { marks: null, pictures: [], picture: async () => null, ...one } },
  open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive',
})

describe('the cigar over the pages', () => {
  it('stands between the tabs and the strip, one stage made once the pages are up', async () => {
    const { at, stage } = stand()
    expect(band()!.previousElementSibling!.className).toBe('hc-journal-pages-top')
    expect(band()!.nextElementSibling!.className).toBe('hc-journal-pages-body')
    expect(at.made, 'never before the page is read').toBe(0)
    await settle()
    expect(at.made).toBe(1)
    expect([...stage.spots.keys()]).toEqual(['cigar'])
    expect(band()!.getAttribute('role')).toBe('group')
    expect(band()!.getAttribute('aria-label')).toBe('a lit cigar')
  })

  it('takes on an answer the moment it is given, and lets it go the moment it is taken off', async () => {
    const { room, stage, read } = stand()
    await settle()
    room.write('Robusto\nStrength: Full\nPairing: Tea')
    expect([read('strength'), read('pairing')]).toEqual([['Full'], ['Tea']])
    expect([...stage.spots.keys()]).toEqual(['cigar', 'pairing'])
    expect(band()!.getAttribute('aria-label')).toBe('a lit cigar, Full, Tea')
    room.write('Robusto\nStrength: Full')
    expect(read('pairing')).toEqual([])
    expect([...stage.spots.keys()], 'the drink is taken away').toEqual(['cigar'])
  })

  it('is each entry\u2019s own as the strip is turned; the last one stays while the next is read', async () => {
    let come: (one: { words: string }) => void = () => {}
    const { read, at } = stand({ entries: entries({
      one: Promise.resolve({ words: 'One\nStrength: Mild', held: new Map([['brand', ['padron']]]) }),
      two: new Promise(done => { come = done }),
      lost: Promise.resolve(null),
    }) })
    at.words = 'Now\nStrength: Full'
    await settle(); pages!.changed()
    expect(read('strength')).toEqual(['Full'])
    turn(1); expect(read('strength')).toEqual(['Full'])
    turn(1); await settle()
    expect([read('strength'), read('brand')]).toEqual([['Mild'], ['padron']])
    turn(1); await settle()
    expect(read('strength'), 'still being read').toEqual(['Mild'])
    come({ words: 'Two\nStrength: Medium' }); await settle()
    expect([read('strength'), read('brand')]).toEqual([['Medium'], []])
    turn(1); await settle()
    expect(read('strength'), 'one that could not be read is the plain cigar').toEqual([])
    turn(-1); expect(read('strength')).toEqual(['Medium'])
    expect(at.made, 'nothing was made again').toBe(1)
  })

  it('is the plain cigar where there is no entry', async () => {
    const waits = stand({ waiting: { read: async () => ({ state: 'open', page: 'a.example', until: 0, closed: 0, entries: [{ title: 'Ana', when: 1, words: 'Ana\nStrength: Mild', marks: null }] }) } as never })
    waits.at.words = 'Now\nStrength: Full'
    await settle()
    document.querySelector<HTMLElement>('[data-view="waiting"]')!.click(); await settle()
    expect(waits.read('strength')).toEqual([])
    document.querySelector<HTMLElement>('.hc-journal-pages-entry-read')!.click()
    expect(waits.read('strength'), 'one opened to be read').toEqual(['Mild'])
  })

  it('takes no room where it cannot be made', async () => {
    stand({}, async () => null); await settle()
    expect(band()).toBeNull()
    pages!.drop()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    stand({}, async () => { throw new Error('no 3D here') }); await settle()
    expect(band()).toBeNull()
    pages!.drop()
    stand({ smoke: undefined }); await settle()
    expect(band()).toBeNull()
  })

  it('makes nothing on a surface too short for it', async () => {
    tall = 0
    const { at } = stand(); await settle()
    expect(at.made).toBe(0)
  })

  it('goes when its context is lost for good', async () => {
    const { stage } = stand(); await settle()
    stage.onLost!()
    expect(band()).toBeNull()
    expect(document.querySelector('.hc-journal-pages-strip')).toBeTruthy()
  })

  it('draws while a picker is up, nothing while it is covered, and again after', async () => {
    const { stage, host } = stand(); await settle()
    expect(stage.resting).toBe(false)
    host.setAttribute(CHOOSING_ATTRIBUTE, ''); await settle()
    expect(stage.resting, 'a picker stands under it').toBe(false)
    host.removeAttribute(CHOOSING_ATTRIBUTE); await settle()
    expect(stage.resting).toBe(false)
    host.style.visibility = 'hidden'; await settle()
    expect(stage.resting, 'a level over the pages, or the wall').toBe(true)
    host.style.visibility = ''; await settle()
    expect(stage.resting).toBe(false)
    pages!.edit(); await settle()
    expect(stage.resting, 'the page is written on').toBe(true)
    pages!.back(); await settle()
    expect(stage.resting).toBe(false)
  })

  it('rests under a picker that lies over the whole band, and not under one that leaves some of it seen', async () => {
    const { stage, host } = stand(); await settle()
    vi.useFakeTimers()
    try {
      const picker = document.createElement('div')
      document.body.append(picker)
      vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 844))
      vi.spyOn(band()!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 57, 390, 135))
      vi.spyOn(picker, 'getBoundingClientRect').mockReturnValue(new DOMRect(6, 20, 370, 370))
      const over = (at: (x: number) => Element): void => { document.elementFromPoint = x => at(x) }
      host.setAttribute(CHOOSING_ATTRIBUTE, '')
      over(x => x < 100 ? band()! : picker)
      await vi.advanceTimersByTimeAsync(1000)
      expect(stage.resting, 'an end of it is seen').toBe(false)
      over(() => picker)
      await vi.advanceTimersByTimeAsync(1000)
      expect(stage.resting).toBe(true)
      host.removeAttribute(CHOOSING_ATTRIBUTE)
      await vi.advanceTimersByTimeAsync(0)
      expect(stage.resting, 'put away').toBe(false)
    } finally { vi.useRealTimers(); delete (document as { elementFromPoint?: unknown }).elementFromPoint }
  })

  it('is drawn half as often once it has been left alone, and every frame again when it is told something', async () => {
    vi.useFakeTimers()
    try {
      const { room, stage } = stand()
      await vi.advanceTimersByTimeAsync(100)
      expect(stage.apart).toBe(0)
      await vi.advanceTimersByTimeAsync(5000)
      expect(stage.apart).toBeCloseTo(1 / 30)
      room.write('Robusto\nStrength: Full')
      expect(stage.apart).toBe(0)
      await vi.advanceTimersByTimeAsync(5000)
      expect(stage.apart).toBeCloseTo(1 / 30)
      pages!.comeNear()
      await vi.advanceTimersByTimeAsync(9000)
      expect(stage.apart, 'close up it is watched').toBe(0)
    } finally { vi.useRealTimers() }
  })

  it('waits for the strip to come to rest before it is another entry\u2019s', async () => {
    const { at, read } = stand({ entries: entries({ one: Promise.resolve({ words: 'One\nStrength: Mild' }) }) })
    at.words = 'Now\nStrength: Full'
    await settle(); pages!.changed()
    turn(1); await settle()
    const strip = document.querySelector<HTMLElement>('.hc-journal-pages-strip')!
    for (const [n, leaf] of [...strip.children].entries()) Object.defineProperty(leaf, 'offsetLeft', { value: n * 390 })
    strip.scrollLeft = 390
    turn(1); await settle()
    expect(read('strength'), 'on its way').toEqual(['Full'])
    strip.dispatchEvent(new Event('scroll'))
    expect(read('strength')).toEqual(['Full'])
    strip.dispatchEvent(new Event('scrollend'))
    expect(read('strength')).toEqual(['Mild'])
    // A browser that never says it ended is found still.
    strip.scrollLeft = 780
    turn(-1); expect(read('strength')).toEqual(['Mild'])
    await new Promise(done => setTimeout(done, 200))
    expect(read('strength')).toEqual(['Full'])
  })

  it('lets go of everything when the pages are taken down, made or still being made', async () => {
    const { stage } = stand(); await settle()
    pages!.drop(); pages!.drop()
    expect([stage.disposed, band()]).toEqual([1, null])
    let come: (made: PagesSmokeMade) => void = () => {}
    stand({}, () => new Promise(done => { come = done })); await settle()
    pages!.drop()
    const late = new Stage()
    come({ stage: late, name: 'cigar', called: '' }); await settle()
    expect(late.disposed).toBe(1)
  })
})

describe('where they stand on the band', () => {
  it('keeps both on it, side by side, on a phone and on a wide surface', () => {
    for (const [width, height] of [[320, 120], [390, 135], [1440, 192]] as const) {
      const alone = smokeSpots({ width, height }, false), two = smokeSpots({ width, height }, true)
      expect(alone.beside).toBeNull()
      expect(alone.main.x).toBeCloseTo(width / 2)
      const from = two.main.x - two.main.width / 2, to = two.beside!.x + two.beside!.width / 2
      // Clear of the edges, where the band fades out.
      expect(from).toBeGreaterThanOrEqual(12)
      expect(to).toBeLessThanOrEqual(width - 12)
      expect(two.beside!.x - two.beside!.width / 2).toBeGreaterThanOrEqual(two.main.x + two.main.width / 2 - 1e-6)
    }
  })
})
