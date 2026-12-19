// revolucionstyle.com/decor/artifacts/scroll/scroll.spec.ts
//
// THE SCROLL, AS AN ARTIFACT DIRECTORY (plan 5.1). It states what the
// contract asks (a role, a schema, a still, fixtures, its words) and
// conforms; its bee offers the word with that role and brings the scroll
// only when the registry is asked to; the bee imports none of the scroll's
// code; and nothing in the directory reaches into another artifact.
//
// THE SHEET NEVER LOSES A WORD (plan 9.2, W1-22): its words are set by the
// journal's one text engine, a page of whole lines at a time, as many pages
// as they need, every letter on exactly one line, in the hand of the look
// and the inks of the paper; and the page painter paints every line of every
// page it is asked for, with the page's number when there is more than one.
// The measurer is a stand-in (jsdom has canvases and no brush), so what is
// proven is the setting and the painting, not a browser's font.
//
// Conformance here is what is STATED. Making, stepping, writing on and
// letting go of each fixture needs a renderer (`conformDecor` with a lent
// context) and is not run in this spec.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorRole } from '../../kit/decor.js'
import type { TextMeasurer } from '../../kit/text-layout.js'
import { LOOK, TYPE, wordInk } from '../../look/journal-look.js'
import type * as P from '@pixi/3d'
import type { DecorContext } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { PEN_COPIES, ROLLERS_MADE_AT, halveCopies, handsCopies, paintScrollPage, penOn, scrollDecor } from './scroll-decor.js'
import {
  INVITATION_INK, SHEET_LINE, SHEET_MEASURE, SHEET_PER_PAGE, SHEET_ROOM, SHEET_HAND_SIZE, SheetLeaves, typesetSheet,
  type SheetTypeset,
} from './scroll-type.js'
import { letters } from '../../kit/parts/letters.js'
import { SCROLL_KEYS, scrollWord } from './scroll-words.js'
import { scrollFixtures } from './scroll.fixtures.js'
import WORDS from './words/words.json'
import WRITING_WORDS from '../../scene/writing/words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/ScrollDecorDrone'

/** The hive's IoC as far as a bee asks of it: the first registration of a
 *  key wins, and `whenReady` waits for a key that is not there yet. */
function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    services,
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      const ready = waiting.get(key) ?? []
      waiting.delete(key)
      for (const then of ready) then(value)
    },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

/** The modules a source runs at load: every value `import`/`export … from`
 *  and every bare `import '…'`. Type-only imports are erased and left out. */
function loadedAtLoad(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const out: string[] = []
  for (const m of code.matchAll(/^\s*(import|export)\s+(type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    if (m[2]) continue
    const named = /^\{([^}]*)\}$/.exec(m[3]!.trim())
    const typesOnly = m[1] === 'import' && !!named
      && named[1]!.split(',').map(part => part.trim()).filter(Boolean).every(part => part.startsWith('type '))
    if (!typesOnly) out.push(m[4]!)
  }
  for (const m of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) out.push(m[1]!)
  return out
}

/** Every module a source names, at load or later. */
const named = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

describe('the scroll', () => {
  it('states its role, its schema and its still, and conforms with its fixtures', () => {
    expect(scrollDecor.role).toBe('surface')
    expect(scrollDecor.schema).toEqual({})
    expect(scrollDecor.still).toEqual({ at: 4 })
    expect(scrollFixtures.some(fixture => !!fixture.words)).toBe(true)
    expect(conformDecor(scrollDecor, scrollFixtures)).toEqual([])
  })

  it('reads in its own words, by its keys', () => {
    expect(scrollDecor.name).toBe('scroll')
    expect(scrollDecor.label).toBe('a parchment scroll')
    expect(scrollDecor.labelKey).toBe(SCROLL_KEYS.label)
    expect(scrollDecor.hint).toBe('Press the page to write on it; press a roller to roll it up; press the ribbon to turn the page.')
    expect(scrollDecor.hintKey).toBe(SCROLL_KEYS.hint)
    expect(scrollDecor.aspect).toBeUndefined()
  })

  it('is shown bare, with words, as an entry, and with more than a page', () => {
    expect(scrollFixtures.map(fixture => fixture.name)).toEqual(['blank', 'written', 'entry', 'two pages'])
    const long = scrollFixtures.find(fixture => fixture.name === 'two pages')!.words!
    expect(typesetSheet(long, '', halfEm).pages).toBeGreaterThan(1)
  })
})

// ── setting the words ─────────────────────────────────────────────────

/** A brush's measure, faked the way a browser answers: a wide letter (an
 *  ideograph, a kana) is a whole em, any other letter half of one. */
const pxOf = (font: string): number => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 10)
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u
const halfEm: TextMeasurer = {
  width: (text, font) => letters(text).reduce((sum, cluster) => sum + (WIDE.test(cluster) ? 1 : 0.5) * pxOf(font), 0),
}

