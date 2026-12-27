// revolucionstyle.com/decor/kit/decor.ts
//
// THE ARTIFACT CONTRACT, VERSION 6 (CT1 in
// documentation/cigar-journal-master-plan.md, section 6; version 3 is the
// one revision gate G1 allowed, section 9.2; version 4 is W2-00's, D-38;
// version 5 is W3-R01's, seats, documentation/journal-traits-and-units.md
// section 3.7; version 6 is the one look's, an answer's own picture).
//
// A DECORATION IS ITS OWN ARTIFACT.
//
// The journal is dressed with three-dimensional things: a cigar burning down,
// a sheet to write on, a seal for each thing a page can be told. Each is one
// artifact that carries everything it is (its shape, its surfaces, its
// motion, what a press on it does) and depends on no other artifact and on no
// frame. It imports no renderer: the 3D library is LENT to it
// (`DecorContext`), so the same artifact stands alone in a small strip above
// a journal entry, alone on the whole screen, as a still on the wall, or
// beside others in a room that gathers many.
//
// A FRAME (the stage) owns the renderer and the camera. A SETTING (below)
// owns the light, the ground and where each role stands. An artifact owns
// everything from its own node inwards. None knows another's insides.
//
// WHAT VERSION 2 ADDS. Everything version 1 had keeps its name and its
// meaning, and every addition is optional in the types, so an artifact
// written against version 1 is still an artifact. What is new:
//
//   - a ROLE: where the artifact belongs in a room;
//   - a PROPS SCHEMA with `make(context, props)` and `set(props)`: one
//     artifact shows a particular cigar or a particular ink without being
//     made again;
//   - the SETTINGS DOCUMENT a tile keeps in its `decor` slot: the tile's own
//     version of the artifact, typed fields only, never code;
//   - DEPTH, a STILL for the wall, FIXTURES;
//   - the SETTING contract: light, ground, exposure, an anchor for every
//     role and the shelf, look overrides, the setting's own traits;
//   - the REGISTRY RULE: a dedicated artifact registered for a word stands
//     in place of the generic seal for that word, and the seals are not
//     edited;
//   - CONFORMANCE (`conformDecor`, `conformSetting`): what an artifact or a
//     setting is run through, by its fixtures, before it is let into a room.
//
// WHAT VERSION 3 ADDS (gate G1: what the four pilots and the two settings
// found missing once they were built). Every addition is optional again, so
// whatever conformed to version 2 conforms to version 3 as it is:
//
//   - two NOTICES a frame gives what it handles (`hovered`, `carried`): a
//     pointer is over it, it is picked up or set down. The seals and the
//     pen each asked for them; neither can know it from inside itself;
//   - named ACTS (`DecorAct`): what a press on it does, by name, so a route
//     with no pointer (the keys, an assistive tool, a finger too broad for
//     a small part) offers each and does it. The cigar asked (a puff, the
//     ash), the pen needs the same for its ink, its nib and its cap;
//   - what a room SETS OUT (`DecorSettingRecord.setOut`): the roles it
//     stands at their anchors, everything else waiting on the shelf. The
//     daylight desk and the setting seam each wrote it for themselves;
//   - `write` from a thing with no page of its own (a tool) asks to write
//     on the room's surface (`DecorAsk`), as the pen asked;
//   - the role `frame` is said to be the photo frame, a thing standing in
//     the room, as both settings read it;
//   - the settings document may name the artifact MODULE the tile runs
//     (`DecorSettingsDocument.module`, D-38: a trait is replaced by
//     swapping the tile's code): a signature, a reference and never code,
//     run only once admitted to the hive's own bees pool, else the shipped
//     artifact stands. The reader answers it (`DecorSettingsRead.module`);
//   - `JOURNAL_TRAITS` is gone: the view's traits are derived from the
//     registry (scene/seams/traits.ts), and nothing but specs read it.
//
// WHAT VERSION 4 ADDS (W2-00, D-38: "we should be able to replace traits by
// swapping the tile code"; and W2-CT, what the contract and the scene still
// owed the pilots). Every addition is optional, so whatever conformed to
// version 3 conforms to version 4 as it is. From W2-CT:
//
//   - an instance may SAY ITS WORDS (`DecorInstance.spoken`): what it
//     painted, said for the page's mirror (assistive tools). The header does;
//   - it may say the PROPS IT SHOWS NOW (`showing`), after every set and
//     whatever the entry chose, so a frame that makes it a second time (a
//     still, a context got back) makes it as it stands, not as it came;
//   - its page may SET ITS WORDS (`page.typeset`) and TURN to a page of
//     them (`page.show`), so a writing box shows the lines it will paint,
//     as heavy as it will paint them (`DecorTypeset.stroke`);
//   - the context may lend the RENDERER the frame draws with
//     (`DecorContext.renderer`), so nothing asks the browser for a second
//     WebGL context to learn what the device can do;
//   - the scene handle may say the LANGUAGE, the HEADER'S SPAN and how large
//     the artifact is DRAWN (scene.ts `locale`, `headerSpan`,
//     `pixelsPerUnit`);
//   - an anchor may name each of its PLACES (`DecorAnchor.places`), where a
//     `step` would put them all on one line;
//   - a text field may be TAKEN ON ONE LINE and CUT to its length
//     (`oneLine`, `cut`) rather than refused, as a tile's title must be;
//   - `unwriteAspect` takes a decision back out of a page's words, beside
//     `writeAspect` that puts one in.
//
// And from W2-00, the module door:
//
//   - the registry BRINGS AN ARTIFACT MODULE BY ITS SIGNATURE
//     (`DecorRegistry.module`, `DecorModuleAnswer`): the module a tile's
//     settings document names. The module offers its artifact here exactly
//     as a shipped one does (`offer`, from its own code). While it is run,
//     what is offered FOR THE WORD IT WAS ASKED ABOUT is held as THAT
//     MODULE'S: it never stands for the word, never displaces the artifact
//     the package offers, and is handed only to whoever asked for that
//     signature. An offer for any other word meanwhile, the module's or a
//     shipped bee's, goes to the words as always, but only into a place
//     nothing holds: it is never lost and never displaces. It is heard until
//     its evaluation settles (or a cap), not only until its asker is
//     answered, so a module given up on (`failed`) that offers late never
//     reaches the word. It is run at most once a page (a new version is a
//     new signature), and what it brings is checked as any offer is: it
//     answers to the word and stands in the role of the word's own artifact.
//     Whether it may run at all is asked before it is run, by whoever runs
//     it (kit/trait-code/trait-code.ts): only a signature in the hive's own
//     bees pool, not held by the brood, marked as an artifact module and not
//     already running as a bee, ever reaches `module`.
//
// WHAT VERSION 5 ADDS (W3-R01: one artifact holds another, and neither
// imports the other). Every addition is optional, so whatever conformed to
// version 4 conforms to version 5 as it is:
//
//   - an instance may offer SEATS (`DecorInstance.seats`, `DecorSeat`):
//     named places on itself where another artifact may be stood. A seat
//     says where it is, how much room it has, which way its guest lies, and
//     what it takes: words, roles, or anything. The ashtray's rest takes the
//     cigar, a box takes the seals, a tray the tools;
//   - a seat is FILLED BY THE FRAME, never by the artifact that offers it.
//     The guest is an artifact brought by its word like any other (the
//     registry, and the tile's own module where its settings name one,
//     D-38), made by its own code with its own tile's settings. The host
//     lends a place and holds nothing: it imports no other artifact, makes
//     none, and is no parent of its guest. A seat nothing was brought for
//     stays empty;
//   - a seat may ASK FOR ITS GUEST (`DecorSeat.asks`): a word and the props
//     to show it with, where the host itself says what stands there and how
//     many (a humidor's cigars, each its own vitola). The frame brings the
//     word and makes it; the host still makes nothing;
//   - two NOTICES for the host: a seat of its was filled or emptied
//     (`seated`), and a press landed on a guest it asked for (`tapSeat`);
//   - `seatTakes` and `isDecorSeat`: the one reading of what a seat takes
//     and of whether a seat is one, for every frame.
//
// A guest learns it sits in a seat from its scene handle (scene.ts `seat`).
//
// WHAT VERSION 6 ADDS (the one look: each answer is shown as the thing
// itself, in a chooser's row, on the journal's screen and in the App). The
// one addition is optional, so whatever conformed to version 5 conforms to
// version 6 as it is:
//
//   - an aspect may PICTURE ITS ANSWERS (`DecorAspect.pictures`,
//     `AnswerPictures`): whether an answer has a picture at all, the picture
//     the package ships for it (a signature, never bytes), everything the
//     entry's own picture is painted from (a source, texture-cache.ts), and
//     the painting itself, as work that can be put down between frames
//     (spread.ts). Whoever shows a row asks with an `AnswerPictureAsk`: the
//     answer, the entry's seed (entry-seed.ts), the room it has and the look
//     it is shown in. An aspect that pictures nothing leaves it out, and its
//     answers are words as before. `isAnswerPictures` is the one reading of
//     whether pictures are pictures, for conformance and for every frame.
//
// What an artifact may ask of the scene that hosts it is the scene handle,
// scene.ts.
//
// COLOUR IS THE LOOK'S (look/journal-look.ts, CT7). This file writes no
// colour and keeps no second list of the look's names: a colour is always
// `#rrggbb` as the look writes one (`Hex`, `isHex`), a lamp and the ground
// name a colour of the look (`LookToken`), and the quality tiers are the
// look's (`Tier`). The look imports nothing, so nothing comes round.

import type * as P from '@pixi/3d'
import { LOOK, isHex, type Hex, type Look, type LookToken, type Tier } from '../look/journal-look.js'
import type { PaintCanvas } from './canvas-texture.js'
import type { DecorScene } from './scene.js'
import type { Spread } from './spread.js'
import type { DecorSource } from './texture-cache.js'

/** The version of this contract. A scene says which one it speaks
 *  (`DecorScene.version`), and a settings document which one wrote it. A
 *  document an earlier version wrote is read as it is: its fields are typed
 *  values whatever wrote them (kit/settings/ reads any version from 1). */
export const DECOR_CONTRACT_VERSION = 6

// ── roles, anchors, tiers ─────────────────────────────────────────────

/**
 * WHERE AN ARTIFACT BELONGS IN A ROOM. A role is a place, never a behaviour:
 * the journal's header, the small thing beside the header, the surface that
 * is written on, a tool, a seal, a prop, a stack of earlier sheets, the press
 * that posts, a frame. A setting has an anchor for every one of them, so a
 * new artifact is placed by stating its role and no setting is edited for it.
 *
 * The role `frame` is the PHOTO FRAME: a picture of the smoke standing in
 * the room, a thing the size of a frame on a table like any other. It is
 * never the frame that draws the scene (the stage, above), and never the
 * room's backdrop.
 */
export const DECOR_ROLES = [
  'header', 'beside-header', 'surface', 'tool', 'seal', 'prop', 'stack', 'press', 'frame',
] as const
export type DecorRole = typeof DECOR_ROLES[number]

/** The shelf is an anchor and not a role: where anything waits until it is
 *  reached for, whatever its role. */
export const DECOR_SHELF = 'shelf'
/** Every place a setting names: one for each role, and the shelf. */
export const DECOR_ANCHORS = [...DECOR_ROLES, DECOR_SHELF] as const
export type DecorAnchorName = typeof DECOR_ANCHORS[number]

/** How much the frame is drawing: the stage's quality tiers. The list is the
 *  look's (`TIERS`), named once there. */
export type DecorTier = Tier

/** One press goes one level in, and a scene is never more than this many
 *  levels in from the room. */
export const DECOR_DEPTH_LIMIT = 2

// ── what an artifact is lent ──────────────────────────────────────────

export interface DecorContext {
  readonly pixi: typeof import('pixi.js')
  readonly p3d: typeof import('@pixi/3d')
  /** The extended 3D library, when the frame was lent it. It is large and
   *  arrives late, so an artifact that wants it draws its plain version while
   *  this is absent, and never waits for it. */
  readonly extras?: typeof import('@pixi/3d/extras')
  /** The renderer the frame draws with, lent (version 4) so that an
   *  artifact reads what the device can do off it (look/materials.ts
   *  `materialSupport`) and never asks the browser for a context of its own:
   *  a cold page holds the one WebGL context the stage made. It is the
   *  frame's: an artifact never draws with it, resizes it or lets it go.
   *  Absent where the frame lends none (a spec, a conformance run). */
  readonly renderer?: import('pixi.js').Renderer
  /** What it may ask of the scene that hosts it (scene.ts). Absent where
   *  nothing hosts it: a bare stage, a still, a harness. An artifact stands
   *  without it: at its defaults, in the base look, at full quality. */
  readonly scene?: DecorScene
}

