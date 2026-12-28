// revolucionstyle.com/journal/timeline/smoke-points.ts
//
// THE SMOKE'S TIMELINE, AS TEXT (jwize 2026-12-25: "a timeline so we can pan
// across the cigar from left to right and in the timeline you can put comments
// about your cigar at those moments"; "we're creating a language that other
// cigar smokers can tune into"). The line runs from the light (0) to the last
// of the smoke (1). A place on it is a POINT ("moment" is already a part of an
// entry, the occasion, so no identifier here says it).
//
// A point is a HEADING LINE in the entry's own words, and nothing else: no
// field, no second copy. 28 characters at most, a colon, nothing after.
//
//     Padrón 1964
//
//     Burn: Even
//
//     First third:                  a named point (the thirds are three of them)
//     Flavour: Cedar
//
//     25 min:                       a measure in minutes, of the burn time
//     Burn: Canoed
//     It ran down one side.
//
//     The band came off, 60%:       a smoker's own word, placed by its measure
//     Strength: Full
//
//   - What a heading may say: a named point (timeline.json `points`, and the
//     three thirds of journal/thirds), a measure (minutes or percent), or
//     any words, a comma, and a measure.
//   - It is known in every language the journal carries and by the hive's own
//     word for it, and it is WRITTEN in the hive's language.
//   - Everything before the first heading is the whole smoke's. The lines
//     under a heading, down to the next, are that point's.
//   - A heading nobody can place (`Retrohale:`) is NOT a point: it stays a
//     line like any other, in the section it stands in, as written.
//   - ONE THING A SMOKER'S OWN WORDS MAY SAY IS KNOWN: that the band came off
//     (timeline.json `bandsOff.said`: a few ways of saying it in each language
//     the journal carries; data, read whatever the hive speaks). Where a placed
//     heading's own words are one of those, that is where the band came off
//     (`bandsOffAt`), and whatever shows the cigar there is told so
//     (`BANDS_OFF_WORD`). Said any other way it is a point like any other, and
//     the band comes off as the burn nears it.
//
// THE RULE THAT PROTECTS EVERY ENTRY ALREADY WRITTEN: with no heading in the
// words, `pointsOf` is empty and `editPoint(words, null, edit)` IS
// `edit(words)`, exactly. Nothing here changes a letter of them.
//
// THE THIRDS ARE READY-MADE POINTS. Their ids, their order and where a jump
// lands (`at`) stay in thirds/thirds.json and are read from there; only their
// stretches are here (timeline.json `thirds`). No second copy of either.
//
// Every word and every number is data: timeline.json, words/words.json.
//
// Pure, but for the words it asks the hive for. Registers nothing.

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import {
  THIRDS, THIRD_HEADING_MOST, WHOLE_PLACE, isThird, thirdBurnt, thirdHeading, thirdHeadingKey, thirdOfLine, type ThirdClips,
} from '../thirds/page-thirds.js'
import { JOURNAL_WORDS_KEY, journalWord, journalWordsEverywhere } from '../words/journal-words.js'
import DATA from './timeline.json'
import FRAGMENT from './words/words.json'

/** A point of the smoke's timeline, as a heading in the words places it. */
export interface SmokePoint {
  /** What it is known by: a third's id, a named point's, or a measure's (`min-25`, `pct-40`). A clip is kept under it. */
  readonly id: string
  /** Where what it tells starts to hold, 0 (the light) to 1 (the last of the smoke). */
  readonly from: number
  /** Where its stretch ends; `from` for a point with no stretch. */
  readonly to: number
  /** Where a jump to it lands, and its tick is drawn. */
  readonly at: number
  /** The heading as written, without its colon. */
  readonly said: string
  /** Its id where it is one of the thirds. */
  readonly third: string | null
  /** Its line in the words; -1 where no heading says it (a clip kept under its place). */
  readonly head: number
}

/** A point with no line: what one heading says, wherever it stands. */
export type PointPlaced = Omit<SmokePoint, 'head'>