/** Every line is the text it says it is, the lines run end to end over the
 *  whole text, and every letter that is not a space or a break is painted. */
function keepsEveryWord(set: SheetTypeset): void {
  const text = set.text
  expect(set.lines[0]!.start).toBe(0)
  expect(set.lines.at(-1)!.end).toBe(text.length)
  set.lines.forEach((line, i) => {
    expect(text.slice(line.start, line.start + line.text.length), `line ${i}`).toBe(line.text)
    if (i) expect(line.start, `line ${i} starts where the one before ended`).toBe(set.lines[i - 1]!.end)
    // What is between the painted text and the next line is spaces and a break, nothing else.
    expect(text.slice(line.start + line.text.length, line.end), `line ${i}`).toMatch(/^[\s\u2028\u2029]*$/u)
    expect(line.width, `line ${i} fits the measure`).toBeLessThanOrEqual(SHEET_MEASURE + 1e-6)
    expect(line.page).toBe(Math.floor(i / SHEET_PER_PAGE))
    expect(line.row).toBe(i % SHEET_PER_PAGE)
    // Its inks cover what it paints, end to end.
    expect(line.runs[0]!.start).toBe(line.start)
    expect(line.runs.at(-1)!.end).toBe(line.start + line.text.length)
  })
  expect(set.pages).toBe(Math.max(1, Math.ceil(set.lines.length / SHEET_PER_PAGE)))
  const painted = set.lines.map(line => line.text).join('').replace(/\s+/gu, '')
  expect(painted).toBe(text.replace(/\s+/gu, ''))
}

