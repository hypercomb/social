// revolucionstyle.com/decor/artifacts/seal/seals/wrapper.ts
//
// THE WRAPPER SEAL: the leaf it was wrapped in. Its answers are its starter list
// (wrapper-starter.json), each by its id and read in the hive's language.
// Its die presses a tobacco leaf, its midrib and veins left in the wax.

import { answersOf, sealStarter } from '../seal-answers.js'
import type { SealDevice, SealSpec } from '../seal-decor.js'
import { declareSeal } from '../seal-words.js'
import STARTER from './wrapper-starter.json'

const LEAF: SealDevice = [
  {
    path: 'M50 20 C68 28 75 48 50 75 C25 48 32 28 50 20 Z '
      // The midrib, and two veins either side, as gaps in the leaf.
      + 'M48.3 29 L51.7 29 L51.8 70 L48.2 70 Z '
      + 'M51.8 42 L62 34 L63.5 36.2 L51.8 46 Z M48.2 42 L38 34 L36.5 36.2 L48.2 46 Z '
      + 'M51.8 54 L64 46 L65 48.6 L51.8 58 Z M48.2 54 L36 46 L35 48.6 L48.2 58 Z',
  },
  // Its stem.
  { path: 'M50 74 L50 81', line: 4 },
]

export const wrapperSeal: SealSpec = declareSeal('wrapper', { choices: answersOf(sealStarter(STARTER, 'wrapper')) }, LEAF)
