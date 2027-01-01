// @vitest-environment jsdom
//
// THE SMOKE'S TIMELINE ON THE JOURNAL SCREEN, on a page: the rail in the strip
// under the viewport, the place a hand, a key or a word moves, what is handed
// to what stands in the viewport, when a place is settled, what the lines and
// the heading line show there, and that an entry with no timeline is the
// screen it always was.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cigarOf } from './cigar-box.js'
import { JournalScreen, type ScreenAsk, type ScreenViewport } from './journal-screen.js'
import type { ScreenSurface } from './screen-columns.js'
import RULES from './screen-rules.json'
import type { ScreenThird } from './screen-thirds.js'
import { pointInView, type ScreenPoint, type ScreenTimeline, type ScreenToldAt } from './screen-timeline.js'
import type { ScreenEntry, ScreenStep } from './screen-told.js'

const PHONE: ScreenSurface = { width: 390, height: 844, rem: 16 }
const WIDE: ScreenSurface = { width: 1440, height: 900, rem: 16 }
const C = 'hc-journal-screen'
const SETTLE = RULES.timeline.settle

const whole = (text: string): ScreenStep => ({ key: 'whole', kind: 'whole', name: '', word: '', part: '', answers: [], text })
const thing = (name: string, part: string, answers: string[]): ScreenStep => ({ key: name, kind: 'thing', name, word: name, part, answers, text: '' })
const STEPS = (): ScreenStep[] => [
  whole('Kept for the first snow'), thing('wrapper', 'Wrapper', ['Maduro']), thing('burn', 'Burn', ['Even']), thing('strength', 'Strength', ['Medium']),
  // Only points tell the flavour: the whole smoke says every answer they give.
  thing('flavour', 'Flavour', ['Cedar', 'Leather']),
]
const POINTS: ScreenPoint[] = [
  { id: 'first', from: 0, to: 1 / 3, at: 0.2, said: 'First third', third: 'first' },
  { id: 'min-25', from: 25 / 70, to: 25 / 70, at: 25 / 70, said: '25 min', third: null, head: 9 },
  { id: 'pct-60', from: 0.6, to: 0.6, at: 0.6, said: 'The band came off, 60%', third: null, head: 13 },
  { id: 'final', from: 2 / 3, to: 1, at: 0.9, said: 'Final third', third: 'final' },
]
const COMMENT = 'I let the ash go long, longer than I should.'
const BLOCKS: ScreenThird[] = [
  { third: 'first', at: 0.2, from: 0, to: 1 / 3, said: 'First third', lines: [{ kind: 'part', part: 'Flavour', name: 'flavour', answers: ['Cedar'] }] },
  { third: 'min-25', at: 25 / 70, from: 25 / 70, to: 25 / 70, said: '25 min', lines: [{ kind: 'part', part: 'Burn', name: 'burn', answers: ['A little wavy'] }, { kind: 'prose', text: COMMENT }] },
  { third: 'pct-60', at: 0.6, from: 0.6, to: 0.6, said: 'The band came off, 60%', lines: [{ kind: 'part', part: 'Strength', name: 'strength', answers: ['Full'] }] },
  { third: 'final', at: 0.9, from: 2 / 3, to: 1, said: 'Final third', lines: [{ kind: 'part', part: 'Flavour', name: 'flavour', answers: ['Leather'] }] },
]
/** What the entry tells at a place, by hand: the timeline's own reading is proven in screen-points.spec.ts. */
function toldAt(t: number): ScreenToldAt {
  const inView = pointInView(POINTS, t)?.id ?? null
  const answers = new Map<string, string[]>(), since = new Map<string, string>()
  answers.set('flavour', t >= 2 / 3 ? ['Leather'] : ['Cedar']); since.set('flavour', t >= 2 / 3 ? 'final' : 'first')
  if (t >= 25 / 70) { answers.set('burn', ['A little wavy']); since.set('burn', 'min-25') }
  if (t >= 0.6) { answers.set('strength', ['Full']); since.set('strength', 'pct-60') }
  const changed = new Set([...since].filter(([, from]) => from === inView).map(([word]) => word))
  return { answers, since, changed, inView }
}
const TIMELINE: ScreenTimeline = { points: POINTS, minutes: 70, total: 70, told: toldAt }
const BARE: ScreenTimeline = { points: [], minutes: null, told: () => ({ answers: new Map(), since: new Map(), changed: new Set(), inView: null }) }