describe('the scroll\'s words, set', () => {
  it('writes in the look\'s hand, one line of it to the sheet\'s ruling', () => {
    const set = typesetSheet('Padrón 1964', '', halfEm)
    expect(set.line).toBeCloseTo(SHEET_LINE, 6)
    expect(set.size).toBeCloseTo(SHEET_LINE / TYPE.hand.line, 6)
    expect(SHEET_HAND_SIZE).toBeCloseTo(SHEET_LINE / TYPE.hand.line, 9)
    expect(set.tracking).toBeCloseTo(set.size * TYPE.hand.tracking, 6)
    expect(set.font).toContain('italic')
    expect(set.font).toContain('"Source Serif 4"')
    expect(set.font).not.toContain('cursive')
    // A page holds whole lines, and as many as its room has.
    expect(SHEET_PER_PAGE).toBe(Math.floor(SHEET_ROOM / SHEET_LINE))
    expect(SHEET_PER_PAGE).toBe(12)
  })

  it('never loses a word, however long the words run: they go on to a second page, and a third', () => {
    const story = Array.from({ length: 40 }, (_, i) => `Line ${i + 1}: cedar, cocoa and a long slow draw that keeps on going past the edge of the measure`).join('\n')
    const set = typesetSheet(story, '', halfEm)
    keepsEveryWord(set)
    expect(set.pages).toBeGreaterThanOrEqual(3)
    expect(set.lines.filter(line => line.page === 0)).toHaveLength(SHEET_PER_PAGE)
  })

  it('breaks a word wider than the measure between two letters, and keeps every letter', () => {
    const set = typesetSheet('Name\n' + 'x'.repeat(400), '', halfEm)
    keepsEveryWord(set)
    expect(set.lines.length).toBeGreaterThan(3)
  })

  it('keeps empty lines and the spaces typed at a line\'s start', () => {
    const set = typesetSheet('Name\n\n\n   indented\n', '', halfEm)
    keepsEveryWord(set)
    expect(set.lines.map(line => line.text)).toEqual(['Name', '', '', '   indented', ''])
  })

  it('writes the name in the name\'s red, a part\'s word in that word\'s ink, the rest in the loud ink', () => {
    const set = typesetSheet('  \nPadrón 1964\nFlavour: cocoa and cedar\nan even burn', '', halfEm)
    expect(set.name).toBe(1)
    const of = (paragraph: number) => set.lines.filter(line => line.paragraph === paragraph).flatMap(line => line.runs)
    expect(of(1).map(run => run.ink)).toEqual([LOOK.nameRed])
    const part = of(2)
    expect(part[0]!.ink).toBe(wordInk('Flavour'))
    expect(set.text.slice(part[0]!.start, part[0]!.end)).toBe('Flavour:')
    expect(part.slice(1).every(run => run.ink === LOOK.inkLoud)).toBe(true)
    expect(of(3).map(run => run.ink)).toEqual([LOOK.inkLoud])
    // The same part's word, however it is typed, wears the same ink.
    const again = typesetSheet('X\n  FLAVOUR : smoke', '', halfEm)
    expect(again.lines[1]!.runs.find(run => run.ink !== LOOK.inkLoud)!.ink).toBe(wordInk('flavour '))
  })

  it('says its invitation in the plain ink while there are no words, and never pages it', () => {
    // Quiet by its italic and its wording; its ink reads on the sheet as
    // the words do.
    expect(INVITATION_INK).toBe(LOOK.inkPlain)
    const set = typesetSheet('', 'Press here and tell this cigar’s story.', halfEm)
    expect(set.invitation).toBe(true)
    expect(set.lines.flatMap(line => line.runs).every(run => run.ink === INVITATION_INK)).toBe(true)
    const none = typesetSheet('', '', halfEm)
    expect(none.lines).toHaveLength(1)
    expect(none.pages).toBe(1)
  })

  it('sets the longest sample of each of the fourteen locales, run past a page, and cuts nothing', () => {
    const invites = Object.fromEntries(Object.entries(WRITING_WORDS as Record<string, Record<string, string>>)
      .map(([locale, words]) => [locale, words['journal.writing.invite']!]))
    expect(Object.keys(invites).sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    for (const [locale, invite] of Object.entries(invites)) {
      // A name, then the sample as many times as it takes to fill two pages.
      const words = [`${locale.toUpperCase()} 1964`, ...Array.from({ length: 8 }, () => invite)].join('\n')
      const set = typesetSheet(words, '', halfEm)
      keepsEveryWord(set)
      expect(set.pages, locale).toBeGreaterThan(1)
      if (locale === 'ar') expect(set.lines.slice(1).every(line => line.direction === 'rtl')).toBe(true)
      if (locale === 'ar' || locale === 'hi') expect(set.tracking, `${locale}: joined letters are not spaced`).toBe(0)
    }
  })
})

// ── painting a page ───────────────────────────────────────────────────

interface Painted { readonly text: string; readonly x: number; readonly y: number; readonly fill: unknown; readonly font: string; readonly direction: string; readonly align: string }

/** A canvas brush that keeps every word it is asked to paint. */
class Brush {
  font = '10px serif'
  letterSpacing = '0px'
  fillStyle: unknown = ''
  strokeStyle: unknown = ''
  lineWidth = 1
  lineJoin = 'miter'
  textAlign = 'start'
  textBaseline = 'alphabetic'
  direction = 'inherit'
  readonly words: Painted[] = []
  /** Every word gone over with the pen, with the pen's width. */
  readonly strokes: (Painted & { readonly width: number })[] = []
  readonly #saved: { font: string; align: string; direction: string }[] = []
  save(): void { this.#saved.push({ font: this.font, align: this.textAlign, direction: this.direction }) }
  restore(): void { const was = this.#saved.pop(); if (was) { this.font = was.font; this.textAlign = was.align; this.direction = was.direction } }
  measureText(text: string) {
    const size = pxOf(this.font)
    return { width: halfEm.width(text, this.font), fontBoundingBoxAscent: size * 0.9, fontBoundingBoxDescent: size * 0.3 }
  }
  fillText(text: string, x: number, y: number): void {
    this.words.push({ text, x, y, fill: this.fillStyle, font: this.font, direction: this.direction, align: this.textAlign })
  }
  strokeText(text: string, x: number, y: number): void {
    this.strokes.push({ text, x, y, fill: this.strokeStyle, font: this.font, direction: this.direction, align: this.textAlign, width: this.lineWidth })
  }
  createLinearGradient() { return { addColorStop(): void {} } }
  beginPath(): void {}
  moveTo(): void {}
  lineTo(): void {}
  closePath(): void {}
  stroke(): void {}
  fill(): void {}
}

describe('the page the scroll is turned to', () => {
  const story = ['Padrón 1964', ...Array.from({ length: 30 }, (_, i) => `Part ${i}: cocoa and cedar, a slow even burn and a long finish`)].join('\n')

  it('is held to the pages its words fill, so it is turned only after they are written', () => {
    const leaves = new SheetLeaves(halfEm)
    const pages = typesetSheet(story, '', halfEm).pages
    expect(pages).toBeGreaterThan(2)
    // Before the words, the one page an empty sheet has.
    expect(leaves.show(pages - 1)).toBe(false)
    expect(leaves.shown).toBe(0)
    // Words first, then the page: the last page, and its number reads so.
    leaves.write(story)
    expect(leaves.show(pages - 1)).toBe(true)
    expect(leaves.shown).toBe(pages - 1)
    const brush = new Brush()
    paintScrollPage(brush as unknown as CanvasRenderingContext2D, leaves.set, leaves.shown)
    const folio = brush.words.filter(word => word.font !== leaves.set.font)
    expect(folio.map(word => word.text)).toEqual([scrollWord(SCROLL_KEYS.folio, { page: pages, pages })])
  })

  it('stays on its page while the words keep it, and comes back to the last when they shrink', () => {
    const leaves = new SheetLeaves(halfEm)
    leaves.write(story)
    leaves.show(1)
    leaves.write(story + '\nmore')
    expect(leaves.shown).toBe(1)
    leaves.again()
    expect(leaves.shown).toBe(1)
    leaves.write('Padrón 1964')
    expect(leaves.shown).toBe(0)
    expect(leaves.show(Number.NaN)).toBe(false)
    expect(leaves.show(-3)).toBe(false)
  })

  it('keeps its invitation when only its words are written again', () => {
    const leaves = new SheetLeaves(halfEm)
    leaves.write('', 'Press here.')
    expect(leaves.set.invitation).toBe(true)
    leaves.write('')
    expect(leaves.set.text).toBe('Press here.')
  })
})

describe('the scroll\'s page, painted', () => {
  const story = ['Padrón 1964', ...Array.from({ length: 20 }, (_, i) => `Part ${i}: cocoa and cedar, a slow even burn and a long finish`)].join('\n')

  it('paints every line of every page, on the sheet\'s ruling, and nothing more', () => {
    const set = typesetSheet(story, '', halfEm)
    expect(set.pages).toBeGreaterThan(1)
    const all: string[] = []
    for (let page = 0; page < set.pages; page++) {
      const brush = new Brush()
      paintScrollPage(brush as unknown as CanvasRenderingContext2D, set, page)
      const lines = set.lines.filter(line => line.page === page)
      const hand = brush.words.filter(word => word.font === set.font)
      // Each line is painted run by run, and the runs make the line.
      const byRow = new Map<number, string>()
      for (const word of hand) byRow.set(word.y, (byRow.get(word.y) ?? '') + word.text)
      expect([...byRow.values()]).toEqual(lines.filter(line => line.text).map(line => line.text))
      // One baseline a line apart.
      const ys = [...byRow.keys()]
      ys.slice(1).forEach((y, i) => expect(y - ys[i]!).toBeCloseTo(SHEET_LINE, 6))
      all.push(...byRow.values())
      // The page's number, under the words.
      const folio = brush.words.filter(word => word.font !== set.font)
      expect(folio.map(word => word.text)).toEqual([scrollWord(SCROLL_KEYS.folio, { page: page + 1, pages: set.pages })])
      expect(folio[0]!.fill).toBe(LOOK.inkQuiet)
      expect(folio[0]!.y).toBeGreaterThan(ys.at(-1)!)
      // The number is gone over with the pen too, so it reads where the words do.
      expect(brush.strokes.filter(word => word.font !== set.font).map(word => word.text)).toEqual(folio.map(word => word.text))
    }
    expect(all.join('').replace(/\s+/gu, '')).toBe(story.replace(/\s+/gu, ''))
  })

  it('paints the name in red and the page with no number while it holds one page', () => {
    const set = typesetSheet('Padrón 1964\nFlavour: cocoa', '', halfEm)
    const brush = new Brush()
    paintScrollPage(brush as unknown as CanvasRenderingContext2D, set, 0)
    expect(brush.words[0]).toMatchObject({ text: 'Padrón 1964', fill: LOOK.nameRed })
    expect(brush.words.map(word => word.text)).toEqual(['Padrón 1964', 'Flavour:', ' cocoa'])
    expect(brush.words[1]!.fill).toBe(wordInk('Flavour'))
  })

  it('goes over every word once with the pen, in the word\'s own ink, at the same place', () => {
    const set = typesetSheet('Padrón 1964\nFlavour: cocoa\nthen a long, slow, even burn', '', halfEm)
    const brush = new Brush()
    paintScrollPage(brush as unknown as CanvasRenderingContext2D, set, 0)
    const hand = brush.words.filter(word => word.font === set.font)
    expect(brush.strokes.filter(word => word.font === set.font).map(({ width: _, ...word }) => word)).toEqual(hand)
    for (const stroke of brush.strokes) expect(stroke.width).toBeGreaterThan(1)
    for (const stroke of brush.strokes) expect(stroke.width).toBeLessThan(2)
  })

  it('presses harder on the smaller copies of the page, so a word keeps its ink however small it is drawn', () => {
    // Seen close, and at half its size, the fountain pen's own line.
    expect(penOn(1)).toBeGreaterThan(1)
    expect(penOn(1)).toBeLessThan(2)
    expect(penOn(0.5)).toBe(penOn(1))
    // On every smaller copy, at least most of a pixel of that copy.
    for (const scale of [0.5, 0.25, 0.125, 1 / 16, 1 / 32]) expect(penOn(scale) * scale).toBeGreaterThanOrEqual(0.7 - 1e-9)
    expect(penOn(0.125)).toBeGreaterThan(penOn(0.25))
    const set = typesetSheet('Padrón 1964\nFlavour: cocoa', '', halfEm)
    const brush = new Brush()
    paintScrollPage(brush as unknown as CanvasRenderingContext2D, set, 0, undefined, penOn(0.125))
    for (const stroke of brush.strokes) expect(stroke.width).toBe(penOn(0.125))
  })

  it('hands the library its own smaller copies only where it writes them as pixels', () => {
    expect(handsCopies({ VERSION: '8.23.0' })).toBe(true)
    expect(handsCopies({ VERSION: '8.24.1' })).toBe(true)
    expect(handsCopies({ VERSION: '9.0.0' })).toBe(true)
    // Older, it would hand them to the GPU as a compressed picture.
    expect(handsCopies({ VERSION: '8.22.4' })).toBe(false)
    expect(handsCopies({ VERSION: '8.17.0' })).toBe(false)
    expect(handsCopies({})).toBe(false)
  })

  it('paints a right-to-left line from the right', () => {
    const set = typesetSheet('اسم\nالنكهة: كاكاو وأرز', '', halfEm)
    const brush = new Brush()
    paintScrollPage(brush as unknown as CanvasRenderingContext2D, set, 0)
    expect(brush.words.every(word => word.direction === 'rtl' && word.align === 'right')).toBe(true)
  })
})

// ── the scroll, made (a stand-in renderer) ────────────────────────────
//
// Made with lent libraries that only write down what they were asked: the
// ribbon's leather is made only once there is a page to turn to, the
// ribbon, its leather and the room round it each turn the page, a ribbon
// whose leather cannot be made still leaves a page in reach, and the page
// is shown at once and finished as the scroll hangs.

/** Every word the scroll's brushes painted, in order. */
const inked: string[] = []
/** When true, the next material made throws, as a device that cannot make it would. */
let materialsFail = false

function canvasBrush(width: number, height: number): unknown {
  const kept: Record<string | symbol, unknown> = {
    canvas: { width, height },
    measureText: (text: string) => ({ width: [...text].length * 6 }),
    fillText: (text: string) => { inked.push(text) },
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) }),
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({ setTransform() {} }),
  }
  return new Proxy(kept, {
    get: (target, key) => (key in target ? target[key] : () => undefined),
    set: (target, key, value) => { target[key] = value; return true },
  })
}

