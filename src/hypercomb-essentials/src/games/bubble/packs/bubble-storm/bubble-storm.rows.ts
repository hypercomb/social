// games/bubble/packs/bubble-storm/bubble-storm.rows.ts
//
// The storm pack, put together from its three files: the fixed half and the
// two pools. Loaded only when a composition asks for the pack's rows.

import type { WorldPackSource } from '../../parts/parts-format.js'
import { STORM_EASY } from './storm.easy.js'
import { STORM_FIXED } from './storm.fixed.js'
import { STORM_HARD } from './storm.hard.js'

export const BUBBLE_STORM_PACK: WorldPackSource = { ...STORM_FIXED, easy: STORM_EASY, hard: STORM_HARD }
