// revolucionstyle.com/journal/thirds/page-thirds.ts
//
// A SMOKE TOLD IN THIRDS (D-55, jwize 2026-12-24: "some people like to split
// the experience into thirds"). A third is a HEADING LINE in the entry's own
// words, and nothing else: no field, no second copy.
//
//     Padrón 1964
//
//     Wrapper: Maduro
//
//     First third:
//     Flavour: Cedar, Black pepper
//
//     Final third:
//     Flavour: Leather
//     It got hot near the end.
//
//   - A heading is a line that is a third's name and a colon, and nothing
//     after it. It is known in every language the journal carries (the
//     fragment beside this file) and by the hive's own word for it, and it is
//     WRITTEN in the hive's language.
//   - Everything before the first heading is the whole smoke's. The lines
//     under a heading, down to the next, are that third's. The same heading
//     twice reads as one third.
//   - A heading is never a part's line and never the cigar's name: it ends
//     with its colon, so the entry's reader passes over it as a part nobody
//     answers to (entry/journal-store.ts `readPage`), and it is short enough
//     (28 characters) to be read as one everywhere a part's line is.
//   - A third exists when it has words OR a clip (a video or a voice note kept
//     under its place): what asks takes the clips' places too.
//
// THE RULE THAT PROTECTS EVERY ENTRY ALREADY WRITTEN: with no heading in the
// words, `editThird(words, null, edit)` IS `edit(words)`, exactly, and nothing
// here changes a letter of them.
//
// WHICH PARTS A THIRD MAY TELL, how far the cigar has burned at each, and what
// may be kept under one is data: thirds.json.
//
// Pure, but for the words it asks the hive for. Registers nothing.

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import { foldValue } from '../../cigar/cigar-words.js'
import { tunedAnswer, tunedTo, tunedWhole } from '../choices/choice-tuning.js'
import { journalWord, journalWordsEverywhere } from '../words/journal-words.js'
import DATA from './thirds.json'
import FRAGMENT from './words/words.json'

/** A third of the smoke, by its id; null: the whole smoke. */
export type Third = string | null

/** The thirds, in the order they are smoked. */
export const THIRDS: readonly string[] = Object.freeze([...DATA.thirds])
/** The place a clip of the whole smoke is kept under. */
export const WHOLE_PLACE: string = DATA.whole
/** The parts that may be told of each third, by the artifact's word. Every other part is the whole smoke's. */
export const THIRD_CHANGES: readonly string[] = Object.freeze([...DATA.changes])
/** What may be kept under a third beside its words. */
export const THIRD_CLIPS: readonly string[] = Object.freeze([...DATA.clips])
/** The longest a heading may be, in UTF-16 units: as long as a part's opener (kit/decor.ts `writeAspect`). */
export const THIRD_HEADING_MOST = 28
/** The word an entry says the third in sight under, to what stands over its pages. Its values are the thirds' ids, so `journal.choice.third.<id>` names each. */
export const THIRD_WORD = 'third'

/** The clips an entry keeps, by place, as its document holds them (`clips`). */
export type ThirdClips = Readonly<Record<string, readonly unknown[]>>

/** A part of the page, as much as is needed here (scene/pages `PagePart` is one). */
export interface ThirdPart {
  readonly name: string
  readonly ways: readonly string[]
  readonly names?: boolean
}

export const isThird = (value: unknown): value is string => typeof value === 'string' && THIRDS.includes(value)

/** Whether a part may be told of each third (App and Chat offer only these there). */
export const changesInThirds = (name: string): boolean => THIRD_CHANGES.includes(name)

/** The third a clip's place is; null for the whole smoke, and for a place this build does not know (shown with the whole smoke). */
export const thirdOfPlace = (place: string): Third => (isThird(place) ? place : null)
/** The place a third's clips are kept under. */
export const placeOfThird = (third: Third): string => (isThird(third) ? third : WHOLE_PLACE)