class Spot3 {
  x = 0; y = 0; z = 0
  set(x: number, y = x, z = x): this { this.x = x; this.y = y; this.z = z; return this }
}
class Node3D {
  label = ''
  visible = true
  parent: Node3D | null = null
  readonly children: Node3D[] = []
  readonly position = new Spot3()
  readonly rotation = new Spot3()
  readonly scale = new Spot3().set(1, 1, 1)
  constructor(options: { parent?: Node3D } = {}) { options.parent?.addChild(this) }
  addChild(child: Node3D): Node3D { child.parent?.children.splice(child.parent.children.indexOf(child), 1); child.parent = this; this.children.push(child); return child }
  destroy(options?: { children?: boolean }): void { if (options?.children) for (const child of [...this.children]) child.destroy(options) }
}
class Shape {
  constructor(readonly options: unknown = {}) {}
  destroy(): void {}
}
const madeMaterials: Made[] = []
class Made {
  label = ''
  uvTransform: unknown
  destroyed = 0
  constructor(readonly options: Record<string, unknown> = {}) {
    if (materialsFail) throw new Error('no such material here')
    this.uvTransform = options['uvTransform']
    madeMaterials.push(this)
  }
  clone(over: Record<string, unknown> = {}): this {
    const Kind = this.constructor as new (options: Record<string, unknown>) => this
    return new Kind({ ...this.options, ...over })
  }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class Mesh3D extends Node3D {
  material: Made
  constructor(options: { geometry: Shape; material: Made; parent?: Node3D }) {
    super(options)
    this.material = options.material
  }
}
class StandInSource {
  updates = 0
  constructor(readonly options: Record<string, unknown>) {}
  update(): void { this.updates++ }
  destroy(): void {}
}
class StandInTexture {
  destroyed = 0
  constructor(readonly options: { source: StandInSource }) {}
  get source(): StandInSource { return this.options.source }
  destroy(): void { this.destroyed++ }
}
class StandInMatrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  set(a: number, b: number, c: number, d: number, tx: number, ty: number): this { Object.assign(this, { a, b, c, d, tx, ty }); return this }
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

/** The libraries, lent: Pixi as old as one that makes a picture's smaller
 *  copies itself, or as new as one that is handed them (`copied`). */
function lentLibraries(copied: boolean): DecorContext {
  const pixi: Record<string, unknown> = {
    Texture: StandInTexture, CanvasSource: StandInSource, BufferImageSource: StandInSource, Matrix: StandInMatrix,
    ...(copied ? { VERSION: '8.23.0', CompressedSource: StandInSource } : { VERSION: '8.17.0' }),
  }
  return {
    pixi,
    p3d: { Container3D: Node3D, Mesh3D, Geometry3D: Shape, PlaneGeometry: Shape, Material3D, PhongMaterial, FlatMaterial },
  } as unknown as DecorContext
}

/** The scene's handle as far as the scroll asks: its tier, calm, and its
 *  words said with their numbers, so the page's number can be read back. */
function scrollScene(calm: boolean, tier: 'low' | 'mid' = 'low') {
  return {
    version: 3, word: 'scroll', anchor: 'surface', level: 0, tier, calm, look: LOOK,
    t: (key: string, params?: Record<string, string | number>) => (params && 'page' in params ? `page ${params['page']} of ${params['pages']}` : key),
  } as unknown as DecorScene
}

const madeScroll = (copied: boolean, calm = true, tier: 'low' | 'mid' = 'low') => {
  const made = scrollDecor.make({ ...lentLibraries(copied), scene: scrollScene(calm, tier) } as DecorContext)
  const node = made.node as unknown as Node3D
  const meshes = node.children.filter((child): child is Mesh3D => child instanceof Mesh3D)
  // The sheet is made first; the room round the ribbon is the one unseen pad.
  const sheet = meshes[0]!
  const reach = meshes.find(mesh => mesh.material instanceof FlatMaterial && mesh.material.options['alpha'] === 0)!
  // The ribbon is the one container that holds nothing while there is one page.
  const ribbon = node.children.find(child => !(child instanceof Mesh3D) && child.children.length === 0)!
  return { made, node, sheet, reach, ribbon }
}

/** The page the sheet shows now, as the last page number it painted says. */
const shownPage = (): string | undefined => [...inked].reverse().find(word => word.startsWith('page '))

const manyPages = scrollFixtures.find(fixture => fixture.name === 'two pages')!.words!.repeat(3)

describe('the scroll, made', () => {
  beforeEach(() => {
    inked.length = 0
    madeMaterials.length = 0
    materialsFail = false
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
      return kind === '2d' ? canvasBrush(this.width, this.height) as never : null
    } as never)
  })
  afterEach(() => { vi.restoreAllMocks(); materialsFail = false })

