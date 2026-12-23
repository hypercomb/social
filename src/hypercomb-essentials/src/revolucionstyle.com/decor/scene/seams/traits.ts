// revolucionstyle.com/decor/scene/seams/traits.ts
//
// SEAM (CT11): the view's trait list, derived from the registry (CT6).
// Owner: the Scene steward only.
//
// The view asks for every word something answers to in the decoration
// registry, ordered by the role each word's artifact stands in, in the
// contract's order of roles (`DECOR_ROLES`: header, beside-header, surface,
// tool, seal, prop, ...), and among words of one role in the order each was
// first heard. An artifact registered later under a new word is asked for
// too, with no list to edit, in its role's place.
//
// WHY BY ROLE. The order reaches every reader of the view's traits, the words
// the scene brings and the order the stage stands them in. Each artifact
// offers itself from its own bee, and the web shell starts bees as each one's
// import resolves, so the order the words are first heard in is the order
// the bees happened to run in. Ranked by role, it is the same on every load.
//
// UNTIL THE REGISTRY'S BEE IS UP there is nothing to ask for, and the scene
// waits rather than give up for a bee that is only late. While it waits it
// says why, quietly (`waiting`): the journal's parts have not arrived yet,
// it opens by itself when they do, and a reload is the way on if they never
// come.
//
// The journal's word imports this seam (word/journal-word.drone.ts), so it
// stays small: the contract's order of roles, and the scene's own words.

import { journalWord } from '../../../journal/words/journal-words.js'
import { DECOR_ROLES, type DecorRegistry, type DecorRole } from '../../kit/decor.js'
import { en as ENGLISH } from '../words/words.json'

export interface SceneTraits {
  /** The words the view asks for, read from the registry each time. */
  of(registry: Pick<DecorRegistry, 'names' | 'roleOf'> | null | undefined): string[]
  /** What the scene says while it waits for the registry to offer it
   *  something to show, in the language the hive is speaking. */
  waiting(): string
}

/** Where a role comes in the view's order; a word with no role, last. */
const rank = (role: DecorRole | undefined): number => {
  const at = role ? DECOR_ROLES.indexOf(role) : -1
  return at < 0 ? DECOR_ROLES.length : at
}

const WAITING = 'journal.scene.waiting'

export const sceneTraits: SceneTraits = {
  of: registry => {
    if (!registry) return []
    return registry.names()
      .map((name, heard) => ({ name, heard, rank: rank(registry.roleOf(name)) }))
      .sort((a, b) => a.rank - b.rank || a.heard - b.heard)
      .map(word => word.name)
  },

  // Its English where no language service answers (a spec, a page started
  // with no hive): a participant never reads the key.
  waiting: () => {
    const said = journalWord(WAITING)
    return said !== WAITING ? said : ENGLISH[WAITING]
  },
}
