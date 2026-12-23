// scripts/journal-fixtures/fixture.ts
//
// THE FIXTURE HIVE, AS DATA. What the seeding makes in a fresh profile:
//
//   /cigar-journal                       the one journal tile (plan D-5); it opens as the journal scene
//   /cigar-journal/<trait>               one child per trait the journal view asks for
//   /cigar-journal/scroll                … whose page holds the journal's own words
//   /cigar-journal/<entry>               a few entries, each a tile named cigar, date, suffix (plan D-4),
//                                        each keeping its words in its own page slot
//
// Nothing here runs. seed-hive.ts turns it into the lines a participant says.
//
// THE WORDS ARE THE OLD PAGE (plan D-3, CT6): a first line that names the
// cigar, then one `Part: value` line per aspect, in English display text, as
// today's scene writes them (decor/kit/decor.ts `writeAspect`). That is the
// place every later reader must still read and never rewrite. The entry
// document of CT3 arrives with its own package; when it does, an entry here
// gains the gesture that makes one and keeps these words as the legacy case.

/** The journal tile (D-5). */
export const JOURNAL_TILE = 'cigar-journal'

/** The view a journal tile opens as, and the word that makes it one. */
export const JOURNAL_VIEW = 'journal'

/**
 * The mark `/journal here` writes on a tile, the kind of decoration that makes
 * it open as the view (decor/kit/decor.ts `JOURNAL_KIND`). Only a fallback too:
 * a hive that knows the view names its mark in the view's descriptor, and that
 * is used. Whether a tile is a journal is read from this mark on its own layer,
 * so it can be read while the view's bee still sleeps.
 */
export const JOURNAL_MARK_TODAY = 'visual:journal:scene'

/**
 * The traits the journal view asks for TODAY, in its own order. Only a
 * fallback: a running hive is asked what its journal view declares and that
 * answer is used. The dry run, which has no hive to ask, plans from this.
 * The plan's three further aspect words (cut, light, moment) are vocabulary
 * until their artifacts register; a hive that declares them gets them.
 */
export const JOURNAL_TRAITS_TODAY = [
  'cigar', 'scroll', 'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing',
] as const

/** The child whose page holds the journal tile's own words. */
export const PAGE_TRAIT = 'scroll'

/** The parts of a page, in the order the scene's shelf offers them. */
export const PAGE_PARTS = ['Flavour', 'Strength', 'Wrapper', 'Vitola', 'Burn', 'Draw', 'Pairing'] as const
export type PagePart = typeof PAGE_PARTS[number]

export interface FixtureSmoke {
  /** The cigar's name: the page's first line. */
  readonly cigar: string
  /** Each part's answers, as today's choice lists spell them. */
  readonly parts: Readonly<Partial<Record<PagePart, readonly string[]>>>
  /** What was written below the parts. */
  readonly words?: string
}

export interface FixtureEntry extends FixtureSmoke {
  /** The day of the smoke, `YYYY-MM-DD`. Fixed, so the fixture is the same on every run. */
  readonly date: string
  /** The short suffix that keeps two smokes of one cigar on one day apart. Fixed too. */
  readonly suffix: string
}

/** The journal tile's own page: what is on its scroll. */
export const JOURNAL_PAGE: FixtureSmoke = {
  cigar: 'Vega Alta Robusto',
  parts: {
    Flavour: ['Cedar', 'Leather', 'Espresso'],
    Strength: ['Medium to full'],
    Wrapper: ['Habano'],
    Vitola: ['Robusto'],
    Burn: ['Even'],
    Draw: ['Just right'],
    Pairing: ['Black coffee'],
  },
  words: 'The first third is all cedar. It settles into leather and stays there.',
}

/** A few smokes, oldest first. Invented cigars: no fixture names a real one. */
export const ENTRIES: readonly FixtureEntry[] = [
  {
    cigar: 'Vega Alta Robusto',
    date: '2026-11-02',
    suffix: 'a1f3',
    parts: {
      Flavour: ['Cedar', 'Leather', 'Espresso'],
      Strength: ['Medium to full'],
      Wrapper: ['Habano'],
      Vitola: ['Robusto'],
      Burn: ['Even'],
      Draw: ['Just right'],
      Pairing: ['Black coffee'],
    },
    words: 'After dinner on the porch. Held its ash past the band.',
  },
  {
    cigar: 'Monte Claro Corona',
    date: '2026-11-09',
    suffix: 'c27e',
    parts: {
      Flavour: ['Cream', 'Almond', 'Honey'],
      Strength: ['Mild to medium'],
      Wrapper: ['Connecticut'],
      Vitola: ['Corona'],
      Burn: ['Razor even'],
      Draw: ['Easy'],
    },
    words: 'A morning cigar. Gone in forty minutes.',
  },
  {
    cigar: 'Sierra Negra Toro',
    date: '2026-11-21',
    suffix: '9b40',
    parts: {
      Flavour: ['Dark Chocolate', 'Black Pepper', 'Molasses'],
      Strength: ['Full'],
      Wrapper: ['Maduro'],
      Vitola: ['Toro'],
      Burn: ['A little wavy'],
      Draw: ['Firm'],
      Pairing: ['Aged rum'],
    },
    // No words: a page that is only its parts is a real case too.
  },
  {
    // The same cigar a second time: two entries, two tiles, one cigar.
    cigar: 'Vega Alta Robusto',
    date: '2026-11-21',
    suffix: '4d18',
    parts: {
      Strength: ['Medium to full'],
      Burn: ['Needed relighting'],
      Draw: ['Tight'],
    },
    words: 'A tight one from the same box.',
  },
]

/**
 * A name as a tile carries it: lowercase letters, digits and hyphens, at most
 * 64 (core `normalizeCell`). Written out here so a fixture name can be checked
 * without a hive; the hive's own rule still decides what the tile is called.
 */
export function tileName(text: string): string {
  return text
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '')
}

/** An entry's tile name (D-4): the cigar's slug, the date, the short suffix. */
export function entryTileName(entry: FixtureEntry): string {
  const tail = `-${entry.date}-${entry.suffix}`
  return `${tileName(entry.cigar).slice(0, 64 - tail.length).replace(/-+$/g, '')}${tail}`
}

/**
 * The words of a page: the cigar's name, each part that has an answer as
 * `Part: a, b`, then the written words after a blank line. The shape
 * `writeAspect` builds one decision at a time.
 */
export function pageWords(smoke: FixtureSmoke): string {
  const lines = [smoke.cigar]
  for (const part of PAGE_PARTS) {
    const said = smoke.parts[part]
    if (said?.length) lines.push(`${part}: ${said.join(', ')}`)
  }
  if (smoke.words?.trim()) lines.push('', smoke.words.trim())
  return lines.join('\n')
}

export interface FixtureHive {
  readonly journal: string
  readonly view: string
  /** The mark that makes the journal tile open as the view. */
  readonly mark: string
  readonly traits: readonly string[]
  readonly pageTrait: string
  readonly page: FixtureSmoke
  readonly entries: readonly FixtureEntry[]
}

/** The fixture, with the traits a hive declared in place of today's list when it said any. */
export const fixtureHive = (declared?: readonly string[]): FixtureHive => ({
  journal: JOURNAL_TILE,
  view: JOURNAL_VIEW,
  mark: JOURNAL_MARK_TODAY,
  traits: declared?.length ? [...declared] : [...JOURNAL_TRAITS_TODAY],
  pageTrait: PAGE_TRAIT,
  page: JOURNAL_PAGE,
  entries: ENTRIES,
})
