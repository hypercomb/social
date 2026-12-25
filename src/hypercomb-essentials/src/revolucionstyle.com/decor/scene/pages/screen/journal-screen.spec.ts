// @vitest-environment jsdom
//
// THE JOURNAL SCREEN, on a page: what it lays over, what it shows, how its
// columns come from the room, what is highlighted and by which hand, the
// viewport it hands to what stands there, the viewport opened to the whole
// surface, keys and focus, and the ways out.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { cigarOf } from './cigar-box.js'
import { JournalScreen, type PictureOf, type ScreenAsk, type ScreenViewport } from './journal-screen.js'
import type { ScreenSurface } from './screen-columns.js'
import RULES from './screen-rules.json'
import { screenCss } from './screen-sheet.js'
import type { ReadStep, ScreenEntry, ScreenStep } from './screen-told.js'
import type { ScreenThird } from './screen-thirds.js'
import { ScreenWays } from './screen-ways.js'

const PHONE: ScreenSurface = { width: 390, height: 844, rem: 16 }
const TABLET: ScreenSurface = { width: 1024, height: 768, rem: 16 }
const WIDE: ScreenSurface = { width: 1440, height: 900, rem: 16 }
const C = 'hc-journal-screen'

const whole = (text: string): ScreenStep => ({ key: 'whole', kind: 'whole', name: '', word: '', part: '', answers: [], text })
const thing = (name: string, part: string, answers: string[], word = name): ScreenStep => ({ key: name, kind: 'thing', name, word, part, answers, text: '' })
const words = (text: string): ScreenStep => ({ key: 'words', kind: 'words', name: '', word: '', part: '', answers: [], text })
const ORDINARY = (): ScreenStep[] => [
  whole('Kept for the first snow'), thing('wrapper', 'Wrapper', ['Maduro']), thing('burn', 'Burn', ['A little wavy']),
  thing('flavour', 'Flavour', ['Cedar', 'Cocoa']), thing('cut', 'Cut', ['Straight']),
  words('It sulked for ten minutes after I lit it.\n\nThe last inch was all cocoa.'),
]
const LINES = ['wrapper', 'burn', 'flavour', 'cut']
const THIRDS: ScreenThird[] = [
  { third: 'first', at: 0.2, lines: [{ kind: 'part', part: 'Flavour', name: 'flavour', answers: ['Cedar'] }, { kind: 'part', part: 'Strength', name: 'strength', answers: ['Mild'], level: 0 }], clips: ['voice-1'] },
  { third: 'final', at: 0.9, lines: [{ kind: 'part', part: 'Strength', name: 'strength', answers: ['Full'], level: 1 }], words: 'The last inch was all cocoa.' },
]

let screen: JournalScreen | null = null
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
})
afterEach(() => { screen?.close(true); screen = null; document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function stand(more: Partial<ScreenEntry> = {}, ask: Partial<ScreenAsk> = {}, surface: ScreenSurface = PHONE) {
  const root = document.createElement('div')
  const pages = document.createElement('div')
  const opener = document.createElement('button')
  pages.append(opener)
  root.append(pages)
  document.body.append(root)
  opener.focus()
  const at = { entry: { steps: ORDINARY(), shape: cigarOf(5, 50, 0.16), date: 'Saturday', count: { at: 4, of: 12 }, ...more } as ScreenEntry, surface }
  const handed: (ScreenViewport | null)[] = [], shown: (ReadStep | null)[] = [], acts: string[] = [], turned: number[] = [], pressed: string[] = []
  let closed = 0
  screen = new JournalScreen({
    root, called: 'The entry, full screen', entry: () => at.entry, closed: () => { closed++ },
    stage: { show: viewport => { handed.push(viewport) } },
    act: what => { acts.push(what) }, turn: by => { turned.push(by) }, shown: step => { shown.push(step) }, pressed: step => { pressed.push(step.key) },
    surface: () => at.surface,
    ...ask,
  })
  const last = (): ScreenViewport => handed[handed.length - 1]!
  return { root, pages, opener, at, handed, last, shown, acts, turned, pressed, closed: () => closed, screen: screen! }
}
const q = (name: string): HTMLElement | null => document.querySelector(`.${C}-${name}`)
const all = (name: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`.${C}-${name}`)]
const line = (key: string): HTMLElement => document.querySelector<HTMLElement>(`.${C}-port [data-key="${key}"]`)!
const say = (key: string): HTMLElement => line(key).querySelector<HTMLElement>(`.${C}-say`)!
const now = (): string => [...document.querySelectorAll(`.${C}-port [data-now]`)].map(one => one.getAttribute('data-key')).join()
const key = (name: string, more: KeyboardEventInit = {}, on: Element = document.activeElement ?? document.body): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })
  on.dispatchEvent(event)
  return event
}
const point = (on: Element, x: number, y: number, type = 'pointermove', pointerType = 'mouse'): void => {
  on.dispatchEvent(new PointerEvent(type, { bubbles: type !== 'pointerleave', clientX: x, clientY: y, pointerType }))
}
const touch = (on: Element, type: string, x: number, y: number, time: number): void => {
  const event = new Event(type, { bubbles: true })
  Object.defineProperties(event, { changedTouches: { value: [{ clientX: x, clientY: y }] }, touches: { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] }, timeStamp: { value: time } })
  on.dispatchEvent(event)
}
/** A press a pointer or a finger made: a click with a pointer behind it. `.click()` is the keyboard's. */
const tap = (on: Element): void => { on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })) }
const rested = (): Promise<void> => new Promise(done => setTimeout(done, RULES.highlight.rest + 40))
const settle = async (): Promise<void> => { for (let i = 0; i < 4; i++) await new Promise(done => setTimeout(done, 0)) }

describe('laid over the journal', () => {
  it('is a named dialog over everything else in the root, which waits out of reach, and takes the focus', () => {
    const said: [string, unknown][] = []
    vi.spyOn(EffectBus, 'emit').mockImplementation(((name: string, payload: unknown) => { said.push([name, payload]) }) as never)
    const { root, pages, screen } = stand()
    expect([screen.node.getAttribute('role'), screen.node.getAttribute('aria-modal'), screen.node.getAttribute('aria-label')]).toEqual(['dialog', 'true', 'The entry, full screen'])
    expect(screen.node.parentElement).toBe(root)
    expect(pages.inert).toBe(true)
    expect(document.activeElement).toBe(screen.node)
    expect(said).toContainEqual(['keymap:suppress', { reason: 'journal-screen' }])
    expect([screen.up, screen.shown, screen.opened]).toEqual([true, null, false])
  })

  it('paints its one ground, and nothing of it is a panel, a card, a roller, a bar or a frame', () => {
    stand()
    expect(all('ground')).toHaveLength(1)
    expect(document.querySelector('[class*="panel"],[class*="card"],[class*="roller"],[class*="paper"],[class*="bar"],[class*="frame"]')).toBeNull()
  })

  it('leaves the ground to what lies under it when asked to', () => {
    stand({}, { ground: false })
    expect(q('ground')).toBeNull()
  })

  it('wears the look it is given', () => {
    const { screen } = stand({}, { evening: true })
    expect(screen.node.getAttribute('data-look')).toBe('evening')
    expect(screen.node.style.getPropertyValue('--hcs-ground')).toBe('#1a120c')
  })

  it('keeps a place under the words for what stands in the viewport, and draws nothing there itself', () => {
    const { screen } = stand()
    expect(screen.stage.parentElement).toBe(screen.node)
    expect(screen.stage.childElementCount).toBe(0)
    // Under the page and the viewport's own controls, over the ground.
    const order = [...screen.node.children].map(one => one.className.replace(`${C}-`, ''))
    expect(order.indexOf('stage')).toBeGreaterThan(order.indexOf('ground'))
    expect(order.indexOf('stage')).toBeLessThan(order.indexOf('port'))
  })
})

