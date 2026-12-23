// games/bubble/packs/bubble-royal-chamber/bubble-royal-chamber.rows.ts
//
// The royal chamber pack, put together from its three files: the fixed half and the
// two pools. Loaded only when a composition asks for the pack's rows.

import type { WorldPackSource } from '../../parts/parts-format.js'
import { ROYAL_CHAMBER_EASY } from './royal-chamber.easy.js'
import { ROYAL_CHAMBER_FIXED } from './royal-chamber.fixed.js'
import { ROYAL_CHAMBER_HARD } from './royal-chamber.hard.js'

export const BUBBLE_ROYAL_CHAMBER_PACK: WorldPackSource = { ...ROYAL_CHAMBER_FIXED, easy: ROYAL_CHAMBER_EASY, hard: ROYAL_CHAMBER_HARD }