let screen: JournalScreen | null = null
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })) })
afterEach(() => { screen?.close(true); screen = null; document.body.replaceChildren(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function stand(more: Partial<ScreenEntry> = {}, ask: Partial<ScreenAsk> = {}, surface: ScreenSurface = PHONE) {
  const root = document.createElement('div')
  document.body.append(root)
  const entry = { steps: STEPS(), shape: cigarOf(5, 50, 0.16), date: 'Saturday', count: { at: 4, of: 12 }, ...more } as ScreenEntry
  const handed: (ScreenViewport | null)[] = [], moved: [number | null, boolean][] = [], comments: (number | null)[] = []
  screen = new JournalScreen({
    root, called: 'The entry, full screen', entry: () => entry, closed: () => {},
    stage: { show: viewport => { handed.push(viewport) } },
    moved: (at, settled) => { moved.push([at, settled]) },
    surface: () => surface,
    ...ask,
  })
  const last = (): ScreenViewport => handed[handed.length - 1]!
  return { root, handed, last, moved, comments, screen: screen! }
}
const timed = (more: Partial<ScreenEntry> = {}, ask: Partial<ScreenAsk> = {}, surface: ScreenSurface = PHONE) => stand({ thirds: BLOCKS, timeline: TIMELINE, ...more }, ask, surface)
const q = (name: string): HTMLElement | null => document.querySelector(`.${C}-${name}`)
const all = (name: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`.${C}-${name}`)]
const rail = (): HTMLElement => q('rail')!
const line = (key: string): HTMLElement => document.querySelector<HTMLElement>(`.${C}-lines [data-key="${key}"]`)!
/** The answer a line shows now: of every way it is answered along the smoke, the one that is on. */
const shows = (key: string): string => {
  const seen = line(key).cloneNode(true) as HTMLElement
  for (const off of seen.querySelectorAll('[data-off], [data-alt]:not([data-on])')) off.remove()
  return seen.textContent!.replace(/\s+/g, ' ').trim()
}
/** What the lines say to one who looks: the ways a line is answered elsewhere along the smoke lie out of sight. */
const seenLines = (): string => {
  const seen = q('lines')!.cloneNode(true) as HTMLElement
  for (const off of seen.querySelectorAll('[data-off], [data-alt]:not([data-on])')) off.remove()
  return seen.textContent!
}
const keys = (): string => [...document.querySelectorAll(`.${C}-lines > [data-key]`)].map(one => one.getAttribute('data-key')).join()
/** Where a place is on the rail, in the page's pixels (the screen stands at the page's corner here). */
const xOf = (t: number, rtl = false): number => {
  const left = parseFloat(rail().style.left), width = parseFloat(rail().style.width)
  return rtl ? left + (1 - t) * width : left + t * width
}
const point = (type: string, x: number): void => { rail().dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: 0, pointerType: 'touch', button: 0 })) }
const key = (name: string, more: KeyboardEventInit = {}, on: Element = rail()): void => { on.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })) }
const tap = (on: Element): void => { on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })) }

describe('an entry with no timeline', () => {
  it('is the screen it always was: no rail, the key in the strip, no place in what the viewport is handed', () => {
    const plain = stand()
    expect(rail().hidden).toBe(true)
    expect(q('view')!.hasAttribute('data-rail')).toBe(false)
    expect(q('rail-add')!.hidden).toBe(true)
    expect('place' in plain.last()).toBe(false)
    expect([plain.screen.at, plain.screen.point]).toEqual([null, null])
    // A place asked of it is nothing: nobody is told, and nothing is handed again.
    const handed = plain.handed.length
    plain.screen.scrub(0.5)
    expect([plain.screen.at, plain.handed.length, plain.moved]).toEqual([null, handed, []])
    expect(document.querySelector(`.${C}`)!.hasAttribute('data-at')).toBe(false)
  })

  it('hands the viewport the very thing an entry with a timeline at rest does, and draws the same lines', () => {
    const plain = stand({ thirds: BLOCKS })
    const one = JSON.stringify(plain.last()), lines = keys(), text = seenLines()
    screen!.close(true); screen = null; document.body.replaceChildren()
    const with_ = timed()
    expect(JSON.stringify(with_.last())).toBe(one)
    expect([keys(), seenLines()]).toEqual([lines, text])
    // The other ways a line is answered along the smoke are there from the first frame, out of sight and unheard.
    expect(all('line').flatMap(one => [...one.querySelectorAll('[data-alt]')]).every(alt => alt.getAttribute('aria-hidden') === 'true' && !alt.hasAttribute('data-on'))).toBe(true)
    expect(q('whole')!.textContent).toBe('The whole smoke')
  })

  it('keeps the key where an entry that is read has a timeline and no point', () => {
    stand({ timeline: BARE })
    expect(rail().hidden).toBe(true)
    expect(q('view')!.hasAttribute('data-rail')).toBe(false)
  })
})

