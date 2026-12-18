// revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel.fixtures.ts
//
// THE WAYS THE WHEEL IS SHOWN (CT1): as it comes (the first family at its
// notch, the chosen flavours marked), turned to another family, and with
// its marks left off. A still is taken of each.

import type { DecorFixture } from '../../kit/decor.js'
import { FAMILIES, familyTurn } from './flavour-wheel-geometry.js'
import type { WHEEL_SCHEMA } from './flavour-wheel-decor.js'

/** The family a turned wheel shows at its notch: the wheel's fruit. */
const FRUIT = Math.max(0, FAMILIES.findIndex(family => family.id === 'fruit'))

export const flavourWheelFixtures: readonly DecorFixture<typeof WHEEL_SCHEMA>[] = Object.freeze([
  { name: 'as it comes' },
  { name: 'turned to fruit', props: { turn: Math.round(familyTurn(FRUIT)) } },
  { name: 'unmarked', props: { marks: false } },
])
