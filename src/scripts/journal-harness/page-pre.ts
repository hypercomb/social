// scripts/journal-harness/page-pre.ts
//
// RUNS BEFORE PIXI. The page loads this script ahead of the scene's bundle,
// so a fixture that says the device has no float colour buffer has already
// made the browser say so by the time Pixi asks (no-float.ts). A file of its
// own because the no-eval page's policy allows no inline script.

import { fixtureNamed } from './fixtures.js'
import { FLOAT_COLOUR_BUFFER, hideExtensions, type GlLike } from './no-float.js'

const fixture = fixtureNamed(new URLSearchParams(location.search).get('fixture') ?? '')
if (fixture?.floatColourBuffer === false) {
  const scope = window as unknown as Record<string, { prototype: GlLike } | undefined>
  for (const name of ['WebGL2RenderingContext', 'WebGLRenderingContext']) {
    const prototype = scope[name]?.prototype
    if (prototype) hideExtensions(prototype, FLOAT_COLOUR_BUFFER)
  }
}