// ── props: the typed fields one artifact varies by ────────────────────
//
// TYPED FIELDS ONLY, NEVER CODE. Everything that makes one cigar differ from
// another, or one tile's pen from the next, is a value of one of six kinds.
// A value is a string, a number or a yes-or-no. Nothing here is ever run,
// read as markup, or resolved as a name: a field that carries anything else
// is refused and the artifact's own default stands.

/** One value of a typed field. */
export type DecorValue = string | number | boolean
/** The values an artifact is shown with, by field. */
export type DecorProps = Readonly<Record<string, DecorValue>>

/** One field an artifact varies by: its kind, the value it has when nobody
 *  says otherwise, and the bounds a value must keep. */
export type DecorField =
  /** Words on one line. No longer than `max` (240 when left out). Words
   *  that break the line or run past `max` are refused, unless the field
   *  says how to take them (version 4): `oneLine`, every run of breaks and
   *  spaces is one space and the ends are trimmed; `cut`, words past `max`
   *  are cut there, never inside a letter. A tile's title is taken so: it is
   *  never refused, so a long one never leaves the old one up. */
  | { readonly kind: 'text'; readonly default: string; readonly max?: number; readonly oneLine?: boolean; readonly cut?: boolean }
  /** A finite number, within `min` and `max` where they are given. */
  | { readonly kind: 'number'; readonly default: number; readonly min?: number; readonly max?: number }
  | { readonly kind: 'flag'; readonly default: boolean }
  /** One of `options`. */
  | { readonly kind: 'choice'; readonly default: string; readonly options: readonly string[] }
  /** A colour as `#rrggbb`, the one form the look writes a colour in. A
   *  default comes from the look, never a literal. */
  | { readonly kind: 'colour'; readonly default: Hex }
  /** A reference to content: a signature, or empty for none. The artifact
   *  never reaches a store for it. It asks the scene that hosts it
   *  (`DecorScene.resource`), and shows its plain version while the content
   *  is on its way, where the hive does not hold it, and where nothing hosts
   *  the artifact at all. */
  | { readonly kind: 'signature'; readonly default: string }

/** An artifact's props schema: its fields by name. */
export type DecorPropsSchema = Readonly<Record<string, DecorField>>

/** The value a field holds. */
export type DecorFieldValue<F extends DecorField> =
  F extends { readonly kind: 'number' } ? number
  : F extends { readonly kind: 'flag' } ? boolean
  : F extends { readonly kind: 'choice'; readonly options: readonly (infer Option extends string)[] } ? Option
  : F extends { readonly kind: 'colour' } ? Hex
  : string

/** The props a schema describes, every field present. */
export type DecorPropsOf<S extends DecorPropsSchema> = { readonly [Name in keyof S]: DecorFieldValue<S[Name]> }

/** Why a value was not taken. */
export type DecorRefusalReason =
  /** What was handed over is not a record of fields at all. */
  | 'document'
  /** The schema has no field of that name. */
  | 'unknown'
  /** Not the field's kind of value: a number where words go, or anything
   *  that is not a typed value (an object, a list, a function). */
  | 'kind'
  /** A number out of bounds, or words past their length. */
  | 'range'
  /** Not one of the field's options. */
  | 'option'
  /** Malformed: a colour that is not `#rrggbb`, a signature that is not one,
   *  words carrying control characters. */
  | 'shape'

export interface DecorRefusal {
  /** The field refused; empty when the whole document was. */
  readonly field: string
  readonly why: DecorRefusalReason
}

/** Props checked against a schema: every field present, and what was refused. */
export interface DecorPropsRead<S extends DecorPropsSchema = DecorPropsSchema> {
  readonly props: DecorPropsOf<S>
  readonly refused: readonly DecorRefusal[]
}

const TEXT_MAX = 240
const CONTROL = /[\u0000-\u001f\u007f]/
const SIGNATURE = /^[0-9a-f]{64}$/
const FIELD_KINDS: readonly string[] = ['text', 'number', 'flag', 'choice', 'colour', 'signature']

/** A record made by a literal or by reading JSON, and nothing cleverer. */
const isRecord = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const kin = Object.getPrototypeOf(value)
  return kin === Object.prototype || kin === null
}

/** Words as a text field that says how takes them (`oneLine`, `cut`); any
 *  other value, or a field that says nothing, as it is. */
function normalised(field: DecorField, value: unknown): unknown {
  if (field.kind !== 'text' || typeof value !== 'string') return value
  let words = value
  if (field.oneLine === true) words = words.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim()
  const max = field.max ?? TEXT_MAX
  if (field.cut === true && words.length > max) {
    let end = max
    // Never between the two halves of one letter.
    const unit = words.charCodeAt(end - 1)
    if (unit >= 0xd800 && unit <= 0xdbff) end--
    words = words.slice(0, end)
  }
  return words
}

/** Why a field refuses a value, or null when it takes it. */
function refuses(field: DecorField, value: unknown): DecorRefusalReason | null {
  switch (field.kind) {
    case 'text':
      if (typeof value !== 'string') return 'kind'
      if (CONTROL.test(value)) return 'shape'
      return value.length > (field.max ?? TEXT_MAX) ? 'range' : null
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return 'kind'
      return value < (field.min ?? -Infinity) || value > (field.max ?? Infinity) ? 'range' : null
    case 'flag':
      return typeof value === 'boolean' ? null : 'kind'
    case 'choice':
      if (typeof value !== 'string') return 'kind'
      return field.options.includes(value) ? null : 'option'
    case 'colour':
      if (typeof value !== 'string') return 'kind'
      return isHex(value) ? null : 'shape'
    case 'signature':
      if (typeof value !== 'string') return 'kind'
      return value === '' || SIGNATURE.test(value) ? null : 'shape'
    default:
      return 'kind'
  }
}

/**
 * THE ONE CHECK between anything that is handed over as props (a tile's
 * settings, a fixture, a picker's choice) and an artifact. It answers props
 * with every field of the schema present: the value given where the field
 * takes it, the field's default where nothing was given or what was given
 * was refused. Unknown fields and anything that is not a typed value are
 * refused, and each refusal is listed.
 *
 * An artifact with no schema has no props: everything given is refused.
 */
export function decorProps<S extends DecorPropsSchema>(schema: S | undefined, given?: unknown): DecorPropsRead<S> {
  const fields: DecorPropsSchema = schema ?? {}
  // Built on a bare record, so no field name can reach anything inherited.
  const taken: Record<string, DecorValue> = Object.create(null)
  // A schema is not trusted to be one (conformance reads broken ones): a
  // field that is nothing has no default, and that is said there, not thrown here.
  for (const name of Object.keys(fields)) taken[name] = (fields[name] as DecorField | null | undefined)?.default as DecorValue
  const refused: DecorRefusal[] = []
  if (given !== undefined && given !== null) {
    if (!isRecord(given)) refused.push({ field: '', why: 'document' })
    else {
      for (const name of Object.keys(given)) {
        const field = Object.prototype.hasOwnProperty.call(fields, name) ? fields[name] : undefined
        const value = field ? normalised(field, given[name]) : given[name]
        const why = field ? refuses(field, value) : 'unknown'
        if (why) refused.push({ field: name, why })
        else taken[name] = value as DecorValue
      }
    }
  }
  return { props: { ...taken } as DecorPropsOf<S>, refused }
}

/** The props an artifact has when nobody says otherwise. */
export const decorDefaults = <S extends DecorPropsSchema>(schema: S | undefined): DecorPropsOf<S> =>
  decorProps(schema).props

// ── the settings document: a tile's own version of an artifact ────────
//
// The tile that fills an artifact's trait (the journal's child of that name)
// may carry its own version of it: a settings document, kept as a resource,
// whose signature the tile's layer holds in its `decor` slot. Every change is
// a new document and a commit, so a tile's versions are in its history. The
// document holds typed fields and nothing else.

/** The layer slot holding the signature of the tile's settings document. At
 *  most one; where a layer holds several, the last is the one that stands. */
export const DECOR_SETTINGS_SLOT = 'decor'
/** What the layer-slot registry is told. No triggers: a tile's settings change
 *  only when someone sets them. The bee that keeps the registry declares it. */
export const DECOR_SETTINGS_SLOT_DECLARATION = Object.freeze({ slot: DECOR_SETTINGS_SLOT, triggers: [] as string[] })

/** The settings document, as it is kept. */
export interface DecorSettingsDocument {
  /** The contract that wrote it (`DECOR_CONTRACT_VERSION`). */
  readonly version: number
  /** The word of the artifact these are settings of. A document written for
   *  another artifact is not this one's. */
  readonly artifact: string
  /**
   * THE CODE THE TILE RUNS FOR ITS WORD (D-38, jwize 2026-12-09: "we should
   * be able to replace traits by swapping the tile code"): the signature of
   * the artifact module this tile runs, 64 lower-case hex. A REFERENCE,
   * NEVER CODE: nothing here is run or read as a name, so the rule that
   * refuses a field carrying code still holds. Left out, the scene runs the
   * artifact the package ships for the word.
   *
   * Swapping it swaps the artifact, settings and all; a new version of an
   * artifact is a new signature. What is brought must answer to `artifact`.
   * ONLY A SIGNATURE ALREADY ADMITTED TO THE HIVE'S OWN BEES POOL RUNS
   * (installed with a package, or accepted through code admission,
   * documentation/code-admission.md). Any other fails closed: the shipped
   * artifact stands, a quiet notice says so, and the unknown code never
   * runs. Whether a signature is admitted is asked where the trait is
   * resolved (kit/trait-code/trait-code.ts), never by the reader; the
   * registry then brings it (`DecorRegistry.module`, version 4).
   *
   * A value that is not a signature is refused (field `module`), and the
   * props the document carries still stand. Written from version 3.
   */
  readonly module?: string
  /** Its fields, by name. Only fields the artifact's schema has, only typed
   *  values; a field left out stands at the artifact's default. */
  readonly props: Readonly<Record<string, DecorValue>>
}

/** Whether a value is a signature a settings document may name its module
 *  by (`DecorSettingsDocument.module`): 64 lower-case hex. The one check,
 *  for the reader and the writer alike. Asking it runs nothing and
 *  resolves nothing. */
export const isDecorModule = (value: unknown): value is string => typeof value === 'string' && SIGNATURE.test(value)

/** What reading a tile's settings answers. */
export interface DecorSettingsRead<S extends DecorPropsSchema = DecorPropsSchema> extends DecorPropsRead<S> {
  /** Whether the tile carries a settings document for this artifact at all.
   *  With none, `props` are the artifact's defaults and nothing is refused. */
  readonly has: boolean
  /** The artifact module the document names (`DecorSettingsDocument.module`),
   *  where it names one that is a signature. Absent where it names none,
   *  where what it names is refused, and where there is no document. Read,
   *  never run: the scene runs it only once it is admitted (D-38). */
  readonly module?: string
}

/**
 * THE READER'S SHAPE. Whatever reads a tile's settings answers this, and the
 * scene hands `props` straight to `make` or `set`.
 *
 * `at` is the tile the scene stands on. The reader finds the tile that fills
 * the artifact's word there (the trait's filler), reads that tile's `decor`
 * slot, and checks the document with `decorProps`. It answers the module the
 * document names (D-38) where that is a signature, and refuses it (field
 * `module`) where it is not, without dropping the props. It never throws: a
 * tile with no settings, or settings that cannot be read, answers the
 * defaults.
 */
export interface DecorSettingsReader {
  read<S extends DecorPropsSchema>(at: readonly string[], artifact: DecorArtifact<S>): Promise<DecorSettingsRead<S>>
}

// ── an artifact, made ─────────────────────────────────────────────────

/** One run of a set line in one ink (a word of the invitation, a name). */
export interface DecorTypesetRun {
  readonly start: number
  readonly end: number
  /** A name of the look's ink: what the run is painted in. */
  readonly ink: string
}

/** One line of words as a page sets them, on its page of them. Offsets are
 *  into the text set, in UTF-16 units; lengths are in the page's own. */
export interface DecorTypesetLine {
  readonly start: number
  readonly end: number
  readonly text: string
  /** Which page of them it falls on, from 0, and its row there. */
  readonly page: number
  readonly row: number
  /** How far in from the line's start edge it is set, and how wide. */
  readonly inset: number
  readonly width: number
  readonly direction: 'ltr' | 'rtl'
  readonly runs: readonly DecorTypesetRun[]
}

/**
 * WORDS AS A PAGE SETS THEM (version 4): exactly the lines it will paint, in
 * the hand it paints them in, so a writing box laid over it shows those
 * lines and no others. Lengths are the page's own (`measure` across), and a
 * frame scales them to the screen.
 */
