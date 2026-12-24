import { describe, expect, it } from 'vitest'
import { spend, whole, type Spread } from './spread.js'

function* sum(of: number): Spread<number> {
  let all = 0
  for (let i = 1; i <= of; i++) { all += i; yield }
  return all
}

describe('work spread over frames', () => {
  it('is the same done whole', () => { expect(whole(sum(100))).toBe(5050) })

  it('is put down when its time is up, and never without a step done', () => {
    let clock = 0
    const work = sum(5), tick = (): number => clock++
    // Each step takes one of these.
    expect(spend(work, 2, tick)).toBeNull()
    expect(spend(work, 0, tick)).toBeNull()
    expect(spend(work, 100, tick)).toEqual({ made: 15 })
  })
})
