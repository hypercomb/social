// revolucionstyle.com/journal/timeline/unsplit-rule.spec.ts
//
// THE RULE THAT PROTECTS EVERY ENTRY ALREADY WRITTEN: an entry with no heading
// the timeline can place is read, written and told exactly as before there
// was a timeline. With no such heading, `pointsOf` is empty,
// `editPoint(words, null, edit)` IS `edit(words)`, and what the entry tells
// with no place asked for IS what `toldOf` tells; at any place it differs only
// by how much has burned.
//
// It is proved, as the thirds' own rule is (thirds/unsplit-rule.spec.ts), over
// EVERY piece of text the specs of the journal and of the scene write: each
// string in each spec file under journal/ and decor/scene/ is taken as an
// entry's words. Which of them carry a heading is known here WITHOUT the code
// under test, and widely: any line that ends at its colon and says a third, a
// named point, or any digit at all is left out, so what is left can have none.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { TIMEPIECE_WORD } from '../../decor/artifacts/timepiece/timepiece-words.js'
import { unwriteAspect, writeAspect } from '../../decor/kit/decor.js'
import { pageLines, type PagePart } from '../../decor/scene/pages/pages-model.js'
import { burntAt, pagePoints, toldAt } from '../../decor/scene/pages/pages-told-at.js'
import { heldBy, toldOf, type Told } from '../../decor/scene/pages/pages-told.js'
import { JOURNAL_ENTRY_FIELDS } from '../entry/journal-document.js'
import { THIRDS, editThird, titleOf } from '../thirds/page-thirds.js'
import THIRDS_FRAGMENT from '../thirds/words/words.json'
import { JOURNAL_WORDS_KEY } from '../words/journal-words.js'
import GATHERED from '../words/journal-words.gathered.json'
import {
  BURNT_WORD, POINT_NAMES, editPoint, openPoint, pointAt, pointSpan, pointText, pointTitleOf, pointsOf, pointsTold, pointsTotal, tidyPoints,
} from './smoke-points.js'
import FRAGMENT from './words/words.json'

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

// A heading, known without the code under test: a line that ends at its colon and says a third's or a named
// point's words in any language, or any digit of any script (so every measure, and far more).
const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
const NAMED = new Set([
  ...Object.values(THIRDS_FRAGMENT as Record<string, Record<string, string>>).flatMap(words => THIRDS.map(third => fold(words[`journal.choice.third.${third}`]!))),
  ...Object.values(FRAGMENT as Record<string, Record<string, string>>).flatMap(words => POINT_NAMES.map(id => fold(words[`journal.point.${id}`]!))),
])
const headed = (words: string): boolean => words.split(/\r\n?|\n/).some(line => {
  const opener = /^\s*([^:\uff1a]*)[:\uff1a]\s*$/.exec(line)?.[1]
  return opener !== undefined && (NAMED.has(fold(opener)) || /\p{N}/u.test(opener.normalize('NFKD')))
})

const FILES = specFiles()
const EVERY = [...new Set(FILES.flatMap(stringsOf))]
const WORDS = EVERY.filter(words => !headed(words))
// Hand-made pages beside them, for what the harvest may not hold: endings, colons, other scripts, and near misses.
const MORE = [
  '', ' ', '\n', '\n\n', 'Robusto', 'Robusto\n', '\nA story on an empty page.', 'Robusto\r\nStrength: Full\r\n',
  'Burn:', 'Burn: ', 'Strength:\nBurn:\n', 'Robusto\nBurn: Canoed, A long run\nStrength: Mild, Full\n\nA slow evening.\nRain on the roof.',
  'Cigar: Robusto', 'First third', 'First third: sweet', 'Halfway', 'Halfway: there', 'The halfway mark:', 'Thirds:', 'Note:', 'Retrohale:', 'Mouthfeel: Oily',
  '25 min', '25 min: it turned', 'After 25 min it turned.', '40%', '40%: in', 'Lit at 10:30 after dinner', 'Burn time: 45 min', 'Robusto\nBurn time: 1 h 15 min',
  '\u8a18\u9332\uff1a', 'Robusto\n\u30b9\u30c8\u30ec\u30f3\u30b0\u30b9\uff1a\u30d5\u30eb', '\u534a\u3070', '\u0662\u0665 \u062f\u0642\u064a\u0642\u0629',
  'Padr\u00f3n 1964\n\nWrapper: Maduro\nSt\u00e4rke: Voll\nFlavour: Cedar, Black pepper\nBurn time: 45\n\nIt got hot near the end.',
]
// And each that reads like a page (it opens a part, or runs over lines) under a name and over a story.
const SHAPED = WORDS.filter(words => words.length <= 400 && (words.includes('\n') || /^[^:\uff1a\n]{1,28}[:\uff1a]/.test(words)))
  .flatMap(words => [`Robusto\n${words}`, `${words}\n\nA slow evening.`, `\n${words}\n`])
