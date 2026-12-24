// revolucionstyle.com/decor/scene/pages/pages-model.ts
//
// THE JOURNAL'S PAGES, WITH NO PAGE IN SIGHT (D-47). Pure: what the views at
// phone width (journal-pages.ts) work out from the entry's words.
//
//   pageLines       the words as they are set to be read: the cigar's name,
//                   each part with its answers, and the prose between them,
//                   in the order the participant wrote them
//   interviewNext   the next thing the chat asks about: a part the page does
//                   not say yet and that was not passed over
//   standing        which view stands, as it was left (the tabs are sticky)
//   askedWords      what a model is asked, and what its answer may write:
//                   only parts the room has, only as words
//
// THE WORDS ARE THE ENTRY. Nothing here keeps a second copy of anything: a
// part is the line `Part: answer, answer` (kit/decor.ts `writeAspect`), read
// and written by the same rule everywhere.

const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

const PART = /^\s*([^:：]{1,28})[:：]\s*(.*)$/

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

/** The part a line opens, if the room knows it. */
function partOpened(line: string, parts: readonly PagePart[]): { readonly thing: PagePart; readonly said: string; readonly rest: string } | null {
  const opened = PART.exec(line)
  if (!opened) return null
  const word = fold(opened[1]!)
  const thing = parts.find(one => !one.names && one.ways.some(way => fold(way) === word))
  return thing ? { thing, said: opened[1]!.trim(), rest: opened[2]! } : null
}

const answersOf = (rest: string): string[] => rest.split(/[,，、]/).map(one => one.trim()).filter(Boolean)

/** The words set to be read. The first line is the cigar's name unless it
 *  opens a part; prose lines run together until a blank line. */
export function pageLines(words: string, parts: readonly PagePart[]): PageLine[] {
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
    const opened = partOpened(text, parts)
    if (opened) {
      flush()
      out.push({ kind: 'part', part: opened.said, name: opened.thing.name, answers: answersOf(opened.rest) })
      return
    }
    if (index === 0) { out.push({ kind: 'name', text }); return }
    prose.push(text)
  })
  flush()
  return out
}

/** Whether the page already says a thing: its part has an answer, or, for the one that names the cigar, the first line does. */
export function pageSays(words: string, thing: PagePart, parts: readonly PagePart[]): boolean {
  const lines = pageLines(words, parts)
  return thing.names
    ? lines.some(line => line.kind === 'name')
    : lines.some(line => line.kind === 'part' && line.name === thing.name && line.answers.length > 0)
}

/** The next thing the chat asks about; null when the page says everything
 *  that was not passed over. */
export function interviewNext(words: string, parts: readonly PagePart[], passed: ReadonlySet<string>): PagePart | null {
  return parts.find(thing => !passed.has(thing.name) && !pageSays(words, thing, parts)) ?? null
}

// ── which view stands ─────────────────────────────────────────────────

export const JOURNAL_TABS = Object.freeze(['journal', 'entries', 'community'] as const)
export const JOURNAL_VIEWS = Object.freeze(['page', 'icons', 'list'] as const)
export const COMMUNITY_VIEWS = Object.freeze(['everyone', 'chat', 'waiting'] as const)
export type JournalTab = typeof JOURNAL_TABS[number]
export type JournalPageView = typeof JOURNAL_VIEWS[number]
export type CommunityView = typeof COMMUNITY_VIEWS[number]

export interface PagesStanding {
  readonly tab: JournalTab
  readonly view: JournalPageView
  readonly community: CommunityView
}

/** Where a journal nobody has left yet opens: on the page; and its community, on everyone's list. */
export const PAGES_FIRST: PagesStanding = Object.freeze({ tab: 'journal', view: 'page', community: 'everyone' })

const oneOf = <T extends string>(list: readonly T[], value: unknown, or: T): T =>
  (list as readonly unknown[]).includes(value) ? value as T : or

/** A standing read back from what was kept; anything unknown is as first opened. */
export function standingOf(kept: unknown): PagesStanding {
  const held = (kept && typeof kept === 'object' ? kept : {}) as Record<string, unknown>
  return {
    tab: oneOf(JOURNAL_TABS, held['tab'], PAGES_FIRST.tab),
    // Icons and the list are ways to add to the page: finished or left, the page is what is come back to.
    view: 'page',
    community: oneOf(COMMUNITY_VIEWS, held['community'], PAGES_FIRST.community),
  }
}

// ── the chat's model, where the participant has one ───────────────────

/** What a model is told: the parts there are, and to answer as JSON only. */
export function askedWords(parts: readonly PagePart[], language: string): string {
  const named = parts.filter(one => !one.names).map(one => one.ways[0]).join(', ')
  return [
    'You interview someone about a cigar they smoked, to fill in their journal page.',
    `The page has these parts: ${named}.`,
    'Read what they say and take from it only what they said. Never invent an answer.',
    'Answer with one JSON object and nothing else:',
    '{"name": "what the cigar is called, or empty", "parts": {"<part, exactly as listed>": ["short answer"]}, "story": "anything else worth keeping, in their own words, or empty", "ask": "one short, warm follow-up question"}',
    `Write "ask" in this language: ${language}.`,
  ].join('\n')
}

export interface Heard {
  readonly name: string
  readonly parts: readonly { readonly thing: PagePart; readonly answers: readonly string[] }[]
  readonly story: string
  readonly ask: string
}

const plain = (value: unknown, most: number): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, most) : ''

/** Plain text without the marks that would open something else on the page. */
const spoken = (value: unknown, most: number, marks: RegExp): string => plain(plain(value, most).replace(marks, ' '), most)

/** What a model's answer may write: words only, only for parts the room has.
 *  Null where it did not answer as asked. */
export function heardFrom(answer: string, parts: readonly PagePart[]): Heard | null {
  const from = answer.indexOf('{'), to = answer.lastIndexOf('}')
  if (from < 0 || to <= from) return null
  let doc: Record<string, unknown>
  try { doc = JSON.parse(answer.slice(from, to + 1)) as Record<string, unknown> } catch { return null }
  const said = doc['parts'] && typeof doc['parts'] === 'object' && !Array.isArray(doc['parts']) ? doc['parts'] as Record<string, unknown> : {}
  const heard: { thing: PagePart; answers: string[] }[] = []
  for (const [part, values] of Object.entries(said)) {
    const thing = parts.find(one => !one.names && one.ways.some(way => fold(way) === fold(part)))
    if (!thing) continue
    // A comma or a colon would open another answer or another part.
    const answers = (Array.isArray(values) ? values : [values]).map(one => spoken(one, 60, /[,，、:：]/g)).filter(Boolean).slice(0, 8)
    if (answers.length) heard.push({ thing, answers })
  }
  return { name: spoken(doc['name'], 80, /[:：]/g), parts: heard, story: plain(doc['story'], 1200), ask: plain(doc['ask'], 240) }
}

/** The page with a paragraph added at its end, apart from what is there. */
export const withStory = (words: string, story: string): string => {
  const text = story.trim()
  if (!text) return words
  const before = words.replace(/\s+$/, '')
  // The first line is the cigar's name: a story on an empty page leaves it open.
  return before ? `${before}\n\n${text}` : `\n${text}`
}
