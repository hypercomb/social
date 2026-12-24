// revolucionstyle.com/decor/scene/pages/pages-journey.ts
//
// THE CLOSE-UP'S STEPS (D-57), worked out with no page in sight: the whole
// cigar with the entry's name, then one thing told after another as a smoke is
// told, from the leaf to the last ash, then the person's own words over the
// whole cigar again. Only what was told is a step. The order is data
// (pages-journey.json; `*`: whatever it does not name), and so is the word a
// thing shows under on what stands there where that is not its own.
//
// Pure.

import JOURNEY from './pages-journey.json'
import type { PageLine } from './pages-model.js'

export interface JourneyStep {
  readonly key: string
  readonly kind: 'whole' | 'thing' | 'marks' | 'words'
  /** The thing whose line it is; '' for the whole of it. */
  readonly name: string
  /** The word it shows under on what stands there; '' for the whole of it. */
  readonly word: string
  /** What its line says: the title as the page writes it, and the answers. */
  readonly part: string
  readonly answers: readonly string[]
  /** The entry's name, or the person's own words. */
  readonly text: string
}

const ORDER: readonly string[] = JOURNEY.order
const SHOWS: Readonly<Record<string, string>> = JOURNEY.shows
const REST = ORDER.indexOf('*')

/** The word a thing shows under on what stands over the pages. */
export const journeyWord = (name: string): string => SHOWS[name] ?? name

const placeOf = (name: string): number => { const at = ORDER.indexOf(name); return at < 0 ? REST : at }

/**
 * The steps of an entry. `marks`: the thing its marks are set by, where it has
 * any; `pictures`: it has some, shown with the words.
 */
export function journeyOf(lines: readonly PageLine[], has: { readonly marks?: string; readonly pictures?: boolean } = {}): JourneyStep[] {
  const step = (kind: JourneyStep['kind'], more: Partial<JourneyStep> = {}): JourneyStep =>
    ({ key: more.name || kind, kind, name: '', word: more.name ? journeyWord(more.name) : '', part: '', answers: [], text: '', ...more })
  const things = new Map<string, JourneyStep>()
  for (const line of lines) {
    if (line.kind !== 'part' || !line.answers.length) continue
    const before = things.get(line.name)?.answers ?? []
    things.set(line.name, step('thing', { name: line.name, part: line.part, answers: [...before, ...line.answers.filter(one => !before.includes(one))] }))
  }
  if (has.marks) things.set(has.marks, step('marks', { name: has.marks }))
  const words = lines.flatMap(line => line.kind === 'prose' ? [line.text] : []).join('\n\n')
  return [
    step('whole', { text: lines.find(line => line.kind === 'name')?.text ?? '' }),
    // As they were told where the order says nothing of two of them.
    ...[...things.values()].map((one, at) => ({ one, at })).sort((a, b) => placeOf(a.one.name) - placeOf(b.one.name) || a.at - b.at).map(({ one }) => one),
    ...(words || has.pictures ? [step('words', { text: words })] : []),
  ]
}
