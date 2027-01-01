// @vitest-environment jsdom
//
// THE BAR ON THE JOURNAL SCREEN, on a page (jwize 2026-12-27: "when there are
// items in range they can be added to an icon bar to view the related
// inputs"; "That way we can scrub and view more condensed journals"). What
// the screen does with it: when its room is kept and that the room is the
// same at every place, what it is laid with as the place moves, the marks the
// ticks wear, what a press opens (words in the text, a thing a point tells
// on its own line, a cover over the viewport that is handed `covered` and
// handed back), what the plus offers,
// and that the rail, the page and the entry are never moved from inside it.
// What an item is, what is in range, and how the row is drawn are proven
// beside their own files (screen-bar-items.spec.ts, screen-bar.spec.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cigarOf } from './cigar-box.js'
import { JournalScreen, type ScreenAsk, type ScreenViewport } from './journal-screen.js'
import { ScreenBar } from './screen-bar.js'
import { screenBarHigh } from './screen-bar-items.js'
import { screenBarCss } from './screen-bar-sheet.js'
import type { ScreenSurface } from './screen-columns.js'
import { screenCss } from './screen-sheet.js'
import type { ScreenThird } from './screen-thirds.js'
import { pointInView, type ScreenPoint, type ScreenTimeline, type ScreenToldAt } from './screen-timeline.js'
import type { ScreenEntry, ScreenStep } from './screen-told.js'

const PHONE: ScreenSurface = { width: 390, height: 844, rem: 16 }
const FINGER: ScreenSurface = { ...PHONE, coarse: true }
const WIDE: ScreenSurface = { width: 1440, height: 900, rem: 16 }
const C = 'hc-journal-screen'

const whole = (text: string): ScreenStep => ({ key: 'whole', kind: 'whole', name: '', word: '', part: '', answers: [], text })
const thing = (name: string, part: string, answers: string[]): ScreenStep => ({ key: name, kind: 'thing', name, word: name, part, answers, text: '' })
const words = (text: string): ScreenStep => ({ key: 'words', kind: 'words', name: '', word: '', part: '', answers: [], text })
const STEPS = (): ScreenStep[] => [whole('Kept for the first snow'), thing('wrapper', 'Wrapper', ['Maduro']), thing('burn', 'Burn', ['Even']), thing('strength', 'Strength', ['Medium'])]
const POINTS: ScreenPoint[] = [
  { id: 'first', from: 0, to: 1 / 3, at: 0.2, said: 'First third', third: 'first' },
  { id: 'min-25', from: 25 / 70, to: 25 / 70, at: 25 / 70, said: '25 min', third: null, head: 9 },
  { id: 'pct-60', from: 0.6, to: 0.6, at: 0.6, said: 'The band came off, 60%', third: null, head: 13 },
  { id: 'final', from: 2 / 3, to: 1, at: 0.9, said: 'Final third', third: 'final' },
]
const NOTE = 'I let the ash go long, longer than I should.'
const LAST = 'Pepper to the end.'
/** The points told with answers alone: the bar holds one item for each. */
const PLAIN: ScreenThird[] = [
  { third: 'first', at: 0.2, from: 0, to: 1 / 3, said: 'First third', lines: [{ kind: 'part', part: 'Flavour', name: 'flavour', answers: ['Cedar'] }] },
  { third: 'min-25', at: 25 / 70, from: 25 / 70, to: 25 / 70, said: '25 min', lines: [{ kind: 'part', part: 'Burn', name: 'burn', answers: ['A little wavy'] }] },
  { third: 'pct-60', at: 0.6, from: 0.6, to: 0.6, said: 'The band came off, 60%', lines: [{ kind: 'part', part: 'Strength', name: 'strength', answers: ['Full'] }] },
  { third: 'final', at: 0.9, from: 2 / 3, to: 1, said: 'Final third', lines: [{ kind: 'part', part: 'Flavour', name: 'flavour', answers: ['Leather'] }] },
]
/** The same points keeping things: a note and a voice note at 25 min, a video where the band came off, a note in the final third. */
const KEEPS = (): ScreenThird[] => [
  PLAIN[0]!,
  { ...PLAIN[1]!, lines: [...PLAIN[1]!.lines, { kind: 'prose', text: NOTE }], clips: ['voice-a'] },
  { ...PLAIN[2]!, clips: ['video-b'] },
  { ...PLAIN[3]!, lines: [...PLAIN[3]!.lines, { kind: 'prose', text: LAST }] },
]
const toldAt = (t: number): ScreenToldAt => ({ answers: new Map(), since: new Map(), changed: new Set(), inView: pointInView(POINTS, t)?.id ?? null })
const TIMELINE: ScreenTimeline = { points: POINTS, minutes: 70, total: 70, told: toldAt }
/** A timeline whose points tell nothing here: nothing for the bar. */
const NOTHING: Partial<ScreenEntry> = { thirds: [], timeline: TIMELINE }
const BARE: ScreenTimeline = { points: [], minutes: null, told: () => ({ answers: new Map(), since: new Map(), changed: new Set(), inView: null }) }
/** Every kind the bar knows to add. */
const TAKES = ['note', 'voice', 'video', 'picture']

let screen: JournalScreen | null = null
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })) })
afterEach(() => { screen?.close(true); screen = null; document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

/** A clip's own element: the same one each time it is asked for, as whoever shows clips answers it. */
function clipsOf() {
  const made = new Map<string, HTMLElement>()
  const asked: [string, string | null][] = []
  const clip = (id: string, at: string | null): HTMLElement => {
    asked.push([id, at])
    let one = made.get(id)
    if (!one) {
      one = document.createElement('span')
      one.className = 'hc-journal-clip'
      one.setAttribute('data-kind', id.split('-')[0]!)
      one.setAttribute('data-state', 'idle')
      const play = document.createElement('button')
      play.type = 'button'
      play.className = 'hc-journal-clip-play'
      one.append(play)
      made.set(id, one)
    }
    return one
  }
  return { clip, made, asked }
}

function stand(more: Partial<ScreenEntry> = {}, ask: Partial<ScreenAsk> = {}, surface: ScreenSurface = PHONE) {
  const root = document.createElement('div')
  document.body.append(root)
  const at = { entry: { steps: STEPS(), shape: cigarOf(5, 50, 0.16), date: 'Saturday', count: { at: 4, of: 12 }, ...more } as ScreenEntry }
  const handed: (ScreenViewport | null)[] = [], moved: [number | null, boolean][] = []
  const comments: (number | null)[] = [], taken: [string, number | null][] = [], pressed: string[] = [], turned: number[] = []
  let quiet = 0
  /** What was asked to fall silent, in order: a clip by its id, or undefined for all of them. */
  const quieted: (string | undefined)[] = []
  /** What a cover that was given up was of, in order. */
  const uncovered: string[] = []
  const clips = clipsOf()
  screen = new JournalScreen({
    root, called: 'The entry, full screen', entry: () => at.entry, closed: () => {},
    stage: { show: viewport => { handed.push(viewport) } },
    moved: (place, settled) => { moved.push([place, settled]) },
    clip: clips.clip,
    clipSaid: id => (id.startsWith('voice') ? { kind: 'voice', seconds: 12 } : id.startsWith('video') ? { kind: 'video', seconds: 42 } : undefined),
    clipPress: id => { pressed.push(id) },
    quiet: id => { quiet++; quieted.push(id) },
    uncovered: id => { uncovered.push(id) },
    photo: id => { const one = document.createElement('img'); one.alt = id; return one },
    surface: () => surface,
    ...ask,
  })
  const last = (): ScreenViewport => handed[handed.length - 1]!
  return { root, at, handed, last, moved, comments, taken, pressed, turned, clips, quiet: () => quiet, quieted, uncovered, screen: screen! }
}
/** An entry that keeps something at its points, and for the whole smoke. */
const kept = (more: Partial<ScreenEntry> = {}, ask: Partial<ScreenAsk> = {}, surface: ScreenSurface = PHONE) =>
  stand({ thirds: KEEPS(), timeline: TIMELINE, steps: [...STEPS(), words('On the porch after the rain.')], pictures: ['pic-1'], clips: ['video-w'], ...more }, ask, surface)
/** The entry being written, with everything the plus may add. */
const writing = (more: Partial<ScreenEntry> = {}, ask: Partial<ScreenAsk> = {}) => {
  const comments: (number | null)[] = [], taken: [string, number | null][] = []
  const it_ = stand({ thirds: KEEPS(), timeline: TIMELINE, whose: 'writing', ...more }, { comment: at => { comments.push(at) }, takes: () => TAKES, take: (kind, at) => { taken.push([kind, at]) }, ...ask })
  return { ...it_, comments, taken }
}

const q = (name: string): HTMLElement | null => document.querySelector(`.${C}-${name}`)
const all = (name: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`.${C}-${name}`)]
const node = (): HTMLElement => document.querySelector<HTMLElement>(`.${C}`)!
const rail = (): HTMLElement => q('rail')!
const bar = (): HTMLElement => q('bar')!
const items = (): HTMLElement[] => [...bar().querySelectorAll<HTMLElement>(`.${C}-bar-item`)]
const keys = (): (string | null)[] => items().map(one => one.getAttribute('data-key'))
const item = (key: string): HTMLElement => bar().querySelector<HTMLElement>(`.${C}-bar-item[data-key="${key}"]`)!
const high = (): string => node().style.getPropertyValue('--hcs-bar')
const marks = (tick: Element | null | undefined): (string | null)[] => [...(tick?.querySelectorAll(`.${C}-rail-kinds [data-mark]`) ?? [])].map(one => one.getAttribute('data-mark'))
const tickAt = (at: number): HTMLElement | undefined => [...rail().children].find((one): one is HTMLElement => one.hasAttribute('data-at') && Math.abs(Number(one.getAttribute('data-at')) - at) < 1e-6)
const ways = (): (string | null)[] => all('bar-way').map(one => one.getAttribute('data-kind'))
const way = (kind: string): HTMLElement => document.querySelector<HTMLElement>(`.${C}-bar-way[data-kind="${kind}"]`)!
const tap = (on: Element): void => { on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })) }
const key = (name: string, on: Element, more: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })
  on.dispatchEvent(event)
  return event
}
const touch = (on: Element, type: string, x: number, y: number, time: number): void => {
  const event = new Event(type, { bubbles: true })
  Object.defineProperties(event, { changedTouches: { value: [{ clientX: x, clientY: y }] }, touches: { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] }, timeStamp: { value: time } })
  on.dispatchEvent(event)
}

describe('an entry with nothing for the bar', () => {
  it('is the screen it always was: no bar in sight, no room kept for one, the very viewport handed', () => {
    const plain = stand(NOTHING)
    // Not a node of it is in the page.
    expect(q('bar')).toBeNull()
    expect(document.querySelector('[class*="-bar"],[class*="-cover"]')).toBeNull()
    expect(high()).toBe('0px')
    expect('covered' in plain.last()).toBe(false)
    const one = JSON.stringify(plain.last())
    const sizes = ['--hcs-view', '--hcs-strip', '--hcs-rail-strip'].map(name => node().style.getPropertyValue(name))
    // No tick wears a mark, and the slider says the place and no more.
    expect(all('rail-kinds')).toHaveLength(0)
    plain.screen.scrub(25 / 70)
    expect(rail().getAttribute('aria-valuetext')).toBe('25 min')
    expect(q('bar')).toBeNull()
    screen!.close(true); screen = null; document.body.replaceChildren()
    // The same entry keeping something is handed the same viewport: the bar takes its room from the page, never from the cigar.
    const with_ = stand({ ...NOTHING, clips: ['video-w'] })
    expect(bar().hidden).toBe(false)
    expect(JSON.stringify(with_.last())).toBe(one)
    expect(['--hcs-view', '--hcs-strip', '--hcs-rail-strip'].map(name => node().style.getPropertyValue(name))).toEqual(sizes)
  })

  it('has none on an entry with no timeline, which draws its clips where it always did', () => {
    const plain = stand({ thirds: KEEPS().map(({ from: _from, to: _to, said: _said, ...one }) => one), clips: ['video-w'] })
    expect([q('bar'), high()]).toEqual([null, '0px'])
    // In the block of its point, and in the story.
    expect(document.querySelector(`.${C}-third[data-key="third/min-25"] .${C}-clip`)!.firstElementChild).toBe(plain.clips.made.get('voice-a'))
    expect(q('story')!.querySelector(`.${C}-clip`)!.firstElementChild).toBe(plain.clips.made.get('video-w'))
  })

  it('is the last thing in the viewport\'s own element, a toolbar with a name', () => {
    kept()
    expect(q('view')!.lastElementChild).toBe(bar())
    expect(bar().getAttribute('role')).toBe('toolbar')
    expect(bar().getAttribute('aria-label')).toBeTruthy()
  })
})