export interface DecorTypeset {
  /** What was set: the words, or where there are none, the invitation. */
  readonly text: string
  /** The lines are the invitation, not words. */
  readonly invitation: boolean
  /** How wide a line may run, how far one line is below the last, the
   *  hand's letter size and the room after each letter. */
  readonly measure: number
  readonly line: number
  readonly size: number
  readonly tracking: number
  /** The hand, as a page's style names it. */
  readonly family: string
  readonly italic: boolean
  readonly weight: number
  /** Lines to a page, and how many pages the words take. */
  readonly perPage: number
  readonly pages: number
  readonly lines: readonly DecorTypesetLine[]
  /** How wide a run of the text is set, tracking included. */
  width(run: string): number
  /** How wide the pen goes over each letter once it is filled, in the set's
   *  units, on a copy drawn at `scale` of the set's size (a hand gone over in
   *  ink, as the scroll's is, presses harder on a small copy). None where the
   *  letters are only filled. What is typed over the page is set this heavy,
   *  so it is as heavy as what will be painted. */
  readonly stroke?: (scale: number) => number
}

/** Where on itself an artifact is written, as a part of its extent (0..1
 *  each way from its top left). */
export interface DecorPage {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  /** How many lines of its hand the page holds, so the box writes at size. */
  readonly lines: number
  /** The room between its letters, as a part of the letter's size. */
  readonly spacing: number
  /** Set words as it will paint them (version 4). Asking changes nothing it
   *  shows. Left out, a frame sets them in the look's hand at the page's
   *  size. */
  typeset?(words: string, invitation?: string): DecorTypeset
  /** Turn to a page of its words, from 0 (version 4): what a writing box
   *  asks while the caret is on a later page. Left out, it shows the first. */
  show?(page: number): void
}

/** What an artifact painted, in words (version 4): a title, and where it
 *  painted a day, the day as the reader's language writes it and as a
 *  machine reads it (`YYYY-MM-DD`). No day, both are empty. */
export interface DecorSpoken {
  readonly title: string
  readonly date?: string
  readonly datetime?: string
}

/** A part of an artifact, as a frame shows it close: the point it is centred
 *  on, in the artifact's own space and units; how it is turned to be seen
 *  there (as `DecorInstance.rest` counts it); and how much of it, across, is
 *  taken in. */
export interface DecorPlace {
  readonly at: { readonly x: number; readonly y: number; readonly z: number }
  readonly turn: { readonly yaw: number; readonly pitch: number }
  readonly across: number
}

/** One artifact, made and alive in some frame. */
export interface DecorInstance<Props extends DecorProps = DecorProps> {
  /** Everything the artifact draws hangs from here. The frame places it. */
  readonly node: P.Container3D
  /** The room it takes, centred on its node, so a frame can lay several out
   *  and fit a camera without measuring anything. `set` may change it; a
   *  frame reads it again after. */
  readonly extent: { readonly x: number; readonly y: number; readonly z: number }
  /** How it likes to be looked at when nobody has turned it: `yaw` how far
   *  round to its right the viewer stands, `pitch` how far above, `sway` how
   *  far it drifts either way on its own. Left out, it faces the front. */
  readonly rest?: { readonly yaw: number; readonly pitch: number; readonly sway: number }
  /** Where on it each of the entry's words shows, by word (`DecorPlace`): what
   *  a frame turns it to when that word is being read (D-57). Read each time,
   *  since `set` or the entry may move them. A word left out shows on the
   *  whole of it. */
  readonly places?: Readonly<Record<string, DecorPlace>>
  /** It can be picked up and carried across the scene, and set down on
   *  another artifact. Left alone it goes back to its own spot. */
  readonly portable?: boolean
  /** Step its own motion. `seconds` since the last step, `time` since made. */
  update(seconds: number, time: number): void
  /** A press landed on one of its parts. The artifact decides what it means. */
  tap?(part: P.Container3D): DecorAsk | void
  /** What a press on it does, by name (`DecorAct`): what a frame offers a
   *  route with no pointer behind it, so each is done without landing a
   *  press on a part. A frame reads the list each time it offers it and
   *  keeps none of it: a change (`set`, a new tier or look) may make the
   *  artifact again, and the list may change with it. It may be empty
   *  where no press means anything but the press itself. Left out, a press
   *  on it is its only act. */
  readonly acts?: readonly DecorAct[]
  /** A pointer came over it (true) or left it (false). Only a frame with a
   *  pointer says so. It shows that it can be taken up (it lifts a little,
   *  its shadow lengthens); it never moves anything else. */
  hovered?(on: boolean): void
  /** It was picked up (true) or set down (false): by a drag, by the press
   *  path that carries it, or, for one that asked to `write`, when the
   *  writing box it asked for closes. The frame raises and scales what it
   *  carries on its own; the artifact shows only its own part of being
   *  held (its posture, its shadow). Told it is set down, it lies down
   *  again from any posture. */
  carried?(on: boolean): void
  /** Words for it to carry, if it is something that is written on. */
  /** `invitation` is what to say, faintly, while there are no words yet. */
  write?(words: string, invitation?: string): void
  /** Where on itself the words go, as a part of its extent (0..1 each way
   *  from its top left), so a frame can lay a writing box over it. */
  readonly page?: DecorPage
  /** The words it painted, said (version 4): what the page mirrors for
   *  assistive tools where the artifact paints words into the 3D pass (the
   *  header). A frame reads it each time it mirrors, after `set` and after
   *  the language changes, and keeps none of it. */
  readonly spoken?: DecorSpoken
  /** The props it shows NOW (version 4): its own after every `set`, with
   *  whatever the entry chose laid over them (the cigar that was smoked). A
   *  frame that makes it a second time (a still, a context got back) makes
   *  it with these, so the second is the first as it stands. Read each
   *  time; only fields of its schema. An artifact typed against no schema
   *  of its own may say them as plain props. */
  readonly showing?: Props | DecorProps
  /** Show other props without being made again: the fields given change, the
   *  rest stay as they are. An artifact whose schema has fields has this. */
  set?(props: Partial<Props>): void
  /** The places on itself where another artifact may be stood (version 5,
   *  `DecorSeat`). A frame reads the list each time it places what sits in
   *  it and keeps none of it: `set` may move a seat, add one or take one
   *  away, and a guest whose seat is gone is stood back in the room. Left
   *  out, it holds nothing. */
  readonly seats?: readonly DecorSeat[]
  /** A seat of its was filled (the guest's word) or emptied (null), version
   *  5. Only a frame that fills seats says so. It shows its own part of
   *  holding something (a shadow under it, a lid left open); it never draws
   *  the guest and never moves it. */
  seated?(seat: string, guest: string | null): void
  /** A press landed on the guest of a seat that ASKED for it
   *  (`DecorSeat.asks`), version 5: what stands there is the host's own
   *  arrangement, so what a press on it means is the host's to say (which
   *  cigar of the humidor was picked). Left out, the press is the guest's
   *  own, as anywhere. A guest brought to a seat that only TAKES it always
   *  reads its own presses. */
  tapSeat?(seat: string): DecorAsk | void
  /** Release everything it made: shapes, surfaces, pictures, listeners. The
   *  frame takes `node` out of the scene. Nothing of it is used afterwards,
   *  and a second call does nothing. */
  dispose(): void
}

/** What a press can ask of the frame: `write` is "let them write on me",
 *  `use` is "do with me what setting me down on the page would do". There
 *  are these two and no others; what `use` comes to is read from what the
 *  artifact states (its aspect, its depth, its role).
 *
 *  `write` from something with no page of its own (a tool: the pen) is
 *  "let them write with me": the frame opens the writing box on the room's
 *  surface, the thing standing at the `surface` anchor, as a press on that
 *  thing would, and tells the one that asked it is set down (`carried`)
 *  when the box closes. */
export type DecorAsk = 'write' | 'use'

/**
 * THE ENTRY IS POSTED, as the draft says it (kit/scene.ts `DecorDraft`): the
 * reach it stands posted at (`published`, `circle`) under this word, nothing
 * while it is posted nowhere. The scene says it (scene/seams/post-press.ts
 * tells it each time it tells how the entry stands); the page reads it and
 * wears the stamp's wax mark while it holds anything. A colon word, so no
 * tile names it; it is never kept on the entry (it is the host's to say).
 */
export const DECOR_POSTED_WORD = 'stamp:posted'

/**
 * ONE THING A PRESS ON AN ARTIFACT DOES, BY NAME: take a puff, knock off the
 * ash, change the ink. A frame offers it to whoever has no pointer to land a
 * press with (the keys, an assistive tool, a finger too broad for a small
 * part), in the artifact's own words, and does it by `run`.
 */
export interface DecorAct {
  /** What it is called: a key under `journal.`, from the artifact's own
   *  words. Two acts of one artifact never share a key. */
  readonly key: string
  /** What it is called in English, where no catalog has the key. */
  readonly label: string
  /** Whether it can be done now (there is ash enough to knock off). Left
   *  out, it always can. Asking changes nothing. */
  ready?(): boolean
  /** Do it, as a press on the part it belongs to would, and answer what
   *  that press asks of the frame, if anything. */
  run(): DecorAsk | void
}

/**
 * A SEAT (version 5): a place an artifact lends another. The ashtray's rest,
 * a slot of the seal box, a groove of the tools tray.
 *
 * THE HOST LENDS A PLACE AND NOTHING ELSE. It never makes its guest, never
 * imports it and never holds it: the FRAME brings the guest by its word, as
 * it brings anything (the registry; the tile's own module where its
 * settings name one, D-38), stands it in the seat, and takes it out again.
 * A guest keeps its own tile, its own settings and its own presses.
 *
 * WHERE AND HOW LARGE. Everything a seat says is in the HOST's own units,
 * from the host's node, in the host's own frame (x to its right, y up, z
 * toward whoever looks at it). The guest is drawn as large as the seat's
 * `room` allows, no wider and no taller, exactly as an anchor's room is
 * read (stage/stage-room.ts `anchorWidth`): the host says how much room
 * there is, never how large its guest is.
 *
 * HOW THE GUEST LIES. Every artifact is modelled as it is looked at from
 * the front: its own x to the right, its own y up. `right` and `up` say
 * where those two point once it is in the seat; left out, they are the
 * host's own, and the guest faces as the host faces. A cigar laid in a rest
 * of an ashtray that is itself seen from above lies along the rest
 * (`right`) with its own up out of the desk (`up` is the host's z). In a
 * seat a guest keeps none of how it likes to be looked at (`rest`): it is
 * turned as the seat says, and it does not sway.
 *
 * WHAT OF THE GUEST GOES AT `at`. Its middle, unless `by` says otherwise.
 * A thing that lies ON its seat is seated by its underside (`{ y: -1 }`),
 * so it rests on the seat whatever size it comes to be drawn at.
 *
 * WHAT IT TAKES. The words it takes, the roles it takes, or, with neither
 * said, anything. `seatTakes` is the one reading of it.
 *
 * A SEAT THAT ASKS (`asks`) says what stands in it itself: a word, and the
 * props to show it with. The frame brings that word and makes it there, one
 * for each seat that asks, so a humidor shows as many cigars as it has
 * seats, each at its own vitola. Such a seat takes nothing else, and its
 * guest is the host's arrangement: it is not carried off, and the host may
 * read a press on it (`DecorInstance.tapSeat`). Where the word cannot be
 * brought the seat stays empty, and the host draws what it draws without it.
 */
export interface DecorSeat {
  /** What the seat is called: a word, no two seats of one artifact the same. */
  readonly name: string
  /** Where the guest goes, in the host's own units, from its node. */
  readonly at: DecorPoint
  /** The room the guest may take there, in the host's own units, along the
   *  guest's own right (`x`) and up (`y`): it is drawn no wider and no
   *  taller. */
  readonly room: { readonly x: number; readonly y: number }
  /** Which way the guest's own right points, in the host's frame. Any
   *  length but none. Left out, the host's own right. */
  readonly right?: DecorPoint
  /** Which way the guest's own up points, in the host's frame. Any length
   *  but none, and never along `right`; a frame squares it to `right`.
   *  Left out, the host's own up. */
  readonly up?: DecorPoint
  /** The point of the guest that is put at `at`, as a part of the guest's
   *  own room from its middle: -1 is its left, its underside, its back, and
   *  1 its right, its top, its front. Left out, 0 each way: its middle. */
  readonly by?: { readonly x?: number; readonly y?: number; readonly z?: number }
  /** The words it takes (`cigar`). */
  readonly words?: readonly string[]
  /** The roles it takes (`seal`). With neither words nor roles said, it
   *  takes anything. */
  readonly roles?: readonly DecorRole[]
  /** The guest it asks for itself: the frame brings the word and makes it
   *  here with these props (its schema's; the rest at their defaults). */
  readonly asks?: { readonly word: string; readonly props?: DecorProps }
  /** A place out of sight (a page of a drawer that does not show, inside its
   *  case): what sits there is still held there, and drawn nowhere until the
   *  seat is said again without it. Left out, in sight. */
  readonly stowed?: boolean
  /** The guest is drawn at its own size, a unit of it a unit of its host,
   *  whatever its shape (a rest that takes every vitola at true scale, the
   *  robusto's own and the gordo's own): the room then says only where it
   *  may reach. Left out, as large as the room allows it. */
  readonly trueSize?: boolean
}

