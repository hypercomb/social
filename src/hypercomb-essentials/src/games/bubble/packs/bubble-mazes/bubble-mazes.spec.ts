// games/bubble/packs/bubble-mazes/bubble-mazes.spec.ts
//
// The mazes against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "<world> maze"`.

import { describeMazes } from '../../parts/pack-checks.test.js'
import { BUBBLE_MAZES_PACK } from './bubble-mazes.rows.js'

describeMazes(BUBBLE_MAZES_PACK)
