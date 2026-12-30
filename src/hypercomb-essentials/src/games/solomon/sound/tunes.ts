// games/solomon/sound/tunes.ts
//
// The game's own tunes, each a whole `solomon:tune` member text: the member
// frame (first line, `id`, `name`, `for`), the score as `| ` lines, then
// `end` (the score's format is in tune-member.ts). They ship from the
// built-in supplier; a world names its tune by id, and every other tune says
// what it plays for by its `for` word. Every one was written for this game.
// The texts themselves are the built-in rows in parts/built-ins.ts: one copy.

import { BUILT_IN_TUNE_ROWS } from '../parts/built-ins.js'

/** The `for` words the game's own tunes answer: the island and the Tower foot
 *  (place ids), the shop, the five worlds, every boss room, the Vault, and
 *  the two endings that play once. */
export const TUNE_CUES = [
  'island', 'solomons-kingdom-tower', 'shop', 'cellar', 'kiln', 'tide', 'loft', 'crown', 'boss', 'vault', 'victory', 'defeat',
] as const
export type TuneCue = typeof TUNE_CUES[number]

/** The built-in tune member texts, one per cue: the built-in supplier's rows. */
export const BUILT_IN_TUNES: readonly string[] = BUILT_IN_TUNE_ROWS
