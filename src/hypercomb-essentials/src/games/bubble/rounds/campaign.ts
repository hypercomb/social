// games/bubble/rounds/campaign.ts
//
// THE CAMPAIGN: eight worlds of five rounds, a bonus room after the second,
// fourth and sixth, the wax moth at the very end. 43 rounds in all. The hive
// can replace it (hive/round-surface.ts); this is the one that ships.

import { GREENHOUSE_ROUNDS } from './greenhouse.js'
import { HONEYCOMB_ROUNDS } from './honeycomb.js'
import { MEADOW_ROUNDS } from './meadow.js'
import { NIGHT_GARDEN_BONUS_ROOMS, NIGHT_GARDEN_ROUNDS } from './night-garden.js'
import { ORCHARD_BONUS_ROOMS, ORCHARD_ROUNDS } from './orchard.js'
import { POND_BONUS_ROOMS, POND_ROUNDS } from './pond.js'
import type { RoundDefinition } from './round-format.js'
import { isTreatRoom } from './round-format.js'
import { ROYAL_CHAMBER_ROUNDS } from './royal-chamber.js'
import { STORM_ROUNDS } from './storm.js'

export const CAMPAIGN: readonly RoundDefinition[] = [
  ...MEADOW_ROUNDS,
  ...ORCHARD_ROUNDS,
  ...ORCHARD_BONUS_ROOMS,
  ...HONEYCOMB_ROUNDS,
  ...POND_ROUNDS,
  ...POND_BONUS_ROOMS,
  ...GREENHOUSE_ROUNDS,
  ...NIGHT_GARDEN_ROUNDS,
  ...NIGHT_GARDEN_BONUS_ROOMS,
  ...STORM_ROUNDS,
  ...ROYAL_CHAMBER_ROUNDS,
]

/** How a round is announced: "Round 12", "Bonus room", "Gem room", or
 *  "Final round". Treat rooms are not counted, so the rounds number 1 to 40. */
export function roundLabel(rounds: readonly RoundDefinition[], index: number): string {
  const round = rounds[index]
  if (!round) return ''
  if (round.kind === 'bonus') return 'Bonus room'
  if (round.kind === 'gem') return 'Gem room'
  if (round.kind === 'boss') return 'Final round'
  let number = 0
  for (let i = 0; i <= index; i++) if (!isTreatRoom(rounds[i].kind)) number++
  return `Round ${number}`
}

/** The campaign index of round `number` as roundLabel counts them (treat
 *  rooms not counted, the final round last), or -1 when there is none. */
export function roundNumbered(rounds: readonly RoundDefinition[], number: number): number {
  let count = 0
  for (let i = 0; i < rounds.length; i++) {
    if (isTreatRoom(rounds[i].kind)) continue
    count++
    if (count === number) return i
  }
  return -1
}

/** How many numbered rounds there are (the final round included). */
export function numberedRoundCount(rounds: readonly RoundDefinition[]): number {
  return rounds.filter(round => !isTreatRoom(round.kind)).length
}
