// games/solomon/rooms/route-check.spec.ts
//
// The route a room text carries is its proof, replayed on the real engine:
// a door room takes the key, then the door, inside its band; a boss room is
// replayed with its boss down; a landing reaches its way out before its
// stair; the vault touches enough glint spots before its exit, in time. Any other
// route is refused, in words.

import { describe, expect, it } from 'vitest'
import { tidyTowerRoom, type TowerAdmitted, type TowerRoom } from './tower-format.js'
import {
  ROUTE_BANDS, TOWER_PROOF_RULES, VAULT_PROOF_GLINTS, VAULT_ROUTE_SPOTS, checkRoute, replayRoute, routeShare, routeTickLimit, routeWorld,
  towerRouteWorld,
} from './route-check.js'
import { VAULT_GLINT_SPOTS, VAULT_SPOTS_LIT } from './validate-room.js'

const ADMITTED: TowerAdmitted = { foe: () => null, item: () => null }

function room(draft: string): TowerRoom {
  const reading = tidyTowerRoom(draft, ADMITTED)
  if (!reading.ok) throw new Error(`the fixture is refused: ${reading.code} at line ${reading.line}`)
  return reading.room
}

const header = (role: string, extra = ''): string =>
  `solomon:tower-room 1\nid route-${role}\nname A ${role} room\nworld cellar\nrole ${role}\n${extra}`

const DOOR = room(`${header('pool', 'tier a\nrank 2\n')}candle 9000
look cellar
danger none
glyph 1 vault-door
glyph 2 keepsake
map
################
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
#.....:........#
#P...K.......D.1
################
finds
................
................
................
................
................
................
................
................
................
......2.........
................
................
route
4 0
400 2
end
`)

const LANDING = room(`${header('landing')}candle 6000
look kiln
danger none
glyph 1 exit
glyph 2 plinth
glyph 3 trader
glyph 4 lectern
map
################
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
#P.1.2.2.2.34.D#
################
route
4 0
400 2
end
`)

const VAULT = room(`${header('vault')}candle 3000
look tide
danger none
glyph 1 glint
glyph 2 vault-exit
map
################
#D.............#
#.11.$$........#
#..............#
#..............#
#..............#
#..............#
#..............#
#1.............#
#1.............#
#P1111111111112#
################
route
1 8
60 0
400 2
end
`)

const BOSS = room(`${header('boss')}candle 10000
look cellar
danger roots
boss taproot 8
glyph 0 root-bud
glyph 1 boss
glyph 2 key-spawn
glyph 3 stand
map
################
#..............#
#..............#
#..............#
#..............#
#..............#
#...0..........#
#..............#
#..........R...#
#.......1......#
#P....3...2..D.#
################
route
4 0
400 2
end
`)