describe('the rail', () => {
  it('has the strip under the viewport, as a slider named and said in the hive\'s language', () => {
    timed()
    expect(rail().hidden).toBe(false)
    expect(q('view')!.hasAttribute('data-rail')).toBe(true)
    expect([rail().getAttribute('role'), rail().tabIndex, rail().getAttribute('aria-valuemin'), rail().getAttribute('aria-valuemax')]).toEqual(['slider', 0, '0', '100'])
    expect(rail().getAttribute('aria-label')).toBeTruthy()
    expect(rail().getAttribute('aria-valuetext')).toBe('The whole smoke')
    expect(q('rail-now')!.hidden).toBe(true)
  })

  it('marks each point told: a third as a line over its stretch, any other as a tick; and the thirds ready made', () => {
    timed()
    expect(all('rail-notch')).toHaveLength(2)
    expect(all('rail-third').map(one => [one.style.insetInlineStart, one.style.inlineSize])).toEqual([['0%', '33.33%'], ['66.67%', '33.33%']])
    expect(all('rail-tick').map(one => one.style.insetInlineStart)).toEqual(['35.71%', '60%'])
  })

  it('lies inside the margins, and gives no height to anything: the lines stand where they stood', () => {
    const plain = stand({ thirds: BLOCKS })
    const box = JSON.stringify(plain.last().box)
    screen!.close(true); screen = null; document.body.replaceChildren()
    const with_ = timed()
    expect(JSON.stringify(with_.last().box)).toBe(box)
    expect(parseFloat(rail().style.left)).toBeGreaterThanOrEqual(0)
    expect(parseFloat(rail().style.left) + parseFloat(rail().style.width)).toBeLessThanOrEqual(PHONE.width)
  })

  it('runs from the right where reading does', () => {
    const rtl = timed({}, {}, { ...PHONE, rtl: true })
    expect(rail().dir).toBe('rtl')
    point('pointerdown', xOf(0.25, true))
    expect(rtl.screen.at).toBeCloseTo(0.25, 6)
    point('pointerup', xOf(0.25, true))
    key('ArrowLeft')
    expect(rtl.screen.at).toBeCloseTo(25 / 70, 6)
  })
})

