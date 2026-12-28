// revolucionstyle.com/journal/thirds/unsplit-rule.spec.ts
//
// THE RULE THAT PROTECTS EVERY ENTRY ALREADY WRITTEN (D-55): an entry with no
// heading in its words is read and written exactly as before there were
// thirds. With no heading present, `editThird(words, null, edit)` IS
// `edit(words)`.
//
// It is proved here over EVERY piece of text the specs of the journal and of
// the scene write: each string in each spec file under journal/ and
// decor/scene/ is taken as an entry's words (most are not, which only makes
// the net wider), and what the thirds touched (the page's lines, the
// interview, what an entry tells, the whole page, the writing box's offers)
// is compared with a copy of the function as it stood before thirds, kept
// below and never to be brought up to date.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { BURN_KEYS, TIMEPIECE_WORD } from '../../decor/artifacts/timepiece/timepiece-words.js'
import { unwriteAspect, writeAspect, type DecorValue } from '../../decor/kit/decor.js'
import {
  interviewNext, pageLines, pageSays, pageThirds, withStory, type PageLine, type PagePart,
} from '../../decor/scene/pages/pages-model.js'
import { answerOf, heldBy, minutesSaid, toldOf, wornInThird, type Told } from '../../decor/scene/pages/pages-told.js'
import { pageOf } from '../../decor/scene/pages/pages-whole.js'
import { writingLineContext, writingOffers, writingOpenPart, type WritingAid, type WritingEdit, type WritingOffer } from '../../decor/scene/writing/writing-aids.js'
import { JOURNAL_ENTRY_FIELDS } from '../entry/journal-document.js'
import { JOURNAL_WORDS_KEY } from '../words/journal-words.js'
import GATHERED from '../words/journal-words.gathered.json'
import {
  THIRDS, editThird, oneSmoke, splitOf, thirdAt, thirdSpan, thirdText, thirdsHeaded, tidyThirds, titleOf,
} from './page-thirds.js'
import FRAGMENT from './words/words.json'
import TIMELINE_FRAGMENT from '../timeline/words/words.json'

// ── every piece of text the specs write ───────────────────────────────

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOTS = [join(HERE, '..'), join(HERE, '..', '..', 'decor', 'scene')]

const specFiles = (): string[] => ROOTS.flatMap(root => (readdirSync(root, { recursive: true }) as string[])
  .filter(file => /\.(spec|test)\.ts$/.test(file))
  .map(file => join(root, file)))

/** Every string a file writes: each literal, and each template, with a word standing where something is put in. */
function stringsOf(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const out: string[] = []
  const walk = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) out.push(node.text)
    if (ts.isTemplateExpression(node)) out.push(node.head.text + node.templateSpans.map(span => `Cedar${span.literal.text}`).join(''))
    ts.forEachChild(node, walk)
  }
  walk(source)
  return out
}

// A heading, known without the code under test: the fragment's words, a colon, and nothing after.
const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
const HEADINGS = new Set(Object.values(FRAGMENT as Record<string, Record<string, string>>)
  .flatMap(words => THIRDS.map(third => fold(words[`journal.choice.third.${third}`]!))))
const headed = (words: string): boolean => words.split(/\r\n?|\n/).some(line => {
  const opener = /^\s*([^:\uff1a]*)[:\uff1a]\s*$/.exec(line)?.[1]
  return opener !== undefined && HEADINGS.has(fold(opener))
})

