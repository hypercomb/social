// revolucionstyle.com/decor/kit/scene.ts
//
// THE SCENE HANDLE — what an artifact may ask of the scene that hosts it.
//
// An artifact owns everything from its own node inwards and knows no frame
// (decor.ts). But a cigar must hold its smoke still when asked for less
// motion, a seal must put its answer into the entry, a pen must keep the ink
// someone chose for it. Each of those is something the scene already does on
// an artifact's behalf. This file names them, once, as the one thing an
// artifact is handed besides the lent libraries: `DecorContext.scene`.
//
// ONE HANDLE PER ARTIFACT. The scene hands each artifact its own, so what is
// asked is asked as that artifact: its word, its place, its tile.
//
// IT MAY BE ABSENT. A bare stage, a still for the wall and a harness host
// nothing. An artifact stands without a handle: it shows its defaults, in the
// base look (journal-look `LOOK`), at full quality, with no content behind
// any signature, and asks nobody.
//
// ASKED ONE WAY, TOLD THE OTHER. The handle is what an artifact ASKS of the
// scene. What the frame TELLS an artifact is said on the artifact itself
// (decor.ts `DecorInstance`): a pointer over it (`hovered`), picked up or
// set down (`carried`), shown with other props (`set`), and what a press on
// it does, by name, which the frame reads off it (`acts`). Version 3 of the
// contract added those to the artifact and nothing to this handle.
//
// TYPES ONLY. Nothing here runs. The frame and the view implement it between
// them; where each member comes from today:
//
//   member          lent today by
//   ──────────────  ─────────────────────────────────────────────────────
//   word, anchor    the stage's seat and spot (decor-stage.ts `spot`), the
//                   view's layout (journal-scene.drone.ts `#layout`)
//   level, enter,   the view: a tile that IS a decoration shows it alone,
//   back            and `#leave` is the one way out
//   tier            the stage (its quality tiers)
//   calm            nobody yet: reduced motion is new with version 2
//   look            nobody yet: there is one room today, and its colours are
//                   written into the stage and the artifacts. The view lends
//                   it once a room is a setting: the base look with that
//                   setting's overrides laid over it (journal-look `lookWith`)
//   t               the view (`#invitation` reads the words it hands over)
//   ask             the stage's `onAsk`, raised from a press (`tap`)
//   hold            the stage's `still(name, held)`
//   draft           the view: `#written`, `writeAspect`, `#keep`
//   keep            the view keeps a written artifact's words on its own
//                   tile (`page` slot); settings go the same way (`decor`)
//   resource        nobody yet for an artifact. The view reads its own kept
//                   words from the store by signature (`#pageAt`), and reads
//                   for an artifact the same way
//   watch           the registry's and the lineage's `change`, the resize

import type { Look } from '../look/journal-look.js'
import type { DecorAnchorName, DecorAsk, DecorTier, DecorValue } from './decor.js'

/**
 * THE ENTRY IN PROGRESS, as an artifact sees it: what is held under a word.
 *
 * The word is an aspect's (`flavour`, `burn`) or one of the entry's own
 * (which cigar, how many minutes). What is held is a list of typed values:
 * an aspect's answers (a starter value's id where it has one, else the words
 * as typed), a rating or the minutes as a number, a picture or the cigar as
 * a signature. An artifact never sees the entry's document, the tile it is
 * kept on or the store; it reads and writes by word, and the scene keeps
 * what it writes however the scene is left.
 */
export interface DecorDraft {
  /** What the entry holds under a word, in the order it was put there.
   *  Nothing held is an empty list. */
  read(word: string): readonly DecorValue[]
  /** Put a value under a word, after what is there. Put twice, it is held once. */
  add(word: string, value: DecorValue): void
  /** Take a value back from under a word. */
  remove(word: string, value: DecorValue): void
  /** Hold exactly these under a word: a rating, the minutes, the one cigar. */
  set(word: string, values: readonly DecorValue[]): void
  /** Be told the word whenever what is held under it changes, whoever
   *  changed it. Answers the way to stop being told. */
  watch(listener: (word: string) => void): () => void
}

/** What one artifact may ask of the scene that hosts it. */
export interface DecorScene {
  /** The contract the scene speaks (decor.ts `DECOR_CONTRACT_VERSION`). */
  readonly version: number
  /** The word this artifact was asked for by. */
  readonly word: string
  /** Where it stands: its role's anchor, or the shelf while it waits there. */
  readonly anchor: DecorAnchorName
  /** How many presses in from the room it is shown: 0 is the room itself.
   *  Never more than `DECOR_DEPTH_LIMIT`. */
  readonly level: number
  /** How much the frame is drawing. An artifact spends accordingly. */
  readonly tier: DecorTier
  /** Less motion was asked for: changes cross-fade and smoke holds still. */
  readonly calm: boolean
  /** The look of the room it stands in: every colour of the look, with the
   *  setting's overrides laid over the base (journal-look `lookWith`). An
   *  artifact paints from this and never from the base look it could import,
   *  or it would paint daylight ink in the evening lounge. It changes when
   *  the setting does (`watch`). With no handle, the base look is the look. */
  readonly look: Look

  /** A word of the journal in the participant's language, by its key; the
   *  key itself when nobody has the word. `{token}` is filled from `params`. */
  t(key: string, params?: Record<string, string | number>): string

  /** Ask what a press can ask, at a moment of the artifact's own choosing. */
  ask(ask: DecorAsk): void
  /** Hold it facing the front (while it is written on or worked), or let it go. */
  hold(held: boolean): void
  /** Step one press in, to its depth. False when it states none or the
   *  scene already stands as deep as it goes. */
  enter(): boolean
  /** Step back one level; from the level the scene was entered at, leave. */
  back(): void

  /** The entry in progress. */
  readonly draft: DecorDraft
  /** Keep some of its props as its own tile's version of it (the tile's
   *  settings document). The scene checks them against its schema, keeps
   *  what the schema takes, and shows them by calling its `set`. */
  keep(props: Readonly<Record<string, DecorValue>>): void

  /** The content a signature names: what a field of kind `signature` (a
   *  picture, a cigar's record) refers to. Null when the hive does not hold
   *  it, and for anything that is not a signature; it never rejects. The
   *  artifact is never made to wait for it: it shows its plain version, and
   *  the content when it comes. The scene reads the store; an artifact never
   *  does. */
  resource(signature: string): Promise<Blob | null>

  /** Be told when anything it reads above changes (its place, the level,
   *  the tier, calm, the look). Answers the way to stop being told. */
  watch(listener: () => void): () => void
}
