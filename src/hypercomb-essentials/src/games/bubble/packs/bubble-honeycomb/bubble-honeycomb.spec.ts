// games/bubble/packs/bubble-honeycomb/bubble-honeycomb.spec.ts
//
// The honeycomb pack against every content rule (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "honeycomb <part>"`.

import { describeWorldPack } from '../../parts/pack-checks.test.js'
import { BUBBLE_HONEYCOMB_PACK } from './bubble-honeycomb.rows.js'

describeWorldPack('honeycomb', BUBBLE_HONEYCOMB_PACK)
