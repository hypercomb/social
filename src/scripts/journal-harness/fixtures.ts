// scripts/journal-harness/fixtures.ts
//
// WHAT THE HARNESS CAPTURES (CT10, documentation/cigar-journal-master-plan.md
// section 6): four viewports, each on two builds of Pixi, for every fixture.
// That is eight stills a fixture. Pure data: the page reads it to plant its
// stand-in hive, the driver reads it to know what to ask for.
//
// A fixture is a small hive (tiles by name, with the words a tile's page
// holds) and the tile the scene is opened on. Nothing here is the journal's
// own code; the scene decides what a tile shows.

export interface Viewport {
  readonly name: string
  readonly width: number
  readonly height: number
}

/** CT10's four. The names are the stills' file names. */
export const VIEWPORTS: readonly Viewport[] = [
  { name: '375x812', width: 375, height: 812 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
]

/**
 * The two Pixis a participant can be on. `eval` is Pixi as the dev shell
 * bundles it (it generates its uniform code with `new Function`). `noeval` is
 * the `pixi.js/unsafe-eval` build with the bridge for `@pixi/3d`'s parsers
 * (essentials presentation/tiles/pixi3d-no-eval.ts): what the web shell,
 * visitors and hosts run, under a policy that forbids eval.
 */
export const BUILDS = ['eval', 'noeval'] as const
export type Build = (typeof BUILDS)[number]

export interface FixtureTile {
  readonly name: string
  /** The words in the tile's `page` slot, if it has a page. */
  readonly page?: string
  readonly children?: readonly FixtureTile[]
}

export interface Fixture {
  readonly name: string
  /** One line on what it is for. */
  readonly says: string
  /** The route to the tile the scene is opened on. */
  readonly at: readonly string[]
  /** The hive: the tiles under its root. */
  readonly tiles: readonly FixtureTile[]
  /** Traits given to the tile at `at`, beyond the ones the view declares. */
  readonly given?: readonly string[]
  /** `false`: the page reports the float colour buffer extension as missing
   *  before Pixi starts (no-float.ts), so the fallback lighting is drawn. */
  readonly floatColourBuffer?: false
  /** The arrangement of the room the stage is handed, by the setting's own
   *  word for it (the daylight desk's `set-out`: the full desk of owner
   *  decision D-27). Left out, the room is the scene's own, as it opens.
   *  The scene has no word for an arrangement yet, so the page hands it to
   *  the stage as the scene makes it (scene-entry.ts `arrange`), and the
   *  capture is reported as gone wrong if it could not. */
  readonly arrangement?: string
}

/** A page of the hand, in the shape the sheet's own invitation asks for: the
 *  cigar's name first, then each part on its own line. */
const WORDS = [
  'The long afternoon robusto',
  'Flavour: cocoa, cedar',
  'Strength: Medium',
  'Wrapper: Habano',
  'Burn: Even',
  'Draw: Just right',
  'Pairing: black coffee, then nothing at all',
].join('\n')

export const FIXTURES: readonly Fixture[] = [
  {
    name: 'default',
    says: 'the default journal: header, cigar, sheet and seals, nothing written yet',
    at: ['cigar-journal'],
    tiles: [{ name: 'cigar-journal' }],
  },
  {
    name: 'written',
    says: 'the default journal with a page of words on the sheet',
    at: ['cigar-journal'],
    tiles: [{ name: 'cigar-journal', page: WORDS }],
  },
  {
    name: 'sheet',
    says: 'the sheet alone: the tile that is the scroll, with its words',
    at: ['cigar-journal', 'scroll'],
    tiles: [{ name: 'cigar-journal', children: [{ name: 'scroll', page: WORDS }] }],
  },
  {
    name: 'no-float',
    says: 'the default journal on a device with no float colour buffer',
    at: ['cigar-journal'],
    tiles: [{ name: 'cigar-journal', page: WORDS }],
    floatColourBuffer: false,
  },
]

/**
 * MILESTONE MS1 (plan 9.2 and 16; owner decision D-27): the same journal in
 * the second of the two layouts jwize is shown to choose between, the full
 * desk, with every object set out at its own place. The first layout, his
 * composition, is the scene as it opens: `default` and `written` above.
 *
 * Not in FIXTURES, so a plain run captures what it always has and two runs
 * stay comparable; a run asks for these by name (`--fixture full-desk`).
 */
export const MILESTONE_FIXTURES: readonly Fixture[] = [
  {
    name: 'full-desk',
    says: 'the default journal in the full desk (D-27): every object set out, nothing written yet',
    at: ['cigar-journal'],
    tiles: [{ name: 'cigar-journal' }],
    arrangement: 'set-out',
  },
  {
    name: 'full-desk-written',
    says: 'the full desk (D-27) with a page of words on the sheet',
    at: ['cigar-journal'],
    tiles: [{ name: 'cigar-journal', page: WORDS }],
    arrangement: 'set-out',
  },
]

/** Every fixture a run can be asked for by name. */
export const ALL_FIXTURES: readonly Fixture[] = [...FIXTURES, ...MILESTONE_FIXTURES]

export const fixtureNamed = (name: string): Fixture | undefined =>
  ALL_FIXTURES.find(fixture => fixture.name === name)

/** The file a still is kept in, under its label's folder. */
export const stillPath = (fixture: string, viewport: string, build: Build, variant = ''): string =>
  `${fixture}/${viewport}-${build}${variant ? `.${variant}` : ''}.png`
