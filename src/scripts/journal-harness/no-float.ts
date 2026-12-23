// scripts/journal-harness/no-float.ts
//
// A DEVICE WITH NO FLOAT COLOUR BUFFER.
//
// WebGL 2 draws into a float texture only with `EXT_color_buffer_float`, and
// `@pixi/3d` reads it off the context Pixi made
// (`renderer.context.extensions.colorBufferFloat`) before it prefilters an
// environment or runs an effect ahead of tone mapping. Plenty of phones do not
// have it. One fixture reports it missing so the lighting that stands in is
// drawn on every run (CT10), not only on the day someone opens the journal on
// such a phone.
//
// It is done by answering for the context: `getExtension` says null for the
// name and `getSupportedExtensions` leaves it out. Nothing else about the
// context changes. It must run before Pixi asks, so the page loads it ahead of
// the scene (page-pre.ts).

/** The extension the fixture hides. */
export const FLOAT_COLOUR_BUFFER: readonly string[] = ['EXT_color_buffer_float']

/** What is patched: a WebGL context's prototype, or anything shaped like it. */
export interface GlLike {
  getExtension(name: string): unknown
  getSupportedExtensions(): string[] | null
}

const HIDDEN = Symbol.for('journal-harness:hidden-extensions')

/**
 * Make every context of this prototype report these extensions as missing.
 * Calling it again adds to what is hidden; it never wraps twice.
 */
export function hideExtensions(prototype: GlLike, names: readonly string[]): void {
  const marked = prototype as GlLike & { [HIDDEN]?: Set<string> }
  const already = marked[HIDDEN]
  if (already) { for (const name of names) already.add(name); return }
  const hidden = new Set(names)
  const getExtension = prototype.getExtension
  const getSupportedExtensions = prototype.getSupportedExtensions
  prototype.getExtension = function (this: GlLike, name: string): unknown {
    return hidden.has(name) ? null : getExtension.call(this, name)
  }
  prototype.getSupportedExtensions = function (this: GlLike): string[] | null {
    const all = getSupportedExtensions.call(this)
    return all ? all.filter(name => !hidden.has(name)) : all
  }
  Object.defineProperty(marked, HIDDEN, { value: hidden, enumerable: false })
}