interface Named { readonly from: number; readonly to: number; readonly at: number; readonly key: string }
interface Measure { readonly key: string; readonly id: string; readonly step: number; readonly most: number; readonly of: number | string }

const NAMED = DATA.points as Readonly<Record<string, Named>>
const MEASURES = DATA.measures as Readonly<Record<string, Measure>>
const STRETCH = DATA.thirds as { readonly from: readonly number[]; readonly to: readonly number[] }

/** The word a point's own name is offered and listed under, as any answer is. */
export const POINT_WORD: string = DATA.word
/** The word an entry tells how much has burned under, 0 to 1, to what stands over its pages. */
export const BURNT_WORD: string = DATA.burnt
/** The word an entry tells where its band came off under, as `BURNT_WORD` is told: how much had burned by then. Told only where a heading says so. */
export const BANDS_OFF_WORD: string = DATA.bandsOff.word
/** The named points this build ships beside the thirds, in the order they are smoked. */
export const POINT_NAMES: readonly string[] = Object.freeze(Object.keys(NAMED))
/** How near a named point a place must be to be written as it. */
export const POINT_SNAP: number = DATA.snap
/** The burn time a minutes heading is measured against where the entry tells none. */
export const POINT_ASSUME_MINUTES: number = DATA.assumeMinutes
/** How much has burned at the last of the smoke where the entry tells no burn time. */
export const POINT_BURNT_END: number = DATA.burntEnd
/** The most points drawn as ticks; every one is still in the page. */
export const POINTS_MOST: number = DATA.most

const unit = (value: number): number => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0)

// ── the words for a point ─────────────────────────────────────────────

const SHIPPED = FRAGMENT as Readonly<Record<string, Readonly<Record<string, string>>>>

type Ioc = { get?: <T>(key: string) => T | undefined }
/** The fragment's words in the hive's language, else its English. */
function shipped(key: string): string {
  const locale = (globalThis as { ioc?: Ioc }).ioc?.get?.<I18nProvider>(I18N_IOC_KEY)?.locale
  const near = typeof locale === 'string' ? locale.trim().toLowerCase().split(/[-_]/)[0]! : ''
  return (near && Object.hasOwn(SHIPPED, near) ? SHIPPED[near]![key] : undefined) ?? SHIPPED['en']![key] ?? key
}

const ALIKE: readonly (readonly string[])[] = DATA.alike

/** A digit of any script as the one it is, and each sign as the plain one it is read as. */
const plainSigns = (text: string): string => {
  let out = text.replace(/\p{Nd}/gu, digit => {
    const code = digit.codePointAt(0)!
    if (code < 128) return digit
    let before = 0
    while (/\p{Nd}/u.test(String.fromCodePoint(code - before - 1))) before++
    return String(before % 10)
  })
  for (const [sign, read = ''] of ALIKE) if (sign) out = out.split(sign).join(read)
  return out
}

const foldHeading = (text: string): string =>
  plainSigns(text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase())

/** Every named point's heading the journal ships, in every language, folded, to its id. */
const HEADINGS: ReadonlyMap<string, string> = new Map(POINT_NAMES.flatMap(id =>
  Object.values(SHIPPED).map(words => [foldHeading(words[NAMED[id]!.key] ?? ''), id] as const).filter(([fold]) => fold)))

/** A heading line: a short opener, its colon, and nothing after (the thirds' own rule). */
const HEADING = new RegExp(`^\\s*([^:：]{1,${THIRD_HEADING_MOST}})[:：]\\s*$`)

const namedOf = (fold: string): string | null => HEADINGS.get(fold)
  // The hive's own word for it: a participant's wording, a theme's.
  ?? POINT_NAMES.find(id => journalWordsEverywhere(NAMED[id]!.key).some(way => foldHeading(way) === fold)) ?? null

