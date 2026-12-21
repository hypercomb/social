// revolucionstyle.com/decor/artifacts/seal/seals/vitola.ts
//
// THE VITOLA SEAL: its shape and size. Its answers are its starter list
// (vitola-starter.json), each by its id and read in the hive's language.
// Its die presses a cigar laid over a rule: its shape, and its measure.

import { answersOf, sealStarter } from '../seal-answers.js'
import type { SealDevice, SealSpec } from '../seal-decor.js'
import { declareSeal } from '../seal-words.js'
import STARTER from './vitola-starter.json'

const MEASURED: SealDevice = [
  // The cigar, long and slim: its foot cut flat on the left, its head
  // rounded on the right, and its band near the head left as a gap.
  {
    path: 'M22 37 L71 37 C75 37 78 39.5 78 42 C78 44.5 75 47 71 47 L22 47 Z '
      + 'M61 37 L64.5 37 L64.5 47 L61 47 Z',
  },
  // The rule beneath it, with its marks.
  { path: 'M26 67 L74 67', line: 3.5 },
  { path: 'M30 67 L30 58 M40 67 L40 62 M50 67 L50 58 M60 67 L60 62 M70 67 L70 58', line: 3 },
]

export const vitolaSeal: SealSpec = declareSeal('vitola', { choices: answersOf(sealStarter(STARTER, 'vitola')) }, MEASURED)
