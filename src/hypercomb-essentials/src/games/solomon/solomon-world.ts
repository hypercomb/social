// games/solomon/solomon-world.ts
//
// WHAT THE OVERWORLD TAKES FROM THE POOLS. A person, a secret, a stage of a
// place, a find: each is a member written as a note on any tile. A lit tile
// leaves its members in the family's pool at the participant's own root
// domain when they publish (pools/note-members.ts, pools/pool-contributions.ts),
// and every hive that follows that host walks a world with them in it
// (documentation/solomon-living-world.md).
//
// The game's one bee hands these in at load (solomon.drone.ts), so a
// participant may publish without ever opening the game. Nothing of the game
// arrives with them: the note reader loads when Publish asks for members, and
// the member reader only when a note names one of the four families in its
// first line.

import type { NoteMemberFamily } from '../../pools/note-members.js'
import type { PoolContribution } from '../../pools/pool-contributions.js'
import { FIND_MEANING, LIVING_MEANINGS, PERSON_MEANING, SECRET_MEANING, STAGE_MEANING, type LivingMeaning } from './parts/content-words.js'

/** A family whose reader arrives only when a note claims to be one of its members. */
const family = (meaning: LivingMeaning): NoteMemberFamily => ({
  meaning,
  draft: async note => {
    if (!note.trimStart().startsWith(`${meaning} `)) return null
    return (await import('./places/living-members.js')).livingNoteMember(meaning, note)
  },
})

const LABELS: Readonly<Record<LivingMeaning, PoolContribution['label']>> = {
  [PERSON_MEANING]: { key: 'solomon.world.person.count', one: '{count} person for the overworld', other: '{count} people for the overworld' },
  [SECRET_MEANING]: { key: 'solomon.world.secret.count', one: '{count} overworld secret', other: '{count} overworld secrets' },
  [STAGE_MEANING]: { key: 'solomon.world.stage.count', one: '{count} stage of a place', other: '{count} stages of places' },
  [FIND_MEANING]: { key: 'solomon.world.find.count', one: '{count} chest find', other: '{count} chest finds' },
}

/** One contribution a family: what lit tiles leave in its pool on Publish. */
export function livingWorldContributions(): PoolContribution[] {
  return LIVING_MEANINGS.map(meaning => {
    let made: Promise<PoolContribution> | null = null
    const real = (): Promise<PoolContribution> =>
      (made ??= import('../../pools/note-members.js').then(module => module.noteMemberContribution(family(meaning), LABELS[meaning])))
    return {
      meaning,
      label: LABELS[meaning],
      membersOf: async routes => (await real()).membersOf(routes),
      closureOf: async members => (await real()).closureOf?.(members) ?? [],
    }
  })
}
