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
// contract added those to the artifact and nothing to this handle. Version 5
// (seats) tells a HOST on the artifact (`seated`, `tapSeat`) and lets a
// GUEST ask here whose seat it sits in (`seat`).
//
// TYPES ONLY. Nothing here runs. The frame and the view implement it between
// them. Since W2-CT the STAGE lends every artifact it makes a handle of its
// own (stage/decor-stage.ts `#handle`), and the scene may lend the members
// only it can (`DecorStageSetup.lend`). Where each member comes from:
//
//   member          lent by
//   ──────────────  ─────────────────────────────────────────────────────
//   version, word   the stage: the contract it speaks, the seat's word
//   anchor          the stage: where the seat stands (its anchor, else its
//                   role's), and `watch` is told when it is stood elsewhere
//   seat            the stage: the seat of another artifact it sits in while
//                   it sits in one (version 5), and `watch` is told when it
//                   is stood in one or taken out
//   level, enter,   the scene, through `lend`: a tile that IS a decoration
//   back            shows it alone, and `#leave` is the one way out. Not
//                   lent, the room itself (0), nothing to enter, no way back
//   tier            the stage (its quality tiers)
//   calm            the stage: `prefers-reduced-motion`, and its writable
//                   `calm` (the reach sets it); `watch` is told
//   look            the stage: the room's look (journal-look `lookWith`)
//   locale          the stage: the I18n provider's language, else the page's;
//                   `watch` is told when the page's language changes
//   headerSpan,     the stage, read when asked: where the room's header is
//   pixelsPerUnit   drawn, and how large the artifact itself is drawn
//   t               the stage: the journal's words (journal-words.ts)
//   ask             the stage's `onAsk`, as a press would raise it
//   hold            the stage's `still(name, held)`
//   draft           the scene, through `lend`; not lent, the stage keeps one
//                   of its own that every artifact it makes reads and writes
//                   (its stills included), so what one sets another sees
//   keep            the scene, through `lend`; not lent, nothing is kept
//   resource        the scene, through `lend`; not lent, nothing is held
//   watch           the stage, as above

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
  /** Where it stands: its role's anchor, or the shelf while it waits there.
   *  While it sits in a seat it still names the anchor it would stand at
   *  were it taken out. */
  readonly anchor: DecorAnchorName
  /** The seat it sits in, while it sits in one (version 5, decor.ts
   *  `DecorSeat`): the word of the artifact that lends the place, and what
   *  that artifact calls the seat. It says where it is and nothing of what
   *  lends it: a guest never reaches its host. An artifact reads it to hold
   *  itself as a thing laid down (its smoke rising from where it lies, no
   *  posture of its own), and a guest that a seat ASKED for reads it to
   *  show what it was made with rather than what the entry chose. It
   *  changes when it is stood in a seat or taken out (`watch`). Absent
   *  while it stands in the room itself, and where the frame fills no seats. */
  readonly seat?: { readonly host: string; readonly name: string }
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
  /** The participant's language (version 4), as the app keys it (`en`,
   *  `ja`): what a date or a list is written in. It changes when they
   *  choose another (`watch`). Absent where the scene cannot say; an
   *  artifact then reads the page's own `lang`. */
  readonly locale?: string
  /** Where the room's header is drawn (version 4), in the world's units
   *  (stage/stage-room.ts `WORLD_PER_METRE`): its middle and how wide and
   *  tall it is. What a thing beside the header reaches across (the
   *  cigar's smoke). Read when it is needed: it follows the layout without
   *  `watch` being told. Absent while no header stands. */
  readonly headerSpan?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  /** How many CSS pixels one of the artifact's own units is drawn across
   *  now (version 4): what a picture of it is painted for, so it is sharp
   *  and no larger than it needs to be. Read when it is needed. 0 before
   *  the frame has placed it; absent where the frame cannot say. */
  readonly pixelsPerUnit?: number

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

  /** Be told when anything it reads above changes (its place, the seat it
   *  sits in, the level, the tier, calm, the look, the language). Answers
   *  the way to stop being told. */
  watch(listener: () => void): () => void
}