/** How a measure is read back from the way a language says it: its number where the hole is. Null for a way that says nothing but the number. */
function patternOf(way: string): RegExp | null {
  const pieces = way.split(/\{\w+\}/)
  if (pieces.length !== 2) return null
  const [before, after] = pieces.map(piece => foldHeading(piece).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'))
  return before || after ? new RegExp(`^${before}\\s*(\\d{1,6})\\s*${after}$`) : null
}

const PATTERNS: ReadonlyMap<string, readonly RegExp[]> = new Map(Object.entries(MEASURES).map(([name, measure]) =>
  [name, Object.values(SHIPPED).flatMap(words => patternOf(words[measure.key] ?? '') ?? [])] as const))

/** The measure some words say, in any language the journal carries: which, and its number. */
function measureOf(text: string): { readonly name: string; readonly count: number } | null {
  const fold = foldHeading(text)
  if (!/\d/.test(fold)) return null
  for (const [name, measure] of Object.entries(MEASURES)) {
    const own = journalWordsEverywhere(measure.key).flatMap(way => patternOf(way) ?? [])
    for (const pattern of [...PATTERNS.get(name)!, ...own]) {
      const found = pattern.exec(fold)
      if (!found) continue
      const count = Number(found[1])
      return count <= measure.most ? { name, count } : null
    }
  }
  return null
}

const JOINS: readonly string[] = DATA.joins

/** What a heading says, before it is placed. */
interface Read {
  readonly id: string
  readonly said: string
  readonly third: string | null
  /** The measure that places it; null for a named point. */
  readonly measure: { readonly name: string; readonly count: number } | null
}

const measured = (said: string, measure: { readonly name: string; readonly count: number }): Read =>
  ({ id: `${MEASURES[measure.name]!.id}${measure.count}`, said, third: null, measure })

// WHAT A HEADING READS AS IS KEPT. The same few headings are read over and
// over (every section of an entry, each time a place of its smoke is told),
// and reading one asks the hive for every way each point and each measure is
// said. What it reads as depends on the line and on what the hive says, so it
// is kept by the line for as long as the hive says the same: the same
// language service and words drone, the same language, the same word for
// every point, third and measure (a participant's own wording among them).
// (Seen in the app, 2026-12-25: two thirds of a settle on the timeline went
// to reading the same three headings some thirty times.)
const READS = new Map<string, Read | null>()
const READS_MOST = 512
let readsFor: readonly unknown[] = []
const SAID_KEYS: readonly string[] = Object.freeze([
  ...Object.values(NAMED).map(named => named.key), ...Object.values(MEASURES).map(measure => measure.key), ...THIRDS.map(thirdHeadingKey),
])
/** Let go of what was read if the hive may say anything another way now. */
function sameHive(): void {
  const ioc = (globalThis as { ioc?: Ioc }).ioc
  const i18n = ioc?.get?.<I18nProvider>(I18N_IOC_KEY)
  const now = [i18n, ioc?.get?.<unknown>(JOURNAL_WORDS_KEY), i18n?.locale, ...SAID_KEYS.map(key => journalWord(key))]
  if (now.length === readsFor.length && now.every((one, at) => one === readsFor[at])) return
  readsFor = now
  READS.clear()
}

/** The point a line is the heading of, not yet placed; null for any other line. `sure`: the hive was asked just now (`sameHive`). */
function read(line: string, sure = false): Read | null {
  if (!HEADING.test(line)) return null
  if (!sure) sameHive()
  let known = READS.get(line)
  if (known === undefined) {
    if (READS.size >= READS_MOST) READS.clear()
    READS.set(line, known = readNew(line))
  }
  return known
}

function readNew(line: string): Read | null {
  const opener = HEADING.exec(line)?.[1]
  if (opener === undefined) return null
  const said = opener.trim()
  const fold = foldHeading(opener)
  if (!fold) return null
  const third = thirdOfLine(line)
  if (third) return { id: third, said, third, measure: null }
  const named = namedOf(fold)
  if (named) return { id: named, said, third: null, measure: null }
  const whole = measureOf(said)
  if (whole) return measured(said, whole)
  // A smoker's own word, and the measure that places it after the last comma.
  const join = Math.max(...JOINS.map(one => said.lastIndexOf(one)))
  if (join <= 0 || !said.slice(0, join).trim()) return null
  const tail = measureOf(said.slice(join + 1))
  return tail ? measured(said, tail) : null
}

/** What the minutes of these headings are measured against: the burn time told, else the larger of the default and the longest of them. */
const totalFor = (reads: readonly Read[], total: number | null): number =>
  typeof total === 'number' && Number.isFinite(total) && total > 0 ? total
    : Math.max(POINT_ASSUME_MINUTES, ...reads.flatMap(one => one.measure && typeof MEASURES[one.measure.name]!.of !== 'number' ? [one.measure.count] : []))

function place(one: Read, total: number): PointPlaced {
  const { id, said, third } = one
  if (third) {
    const slot = THIRDS.indexOf(third)
    const from = unit(STRETCH.from[slot] ?? 0), to = unit(STRETCH.to[slot] ?? 1)
    return Object.freeze({ id, from, to, at: thirdBurnt(third) ?? (from + to) / 2, said, third })
  }
  if (!one.measure) {
    const named = NAMED[id]!
    return Object.freeze({ id, from: unit(named.from), to: unit(named.to), at: unit(named.at), said, third })
  }
  const of = MEASURES[one.measure.name]!.of
  const t = unit(one.measure.count / (typeof of === 'number' ? of : total))
  return Object.freeze({ id, from: t, to: t, at: t, said, third })
}

/**
 * The point a line is the heading of, placed; null for any other line.
 * `total` is the entry's burn time in minutes, null where it tells none (a
 * minutes heading is then measured against the default, or itself if longer).
 */
export function pointOfLine(line: string, total: number | null): PointPlaced | null {
  const one = read(line)
  return one ? place(one, totalFor([one], total)) : null
}

/** A measure's id, read back: which measure, and its number. */
function measureOfId(id: string): { readonly name: string; readonly count: number } | null {
  for (const [name, measure] of Object.entries(MEASURES)) {
    if (!id.startsWith(measure.id)) continue
    const count = id.slice(measure.id.length)
    if (/^(0|[1-9]\d{0,5})$/.test(count) && Number(count) <= measure.most) return { name, count: Number(count) }
  }
  return null
}

/** How a measure is said, in the hive's language, where that reads back as itself; else as the fragment says it. */
function measureSaid(measure: { readonly name: string; readonly count: number }): string {
  const { key } = MEASURES[measure.name]!
  const word = journalWord(key, { [measure.name]: measure.count }).trim()
  const back = word && word !== key ? measureOf(word) : null
  if (back && back.name === measure.name && back.count === measure.count) return word
  return shipped(key).replace(/\{\w+\}/, String(measure.count))
}

/**
 * What a point's heading says, in the hive's language, without its colon:
 * a third's or a named point's word, a measure as the language says it
 * ("25 min", "40%"). Null for an id that is no point.
 */
export function pointSaid(id: string): string | null {
  if (isThird(id)) return thirdHeading(id)
  if (Object.hasOwn(NAMED, id)) {
    const { key } = NAMED[id]!
    const word = journalWord(key).trim()
    // A wording that could not be read back as this point's heading is not written.
    return word && word !== key && read(`${word}:`)?.id === id ? word : shipped(key)
  }
  const measure = measureOfId(id)
  return measure ? measureSaid(measure) : null
}

/** A point by its id alone, placed, its heading as the hive would write it; null for an id that is no point. For a clip's place, and for a point not yet written. */
export function pointPlaced(id: string, total: number | null): PointPlaced | null {
  const said = pointSaid(id)
  if (said === null) return null
  const one: Read = { id, said, third: isThird(id) ? id : null, measure: measureOfId(id) }
  return place(one, totalFor([one], total))
}

/** The point a clip's place is; null for the whole smoke, and for a place this build does not know (shown with the whole smoke). */
export const pointOfPlace = (place: string): string | null => (place !== WHOLE_PLACE && pointSaid(place) !== null ? place : null)
/** The place a point's clips are kept under. */
export const placeOfPoint = (point: string | null): string => (point !== null && pointSaid(point) !== null ? point : WHOLE_PLACE)

// ── the words, by point ───────────────────────────────────────────────

/** Lines under one heading, or before the first: `head` is the heading's line, -1 for the whole smoke; the lines are `from` up to `to`. */
interface Section { readonly point: string | null; readonly head: number; readonly from: number; readonly to: number; readonly read: Read | null }

/** No line ends with a colon: there is no heading, and nothing to work out. */
const plain = (words: string): boolean => !/[:：][^\S\n]*(?:\n|$)/.test(words)

const linesOf = (words: string): string[] => words.replace(/\r\n?/g, '\n').split('\n')

function sectionsOf(lines: readonly string[]): Section[] {
  const out: Section[] = []
  let now: Read | null = null, head = -1, from = 0
  let sure = false
  lines.forEach((line, at) => {
    if (!HEADING.test(line)) return
    if (!sure) sameHive()
    sure = true
    const opened = read(line, true)
    if (!opened) return
    out.push({ point: now?.id ?? null, head, from, to: at, read: now })
    now = opened; head = at; from = at + 1
  })
  out.push({ point: (now as Read | null)?.id ?? null, head, from, to: lines.length, read: now })
  return out
}

/** Where a section's words end: past its last line that is not blank. */
function bodyEnd(lines: readonly string[], section: Section): number {
  let end = section.to
  while (end > section.from && !lines[end - 1]!.trim()) end--
  return end
}

const blank = (lines: readonly string[]): boolean => lines.every(line => !line.trim())

/** Lines without the blank ones at either end. */
function trimmed(lines: readonly string[]): string[] {
  let from = 0, to = lines.length
  while (from < to && !lines[from]!.trim()) from++
  while (to > from && !lines[to - 1]!.trim()) to--
  return lines.slice(from, to)
}

const NONE: readonly SmokePoint[] = Object.freeze([])

/**
 * Every heading in the words that can be placed, in the order written, each
 * with its line. `total` is the entry's burn time in minutes, null where it
 * tells none. Empty where the words have no such heading: an entry told as
 * one smoke. The same heading twice is two points of one id.
 */
export function pointsOf(words: string, total: number | null): readonly SmokePoint[] {
  if (plain(words)) return NONE
  const heads = sectionsOf(linesOf(words)).filter(section => section.read)
  if (!heads.length) return NONE
  const of = totalFor(heads.map(section => section.read!), total)
  return Object.freeze(heads.map(section => Object.freeze({ ...place(section.read!, of), head: section.head })))
}

/** The burn time the minutes headings of these words are measured against: `total` where the entry tells one, else the larger of the default and the longest minutes heading. */
export function pointsTotal(words: string, total: number | null): number {
  return totalFor(plain(words) ? [] : sectionsOf(linesOf(words)).flatMap(section => section.read ?? []), total)
}

/** Every way the timeline's data has of saying the band came off, in every language, folded. */
const BANDS_OFF: ReadonlySet<string> = new Set(Object.values(DATA.bandsOff.said as Readonly<Record<string, readonly string[]>>).flat().map(foldHeading).filter(Boolean))

/** Whether a heading's own words (what stands before its measure) say the band came off. */
function saysBandsOff(said: string): boolean {
  const join = Math.max(...JOINS.map(one => said.lastIndexOf(one)))
  return BANDS_OFF.has(foldHeading(join > 0 ? said.slice(0, join) : said))
}

/** Where along the smoke these points say the band came off, 0 to 1: the first smoked whose own words say so. Null where none does. */
export function bandsOffAt(points: readonly PointPlaced[]): number | null {
  return pointsSmoked(points.filter(point => point.third === null && saysBandsOff(point.said)))[0]?.from ?? null
}

/** The order smoked: where each starts to hold; of two that start together the wider stretch first; then the order written. Later in this order wins. */
export const pointsSmoked = <P extends PointPlaced & { readonly head?: number }>(points: readonly P[]): P[] =>
  [...points].sort((a, b) => a.from - b.from || (b.to - b.from) - (a.to - a.from) || (a.head ?? -1) - (b.head ?? -1))

const holds = (clips: ThirdClips | undefined, place: string): boolean => {
  const held = clips && Object.hasOwn(clips, place) ? clips[place] : undefined
  return Array.isArray(held) && held.length > 0
}

/**
 * The points an entry tells, once each, in the order smoked: each that has
 * words under its heading, or a clip under its place (`clips`: the entry's
 * own, by place). None: it is told as one smoke. A place among the clips this
 * build cannot read as a point is left with the whole smoke.
 */
export function pointsTold(words: string, total: number | null, clips?: ThirdClips): readonly SmokePoint[] {
  const found = new Map<string, SmokePoint>()
  if (!plain(words)) {
    const lines = linesOf(words)
    const sections = sectionsOf(lines)
    const of = totalFor(sections.flatMap(section => section.read ?? []), total)
    for (const section of sections) {
      if (!section.read || found.has(section.read.id)) continue
      const worded = sections.some(one => one.point === section.point && bodyEnd(lines, one) > one.from)
      if (worded || holds(clips, section.read.id)) found.set(section.read.id, Object.freeze({ ...place(section.read, of), head: section.head }))
    }
  }
  for (const [name, held] of Object.entries(clips ?? {})) {
    if (found.has(name) || !Array.isArray(held) || !held.length || pointOfPlace(name) === null) continue
    found.set(name, Object.freeze({ ...pointPlaced(name, pointsTotal(words, total))!, head: -1 }))
  }
  return Object.freeze(pointsSmoked([...found.values()]))
}

/** The words of one point, its heading left out; null: the whole smoke's, which is everything before the first heading (everything, where there is none). */
export function pointText(words: string, point: string | null): string {
  if (plain(words)) return point === null ? words : ''
  const lines = linesOf(words)
  const sections = sectionsOf(lines)
  if (sections.length === 1) return point === null ? words : ''
  return sections.filter(section => section.point === point)
    .map(section => lines.slice(section.from, bodyEnd(lines, section)).join('\n'))
    .filter((text, index) => index === 0 || text)
    .join('\n')
}

/** The point a place in the words is in; a heading's own line is its point's. Null: the whole smoke. */
export function pointAt(words: string, caret: number): string | null {
  if (plain(words)) return null
  const lines = linesOf(words)
  const line = words.slice(0, Math.max(0, Math.min(caret, words.length))).replace(/\r\n?/g, '\n').split('\n').length - 1
  return sectionsOf(lines).find(section => line >= Math.max(0, section.head) && line < section.to)?.point ?? null
}

/**
 * The stretch of the words a place is in: its point, and where the lines
 * under that heading (or before the first) start and end. With no heading it
 * is all of the words. For words with line feeds only, as a writing box holds
 * them.
 */
export function pointSpan(words: string, caret: number): { readonly point: string | null; readonly from: number; readonly to: number } {
  if (plain(words)) return { point: null, from: 0, to: words.length }
  const lines = words.split('\n')
  const line = words.slice(0, Math.max(0, Math.min(caret, words.length))).split('\n').length - 1
  const section = sectionsOf(lines).find(one => line >= Math.max(0, one.head) && line < one.to)
  if (!section) return { point: null, from: 0, to: words.length }
  const offset = (at: number): number => lines.slice(0, at).reduce((sum, one) => sum + one.length + 1, 0)
  const from = Math.min(offset(section.from), words.length)
  return { point: section.point, from, to: section.to > section.from ? offset(section.to) - 1 : from }
}

/** An entry's title: its first line that is not blank and not a point's heading. '' where it has none. */
export const pointTitleOf = (words: string): string =>
  String(words ?? '').split('\n').find(line => line.trim() && (plain(line) || !read(line)))?.trim() ?? ''

// ── writing at one point ──────────────────────────────────────────────

/** Whether `b` is smoked after `a`: it starts to hold later, or together with it over a narrower stretch. */
const after = (a: PointPlaced, b: PointPlaced): boolean => b.from > a.from || (b.from === a.from && b.to - b.from < a.to - a.from)

/**
 * The words with one point's words changed by `edit`, and everything else
 * left as it is. `point` null: the whole smoke's words.
 *
 * With no heading in the words and the whole smoke asked for, this IS
 * `edit(words)`. A point that has no heading yet is given one, in the hive's
 * language, with the first words it gets, where it falls in the order smoked;
 * on an empty page the first line stays blank for the cigar's name. A point
 * the edit leaves with nothing under it loses its heading; one that had
 * nothing before is left alone, heading and all. An id that is no point
 * changes nothing. (For words told in thirds alone this is the thirds'
 * `editThird`, letter for letter.)
 */
export function editPoint(words: string, point: string | null, edit: (text: string) => string, total: number | null): string {
  if (plain(words) && point === null) return edit(words)
  const lines = linesOf(words)
  const sections = sectionsOf(lines)
  if (sections.length === 1 && point === null) return edit(words)
  const mine = sections.filter(section => section.point === point)

  if (!mine.length) {
    // Its first words: its heading is written with them.
    const said = point === null ? null : pointSaid(point)
    if (said === null) return words
    const body = trimmed(edit('').split('\n'))
    if (!body.length) return words
    const heading = `${said}:`
    const of = pointsTotal(words, total)
    const here = pointPlaced(point!, of)!
    const later = sections.find(section => section.read && after(here, place(section.read, of)))
    if (!later) {
      const before = lines.slice()
      while (before.length && !before[before.length - 1]!.trim()) before.pop()
      // An empty page keeps its first line for the cigar's name.
      return [...before, '', heading, ...body].join('\n')
    }
    const before = lines.slice(0, later.head)
    const gap = before.length && before[before.length - 1]!.trim() ? [''] : []
    return [...before, ...gap, heading, ...body, '', ...lines.slice(later.head)].join('\n')
  }

  // Nothing to do where the point, read as one, already is as the edit leaves it.
  const whole = pointText(words, point)
  if (mine.length > 1 && edit(whole) === whole) return words
  for (const section of mine) {
    const end = bodyEnd(lines, section)
    const body = lines.slice(section.from, end).join('\n')
    const now = edit(body)
    if (now === body) continue
    const kept = point === null ? (now ? now.split('\n') : []) : trimmed(now.split('\n'))
    const empty = end === section.from
    const rest = lines.slice(section.to)
    if (point !== null && !kept.length) {
      // A heading with nothing under it before is not this edit's to take.
      if (empty) continue
      // Nothing is left under it: its heading goes with its last words.
      const before = lines.slice(0, section.head)
      if (!rest.length) while (before.length && !before[before.length - 1]!.trim()) before.pop()
      return [...before, ...rest].join('\n')
    }
    // Words where there were none: the blank line they were written on is theirs, and one line sets them apart from a heading under them.
    const tail = lines.slice(end, section.to).slice(empty ? 1 : 0)
    const gap = empty && !tail.length && rest.length > 0 && !blank(kept) ? [''] : []
    return [...lines.slice(0, section.from), ...kept, ...gap, ...tail, ...rest].join('\n')
  }
  return words
}

export interface PointOpened {
  readonly text: string
  /** Where the caret goes: the end of the point's last words, else the line under its heading. */
  readonly caret: number
  /** Whether this press wrote the heading. */
  readonly wrote: boolean
}

/**
 * A press to write at a point: its heading is written where it falls in the
 * order smoked, if it is not there already, with a line under it to write on,
 * and the caret goes under it. Nothing else in the words changes. An id that
 * is no point changes nothing.
 */
export function openPoint(words: string, point: string, caret: number, total: number | null): PointOpened {
  const said = pointSaid(point)
  if (said === null) return { text: words, caret, wrote: false }
  let lines = linesOf(words)
  let sections = sectionsOf(lines)
  const wrote = !sections.some(section => section.point === point)
  if (wrote) {
    const of = pointsTotal(words, total)
    const here = pointPlaced(point, of)!
    const later = sections.find(section => section.read && after(here, place(section.read, of)))
    const before = later ? lines.slice(0, later.head) : lines.slice()
    let blanks = 0
    while (blanks < before.length && !before[before.length - 1 - blanks]!.trim()) blanks++
    // A line apart from what is over it. With nothing over it, the first line stays open for the cigar's name.
    const want = before.length - blanks > 0 ? 1 : later ? 0 : 1
    const gap = Array.from({ length: Math.max(0, want - blanks) }, () => '')
    lines = later ? [...before, ...gap, `${said}:`, '', '', ...lines.slice(later.head)] : [...before, ...gap, `${said}:`, '']
    sections = sectionsOf(lines)
  }
  const section = sections.find(one => one.point === point)!
  const offset = (line: number): number => lines.slice(0, line).reduce((sum, one) => sum + one.length + 1, 0)
  const end = bodyEnd(lines, section)
  if (end > section.from) return { text: lines.join('\n'), caret: offset(end - 1) + lines[end - 1]!.length, wrote }
  if (section.to === section.from) lines.splice(section.from, 0, '')
  return { text: lines.join('\n'), caret: offset(section.from), wrote }
}

/**
 * The words as the editor leaves them (Done): a heading a press wrote during
 * this edit (`wrote`, by id) that still has nothing under it, no words and no
 * clip, is taken out again. A heading the person wrote themselves is never
 * touched, with or without words under it.
 */
export function tidyPoints(words: string, wrote: Iterable<string>, clips?: ThirdClips): string {
  const mine = new Set(wrote)
  if (!mine.size || plain(words)) return words
  const lines = linesOf(words)
  let gone = false
  for (;;) {
    const empty = sectionsOf(lines).reverse().find(section =>
      section.point !== null && mine.has(section.point) && !holds(clips, section.point) && bodyEnd(lines, section) === section.from)
    if (!empty) break
    lines.splice(empty.head, empty.to - empty.head)
    // The last thing on the page: the line that set it apart goes too.
    if (empty.head >= lines.length) while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop()
    gone = true
  }
  return gone ? lines.join('\n') : words
}

// ── the writer's rule ─────────────────────────────────────────────────

const WRITE: readonly string[] = DATA.write

/**
 * The heading a place on the line is written under (timeline.json `write`):
 * the named point or third the writer picked (`named`), where the place is
 * within the snap of its stretch; else minutes, rounded to the step, where
 * the burn time or a running clock is known (`minutes`: the total, in
 * minutes); else percent, rounded to the step. `said` is in the hive's
 * language, without its colon.
 */
export function headingFor(t: number, how: { readonly minutes: number | null; readonly named?: string }): { readonly id: string; readonly said: string } {
  const at = unit(t)
  const total = typeof how.minutes === 'number' && Number.isFinite(how.minutes) && how.minutes > 0 ? how.minutes : null
  for (const way of WRITE) {
    if (!Object.hasOwn(MEASURES, way)) {
      // A named point, where the writer picked one and stands near it.
      const picked = how.named !== undefined && measureOfId(how.named) === null ? pointPlaced(how.named, total) : null
      if (picked && at >= picked.from - POINT_SNAP && at <= picked.to + POINT_SNAP) return { id: picked.id, said: picked.said }
      continue
    }
    const measure = MEASURES[way]!
    const of = typeof measure.of === 'number' ? measure.of : total
    if (of === null) continue
    const count = Math.min(measure.most, Math.round(at * of / measure.step) * measure.step)
    const one = { name: way, count }
    return { id: `${measure.id}${count}`, said: measureSaid(one) }
  }
  throw new Error('timeline.json names no way to write a place that every place can be written by')
}
