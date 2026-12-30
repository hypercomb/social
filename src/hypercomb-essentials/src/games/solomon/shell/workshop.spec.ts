import { describe, expect, it } from 'vitest'
import { Engine } from '../engine/engine.js'
import { SIM_DT, TILE } from '../engine/constants.js'
import { BRICK, EMPTY, WALL, sanitizeLevel } from '../rooms/room-format.js'
import { fernLoft } from '../rooms/fern-loft.js'
import { Designer } from './designer.js'
import { capture, placeStamp, readStamp } from './stamps.js'

import { stones, trialLevel } from './waystones.js'

const at = (col: number, row: number) => ({ col, row })
const tick = (e: Engine, frames: number) => { for (let n = 0; n < frames; n++) e.update(SIM_DT) }

for (const night of [false, true]) for (const stone of stones) {
  it('clears ' + stone.name + (night ? ' at night' : ' by day') + ' beside a solid community patch', () => {
    const level = trialLevel(stone, night, [{ host: 'example.org', pubkey: 'a'.repeat(64), sig: 'b'.repeat(64),
      stamp: { format: 'solomon:stamp:1', width: 3, height: 3, cells: Array.from({ length: 9 },
        (_, n) => ({ col: n % 3, row: Math.floor(n / 3), tool: 'wall' })) } }])
    expect(level.name).toContain('example.org')
    const e = new Engine(level)
    function walk(x: number, jump = false) {
      const center = () => (e.player.x + e.player.w / 2) / TILE
      const right = x > center()
      e.input.right = right
      e.input.left = !right
      e.input.jump = jump
      for (let n = 0; n < 220 && (right ? center() < x : center() > x); n++) tick(e, 1)
      e.input.right = e.input.left = e.input.jump = false
      tick(e, jump ? 42 : 14)
    }
    if (stone.id === 'tidewater-plot') {
      walk(4.15)
      e.input.down = true
      tick(e, 2)
      e.cast()
      e.input.down = false
    }
    if (stone.id === 'lakeside-plot' || stone.id === 'tidewater-plot') {
      walk(7.15)
      e.cast()
    }
    walk(10.3)
    if (stone.id === 'cliff-plot') {
      walk(6.3, true)
      walk(4.35, true)
      expect(e.doorOpen, JSON.stringify(e.player)).toBe(true)
      walk(10.3)
    }
    walk(14, true)
    walk(16.4)
    expect(e.state, JSON.stringify(e.player)).toBe('won')
  })
}

describe('Fern Loft', () => {
  it('crosses the bridge, finds the boots, jumps three tiles, opens the door and wins by input alone', () => {
    const e = new Engine(fernLoft())
    const walk = (x: number) => {
      e.input.right = true
      for (let n = 0; n < 150 && e.player.x + e.player.w / 2 < x * TILE; n++) tick(e, 1)
      e.input.right = false
      tick(e, 14)
    }
    walk(4.15)
    expect(e.items.filter(i => i.taken).map(i => i.relic)).toEqual(['bridge', 'lantern'])
    e.input.down = true
    tick(e, 2)
    expect(e.cast()).toBe('conjure')
    expect([e.tileAt(5, 10), e.tileAt(6, 10)]).toEqual([BRICK, BRICK])
    e.input.down = false
    walk(7.15)
    expect(e.cast()).toBe('conjure')
    expect(e.tileAt(8, 9)).toBe(EMPTY)
    expect(e.items.find(i => i.relic === 'spring')!.hidden).toBe(false)
    walk(10.3)
    expect(e.items.find(i => i.relic === 'spring')!.taken).toBe(true)
    e.input.jump = true
    walk(14)
    expect(e.doorOpen).toBe(true)
    e.input.jump = false
    tick(e, 10)
    walk(16.4)
    expect(e.state).toBe('won')
  })

  it('only boosts a jump from movable stone and leaves a deep secret buried without the lens', () => {
    const jumpSpeed = (equipped: boolean, col: number) => {
      const level = fernLoft()
      level.player = at(col, 9)
      const e = new Engine(level)
      e.items.find(i => i.relic === 'spring')!.taken = equipped
      tick(e, 3)
      e.input.jump = true
      tick(e, 1)
      return -e.player.vy
    }
    expect(jumpSpeed(true, 10)).toBeGreaterThan(jumpSpeed(false, 10))
    expect(jumpSpeed(true, 7)).toBe(jumpSpeed(false, 7))
    const level = fernLoft()
    level.player = at(7, 9)
    const e = new Engine(level)
    tick(e, 3)
    e.cast()
    expect(e.tileAt(8, 9)).toBe(BRICK)
    expect(e.items.find(i => i.relic === 'spring')!.hidden).toBe(true)
    e.cast()
    expect(e.items.find(i => i.relic === 'spring')!.hidden).toBe(false)
  })

  it('does not extend a cast through a wall, a prize or an occupied cell', () => {
    for (const obstacle of ['wall', 'prize', 'foe']) {
      const l = fernLoft()
      if (obstacle === 'wall') l.tiles[10 * l.cols + 6] = WALL
      if (obstacle === 'prize') l.items.push({ ...at(6, 10), kind: 'key' })
      if (obstacle === 'foe') l.enemies.push({ ...at(6, 10), kind: 'goblin' })
      l.player = at(4, 9)
      const e = new Engine(l)
      e.items.find(i => i.relic === 'bridge')!.taken = true
      tick(e, 3)
      e.input.down = true
      tick(e, 2)
      e.cast()
      expect(e.tileAt(5, 10)).toBe(BRICK)
      expect(e.tileAt(6, 10)).toBe(obstacle === 'wall' ? WALL : EMPTY)
    }
  })

  it('preserves acquired relics in matching snapshots and rejects changed powers', () => {
    const level = fernLoft(), e = new Engine(level)
    e.input.right = true
    tick(e, 24)
    const saved = e.exportState()
    const copy = new Engine(fernLoft())
    expect(copy.restoreState(saved)).toBe(true)
    expect(copy.items.find(i => i.relic === 'bridge')!.taken).toBe(true)
    level.items.find(i => i.relic === 'bridge')!.relic = 'spring'
    expect(new Engine(level).restoreState(saved)).toBe(false)
    expect(sanitizeLevel({ ...level, items: [{ ...at(3, 2), kind: 'key', relic: 'bridge' }] })).toBeNull()
    expect(sanitizeLevel({ ...level, items: [{ ...at(3, 2), kind: 'treasure', relic: 'unknown' }] })).toBeNull()
  })
})

