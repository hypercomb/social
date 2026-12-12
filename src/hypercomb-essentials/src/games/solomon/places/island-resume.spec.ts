// An old island save may stand where a newer way in now sits. It resumes
// beside that way in and can walk off; anywhere else it restores exactly.
import { describe, expect, it } from 'vitest'
import { RpgOverworld, WORLD_COLS, WORLD_ROWS, WORLD_START, type WorldHooks } from './rpg-overworld.js'

const NEW_WAYS: readonly (readonly [id: string, x: number, y: number])[] = [
  ['hexwright-tower', 77.5, 112.5],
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

  it('a save anywhere else restores exactly as before, even pressed against an older way in', () => {
    const model = island([])
    const nearNewWay = (x: number, y: number): boolean => NEW_WAYS.some(([, wx, wy]) => Math.hypot(x - wx, y - wy) < CLEARANCE)
      || (Math.abs(x - 71) < CLEARANCE && Math.abs(y - 72) < CLEARANCE)
    let open = 0, pressed = 0
    for (let y = 0.25; y < WORLD_ROWS; y += 1) for (let x = 0.25; x < WORLD_COLS; x += 1) {
      if (nearNewWay(x, y)) continue
      model.restoreState(save(x, y))
      const kept = model.player.x === x && model.player.y === y
      const atStart = model.player.x === WORLD_START.x && model.player.y === WORLD_START.y
      expect(kept || atStart, `${x},${y}`).toBe(true)
      if (kept && model.walkable(x, y)) open++
      else if (kept) pressed++
    }
    expect(open).toBeGreaterThan(500)
    // Standing pressed against an older portal was always restored as it was.
    expect(pressed).toBeGreaterThan(0)
  })
})
