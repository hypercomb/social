// revolucionstyle.com/decor/scene/pages/screen/screen-thirds.ts
//
// AN ENTRY TOLD IN THIRDS, AS THE JOURNAL SCREEN SHOWS IT (journal-screen.md
// section 5, "The course, in thirds" and "The strength stroke").
//
//   EACH THIRD TOLD IS A BLOCK beside its own part of the cigar's length: the
//   first by the foot, the final by the head. A third nobody told has no
//   block and is not named; its part of the length stays empty.
//
//   THE STRENGTH STROKE is one pen line along the cigar, stepped at each
//   third and never sloped, because nothing was told about between. It is
//   there only when two thirds or more tell their strength, and a third that
//   does not is a gap in it.
//
// A third comes in as plain data: `{ third, lines, words, clips }`, the lines
// as the page's own model sets them (pages-model.ts `PageThird` is one). Which
// line the stroke reads, and how thick each step is, is data
// (screen-rules.json `stroke`); how far along its scale an answer stands is
// said on the line (`level`), by whoever knows the scale.
//
// A POINT OF THE SMOKE'S TIMELINE IS A BLOCK TOO (jwize 2026-12-25: "The
// three parts is just for convenience"). A third is one of them; any other
// (`25 min`, a smoker's own word with its measure) comes with where it lies
// (`from`, `to`) and its heading as written (`said`), and stands among the
// thirds in the order smoked. The strength stroke stays the three thirds'.
//
// Pure.

import { isThird } from '../../../../journal/thirds/page-thirds.js'
import RULES from './screen-rules.json'

/** One line of an entry, as it is set to be read (pages-model.ts `PageLine` is one). */
export type ScreenLine =
  | { readonly kind: 'name'; readonly text: string }
  | {
    readonly kind: 'part'
    /** Its title as the page writes it. */
    readonly part: string
    /** The thing whose line it is. */
    readonly name: string
    readonly answers: readonly string[]
    /** Where its answer stands on the thing's own scale, 0 (least) to 1 (most); only for a thing that has one. */
    readonly level?: number
  }
  | { readonly kind: 'prose'; readonly text: string }

/** One third of an entry. `third` null: the whole smoke, whose lines the entry's steps already tell. */
export interface ScreenThird {
  readonly third: string | null
  /** How far the smoke has burned by it, 0 to 1: where along the cigar it stands. Without it, thirds stand in the order given. */
  readonly at?: number
  /** A point of the timeline: where what it tells starts to hold and where its stretch ends, 0 to 1. */
  readonly from?: number
  readonly to?: number
  /** A point of the timeline: its heading as written, without its colon. */
  readonly said?: string
  readonly lines: readonly ScreenLine[]
  /** Its own words; without them, its prose lines. */
  readonly words?: string
  /** Its videos and voice notes, by what the caller knows them as. */
  readonly clips?: readonly string[]
}

/** A line of a block: a title and its answers. */
export interface ThirdRow { readonly name: string; readonly title: string; readonly answers: readonly string[]; readonly pictured: boolean }

/** A third as it is shown. */
export interface ThirdBlock {
  readonly key: string
  readonly third: string
  /** Which part of the cigar's length it stands beside: 0 by the foot, 2 by the head. */
  readonly slot: 0 | 1 | 2
  readonly at: number | null
  readonly rows: readonly ThirdRow[]
  /** Its own words, a paragraph each. */
  readonly words: readonly string[]
  readonly clips: readonly string[]
  /** How strong it was told to be, 0 to 1; null where it was not. */
  readonly level: number | null
  /** A point of the timeline: where it lies, and its heading as written. Left out for a third handed in without them. */
  readonly from?: number
  readonly to?: number
  readonly said?: string
}

/** Whether a block is a point that is none of the three thirds: it has no part of the length of its own, and no step of the stroke. */
export const blockIsPoint = (block: { readonly third: string; readonly from?: number }): boolean => block.from !== undefined && !isThird(block.third)

export const THIRD_KEY = 'third/'

/** What one thing a third tells is known by: the third's own key, then the thing. */
export const thirdRowKey = (block: { readonly key: string }, row: { readonly name: string }): string => `${block.key}/${row.name}`

const paragraphs = (text: string): string[] => text.split(/\n\s*\n/).map(one => one.trim()).filter(Boolean)

const slotOf = (at: number | undefined, order: number): 0 | 1 | 2 =>
  Math.max(0, Math.min(2, at === undefined || !Number.isFinite(at) ? order : Math.floor(at * 3))) as 0 | 1 | 2

/** The thirds an entry tells, as blocks, in the order they are smoked. One that says nothing is no block. */
export function thirdBlocks(thirds: readonly ScreenThird[] | undefined): ThirdBlock[] {
  const told = (thirds ?? []).filter((one): one is ScreenThird & { third: string } => typeof one.third === 'string' && !!one.third)
  const blocks = told.map((one, order): ThirdBlock => {
    const rows = one.lines.flatMap((line): ThirdRow[] => line.kind === 'part' && line.answers.length
      ? [{ name: line.name, title: line.part, answers: [...line.answers], pictured: RULES.pictured.includes(line.name) }] : [])
    const prose = one.words ?? one.lines.flatMap(line => line.kind === 'prose' ? [line.text] : []).join('\n\n')
    const strong = one.lines.find(line => line.kind === 'part' && line.name === RULES.stroke.of && line.answers.length)
    const level = strong?.kind === 'part' && typeof strong.level === 'number' && Number.isFinite(strong.level) ? Math.max(0, Math.min(1, strong.level)) : null
    return {
      key: `${THIRD_KEY}${one.third}`, third: one.third, slot: slotOf(one.at, order), at: one.at ?? null, rows, words: paragraphs(prose), clips: [...(one.clips ?? [])], level,
      ...(one.from === undefined ? {} : { from: one.from }), ...(one.to === undefined ? {} : { to: one.to }), ...(one.said === undefined ? {} : { said: one.said }),
    }
  })
  // The order smoked: where each starts to hold, then where a jump to it lands. Thirds handed in without a place stand by their part of the length, as ever.
  const starts = (one: ThirdBlock): number => one.from ?? one.slot / 3
  return blocks.filter(one => one.rows.length || one.words.length || one.clips.length)
    .sort((a, b) => a.slot - b.slot || starts(a) - starts(b) || (a.at ?? 0) - (b.at ?? 0))
}

/**
 * The strength stroke: how thick it is beside each part of the cigar, in
 * pixels, foot to head; null for a part that tells no strength. Null
 * altogether unless two thirds or more tell theirs.
 */
export function strengthStroke(blocks: readonly ThirdBlock[]): readonly (number | null)[] | null {
  const widths: readonly number[] = RULES.stroke.widths
  const steps: (number | null)[] = [null, null, null]
  for (const one of blocks) if (one.level !== null && !blockIsPoint(one)) steps[one.slot] = widths[Math.round(one.level * (widths.length - 1))]!
  return steps.filter(one => one !== null).length >= RULES.stroke.least ? steps : null
}

const folded = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[-_\s]+/g, ' ')

/**
 * Where an answer stands on a scale, 0 to 1: `scale` is the thing's own
 * answers from least to most, each as every way it may be said. Null for an
 * answer that is not on it. For whoever feeds the thirds.
 */
export function levelOn(answers: readonly string[], scale: readonly (readonly string[])[]): number | null {
  if (scale.length < 2) return null
  for (const answer of answers) {
    const at = scale.findIndex(ways => ways.some(way => folded(way) === folded(answer)))
    if (at >= 0) return at / (scale.length - 1)
  }
  return null
}