  it('makes no leather for a scroll of one page, and hangs the ribbon in it once there is a second', () => {
    const { made, ribbon, reach } = madeScroll(false)
    made.write?.('Cedar and cocoa; an even burn.')
    expect(madeMaterials.some(material => material.label.startsWith('journal:leather'))).toBe(false)
    expect(ribbon.visible).toBe(false)
    expect(reach.visible).toBe(false)
    made.write?.(manyPages)
    expect(ribbon.visible).toBe(true)
    expect(reach.visible).toBe(true)
    expect(ribbon.children).toHaveLength(1)
    expect((ribbon.children[0] as Mesh3D).material.label.startsWith('journal:leather')).toBe(true)
    // Written again, it is the same ribbon: its leather is made once.
    made.write?.(`${manyPages} More.`)
    expect(ribbon.children).toHaveLength(1)
    expect(madeMaterials.filter(material => material.label.startsWith('journal:leather'))).toHaveLength(1)
    made.dispose()
  })

  it('turns to the next page by the ribbon, its leather, or the room round it, the last back to the first', () => {
    const { made, ribbon, reach } = madeScroll(false)
    made.write?.(manyPages)
    const pages = Number(/of (\d+)/.exec(shownPage()!)![1])
    expect(pages).toBeGreaterThan(1)
    expect(shownPage()).toBe(`page 1 of ${pages}`)
    const leather = ribbon.children[0] as unknown as P.Container3D
    for (const [i, part] of [leather, ribbon as unknown as P.Container3D, reach as unknown as P.Container3D].entries()) {
      expect(made.tap?.(part), `press ${i}`).toBeUndefined()
      expect(shownPage(), `press ${i}`).toBe(`page ${((i + 1) % pages) + 1} of ${pages}`)
    }
    made.dispose()
  })

