// games/bubble/packs/bubble-storm/bubble-storm.spec.ts
//
// The storm pack against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "storm <part>"`.

import { describeWorldPack } from '../../parts/pack-checks.test.js'
import { BUBBLE_STORM_PACK } from './bubble-storm.rows.js'

describeWorldPack('storm', BUBBLE_STORM_PACK)
