// revolucionstyle.com/decor/artifacts/seal/seals/pairing.ts
//
// THE PAIRING SEAL: what was had with it, in the participant's own words.
// It offers nothing to choose among, so pressing it opens the line and hands
// over the pen.

import type { SealSpec } from '../seal-decor.js'

export const pairingSeal: SealSpec = {
  name: 'pairing', label: 'Pairing', hint: 'What you had with it, in your own words.',
  wax: '#34408f', deep: '#1a2152',
  aspect: { part: 'Pairing', choices: () => [] },
}
