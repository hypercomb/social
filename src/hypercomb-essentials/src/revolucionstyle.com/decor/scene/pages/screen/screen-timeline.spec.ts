// The smoke's timeline on the journal screen, with no page in sight: the rail
// and the place (both ways of reading), its marks, where a hand that lets go
// lands, the stops a key steps through, the burn's own rounding, and when a
// place is settled.
import { describe, expect, it } from 'vitest'
import { POINTS_MOST, POINT_SNAP } from '../../../../journal/timeline/smoke-points.js'
import RULES from './screen-rules.json'
import {
  RAIL_THIRDS, TIMELINE_REST, TIMELINE_SETTLE, pointInView, railBurn, railDrawn, railFine, railHeld, railKey, railMoved, railOff, railOn, railSnap, railStep, railStops,
  railT, railTicks, railX, timelineNext, type ScreenPoint, type TimelineEvent, type TimelineState,
} from './screen-timeline.js'

const third = (id: string, slot: number, at: number): ScreenPoint => ({ id, from: slot / 3, to: (slot + 1) / 3, at, said: id, third: id })
const dot = (id: string, at: number, head = 0): ScreenPoint => ({ id, from: at, to: at, at, said: id, third: null, head })
const POINTS = [third('first', 0, 0.2), dot('min-25', 25 / 70), dot('pct-60', 0.6), third('final', 2, 0.9)]

describe('the rail and the place', () => {
  it('turns a pixel to a place and back, at 320, 390 and 1440 across, both ways of reading', () => {
    for (const across of [320, 390, 1440]) {
      const rail = { x: 16, width: across - 32 }
      for (const rtl of [false, true]) {
        for (let step = 0; step <= 20; step++) {
          const t = step / 20
          expect(railT(railX(t, rail, rtl), rail, rtl)).toBeCloseTo(t, 9)
        }
        // The foot end is the light: at the left, or at the right where reading runs from there.
        expect(railX(0, rail, rtl)).toBe(rtl ? across - 16 : 16)
        expect(railX(1, rail, rtl)).toBe(rtl ? 16 : across - 16)
      }
    }
  })

  it('keeps a place on the rail: a pixel past either end is the end', () => {
    const rail = { x: 16, width: 358 }
    expect([railT(-50, rail), railT(9999, rail), railT(-50, rail, true), railT(9999, rail, true)]).toEqual([0, 1, 1, 0])
    expect(railT(100, { x: 0, width: 0 })).toBe(0)
  })

  it('knows a hand let go off the foot end, which gives the place up', () => {
    const rail = { x: 16, width: 358 }
    expect([railOff(16, rail, false, 8), railOff(8, rail, false, 8), railOff(0, rail, false, 8)]).toEqual([false, true, true])
    expect([railOff(374, rail, true, 8), railOff(382, rail, true, 8), railOff(16, rail, true, 8)]).toEqual([false, true, false])
  })

  it('has the three thirds ready made: two places where one ends and the next begins', () => {
    expect(RAIL_THIRDS).toHaveLength(2)
    expect(RAIL_THIRDS[0]).toBeCloseTo(1 / 3, 3)
    expect(RAIL_THIRDS[1]).toBeCloseTo(2 / 3, 3)
  })
})

