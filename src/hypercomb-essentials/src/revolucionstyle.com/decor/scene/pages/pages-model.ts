// revolucionstyle.com/decor/scene/pages/pages-model.ts
//
// THE JOURNAL'S PAGES, WITH NO PAGE IN SIGHT (D-47). Pure: what the views at
// phone width (journal-pages.ts) work out from the entry's words.
//
//   pageLines       the words as they are set to be read: the cigar's name,
//                   each part with its answers, and the prose between them,
//                   in the order the participant wrote them
//   pageThirds      the same, by third, for an entry told in thirds: the whole
//                   smoke's lines first, then each third that has words or a
//                   clip, in the order they are smoked
//   interviewNext   the next thing the chat asks about: a part the page does
//                   not say yet and that was not passed over; told in thirds,
//                   the parts that change are asked of each third in turn
//   standing        which view stands, as it was left (both choices are sticky)
//   askedWords      what a model is asked, and what its answer may write:
//                   only parts the room has, only as words
//
// THE WORDS ARE THE ENTRY. Nothing here keeps a second copy of anything: a
// part is the line `Part: answer, answer` (kit/decor.ts `writeAspect`), read
// and written by the same rule everywhere, and a third is a heading line in
// the same words (journal/thirds/page-thirds.ts). An entry with no heading is
// read and written exactly as before there were thirds.

import {
  THIRDS, changesInThirds, isThird, partAnswers, partOpened, splitOf, thirdOfLine, thirdText,
  type Third, type ThirdClips,
} from '../../../journal/thirds/page-thirds.js'
import { editPoint, pointText } from '../../../journal/timeline/smoke-points.js'
import { writeAspect } from '../../kit/decor.js'

import { answerObject, plainWords, type InterviewOption } from '../../../../interview/interview-options.js'

const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

/** One line of the page, as it is set to be read. */
export type PageLine =
  | { readonly kind: 'name'; readonly text: string }
  | { readonly kind: 'part'; readonly part: string; readonly name: string; readonly answers: readonly string[] }
  | { readonly kind: 'prose'; readonly text: string }

/** A thing the room can add to the page, as the model needs it. */
export interface PagePart {
  /** The artifact's word. */
  readonly name: string
  /** What its line opens with; every way it may be said. */
  readonly ways: readonly string[]
  /** It names the cigar: the first line, not a part. */
  readonly names?: boolean
}

/** Words set to be read. `named`: their first line is the cigar's name unless it opens a part. */
function linesSet(words: string, parts: readonly PagePart[], named: boolean): PageLine[] {
  const out: PageLine[] = []
  const lines = words.split('\n')
  let prose: string[] = []
  const flush = (): void => {
    if (prose.length) out.push({ kind: 'prose', text: prose.join('\n') })
    prose = []
  }
  lines.forEach((line, index) => {
    const text = line.trim()
    if (!text) { flush(); return }
    // A third's heading stands by itself, and is never the cigar's name.
    if (thirdOfLine(text)) { flush(); out.push({ kind: 'prose', text }); return }
    const opened = partOpened(text, parts)
    if (opened) {
      flush()
      out.push({ kind: 'part', part: opened.said, name: opened.thing.name, answers: partAnswers(opened.rest) })
      return
    }
    if (named && index === 0) { out.push({ kind: 'name', text }); return }
    prose.push(text)
  })
  flush()
  return out
}

/** The words set to be read. The first line is the cigar's name unless it
 *  opens a part; prose lines run together until a blank line. */
export function pageLines(words: string, parts: readonly PagePart[]): PageLine[] {
  return linesSet(words, parts, true)
}

/** One third of an entry, set to be read; `third` null: the whole smoke. */
export interface PageThird {
  readonly third: Third
  readonly lines: PageLine[]
}

/**
 * The words set to be read, by third: the whole smoke's lines first (always
 * there, though it may hold none), then each third that has words under its
 * heading or a clip under its place (`clips`: the entry's own, by place), in
 * the order they are smoked. An entry told as one smoke is its whole smoke
 * and nothing after it, the very lines `pageLines` gives.
 */
export function pageThirds(words: string, parts: readonly PagePart[], clips?: ThirdClips): readonly PageThird[] {
  return [
    { third: null, lines: linesSet(thirdText(words, null), parts, true) },
    ...splitOf(words, clips).map(third => ({ third, lines: linesSet(thirdText(words, third), parts, false) })),
  ]
}

/** Whether the page already says a thing: its part has an answer, or, for
 *  the one that names the cigar, the first line does. With a `third`, whether
 *  that third says it; without, whether any of the page does. */
export function pageSays(words: string, thing: PagePart, parts: readonly PagePart[], third?: string): boolean {
  if (thing.names) return pageLines(words, parts).some(line => line.kind === 'name')
  const lines = third === undefined ? pageLines(words, parts) : linesSet(pointText(words, third), parts, false)
  return lines.some(line => line.kind === 'part' && line.name === thing.name && line.answers.length > 0)
}

