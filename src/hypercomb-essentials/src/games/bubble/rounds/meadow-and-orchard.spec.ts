// games/bubble/rounds/meadow-and-orchard.spec.ts
//
// THE MEADOW AND THE ORCHARD, PLAYED. validateRound reads a map by rules of
// thumb; these checks put the engine's own bee and bubbles into every round
// of the two worlds and the orchard's bonus room (played.test.ts), so a later
// edit to a map cannot leave a surface no bee can get to or climb back out
// of, a pest or a honey drop out of reach, or a bubble that does not float to
// the gathering point. The brief's rules that validateRound leaves out are
// pinned too, and so is where the tall round, the trampolines and the giant
// hornets are (the meadow, where a bee learns, has none of them).
// One world: `npx vitest run hypercomb-essentials/src/games/bubble/rounds/meadow-and-orchard.spec.ts -t orchard`

import { describe, expect, it } from 'vitest'
import { MEADOW_ROUNDS } from './meadow.js'
import { ORCHARD_BONUS_ROOMS, ORCHARD_ROUNDS } from './orchard.js'
import type { PlayedAllowance } from './played.test.js'
import { checkPlayed, pestsBesideAStart, unhungSpiders } from './played.test.js'
import type { RoundDefinition, WorldId } from './round-format.js'
import { ROUND_ROWS, floorGaps, parseRound, validateRound } from './round-format.js'
import { worldOf } from './worlds.js'

interface WorldCase {
  readonly world: WorldId
  readonly rounds: readonly RoundDefinition[]
  readonly bonus: readonly RoundDefinition[]
  /** The round that climbs three screens, if the world has one. */
  readonly tall: string | null
  /** The rounds a trampoline opens a route in. */
  readonly trampolines: readonly string[]
}

const CASES: readonly WorldCase[] = [
  { world: 'meadow', rounds: MEADOW_ROUNDS, bonus: [], tall: null, trampolines: [] },
  { world: 'orchard', rounds: ORCHARD_ROUNDS, bonus: ORCHARD_BONUS_ROOMS, tall: 'orchard-5', trampolines: ['orchard-4', 'orchard-5'] },
]

/** "Two or three pits per world is plenty." */
const PITS_PER_WORLD = 3

const ALLOWANCES: Readonly<Record<string, PlayedAllowance>> = {
  // Dandelion Drift teaches bouncing: its perch at row 4, above the gathering
  // point, is reached only by bouncing on the bubbles gathered below it, and a
  // bee up there can pop the bubbles that settle on top of the perch.
  'meadow-5': { bounceOnly: [{ row: 4, from: 14, to: 17 }] },
}

for (const entry of CASES) {
  const all = [...entry.rounds, ...entry.bonus]

  describe(`${entry.world}: the brief`, () => {
    it('no pest starts beside a bee, unless well above it', () => {
      expect(all.flatMap(pestsBesideAStart)).toEqual([])
    })

    it('spiders start right under a block, where their silk is anchored', () => {
      expect(all.flatMap(unhungSpiders)).toEqual([])
    })

    it('most rounds name the world\'s special; the bonus room names none', () => {
      const special = worldOf(entry.world).special
      expect(entry.rounds.filter(round => round.special === special).length).toBeGreaterThan(entry.rounds.length / 2)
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
    it(entry.trampolines.length ? `trampolines are in ${entry.trampolines.join(' and ')}, and nowhere else` : 'no round holds a trampoline', () => {
      expect(all.filter(round => round.map.some(line => line.includes('^'))).map(round => round.id)).toEqual(entry.trampolines)
    })

    it('no giant hornet and no weather: those come later in the garden', () => {
      expect(all.filter(round => parseRound(round).enemies.some(enemy => enemy.kind === 'giant-hornet')).map(round => round.id)).toEqual([])
      expect(all.filter(round => round.weather !== undefined).map(round => round.id)).toEqual([])
    })
  })

  checkPlayed(all, { bubbles: 'gathers', allow: ALLOWANCES })
}
