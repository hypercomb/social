// games/bubble/packs/bubble-mazes/bubble-mazes.rows.ts
//
// The hive mazes of every world, each paired with its world; a world not
// drawn yet is left out. Loaded only when a composition asks for the rows.

import type { MazeSource } from '../../parts/parts-format.js'
import { GREENHOUSE_MAZE } from './greenhouse.maze.js'
import { HONEYCOMB_MAZE } from './honeycomb.maze.js'
import { MEADOW_MAZE } from './meadow.maze.js'
import { NIGHT_GARDEN_MAZE } from './night-garden.maze.js'
import { ORCHARD_MAZE } from './orchard.maze.js'
import { POND_MAZE } from './pond.maze.js'
import { ROYAL_CHAMBER_MAZE } from './royal-chamber.maze.js'
import { STORM_MAZE } from './storm.maze.js'

const EVERY_WORLD: readonly (MazeSource | null)[] = [
  MEADOW_MAZE === null ? null : { world: 'meadow', maze: MEADOW_MAZE },
  ORCHARD_MAZE === null ? null : { world: 'orchard', maze: ORCHARD_MAZE },
  HONEYCOMB_MAZE === null ? null : { world: 'honeycomb', maze: HONEYCOMB_MAZE },
  POND_MAZE === null ? null : { world: 'pond', maze: POND_MAZE },
  GREENHOUSE_MAZE === null ? null : { world: 'greenhouse', maze: GREENHOUSE_MAZE },
  NIGHT_GARDEN_MAZE === null ? null : { world: 'night-garden', maze: NIGHT_GARDEN_MAZE },
  STORM_MAZE === null ? null : { world: 'storm', maze: STORM_MAZE },
  ROYAL_CHAMBER_MAZE === null ? null : { world: 'royal-chamber', maze: ROYAL_CHAMBER_MAZE },
]

export const BUBBLE_MAZES_PACK: readonly MazeSource[] = EVERY_WORLD.filter((source): source is MazeSource => source !== null)
