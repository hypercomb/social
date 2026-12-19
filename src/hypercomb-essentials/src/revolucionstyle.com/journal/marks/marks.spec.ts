// revolucionstyle.com/journal/marks/marks.spec.ts
//
// Ratings and time, once (W3-R15). The board's marks and the timepiece's
// clock are one model each, which the room's artifacts re-export unchanged
// and the pages read; the board and the watch are drawn flat from them, the
// board's rules and words kept: a press sets a mark, a press on the mark held
// takes it back, the keys move it; the watch is turned by drag or key, by the
// clock's steps. No colour of its own, every press the touch size, every side
// logical, every move gone under reduced motion, and its words whole in all
// fourteen languages, the board's own texts.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fragmentProblems, paths, shippedLocales } from '../words/assemble-words.mjs'
import { JOURNAL_LIMITS } from '../entry/journal-document.js'
import DEFAULT_FORM from '../offer/post-form.json'
import * as boardMarks from '../../decor/artifacts/ratings/ratings-marks.js'
import { MARKS, MOST_ROWS } from '../../decor/artifacts/ratings/ratings-shape.js'
import * as timepieceClock from '../../decor/artifacts/timepiece/timepiece-clock.js'
import * as clock from './burn-clock.js'
import {
  MINUTES_MOST, MINUTES_STEP, keyedMinutes, minutesWithin, readout, stepDegrees, turnedMinutes, typedMinutes,
} from './burn-clock.js'
import * as marks from './rating-marks.js'
import {
  MOST_MARK_ROWS, RATING_MARKS, entryMark, keyedMark, markRows, pressedMark, readMarks, ratingRows,
} from './rating-marks.js'
import { holeArt, markPegs, markRow, marksHint } from './marks-flat.js'
import { MARKS_STYLE_ID, marksStyle } from './marks-style.js'
import { markName, markSaying, marksEnglish, marksWord, namedMarks } from './marks-words.js'
import { WATCH_PIVOT, watchDial, watchFace } from './watch-flat.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
const BOARD_WORDS = JSON.parse(readFileSync(join(here, '..', '..', 'decor', 'artifacts', 'ratings', 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

afterEach(() => { document.body.replaceChildren(); document.getElementById(MARKS_STYLE_ID)?.remove() })

const key = (target: Element, name: string): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}
const tick = (): Promise<void> => new Promise(done => setTimeout(done, 0))
const ups = (element: Element): number => element.querySelectorAll('.hc-marks-hole.is-up').length

// ── one model each ────────────────────────────────────────────────────

describe('one model of marks, one clock', () => {
  it('agrees with the entry\'s limits and the board\'s shape', () => {
    expect(RATING_MARKS).toBe(JOURNAL_LIMITS.rating)
    expect(RATING_MARKS).toBe(MARKS)
    expect(MOST_MARK_ROWS).toBe(JOURNAL_LIMITS.ratings)
    expect(MOST_MARK_ROWS).toBe(MOST_ROWS)
    expect(MINUTES_MOST).toBe(JOURNAL_LIMITS.minutes)
  })

  it('is what the board and the timepiece read: their files re-export it, the same functions, nothing of their own', () => {
    for (const name of ['RATINGS_DRAFT_PREFIX', 'draftValues', 'isMark', 'loweredMark', 'markOf', 'pressedMark', 'raisedMark', 'ratingDraftWord', 'ratingOfDraftWord', 'ratingRows'] as const) {
      expect(boardMarks[name], name).toBe(marks[name])
    }
    expect(Object.keys(boardMarks).sort()).toEqual(['RATINGS_DRAFT_PREFIX', 'RATINGS_WORD', 'draftValues', 'isMark', 'loweredMark', 'markOf', 'pressedMark', 'raisedMark', 'ratingDraftWord', 'ratingOfDraftWord', 'ratingRows'])
    const timepieceNames = Object.keys(timepieceClock).sort()
    for (const name of timepieceNames) expect((timepieceClock as Record<string, unknown>)[name], name).toBe((clock as Record<string, unknown>)[name])
    expect(timepieceNames).toEqual([
      'MINUTES_MOST', 'TIMEPIECE_MINUTES_WORD', 'TIMEPIECE_SPANS', 'burnId', 'burnMinutes', 'burnMinutesOf', 'elapsedMs', 'handTurns',
      'isBurnMinutes', 'isStale', 'minutesOfAnswers', 'readingOf', 'readout', 'shownMinutes', 'spanMinutes', 'startedFor',
    ])
  })

  it('reads an entry in the room\'s rows: the form\'s in its order, then the entry\'s own words, once each', () => {
    expect(ratingRows()).toEqual(DEFAULT_FORM.ratings)
    expect(markRows({ aroma: 4, draw: 2, Bad: 3 }, ['draw', 'burn'])).toEqual(['draw', 'burn', 'aroma'])
    expect(markRows(null)).toEqual(DEFAULT_FORM.ratings)
    const many = Object.fromEntries(Array.from({ length: 20 }, (_, at) => [`w${String(at).padStart(2, '0')}`, 3]))
    expect(markRows(many)).toHaveLength(DEFAULT_FORM.ratings.length + MOST_MARK_ROWS)
    // A word an entry holds is not only lower-case ASCII: the entry's own rule keys it (journal-document.ts isJournalWord).
    expect(markRows({ 'café': 4, '葉巻': 2 }, ['draw'])).toEqual(['draw', 'café', '葉巻'])
    expect(ratingRows(['葉巻', 'draw', 'Draw'])).toEqual(['葉巻', 'draw'])
    // Only a word holding a mark is added after the form's.
    expect(markRows({ aroma: 7, body: 0, finish: 2 }, ['draw'])).toEqual(['draw', 'finish'])
    // A form of twelve words never cuts a mark the entry holds under a thirteenth: the form's part is capped, a held mark is not.
    const twelve = Array.from({ length: MOST_MARK_ROWS }, (_, at) => `form-${String.fromCharCode(97 + at)}`)
    const kept = markRows({ 'form-a': 2, aroma: 4 }, twelve)
    expect(kept).toEqual([...twelve, 'aroma'])
    expect(readMarks({ 'form-a': 2, aroma: 4 }, twelve).filter(row => row.mark > 0)).toEqual([{ word: 'form-a', mark: 2 }, { word: 'aroma', mark: 4 }])
    expect(readMarks({ burn: 4, draw: 9, overall: 2.5 })).toEqual([
      { word: 'draw', mark: 0 }, { word: 'burn', mark: 4 }, { word: 'construction', mark: 0 }, { word: 'overall', mark: 0 },
    ])
    expect(entryMark({ burn: 5 }, 'burn')).toBe(5)
    expect(entryMark({ burn: 6 }, 'burn')).toBe(0)
    expect(entryMark(undefined, 'burn')).toBe(0)
  })

  it('has one press rule and one set of keys', () => {
    expect(pressedMark(0, 3)).toBe(3)
    expect(pressedMark(3, 3)).toBe(0)
    expect(pressedMark(3, 5)).toBe(5)
    expect(keyedMark('ArrowRight', 2)).toBe(3)
    expect(keyedMark('ArrowUp', 5)).toBe(5)
    expect(keyedMark('ArrowLeft', 1)).toBe(0)
    expect(keyedMark('ArrowDown', 0)).toBe(0)
    expect(keyedMark('Home', 4)).toBe(1)
    expect(keyedMark('End', 1)).toBe(5)
    expect(keyedMark('Backspace', 4)).toBe(0)
    expect(keyedMark('Delete', 4)).toBe(0)
    expect(keyedMark('a', 4)).toBeUndefined()
  })

  it('turns the burn time by the clock\'s steps: a key, three, a drag round the dial, or a number written', () => {
    expect(MINUTES_STEP).toBe(5)
    expect(keyedMinutes('ArrowUp', 75)).toBe(80)
    expect(keyedMinutes('ArrowRight', null)).toBe(5)
    expect(keyedMinutes('ArrowDown', 75)).toBe(70)
    expect(keyedMinutes('ArrowLeft', 5)).toBeNull()
    expect(keyedMinutes('PageUp', 75)).toBe(90)
    expect(keyedMinutes('PageDown', 10)).toBeNull()
    expect(keyedMinutes('Home', 75)).toBeNull()
    expect(keyedMinutes('Backspace', 75)).toBeNull()
    expect(keyedMinutes('PageUp', MINUTES_MOST)).toBe(MINUTES_MOST)
    expect(keyedMinutes('x', 75)).toBeUndefined()
    // The two-hour dial: a whole turn is two hours, so one step of five minutes is fifteen degrees.
    expect(stepDegrees('two-hours')).toBe(15)
    expect(stepDegrees('hour')).toBe(30)
    expect(turnedMinutes(75, 30, 'two-hours')).toBe(85)
    expect(turnedMinutes(75, 360, 'two-hours')).toBe(195)
    expect(turnedMinutes(75, -400, 'two-hours')).toBeNull()
    expect(turnedMinutes(null, 7, 'two-hours')).toBeNull()
    expect(turnedMinutes(null, 8, 'two-hours')).toBe(5)
    expect(minutesWithin(44.6)).toBe(45)
    expect(minutesWithin(0)).toBeNull()
    expect(minutesWithin(99_999)).toBe(MINUTES_MOST)
    expect(typedMinutes(' 90 ')).toBe(90)
    expect(typedMinutes('0')).toBeNull()
    expect(typedMinutes('1441')).toBeNull()
    expect(typedMinutes('1 h')).toBeNull()
  })
})

// ── the board, drawn flat ─────────────────────────────────────────────

describe('the board drawn flat', () => {
  it('draws a row of five holes with the pegs of its mark drawn up, its name and nothing else as text', () => {
    const row = markRow({ word: 'draw', name: 'Draw', mark: 3, onMark: vi.fn(), keyOf: mark => `rate-draw-${mark}` })
    document.body.append(row.element)
    expect(row.holes).toHaveLength(5)
    expect(ups(row.element)).toBe(3)
    expect(row.element.textContent).toBe('Draw')
    expect(row.element.querySelector('[role="radiogroup"]')!.getAttribute('aria-label')).toBe('Draw')
    const three = row.holes[2] as HTMLButtonElement
    expect(three.getAttribute('role')).toBe('radio')
    expect(three.getAttribute('aria-checked')).toBe('true')
    expect(three.tabIndex).toBe(0)
    expect((row.holes[0] as HTMLButtonElement).tabIndex).toBe(-1)
    expect(three.getAttribute('aria-label')).toBe('Draw: 3 of 5')
    expect(three.dataset['key']).toBe('rate-draw-3')
    expect(three.dataset['rating']).toBe('draw')
    expect(three.dataset['mark']).toBe('3')
    expect(document.getElementById(MARKS_STYLE_ID)).not.toBeNull()
  })

  it('sets a mark at a press, takes it back at a press on the mark held, and is shown another without a redraw', () => {
    const onMark = vi.fn()
    const row = markRow({ word: 'burn', name: 'Burn', mark: 2, onMark })
    row.holes[3]!.click()
    expect(onMark).toHaveBeenLastCalledWith(4)
    row.holes[1]!.click()
    expect(onMark).toHaveBeenLastCalledWith(0)
    row.set(5)
    expect(row.mark).toBe(5)
    expect(ups(row.element)).toBe(5)
    expect(row.holes[4]!.getAttribute('aria-checked')).toBe('true')
  })

  it('shows what a press would do before it is done: the pegs it would raise lean, those it would sink dip', () => {
    const row = markRow({ word: 'burn', name: 'Burn', mark: 2, onMark: vi.fn() })
    row.holes[3]!.dispatchEvent(new Event('pointerenter'))
    expect(row.holes.map(hole => hole.classList.contains('is-leaning'))).toEqual([false, false, true, true, false])
    row.holes[1]!.dispatchEvent(new Event('pointerenter'))
    expect(row.holes.map(hole => hole.classList.contains('is-dipping'))).toEqual([true, true, false, false, false])
    row.element.querySelector('.hc-marks-holes')!.dispatchEvent(new Event('pointerleave'))
    expect(row.element.querySelectorAll('.is-leaning, .is-dipping')).toHaveLength(0)
  })

  it('is worked by the keys, and the focus follows the mark', async () => {
    const onMark = vi.fn()
    const focusOn = vi.fn()
    const row = markRow({ word: 'burn', name: 'Burn', mark: 3, onMark, focusOn })
    expect(key(row.holes[2]!, 'ArrowRight').defaultPrevented).toBe(true)
    expect(onMark).toHaveBeenLastCalledWith(4)
    key(row.holes[2]!, 'ArrowLeft')
    expect(onMark).toHaveBeenLastCalledWith(2)
    key(row.holes[2]!, 'Backspace')
    expect(onMark).toHaveBeenLastCalledWith(0)
    await tick()
    expect(focusOn).toHaveBeenLastCalledWith(1)
    onMark.mockClear()
    key(row.holes[2]!, 'Tab')
    expect(onMark).not.toHaveBeenCalled()
  })

  it('a row nobody may press is pegs to the eye and its mark in words, nothing to press', () => {
    const row = markRow({ word: 'burn', name: 'Burn', mark: 4 })
    expect(row.element.querySelector('button, [role]')).toBeNull()
    expect(row.element.querySelector('.hc-marks-holes')!.getAttribute('aria-hidden')).toBe('true')
    expect(row.element.textContent).toBe('BurnBurn: 4 of 5')
    expect(ups(row.element)).toBe(4)
    expect(markRow({ word: 'burn', name: 'Burn', mark: 0 }).element.textContent).toBe('BurnBurn: not marked')
  })

  it('draws pegs alone for a card, small, to be looked at', () => {
    const pegs = markPegs(2, { small: true })
    expect(pegs.classList.contains('is-small')).toBe(true)
    expect(pegs.getAttribute('aria-hidden')).toBe('true')
    expect(ups(pegs)).toBe(2)
    expect(pegs.querySelectorAll('svg')).toHaveLength(5)
    // Every hole's drawing has its own gradients.
    const ids = [holeArt(), holeArt()].map(svg => svg.querySelector('radialGradient')!.id)
    expect(new Set(ids).size).toBe(2)
  })
})

// ── the watch, drawn flat ─────────────────────────────────────────────

describe('the timepiece drawn flat', () => {
  it('shows the burn time as the timepiece does: figures in the well, the minute hand where the clock points it', () => {
    const face = watchFace(75)
    expect(face.figures).toBe(readout(75))
    expect(face.figures).toBe('1:15')
    expect(face.turn).toBeCloseTo(75 / 120)
    const hand = [...face.svg.querySelectorAll('.hc-marks-watch-hand')].at(-1)!
    expect(hand.getAttribute('transform')).toBe(`rotate(${(75 / 120) * 360} ${WATCH_PIVOT.x} ${WATCH_PIVOT.y})`)
    face.set(null)
    expect(face.figures).toBe('0:00')
    expect(face.turn).toBe(0)
    // The hour dial: twelve major ticks either way, a tick every five minutes.
    expect(watchFace(30, 'hour').turn).toBeCloseTo(0.5)
    expect(watchFace(0, 'hour').svg.querySelectorAll('.hc-marks-watch-tick')).toHaveLength(12)
    expect(watchFace(0).svg.querySelectorAll('.hc-marks-watch-tick')).toHaveLength(24)
    expect(watchFace(0).svg.querySelectorAll('.hc-marks-watch-tick.is-major')).toHaveLength(12)
  })

  it('is a slider turned by the keys, saying its minutes, kept by the page', async () => {
    const onMinutes = vi.fn()
    const focusOn = vi.fn()
    const wordsOf = (at: number | null): string => (at === null ? 'Not timed yet' : `${at} minutes`)
    const { dial, said } = watchDial({ minutes: 75, label: 'Burn time', wordsOf, onMinutes, key: 'minutes-dial', focusOn })
    expect(dial.getAttribute('role')).toBe('slider')
    expect(dial.getAttribute('aria-valuetext')).toBe('75 minutes')
    expect(dial.dataset['key']).toBe('minutes-dial')
    expect(said.getAttribute('aria-hidden')).toBe('true')
    key(dial, 'ArrowUp')
    expect(onMinutes).toHaveBeenLastCalledWith(80)
    key(dial, 'PageDown')
    expect(onMinutes).toHaveBeenLastCalledWith(60)
    key(dial, 'Home')
    expect(onMinutes).toHaveBeenLastCalledWith(null)
    await tick()
    expect(focusOn).toHaveBeenCalled()
  })

  it('is turned by dragging round its face: the hand follows, and the burn time is kept when let go', () => {
    const onMinutes = vi.fn()
    const { dial, said, face } = watchDial({ minutes: 60, label: 'Burn time', wordsOf: at => `${at} minutes`, onMinutes })
    document.body.append(dial)
    dial.getBoundingClientRect = () => ({ left: 0, top: 0, width: 80, height: 92, right: 80, bottom: 92, x: 0, y: 0, toJSON: () => ({}) })
    const at = (x: number, y: number, type: string): void => {
      const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }) as MouseEvent & { pointerId: number }
      Object.defineProperty(event, 'pointerId', { value: 1 })
      dial.dispatchEvent(event)
    }
    // From twelve to three o'clock: a quarter of the two-hour dial, thirty minutes on.
    at(40, 20, 'pointerdown')
    expect(dial.classList.contains('is-turning')).toBe(true)
    at(74, 54, 'pointermove')
    expect(face.figures).toBe('1:30')
    expect(said.textContent).toBe('90 minutes')
    expect(onMinutes).not.toHaveBeenCalled()
    at(74, 54, 'pointerup')
    expect(onMinutes).toHaveBeenCalledWith(90)
    expect(dial.classList.contains('is-turning')).toBe(false)
  })

  it('where it may not be turned is a still picture beside its words', () => {
    const { dial, said } = watchDial({ minutes: 40, label: 'Burn time', wordsOf: at => `${at} minutes` })
    expect(dial.classList.contains('is-still')).toBe(true)
    expect(dial.getAttribute('role')).toBeNull()
    expect(dial.getAttribute('aria-hidden')).toBe('true')
    expect(said.textContent).toBe('40 minutes')
  })
})

