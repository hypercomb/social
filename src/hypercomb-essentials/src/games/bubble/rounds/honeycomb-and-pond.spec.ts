// games/bubble/rounds/honeycomb-and-pond.spec.ts
//
// THE HONEYCOMB AND THE POND, PLAYED. validateRound reads a map by rules of
// thumb; these checks put the engine's own bee and bubbles into every round
// of the two worlds (played.test.ts), so a later edit to a map cannot leave a
// place no bee can get to or climb back out of, a pest or a honey drop out of
// reach, or a bubble that stops where nobody can pop it. Every honeycomb
// bubble floats to the gathering point. The pond's currents hold some bubbles
// away from it on purpose (round the island, at the foot of the falls), so a
// pond bubble passes when it gathers or comes within a bee's reach. The
// brief's rules that validateRound leaves out are pinned too, and so is where
// the tall round, the trampolines, the giant hornets and the wind are, that
// the honeycomb's honey floods find their way down to the floor, and that
// pond-5's climb off its bottom screen needs no spring.
// One world: `npx vitest run hypercomb-essentials/src/games/bubble/rounds/honeycomb-and-pond.spec.ts -t pond`

import { describe, expect, it } from 'vitest'
import { STEP, TILE } from '../engine/constants.js'
import { startFlood, updateFloods } from '../engine/projectiles.js'
import { startChain } from '../engine/world.js'
import { HONEYCOMB_ROUNDS } from './honeycomb.js'
import { checkPlayed, pestsBesideAStart, playedWorld, unhungSpiders } from './played.test.js'
import { POND_BONUS_ROOMS, POND_ROUNDS } from './pond.js'
import type { Facing, GridPoint, RoundDefinition, WorldId } from './round-format.js'
import { ROUND_ROWS, floorGaps, floorRowOf, parseRound, validateRound } from './round-format.js'
import { worldOf } from './worlds.js'

interface WorldCase {
  readonly world: WorldId
  readonly rounds: readonly RoundDefinition[]
  readonly bonus: readonly RoundDefinition[]
  readonly bubbles: 'gathers' | 'reach'
  /** The round that climbs three screens, if the world has one. */
  readonly tall: string | null
  /** The rounds a trampoline opens a route in. */
  readonly trampolines: readonly string[]
  /** The late rounds a giant hornet raids, one each. */
  readonly giantHornets: readonly string[]
  /** The rounds with weather, and which. */
  readonly weather: Readonly<Record<string, RoundDefinition['weather']>>
}

const CASES: readonly WorldCase[] = [
  {
    world: 'honeycomb', rounds: HONEYCOMB_ROUNDS, bonus: [], bubbles: 'gathers',
    tall: null, trampolines: ['honeycomb-3', 'honeycomb-5'], giantHornets: ['honeycomb-4', 'honeycomb-5'], weather: {},
  },
  {
    world: 'pond', rounds: POND_ROUNDS, bonus: POND_BONUS_ROOMS, bubbles: 'reach',
    tall: 'pond-5', trampolines: ['pond-2', 'pond-5'], giantHornets: ['pond-5'], weather: { 'pond-5': 'gusts' },
  },
]

/** "Two or three pits per world is plenty." */
const PITS_PER_WORLD = 3
/** A giant hornet hunts the nearest bee from wherever it starts, so it
 *  starts at least half a screen above both bees. */
const GIANT_HORNET_CLEAR_ROWS = ROUND_ROWS / 2

