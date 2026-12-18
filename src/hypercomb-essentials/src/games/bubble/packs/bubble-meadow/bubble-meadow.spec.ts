// games/bubble/packs/bubble-meadow/bubble-meadow.spec.ts
//
// The meadow pack against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "meadow <part>"`.

import { describeWorldPack } from '../../parts/pack-checks.test.js'
import { BUBBLE_MEADOW_PACK } from './bubble-meadow.rows.js'

describeWorldPack('meadow', BUBBLE_MEADOW_PACK)
