// revolucionstyle.com/decor/scene/pages/screen/screen-told.ts
//
// WHAT THE JOURNAL SCREEN SHOWS OF AN ENTRY, worked out with no page in sight
// (journal-screen.md sections 1, 5 and 7; points 21 to 23).
//
//   ONLY WHAT WAS TOLD. A row is there because its step has an answer, a
//   mark because it was given, a third because it says something. Nothing
//   says what is missing: no empty row, no dash, no "untitled".
//
//   EVERY WORD IS THE ENTRY'S OWN, its date, its writer, or one of the
//   journal's labels. Nothing is composed here.
//
//   THE ORDER IS THE JOURNEY'S (pages-journey.ts `journeyOf`): the whole of
//   it, each thing told, then the words; the thirds stand after the whole
//   smoke's answers, in the order they are smoked.
//
//   EACH ASPECT CAN BE HIGHLIGHTED (jwize 2026-12-24: "You can highlight each
//   aspect in the top viewport"). What a third tells of its flavour, its
//   strength, its draw and its burn is a line each, read after the third's
//   own heading: a step of that third (`part`), shown under its own word on
//   the cigar as that third left it. Opened to the whole surface, a third is
//   one step, with all it tells.
//
// What ends an entry depends on whose it is, and that is data
// (screen-rules.json `endings`).
//
// Pure.

import { journeyWord, type JourneyStep } from '../pages-journey.js'
import RULES from './screen-rules.json'
import type { CigarShape } from './cigar-box.js'
import { strengthStroke, thirdBlocks, thirdRowKey, type ScreenThird, type ThirdBlock } from './screen-thirds.js'
import type { ScreenTimeline, ScreenToldAt } from './screen-timeline.js'

/** A step of the entry: the journey's own, or a third. The close-up's steps (pages-close.ts `CloseStep`) are these too. */
export interface ScreenStep extends Omit<JourneyStep, 'kind'> {
  readonly kind: JourneyStep['kind'] | 'third'
  /** A third: how far the smoke has burned by it, 0 to 1. */
  readonly at?: number
  /** Under its line while it is read, on the entry being written: its rulers. */
  readonly under?: readonly HTMLElement[]
  /** A press on its line while it is the one read, on the entry being written. */
  press?(): void
}

/** The marks an entry was given (journal-pages.ts `PagesKept['marks']` is one). */
export interface ScreenMarks {
  /** The most a mark may be. */
  readonly of: number
  readonly rows: readonly { readonly called: string; readonly mark: number; readonly said?: string }[]
}

export type ScreenWhose = 'writing' | 'own' | 'other' | 'waiting'

/** Everything the screen draws from. */
export interface ScreenEntry {
  /** Its steps, in the order they are read. */
  readonly steps: readonly ScreenStep[]
  /** When, as it is said; '' where that is not known. */
  readonly date?: string
  /** Who wrote it, on somebody else's. */
  readonly by?: string
  readonly whose?: ScreenWhose
  readonly marks?: ScreenMarks | null
  readonly thirds?: readonly ScreenThird[]
  /** The photographs it holds, by what the caller knows them as. */
  readonly pictures?: readonly string[]
  /** The whole smoke's videos and voice notes, the same way. */
  readonly clips?: readonly string[]
  /** Where it is among the entries. */
  readonly count?: { readonly at: number; readonly of: number }
  /** The cigar as it lies. */
  readonly shape: CigarShape
  /** Somebody else's whose words are not here yet (`late`), or never came (`lost`). */
  readonly waits?: 'late' | 'lost'
  /** The reader has an entry of this same cigar. */
  readonly mine?: boolean
  /** The language it is written in, for hyphens and for hands that are never slanted. */
  readonly language?: string
  /**
   * The smoke's timeline (screen-timeline.ts): its points, each of which is
   * also one of `thirds` by its id, and what it tells at a place. With one
   * that has a point, or on the entry being written, the rail lies where the
   * key lay. Without it the screen is as it was before there was a timeline.
   * Everything else here stays the WHOLE SMOKE's, whatever place is in view.
   */
  readonly timeline?: ScreenTimeline
}

/** One answer line as it is shown. */
export interface ToldRow {
  readonly key: string
  readonly kind: 'thing' | 'marks'
  readonly name: string
  readonly title: string
  readonly answers: readonly string[]
  /** Each answer has a place for its picture. */
  readonly pictured: boolean
  readonly step: ScreenStep
}

