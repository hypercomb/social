// games/bubble/rounds/greenhouse-and-night-garden.spec.ts
//
// THE GREENHOUSE AND THE NIGHT GARDEN, PLAYED. validateRound judges a map by
// rules of thumb; these checks drive the engine's own bee and bubble code
// through every round of the two worlds (played.test.ts), so a later edit to
// a map cannot leave a surface no bee can get to or climb back out of, a pest
// out of reach, a gathering point nobody can pop, or a pocket where bubbles
// stick: every bubble of a one-screen round here floats all the way to the
// gathering point, and the night garden's climb of three screens is checked
// screen by screen for reach. The brief's placement rules that validateRound
// leaves out are pinned here too.

import { describe, expect, it } from 'vitest'
import { GREENHOUSE_ROUNDS } from './greenhouse.js'
import { NIGHT_GARDEN_BONUS_ROOMS, NIGHT_GARDEN_ROUNDS } from './night-garden.js'
import { checkPlayed, pestsBesideAStart, unhungSpiders } from './played.test.js'
import type { RoundDefinition } from './round-format.js'
import { GATHER_BAND_TOP_ROW, GATHER_LOWEST_ROW, ROUND_ROWS, parseRound, validateRound } from './round-format.js'
import { worldOf } from './worlds.js'

const ROUNDS: readonly RoundDefinition[] = [...GREENHOUSE_ROUNDS, ...NIGHT_GARDEN_ROUNDS, ...NIGHT_GARDEN_BONUS_ROOMS]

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
const flattened = (round: RoundDefinition): RoundDefinition => ({ ...round, map: round.map.map(line => line.replace(/\^/g, '=')) })
const withTrampolines = (rounds: readonly RoundDefinition[]): RoundDefinition[] => rounds.filter(round => round.map.some(line => line.includes('^')))
const withGiants = (rounds: readonly RoundDefinition[]): RoundDefinition[] =>
  rounds.filter(round => parseRound(round).enemies.some(enemy => enemy.kind === 'giant-hornet'))

describe('the greenhouse and the night garden: the brief', () => {
  it('no pest starts beside a bee, unless well above it', () => {
    expect(ROUNDS.flatMap(pestsBesideAStart)).toEqual([])
  })

  it('spiders start right under a block', () => {
    expect(ROUNDS.flatMap(unhungSpiders)).toEqual([])
  })

  it('most rounds name their world\'s special; the bonus room names none', () => {
    for (const rounds of [GREENHOUSE_ROUNDS, NIGHT_GARDEN_ROUNDS]) {
      const special = worldOf(rounds[0].world).special
      expect(rounds.filter(round => round.special === special).length, rounds[0].world).toBeGreaterThan(rounds.length / 2)
    }
    for (const room of NIGHT_GARDEN_BONUS_ROOMS) expect(room.special, room.id).toBeUndefined()
  })

  it('every round is its own map', () => {
    expect(new Set(ROUNDS.map(round => round.map.join('\n'))).size).toBe(ROUNDS.length)
  })

  it('trampolines spring a bee up in a few greenhouse rounds and the night garden\'s climb, always as a short cut: laid flat, every round still plays', () => {
    expect(withTrampolines(GREENHOUSE_ROUNDS).length).toBeGreaterThanOrEqual(2)
    for (const round of withTrampolines(ROUNDS)) expect(validateRound(flattened(round)), round.id).toEqual([])
  })

  it('a giant hornet hunts in several night garden rounds, each starting half a screen or more above the bees', () => {
    expect(withGiants(NIGHT_GARDEN_ROUNDS).length).toBeGreaterThanOrEqual(3)
    expect(ROUNDS.flatMap(giantsNearAStart)).toEqual([])
  })
})

describe('night-garden-5: the climb of round 30', () => {
  const round = NIGHT_GARDEN_ROUNDS[4]
  const parsed = parseRound(round)
  const rows = round.map.length

  it('keeps its id and stacks three screens on a floor solid from wall to wall', () => {
    expect(round.id).toBe('night-garden-5')
    // Wave 1's climbs are three screens; a round may now be four.
    expect(rows).toBe(ROUND_ROWS * 3)
    expect(round.map[rows - 1]).toMatch(/^#+$/)
  })

  it('starts both bees on the bottom screen', () => {
    for (const start of parsed.starts) expect(start.row).toBeGreaterThanOrEqual(rows - ROUND_ROWS)
  })

  it('gathers screen by screen, the top first; each lower screen\'s point sits on rows 5 to 8 of its screen', () => {
    const gathers = round.gathers ?? []
    expect(gathers).toHaveLength(rows / ROUND_ROWS)
    expect(gathers[0]).toEqual(round.gather)
    gathers.forEach((point, screen) => {
      if (screen === 0) return
      const row = point.row - screen * ROUND_ROWS
      expect(row, `screen ${screen + 1}`).toBeGreaterThanOrEqual(GATHER_BAND_TOP_ROW)
      expect(row, `screen ${screen + 1}`).toBeLessThanOrEqual(GATHER_LOWEST_ROW)
    })
  })

  it('gives the climb a minute to two before it hurries', () => {
    expect(round.hurry).toBeGreaterThanOrEqual(60)
    expect(round.hurry).toBeLessThanOrEqual(120)
  })

  it('holds pests on every screen, and a springy planter to start the climb', () => {
    for (let screen = 0; screen < rows / ROUND_ROWS; screen++) {
      const on = parsed.enemies.filter(enemy => Math.floor(enemy.row / ROUND_ROWS) === screen)
      expect(on.length, `screen ${screen + 1}`).toBeGreaterThan(0)
    }
    expect(withTrampolines([round])).toHaveLength(1)
  })
})

checkPlayed(ROUNDS, { bubbles: 'gathers' })
