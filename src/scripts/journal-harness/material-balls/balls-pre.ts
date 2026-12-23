// scripts/journal-harness/material-balls/balls-pre.ts
//
// RUNS BEFORE PIXI. With `?device=no-float` in the address the page reports
// the float colour buffer as missing (../no-float.ts) before anything asks,
// so the presets that need it are made plain and the stage draws them as a
// phone without it would. A file of its own because the no-eval page's
// policy allows no inline script.

import { FLOAT_COLOUR_BUFFER, hideExtensions, type GlLike } from '../no-float.js'

if (new URLSearchParams(location.search).get('device') === 'no-float') {
  const scope = window as unknown as Record<string, { prototype: GlLike } | undefined>
  for (const name of ['WebGL2RenderingContext', 'WebGLRenderingContext']) {
    const prototype = scope[name]?.prototype
    if (prototype) hideExtensions(prototype, FLOAT_COLOUR_BUFFER)
  }
}