describe('what the bar holds', () => {
  it('at rest holds everything the entry keeps (the whole smoke, then each point in the order smoked) and nothing its points tell: each thing told is in the row at its own point', () => {
    const it_ = kept()
    expect(bar().hidden).toBe(false)
    // (Found 2026-12-29: with what each point tells among them, what is kept late in a smoke lay screens along the row. jwize, 2026-12-29: "Only while scrubbing": an answer is an item only at a place.)
    expect(keys()).toEqual(['/note', '/video-w', '/pic-1', 'min-25/note', 'min-25/voice-a', 'pct-60/video-b', 'final/note'])
    expect(items().map(one => one.getAttribute('data-kind'))).toEqual(['note', 'video', 'picture', 'note', 'voice', 'video', 'note'])
    // Every run has its point's name before it but the whole smoke's own, which lead the row; a point is named once, and one that keeps nothing is not there.
    const row = [...bar().querySelector(`.${C}-bar-row`)!.children].map(one => one.getAttribute('data-key') ?? `(${one.textContent})`)
    expect(row).toEqual(['/note', '/video-w', '/pic-1', '(25 min)', 'min-25/note', 'min-25/voice-a', '(The band came off, 60%)', 'pct-60/video-b', '(Final third)', 'final/note'])
    // Scrubbed to its point, each thing told is in the row, a press of the kind told; back at rest it is gone again.
    for (const [at, told] of [[0.2, 'first/told/flavour'], [25 / 70, 'min-25/told/burn'], [0.6, 'pct-60/told/strength'], [0.9, 'final/told/flavour']] as const) {
      it_.screen.scrub(at)
      expect(keys(), told).toContain(told)
      expect(item(told).getAttribute('data-kind'), told).toBe('told')
      it_.screen.scrub(null)
      expect(items().some(one => one.getAttribute('data-kind') === 'told'), told).toBe(false)
    }
  })

  it('fills at a place and empties off it; what stays in range is the very node it was, and a clip is its own element wherever it comes back', () => {
    const it_ = kept()
    const note = item('min-25/note'), voice = item('min-25/voice-a')
    it_.screen.scrub(25 / 70)
    // (The first third ends within the rail's own snap of 25 min: what it tells is in range too.)
    expect(keys()).toEqual(['first/told/flavour', 'min-25/note', 'min-25/voice-a', 'min-25/told/burn'])
    // From the whole smoke to the place, and on to a place still in range of the point: nothing kept is made again.
    expect(item('min-25/note')).toBe(note)
    expect(item('min-25/voice-a')).toBe(voice)
    it_.screen.scrub(0.38)
    expect(keys()).toEqual(['min-25/note', 'min-25/voice-a', 'min-25/told/burn'])
    expect(item('min-25/note')).toBe(note)
    expect(item('min-25/voice-a')).toBe(voice)
    // The voice note is the clip's own element, asked for by its point.
    expect(voice.contains(it_.clips.made.get('voice-a')!)).toBe(true)
    expect(it_.clips.asked).toContainEqual(['voice-a', 'min-25'])
    // A place in the first third, which keeps nothing: the row holds what the third tells.
    it_.screen.scrub(0.1)
    expect(keys()).toEqual(['first/told/flavour'])
    expect(bar().hidden).toBe(false)
    // Inside a third told, everything in that third.
    it_.screen.scrub(0.8)
    expect(keys()).toEqual(['final/note', 'final/told/flavour'])
    // Back in range the clip is the one element it always was: what plays is never made again.
    it_.screen.scrub(25 / 70)
    expect(keys()).toEqual(['first/told/flavour', 'min-25/note', 'min-25/voice-a', 'min-25/told/burn'])
    expect(item('min-25/voice-a').contains(it_.clips.made.get('voice-a')!)).toBe(true)
    // Back at rest: everything kept and nothing told, and what was in the row is the very node among it.
    const again = item('min-25/voice-a')
    it_.screen.scrub(null)
    expect(keys()).toEqual(['/note', '/video-w', '/pic-1', 'min-25/note', 'min-25/voice-a', 'pct-60/video-b', 'final/note'])
    expect(item('min-25/voice-a')).toBe(again)
  })

  it('follows a hand that drags, before the place is settled', () => {
    kept()
    const left = parseFloat(rail().style.left), width = parseFloat(rail().style.width)
    const drag = (type: string, t: number): void => { rail().dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: left + t * width, clientY: 0, pointerType: 'touch', button: 0 })) }
    drag('pointerdown', 0.1)
    expect(keys()).toEqual(['first/told/flavour'])
    drag('pointermove', 0.6)
    expect(keys()).toEqual(['pct-60/video-b', 'pct-60/told/strength'])
    drag('pointerup', 0.6)
    expect(keys()).toEqual(['pct-60/video-b', 'pct-60/told/strength'])
  })

  it('keeps the same nodes when the entry is told again unchanged', () => {
    const it_ = kept()
    const before = items()
    it_.screen.draw()
    expect(items()).toEqual(before)
    items().forEach((one, at) => expect(one).toBe(before[at]))
  })

  it('leaves a clip out of its block and out of the story while it is on: a clip is one element; the pictures stay in the story', () => {
    const it_ = kept()
    expect(all('clip')).toHaveLength(0)
    expect(all('clips')).toHaveLength(0)
    expect(q('story')!.querySelectorAll(`.${C}-photo`)).toHaveLength(1)
    // The block of a point is still there, with its answers and its words.
    expect(document.querySelector(`.${C}-third[data-key="third/min-25"]`)!.textContent).toContain(NOTE)
    expect(bar().contains(it_.clips.made.get('voice-a')!)).toBe(true)
  })

  it('says what a place holds in the slider\'s value, for one who cannot see the row', () => {
    const it_ = kept()
    expect(rail().getAttribute('aria-valuetext')).toBe('The whole smoke')
    it_.screen.scrub(25 / 70)
    expect(rail().getAttribute('aria-valuetext')).toBe('25 min: Note, Voice note, Burn, Flavour')
    it_.screen.scrub(0.6)
    expect(rail().getAttribute('aria-valuetext')).toBe('The band came off, 60%: Video, Strength')
    it_.screen.scrub(0.1)
    expect(rail().getAttribute('aria-valuetext')).toBe('7 min \u00b7 First third: Flavour')
  })
})

describe('the room the bar has', () => {
  it('is the same at rest and at every place, so no line of text moves for a scrub', () => {
    const it_ = kept()
    const rest = high()
    expect(rest).toBe(`${screenBarHigh({ coarse: false, rem: 16 })}px`)
    for (const t of [0.1, 25 / 70, 0.6, 0.8, 1, null]) {
      it_.screen.scrub(t)
      expect(high(), String(t)).toBe(rest)
      expect(bar().hidden, String(t)).toBe(false)
    }
  })

  it('is a finger\'s under a finger, and the cigar\'s viewport is what it was', () => {
    const plain = stand(NOTHING, {}, FINGER)
    const view = node().style.getPropertyValue('--hcs-view'), box = JSON.stringify(plain.last().box)
    screen!.close(true); screen = null; document.body.replaceChildren()
    const with_ = stand({ ...NOTHING, clips: ['video-w'] }, {}, FINGER)
    expect(high()).toBe(`${screenBarHigh({ coarse: true, rem: 16 })}px`)
    expect(parseFloat(high())).toBeGreaterThanOrEqual(44)
    expect([node().style.getPropertyValue('--hcs-view'), JSON.stringify(with_.last().box)]).toEqual([view, box])
  })

  it('is taken off what the text may have beside the cigar, and from the page in one column, by the sheet', () => {
    const css = screenCss()
    expect(css).toContain(`[data-columns="1"] .${C}-port{position:absolute;z-index:2;inset-inline:0;top:calc(var(--hcs-view) + var(--hcs-bar,0px));`)
    expect(css).toContain('margin-top:max(2.5rem,calc(var(--hcs-strip) + var(--hcs-bar,0px) + .5rem))')
    expect(css).toContain('margin-bottom:calc(var(--hcs-strip) + var(--hcs-bar,0px))')
    expect(css).toContain('minmax(calc(var(--hcs-least) + 1.5rem + var(--hcs-strip) + var(--hcs-bar,0px)),calc(var(--hcs-most) + 1.5rem + var(--hcs-strip) + var(--hcs-bar,0px)))')
    // The bar's own presses start from nothing, as every press of the screen does.
    const unset = css.match(/:where\(([^)]*)\)\{all:unset/)![1]!
    for (const name of [`button.${C}-bar-item`, `.${C}-bar-way`, `.${C}-cover-back`]) expect(unset.split(','), name).toContain(name)
  })

  it('has its own rules in the document\'s one sheet, after the screen\'s own', () => {
    kept()
    const sheets = document.head.querySelectorAll('style[data-hc-journal-screen]')
    expect(sheets).toHaveLength(1)
    const text = sheets[0]!.textContent!
    expect(text.startsWith(screenCss())).toBe(true)
    expect(text.endsWith(screenBarCss)).toBe(true)
    expect(text).toContain(`.${C}-bar{`)
  })

  it('beside the cigar the text gives the bar its height', () => {
    // The page has a height here, so what the text may have is worked out and not the least it is given.
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) { return this.classList.contains(`${C}-port`) ? 820 : 0 })
    stand(NOTHING, {}, WIDE)
    const foot = parseFloat(node().style.getPropertyValue('--hcs-foot'))
    screen!.close(true); screen = null; document.body.replaceChildren()
    stand({ ...NOTHING, clips: ['video-w'] }, {}, WIDE)
    expect(foot - parseFloat(node().style.getPropertyValue('--hcs-foot'))).toBeCloseTo(screenBarHigh({ coarse: false, rem: 16 }), 1)
  })

  it('is out of sight while the viewport is opened to the whole surface, and back after', () => {
    const it_ = kept()
    it_.screen.open()
    expect(bar().hidden).toBe(true)
    it_.screen.leave()
    expect(bar().hidden).toBe(false)
  })

  it('leaves the page when the entry told again has nothing for it, and is the same bar when it comes back', () => {
    const it_ = kept()
    const was = bar()
    it_.at.entry = { ...it_.at.entry, thirds: [], steps: STEPS(), pictures: [], clips: [] }
    it_.screen.draw()
    expect([q('bar'), high()]).toEqual([null, '0px'])
    it_.at.entry = { ...it_.at.entry, thirds: KEEPS() }
    it_.screen.draw()
    expect(bar()).toBe(was)
    expect(q('view')!.lastElementChild).toBe(was)
    // (At rest: what its points keep, and nothing they tell.)
    expect(keys()).toEqual(['min-25/note', 'min-25/voice-a', 'pct-60/video-b', 'final/note'])
  })
})

