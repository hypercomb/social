// games/bubble/packs/bubble-pond/bubble-pond.rows.ts
//
// The pond pack, put together from its three files: the fixed half and the
// two pools. Loaded only when a composition asks for the pack's rows.

import type { WorldPackSource } from '../../parts/parts-format.js'
import { POND_EASY } from './pond.easy.js'
import { POND_FIXED } from './pond.fixed.js'
import { POND_HARD } from './pond.hard.js'

export const BUBBLE_POND_PACK: WorldPackSource = { ...POND_FIXED, easy: POND_EASY, hard: POND_HARD }
