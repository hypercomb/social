// revolucionstyle.com/decor/artifacts/brand/brand.fixtures.ts
//
// THE WAYS THE BAND BOOK IS SHOWN, for conformance and for a contact sheet:
// as it comes (tan, four bands, at rest), spread open, on cordovan leather
// with six bands, and with one band alone. Which makers lie on it is the
// catalog's, never a fixture's: a fixture shows the pad, and a pad with
// nothing written into the catalog holds one blank band.

import type { DecorFixture } from '../../kit/decor.js'
import type { BRAND_SCHEMA } from './brand-decor.js'

export const brandFixtures: readonly DecorFixture<typeof BRAND_SCHEMA>[] = [
  { name: 'at rest' },
  { name: 'open', props: { spread: true }, at: 1 },
  { name: 'cordovan, six', props: { leather: 'cordovan', bands: 6 } },
  { name: 'one band', props: { bands: 1 } },
]
