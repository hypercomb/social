// A save may stand where a way in now sits, a newer one or one that has opened
// since. It resumes beside that way in and can walk off; on open ground it
// restores exactly.
import { describe, expect, it } from 'vitest'
import { RpgOverworld, WORLD_COLS, WORLD_ROWS, WORLD_START, type WorldHooks } from './rpg-overworld.js'

const NEW_WAYS: readonly (readonly [id: string, x: number, y: number])[] = [
  ['solomons-kingdom-tower', 77.5, 112.5],
  ['chart-door', 77, 64.45],
  ['spine-stair', 120.5, 49.5],
]
/** How far a resume may move the traveller, in cells. */
const CLEARANCE = 3

function island(entered: string[]): RpgOverworld {
  const hooks: WorldHooks = { has: () => false, grantRelic: () => undefined, seat: () => true, onEntrance: id => entered.push(id), gain: () => undefined }
  return new RpgOverworld(hooks)
}
const save = (x: number, y: number): unknown => ({ version: 2, player: { x, y, facing: 'down' }, met: [], solved: [], journal: [], filledSockets: [], wand: [], opened: [] })

describe('resuming an island save', () => {
  for (const [id, x, y] of NEW_WAYS) {
    it(`a save standing on ${id} resumes beside it and can walk away`, () => {
      const entered: string[] = []
      const model = island(entered)
      expect(model.encounters.some(place => place.id === id)).toBe(true)
      model.restoreState(save(x, y))
      const { x: px, y: py } = model.player
      expect(px === WORLD_START.x && py === WORLD_START.y).toBe(false)
      expect(Math.hypot(px - x, py - y)).toBeGreaterThan(0)
      expect(Math.abs(px - x)).toBeLessThanOrEqual(CLEARANCE + 1)
      expect(Math.abs(py - y)).toBeLessThanOrEqual(CLEARANCE + 1)
      expect(model.walkable(px, py)).toBe(true)
      // Every direction is tried; at least one moves the traveller, and none enters anything.
      let moved = false
      for (const input of [{ left: true }, { right: true }, { up: true }, { down: true }]) {
        const from = { ...model.player }
        for (let i = 0; i < 10; i++) model.update(1 / 60, input)
        if (Math.hypot(model.player.x - from.x, model.player.y - from.y) > 0.1) moved = true
        Object.assign(model.player, from)
      }
      expect(moved).toBe(true)
      expect(entered).toEqual([])
    })
  }

  it('a save on open ground restores exactly, and one pressed against an older way in resumes clear of it', () => {
    const model = island([])
    const nearNewWay = (x: number, y: number): boolean => NEW_WAYS.some(([, wx, wy]) => Math.hypot(x - wx, y - wy) < CLEARANCE)
      || (Math.abs(x - 71) < CLEARANCE && Math.abs(y - 72) < CLEARANCE)
    let open = 0, cleared = 0
    for (let y = 0.25; y < WORLD_ROWS; y += 1) for (let x = 0.25; x < WORLD_COLS; x += 1) {
      if (nearNewWay(x, y)) continue
      model.restoreState(save(x, y))
      const kept = model.player.x === x && model.player.y === y
      const atStart = model.player.x === WORLD_START.x && model.player.y === WORLD_START.y
      // Kept exactly where, and only where, a traveller can walk.
      expect(kept, `${x},${y}`).toBe(model.walkable(x, y))
      if (kept) { open++; continue }
      if (atStart) continue
      cleared++
      expect(model.walkable(model.player.x, model.player.y), `${x},${y}`).toBe(true)
      expect(Math.abs(model.player.x - x), `${x},${y}`).toBeLessThanOrEqual(CLEARANCE + 1)
      expect(Math.abs(model.player.y - y), `${x},${y}`).toBeLessThanOrEqual(CLEARANCE + 1)
    }
    expect(open).toBeGreaterThan(500)
    expect(cleared).toBeGreaterThan(0)
  })
})