describe('the marks the ticks wear', () => {
  it('say which kinds are kept at each point, by rank, and after them that the point tells something, before the place is scrubbed to', () => {
    kept({}, {}, FINGER)
    expect(marks(tickAt(25 / 70))).toEqual(['dash', 'dot', 'lozenge'])
    expect(marks(tickAt(0.6))).toEqual(['wedge', 'lozenge'])
    expect(marks(tickAt(0.9))).toEqual(['dash', 'lozenge'])
    // A point that keeps nothing wears the one mark of what it tells.
    expect(marks(tickAt(0.2))).toEqual(['lozenge'])
    expect(all('rail-kinds').every(one => one.getAttribute('aria-hidden') === 'true')).toBe(true)
  })

  it('what a point tells sits on its tick, the same seat on every tick; what stands over the tick is what stood there before a point\'s answers wore a mark', () => {
    // (Found 2026-12-29: among the marks over the tick it made a note's tick 17 px wide where ticks may stand 10 px apart, ran one tick's marks into the next's, and stood in another place by how many things were kept.)
    const over = (at: number): (string | null)[] => [...tickAt(at)!.querySelectorAll(`.${C}-rail-kinds:not([data-seat]) [data-mark]`)].map(one => one.getAttribute('data-mark'))
    const on = (at: number): (string | null)[] => [...tickAt(at)!.querySelectorAll(`.${C}-rail-kinds[data-seat] [data-mark]`)].map(one => one.getAttribute('data-mark'))
    const columns = (at: number): string | undefined => tickAt(at)!.querySelector<HTMLElement>(`.${C}-rail-kinds:not([data-seat])`)?.style.getPropertyValue('--hcs-bar-fits')
    for (const surface of [FINGER, PHONE]) {
      kept({}, {}, surface)
      const told = [[25 / 70, over(25 / 70), columns(25 / 70)], [0.6, over(0.6), columns(0.6)], [0.9, over(0.9), columns(0.9)], [0.2, over(0.2), columns(0.2)]]
      // One seat on every tick that tells, whatever it keeps: none over a tick that keeps nothing.
      for (const at of [0.2, 25 / 70, 0.6, 0.9]) {
        expect(on(at), String(at)).toEqual(['lozenge'])
        expect(tickAt(at)!.querySelectorAll(`.${C}-rail-kinds[data-seat]`), String(at)).toHaveLength(1)
      }
      expect([over(25 / 70), over(0.6), over(0.9), over(0.2)]).toEqual([['dash', 'dot'], ['wedge'], ['dash'], []])
      expect(tickAt(0.2)!.querySelector(`.${C}-rail-kinds:not([data-seat])`)).toBeNull()
      screen!.close(true); screen = null; document.body.replaceChildren()
      // The same entry whose points tell nothing: over each tick, the very same marks in the very same columns.
      kept({ thirds: KEEPS().map(one => ({ ...one, lines: one.lines.filter(line => line.kind !== 'part') })) }, {}, surface)
      expect([[25 / 70, over(25 / 70), columns(25 / 70)], [0.6, over(0.6), columns(0.6)], [0.9, over(0.9), columns(0.9)]]).toEqual(told.slice(0, 3))
      expect(all('rail-kinds').some(one => one.hasAttribute('data-seat'))).toBe(false)
      screen!.close(true); screen = null; document.body.replaceChildren()
    }
    // Over a third's line the seat is where a jump to it lands, as what stands over it is; and both are gilt with the tick in view.
    const it_ = kept()
    const seat = tickAt(0.9)!.querySelector<HTMLElement>(`.${C}-rail-kinds[data-seat]`)!
    expect(seat.style.insetInlineStart).toContain('70%')
    it_.screen.scrub(0.9)
    expect([...tickAt(0.9)!.querySelectorAll(`.${C}-rail-kinds`)].map(one => one.hasAttribute('data-on'))).toEqual([true, true])
    expect([...tickAt(0.6)!.querySelectorAll(`.${C}-rail-kinds`)].map(one => one.hasAttribute('data-on'))).toEqual([false, false])
  })

  it('are all there over a low strip too: a fine pointer\'s has room for one over the line, and the rest lie beside it', () => {
    kept()
    expect(marks(tickAt(25 / 70))).toEqual(['dash', 'dot', 'lozenge'])
    expect(marks(tickAt(0.6))).toEqual(['wedge', 'lozenge'])
    const column = (at: number): string => tickAt(at)!.querySelector<HTMLElement>(`.${C}-rail-kinds`)!.style.getPropertyValue('--hcs-bar-fits')
    expect(column(25 / 70)).toBe('1')
    screen!.close(true); screen = null; document.body.replaceChildren()
    // Under a finger the strip is tall enough for two to stand one over the other: the note's and the voice note's, with what the point tells beside them.
    kept({}, {}, FINGER)
    expect(marks(tickAt(25 / 70))).toEqual(['dash', 'dot', 'lozenge'])
    expect(column(25 / 70)).toBe('2')
  })

  it('stand over a third\'s line where a jump to it lands, not over the middle of its stretch', () => {
    kept()
    const worn = tickAt(0.9)!.querySelector<HTMLElement>(`.${C}-rail-kinds`)!
    // The final third runs from two thirds to the end; a jump lands at 0.9, which is 70% along it.
    expect(worn.style.insetInlineStart).toContain('70%')
  })

  it('are drawn again when a clip is added, and left alone when nothing changed', () => {
    const it_ = kept()
    const tick = tickAt(0.2)!
    it_.screen.draw()
    expect(tickAt(0.2)).toBe(tick)
    it_.at.entry = { ...it_.at.entry, thirds: KEEPS().map(one => (one.third === 'first' ? { ...one, clips: ['voice-z'] } : one)) }
    it_.screen.draw()
    expect(marks(tickAt(0.2))).toEqual(['dot', 'lozenge'])
    expect(keys()).toContain('first/voice-z')
  })

  it('say a clip\'s kind once its record is read: the same item, another mark', () => {
    let read = false
    const it_ = kept({}, { clipSaid: id => (read && id.startsWith('video') ? { kind: 'video', seconds: 42 } : undefined) })
    expect(item('pct-60/video-b').getAttribute('data-kind')).toBe('clip')
    read = true
    it_.screen.draw()
    expect(item('pct-60/video-b').getAttribute('data-kind')).toBe('video')
    expect(marks(tickAt(0.6))).toEqual(['wedge', 'lozenge'])
  })
})

describe('a press on an item', () => {
  it('a note: its block is highlighted and the timeline is on its point; nothing covers the viewport', () => {
    const it_ = kept()
    tap(item('min-25/note'))
    expect(it_.screen.shown).toBe('third/min-25')
    expect(it_.screen.at).toBeCloseTo(25 / 70, 9)
    expect(document.querySelector(`.${C}-third[data-key="third/min-25"]`)!.hasAttribute('data-now')).toBe(true)
    expect([q('cover'), 'covered' in it_.last()]).toEqual([null, false])
  })

  it('a thing a point tells: a press highlights its own line, the timeline is on its point, nothing covers the viewport', () => {
    const it_ = kept()
    // At rest it is no item: the reader scrubs near its point (the end of the first third, within the rail's snap of 25 min), and it is in the row though its point is not yet the one in view.
    expect(bar().querySelector('[data-key="min-25/told/burn"]')).toBeNull()
    it_.screen.scrub(0.32)
    expect(it_.screen.point).toBe('first')
    const icon = item('min-25/told/burn')
    expect([icon.tagName, icon.getAttribute('data-kind'), icon.getAttribute('data-opens'), icon.getAttribute('aria-label')]).toEqual(['BUTTON', 'told', 'words', 'Burn, 25 min: A little wavy'])
    expect(icon.hasAttribute('data-on')).toBe(false)
    tap(icon)
    expect(it_.screen.shown).toBe('third/min-25/burn')
    expect(it_.screen.at).toBeCloseTo(25 / 70, 9)
    // Its own line wears the gilt line; its block's heading does not, and the whole smoke's line of the same thing does not either.
    expect(document.querySelector('[data-key="third/min-25/burn"]')!.hasAttribute('data-now')).toBe(true)
    expect(document.querySelector(`.${C}-third[data-key="third/min-25"]`)!.hasAttribute('data-now')).toBe(false)
    expect(document.querySelector('[data-key="burn"]')!.hasAttribute('data-now')).toBe(false)
    expect(it_.screen.steps.find(step => step.key === 'third/min-25/burn')).toMatchObject({ part: 'third/min-25', line: true })
    expect([q('cover'), 'covered' in it_.last()]).toEqual([null, false])
    // The viewport closes in on that thing at its point.
    expect(it_.last().shown).toMatchObject({ key: 'third/min-25/burn', name: 'burn', third: 'min-25' })
    // The press is the very node it was, still in the row at the place its press went to, and now it is of the point in view.
    expect(item('min-25/told/burn')).toBe(icon)
    expect(icon.isConnected).toBe(true)
    expect(icon.hasAttribute('data-on')).toBe(true)
  })

  it('a thing a point tells, in one column: the page goes to that line and stays; a note still goes to the head of the page', () => {
    const it_ = kept()
    expect(it_.screen.layout).toMatchObject({ columns: 1 })
    // A thing told is an item only at a place: the reader is at its point.
    it_.screen.scrub(25 / 70)
    const port = q('port')!
    const moves: { top: number; behavior: string }[] = []
    // The page has a height and is long (a page with no layout has none, and nothing would be moved).
    Object.defineProperty(port, 'scrollHeight', { configurable: true, get: () => 20000 })
    Object.defineProperty(port, 'clientHeight', { configurable: true, get: () => 600 })
    port.scrollTo = ((to: { top: number; behavior: string }) => { moves.push(to); port.scrollTop = to.top }) as typeof port.scrollTo
    const lies = (key: string, top: number): void => {
      for (const one of [port.querySelector<HTMLElement>(`[data-key="${key}"]`)!, port.querySelector<HTMLElement>(`[data-key="${key}"] .${C}-say`)!]) {
        one.getBoundingClientRect = () => ({ top, bottom: top + 40, left: 0, right: 300, x: 0, y: top, width: 300, height: 40, toJSON: () => ({}) })
      }
    }
    // The line lies 3,000 px down the page.
    lies('third/min-25/burn', 3000)
    tap(item('min-25/told/burn'))
    expect(it_.screen.shown).toBe('third/min-25/burn')
    expect(it_.screen.point).toBe('min-25')
    // At once, to where the line is, and left there: never back to the head of the page.
    expect(moves.at(-1)?.behavior).toBe('instant')
    expect(moves.at(-1)!.top).toBeGreaterThan(0)
    expect(port.scrollTop).toBeGreaterThan(0)
    // A note's press is told by the place's own heading at the head of the page: there the page goes.
    tap(item('min-25/note'))
    expect(it_.screen.shown).toBe('third/min-25')
    expect(port.scrollTop).toBe(0)
  })

  it('pressed again while it is still the one read, its place and its line are put back', () => {
    const it_ = kept()
    // A note is in the row at rest, and is pressed again from there; a thing told is an item only at a place, and is pressed again from one off its tick where it is still in range (0.32: the first third is in view, 25 min within the rail's snap).
    for (const [pressed, step, away] of [['min-25/told/burn', 'third/min-25/burn', 0.32], ['min-25/note', 'third/min-25', null]] as const) {
      it_.screen.scrub(away)
      tap(item(pressed))
      expect([it_.screen.shown, it_.screen.point]).toEqual([step, 'min-25'])
      // Away from its point: the line is still the one read, and its press is still in the row.
      it_.screen.scrub(away)
      expect([it_.screen.shown, it_.screen.at]).toEqual([step, away])
      tap(item(pressed))
      expect(it_.screen.shown).toBe(step)
      expect(it_.screen.at).toBeCloseTo(25 / 70, 9)
      expect(item(pressed).hasAttribute('data-on')).toBe(true)
      it_.screen.scrub(null)
    }
    // At rest the thing told is in the row no more, though its line is still the one read.
    expect(bar().querySelector('[data-key="min-25/told/burn"]')).toBeNull()
  })

  it('the whole smoke\'s note: the page goes to the words, and nothing is highlighted', () => {
    const it_ = kept()
    tap(item('/note'))
    expect([it_.screen.shown, it_.screen.at, q('cover')]).toEqual([null, null, null])
  })

  it('a video: it stands over the viewport, which is handed `covered`; the press is the clip\'s own too; Escape hands the viewport back and the keyboard is on the icon', () => {
    const it_ = kept()
    const icon = item('pct-60/video-b')
    tap(icon)
    // The reader is put on its point first.
    expect(it_.screen.at).toBe(0.6)
    const cover = q('cover')!
    expect(cover.parentElement).toBe(q('view'))
    expect(q('view')!.lastElementChild).toBe(bar())
    expect(cover.contains(it_.clips.made.get('video-b')!)).toBe(true)
    expect(it_.last().covered).toBe(true)
    expect(it_.last().place?.t).toBe(0.6)
    expect(it_.pressed).toEqual(['video-b'])
    const back = q('cover-back')!
    expect(back.getAttribute('aria-label') || back.textContent).toBe('Back to the cigar')
    expect(document.activeElement).toBe(back)
    const handed = it_.handed.length
    key('Escape', back)
    expect(q('cover')).toBeNull()
    expect('covered' in it_.last()).toBe(false)
    expect(it_.handed.length).toBe(handed + 1)
    expect(it_.quiet()).toBe(1)
    expect(document.activeElement).toBe(item('pct-60/video-b'))
    // One step back and no more: the place is still in view, the screen still up.
    expect([it_.screen.at, it_.screen.up]).toEqual([0.6, true])
  })

  it('the cover\'s own press gives it up too', () => {
    const it_ = kept()
    tap(item('pct-60/video-b'))
    tap(q('cover-back')!)
    expect([q('cover'), 'covered' in it_.last(), it_.quiet()]).toEqual([null, false, 1])
  })

  it('a picture: it stands over the viewport, and nothing is asked to play', () => {
    const it_ = kept()
    tap(item('/pic-1'))
    expect(q('cover')!.querySelector('img')!.alt).toBe('pic-1')
    expect([it_.last().covered, it_.pressed, it_.screen.at]).toEqual([true, [], null])
  })

  it('a voice note is the clip\'s own press: the screen opens nothing', () => {
    const it_ = kept()
    it_.screen.scrub(25 / 70)
    const handed = it_.handed.length
    tap(it_.clips.made.get('voice-a')!.querySelector('button')!)
    expect([q('cover'), it_.handed.length, it_.screen.shown, it_.pressed]).toEqual([null, handed, null, []])
  })

  it('a scrub gives the cover up: the viewport is handed back for the place', () => {
    const it_ = kept()
    tap(item('pct-60/video-b'))
    expect(it_.last().covered).toBe(true)
    it_.screen.scrub(0.8)
    expect(q('cover')).toBeNull()
    expect('covered' in it_.last()).toBe(false)
    expect(it_.quiet()).toBe(1)
    expect(it_.handed.filter(one => one && one.covered && one.place?.t === 0.8)).toHaveLength(0)
  })

  it('a turn to another entry, opening the viewport, and closing give the cover up first', () => {
    const turned: number[] = []
    const it_ = kept({}, { turn: by => { turned.push(by) } })
    tap(item('pct-60/video-b'))
    tap(document.querySelector<HTMLElement>(`.${C}-ways [data-way="next"]`)!)
    expect([q('cover'), turned, it_.quiet()]).toEqual([null, [1], 1])
    tap(item('pct-60/video-b'))
    it_.screen.open()
    // The cover's own clip stops, and then everything: the bar went out of sight with the viewport opened.
    expect([q('cover'), it_.quieted, 'covered' in it_.last()]).toEqual([null, ['video-b', 'video-b', undefined], false])
    it_.screen.leave()
    tap(item('pct-60/video-b'))
    it_.screen.close(true)
    expect(it_.quieted).toEqual(['video-b', 'video-b', undefined, 'video-b'])
    expect(it_.handed[it_.handed.length - 1]).toBeNull()
  })

  it('a cover whose clip was taken off the entry is given up when the entry is told again', () => {
    const it_ = kept()
    tap(item('pct-60/video-b'))
    it_.at.entry = { ...it_.at.entry, thirds: KEEPS().map(one => (one.third === 'pct-60' ? { ...one, clips: [] } : one)) }
    it_.screen.draw()
    expect([q('cover'), 'covered' in it_.last()]).toEqual([null, false])
  })

  it('Escape goes one step at a time: the cover, then the place, then the screen', () => {
    const it_ = kept()
    tap(item('pct-60/video-b'))
    expect(it_.screen.back()).toBe(true)
    expect([q('cover'), it_.screen.at, it_.screen.up]).toEqual([null, 0.6, true])
    it_.screen.back()
    expect([it_.screen.at, it_.screen.up]).toEqual([null, true])
    it_.screen.back()
    expect(it_.screen.up).toBe(false)
  })
})

