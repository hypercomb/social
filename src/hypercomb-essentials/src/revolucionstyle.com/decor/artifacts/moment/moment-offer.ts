// revolucionstyle.com/decor/artifacts/moment/moment-offer.ts
//
// WHAT THE MOMENT OFFERS A PAGE, AND WHAT IT READS BACK.
//
// THE WORDS ARE THE EXPERIENCE PACKAGE'S (W1-13, experience/moment-words.ts):
// forty-one words in six families, a starter list in the CT6 format, each
// labelled through the catalogs by its id. Nothing here names one of them.
//
// THE ANSWERS (`choices`) are that list joined with what other people
// offered for the word `moment` (journal/choices/shared-choices.ts, the
// choices reader): every starter word first, in the list's order, each with
// its family's label as the heading it is dealt under; then the words others
// offered, the most-said first, under the heading for answers others offered.
// The hosts are asked with a short wait, and a host that does not answer in
// time adds nothing; where nothing can be asked at all (no hosts, no
// network, a spec) the starter words alone are offered. The live reads are
// brought only when the drawer is first opened, never at load.
//
// WHAT IS READ BACK is the entry's `moment` values as the draft keeps them
// (CT6: a starter word's id, anything else the words as typed). They are
// read in the list's order, family by family, each once however it was
// stored, and the words of no family after them in the order they were
// told; each is said in the hive's language as it reads in running text
// (`momentPicks`). From those the sentence is composed (moment-sentence.ts)
// and the families' cards are written (`momentFamilies`).
//
// A starter word may come back as the page wrote it: its label in the
// hive's language (`Hora dorada`), where a draft is fed from the page's
// `Moment:` line. Such words are read as the starter word they name in
// that language, so they land on their family's tab and in their place in
// the sentence, not after the drinks as words of no family.
//
// HOW A WORD READS IN RUNNING TEXT. A starter word's catalog label is written
// as a heading is (`Golden hour`); in the middle of a sentence its first
// letter is the language's small letter (`golden hour`), as the site writes
// it, except in a language whose nouns keep their capital (German). A word
// someone typed is kept exactly as they typed it.

import type { DecorAspect, DecorChoice, DecorValue } from '../../kit/decor.js'
import { joinChoices, readSharedChoices, toDecorChoices, type SharedChoices } from '../../../journal/choices/shared-choices.js'
import { foldValue, type ValueId } from '../../../cigar/cigar-words.js'
import { choiceLabelKey, valueKey } from '../../../journal/choices/choice-list.js'
import type { FeedDeps } from '../../../../sharing/need-feeds.js'
import { MOMENT_STARTER, MOMENT_WORD, momentGroups, readMoment } from '../../../experience/moment-words.js'
import { composeMoment, momentGrammar, type MomentGrammar, type MomentPick, type MomentSentence } from './moment-sentence.js'
import { MOMENT_KEYS, momentEnglish, momentLocale, momentWord, type MomentSay } from './moment-words.js'

export { MOMENT_WORD }

/** How long the hosts are waited for when the drawer opens, at the most. A
 *  host that has not answered by then adds nothing to this opening. */
export const MOMENT_HOSTS_WAIT_MS = 2_500

/** Languages whose nouns keep their capital in running text. */
const KEEPS_CAPITALS: ReadonlySet<string> = new Set(['de'])

/** The base of a locale tag: `pt-BR` is `pt`. */
const baseOf = (locale: string): string => locale.trim().toLowerCase().split(/[-_]/)[0] ?? 'en'

/** A heading's words as they read in running text, in a language. */
export function runningWord(label: string, locale = 'en'): string {
  const text = label.trim()
  if (!text || KEEPS_CAPITALS.has(baseOf(locale))) return text
  const first = String.fromCodePoint(text.codePointAt(0)!)
  let lower = first
  try { lower = first.toLocaleLowerCase(locale) } catch { lower = first.toLowerCase() }
  return lower + text.slice(first.length)
}

