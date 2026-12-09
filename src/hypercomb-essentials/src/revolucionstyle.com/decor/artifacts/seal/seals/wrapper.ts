// revolucionstyle.com/decor/artifacts/seal/seals/wrapper.ts
//
// THE WRAPPER SEAL: the leaf it was wrapped in.

import type { SealSpec } from '../seal-decor.js'

export const wrapperSeal: SealSpec = {
  name: 'wrapper', label: 'Wrapper', hint: 'The leaf it was wrapped in.',
  wax: '#4d6418', deep: '#28350a',
  aspect: {
    part: 'Wrapper',
    choices: () => ['Claro', 'Connecticut', 'Natural', 'Colorado', 'Colorado maduro', 'Habano', 'Sumatra', 'Maduro', 'Oscuro'].map(label => ({ label })),
  },
}