describe('a hand on the rail', () => {
  it('moves the place at once, hands the viewport where to look, and highlights nothing', () => {
    const it_ = timed()
    const before = it_.handed.length
    point('pointerdown', xOf(0.3))
    expect(it_.screen.at).toBeCloseTo(0.3, 6)
    expect(it_.screen.shown).toBeNull()
    expect(it_.handed.length).toBeGreaterThan(before)
    const place = it_.last().place!
    expect(place.t).toBeCloseTo(0.3, 6)
    expect(place.settled).toBe(false)
    expect(place.burnt).toBeGreaterThan(0)
    expect(it_.last().shown).toBeNull()
    expect(rail().hasAttribute('data-drag')).toBe(true)
    expect(q('rail-now')!.hidden).toBe(false)
  })

  it('tells of each move unsettled, and of the place once when it lets go, on the tick it is near', () => {
    const it_ = timed()
    point('pointerdown', xOf(0.3))
    point('pointermove', xOf(0.45))
    point('pointermove', xOf(0.58))
    expect(it_.moved.every(([, settled]) => !settled)).toBe(true)
    expect(it_.moved).toHaveLength(3)
    point('pointerup', xOf(0.58))
    expect(it_.screen.at).toBe(0.6)
    expect(it_.moved.filter(([, settled]) => settled)).toEqual([[0.6, true]])
    expect(it_.last().place).toMatchObject({ t: 0.6, settled: true })
    expect(rail().hasAttribute('data-drag')).toBe(false)
    expect(it_.screen.point).toBe('pct-60')
  })

  it('has settled when it has lain still for the settle time, once, and not while it moves', () => {
    vi.useFakeTimers()
    const it_ = timed()
    point('pointerdown', xOf(0.1))
    for (let i = 1; i <= 10; i++) { vi.advanceTimersByTime(16); point('pointermove', xOf(0.1 + i * 0.02)) }
    expect(it_.moved.some(([, settled]) => settled)).toBe(false)
    vi.advanceTimersByTime(SETTLE - 1)
    expect(it_.moved.some(([, settled]) => settled)).toBe(false)
    vi.advanceTimersByTime(2)
    expect(it_.moved.filter(([, settled]) => settled)).toHaveLength(1)
    expect(it_.last().place!.settled).toBe(true)
    vi.advanceTimersByTime(SETTLE * 5)
    expect(it_.moved.filter(([, settled]) => settled)).toHaveLength(1)
  })

  it('let go off the foot end gives the place up: the whole smoke again', () => {
    const it_ = timed()
    point('pointerdown', xOf(0.3))
    point('pointerup', xOf(0) - 40)
    expect(it_.screen.at).toBeNull()
    expect('place' in it_.last()).toBe(false)
    expect(it_.moved[it_.moved.length - 1]).toEqual([null, true])
    expect(q('whole')!.textContent).toBe('The whole smoke')
  })

  it('lays nothing again while it moves: the same line nodes, and the same viewport box', () => {
    const it_ = timed()
    point('pointerdown', xOf(0.3))
    const nodes = ['wrapper', 'burn', 'strength', 'flavour'].map(line), box = it_.last().box
    point('pointermove', xOf(0.5))
    point('pointermove', xOf(0.8))
    point('pointerup', xOf(0.8))
    expect(['wrapper', 'burn', 'strength', 'flavour'].map(line)).toEqual(nodes)
    expect(it_.last().box).toEqual(box)
  })
})

describe('the lines at a place', () => {
  it('are the same lines in the same order at every place, each showing what stood then', () => {
    const it_ = timed()
    const order = keys()
    const seen: Record<string, string>[] = []
    for (const t of [0, 0.2, 25 / 70, 0.5, 0.6, 0.9, 1]) {
      it_.screen.scrub(t, true)
      expect(keys()).toBe(order)
      seen.push(Object.fromEntries(['wrapper', 'burn', 'strength', 'flavour'].map(one => [one, shows(one)])))
    }
    expect(seen[0]).toEqual({ wrapper: 'Wrapper Maduro', burn: 'Burn Even', strength: 'Strength Medium', flavour: 'Flavour Cedar' })
    expect(seen[2]).toEqual({ wrapper: 'Wrapper Maduro', burn: 'Burn A little wavy', strength: 'Strength Medium', flavour: 'Flavour Cedar' })
    expect(seen[4]).toEqual({ wrapper: 'Wrapper Maduro', burn: 'Burn A little wavy', strength: 'Strength Full', flavour: 'Flavour Cedar' })
    expect(seen[6]).toEqual({ wrapper: 'Wrapper Maduro', burn: 'Burn A little wavy', strength: 'Strength Full', flavour: 'Flavour Leather' })
    it_.screen.scrub(null)
    expect(keys()).toBe(order)
    expect(shows('flavour')).toBe('Flavour Cedar, Leather')
  })

  it('mark the ones the point in view changed, and say so to one who cannot see the mark', () => {
    const it_ = timed()
    const changed = (): string => all('line').filter(one => one.hasAttribute('data-changed')).map(one => one.getAttribute('data-key')).join()
    expect(changed()).toBe('')
    for (const [t, rows] of [[0.2, 'flavour'], [25 / 70, 'burn'], [0.6, 'strength'], [0.9, 'flavour']] as const) {
      it_.screen.scrub(t, true)
      expect(changed()).toBe([...toldAt(t).changed].join())
      expect(changed()).toBe(rows)
    }
    expect(line('flavour').querySelector('[aria-description]')).not.toBeNull()
    expect(line('flavour').getAttribute('data-from')).toBe('final')
    it_.screen.scrub(null)
    expect(changed()).toBe('')
    expect(document.querySelector(`.${C}-lines [aria-description]`)).toBeNull()
    expect(document.querySelector(`.${C}-lines [data-from]`)).toBeNull()
  })

  it('follow a hand as it crosses into another point, before it settles', () => {
    timed()
    point('pointerdown', xOf(0.3))
    expect(shows('burn')).toBe('Burn Even')
    point('pointermove', xOf(0.45))
    expect(shows('burn')).toBe('Burn A little wavy')
    expect(line('burn').hasAttribute('data-changed')).toBe(true)
  })

  it('keep the place of a line nothing has told yet, with no answer', () => {
    const only = (t: number): ScreenToldAt => ({ ...toldAt(t), answers: new Map([...toldAt(t).answers, ...(t < 0.6 ? [['strength', []] as [string, string[]]] : [])]) })
    const it_ = timed({ timeline: { ...TIMELINE, told: only } })
    it_.screen.scrub(0.2, true)
    expect(line('strength')).not.toBeNull()
    expect(line('strength').hasAttribute('data-untold')).toBe(true)
    expect(shows('strength')).toBe('Strength')
    it_.screen.scrub(0.6, true)
    expect(line('strength').hasAttribute('data-untold')).toBe(false)
    expect(shows('strength')).toBe('Strength Full')
  })
})

