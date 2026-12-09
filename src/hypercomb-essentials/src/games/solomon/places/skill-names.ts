// The names a player reads for the six skills. The engine never reads them.

import type { CombatSkillId } from '../engine/engine.js'

/** Feeds `labyrinth-view.ts`'s in-room prompt and `attainments.ts`'s registry —
 *  never a second, parallel name table. */
export const SKILL_NAMES: Readonly<Record<CombatSkillId, string>> = {
  stand: 'The Stand', ward: 'Ward of Solomon', sickle: 'Sickle of the Sun',
  ember: 'Ember Sigil', sling: 'Tideglass Sling', hold: 'Hourglass Hold',
}
