// games/bubble/packs/bubble-honeycomb/bubble-honeycomb.rows.ts
//
// The honeycomb pack, put together from its three files: the fixed half and the
// two pools. Loaded only when a composition asks for the pack's rows.

import type { WorldPackSource } from '../../parts/parts-format.js'
import { HONEYCOMB_EASY } from './honeycomb.easy.js'
import { HONEYCOMB_FIXED } from './honeycomb.fixed.js'
import { HONEYCOMB_HARD } from './honeycomb.hard.js'

export const BUBBLE_HONEYCOMB_PACK: WorldPackSource = { ...HONEYCOMB_FIXED, easy: HONEYCOMB_EASY, hard: HONEYCOMB_HARD }