const FILES = specFiles()
const EVERY = [...new Set(FILES.flatMap(stringsOf))]
const WORDS = EVERY.filter(words => !headed(words))
// Hand-made pages beside them, for what the harvest may not hold: endings, colons, other scripts.
const MORE = [
  '', ' ', '\n', '\n\n', 'Robusto', 'Robusto\n', '\nA story on an empty page.', 'Robusto\r\nStrength: Full\r\n',
  'Burn:', 'Burn: ', 'Strength:\nBurn:\n', 'Robusto\nBurn: Canoed, A long run\nStrength: Mild, Full\n\nA slow evening.\nRain on the roof.',
  'Cigar: Robusto', 'First third', 'First third: sweet', 'The first third: was sweet', 'Thirds:', 'Note:', '\u8a18\u9332\uff1a', 'Robusto\n\u30b9\u30c8\u30ec\u30f3\u30b0\u30b9\uff1a\u30d5\u30eb',
  'Padr\u00f3n 1964\n\nWrapper: Maduro\nSt\u00e4rke: Voll\nFlavour: Cedar, Black pepper\nBurn time: 45\n\nIt got hot near the end.',
]
// And each that reads like a page (it opens a part, or runs over lines) under a name and over a story.
const SHAPED = WORDS.filter(words => words.length <= 400 && (words.includes('\n') || /^[^:\uff1a\n]{1,28}[:\uff1a]/.test(words)))
  .flatMap(words => [`Robusto\n${words}`, `${words}\n\nA slow evening.`, `\n${words}\n`])
const PAGES = [...new Set([...WORDS, ...MORE, ...SHAPED])].filter(words => !headed(words))

// The whole page and the writing box also read the other points of the smoke's timeline (journal/timeline): a page with
// one of THEIR headings is told at points, and the timeline's own rule holds it (timeline/unsplit-rule.spec.ts). Known
// without the code under test, as there: a line that ends at its colon and says a named point's words in any language,
// or any digit of any script (so every measure, and far more).
const POINT_HEADINGS = new Set(Object.values(TIMELINE_FRAGMENT as Record<string, Record<string, string>>)
  .flatMap(words => Object.entries(words).filter(([key]) => key.startsWith('journal.point.') && !/\{\w+\}/.test(words[key]!)).map(([, word]) => fold(word))))
const pointed = (words: string): boolean => words.split(/\r\n?|\n/).some(line => {
  const opener = /^\s*([^:\uff1a]*)[:\uff1a]\s*$/.exec(line)?.[1]
  return opener !== undefined && (POINT_HEADINGS.has(fold(opener)) || /\p{N}/u.test(opener.normalize('NFKD')))
})
/** The pages with no heading of any kind: no third's, and no other point's. */
const UNPOINTED = PAGES.filter(words => !pointed(words))

/** The first few ways two things differ, said shortly, for a failure that can be read. */
const differ = <T,>(pages: readonly string[], now: (words: string) => T, then: (words: string) => T): string[] => {
  const out: string[] = []
  for (const words of pages) {
    if (out.length >= 5) break
    const a = JSON.stringify(now(words)), b = JSON.stringify(then(words))
    if (a !== b) out.push(`${JSON.stringify(words.slice(0, 120))}: now ${a?.slice(0, 200)} / before ${b?.slice(0, 200)}`)
  }
  return out
}

// ── the journal's words, as the hive would say them ───────────────────

const SAID = GATHERED as unknown as Record<string, Record<string, string>>
const g = globalThis as { ioc?: unknown }
let was: unknown
beforeAll(() => {
  was = g.ioc
  const held: Record<string, unknown> = {
    [I18N_IOC_KEY]: { locale: 'en', t: (key: string) => SAID['en']![key] ?? key },
    [JOURNAL_WORDS_KEY]: {
      everyWay: (key: string) => Object.values(SAID).map(words => words[key]).filter(Boolean),
      keysUnder: (prefix: string) => Object.keys(SAID['en']!).filter(key => key.startsWith(prefix)),
    },
  }
  g.ioc = { get: (key: string) => held[key] }
})
afterAll(() => { g.ioc = was })

const PARTS: PagePart[] = [
  { name: 'humidor', ways: ['Cigar', 'Zigarre'], names: true },
  { name: 'strength', ways: ['Strength', 'St\u00e4rke'] },
  { name: 'flavour', ways: ['Flavour', 'Saveur', 'Flavor'] },
  { name: 'burn', ways: ['Burn'] },
  { name: 'draw', ways: ['Draw'] },
  { name: 'wrapper', ways: ['Wrapper'] },
  { name: 'pairing', ways: ['Pairing'] },
  { name: TIMEPIECE_WORD, ways: ['Burn time', 'Brenndauer'] },
]

// ── THE FUNCTIONS AS THEY STOOD BEFORE THIRDS (2026-12-24). Never brought up to date. ──

const foldBefore = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
const PART_BEFORE = /^\s*([^:：]{1,28})[:：]\s*(.*)$/