describe('the heading line at a place', () => {
  it('says the point in view as it is said, with the first words of its comment and a way back to the whole smoke', () => {
    const it_ = timed()
    it_.screen.scrub(25 / 70, true)
    expect(q('here-said')!.textContent).toBe('25 min')
    expect(q('here-text')!.textContent).toBe(COMMENT)
    expect(q('here-more')!.getAttribute('aria-label')).toBe(COMMENT)
    expect(q('here-rest')!.textContent).toBe('The whole smoke')
    it_.screen.scrub(0.6, true)
    // A heading written with its own words is said as written.
    expect(q('here-said')!.textContent).toBe('The band came off, 60%')
    expect(q('here-text')).toBeNull()
    // Room for a comment is kept where another point has one.
    expect(q('here-more')).not.toBeNull()
    tap(q('here-rest')!)
    expect(it_.screen.at).toBeNull()
  })

  it('reaches the whole comment in one press: its block is highlighted', () => {
    const it_ = timed()
    it_.screen.scrub(25 / 70, true)
    tap(q('here-more')!)
    expect(it_.screen.shown).toBe('third/min-25')
    expect(it_.screen.at).toBeCloseTo(25 / 70, 9)
  })

  it('says the place where no point is in view yet', () => {
    const it_ = stand({ timeline: { ...TIMELINE, points: POINTS.slice(1) }, thirds: BLOCKS.slice(1) })
    it_.screen.scrub(0.1, true)
    expect(q('here-said')!.textContent).toBe('7 min')
    expect(it_.screen.point).toBeNull()
  })
})

describe('keys', () => {
  it('step through the points in order from the rail, and back to the whole smoke', () => {
    const it_ = timed()
    rail().focus()
    const on: (number | null)[] = []
    for (let i = 0; i < 5; i++) { key('ArrowRight'); on.push(it_.screen.at) }
    expect(on).toEqual([0.2, 25 / 70, 0.6, 0.9, 0.9])
    // (What the place holds is said with it: the final third tells its flavour.)
    expect(rail().getAttribute('aria-valuetext')).toBe('Final third: Flavour')
    expect(rail().getAttribute('aria-valuenow')).toBe('90')
    for (let i = 0; i < 4; i++) key('ArrowLeft')
    expect(it_.screen.at).toBeNull()
    expect(rail().getAttribute('aria-valuetext')).toBe('The whole smoke')
  })

  it('move a little with Shift or Page, and to either end with Home and End', () => {
    const it_ = timed()
    key('ArrowRight', { shiftKey: true })
    expect(it_.screen.at).toBeCloseTo(0.05, 9)
    key('PageUp')
    expect(it_.screen.at).toBeCloseTo(0.1, 9)
    expect(rail().getAttribute('aria-valuetext')).toBe('7 min \u00b7 First third: Flavour')
    key('End')
    expect(it_.screen.at).toBe(0.9)
    key('Home')
    expect(it_.screen.at).toBeNull()
  })

  it('give up the place first with Escape, then leave', () => {
    let closed = 0
    const it_ = timed({}, { closed: () => { closed++ } })
    it_.screen.scrub(0.6)
    key('Escape')
    expect([it_.screen.at, closed, it_.screen.up]).toEqual([null, 0, true])
    key('Escape')
    expect(it_.screen.up).toBe(false)
  })

  it('tell of a place a key moved to as settled, once', () => {
    const it_ = timed()
    key('ArrowRight')
    key('ArrowRight')
    expect(it_.moved).toEqual([[0.2, true], [25 / 70, true]])
  })
})