  it('turns as it rolls, where more motion is welcome: up, to the next page, and down again', () => {
    const { made, reach } = madeScroll(false, false)
    made.write?.(manyPages)
    for (let i = 0; i < 120; i++) made.update(1 / 30, i / 30)
    expect(shownPage()).toMatch(/^page 1 of/)
    made.tap?.(reach as unknown as P.Container3D)
    for (let i = 0; i < 120; i++) made.update(1 / 30, 4 + i / 30)
    expect(shownPage()).toMatch(/^page 2 of/)
    made.dispose()
  })

  it('leaves the page in reach where the ribbon\'s leather cannot be made', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { made, ribbon, reach } = madeScroll(false)
    materialsFail = true
    expect(() => made.write?.(manyPages)).not.toThrow()
    materialsFail = false
    expect(ribbon.children).toHaveLength(0)
    expect(reach.visible).toBe(true)
    made.tap?.(reach as unknown as P.Container3D)
    expect(shownPage()).toMatch(/^page 2 of/)
    expect(warned).toHaveBeenCalled()
    made.dispose()
  })

  it('shows its page at once, and becomes its copies at every size as it hangs, where the library takes them', () => {
    const { made, sheet } = madeScroll(true, true, 'mid')
    made.write?.('Cedar and cocoa; an even burn.')
    const first = sheet.material
    const shown = first.options['baseColorTexture'] as StandInTexture
    // Made, the page is one picture whose smaller copies the library makes.
    expect(shown.source.options['autoGenerateMipmaps']).toBe(true)
    for (let i = 0; i < 40; i++) made.update(1 / 60, i / 60)
    // Hung a while, the sheet wears its own copies, a material of its own.
    expect(sheet.material).not.toBe(first)
    expect(first.destroyed).toBe(1)
    expect(shown.destroyed).toBe(1)
    const copies = (sheet.material.options['baseColorTexture'] as StandInTexture).source.options['resource'] as Uint8Array[]
    expect(copies.length).toBeGreaterThan(PEN_COPIES)
    expect(sheet.material.uvTransform).toBe(first.uvTransform)
    // Its relief is laid on once whole: the normal map's source was told.
    const relief = sheet.material.options['normalTexture'] as StandInTexture
    expect(relief.source.updates).toBeGreaterThan(0)
    made.dispose()
  })

  it('makes its rollers with the least tier\'s pictures, and paints each at the sheet\'s tier first as it hangs', () => {
    const { made, node } = madeScroll(true, true, 'mid')
    const rollers = node.children.filter(child => !(child instanceof Mesh3D) && child.children.length === 3) as Node3D[]
    expect(rollers).toHaveLength(2)
    const wearing = () => rollers.flatMap(one => one.children.map(part => (part as Mesh3D).material))
    const madeFirst = wearing()
    const paper = () => madeMaterials.filter(material => material.label.startsWith('journal:paper:edge'))
    const brass = () => madeMaterials.filter(material => material.label.startsWith('journal:brass'))
    // Made: one paper and one brass, at the least tier, worn by both rollers.
    expect(ROLLERS_MADE_AT).toBe('low')
    expect(paper()).toHaveLength(1)
    expect(brass()).toHaveLength(1)
    // The first frame paints the paper again at the sheet's tier, the next the brass.
    made.update(1 / 60, 0)
    expect(paper()).toHaveLength(2)
    expect(brass()).toHaveLength(1)
    expect(paper()[0]!.destroyed).toBe(1)
    made.update(1 / 60, 1 / 60)
    expect(brass()).toHaveLength(2)
    expect(brass()[0]!.destroyed).toBe(1)
    // Every part of both rollers wears the new one, and the barrel keeps its lay.
    const now = wearing()
    expect(now.every(material => !madeFirst.includes(material))).toBe(true)
    expect(now.filter(material => material === paper()[1])).toHaveLength(2)
    expect(now.filter(material => material === brass()[1])).toHaveLength(4)
    expect(paper()[1]!.uvTransform).toEqual(paper()[0]!.uvTransform)
    // Nothing is painted again after.
    for (let i = 2; i < 40; i++) made.update(1 / 60, i / 60)
    expect(paper()).toHaveLength(2)
    expect(brass()).toHaveLength(2)
    made.dispose()
  })

  it('paints its rollers once where the scene is at the least tier', () => {
    const { made } = madeScroll(true, true, 'low')
    for (let i = 0; i < 40; i++) made.update(1 / 60, i / 60)
    expect(madeMaterials.filter(material => material.label.startsWith('journal:paper:edge'))).toHaveLength(1)
    expect(madeMaterials.filter(material => material.label.startsWith('journal:brass'))).toHaveLength(1)
    made.dispose()
  })

  it('keeps one picture where the library makes the smaller copies itself', () => {
    const { made, sheet } = madeScroll(false)
    const first = sheet.material
    for (let i = 0; i < 40; i++) made.update(1 / 60, i / 60)
    expect(sheet.material).toBe(first)
    made.dispose()
  })
})