function partOpenedBefore(line: string, parts: readonly PagePart[]): { readonly thing: PagePart; readonly said: string; readonly rest: string } | null {
  const opened = PART_BEFORE.exec(line)
  if (!opened) return null
  const word = foldBefore(opened[1]!)
  const thing = parts.find(one => !one.names && one.ways.some(way => foldBefore(way) === word))
  return thing ? { thing, said: opened[1]!.trim(), rest: opened[2]! } : null
}

const answersOfBefore = (rest: string): string[] => rest.split(/[,，、]/).map(one => one.trim()).filter(Boolean)

function pageLinesBefore(words: string, parts: readonly PagePart[]): PageLine[] {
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
    const opened = partOpenedBefore(text, parts)
    if (opened) {
      flush()
      out.push({ kind: 'part', part: opened.said, name: opened.thing.name, answers: answersOfBefore(opened.rest) })
      return
    }
    if (index === 0) { out.push({ kind: 'name', text }); return }
    prose.push(text)
  })
  flush()
  return out
}

function pageSaysBefore(words: string, thing: PagePart, parts: readonly PagePart[]): boolean {
  const lines = pageLinesBefore(words, parts)
  return thing.names
    ? lines.some(line => line.kind === 'name')
    : lines.some(line => line.kind === 'part' && line.name === thing.name && line.answers.length > 0)
}

function interviewNextBefore(words: string, parts: readonly PagePart[], passed: ReadonlySet<string>): PagePart | null {
  return parts.find(thing => !passed.has(thing.name) && !pageSaysBefore(words, thing, parts)) ?? null
}

const withStoryBefore = (words: string, story: string): string => {
  const text = story.trim()
  if (!text) return words
  const before = words.replace(/\s+$/, '')
  return before ? `${before}\n\n${text}` : `\n${text}`
}

const { cigar: CIGAR, minutes: MINUTES } = JOURNAL_ENTRY_FIELDS

function toldOfBefore(words: string, parts: readonly PagePart[], held: Told = new Map(), writing = false): Told {
  const lines = pageLinesBefore(words, parts)
  const out = new Map(held)
  out.delete(TIMEPIECE_WORD)
  if (writing) {
    const named = lines.some(line => line.kind === 'name')
    for (const part of parts) if (!part.names || !named) out.delete(part.name === TIMEPIECE_WORD ? MINUTES : part.name)
    if (!named) out.delete(CIGAR)
  }
  const said = new Map<string, DecorValue[]>()
  for (const line of lines) {
    if (line.kind !== 'part') continue
    const timed = line.name === TIMEPIECE_WORD
    const values = said.get(timed ? MINUTES : line.name) ?? []
    for (const answer of line.answers) {
      const value = timed ? minutesSaid(answer) : answerOf(line.name, answer)
      if (value !== null && !values.includes(value)) values.push(value)
    }
    if (values.length) said.set(timed ? MINUTES : line.name, values)
  }
  for (const [word, values] of said) out.set(word, values)
  return out
}

const AID_PART = /^\s*([^:：]{1,28})[:：]/
const MOST_BEFORE = 6
const partsSaidBefore = (text: string): Set<string> =>
  new Set(text.split('\n').map(line => foldBefore(AID_PART.exec(line)?.[1] ?? '')).filter(Boolean))

function writingOffersBefore(text: string, caret: number, aids: readonly WritingAid[], answers: ReadonlyMap<string, readonly string[]>): WritingOffer[] {
  const at = writingLineContext(text, caret, aids)
  const wanted = foldBefore(at.typed)
  const begins = (label: string): boolean => !wanted || foldBefore(label).startsWith(wanted) || foldBefore(label).includes(` ${wanted}`)
  if (at.aid) {
    const aid = at.aid
    const on = new Set(at.line.slice(at.line.search(/[:：]/) + 1).split(/[,，]/).map(foldBefore).filter(Boolean))
    return (answers.get(aid.name) ?? [])
      .filter(label => begins(label) && !on.has(foldBefore(label)))
      .slice(0, MOST_BEFORE)
      .map(label => ({ label, kind: 'answer' as const, aid }))
  }
  if (/[:：]/.test(at.line)) return []
  const out: WritingOffer[] = []
  const namer = aids.find(one => one.names)
  if (at.index === 0 && namer && wanted) {
    for (const label of answers.get(namer.name) ?? []) {
      if (begins(label) && foldBefore(label) !== wanted) out.push({ label, kind: 'name', aid: namer })
    }
  }
  const said = partsSaidBefore(text)
  if (at.index > 0 || wanted) {
    for (const aid of aids) {
      if (aid.names || said.has(foldBefore(aid.part))) continue
      if (!wanted || foldBefore(aid.part).startsWith(wanted)) out.push({ label: `${aid.part}:`, kind: 'part', aid })
    }
  }
  return out.slice(0, MOST_BEFORE)
}