describe('a point\'s own block', () => {
  it('pressed, takes the place to its point; a hover does not', () => {
    const it_ = timed()
    const head = document.querySelector<HTMLElement>(`.${C}-thirds [data-key="third/min-25"] .${C}-say`) ?? document.querySelector<HTMLElement>(`.${C}-thirds [data-key="third/min-25"]`)!
    tap(head)
    expect(it_.screen.at).toBeCloseTo(25 / 70, 9)
    expect(it_.screen.point).toBe('min-25')
  })

  it('is not a third: it carries its point, said as written', () => {
    timed()
    const block = document.querySelector<HTMLElement>(`[data-key="third/pct-60"][data-point]`)
    expect(block).not.toBeNull()
    expect(block!.hasAttribute('data-slot')).toBe(false)
    expect(block!.textContent).toContain('The band came off, 60%')
  })
})

describe('the entry being written', () => {
  it('has the rail though it has no point yet, and a press that writes about this moment, 44 px at least', () => {
    const comments: (number | null)[] = []
    const it_ = stand({ timeline: BARE, whose: 'writing' }, { comment: at => { comments.push(at) } })
    expect(rail().hidden).toBe(false)
    const add = q('rail-add')!
    expect(add.hidden).toBe(false)
    expect(parseFloat(add.style.width)).toBeGreaterThanOrEqual(44)
    expect(add.getAttribute('aria-label') || add.textContent).toBeTruthy()
    point('pointerdown', xOf(0.4)); point('pointerup', xOf(0.4))
    expect(it_.screen.at).toBeCloseTo(0.4, 6)
    expect(q('here-said')!.textContent).toBe('40%')
    tap(q('here-add')!)
    tap(add)
    key('Enter')
    expect(comments.map(one => Math.round(one! * 100))).toEqual([40, 40, 40])
  })

  it('asks for a comment on the whole smoke from the rail\'s press where no place is in view', () => {
    const comments: (number | null)[] = []
    stand({ timeline: BARE, whose: 'writing' }, { comment: at => { comments.push(at) } })
    tap(q('rail-add')!)
    expect(comments).toEqual([null])
  })

  it('has no such press on an entry that is read, nor where nobody takes it', () => {
    timed({}, { comment: () => {} })
    expect(q('rail-add')!.hidden).toBe(true)
    screen!.close(true); screen = null; document.body.replaceChildren()
    const it_ = timed({ whose: 'writing' })
    expect(q('rail-add')!.hidden).toBe(true)
    it_.screen.scrub(0.6, true)
    expect(q('here-add')).toBeNull()
  })
})

