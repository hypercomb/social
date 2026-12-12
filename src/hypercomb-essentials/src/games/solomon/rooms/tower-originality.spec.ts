// games/solomon/rooms/tower-originality.spec.ts
//
// No Tower room repeats a layout. The stone inside a room's border (14 by
// 10 cells) is measured against every 14 by 10 window of every map the game
// carried before the Tower (rooms/legacy-maps.test.ts), against every other
// Tower room, and against each of those turned left to right. Two layouts
// match when they share most of their stone: the stone cells both hold, over
// the stone cells either holds (D32 as the integrator settled it, I1). Open
// cells are not counted, because every sparse room shares most of its open
// air with every other. Every room is measured, however little stone it
// holds: a few stones copied still repeat a layout, and a room with no stone
// inside shares none. The old maps include every layout the classic rooms
// ever had in git history, not only today's.

import { describe, expect, it } from 'vitest'
import { BUILT_IN_ROWS } from '../parts/built-ins.js'
import { readMember, type FoeMember } from '../parts/content-members.js'
import { TOWER_ROOM_MEANING } from '../parts/content-words.js'
import { LEGACY_MAPS } from './legacy-maps.test.js'
import { packRows } from './pack-rows.test.js'
import { EMPTY } from './room-format.js'
import { readTowerRoom, type TowerAdmitted } from './tower-format.js'

/** The inside of a Tower room. */
const INSIDE_COLS = 14
const INSIDE_ROWS = 10
/** Shared stone at or above this share is a repeated layout. */
const LAYOUT_MATCH = 0.7
/** The classic-room layouts git history holds beyond today's (55 when the fixture was written). */
const HISTORY_MAPS_LEAST = 50

/** Rows of a layout: true where stone stands. */
type Layout = readonly (readonly boolean[])[]

const layoutOf = (rows: readonly string[]): Layout => rows.map(row => [...row].map(char => char !== '.'))
const turned = (layout: Layout): Layout => layout.map(row => [...row].reverse())
const crop = (layout: Layout, col: number, row: number): Layout =>
  layout.slice(row, row + INSIDE_ROWS).map(line => line.slice(col, col + INSIDE_COLS))
const stoneOf = (layout: Layout): number => layout.reduce((sum, row) => sum + row.filter(Boolean).length, 0)

/** The share of stone two insides hold in common. */
function sharedStone(a: Layout, b: Layout): number {
  let both = 0
  let either = 0
  for (let row = 0; row < INSIDE_ROWS; row++) {
    for (let col = 0; col < INSIDE_COLS; col++) {
      if (a[row]![col] && b[row]![col]) both++
      if (a[row]![col] || b[row]![col]) either++
    }
  }
  return either === 0 ? 0 : both / either
}

/** Every inside-sized window of a map, each also turned left to right. */
function windowsOf(layout: Layout): Layout[] {
  const windows: Layout[] = []
  for (let row = 0; row + INSIDE_ROWS <= layout.length; row++) {
    for (let col = 0; col + INSIDE_COLS <= (layout[0]?.length ?? 0); col++) {
      const window = crop(layout, col, row)
      windows.push(window, turned(window))
    }
  }
  return windows
}

/** The closest a room's inside comes to any window of the given maps. */
function closest(inside: Layout, maps: readonly { id: string; layout: Layout }[]): { share: number; id: string } {
  let best = { share: 0, id: '' }
  for (const map of maps) {
    for (const window of windowsOf(map.layout)) {
      const share = sharedStone(inside, window)
      if (share > best.share) best = { share, id: map.id }
    }
  }
  return best
}

type Room = { readonly id: string; readonly layout: Layout }

/** Every way a room repeats an old map or another Tower room, in words. */
function repeatsOf(room: Room, legacy: readonly Room[], tower: readonly Room[]): string[] {
  const repeats: string[] = []
  const old = closest(room.layout, legacy)
  if (old.share >= LAYOUT_MATCH) repeats.push(`${room.id} repeats ${old.id} (${Math.round(old.share * 100)}% of its stone)`)
  for (const other of tower) {
    if (other.id === room.id) continue
    const share = Math.max(sharedStone(room.layout, other.layout), sharedStone(room.layout, turned(other.layout)))
    if (share >= LAYOUT_MATCH) repeats.push(`${room.id} repeats ${other.id} (${Math.round(share * 100)}% of its stone)`)
  }
  return repeats
}