describe('what a point tells', () => {
  it('an entry whose points tell answers and keep nothing has the bar: its row is empty at rest and fills as the reader scrubs, in the room it always has; one item for each thing, one mark on each tick', () => {
    const it_ = stand({ thirds: PLAIN, timeline: TIMELINE }, {}, FINGER)
    // At rest the bar is there, in its room, and its row holds nothing: an answer is an item only at a place.
    expect(bar().hidden).toBe(false)
    expect(q('view')!.lastElementChild).toBe(bar())
    expect(keys()).toEqual([])
    expect(bar().querySelector(`.${C}-bar-row`)!.childElementCount).toBe(0)
    const rest = high()
    expect(rest).toBe(`${screenBarHigh({ coarse: true, rem: 16 })}px`)
    // The ticks say where there is something to scrub to, before any place is scrubbed to.
    for (const at of [0.2, 25 / 70, 0.6, 0.9]) expect(marks(tickAt(at)), String(at)).toEqual(['lozenge'])
    // It fills at each place, as high as it was empty, so no line of text moves; and empties again at rest.
    const said: (string | null)[][] = [], drawn = new Map<string, string | null>()
    for (const [t, held] of [
      [0.2, ['first/told/flavour']], [25 / 70, ['first/told/flavour', 'min-25/told/burn']], [0.6, ['pct-60/told/strength']], [0.9, ['final/told/flavour']],
    ] as const) {
      it_.screen.scrub(t)
      expect(keys(), String(t)).toEqual(held)
      expect(high(), String(t)).toBe(rest)
      expect(bar().hidden, String(t)).toBe(false)
      // Each is a press that wears a picture of its own, and is named by its line.
      const last = items().at(-1)!
      said.push([last.tagName, last.getAttribute('aria-label')])
      drawn.set(last.getAttribute('data-key')!, last.querySelector('path')!.getAttribute('d'))
      it_.screen.scrub(null)
      expect(keys(), `${t} then rest`).toEqual([])
      expect(high(), `${t} then rest`).toBe(rest)
      expect(bar().hidden, `${t} then rest`).toBe(false)
    }
    expect(said).toEqual([
      ['BUTTON', 'Flavour, First third: Cedar'], ['BUTTON', 'Burn, 25 min: A little wavy'], ['BUTTON', 'Strength, The band came off, 60%: Full'], ['BUTTON', 'Flavour, Final third: Leather'],
    ])
    expect(new Set(drawn.values()).size).toBe(3)
    expect(drawn.get('first/told/flavour')).toBe(drawn.get('final/told/flavour'))
  })

  it('the whole smoke\'s own answers are never in the bar: only what a point tells', () => {
    // The whole smoke tells its wrapper, its burn and its strength (STEPS); no point tells anything.
    stand(NOTHING, {}, FINGER)
    expect(q('bar')).toBeNull()
    screen!.close(true); screen = null; document.body.replaceChildren()
    const it_ = kept()
    expect(keys().filter(one => one?.startsWith('/'))).toEqual(['/note', '/video-w', '/pic-1'])
    // At rest nothing told is in the row at all; at every place what is told there is a point's, never the whole smoke's.
    expect(items().filter(one => one.getAttribute('data-kind') === 'told')).toEqual([])
    for (const t of [0.2, 25 / 70, 0.6, 0.9]) {
      it_.screen.scrub(t)
      const told = items().filter(one => one.getAttribute('data-kind') === 'told')
      expect(told.length, String(t)).toBeGreaterThan(0)
      expect(told.every(one => !one.getAttribute('data-key')!.startsWith('/')), String(t)).toBe(true)
    }
  })

  it('many things at one point: at its place what is kept leads, the things follow in the json\'s order, and the tick wears one mark for them; at rest only what is kept there', () => {
    const lines: ScreenThird['lines'] = [
      { kind: 'part', part: 'Flavour', name: 'flavour', answers: ['Cedar'] }, { kind: 'part', part: 'Pairing', name: 'pairing', answers: ['Rum'] },
      { kind: 'part', part: 'Strength', name: 'strength', answers: ['Full'] }, { kind: 'part', part: 'Draw', name: 'draw', answers: ['Easy'] },
      { kind: 'part', part: 'Burn', name: 'burn', answers: ['A little wavy'] }, { kind: 'prose', text: NOTE },
    ]
    const it_ = stand({ thirds: PLAIN.map(one => (one.third === 'min-25' ? { ...one, lines } : one)), timeline: TIMELINE }, {}, FINGER)
    // At rest the row holds the note alone, the one thing kept in the whole entry.
    expect(keys()).toEqual(['min-25/note'])
    // Five things and a note: the note's mark over the tick, alone as it was before anything told wore a mark, and one mark on the tick for everything told.
    expect(marks(tickAt(25 / 70))).toEqual(['dash', 'lozenge'])
    expect(tickAt(25 / 70)!.querySelector<HTMLElement>(`.${C}-rail-kinds`)!.style.getPropertyValue('--hcs-bar-fits')).toBe('1')
    expect(tickAt(25 / 70)!.querySelectorAll(`.${C}-rail-kinds[data-seat] [data-mark]`)).toHaveLength(1)
    // At its place the point's run is whole: the note, then the things in the json's order.
    it_.screen.scrub(0.38)
    expect(keys()).toEqual(['min-25/note', 'min-25/told/burn', 'min-25/told/draw', 'min-25/told/strength', 'min-25/told/flavour', 'min-25/told/pairing'])
    // The slider says them in the same order, each by its line's own title.
    expect(rail().getAttribute('aria-valuetext')!.endsWith(': Note, Burn, Draw, Strength, Flavour, Pairing')).toBe(true)
  })

  it('on the entry being written a press on a thing opens nothing: no picker, no comment, nothing taken', () => {
    const press = vi.fn()
    const it_ = writing({ steps: STEPS().map(step => ({ ...step, press })) })
    // (A thing told is an item only at a place.)
    it_.screen.scrub(25 / 70)
    tap(item('min-25/told/burn'))
    expect(it_.screen.shown).toBe('third/min-25/burn')
    expect(press).not.toHaveBeenCalled()
    expect([it_.comments, it_.taken, q('bar-choose')]).toEqual([[], [], null])
    // The plus offers what it always did: a thing told is nothing it adds.
    tap(q('rail-add')!)
    expect(ways()).toEqual(TAKES)
  })
})

