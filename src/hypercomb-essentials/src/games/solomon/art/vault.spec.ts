import { describe, expect, it } from 'vitest'
import { rimRuns } from './vault.js'

function edges(...rows: string[]) {
  const runs: unknown[][] = []
  rimRuns(Uint8Array.from(rows.join(''), Number), rows[0].length, rows.length,
    (...run) => runs.push(run))
  return runs
}

describe('continuous stone rims', () => {
  it('draws a whole perimeter with four unbroken faces', () => {
    expect(edges('111111', '100001', '100001', '111111')).toEqual([
      ['x', 1, 5, 1, -1], ['x', 1, 5, 3, 1],
      ['y', 1, 3, 1, -1], ['y', 1, 3, 5, 1],
    ])
  })
  it('leaves a doorway open and returns along its sides', () => {
    expect(edges('00000', '11011')).toEqual([
      ['x', 0, 2, 1, 1], ['x', 3, 5, 1, 1],
      ['y', 1, 2, 2, -1], ['y', 1, 2, 3, 1],
    ])
  })
  it('never outlines internal seams', () => {
    expect(edges('1111', '1111')).toEqual([])
  })
})
