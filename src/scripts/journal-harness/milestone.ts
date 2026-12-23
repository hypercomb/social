// scripts/journal-harness/milestone.ts
//
// MILESTONE MS1'S SHEET (documentation/cigar-journal-master-plan.md 9.2 and
// 16): the daylight room beside the dark "before" stills, at the four
// viewports, on both Pixi builds, in both layouts of owner decision D-27 (his
// composition, and the full desk), each still with its rubric numbers under
// it. Starts no browser: it reads two runs the driver already took, and the
// acceptance steps' own stills where they were taken.
//
//   npx tsx scripts/journal-harness/drive-journal.ts --label ms1 \
//       --fixture default,written,full-desk,full-desk-written --baseline before
//   npx tsx scripts/journal-harness/milestone.ts --before before --after ms1
//       [--out ../.tmp/MS1]   where the sheet goes (an ignored folder)
//       [--owner written]     which content the owner's two 1440x900 PNGs show
//       [--build noeval]      and on which Pixi
//       [--steps <out>/steps] where the acceptance steps' runs are
//
// It writes, under the out folder:
//
//   ms1-sheet-blank.png     before | A | B, nothing written on the sheet yet
//   ms1-sheet-written.png   before | A | B, a page of words on the sheet
//   ms1-variant-a.png       his composition at 1440x900, as the hook draws it
//   ms1-variant-b.png       the full desk at 1440x900
//   ms1-variant-a-live.png  A as the sheets show it, beside the hook's still
//                           of the live page and the live page itself, at
//                           1440x900 and 375x812 (step 1 of the acceptance
//                           runs): what the page adds that no still shows
//   stills/<column>/<fixture>/<viewport>-<build>.png   every still laid over
//                           its ground, as it is seen
//   rubric.json             every reading, by still
//   rubric.md               the same as tables
//
// THE NUMBERS UNDER EACH STILL (rubric.ts, composition.ts, letters-and-shadows.ts):
//   V1    median luminance and the share under 0.05
//   V2    the header's words where the header is drawn in the still, and the
//         sheet's words (body, 4.5:1) inside its page: what is written, or the
//         sheet's own invitation when nothing is. The header is held to 3:1
//         only where it is large text by its measured size (the look's
//         `LARGE_TEXT_REM`), and to 4.5:1 where it is smaller
//   SIZE  beside V2, which measures contrast only: the sheet's hand in CSS
//         pixels (its line pitch over the look's line height for the hand),
//         against the look's own floor `SMALLEST_TEXT_REM`; and the header's
//         size, about. Not a rubric line: a reading set beside one
//   V5    the ground under each resting artifact's foot, darkened by how
//         much (the cigar, the sheet, the pen, the seals); a seal lying in
//         its box rests on the box and is not read. V5 is a judge's line;
//         this is the number a judge can check it by
//   V6    the header's offset from the middle and the cigar's gap to it, or
//         why it fails; and the gap between the cigar's own ink and the
//         header's, in pixels, in a share of the width and in header sizes
//   V7    the plume's difference, and the header's contrast where the plume
//         crosses it
// A still of today's dark scene ("before") had its header as page text
// outside the canvas: its header is read from the page's box, and its V2
// header is "not in the still". Its sheet was set by another hand, so only
// its x-height is given.
//
// Run from the monorepo root (src/).

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { COMPOSED, composition, underPlume, type CompositionMeasure, type PlumeReading } from './composition.js'
import { contactSheet, type SheetCell, type SheetRow } from './contact-sheet.js'
import { BUILDS, VIEWPORTS, type Build } from './fixtures.js'
import { paintGround } from './ground.js'
import {
  LARGE_TEXT_PX, SHADOW_SEEN_AT, SMALLEST_TEXT_PX, foot, handSize, headerSize, inkBox, letters, textClass,
  type FootReading, type LetterReading,
} from './letters-and-shadows.js'
import { legible, type LegibleMeasure } from './measures.js'
import { ROOT, assertIgnored, labelDir } from './paths.js'
import { decodePng, encodePng } from './png.js'
import { clampBox, scaleBox, type Box, type Raster } from './raster.js'
import { readReport, seen, type CaptureRecord, type RunReport } from './report.js'
import { THRESHOLDS, judgeLegible, type Verdict } from './rubric.js'
import type { Boxes } from './wire.js'

