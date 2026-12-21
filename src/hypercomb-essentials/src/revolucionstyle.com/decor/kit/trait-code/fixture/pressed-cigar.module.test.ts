// revolucionstyle.com/decor/kit/trait-code/fixture/pressed-cigar.module.test.ts
//
// THE FIXTURE'S MODULE (W2-00): what a tile names by signature to run the
// box-pressed cigar in place of the shipped one. It offers its artifact to
// the decoration registry EXACTLY as a shipped artifact's bee does
// (artifacts/cigar/cigar.drone.ts): once the registry is there, the word,
// the role, and the way to bring it. It registers nothing else.
//
// Bundled on its own (esbuild, everything it imports inlined, the 3D
// libraries lent to the artifact and never imported), its bytes are what a
// signature names: put in a hive's bees pool, the tile's signature runs it.
// Imported by path, it is that same module run by the specs.

import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../decor.js'
import { pressedCigar } from './pressed-cigar.test.js'

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({ name: 'cigar', role: 'beside-header', load: async () => pressedCigar })
})
