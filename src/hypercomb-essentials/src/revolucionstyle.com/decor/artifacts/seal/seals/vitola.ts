// revolucionstyle.com/decor/artifacts/seal/seals/vitola.ts
//
// THE VITOLA SEAL: its shape and size.

import type { SealSpec } from '../seal-decor.js'

export const vitolaSeal: SealSpec = {
  name: 'vitola', label: 'Vitola', hint: 'Its shape and size.',
  wax: '#1f5673', deep: '#0e2e40',
  aspect: {
    part: 'Vitola',
    choices: () => ['Petit corona', 'Corona', 'Robusto', 'Toro', 'Gordo', 'Churchill', 'Lonsdale', 'Lancero', 'Panatela', 'Belicoso', 'Torpedo', 'Perfecto'].map(label => ({ label })),
  },
}
