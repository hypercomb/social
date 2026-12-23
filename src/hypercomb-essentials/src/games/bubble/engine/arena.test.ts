// games/bubble/engine/arena.test.ts
//
// A TEST ARENA for the engine's specs. Not a test itself: vitest collects only
// *.spec.ts, and the build leaves *.test.ts out of the package.
//
// An arena is an open room: side walls, an open top, a solid floor. A spec
// draws only the rows it cares about, as the 30 cells between the walls (or a
// whole 32-character row), keyed by row number. It is one screen high (26
// rows) unless a spec asks for a tall one (up to 78); the floor is its last row.

import { mazeRoom } from '../rounds/maze-format.js'
import type { MazeDefinition, RoundDefinition } from '../rounds/round-format.js'
import { ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import type { CampaignPlan, LaidRound, PlannedRound, PlannedWorld } from './campaign-plan.js'
import { trapHoldAt } from './campaign-plan.js'
import { TILE } from './constants.js'
import { createMaze } from './maze.js'
import { createPlayer, placePlayerAtStart } from './player.js'
import type { Difficulty, MazeState, PlayerInput, PlayerSlot, PlayerState, RunState, SlotTier, World } from './types.js'
import { IDLE_INPUT } from './types.js'
import { createWorld } from './world.js'

const INNER = ROUND_COLUMNS - 2

export type ArenaRows = Readonly<Record<number, string>>

/** `height` rows of 32 characters (26 unless asked): the drawn rows over an open room. */
export function arenaMap(rows: ArenaRows = {}, height = ROUND_ROWS): string[] {
  const map: string[] = []
  for (let row = 0; row < height; row++) {
    const drawn = rows[row]
    if (drawn !== undefined) {
      if (drawn.length === ROUND_COLUMNS) map.push(drawn)
      else if (drawn.length === INNER) map.push(`#${drawn}#`)
      else throw new Error(`arena row ${row} must be ${INNER} or ${ROUND_COLUMNS} characters, not ${drawn.length}`)
    } else {
      map.push(row === height - 1 ? '#'.repeat(ROUND_COLUMNS) : `#${'.'.repeat(INNER)}#`)
    }
  }
  return map
}

/** A normal round in an arena `height` rows high, the yellow bee's start at
 *  column 4 on the floor unless drawn. */
export function arenaRound(rows: ArenaRows = {}, extra: Partial<RoundDefinition> = {}, height = ROUND_ROWS): RoundDefinition {
  const drawn = { ...rows }
  const hasStart = Object.values(drawn).some(line => line.includes('1'))
  if (!hasStart) {
    const row = height - 2
    const line = drawn[row] ?? '.'.repeat(INNER)
    const inner = line.length === ROUND_COLUMNS ? line.slice(1, -1) : line
    drawn[row] = `${inner.slice(0, 3)}1${inner.slice(4)}`
  }
  return {
    id: 'arena',
    name: 'The arena',
    world: 'meadow',
    kind: 'normal',
    map: arenaMap(drawn, height),
    gather: { col: 15, row: 3 },
    ...extra,
  }
}

export interface Arena {
  readonly world: World
  readonly players: PlayerState[]
}

/** A world made from a round, its bees placed at their starts with every key
 *  up (a bee arriving in a round counts its keys as held until they are
 *  released, so the first press in a spec would not count). No pests are
 *  spawned. It plays at `difficulty`, in `run` (null: a run of its own). */
export function arenaWorld(
  definition: RoundDefinition = arenaRound(), playerCount: 1 | 2 = 1, seed = 1, difficulty: Difficulty = 'normal',
  run: RunState | null = null,
): Arena {
  const players: PlayerState[] = []
  for (let slot = 0; slot < playerCount; slot++) players.push(createPlayer(slot as PlayerSlot))
  const world = createWorld({ index: 0, definition, lap: 1, seed, players, difficulty, ...(run ? { run } : {}) })
  for (const player of players) {
    placePlayerAtStart(world, player)
    player.heldJump = false
    player.heldBlow = false
  }
  return { world, players }
}

/** Controls: only what is named is held. */
export function held(keys: Partial<PlayerInput> = {}): PlayerInput {
  return { ...IDLE_INPUT, ...keys }
}

/** The pixel centre of a cell. */
export function cellCenter(col: number, row: number): { x: number; y: number } {
  return { x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 }
}

/** What an arena maze may change: the maze's own fields, the level, the bees and the seed. */
export type ArenaMazeOptions = Partial<MazeDefinition> & {
  readonly difficulty?: Difficulty
  readonly playerCount?: 1 | 2
  readonly seed?: number
}

/** A hive maze in play from its text rows: a 'maze' room's world (45 s on
 *  the clock unless given), its bees on the start hex. */
export function arenaMaze(map: readonly string[], extra: ArenaMazeOptions = {}): Arena & { readonly maze: MazeState } {
  const { difficulty = 'normal', playerCount = 1, seed = 1, ...fields } = extra
  const definition: MazeDefinition = { id: 'meadow-maze', name: 'The arena maze', world: 'meadow', map, clock: 45, ...fields }
  const arena = arenaWorld(mazeRoom(definition), playerCount, seed, difficulty)
  return { ...arena, maze: createMaze(arena.world) }
}

/** A campaign plan of these worlds, with no roaming bosses and no items. */
export function arenaPlan(...worlds: PlannedWorld[]): CampaignPlan {
  return { worlds, roaming: [], items: [] }
}

/** A plain laying of a plan, drawing nothing: every slot of every world in
 *  order, a fixed slot's own round (a missing one is left out), a tier slot's
 *  round picked in turn from its tier (the seed and lap turn the pick), no
 *  task, wander, bonus or dealt item, the layout's keepsake index, the shop on
 *  a world's last slot, and the trap hold trapHoldAt gives. */
export function arenaLaid(plan: CampaignPlan, seed = 1, lap = 1): readonly LaidRound[] {
  const laid: LaidRound[] = []
  plan.worlds.forEach((world, index) => {
    const layout = world.layout
    for (let slot = 1; slot <= layout.slots; slot++) {
      const tier: SlotTier | 'fixed' = layout.fixed.includes(slot) ? 'fixed' : layout.hard.includes(slot) ? 'hard' : 'easy'
      const pool: readonly PlannedRound[] = tier === 'fixed' ? [] : tier === 'hard' ? world.hard : world.easy
      const round = tier === 'fixed' ? world.fixed[slot] : pool[(((slot + seed + lap - 3) % pool.length) + pool.length) % pool.length]
      if (!round) continue
      laid.push({
        definition: round.definition,
        sig: round.sig,
        world: index,
        slot,
        tier,
        task: null,
        wander: null,
        bonus: null,
        keepsake: layout.keepsakes ? layout.keepsakes.indexOf(slot) : -1,
        shop: slot === layout.slots ? world.offers : [],
        trapHold: trapHoldAt(index, slot, layout),
        passive: null,
        compass: null,
        reed: null,
      })
    }
  })
  return laid
}
