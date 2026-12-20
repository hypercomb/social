// games/bubble/packs/bubble-keepsakes/bubble-keepsakes.rows.ts
//
// The keepsakes of every world, each paired with its world; a world not
// drawn yet is left out. Loaded only when a composition asks for the rows.

import type { KeepsakeSetRow } from '../../engine/types.js'
import { GREENHOUSE_KEEPSAKES } from './greenhouse.keepsakes.js'
import { HONEYCOMB_KEEPSAKES } from './honeycomb.keepsakes.js'
import { MEADOW_KEEPSAKES } from './meadow.keepsakes.js'
import { NIGHT_GARDEN_KEEPSAKES } from './night-garden.keepsakes.js'
import { ORCHARD_KEEPSAKES } from './orchard.keepsakes.js'
import { POND_KEEPSAKES } from './pond.keepsakes.js'
import { ROYAL_CHAMBER_KEEPSAKES } from './royal-chamber.keepsakes.js'
import { STORM_KEEPSAKES } from './storm.keepsakes.js'

const EVERY_WORLD: readonly ({ world: string; set: KeepsakeSetRow } | null)[] = [
  MEADOW_KEEPSAKES === null ? null : { world: 'meadow', set: MEADOW_KEEPSAKES },
  ORCHARD_KEEPSAKES === null ? null : { world: 'orchard', set: ORCHARD_KEEPSAKES },
  HONEYCOMB_KEEPSAKES === null ? null : { world: 'honeycomb', set: HONEYCOMB_KEEPSAKES },
  POND_KEEPSAKES === null ? null : { world: 'pond', set: POND_KEEPSAKES },
  GREENHOUSE_KEEPSAKES === null ? null : { world: 'greenhouse', set: GREENHOUSE_KEEPSAKES },
  NIGHT_GARDEN_KEEPSAKES === null ? null : { world: 'night-garden', set: NIGHT_GARDEN_KEEPSAKES },
  STORM_KEEPSAKES === null ? null : { world: 'storm', set: STORM_KEEPSAKES },
  ROYAL_CHAMBER_KEEPSAKES === null ? null : { world: 'royal-chamber', set: ROYAL_CHAMBER_KEEPSAKES },
]

export const BUBBLE_KEEPSAKES_PACK: readonly { world: string; set: KeepsakeSetRow }[] = EVERY_WORLD.filter((set): set is { world: string; set: KeepsakeSetRow } => set !== null)
