// games/bubble/rounds/storm-and-royal-chamber.spec.ts
//
// THE STORM AND THE ROYAL CHAMBER, PLAYED. validateRound reads a map by rules
// of thumb; these checks put the engine's own bee and bubbles into every round
// of the two worlds, the final round included (played.test.ts), so a later
// edit to a map cannot leave a surface no bee can get to or climb back out
// of, a pest out of reach, or a bubble that stops where nobody can pop it.
// The storm's streams carry bubbles away from the gathering point on purpose,
// handing them on to somewhere a bee can pop them, so a storm bubble passes
// when it gathers or comes within a bee's reach; every royal chamber bubble
// floats to the gathering point. The checks run in still air: a gust can be
// waited out, so the storm's wind and rain never make a map playable. The
// brief's rules that validateRound leaves out are pinned too.
// One world: `npx vitest run hypercomb-essentials/src/games/bubble/rounds/storm-and-royal-chamber.spec.ts -t storm`

import { describe, expect, it } from 'vitest'
import type { PlayedAllowance } from './played.test.js'
import { checkPlayed, pestsBesideAStart, unhungSpiders } from './played.test.js'
import type { RoundDefinition, WorldId } from './round-format.js'
import { ROUND_ROWS, WEATHER_KINDS, floorGaps, parseRound, validateRound } from './round-format.js'
import { ROYAL_CHAMBER_ROUNDS } from './royal-chamber.js'
import { STORM_ROUNDS } from './storm.js'
import { worldOf } from './worlds.js'

interface WorldCase {
  readonly world: WorldId
  readonly rounds: readonly RoundDefinition[]
  readonly bubbles: 'gathers' | 'reach'
}

const CASES: readonly WorldCase[] = [
  { world: 'storm', rounds: STORM_ROUNDS, bubbles: 'reach' },
  { world: 'royal-chamber', rounds: ROYAL_CHAMBER_ROUNDS, bubbles: 'gathers' },
]

/** "Two or three pits per world is plenty." */
const PITS_PER_WORLD = 3

/** A giant hornet hunts the nearest bee from the moment it lands, so it
 *  starts at least half a screen above both bees. */
const GIANT_CLEAR_ROWS = ROUND_ROWS / 2

/** Giant hornets that start fewer than GIANT_CLEAR_ROWS above a bee's start, in words. */
function giantsNearAStart(round: RoundDefinition): string[] {
  const parsed = parseRound(round)
  return parsed.enemies
    .filter(enemy => enemy.kind === 'giant-hornet')
    .filter(giant => parsed.starts.some(start => start.row - giant.row < GIANT_CLEAR_ROWS))
    .map(giant => `${round.id}: giant hornet at ${giant.col},${giant.row}`)
}

/** The round with every trampoline laid flat as a plain ledge. */
const flattened = (round: RoundDefinition): RoundDefinition => ({ ...round, map: round.map.map(line => line.split('^').join('=')) })
const withTrampolines = (rounds: readonly RoundDefinition[]): RoundDefinition[] => rounds.filter(round => round.map.some(line => line.includes('^')))

const ALLOWANCES: Readonly<Record<string, PlayedAllowance>> = {
  // Crosswind Fences: the broken fence post at column 9 is one cell wide.
  // Nothing starts on its top and no bee needs to stand there.
  'storm-1': { unstood: [{ row: 20, from: 9, to: 9 }] },
}

for (const entry of CASES) {
  describe(`${entry.world}: the brief`, () => {
    const normal = entry.rounds.filter(round => round.kind === 'normal')

    it('no pest starts beside a bee, unless well above it', () => {
      expect(entry.rounds.flatMap(pestsBesideAStart)).toEqual([])
    })

    it('spiders start right under a block, where their silk is anchored', () => {
      expect(entry.rounds.flatMap(unhungSpiders)).toEqual([])
    })

    it('most rounds name the world\'s special', () => {
      const special = worldOf(entry.world).special
      expect(entry.rounds.filter(round => round.special === special).length).toBeGreaterThan(entry.rounds.length / 2)
    })

    it('builds up: no round holds fewer pests than the one before, and the last holds the most', () => {
      const counts = normal.map(round => parseRound(round).enemies.length)
      counts.forEach((count, i) => { if (i > 0) expect(count, normal[i].id).toBeGreaterThanOrEqual(counts[i - 1]) })
      expect(counts[counts.length - 1]).toBe(Math.max(...counts))
    })

    it('every round is its own map', () => {
      expect(new Set(entry.rounds.map(round => round.map.join('\n'))).size).toBe(entry.rounds.length)
    })

    it(`the world holds at most ${PITS_PER_WORLD} pits`, () => {
      const pits = entry.rounds.reduce((sum, round) => sum + floorGaps(parseRound(round).cells).length, 0)
      expect(pits).toBeLessThanOrEqual(PITS_PER_WORLD)
    })

    it('a giant hornet hunts in three of its rounds, each starting half a screen or more above the bees', () => {
      const hunted = entry.rounds.filter(round => parseRound(round).enemies.some(enemy => enemy.kind === 'giant-hornet'))
      expect(hunted).toHaveLength(3)
      expect(entry.rounds.flatMap(giantsNearAStart)).toEqual([])
    })
  })

  checkPlayed(entry.rounds, { bubbles: entry.bubbles, allow: ALLOWANCES })
}

describe('storm: the weather and the springs', () => {
  it('blows in every round: gusts or a full storm, and most rounds are a storm', () => {
    for (const round of STORM_ROUNDS) expect(WEATHER_KINDS, round.id).toContain(round.weather)
    expect(STORM_ROUNDS.filter(round => round.weather === 'storm').length).toBeGreaterThan(STORM_ROUNDS.length / 2)
  })

  it('springs a bee up off trampolines in a few rounds, always as a short cut: laid flat, every round still plays', () => {
    expect(withTrampolines(STORM_ROUNDS).length).toBeGreaterThanOrEqual(2)
    for (const round of withTrampolines(STORM_ROUNDS)) expect(validateRound(flattened(round)), round.id).toEqual([])
  })
})

describe('royal chamber: indoors', () => {
  it('keeps the air still: no round has weather', () => {
    expect(ROYAL_CHAMBER_ROUNDS.filter(round => round.weather !== undefined).map(round => round.id)).toEqual([])
  })
})
