// revolucionstyle.com/decor/decor.ts
//
// A DECORATION IS ITS OWN ARTIFACT.
//
// The journal is dressed with three-dimensional things: a cigar burning down,
// and whatever comes after it. Each is one artifact that carries everything
// it is — its shape, its surfaces, its motion, what a press on it does — and
// depends on no other artifact and on no frame. It imports nothing: the 3D
// library is LENT to it (`DecorContext`), so the same artifact stands alone in
// a small strip above a journal entry, alone on the whole screen, or beside
// others in a view that gathers many.
//
// A FRAME (decor-stage.ts) owns the renderer, the camera, the room light and
// where each artifact sits. An artifact owns everything from its own node
// inwards. Neither knows the other's insides.

import type * as P from '@pixi/3d'

export interface DecorContext {
  readonly pixi: typeof import('pixi.js')
  readonly p3d: typeof import('@pixi/3d')
}

/** One artifact, made and alive in some frame. */
export interface DecorInstance {
  /** Everything the artifact draws hangs from here. The frame places it. */
  readonly node: P.Container3D
  /** The room it takes, centred on its node, so a frame can lay several out
   *  and fit a camera without measuring anything. */
  readonly extent: { readonly x: number; readonly y: number; readonly z: number }
  /** How it likes to be looked at when nobody has turned it: `yaw` how far
   *  round to its right the viewer stands, `pitch` how far above, `sway` how
   *  far it drifts either way on its own. Left out, it faces the front. */
  readonly rest?: { readonly yaw: number; readonly pitch: number; readonly sway: number }
  /** It can be picked up and carried across the scene, and set down on
   *  another artifact. Left alone it goes back to its own spot. */
  readonly portable?: boolean
  /** Step its own motion. `seconds` since the last step, `time` since made. */
  update(seconds: number, time: number): void
  /** A press landed on one of its parts. The artifact decides what it means. */
  tap?(part: P.Container3D): DecorAsk | void
  /** Words for it to carry, if it is something that is written on. */
  /** `invitation` is what to say, faintly, while there are no words yet. */
  write?(words: string, invitation?: string): void
  /** Where on itself the words go, as a part of its extent (0..1 each way
   *  from its top left), so a frame can lay a writing box over it. */
  readonly page?: {
    readonly left: number; readonly top: number; readonly right: number; readonly bottom: number
    /** How many lines of its hand the page holds, so the box writes at size. */
    readonly lines: number
    /** The room between its letters, as a part of the letter's size. */
    readonly spacing: number
  }
  /** Release everything it made. The frame takes `node` out of the scene. */
  dispose(): void
}

/** What a press can ask of the frame: `write` is "let them write on me",
 *  `use` is "do with me what setting me down on the page would do". */
export type DecorAsk = 'write' | 'use'

/** One thing an aspect can be decided as. */
export interface DecorChoice {
  readonly label: string
  /** The heading it is listed under, when the choices come in families. */
  readonly group?: string
}

/**
 * AN ASPECT — something a journal page can be told about the cigar: its
 * flavour, its strength, which cigar it was. An artifact that carries one is
 * dragged onto the page; the page asks for a decision among `choices` and
 * writes it down as a line `Part: decision`. With no choices the line is
 * opened and the participant finishes it in their own words.
 */
export interface DecorAspect {
  /** The word the line opens with. */
  readonly part: string
  /** Its decision is the cigar's name: the page's first line, not a part. */
  readonly names?: boolean
  choices(): readonly DecorChoice[] | Promise<readonly DecorChoice[]>
}

/** What a decoration is before it is made: a name and a way to make it. */
export interface DecorArtifact {
  /** The word it is asked for by. */
  readonly name: string
  /** What to call it in a sentence. */
  readonly label: string
  /** One line on what a press does, for a frame that has room to say it. */
  readonly hint?: string
  /** What it tells a page when set down on one, if it is an aspect. */
  readonly aspect?: DecorAspect
  make(context: DecorContext): DecorInstance
}

