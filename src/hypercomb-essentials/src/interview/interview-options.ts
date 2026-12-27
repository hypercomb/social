// interview/interview-options.ts
//
// WHAT AN APP'S CHAT CAN DO, AND WHAT WAS SAID ABOUT IT. Pure, and nobody's:
// the app hands in its options, its fields and its words
// (documentation/interview.md).
//
//   commonOptions   the few an app's chat opens with; the rest are behind
//                   "List all options", one to a line
//   optionSaid      the option typed words name, with no model to read them
//   interviewTold   what a model is told: which options and fields there are,
//                   and to answer as JSON only
//   interviewHeard  what its answer may do: name an option there is, fill
//                   fields there are, and nothing else

/** One thing an app's chat can do. */
export interface InterviewOption {
  readonly name: string
  /** The line that is pressed. */
  readonly label: string
  /** Other ways it may be typed. */
  readonly ways?: readonly string[]
  /** One of the few the chat opens with. */
  readonly common?: boolean
  /** What it is for, told to a model where the label alone does not say it. */
  readonly means?: string
}

/** One thing an app asks for. */
export interface InterviewField {
  readonly name: string
  /** What it is, told to a model where the name alone does not say it. */
  readonly means?: string
  /** It may be answered with several. */
  readonly many?: boolean
  /** The most characters an answer keeps. */
  readonly most?: number
}

/** How many an app's chat opens with. */
export const COMMON_OPTIONS = 5

/** The few the chat opens with, in the app's own order. */
export const commonOptions = <Option extends InterviewOption>(options: readonly Option[], most = COMMON_OPTIONS): Option[] =>
  options.filter(one => one.common).slice(0, most)

/** Letters that are not a plain letter with an accent, as people type them who
 *  have no key for them. Turkish's dotless i is among them, for its capital is
 *  the same letter as everyone's. */
const PLAIN: Readonly<Record<string, string>> = { ı: 'i', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ß: 'ss', æ: 'ae', œ: 'oe' }

/** Words as they are compared: no accents, no capitals, no punctuation, one
 *  space. A full stop stays only inside a word, as in an address. A vowel sign
 *  is part of its word, for two words of Hindi may differ by nothing else;
 *  Arabic's marks are accents, which few people type. */
export const foldWords = (text: string): string =>
  text.normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\ufe00-\ufe0f]/g, '').toLowerCase()
    .replace(/[ıøłđðþßæœ]/g, one => PLAIN[one]!).replace(/(?:[^\p{L}\p{M}\p{N}@.+]|\.(?![\p{L}\p{M}\p{N}]))+/gu, ' ').trim()

/** Whether two things say the same. What has no words in it, an emoji say, is compared as it stands. */
export const sameWords = (one: string, other: string): boolean => {
  const words = foldWords(one)
  return words === foldWords(other) && (!!words || one.trim() === other.trim())
}

export interface OptionSaid<Option extends InterviewOption> {
  readonly option: Option
  /** What was said after naming it, as it was typed. */
  readonly rest: string
}

/** The option typed words name: they are its label or one of its ways, or they
 *  open with one. The longest wins, so "change group" is never "change". */
export function optionSaid<Option extends InterviewOption>(text: string, options: readonly Option[]): OptionSaid<Option> | null {
  const named = options.flatMap(option => [option.label, ...(option.ways ?? [])].map(way => ({ option, said: foldWords(way) }))).filter(one => one.said)
  const longest = Math.max(0, ...named.map(one => one.said.length))
  const words = text.trim().split(/\s+/)
  // How many words open with each thing that could be a name; past the longest name there are none, however long the story.
  const opens = new Map<string, number>()
  let opening = ''
  for (let count = 1; count <= words.length; count++) {
    opening = `${opening} ${foldWords(words[count - 1]!)}`.trim()
    if (opening.length > longest) break
    opens.set(opening, count)
  }
  let best: { option: Option; count: number } | null = null
  for (const { option, said } of named) {
    const count = opens.get(said) ?? 0
    if (count > (best?.count ?? 0)) best = { option, count }
  }
  return best && { option: best.option, rest: words.slice(best.count).join(' ').replace(/^[\s:,.–-]+/, '') }
}

/** What an app asks a model to read. */
export interface InterviewAsk {
  /** Who it is speaking for, in a sentence: "You help someone with the business cards they keep." */
  readonly about: string
  readonly options?: readonly InterviewOption[]
  readonly fields?: readonly InterviewField[]
}

/** The most an answer keeps where a field does not say. */
const FIELD_MOST = 300

export function interviewTold({ about, options = [], fields = [] }: InterviewAsk): string {
  const line = (one: { name: string; means?: string }, or = ''): string => `- ${one.name}${one.means || or ? `: ${one.means || or}` : ''}`
  return [
    about,
    ...(options.length ? ['What can be done here:', ...options.map(one => line(one, one.label))] : []),
    ...(fields.length ? ['What may be said:', ...fields.map(one => line(one) + (one.many ? ' (a list)' : ''))] : []),
    'Read what they say and take from it only what they said. Never invent an answer.',
    'Answer with one JSON object and nothing else:',
    `{${[
      ...(options.length ? ['"option": "<one name from what can be done, or empty>"'] : []),
      ...(fields.length ? ['"said": {"<name, exactly as listed>": "what they said"}'] : []),
    ].join(', ')}}`,
  ].join('\n')
}

export interface InterviewHeard {
  /** An option there is, by name; empty where none was named. */
  readonly option: string
  /** Only fields there are, and only words. */
  readonly said: Readonly<Record<string, readonly string[]>>
}

/** The JSON object an answer holds, or null. */
export function answerObject(answer: string): Record<string, unknown> | null {
  const from = answer.indexOf('{'), to = answer.lastIndexOf('}')
  if (from < 0 || to <= from) return null
  try {
    const doc: unknown = JSON.parse(answer.slice(from, to + 1))
    return doc && typeof doc === 'object' && !Array.isArray(doc) ? doc as Record<string, unknown> : null
  } catch { return null }
}

/** Plain words on one line, and no more of them than is kept. */
export const plainWords = (value: unknown, most: number): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, most) : ''

/** What a model's answer may do: name an option there is and fill fields there
 *  are, as words. Null where it did not answer as asked. */
export function interviewHeard(answer: string, { options = [], fields = [] }: Pick<InterviewAsk, 'options' | 'fields'>): InterviewHeard | null {
  const doc = answerObject(answer)
  if (!doc) return null
  const told = plainWords(doc['option'], 80)
  const given = doc['said'] && typeof doc['said'] === 'object' && !Array.isArray(doc['said']) ? doc['said'] as Record<string, unknown> : {}
  const said: Record<string, readonly string[]> = {}
  for (const field of fields) {
    if (!Object.hasOwn(given, field.name)) continue
    const value = given[field.name]
    const words = (Array.isArray(value) ? value : [value]).map(one => plainWords(one, field.most ?? FIELD_MOST)).filter(Boolean)
    if (words.length) said[field.name] = field.many ? words.slice(0, 40) : words.slice(0, 1)
  }
  return { option: options.find(one => one.name === told)?.name ?? '', said }
}
