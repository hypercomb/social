// games/bubble/packs/bubble-keepsakes/bubble-keepsakes.spec.ts
//
// The keepsake sets against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "<world> keepsakes"`.

import { describeKeepsakes } from '../../parts/pack-checks.test.js'
import { BUBBLE_KEEPSAKES_PACK } from './bubble-keepsakes.rows.js'

describeKeepsakes(BUBBLE_KEEPSAKES_PACK)