describe('the page\'s smaller copies', () => {
  const copy = (width: number, height: number, fill?: (x: number, y: number) => number[]) => {
    const bytes = new Uint8Array(width * height * 4)
    if (fill) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) bytes.set(fill(x, y), (y * width + x) * 4)
    return { canvas: { width, height } as HTMLCanvasElement, bytes }
  }

  it('halves each from the one before, four texels made one, odd sides and single rows included', () => {
    const chain = [copy(4, 3, (x, y) => [x * 40, y * 80, 200, x === 0 ? 0 : 255]), copy(2, 1), copy(1, 1)]
    halveCopies(chain, 0)
    // (0,0),(1,0),(0,1),(1,1): reds 0,40,0,40; greens 0,0,80,80; alphas 0,255,0,255.
    expect([...chain[1]!.bytes.slice(0, 4)]).toEqual([20, 40, 200, 128])
    expect([...chain[1]!.bytes.slice(4, 8)]).toEqual([100, 40, 200, 255])
    expect([...chain[2]!.bytes]).toEqual([60, 40, 200, 192])
  })

  it('leaves the copies above the one it starts from as they are', () => {
    const chain = [copy(2, 2, () => [9, 9, 9, 9]), copy(1, 1, () => [1, 2, 3, 4])]
    halveCopies(chain, 1)
    expect([...chain[1]!.bytes]).toEqual([1, 2, 3, 4])
  })
})