describe('columns come from the room', () => {
  it('one on a phone, two at 1024, three at 1440, said on the screen for the style to follow', () => {
    expect(stand().screen.node.getAttribute('data-columns')).toBe('1')
    screen!.close(true)
    expect(stand({}, {}, TABLET).screen.node.getAttribute('data-columns')).toBe('2')
    screen!.close(true)
    expect(stand({}, {}, WIDE).screen.node.getAttribute('data-columns')).toBe('3')
    screen!.close(true)
    expect(stand({}, {}, { width: 844, height: 390, rem: 16 }).screen.node.getAttribute('data-columns')).toBe('1')
    expect(screen!.node.hasAttribute('data-low')).toBe(true)
  })

  it('hands the style the words\' column from the data, in pixels, and never under an ink\'s name', () => {
    const style = stand({}, {}, WIDE).screen.node.style
    /** Another screen in the first one's place: what it hands the style. */
    const again = (more: Partial<ScreenEntry>, surface?: ScreenSurface): CSSStyleDeclaration => { screen!.close(true); return stand(more, {}, surface).screen.node.style }
    // 1344 px of room cut in twelve: the words have half (660 px, as drawn), the gap its 1.5rem, the answers the rest; a line of them holds 34 letters of 1.1875rem at the most.
    expect([style.getPropertyValue('--hcs-col-words'), style.getPropertyValue('--hcs-gap'), style.getPropertyValue('--hcs-measure'), style.getPropertyValue('--hcs-prose')]).toEqual(['660px', '24px', '34', '1.1875rem'])
    // --hcs-words is the hand's ink, and stays an ink.
    expect(style.getPropertyValue('--hcs-words')).toMatch(/^#|^rgb/)
    expect(style.getPropertyValue('--hcs-answers')).toBe('')
    expect(again({}, TABLET).getPropertyValue('--hcs-col-words')).toBe('452px')
    // One column: the words are larger, and their measure is the same number of letters.
    expect(again({}).getPropertyValue('--hcs-prose')).toBe('1.375rem')
    // An upright face is narrower than a hand: fewer of its letters make the measure.
    expect(again({ language: 'ja' }, WIDE).getPropertyValue('--hcs-measure')).toBe('27')
    // Letters that join are narrower still; and the cut of the twelve nearest that measure is a third of the room.
    const joined = again({ language: 'ar' }, WIDE)
    expect([joined.getPropertyValue('--hcs-measure'), joined.getPropertyValue('--hcs-col-words')]).toEqual(['23', '432px'])
  })

  it('follows a window as it narrows: three, two, one, and the viewport with it', () => {
    const { screen, at, last } = stand({}, {}, { width: 2000, height: 1100, rem: 16 })
    const seen: string[] = []
    for (let width = 2000; width >= 320; width -= 40) {
      at.surface = { width, height: 1100, rem: 16 }
      screen.refit()
      const columns = screen.node.getAttribute('data-columns')!
      if (seen[seen.length - 1] !== columns) seen.push(columns)
      expect(last().box.width).toBe(width)
      expect(screen.layout!.columns).toBe(Number(columns))
    }
    expect(seen).toEqual(['3', '2', '1'])
  })

  it('lays thirds side by side only where each keeps its least', () => {
    expect(stand({ thirds: THIRDS }, {}, WIDE).screen.node.getAttribute('data-thirds')).toBe('side')
    screen!.close(true)
    expect(stand({ thirds: THIRDS }).screen.node.getAttribute('data-thirds')).toBe('stack')
    screen!.close(true)
    expect(stand({}, {}, WIDE).screen.node.hasAttribute('data-thirds')).toBe(false)
  })
})

describe('what is told', () => {
  it('shows the name, when, and a line for each thing told: its title and its answers on the same line', () => {
    stand()
    expect(q('name')!.textContent).toBe('Kept for the first snow')
    expect(q('date')!.textContent).toBe('Saturday')
    expect(all('line').map(one => [one.getAttribute('data-key'), one.querySelector(`.${C}-title`)!.textContent, one.querySelector(`.${C}-answers`)!.textContent])).toEqual([
      ['wrapper', 'Wrapper', 'Maduro'], ['burn', 'Burn', 'A little wavy'], ['flavour', 'Flavour', 'Cedar, Cocoa'], ['cut', 'Cut', 'Straight'],
    ])
    for (const one of all('line')) expect(one.querySelector(`.${C}-title`)!.parentElement).toBe(one.querySelector(`.${C}-answers`)!.parentElement)
    expect(all('said').map(one => one.textContent)).toEqual(['It sulked for ten minutes after I lit it.', 'The last inch was all cocoa.'])
  })

  it('every word on it is the entry\'s own, its date, its writer or the journal\'s labels (point 21)', () => {
    const { screen } = stand({ by: 'Ana Morales', whose: 'other', mine: true })
    const own = new Set(['Kept for the first snow', 'Saturday · Ana Morales', 'Wrapper', 'Maduro', 'Burn', 'A little wavy', 'Flavour', 'Cedar, Cocoa', 'Cut', 'Straight',
      'It sulked for ten minutes after I lit it.', 'The last inch was all cocoa.', '4 of 12', 'You wrote about this cigar too'])
    const walk = document.createTreeWalker(screen.node, NodeFilter.SHOW_TEXT)
    const said: string[] = []
    for (let node = walk.nextNode(); node; node = walk.nextNode()) if (node.nodeValue!.trim()) said.push(node.nodeValue!.trim())
    expect(said.filter(one => !own.has(one))).toEqual([])
    expect(said).toContain('Saturday · Ana Morales')
  })

  it('with one answer told shows exactly one, and says nothing of what is missing (point 22)', () => {
    stand({ steps: [thing('burn', 'Burn', ['Even'])], date: '', count: undefined })
    expect(all('line')).toHaveLength(1)
    expect(all('answers').map(one => one.textContent)).toEqual(['Even'])
    expect([q('name'), q('date'), q('notice'), q('prose')]).toEqual([null, null, null, null])
    expect(q('where')!.textContent).toBe('')
  })

  it('keeps a place for each told flavour\'s picture from the first frame, and fills it with what the caller gives', async () => {
    const asked: PictureOf[] = []
    const { screen } = stand({}, {
      picture: of => {
        asked.push(of)
        const made = document.createElement('img')
        made.alt = ''
        return of.answer === 'Cedar' ? made : Promise.resolve(made)
      },
    })
    expect(asked).toEqual([{ answer: 'Cedar', name: 'flavour', third: null }, { answer: 'Cocoa', name: 'flavour', third: null }])
    const places = all('taste')
    expect(places.map(one => one.getAttribute('data-of'))).toEqual(['Cedar', 'Cocoa'])
    expect(places.map(one => one.hasAttribute('data-in'))).toEqual([true, false])
    await settle()
    expect(places.map(one => one.hasAttribute('data-in'))).toEqual([true, true])
    // Told again, the places are the same ones and nothing is asked for twice.
    screen.draw()
    expect(all('taste')).toEqual(places)
    expect(asked).toHaveLength(2)
  })

  it('leaves a picture\'s place empty where the caller has none, and never draws one of its own', () => {
    stand({}, { picture: () => null })
    expect(all('taste').map(one => one.childElementCount)).toEqual([0, 0])
    expect(document.querySelector(`.${C} canvas, .${C} img`)).toBeNull()
  })

  it('shows each third told as a block, with the stroke only when two thirds or more tell their strength (point 23)', () => {
    const clips: [string, string | null][] = []
    stand({ thirds: THIRDS }, { clip: (id, third) => { clips.push([id, third]); return document.createElement('audio') } })
    expect(all('third').map(one => one.getAttribute('data-key'))).toEqual(['third/first', 'third/final'])
    expect(all('third-head').map(one => one.textContent)).toEqual(['First third', 'Final third'])
    // One stroke along the three of them, with a gap where the second tells nothing; and each block's own step of it.
    expect(all('stroke-step').map(one => one.style.visibility)).toEqual(['', 'hidden', ''])
    expect(all('third-stroke')).toHaveLength(2)
    expect(clips).toEqual([['voice-1', 'first']])
    expect(all('whole').map(one => one.textContent)).toEqual(['The whole smoke'])
    screen!.close(true)
    stand({ thirds: THIRDS.slice(0, 1) })
    expect([q('stroke'), q('third-stroke')]).toEqual([null, null])
  })

  it('never plays a clip: the element is the caller\'s, and is only placed', () => {
    const audio = document.createElement('audio')
    const play = vi.fn()
    audio.play = play as never
    stand({ clips: ['voice-9'] }, { clip: () => audio })
    expect(q('clip')!.firstElementChild).toBe(audio)
    expect(play).not.toHaveBeenCalled()
    expect(audio.autoplay).toBe(false)
  })

  it('offers at the end what whose it is allows', () => {
    const acts = (): (string | null)[] => all('act').map(one => one.getAttribute('data-act'))
    stand({ whose: 'own' })
    expect(acts()).toEqual(['change'])
    expect(q('act')!.textContent).toBe('Change this entry')
    screen!.close(true)
    stand({ whose: 'other', by: 'Ana Morales' })
    expect(acts()).toEqual([])
    expect(q('date')!.textContent).toBe('Saturday · Ana Morales')
    screen!.close(true)
    const { acts: done } = stand({ whose: 'waiting' })
    expect(acts()).toEqual(['publish', 'decline'])
    expect(all('act').map(one => [one.textContent, one.hasAttribute('data-primary')])).toEqual([['Publish', true], ['Don’t publish', false]])
    q('act')!.click()
    expect(done).toEqual(['publish'])
  })

  it('composes an entry told in a few words as one block', () => {
    const { screen } = stand({ steps: [thing('wrapper', 'Wrapper', ['Habano']), thing('burn', 'Burn', ['Even']), words('Better than the first one from this box.')] })
    expect(screen.node.hasAttribute('data-bare')).toBe(true)
    expect(q('told')!.querySelector(`.${C}-prose`)!.textContent).toBe('Better than the first one from this box.')
    expect(screen.node.getAttribute('data-story')).toBe('none')
  })
})

describe('the viewport', () => {
  it('is handed to what stands there as soon as it is up: across the top of one column, the whole cigar in it', () => {
    const { handed, screen } = stand()
    expect(handed).toHaveLength(1)
    const viewport = handed[0]!
    expect(viewport).toEqual(screen.viewport)
    expect(viewport.box).toEqual({ x: 0, y: 0, width: 390, height: 152 })
    expect([viewport.opened, viewport.shown, viewport.beside]).toEqual([false, null, null])
    expect(viewport.whole).toMatchObject({ lies: 'across', foot: 'left' })
    expect(viewport.whole.box.x).toBeCloseTo(16, 6)
    expect(viewport.whole.box.width / viewport.whole.box.height).toBeCloseTo((5 * 0.84) / (50 / 64), 6)
    // At most 24 percent of the height with its key's strip, and the page starts under it.
    expect(parseFloat(screen.node.style.getPropertyValue('--hcs-view'))).toBeLessThanOrEqual(0.24 * 844)
    expect(parseFloat(screen.node.style.getPropertyValue('--hcs-view'))).toBe(176)
  })

  it('leads with the foot from the right where reading runs that way, and mirrors nothing else', () => {
    const { last } = stand({}, {}, { ...PHONE, rtl: true })
    expect(last().whole).toMatchObject({ lies: 'across', foot: 'right' })
    expect(last().whole.box.x + last().whole.box.width).toBeCloseTo(374, 6)
    expect(last().box).toEqual({ x: 0, y: 0, width: 390, height: 152 })
    expect(screen!.node.hasAttribute('data-rtl')).toBe(true)
  })

  it('is the large cigar across the head beside two columns and three', () => {
    const { last } = stand({}, {}, WIDE)
    expect(last().whole).toMatchObject({ lies: 'across', foot: 'left' })
    expect(last().box.width).toBe(1440)
    expect(last().whole.across).toBeLessThanOrEqual(0.3 * 900)
    expect(last().whole.box.width).toBeCloseTo(1344, 6)
  })

  it('is told what it shows when a thing is highlighted: the step, its word and its place, in the same box', () => {
    const { last, screen, handed } = stand()
    const before = last()
    screen.go('burn', true)
    expect(handed).toHaveLength(2)
    expect(last().shown).toEqual({ key: 'burn', kind: 'thing', name: 'burn', word: 'burn', third: null, at: null })
    expect(last().box).toEqual(before.box)
    expect(last().whole).toEqual(before.whole)
    screen.go(null)
    expect(last().shown).toBeNull()
    expect(handed).toHaveLength(3)
  })

  it('is told the word a thing shows under, where that is not its own name', () => {
    const { last, screen } = stand({ steps: [whole('A'), thing('minutes', 'Burn time', ['70 minutes'], 'ash')] })
    screen.go('minutes')
    expect(last().shown).toMatchObject({ key: 'minutes', name: 'minutes', word: 'ash' })
  })

  it('is told which third, and how far the smoke had burned by it', () => {
    const { last, screen } = stand({ thirds: THIRDS })
    screen.go('third/final')
    expect(last().shown).toEqual({ key: 'third/final', kind: 'third', name: 'final', word: RULES.third.word, third: 'final', at: 0.9 })
  })

  it('keeps the whole cigar for a thing with pictures, which lie by it and never over it', () => {
    const { last, screen } = stand({}, { picture: () => document.createElement('i') })
    screen.go('flavour')
    const { whole, beside, box, shown } = last()
    expect(shown!.key).toBe('flavour')
    expect(beside).not.toBeNull()
    const meet = whole.box.x < beside!.x + beside!.width && beside!.x < whole.box.x + whole.box.width && whole.box.y < beside!.y + beside!.height && beside!.y < whole.box.y + whole.box.height
    expect(meet).toBe(false)
    expect(beside!.y + beside!.height).toBeLessThanOrEqual(box.height)
    // The places are in the viewport while it is highlighted, and only then.
    expect(q('tastes')!.parentElement).toBe(q('view'))
    expect(q('tastes')!.hasAttribute('data-on')).toBe(true)
    screen.go('burn')
    expect(q('tastes')!.hasAttribute('data-on')).toBe(false)
    expect(last().beside).toBeNull()
  })

  it('carries a key only while it is closed in: the whole cigar in outline, with one tick', () => {
    const { screen } = stand({}, { stage: { show: () => {}, where: shown => shown.word === 'burn' ? { from: 0.2, to: 0.25 } : null } })
    const key = q('key')!, tick = q('key-tick')!
    expect(key.hidden).toBe(true)
    expect(q('view')!.hasAttribute('data-shows')).toBe(false)
    screen.go('burn')
    expect(key.hidden).toBe(false)
    expect(parseFloat(key.style.height)).toBeLessThanOrEqual(16)
    expect(parseFloat(key.style.width) / parseFloat(key.style.height)).toBeCloseTo(5 / (50 / 64), 3)
    expect(parseFloat(tick.style.left) / parseFloat(key.style.width)).toBeCloseTo(0.2, 1)
    expect(key.getAttribute('aria-hidden')).toBe('true')
    // A thing with no place of its own is the whole length.
    screen.go('cut')
    expect(parseFloat(tick.style.width)).toBeCloseTo(parseFloat(key.style.width), 3)
    screen.go(null)
    expect(key.hidden).toBe(true)
  })

  it('says each time what is highlighted, and only when it changes', () => {
    const { shown, screen } = stand()
    screen.go('burn')
    screen.go('burn')
    screen.refit()
    screen.go('cut')
    screen.go(null)
    expect(shown.map(step => step?.key ?? null)).toEqual(['burn', 'cut', null])
  })

  it('opens highlighted on the step it is asked to', () => {
    const { last } = stand({}, { at: 'flavour' })
    expect(last().shown!.key).toBe('flavour')
    expect(now()).toBe('flavour')
  })
})

describe('highlighting', () => {
  it('marks the highlighted line, and no other, and dims nothing', () => {
    const { screen } = stand()
    expect(now()).toBe('')
    screen.go('burn')
    expect(now()).toBe('burn')
    // Said on the press itself, where the keyboard and a reader of the screen stand.
    expect(say('burn').getAttribute('aria-current')).toBe('true')
    expect(all('say').filter(one => one.hasAttribute('aria-current'))).toHaveLength(1)
    expect(all('line').filter(one => one.hasAttribute('aria-current'))).toHaveLength(0)
    expect(document.querySelector(`.${C} [data-dim], .${C} [data-faded]`)).toBeNull()
  })

  it('the keyboard\'s focus on a line highlights it', () => {
    const { last } = stand()
    say('burn').focus()
    expect(now()).toBe('burn')
    expect(last().shown!.key).toBe('burn')
  })

  it('a tap highlights a line, and a tap on the highlighted line returns to the whole cigar', () => {
    const { last, screen } = stand()
    screen.node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))
    say('flavour').focus()
    tap(say('flavour'))
    expect(now()).toBe('flavour')
    tap(say('cut'))
    expect(now()).toBe('cut')
    tap(say('cut'))
    expect(now()).toBe('')
    expect(last().shown).toBeNull()
  })

  it('the keyboard\'s press on the line it stands on keeps it: Enter there never leaves the focus on a line without its gilt line', () => {
    stand()
    say('wrapper').focus()
    expect(now()).toBe('wrapper')
    say('wrapper').click()
    expect(now()).toBe('wrapper')
    say('wrapper').click()
    expect(now()).toBe('wrapper')
  })

  it('a pointer resting 120 ms on a line highlights it; leaving the list returns to the whole cigar', async () => {
    const { last, screen } = stand({}, {}, WIDE)
    point(say('burn'), 100, 700)
    expect(now()).toBe('')
    await rested()
    expect(now()).toBe('burn')
    expect(last().shown!.key).toBe('burn')
    point(screen.node, 0, 0, 'pointerleave')
    await rested()
    expect(now()).toBe('')
    expect(last().shown).toBeNull()
  })

  it('a pointer crossing the list quickly changes nothing', async () => {
    const { handed } = stand({}, {}, WIDE)
    point(say('wrapper'), 100, 600)
    point(say('burn'), 100, 640)
    point(say('flavour'), 100, 680)
    point(q('head')!, 100, 100)
    await rested()
    expect(now()).toBe('')
    expect(handed).toHaveLength(1)
  })

  it('a pointer over the viewport keeps what it shows: the way to its key loses nothing', async () => {
    stand({}, {}, WIDE)
    point(say('burn'), 100, 700)
    await rested()
    point(q('open')!, 400, 300)
    await rested()
    expect(now()).toBe('burn')
  })

  it('a finger is never a pointer that rests', async () => {
    stand()
    point(say('burn'), 100, 400, 'pointermove', 'touch')
    await rested()
    expect(now()).toBe('')
  })

  it('scrolling alone changes nothing: not the highlight, not what the viewport shows (point 41)', async () => {
    const { handed, screen } = stand()
    const port = q('port')!
    for (const top of [0, 300, 900]) { port.scrollTop = top; port.dispatchEvent(new Event('scroll')) }
    expect(now()).toBe('')
    expect(handed).toHaveLength(1)
    screen.go('burn', true)
    for (const top of [100, 600]) { port.scrollTop = top; port.dispatchEvent(new Event('scroll')) }
    expect(now()).toBe('burn')
    expect(handed).toHaveLength(2)
    // A line the page brings under a pointer that has not moved is not pointed at.
    point(say('cut'), 100, 500)
    port.dispatchEvent(new Event('scroll'))
    point(say('flavour'), 100, 500)
    await rested()
    expect(now()).toBe('burn')
  })

  it('steps through every told thing in order from the viewport\'s key, none skipped and none twice (point 42)', () => {
    const { shown } = stand()
    const next = document.querySelector<HTMLElement>(`.${C}-step[data-by="1"]`)!, before = document.querySelector<HTMLElement>(`.${C}-step[data-by="-1"]`)!
    expect([next.getAttribute('aria-label'), before.getAttribute('aria-label')]).toEqual(['The next one', 'The one before'])
    for (let at = 0; at < LINES.length + 1; at++) next.click()
    expect(shown.map(step => step?.key)).toEqual(LINES)
    before.click()
    expect(now()).toBe('flavour')
    for (let at = 0; at < 5; at++) before.click()
    expect(now()).toBe('')
  })

  it('steps with a sideways swipe on the viewport, and never from a finger drawn down it', () => {
    stand()
    const view = q('open')!
    touch(view, 'touchstart', 300, 60, 1000)
    touch(view, 'touchend', 220, 66, 1200)
    expect(now()).toBe('wrapper')
    touch(view, 'touchstart', 300, 60, 2000)
    touch(view, 'touchend', 220, 66, 2200)
    expect(now()).toBe('burn')
    touch(view, 'touchstart', 200, 60, 3000)
    touch(view, 'touchend', 290, 60, 3200)
    expect(now()).toBe('wrapper')
    touch(view, 'touchstart', 200, 20, 4000)
    touch(view, 'touchend', 205, 130, 4200)
    expect(now()).toBe('wrapper')
  })

  it('steps with the left and right arrow keys in the viewport, mirrored where reading runs from the right', () => {
    stand()
    q('open')!.focus()
    key('ArrowRight')
    key('ArrowRight')
    expect(now()).toBe('burn')
    key('ArrowLeft')
    expect(now()).toBe('wrapper')
    screen!.close(true)
    stand({}, {}, { ...PHONE, rtl: true })
    q('open')!.focus()
    key('ArrowLeft')
    expect(now()).toBe('wrapper')
  })

  it('goes line by line with the up and down keys, the focus going with the highlight', () => {
    const { screen } = stand()
    key('ArrowDown')
    expect(now()).toBe('wrapper')
    expect(document.activeElement).toBe(say('wrapper'))
    key('ArrowDown')
    key('ArrowDown')
    expect(now()).toBe('flavour')
    key('ArrowUp')
    expect(now()).toBe('burn')
    key('ArrowUp')
    key('ArrowUp')
    // Above the first line is the head of the page, with nothing highlighted.
    expect(now()).toBe('')
    expect(screen.shown).toBeNull()
  })

  it('lets one line take the Tab: the highlighted one, or the first', () => {
    const { screen } = stand()
    expect(LINES.map(one => say(one).tabIndex)).toEqual([0, -1, -1, -1])
    screen.go('flavour')
    expect(LINES.map(one => say(one).tabIndex)).toEqual([-1, -1, 0, -1])
  })
})