const PAGES = [...new Set([...WORDS, ...MORE, ...SHAPED])].filter(words => !headed(words))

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

const titleBefore = (text: string): string => text.split('\n').find(line => line.trim())?.trim() ?? ''

// ── the proof ─────────────────────────────────────────────────────────

describe('the fixtures the rule is proved over', () => {
  it('are every string of every spec of the journal and of the scene, the thirds\u2019 own and the store\u2019s among them', () => {
    expect(FILES.length).toBeGreaterThanOrEqual(90)
    expect(FILES.some(file => /thirds[\\/]unsplit-rule\.spec\.ts$/.test(file))).toBe(true)
    expect(FILES.some(file => /journal-store\.spec\.ts$/.test(file))).toBe(true)
    expect(FILES.some(file => /pages-model\.spec\.ts$/.test(file))).toBe(true)
    expect(FILES.some(file => /draft\.spec\.ts$/.test(file))).toBe(true)
    expect(EVERY.length).toBeGreaterThan(5000)
    // Nearly all of them have no heading, wide as the net for one is.
    expect(WORDS.length).toBeGreaterThan(5000)
    expect(WORDS.filter(words => words.includes('\n')).length).toBeGreaterThan(150)
    expect(WORDS.filter(words => /^[^:\n]{1,28}:/m.test(words)).length).toBeGreaterThan(500)
    expect(EVERY.length - WORDS.length).toBeGreaterThan(20)
    expect(PAGES.length).toBeGreaterThan(WORDS.length + 1500)
  })
  it('and the net is wider than the code: nothing it lets through is read as a point, and what it holds back includes every page that is', () => {
    expect(differ(PAGES, words => [pointsOf(words, null), pointsOf(words, 45), pointsTold(words, null), pointsTold(words, 45, { whole: ['a clip'], porch: ['another'] })], () => [[], [], [], []])).toEqual([])
    const pointed = EVERY.filter(words => words.length <= 2000 && pointsOf(words, null).length > 0)
    expect(pointed.length).toBeGreaterThan(20)
    for (const words of pointed) expect(headed(words), JSON.stringify(words.slice(0, 120))).toBe(true)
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
    emptied: () => '',
    'a heading written by the edit': text => `${text}\n\n25 min:\nFlavour: Cedar`,
    shouted: text => text.toUpperCase(),
    wrapped: text => `\n${text}\n\n`,
  }
  for (const [name, edit] of Object.entries(EDITS)) {
    it(name, () => {
      expect(differ(PAGES, words => editPoint(words, null, edit, null), edit)).toEqual([])
      expect(differ(PAGES, words => editPoint(words, null, edit, 45), edit)).toEqual([])
    })
  }
  it('and it is the thirds\u2019 own edit of the whole smoke', () => {
    expect(differ(PAGES, words => editPoint(words, null, EDITS['a part']!, null), words => editThird(words, null, EDITS['a part']!))).toEqual([])
  })
  it('and of an id that is no point, nothing', () => {
    expect(differ(PAGES, words => editPoint(words, 'porch', EDITS['a part']!, null), words => words)).toEqual([])
    expect(differ(PAGES, words => openPoint(words, 'porch', 1, null), words => ({ text: words, caret: 1, wrote: false }))).toEqual([])
  })
})

describe('with no heading, the words are read as they always were', () => {
  it('they are the whole smoke\u2019s, and no point has any', () => {
    expect(differ(PAGES, words => pointText(words, null), words => words)).toEqual([])
    expect(differ(PAGES, words => [...THIRDS, ...POINT_NAMES, 'min-25', 'pct-40'].map(id => pointText(words, id)), () => ['', '', '', '', '', '', '', ''])).toEqual([])
    expect(differ(PAGES, words => [0, 3, words.length].map(caret => pointAt(words, caret)), () => [null, null, null])).toEqual([])
    expect(differ(PAGES.filter(words => !words.includes('\r')), words => pointSpan(words, 2), words => ({ point: null, from: 0, to: words.length }))).toEqual([])
    expect(differ(PAGES, words => [pointsTotal(words, null), pointsTotal(words, 45)], () => [60, 45])).toEqual([])
  })
  it('their title is their first line that says anything, as the thirds read it', () => {
    expect(differ(PAGES, pointTitleOf, titleBefore)).toEqual([])
    expect(differ(PAGES, pointTitleOf, titleOf)).toEqual([])
  })
  it('Done leaves them as they are', () => {
    expect(differ(PAGES, words => tidyPoints(words, [...THIRDS, ...POINT_NAMES, 'min-25']), words => words)).toEqual([])
    expect(differ(PAGES, words => tidyPoints(words, ['halfway'], { halfway: ['a clip'] }), words => words)).toEqual([])
  })
  it('set to be read by point, they are the whole smoke and nothing after it', () => {
    expect(differ(PAGES, words => pagePoints(words, PARTS), words => [{ point: null, lines: pageLines(words, PARTS) }])).toEqual([])
    expect(differ(PAGES, words => pagePoints(words, PARTS, 45, { whole: ['a clip'], porch: ['another'] }), words => [{ point: null, lines: pageLines(words, PARTS) }])).toEqual([])
  })
})

describe('with no heading, an entry tells what it told before there was a timeline', () => {
  const plain = (told: Told): [string, readonly unknown[]][] => [...told]
  const HELD = heldBy({ cigar: 'a kept cigar', aspects: { strength: ['mild'], burn: ['canoed', 'a-long-run'], flavour: ['cedar'], [TIMEPIECE_WORD]: ['burn-45'] }, ratings: { draw: 4 }, minutes: 45, when: 7 })
  const whole = (at: ReturnType<typeof toldAt>): unknown => [plain(at.told), [...at.since], [...at.changed], at.inView]

  it('with no place asked for, exactly what `toldOf` tells, and nothing in view', () => {
    expect(differ(PAGES, words => whole(toldAt(words, PARTS)), words => [plain(toldOf(words, PARTS)), [], [], null])).toEqual([])
    expect(differ(PAGES, words => whole(toldAt(words, PARTS, HELD)), words => [plain(toldOf(words, PARTS, HELD)), [], [], null])).toEqual([])
    expect(differ(PAGES, words => whole(toldAt(words, PARTS, HELD, true, null, 45)), words => [plain(toldOf(words, PARTS, HELD, true)), [], [], null])).toEqual([])
    expect(differ(PAGES, words => whole(toldAt(words, PARTS, HELD, false, null, null)), words => [plain(toldOf(words, PARTS, HELD, false, null)), [], [], null])).toEqual([])
  })
  it('at any place, that and how much has burned, and nothing in view', () => {
    const { minutes: MINUTES } = JOURNAL_ENTRY_FIELDS
    const burnt = (told: Told, t: number, total: number | null): unknown => [BURNT_WORD, [burntAt(t, total ?? (told.get(MINUTES)?.at(-1) as number | undefined) ?? null)]]
    for (const t of [0, 0.37, 1]) {
      expect(differ(PAGES, words => whole(toldAt(words, PARTS, undefined, false, t)), words => { const told = toldOf(words, PARTS); return [[...plain(told), burnt(told, t, null)], [], [], null] })).toEqual([])
      expect(differ(PAGES, words => whole(toldAt(words, PARTS, HELD, false, t, null)), words => { const told = toldOf(words, PARTS, HELD); return [[...plain(told), burnt(told, t, null)], [], [], null] })).toEqual([])
    }
    expect(differ(PAGES, words => whole(toldAt(words, PARTS, HELD, true, 0.55, 90)), words => { const told = toldOf(words, PARTS, HELD, true); return [[...plain(told), burnt(told, 0.55, 90)], [], [], null] })).toEqual([])
  })
})