describe('what the reviewers found (2026-12-29)', () => {
  const twice = (): ScreenThird[] => PLAIN.map(one => (one.third === 'min-25'
    ? { ...one, lines: [{ kind: 'part', part: 'Burn', name: 'burn', answers: ['Even'] }, { kind: 'part', part: 'Draw', name: 'draw', answers: ['Easy'] }, { kind: 'part', part: 'Burn', name: 'burn', answers: ['Wavy'] }] }
    : one))

  it('one thing told twice under a heading is one item that says both answers, so it says what the line its press marks says', () => {
    // (The item said the first line's answer, "Even"; its press marked and went to the last line, which says "Wavy".)
    const it_ = stand({ thirds: twice(), timeline: TIMELINE }, {}, FINGER)
    // (At rest the row is empty: nothing is kept. The item is at its point.)
    expect(keys()).toEqual([])
    it_.screen.scrub(25 / 70)
    expect(keys().filter(one => one?.startsWith('min-25/'))).toEqual(['min-25/told/burn', 'min-25/told/draw'])
    expect(item('min-25/told/burn').getAttribute('aria-label')).toBe('Burn, 25 min: Even, Wavy')
    tap(item('min-25/told/burn'))
    expect(it_.screen.shown).toBe('third/min-25/burn')
    const lines = [...document.querySelectorAll<HTMLElement>('[data-key="third/min-25/burn"]')]
    expect(lines).toHaveLength(2)
    const gilt = lines.filter(one => one.hasAttribute('data-now'))
    expect(gilt).toHaveLength(1)
    // Whichever line is marked, the item named what it says.
    const said = item('min-25/told/burn').getAttribute('aria-label')!
    expect(['Even', 'Wavy'].filter(answer => gilt[0]!.textContent!.includes(answer))).toHaveLength(1)
    for (const answer of ['Even', 'Wavy']) expect(said, answer).toContain(answer)
    expect(['Even', 'Wavy'].some(answer => gilt[0]!.textContent!.includes(answer) && said.includes(answer))).toBe(true)
  })

  it('a press on a thing told, or on a note, gives up what stands over the viewport: on its own tick as off it', () => {
    // (On the point's own tick the press left the video covering the cigar and playing, with the close-up it asked for unseen; a hair off the tick the same press closed it.)
    for (const pressed of ['pct-60/told/strength', 'pct-60/note']) for (const from of [0.6, 0.62]) {
      const it_ = kept({ thirds: KEEPS().map(one => (one.third === 'pct-60' ? { ...one, lines: [...one.lines, { kind: 'prose', text: 'It turned.' }] } : one)) })
      it_.screen.scrub(from)
      const video = item('pct-60/video-b')
      expect(video, String(from)).toBeTruthy()
      tap(video)
      // (Opening it puts the reader on its point; a place off the tick is put back, with the cover still up.)
      if (from !== 0.6) it_.screen.scrub(from)
      if (!q('cover')) tap(item('pct-60/video-b'))
      expect([!!q('cover'), it_.last().covered], `${pressed} ${from}`).toEqual([true, true])
      const quiet = it_.quiet()
      tap(item(pressed))
      expect([q('cover'), 'covered' in it_.last()], `${pressed} ${from}`).toEqual([null, false])
      // The clip it held is the one stopped, once.
      expect(it_.quiet() - quiet, `${pressed} ${from}`).toBe(1)
      expect(it_.quieted.at(-1), `${pressed} ${from}`).toBe('video-b')
      expect(it_.uncovered.at(-1), `${pressed} ${from}`).toBe('video-b')
      expect(it_.screen.at, `${pressed} ${from}`).toBeCloseTo(0.6, 9)
      expect(it_.screen.shown, `${pressed} ${from}`).toBe(pressed.endsWith('note') ? 'third/pct-60' : 'third/pct-60/strength')
      // The viewport is handed for the thing the press asked for, uncovered.
      if (!pressed.endsWith('note')) expect(it_.last().shown).toMatchObject({ key: 'third/pct-60/strength' })
      screen!.close(true); screen = null; document.body.replaceChildren()
    }
  })

  it('a thing pressed off its own tick is still in sight after the row is laid for its point: the row comes to it, and the keys stay on it', () => {
    // (What is told is last in its point's run. The row was laid for the point from the run's start, and where the run is wider than the row the press was left past its end with the keys on it. Found pressing from the row at rest; a thing told is an item only at a place now, and the same holds pressed from a place where another point is the one in view.)
    const lines: ScreenThird['lines'] = [
      { kind: 'part', part: 'Burn', name: 'burn', answers: ['A little wavy'] }, { kind: 'part', part: 'Draw', name: 'draw', answers: ['Easy'] },
      { kind: 'part', part: 'Strength', name: 'strength', answers: ['Full'] }, { kind: 'part', part: 'Flavour', name: 'flavour', answers: ['Cedar'] }, { kind: 'prose', text: NOTE },
    ]
    const it_ = stand({ thirds: KEEPS().map(one => (one.third === 'min-25' ? { ...one, lines } : one)), timeline: TIMELINE }, {}, FINGER)
    const sights = vi.spyOn(ScreenBar.prototype, 'sight')
    const row = bar().querySelector<HTMLElement>(`.${C}-bar-row`)!
    // The end of the first third, within the rail's snap of 25 min: the first third is the point in view, and what 25 min holds is in range.
    it_.screen.scrub(0.32)
    expect(it_.screen.point).toBe('first')
    const pressed = item('min-25/told/flavour')
    expect(pressed.hasAttribute('data-on')).toBe(false)
    pressed.focus()
    // The row is 358 px wide. Laid for 25 min, its run is the name, then a note, a voice note and four things, 56 px apart from 60: the last lies from 340 to 384.
    const box = (left: number, width: number): DOMRect => ({ left, right: left + width, width, top: 0, bottom: 44, height: 44, x: left, y: 0, toJSON: () => ({}) })
    row.getBoundingClientRect = () => box(0, 358)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.parentElement !== row) return box(0, 0)
      const run = [...row.children].filter(one => one.hasAttribute('data-on') || one.textContent === '25 min')
      const at = run.indexOf(this)
      return at < 0 ? box(-500, 44) : box(at === 0 ? 0 : 60 + (at - 1) * 56, at === 0 ? 48 : 44)
    })
    row.scrollLeft = 0
    tap(pressed)
    expect([it_.screen.shown, it_.screen.point]).toEqual(['third/min-25/flavour', 'min-25'])
    expect(keys().slice(-6)).toEqual(['min-25/note', 'min-25/voice-a', 'min-25/told/burn', 'min-25/told/draw', 'min-25/told/strength', 'min-25/told/flavour'])
    // It is asked into sight after the row was laid, and the row came to it: its end is at the row's end, less the row's own margin.
    expect(sights).toHaveBeenLastCalledWith('min-25/told/flavour')
    expect(item('min-25/told/flavour')).toBe(pressed)
    expect(row.scrollLeft).toBe(384 - 358)
    expect(document.activeElement).toBe(pressed)
    // A note's press asks the same; it leads its run, and the row has nothing to move for it.
    row.scrollLeft = 0
    tap(item('min-25/note'))
    expect(sights).toHaveBeenLastCalledWith('min-25/note')
    expect(row.scrollLeft).toBe(0)
  })

  it('a line with no title is said by the word for what it is, an answer: never as a change', () => {
    // (It was said by "Changed here", which is true only of an answer that differs from the one before; an item is shown for everything a point tells.)
    const thirds = PLAIN.map(one => (one.third === 'min-25' ? { ...one, lines: [{ kind: 'part' as const, part: '', name: 'draw', answers: ['Easy'] }] } : one))
    const it_ = stand({ thirds, timeline: TIMELINE }, {}, FINGER)
    it_.screen.scrub(0.38)
    expect(item('min-25/told/draw').getAttribute('aria-label')).toBe('Answer, 25 min: Easy')
    expect(rail().getAttribute('aria-valuetext')!.endsWith(': Answer')).toBe(true)
    for (const said of [item('min-25/told/draw').getAttribute('aria-label')!, rail().getAttribute('aria-valuetext')!]) expect(said).not.toMatch(/chang/i)
  })

  it('the row is named for all it holds: an entry whose points only tell answers is not said to hold notes and clips alone', () => {
    const it_ = stand({ thirds: PLAIN, timeline: TIMELINE }, {}, FINGER)
    // At a place its row holds answers and nothing else, and its name says answers too.
    it_.screen.scrub(25 / 70)
    expect(items().length).toBeGreaterThan(0)
    expect(items().every(one => one.getAttribute('data-kind') === 'told')).toBe(true)
    expect(bar().getAttribute('aria-label')).toBe(`Notes, clips and answers: ${rail().getAttribute('aria-valuetext')!.split(':')[0]}`)
    // At rest the row is empty (an answer is an item only at a place) and the bar is named by the same sentence, for the whole smoke.
    it_.screen.scrub(null)
    expect(items()).toEqual([])
    expect(bar().getAttribute('aria-label')).toBe('Notes, clips and answers: The whole smoke')
  })

  it('two things with no picture of their own, told at one point, are told apart in the row by their titles', () => {
    const thirds = PLAIN.map(one => (one.third === 'min-25' ? { ...one, lines: [...one.lines, { kind: 'part' as const, part: 'Pairing', name: 'pairing', answers: ['Rum'] }, { kind: 'part' as const, part: 'Aroma', name: 'aroma', answers: ['Sweet'] }] } : one))
    const it_ = stand({ thirds, timeline: TIMELINE }, {}, FINGER)
    it_.screen.scrub(25 / 70)
    const pair = [item('min-25/told/pairing'), item('min-25/told/aroma')]
    expect(pair[0]!.querySelector('path')!.getAttribute('d')).toBe(pair[1]!.querySelector('path')!.getAttribute('d'))
    expect(pair.map(one => one.querySelector(`.${C}-bar-said`)?.textContent)).toEqual(['Pairing', 'Aroma'])
    // The burn has a picture of its own, and no word.
    expect(item('min-25/told/burn').querySelector(`.${C}-bar-said`)).toBeNull()
  })
})

describe('the plus', () => {
  it('with nothing offered writes a comment, as it always did: no chooser', () => {
    const comments: (number | null)[] = []
    const it_ = stand({ thirds: KEEPS(), timeline: TIMELINE, whose: 'writing' }, { comment: at => { comments.push(at) } })
    it_.screen.scrub(0.6)
    tap(q('rail-add')!)
    key('Enter', rail())
    expect(comments).toEqual([0.6, 0.6])
    expect(q('bar-choose')).toBeNull()
    expect(q('rail-add')!.hasAttribute('aria-haspopup')).toBe(false)
  })

  it('with more than one thing to add unfolds a chooser in the bar\'s row, named for the place; a note is a comment, anything else is taken', () => {
    const it_ = writing()
    it_.screen.scrub(0.6)
    const add = q('rail-add')!
    expect([add.hidden, add.getAttribute('aria-label'), add.getAttribute('aria-expanded')]).toEqual([false, 'Add to this moment', 'false'])
    tap(add)
    const choose = q('bar-choose')!
    expect(bar().contains(choose)).toBe(true)
    expect(choose.getAttribute('aria-label')).toBe('Add to The band came off, 60%')
    expect(add.getAttribute('aria-expanded')).toBe('true')
    // A picture has a place on the timeline too: at one, the ways are what they are for the whole smoke.
    expect(ways()).toEqual(['note', 'voice', 'video', 'picture'])
    expect(document.activeElement).toBe(way('note'))
    expect([it_.comments, it_.taken]).toEqual([[], []])
    tap(way('note'))
    expect([it_.comments, it_.taken, q('bar-choose')]).toEqual([[0.6], [], null])
    expect(document.activeElement).toBe(add)
    tap(add)
    tap(way('video'))
    expect([it_.comments, it_.taken, q('bar-choose')]).toEqual([[0.6], [['video', 0.6]], null])
    // A picture is taken at that place, as a video is: the holder is told the kind and where.
    tap(add)
    tap(way('picture'))
    expect([it_.comments, it_.taken, q('bar-choose')]).toEqual([[0.6], [['video', 0.6], ['picture', 0.6]], null])
    expect(it_.screen.at).toBe(0.6)
  })

  it('offers a picture for the whole smoke, and takes it there', () => {
    const it_ = writing()
    tap(q('rail-add')!)
    expect(q('bar-choose')!.getAttribute('aria-label')).toBe('Add to The whole smoke')
    expect(ways()).toEqual(['note', 'voice', 'video', 'picture'])
    tap(way('picture'))
    expect(it_.taken).toEqual([['picture', null]])
  })

  it('keeps the bar\'s room on the entry being written though it keeps nothing yet: the chooser has a row to unfold in', () => {
    const it_ = writing({ thirds: [], timeline: BARE })
    expect([bar().hidden, keys()]).toEqual([false, []])
    expect(parseFloat(high())).toBeGreaterThan(0)
    it_.screen.scrub(0.4)
    tap(q('rail-add')!)
    // (At a place the ways are what they are for the whole smoke: a picture has a place too.)
    expect(ways()).toEqual(['note', 'voice', 'video', 'picture'])
    expect(q('bar-choose')!.getAttribute('aria-label')).toBe('Add to 40%')
  })

  it('gives the chooser up on Escape, on a second press, on a scrub and on a press elsewhere, taking nothing', () => {
    const it_ = writing()
    const add = q('rail-add')!
    tap(add)
    key('Escape', way('note'))
    expect([q('bar-choose'), document.activeElement, it_.screen.up]).toEqual([null, add, true])
    tap(add); tap(add)
    expect(q('bar-choose')).toBeNull()
    tap(add)
    it_.screen.scrub(0.6)
    expect(q('bar-choose')).toBeNull()
    tap(add)
    tap(q('port')!)
    expect(q('bar-choose')).toBeNull()
    expect([it_.comments, it_.taken]).toEqual([[], []])
  })

  it('a pointer that presses the plus while the chooser is up folds it, and the click that press ends in does not unfold it again', async () => {
    writing()
    const add = q('rail-add')!
    const press = (on: Element): void => { on.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); tap(on) }
    press(add)
    expect(q('bar-choose')).not.toBeNull()
    press(add)
    expect(q('bar-choose')).toBeNull()
    await new Promise(done => setTimeout(done, 0))
    press(add)
    expect(q('bar-choose')).not.toBeNull()
    // A press that comes down anywhere else folds it, and the plus unfolds it at the next press.
    q('port')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(q('bar-choose')).toBeNull()
    await new Promise(done => setTimeout(done, 0))
    press(add)
    expect(q('bar-choose')).not.toBeNull()
  })

  it('the press under the heading stays a writing press, and with one thing offered the plus adds that', () => {
    const one = writing({}, { takes: () => ['voice'] })
    one.screen.scrub(0.6)
    tap(q('here-add')!)
    expect([one.comments, one.taken, q('bar-choose')]).toEqual([[0.6], [], null])
    tap(q('rail-add')!)
    expect([one.comments, one.taken, q('bar-choose')]).toEqual([[0.6], [['voice', 0.6]], null])
    expect(q('rail-add')!.getAttribute('aria-label')).not.toBe('Add to this moment')
  })

  it('offers nothing on an entry that is only read, whatever is answered', () => {
    kept({}, { comment: () => {}, takes: () => TAKES })
    expect(q('rail-add')!.hidden).toBe(true)
  })
})