for (const entry of CASES) {
  const all = [...entry.rounds, ...entry.bonus]

  describe(`${entry.world}: the brief`, () => {
    it('no pest starts beside a bee, unless well above it', () => {
      expect(all.flatMap(pestsBesideAStart)).toEqual([])
    })

    it('spiders start right under a block, where their silk is anchored', () => {
      expect(all.flatMap(unhungSpiders)).toEqual([])
    })

    it('every round names the world\'s special bubble; the bonus room names none', () => {
      const special = worldOf(entry.world).special
      for (const round of entry.rounds) expect(round.special, round.id).toBe(special)
      for (const room of entry.bonus) expect(room.special, room.id).toBeUndefined()
    })

    it('builds up: no round holds fewer pests than the one before, and the fifth holds the most', () => {
      const counts = entry.rounds.map(round => parseRound(round).enemies.length)
      counts.forEach((count, i) => { if (i > 0) expect(count, entry.rounds[i].id).toBeGreaterThanOrEqual(counts[i - 1]) })
      expect(counts[counts.length - 1]).toBe(Math.max(...counts))
    })

    it('every round is its own map', () => {
      expect(new Set(all.map(round => round.map.join('\n'))).size).toBe(all.length)
    })

    it(`the world holds at most ${PITS_PER_WORLD} pits`, () => {
      const pits = all.reduce((sum, round) => sum + floorGaps(parseRound(round).cells).length, 0)
      expect(pits).toBeLessThanOrEqual(PITS_PER_WORLD)
    })

    // validateRound holds a tall round to the brief: a floor solid from wall
    // to wall, both bees on the bottom screen, a gathering point a screen (each
    // lower one on rows 5 to 8 of its own screen) and a hurry of 60 to 120.
    it(entry.tall ? `${entry.tall} climbs three screens; every other round is one screen` : 'every round is one screen', () => {
      expect(all.filter(round => round.map.length !== ROUND_ROWS).map(round => round.id)).toEqual(entry.tall ? [entry.tall] : [])
      for (const round of all.filter(candidate => candidate.id === entry.tall)) {
        // Wave 1's climbs are three screens; a round may now be four.
        expect(round.map.length).toBe(ROUND_ROWS * 3)
        expect(round.gathers).toHaveLength(3)
        expect(validateRound(round)).toEqual([])
      }
    })

    // validateRound keeps every start and walking pest off them; the played
    // checks follow each bounce and find any a bee could never leave.
    it(`trampolines are in ${entry.trampolines.join(' and ')}, and nowhere else`, () => {
      expect(all.filter(round => round.map.some(line => line.includes('^'))).map(round => round.id)).toEqual(entry.trampolines)
    })

    it(`a giant hornet raids ${entry.giantHornets.join(' and ')}, one in each, well above both bees`, () => {
      const raided = all.map(round => {
        const parsed = parseRound(round)
        const hornets = parsed.enemies.filter(enemy => enemy.kind === 'giant-hornet')
        for (const hornet of hornets) {
          for (const start of parsed.starts) expect(start.row - hornet.row, `${round.id} ${hornet.col},${hornet.row}`).toBeGreaterThanOrEqual(GIANT_HORNET_CLEAR_ROWS)
        }
        return { id: round.id, hornets: hornets.length }
      }).filter(round => round.hornets > 0)
      expect(raided).toEqual(entry.giantHornets.map(id => ({ id, hornets: 1 })))
    })

    it('the wind blows only where it is named', () => {
      expect(Object.fromEntries(all.filter(round => round.weather !== undefined).map(round => [round.id, round.weather]))).toEqual(entry.weather)
    })
  })

  checkPlayed(all, { bubbles: entry.bubbles })
}

/** The rows a honey flood runs along, popped at a point and facing one way,
 *  until it drains away. On the ground the flood's head sits on top of the
 *  block it flows over, so its y names that block's row. */
function floodRows(round: RoundDefinition, point: GridPoint, facing: Facing): number[] {
  const { world } = playedWorld(round)
  const flood = startFlood(world, (point.col + 0.5) * TILE, (point.row + 0.5) * TILE, facing, 0, startChain(world))
  const rows = new Set<number>()
  while (!flood.spent) {
    updateFloods(world, STEP)
    if (!flood.falling) rows.add(Math.round(flood.head.y / TILE))
  }
  return [...rows]
}

describe('honeycomb: the honey', () => {
  // A honey bubble left alone floats to the gathering point, so a flood popped
  // there needs a way down to the pests below. Only the wax cups keep it: in
  // the first round it fills the high cup, where the wasp waits.
  it('a flood popped at the gathering point runs down to the floor, whichever way it faces', () => {
    const facings: readonly Facing[] = [-1, 1]
    const shutIn = HONEYCOMB_ROUNDS.filter(round => {
      const floor = floorRowOf(parseRound(round).cells)
      return facings.some(facing => !floodRows(round, round.gather, facing).includes(floor))
    })
    expect(shutIn.map(round => round.id)).toEqual(['honeycomb-1'])
  })
})

describe('pond: the climb', () => {
  // A bee bounces off a spring and never rests on one, so the springs at the
  // ends of pond-5's low slab are only a short-cut: the climb off the bottom
  // screen holds without them.
  it('pond-5\'s springs on the bottom screen are a short-cut: made air, the round still validates', () => {
    const round = POND_ROUNDS.find(candidate => candidate.id === 'pond-5')!
    const bottomScreen = round.map.length - ROUND_ROWS
    const map = round.map.map((line, row) => row < bottomScreen ? line : line.replaceAll('^', '.'))
    expect(map, 'the bottom screen has springs to take away').not.toEqual(round.map)
    expect(validateRound({ ...round, map })).toEqual([])
  })
})

describe('pond: the currents', () => {
  it('at least two rounds carry bubbles on streams', () => {
    expect(POND_ROUNDS.filter(round => (round.streams ?? []).length > 0).length).toBeGreaterThanOrEqual(2)
  })

  it('the tall round keeps a stream', () => {
    expect(POND_ROUNDS.filter(round => round.map.length > ROUND_ROWS).map(round => (round.streams ?? []).length > 0)).toEqual([true])
  })

  it('every stream keeps a tile of open water all round it, so it never pins a bubble to a block', () => {
    for (const round of POND_ROUNDS) {
      const cells = parseRound(round).cells
      // Each round's own floor: a tall round's streams run far below a one-screen floor.
      const floor = floorRowOf(cells)
      for (const stream of round.streams ?? []) {
        const touching: string[] = []
        for (let row = stream.row - 1; row <= stream.row + stream.height; row++) {
          for (let col = stream.col - 1; col <= stream.col + stream.width; col++) {
            if (row < 0 || row > floor) continue
            if (cells[row][col] !== 'air') touching.push(`${col},${row}`)
          }
        }
        expect(touching, `${round.id}: the ${stream.direction} stream at ${stream.col},${stream.row}`).toEqual([])
      }
    }
  })
})