/** A starter word's label in the hive's language: its catalog word, else
 *  its id spelled out. */
const labelOf = (id: ValueId, say: MomentSay): string => {
  const key = choiceLabelKey(MOMENT_WORD, id)
  const said = say(key)
  return said && said !== key ? said : id.replace(/-/g, ' ')
}

/** One told value, read: a starter word (its id and family) or words typed. */
interface Told { readonly id?: ValueId; readonly group?: ValueId; readonly text?: string }

/** The starter words by their labels in a language, folded as values are
 *  compared (CT6): what a word the page wrote in that language is read as. */
function labelled(say: MomentSay): Map<string, { readonly id: ValueId; readonly group?: ValueId }> {
  const out = new Map<string, { readonly id: ValueId; readonly group?: ValueId }>()
  for (const value of MOMENT_STARTER.values) {
    const key = choiceLabelKey(MOMENT_WORD, value.id)
    const said = say(key)
    const fold = said && said !== key ? foldValue(said) : ''
    if (fold && !out.has(fold)) out.set(fold, value.group !== undefined ? { id: value.id, group: value.group } : { id: value.id })
  }
  return out
}

/** The entry's values, read once each: the starter words in the list's
 *  order, then the words of no family in the order told. A word written as a
 *  starter word's label in the hive's language is that starter word. */
function toldOf(values: readonly DecorValue[], say: MomentSay = momentWord): Told[] {
  const seen = new Set<string>()
  const starters = new Map<ValueId, Told>()
  const others: Told[] = []
  let byLabel: ReturnType<typeof labelled> | null = null
  for (const value of values) {
    if (typeof value !== 'string') continue
    const read = readMoment(value)
    if (!read) continue
    if ('id' in read) {
      if (starters.has(read.id)) continue
      starters.set(read.id, read.group !== undefined ? { id: read.id, group: read.group } : { id: read.id })
      continue
    }
    const named = (byLabel ??= labelled(say)).get(foldValue(read.text))
    if (named) {
      if (!starters.has(named.id)) starters.set(named.id, named)
      continue
    }
    const key = valueKey(MOMENT_STARTER, value)
    if (!key || seen.has(key)) continue
    seen.add(key)
    others.push({ text: read.text.trim() })
  }
  const ordered = MOMENT_STARTER.values.map(value => starters.get(value.id)).filter((told): told is Told => !!told)
  return [...ordered, ...others]
}

/** The words of a moment as the sentence takes them, in the hive's
 *  language (or the one handed in). */
export function momentPicks(values: readonly DecorValue[], say: MomentSay = momentWord, locale = momentLocale()): MomentPick[] {
  return toldOf(values, say).map(told => told.id !== undefined
    ? { word: runningWord(labelOf(told.id, say), locale), ...(told.group !== undefined ? { group: told.group } : {}) }
    : { word: told.text ?? '' })
}

/** The sentence the entry's moment composes, in the hive's language. */
export function momentSentence(values: readonly DecorValue[], say: MomentSay = momentWord, locale = momentLocale()): MomentSentence {
  return composeMoment(momentPicks(values, say, locale), momentGrammar(say, locale))
}

/** One family of the moment as its card shows it: its heading, and the
 *  words told in it, as a list in the language's own commas. */
export interface MomentFamily {
  readonly id: string
  readonly label: string
  readonly words: readonly string[]
  /** The words written as one list (`a, b, c`), empty when none was told. */
  readonly said: string
}

/** A list of words in the language's commas, without its "and". */
const commaList = (words: readonly string[], grammar: MomentGrammar): string =>
  words.reduce((list, next) => (list
    ? grammar.list.replace(/\{(list|next)\}/g, (_whole, part: string) => (part === 'list' ? list : next))
    : next), '')

/** Words joined as a list in a language's commas, without its "and": what
 *  a tab writes its family's words as. */
