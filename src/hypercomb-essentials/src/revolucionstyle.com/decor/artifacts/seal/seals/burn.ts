// revolucionstyle.com/decor/artifacts/seal/seals/burn.ts
//
// THE BURN SEAL: how it burned.

import type { SealSpec } from '../seal-decor.js'

export const burnSeal: SealSpec = {
  name: 'burn', label: 'Burn', hint: 'How it burned.',
  wax: '#b23a12', deep: '#651a04',
  aspect: {
    part: 'Burn',
    choices: () => ['Razor even', 'Even', 'A little wavy', 'Canoed', 'Needed relighting'].map(label => ({ label })),
  },
}
