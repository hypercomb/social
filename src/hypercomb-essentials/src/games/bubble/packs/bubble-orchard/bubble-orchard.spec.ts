// games/bubble/packs/bubble-orchard/bubble-orchard.spec.ts
//
// The orchard pack against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "orchard <part>"`.

import { describeWorldPack } from '../../parts/pack-checks.test.js'
import { BUBBLE_ORCHARD_PACK } from './bubble-orchard.rows.js'

describeWorldPack('orchard', BUBBLE_ORCHARD_PACK)
