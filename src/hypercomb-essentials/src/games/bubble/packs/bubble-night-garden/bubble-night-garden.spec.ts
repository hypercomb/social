// games/bubble/packs/bubble-night-garden/bubble-night-garden.spec.ts
//
// The night garden pack against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "night-garden <part>"`.

import { describeWorldPack } from '../../parts/pack-checks.test.js'
import { BUBBLE_NIGHT_GARDEN_PACK } from './bubble-night-garden.rows.js'

describeWorldPack('night-garden', BUBBLE_NIGHT_GARDEN_PACK)
