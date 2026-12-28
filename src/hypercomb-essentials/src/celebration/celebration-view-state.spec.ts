import { describe, expect, it } from 'vitest'
import { celebrationFresh, celebrationTarget } from './celebration-view-state.js'

describe('opening', () => {
  it('opens the one selected tile, else the place stood in', () => {
    expect(celebrationTarget(['ada'], ['family'])).toEqual(['family', 'ada'])
    expect(celebrationTarget(['ada', 'tom'], ['family'])).toEqual(['family'])
    expect(celebrationTarget([], [])).toEqual([])
  })

  it('takes a stamped press only while it is the press that just happened', () => {
    expect(celebrationFresh(1_000, 1_500)).toBe(true)
    expect(celebrationFresh(1_000, 60_000)).toBe(false)
    expect(celebrationFresh(undefined, 1_000)).toBe(false)
  })
})
