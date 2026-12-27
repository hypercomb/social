// revolucionstyle.com/decor/scene/pages/screen/screen-points.ts
//
// AN ENTRY'S TIMELINE, MADE FOR THE JOURNAL SCREEN FROM ITS OWN WORDS: what
// whoever holds the screen hands it as `ScreenEntry.timeline` and as the
// points' blocks in `ScreenEntry.thirds`. Everything here is the timeline's
// own reading of the words (journal/timeline/smoke-points.ts,
// ../pages-told-at.ts), turned to what the screen shows:
//
//   THE TICKS are `pointsTold`: each point that has words under its heading
//   or a clip under its place, once, in the order smoked, and never more
//   than the timeline allows (`POINTS_MOST`).
//
//   WHAT A PLACE TELLS is `toldAt`, by the thing a line is of, with each
//   answer AS THE PAGE WRITES IT (the line under the heading of the point
//   whose answer stands). The lines the point in view changed are exactly
//   `toldAt().changed`, and a line's source is `since`.
//
//   A BLOCK FOR EACH POINT, with where it lies and its heading as written.
//
// Pure, but for the words `toldAt` asks the hive for.

import { JOURNAL_ENTRY_FIELDS } from '../../../../journal/entry/journal-document.js'
import type { ThirdClips } from '../../../../journal/thirds/page-thirds.js'
import { POINTS_MOST, pointsTold, pointsTotal } from '../../../../journal/timeline/smoke-points.js'
import { journeyWord } from '../pages-journey.js'
import type { PageLine, PagePart } from '../pages-model.js'
import { pagePoints, toldAt } from '../pages-told-at.js'
import { UNTOLD, type Told } from '../pages-told.js'
import type { ScreenThird } from './screen-thirds.js'
import type { ScreenTimeline, ScreenToldAt } from './screen-timeline.js'

const { minutes: MINUTES } = JOURNAL_ENTRY_FIELDS

/** What the timeline is made from: the entry's words and the room's things, as `toldAt` takes them. */
export interface TimelineFrom {
  readonly words: string
  readonly parts: readonly PagePart[]
  /** What the entry holds in its own fields. */
  readonly held?: Told
  /** It is the entry being written. */
  readonly writing?: boolean
  /** Its burn time in minutes where whoever holds it knows better than its words and fields do (a clock running); null, what they say. */
  readonly minutes?: number | null
  /** Its clips, by place. */
  readonly clips?: ThirdClips
}

/** The word an entry tells a thing under: its own, or the one it shows under (its burn time is told as its minutes). */
const toldUnder = (name: string, has: (word: string) => boolean): string => (has(name) ? name : journeyWord(name))

/**
 * An entry's timeline for the screen: its ticks, its burn time where one is
 * known, and what it tells at any place.
 */
export function screenTimeline(from: TimelineFrom): ScreenTimeline {
  const { words, parts, held = UNTOLD, writing = false, clips } = from
  const given = typeof from.minutes === 'number' && from.minutes > 0 ? from.minutes : null
  // The burn time the entry itself tells, where nobody says another.
  const said = toldAt(words, parts, held, writing, 0, given).told.get(MINUTES)?.at(-1)
  const minutes = given ?? (typeof said === 'number' && said > 0 ? said : null)
  const sections = pagePoints(words, parts, minutes, clips)
  /** Every thing some point tells. */
  const pointed = new Set(sections.flatMap(one => (one.point ? one.lines.flatMap(line => (line.kind === 'part' && line.answers.length ? [line.name] : [])) : [])))
  return {
    points: pointsTold(words, minutes, clips).slice(0, POINTS_MOST),
    minutes,
    total: pointsTotal(words, minutes),
    told(t: number): ScreenToldAt {
      const at = toldAt(words, parts, held, writing, t, minutes)
      const answers = new Map<string, string[]>()
      const since = new Map<string, string>()
      const changed = new Set<string>()
      for (const name of pointed) {
        const word = toldUnder(name, one => at.since.has(one) || at.told.has(one))
        const source = at.since.get(word)
        if (source === undefined) {
          // Only points tell it, and none has yet: its line keeps its place and shows no answer.
          if (!at.told.has(word)) answers.set(name, [])
          continue
        }
        since.set(name, source)
        if (at.changed.has(word)) changed.add(name)
        const lines = sections.find(one => one.point?.id === source)?.lines ?? []
        const written = lines.flatMap(line => (line.kind === 'part' && line.name === name ? line.answers : []))
        answers.set(name, [...new Set(written)])
      }
      return { answers, since, changed, inView: at.inView }
    },
  }
}

/**
 * The points an entry tells, each as a block for the screen (`thirds`): its
 * id, where a jump lands, where it lies, its heading as written, its lines,
 * and its clips where the caller knows them by place. The whole smoke's
 * lines are the entry's steps, and are not here.
 */
export function screenPointBlocks(from: Pick<TimelineFrom, 'words' | 'parts' | 'minutes' | 'clips'>, clipsOf?: (place: string) => readonly string[] | undefined): ScreenThird[] {
  return pagePoints(from.words, from.parts, from.minutes ?? null, from.clips).flatMap((one): ScreenThird[] => {
    const point = one.point
    if (!point) return []
    const clips = clipsOf?.(point.id)
    return [{ third: point.id, at: point.at, from: point.from, to: point.to, said: point.said, lines: one.lines, ...(clips?.length ? { clips } : {}) }]
  })
}

/**
 * A line for each thing ONLY points tell, with every answer they give, in
 * the order smoked: what the whole smoke says of it at rest (`toldAt` with no
 * place). Set after the whole smoke's own lines, each is a line of the list
 * from the first frame, so that at a place it shows what stood then, and no
 * line appears or goes when the place moves. Empty for an entry with no
 * point.
 */
export function pointOnlyLines(from: Pick<TimelineFrom, 'words' | 'parts' | 'minutes' | 'clips'>): PageLine[] {
  const [whole, ...points] = pagePoints(from.words, from.parts, from.minutes ?? null, from.clips)
  const own = new Set(whole!.lines.flatMap(line => (line.kind === 'part' && line.answers.length ? [line.name] : [])))
  const out = new Map<string, { part: string; answers: string[] }>()
  for (const one of points) {
    for (const line of one.lines) {
      if (line.kind !== 'part' || !line.answers.length || own.has(line.name)) continue
      const kept = out.get(line.name) ?? { part: line.part, answers: [] }
      for (const answer of line.answers) if (!kept.answers.includes(answer)) kept.answers.push(answer)
      out.set(line.name, kept)
    }
  }
  return [...out].map(([name, one]): PageLine => ({ kind: 'part', part: one.part, name, answers: one.answers }))
}
