// games/bubble/parts/hive-supplier.ts
//
// THE HIVE'S ROUNDS AS ROWS: each round tile under the hive's bubblebee-v1
// branch, lifted to a canonical round row, in tile order (the plan reads that
// order to split the pools). The only file in parts/ that reaches the store,
// and only through hive/round-surface.ts.
//
// A tile's own text has no header (hive tiles are written that way for
// good); the header is added here, so the strict reader takes the row.

import { readAuthoredRounds } from '../hive/round-surface.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { canonicalPartText } from './parts-format.js'
import type { SupplierContext } from './parts-key.js'

/** The rounds as round rows, in the order given. */
export function liftedRoundTexts(rounds: readonly RoundDefinition[]): string[] {
  return rounds.map(round => canonicalPartText('round', round))
}

/** The hive's rounds as round rows, in tile order; none when the hive has
 *  no readable branch. */
export async function hiveRoundTexts(context: SupplierContext): Promise<readonly string[]> {
  void context
  const authored = await readAuthoredRounds()
  return authored ? liftedRoundTexts(authored.rounds) : []
}