const holds = (clips: ThirdClips | undefined, third: string): boolean => {
  const held = clips && Object.hasOwn(clips, third) ? clips[third] : undefined
  return Array.isArray(held) && held.length > 0
}

// ── the words for a third ─────────────────────────────────────────────

export const thirdHeadingKey = (third: string): string => `journal.choice.third.${third}`
export const thirdShortKey = (third: Third): string => `journal.third.short.${isThird(third) ? third : WHOLE_PLACE}`

const SHIPPED = FRAGMENT as Readonly<Record<string, Readonly<Record<string, string>>>>

type Ioc = { get?: <T>(key: string) => T | undefined }
/** The fragment's words in the hive's language, else its English. */
function shipped(key: string): string {
  const locale = (globalThis as { ioc?: Ioc }).ioc?.get?.<I18nProvider>(I18N_IOC_KEY)?.locale
  const near = typeof locale === 'string' ? locale.trim().toLowerCase().split(/[-_]/)[0]! : ''
  return (near && Object.hasOwn(SHIPPED, near) ? SHIPPED[near]![key] : undefined) ?? SHIPPED['en']![key] ?? key
}

/** A word of this package in the hive's language; the fragment's own where no language service has it yet. */
const said = (key: string): string => {
  const word = journalWord(key)
  return word !== key && word.trim() ? word.trim() : shipped(key)
}

const foldHeading = (text: string): string =>
  text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()

/** Every heading the journal ships, in every language, folded, to its third. */
const HEADINGS: ReadonlyMap<string, string> = new Map(THIRDS.flatMap(third =>
  Object.values(SHIPPED).map(words => [foldHeading(words[thirdHeadingKey(third)] ?? ''), third] as const).filter(([fold]) => fold)))

/** A heading line: a short opener, its colon, and nothing after. */
const HEADING = /^\s*([^:：]{1,28})[:：]\s*$/

/** The third a line is the heading of; null for any other line. */
export function thirdOfLine(line: string): string | null {
  const opener = HEADING.exec(line)?.[1]
  if (opener === undefined) return null
  const fold = foldHeading(opener)
  if (!fold) return null
  const known = HEADINGS.get(fold)
  if (known) return known
  // The hive's own word for it: a participant's wording, a theme's.
  return THIRDS.find(third => journalWordsEverywhere(thirdHeadingKey(third)).some(way => foldHeading(way) === fold)) ?? null
}

/** What a third's heading says, in the hive's language, without its colon. */
export function thirdHeading(third: string): string {
  const key = thirdHeadingKey(third)
  const word = journalWord(key).trim()
  // A wording that could not be read back as this third's heading is not written.
  return word && word !== key && thirdOfLine(`${word}:`) === third ? word : shipped(key)
}

/** A third's short name, for where the four stand side by side: Whole, First, Second, Final. */
export const thirdShort = (third: Third): string => said(thirdShortKey(third))

// ── the words, by third ───────────────────────────────────────────────

/** Lines under one heading, or before the first: `head` is the heading's line, -1 for the whole smoke; the lines are `from` up to `to`. */
interface Section { readonly third: Third; readonly head: number; readonly from: number; readonly to: number }

/** No line ends with a colon: there is no heading, and nothing to work out. */
const plain = (words: string): boolean => !/[:：][^\S\n]*(?:\n|$)/.test(words)

const linesOf = (words: string): string[] => words.replace(/\r\n?/g, '\n').split('\n')