// ── the interview ─────────────────────────────────────────────────────

/** An interview told in thirds. */
export interface InterviewThirds {
  /** The thirds told, in the order they are asked. */
  readonly thirds: readonly string[]
  /** What each third ends with, and the whole smoke after everything else (a
   *  video or a voice note): no line says it, so it is asked until passed. */
  readonly last?: PagePart
}

/** What the chat asks next, and of which third; null: of the whole smoke. */
export interface InterviewAsk {
  readonly thing: PagePart
  readonly third: Third
}

/** What a thing passed over is remembered by: its name for the whole smoke
 *  (as before thirds), and its third with it for a third. */
export const passedKey = (name: string, third: Third = null): string => (isThird(third) ? `${third}/${name}` : name)

const thirdsTold = (thirds: readonly string[] | InterviewThirds): InterviewThirds =>
  Array.isArray(thirds) ? { thirds: thirds as readonly string[] } : thirds as InterviewThirds

/** Everything an interview in thirds asks, in order: the room's things as
 *  they come, and where the first that changes from third to third stands,
 *  every such thing for the first third, then the second, then the final. */
function interviewOrder(parts: readonly PagePart[], told: InterviewThirds): InterviewAsk[] {
  const thirds = told.thirds.filter(isThird)
  const changing = parts.filter(thing => !thing.names && changesInThirds(thing.name))
  const out: InterviewAsk[] = []
  let asked = false
  for (const thing of parts) {
    if (!thirds.length || !changing.includes(thing)) { out.push({ thing, third: null }); continue }
    if (asked) continue
    asked = true
    for (const third of thirds) {
      for (const one of changing) out.push({ thing: one, third })
      if (told.last) out.push({ thing: told.last, third })
    }
  }
  if (told.last) out.push({ thing: told.last, third: null })
  return out
}

/** The next thing the chat asks about; null when the page says everything
 *  that was not passed over. Told in `thirds`, it says of which third: a
 *  thing that changes is asked of each, and passed over by `passedKey`. */
export function interviewNext(words: string, parts: readonly PagePart[], passed: ReadonlySet<string>): PagePart | null
export function interviewNext(words: string, parts: readonly PagePart[], passed: ReadonlySet<string>, thirds: readonly string[] | InterviewThirds): InterviewAsk | null
export function interviewNext(
  words: string, parts: readonly PagePart[], passed: ReadonlySet<string>, thirds?: readonly string[] | InterviewThirds,
): PagePart | InterviewAsk | null {
  if (thirds === undefined) return parts.find(thing => !passed.has(thing.name) && !pageSays(words, thing, parts)) ?? null
  return interviewOrder(parts, thirdsTold(thirds))
    .find(({ thing, third }) => !passed.has(passedKey(thing.name, third)) && !pageSays(words, thing, parts, third ?? undefined)) ?? null
}

/** What "On to the next third" passes over: every key a third is asked under. */
export const passedOver = (parts: readonly PagePart[], third: string, thirds: readonly string[] | InterviewThirds = THIRDS): string[] =>
  interviewOrder(parts, thirdsTold(thirds)).filter(ask => ask.third === third).map(ask => passedKey(ask.thing.name, third))

/** A part's line in one third: what it opens with and every answer it gives, as written. */
function saidIn(words: string, thing: PagePart, parts: readonly PagePart[], third: string): { readonly part: string; readonly answers: string[] } | null {
  const lines = linesSet(pointText(words, third), parts, false).flatMap(line => line.kind === 'part' && line.name === thing.name ? [line] : [])
  return lines.length ? { part: lines[0]!.part, answers: [...new Set(lines.flatMap(line => line.answers))] } : null
}

/** What the nearest third before this one says of a part ("Same as before"):
 *  its answers as written, a stop right after its answer, and what its line
 *  opens with. Null where no third before it says anything of the part. */
export function saidBefore(words: string, thing: PagePart, parts: readonly PagePart[], third: string): { readonly third: string; readonly part: string; readonly answers: readonly string[] } | null {
  for (let at = THIRDS.indexOf(third) - 1; at >= 0; at--) {
    const before = saidIn(words, thing, parts, THIRDS[at]!)
    if (before?.answers.length) return { third: THIRDS[at]!, ...before }
  }
  return null
}

/** The page with a part of one third saying what the third before it says:
 *  every answer, and the stop it stood at. As it was where none says it. */
export function sameAsBefore(words: string, thing: PagePart, parts: readonly PagePart[], third: string): string {
  const before = saidBefore(words, thing, parts, third)
  if (!before) return words
  const part = saidIn(words, thing, parts, third)?.part ?? before.part
  return editPoint(words, third, text => before.answers.reduce((now, answer) => writeAspect(now, part, answer, false), text), null)
}

