// games/solomon/rooms/tower-rooms.spec.ts
//
// Every Tower room every pack ships, read from the packs' own sources: each
// reads strictly and is its own canonical text, keeps every rule its role
// holds it to, carries a route that proves it on the real engine, starts
// fair (no foe or rift beside the hero, and standing still for two seconds
// with the foes moving costs no life) and, for a room with a door, still
// clears with its foes held still where they stand. The route with the foes
// moving is reported, never asserted. Every id is its own.
//
// HEX_SOLVE=1 re-solves every room and writes the new route back into its
// pack's source, in place (an authoring run; the integrator reviews it).

import { env } from 'node:process'
import { describe, expect, it } from 'vitest'
import { readMember, type FoeMember, type ItemMember } from '../parts/content-members.js'
import { BUILT_IN_ROWS } from '../parts/built-ins.js'
import { TOWER_ROOM_MEANING } from '../parts/content-words.js'
import { routeClearance, liveReplay, safeStart, spawnDistance } from './fairness.test.js'
import { packRows, rowsOfSource, replaceRows, writeRows, type PackRow } from './pack-rows.test.js'
import { TOWER_PROOF_RULES, checkRoute } from './route-check.js'
import { solveTowerRoom } from './solver.test.js'
import { canonicalTowerRoom, explainTowerRoom, readTowerRoom, type TowerAdmitted, type TowerRoom } from './tower-format.js'

/** A re-solve may take long on a busy machine. */
const SOLVE_SPEC_TIMEOUT = 3_600_000
/** Roles whose route ends at a door (the landing and the vault end elsewhere; a boss room is proven with its boss down). */
const DOOR_ROLES: ReadonlySet<TowerRoom['role']> = new Set(['opener', 'pool', 'showcase'])

const rows = packRows()
const foes = new Map<string, FoeMember>()
const items = new Map<string, ItemMember>()
for (const text of [...BUILT_IN_ROWS, ...rows.map(row => row.text)]) {
  const reading = readMember(text)
  if (!reading.ok) continue
  if (reading.meaning === 'solomon:foe') foes.set((reading.value as FoeMember).id, reading.value as FoeMember)
  if (reading.meaning === 'solomon:item') items.set((reading.value as ItemMember).id, reading.value as ItemMember)
}
const ADMITTED: TowerAdmitted = { foe: id => foes.get(id) ?? null, item: id => items.get(id) ?? null }
const roomRows = rows.filter(row => row.text.startsWith(`${TOWER_ROOM_MEANING} `))
const where = (row: PackRow): string => `${row.pack} ${row.array}[${row.index}]`

describe('the Tower rooms the packs ship', () => {
  it('reads the pack sources as they are written', () => {
    const source = "export const A_ROWS: readonly string[] = [\n  'one\\nline',\n  `two`,\n]\nconst hidden = ['x']\n"
    const found = rowsOfSource('test', 'a.rows.ts', source)
    expect(found.map(row => row.text)).toEqual(['one\nline', 'two'])
    expect(replaceRows(source, [{ row: found[1]!, text: "it's\n" }])).toBe("export const A_ROWS: readonly string[] = [\n  'one\\nline',\n  'it\\'s\\n',\n]\nconst hidden = ['x']\n")
    expect(() => rowsOfSource('test', 'b.rows.ts', 'export const B = [`${1}`]\n')).toThrow('is not a plain string literal')
  })

  it('every room reads strictly, is its own canonical text, and keeps its rules', () => {
    const problems: string[] = []
    for (const row of roomRows) {
      const reading = readTowerRoom(row.text, ADMITTED)
      if (!reading.ok) { problems.push(`${where(row)}: ${explainTowerRoom(row.text, ADMITTED).join('; ')}`); continue }
      if (canonicalTowerRoom(reading.room) !== row.text) problems.push(`${where(row)}: not its own canonical text`)
    }
    expect(problems).toEqual([])
  })

  it('every id is its own', () => {
    // The Tower pack ships its landing and its Vault at the least.
    expect(roomRows.length).toBeGreaterThanOrEqual(2)
    const ids = roomRows.map(row => row.text.split('\n')[1])
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([])
  })

  it('every room carries a route that proves it, and starts fair', () => {
    const problems: string[] = []
    for (const row of roomRows) {
      const reading = readTowerRoom(row.text, ADMITTED)
      if (!reading.ok) continue
      const room = reading.room
      const check = checkRoute(room)
      if (!check.ok) problems.push(`${where(row)} ${room.id}: ${check.why}`)
      for (const near of spawnDistance(room.level)) problems.push(`${where(row)} ${room.id}: ${near}`)
      if ((room.level.enemies.length || room.level.mirrors.length) && !safeStart(room.level, TOWER_PROOF_RULES)) {
        problems.push(`${where(row)} ${room.id}: standing still at the start costs a life`)
      }
      if (!DOOR_ROLES.has(room.role) || !check.ok) continue
      const still = routeClearance(room.level, room.route, TOWER_PROOF_RULES)
      if (!still.won || still.lifeLost) problems.push(`${where(row)} ${room.id}: the route does not clear with the foes held still`)
      const live = liveReplay(room.level, room.route, TOWER_PROOF_RULES)
      console.info(`${room.id}: with the foes moving the route ${live.won ? 'still wins' : live.lifeLost ? 'loses a life' : 'does not win'}`)
    }
    expect(problems).toEqual([])
  })

  it.runIf(env.HEX_SOLVE === '1')('re-solves every room and writes its route back', () => {
    const replacements: { row: PackRow; text: string }[] = []
    const unproven: string[] = []
    for (const row of roomRows) {
      const reading = readTowerRoom(row.text, ADMITTED)
      if (!reading.ok) { unproven.push(`${where(row)}: refused`); continue }
      const solution = solveTowerRoom(reading.room, { now: () => performance.now() })
      if (!solution.ok) { unproven.push(`${where(row)} ${reading.room.id}: ${solution.unproven}`); continue }
      const text = canonicalTowerRoom({ ...reading.room, route: solution.route })
      if (text !== row.text) replacements.push({ row, text })
    }
    writeRows(replacements)
    console.info(`re-solved ${roomRows.length} rooms: ${replacements.length} rewritten, ${unproven.length} unproven`)
    expect(unproven).toEqual([])
  }, SOLVE_SPEC_TIMEOUT)
})