export function momentListOf(say: MomentSay = momentWord, locale = momentLocale()): (words: readonly string[]) => string {
  const grammar = momentGrammar(say, locale)
  return words => commaList(words, grammar)
}

/** The six families, in the list's order, each with the words told in it. */
export function momentFamilies(values: readonly DecorValue[], say: MomentSay = momentWord, locale = momentLocale()): MomentFamily[] {
  const picks = momentPicks(values, say, locale)
  const grammar = momentGrammar(say, locale)
  return momentGroups().map(group => {
    const words = picks.filter(pick => pick.group === group.id).map(pick => pick.word)
    const said = say(group.labelKey)
    const label = said && said !== group.labelKey ? said : group.id.replace(/-/g, ' ')
    return { id: group.id, label, words, said: commaList(words, grammar) }
  })
}

// ── the answers ───────────────────────────────────────────────────────

/** The starter words alone, as the drawer deals them. */
export const momentStarterChoices = (say: MomentSay = momentWord): DecorChoice[] =>
  toDecorChoices(joinChoices(MOMENT_WORD, MOMENT_STARTER, []), say)

/** What the moment's answers are read with. Each left out is the hive's own. */
export interface MomentReads {
  /** The reads of what others offered; null where there are none. Left
   *  out, the hive's live reads, brought when first asked. */
  readonly deps?: () => FeedDeps | null | Promise<FeedDeps | null>
  readonly say?: MomentSay
  /** How long the hosts are waited for, in milliseconds. */
  readonly wait?: number
}

/** The hive's live reads of what others offered, brought when first asked. */
const liveDeps = async (): Promise<FeedDeps | null> =>
  (await import('../../../journal/choices/live-choices.js')).liveChoiceReadDeps()

/**
 * Every answer the drawer deals: the forty-one words under their families,
 * then what others offered. Never throws, and never waits much longer than
 * `wait` for a host: what the hosts that answered by then said is dealt.
 */
export async function momentChoices(reads: MomentReads = {}): Promise<DecorChoice[]> {
  const say = reads.say ?? momentWord
  const wait = typeof reads.wait === 'number' && reads.wait > 0 ? reads.wait : MOMENT_HOSTS_WAIT_MS
  const starter = (): DecorChoice[] => momentStarterChoices(say)
  let deps: FeedDeps | null = null
  try { deps = await (reads.deps ?? liveDeps)() } catch { deps = null }
  if (!deps) return starter()
  // What the hosts that answered said so far: what a host that never answers
  // leaves when the wait is over.
  let heard: SharedChoices | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const late = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), wait + 500) })
    const ask = { word: MOMENT_WORD, starter: MOMENT_STARTER, onChange: (now: SharedChoices) => { heard = now } }
    const shared = await Promise.race([readSharedChoices(ask, deps, { deadlineMs: wait }), late]) ?? heard
    return shared ? toDecorChoices(shared, say) : starter()
  } catch {
    return starter()
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

// ── the aspect ────────────────────────────────────────────────────────

/** The moment's aspect: its answers, and the sentence a scene that asks for
 *  it can show (CT1 has no member for it yet; a scene that does not ask
 *  leaves everything as it was). */
export interface MomentAspect extends DecorAspect {
  choices(): Promise<DecorChoice[]>
  /** The sentence the entry's `moment` values compose, in the hive's language. */
  sentence(values: readonly DecorValue[]): MomentSentence
}

/** The aspect, reading what others offered as `reads` says. */
export function momentAspect(reads: MomentReads = {}): MomentAspect {
  return Object.freeze({
    part: momentEnglish(MOMENT_KEYS.part),
    partKey: MOMENT_KEYS.part,
    choices: (): Promise<DecorChoice[]> => momentChoices(reads),
    sentence: (values: readonly DecorValue[]): MomentSentence => momentSentence(values, reads.say ?? momentWord),
  })
}
