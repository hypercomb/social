// games/bubble/packs/bubble-orchard/bubble-orchard.rows.ts
//
// The orchard pack, put together from its three files: the fixed half and the
// two pools. Loaded only when a composition asks for the pack's rows.

import type { WorldPackSource } from '../../parts/parts-format.js'
import { ORCHARD_EASY } from './orchard.easy.js'
import { ORCHARD_FIXED } from './orchard.fixed.js'
import { ORCHARD_HARD } from './orchard.hard.js'

export const BUBBLE_ORCHARD_PACK: WorldPackSource = { ...ORCHARD_FIXED, easy: ORCHARD_EASY, hard: ORCHARD_HARD }
