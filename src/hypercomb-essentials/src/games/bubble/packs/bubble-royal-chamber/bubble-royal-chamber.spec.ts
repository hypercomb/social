// games/bubble/packs/bubble-royal-chamber/bubble-royal-chamber.spec.ts
//
// The royal chamber pack against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "royal-chamber <part>"`.

import { describeWorldPack } from '../../parts/pack-checks.test.js'
import { BUBBLE_ROYAL_CHAMBER_PACK } from './bubble-royal-chamber.rows.js'

describeWorldPack('royal-chamber', BUBBLE_ROYAL_CHAMBER_PACK)