describe('the scroll\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the word with its role, and brings the scroll only when the registry is asked to', async () => {
    await import('./scroll.drone.js')
    // The registry's own bee may load after this one.
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['scroll'])
    expect(registry.roleOf('scroll')).toBe('surface')
    expect(registry.named('scroll')).toBeUndefined()

    const [brought] = await registry.load(['scroll'])
    expect(brought?.name).toBe('scroll')
    expect(brought?.label).toBe(scrollDecor.label)
    expect(decorRole(brought!)).toBe('surface')
    expect(registry.named('scroll')).toBe(brought)
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./scroll.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.ScrollDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the scroll\'s directory', () => {
  it('has the parts every artifact has', () => {
    const names = readdirSync(here)
    for (const part of ['scroll.drone.ts', 'scroll-decor.ts', 'scroll.fixtures.ts', 'scroll.spec.ts']) expect(names).toContain(part)
  })

  it('has its words/ fragment in all fourteen locales, every key under journal.scroll and every text said', () => {
    expect(readdirSync(join(here, 'words'))).toContain('words.json')
    const fragment = WORDS as Record<string, Record<string, string>>
    expect(Object.keys(fragment).sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    const keys = Object.keys(fragment.en!).sort()
    expect(keys).toEqual(Object.values(SCROLL_KEYS).sort())
    const tokens = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]!).sort()
    for (const [locale, words] of Object.entries(fragment)) {
      expect(Object.keys(words).sort(), locale).toEqual(keys)
      for (const key of keys) {
        expect(key.startsWith('journal.scroll.')).toBe(true)
        expect(words[key]!.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
        expect(tokens(words[key]!), `${locale} ${key}`).toEqual(tokens(fragment.en![key]!))
      }
    }
    // Never a bare key: where nobody has the word, its English.
    expect(scrollWord(SCROLL_KEYS.folio, { page: 2, pages: 3 }, key => key)).toBe('2 / 3')
    expect(scrollWord(SCROLL_KEYS.label, undefined, () => 'un rollo de pergamino')).toBe('un rollo de pergamino')
  })

  it('names no colour of its own: every colour is the look\'s', () => {
    for (const path of sourcesHere().filter(path => !/\.spec\.ts$/.test(path))) {
      const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(code, path).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/)
    }
  })

  it('registers from its bee only, and the bee brings the scroll\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'scroll.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./scroll-decor.js\')')

    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
  })
})