/**
 * Whether a seat takes an artifact, by the word it is asked for and the role
 * it stands in. A seat that asks for its own guest takes no other. One that
 * names words or roles takes what is named by either; one that names neither
 * takes anything. Every frame asks here, so no frame reads a seat its own way.
 */
export function seatTakes(
  seat: Pick<DecorSeat, 'words' | 'roles' | 'asks'>,
  guest: { readonly word: string; readonly role?: DecorRole },
): boolean {
  if (seat.asks) return false
  const words = Array.isArray(seat.words) ? seat.words : undefined
  const roles = Array.isArray(seat.roles) ? seat.roles : undefined
  if (!words && !roles) return true
  return !!words?.includes(guest.word) || (guest.role !== undefined && !!roles?.includes(guest.role))
}

/** One thing an aspect can be decided as. */
export interface DecorChoice {
  readonly label: string
  /** The heading it is listed under, when the choices come in families. */
  readonly group?: string
  /** The value's own id, when it is one a starter list shipped. The entry
   *  keeps the id where there is one and the words as typed where there is
   *  not; the label is only how it reads. */
  readonly id?: string
}

/**
 * ONE ANSWER'S PICTURE, ASKED FOR (version 6). Whoever shows an answer (a
 * chooser's row, the journal's screen, the App) asks its aspect for the
 * picture with this: which answer, for which entry, in how much room, in
 * which look. Nothing here is a size or a colour of the asker's own choosing
 * that the pictures could not have been told: the room is the row's, the
 * look is the scene's.
 */
export interface AnswerPictureAsk {
  /** The answer: a starter value's id, a stop's id (`DecorChoice.id`), or
   *  the words of an answer someone added themselves. */
  readonly id: string
  /** For an answer someone added: the shipped answer they said it is like.
   *  That answer's row is drawn with this answer's own seed, so it is a
   *  neighbour and never a copy. */
  readonly like?: string
  /** The entry's own seed (entry-seed.ts `entrySeed`): the same entry is the
   *  same picture on every opening and every device. */
  readonly seed: number
  /** The room the picture has, in device pixels. */
  readonly width: number
  readonly height: number
  /** The look it is shown in: the scene's (scene.ts `look`), never the base
   *  look imported. */
  readonly look: Look
  /** What the entry holds under a word (scene.ts `DecorDraft.read`), where
   *  a picture takes on other answers: a shape drawn in the entry's own
   *  leaf. Left out, it is drawn as nobody had said anything else. */
  readonly read?: (word: string) => readonly DecorValue[]
}

/**
 * THE PICTURES OF AN ASPECT'S ANSWERS (version 6). Every answer's look is a
 * row of data the aspect's artifact owns; this is how a frame reaches it
 * without knowing any answer by name.
 *
 * Two pictures, never one made to look like the other. The STILL is drawn
 * once and shipped with the package, the same for everyone: what a list
 * shows, since a phone cannot draw a list of them live. The PAINTED one is
 * the entry's own, drawn here from its seed: what the chosen answer shows.
 * Either may be absent; an answer with neither is words.
 */
export interface AnswerPictures {
  /** Whether this answer has a picture at all. False: words only, and the
   *  row keeps its room so the names stay in line. */
  has(id: string, like?: string): boolean
  /** The picture the package ships for it: its signature (kit/shipped,
   *  `shippedSignature`), read with `shippedBytes`. Null where none is
   *  shipped; the frame then shows the plain sheet, or paints. */
  still(id: string): string | null
  /** Everything the painted picture's pixels depend on (texture-cache.ts):
   *  the painter and its version, the answer's row, the seed, the size, the
   *  colours of the look it reads. The same source is the same picture. */
  source(ask: AnswerPictureAsk): DecorSource
  /** Paint the entry's own, as work that can be put down between frames
   *  (spread.ts `spend`): a few milliseconds at a time where somebody is
   *  looking, whole (`whole`) where nobody is. */
  paint(ask: AnswerPictureAsk): Spread<PaintCanvas>
}

/** Whether something an aspect offers as its pictures is pictures: the four
 *  ways to ask, each a way to ask. A frame shows only these and takes
 *  anything else for an aspect that pictures nothing. */
export const isAnswerPictures = (pictures: unknown): pictures is AnswerPictures => {
  if (typeof pictures !== 'object' || pictures === null) return false
  const ways = pictures as Partial<Record<keyof AnswerPictures, unknown>>
  return (['has', 'still', 'source', 'paint'] as const).every(way => typeof ways[way] === 'function')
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
  /** The key `part` is said by in other languages. */
  readonly partKey?: string
  /** Its decision is the cigar's name: the page's first line, not a part. */
  readonly names?: boolean
  choices(): readonly DecorChoice[] | Promise<readonly DecorChoice[]>
  /** The pictures of its answers (version 6). Left out, its answers are
   *  words, as every aspect's were. */
  readonly pictures?: AnswerPictures
}

/** One part of a small picture, on a square of 100 with its middle at
 *  (50, 50). A `path` is absolute M, L, C, Q and Z steps: filled (a subpath
 *  inside another is a hole) or, with `line`, drawn as a line that wide with
 *  round ends. A `dot` is a filled circle: its middle and its radius. */
export type DecorGlyphPart =
  | { readonly path: string; readonly line?: number }
  | { readonly dot: readonly [number, number, number] }

/** An artifact's small picture. */
export type DecorGlyph = readonly DecorGlyphPart[]

/** How an artifact sits for its picture: the wall shows stills, never a
 *  live scene. */
export interface DecorStill {
  /** The moment of its own motion the picture is taken at, in seconds. */
  readonly at: number
  /** Where the viewer stands for it, as `rest` says it. Left out, as it rests. */
  readonly yaw?: number
  readonly pitch?: number
}

/** What a decoration is before it is made: a name and a way to make it. */
export interface DecorArtifact<S extends DecorPropsSchema = DecorPropsSchema> {
  /** The word it is asked for by. */
  readonly name: string
  /** What to call it in a sentence. */
  readonly label: string
  /** The key `label` is said by in other languages. */
  readonly labelKey?: string
  /** The key of its short name: one or two words for a small tag under it,
   *  where a surface names what waits (a phone). An aspect is tagged by its
   *  part instead; with neither, by its label. */
  readonly shortKey?: string
  /** One line on what a press does, for a frame that has room to say it. */
  readonly hint?: string
  /** The key `hint` is said by in other languages. */
  readonly hintKey?: string
  /** What it tells a page when set down on one, if it is an aspect. */
  readonly aspect?: DecorAspect
  /** Its small picture, where it has one: what stands for it in a list or on
   *  a rail (the writing box's, scene/writing/writing-aids.ts). Optional and
   *  additive: an artifact without one is shown by its word's first letter. */
  readonly glyph?: DecorGlyph
  /** Where it belongs in a room. One that states none is read as version 1
   *  wrote it (`decorRole`). */
  readonly role?: DecorRole
  /** Its props schema: the fields it varies by. One with nothing to vary
   *  states an empty one. */
  readonly schema?: S
  /** What one press deeper shows: the word of the artifact that is its depth,
   *  found in the registry like any word. Its own word shows it alone and
   *  whole; another's shows that one (a cigar's depth is its picker). The
   *  tiles of that depth are its own tile's children. Left out, it has none. */
  readonly depth?: string
  /** How it sits for its picture on the wall. */
  readonly still?: DecorStill
  /** Make one. `props` are whole and already checked (`decorProps`); left
   *  out, it stands at its schema's defaults. Each call makes a separate
   *  thing: the same artifact stands in a room, in a picker and on the wall
   *  at once. */
  make(context: DecorContext, props?: DecorPropsOf<S>): DecorInstance<DecorPropsOf<S>>
}

/** An artifact that states everything version 2 asks: what `conformDecor`
 *  requires, held to at compile time. */
export type DecorArtifactV2<S extends DecorPropsSchema = DecorPropsSchema> = DecorArtifact<S> & {
  readonly role: DecorRole
  readonly schema: S
  readonly still: DecorStill
}

/** One way an artifact is shown, named, for conformance and for a contact
 *  sheet. An artifact's fixtures live beside it, never inside it. One whose
 *  schema has fields has a fixture that shows it otherwise than as it comes:
 *  conformance sets each fixture to every other, and with one way to show it
 *  there would be nothing to set it to. */
export interface DecorFixture<S extends DecorPropsSchema = DecorPropsSchema> {
  /** What it is called on a contact sheet. */
  readonly name: string
  /** The props it is shown with; the rest stand at their defaults. */
  readonly props?: Partial<DecorPropsOf<S>>
  /** The words it carries, when it is something that is written on. */
  readonly words?: string
  /** The moment its picture is taken at; left out, the artifact's own. */
  readonly at?: number
}

/**
 * The role an artifact stands in. One that states none was written against
 * version 1, where the only artifacts that told a page anything were the
 * seals: with an aspect it is read as a seal, without one as a prop.
 */
export const decorRole = (artifact: Pick<DecorArtifact, 'role' | 'aspect'>): DecorRole =>
  artifact.role ?? (artifact.aspect ? 'seal' : 'prop')

// ── the setting: the room the artifacts stand in ──────────────────────
//
// The stage holds no light, ground or exposure of its own; a setting supplies
// them. A setting also names where each role stands, so an artifact is placed
// by its role and no setting is edited when a new artifact arrives.
//
// Everything in `DecorSettingRecord` is typed data: it is what is kept and
// shared when a room is kept. What a setting draws of itself (`make`) is code
// and stays with the module that brought it.
//
// A ROOM SAYS A COLOUR IN ONE PLACE, IN ONE FORM. The only colours a setting
// record holds are its look overrides (`look`), each `#rrggbb` under the name
// of the look's colour it changes. A lamp and the ground hold no colour of
// their own: each NAMES a colour of the look (`lightKey`, `ground`). What
// that name comes to in this room is the room's look: the base look with the
// room's overrides laid over it (journal-look `lookWith`), the same look its
// artifacts are handed (`DecorScene.look`). So a lamp can never disagree with
// the look, and nothing has to say which of two wins: a room that wants a
// warmer key lamp overrides the colour its key lamp names.

/** A point in the room, in metres: x to the right, y up, z toward the viewer. */
export interface DecorPoint { readonly x: number; readonly y: number; readonly z: number }

/** One lamp: the colour of the look it shines in, how strong, and where it
 *  shines from. It looks at the middle of the room. */
export interface DecorLamp {
  /** The name of a colour of the look, read through the room's look. */
  readonly color: LookToken
  readonly intensity: number
  readonly from: DecorPoint
}

/** The light of a room: one key lamp, and where wanted a fill, a rim, and
 *  the air (light from everywhere, one colour of the look from above, one
 *  from below). */
export interface DecorLight {
  readonly key: DecorLamp
  readonly fill?: DecorLamp
  readonly rim?: DecorLamp
  readonly air?: { readonly sky: LookToken; readonly ground: LookToken; readonly intensity: number }
}

/** What everything stands on, and what shows where nothing is drawn. */
export interface DecorGround {
  /** The colour of the look it is: the page behind everything. */
  readonly color: LookToken
}

/**
 * A named place in a room: where the artifacts of one role stand.
 *
 * HOW MANY IT HOLDS. With no `step` it holds one. With a `step` it holds a
 * row: the first at `at`, each one after it a step further on.
 *
 * WHAT DOES NOT FIT WAITS ON THE SHELF. When a second thing arrives whose
 * role's anchor holds one, the first to arrive keeps the anchor and the
 * later one is stood on the shelf, after what is already there, and is
 * reached for from there. So the shelf always has a `step`, and no setting
 * is edited to make room when a second tool or another prop arrives.
 *
 * WHAT A ROOM DOES NOT SET OUT WAITS ON THE SHELF TOO. A room that names the
 * roles it sets out (`DecorSettingRecord.setOut`) has a place only for those:
 * whatever stands in any other role is stood on the shelf, in the order it
 * arrived, as if its anchor had no room. Its anchor is still the room's (the
 * contract asks one for every role): it is where that thing is stood once
 * it is set out.
 */