export const DECOR_REGISTRY_KEY = '@revolucionstyle.com/DecorRegistry'

/** Every decoration this hive can show, by name. A module that brings a new
 *  one adds it here; no frame is edited to learn of it. */
export class DecorRegistry extends EventTarget {
  readonly #artifacts = new Map<string, DecorArtifact>()

  add(artifact: DecorArtifact): void {
    this.#artifacts.set(artifact.name, artifact)
    this.dispatchEvent(new CustomEvent('change'))
  }

  named(name: string): DecorArtifact | undefined {
    return this.#artifacts.get(name)
  }

  names(): string[] {
    return [...this.#artifacts.keys()]
  }

  /** The artifacts for these names, in the order asked, unknown names dropped.
   *  No names asks for all of them. */
  gather(names?: readonly string[]): DecorArtifact[] {
    if (!names?.length) return [...this.#artifacts.values()]
    return names.map(name => this.#artifacts.get(name)).filter((a): a is DecorArtifact => !!a)
  }
}

// ── the journal's scene ───────────────────────────────────────────────

/** The view a journal tile opens as: its decorations, in three dimensions. */
export const JOURNAL_VIEW = 'journal'
/** The mark that makes a tile open as that view. */
export const JOURNAL_KIND = 'visual:journal:scene'
export const JOURNAL_COHORT = 'journal-scene'
/** What the journal view asks for. Each is a trait (documentation/traits.md):
 *  a child tile of that name fills it, and until one does the view's own
 *  version stands. */
export const JOURNAL_TRAITS = [
  'cigar', 'scroll',
  // The aspects on the shelf, each its own artifact (aspect-decor.ts).
  'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing',
] as const

const fold = (word: string): string => word.trim().toLowerCase()

/**
 * Which decorations a tile shows, in order.
 *
 * A tile whose own name is a decoration IS that decoration: walking into the
 * `cigar` tile under the journal shows the cigar alone. Any other tile shows
 * every trait it has that some artifact answers to, because a trait is a word
 * the tile wants filled and the word is the decoration's name.
 */
export function decorWords(traits: readonly string[], ownName: string, known: (word: string) => boolean): string[] {
  const own = fold(ownName)
  if (own && known(own)) return [own]
  const out: string[] = []
  for (const trait of traits) {
    const word = fold(trait)
    if (word && known(word) && !out.includes(word)) out.push(word)
  }
  return out
}

/**
 * Write an aspect's decision into a page's words, and answer the new words.
 *
 * A naming aspect sets the first line (the cigar's name). Any other adds to
 * the line that opens `Part:` — a second flavour joins the first after a
 * comma, and a decision already there is not written twice — or starts that
 * line at the end. An empty decision only opens the line.
 */
export function writeAspect(words: string, part: string, decision: string, names = false): string {
  const lines = words.split(/\r?\n/)
  const said = decision.trim()
  const partOf = (line: string): string => /^\s*([^:：]{1,28})[:：]/.exec(line)?.[1] ?? ''
  if (names) {
    if (!said) return words
    // A first line that is blank, or is not a part, is where the name goes.
    if (!partOf(lines[0] ?? '')) lines[0] = said
    else lines.unshift(said)
    return lines.join('\n')
  }
  const at = lines.findIndex(line => fold(partOf(line)) === fold(part))
  if (at < 0) {
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
    lines.push(said ? `${part}: ${said}` : `${part}: `)
    return lines.join('\n')
  }
  if (!said) return words
  const so = lines[at].replace(/\s+$/, '')
  const have = so.replace(/^[^:：]*[:：]/, '').split(',').map(fold)
  if (have.includes(fold(said))) return words
  lines[at] = /[:：]$/.test(so) ? `${so} ${said}` : `${so}, ${said}`
  return lines.join('\n')
}
