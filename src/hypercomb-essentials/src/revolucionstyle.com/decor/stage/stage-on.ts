// revolucionstyle.com/decor/stage/stage-on.ts
//
// WHICH STAGE STANDS ON A SURFACE (W2-CT). The page's own words about the
// scene (the chrome: its header, the header's mirror for assistive tools)
// are laid on the same surface the stage draws on, and must know whether the
// room paints a header of its own and what it says. The stage says so here
// when it is made on a surface and takes it back when it lets go, so the
// chrome can ask the surface it was handed, and needs no other hand to pass
// the stage to it.
//
// Pure bookkeeping: no library, no page, nothing drawn. A surface holds one
// stage at a time; the one made last stands.

import type { DecorProps, DecorRole, DecorSpoken } from '../kit/decor.js'

/** What the page's words ask of the stage standing on their surface. */
export interface StageSpeaking {
  /** The artifacts standing, by word. */
  readonly names: readonly string[]
  /** Where one belongs (`DecorRole`); null for a word not standing. */
  role(name: string): DecorRole | null
  /** The words one painted (`DecorInstance.spoken`); null where it paints
   *  none or is not standing. */
  spoken(name: string): DecorSpoken | null
  /** Show one with other props, without making it again. */
  set(name: string, props: DecorProps): void
}

const standing = new WeakMap<HTMLElement, StageSpeaking>()

/** A stage stands on this surface now. */
export function standOn(host: HTMLElement, stage: StageSpeaking): void {
  standing.set(host, stage)
}

/** A stage let go of this surface. Another made on it since keeps it. */
export function leaveFrom(host: HTMLElement, stage: StageSpeaking): void {
  if (standing.get(host) === stage) standing.delete(host)
}

/** The stage standing on this surface, if one does. */
export function stageOn(host: HTMLElement): StageSpeaking | null {
  return standing.get(host) ?? null
}