/** A step as it is read: what the viewport is to show for it. */
export interface ReadStep {
  readonly key: string
  readonly kind: ScreenStep['kind']
  readonly name: string
  /** The word it shows under on what stands in the viewport; '' for the whole of it. */
  readonly word: string
  /** A third: which one. Null for any other step. */
  readonly third: string | null
  /** A third: how far the smoke had burned by it, 0 to 1. */
  readonly at: number | null
  /** It has a line on the page, which a highlight marks: a thing told, the marks, a third, one thing a third tells. */
  readonly line: boolean
  /** One thing a third tells: the third's own step, which it is part of. Null for a step that stands for itself. */
  readonly part: string | null
  /** Its answers have pictures, which lie by the whole cigar while it is highlighted. */
  readonly pictured: boolean
}

export interface ScreenTold {
  /** The cigar's name; '' where the entry gives none. */
  readonly name: string
  readonly date: string
  readonly by: string
  readonly whose: ScreenWhose
  /** The whole smoke's answers. */
  readonly rows: readonly ToldRow[]
  readonly marks: ScreenMarks | null
  readonly thirds: readonly ThirdBlock[]
  /** The strength stroke, foot to head; null where it is not drawn. */
  readonly stroke: readonly (number | null)[] | null
  /** The person's own words, a paragraph each. */
  readonly words: readonly string[]
  readonly pictures: readonly string[]
  readonly clips: readonly string[]
  /** Told so little that it is one block: three answers or fewer and hardly a word. */
  readonly bare: boolean
  /** The one sentence where something is owed: nothing told, words late, words lost. '' otherwise. */
  readonly notice: '' | 'invite' | 'nothing' | 'late' | 'lost'
  /** What the end offers, as acts. */
  readonly endings: readonly string[]
  /** The steps, in the order they are read. */
  readonly steps: readonly ReadStep[]
  readonly count: { readonly at: number; readonly of: number } | null
}

/** One of the whole smoke's lines as it stands at a place of the smoke. */
export interface RowAt {
  readonly key: string
  /** Its answers as they stood then; none for a thing nothing had told yet (its title keeps its place). */
  readonly answers: readonly string[]
  /** The point in view changed it. */
  readonly changed: boolean
  /** The point whose answer stands; null, the whole smoke's own. */
  readonly from: string | null
}

/**
 * A line of the whole smoke at a place: `at` is what the entry tells there
 * (null: no place is in view, and the line is the whole smoke's). The line is
 * found by the thing it is of, else by the word it shows under. Marks have no
 * place on the timeline.
 */
export function rowAt(row: ToldRow, at: ScreenToldAt | null): RowAt {
  if (!at || row.kind !== 'thing') return { key: row.key, answers: row.answers, changed: false, from: null }
  const word = [row.name, row.step.word].find(one => at.answers.has(one) || at.since.has(one) || at.changed.has(one)) ?? row.name
  return { key: row.key, answers: at.answers.get(word) ?? row.answers, changed: at.changed.has(word), from: at.since.get(word) ?? null }
}

/** The whole smoke's lines at a place: the same lines, in the same order, whatever the place. */
export const rowsAt = (rows: readonly ToldRow[], at: ScreenToldAt | null): RowAt[] => rows.map(row => rowAt(row, at))

const paragraphs = (text: string): string[] => text.split(/\n\s*\n/).map(one => one.trim()).filter(Boolean)

const NO_STEP = { name: '', word: '', third: null, at: null, line: false, part: null, pictured: false } as const