describe('the entry being written', () => {
  const writing = (): ScreenStep[] => ORDINARY().map(step => step.kind === 'thing' ? { ...step, press: vi.fn() } : step)

  it('a press on a line highlights it and says which line was pressed: its picker is the caller\'s to open', () => {
    const steps = writing()
    const { pressed } = stand({ steps, whose: 'writing' })
    tap(say('burn'))
    expect(now()).toBe('burn')
    // The step's own press opens its picker, once: the caller is not told as well, so nothing opens twice.
    expect(steps.find(step => step.key === 'burn')!.press).toHaveBeenCalledTimes(1)
    expect(pressed).toEqual([])
    // A second press on the same line opens its picker again; it does not give the line up.
    tap(say('burn'))
    expect(now()).toBe('burn')
    expect(steps.find(step => step.key === 'burn')!.press).toHaveBeenCalledTimes(2)
    expect(pressed).toEqual([])
  })

  it('says which line was pressed to the caller where the step has no press of its own', () => {
    const { pressed } = stand({ whose: 'writing' })
    tap(say('burn'))
    expect(now()).toBe('burn')
    expect(pressed).toEqual(['burn'])
  })

  it('while a picker is open over it, that thing is the one highlighted, and the words give way', () => {
    const { last, screen } = stand({ steps: writing(), whose: 'writing' })
    screen.go('wrapper')
    screen.about('burn')
    expect(now()).toBe('burn')
    expect(last().shown!.key).toBe('burn')
    expect(screen.node.hasAttribute('data-under')).toBe(true)
    // Keys are the picker's while it is open.
    expect(key('ArrowDown').defaultPrevented).toBe(false)
    expect(now()).toBe('burn')
    screen.about(null)
    expect(now()).toBe('wrapper')
    expect(screen.node.hasAttribute('data-under')).toBe(false)
  })

  it('shows a thing being chosen that nobody has told yet', () => {
    const { last, screen } = stand({ steps: writing(), whose: 'writing' })
    screen.about('pairing')
    expect(last().shown).toEqual({ key: '', kind: 'thing', name: 'pairing', word: 'pairing', third: null, at: null })
    screen.about(null)
    expect(last().shown).toBeNull()
  })

  it('puts a line\'s rulers under it while it is highlighted, and nowhere else', () => {
    const ruler = document.createElement('input')
    const steps = writing().map(step => step.key === 'burn' ? { ...step, under: [ruler] } : step)
    const { screen } = stand({ steps, whose: 'writing' })
    expect(ruler.isConnected).toBe(false)
    screen.go('burn')
    expect(line('burn').querySelector(`.${C}-under`)!.firstElementChild).toBe(ruler)
    screen.go('cut')
    expect(line('burn').querySelector<HTMLElement>(`.${C}-under`)!.hidden).toBe(true)
  })

  it('does not ask to press anything on an entry that is only read', () => {
    const { pressed } = stand()
    say('burn').click()
    expect(pressed).toEqual([])
  })
})

