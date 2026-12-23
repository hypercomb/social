// games/bubble/shell/chosen-difficulty.ts
//
// THE DIFFICULTY A PLAYER CHOSE, KEPT FOR NEXT TIME. One current document,
// `{ "difficulty": "<word>" }`, in the `bubblebee:difficulty` pool of its own
// (never a sub-document of the bests: the level a player picked is not a best
// score). Built on ParticipantDocument, so a read never creates the pool, an
// edit made before the disk answers wins, writes go one at a time with the
// latest winning, and with no store the level lives in memory for the page.
// Never localStorage.
//
// The overlay applies the kept level at mount, again once the store has
// answered (unless the player already chose), and keeps the level on every
// gesture that chooses one. A start, applying the kept level and closing
// never write.
//
// The flourish choice (§1.195: Full, No flash or Off) is kept beside it, the
// other option kept for next time: a second current document, under the
// sub-key `flourishes` of the same pool (no other pool is added). Never
// chosen, it is No flash when the screen asks for reduced motion, else Full.

import { declarePoolKind, registerPoolMeaning } from '@hypercomb/core'
import { ParticipantDocument } from '../../../preferences/participant-document.js'
import { DIFFICULTIES, type Difficulty } from '../engine/types.js'

export const CHOSEN_DIFFICULTY_MEANING = 'bubblebee:difficulty'
declarePoolKind(CHOSEN_DIFFICULTY_MEANING, 'document')
void registerPoolMeaning(CHOSEN_DIFFICULTY_MEANING)

export type ChosenDifficultyRecord = { readonly difficulty: Difficulty }

/** A kept record, or null: a word this build does not know (a newer build's, say) is null. */
export const parseChosenDifficulty = (raw: unknown): ChosenDifficultyRecord | null => {
  if (!raw || typeof raw !== 'object') return null
  const word = (raw as Record<string, unknown>)['difficulty']
  const level = DIFFICULTIES.find(candidate => candidate === word)
  return level ? { difficulty: level } : null
}

let record: ParticipantDocument<ChosenDifficultyRecord> | null = null
const chosenRecord = (): ParticipantDocument<ChosenDifficultyRecord> =>
  (record ??= new ParticipantDocument<ChosenDifficultyRecord>({
    meaning: CHOSEN_DIFFICULTY_MEANING,
    parse: parseChosenDifficulty,
    empty: { difficulty: 'normal' },
    keep: 'current',
  }))

/** The level kept, as far as this page knows now. Synchronous. */
export function chosenDifficulty(): Difficulty {
  return chosenRecord().value.difficulty
}

/** Keep `level`. Skips the write only when the record has hydrated and
 *  already holds `level`; before hydration it always writes, and the
 *  edit-first rule makes that write win. */
export function keepDifficulty(level: Difficulty): void {
  if (!DIFFICULTIES.includes(level)) return
  const kept = chosenRecord()
  if (kept.hydrated && kept.value.difficulty === level) return
  kept.write({ difficulty: level })
}

/** How a flourish plays (§1.195): in full, without its flashes, or not at all
 *  (only the item's popup, and no hold). */
export type FlourishChoice = 'full' | 'no-flash' | 'off'
export const FLOURISH_CHOICES: readonly FlourishChoice[] = Object.freeze(['full', 'no-flash', 'off'] as const)
/** The flourish choice's document inside the options pool. */
const FLOURISH_DOCUMENT = 'flourishes'

type FlourishRecord = { readonly flourishes: FlourishChoice | null }

/** A kept flourish choice, or null for a word this build does not know. */
export const parseFlourishChoice = (raw: unknown): FlourishRecord | null => {
  if (!raw || typeof raw !== 'object') return null
  const word = (raw as Record<string, unknown>)['flourishes']
  const choice = FLOURISH_CHOICES.find(candidate => candidate === word)
  return choice ? { flourishes: choice } : null
}

let flourishRecord: ParticipantDocument<FlourishRecord> | null = null
const keptFlourishes = (): ParticipantDocument<FlourishRecord> =>
  (flourishRecord ??= new ParticipantDocument<FlourishRecord>({
    meaning: CHOSEN_DIFFICULTY_MEANING,
    subKey: FLOURISH_DOCUMENT,
    parse: parseFlourishChoice,
    empty: { flourishes: null },
    keep: 'current',
  }))

/** No flash when the screen asks for reduced motion, else Full. */
function flourishDefault(): FlourishChoice {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'no-flash' : 'full'
  } catch {
    return 'full'
  }
}

/** The flourish choice kept, as far as this page knows now; the default when none was. */
export function chosenFlourishes(): FlourishChoice {
  return keptFlourishes().value.flourishes ?? flourishDefault()
}

/** Keep `choice` as how flourishes play. */
export function keepFlourishes(choice: FlourishChoice): void {
  if (!FLOURISH_CHOICES.includes(choice)) return
  const kept = keptFlourishes()
  if (kept.hydrated && kept.value.flourishes === choice) return
  kept.write({ flourishes: choice })
}

/** The kept level once the store has answered: at once when the record has
 *  hydrated, else on its 'hydrated' event. With no Store it never resolves,
 *  and nothing ever waits on it. */
export function difficultySettled(): Promise<Difficulty> {
  const kept = chosenRecord()
  if (kept.hydrated) return Promise.resolve(kept.value.difficulty)
  return new Promise(resolve => {
    kept.addEventListener('hydrated', () => resolve(kept.value.difficulty), { once: true })
  })
}
