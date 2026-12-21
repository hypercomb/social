// revolucionstyle.com/decor/artifacts/seal/seals/strength.ts
//
// THE STRENGTH SEAL: how strong it was. Its answers are its starter list
// (strength-starter.json), each by its id and read in the hive's language.
// Its die presses three bars, rising.

import { answersOf, sealStarter } from '../seal-answers.js'
import type { SealDevice, SealSpec } from '../seal-decor.js'
import { declareSeal } from '../seal-words.js'
import STARTER from './strength-starter.json'

const RISING: SealDevice = [
  { path: 'M28 57 L39 57 L39 69 L28 69 Z' },
  { path: 'M44.5 45 L55.5 45 L55.5 69 L44.5 69 Z' },
  { path: 'M61 31 L72 31 L72 69 L61 69 Z' },
]

export const strengthSeal: SealSpec = declareSeal('strength', { choices: answersOf(sealStarter(STARTER, 'strength')) }, RISING)
