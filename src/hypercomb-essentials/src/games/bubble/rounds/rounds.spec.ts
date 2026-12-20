// games/bubble/rounds/rounds.spec.ts
//
// Every world's rounds, checked on their own so a designer can run just
// theirs: `npx vitest run hypercomb-essentials/src/games/bubble/rounds/rounds.spec.ts -t meadow`

import { describe, expect, it } from 'vitest'
import { GREENHOUSE_ROUNDS } from './greenhouse.js'
import { HONEYCOMB_ROUNDS } from './honeycomb.js'
import { MEADOW_ROUNDS } from './meadow.js'
import { NIGHT_GARDEN_BONUS_ROOMS, NIGHT_GARDEN_ROUNDS } from './night-garden.js'
import { ORCHARD_BONUS_ROOMS, ORCHARD_ROUNDS } from './orchard.js'
import { POND_BONUS_ROOMS, POND_ROUNDS } from './pond.js'
import type { RoundDefinition, WorldId } from './round-format.js'
import { parseRound, validateRound } from './round-format.js'
import { ROYAL_CHAMBER_ROUNDS } from './royal-chamber.js'
import { STORM_ROUNDS } from './storm.js'
import { worldOf } from './worlds.js'

interface WorldCase {
  readonly world: WorldId
  readonly rounds: readonly RoundDefinition[]
  readonly bonus: readonly RoundDefinition[] | null
  /** Fewest and most pests in one of its normal rounds. */
  readonly pests: readonly [number, number]
}

const CASES: readonly WorldCase[] = [
  { world: 'meadow', rounds: MEADOW_ROUNDS, bonus: null, pests: [3, 5] },
  { world: 'orchard', rounds: ORCHARD_ROUNDS, bonus: ORCHARD_BONUS_ROOMS, pests: [4, 6] },
  { world: 'honeycomb', rounds: HONEYCOMB_ROUNDS, bonus: null, pests: [5, 6] },
  { world: 'pond', rounds: POND_ROUNDS, bonus: POND_BONUS_ROOMS, pests: [5, 7] },
  { world: 'greenhouse', rounds: GREENHOUSE_ROUNDS, bonus: null, pests: [6, 7] },
  { world: 'night-garden', rounds: NIGHT_GARDEN_ROUNDS, bonus: NIGHT_GARDEN_BONUS_ROOMS, pests: [6, 8] },
  { world: 'storm', rounds: STORM_ROUNDS, bonus: null, pests: [7, 9] },
  { world: 'royal-chamber', rounds: ROYAL_CHAMBER_ROUNDS, bonus: null, pests: [8, 10] },
]

for (const entry of CASES) {
  describe(entry.world, () => {
    const all = [...entry.rounds, ...(entry.bonus ?? [])]

    it('has five rounds, the royal chamber ending with the boss', () => {
      expect(entry.rounds).toHaveLength(5)
      entry.rounds.forEach((round, i) => {
        const last = entry.world === 'royal-chamber' && i === 4
        expect(round.kind, round.id).toBe(last ? 'boss' : 'normal')
      })
    })

    it('every round plays: validateRound finds nothing wrong', () => {
      for (const round of all) expect(validateRound(round), round.id).toEqual([])
    })

    it('ids belong to the world and are unique; names are unique', () => {
      for (const round of all) {
        expect(round.world, round.id).toBe(entry.world)
        expect(round.id.startsWith(`${entry.world}-`), round.id).toBe(true)
      }
      expect(new Set(all.map(round => round.id)).size).toBe(all.length)
      expect(new Set(all.map(round => round.name)).size).toBe(all.length)
    })

    it('pests come from the world\'s cast, in the world\'s numbers', () => {
      const cast = worldOf(entry.world).cast
      for (const round of entry.rounds.filter(r => r.kind === 'normal')) {
        const parsed = parseRound(round)
        expect(parsed.enemies.length, round.id).toBeGreaterThanOrEqual(entry.pests[0])
        expect(parsed.enemies.length, round.id).toBeLessThanOrEqual(entry.pests[1])
        for (const enemy of parsed.enemies) expect(cast, `${round.id} ${enemy.kind}`).toContain(enemy.kind)
      }
    })

    it('every pest in the world\'s cast lives in one of its rounds', () => {
      const placed = new Set(entry.rounds.flatMap(round => parseRound(round).enemies.map(enemy => enemy.kind)))
      for (const kind of worldOf(entry.world).cast) expect([...placed], kind).toContain(kind)
    })

    if (entry.bonus) {
      it('has exactly one bonus room', () => {
        expect(entry.bonus).toHaveLength(1)
        expect(entry.bonus![0].kind).toBe('bonus')
        expect(entry.bonus![0].id).toBe(`${entry.world}-bonus`)
      })
    }
  })
}
