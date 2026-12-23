// revolucionstyle.com/decor/artifacts/seal/seals/draw.ts
//
// THE DRAW SEAL: how it drew. Its answers are its starter list
// (draw-starter.json), each by its id and read in the hive's language. Its
// die presses two curls of smoke, rising.

import { answersOf, sealStarter } from '../seal-answers.js'
import type { SealDevice, SealSpec } from '../seal-decor.js'
import { declareSeal } from '../seal-words.js'
import STARTER from './draw-starter.json'

const SMOKE: SealDevice = [
  { path: 'M43 77 C33 66 55 58 46 46 C39 37 53 30 49 22', line: 7 },
  { path: 'M59 77 C53 69 67 62 61 51', line: 6 },
]

export const drawSeal: SealSpec = declareSeal('draw', { choices: answersOf(sealStarter(STARTER, 'draw')) }, SMOKE)
