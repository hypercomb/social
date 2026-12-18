// revolucionstyle.com/decor/artifacts/moment/moment-sentence.ts
//
// THE SENTENCE A MOMENT WRITES ITSELF IN. Pure: no library, no page, no
// store. Handed the words a moment was told in, each with the family it
// belongs to, it composes the one sentence the Revolucion site composes for
// the same picks (scripts/intel-build-revolucion-site.ts, the experience
// page's composer, read as text and never run):
//
//   “Golden hour on the patio, crisp air coming in. Close friends, scotch
//    beside it — a conversation evening.”
//
// HOW IT IS PUT TOGETHER, as the site puts it together:
//
//   1. the time and the setting open it: "{time} on the {setting}", or the
//      setting alone, or the time alone;
//   2. the weather follows, after a comma: "{weather} coming in";
//   3. a new sentence names the company and the drinks, after a comma:
//      "{company}, {drinks} beside it", its first letter a capital;
//   4. the mood closes it, after a dash: "a {mood} evening";
//   5. its first letter is a capital, and it is quoted and stopped:
//      “….”
//
// Each family's words are joined as a list ("a, b and c", no comma before
// the last) in the order they are handed, which the caller makes the
// starter list's order (moment-offer.ts), as the site joins the lit words of
// each family in the order the page lists them. A word that belongs to no
// family the sentence knows (one the participant wrote themselves, one
// someone offered) is named last in the second sentence, after the drinks:
// the site has no such word, so it changes nothing the site would say.
//
// THE GRAMMAR IS WORDS (CT8). Every piece of glue above is a template under
// `journal.moment.sentence.*` (words/words.json), so a language puts the
// parts in its own order and with its own joins; a template that lost one
// of its {placeholders} is not used, and the English stands for it. How a
// word is cased in running text is the caller's (moment-offer.ts); the
// capital the sentence starts with is put here, in the sentence's language.
//
// The sentence is RUNS: the words that were picked, and the glue between
// them, so whoever shows it can set the words apart (the site sets them in
// bold; the card writes them in the moment's ink).

import { MOMENT_SENTENCE_KEYS, momentEnglish, type MomentSay } from './moment-words.js'

/**
 * Which family of the moment fills which part of the sentence: the ids of
 * the starter list's groups (experience/moment-starter.json). The sentence's
 * shape is the site's and names its parts; the list's data names the
 * families. A family not named here is told with the words of no family.
 */
export const MOMENT_SENTENCE_FAMILIES = Object.freeze({
  weather: 'weather',
  time: 'time',
  setting: 'setting',
  company: 'company',
  mood: 'mood',
  drinks: 'drinks',
} as const)

type Family = keyof typeof MOMENT_SENTENCE_FAMILIES

/** One word of the moment, as it reads in running text, and its family's
 *  id (none for a word of no family). */
export interface MomentPick {
  readonly word: string
  readonly group?: string
}

/** A stretch of the sentence: a word that was picked, or the glue. */
export interface MomentRun {
  readonly text: string
  readonly word: boolean
}

/** The sentence, composed. */
export interface MomentSentence {
  /** Every stretch, in order; together they are `text`. Empty when nothing
   *  was told. */
  readonly runs: readonly MomentRun[]
  /** The whole sentence, quoted and stopped. Empty when nothing was told. */
  readonly text: string
  /** How many words it was told in. */
  readonly count: number
}

/** The templates a sentence is composed with, and the language its first
 *  letter is made a capital in. */
export interface MomentGrammar {
  readonly locale: string
  readonly list: string
  readonly last: string
  readonly whenWhere: string
  readonly where: string
  readonly air: string
  readonly beside: string
  readonly mood: string
  readonly clause: string
  readonly then: string
  readonly dash: string
  readonly quote: string
}

type Template = Exclude<keyof MomentGrammar, 'locale'>

const TEMPLATES = Object.keys(MOMENT_SENTENCE_KEYS) as Template[]

