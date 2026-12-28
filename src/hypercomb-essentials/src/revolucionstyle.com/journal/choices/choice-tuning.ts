// revolucionstyle.com/journal/choices/choice-tuning.ts
//
// AN ANSWER, FINE-TUNED (D-56, jwize 2026-12-24: "fine tuned to serve the type
// of burn when choosing the burns"). Some answers come in degrees of their own:
// a canoe caught early is not one that ran right down the side. Which answers
// do, and their stops from the least to the most, is choice-tuning.json: word ->
// answer -> stops. One stop is the answer itself, said plainly.
//
// AN ENTRY KEEPS BOTH: the answer, and after it the stop where it is not the
// plain one ("Burn: Canoed, Ran right down one side"). So whoever counts or
// looks for canoed burns finds it. Never more than one stop of an answer, and
// never a stop without its answer (`tunedWhole`).
//
// A STOP'S ID IS ITS ENGLISH NAME, FOLDED. A package from before stops writes
// under an entry whatever it holds that its words do not say, and looks for it
// by its id. An entry written in English says such an id already, so it reads
// there as two answers, both true; one written in another language shows the
// id under itself there, once.
//
// A stop is a value id like any other (`journal.choice.<word>.<id>` is its
// name) and is in no starter list: it is offered on the ruler under its answer,
// never as an answer beside it.
//
// Pure.

import TABLE from './choice-tuning.json'

const TUNING = TABLE as Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>

const rowsOf = (word: string): Readonly<Record<string, readonly string[]>> => (Object.hasOwn(TUNING, word) ? TUNING[word]! : {})

/** The answer a stored id is a stop of, itself for an answer that has stops; '' for any other. */
export function tunedAnswer(word: string, id: string): string {
  const rows = rowsOf(word)
  if (Object.hasOwn(rows, id)) return id
  return Object.keys(rows).find(answer => rows[answer]!.includes(id)) ?? ''
}

/** An answer's stops from the least to the most, and which of them `held` says now; null for an answer that has none. */
export function tuningOf(word: string, answer: string, held: readonly string[] = []): { readonly stops: readonly string[]; readonly at: number } | null {
  const rows = rowsOf(word)
  if (!Object.hasOwn(rows, answer)) return null
  const stops = rows[answer]!
  const said = stops.findIndex(stop => stop !== answer && held.includes(stop))
  return { stops, at: said >= 0 ? said : stops.indexOf(answer) }
}

/** What an entry says under a word, whole: a stop said by itself has its answer put before it. */
export function tunedWhole(word: string, said: readonly string[]): string[] {
  const out: string[] = []
  for (const one of said) {
    const answer = tunedAnswer(word, one)
    if (answer && answer !== one && !said.includes(answer) && !out.includes(answer)) out.push(answer)
    out.push(one)
  }
  return out
}

/** What an entry holds under a word once an answer stands at a stop: every
 *  other answer as it was, this one once, and its stop right after it. */
export function tunedTo(word: string, answer: string, stop: string, held: readonly string[]): string[] {
  const stops = rowsOf(word)[answer] ?? []
  const kept = held.filter(one => one === answer || !stops.includes(one))
  const at = kept.indexOf(answer)
  const after = stop !== answer && stops.includes(stop) ? [stop] : []
  return at < 0 ? [...kept, answer, ...after] : [...kept.slice(0, at + 1), ...after, ...kept.slice(at + 1)]
}
