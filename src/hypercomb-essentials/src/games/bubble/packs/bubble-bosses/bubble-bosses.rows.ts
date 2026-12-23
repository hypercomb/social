// games/bubble/packs/bubble-bosses/bubble-bosses.rows.ts
//
// The boss rooms of every world, each paired with its world; a world not
// drawn yet is left out. Loaded only when a composition asks for the rows.

import type { BossRoomSource } from '../../parts/parts-format.js'
import { GREENHOUSE_BOSS } from './greenhouse.boss.js'
import { HONEYCOMB_BOSS } from './honeycomb.boss.js'
import { MEADOW_BOSS } from './meadow.boss.js'
import { NIGHT_GARDEN_BOSS } from './night-garden.boss.js'
import { ORCHARD_BOSS } from './orchard.boss.js'
import { POND_BOSS } from './pond.boss.js'
import { ROYAL_CHAMBER_BOSS } from './royal-chamber.boss.js'
import { STORM_BOSS } from './storm.boss.js'

const EVERY_WORLD: readonly (BossRoomSource | null)[] = [
  MEADOW_BOSS === null ? null : { world: 'meadow', ...MEADOW_BOSS },
  ORCHARD_BOSS === null ? null : { world: 'orchard', ...ORCHARD_BOSS },
  HONEYCOMB_BOSS === null ? null : { world: 'honeycomb', ...HONEYCOMB_BOSS },
  POND_BOSS === null ? null : { world: 'pond', ...POND_BOSS },
  GREENHOUSE_BOSS === null ? null : { world: 'greenhouse', ...GREENHOUSE_BOSS },
  NIGHT_GARDEN_BOSS === null ? null : { world: 'night-garden', ...NIGHT_GARDEN_BOSS },
  STORM_BOSS === null ? null : { world: 'storm', ...STORM_BOSS },
  ROYAL_CHAMBER_BOSS === null ? null : { world: 'royal-chamber', ...ROYAL_CHAMBER_BOSS },
]

export const BUBBLE_BOSSES_PACK: readonly BossRoomSource[] = EVERY_WORLD.filter((room): room is BossRoomSource => room !== null)
