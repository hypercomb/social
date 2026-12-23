// games/bubble/packs/bubble-pond/bubble-pond.spec.ts
//
// The pond pack against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "pond <part>"`.

import { describeWorldPack } from '../../parts/pack-checks.test.js'
import { BUBBLE_POND_PACK } from './bubble-pond.rows.js'

describeWorldPack('pond', BUBBLE_POND_PACK)