/** The two layouts jwize chooses between (D-27), by the fixtures that show
 *  them with nothing written and with a page of words. */
export const MS1_COLUMNS = [
  { key: 'before', head: 'BEFORE: TODAY\'S DARK SCENE', run: 'before', blank: 'default', written: 'written' },
  { key: 'a', head: 'A: JWIZE\'S COMPOSITION (D-27)', run: 'after', blank: 'default', written: 'written' },
  { key: 'b', head: 'B: THE FULL DESK (D-27)', run: 'after', blank: 'full-desk', written: 'full-desk-written' },
] as const

export const MS1_CONTENTS = [
  { key: 'blank', says: 'nothing written on the sheet yet' },
  { key: 'written', says: 'a page of words on the sheet' },
] as const

type ContentKey = (typeof MS1_CONTENTS)[number]['key']

/** The artifacts V5's foot is read under by name; every other one but the
 *  header is a seal. */
const RESTING = ['cigar', 'scroll', 'pen'] as const

/** Every number one still gives. */
export interface Ms1Reading {
  readonly column: string
  readonly fixture: string
  readonly viewport: string
  readonly build: Build
  readonly ok: boolean
  readonly problems: readonly string[]
  readonly v1: { readonly median: number; readonly darkShare: number; readonly verdict: Verdict } | null
  readonly v2: {
    /** Null where the header is not drawn in the still (the dark scene's was page text). */
    readonly header: (LegibleMeasure & { readonly verdict: Verdict; readonly held: 'large' | 'body' }) | null
    readonly sheet: (LegibleMeasure & { readonly verdict: Verdict }) | null
    readonly verdict: Verdict | null
  } | null
  /** How big the writing is, beside V2. */
  readonly size: {
    /** The sheet's writing; `handPx` and its verdict against the look's
     *  smallest text in a daylight still only. */
    readonly sheet: (LetterReading & { readonly handPx: number | null; readonly verdict: Verdict | null }) | null
    /** The header's letters, and its size, about. */
    readonly header: (LetterReading & { readonly sizePx: number | null }) | null
  } | null
  /** V5's foot under each artifact but the header, by its word; null where
   *  the box holds nothing opaque. */
  readonly v5: Readonly<Record<string, FootReading | null>> | null
  /** The cigar's own ink and the header's, and the air between them. */
  readonly ink: {
    readonly cigar: Box | null
    readonly header: Box | null
    readonly gapPx: number | null
    readonly gapShare: number | null
    /** The gap in header sizes. */
    readonly gapHeads: number | null
  } | null
  readonly v6: (CompositionMeasure & { readonly headerFromPage: boolean }) | null
  readonly v7: {
    readonly mean: number
    readonly verdict: Verdict
    readonly plume: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
    readonly under: PlumeReading
    /** The plume's own difference and what lies under it, together. */
    readonly whole: Verdict
  } | null
  /** The still as seen, relative to the out folder. */
  readonly file: string | null
}

const verdictOf = (...verdicts: (Verdict | null | undefined)[]): Verdict | null => {
  const known = verdicts.filter((v): v is Verdict => !!v)
  return known.length ? (known.every(v => v === 'pass') ? 'pass' : 'fail') : null
}

/** Boxes with the header the composition is read by: drawn in the still, or,
 *  in a scene whose header was page text, the page's own box. */
function withHeader(boxes: Boxes): { boxes: Boxes; fromPage: boolean } {
  if (boxes.artifacts[COMPOSED.header] || !boxes.header) return { boxes, fromPage: false }
  const { text: _text, ...box } = boxes.header
  return { boxes: { ...boxes, artifacts: { ...boxes.artifacts, [COMPOSED.header]: box } }, fromPage: true }
}