// ── the look ──────────────────────────────────────────────────────────

describe('the look', () => {
  const sources = readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))

  it('writes no colour of its own in any file here', () => {
    for (const file of sources) {
      const text = readFileSync(join(here, file), 'utf8')
      expect(text, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![-\w])/)
      expect(text, file).not.toMatch(/\brgba?\(\s*\d/)
      expect(text, file).not.toMatch(/\b0x[0-9a-fA-F]{6}\b/)
    }
  })

  it('makes every hole and the watch at least the touch size, and reads as nothing of a form', () => {
    const css = marksStyle()
    expect(css).toMatch(/\.hc-marks-hole\{[^}]*width:2\.75rem;height:2\.75rem/)
    expect(css).toMatch(/\.hc-marks-watch\{[^}]*width:5rem;height:5\.75rem/)
    expect(css).not.toMatch(/border:[^;}]*solid/)
  })

  it('lays out by logical sides, and keeps every state but no move under reduced motion', () => {
    const css = marksStyle()
    expect(css).not.toMatch(/[{;](left|right|padding-left|padding-right|margin-left|margin-right):/)
    const still = css.slice(css.indexOf('@media (prefers-reduced-motion:reduce)'))
    expect(still).toMatch(/\.hc-marks-hole:not\(\.is-up\) \.hc-marks-peg\{transform:scale\(0\.62\) !important;\}/)
    expect(still).toMatch(/\.hc-marks-hole\.is-up \.hc-marks-peg\{transform:translate/)
    expect(still).toContain('.hc-marks-watch.is-turning{transform:none !important;}')
  })
})

