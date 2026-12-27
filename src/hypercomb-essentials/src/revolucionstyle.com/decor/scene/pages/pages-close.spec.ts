// @vitest-environment jsdom
//
// THE CLOSE-UP (D-57): the band grown over the surface, the story wound beside
// it, and the pages under it as they were.
//
// OUT OF USE SINCE THE JOURNAL SCREEN IS MOUNTED IN ITS PLACE (D-59):
// `JournalPages.comeNear()` opens the journal screen (screen/journal-screen.ts)
// and no longer makes a `PagesClose`. Fifteen tests here reached the close-up
// through the pages and could not run; they stood skipped, which read as held
// when they were not, so they are TAKEN OUT (2026-12-25), each with where what
// it held lives now, or that nothing holds it:
//   opened by a named button over the very same band, the pages out of reach:
//     pages-screen-mount.spec.ts (a press on the band opens it; one band).
//   reads as a story, the cigar turned to each thing come to; wound by the
//   wheel; long words read through first; winds to a line that is pressed:
//     the close-up's own way of reading, gone with it. The screen's (a line
//     highlighted, the viewport closing in, its wheel and keys) is held in
//     screen/journal-screen.spec.ts and screen/screen-highlight.spec.ts.
//   stands and turns again once the room is another size: pages-smoke.spec.ts
//     (the band laid on the viewport's box and followed).
//   keeps the focus inside: screen/journal-screen.spec.ts.
//   opens the picker of a line: pages-screen-mount.spec.ts.
//   invites the first answer where one may be written, says there is nothing
//   where not; reads another's entry only: pages-screen-mount.spec.ts (a leaf
//   that is no entry is nobody's; a reader who may not write).
//   the ruler under an answer: let go of when it is closed is held in
//     pages-screen-mount.spec.ts. SEEN AS IT MOVES AND KEPT WHEN LET GO OF IS
//     HELD BY NO RUNNING SPEC: it was seen in the app only (one slider under
//     the pressed line of the entry being written).
//   the way out of the journal kept under it: pages-screen-mount.spec.ts.
//   a second press where it was closed for its own, a later one for the
//   journal's; opened again on its way back: the close-up's own parting move.
//     The screen leaves in one step (Back is the screen's own: mount spec).
//   an entry still being read, by its name and with a plain cigar:
//     pages-screen-mount.spec.ts.
// The tests that never went through the close-up (the hive's keys, going with
// the pages, the sums of where things stand, the sheet) run as they did.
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

  it('holds the hive\u2019s keys while it is up', async () => {
    const said: string[] = []
    const emit = vi.spyOn(EffectBus, 'emit').mockImplementation(((name: string) => { said.push(name) }) as never)
    stand(TOLD); await settle(); open(); pages!.back()
    expect(said.filter(one => one.startsWith('keymap'))).toEqual(['keymap:suppress', 'keymap:unsuppress'])
    emit.mockRestore()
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

  it('leaves no place for a band that is lost while it is near', async () => {
    const { host, lost } = stand(TOLD); await settle(); open()
    const root = document.querySelector<HTMLElement>('.hc-journal-pages')!
    lost()
    expect([q('smoke'), q('close'), root.dataset['near'], root.dataset['far'], host.hasAttribute('data-journal-near'), q('body')!.inert]).toEqual([null, null, undefined, undefined, false, false])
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
