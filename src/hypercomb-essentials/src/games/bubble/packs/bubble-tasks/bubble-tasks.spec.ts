// games/bubble/packs/bubble-tasks/bubble-tasks.spec.ts
//
// The task rows and the shop's offers against the shared rules (BUILD3 §4.3):
// `npx vitest run hypercomb-essentials/src/games/bubble/packs -t "shared"`.

import { describeShared } from '../../parts/pack-checks.test.js'
import { BUBBLE_OFFER_ROWS } from '../bubble-shop/bubble-shop.rows.js'
import { BUBBLE_TASK_ROWS } from './bubble-tasks.rows.js'

describeShared(BUBBLE_TASK_ROWS, BUBBLE_OFFER_ROWS)