describe('while something of the pages stands over it', () => {
  it('takes no press and no key, and gives the keyboard back where it was', () => {
    const it_ = writing()
    const add = q('rail-add')!
    it_.screen.scrub(0.6)
    add.focus()
    it_.screen.waits(true)
    expect(node().inert).toBe(true)
    key('ArrowRight', rail())
    tap(add)
    tap(item('pct-60/video-b'))
    expect([it_.screen.at, q('bar-choose'), q('cover'), it_.comments, it_.taken]).toEqual([0.6, null, null, [], []])
    expect(key('Escape', rail()).defaultPrevented).toBe(false)
    expect(it_.screen.up).toBe(true)
    ;(document.activeElement as HTMLElement | null)?.blur()
    it_.screen.waits(false)
    expect(node().inert).toBe(false)
    expect(document.activeElement).toBe(add)
    key('ArrowRight', rail())
    expect(it_.screen.at).toBe(0.9)
  })

  it('is drawn again after with what was added, the new icon in the row and its mark on the tick', () => {
    const it_ = writing()
    it_.screen.scrub(0.2)
    it_.screen.waits(true)
    it_.at.entry = { ...it_.at.entry, thirds: KEEPS().map(one => (one.third === 'first' ? { ...one, clips: ['voice-z'] } : one)) }
    it_.screen.waits(false)
    it_.screen.draw()
    expect(keys()).toContain('first/voice-z')
    expect(marks(tickAt(0.2))).toEqual(['dot', 'lozenge'])
  })
})

describe('keys and fingers in the bar', () => {
  it('a key in the bar is the bar\'s: it never moves the rail, steps the highlight, or turns the entry', () => {
    const turned: number[] = []
    const keyed = vi.spyOn(ScreenBar.prototype, 'keyed')
    const it_ = kept({}, { turn: by => { turned.push(by) } })
    it_.screen.scrub(25 / 70)
    const on = item('min-25/note')
    on.focus()
    for (const name of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'ArrowDown', 'ArrowUp', 'PageDown']) key(name, on)
    expect(keyed).toHaveBeenCalled()
    expect(keyed.mock.calls.every(([, rtl]) => rtl === false)).toBe(true)
    expect(it_.screen.at).toBeCloseTo(25 / 70, 9)
    expect([it_.screen.shown, turned]).toEqual([null, []])
  })

  it('the bar is one stop of the Tab, after the rail', () => {
    kept()
    const stops = items().filter(one => one.tabIndex === 0 || !!one.querySelector('[tabindex="0"]'))
    expect(stops.length).toBeLessThanOrEqual(1)
  })

  it('a finger that starts in the bar pans its row: it never steps the highlight and never turns the entry', () => {
    const turned: number[] = []
    const it_ = kept({}, { turn: by => { turned.push(by) } })
    touch(item('min-25/note'), 'touchstart', 300, 200, 1000)
    touch(item('min-25/note'), 'touchend', 100, 200, 1100)
    expect([it_.screen.shown, turned]).toEqual([null, []])
    // The same swipe on the viewport steps: the bar alone is left to its own.
    touch(q('open')!, 'touchstart', 300, 60, 2000)
    touch(q('open')!, 'touchend', 100, 60, 2100)
    expect(it_.screen.shown).not.toBeNull()
  })

  it('a press in the bar is never a press on the page: nothing a hand highlighted is given up by it', () => {
    const it_ = kept()
    it_.screen.go('burn')
    tap(bar())
    expect(it_.screen.shown).toBe('burn')
  })

  it('where reading runs from the right the bar is told so, and is laid as ever', () => {
    const keyed = vi.spyOn(ScreenBar.prototype, 'keyed')
    const it_ = kept({}, {}, { ...PHONE, rtl: true })
    expect(rail().dir).toBe('rtl')
    // (At rest: the seven things kept, and nothing told.)
    expect(keys()).toEqual(['/note', '/video-w', '/pic-1', 'min-25/note', 'min-25/voice-a', 'pct-60/video-b', 'final/note'])
    expect(marks(tickAt(25 / 70))).toEqual(['dash', 'dot', 'lozenge'])
    it_.screen.scrub(25 / 70)
    const on = item('min-25/note')
    on.focus()
    key('ArrowLeft', on)
    expect(keyed.mock.calls[keyed.mock.calls.length - 1]![1]).toBe(true)
    expect(it_.screen.at).toBeCloseTo(25 / 70, 9)
  })
})

describe('a picture at a moment', () => {
  /** The first third keeps a picture: a clip whose record says it is one, with no length. */
  const PICTURED = (): ScreenThird[] => KEEPS().map(one => (one.third === 'first' ? { ...one, clips: ['picture-p'] } : one))
  const KEY = 'first/picture-p'
  /** What the pages answer: a small copy for the icon (a new one each time), and for the large one the clip's own element, the same one each time. */
  function pictures() {
    const calls: unknown[][] = []
    const large = new Map<string, HTMLElement>()
    const photo = (...args: [string, boolean?]): HTMLElement => {
      calls.push(args)
      const [id, small] = args
      if (small) { const one = document.createElement('img'); one.alt = `small ${id}`; return one }
      let one = large.get(id)
      if (!one) {
        one = document.createElement('span')
        one.className = 'hc-journal-clip'
        one.setAttribute('data-kind', 'picture')
        one.setAttribute('data-state', 'idle')
        large.set(id, one)
      }
      return one
    }
    const of = (id: string, small: boolean): unknown[][] => calls.filter(one => one[0] === id && (small ? one[1] === true : one.length === 1))
    return { photo, calls, large, of }
  }
  const said = (read: () => boolean): ScreenAsk['clipSaid'] => id =>
    (id.startsWith('picture') ? (read() ? { kind: 'picture' } : undefined) : id.startsWith('voice') ? { kind: 'voice', seconds: 12 } : id.startsWith('video') ? { kind: 'video', seconds: 42 } : undefined)

  it('its icon asks for its small copy; a press asks for it large, with no second word, and covers the viewport; nothing is played, and closing silences nothing', () => {
    const p = pictures()
    const it_ = kept({ thirds: PICTURED() }, { clipSaid: said(() => true), photo: p.photo }, FINGER)
    const icon = item(KEY)
    expect([icon.tagName, icon.getAttribute('data-kind'), icon.getAttribute('data-opens')]).toEqual(['BUTTON', 'picture', 'cover'])
    // Its icon is its small copy, asked for as small; no length is drawn, for it has none.
    expect(icon.querySelector<HTMLImageElement>(`.${C}-bar-thumb img`)!.alt).toBe('small picture-p')
    expect(icon.querySelector(`.${C}-bar-time`)).toBeNull()
    expect([p.of('picture-p', true).length, p.of('picture-p', false).length]).toEqual([1, 0])
    // It is a clip, and the bar is on: neither its block nor the story draws it.
    expect(q('port')!.querySelector('[data-id$="picture-p"]')).toBeNull()
    // The tick at its point wears the square.
    expect(marks(tickAt(0.2))).toEqual(['square', 'lozenge'])
    // No clip's element was asked for it: a kind that is its own picture is asked as a picture.
    expect(it_.clips.asked.some(([id]) => id === 'picture-p')).toBe(false)

    tap(icon)
    // The reader is put on its point, and it stands over the whole surface from that one press (a picture is looked at whole: screen-bar.json `whole`), everything under it waiting: what was answered for it large.
    expect(it_.screen.at).toBe(0.2)
    const large = p.large.get('picture-p')!
    const cover = q('cover')!
    expect([cover.getAttribute('data-kind'), cover.parentElement, cover.hasAttribute('data-full'), q('cover-within')!.firstElementChild]).toEqual(['picture', node(), true, large])
    expect([q('view')!.inert, q('port')!.inert, q('ways')!.inert, q('cover-grow')!.getAttribute('aria-label')]).toEqual([true, true, true, 'Smaller'])
    expect(it_.last().covered).toBe(true)
    expect(p.of('picture-p', false)).toEqual([['picture-p']])
    expect(document.activeElement).toBe(q('cover-back'))
    // Nothing is asked to play, and no clip's element is asked for.
    expect([it_.pressed, it_.clips.asked.some(([id]) => id === 'picture-p')]).toEqual([[], false])
    // Closing hands the viewport back and silences nothing; the element is left as it was handed in.
    tap(q('cover-back')!)
    expect([q('cover'), 'covered' in it_.last(), it_.quieted, it_.pressed]).toEqual([null, false, [], []])
    expect([q('view')!.inert, q('port')!.inert, q('ways')!.inert]).toEqual([false, false, false])
    expect(document.activeElement).toBe(item(KEY))
    expect(large.getAttribute('data-kind')).toBe('picture')
    // Opened again it is the same element; a scrub away gives it up, still with nothing silenced.
    tap(item(KEY))
    expect(q('cover-within')!.firstElementChild).toBe(large)
    it_.screen.scrub(0.9)
    expect([q('cover'), it_.quieted]).toEqual([null, []])
    // In range of its point it is in the row; far from it, it is not.
    expect(keys()).not.toContain(KEY)
    it_.screen.scrub(0.2)
    expect(keys()).toContain(KEY)
  })

  it('with a note and a video at the same point, its mark is the last the tick wears and its icon the last in the run of what is kept there; at the place, what the point tells stands after', () => {
    const p = pictures()
    const it_ = kept({ thirds: KEEPS().map(one => (one.third === 'min-25' ? { ...one, clips: ['picture-p', 'video-c', 'voice-a'] } : one)) }, { clipSaid: said(() => true), photo: p.photo }, FINGER)
    expect(marks(tickAt(25 / 70))).toEqual(['dash', 'dot', 'wedge', 'square', 'lozenge'])
    // At rest the point's run is what it keeps, the picture last.
    expect(keys().filter(one => one?.startsWith('min-25/'))).toEqual(['min-25/note', 'min-25/voice-a', 'min-25/video-c', 'min-25/picture-p'])
    // At the place what it tells stands after everything kept there.
    it_.screen.scrub(25 / 70)
    expect(keys().filter(one => one?.startsWith('min-25/'))).toEqual(['min-25/note', 'min-25/voice-a', 'min-25/video-c', 'min-25/picture-p', 'min-25/told/burn'])
  })

  it('pressed before its record was read, it is opened again as the picture it is', () => {
    let read = false
    const p = pictures()
    const it_ = kept({ thirds: PICTURED() }, { clipSaid: said(() => read), photo: p.photo })
    const icon = item(KEY)
    // Not read yet: the unread kind, which opens over the viewport holding the clip's own element.
    expect([icon.getAttribute('data-kind'), icon.getAttribute('data-opens'), p.calls.filter(one => one[0] === 'picture-p')]).toEqual(['clip', 'cover', []])
    tap(icon)
    const unread = it_.clips.made.get('picture-p')!
    expect([q('cover')!.getAttribute('data-kind'), q('cover-within')!.firstElementChild, it_.last().covered]).toEqual(['clip', unread, true])
    expect(document.activeElement).toBe(q('cover-back'))
    const before = q('cover')!, handed = it_.handed.length
    // The record arrives, and whoever holds the screen says draw().
    read = true
    it_.screen.draw()
    // The cover that was is gone, and one is up for the item as it is now: holding what photo(id) answered, asked once and with no second word.
    const cover = q('cover')!
    expect(all('cover').length).toBe(1)
    expect(cover).not.toBe(before)
    expect([cover.getAttribute('data-kind'), cover.getAttribute('data-key'), cover.parentElement, cover.hasAttribute('data-full')]).toEqual(['picture', KEY, node(), true])
    expect(q('cover-within')!.firstElementChild).toBe(p.large.get('picture-p')!)
    expect(p.of('picture-p', false)).toEqual([['picture-p']])
    expect(cover.contains(unread)).toBe(false)
    // The icon is the press it was, now with its small copy.
    expect(item(KEY)).toBe(icon)
    expect([icon.getAttribute('data-kind'), p.of('picture-p', true).length]).toEqual(['picture', 1])
    // The viewport stayed covered: whatever was handed for the telling, none of it was a viewport given back in between; and the place was not moved.
    expect([it_.last().covered, it_.handed.slice(handed).every(one => one?.covered === true), it_.screen.at]).toEqual([true, true, 0.2])
    // The keys were in the cover that went: they are on the new one's way back.
    expect(document.activeElement).toBe(q('cover-back'))
    // Nothing was pressed to play. What the cover that went held as a clip not yet read was let go as any clip is; closing the picture silences nothing more.
    expect([it_.pressed, it_.quieted]).toEqual([[], ['picture-p']])
    tap(q('cover-back')!)
    expect([q('cover'), 'covered' in it_.last(), it_.quieted]).toEqual([null, false, ['picture-p']])
    expect(document.activeElement).toBe(icon)
    // Told again unchanged, nothing is opened by itself.
    it_.screen.draw()
    expect([q('cover'), p.of('picture-p', false).length]).toEqual([null, 1])
  })

  it('opened again, the keys are taken only where they were in the cover, and it is as large as it was', () => {
    let read = false
    const p = pictures()
    const it_ = kept({ thirds: PICTURED() }, { clipSaid: said(() => read), photo: p.photo })
    tap(item(KEY))
    tap(q('cover-grow')!)
    expect([q('cover')!.hasAttribute('data-full'), q('cover')!.parentElement, q('view')!.inert]).toEqual([true, node(), true])
    // The keys are elsewhere (nowhere on the page).
    ;(document.activeElement as HTMLElement | null)?.blur()
    read = true
    it_.screen.draw()
    const cover = q('cover')!
    expect([cover.getAttribute('data-kind'), cover.hasAttribute('data-full'), cover.parentElement]).toEqual(['picture', true, node()])
    expect([q('view')!.inert, q('port')!.inert, q('ways')!.inert]).toEqual([true, true, true])
    expect(cover.contains(document.activeElement)).toBe(false)
    expect(q('cover-grow')!.getAttribute('aria-label')).toBe('Smaller')
    it_.screen.back()
    expect([q('cover'), q('view')!.inert, q('port')!.inert, q('ways')!.inert]).toEqual([null, false, false, false])
  })

  it('while something of the pages stands over the screen the cover is given up and not opened again', () => {
    let read = false
    const p = pictures()
    const it_ = kept({ thirds: PICTURED() }, { clipSaid: said(() => read), photo: p.photo })
    tap(item(KEY))
    it_.screen.waits(true)
    read = true
    it_.screen.draw()
    expect([q('cover'), 'covered' in it_.last(), p.of('picture-p', false).length]).toEqual([null, false, 0])
    it_.screen.waits(false)
    it_.screen.draw()
    expect(q('cover')).toBeNull()
    // A press opens it as the picture it is.
    tap(item(KEY))
    expect([q('cover')!.getAttribute('data-kind'), p.of('picture-p', false).length]).toEqual(['picture', 1])
  })

  it('a clip that turns out to be a video is opened again the same way: by the path a press takes, its own press with it', () => {
    let read = false
    const it_ = kept({}, { clipSaid: id => (id === 'video-b' ? (read ? { kind: 'video', seconds: 42 } : undefined) : id.startsWith('voice') ? { kind: 'voice', seconds: 12 } : undefined) })
    tap(item('pct-60/video-b'))
    const clip = it_.clips.made.get('video-b')!
    expect([q('cover')!.getAttribute('data-kind'), it_.pressed]).toEqual(['clip', []])
    read = true
    it_.screen.draw()
    expect([all('cover').length, q('cover')!.getAttribute('data-kind'), q('cover')!.contains(clip), it_.last().covered]).toEqual([1, 'video', true, true])
    expect(it_.pressed).toEqual(['video-b'])
    expect(document.activeElement).toBe(q('cover-back'))
    // Told again as the same kind, the cover is left as it stands.
    const cover = q('cover')!
    it_.screen.draw()
    expect([q('cover'), it_.pressed]).toEqual([cover, ['video-b']])
  })

  it('a flat photograph is asked for as it always was: small for its icon, large for the story and for the cover', () => {
    const p = pictures()
    kept({}, { photo: p.photo })
    // Its icon in the whole smoke's part of the row, and the story's own photograph.
    expect(p.of('pic-1', true).length).toBe(1)
    expect(p.of('pic-1', false).length).toBe(1)
    expect(q('story')!.querySelector('[data-id="pic-1"]')).not.toBeNull()
    tap(item('/pic-1'))
    expect(p.of('pic-1', false).length).toBe(2)
    expect(q('cover')!.getAttribute('data-kind')).toBe('picture')
  })
})

