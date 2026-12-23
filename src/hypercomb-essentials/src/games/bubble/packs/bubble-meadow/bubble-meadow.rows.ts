// games/bubble/packs/bubble-meadow/bubble-meadow.rows.ts
//
// The meadow pack, put together from its three files: the fixed half and the
// two pools. Loaded only when a composition asks for the pack's rows.

import type { WorldPackSource } from '../../parts/parts-format.js'
import { MEADOW_EASY } from './meadow.easy.js'
import { MEADOW_FIXED } from './meadow.fixed.js'
import { MEADOW_HARD } from './meadow.hard.js'

export const BUBBLE_MEADOW_PACK: WorldPackSource = { ...MEADOW_FIXED, easy: MEADOW_EASY, hard: MEADOW_HARD }