// ── the words ─────────────────────────────────────────────────────────

describe('the words', () => {
  it('are whole in every locale the shell ships, every hole kept', () => {
    expect(fragmentProblems(FRAGMENT, shippedLocales(paths.catalogs))).toEqual([])
  })

  it('say a mark as the board says it, in every language: its own texts', () => {
    for (const locale of Object.keys(FRAGMENT)) {
      const mine = FRAGMENT[locale]!
      const board = BOARD_WORDS[locale]!
      expect(mine['journal.marks.marked'], locale).toBe(board['journal.ratings.marked'])
      expect(mine['journal.marks.unmarked'], locale).toBe(board['journal.ratings.unmarked'])
      expect(mine['journal.marks.hint'], locale).toBe(board['journal.ratings.hint'])
    }
  })

  it('says every key it uses from its own fragment', () => {
    for (const file of readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))) {
      const text = readFileSync(join(here, file), 'utf8')
      for (const [found] of text.matchAll(/journal\.marks\.[a-zA-Z.]+[a-zA-Z]/g)) {
        expect(FRAGMENT['en']![found], `${file}: ${found}`).toBeDefined()
      }
    }
  })

  it('names a row as the board does: its word, else the post page\'s, else the word spelled', () => {
    const say = (known: Record<string, string>) => (asked: string, params?: Record<string, string | number>): string =>
      (known[asked] ?? asked).replace(/\{(\w+)\}/g, (hole, name: string) => (params && name in params ? String(params[name]) : hole))
    expect(markName('burn', say({ 'journal.ratings.word.burn': 'Combustión', 'journal.post.rating.burn': 'Quemado' }))).toBe('Combustión')
    expect(markName('burn', say({ 'journal.post.rating.burn': 'Quemado' }))).toBe('Quemado')
    expect(markName('cut-style')).toBe('Cut style')
    expect(markSaying('Burn', 4)).toBe('Burn: 4 of 5')
    expect(markSaying('Burn', 0)).toBe('Burn: not marked')
    expect(marksWord('journal.marks.of', say({ 'journal.marks.of': '{mark} de 5' }), { mark: 3 })).toBe('3 de 5')
    expect(marksEnglish('journal.marks.nothing')).toBe('journal.marks.nothing')
    expect(marksHint()).toBe(`${FRAGMENT['en']!['journal.marks.hint']} ${FRAGMENT['en']!['journal.marks.keys']}`)
    expect(namedMarks({ burn: 4 }, ['draw', 'burn'])).toEqual([{ word: 'draw', label: 'Draw', mark: 0 }, { word: 'burn', label: 'Burn', mark: 4 }])
    // A form word of any script is read and named by the word itself where no catalog names it.
    expect(namedMarks({ '葉巻': 3, 'café': 5 }, ['葉巻', 'draw'])).toEqual([
      { word: '葉巻', label: '葉巻', mark: 3 }, { word: 'draw', label: 'Draw', mark: 0 }, { word: 'café', label: 'Café', mark: 5 },
    ])
  })
})