// ── which view stands ─────────────────────────────────────────────────

/** How an entry is added. */
export const ADD_WAYS = Object.freeze(['chat', 'app'] as const)
/** Whose entries are swiped through; what waits is the owner's alone. */
export const PAGES_SHOWS = Object.freeze(['mine', 'all', 'waiting', 'following'] as const)
export type PagesAdd = typeof ADD_WAYS[number]
export type PagesShow = typeof PAGES_SHOWS[number]

export interface PagesStanding {
  readonly add: PagesAdd
  readonly show: PagesShow
}

/** How a journal nobody has left yet opens: on the chat, which says how it works; and on everyone's entries. */
export const PAGES_FIRST: PagesStanding = Object.freeze({ add: 'chat', show: 'all' })

const oneOf = <T extends string>(list: readonly T[], value: unknown, or: T): T =>
  (list as readonly unknown[]).includes(value) ? value as T : or

/** A standing read back from what was kept; anything unknown is as first opened. */
export function standingOf(kept: unknown): PagesStanding {
  const held = (kept && typeof kept === 'object' ? kept : {}) as Record<string, unknown>
  return { add: oneOf(ADD_WAYS, held['add'], PAGES_FIRST.add), show: oneOf(PAGES_SHOWS, held['show'], PAGES_FIRST.show) }
}

// ── the chat's model, where the participant has one ───────────────────

/** What the host's own small AI may explain. It has no other job, and says where real work is done. */
const HELP_FACTS = [
  'Facts you may use for "help". Where they do not answer it, say that you do not know:',
  '- Chat writes the page by questions; App writes the same page by choosing. Send gives it to the owner of this site.',
  '- What is sent is sealed. Only the owner reads it, and nobody else sees it unless the owner publishes it. It can be taken back.',
  '- To keep a copy, a person opens a hive of their own at hypercomb.io and follows this site. They can also have a host of their own.',
  '- You only help with this page. For anything else, and above all for building or changing things, say that they need an AI tool of their own, such as Claude Code or ChatGPT, and that its instructions are at /llms.txt on this site.',
] as const

/** What the pages are of: a cigar smoked, a life remembered, or a network of such lives, where nothing is written. */
export type PagesAbout = 'smoke' | 'life' | 'network'

/** What the AI on a network's front may explain. */
const NETWORK_FACTS = [
  'You are the guide on the front page of a network of celebrations of life. People come here to find somebody who has died, or to learn how this works. Be gentle and brief.',
  'Facts you may use. Where they do not answer it, say that you do not know:',
  '- The network is a list. Each celebration stands on its own site, kept by that person\'s family, and is opened from the list.',
  '- Anyone can add a memory or a message to a celebration, on its own site. Its family reads it first, and may publish it.',
  '- Nobody can add a celebration of their own here without a host (a domain) of their own and a key of their own to sign with. The steps are at /llms.txt on this site. From a hive of their own at hypercomb.io they then ask to be listed.',
  '- To find somebody, type their name.',
  'Answer with one JSON object and nothing else: {"help": "the answer, in one to three short sentences"}',
] as const

/** What a model is told: the parts there are, and to answer as JSON only.
 *  `asks`: what they could be asking the app to do instead. With `thirds` it
 *  may also answer by third, where the person told it so. `helps`: it may
 *  also answer a question about how this works, in `language`. */
export function askedWords(parts: readonly PagePart[], asks: readonly InterviewOption[] = [], thirds?: readonly string[], about: PagesAbout = 'smoke', helps = false, language = 'en'): string {
  if (about === 'network') return [...NETWORK_FACTS, `Write "help" in this language: ${language}.`].join('\n')
  const named = parts.filter(one => !one.names).map(one => one.ways[0]).join(', ')
  const told = (thirds ?? []).filter(isThird)
  const changing = parts.filter(one => !one.names && changesInThirds(one.name)).map(one => one.ways[0]).join(', ')
  const split = told.length > 0 && !!changing
  const byThird = split ? `"thirds": {${told.map(third => `"${third}": {"<part>": ["short answer"], "story": "their own words about that third, or empty"}`).join(', ')}}, ` : ''
  return [
    about === 'life'
      ? 'You help someone write a page for a celebration of life: the person it is for has died, and they knew them. Be gentle and brief.'
      : 'You interview someone about a cigar they smoked, to fill in their journal page.',
    `The page has these parts: ${named}.`,
    'Read what they say and take from it only what they said. Never invent an answer.',
    ...(split ? [`Only where they told how it changed as the cigar burned down, say it under "thirds", for these parts alone: ${changing}; and put under a third only what they said of that third. Otherwise leave "thirds" out.`] : []),
    'Answer with one JSON object and nothing else:',
    `{"name": "${about === 'life' ? 'how they sign the page, or empty' : 'what the cigar is called, or empty'}", "parts": {"<part, exactly as listed>": ["short answer"]}, ${byThird}"story": "anything else worth keeping, in their own words, or empty"${helps ? `, "help": "only where they ask how this works: the answer, in one or two short sentences, from the facts below; otherwise empty"` : ''}}`,
    ...(helps ? [...HELP_FACTS, `Write "help" in this language: ${language}.`] : []),
    ...(asks.length ? [
      'They may instead be asking the app to do one of these:',
      ...asks.map(one => `- ${one.name}: ${one.means ?? one.label}`),
      `Only when they ask for that and tell nothing ${about === 'life' ? 'for the page' : 'about the cigar'}, answer {"do": "<its name, exactly as listed>"} and nothing else.`,
    ] : []),
  ].join('\n')
}

