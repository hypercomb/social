// revolucionstyle.com/decor/artifacts/seal/seals/flavour.ts
//
// THE FLAVOUR SEAL: what it tasted of, from the flavour wheel, family by
// family.

import { FLAVOR_CATEGORIES } from '../../../../wheel/flavor-data.js'
import type { SealSpec } from '../seal-decor.js'

export const flavourSeal: SealSpec = {
  name: 'flavour', label: 'Flavour', hint: 'What it tasted of.',
  wax: '#6b3a8f', deep: '#3a1c52',
  aspect: {
    part: 'Flavour',
    choices: () => FLAVOR_CATEGORIES.flatMap(family => family.flavors.map(note => ({ label: note.label, group: family.label }))),
  },
}
