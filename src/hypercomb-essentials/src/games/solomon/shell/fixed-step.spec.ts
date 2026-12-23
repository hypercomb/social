// The one fixed-step clock: whole steps only, at most five a frame, and a
// restart owes nothing.
import { describe, expect, it } from 'vitest'
import { SIM_DT } from '../engine/constants.js'
import { FixedStep, MAX_STEPS_PER_FRAME } from './fixed-step.js'

describe('the fixed step', () => {
  it('pays out whole steps and carries the rest', () => {
    const clock = new FixedStep()
    let steps = 0
    clock.advance(SIM_DT * 2.5, () => steps++)
    expect(steps).toBe(2)
    clock.advance(SIM_DT * 0.6, () => steps++)
    expect(steps).toBe(3)
  })

  it('never runs more than five steps a frame, and drops the time beyond them', () => {
    const clock = new FixedStep()
    let steps = 0
    clock.advance(1, () => steps++)
    expect(steps).toBe(MAX_STEPS_PER_FRAME)
    clock.advance(SIM_DT * 0.5, () => steps++)
    expect(steps).toBeLessThanOrEqual(MAX_STEPS_PER_FRAME + 1)
  })

  it('refuses a frame that is not a finite forward time, and a restart owes nothing', () => {
    const clock = new FixedStep()
    let steps = 0
    for (const dt of [Number.NaN, -1, 0, Number.POSITIVE_INFINITY]) clock.advance(dt, () => steps++)
    expect(steps).toBe(0)
    clock.advance(SIM_DT * 0.9, () => steps++)
    clock.restart()
    clock.advance(SIM_DT * 0.5, () => steps++)
    expect(steps).toBe(0)
  })
})