const LEGACY = LEGACY_MAPS.map(map => ({ id: map.id, layout: layoutOf(map.rows) }))

const foes = new Map<string, FoeMember>()
const rows = packRows()
for (const text of [...BUILT_IN_ROWS, ...rows.map(row => row.text)]) {
  const reading = readMember(text)
  if (reading.ok && reading.meaning === 'solomon:foe') foes.set((reading.value as FoeMember).id, reading.value as FoeMember)
}
const ADMITTED: TowerAdmitted = { foe: id => foes.get(id) ?? null, item: () => null }
const TOWER: Room[] = []
for (const row of rows) {
  if (!row.text.startsWith(`${TOWER_ROOM_MEANING} `)) continue
  const reading = readTowerRoom(row.text, ADMITTED)
  if (!reading.ok) continue
  const { level, id } = reading.room
  const grid: boolean[][] = []
  for (let r = 0; r < level.rows; r++) grid.push(Array.from({ length: level.cols }, (_, c) => level.tiles[r * level.cols + c] !== EMPTY))
  TOWER.push({ id, layout: crop(grid, 1, 1) })
}

describe('the Tower rooms repeat no layout', () => {
  it('measures a copied or turned crop of an old map as a repeat, and leaves a bare room alone', () => {
    const old = LEGACY.find(map => map.id === 'classic-03')!
    const copied = crop(old.layout, 6, 2)
    expect(closest(copied, LEGACY)).toEqual({ share: 1, id: 'classic-03' })
    expect(closest(turned(copied), LEGACY).share).toBe(1)
    // One stone moved in eight still repeats the layout.
    const nudged = copied.map((row, r) => row.map((stone, c) => (r === 0 && c < 2 ? !stone : stone)))
    expect(closest(nudged, LEGACY).share).toBeGreaterThanOrEqual(LAYOUT_MATCH)
  })

  it('measures a near-bare copy too, and a room with no stone as no repeat', () => {
    const sparse = Array.from({ length: INSIDE_ROWS }, (_, row) => Array.from({ length: INSIDE_COLS }, (_, col) => row === 6 && col >= 4 && col < 7))
    expect(stoneOf(sparse)).toBe(3)
    const bare = { id: 'bare', layout: sparse }
    expect(repeatsOf({ id: 'copy', layout: sparse }, [bare], [])).toEqual(['copy repeats bare (100% of its stone)'])
    expect(repeatsOf({ id: 'turned', layout: turned(sparse) }, [], [bare])).toEqual(['turned repeats bare (100% of its stone)'])
    const empty = sparse.map(row => row.map(() => false))
    expect(repeatsOf({ id: 'empty', layout: empty }, [bare, ...LEGACY], [bare])).toEqual([])
  })

  it('measures a layout the classic rooms had only in git history as a repeat', () => {
    const history = LEGACY.filter(map => map.id.startsWith('history-'))
    expect(history.length).toBeGreaterThanOrEqual(HISTORY_MAPS_LEAST)
    const today = LEGACY.filter(map => !map.id.startsWith('history-'))
    // A crop of each old layout is found, and for some of them only the history holds it.
    let onlyInHistory = 0
    for (const map of history) {
      const copied = crop(map.layout, 1, 1)
      expect(closest(copied, LEGACY).share, map.id).toBe(1)
      if (closest(copied, today).share < LAYOUT_MATCH) onlyInHistory++
    }
    expect(onlyInHistory).toBeGreaterThan(0)
  })

  it('finds the old rooms themselves apart from each other', () => {
    // Calibration: the labyrinth rooms were each drawn on their own; none comes near the line.
    for (const map of LEGACY.filter(map => map.id.startsWith('labyrinth-'))) {
      const inside = crop(map.layout, 1, 1)
      const others = LEGACY.filter(other => other.id !== map.id)
      expect(closest(inside, others).share, map.id).toBeLessThan(LAYOUT_MATCH)
    }
  })

  it('no Tower room shares most of its stone with an old map, another Tower room, or either turned', () => {
    expect(TOWER.length).toBeGreaterThanOrEqual(2)
    const repeats = TOWER.flatMap(room => repeatsOf(room, LEGACY, TOWER))
    expect(repeats).toEqual([])
  })
})
