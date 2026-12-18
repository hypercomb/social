// games/bubble/packs/bubble-greenhouse/bubble-greenhouse.spec.ts
//
// The greenhouse pack against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "greenhouse <part>"`.

import { describeWorldPack } from '../../parts/pack-checks.test.js'
import { BUBBLE_GREENHOUSE_PACK } from './bubble-greenhouse.rows.js'

describeWorldPack('greenhouse', BUBBLE_GREENHOUSE_PACK)
