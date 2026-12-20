// games/bubble/packs/bubble-night-garden/bubble-night-garden.rows.ts
//
// The night garden pack, put together from its three files: the fixed half and the
// two pools. Loaded only when a composition asks for the pack's rows.

import type { WorldPackSource } from '../../parts/parts-format.js'
import { NIGHT_GARDEN_EASY } from './night-garden.easy.js'
import { NIGHT_GARDEN_FIXED } from './night-garden.fixed.js'
import { NIGHT_GARDEN_HARD } from './night-garden.hard.js'

export const BUBBLE_NIGHT_GARDEN_PACK: WorldPackSource = { ...NIGHT_GARDEN_FIXED, easy: NIGHT_GARDEN_EASY, hard: NIGHT_GARDEN_HARD }