function writingOpenPartBefore(text: string, caret: number, aid: WritingAid): WritingEdit {
  const lines = text.split('\n')
  if (aid.names) return { text, caret: lines[0]!.length }
  let offset = 0
  for (const line of lines) {
    if (foldBefore(AID_PART.exec(line)?.[1] ?? '') === foldBefore(aid.part)) {
      const end = offset + line.length
      const ready = /[:：,，]\s*$/.test(line)
      const tail = ready ? (/\s$/.test(line) ? '' : ' ') : ', '
      return { text: text.slice(0, end) + tail + text.slice(end), caret: end + tail.length }
    }
    offset += line.length + 1
  }
  const at = writingLineContext(text, caret, [])
  const opening = `${aid.part}: `
  if (!at.line.trim()) {
    return { text: text.slice(0, at.start) + opening + text.slice(at.end), caret: at.start + opening.length }
  }
  return { text: `${text.slice(0, at.end)}\n${opening}${text.slice(at.end)}`, caret: at.end + 1 + opening.length }
}

const titleBefore = (text: string): string => text.split('\n').find(line => line.trim())?.trim() ?? ''

// ── the proof ─────────────────────────────────────────────────────────

describe('the fixtures the rule is proved over', () => {
  it('are every string of every spec of the journal and of the scene', () => {
    expect(FILES.length).toBeGreaterThanOrEqual(90)
    expect(FILES.some(file => /pages-model\.spec\.ts$/.test(file))).toBe(true)
    expect(FILES.some(file => /draft\.spec\.ts$/.test(file))).toBe(true)
    expect(FILES.some(file => /journal-store\.spec\.ts$/.test(file))).toBe(true)
    expect(EVERY.length).toBeGreaterThan(5000)
    // Nearly all of them have no heading; the ones that do are the thirds' own fixtures.
    expect(WORDS.length).toBeGreaterThan(5000)
    expect(WORDS.filter(words => words.includes('\n')).length).toBeGreaterThan(150)
    expect(WORDS.filter(words => /^[^:\n]{1,28}:/m.test(words)).length).toBeGreaterThan(500)
    expect(EVERY.length - WORDS.length).toBeGreaterThan(10)
    expect(PAGES.length).toBeGreaterThan(WORDS.length + 1500)
    for (const words of PAGES) if (thirdsHeaded(words).length) throw new Error(`a page with a heading among the plain ones: ${JSON.stringify(words)}`)
  })
})

describe('with no heading, an edit of the whole smoke is the edit, exactly', () => {
  const EDITS: Record<string, (text: string) => string> = {
    nothing: text => text,
    more: text => `${text}\nmore`,
    'a part': text => writeAspect(text, 'Flavour', 'Cedar', false),
    'a part opened': text => writeAspect(text, 'Burn', '', false),
    'the name': text => writeAspect(text, 'Cigar', 'Padr\u00f3n 1964', true),
    'an answer off': text => unwriteAspect(text, 'Strength', ['Full', 'full'], false),
    'the name off': text => unwriteAspect(text, 'Cigar', text.split('\n')[0] ?? '', true),
    'a story': text => withStoryBefore(text, 'A slow evening.'),
    emptied: () => '',
    'a heading written by the edit': text => `${text}\n\nFirst third:\nFlavour: Cedar`,
    shouted: text => text.toUpperCase(),
    wrapped: text => `\n${text}\n\n`,
  }
  for (const [name, edit] of Object.entries(EDITS)) {
    it(name, () => expect(differ(PAGES, words => editThird(words, null, edit), edit)).toEqual([]))
  }
  it('and of a third nobody knows, which is the whole smoke', () => {
    expect(differ(PAGES, words => editThird(words, 'fourth', EDITS['a part']!), EDITS['a part']!)).toEqual([])
  })
})