describe('the marks on the rail', () => {
  it('is one for each point told, foot to head; a third is a line over its stretch, any other a tick', () => {
    const ticks = railTicks(POINTS)
    expect(ticks.map(one => one.ids)).toEqual([['first'], ['min-25'], ['pct-60'], ['final']])
    expect(ticks.map(one => one.at)).toEqual([0.2, 25 / 70, 0.6, 0.9])
    expect(ticks[0]!.stretch).toEqual({ from: 0, to: 1 / 3 })
    expect(ticks[1]!.stretch).toBeNull()
    expect(ticks[3]!.stretch).toEqual({ from: 2 / 3, to: 1 })
  })

  it('is one mark for two points that land together, both kept', () => {
    const ticks = railTicks([dot('halfway', 0.5, 3), dot('pct-50', 0.5, 9)])
    expect(ticks).toHaveLength(1)
    expect(ticks[0]!.ids).toEqual(['halfway', 'pct-50'])
  })

  it('is never more than the timeline allows, and none where nothing is told', () => {
    const many = Array.from({ length: 40 }, (_, at) => dot(`pct-${at}`, at / 40, at))
    expect(railTicks(many)).toHaveLength(POINTS_MOST)
    expect(railTicks(many).map(one => one.ids[0])).toEqual(many.slice(0, POINTS_MOST).map(one => one.id))
    expect(railTicks([])).toEqual([])
    expect(railStops(railTicks([]))).toEqual([])
  })

  it('does not draw a tick on top of the one before it, and still steps to it', () => {
    const ticks = railTicks([dot('pct-40', 0.4), dot('pct-41', 0.41), dot('pct-60', 0.6), third('final', 2, 0.9)])
    const drawn = railDrawn(ticks, 300, RULES.timeline.tick * 16)
    expect(drawn.map(one => one.ids[0])).toEqual(['pct-40', 'pct-60', 'final'])
    expect(railStops(ticks)).toEqual([0.4, 0.41, 0.6, 0.9])
  })

  it('a tick that is not drawn is stood for by the one drawn before it, which holds its points too', () => {
    const ticks = railTicks([dot('pct-40', 0.4), dot('pct-41', 0.41), dot('pct-42', 0.42), dot('pct-60', 0.6), third('final', 2, 0.9)])
    const drawn = railDrawn(ticks, 300, RULES.timeline.tick * 16)
    expect(drawn.map(one => one.ids)).toEqual([['pct-40'], ['pct-60'], ['final']])
    // 41% and 42% are too close to draw: what is kept there is told on 40%'s tick, never dropped.
    expect(railHeld(ticks, drawn)).toEqual([['pct-40', 'pct-41', 'pct-42'], ['pct-60'], ['final']])
    // With room for every tick each holds only its own.
    const all = railDrawn(ticks, 3000, RULES.timeline.tick * 16)
    expect(railHeld(ticks, all)).toEqual(all.map(one => [...one.ids]))
    // A third's line stands for none: a point left out just after one is told on the point's tick before the line, as `railDrawn` measures from it.
    const mixed = railTicks([dot('pct-89', 0.895), third('final', 2, 0.9), dot('pct-91', 0.905)])
    const some = railDrawn(mixed, 300, RULES.timeline.tick * 16)
    expect(some.map(one => one.ids)).toEqual([['pct-89'], ['final']])
    const held = railHeld(mixed, some)
    expect(held).toEqual([['pct-89', 'pct-91'], ['final']])
    // Nothing is told twice, and the drawn ticks themselves are not changed.
    expect(new Set(held.flat()).size).toBe(held.flat().length)
    expect(some.map(one => one.ids)).toEqual([['pct-89'], ['final']])
    expect(railHeld([], [])).toEqual([])
  })
})