describe('what the reviewers found (2026-12-27)', () => {
  const later = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))
  const LOW: ScreenSurface = { width: 844, height: 390, rem: 16, coarse: true }

  it('a clip opened before its record was read, which turns out to play where it lies, gives the cover up: the viewport is handed back and the row has its element', () => {
    // An entry read from hosts: the record of the voice note at 25 min has not come yet, so its icon is the unread kind, which opens over the viewport.
    let read = false
    const it_ = kept({}, { clipSaid: id => (id === 'voice-a' ? (read ? { kind: 'voice', seconds: 12 } : undefined) : id.startsWith('video') ? { kind: 'video', seconds: 42 } : undefined) })
    const icon = item('min-25/voice-a')
    expect([icon.getAttribute('data-kind'), icon.getAttribute('data-opens'), icon.tagName]).toEqual(['clip', 'cover', 'BUTTON'])
    tap(icon)
    const clip = it_.clips.made.get('voice-a')!
    expect([q('cover')!.contains(clip), it_.last().covered]).toEqual([true, true])
    expect(document.activeElement).toBe(q('cover-back'))
    // The record arrives, and whoever holds the screen says draw().
    read = true
    it_.screen.draw()
    expect(q('cover')).toBeNull()
    expect('covered' in it_.last()).toBe(false)
    const now = item('min-25/voice-a')
    expect([now.getAttribute('data-kind'), now.getAttribute('data-opens'), now.contains(clip)]).toEqual(['voice', 'plays', true])
    // The keys were in the cover: they are on the clip's own press in the row, not on nothing.
    expect(document.activeElement).toBe(clip.querySelector('button'))
    for (const way of [q('view')!, q('port')!, q('ways')!]) expect(!!way.inert).toBe(false)
  })

  it('closing a picture silences nothing: a voice note that plays in the bar plays on; a video that covered is the one clip stopped', () => {
    const it_ = kept()
    it_.clips.made.get('voice-a')!.setAttribute('data-state', 'playing')
    tap(item('/pic-1'))
    expect(q('cover')).not.toBeNull()
    tap(q('cover-back')!)
    tap(item('/pic-1'))
    key('Escape', q('cover-back')!)
    tap(item('/pic-1'))
    it_.screen.scrub(0.8)
    expect([q('cover'), it_.quieted]).toEqual([null, []])
    // A video that covered the viewport stops when its cover goes, and it alone is named.
    it_.screen.scrub(0.6)
    tap(item('pct-60/video-b'))
    tap(q('cover-back')!)
    expect(it_.quieted).toEqual(['video-b'])
  })

  it('a point that keeps only a clip has no block in the text and is no step: the row and its tick are where it is seen', () => {
    // The feature's own add path: a voice note taken at 25 min from the plus, nothing written there.
    const thirds: ScreenThird[] = [PLAIN[0]!, { third: 'min-25', at: 25 / 70, from: 25 / 70, to: 25 / 70, said: '25 min', lines: [], clips: ['voice-a'] }]
    const it_ = stand({ thirds, timeline: TIMELINE }, {}, FINGER)
    expect(document.querySelector(`.${C}-third[data-key="third/min-25"]`)).toBeNull()
    expect(document.querySelector(`.${C}-third[data-key="third/first"]`)).not.toBeNull()
    // No section anywhere says only a heading.
    for (const block of all('third')) expect(block.childElementCount, block.getAttribute('data-key') ?? '').toBeGreaterThan(1)
    expect(it_.screen.steps.map(step => step.key)).not.toContain('third/min-25')
    // At rest the row is the clip; what the first third tells is there at its place, and only there.
    expect(keys()).toEqual(['min-25/voice-a'])
    it_.screen.scrub(0.2)
    expect(keys()).toEqual(['first/told/flavour'])
    it_.screen.scrub(null)
    expect(keys()).toEqual(['min-25/voice-a'])
    expect(marks(tickAt(25 / 70))).toEqual(['dot'])
    // Opened to the whole surface, no step shows only that heading either.
    it_.screen.open()
    const seen = new Set<string>()
    for (let at = 0; at < 12; at++) { seen.add(q('one')!.getAttribute('data-key') ?? ''); key('ArrowRight', q('opened')!) }
    expect([...seen]).not.toContain('third/min-25')
    it_.screen.leave()
    it_.screen.scrub(null)
    // An entry that keeps nothing but a clip is not said to hold nothing.
    it_.at.entry = { ...it_.at.entry, steps: [whole('')], thirds: [thirds[1]!] }
    it_.screen.draw()
    expect(q('notice')).toBeNull()
    expect(keys()).toEqual(['min-25/voice-a'])
    // (Told with nothing at all, it does say so: the guard above can fail.)
    it_.at.entry = { ...it_.at.entry, thirds: [], timeline: undefined }
    it_.screen.draw()
    expect(q('notice')).not.toBeNull()
  })

  it('a tick left out for want of room has its kinds worn by the tick drawn before it', () => {
    // Two hours: an answer at 25 min and a video at 26 min are three pixels apart on a phone's rail, and one tick is drawn.
    const points: ScreenPoint[] = [
      { id: 'min-25', from: 25 / 120, to: 25 / 120, at: 25 / 120, said: '25 min', third: null },
      { id: 'min-26', from: 26 / 120, to: 26 / 120, at: 26 / 120, said: '26 min', third: null },
    ]
    const thirds: ScreenThird[] = [
      { third: 'min-25', at: 25 / 120, from: 25 / 120, to: 25 / 120, said: '25 min', lines: [{ kind: 'part', part: 'Burn', name: 'burn', answers: ['Wavy'] }] },
      { third: 'min-26', at: 26 / 120, from: 26 / 120, to: 26 / 120, said: '26 min', lines: [], clips: ['video-b'] },
    ]
    stand({ thirds, timeline: { points, minutes: 120, total: 120, told: () => ({ answers: new Map(), since: new Map(), changed: new Set(), inView: null }) } }, {}, FINGER)
    const ticks = [...rail().children].filter(one => one.hasAttribute('data-at'))
    expect(ticks.map(one => Number(one.getAttribute('data-at')))).toEqual([25 / 120])
    expect(marks(ticks[0])).toEqual(['wedge', 'lozenge'])
  })

  it('what plays in the bar stops when the bar goes out of sight: opened to the whole surface, there is no press left to stop it by', () => {
    const it_ = kept()
    it_.screen.scrub(25 / 70)
    it_.clips.made.get('voice-a')!.setAttribute('data-state', 'playing')
    it_.screen.open()
    expect([bar().hidden, it_.quieted]).toEqual([true, [undefined]])
    // Back, nothing more is asked: the bar is in sight again.
    it_.screen.leave()
    expect([bar().hidden, it_.quieted]).toEqual([false, [undefined]])
  })

  it('the row is named for the place in view, as the rail says it, where no point is in view and nothing is in range', () => {
    const points = POINTS.filter(one => one.third === null)
    const it_ = stand({ thirds: KEEPS().filter(one => one.third === 'min-25' || one.third === 'pct-60'), timeline: { ...TIMELINE, points } }, {}, FINGER)
    expect(bar().getAttribute('aria-label')).toBe('Notes, clips and answers: The whole smoke')
    it_.screen.scrub(0.02)
    expect(keys()).toEqual([])
    const said = rail().getAttribute('aria-valuetext')!
    expect(said).not.toContain('whole smoke')
    expect(bar().getAttribute('aria-label')).toBe(`Notes, clips and answers: ${said}`)
  })

  it('what a place holds is joined as the language joins a list, by the catalog\'s own sentence', async () => {
    const { I18N_IOC_KEY } = await import('@hypercomb/core')
    const OWN = (await import('./words/words.json')).default as Readonly<Record<string, Readonly<Record<string, string>>>>
    const CLIPS = (await import('../clips/words/words.json')).default as Readonly<Record<string, Readonly<Record<string, string>>>>
    for (const [language, joined] of [['ja', 'メモ、ボイスメモ'], ['ar', null]] as const) {
      const words = { ...CLIPS[language]!, ...OWN[language]! }
      const i18n = { t: (word: string, params?: Record<string, string | number>) => (words[word] ?? word).replace(/\{(\w+)\}/g, (_, name: string) => String(params?.[name] ?? '')) }
      vi.stubGlobal('ioc', { get: (name: string) => (name === I18N_IOC_KEY ? i18n : undefined) })
      const it_ = kept()
      it_.screen.scrub(25 / 70)
      const said = rail().getAttribute('aria-valuetext')!
      // What is kept by its kind's word, then what is told there by its line's own title, as the entry writes it.
      const list = [words['journal.screen.bar.note']!, words['journal.clips.voice']!, 'Burn', 'Flavour']
        .reduce((before, what) => (before ? words['journal.screen.bar.list']!.replace('{list}', before).replace('{what}', what) : what), '')
      expect(said.endsWith(list), `${language}: ${said}`).toBe(true)
      // No comma of another script was written between them.
      expect(said.includes(', '), `${language}: ${said}`).toBe(false)
      if (joined) expect(list).toBe(`${joined}、Burn、Flavour`)
      it_.screen.close(true)
      screen = null
      document.body.replaceChildren()
    }
  })

  it('what covers the viewport can be made larger: over the whole surface with everything else waiting, and back; Escape gives it up from there too', () => {
    const it_ = kept()
    const icon = item('/pic-1')
    tap(icon)
    const cover = q('cover')!, grow = q('cover-grow')!
    // A picture is over the whole surface from its first press; its own press puts it over the viewport.
    expect([cover.parentElement, grow.getAttribute('aria-label')]).toEqual([node(), 'Smaller'])
    tap(grow)
    expect([cover.parentElement, grow.getAttribute('aria-label')]).toEqual([q('view'), 'Larger'])
    const handed = it_.handed.length
    tap(grow)
    // The cover is the screen's own child now, over everything; nothing under it takes a key or a press.
    expect([cover.parentElement, cover.hasAttribute('data-full'), grow.getAttribute('aria-label')]).toEqual([node(), true, 'Smaller'])
    expect([q('view')!.inert, q('port')!.inert, q('ways')!.inert]).toEqual([true, true, true])
    expect(document.activeElement).toBe(grow)
    // The viewport stays handed as covered: nothing is handed again for it.
    expect([it_.last().covered, it_.handed.length]).toEqual([true, handed])
    tap(grow)
    expect([cover.parentElement, cover.hasAttribute('data-full'), cover.nextElementSibling, grow.getAttribute('aria-label')]).toEqual([q('view'), false, bar(), 'Larger'])
    expect([q('view')!.inert, q('port')!.inert, q('ways')!.inert]).toEqual([false, false, false])
    // Larger again, and one step back: it is given up, the page is the reader's, the keys on the icon.
    tap(grow)
    key('Escape', grow)
    expect([q('cover'), 'covered' in it_.last(), it_.screen.up]).toEqual([null, false, true])
    expect([q('view')!.inert, q('port')!.inert, q('ways')!.inert]).toEqual([false, false, false])
    expect(document.activeElement).toBe(item('/pic-1'))
    // Whoever holds the screen says "back" the same way.
    tap(item('/pic-1'))
    expect(q('cover')!.hasAttribute('data-full')).toBe(true)
    expect(it_.screen.back()).toBe(true)
    expect([q('cover'), q('view')!.inert]).toEqual([null, false])
  })

  it('a picture that cannot be read never leaves the viewport covered by nothing: the cover is given up and the keys are on its icon', async () => {
    const lost: HTMLElement[] = []
    const it_ = kept({}, { photo: id => { const one = document.createElement('img'); one.alt = id; lost.push(one); return one } })
    tap(item('/pic-1'))
    expect(it_.last().covered).toBe(true)
    // It never came: the pages' photograph takes itself out.
    lost[lost.length - 1]!.remove()
    await later()
    expect([q('cover'), 'covered' in it_.last()]).toEqual([null, false])
    expect(document.activeElement).toBe(item('/pic-1'))
  })

  it('a clip that stayed and falls silent with the keys on it, where the row holds nothing else, hands them to the rail', async () => {
    const points = POINTS.filter(one => one.third === null)
    const it_ = stand({ thirds: KEEPS().filter(one => one.third === 'min-25'), timeline: { ...TIMELINE, points } }, {}, FINGER)
    it_.screen.scrub(25 / 70)
    const clip = it_.clips.made.get('voice-a')!
    clip.setAttribute('data-state', 'playing')
    it_.screen.scrub(0.9)
    expect(keys()).toEqual(['min-25/voice-a'])
    clip.querySelector('button')!.focus()
    clip.setAttribute('data-state', 'paused')
    await later()
    expect(keys()).toEqual([])
    expect(document.activeElement).toBe(rail())
    // The screen's own keys are alive: Escape gives the place up.
    key('Escape', rail())
    expect(it_.screen.at).toBeNull()
  })

  it('on a low surface the bar lies in the strip beside the rail and takes nothing from the page', () => {
    for (const rem of [16, 32]) {
      const surface = { ...LOW, rem }
      const it_ = kept({}, {}, surface)
      expect(it_.screen.layout).toMatchObject({ columns: 1, low: true })
      // No room of its own: the page starts where it does on an entry with no bar.
      expect(high()).toBe('0px')
      expect(bar().hidden).toBe(false)
      expect(bar().hasAttribute('data-beside')).toBe(true)
      const margin = it_.screen.layout!.margin
      const railAt = parseFloat(rail().style.left), railWide = parseFloat(rail().style.width)
      const barAt = parseFloat(bar().style.left), barWide = parseFloat(bar().style.width)
      // The rail from the foot end, then the bar, inside the margins, neither over the other.
      expect(railAt).toBeCloseTo(margin, 3)
      expect(barAt).toBeGreaterThanOrEqual(railAt + railWide)
      expect(barAt + barWide).toBeCloseTo(surface.width - margin, 3)
      expect(railWide).toBeGreaterThan(surface.width * 0.4)
      expect(barWide).toBeGreaterThan(surface.width * 0.4)
      // The rail is scrubbed where it lies: its far end is the last of the smoke.
      rail().dispatchEvent(Object.assign(new MouseEvent('pointerdown', { bubbles: true, clientX: railAt + railWide, button: 0 }), { pointerId: 1 }))
      rail().dispatchEvent(Object.assign(new MouseEvent('pointerup', { bubbles: true, clientX: railAt + railWide, button: 0 }), { pointerId: 1 }))
      expect(it_.screen.at).toBe(1)
      it_.screen.close(true)
      screen = null
      document.body.replaceChildren()
    }
    // Upright it has its own room under the rail, as ever, and lies across.
    kept({}, {}, FINGER)
    expect([high(), bar().hasAttribute('data-beside'), bar().style.left, bar().style.width]).toEqual([`${screenBarHigh({ coarse: true, rem: 16 })}px`, false, '', ''])
  })

  it('on a low surface, read from the right, the rail still leads from the foot end and the plus is at the far end', () => {
    const it_ = writing({}, { surface: () => ({ ...LOW, rtl: true }) })
    const margin = it_.screen.layout!.margin
    const railAt = parseFloat(rail().style.left), railWide = parseFloat(rail().style.width)
    const barAt = parseFloat(bar().style.left), barWide = parseFloat(bar().style.width)
    const add = q('rail-add')!
    expect(railAt + railWide).toBeCloseTo(LOW.width - margin, 3)
    expect(barAt + barWide).toBeLessThanOrEqual(railAt)
    expect(parseFloat(add.style.left)).toBeCloseTo(margin, 3)
    expect(barAt).toBeGreaterThanOrEqual(parseFloat(add.style.left) + parseFloat(add.style.width))
  })

  it('without a bar a clip is drawn where it always was, and its element is asked for again once whoever keeps it let it go', () => {
    const it_ = stand({ clips: ['voice-x'] })
    const place = q('clip')!
    expect(place.firstElementChild).toBe(it_.clips.made.get('voice-x'))
    const asked = it_.clips.asked.length
    it_.screen.draw()
    expect(it_.clips.asked.length).toBe(asked)
    // Another entry came into sight and its clips were let go.
    it_.clips.made.get('voice-x')!.remove()
    it_.clips.made.delete('voice-x')
    it_.at.entry = { ...it_.at.entry, steps: [...STEPS(), words('Another entry that keeps the same clip.')] }
    it_.screen.draw()
    expect(q('clip')!.firstElementChild).toBe(it_.clips.made.get('voice-x'))
    expect(it_.clips.asked.length).toBe(asked + 1)
  })
})