/** The seals' feet, together: how many were read on open ground and how many
 *  of those cast a shadow; `boxed` when every one rests on something. */
export function sealsFoot(v5: Readonly<Record<string, FootReading | null>>): { readonly seals: number; readonly onGround: number; readonly shadowed: number; readonly boxed: boolean } {
  const seals = Object.entries(v5).filter(([name]) => !(RESTING as readonly string[]).includes(name)).map(([, reading]) => reading)
  const onGround = seals.filter((reading): reading is FootReading => !!reading && reading.read > 0)
  return {
    seals: seals.length,
    onGround: onGround.length,
    shadowed: onGround.filter(reading => reading.drop >= SHADOW_SEEN_AT).length,
    boxed: seals.length > 0 && onGround.length === 0,
  }
}

/** Every reading of one capture, the still as seen beside it. `raw` is the
 *  same still as the hook gave it, with its alpha: without it there is no V5
 *  and no ink. */
export function readingOf(column: string, record: CaptureRecord, picture: Raster | null, raw: Raster | null = null): Ms1Reading {
  const base = { column, fixture: record.fixture, viewport: record.viewport, build: record.build, ok: record.ok, problems: record.problems }
  const m = record.measures, boxes = record.boxes
  if (!picture || !m || !boxes) return { ...base, v1: null, v2: null, size: null, v5: null, ink: null, v6: null, v7: null, file: null }
  const daylight = column !== 'before'

  const headerBox = boxes.artifacts[COMPOSED.header]
  const headerCut = headerBox ? clampBox(picture, scaleBox(headerBox, boxes.scale)) : null
  let header: (LegibleMeasure & { verdict: Verdict; held: 'large' | 'body' }) | null = null
  let headerLetters: (LetterReading & { sizePx: number | null }) | null = null
  if (headerCut && headerCut.width && headerCut.height) {
    const tall = letters(picture, headerCut)
    headerLetters = { ...tall, sizePx: headerSize(tall, boxes.scale) }
    const held = textClass(headerLetters.sizePx)
    const text = legible(picture, headerCut)
    header = { ...text, verdict: judgeLegible(text, held), held }
  }
  const sheetText = m.legible[COMPOSED.sheet] ?? null
  const sheet = sheetText ? { ...sheetText } : null

  const page = boxes.pages[COMPOSED.sheet]
  let sheetSize: NonNullable<Ms1Reading['size']>['sheet'] = null
  if (page) {
    const cut = clampBox(picture, scaleBox(page, boxes.scale))
    if (cut.width && cut.height) {
      const written = letters(picture, cut)
      const handPx = daylight ? handSize(written, boxes.scale) : null
      sheetSize = { ...written, handPx, verdict: handPx === null ? null : handPx >= SMALLEST_TEXT_PX ? 'pass' : 'fail' }
    }
  }

  let v5: Record<string, FootReading | null> | null = null
  let ink: Ms1Reading['ink'] = null
  if (raw) {
    const ground = paintGround(boxes.ground, raw.width, raw.height).raster
    v5 = {}
    for (const [name, box] of Object.entries(boxes.artifacts)) {
      if (name === COMPOSED.header) continue
      v5[name] = foot(raw, picture, ground, scaleBox(box, boxes.scale))
    }
    const cigarBox = boxes.artifacts[COMPOSED.beside]
    const cigar = cigarBox ? inkBox(raw, scaleBox(cigarBox, boxes.scale)) : null
    const headerInk = headerBox ? inkBox(raw, scaleBox(headerBox, boxes.scale)) : null
    const gapPx = cigar && headerInk ? (headerInk.x - (cigar.x + cigar.width)) / boxes.scale : null
    ink = {
      cigar,
      header: headerInk,
      gapPx,
      gapShare: gapPx === null || !boxes.surface.width ? null : gapPx / boxes.surface.width,
      gapHeads: gapPx === null || !headerLetters?.sizePx ? null : gapPx / headerLetters.sizePx,
    }
  }

  const placed = withHeader(boxes)
  const v6 = { ...composition(placed.boxes), headerFromPage: placed.fromPage }

  let v7: Ms1Reading['v7'] = null
  if (m.smoke) {
    const under = underPlume(picture, m.smoke.box, boxes)
    v7 = { mean: m.smoke.mean, verdict: m.smoke.verdict, plume: m.smoke.box, under, whole: verdictOf(m.smoke.verdict, under.verdict)! }
  }
  return {
    ...base,
    v1: { median: m.light.median, darkShare: m.light.darkShare, verdict: m.light.verdict },
    v2: { header, sheet, verdict: verdictOf(header?.verdict, sheet?.verdict) },
    size: { sheet: sheetSize, header: headerLetters },
    v5,
    ink,
    v6,
    v7,
    file: null,
  }
}