describe('where a place lands', () => {
  const stops = railStops(railTicks(POINTS))

  it('is on a tick when let go within the snap of it, and where it is otherwise', () => {
    expect(POINT_SNAP).toBe(0.04)
    expect(railSnap(0.58, stops)).toBe(0.6)
    expect(railSnap(0.63, stops)).toBe(0.6)
    expect(railSnap(0.66, stops)).toBe(0.66)
    expect(railSnap(0.21, stops)).toBe(0.2)
    expect(railSnap(0.5, [])).toBe(0.5)
    // Between two that are both near, the nearer.
    expect(railSnap(0.405, [0.39, 0.41])).toBe(0.41)
  })

  it('steps through every stop in order, none skipped and none repeated, and back to the whole smoke', () => {
    const on: (number | null)[] = []
    let at: number | null = null
    for (let i = 0; i < stops.length + 2; i++) { at = railStep(at, stops, 1); on.push(at) }
    expect(on).toEqual([...stops, stops[stops.length - 1], stops[stops.length - 1]])
    const back: (number | null)[] = []
    for (let i = 0; i < stops.length + 1; i++) { at = railStep(at, stops, -1); back.push(at) }
    expect(back).toEqual([...stops.slice(0, -1).reverse(), null, null])
  })

  it('steps from between two stops to the one on that side', () => {
    expect(railStep(0.5, stops, 1)).toBe(0.6)
    expect(railStep(0.5, stops, -1)).toBe(25 / 70)
    expect(railStep(0.1, stops, -1)).toBeNull()
    expect(railStep(0.95, stops, 1)).toBe(0.95)
    // With nothing to step to, a step changes nothing.
    expect([railStep(null, [], 1), railStep(0.3, [], -1)]).toEqual([null, 0.3])
  })

  it('moves a little at a time: five percent, from the light where nothing is in view, never off either end', () => {
    expect(railFine(null, 1)).toBe(0.05)
    expect(railFine(0.5, 1)).toBe(0.55)
    expect(railFine(0.5, -1)).toBe(0.45)
    expect([railFine(0.02, -1), railFine(0.98, 1)]).toEqual([0, 1])
  })

  it('reads the keys as a slider does, mirrored where reading runs from the right', () => {
    expect(railKey('ArrowRight')).toEqual({ step: 1 })
    expect(railKey('ArrowLeft')).toEqual({ step: -1 })
    expect(railKey('ArrowRight', false, true)).toEqual({ step: -1 })
    expect(railKey('ArrowLeft', false, true)).toEqual({ step: 1 })
    expect(railKey('ArrowRight', true)).toEqual({ fine: 1 })
    expect(railKey('ArrowRight', true, true)).toEqual({ fine: -1 })
    expect([railKey('PageUp'), railKey('PageDown')]).toEqual([{ fine: 1 }, { fine: -1 }])
    expect([railKey('Home'), railKey('End')]).toEqual([{ end: 'rest' }, { end: 'last' }])
    for (const other of ['ArrowUp', 'ArrowDown', 'Escape', 'Enter', 'a', 'Tab']) expect(railKey(other)).toBeNull()
  })

  it('takes a key to its place', () => {
    expect(railMoved(null, { step: 1 }, stops)).toBe(0.2)
    expect(railMoved(0.6, { end: 'rest' }, stops)).toBeNull()
    expect(railMoved(null, { end: 'last' }, stops)).toBe(0.9)
    expect(railMoved(0.3, { fine: 1 }, stops)).toBe(0.35)
    expect(railMoved(0.3, { end: 'last' }, [])).toBe(0.3)
  })

  it('says which point is in view: the last to have started, a point inside a third winning from its own place on', () => {
    expect(pointInView(POINTS, 0)?.id).toBe('first')
    expect(pointInView(POINTS, 0.3)?.id).toBe('first')
    expect(pointInView(POINTS, 25 / 70)?.id).toBe('min-25')
    expect(pointInView(POINTS, 0.59)?.id).toBe('min-25')
    expect(pointInView(POINTS, 0.6)?.id).toBe('pct-60')
    expect(pointInView(POINTS, 0.67)?.id).toBe('final')
    expect(pointInView([dot('pct-40', 0.4)], 0.2)).toBeNull()
    expect(pointInView([], 0.5)).toBeNull()
  })

  it('knows a place that is on a tick from one beside it', () => {
    expect([railOn(0.6, 0.6), railOn(0.603, 0.6), railOn(0.62, 0.6)]).toEqual([true, true, false])
  })

  it('rounds the place a burn is told at to its steps, so places near each other share one shape', () => {
    expect(RULES.timeline.burnSteps).toBe(24)
    expect(railBurn(0.5)).toBe(0.5)
    expect(railBurn(0.51)).toBe(0.5)
    expect(railBurn(0.53)).toBeCloseTo(13 / 24, 9)
    expect([railBurn(0), railBurn(1), railBurn(-3), railBurn(7)]).toEqual([0, 1, 0, 1])
    expect(new Set(Array.from({ length: 1001 }, (_, at) => railBurn(at / 1000))).size).toBe(25)
  })
})