describe('named from outside', () => {
  it('goes to a place by its word, settled at once, and says which point is in view', () => {
    const it_ = timed()
    it_.screen.scrub(0.61)
    expect([it_.screen.at, it_.screen.point]).toEqual([0.61, 'pct-60'])
    expect(it_.moved).toEqual([[0.61, true]])
    expect(it_.last().place).toMatchObject({ t: 0.61, settled: true })
    expect('still' in it_.last().place!).toBe(false)
    it_.screen.scrub(0.2, true)
    expect(it_.last().place!.still).toBe(true)
    it_.screen.scrub(7)
    expect(it_.screen.at).toBe(1)
  })

  it('lays the page by the cigar of the whole smoke, though it is handed a shape burned to the place', () => {
    let gone = 0.16
    const root = document.createElement('div')
    document.body.append(root)
    const handed: ScreenViewport[] = []
    screen = new JournalScreen({
      root, called: 'x', entry: () => ({ steps: STEPS(), shape: cigarOf(5, 50, gone), date: 'Saturday', count: { at: 4, of: 12 }, thirds: BLOCKS, timeline: TIMELINE }) as ScreenEntry, closed: () => {},
      stage: { show: viewport => { if (viewport) handed.push(viewport) } }, surface: () => WIDE,
      moved: (at, settled) => { if (settled) { gone = at === null ? 0.16 : 0.5; screen!.draw() } },
    })
    const rest = handed[handed.length - 1]!
    screen.scrub(0.6)
    const there = handed[handed.length - 1]!
    expect([there.box, there.whole]).toEqual([rest.box, rest.whole])
    screen.scrub(null)
    expect(handed[handed.length - 1]!.whole).toEqual(rest.whole)
    // At rest a new shape is the entry's own, and is laid by.
    gone = 0.4
    screen.draw()
    expect(handed[handed.length - 1]!.whole).not.toEqual(rest.whole)
  })

  it('gives the place up before it turns to another entry', () => {
    const turned: number[] = []
    const it_ = timed({}, { turn: by => { turned.push(by) } })
    it_.screen.scrub(0.6)
    tap(document.querySelector<HTMLElement>(`.${C}-ways [data-way="next"]`)!)
    expect([it_.screen.at, turned]).toEqual([null, [1]])
    expect(it_.moved[it_.moved.length - 1]).toEqual([null, true])
  })

  it('drops the place when the entry drawn again has no timeline, telling nobody', () => {
    let entry: Partial<ScreenEntry> = { thirds: BLOCKS, timeline: TIMELINE }
    const root = document.createElement('div')
    document.body.append(root)
    const moved: unknown[] = []
    screen = new JournalScreen({
      root, called: 'x', entry: () => ({ steps: STEPS(), shape: cigarOf(5, 50, 0.16), date: 'Saturday', count: { at: 4, of: 12 }, ...entry }) as ScreenEntry, closed: () => {},
      stage: { show: () => {} }, moved: (...told) => { moved.push(told) }, surface: () => WIDE,
    })
    screen.scrub(0.6)
    moved.length = 0
    entry = {}
    screen.draw()
    expect([screen.at, moved, rail().hidden]).toEqual([null, [], true])
  })
})

describe('the heading block is one height, at rest and at every place', () => {
  const words = (text: string): ScreenStep => ({ key: 'words', kind: 'words', name: '', word: '', part: '', answers: [], text })

  it('holds the whole smoke at rest in the block a place has: a heading and one slot, with the entry\'s opening words and no way back', () => {
    const OPENING = 'On the porch after the rain.'
    const it_ = timed({ steps: [...STEPS(), words(OPENING)] })
    const head = q('whole')!
    expect([head.hasAttribute('data-rest'), head.hasAttribute('data-at'), head.children.length]).toEqual([true, false, 2])
    expect(q('here-said')!.textContent).toBe('The whole smoke')
    expect(q('here-rest')).toBeNull()
    expect(q('here-text')!.textContent).toBe(OPENING)
    // A press on them brings the words into sight.
    expect(q('here-more')!.getAttribute('data-to')).toBe('words')
    // At a place with no comment the slot is kept, empty; at one with a comment it holds its first words. Never a third part.
    it_.screen.scrub(0.6, true)
    expect([head.hasAttribute('data-rest'), head.hasAttribute('data-at'), head.children.length]).toEqual([false, true, 2])
    expect([q('here-more')!.getAttribute('aria-hidden'), q('here-text')]).toEqual(['true', null])
    it_.screen.scrub(25 / 70, true)
    expect([head.children.length, q('here-text')!.textContent]).toEqual([2, COMMENT])
    it_.screen.scrub(null)
    expect([head.hasAttribute('data-rest'), head.children.length, q('here-text')!.textContent]).toEqual([true, 2, OPENING])
  })

  it('on the entry being written the one slot holds the comment where there is one, else the press that writes one; the rail\'s own press is always there', () => {
    const comments: (number | null)[] = []
    const it_ = timed({ whose: 'writing' }, { comment: at => { comments.push(at) } })
    const head = q('whole')!
    expect([head.hasAttribute('data-rest'), head.children.length, !!q('here-add'), q('here-more')]).toEqual([true, 2, true, null])
    tap(q('here-add')!)
    it_.screen.scrub(25 / 70, true)
    expect([head.children.length, q('here-add'), q('here-text')!.textContent, q('rail-add')!.hidden]).toEqual([2, null, COMMENT, false])
    it_.screen.scrub(0.6, true)
    expect([head.children.length, !!q('here-add'), q('here-text')]).toEqual([2, true, null])
    tap(q('here-add')!)
    expect(comments).toEqual([null, 0.6])
  })

  it('keeps no slot where no point has a comment and nothing is being written: the heading alone, at rest as at a place', () => {
    const it_ = timed({ thirds: BLOCKS.map(one => ({ ...one, lines: one.lines.filter(line => line.kind !== 'prose') })) })
    const head = q('whole')!
    expect([head.hasAttribute('data-rest'), head.children.length]).toEqual([true, 1])
    it_.screen.scrub(0.6, true)
    expect([head.hasAttribute('data-at'), head.children.length]).toEqual([true, 1])
  })

  it('leaves an entry with no timeline its plain heading line', () => {
    stand({ thirds: BLOCKS })
    const head = q('whole')!
    expect([head.hasAttribute('data-rest'), head.hasAttribute('data-at'), head.children.length, head.textContent]).toEqual([false, false, 0, 'The whole smoke'])
  })
})