describe('with no heading, the words are read as they always were', () => {
  it('they are the whole smoke\u2019s, and no third has any', () => {
    expect(differ(PAGES, words => thirdText(words, null), words => words)).toEqual([])
    expect(differ(PAGES, words => THIRDS.map(third => thirdText(words, third)), () => ['', '', ''])).toEqual([])
    expect(differ(PAGES, words => [splitOf(words), thirdsHeaded(words), splitOf(words, {}), splitOf(words, { whole: ['a clip'] })], () => [[], [], [], []])).toEqual([])
    expect(differ(PAGES, words => [0, 3, words.length].map(caret => thirdAt(words, caret)), () => [null, null, null])).toEqual([])
    expect(differ(PAGES.filter(words => !words.includes('\r')), words => thirdSpan(words, 2), words => ({ third: null, from: 0, to: words.length }))).toEqual([])
  })
  it('their title is their first line that says anything', () => {
    expect(differ(PAGES, titleOf, titleBefore)).toEqual([])
  })
  it('Done and "one smoke" leave them as they are', () => {
    expect(differ(PAGES, words => tidyThirds(words, THIRDS), words => words)).toEqual([])
    expect(differ(PAGES, words => tidyThirds(words, THIRDS, { final: ['a clip'] }), words => words)).toEqual([])
    expect(differ(PAGES, words => oneSmoke(words, PARTS), words => words)).toEqual([])
    expect(differ(PAGES, words => oneSmoke(words), words => words)).toEqual([])
  })
})

describe('with no heading, the page reads and the interview asks as before thirds', () => {
  it('the lines set to be read', () => {
    expect(differ(PAGES, words => pageLines(words, PARTS), words => pageLinesBefore(words, PARTS))).toEqual([])
    expect(differ(PAGES, words => pageLines(words, []), words => pageLinesBefore(words, []))).toEqual([])
  })
  it('by third, they are the whole smoke and nothing after it', () => {
    expect(differ(PAGES, words => pageThirds(words, PARTS), words => [{ third: null, lines: pageLinesBefore(words, PARTS) }])).toEqual([])
    expect(differ(PAGES, words => pageThirds(words, PARTS, { whole: ['a clip'], fourth: ['another'] }), words => [{ third: null, lines: pageLinesBefore(words, PARTS) }])).toEqual([])
  })
  it('what the page says, and what is asked next', () => {
    expect(differ(PAGES, words => PARTS.map(thing => pageSays(words, thing, PARTS)), words => PARTS.map(thing => pageSaysBefore(words, thing, PARTS)))).toEqual([])
    for (const passed of [new Set<string>(), new Set(['strength']), new Set(['humidor', 'burn', 'draw'])]) {
      expect(differ(PAGES, words => interviewNext(words, PARTS, passed)?.name ?? null, words => interviewNextBefore(words, PARTS, passed)?.name ?? null)).toEqual([])
    }
  })
  it('a story added to the page', () => {
    for (const story of ['A slow evening.', '  Rain.\nMore rain.  ', '', 'First third: sweet']) {
      expect(differ(UNPOINTED, words => withStory(words, story), words => withStoryBefore(words, story))).toEqual([])
      expect(differ(UNPOINTED, words => withStory(words, story, null), words => withStoryBefore(words, story))).toEqual([])
    }
  })
})

