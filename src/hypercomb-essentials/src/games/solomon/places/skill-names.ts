// The names a player reads for the six skills. The engine never reads them.

import type { CombatSkillId } from '../rooms/room-format.js'

/** Feeds `labyrinth-view.ts`'s in-room prompt and `attainments.ts`'s registry —
 *  never a second, parallel name table. */
export const SKILL_NAMES: Readonly<Record<CombatSkillId, string>> = {
  stand: 'The Stand', ward: 'Ward of the Wright', sickle: 'Sickle of the Sun',
  ember: 'Kindle Ring', sling: 'Tideglass Sling', hold: 'Stillflame',
}