const pct = (share: number, places = 0): string => `${(share * 100).toFixed(places)}%`
const word = (verdict: Verdict | null | undefined): string => (verdict ? verdict.toUpperCase() : '-')
const px = (value: number | null | undefined, places = 0): string => (value === null || value === undefined ? '-' : `${value.toFixed(places)}`)

/** The lines under a still on the sheet. */
export function noteOf(reading: Ms1Reading | null): string {
  if (!reading) return 'NOT CAPTURED'
  if (!reading.v1) return reading.problems[0] ?? 'FAILED'
  const lines: string[] = []
  lines.push(`V1 L ${reading.v1.median.toFixed(3)} DARK ${pct(reading.v1.darkShare)} ${word(reading.v1.verdict)}`)
  const v2 = reading.v2!
  const head = v2.header ? `HEAD ${v2.header.ratio.toFixed(1)}:1${v2.header.held === 'body' ? ' AS BODY' : ''}` : 'HEAD NOT IN STILL'
  const sheet = v2.sheet ? `SHEET ${v2.sheet.ratio.toFixed(1)}:1` : 'SHEET -'
  lines.push(`V2 ${head} ${sheet} ${word(v2.verdict)}`)
  const size = reading.size
  const hand = size?.sheet?.handPx != null
    ? `HAND ${px(size.sheet.handPx, 1)}PX ${size.sheet.verdict === 'fail' ? `UNDER ${SMALLEST_TEXT_PX}` : 'PASS'}`
    : `X-H ${px(size?.sheet?.xHeight)}PX`
  const headSize = size?.header?.sizePx != null ? ` HEAD ${px(size.header.sizePx)}PX${textClass(size.header.sizePx) === 'body' ? ' NOT LARGE' : ''}` : ''
  lines.push(`SIZE ${hand}${headSize}`)
  if (reading.v5) {
    const feet = RESTING.filter(name => name in reading.v5!).map(name => {
      const f = reading.v5![name]
      return `${name === 'scroll' ? 'SHEET' : name.toUpperCase()} ${f ? (f.read ? pct(f.drop) : 'ON') : '-'}`
    })
    const seals = sealsFoot(reading.v5)
    const sealWord = !seals.seals ? '' : seals.boxed ? ' SEALS BOXED' : ` SEALS ${seals.shadowed} OF ${seals.onGround}`
    lines.push(`V5 ${feet.join(' ')}${sealWord}`)
  } else lines.push('V5 -')
  const v6 = reading.v6!
  lines.push(v6.verdict === 'pass'
    ? `V6 OFF ${pct(v6.headerOffset ?? 0, 1)} GAP ${pct(v6.besideGap ?? 0, 1)} PASS`
    : `V6 FAIL ${v6.why.join('; ')}`)
  const ink = reading.ink
  lines.push(ink?.gapPx != null
    ? `INK GAP ${px(ink.gapPx)}PX ${pct(ink.gapShare ?? 0, 1)}${ink.gapHeads != null ? ` ${ink.gapHeads.toFixed(1)} HEADS` : ''}`
    : 'INK GAP -')
  const v7 = reading.v7
  const under = !v7 ? '' : v6.headerFromPage ? ' HEAD NOT IN STILL'
    : v7.under.headerUnder ? ` HEAD ${v7.under.headerUnder.ratio.toFixed(1)}:1` : ' MISSES HEAD'
  lines.push(v7 ? `V7 ${v7.mean.toFixed(3)}${under}${v7.under.bodyUnder ? ' OVER BODY' : ''} ${word(v7.whole)}` : 'V7 NO SMOKE')
  return lines.join('\n')
}

