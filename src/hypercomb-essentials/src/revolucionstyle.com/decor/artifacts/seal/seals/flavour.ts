// revolucionstyle.com/decor/artifacts/seal/seals/flavour.ts
//
// THE FLAVOUR SEAL: what it tasted of. Its die presses the wheel's rosette.
//
// THE SMALL WAY IN, NOTHING MORE (W3-R16). The flavour wheel
// (wheel/flavor-wheel.drone.ts and its service) is the one place a flavour is
// chosen, with its own families, selection and keys: in the room, on the
// flat page, on the phone's post page and as the wall's filter. Pressed, or
// set down on the page, this seal's word goes to the choices seam
// (scene/seams/choices.ts), which hands it to the wheel (`wheel:open`, with
// what the page already says) and writes onto the page what the wheel has
// selected, by each flavour's id. The picker panel is never opened for it
// while a wheel is listening, and with none it deals none of the wheel's
// flavours (the seam's `wheel`).
//
// IT KEEPS NO LIST OF ITS OWN. Its answers are the wheel's own list, read
// live through the wheel (wheel/flavor-data.ts `flavourAnswers`), the same
// list the wheel's artifact answers with: no flavour is written here, and
// the private copy this seal once kept is gone.
//
// DECLARED DEBT (W1-23, until the scene changes). The seal should answer
// nothing (`noAnswers`, seal-answers.ts): the wheel is asked, not the seal.
// It answers with the wheel's list for one reason only:
// journal-scene.drone.ts `#setDown` opens a bare line for an aspect with no
// answers, before the seam is ever asked, so a seal with none would never
// open the wheel when it is set down. The same answers also feed
// scene/seams/draft.ts `startersOf`, which keeps the flavours' ids. When the
// scene hands the wheel's word (`FLAVOUR_WORD`) to the seam before that
// short-circuit, and `startersOf` reads `FLAVOUR_STARTER` for it, this
// becomes `noAnswers` and the spec asserts the seal answers nothing.

import { flavourAnswers } from '../../../../wheel/flavor-data.js'
import type { SealDevice, SealSpec } from '../seal-decor.js'
import { declareSeal } from '../seal-words.js'

/** The wheel's rosette: eight petals about a boss. */
const ROSETTE: SealDevice = [
  { dot: [50, 50, 6.5] },
  ...Array.from({ length: 8 }, (_, i): { dot: readonly [number, number, number] } => {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2
    return { dot: [50 + Math.cos(a) * 19, 50 + Math.sin(a) * 19, 7] }
  }),
]

export const flavourSeal: SealSpec = declareSeal('flavour', { choices: flavourAnswers }, ROSETTE)