/** The `{placeholders}` a template holds, each once, in plain order. */
const placeholdersOf = (text: string): string[] =>
  [...new Set([...text.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(m => m[1]!))].sort()

/** The grammar as the English of the fragment writes it: the site's. */
export const MOMENT_ENGLISH_GRAMMAR: MomentGrammar = Object.freeze({
  locale: 'en',
  ...Object.fromEntries(TEMPLATES.map(name => [name, momentEnglish(MOMENT_SENTENCE_KEYS[name])])) as Record<Template, string>,
})

/**
 * The grammar in a language: each template as `say` has it, where it keeps
 * every placeholder the English one has and adds none; the English one
 * where it does not, or where nobody has the key.
 */
export function momentGrammar(say: MomentSay, locale = 'en'): MomentGrammar {
  const out: Record<string, string> = { locale }
  for (const name of TEMPLATES) {
    const key = MOMENT_SENTENCE_KEYS[name]
    const english = MOMENT_ENGLISH_GRAMMAR[name]
    let said = ''
    try { said = say(key) } catch { said = '' }
    const sound = typeof said === 'string' && said !== key && said.trim().length > 0
      && placeholdersOf(said).join() === placeholdersOf(english).join()
    out[name] = sound ? said : english
  }
  return Object.freeze(out) as unknown as MomentGrammar
}

// ── runs ──────────────────────────────────────────────────────────────

type Runs = readonly MomentRun[]

const glue = (text: string): MomentRun => ({ text, word: false })

/** A template with its placeholders filled by runs. */
function fillRuns(template: string, parts: Readonly<Record<string, Runs>>): MomentRun[] {
  const out: MomentRun[] = []
  let from = 0
  for (const found of template.matchAll(/\{([A-Za-z0-9_]+)\}/g)) {
    if (found.index! > from) out.push(glue(template.slice(from, found.index)))
    out.push(...(parts[found[1]!] ?? []))
    from = found.index! + found[0].length
  }
  if (from < template.length) out.push(glue(template.slice(from)))
  return out
}

/** The first letter of the runs a capital, in the sentence's language, as
 *  the site's `cap` makes it: whatever the first letter is, word or glue. */
function capital(runs: Runs, locale: string): MomentRun[] {
  const out = [...runs]
  const at = out.findIndex(run => run.text.length > 0)
  if (at < 0) return out
  const run = out[at]!
  const first = String.fromCodePoint(run.text.codePointAt(0)!)
  let upper = first
  try { upper = first.toLocaleUpperCase(locale) } catch { upper = first.toUpperCase() }
  out[at] = { ...run, text: upper + run.text.slice(first.length) }
  return out
}

/** Words joined as a list: "a", "a and b", "a, b and c". */
function listOf(words: readonly Runs[], grammar: MomentGrammar): MomentRun[] {
  if (!words.length) return []
  let list: MomentRun[] = [...words[0]!]
  for (let i = 1; i < words.length; i++) {
    const template = i === words.length - 1 ? grammar.last : grammar.list
    list = fillRuns(template, i === words.length - 1 ? { list, last: words[i]! } : { list, next: words[i]! })
  }
  return list
}

/** Clauses joined as the site joins them: one after another, after a comma. */
function clausesOf(clauses: readonly Runs[], grammar: MomentGrammar): MomentRun[] {
  if (!clauses.length) return []
  let scene: MomentRun[] = [...clauses[0]!]
  for (let i = 1; i < clauses.length; i++) scene = fillRuns(grammar.clause, { scene, next: clauses[i]! })
  return scene
}

/** Glue next to glue made one stretch, and empty stretches dropped. */
function tidy(runs: Runs): MomentRun[] {
  const out: MomentRun[] = []
  for (const run of runs) {
    if (!run.text) continue
    const last = out[out.length - 1]
    if (last && !last.word && !run.word) out[out.length - 1] = glue(last.text + run.text)
    else out.push(run)
  }
  return out
}

/**
 * THE SENTENCE for these words, in this grammar (the site's English when
 * none is given). Pure: the same words always compose the same sentence.
 */
export function composeMoment(picks: readonly MomentPick[], grammar: MomentGrammar = MOMENT_ENGLISH_GRAMMAR): MomentSentence {
  const told = picks.filter(pick => typeof pick?.word === 'string' && pick.word.trim().length > 0)
  if (!told.length) return { runs: [], text: '', count: 0 }
  const familyOf = new Map<string, Family>(
    (Object.keys(MOMENT_SENTENCE_FAMILIES) as Family[]).map(family => [MOMENT_SENTENCE_FAMILIES[family], family]),
  )
  const words: Record<Family | 'others', Runs[]> = { weather: [], time: [], setting: [], company: [], mood: [], drinks: [], others: [] }
  for (const pick of told) {
    const family = pick.group !== undefined ? familyOf.get(pick.group) : undefined
    words[family ?? 'others'].push([{ text: pick.word.trim(), word: true }])
  }
  const join = (family: Family | 'others'): MomentRun[] => listOf(words[family], grammar)

  // 1, 2: the time and the setting, then the weather.
  const parts: Runs[] = []
  if (words.time.length || words.setting.length) {
    const open = words.setting.length
      ? (words.time.length ? fillRuns(grammar.whenWhere, { time: join('time'), setting: join('setting') }) : fillRuns(grammar.where, { setting: join('setting') }))
      : join('time')
    if (open.length) parts.push(open)
  }
  if (words.weather.length) parts.push(fillRuns(grammar.air, { weather: join('weather') }))
  let scene: MomentRun[] = clausesOf(parts, grammar)

  // 3: who was there, and what stood beside it (and the words of no family).
  const tail: Runs[] = []
  if (words.company.length) tail.push(join('company'))
  if (words.drinks.length) tail.push(fillRuns(grammar.beside, { drinks: join('drinks') }))
  if (words.others.length) tail.push(join('others'))
  if (tail.length) {
    const next = capital(clausesOf(tail, grammar), grammar.locale)
    scene = scene.length ? fillRuns(grammar.then, { scene, next }) : next
  }

  // 4: the mood.
  if (words.mood.length) {
    const mood = fillRuns(grammar.mood, { mood: join('mood') })
    scene = scene.length ? fillRuns(grammar.dash, { scene, mood }) : mood
  }

  // 5: a capital, the quotes and the stop.
  const runs = tidy(fillRuns(grammar.quote, { sentence: capital(scene, grammar.locale) }))
  return { runs, text: runs.map(run => run.text).join(''), count: told.length }
}
