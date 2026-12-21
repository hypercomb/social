// revolucionstyle.com/decor/artifacts/seal/seal.drone.ts
//
// THE SEALS' ONE BEHAVIOUR: it offers each seal's word to the decoration
// registry (kit/registry.drone.ts) as a seal, with the way to bring it.
//
// It is the only file of the seals that registers, and it brings none of
// their code until a seal is wanted: the maker (seal-decor.ts) and the seal's
// own data file (seals/<word>.ts) are imported when the registry is asked to
// bring that word, never before. A hive that never opens the journal loads
// this small bee and nothing else of the seals.
//
// It stays awake (no `renders`, no `wakesOn`), so the words are offered
// before anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorArtifact, type DecorRegistry } from '../../kit/decor.js'
import type { SealSpec } from './seal-decor.js'

const SEAL_DRONE_KEY = '@revolucionstyle.com/SealDecorDrone'

/** The seals, in the order they stand on the shelf: each word, and the way
 *  to bring the data file that says what its seal is. */
const SEALS: readonly (readonly [string, () => Promise<SealSpec>])[] = [
  ['humidor', async () => (await import('./seals/humidor.js')).humidorSeal],
  ['flavour', async () => (await import('./seals/flavour.js')).flavourSeal],
  ['strength', async () => (await import('./seals/strength.js')).strengthSeal],
  ['wrapper', async () => (await import('./seals/wrapper.js')).wrapperSeal],
  ['vitola', async () => (await import('./seals/vitola.js')).vitolaSeal],
  ['burn', async () => (await import('./seals/burn.js')).burnSeal],
  ['draw', async () => (await import('./seals/draw.js')).drawSeal],
  ['pairing', async () => (await import('./seals/pairing.js')).pairingSeal],
]

/** Bring one seal: the maker, given the seal's own data file. */
const bringSeal = (spec: () => Promise<SealSpec>) => async (): Promise<DecorArtifact> => {
  const [{ sealDecor }, seal] = await Promise.all([import('./seal-decor.js'), spec()])
  return sealDecor(seal)
}

export class SealDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s wax seals to the decoration registry, bringing each one only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  for (const [name, spec] of SEALS) registry.offer({ name, role: 'seal', load: bringSeal(spec) })
})

window.ioc.register(SEAL_DRONE_KEY, new SealDecorDrone())