function flag(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`)
  return at > 0 ? process.argv[at + 1] : undefined
}

const slashed = (path: string): string => path.replace(/\\/g, '/')

const readPng = (path: string): Raster | null => (existsSync(path) ? decodePng(new Uint8Array(readFileSync(path))) : null)

/**
 * A beside the live page: the sheets' own still of layout A, the hook's still
 * of the live page at step 1 (the same moment as the page, the canvas only),
 * and the page itself. The variants are hook stills, so they cannot show what
 * the page lays over the room; this sheet does. Null when a step run is
 * missing.
 */
function livePair(out: string, steps: string, pictures: ReadonlyMap<string, Raster>, ownerContent: ContentKey, ownerBuild: Build): string | null {
  const fixture = MS1_COLUMNS[1][ownerContent]
  const rows: SheetRow[] = []
  const lines = {
    '1440x900': ['THE PAGE-TEXT HEADER SITS UNDER THE', 'PAINTED ONE: THE HEADER SHOWN TWICE.', 'A STRAY G RIGHT OF THE SEAL BOX,', 'A RULE DOWN THE PAGE AT X 40.'],
    '375x812': ['THE PAGE-TEXT HEADER STANDS ABOVE', 'THE ROOM, LARGER THAN THE PAINTED ONE.', 'THE ROOM FILLS THE MIDDLE OF THE', 'SCREEN; THE SHEET CANNOT BE READ.'],
  } as const
  for (const viewport of ['1440x900', '375x812'] as const) {
    const run = resolve(steps, `${viewport}-accept`)
    const still = pictures.get(`stills/a/${fixture}/${viewport}-${ownerBuild}.png`) ?? null
    const hook = readPng(resolve(run, 'step1-open.png'))
    const page = readPng(resolve(run, 'step1-open.page.png'))
    if (!still || !hook || !page) return null
    const cells: SheetCell[] = [
      { picture: still, note: `FIXTURE ${fixture}, ${ownerBuild}\nWHAT THE SHEETS AND\nTHE VARIANT PNGS SHOW` },
      { picture: hook, note: 'STEP 1, SEEDED HIVE, DEV SHELL:\nTHE CANVAS ONLY, SAME MOMENT\nAS THE PAGE BESIDE IT' },
      { picture: page, note: lines[viewport].join('\n') },
    ]
    rows.push({ label: viewport, cells })
  }
  const name = 'ms1-variant-a-live.png'
  writeFileSync(resolve(out, name), encodePng(contactSheet(rows, {
    title: 'MS1, layout A in the live page today',
    columns: ['A ON THE SHEETS (HOOK STILL)', 'LIVE PAGE, HOOK STILL', 'LIVE PAGE AS SEEN'],
    frame: { width: 480, height: 300 },
  })))
  return name
}

function main(): void {
  const beforeLabel = flag('before') ?? 'before'
  const afterLabel = flag('after') ?? 'ms1'
  const out = resolve(flag('out') ?? resolve(ROOT, '..', '.tmp', 'MS1'))
  const steps = resolve(flag('steps') ?? resolve(out, 'steps'))
  const ownerContent = (flag('owner') ?? 'written') as ContentKey
  const ownerBuild = (flag('build') ?? 'noeval') as Build
  if (!MS1_CONTENTS.some(content => content.key === ownerContent)) throw new Error(`milestone: --owner is one of ${MS1_CONTENTS.map(c => c.key).join(', ')}`)
  if (!(BUILDS as readonly string[]).includes(ownerBuild)) throw new Error(`milestone: --build is one of ${BUILDS.join(', ')}`)
  assertIgnored(out)
  mkdirSync(out, { recursive: true })

  const runs: Record<string, RunReport> = { before: readReport(beforeLabel), after: readReport(afterLabel) }
  const dirs: Record<string, string> = { before: labelDir(beforeLabel), after: labelDir(afterLabel) }
  const readings: Ms1Reading[] = []
  const pictures = new Map<string, Raster>()

  const take = (column: (typeof MS1_COLUMNS)[number], fixture: string, viewport: string, build: Build): Ms1Reading | null => {
    const record = runs[column.run]!.captures.find(c => c.fixture === fixture && c.viewport === viewport && c.build === build)
    if (!record) return null
    let picture: Raster | null = null, raw: Raster | null = null
    let file: string | null = null
    const path = record.still ? resolve(dirs[column.run]!, record.still) : null
    if (path && existsSync(path)) {
      raw = decodePng(new Uint8Array(readFileSync(path)))
      picture = seen(raw, record.boxes).picture
      file = `stills/${column.key}/${fixture}/${viewport}-${build}.png`
      mkdirSync(dirname(resolve(out, file)), { recursive: true })
      writeFileSync(resolve(out, file), encodePng(picture))
      pictures.set(file, picture)
    }
    const reading = { ...readingOf(column.key, record, picture, raw), file }
    readings.push(reading)
    return reading
  }

  const sheets: string[] = []
  for (const content of MS1_CONTENTS) {
    const rows: SheetRow[] = []
    for (const viewport of VIEWPORTS) {
      for (const build of BUILDS) {
        rows.push({
          label: `${viewport.name}  ${build}`,
          cells: MS1_COLUMNS.map(column => {
            const reading = take(column, column[content.key], viewport.name, build)
            return { picture: reading?.file ? pictures.get(reading.file)! : null, note: noteOf(reading) }
          }),
        })
      }
    }
    const name = `ms1-sheet-${content.key}.png`
    const sheet = contactSheet(rows, {
      title: `MS1, ${content.says}: the dark scene of today beside the daylight room, in both layouts of D-27`,
      columns: MS1_COLUMNS.map(column => column.head),
    })
    writeFileSync(resolve(out, name), encodePng(sheet))
    sheets.push(name)
  }

  // The owner's two: one still a layout, at 1440x900, as it is seen.
  const owners: string[] = []
  for (const column of MS1_COLUMNS.filter(c => c.key !== 'before')) {
    const from = readings.find(r => r.column === column.key && r.fixture === column[ownerContent] && r.viewport === '1440x900' && r.build === ownerBuild)
    if (!from?.file) throw new Error(`milestone: no 1440x900 ${ownerBuild} still of ${column[ownerContent]} in ${afterLabel}`)
    const name = `ms1-variant-${column.key}.png`
    copyFileSync(resolve(out, from.file), resolve(out, name))
    owners.push(`${name} <- ${from.file}`)
  }
  const live = livePair(out, steps, pictures, ownerContent, ownerBuild)

  writeFileSync(resolve(out, 'rubric.json'), `${JSON.stringify({
    before: { label: beforeLabel, takenAt: runs.before!.takenAt, at: runs.before!.at, renderer: runs.before!.renderer },
    after: { label: afterLabel, takenAt: runs.after!.takenAt, at: runs.after!.at, renderer: runs.after!.renderer },
    thresholds: THRESHOLDS,
    readingsBeside: { smallestTextPx: SMALLEST_TEXT_PX, shadowSeenAt: SHADOW_SEEN_AT },
    readings,
  }, null, 1)}\n`)
  writeFileSync(resolve(out, 'rubric.md'), rubricTables(readings, runs.after!))

  for (const sheet of sheets) console.log(`sheet:  ${slashed(resolve(out, sheet))}`)
  for (const owner of owners) console.log(`owner:  ${slashed(resolve(out, owner.split(' <- ')[0]!))}  (${owner.split(' <- ')[1]})`)
  console.log(live ? `live:   ${slashed(resolve(out, live))}` : `live:   not made (no step 1 run under ${slashed(steps)})`)
  console.log(`stills: ${readings.filter(r => r.file).length} laid over their ground under ${slashed(resolve(out, 'stills'))}`)
  console.log(`rubric: ${slashed(resolve(out, 'rubric.md'))}, ${slashed(resolve(out, 'rubric.json'))}`)
  const daylight = readings.filter(r => r.column !== 'before')
  const failing = (line: (r: Ms1Reading) => Verdict | null | undefined): number => daylight.filter(r => line(r) === 'fail').length
  console.log(`daylight stills: ${daylight.length}; failing V1 ${failing(r => r.v1?.verdict)}, V2 ${failing(r => r.v2?.verdict)}, V6 ${failing(r => r.v6?.verdict)}, V7 ${failing(r => r.v7?.whole)}`)
  console.log(`beside V2: the sheet's hand under ${SMALLEST_TEXT_PX} px in ${failing(r => r.size?.sheet?.verdict)}; beside V5: the cigar casts no shadow in ${daylight.filter(r => r.v5?.['cigar'] && r.v5['cigar'].drop < SHADOW_SEEN_AT).length}`)
}