describe('opened to the whole surface', () => {
  it('has the same rail in its strip: a hand and the keys scrub the opened cigar, and the rail is the viewport\'s own again after', () => {
    const it_ = timed({ whose: 'writing' }, { comment: () => {} })
    it_.screen.open()
    expect(q('opened')!.hasAttribute('data-rail')).toBe(true)
    expect([q('opened-strip')!.contains(rail()), rail().hidden, all('rail').length]).toEqual([true, false, 1])
    expect(q('view')!.hasAttribute('data-rail')).toBe(false)
    // A comment is written from the page, not from the close-up.
    expect(q('rail-add')!.hidden).toBe(true)
    point('pointerdown', xOf(0.5)); point('pointerup', xOf(0.5))
    expect(it_.screen.at).toBeCloseTo(0.5, 6)
    expect(it_.last().opened).toBe(true)
    expect(it_.last().place?.t).toBeCloseTo(0.5, 6)
    key('ArrowRight')
    expect(it_.screen.at).toBeCloseTo(0.6, 6)
    it_.screen.leave()
    expect([q('view')!.contains(rail()), q('view')!.hasAttribute('data-rail'), rail().hidden, q('rail-add')!.hidden]).toEqual([true, true, false, false])
    expect(it_.screen.at).toBeCloseTo(0.6, 6)
  })

  it('has none for an entry with no timeline', () => {
    const plain = stand()
    plain.screen.open()
    expect([q('opened')!.hasAttribute('data-rail'), q('opened-strip')!.contains(rail()), rail().hidden]).toEqual([false, false, true])
  })
})

describe('where a highlighted thing lies on the cigar', () => {
  const where = (shown: { word: string }) => (shown.word === 'burn' ? { from: 0.2, to: 0.25 } : null)

  it('is a quiet mark on the rail itself while the rail has the key\'s strip', () => {
    const it_ = timed({}, { stage: { show: () => {}, where } })
    const mark = q('rail-shown')!
    expect([mark.hidden, rail().contains(mark)]).toEqual([true, true])
    it_.screen.go('burn')
    expect([mark.hidden, mark.style.insetInlineStart, mark.style.inlineSize, q('key')!.hidden]).toEqual([false, '20%', '5%', true])
    // A thing with no place of its own is the whole length.
    it_.screen.go('wrapper')
    expect([mark.hidden, mark.style.insetInlineStart, mark.style.inlineSize]).toEqual([false, '0%', '100%'])
    it_.screen.go(null)
    expect(mark.hidden).toBe(true)
  })

  it('is on the opened rail too', () => {
    const it_ = timed({}, { stage: { show: () => {}, where } })
    it_.screen.open('burn')
    const mark = q('rail-shown')!
    expect([q('opened-strip')!.contains(mark), mark.hidden, mark.style.insetInlineStart]).toEqual([true, false, '20%'])
    expect(all('key').every(one => one.hidden)).toBe(true)
  })

  it('carries no mark where nothing can say where a thing lies', () => {
    const it_ = timed()
    it_.screen.go('burn')
    expect(q('rail-shown')!.hidden).toBe(true)
  })
})
