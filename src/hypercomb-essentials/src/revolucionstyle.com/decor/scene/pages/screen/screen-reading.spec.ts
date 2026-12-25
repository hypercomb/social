// THE HANDS OF READING (journal-screen.md section 4, and the ruling of
// 2026-12-24): what a key asks for, what a wheel and a finger's travel are
// read as, and where a room rests so a line is in sight.
import { describe, expect, it } from 'vitest'
import { keyMove, sightFor, swipeSide, wheelHeld, wheelStep } from './screen-reading.js'
import RULES from './screen-rules.json'

describe('keys', () => {
  it('up and down go line by line, Page Up and Page Down a page, Home and End to the ends, Escape leaves', () => {
    expect(keyMove('ArrowDown')).toEqual({ step: 1 })
    expect(keyMove('ArrowUp')).toEqual({ step: -1 })
    expect(keyMove('PageDown')).toEqual({ page: 1 })
    expect(keyMove('PageUp')).toEqual({ page: -1 })
    expect(keyMove('Home')).toEqual({ end: 'first' })
    expect(keyMove('End')).toEqual({ end: 'last' })
    expect(keyMove('Escape')).toEqual({ leave: true })
  })

  it('left and right go sideways, mirrored where reading runs from the right', () => {
    expect(keyMove('ArrowRight')).toEqual({ side: 1 })
    expect(keyMove('ArrowLeft')).toEqual({ side: -1 })
    expect(keyMove('ArrowRight', true)).toEqual({ side: -1 })
    expect(keyMove('ArrowLeft', true)).toEqual({ side: 1 })
    // Up and down mean the same on either hand.
    expect(keyMove('ArrowDown', true)).toEqual({ step: 1 })
  })

  it('leaves every other key to whoever has it', () => {
    for (const key of ['a', ' ', 'Enter', 'Tab', 'F5', 'Backspace']) expect(keyMove(key), key).toBeNull()
  })
})

describe('a wheel over the cigar or the answers', () => {
  it('goes one line for each 96 px turned', () => {
    expect(RULES.wheel).toEqual({ notch: 96, apart: 160 })
    const held = wheelHeld()
    expect([40, 40].map((delta, at) => wheelStep(held, delta, at * 10))).toEqual([0, 0])
    expect(wheelStep(held, 40, 30)).toBe(1)
    expect(held.turned).toBe(0)
    expect(wheelStep(wheelHeld(), -120, 0)).toBe(-1)
  })

  it('goes at most one line in 160 ms, however far it is flung', () => {
    const held = wheelHeld()
    const steps = Array.from({ length: 20 }, (_, at) => wheelStep(held, 300, at * 20))
    // 400 ms of flinging: the first at once, then one each 160 ms.
    expect(steps.filter(Boolean)).toHaveLength(3)
    expect(steps[0]).toBe(1)
  })

  it('starts counting again when it turns the other way', () => {
    const held = wheelHeld()
    wheelStep(held, 90, 0)
    expect(wheelStep(held, -10, 10)).toBe(0)
    expect(held.turned).toBe(-10)
    expect(wheelStep(held, 0, 20)).toBe(0)
  })
})

describe('a sideways swipe', () => {
  it('is far enough, at least twice as far across as down, and quick', () => {
    expect(RULES.swipe).toEqual({ far: 48, ratio: 2, within: 600 })
    expect(swipeSide(-60, 10, 200)).toBe(1)
    expect(swipeSide(60, 10, 200)).toBe(-1)
    expect(swipeSide(-47, 0, 200)).toBe(0)
    expect(swipeSide(-60, 31, 200)).toBe(0)
    expect(swipeSide(-60, 10, 601)).toBe(0)
    // Scrolling the page is never a swipe.
    expect(swipeSide(-20, -300, 200)).toBe(0)
  })

  it('pulls the next one in from where reading is headed: mirrored from the right', () => {
    expect(swipeSide(-60, 0, 200, true)).toBe(-1)
    expect(swipeSide(60, 0, 200, true)).toBe(1)
  })
})

describe('bringing a line into sight', () => {
  const LONG = 2000, ROOM = 500

  it('holds still while the line is in sight', () => {
    for (const now of [0, 100, 300]) expect(sightFor({ top: 350, height: 40 }, LONG, ROOM, now, 20)).toBe(now)
  })

  it('moves just enough when it is not: down to bring its foot in, up to bring its head in', () => {
    // Below what is in sight: its foot comes to the room's, less the edge kept clear.
    expect(sightFor({ top: 900, height: 40 }, LONG, ROOM, 0, 20)).toBe(900 + 40 + 20 - ROOM)
    // Above it: its head comes to the room's, less the edge.
    expect(sightFor({ top: 100, height: 40 }, LONG, ROOM, 600, 20)).toBe(80)
  })

  it('reads a line taller than the room from its head', () => {
    expect(sightFor({ top: 300, height: 900 }, LONG, ROOM, 0, 20)).toBe(280)
  })

  it('never rests past either end, and not at all where everything is in sight', () => {
    expect(sightFor({ top: 1990, height: 40 }, LONG, ROOM, 0, 20)).toBe(LONG - ROOM)
    expect(sightFor({ top: 5, height: 40 }, LONG, ROOM, 400, 20)).toBe(0)
    expect(sightFor({ top: 100, height: 40 }, 400, ROOM, 0, 20)).toBe(0)
  })
})
