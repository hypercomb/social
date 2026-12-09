// revolucionstyle.com/decor/artifacts/seal/seals/draw.ts
//
// THE DRAW SEAL: how it drew.

import type { SealSpec } from '../seal-decor.js'

export const drawSeal: SealSpec = {
  name: 'draw', label: 'Draw', hint: 'How it drew.',
  wax: '#0f6257', deep: '#06362f',
  aspect: {
    part: 'Draw',
    choices: () => ['Tight', 'Firm', 'Just right', 'Easy', 'Loose'].map(label => ({ label })),
  },
}