export interface DecorAnchor {
  /** Where the middle of the first thing goes. */
  readonly at: DecorPoint
  /** The room one thing may take there, in metres: it is drawn no wider and
   *  no taller. */
  readonly room: { readonly x: number; readonly y: number }
  /** From one thing to the next, when several stand here (the seals, the
   *  shelf). Left out, the anchor holds one. The shelf never leaves it out. */
  readonly step?: DecorPoint
  /** Where each thing stands, one by one, in the order they arrive
   *  (version 4): the first at `places[0]`, the next at `places[1]`. A row
   *  that is not a line (two rows, a fan, seals turned a little as they
   *  fell) is said so. The anchor holds as many as it lists; with a `step`
   *  as well, the rest go on a step at a time from the last place. Left
   *  out, the first stands at `at` and the rest as `step` says. */
  readonly places?: readonly DecorPoint[]
}

/** How many things an anchor holds: as many as come, where it has a step;
 *  else as many places as it names; else one. */
export const anchorHolds = (anchor: Pick<DecorAnchor, 'step' | 'places'>): number =>
  anchor.step ? Infinity : Math.max(1, Array.isArray(anchor.places) ? anchor.places.length : 0)

/** An anchor for every role, and the shelf. */
export type DecorAnchors = Readonly<Record<DecorAnchorName, DecorAnchor>>

/** Look overrides: the colours of the look this room changes, each under the
 *  look's own name for it and each `#rrggbb`. Exactly what `lookWith` keeps:
 *  an override it would drop (a name the look does not have, a value that is
 *  not a colour) does not conform. */
export type DecorLook = Readonly<Partial<Record<LookToken, Hex>>>

/** A setting as data. */
export interface DecorSettingRecord {
  /** The word it is chosen by. */
  readonly name: string
  readonly light: DecorLight
  readonly ground: DecorGround
  /** How bright the picture is developed. Above zero. */
  readonly exposure: number
  readonly anchors: DecorAnchors
  /** The roles this room stands at their anchors; whatever stands in any
   *  other waits on the shelf (`DecorAnchor`). One room may be kept in more
   *  than one arrangement (jwize's composition, the full desk), each a
   *  record with its own list and the same word. Left out, every role is
   *  set out. */
  readonly setOut?: readonly DecorRole[]
  readonly look: DecorLook
  /** The setting's own traits: the words this room asks for beyond the
   *  view's (documentation/traits.md). A child tile of that name fills one. */
  readonly traits: readonly string[]
}

/** What a setting draws of itself: a desk, a rail, a wall. */
export interface DecorScenery {
  readonly node: P.Container3D
  update?(seconds: number, time: number): void
  /** Release everything it made. A second call does nothing. */
  dispose(): void
}

/** A setting: the record, how it is called, and what it draws of itself. */
export interface DecorSetting extends DecorSettingRecord {
  readonly label: string
  /** The key `label` is said by in other languages. */
  readonly labelKey?: string
  make?(context: DecorContext): DecorScenery
}

/** One arrangement of a setting, named, for conformance and for a contact
 *  sheet: how many things stand at each anchor. What an anchor has no room
 *  for is counted where it waits, on the shelf. A setting has at least one. */
export interface DecorSettingFixture {
  readonly name: string
  readonly standing: Readonly<Partial<Record<DecorAnchorName, number>>>
}

// ── the registry ──────────────────────────────────────────────────────

export const DECOR_REGISTRY_KEY = '@revolucionstyle.com/DecorRegistry'

/** What a bee offers when it will not bring an artifact's code until the
 *  artifact is wanted: the word, the role, and the way to bring it. */
export interface DecorOffer {
  readonly name: string
  /** The role the artifact stands in. It decides which of the word's two
   *  places the offer takes, so what is brought must stand in it. */
  readonly role: DecorRole
  /** Bring the artifact. It must answer to `name` and stand in `role`
   *  (`decorRole`); one that does not is refused as one that never came. */
  load(): Promise<DecorArtifact>
}

/** What is held for a word: an artifact whose code is here, or one on offer. */
interface DecorHeld {
  readonly name: string
  readonly role: DecorRole
  artifact?: DecorArtifact
  readonly load?: () => Promise<DecorArtifact>
  loading?: Promise<DecorArtifact | undefined>
}

/**
 * Why a module brought by its signature does not stand for a word
 * (`DecorRegistry.module`):
 *  - `failed`    running it threw, or it did not finish within the limit
 *                (whatever it offered, before or after);
 *  - `nothing`   it ran and offered nothing for the word (or it was run for
 *                another word: one module is heard for one word);
 *  - `mismatch`  what it offered for the word stands in another role than
 *                the word's own artifact, answers to another word, or could
 *                not be brought.
 */
export type DecorModuleRefusal = 'failed' | 'nothing' | 'mismatch'

/** What bringing an artifact module by its signature answers: the artifact
 *  it offers for the word, or why there is none. Never both. */
export type DecorModuleAnswer =
  | { readonly artifact: DecorArtifact; readonly why?: undefined }
  | { readonly artifact?: undefined; readonly why: DecorModuleRefusal }

/** How long a module has to run before its asker is answered `failed`. */
export const DECOR_MODULE_LIMIT_MS = 5_000
/** How long, at most, a module is heard: what is offered for its word goes
 *  on being its own (and so never reaches the word) until its evaluation
 *  settles, or until this long has passed since it began. Never less than
 *  the limit. */
export const DECOR_MODULE_HEARING_MS = 30_000

/** The limits a module is run within (`DecorRegistry.module`); each left
 *  out is the registry's own. */
export interface DecorModuleLimits {
  /** Milliseconds before the asker is answered `failed`. */
  readonly limit?: number
  /** Milliseconds, at most, it is heard. */
  readonly hearing?: number
}

/** What one module offered for the word it was run for, while it was heard. */
interface DecorModuleRan {
  /** The word it was run for: the word its first asker asked about. */
  readonly word: string
  /** What was offered for that word while it was heard, in order. */
  readonly held: DecorHeld[]
  /** It threw, or it did not finish within the limit. */
  failed: boolean
}

/** A number of milliseconds given, where it is one. */
const millis = (given: number | undefined, fallback: number): number =>
  typeof given === 'number' && Number.isFinite(given) && given > 0 ? given : fallback

/**
 * Every decoration and every setting this hive can show, by name. A module
 * that brings a new one adds it here; no frame is edited to learn of it.
 *
 * THE RULE OF THE WORD. A word has room for two artifacts: its generic seal
 * (role `seal`), and a dedicated artifact (any other role). Where both are
 * registered the dedicated one stands and the seal waits behind it, whichever
 * came first. So a picker, a wheel or a glass takes a word from its seal by
 * registering, and the seals are not edited. Among two of the same rank the
 * later one stands, as before.
 *
 * WHAT STANDS IS WHAT HAS ITS CODE HERE. An artifact on offer stands once it
 * has been brought (`load`), and not before: until then, and whenever it
 * cannot be brought, the seal for its word goes on standing. `named`,
 * `gather`, `roleOf` and `superseded` all answer for what stands at the
 * moment they are asked, so they agree with each other and with what `load`
 * last answered, and a word never goes missing because a better artifact for
 * it was offered. When one that was brought lands the registry says `change`,
 * so whoever asked before asks again.
 *
 * A MODULE BROUGHT BY ITS SIGNATURE (version 4, `module`) is held apart: what
 * is offered for its word while it is heard is its own, never the word's, so
 * none of the above sees it. While it is heard, an offer for any other word
 * takes its place only where nothing holds that place.
 */
export class DecorRegistry extends EventTarget {
  readonly #words = new Map<string, { seal?: DecorHeld; own?: DecorHeld }>()
  readonly #settings = new Map<string, DecorSetting>()
  /** Every module brought by its signature in this page, by signature. */
  readonly #modules = new Map<string, Promise<DecorModuleRan>>()
  /** The module being heard: what is offered for its word goes to it. */
  #hearing: { readonly word: string; readonly held: DecorHeld[] } | null = null
  /** Modules are heard one at a time, so what each offers is told apart: the
   *  next waits until the last is no longer heard. */
  #turn: Promise<unknown> = Promise.resolve()

  /** Add an artifact whose code is here. */
  add(artifact: DecorArtifact): void {
    this.#hold({ name: artifact.name, role: decorRole(artifact), artifact })
  }

  /** Offer an artifact whose code is brought only when it is wanted. */
  offer(offer: DecorOffer): void {
    this.#hold({ name: offer.name, role: offer.role, load: () => offer.load() })
  }

  /** Whether anything answers to a word, here or on offer. */
  has(name: string): boolean {
    return !!this.#first(name)
  }