describe('with no heading, an entry tells what it told before thirds', () => {
  const plain = (told: Told): [string, readonly unknown[]][] => [...told]
  const HELD = heldBy({ cigar: 'a kept cigar', aspects: { strength: ['mild'], burn: ['canoed', 'a-long-run'], flavour: ['cedar'], [TIMEPIECE_WORD]: ['burn-45'] }, ratings: { draw: 4 }, minutes: 45, when: 7 })

  it('to what stands over the pages', () => {
    expect(BURN_KEYS.minutes).toBeTruthy()
    expect(differ(PAGES, words => plain(toldOf(words, PARTS)), words => plain(toldOfBefore(words, PARTS)))).toEqual([])
    expect(differ(PAGES, words => plain(toldOf(words, PARTS, HELD)), words => plain(toldOfBefore(words, PARTS, HELD)))).toEqual([])
    expect(differ(PAGES, words => plain(toldOf(words, PARTS, HELD, true)), words => plain(toldOfBefore(words, PARTS, HELD, true)))).toEqual([])
    expect(differ(PAGES, words => plain(toldOf(words, PARTS, HELD, false, null)), words => plain(toldOfBefore(words, PARTS, HELD)))).toEqual([])
  })
  it('and the cigar wears the same with the whole smoke in sight, burning by its minutes', () => {
    expect(differ(PAGES, words => { const worn = wornInThird(words, PARTS, HELD); return [worn.third, worn.burnt, plain(worn.wears)] }, words => [null, null, plain(toldOfBefore(words, PARTS, HELD))])).toEqual([])
  })
})

describe('with no heading, an entry whole reads as before thirds', () => {
  it('what its words leave out is written under them, a paragraph apart', () => {
    const said = (text: string) => pageOf({ when: 1, words: { text }, aspects: { strength: ['medium-full'], burn: ['canoed', 'a-long-run'] }, setting: 'On the porch', minutes: 45 } as never, 'padron 1964')
    const off: string[] = []
    for (const text of UNPOINTED) {
      const page = said(text)
      const under = said('').words
      // Everything it holds and its words do not say, under its words; nothing more, nothing moved.
      const good = text ? page.words === text || (page.words.startsWith(`${text}\n\n`) && under.includes(page.words.slice(text.length + 2).split('\n')[0]!)) : page.words === under
      if (!good && off.length < 5) off.push(JSON.stringify([text.slice(0, 120), page.words.slice(0, 200)]))
      const title = Array.from(titleBefore(text) || 'padron 1964').slice(0, 60).join('')
      if (page.title !== title && off.length < 5) off.push(JSON.stringify([text.slice(0, 120), page.title, title]))
    }
    expect(off).toEqual([])
  })
})

describe('with no heading, the writing box offers and opens as before thirds', () => {
  const aid = (name: string, part: string, answers: readonly string[], names = false): WritingAid =>
    ({ name, part, label: `the ${name}`, ...(names ? { names: true } : {}), choices: () => answers })
  const AIDS = [
    aid('humidor', 'Cigar', ['Revoluci\u00f3n Toro', 'Revoluci\u00f3n Robusto'], true), aid('strength', 'Strength', ['Mild', 'Medium', 'Full']),
    aid('burn', 'Burn', ['Razor even', 'Even', 'Canoed']), aid('flavour', 'Flavour', ['Cedar', 'Cocoa', 'Leather']),
    aid('wrapper', 'Wrapper', ['Maduro', 'Connecticut']), aid('pairing', 'Pairing', ['Rum', 'Coffee']),
  ]
  const HEARD = new Map(AIDS.map(one => [one.name, one.choices() as readonly string[]]))
  const LF = UNPOINTED.filter(words => !words.includes('\r'))
  const carets = (words: string): number[] => [...new Set([0, 1, Math.floor(words.length / 2), words.indexOf('\n') + 1, words.lastIndexOf('\n'), words.length])].filter(at => at >= 0)

  it('the rows offered where the caret is', () => {
    const rows = (offers: readonly WritingOffer[]): string[] => offers.map(offer => `${offer.kind} ${offer.label} ${offer.aid.name}`)
    expect(differ(LF, words => carets(words).map(at => rows(writingOffers(words, at, AIDS, HEARD))), words => carets(words).map(at => rows(writingOffersBefore(words, at, AIDS, HEARD))))).toEqual([])
  })
  it('a part\u2019s line, gone to or opened', () => {
    expect(differ(LF, words => carets(words).map(at => AIDS.map(one => writingOpenPart(words, at, one))), words => carets(words).map(at => AIDS.map(one => writingOpenPartBefore(words, at, one))))).toEqual([])
  })
})
