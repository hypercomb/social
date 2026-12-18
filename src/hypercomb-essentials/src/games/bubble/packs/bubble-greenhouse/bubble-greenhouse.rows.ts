// games/bubble/packs/bubble-greenhouse/bubble-greenhouse.rows.ts
//
// The greenhouse pack, put together from its three files: the fixed half and the
// two pools. Loaded only when a composition asks for the pack's rows.

import type { WorldPackSource } from '../../parts/parts-format.js'
import { GREENHOUSE_EASY } from './greenhouse.easy.js'
import { GREENHOUSE_FIXED } from './greenhouse.fixed.js'
import { GREENHOUSE_HARD } from './greenhouse.hard.js'

export const BUBBLE_GREENHOUSE_PACK: WorldPackSource = { ...GREENHOUSE_FIXED, easy: GREENHOUSE_EASY, hard: GREENHOUSE_HARD }