describe('when a place is settled', () => {
  const run = (events: readonly TimelineEvent[], from: TimelineState = TIMELINE_REST): TimelineState => events.reduce(timelineNext, from)

  it('is at rest with the whole smoke: no place, no hand, nothing owed', () => {
    expect(TIMELINE_REST).toEqual({ at: null, dragging: false, settled: true })
    expect(TIMELINE_SETTLE).toBe(120)
  })

  it('follows a hand at once and is not settled while it moves', () => {
    const down = run([{ type: 'down', t: 0.3 }])
    expect(down).toEqual({ at: 0.3, dragging: true, settled: false })
    expect(run([{ type: 'move', t: 0.4 }], down)).toEqual({ at: 0.4, dragging: true, settled: false })
  })

  it('is settled when the hand has lain still, and not again until it moves', () => {
    const still = run([{ type: 'down', t: 0.3 }, { type: 'move', t: 0.4 }, { type: 'rest' }])
    expect(still).toEqual({ at: 0.4, dragging: true, settled: true })
    // The same place again, and another rest, change nothing: the very state comes back.
    expect(timelineNext(still, { type: 'rest' })).toBe(still)
    expect(timelineNext(still, { type: 'move', t: 0.4 })).toBe(still)
    expect(timelineNext(still, { type: 'move', t: 0.45 })).toEqual({ at: 0.45, dragging: true, settled: false })
  })

  it('is settled when the hand lets go, where it let go; off the foot end, at rest', () => {
    expect(run([{ type: 'down', t: 0.3 }, { type: 'up', t: 0.6 }])).toEqual({ at: 0.6, dragging: false, settled: true })
    expect(run([{ type: 'down', t: 0.3 }, { type: 'up', t: null }])).toEqual(TIMELINE_REST)
    expect(run([{ type: 'down', t: 0.3 }, { type: 'move', t: 0.5 }, { type: 'cancel' }])).toEqual({ at: 0.5, dragging: false, settled: true })
  })

  it('hears nothing of a hand that is not on the rail', () => {
    for (const event of [{ type: 'move', t: 0.5 }, { type: 'rest' }, { type: 'up', t: 0.5 }, { type: 'cancel' }] as TimelineEvent[]) {
      expect(timelineNext(TIMELINE_REST, event)).toBe(TIMELINE_REST)
    }
  })

  it('goes where it is named at once, settled, and back to rest', () => {
    const there = run([{ type: 'go', t: 0.6 }])
    expect(there).toEqual({ at: 0.6, dragging: false, settled: true })
    expect(timelineNext(there, { type: 'go', t: 0.6 })).toBe(there)
    expect(run([{ type: 'go', t: null }], there)).toEqual(TIMELINE_REST)
    expect(run([{ type: 'go', t: 7 }]).at).toBe(1)
    expect(run([{ type: 'go', t: Number.NaN }]).at).toBeNull()
  })

  it('60 moves in one second settle at most 8 times: only a rest of 120 ms settles', () => {
    // A hand moving every 16 ms never lies still; one that pauses each 125 ms settles once a pause.
    let state = timelineNext(TIMELINE_REST, { type: 'down', t: 0 })
    let settles = 0, last = 0
    for (let ms = 16; ms <= 1000; ms += 16) {
      const pause = Math.floor(ms / 125) !== Math.floor((ms - 16) / 125)
      if (pause && ms - last >= TIMELINE_SETTLE) { const next = timelineNext(state, { type: 'rest' }); if (next.settled && !state.settled) settles++; state = next }
      state = timelineNext(state, { type: 'move', t: ms / 1000 })
      last = pause ? ms : last
    }
    expect(settles).toBeLessThanOrEqual(8)
    expect(Math.floor(1000 / TIMELINE_SETTLE)).toBe(8)
  })
})
