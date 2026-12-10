// games/solomon/engine/tower-types.ts
//
// The running state of a Tower room's danger and boss. The dangers and the
// bosses fill these shapes in; until then they carry only which one it is.

import type { BossWord, DangerWord } from '../rooms/room-format.js'

/** The room's danger as it runs: which danger, and its own clock in seconds. */
export interface DangerState {
  readonly word: DangerWord
  t: number
}

/** The room's boss as it runs: which boss, and the hits it has left. */
export interface BossState {
  readonly word: BossWord
  hp: number
}
