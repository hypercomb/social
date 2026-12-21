// scripts/journal-harness/wire.ts
//
// WHAT CROSSES BETWEEN THE PAGE AND THE DRIVER. Types only: the page
// (page-harness.ts) answers in these shapes, the driver (drive-journal.ts)
// reads them. Plain data, so it survives the trip through Playwright.

import type { Build } from './fixtures.js'

/** A rectangle in CSS pixels, from the scene's top left. */
export interface CssBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** What the page is drawn over: the scene's host as the browser computed it. */
export interface GroundCss {
  /** `background-color`, as computed (`rgb(...)` or `rgba(...)`). */
  readonly color: string
  /** `background-image`, as computed (`none` or a gradient). */
  readonly image: string
}

export interface OpenResult {
  readonly ok: boolean
  readonly fixture: string
  /** Why the scene is not up, when it is not. */
  readonly reason?: string
  readonly build: Build
  /** This Pixi carries the no-eval tables (it is the build that may not eval). */
  readonly noEvalTables: boolean
  /** The page let a string be evaluated as code. */
  readonly evalAllowed: boolean
  /** The float colour buffer extension, as a fresh WebGL 2 context reports it. */
  readonly floatColourBuffer: boolean
  /** The graphics device, when the browser names it. */
  readonly renderer: string
  /** The artifacts that came up, in the scene's order. */
  readonly names: readonly string[]
  /** The stage offers `debug.frame`, the capture hook. */
  readonly hook: boolean
  /** What the scene counts as smoke, in words: what a smoke-off still leaves
   *  out (scene-entry.ts says it; nothing else is hidden). */
  readonly smokeIs: string
  /** Milliseconds from asking for the scene to the first frame with anything
   *  drawn in it; null when none came within the wait. */
  readonly firstLitMs: number | null
  /** Milliseconds from asking for the scene to its stage being made. */
  readonly stageMs: number | null
  /** What the scene told the participant along the way (`activity:log`). */
  readonly said: readonly string[]
  /** The layer slots the scene registered. */
  readonly slots: readonly string[]
  /** The traits the scene's view declares. */
  readonly traits: readonly string[]
  /** The arrangement of the room the stage was handed for the fixture
   *  (`Fixture.arrangement`); null when the scene's own room was used, or
   *  the arrangement asked for could not be handed over. Absent in runs
   *  taken before fixtures had arrangements. */
  readonly arrangement?: string | null
  /** The room the last stage was made in (the setting's word); null when no
   *  stage was made. Absent in runs taken before fixtures had rooms. */
  readonly room?: string | null
  /** The fixture's room is one the hive's bees hold back, added to this
   *  page's registry for the fixture (`Fixture.room`). */
  readonly roomAdded?: boolean
}

export interface StillAsk {
  /** Scene time in seconds, held by the capture hook. */
  readonly at?: number
  /** `false` puts the scene's smoke out of sight for this still: the nodes
   *  the scene itself says are smoke (`OpenResult.smokeIs`), and no others. */
  readonly smoke?: boolean
}

/** A still is `stage.debug.frame(at)` and nothing else: a stage without the
 *  hook gives none (the page throws, and the capture is a problem). */
export interface StillResult {
  /** The frame as a PNG data URL, as the hook gave it. */
  readonly dataUrl: string
  /** The scene time the still shows. */
  readonly at: number
  /** How many nodes were out of sight in it as smoke; 0 when smoke was not
   *  asked off, or the scene has none. */
  readonly hidden: number
}

export interface Boxes {
  /** The scene's surface in CSS pixels. */
  readonly surface: { readonly width: number; readonly height: number }
  /** Still pixels to one CSS pixel. */
  readonly scale: number
  /** Each artifact's spot: where the scene put it, or, for a stage that
   *  stands its artifacts at anchors, where its anchor falls
   *  (`stage.spotOf`). */
  readonly artifacts: Readonly<Record<string, CssBox>>
  /** Where the words go on each artifact that is written on. */
  readonly pages: Readonly<Record<string, CssBox>>
  /** The header, while it is page text outside the canvas. */
  readonly header: (CssBox & { readonly text: string }) | null
  readonly ground: GroundCss
}

/** One artifact's raw tally; measures.ts turns it into megabytes and triangles. */
export interface ArtifactTally {
  readonly name: string
  /** Milliseconds its `make` took. */
  readonly makeMs: number
  readonly meshes: readonly { readonly indices: number; readonly vertices: number }[]
  readonly textures: readonly {
    /** The texture source's own id: one source used twice is counted once. */
    readonly id: number
    readonly width: number
    readonly height: number
    readonly mipmapped: boolean
  }[]
}

export interface BenchRaw {
  /** Milliseconds between consecutive animation frames. */
  readonly frameMs: readonly number[]
  readonly seconds: number
}

/** `window.JournalHarness`, as the driver calls it. */
export interface JournalHarnessPage {
  readonly ready: Promise<OpenResult>
  still(ask?: StillAsk): Promise<StillResult>
  boxes(): Boxes
  tallies(): ArtifactTally[]
  bench(seconds: number): Promise<BenchRaw>
  /** Every time the page's content security policy refused something, as
   *  `directive: what was refused`. The harness's own question, whether a
   *  string may run as code, is one `script-src: eval` under a policy that
   *  forbids it; anything beyond that one is the scene's doing. */
  violations(): string[]
}