describe('the route check', () => {
  it('proves a door room: the key, then the door, inside its band', () => {
    const check = checkRoute(DOOR)
    expect(check.ok).toBe(true)
    if (check.ok) expect(check.ticks).toBeLessThan(routeTickLimit(DOOR))
    expect(routeShare(DOOR)).toBe(ROUTE_BANDS.a)
  })

  it('refuses a route that never reaches the door, one that runs past its band, and a room with none', () => {
    expect(checkRoute({ ...DOOR, route: [[4, 0], [400, 1]] })).toEqual({ ok: false, why: 'the route ends after 404 steps without reaching the door' })
    const opener = { ...DOOR, role: 'opener' as const, tier: null, rank: null, candle: 2000 }
    expect(routeTickLimit(opener)).toBe(300)
    const slow = { ...opener, route: [[4, 0], [120, 1], [400, 2]] as const }
    // An opener carries no keepsake and no vault door; its marks are stripped for this case.
    const marks = { ...DOOR.level.tower!.marks, keepsake: null, vaultDoor: null }
    const level = { ...DOOR.level, items: DOOR.level.items.filter(item => !item.deep), tower: { ...DOOR.level.tower!, marks } }
    const check = checkRoute({ ...slow, level })
    expect(check.ok).toBe(false)
    if (!check.ok) expect(check.why).toMatch(/^the route takes \d+ steps, past its band's 300$/)
    expect(checkRoute({ ...DOOR, route: [] })).toEqual({ ok: false, why: 'the room has no route: it is unproven' })
  })

  it('refuses a route that loses a life', () => {
    const check = checkRoute({ ...DOOR, route: [[6000, 0]] })
    expect(check).toEqual({ ok: false, why: `the hero loses a life after ${9000 / 100 * 60} steps` })
  })

  it('refuses a room that breaks a rule before it replays anything', () => {
    const marks = { ...DOOR.level.tower!.marks, keepsake: null }
    const check = checkRoute({ ...DOOR, level: { ...DOOR.level, tower: { ...DOOR.level.tower!, marks } } })
    expect(check.ok).toBe(false)
    if (!check.ok) expect(check.why).toMatch(/^rule 13: a pool room has 1 keepsake marks, not 0/)
  })

  it('replays a boss room with its boss down: its key waits until then', () => {
    expect(checkRoute(BOSS)).toEqual({ ok: true, ticks: expect.any(Number) })
    // In the room as it stands, the key is hidden and the door stays shut.
    const standing = replayRoute(routeWorld(BOSS.level, TOWER_PROOF_RULES), BOSS.route)
    expect(standing.won).toBe(false)
    expect(standing.keyTick).toBe(-1)
    expect(towerRouteWorld(BOSS).items.find(item => item.kind === 'key')!.hidden).toBe(false)
    expect(towerRouteWorld(BOSS).items.find(item => item.kind === 'princess')!.hidden).toBe(true)
  })

  it('proves a landing reaches its way out before its stair', () => {
    expect(checkRoute(LANDING).ok).toBe(true)
    // The way out moved up onto a ledge the walk never climbs to.
    const marks = { ...LANDING.level.tower!.marks, exit: { col: 2, row: 5 } }
    const tiles = LANDING.level.tiles.map((tile, index) => (index === 6 * 16 + 2 ? 1 : tile))
    const beyond = { ...LANDING, level: { ...LANDING.level, tiles, tower: { ...LANDING.level.tower!, marks } } }
    expect(checkRoute(beyond)).toEqual({ ok: false, why: 'the route climbs the stair without reaching the way out' })
  })

  it('proves the vault touches enough glint spots that any lit ten hold its glints, then reaches its exit, in time', () => {
    expect(VAULT.level.tower!.marks.glints).toHaveLength(VAULT_GLINT_SPOTS)
    expect(VAULT_ROUTE_SPOTS).toBe(VAULT_GLINT_SPOTS - VAULT_SPOTS_LIT + VAULT_PROOF_GLINTS)
    expect(checkRoute(VAULT)).toEqual({ ok: true, ticks: 285 })
    const stops = checkRoute({ ...VAULT, route: [[1, 8], [60, 0], [20, 2]] })
    expect(stops).toEqual({ ok: false, why: 'the route never reaches the vault exit' })
    // Walking the floor touches 12 spots: the 4 it misses could all be lit,
    // leaving fewer than the proof's glints on the route.
    const walk = checkRoute({ ...VAULT, route: [[4, 0], [400, 2]] })
    expect(walk).toEqual({ ok: false, why: `the route touches 12 glint spots before the exit, not ${VAULT_ROUTE_SPOTS}` })
    // A route past its 25 seconds fails, however many spots it touches.
    const slow = checkRoute({ ...VAULT, route: [[1, 8], [1500, 0], [400, 2]] })
    expect(slow.ok).toBe(false)
  })

  it('proves every route under the Tower rules, the tide held still', () => {
    expect(TOWER_PROOF_RULES).toEqual({ foeRules: 'tower', headBump: 'lift', tidePinned: true })
    expect(towerRouteWorld(VAULT).rules.candleOut).toBe('leave')
    expect(towerRouteWorld(DOOR).rules).toMatchObject(TOWER_PROOF_RULES)
    expect(towerRouteWorld(DOOR).enemies).toEqual([])
  })
})