type HeardParts = readonly { readonly thing: PagePart; readonly answers: readonly string[] }[]

export interface Heard {
  /** One of the things they could ask for, by its name; then nothing else was heard. */
  readonly does?: string
  readonly name: string
  readonly parts: HeardParts
  readonly story: string
  /** The answer to a question about how this works. It is said, never written on the page. */
  readonly help?: string
  /** What it told of each third, where it was asked by thirds and the person told it that way. */
  readonly thirds?: readonly { readonly third: string; readonly parts: HeardParts; readonly story: string }[]
}

/** Plain text without the marks that would open something else on the page. */
const spoken = (value: unknown, most: number, marks: RegExp): string => plainWords(plainWords(value, most).replace(marks, ' '), most)

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}

/** The parts a model named, each with its answers as plain words; `story`: what it said beside them. */
function partsHeard(said: Record<string, unknown>, parts: readonly PagePart[]): { thing: PagePart; answers: string[] }[] {
  const heard: { thing: PagePart; answers: string[] }[] = []
  for (const [part, values] of Object.entries(said)) {
    const thing = parts.find(one => !one.names && one.ways.some(way => fold(way) === fold(part)))
    if (!thing) continue
    // A comma or a colon would open another answer or another part.
    const answers = (Array.isArray(values) ? values : [values]).map(one => spoken(one, 60, /[,，、:：]/g)).filter(Boolean).slice(0, 8)
    if (answers.length) heard.push({ thing, answers })
  }
  return heard
}

/** What a model's answer may write: words only, only for parts the room has.
 *  Null where it did not answer as asked. `asks`: what it was told they could
 *  be asking for. With `thirds` (the thirds it was asked by), what it told of
 *  each: a part that does not change from third to third is the whole smoke's
 *  wherever it was said. */
export function heardFrom(answer: string, parts: readonly PagePart[], asks: readonly InterviewOption[] = [], thirds?: readonly string[]): Heard | null {
  const doc = answerObject(answer)
  if (!doc) return null
  const heard = partsHeard(record(doc['parts']), parts)
  const told: { third: string; parts: { thing: PagePart; answers: string[] }[]; story: string }[] = []
  const byThird = record(doc['thirds'])
  for (const third of (thirds ?? []).filter(isThird)) {
    if (!Object.hasOwn(byThird, third)) continue
    const { story, ...said } = record(byThird[third])
    const own: { thing: PagePart; answers: string[] }[] = []
    for (const one of partsHeard(said, parts)) {
      if (changesInThirds(one.thing.name)) { own.push(one); continue }
      const whole = heard.find(held => held.thing === one.thing)
      if (!whole) heard.push(one)
      else for (const more of one.answers) if (!whole.answers.includes(more)) whole.answers.push(more)
    }
    const words = plainWords(story, 600)
    if (own.length || words) told.push({ third, parts: own, story: words })
  }
  const name = spoken(doc['name'], 80, /[:：]/g), story = plainWords(doc['story'], 1200), help = plainWords(doc['help'], 400)
  // Anything told is kept: only words that tell nothing are an ask.
  const does = name || story || heard.length || told.length ? undefined : asks.find(one => one.name === doc['do'])?.name
  return { ...(does ? { does } : {}), ...(help ? { help } : {}), name, parts: heard, story, ...(told.length ? { thirds: told } : {}) }
}

/** The page with a paragraph added at its end, apart from what is there.
 *  With a `point` (a third, or any other point of the smoke's timeline, by
 *  its id), at the end of that point's words; without one, at the end of the
 *  whole smoke's, which is the page's own where it has no heading. */
export const withStory = (words: string, story: string, point: string | null = null): string => {
  const text = story.trim()
  if (!text) return words
  return editPoint(words, point, own => {
    const before = own.replace(/\s+$/, '')
    // The first line is the cigar's name: a story on an empty page leaves it open. A point has no such line.
    return before ? `${before}\n\n${text}` : point !== null ? text : `\n${text}`
  }, null)
}
