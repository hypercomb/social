// games/solomon/rooms/reach.spec.ts
//
// The cheap reach check: what a jump covers, what the wand opens, and that it
// never refuses a room the solver can clear.

import { describe, expect, it } from 'vitest'
import { fromAscii } from './room-format.js'
import { reachOf } from './reach.test.js'

describe('reachOf', () => {
  it('walks a flat floor to the key and the door', () => {
    const reach = reachOf(fromAscii('flat', ['##########', '#........#', '#P..K...D#', '##########']))
    expect(reach.key).toBe(true)
    expect(reach.door).toBe(true)
  })

  it('jumps two rows but not three; laying stones climbs any height', () => {
    const two = fromAscii('two', ['#########', '#.......#', '#.....KD#', '#....####', '#P...####', '#########'])
    expect(reachOf(two).key).toBe(true)
    const three = fromAscii('three', ['#########', '#.......#', '#.....KD#', '#....####', '#....####', '#P...####', '#########'])
    expect(reachOf(three).key).toBe(false)
    expect(reachOf(three, { lay: true }).key).toBe(true)
  })

  it('needs the wand to lift a brick a key is sealed in', () => {
    const sealed = fromAscii('sealed', ['########', '#......#', '#P..B.D#', '########'], { hidden: [{ col: 4, row: 2, kind: 'key' }] })
    expect(reachOf(sealed).key).toBe(false)
    expect(reachOf(sealed, { lift: true }).key).toBe(true)
  })

  it('never reaches past permanent stone', () => {
    const shut = fromAscii('shut', ['#########', '#..#....#', '#P.#.K.D#', '#########'])
    const reach = reachOf(shut, { lay: true, lift: true })
    expect(reach.key).toBe(false)
    expect(reach.door).toBe(false)
  })
})