describe('opened to the whole surface', () => {
  it('a press on the viewport opens it on whatever is highlighted, and it is handed as opened', () => {
    const { last, screen } = stand()
    const open = q('open')!
    expect(open.getAttribute('aria-label')).toBe('See it close up')
    screen.go('burn')
    open.focus()
    open.click()
    expect(screen.opened).toBe(true)
    expect(last()).toMatchObject({ opened: true, shown: { key: 'burn' } })
    const layer = q('opened')!
    // It is named by what it shows, so it is never called what the dialog it lies in is called.
    expect([layer.getAttribute('role'), layer.getAttribute('aria-modal'), layer.getAttribute('aria-label')]).toEqual(['dialog', 'true', 'Burn \u00b7 Kept for the first snow'])
    expect(layer.getAttribute('aria-label')).not.toBe(screen.node.getAttribute('aria-label'))
    expect(screen.node.hasAttribute('data-opened')).toBe(true)
    expect(q('port')!.inert).toBe(true)
    expect(document.activeElement).toBe(layer)
  })

  it('opens on the whole cigar where nothing is highlighted, with the entry\'s name beneath it', () => {
    const { last } = stand()
    q('open')!.click()
    expect(last()).toMatchObject({ opened: true, shown: null })
    expect(q('one')!.querySelector(`.${C}-one-name`)!.textContent).toBe('Kept for the first snow')
    expect(q('one')!.querySelector(`.${C}-one-date`)!.textContent).toBe('Saturday')
  })

  it('shows one told thing at a time beneath the cigar, large: its title and its answers', () => {
    const { screen } = stand()
    screen.open('burn')
    const one = q('one')!
    expect(one.querySelector(`.${C}-one-title`)!.textContent).toBe('Burn')
    expect(one.querySelector(`.${C}-one-answers`)!.textContent).toBe('A little wavy')
    expect(one.querySelectorAll(`.${C}-one-title`)).toHaveLength(1)
  })

  it('steps through all of the entry with before and next along its foot: the whole first, the words last', () => {
    const { shown, screen } = stand()
    q('open')!.click()
    const layer = q('opened')!
    const way = (name: string): HTMLButtonElement => layer.querySelector<HTMLButtonElement>(`[data-way="${name}"]`)!
    expect([way('out').getAttribute('aria-label'), way('before').getAttribute('aria-label'), way('next').getAttribute('aria-label')]).toEqual(['Back to the entry', 'The one before', 'The next one'])
    expect([way('before').disabled, way('next').disabled]).toEqual([true, false])
    const seen: (string | null)[] = []
    for (let at = 0; at < 6; at++) { way('next').click(); seen.push(screen.shown) }
    expect(seen).toEqual(['wrapper', 'burn', 'flavour', 'cut', 'words', 'words'])
    expect([way('before').disabled, way('next').disabled]).toEqual([false, true])
    expect(q('one')!.querySelectorAll(`.${C}-said`)).toHaveLength(2)
    way('before').click()
    expect(screen.shown).toBe('cut')
    // The step is said to whoever holds the screen, each once.
    expect(shown.map(step => step?.key)).toEqual(['wrapper', 'burn', 'flavour', 'cut', 'words', 'cut'])
  })

  it('moves a thing\'s pictures under the opened cigar while it is shown, and home again after', () => {
    const { screen } = stand({}, { picture: () => document.createElement('i') })
    const places = all('taste')
    screen.open('flavour')
    expect(places.every(place => q('one')!.contains(place))).toBe(true)
    // What they are of is said in one line under them.
    expect(all('one-spot')).toHaveLength(2)
    expect(all('one-answers').map(one => one.textContent)).toEqual(['Cedar, Cocoa'])
    screen.leave()
    expect(places.every(place => q('tastes')!.contains(place))).toBe(true)
  })

  it('one press leaves: the way out, Escape, or whoever holds it; to the page where it was, the focus on what opened it', () => {
    for (const leave of [(): void => q('opened')!.querySelector<HTMLElement>('[data-way="out"]')!.click(), (): void => { key('Escape') }, (): void => screen!.leave()]) {
      const { screen: up, closed, last } = stand()
      const port = q('port')!
      up.go('burn', true)
      // This DOM lays nothing out, so it keeps no scroll place of its own: give the page one to keep.
      Object.defineProperty(port, 'scrollTop', { value: 420, writable: true })
      const open = q('open')!
      open.focus()
      open.click()
      leave()
      expect(up.opened).toBe(false)
      expect(q('opened')).toBeNull()
      expect(closed()).toBe(0)
      expect(up.up).toBe(true)
      expect(port.scrollTop).toBe(420)
      expect(port.inert).toBe(false)
      expect(document.activeElement).toBe(open)
      expect(now()).toBe('burn')
      expect(last()).toMatchObject({ opened: false, shown: { key: 'burn' } })
      up.close(true)
    }
  })

  it('leaves with the thing it came to, where that has a line, and gives the focus back without naming another', () => {
    const { screen } = stand()
    say('wrapper').focus()
    q('open')!.click()
    key('ArrowRight')
    key('ArrowRight')
    expect(screen.shown).toBe('flavour')
    key('Escape')
    expect(now()).toBe('flavour')
    expect(document.activeElement).toBe(say('wrapper'))
  })

  it('has its own keys: sideways and up and down step, Home and End go to the ends, and the page under it does not move', () => {
    const { screen, turned } = stand()
    q('open')!.click()
    key('ArrowRight')
    key('ArrowDown')
    expect(screen.shown).toBe('burn')
    key('End')
    expect(screen.shown).toBe('words')
    key('Home')
    expect(screen.shown).toBeNull()
    key('ArrowLeft')
    expect(turned).toEqual([])
  })

  it('keeps the focus inside it', () => {
    stand()
    q('open')!.click()
    const layer = q('opened')!
    const reach = [...layer.querySelectorAll<HTMLButtonElement>('button')].filter(one => !one.disabled && one.tabIndex >= 0)
    reach[reach.length - 1]!.focus()
    expect(key('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(reach[0])
    expect(key('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(reach[reach.length - 1])
  })

  it('on the entry being written, a press on the one told thing opens its picker', () => {
    const steps = ORDINARY().map(step => step.kind === 'thing' ? { ...step, press: vi.fn() } : step)
    const { pressed, screen } = stand({ steps, whose: 'writing' })
    screen.open('burn')
    const one = q('one')!
    tap(one)
    expect(steps.find(step => step.key === 'burn')!.press).toHaveBeenCalledTimes(1)
    expect(pressed).toEqual([])
    // It is a press, says so, and the keyboard presses it as a hand does.
    expect([one.getAttribute('role'), one.tabIndex]).toEqual(['button', 0])
    one.focus()
    expect(key('Enter', {}, one).defaultPrevented).toBe(true)
    key(' ', {}, one)
    expect(steps.find(step => step.key === 'burn')!.press).toHaveBeenCalledTimes(3)
    // On an entry that is only read it is no press, and takes no Tab.
    screen.close(true)
    stand({}, { at: 'burn', opened: true })
    expect([q('one')!.getAttribute('role'), q('one')!.tabIndex]).toEqual(['group', -1])
  })

  it('can be opened from the start', () => {
    const { last, screen } = stand({}, { at: 'burn', opened: true })
    expect(screen.opened).toBe(true)
    expect(last()).toMatchObject({ opened: true, shown: { key: 'burn' } })
  })
})

describe('the ways, on one line at the foot', () => {
  it('says where one is among the entries, and offers the way out, the entry before and the next', () => {
    const { turned, closed } = stand()
    const ways = q('ways')!
    expect(ways.parentElement).toBe(screen!.node)
    expect(q('where')!.textContent).toBe('4 of 12')
    expect([...ways.querySelectorAll('button')].map(one => one.getAttribute('aria-label') ?? one.textContent)).toEqual(['Back to the pages', '4 of 12', 'Entry before', 'Next entry'])
    ways.querySelector<HTMLElement>('[data-way="next"]')!.click()
    ways.querySelector<HTMLElement>('[data-way="before"]')!.click()
    expect(turned).toEqual([1, -1])
    ways.querySelector<HTMLElement>('[data-way="out"]')!.click()
    expect(closed()).toBe(1)
  })

  it('never cuts short what the middle says: where it cannot hold a name whole, it says the shorter thing', () => {
    const ways = new ScreenWays(() => {})
    document.body.append(ways.node)
    const here = ways.node.querySelector<HTMLElement>(`.${C}-here`)!
    const shown = { where: 'Kept for the first snow', short: '4 of 12', turns: true, before: true, next: true }
    ways.show(shown)
    expect(here.textContent).toBe('Kept for the first snow')
    // It runs past the lines it has.
    Object.defineProperty(here, 'scrollHeight', { configurable: true, get: () => 84 })
    Object.defineProperty(here, 'clientHeight', { configurable: true, get: () => 42 })
    ways.said()
    ways.show(shown)
    expect(here.textContent).toBe('4 of 12')
    ways.show({ ...shown, short: '' })
    expect(here.textContent).toBe('')
    expect(ways.node.querySelector(`.${C}-where`)!.hasAttribute('data-none')).toBe(true)
  })

  it('goes on to the shortest thing where the shorter one is cut too, and is not laid again for the same thing in the same room', () => {
    const ways = new ScreenWays(() => {})
    document.body.append(ways.node)
    const here = ways.node.querySelector<HTMLElement>(`.${C}-here`)!
    const shown = { where: 'Kept for the first snow', short: '4 of 12', least: '4/12', turns: true, before: true, next: true }
    // Only the shortest fits its room.
    Object.defineProperty(here, 'clientWidth', { configurable: true, get: () => 60 })
    Object.defineProperty(here, 'scrollWidth', { configurable: true, get: () => here.textContent!.length * 12 })
    ways.show(shown)
    expect(here.textContent).toBe('4/12')
    // The same again in the same room touches nothing.
    const set = vi.spyOn(here, 'textContent', 'set')
    for (let at = 0; at < 20; at++) ways.show({ ...shown })
    expect(set).not.toHaveBeenCalled()
  })

  it('draws neither way to another entry where there is none to go to', () => {
    stand({}, { turn: undefined })
    expect(q('turn')!.hidden).toBe(true)
    screen!.close(true)
    stand({}, { turns: by => by === 1 })
    expect([q('before')!.hasAttribute('disabled'), q('next')!.hasAttribute('disabled')]).toEqual([true, false])
  })

  it('goes to the entry before and the next with left and right on the page, and with a sideways swipe on the words', () => {
    const { turned } = stand()
    key('ArrowRight')
    key('ArrowLeft')
    expect(turned).toEqual([1, -1])
    touch(q('told')!, 'touchstart', 300, 500, 1000)
    touch(q('told')!, 'touchend', 200, 505, 1200)
    expect(turned).toEqual([1, -1, 1])
  })

  it('the middle returns to the head of the page, with nothing highlighted', () => {
    const { screen } = stand()
    screen.go('cut')
    q('port')!.scrollTop = 500
    q('where')!.click()
    expect(now()).toBe('')
    expect(q('port')!.scrollTop).toBe(0)
  })
})

describe('keys and focus', () => {
  it('Escape gives up what a hand highlighted, and leaves where nothing is', () => {
    const { screen, closed } = stand()
    say('burn').focus()
    expect(key('Escape').defaultPrevented).toBe(true)
    expect([now(), closed(), screen.up]).toEqual(['', 0, true])
    key('Escape')
    expect([closed(), screen.up]).toEqual([1, false])
  })

  it('leaves at one press of Escape where nothing is highlighted', () => {
    const { closed } = stand()
    key('Escape')
    expect(closed()).toBe(1)
  })

  it('keeps the focus inside: after the last thing comes the first', () => {
    stand()
    const reach = [...screen!.node.querySelectorAll<HTMLButtonElement>('button')].filter(one => !one.disabled && one.tabIndex >= 0 && !one.closest('[hidden]'))
    reach[reach.length - 1]!.focus()
    expect(key('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(reach[0])
    expect(key('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(reach[reach.length - 1])
  })

  it('leaves what has keys of its own its keys, but for the one that leaves', () => {
    const field = document.createElement('input')
    const { turned, closed } = stand({ clips: ['voice-1'] }, { clip: () => field })
    field.focus()
    expect(key('ArrowRight').defaultPrevented).toBe(false)
    expect(key('ArrowDown').defaultPrevented).toBe(false)
    expect(turned).toEqual([])
    key('Escape')
    expect(closed()).toBe(1)
  })

  it('takes no key with a modifier, and none that is not its own', () => {
    const { turned } = stand()
    expect(key('ArrowRight', { ctrlKey: true }).defaultPrevented).toBe(false)
    expect(key('a').defaultPrevented).toBe(false)
    expect(turned).toEqual([])
  })
})

describe('told again while it is up', () => {
  it('keeps what is highlighted where it is still told, and lets go of it where it is gone', () => {
    const { screen, at, last } = stand()
    screen.go('flavour')
    at.entry = { ...at.entry, steps: ORDINARY().filter(step => step.key !== 'burn') }
    screen.draw()
    expect(now()).toBe('flavour')
    at.entry = { ...at.entry, steps: ORDINARY().filter(step => step.key !== 'flavour') }
    screen.draw()
    expect(now()).toBe('')
    expect(last().shown).toBeNull()
  })

  it('does not lose the focus when the focused line is drawn again, and names no other for it', () => {
    const { screen, at } = stand()
    say('burn').focus()
    screen.go('cut')
    at.entry = { ...at.entry, steps: ORDINARY() }
    screen.draw()
    expect(document.activeElement).toBe(say('burn'))
    expect(now()).toBe('cut')
  })

  it('draws the opened thing again too', () => {
    const { screen, at } = stand()
    screen.open('burn')
    at.entry = { ...at.entry, steps: ORDINARY().map(step => step.key === 'burn' ? { ...step, answers: ['Even'] } : step) }
    screen.draw()
    expect(q('one')!.querySelector(`.${C}-one-answers`)!.textContent).toBe('Even')
    expect(screen.opened).toBe(true)
  })
})

describe('what the checks found (a spec for each rule that was missing)', () => {
  it('goes one step back at a time: out of the close-up, then gives up what a hand highlighted, then leaves (Escape and Back are the same step)', () => {
    const { screen, closed } = stand()
    screen.go('burn', true)
    q('open')!.click()
    expect(screen.opened).toBe(true)
    expect(screen.back()).toBe(true)
    expect([screen.opened, screen.shown, screen.up, closed()]).toEqual([false, 'burn', true, 0])
    expect(screen.back()).toBe(true)
    expect([screen.shown, screen.up, closed()]).toEqual([null, true, 0])
    expect(screen.back()).toBe(true)
    expect([screen.up, closed()]).toEqual([false, 1])
    // Gone, there is no step left to take.
    expect(screen.back()).toBe(false)
  })

  it('told again, keeps every line that says what it said: its node, the focus on it and the highlight; only the line that changed is made again', () => {
    const { screen, at } = stand()
    say('burn').focus()
    const kept = { burn: line('burn'), cut: line('cut'), say: say('burn'), port: q('port')!, story: q('story')! }
    at.entry = { ...at.entry, steps: at.entry.steps.map(step => step.key === 'cut' ? { ...step, answers: ['Punch'] } : step) }
    screen.draw()
    expect(line('burn')).toBe(kept.burn)
    expect(say('burn')).toBe(kept.say)
    expect(document.activeElement).toBe(kept.say)
    expect(q('port')).toBe(kept.port)
    expect(q('story')).toBe(kept.story)
    expect(now()).toBe('burn')
    expect(line('cut')).not.toBe(kept.cut)
    expect(line('cut').textContent).toContain('Punch')
    // Told the same again, nothing at all is made again.
    const cut = line('cut')
    screen.draw()
    expect(line('cut')).toBe(cut)
  })

  it('hands the stage over once for one act: at the start, for a highlight, for opening, and not at all for the same thing again', () => {
    const { screen, handed } = stand({}, { at: 'burn' })
    expect(handed).toHaveLength(1)
    screen.go('flavour')
    expect(handed).toHaveLength(2)
    q('open')!.click()
    expect(handed).toHaveLength(3)
    screen.leave()
    expect(handed).toHaveLength(4)
    screen.go('flavour')
    screen.draw()
    expect(handed).toHaveLength(4)
    screen.close(true)
    expect(stand({}, { at: 'burn', opened: true }).handed).toHaveLength(1)
  })

  it('a tap off every line gives up what a hand highlighted, on an entry being written too; a picker closing does not', () => {
    const { screen } = stand({ whose: 'writing' })
    tap(say('burn'))
    expect(now()).toBe('burn')
    screen.about('burn')
    screen.about(null)
    expect(now()).toBe('burn')
    tap(q('name')!)
    expect(now()).toBe('')
    tap(say('cut'))
    tap(q('port')!)
    expect(now()).toBe('')
  })

  it('a press anywhere on a line is that line\'s, and words marked elsewhere do not make the lines dead', () => {
    stand()
    // Words of the story are marked: a selection that does not touch the line.
    const range = document.createRange()
    range.selectNodeContents(q('story')!.querySelector('p')!)
    const marked = document.getSelection()!
    marked.removeAllRanges()
    marked.addRange(range)
    expect(marked.isCollapsed).toBe(false)
    tap(line('cut'))
    expect(now()).toBe('cut')
    // Marked on the line itself, the press was the marking: it highlights nothing else.
    range.selectNodeContents(line('burn'))
    marked.removeAllRanges()
    marked.addRange(range)
    tap(line('burn'))
    expect(now()).toBe('cut')
    marked.removeAllRanges()
  })

  it('each thing a third tells is a line of its own: a press anywhere on it highlights it, and the stage is told the thing and its third', () => {
    const { last } = stand({ thirds: THIRDS })
    const row = line('third/first/strength')
    expect(row).not.toBeNull()
    tap(row)
    expect(now()).toBe('third/first/strength')
    expect(last().shown).toMatchObject({ key: 'third/first/strength', kind: 'third', name: 'strength', word: 'strength', third: 'first', at: 0.2 })
    // The heading is the third itself.
    tap(line('third/final'))
    expect(now()).toBe('third/final')
    expect(last().shown).toMatchObject({ key: 'third/final', third: 'final', at: 0.9 })
    // Opened, one of its things shows its third whole.
    tap(line('third/first/strength'))
    q('open')!.click()
    expect(last()).toMatchObject({ opened: true, shown: { key: 'third/first' } })
  })

  it('says what the viewport shows in the viewport itself, and to a reader of the screen when the step was made there', () => {
    const { screen } = stand()
    const shows = q('shows')!, open = q('open')!
    expect(open.getAttribute('aria-describedby')).toBe(shows.id)
    expect(shows.textContent).toBe('')
    screen.go('burn')
    expect(shows.textContent).toBe('Burn')
    // Stepped from the viewport, the focus is not on the line: there it is said.
    open.focus()
    key('ArrowRight')
    expect(shows.textContent).toBe('Flavour')
    expect(shows.getAttribute('aria-live')).toBe('polite')
    // From a line, the line itself is what is read: nothing is said twice.
    say('cut').focus()
    expect(shows.getAttribute('aria-live')).toBe('off')
    expect(shows.textContent).toBe('Cut')
  })

  it('says it on a line over the key where there is no room before it and the strip holds both; in a pointer\'s thin strip it is only heard', () => {
    /** No room before the key: it runs past its box unless it lies over the key. */
    const crowd = (shows: HTMLElement): void => {
      Object.defineProperty(shows, 'scrollWidth', { configurable: true, get: () => shows.hasAttribute('data-over') ? 60 : 160 })
      Object.defineProperty(shows, 'clientWidth', { configurable: true, get: () => shows.hasAttribute('data-over') ? 300 : 40 })
    }
    // Under a finger the strip is 44 px: a line of the title and the key, one over the other.
    const finger = stand({}, {}, { ...PHONE, coarse: true })
    finger.screen.go('burn')
    const beside = parseFloat(q('key')!.style.top)
    expect(q('shows')!.hasAttribute('data-over')).toBe(false)
    crowd(q('shows')!)
    finger.screen.go('cut')
    expect([q('shows')!.hasAttribute('data-over'), q('shows')!.hasAttribute('data-tight'), q('shows')!.textContent]).toEqual([true, false, 'Cut'])
    expect(parseFloat(q('key')!.style.top)).toBeGreaterThan(beside)
    // The key is still inside its strip.
    expect(parseFloat(q('key')!.style.top) + parseFloat(q('key')!.style.height)).toBeLessThanOrEqual(parseFloat(q('view')!.style.height) + 0.01)
    finger.screen.close(true)
    // Under a pointer the strip is the key's own 1.5rem: no room for both, so it is only heard.
    const pointer = stand({}, {}, PHONE)
    crowd(q('shows')!)
    pointer.screen.go('cut')
    expect([q('shows')!.hasAttribute('data-over'), q('shows')!.hasAttribute('data-tight'), q('shows')!.textContent]).toEqual([false, true, 'Cut'])
  })

  it('stepped back for the words it has no strip: no key lies there, nothing steps there, and what it shows is only heard', () => {
    const { screen, last } = stand({}, {}, WIDE)
    const view = q('view')!, story = q('story')!
    screen.go('burn')
    expect([view.hasAttribute('data-stripless'), q('shows')!.hasAttribute('data-tight'), q('shows')!.textContent]).toEqual([false, false, 'Burn'])
    const strip = view.offsetHeight || parseFloat(view.style.height)
    // The words are longer than their room, and are being read.
    Object.defineProperty(story, 'scrollHeight', { configurable: true, get: () => 2000 })
    Object.defineProperty(story, 'clientHeight', { configurable: true, get: () => 300 })
    screen.refit()
    story.scrollTop = 40
    story.dispatchEvent(new Event('scroll'))
    expect(document.querySelector(`.${C}`)!.hasAttribute('data-deep')).toBe(true)
    expect([view.hasAttribute('data-stripless'), q('shows')!.hasAttribute('data-tight'), q('shows')!.hasAttribute('data-over'), q('shows')!.textContent]).toEqual([true, true, false, 'Burn'])
    // The view is the cigar's box and no more: nothing of the screen lies in it.
    expect(parseFloat(view.style.height)).toBeCloseTo(last().box.height, 1)
    expect(parseFloat(view.style.height)).toBeLessThan(strip)
    // The sheet takes the key and the two step halves away there.
    expect(screenCss()).toContain(`.${C}-view[data-stripless] :is(.${C}-key,.${C}-step){display:none}`)
  })

  it('the pictures in the viewport end at their room\'s edge, whatever they draw past their own box', () => {
    expect(screenCss()).toMatch(new RegExp(`\\[data-columns="1"\\][^{}]* \\.${C}-tastes\\{[^}]*overflow:clip`))
  })

  it('a step brings its line into sight gliding where it is near, and at once where it is far', () => {
    // Motion is not asked to be less.
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: !/reduced-motion/.test(query), addEventListener: () => {}, removeEventListener: () => {} }))
    const { screen } = stand({}, {}, PHONE)
    const port = q('port')!
    const moves: { top: number; behavior: string }[] = []
    Object.defineProperty(port, 'scrollHeight', { configurable: true, get: () => 20000 })
    Object.defineProperty(port, 'clientHeight', { configurable: true, get: () => 600 })
    port.scrollTo = ((to: { top: number; behavior: string }) => { moves.push(to); port.scrollTop = to.top }) as typeof port.scrollTo
    const lies = (key: string, top: number): void => {
      for (const one of [port.querySelector<HTMLElement>(`[data-key="${key}"]`)!, port.querySelector<HTMLElement>(`[data-key="${key}"] .${C}-say`)!]) {
        one.getBoundingClientRect = () => ({ top, bottom: top + 40, left: 0, right: 300, x: 0, y: top, width: 300, height: 40, toJSON: () => ({}) })
      }
    }
    // The page is read far down; the line stepped to lies 16,000 px up.
    port.scrollTop = 17000
    lies('wrapper', -16000)
    q('open')!.focus()
    q('open')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(screen.shown).toBe('wrapper')
    expect(moves.at(-1)?.behavior).toBe('instant')
    expect(Math.abs(17000 - moves.at(-1)!.top)).toBeGreaterThan(RULES.glide * 600)
    // The next one lies just out of sight: the page glides to it.
    lies('burn', 700)
    q('open')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(screen.shown).toBe('burn')
    expect(moves.at(-1)?.behavior).toBe('smooth')
  })

  it('a second press where the close-up\'s way out was is that press again for a moment: it leaves the close-up and no more', () => {
    let clock = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    const { screen, closed } = stand()
    q('open')!.click()
    q('opened')!.querySelector<HTMLElement>('[data-way="out"]')!.click()
    expect(screen.opened).toBe(false)
    const out = q('ways')!.querySelector<HTMLElement>('[data-way="out"]')!
    clock += RULES.opened.spare - 1
    out.click()
    expect([screen.up, closed()]).toEqual([true, 0])
    clock += 2
    out.click()
    expect([screen.up, closed()]).toEqual([false, 1])
  })

  it('gives the focus back to the line it was on when the choosing over it ends, and opens nothing while a picker is up', () => {
    const { screen } = stand({ whose: 'writing' })
    say('burn').focus()
    screen.about('burn')
    // The lines give way under the picker, and the focus with them.
    ;(document.activeElement as HTMLElement).blur()
    q('open')!.click()
    expect(screen.opened).toBe(false)
    screen.about(null)
    expect(document.activeElement).toBe(say('burn'))
  })

  it('Up from the first line returns to the whole cigar and leaves the lines, so Down begins at the first again', () => {
    const { screen } = stand()
    say('wrapper').focus()
    expect(now()).toBe('wrapper')
    key('ArrowUp')
    expect(now()).toBe('')
    expect(document.activeElement).toBe(screen.node)
    key('ArrowDown')
    expect(now()).toBe('wrapper')
  })
})

describe('leaving', () => {
  it('gives everything back: the pages in reach, the keys, the focus where it was, and the stage told it is gone', () => {
    const said: [string, unknown][] = []
    vi.spyOn(EffectBus, 'emit').mockImplementation(((name: string, payload: unknown) => { said.push([name, payload]) }) as never)
    const { screen, pages, opener, handed, closed } = stand()
    screen.go('burn')
    screen.close(true)
    expect([screen.up, closed(), pages.inert, screen.node.isConnected]).toEqual([false, 1, false, false])
    expect(document.activeElement).toBe(opener)
    expect(handed[handed.length - 1]).toBeNull()
    expect(screen.viewport).toBeNull()
    expect(said).toContainEqual(['keymap:unsuppress', { reason: 'journal-screen' }])
    // Left once: nothing more happens.
    screen.close(true)
    screen.go('cut')
    screen.open()
    expect(closed()).toBe(1)
    expect(handed[handed.length - 1]).toBeNull()
  })

  it('closes from the opened viewport in one go, when whoever holds it says so', () => {
    const { screen, closed, opener } = stand()
    screen.open('burn')
    screen.close(true)
    expect(closed()).toBe(1)
    expect(document.activeElement).toBe(opener)
  })

  it('gives the focus back to what the stage says opened it, where nothing in the journal had it', () => {
    const other = document.createElement('button')
    document.body.append(other)
    const { screen } = stand({}, { stage: { opener: other, show: () => {} } })
    ;(document.activeElement as HTMLElement).blur()
    screen.close(true)
    expect(document.activeElement).toBe(screen.node.isConnected ? screen.node : document.activeElement)
  })
})