  /** The role of the artifact `named` answers. For a word that only has
   *  artifacts on offer, none brought yet, the role of the one that will
   *  stand first once it is. */
  roleOf(name: string): DecorRole | undefined {
    return (this.#standing(name) ?? this.#first(name))?.role
  }

  /** The artifact that stands for a word now: the dedicated one where its
   *  code is here, else the seal where its code is here, else none (the word
   *  is unknown, or everything for it is still on offer: `load` brings it). */
  named(name: string): DecorArtifact | undefined {
    return this.#standing(name)?.artifact
  }

  /** Every word something answers to, in the order each was first heard. */
  names(): string[] {
    return [...this.#words.keys()]
  }

  /** The artifacts that stand for these names now (`named`), in the order
   *  asked, unknown names dropped. No names asks for all of them. A word
   *  whose dedicated artifact is still on offer answers with its seal. */
  gather(names?: readonly string[]): DecorArtifact[] {
    const asked = names?.length ? names : this.names()
    return asked.map(name => this.named(name)).filter((a): a is DecorArtifact => !!a)
  }

  /** As `gather`, bringing what is on offer first. One that cannot be brought
   *  is left out, and the seal behind it stands in where there is one. What
   *  it answers for a word is what `named` answers for it afterwards. */
  async load(names?: readonly string[]): Promise<DecorArtifact[]> {
    const asked = names?.length ? names : this.names()
    const brought = await Promise.all(asked.map(name => this.#bring(name)))
    return brought.filter((a): a is DecorArtifact => !!a)
  }

  /** The words whose seal waits behind a dedicated artifact that stands. */
  superseded(): string[] {
    return [...this.#words].filter(([, word]) => !!word.own?.artifact && !!word.seal).map(([name]) => name)
  }

  /**
   * THE ARTIFACT A MODULE OFFERS FOR A WORD, the module brought by its
   * signature (version 4, D-38): the code a tile names for its word.
   *
   * The first asking for a signature runs it (`run`, the module's whole
   * evaluation: whoever asks has already found it admitted, and runs it
   * with the hive's own evaluator), and the module is heard for that
   * asking's word. While it is heard, everything offered or added FOR THAT
   * WORD is held as the module's and not as the word's: it never stands for
   * the word, the registry says no `change` for it, and the artifact the
   * package offers for the word is untouched. Everything offered for ANY
   * OTHER WORD meanwhile (by the module, or by a shipped bee arriving at the
   * same moment) goes to the words as it always does, but only into a place
   * nothing holds: a shipped bee's offer is never lost, and nothing offered
   * then displaces what already stands or waits.
   *
   * A module is heard until its evaluation SETTLES, not only until its
   * asker is answered: the asker is answered `failed` once `limits.limit`
   * has passed (`DECOR_MODULE_LIMIT_MS`), and what the module offers for
   * the word after that is still its own, and so is dropped. It stops being
   * heard at the latest `limits.hearing` after it began
   * (`DECOR_MODULE_HEARING_MS`). Modules are heard one at a time, so what
   * each offers is told apart. A signature is run at most once a page; a
   * later asking finds what it offered. A value that is not a signature is
   * never run.
   *
   * What it offered for the word is checked as any offer is (`load`): it
   * must stand in `role`, the role of the word's own artifact, since that is
   * the place the room keeps for the word, and what it brings must answer to
   * the word and stand in that role. Where it offered more than one in that
   * role, the later stands. A module that threw, or did not finish in time,
   * is `failed` whatever it offered. Never throws.
   *
   * WHAT IS TOLD APART, AND WHAT IS NOT. A module that offers as a shipped
   * bee does (`whenReady`, then `offer`, while it is evaluated) is told
   * apart. What is not: an offer the module makes after it is no longer
   * heard reaches the words like any bee's, and a second shipped offer for
   * the very word being heard, made while it is heard, is taken for the
   * module's (whoever runs a module waits for the hive's bees to arrive
   * first, kit/trait-code/trait-code.ts, so that is rare). What may run is
   * decided before this is asked (the bees pool, the brood, the mark); this
   * only keeps a well-made module's offer in its place.
   */
  async module(
    signature: string,
    word: string,
    role: DecorRole,
    run: () => Promise<unknown>,
    limits: DecorModuleLimits = {},
  ): Promise<DecorModuleAnswer> {
    if (!isDecorModule(signature)) return { why: 'nothing' }
    const ran = await this.#ran(signature, word, run, limits)
    if (ran.failed) return { why: 'failed' }
    if (ran.word !== word || !ran.held.length) return { why: 'nothing' }
    const held = ran.held.filter(each => each.role === role).at(-1)
    if (!held) return { why: 'mismatch' }
    const artifact = await this.#brought(held)
    return artifact ? { artifact } : { why: 'mismatch' }
  }

  /** Run a module once, in its turn, hearing what is offered for its word
   *  until its evaluation settles or the hearing's cap passes; answered when
   *  it settles or at the limit, whichever is first. */
  #ran(signature: string, word: string, run: () => Promise<unknown>, limits: DecorModuleLimits): Promise<DecorModuleRan> {
    const known = this.#modules.get(signature)
    if (known) return known
    const limit = millis(limits.limit, DECOR_MODULE_LIMIT_MS)
    const hearing = Math.max(limit, millis(limits.hearing, DECOR_MODULE_HEARING_MS))
    let heard: () => void = () => undefined
    const over = new Promise<void>(resolve => { heard = resolve })
    const ran = this.#turn.then(async (): Promise<DecorModuleRan> => {
      const record: DecorModuleRan = { word, held: [], failed: false }
      const sink = { word, held: record.held }
      this.#hearing = sink
      const stop = (): void => {
        if (this.#hearing === sink) this.#hearing = null
        heard()
      }
      const cap = setTimeout(stop, hearing)
      const evaluation = Promise.resolve()
        .then(run)
        .then(() => true, (error: unknown) => {
          console.warn(`[decor] the module ${signature.slice(0, 12)}… did not run:`, error)
          return false
        })
      // Heard until it settles, whenever that is (within the cap).
      void evaluation.then(() => { clearTimeout(cap); stop() })
      let timer: ReturnType<typeof setTimeout> | undefined
      const late = new Promise<'late'>(resolve => { timer = setTimeout(() => resolve('late'), limit) })
      const finished = await Promise.race([evaluation, late])
      clearTimeout(timer)
      if (finished === 'late') console.warn(`[decor] the module ${signature.slice(0, 12)}… did not finish in ${limit} ms; what it offers is dropped`)
      record.failed = finished !== true
      return record
    })
    // The next module waits until this one is no longer heard.
    this.#turn = ran.then(() => over)
    this.#modules.set(signature, ran)
    return ran
  }

  /** Add a setting. */
  addSetting(setting: DecorSetting): void {
    this.#settings.set(setting.name, setting)
    this.dispatchEvent(new CustomEvent('change'))
  }

  /** The setting chosen by a word. */
  setting(name: string): DecorSetting | undefined {
    return this.#settings.get(name)
  }

  /** Every setting's word, in the order each was added. */
  settings(): string[] {
    return [...this.#settings.keys()]
  }

  /** What stands for a word now: of what is held for it, the first whose
   *  code is here, the dedicated one before the seal. */
  #standing(name: string): DecorHeld | undefined {
    const word = this.#words.get(name)
    if (word?.own?.artifact) return word.own
    return word?.seal?.artifact ? word.seal : undefined
  }

  /** What is held for a word, here or on offer, the dedicated one before the
   *  seal: what stands for it once everything has been brought. */
  #first(name: string): DecorHeld | undefined {
    const word = this.#words.get(name)
    return word?.own ?? word?.seal
  }

  #hold(held: DecorHeld): void {
    const hearing = this.#hearing
    // Offered for the word a module is heard for: that module's own.
    if (hearing && held.name === hearing.word) { hearing.held.push(held); return }
    const word = this.#words.get(held.name) ?? {}
    const place = held.role === 'seal' ? 'seal' : 'own'
    // While a module is heard, an offer for another word takes its place only
    // where nothing holds it: it is never lost, and it never displaces.
    if (hearing && word[place]) {
      console.warn(`[decor] ${held.name} was offered while a module was heard, and its place is held: the one there stays`)
      return
    }
    word[place] = held
    this.#words.set(held.name, word)
    this.dispatchEvent(new CustomEvent('change'))
  }

  async #bring(name: string): Promise<DecorArtifact | undefined> {
    const word = this.#words.get(name)
    if (!word) return undefined
    return (word.own && await this.#brought(word.own)) || (word.seal && await this.#brought(word.seal)) || undefined
  }

  /** One held artifact's code, brought once however many ask at once. What
   *  comes must be what was offered: it answers to the word, and it stands in
   *  the role the offer stated, since that role is what ranked it against the
   *  seal. A failure is forgotten, so the next asking tries again. */
  #brought(held: DecorHeld): Promise<DecorArtifact | undefined> {
    if (held.artifact) return Promise.resolve(held.artifact)
    const load = held.load
    if (!load) return Promise.resolve(undefined)
    held.loading ??= Promise.resolve()
      .then(load)
      .then(artifact => {
        if (artifact?.name !== held.name) throw new Error(`it answers to "${artifact?.name}"`)
        const role = decorRole(artifact)
        if (role !== held.role) throw new Error(`it was offered as "${held.role}" and stands as "${role}"`)
        held.artifact = artifact
        // It stands from now on, unless something else took its place while
        // it was on its way.
        const word = this.#words.get(held.name)
        if (word?.own === held || word?.seal === held) this.dispatchEvent(new CustomEvent('change'))
        return artifact
      })
      .catch((error): undefined => {
        console.warn(`[decor] ${held.name} could not be brought:`, error)
        held.loading = undefined
        return undefined
      })
    return held.loading
  }
}

// ── conformance ───────────────────────────────────────────────────────
//
// What an artifact or a setting is run through before it is let into a room.
// Each answers a list of plain sentences, one for every way the contract is
// not kept; an empty list conforms. They use nothing of a test runner, so the
// same check runs in a spec and in a harness that has a real renderer.

/** A word a tile could be named: lower case, letters, digits and hyphens. */
const WORD = /^[a-z][a-z0-9-]*$/
const FIELD_NAME = /^[a-z][a-zA-Z0-9]*$/
/** Every word the journal says is keyed under this. */
const WORDS_UNDER = 'journal.'

const stated = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isWord = (value: unknown): value is string => typeof value === 'string' && WORD.test(value)
const isKey = (value: unknown): boolean => typeof value === 'string' && value.startsWith(WORDS_UNDER) && value.length > WORDS_UNDER.length
/** The name of a colour of the look: one of its own, never an inherited one. */
const isLookToken = (value: unknown): value is LookToken =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(LOOK, value)
/** Two whole sets of props that show the same thing. */
const sameProps = (one: DecorProps, other: DecorProps): boolean => {
  const fields = Object.keys(one)
  return fields.length === Object.keys(other).length && fields.every(field => one[field] === other[field])
}
const isPoint = (value: unknown): value is DecorPoint =>
  isRecord(value) && finite(value['x']) && finite(value['y']) && finite(value['z'])
const reason = (error: unknown): string => error instanceof Error ? error.message : String(error)

export interface DecorConformanceOptions {
  /** Lent libraries. With them, every fixture is also made, stepped, set and
   *  let go; without, only what is stated is checked. */
  readonly context?: DecorContext
}

/** What is wrong with a props schema, as sentences without a subject. */
function schemaFaults(schema: DecorPropsSchema): string[] {
  const faults: string[] = []
  for (const name of Object.keys(schema)) {
    const field = schema[name] as DecorField | undefined
    if (!FIELD_NAME.test(name)) faults.push(`the field "${name}" is not named by a plain word`)
    if (!isRecord(field) || !FIELD_KINDS.includes(field.kind)) {
      faults.push(`the field "${name}" is not one of the kinds of field`)
      continue
    }
    if (field.kind === 'text' && field.max !== undefined && !(Number.isInteger(field.max) && field.max > 0)) {
      faults.push(`the field "${name}" has no length it could hold`)
    }
    if (field.kind === 'text' && [field.oneLine, field.cut].some(said => said !== undefined && typeof said !== 'boolean')) {
      faults.push(`the field "${name}" says how it takes words in something that is not yes or no`)
    }
    if (field.kind === 'number') {
      const bounds = [field.min, field.max].filter(bound => bound !== undefined)
      if (!bounds.every(finite) || (field.min ?? -Infinity) > (field.max ?? Infinity)) {
        faults.push(`the field "${name}" has bounds nothing fits between`)
      }
    }
    if (field.kind === 'choice') {
      const options: readonly unknown[] = Array.isArray(field.options) ? field.options : []
      if (!options.length || !options.every(stated) || new Set(options).size !== options.length) {
        faults.push(`the field "${name}" has no clean list of options`)
        continue
      }
    }
    const why = refuses(field, field.default)
    if (why) faults.push(`the field "${name}" refuses its own default (${why})`)
  }
  return faults
}

/** How nearly along one another two ways may point before a seat's `up`
 *  is no way up from its `right`: the sine of the angle between them. */
const SEAT_SQUARE_LEAST = 1e-3

/** What is wrong with one seat, as sentences without a subject; none where
 *  it is a seat. */
function seatFaults(seat: unknown): string[] {
  if (!isRecord(seat)) return ['is not a seat']
  const faults: string[] = []
  if (!isWord(seat['name'])) faults.push('is not called by a word')
  if (!isPoint(seat['at'])) faults.push('has no place on its host')
  const room = seat['room']
  if (!isRecord(room) || ![room['x'], room['y']].every(side => finite(side) && side > 0)) faults.push('has no room a guest could take')
  const ways = (['right', 'up'] as const).map(way => {
    const said = seat[way]
    if (said === undefined) return way === 'right' ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 }
    if (!isPoint(said) || !(Math.hypot(said.x, said.y, said.z) > 0)) { faults.push(`says its guest's ${way} in no way it could point`); return null }
    return said
  })
  const [right, up] = ways
  if (right && up) {
    const cross = Math.hypot(right.y * up.z - right.z * up.y, right.z * up.x - right.x * up.z, right.x * up.y - right.y * up.x)
    if (!(cross > SEAT_SQUARE_LEAST * Math.hypot(right.x, right.y, right.z) * Math.hypot(up.x, up.y, up.z))) faults.push("says its guest's up along its right")
  }
  const by = seat['by']
  if (by !== undefined && !(isRecord(by) && [by['x'], by['y'], by['z']].every(part => part === undefined || (finite(part) && part >= -1 && part <= 1)))) {
    faults.push('is taken by no point of its guest')
  }
  const words = seat['words']
  if (words !== undefined && !(Array.isArray(words) && words.length > 0 && words.every(isWord))) faults.push('takes words that are not a list of words')
  const roles = seat['roles']
  if (roles !== undefined && !(Array.isArray(roles) && roles.length > 0 && roles.every(role => (DECOR_ROLES as readonly unknown[]).includes(role)))) {
    faults.push('takes roles that are not a list of the roles')
  }
  const trueSize = seat['trueSize']
  if (trueSize !== undefined && typeof trueSize !== 'boolean') faults.push('says whether its guest is drawn at its own size other than yes or no')
  const asks = seat['asks']
  if (asks !== undefined) {
    if (!isRecord(asks) || !isWord(asks['word'])) faults.push('asks for no word')
    else if (asks['props'] !== undefined && !(isRecord(asks['props'])
      && Object.values(asks['props']).every(value => ['string', 'number', 'boolean'].includes(typeof value)))) {
      faults.push('asks for its guest with what is not props')
    }
  }
  return faults
}

/**
 * Whether something an artifact offers as a seat is one a frame can fill: a
 * word for a name, a place, room above nothing, ways its guest could lie,
 * and a clean say of what it takes. A frame fills only these and passes over
 * anything else, so a seat said wrongly holds nothing rather than something
 * standing askew.
 */
export const isDecorSeat = (seat: unknown): seat is DecorSeat => seatFaults(seat).length === 0

/** What is wrong with the seats an artifact offers, by name. */
function seatsFaults(seats: unknown): string[] {
  if (seats === undefined) return []
  if (!Array.isArray(seats)) return ['its seats are not a list']
  const faults: string[] = []
  const called = new Set<string>()
  for (const seat of seats as readonly unknown[]) {
    const name = isRecord(seat) && typeof seat['name'] === 'string' ? seat['name'] : ''
    for (const fault of seatFaults(seat)) faults.push(name ? `its seat "${name}" ${fault}` : `a seat of it ${fault}`)
    if (name && called.has(name)) faults.push(`two of its seats are called "${name}"`)
    if (name) called.add(name)
  }
  return faults
}

