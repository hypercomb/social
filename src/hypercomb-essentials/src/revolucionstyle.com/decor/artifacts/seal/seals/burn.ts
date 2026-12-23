// revolucionstyle.com/decor/artifacts/seal/seals/burn.ts
//
// THE BURN SEAL: how it burned. Its answers are its starter list
// (burn-starter.json), each by its id and read in the hive's language. Its
// die presses a flame, with the hollow of its heart.

import { answersOf, sealStarter } from '../seal-answers.js'
import type { SealDevice, SealSpec } from '../seal-decor.js'
import { declareSeal } from '../seal-words.js'
import STARTER from './burn-starter.json'

const FLAME: SealDevice = [
  {
    path: 'M50 21 C58 32 68 41 67 55 C66 68 58 76 50 76 C42 76 34 68 33 56 C32 46 40 40 43 30 C47 38 50 38 50 21 Z '
      + 'M50 49 C55 55 58 61 56 66 C55 70 53 71 50 71 C47 71 45 70 44 66 C42 61 45 55 50 49 Z',
  },
]

export const burnSeal: SealSpec = declareSeal('burn', { choices: answersOf(sealStarter(STARTER, 'burn')) }, FLAME)
