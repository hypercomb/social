// games/bubble/packs/bubble-bosses/bubble-bosses.spec.ts
//
// The boss rooms against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "<world> boss"`.

import { describeBossRooms } from '../../parts/pack-checks.test.js'
import { BUBBLE_BOSSES_PACK } from './bubble-bosses.rows.js'

describeBossRooms(BUBBLE_BOSSES_PACK)