function sectionsOf(lines: readonly string[]): Section[] {
  const out: Section[] = []
  let third: Third = null, head = -1, from = 0
  lines.forEach((line, at) => {
    const opened = thirdOfLine(line)
    if (!opened) return
    out.push({ third, head, from, to: at })
    third = opened; head = at; from = at + 1
  })
  out.push({ third, head, from, to: lines.length })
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

/** The thirds whose heading stands in the words, in the order they are smoked, whether or not anything is under it. */
export function thirdsHeaded(words: string): readonly string[] {
  if (plain(words)) return []
  const found = new Set(sectionsOf(linesOf(words)).map(section => section.third))
  return THIRDS.filter(third => found.has(third))
}

/** The thirds an entry has, in the order they are smoked: each that has words under its heading, or a clip under its place. None: it is told as one smoke. */
export function splitOf(words: string, clips?: ThirdClips): readonly string[] {
  const worded = new Set<Third>()
  if (!plain(words)) {
    const lines = linesOf(words)
    for (const section of sectionsOf(lines)) if (section.head >= 0 && bodyEnd(lines, section) > section.from) worded.add(section.third)
  }
  return THIRDS.filter(third => worded.has(third) || holds(clips, third))
}

/** The words of one third, its heading left out; null: the whole smoke's, which is everything where there is no heading. */
export function thirdText(words: string, third: Third): string {
  const at = isThird(third) ? third : null
  if (plain(words)) return at === null ? words : ''
  const lines = linesOf(words)
  const sections = sectionsOf(lines)
  if (sections.length === 1) return at === null ? words : ''
  return sections.filter(section => section.third === at)
    .map(section => lines.slice(section.from, bodyEnd(lines, section)).join('\n'))
    .filter((text, index) => index === 0 || text)
    .join('\n')
}

/** The third a place in the words is in; a heading's own line is its third's. */
export function thirdAt(words: string, caret: number): Third {
  if (plain(words)) return null
  const lines = linesOf(words)
  const line = words.slice(0, Math.max(0, Math.min(caret, words.length))).replace(/\r\n?/g, '\n').split('\n').length - 1
  return sectionsOf(lines).find(section => line >= Math.max(0, section.head) && line < section.to)?.third ?? null
}

/**
 * The stretch of the words a place is in: its third, and where the lines
 * under that heading (or before the first) start and end. A place on a
 * heading's own line is in the lines under it. With no heading it is all of
 * the words. For words with line feeds only, as a writing box holds them.
 */
export function thirdSpan(words: string, caret: number): { readonly third: Third; readonly from: number; readonly to: number } {
  if (plain(words)) return { third: null, from: 0, to: words.length }
  const lines = words.split('\n')
  const line = words.slice(0, Math.max(0, Math.min(caret, words.length))).split('\n').length - 1
  const section = sectionsOf(lines).find(one => line >= Math.max(0, one.head) && line < one.to)
  if (!section) return { third: null, from: 0, to: words.length }
  const offset = (at: number): number => lines.slice(0, at).reduce((sum, one) => sum + one.length + 1, 0)
  const from = Math.min(offset(section.from), words.length)
  return { third: section.third, from, to: section.to > section.from ? offset(section.to) - 1 : from }
}

/** An entry's title: its first line that is not blank and not a heading. '' where it has none. */
export const titleOf = (words: string): string =>
  String(words ?? '').split('\n').find(line => line.trim() && (plain(line) || !thirdOfLine(line)))?.trim() ?? ''

// ── writing in one third ──────────────────────────────────────────────

/**
 * The words with one third's words changed by `edit`, and everything else
 * left as it is.
 *
 * With no heading in the words and the whole smoke asked for, this IS
 * `edit(words)`. A third that has no heading yet is given one, in the hive's
 * language, with the first words it gets, where it falls in the order they are
 * smoked; on an empty page the first line stays blank for the cigar's name. A
 * third the edit leaves with nothing under it loses its heading; one that had
 * nothing before is left alone, heading and all.
 */
export function editThird(words: string, third: Third, edit: (text: string) => string): string {
  const at = isThird(third) ? third : null
  if (plain(words) && at === null) return edit(words)
  const lines = linesOf(words)
  const sections = sectionsOf(lines)
  if (sections.length === 1 && at === null) return edit(words)
  const mine = sections.filter(section => section.third === at)

  if (!mine.length) {
    // Its first words: its heading is written with them.
    const body = trimmed(edit('').split('\n'))
    if (!body.length) return words
    const heading = `${thirdHeading(at!)}:`
    const later = sections.find(section => section.head >= 0 && THIRDS.indexOf(section.third!) > THIRDS.indexOf(at!))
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

  // Nothing to do where the third, read as one, already is as the edit leaves it.
  const whole = thirdText(words, at)
  if (mine.length > 1 && edit(whole) === whole) return words
  for (const section of mine) {
    const end = bodyEnd(lines, section)
    const body = lines.slice(section.from, end).join('\n')
    const after = edit(body)
    if (after === body) continue
    const now = at === null ? (after ? after.split('\n') : []) : trimmed(after.split('\n'))
    const empty = end === section.from
    const rest = lines.slice(section.to)
    if (at !== null && !now.length) {
      // A heading with nothing under it before is not this edit's to take.
      if (empty) continue
      // Nothing is left under it: its heading goes with its last words.
      const before = lines.slice(0, section.head)
      if (!rest.length) while (before.length && !before[before.length - 1]!.trim()) before.pop()
      return [...before, ...rest].join('\n')
    }
    // Words where there were none: the blank line they were written on is theirs, and one line sets them apart from a heading under them.
    const tail = lines.slice(end, section.to).slice(empty ? 1 : 0)
    const gap = empty && !tail.length && rest.length > 0 && !blank(now) ? [''] : []
    return [...lines.slice(0, section.from), ...now, ...gap, ...tail, ...rest].join('\n')
  }
  return words
}

// ── the editor's Thirds button ────────────────────────────────────────

/** Where the caret goes under a heading: the end of its last words, else the line under it (made where there is none). */
function under(lines: string[], section: Section): number {
  const offset = (line: number): number => lines.slice(0, line).reduce((sum, one) => sum + one.length + 1, 0)
  const end = bodyEnd(lines, section)
  if (end > section.from) return offset(end - 1) + lines[end - 1]!.length
  if (section.to === section.from) lines.splice(section.from, 0, '')
  return offset(section.from)
}

export interface ThirdsOpened {
  readonly text: string
  readonly caret: number
  /** The thirds whose heading this press wrote. */
  readonly wrote: readonly string[]
}

/**
 * A press on the editor's Thirds button. Where a third has no heading yet,
 * the missing ones are written, each where it falls in the order they are
 * smoked, with a line under it to write on, and the caret goes under the
 * first. Where all three stand, it goes under the next one after the caret,
 * and from the last back to the first.
 */
export function openThirds(words: string, caret: number): ThirdsOpened {
  let lines = linesOf(words)
  const headed = new Set(sectionsOf(lines).map(section => section.third))
  const wrote = THIRDS.filter(third => !headed.has(third))
  const written = new Set<string>()
  for (const third of wrote) {
    const heading = `${thirdHeading(third)}:`
    const later = sectionsOf(lines).find(section => section.head >= 0 && THIRDS.indexOf(section.third!) > THIRDS.indexOf(third))
    const before = later ? lines.slice(0, later.head) : lines.slice()
    let blanks = 0
    while (blanks < before.length && !before[before.length - 1 - blanks]!.trim()) blanks++
    const over = before[before.length - 1 - blanks]
    // A line apart from what is over it, and under a heading this press wrote, that heading's own line to
    // write on as well. With nothing over it, the first line stays open for the cigar's name. What the
    // person left blank themselves is left as they left it.
    const want = over === undefined ? (later ? 0 : 1) : written.has(thirdOfLine(over) ?? '') ? 2 : 1
    const gap = Array.from({ length: Math.max(0, want - blanks) }, () => '')
    lines = later ? [...before, ...gap, heading, '', '', ...lines.slice(later.head)] : [...before, ...gap, heading, '']
    written.add(third)
  }
  const sections = sectionsOf(lines).filter(section => section.head >= 0)
  if (!sections.length) return { text: words, caret, wrote: [] }
  let to: Section | undefined
  if (wrote.length) to = sections.find(section => section.third === THIRDS[0])
  else {
    const line = words.slice(0, Math.max(0, Math.min(caret, words.length))).replace(/\r\n?/g, '\n').split('\n').length - 1
    to = sections.find(section => section.head > line)
  }
  const at = under(lines, to ?? sections[0]!)
  return { text: lines.join('\n'), caret: at, wrote }
}

/**
 * The words as the editor leaves them (Done): a heading the Thirds button
 * wrote during this edit (`wrote`) that still has nothing under it, no words
 * and no clip, is taken out again. A heading the person wrote themselves is
 * never touched, with or without words under it.
 */
export function tidyThirds(words: string, wrote: Iterable<string>, clips?: ThirdClips): string {
  const mine = new Set(wrote)
  if (!mine.size || plain(words)) return words
  const lines = linesOf(words)
  let gone = false
  for (;;) {
    const empty = sectionsOf(lines).reverse().find(section =>
      section.head >= 0 && mine.has(section.third!) && !holds(clips, section.third!) && bodyEnd(lines, section) === section.from)
    if (!empty) break
    lines.splice(empty.head, empty.to - empty.head)
    // The last thing on the page: the line that set it apart goes too.
    if (empty.head >= lines.length) while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop()
    gone = true
  }
  return gone ? lines.join('\n') : words
}

// ── one smoke again ───────────────────────────────────────────────────

/**
 * What several tellings of one part come to, as an entry keeps them: every
 * answer once, in the order told, and an answer that comes in stops
 * (choices/choice-tuning.ts) at ONE of them, the last telling's. `told` is the
 * answers of each telling, in order: the whole smoke's, then each third's.
 */
export function thirdsUnion(word: string, told: readonly (readonly string[])[]): string[] {
  let out: string[] = []
  for (const answers of told) {
    const whole = tunedWhole(word, answers)
    for (const one of whole) {
      const answer = tunedAnswer(word, one)
      if (!answer) { if (!out.includes(one)) out.push(one); continue }
      // A stop is laid with its answer.
      if (one !== answer) continue
      out = tunedTo(word, answer, whole.find(other => other !== answer && tunedAnswer(word, other) === answer) ?? answer, out)
    }
  }
  return out
}

const PART = /^\s*([^:：]{1,28})[:：]\s*(.*)$/
const foldPart = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

/** The part a line opens, if the room knows it: by any way it is said. */
export function partOpened<P extends ThirdPart>(line: string, parts: readonly P[]): { readonly thing: P; readonly said: string; readonly rest: string } | null {
  const opened = PART.exec(line)
  if (!opened) return null
  const word = foldPart(opened[1]!)
  const thing = parts.find(one => !one.names && one.ways.some(way => foldPart(way) === word))
  return thing ? { thing, said: opened[1]!.trim(), rest: opened[2]! } : null
}

/** The answers a part's line gives, as written. */
export const partAnswers = (rest: string): string[] => rest.split(/[,，、]/).map(one => one.trim()).filter(Boolean)

/**
 * "Tell it as one smoke": the words with no heading left. Every answer a
 * third gave moves up to the whole smoke's line of its part, after what that
 * line said and in the order the thirds were smoked, so "Strength: Mild,
 * Full" still reads as the change; a part only thirds told gets its line
 * under the whole smoke's. What each third said beside its answers follows,
 * in the same order. No answer and no word is lost. An answer that comes in
 * stops is left at one, the last third's.
 *
 * `parts` are the parts the room knows: any other line is prose. `answer`
 * reads an answer as an entry keeps it (scene/pages `answerOf`), so one said
 * in two languages is one, and a stop is known in any; left out, an answer is
 * known by its own id and its English name.
 */
export function oneSmoke(
  words: string,
  parts: readonly ThirdPart[] = [],
  answer: (word: string, written: string) => string = (_word, written) => foldValue(written),
): string {
  if (plain(words)) return words
  const lines = linesOf(words)
  const sections = sectionsOf(lines)
  if (sections.length === 1) return words
  const top = lines.slice(0, bodyEnd(lines, sections[0]!))

  /** A part, as its lines tell it: where its line stands in the whole smoke's words (-1: nowhere yet), and each telling. */
  interface Gathered { readonly opener: string; readonly at: number; readonly told: string[][]; thirds: boolean }
  const gathered = new Map<string, Gathered>()
  top.forEach((line, at) => {
    const opened = partOpened(line, parts)
    if (opened && !gathered.has(opened.thing.name)) gathered.set(opened.thing.name, { opener: opened.said, at, told: [partAnswers(opened.rest)], thirds: false })
  })
  const prose: string[][] = []
  for (const third of THIRDS) {
    for (const section of sections) {
      if (section.third !== third) continue
      const own: string[] = []
      for (const line of lines.slice(section.from, bodyEnd(lines, section))) {
        const opened = partOpened(line, parts)
        if (!opened) { own.push(line); continue }
        const held = gathered.get(opened.thing.name) ?? { opener: opened.said, at: -1, told: [], thirds: true }
        held.told.push(partAnswers(opened.rest))
        held.thirds = true
        gathered.set(opened.thing.name, held)
      }
      const kept = trimmed(own)
      if (kept.length) prose.push(kept)
    }
  }

  const added: string[] = []
  for (const [name, held] of gathered) {
    if (!held.thirds) continue
    // Each answer as it was first written.
    const written = new Map<string, string>()
    const ids = held.told.map(answers => answers.map(one => {
      const id = answer(name, one) || one
      if (!written.has(id)) written.set(id, one)
      return id
    }))
    // An answer nobody wrote is not written for them: a stop said by itself stays by itself.
    const now = thirdsUnion(name, ids).filter(id => written.has(id)).map(id => written.get(id)!)
    if (!now.length) continue
    if (held.at < 0) { added.push(`${held.opener}: ${now.join(', ')}`); continue }
    if (now.join('\n') === held.told[0]!.join('\n')) continue
    top[held.at] = `${/^[^:：]*[:：]/.exec(top[held.at]!)?.[0] ?? `${held.opener}:`} ${now.join(', ')}`
  }
  // Each third's own words a paragraph apart. On a page with nothing over them the line before is the first:
  // prose there would be read as the cigar's name, so it stays open.
  return [...top, ...added, ...prose.flatMap(kept => ['', ...kept])].join('\n')
}

/** The clips of an entry told as one smoke: every third's, in the order smoked, after the whole smoke's own; a place this build does not know is left where it is. */
export function oneSmokeClips<S>(clips: Readonly<Record<string, readonly S[]>> | undefined): Record<string, S[]> {
  const out: Record<string, S[]> = {}
  if (!clips) return out
  const whole: S[] = []
  for (const place of [WHOLE_PLACE, ...THIRDS]) {
    for (const clip of Object.hasOwn(clips, place) && Array.isArray(clips[place]) ? clips[place]! : []) if (!whole.includes(clip)) whole.push(clip)
  }
  if (whole.length) out[WHOLE_PLACE] = whole
  for (const [place, held] of Object.entries(clips)) {
    if (place !== WHOLE_PLACE && !isThird(place) && Array.isArray(held) && held.length) out[place] = [...held]
  }
  return out
}

// ── for the cigar ─────────────────────────────────────────────────────

const BURNT = DATA.burnt as Readonly<Record<string, number>>

/** How much of what can burn has burned when a third is in sight, 0 to 1; null for the whole smoke, which burns by its minutes. */
export const thirdBurnt = (third: Third): number | null =>
  isThird(third) && Object.hasOwn(BURNT, third) ? Math.max(0, Math.min(1, BURNT[third]!)) : null

/**
 * The third in sight, and how far the cigar has burned for it, read from
 * what an entry tells (`read` answers a word's values, as the cigar reads any
 * word; the third is told under `THIRD_WORD`). With no third in sight the
 * answer is the whole smoke and null: the cigar burns by its minutes, as it
 * did before thirds.
 */
export function thirdInSight(read: (word: string) => readonly unknown[]): { readonly third: Third; readonly burnt: number | null } {
  const third = read(THIRD_WORD).find(isThird) ?? null
  return { third, burnt: thirdBurnt(third) }
}