/** What is wrong with something made, as sentences without a subject. */
function instanceFaults(made: DecorInstance | undefined, hasFields: boolean): string[] {
  if (!made || typeof made !== 'object') return ['it made nothing']
  const faults: string[] = []
  if (!made.node || typeof made.node !== 'object') faults.push('it has no node')
  const extent = made.extent
  if (!extent || ![extent.x, extent.y, extent.z].every(side => finite(side) && side > 0)) {
    faults.push('its extent is not a room it could take')
  }
  if (made.rest && ![made.rest.yaw, made.rest.pitch, made.rest.sway].every(finite)) faults.push('its rest is not a way to be looked at')
  if (typeof made.update !== 'function') faults.push('it has no update')
  if (typeof made.dispose !== 'function') faults.push('it has no dispose')
  if (made.page) {
    const { left, top, right, bottom, lines, spacing } = made.page
    const within = [left, top, right, bottom].every(edge => finite(edge) && edge >= 0 && edge <= 1)
    if (!within || left >= right || top >= bottom || !(finite(lines) && lines > 0) || !(finite(spacing) && spacing >= 0)) {
      faults.push('its page is not a part of itself')
    }
    if (typeof made.write !== 'function') faults.push('it has a page and no way to be written on')
    for (const way of ['typeset', 'show'] as const) {
      if (made.page[way] !== undefined && typeof made.page[way] !== 'function') faults.push(`its page's ${way} is not a way to ask it`)
    }
  }
  if (made.spoken !== undefined) {
    const spoken = made.spoken as Partial<Record<keyof DecorSpoken, unknown>> | null
    if (typeof spoken !== 'object' || spoken === null || typeof spoken.title !== 'string'
      || ![spoken.date, spoken.datetime].every(part => part === undefined || typeof part === 'string')) {
      faults.push('what it says it painted is not words')
    }
  }
  if (made.showing !== undefined && !(isRecord(made.showing)
    && Object.values(made.showing).every(value => ['string', 'number', 'boolean'].includes(typeof value)))) {
    faults.push('what it says it shows is not props')
  }
  if (hasFields && typeof made.set !== 'function') faults.push('its schema has fields and it has no set')
  for (const notice of ['hovered', 'carried', 'seated'] as const) {
    if (made[notice] !== undefined && typeof made[notice] !== 'function') faults.push(`its ${notice} is not a notice it can be given`)
  }
  if (made.tapSeat !== undefined && typeof made.tapSeat !== 'function') faults.push('its tapSeat is not a way to press what it asked for')
  faults.push(...actFaults(made.acts))
  // Read inside a guard: a list said by a getter may throw, and conformance
  // answers faults and never throws.
  try { faults.push(...seatsFaults(made.seats)) } catch (error) { faults.push(`its seats could not be read (${reason(error)})`) }
  return faults
}

/** What is wrong with what an artifact says a press on it does, by name. */
function actFaults(acts: unknown): string[] {
  if (acts === undefined) return []
  if (!Array.isArray(acts)) return ['its acts are not a list']
  const faults: string[] = []
  const keyed = new Set<string>()
  for (const act of acts as readonly unknown[]) {
    const one = (typeof act === 'object' && act !== null ? act : {}) as Partial<Record<keyof DecorAct, unknown>>
    const key = one.key
    if (!isKey(key)) { faults.push(`an act of it is not keyed under ${WORDS_UNDER}`); continue }
    const called = key as string
    if (keyed.has(called)) faults.push(`two of its acts are keyed "${called}"`)
    keyed.add(called)
    if (!stated(one.label)) faults.push(`its act "${called}" has no words`)
    if (typeof one.run !== 'function') faults.push(`its act "${called}" has no way to be done`)
    if (one.ready !== undefined && typeof one.ready !== 'function') faults.push(`its act "${called}" cannot say whether it can be done`)
  }
  return faults
}

/**
 * RUN AN ARTIFACT THROUGH ITS FIXTURES. Answers every way it does not keep
 * the contract; an empty list conforms.
 *
 * What is stated is always checked: its word, its role, its schema and that
 * each default is a value its own field takes, its still, its depth, its
 * aspect (and, since version 6, that the pictures of its answers are a way
 * to ask for one), its keys, that every fixture's props are props its schema takes,
 * and, where its schema has fields, that some fixture shows it otherwise
 * than as it comes (with one way to show it, nothing could prove `set`).
 *
 * With `options.context` each fixture is also made, stepped at the moment
 * its picture is taken, SET, written on and let go twice. Set means shown
 * every other way without being made again: once made, a fixture is set to
 * the artifact's defaults and to every other fixture's props in turn, then
 * back to its own, and is looked over after each (its extent may change).
 * So an artifact whose `set` cannot show a value it was not made with fails.
 * It is also made with no props at all, as a bare stage makes it, and made
 * twice at once, because one artifact stands in several places.
 *
 * What it says of itself since version 3 is looked over with the rest: the
 * notices it takes (`hovered`, `carried`) and its named acts. Made, it is
 * given each notice it takes, on and off, stepped between, and each act is
 * asked whether it can be done; an act is never done here, since doing one
 * is a press, and conformance presses nothing. Its seats (version 5) are
 * looked over with the rest, after every set as before it, since a set may
 * move one: each is a seat a frame can fill (`isDecorSeat`) and no two
 * share a name. Made, it is told each seat was filled and emptied where it
 * takes that notice (`seated`), and stepped between; a guest is never made
 * here, since bringing one is the frame's, and `tapSeat` is never called,
 * since that is a press. A fixture that a set left in
 * no known state (the set threw, or what it left does not keep the
 * contract) is said to fail there and is asked nothing more: not handled,
 * its acts not asked, not written on. Conformance answers faults and never
 * throws, whatever a set leaves behind.
 */
export function conformDecor<S extends DecorPropsSchema>(
  artifact: DecorArtifact<S>,
  fixtures: readonly DecorFixture<S>[],
  options: DecorConformanceOptions = {},
): string[] {
  const fails: string[] = []
  const who = stated(artifact?.name) ? artifact.name : 'the artifact'
  const fail = (what: string): void => { fails.push(`${who}: ${what}`) }
  if (!artifact || typeof artifact !== 'object') return [`${who}: it is not an artifact`]

  if (!isWord(artifact.name)) fail('its name is not a word a tile could be named')
  if (!stated(artifact.label)) fail('it has no label')
  const keys: readonly (readonly [string, unknown])[] = [
    ['labelKey', artifact.labelKey], ['shortKey', artifact.shortKey], ['hintKey', artifact.hintKey], ['aspect.partKey', artifact.aspect?.partKey],
  ]
  for (const [field, key] of keys) {
    if (key !== undefined && !isKey(key)) fail(`its ${field} is not a key under ${WORDS_UNDER}`)
  }
  if (artifact.role === undefined) fail('it states no role')
  else if (!(DECOR_ROLES as readonly string[]).includes(artifact.role)) fail(`its role "${artifact.role}" is not one of the roles`)
  if (artifact.aspect) {
    if (!stated(artifact.aspect.part)) fail('its aspect has no word for its line to open with')
    if (typeof artifact.aspect.choices !== 'function') fail('its aspect has no choices to ask for')
    if (artifact.aspect.pictures !== undefined && !isAnswerPictures(artifact.aspect.pictures)) fail("its aspect's pictures are not a way to picture an answer")
  }
  if (artifact.depth !== undefined && !isWord(artifact.depth)) fail('its depth is not the word of an artifact')

  const schema = isRecord(artifact.schema) ? artifact.schema : undefined
  if (!schema) fail('it states no props schema (one with nothing to vary states an empty one)')
  else for (const fault of schemaFaults(schema)) fail(fault)

  const still = artifact.still
  if (!still) fail('it states no still for the wall')
  else {
    if (!(finite(still.at) && still.at >= 0)) fail('its still has no moment to be taken at')
    if (![still.yaw, still.pitch].every(turn => turn === undefined || finite(turn))) fail('its still is not a way to be looked at')
  }
  if (typeof artifact.make !== 'function') fail('it has no make')

  // Every way it is shown, each once: as it comes, then as each fixture
  // shows it. What a fixture is set to, and set back from, is taken from here.
  const hasFields = !!schema && Object.keys(schema).length > 0
  const ways: { readonly to: string; readonly props: DecorProps }[] = [{ to: 'to its defaults', props: decorDefaults(schema) }]
  let shown = 0

  if (!fixtures.length) fail('it has no fixtures')
  const called = new Set<string>()
  for (const fixture of fixtures) {
    if (!stated(fixture?.name)) { fail('a fixture has no name'); continue }
    if (called.has(fixture.name)) fail(`two fixtures are called "${fixture.name}"`)
    called.add(fixture.name)
    const read = decorProps(schema, fixture.props)
    for (const refusal of read.refused) {
      fail(`fixture "${fixture.name}" gives ${refusal.field || 'props'} what its schema refuses (${refusal.why})`)
    }
    shown++
    if (!ways.some(way => sameProps(way.props, read.props))) ways.push({ to: `to fixture "${fixture.name}"`, props: read.props })
    if (fixture.at !== undefined && !(finite(fixture.at) && fixture.at >= 0)) fail(`fixture "${fixture.name}" has no moment to be taken at`)
    if (fixture.words !== undefined && typeof fixture.words !== 'string') fail(`fixture "${fixture.name}" carries words that are not words`)
  }
  if (hasFields && shown && ways.length < 2) {
    fail('its schema has fields and every fixture shows it as it comes; one must show it otherwise, or nothing proves it can be set')
  }

  const context = options.context
  if (!context || typeof artifact.make !== 'function') return fails

  const attempt = (what: string, act: () => void): void => {
    try { act() } catch (error) { fail(`${what}: ${reason(error)}`) }
  }
  /** Make one. Null when making threw; whatever came back otherwise. */
  const make = (what: string, props?: DecorPropsOf<S>): { made: DecorInstance | undefined } | null => {
    try { return { made: artifact.make(context, props) } } catch (error) { fail(`${what}: ${reason(error)}`); return null }
  }
  const letGo = (made: DecorInstance | undefined, what: string): void => {
    if (typeof made?.dispose !== 'function') return
    attempt(`${what} could not be let go`, () => made.dispose())
    attempt(`${what} could not be let go a second time`, () => made.dispose())
  }

  for (const fixture of fixtures) {
    if (!stated(fixture?.name)) continue
    const what = `fixture "${fixture.name}"`
    const props = decorProps(schema, fixture.props).props as DecorPropsOf<S>
    const came = make(`${what} could not be made`, props)
    if (!came) continue
    const made = came.made
    const faults = instanceFaults(made, hasFields)
    for (const fault of faults) fail(`${what}: ${fault}`)
    if (made && !faults.length) {
      const at = finite(fixture.at) ? fixture.at : finite(still?.at) ? still.at : 0
      attempt(`${what} could not be stepped`, () => { made.update(0, 0); made.update(1 / 60, at) })
      // Whether it is still in a state it can be known in. A set that threw,
      // or left it something that does not keep the contract, leaves it in
      // none: the tour ends there, that is said, and nothing more is asked
      // of it (its notices, its acts, its words), since each would be asked
      // of something that is not what it says it is.
      let sound = true
      if (typeof made.set === 'function') {
        // Shown every other way in turn, then as itself again. Where there is
        // no other way (nothing to vary), it is set to what it already shows.
        const others = ways.filter(way => !sameProps(way.props, props))
        const tour = others.length ? [...others, { to: 'back to itself', props }] : [{ to: 'to itself', props }]
        for (const way of tour) {
          // It is handed a copy, so nothing it does to one reaches the next.
          try { made.set({ ...way.props }) } catch (error) { fail(`${what} could not be set ${way.to}: ${reason(error)}`); sound = false; break }
          const after = instanceFaults(made, hasFields)
          for (const fault of after) fail(`${what}, set ${way.to}: ${fault}`)
          if (after.length) { sound = false; break }
          // What it says it shows is what it was set to, where nothing hosts
          // it (with a scene, what the entry chose is laid over the props).
          const showing = made.showing
          if (showing && schema && !context.scene) {
            const off = Object.keys(showing).find(field =>
              !Object.prototype.hasOwnProperty.call(schema, field) || showing[field] !== way.props[field])
            if (off !== undefined) fail(`${what}, set ${way.to}: it says it shows ${off} otherwise than it was set`)
          }
        }
      }
      if (sound) {
        // Handled as a frame handles it: a pointer over it, then up, carried,
        // set down, and the pointer gone. Only the notices it takes.
        if (made.hovered || made.carried) {
          attempt(`${what} could not be told it is handled`, () => {
            made.hovered?.(true)
            made.carried?.(true)
            made.update(1 / 60, at)
            made.carried?.(false)
            made.hovered?.(false)
            made.update(1 / 60, at)
          })
        }
        // Told its seats were filled and emptied, as a frame that fills them
        // tells it. Sound, so each seat is one; only the notice it takes.
        const seats: readonly DecorSeat[] = Array.isArray(made.seats) ? made.seats : []
        if (seats.length && typeof made.seated === 'function') {
          attempt(`${what} could not be told its seats were filled`, () => {
            for (const seat of seats) made.seated?.(seat.name, seat.asks?.word ?? 'guest')
            made.update(1 / 60, at)
            for (const seat of seats) made.seated?.(seat.name, null)
            made.update(1 / 60, at)
          })
        }
        // Sound, so each act is one (`actFaults` found nothing); nothing of
        // one is read outside `attempt` all the same, so no act can throw
        // past it.
        const acts: readonly unknown[] = Array.isArray(made.acts) ? made.acts : []
        for (const act of acts) {
          const one = (typeof act === 'object' && act !== null ? act : {}) as Partial<Record<keyof DecorAct, unknown>>
          const called = typeof one.key === 'string' ? one.key : ''
          attempt(`${what} could not say whether its act "${called}" can be done`, () => {
            const can = (one as Partial<DecorAct>).ready?.()
            if (can !== undefined && typeof can !== 'boolean') throw new Error(`it answered ${String(can)}`)
          })
        }
        const words = fixture.words
        if (words !== undefined && made.write) attempt(`${what} could not be written on`, () => made.write?.(words))
        // A page that sets its own words sets these, as lines on pages.
        const page = made.page
        if (page && typeof page.typeset === 'function') {
          attempt(`${what} could not set its words`, () => {
            const set = page.typeset?.(words ?? '', words ? undefined : 'invitation')
            if (!set || !Array.isArray(set.lines) || !(finite(set.pages) && set.pages >= 1) || !(finite(set.perPage) && set.perPage >= 1)
              || typeof set.width !== 'function') throw new Error('what it set is not lines on pages')
            if (set.stroke !== undefined && (typeof set.stroke !== 'function' || !(finite(set.stroke(1)) && set.stroke(1) >= 0))) throw new Error('how heavy its pen goes is not a width')
            if (set.lines.some(line => !(finite(line.page) && line.page >= 0 && line.page < set.pages))) throw new Error('a line it set is on no page it has')
          })
        }
        if (page && typeof page.show === 'function') attempt(`${what} could not turn to its first page`, () => page.show?.(0))
      }
    }
    letGo(made, what)
  }

  // As a bare stage makes it: with no props at all, and more than once.
  const first = make('it could not be made with no props')
  if (first) {
    for (const fault of instanceFaults(first.made, hasFields)) fail(`made with no props: ${fault}`)
    const second = make('it could not be made a second time')
    if (first.made?.node && first.made.node === second?.made?.node) fail('two makes share one node; each make is a separate thing')
    letGo(second?.made, 'the second made')
    letGo(first.made, 'the first made')
  }

  return fails
}