/** The readings as tables: one for each layout and content. */
export function rubricTables(readings: readonly Ms1Reading[], after: RunReport): string {
  const cell = (verdict: Verdict | null | undefined, text: string): string => `${text} ${verdict === 'fail' ? '**FAIL**' : verdict === 'pass' ? 'pass' : ''}`.trim()
  const lines = [
    '# MS1 rubric readings',
    '',
    `Daylight run \`${after.label}\`, taken ${after.takenAt}, stills at ${after.at}s, ${after.renderer}.`,
    'V1, V2 and V7 are measured on each still as it is seen (laid over its ground); V6 is read off where the stage draws each artifact (composition.ts).',
    `V2 is contrast only: the sheet's body text ${THRESHOLDS.legible.body}:1, the header ${THRESHOLDS.legible.large}:1 where it is large text by its measured size (at least ${LARGE_TEXT_PX} px, the look's \`LARGE_TEXT_REM\`) and ${THRESHOLDS.legible.body}:1 where it is not. V7: the plume's difference ${THRESHOLDS.smoke.atLeast} to ${THRESHOLDS.smoke.atMost}, the header under it at least 3:1, no body text under it.`,
    '',
    'Readings set beside the lines (letters-and-shadows.ts), not rubric lines:',
    '',
    `- **Size.** V2 passes words too small to read, so beside it: the sheet's x-height in CSS px, and the hand's size, its line pitch over the look's line height for the hand (\`TYPE.hand.line\`), held to the look's own floor, \`SMALLEST_TEXT_REM\` = ${SMALLEST_TEXT_PX} px ("nothing is written smaller than this"). The header's size is about its tallest letters over 0.7. The dark scene's sheet was set by another hand: only its x-height is given.`,
    `- **V5 foot.** How much the ground under each artifact's lowest opaque pixels is darkened (0% is untouched), and the shadow's own colour in \`rubric.json\`. A foot is counted as a contact shadow from ${pct(SHADOW_SEEN_AT)}. A seal lying in its box rests on the box and is not read ("boxed"). V5 itself is a judge's line.`,
    '- **Ink gap.** The air between the cigar\'s own opaque pixels and the header\'s, in px, in a share of the width and in header sizes. V6 reads boxes, which are the stage\'s reservations; the ink is what is seen.',
    '',
  ]
  for (const column of MS1_COLUMNS) {
    for (const content of MS1_CONTENTS) {
      const fixture = column[content.key]
      const rows = readings.filter(r => r.column === column.key && r.fixture === fixture)
      if (!rows.length) continue
      lines.push(`## ${column.head}: ${content.says} (\`${fixture}\`)`, '')
      lines.push('| viewport | build | V1 median / dark | V2 header | V2 sheet | size: sheet x-height, hand / header | V5 foot: cigar / sheet / pen / seals | V6 | ink gap, cigar to header | V7 plume / header under |')
      lines.push('|---|---|---|---|---|---|---|---|---|---|')
      for (const r of rows) {
        if (!r.v1) { lines.push(`| ${r.viewport} | ${r.build} | ${r.problems[0] ?? 'failed'} | | | | | | | |`); continue }
        const v6 = r.v6!
        const sheetSize = r.size?.sheet
        const headerLetters = r.size?.header
        const sizeText = [
          sheetSize?.xHeight != null ? `x-height ${px(sheetSize.xHeight, 1)} px` : 'no writing found',
          sheetSize?.handPx != null ? cell(sheetSize.verdict, `hand ${px(sheetSize.handPx, 1)} px`) : null,
          headerLetters?.sizePx != null ? `header about ${px(headerLetters.sizePx)} px${textClass(headerLetters.sizePx) === 'body' ? ' (not large text)' : ''}` : null,
        ].filter(Boolean).join('; ')
        let footText = '-'
        if (r.v5) {
          const named = RESTING.filter(name => name in r.v5!).map(name => {
            const f = r.v5![name]
            return !f ? `${name} -` : !f.read ? `${name} rests on another object` : f.drop < SHADOW_SEEN_AT ? `${name} ${pct(f.drop, 1)} **none**` : `${name} ${pct(f.drop, 1)}`
          })
          const seals = sealsFoot(r.v5)
          if (seals.seals) named.push(seals.boxed ? 'seals boxed' : `seals ${seals.shadowed} of ${seals.onGround} shadowed`)
          footText = named.join(' / ')
        }
        const ink = r.ink
        lines.push([
          '', r.viewport, r.build,
          cell(r.v1.verdict, `${r.v1.median.toFixed(3)} / ${pct(r.v1.darkShare, 1)}`),
          r.v2?.header ? cell(r.v2.header.verdict, `${r.v2.header.ratio.toFixed(2)}:1${r.v2.header.held === 'body' ? ' (held to 4.5:1)' : ''}`) : 'not in the still',
          r.v2?.sheet ? cell(r.v2.sheet.verdict, `${r.v2.sheet.ratio.toFixed(2)}:1`) : '-',
          sizeText,
          footText,
          v6.verdict === 'pass'
            ? `off ${pct(v6.headerOffset ?? 0, 1)}, gap ${pct(v6.besideGap ?? 0, 1)} pass`
            : `**FAIL** ${v6.why.join('; ')}${v6.headerFromPage ? ' (header as page text)' : ''}`,
          ink?.gapPx != null ? `${px(ink.gapPx)} px, ${pct(ink.gapShare ?? 0, 1)}${ink.gapHeads != null ? `, ${ink.gapHeads.toFixed(1)} header sizes` : ''}` : '-',
          r.v7
            ? cell(r.v7.whole, `${r.v7.mean.toFixed(3)} / ${v6.headerFromPage ? 'header not in the still' : r.v7.under.headerUnder ? `${r.v7.under.headerUnder.ratio.toFixed(2)}:1` : 'misses the header'}${r.v7.under.bodyUnder ? ', over body text' : ''}`)
            : 'no smoke',
          '',
        ].join(' | ').trim())
      }
      lines.push('')
    }
  }
  return `${lines.join('\n')}\n`
}

// Run as a script, not when a spec reads its pure half.
if (/milestone\.ts$/.test(process.argv[1] ?? '')) {
  try { main() } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
