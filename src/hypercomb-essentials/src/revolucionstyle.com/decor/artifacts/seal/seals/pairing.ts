// revolucionstyle.com/decor/artifacts/seal/seals/pairing.ts
//
// THE PAIRING SEAL: what was had with it, in the participant's own words.
// It ships nothing to choose among, so pressing it opens the line and hands
// over the pen (the tiles under its own tile, and what people offered, are
// still dealt by the choices seam when there are any). Its die presses a cup
// on its saucer.

import { noAnswers } from '../seal-answers.js'
import type { SealDevice, SealSpec } from '../seal-decor.js'
import { declareSeal } from '../seal-words.js'

const CUP: SealDevice = [
  { path: 'M30 37 L66 37 L63 59 C62 64 58 67 53 67 L43 67 C38 67 34 64 33 59 Z' },
  { path: 'M65 43 C75 43 75 57 63 57', line: 4.5 },
  { path: 'M26 71 L74 71 L69 76 L31 76 Z' },
]

export const pairingSeal: SealSpec = declareSeal('pairing', { choices: noAnswers }, CUP)