/**
 * RUN A SETTING THROUGH ITS FIXTURES. Answers every way it does not keep the
 * contract; an empty list conforms.
 *
 * A setting lacking an anchor for any role, or for the shelf, FAILS: that is
 * what lets a later artifact be placed by its role with no setting edited.
 * So does a shelf with no `step`: what an anchor has no room for waits on
 * the shelf, so the shelf holds many in every room. A setting has at least
 * one fixture; a fixture says how many things stand at each anchor, and an
 * anchor asked to hold more than one must say how far apart they stand.
 *
 * Its colours are the look's: a lamp and the ground must name a colour the
 * look has, and a look override must be one `lookWith` keeps (a name the
 * look has, a `#rrggbb` value). An override that would be dropped there
 * without a word fails here.
 *
 * What it sets out, where it says, is a list of roles, each once. A fixture
 * is not held to it: a fixture counts what stands at each anchor, and every
 * role keeps its anchor whether it is set out or not, so one set of
 * fixtures holds in every arrangement of a room.
 *
 * With `options.context` what the setting draws of itself is made, stepped
 * and let go twice.
 */
export function conformSetting(
  setting: DecorSetting,
  fixtures: readonly DecorSettingFixture[],
  options: DecorConformanceOptions = {},
): string[] {
  const fails: string[] = []
  const who = stated(setting?.name) ? setting.name : 'the setting'
  const fail = (what: string): void => { fails.push(`${who}: ${what}`) }
  if (!setting || typeof setting !== 'object') return [`${who}: it is not a setting`]

  if (!isWord(setting.name)) fail('its name is not a word a tile could be named')
  if (!stated(setting.label)) fail('it has no label')
  if (setting.labelKey !== undefined && !isKey(setting.labelKey)) fail(`its labelKey is not a key under ${WORDS_UNDER}`)

  const lamp = (name: string, value: DecorLamp | undefined, wanted: boolean): void => {
    if (value === undefined) { if (wanted) fail(`its light has no ${name} lamp`); return }
    const shines = isRecord(value) && isLookToken(value.color) && finite(value.intensity) && value.intensity > 0
      && isPoint(value.from) && (value.from.x !== 0 || value.from.y !== 0 || value.from.z !== 0)
    if (!shines) fail(`its ${name} lamp is not a lamp (a colour of the look by name, a strength above zero, somewhere to shine from)`)
  }
  const light = isRecord(setting.light) ? setting.light : undefined
  if (!light) fail('it has no light')
  else {
    lamp('key', light.key, true)
    lamp('fill', light.fill, false)
    lamp('rim', light.rim, false)
    const air = light.air
    if (air !== undefined && !(isRecord(air) && isLookToken(air.sky) && isLookToken(air.ground) && finite(air.intensity) && air.intensity >= 0)) {
      fail('its air is not two colours of the look by name and a strength')
    }
  }
  if (!isRecord(setting.ground) || !isLookToken(setting.ground.color)) fail('it has no ground (a colour of the look by name)')
  if (!(finite(setting.exposure) && setting.exposure > 0)) fail('it has no exposure')

  const anchors: Record<string, DecorAnchor | undefined> = isRecord(setting.anchors) ? setting.anchors : {}
  if (!isRecord(setting.anchors)) fail('it has no anchors')
  const known: readonly string[] = DECOR_ANCHORS
  for (const name of known) {
    const anchor = Object.prototype.hasOwnProperty.call(anchors, name) ? anchors[name] : undefined
    if (!anchor) { fail(`it has no anchor for "${name}"`); continue }
    const stands = isRecord(anchor) && isPoint(anchor.at) && isRecord(anchor.room)
      && finite(anchor.room.x) && anchor.room.x > 0 && finite(anchor.room.y) && anchor.room.y > 0
    if (!stands) fail(`its anchor for "${name}" is not a place (a point, and room above zero)`)
    else if (anchor.step !== undefined && !(isPoint(anchor.step) && (anchor.step.x !== 0 || anchor.step.y !== 0 || anchor.step.z !== 0))) {
      fail(`its anchor for "${name}" steps nowhere`)
    }
    else if (name === DECOR_SHELF && anchor.step === undefined) {
      fail('its shelf has no step: what an anchor has no room for waits there, so it holds many')
    }
    if (stands && anchor.places !== undefined && !(Array.isArray(anchor.places) && anchor.places.length > 0 && anchor.places.every(isPoint))) {
      fail(`its anchor for "${name}" names places that are not points`)
    }
  }
  for (const name of Object.keys(anchors)) {
    if (!known.includes(name)) fail(`it has an anchor "${name}" that no role or shelf is called`)
  }
  // What it sets out: roles, each once. The shelf is not a role, and is
  // always there for what is not set out.
  const setOut: unknown = setting.setOut
  if (setOut !== undefined) {
    const roles: readonly string[] = DECOR_ROLES
    const listed: readonly unknown[] = Array.isArray(setOut) ? setOut : []
    if (!Array.isArray(setOut) || !listed.every(role => typeof role === 'string' && roles.includes(role)) || new Set(listed).size !== listed.length) {
      fail('what it sets out is not a list of roles, each once')
    }
  }

  if (!isRecord(setting.look)) fail('it states no look overrides (one that changes nothing states none, as an empty record)')
  else {
    // Exactly what `lookWith` keeps. Anything else would be dropped there.
    const overrides: Record<string, unknown> = setting.look
    for (const token of Object.keys(overrides)) {
      if (!isLookToken(token)) fail(`its look override "${token}" names no colour of the look`)
      else if (!isHex(overrides[token])) fail(`its look override "${token}" is not a colour (#rrggbb)`)
    }
  }
  const traits: readonly unknown[] | undefined = Array.isArray(setting.traits) ? setting.traits : undefined
  if (!traits) fail('it states no traits (one that asks for nothing states an empty list)')
  else if (!traits.every(isWord) || new Set(traits).size !== traits.length) fail('its traits are not a list of words, each once')
  if (setting.make !== undefined && typeof setting.make !== 'function') fail('what it draws of itself is not a way to make it')

  if (!fixtures.length) fail('it has no fixtures')
  const called = new Set<string>()
  for (const fixture of fixtures) {
    if (!stated(fixture?.name)) { fail('a fixture has no name'); continue }
    if (called.has(fixture.name)) fail(`two fixtures are called "${fixture.name}"`)
    called.add(fixture.name)
    const standing: Record<string, number | undefined> = isRecord(fixture.standing) ? fixture.standing : {}
    for (const name of Object.keys(standing)) {
      const count = standing[name]
      if (!known.includes(name)) { fail(`fixture "${fixture.name}" stands things at "${name}", which no role or shelf is called`); continue }
      if (!(typeof count === 'number' && Number.isInteger(count) && count >= 0)) { fail(`fixture "${fixture.name}" stands no count of things at "${name}"`); continue }
      // A shelf that holds one has been said already, once, above.
      const anchor = anchors[name]
      const holds = anchor ? anchorHolds(anchor) : Infinity
      if (count > holds && name !== DECOR_SHELF) {
        fail(holds === 1
          ? `fixture "${fixture.name}" stands ${count} things at "${name}", and that anchor holds one (the rest wait on the shelf, and are counted there)`
          : `fixture "${fixture.name}" stands ${count} things at "${name}", and that anchor names ${holds} places (the rest wait on the shelf, and are counted there)`)
      }
    }
  }

  const context = options.context
  if (!context || typeof setting.make !== 'function') return fails
  let scenery: DecorScenery | undefined
  try { scenery = setting.make(context) } catch (error) { fail(`what it draws of itself could not be made: ${reason(error)}`); return fails }
  if (!scenery || typeof scenery !== 'object' || !scenery.node) { fail('what it draws of itself has no node'); return fails }
  const drawn = scenery
  if (drawn.update) {
    try { drawn.update(0, 0); drawn.update(1 / 60, 1) } catch (error) { fail(`what it draws of itself could not be stepped: ${reason(error)}`) }
  }
  if (typeof drawn.dispose !== 'function') fail('what it draws of itself has no dispose')
  else {
    try { drawn.dispose(); drawn.dispose() } catch (error) { fail(`what it draws of itself could not be let go, or not twice: ${reason(error)}`) }
  }
  return fails
}

// ── the journal's scene ───────────────────────────────────────────────

/** The view a journal tile opens as: its decorations, in three dimensions. */
export const JOURNAL_VIEW = 'journal'
/** The mark that makes a tile open as that view. */
export const JOURNAL_KIND = 'visual:journal:scene'
export const JOURNAL_COHORT = 'journal-scene'
// What the journal view asks for is no list written here (version 3 retired
// `JOURNAL_TRAITS`): each trait is a word something is registered under,
// and the view's list is derived from the registry (scene/seams/traits.ts,
// CT6). A child tile of that name fills a trait, and until one does the
// view's own version stands.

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

/**
 * Take an aspect's decision back out of a page's words, and answer the new
 * words (version 4): what `writeAspect` put in, taken out again, as when a
 * seal's answer is lifted off the page.
 *
 * The decision is found by any of the ways it is said (`said`: its label
 * as the page shows it, its id), each compared as the page folds a word. A
 * naming aspect takes away a first line that is the name. Any other takes
 * the decision off the line that opens `Part:`, and a line left with no
 * decision on it goes with it. Words that hold no such decision are
 * answered as they are.
 */
export function unwriteAspect(words: string, part: string, said: string | readonly string[], names = false): string {
  const ways = (typeof said === 'string' ? [said] : [...said]).map(way => fold(way)).filter(Boolean)
  if (!ways.length) return words
  const lines = words.split(/\r?\n/)
  const partOf = (line: string): string => /^\s*([^:：]{1,28})[:：]/.exec(line)?.[1] ?? ''
  if (names) {
    if (partOf(lines[0] ?? '') || !ways.includes(fold(lines[0] ?? ''))) return words
    lines.shift()
    return lines.join('\n')
  }
  const at = lines.findIndex(line => fold(partOf(line)) === fold(part))
  if (at < 0) return words
  const opening = /^[^:：]*[:：]/.exec(lines[at])?.[0] ?? `${part}:`
  const have = lines[at].slice(opening.length).split(',').map(one => one.trim()).filter(Boolean)
  const kept = have.filter(one => !ways.includes(fold(one)))
  if (kept.length === have.length) return words
  if (kept.length) lines[at] = `${opening} ${kept.join(', ')}`
  else lines.splice(at, 1)
  return lines.join('\n')
}