describe('what the reviewers found (2026-12-28)', () => {
  it('a cover given up says what it was of, whatever its kind: a video\'s clip, and a picture\'s too (which is silenced by nothing)', () => {
    const it_ = kept({ thirds: KEEPS().map(one => (one.third === 'min-25' ? { ...one, clips: ['picture-p'] } : one)) }, {
      clipSaid: id => (id.startsWith('picture') ? { kind: 'picture' } : id.startsWith('video') ? { kind: 'video', seconds: 42 } : id.startsWith('voice') ? { kind: 'voice', seconds: 12 } : undefined),
      photo: () => { const one = document.createElement('span'); one.className = 'hc-journal-clip'; return one },
    })
    tap(item('pct-60/video-b'))
    expect(it_.uncovered).toEqual([])
    tap(q('cover-back')!)
    expect([it_.uncovered, it_.quieted]).toEqual([['video-b'], ['video-b']])
    // A picture: nothing in it plays, so nothing is quieted; whoever keeps the clips is still told it went.
    it_.screen.scrub(null)
    tap(item('min-25/picture-p'))
    expect(q('cover')!.getAttribute('data-kind')).toBe('picture')
    key('Escape', q('cover-back')!)
    expect([q('cover'), it_.uncovered, it_.quieted]).toEqual([null, ['video-b', 'picture-p'], ['video-b']])
    // Given up by a scrub it is told the same; and never twice for one cover.
    tap(item('min-25/picture-p'))
    it_.screen.scrub(0.9)
    expect(it_.uncovered).toEqual(['video-b', 'picture-p', 'picture-p'])
  })

  it('the cover is out of the page before that is told, so whoever keeps the clip may take its element away then', () => {
    const seen: (Element | null)[] = []
    const it_ = kept({}, { uncovered: () => { seen.push(q('cover')) } })
    tap(item('pct-60/video-b'))
    tap(q('cover-back')!)
    expect(seen).toEqual([null])
    expect('covered' in it_.last()).toBe(false)
  })

  it('the bar\'s room is what the way it is laid gives it while the chooser fits its row, and is given back as it was when the chooser goes', () => {
    writing()
    const rest = high()
    tap(q('rail-add')!)
    // Nothing is measured here (a page with no layout): the chooser asks for no more room than the bar has.
    expect([q('bar-choose') !== null, high()]).toEqual([true, rest])
    tap(q('rail-add')!)
    expect([q('bar-choose'), high()]).toEqual([null, rest])
  })

  it('a chooser that goes onto more lines has the bar as high as they are for as long as it is up, and no longer', () => {
    const it_ = writing({}, {})
    const rest = parseFloat(high())
    // Its row could not hold every choice (a phone, large text): the sheet lets it wrap, and it stands two lines high.
    const tall = rest * 2
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const high = this.classList.contains(`${C}-bar-choose`) ? tall : 0
      return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: high, width: 0, height: high, toJSON: () => ({}) } as DOMRect
    })
    tap(q('rail-add')!)
    expect(high()).toBe(`${tall}px`)
    // Told again while it is up (a record came), the room stays.
    it_.screen.draw()
    expect(high()).toBe(`${tall}px`)
    // One of them is chosen: the chooser goes, and the bar is as high as it ever was.
    tap(way('picture'))
    expect([q('bar-choose'), high(), it_.taken]).toEqual([null, `${rest}px`, [['picture', null]]])
    it_.screen.draw()
    expect(high()).toBe(`${rest}px`)
  })
})