/** What is shown of an entry. */
export function screenTold(entry: ScreenEntry): ScreenTold {
  const whose = entry.whose ?? 'own'
  const steps = entry.steps
  const name = steps.find(step => step.kind === 'whole')?.text.trim() ?? ''
  const marks = entry.marks?.rows.length ? { of: entry.marks.of, rows: entry.marks.rows.filter(row => row.mark > 0) } : null
  const rows = steps.flatMap((step): ToldRow[] => {
    if (step.kind === 'thing' && step.answers.length) return [{ key: step.key, kind: 'thing', name: step.name, title: step.part, answers: [...step.answers], pictured: RULES.pictured.includes(step.name), step }]
    if (step.kind === 'marks' && marks?.rows.length) return [{ key: step.key, kind: 'marks', name: step.name, title: '', answers: [], pictured: false, step }]
    return []
  })
  const thirds = thirdBlocks(entry.thirds)
  const told = steps.find(step => step.kind === 'words')
  const words = paragraphs(told?.text ?? '')
  // One that waits for its owner shows no picture and plays nothing (D-52).
  const shown = whose !== 'waiting'
  const pictures = shown ? [...(entry.pictures ?? [])] : []
  const clips = shown ? [...(entry.clips ?? entry.thirds?.find(one => one.third === null)?.clips ?? [])] : []
  const blocks = shown ? thirds : thirds.map(one => ({ ...one, clips: [] }))
  const letters = words.join(' ').length
  const nothing = !name && !rows.length && !blocks.length && !words.length && !pictures.length && !clips.length
  const bare = !nothing && rows.length <= RULES.bare.answers && !blocks.length && !marks && !pictures.length && !clips.length
    && words.length <= 1 && letters <= RULES.bare.letters
  const notice = entry.waits ?? (nothing ? (whose === 'writing' || whose === 'own' ? 'invite' : 'nothing') : '')

  // The thirds are read after the whole smoke's answers, before its marks and its words.
  const given = steps.some(step => step.kind === 'third')
  const before = steps.findIndex(step => step.kind === 'marks' || step.kind === 'words')
  const thirdSteps: ScreenStep[] = given ? [] : blocks.map(one => ({ key: one.key, kind: 'third', name: one.third, word: RULES.third.word, part: '', answers: [], text: '', ...(one.at === null ? {} : { at: one.at }) }))
  const ordered = [...steps.slice(0, before < 0 ? steps.length : before), ...thirdSteps, ...(before < 0 ? [] : steps.slice(before))]
  const read = ordered
    .filter(step => step.kind === 'whole' || step.kind === 'words' ? step.kind === 'whole' || words.length || pictures.length || clips.length
      : step.kind === 'third' ? blocks.some(one => one.key === step.key || one.third === step.name)
        : rows.some(row => row.key === step.key))
    .flatMap((step): ReadStep[] => {
      const block = step.kind === 'third' ? blocks.find(one => one.key === step.key || one.third === step.name)! : null
      const one: ReadStep = {
        key: block ? block.key : step.key, kind: step.kind, name: step.name, word: step.word,
        third: block ? block.third : null, at: step.at ?? block?.at ?? null,
        line: step.kind !== 'whole' && step.kind !== 'words', part: null,
        pictured: step.kind === 'thing' && RULES.pictured.includes(step.name),
      }
      if (!block) return [one]
      // Each thing the third tells is a line of its own after the heading, in the order it is set: what is pictured first.
      const rows = [...block.rows.filter(row => row.pictured), ...block.rows.filter(row => !row.pictured)]
      const seen = new Set<string>()
      return [one, ...rows.flatMap((row): ReadStep[] => {
        const key = thirdRowKey(block, row)
        if (seen.has(key)) return []
        seen.add(key)
        return [{ key, kind: 'third', name: row.name, word: journeyWord(row.name), third: block.third, at: one.at, line: true, part: block.key, pictured: false }]
      })]
    })
  // Pictures or clips with no words of its own are still the end of the reading.
  if ((pictures.length || clips.length) && !read.some(step => step.kind === 'words')) read.push({ key: 'words', kind: 'words', ...NO_STEP })
  if (!read.some(step => step.kind === 'whole')) read.unshift({ key: 'whole', kind: 'whole', ...NO_STEP })

  const endings = entry.waits === 'lost' ? ['again'] : entry.waits === 'late' ? []
    : [...((RULES.endings as Record<string, readonly string[]>)[whose] ?? []), ...(entry.mine ? ['mine'] : [])]
  return {
    name, date: entry.date ?? '', by: whose === 'other' ? entry.by ?? '' : '', whose,
    rows, marks, thirds: blocks, stroke: strengthStroke(blocks), words, pictures, clips, bare, notice, endings, steps: read,
    count: entry.count && entry.count.of > 0 && entry.count.at > 0 ? entry.count : null,
  }
}

/** Every word and mark the screen shows of an entry that is the entry's own: for proving nothing else is shown. */
export function toldWords(told: ScreenTold): string[] {
  return [
    told.name, told.date, told.by,
    ...told.rows.flatMap(row => [row.title, ...row.answers]),
    ...(told.marks?.rows.flatMap(row => [row.called, row.said ?? '']) ?? []),
    ...told.thirds.flatMap(one => [...one.rows.flatMap(row => [row.title, ...row.answers]), ...one.words]),
    ...told.words,
  ].filter(Boolean)
}
