// revolucionstyle.com/decor/artifacts/seal/seals/strength.ts
//
// THE STRENGTH SEAL: how strong it was.

import type { SealSpec } from '../seal-decor.js'

export const strengthSeal: SealSpec = {
  name: 'strength', label: 'Strength', hint: 'How strong it was.',
  wax: '#a8580a', deep: '#5f2f02',
  aspect: {
    part: 'Strength',
    choices: () => ['Mild', 'Mild to medium', 'Medium', 'Medium to full', 'Full'].map(label => ({ label })),
  },
}