describe('contributed patches', () => {
  it('copies creatures, stone, puzzles and buried relics with transparent holes, then undoes them as one edit', () => {
    const source = new Designer()
    source.setTool('brick'); source.paint(2, 2)
    source.setTool('ghost'); source.paint(3, 2)
    source.setTool('sickle'); source.paint(4, 2)
    source.setTool('barrier'); source.setBarrierNeeds('sickle'); source.paint(2, 3)
    source.setTool('spring'); source.depth = 'deep'; source.paint(4, 3)
    const stamp = readStamp(JSON.stringify(capture(source.level, at(4, 3), at(2, 2))))!
    const d = new Designer()
    d.setTool('jewel'); d.paint(13, 4)
    const before = d.exportJson()
    expect(placeStamp(d, stamp, at(12, 3))).toBe(true)
    const copy = new Designer()
    expect(copy.importJson(d.exportJson())).toBe(true)
    expect(copy.level.items).toMatchObject([
      { kind: 'jewel' }, { gives: 'sickle' }, { needs: 'sickle' },
      { kind: 'treasure', relic: 'spring', hidden: true, deep: true },
    ])
    expect(copy.level.enemies).toEqual([{ ...at(13, 3), kind: 'ghost', dir: 1 }])
    expect(copy.level.tiles[3 * copy.level.cols + 12]).toBe(BRICK)
    expect(d.history('undo')).toBe(true)
    expect(d.exportJson()).toBe(before)
    expect(d.history('redo')).toBe(true)
    expect(d.level.items).toHaveLength(4)
    d.newLevel()
    expect(d.history('undo')).toBe(false)
  })

  it('keeps the value of a rare purse through a single-cell contribution', () => {
    const patch = capture(fernLoft(), at(2, 3), at(2, 3))!
    const d = new Designer()
    expect(placeStamp(d, patch, at(2, 5))).toBe(true)
    expect(d.level.items[0]).toMatchObject({ kind: 'treasure', value: 7500 })
  })

  it('refuses corrupt, oversized, overlapping and protected edits atomically', () => {
    const d = new Designer()
    d.paint(2, 3); d.paint(3, 3)
    const stamp = capture(d.level, at(2, 3), at(3, 3))!
    const before = d.exportJson()
    for (const cell of [at(0, 11), at(17, 11), at(19, 3)]) expect(placeStamp(d, stamp, cell)).toBe(false)
    expect(d.exportJson()).toBe(before)
    for (const tool of ['door', 'player', 'constructor', 'barrier', 'unknown']) {
      expect(readStamp(JSON.stringify({ ...stamp, cells: [{ ...at(0, 0), tool }] }))).toBeNull()
    }
    expect(readStamp(JSON.stringify({ ...stamp, width: 25 }))).toBeNull()
    expect(readStamp(JSON.stringify({ ...stamp, cells: [stamp.cells[0], stamp.cells[0]] }))).toBeNull()
    expect(readStamp('bad')).toBeNull()
  })
})
