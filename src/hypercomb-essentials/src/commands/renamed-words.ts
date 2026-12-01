// commands/renamed-words.ts
//
// A behaviour word that was renamed, old → new, so what an older hive kept
// under the old word (a participant's own alias for it, a machine grant for
// it) keeps meaning the same verb after the upgrade. The newer version
// carries it forward (jwize, 2026-12-01: "the newer version would be
// responsible for migrating the pool"): healed where it is read, and written
// back in the new spelling the next time it is stored. A fresh hive never
// holds the old word, so nothing here ever runs for it.
//
// This is NOT an alias table: the old word does not run. `stage` was the word
// from 2026-11-16 until it became `share` on 2026-12-01 ("the older one is
// already part of the older version just not moving forward").

const RENAMED: Readonly<Record<string, string>> = Object.freeze({
  stage: 'share',
})

/** The word an older hive stored, in today's spelling. */
export const currentWord = (word: string): string => RENAMED[word] ?? word

/** Is this a spelling only an older hive holds? */
export const isRenamedWord = (word: string): boolean => Object.prototype.hasOwnProperty.call(RENAMED, word)

/** Today's spellings of renamed words: never usable as a participant's alias. */
export const renamedTargets = (): readonly string[] => Object.values(RENAMED)
