// revolucionstyle.com/decor/kit/text-layout.spec.ts
//
// One way to measure and break lines: the painted sheet (a canvas brush) and
// the box you type in (an element in the page) ask the same engine, so the
// same text breaks at the same places for both. Both measurers are faked
// here from one width table, the way a browser would answer them alike.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { TYPE } from '../look/journal-look.js'
import {
  canvasMeasurer,
  domMeasurer,
  fontReady,
  layoutText,
  textFont,
  type MeasuringContext,
  type TextFont,
  type TextLayout,
  type TextMeasurer,
} from './text-layout.js'

// ── a browser, faked ─────────────────────────────────────────────────

const SEGMENTER = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const clustersOf = (text: string): string[] => Array.from(SEGMENTER.segment(text), part => part.segment)

/** How wide one cluster is, as a part of the font's size. */
function em(cluster: string): number {
  if (cluster === '​') return 0
  if (/^\s$/u.test(cluster)) return 0.27
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}　-〿＀-￯]/u.test(cluster)) return 1
  if (/\p{Script=Hangul}/u.test(cluster)) return 0.93
  if (/\p{Script=Arabic}/u.test(cluster)) return 0.46
  if (/\p{Script=Devanagari}/u.test(cluster)) return 0.62
  if (/^\p{Lu}/u.test(cluster)) return 0.66
  if (/^\p{N}/u.test(cluster)) return 0.55
  if (/^\p{L}/u.test(cluster)) return 0.5
  return 0.3
}

/** The width a browser would give, kerning pairs included, so a whole run is
 *  not the sum of its words. */
function fakeWidth(text: string, px: number): number {
  let wide = 0
  let before = ''
  for (const cluster of clustersOf(text)) {
    wide += px * em(cluster)
    if ((before === 'T' && cluster === 'e') || (before === 'A' && cluster === 'V')) wide -= px * 0.06
    before = cluster
  }
  return wide
}

const pxOf = (font: string): number => {
  const size = /(\d+(?:\.\d+)?)px/.exec(font)
  if (!size) throw new Error(`no px size in font ${JSON.stringify(font)}`)
  return Number(size[1])
}

/** A canvas brush: it honours its own letter spacing, as a real one does, so
 *  a measurer that forgot to clear it would measure wide. */
class FakeBrush implements MeasuringContext {
  font = '10px serif'
  letterSpacing = '0px'
  readonly #kept: Array<[string, string]> = []
  save(): void {
    this.#kept.push([this.font, this.letterSpacing])
  }
  restore(): void {
    const kept = this.#kept.pop()
    if (kept) [this.font, this.letterSpacing] = kept
  }
  measureText(text: string): { width: number } {
    return { width: fakeWidth(text, pxOf(this.font)) + parseFloat(this.letterSpacing) * clustersOf(text).length }
  }
}

/** The page: an element is as wide as its text set in its font. jsdom lays
 *  nothing out, so the box's measure is answered from the same table. */
function fakePage(): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const font = this.style.font || this.style.fontSize
    const width = fakeWidth(this.textContent ?? '', pxOf(font))
    return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: 0, width, height: 0, toJSON: () => ({}) } as DOMRect
  })
}

afterEach(() => {
  vi.restoreAllMocks()
})

// ── the words, in every locale ───────────────────────────────────────

/** The sheet's invitation in all fourteen locales, as the catalogs carry it
 *  (`view.journal.scroll.invite`). */
const INVITE = {
  en: 'Press here and tell this cigar’s story. Begin with its name, then give each part its own line, like Flavour: cocoa and cedar.',
  ar: 'اضغط هنا واروِ قصة هذا السيجار. ابدأ باسمه، ثم امنح كل جزء سطرًا خاصًا به، مثل النكهة: كاكاو وأرز.',
  de: 'Hier drücken und die Geschichte dieser Zigarre erzählen. Mit ihrem Namen beginnen, dann jedem Teil eine eigene Zeile geben, etwa Geschmack: Kakao und Zeder.',
  es: 'Pulsa aquí y cuenta la historia de este puro. Empieza por su nombre y dale a cada parte su propia línea, como Sabor: cacao y cedro.',
  fr: 'Appuyez ici et racontez l’histoire de ce cigare. Commencez par son nom, puis donnez une ligne à chaque partie, comme Saveur : cacao et cèdre.',
  hi: 'यहाँ दबाएँ और इस सिगार की कहानी लिखें। इसके नाम से शुरू करें, फिर हर हिस्से को अपनी पंक्ति दें, जैसे स्वाद: कोको और देवदार।',
  id: 'Tekan di sini dan ceritakan kisah cerutu ini. Mulai dengan namanya, lalu beri tiap bagian barisnya sendiri, seperti Rasa: kakao dan cedar.',
  it: 'Premi qui e racconta la storia di questo sigaro. Comincia dal nome, poi dai a ogni parte la sua riga, come Sapore: cacao e cedro.',
  ja: 'ここを押して、この葉巻の物語を書きましょう。まず名前を、続いて各項目を一行ずつ。例：風味: カカオとシダー。',
  ko: '여기를 눌러 이 시가의 이야기를 적어 보세요. 이름으로 시작하고, 각 항목을 한 줄씩 적습니다. 예: 풍미: 코코아와 삼나무.',
  pt: 'Toque aqui e conte a história deste charuto. Comece pelo nome e dê a cada parte a sua própria linha, como Sabor: cacau e cedro.',
  ru: 'Нажмите здесь и расскажите историю этой сигары. Начните с названия, затем дайте каждой части свою строку, например Вкус: какао и кедр.',
  tr: 'Buraya basın ve bu puronun hikâyesini anlatın. Adıyla başlayın, sonra her bölüme kendi satırını verin; örneğin Tat: kakao ve sedir.',
  zh: '按这里，写下这支雪茄的故事。先写它的名字，再让每个部分各占一行，例如 风味: 可可与雪松。',
} as const
type Locale = keyof typeof INVITE
const LOCALES = Object.keys(INVITE) as Locale[]

/** A whole entry in a locale: a name, then a part on each line. */
const entry = (locale: Locale): string => `Montecristo No. 2\n${INVITE[locale]}\n\n${INVITE[locale]}`

/** The sheet's hand today: 38 px on a page 1024 wide with 104 px margins. */
const HAND: TextFont = textFont('hand', 38 / TYPE.hand.size)
const SHEET = 1024 - 104 * 2
const MEASURES = [SHEET, 640, 480, 360, 240, 160, 90]
const SWEEP = Array.from({ length: 24 }, (_, i) => 60 + i * 37)

const NEVER_STARTS = /^[)\]}»›!?:;,.%、。，．・：；？！〉》」』】〕）］｝ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮーヽヾゝゞ々…‥।॥،؛؟]/u
const NEVER_ENDS = /[([{«‹〈《「『【〔（［｛„]$/u

function bothCallers(text: string, font: TextFont, measure: number): { canvas: TextLayout; dom: TextLayout } {
  const brush = new FakeBrush()
  brush.font = 'italic 12px serif'
  brush.letterSpacing = '2.5px'
  const box = domMeasurer(document)
  try {
    return { canvas: layoutText(text, font, measure, canvasMeasurer(brush)), dom: layoutText(text, font, measure, box) }
  } finally {
    box.dispose?.()
  }
}

/** Nothing lost, nothing added: the lines cover the source end to end, each
 *  paints a prefix of its stretch, and what it leaves off is only spaces and
 *  the line break. */
function expectWhole(text: string, layout: TextLayout): void {
  expect(layout.lines.map(line => text.slice(line.start, line.end)).join('')).toBe(text)
  for (const line of layout.lines) {
    const stretch = text.slice(line.start, line.end)
    expect(stretch.startsWith(line.text)).toBe(true)
    expect(stretch.slice(line.text.length)).toMatch(/^[\s​]*$/u)
    expect(line.text).not.toMatch(/[ \t]$/)
  }
}

describe('the text layout engine', () => {
  it('finds German the longest locale, and breaks it at the same places for the sheet and the box', () => {
    fakePage()
    const widths = LOCALES.map(locale => [locale, fakeWidth(INVITE[locale], 38)] as const)
    const longest = widths.reduce((a, b) => (b[1] > a[1] ? b : a))[0]
    expect(longest).toBe('de')

    for (const measure of MEASURES) {
      const text = entry(longest)
      const { canvas, dom } = bothCallers(text, HAND, measure)
      expect(dom).toEqual(canvas)
      expect(canvas.lines.length).toBeGreaterThan(3)
      expectWhole(text, canvas)
    }
    const sheet = bothCallers(entry('de'), HAND, SHEET).canvas
    // Every break on the sheet is at a space: nothing is cut inside a word.
    expect(sheet.lines.every(line => !line.broken)).toBe(true)
    for (const line of sheet.lines) {
      const after = entry('de')[line.start + line.text.length]
      expect(after === undefined || /\s/u.test(after)).toBe(true)
    }
  })

  it('breaks every locale the same way for both callers, at every measure', () => {
    fakePage()
    for (const locale of LOCALES) {
      for (const measure of SWEEP) {
        const text = entry(locale)
        const { canvas, dom } = bothCallers(text, HAND, measure)
        expect(dom, `${locale} at ${measure}`).toEqual(canvas)
      }
    }
  }, 60_000)

  it('keeps to the measure, loses nothing, adds no hyphen and keeps the closing and opening marks with their words', () => {
    const brush = new FakeBrush()
    for (const locale of LOCALES) {
      for (const measure of SWEEP) {
        const text = entry(locale)
        const layout = layoutText(text, HAND, measure, canvasMeasurer(brush))
        expectWhole(text, layout)
        layout.lines.forEach((line, i) => {
          const where = `${locale} at ${measure}: ${JSON.stringify(line.text)}`
          if (clustersOf(line.text).length > 1) expect(line.width, where).toBeLessThanOrEqual(measure + 1e-6)
          // Only a word cut down to a single cluster, the last resort, may
          // leave its closing mark to open the next line.
          const before = layout.lines[i - 1]
          const forced = !!before?.broken && clustersOf(before.text).length === 1
          if (line.start > 0 && text[line.start - 1] !== '\n' && !forced) {
            expect(line.text, where).not.toMatch(NEVER_STARTS)
          }
          if (line.end < text.length && text[line.end - 1] !== '\n') expect(line.text, where).not.toMatch(NEVER_ENDS)
          if (line.broken) expect(line.text.endsWith('-'), where).toBe(false)
        })
      }
    }
  }, 30_000)

  it('breaks the spaced locales only at spaces, Korean included', () => {
    const brush = new FakeBrush()
    for (const locale of LOCALES.filter(locale => locale !== 'zh' && locale !== 'ja')) {
      const text = entry(locale)
      const layout = layoutText(text, HAND, 360, canvasMeasurer(brush))
      for (const line of layout.lines) {
        if (line.broken) continue
        const after = text[line.start + line.text.length]
        expect(after === undefined || /\s/u.test(after), `${locale}: ${line.text}`).toBe(true)
      }
    }
  })

  it('breaks Chinese and Japanese between characters, never before a stop or after an opening bracket', () => {
    const brush = new FakeBrush()
    const font: TextFont = { font: '20px serif', line: 30 }
    const lines = (text: string, measure: number): string[] => layoutText(text, font, measure, canvasMeasurer(brush)).lines.map(line => line.text)

    // Five characters fit. The stop would open the second line, so the
    // character before it goes down with it.
    expect(lines('一二三四五。六七', 100)).toEqual(['一二三四', '五。六七'])
    expect(lines('一二三四「五六」', 100)).toEqual(['一二三四', '「五六」'])
    // Six fit, but the prolonged mark may not open a line: it takes its kana.
    expect(lines('カカオとシダーの香り', 120)).toEqual(['カカオとシ', 'ダーの香り'])

    const zh = layoutText(INVITE.zh, font, 200, canvasMeasurer(brush))
    expect(zh.lines.length).toBeGreaterThan(3)
    expect(zh.lines.some(line => !/\s/u.test(INVITE.zh[line.start + line.text.length] ?? ' '))).toBe(true)
    expect(zh.lines.every(line => !line.broken)).toBe(true)
  })

  it('sets an Arabic paragraph from the right, with no letter spacing, and keeps its comma with its word', () => {
    const brush = new FakeBrush()
    const text = `${INVITE.ar}\n${INVITE.en}`
    const layout = layoutText(text, HAND, 360, canvasMeasurer(brush))
    expect(HAND.tracking).toBeGreaterThan(0)
    expect(layout.tracking).toBe(0)
    expect(layout.direction).toBe('rtl')
    const arabic = layout.lines.filter(line => line.paragraph === 0)
    const english = layout.lines.filter(line => line.paragraph === 1)
    expect(arabic.length).toBeGreaterThan(1)
    for (const line of arabic) {
      expect(line.direction).toBe('rtl')
      expect(line.inset).toBeCloseTo(360 - line.width, 6)
      expect(line.text).not.toMatch(/^[،؛؟]/u)
    }
    for (const line of english) {
      expect(line.direction).toBe('ltr')
      expect(line.inset).toBe(0)
    }
    expect(layoutText('123 456', HAND, 360, canvasMeasurer(brush), { direction: 'rtl' }).lines[0].direction).toBe('rtl')
  })

  it('never breaks inside a Devanagari cluster, and never starts a line with a danda', () => {
    const brush = new FakeBrush()
    const word = 'क्षत्रियक्षत्रियक्षत्रिय'
    const layout = layoutText(word, HAND, 60, canvasMeasurer(brush))
    expect(layout.tracking).toBe(0)
    expect(layout.lines.length).toBeGreaterThan(1)
    expect(layout.lines.map(line => line.text).join('')).toBe(word)
    expect(layout.lines.flatMap(line => clustersOf(line.text))).toEqual(clustersOf(word))
    expect(layout.lines.slice(0, -1).every(line => line.broken)).toBe(true)

    const said = layoutText('कोको और देवदार। फिर', { font: '20px serif', line: 30 }, 88, canvasMeasurer(brush))
    expect(said.lines.every(line => !line.text.startsWith('।'))).toBe(true)
  })

  it('keeps French punctuation with its word across the space before it, and a « with what follows', () => {
    const brush = new FakeBrush()
    const font: TextFont = { font: '20px serif', line: 30 }
    // `Saveur` alone fits, `Saveur :` does not: the colon still never opens a line.
    const saveur = fakeWidth('Saveur', 20)
    const lines = layoutText('Saveur : cacao', font, saveur + 2, canvasMeasurer(brush)).lines.map(line => line.text)
    expect(lines[0]).toBe('Saveur')
    expect(lines.every(line => !line.startsWith(':'))).toBe(true)
    expect(lines.join(' ').replace(/\s+/g, ' ')).toContain('Saveur')
    const quoted = layoutText('dit « cèdre » ici', font, fakeWidth('dit « ', 20) + 1, canvasMeasurer(brush)).lines.map(line => line.text)
    expect(quoted.every(line => !/«$/u.test(line))).toBe(true)
    expect(quoted.every(line => !/^»/u.test(line))).toBe(true)
  })

  it('keeps a Chinese quote with what it quotes: “ never ends a line, ” never starts one', () => {
    const brush = new FakeBrush()
    const font: TextFont = { font: '10px serif', line: 15 }
    const text = '风味“可可”与雪松'
    for (const measure of [20, 30, 40, 50, 60]) {
      const layout = layoutText(text, font, measure, canvasMeasurer(brush))
      expectWhole(text, layout)
      for (const line of layout.lines) {
        expect(line.text).not.toMatch(/[“‘]$/u)
        expect(line.text).not.toMatch(/^[”’]/u)
      }
    }
    // The ideographs either side of the quoted word still break.
    expect(layoutText(text, font, 30, canvasMeasurer(brush)).lines.map(line => line.text)).toEqual(['风', '味“可', '可”与', '雪松'])
  })

  it('keeps ® and ™ with the brand they mark, and breaks only around a picture shown as emoji', () => {
    const brush = new FakeBrush()
    const font: TextFont = { font: '20px serif', line: 30 }
    const layoutOf = (text: string, measure: number): TextLayout => layoutText(text, font, measure, canvasMeasurer(brush))
    const lines = (text: string, measure: number): string[] => layoutOf(text, measure).lines.map(line => line.text)
    // The sign never opens a line, not even when the marked word is too long
    // for the measure and only the last resort breaks it.
    for (const text of ['ab Cohiba® Behike', 'ab Habanos™', 'Partagás© 1845']) {
      const longest = Math.max(...text.split(' ').map(word => fakeWidth(word, 20)))
      for (const measure of SWEEP) {
        const layout = layoutOf(text, measure)
        expectWhole(text, layout)
        for (const line of layout.lines) expect(line.text).not.toMatch(/^[©®™]/u)
        if (measure >= longest) expect(layout.lines.every(line => !line.broken)).toBe(true)
      }
    }
    const tight = layoutOf('Cohiba®', fakeWidth('Cohiba', 20) + 1).lines
    expect(tight.map(line => line.text)).toEqual(['Cohib', 'a®'])
    expect(tight[0].broken).toBe(true)
    // `ab Cohiba` would fit, but the brand goes down whole, sign and all.
    expect(lines('ab Cohiba® Behike', fakeWidth('ab Cohiba', 20) + 1)).toEqual(['ab', 'Cohiba®', 'Behike'])
    expect(lines('ab Habanos™', fakeWidth('ab Habanos', 20) + 1)).toEqual(['ab', 'Habanos™'])
    // A picture shown as emoji is a place to break, not a word too long.
    for (const picture of ['🍫', '❤️']) {
      const text = `a${picture}b`
      const layout = layoutOf(text, fakeWidth(`a${picture}`, 20) + 1)
      expect(layout.lines.map(line => line.text)).toEqual([`a${picture}`, 'b'])
      expect(layout.lines.every(line => !line.broken)).toBe(true)
    }
    // Without the emoji selector, ❤ is a sign glued to its word: the word is
    // too long, and only the last resort breaks it.
    expect(layoutOf('a❤b', fakeWidth('a❤', 20) + 1).lines.some(line => line.broken)).toBe(true)
  })

  it('breaks a word too long for the measure between letters, with no hyphen added', () => {
    const brush = new FakeBrush()
    const word = 'Zigarrenkistendeckelsammlung'
    const text = `${word} gut`
    const layout = layoutText(text, HAND, 140, canvasMeasurer(brush))
    expect(layout.lines.length).toBeGreaterThan(2)
    expectWhole(text, layout)
    const broken = layout.lines.filter(line => line.broken)
    expect(broken.length).toBeGreaterThan(1)
    expect(layout.lines.map(line => line.text).join('').replace(/\s/gu, '')).toBe(`${word}gut`)
    expect(layout.lines.at(-1)!.text.endsWith('gut')).toBe(true)
    expect(layout.lines.at(-1)!.broken).toBe(false)
    for (const line of layout.lines) expect(line.width).toBeLessThanOrEqual(140)
    // One cluster wider than the measure still goes down, on a line of its own.
    expect(layoutText('WW', { font: '100px serif', line: 120 }, 10, canvasMeasurer(brush)).lines.map(line => line.text)).toEqual(['W', 'W'])
  })

  it('breaks after a hyphen between letters, and keeps the hyphen on the first line', () => {
    const brush = new FakeBrush()
    const font: TextFont = { font: '20px serif', line: 30 }
    const lines = layoutText('Petit-Corona', font, Math.max(fakeWidth('Petit-', 20), fakeWidth('Corona', 20)) + 1, canvasMeasurer(brush)).lines
    expect(lines.map(line => line.text)).toEqual(['Petit-', 'Corona'])
    expect(lines.every(line => !line.broken)).toBe(true)
    // A figure range is one word.
    // `ab 10-` would fit, but the range goes down whole.
    expect(fakeWidth('10-12', 20)).toBeLessThan(fakeWidth('ab 10-', 20))
    const range = layoutText('ab 10-12', font, fakeWidth('ab 10-', 20) + 1, canvasMeasurer(brush)).lines
    expect(range.map(line => line.text)).toEqual(['ab', '10-12'])
  })

  it('starts a paragraph at every line break, keeps empty lines, and covers the source', () => {
    const brush = new FakeBrush()
    const text = 'Cohiba\n\nFlavour: cocoa\r\nDraw: easy\n'
    const layout = layoutText(text, HAND, SHEET, canvasMeasurer(brush))
    expect(layout.lines.map(line => [line.text, line.paragraph])).toEqual([
      ['Cohiba', 0],
      ['', 1],
      ['Flavour: cocoa', 2],
      ['Draw: easy', 3],
      ['', 4],
    ])
    expect(layout.height).toBe(5 * HAND.line)
    expectWhole(text, layout)
    expect(layoutText('', HAND, SHEET, canvasMeasurer(brush)).lines).toEqual([
      { text: '', start: 0, end: 0, width: 0, inset: 0, direction: 'ltr', paragraph: 0, broken: false },
    ])
  })

  it('measures a whole line, kerning and all, and adds the tracking after every cluster', () => {
    const brush = new FakeBrush()
    const font: TextFont = { font: '20px serif', line: 30, tracking: 2 }
    const layout = layoutText('Tea AV', font, 1000, canvasMeasurer(brush))
    expect(layout.tracking).toBe(2)
    expect(layout.lines[0].width).toBeCloseTo(fakeWidth('Tea AV', 20) + 2 * 6, 6)
    expect(layout.width).toBe(layout.lines[0].width)
  })

  it('makes a font from the look, in px', () => {
    const font = textFont('hand', 16)
    expect(font.font).toContain('22px')
    expect(font.font.startsWith('italic')).toBe(true)
    expect(font.line).toBeCloseTo(22 * TYPE.hand.line, 6)
    expect(font.tracking).toBeCloseTo(22 * (TYPE.hand.tracking ?? 0), 6)
    expect(textFont('body', 16).tracking).toBe(0)
  })

  it('puts the brush back as it found it', () => {
    const brush = new FakeBrush()
    brush.font = 'italic 38px serif'
    brush.letterSpacing = '2.5px'
    const width = canvasMeasurer(brush).width('Cedar', '20px serif')
    expect(width).toBeCloseTo(fakeWidth('Cedar', 20), 6)
    expect(brush.font).toBe('italic 38px serif')
    expect(brush.letterSpacing).toBe('2.5px')
  })

  it('measures in the page with one unseen element, and takes it away', () => {
    fakePage()
    const box: TextMeasurer = domMeasurer(document)
    expect(box.width('Cedar', '20px serif')).toBeCloseTo(fakeWidth('Cedar', 20), 6)
    box.width('Cocoa', '20px serif')
    const probes = document.body.querySelectorAll('span[aria-hidden="true"]')
    expect(probes.length).toBe(1)
    expect((probes[0] as HTMLElement).style.visibility).toBe('hidden')
    box.dispose?.()
    expect(document.body.querySelectorAll('span[aria-hidden="true"]').length).toBe(0)
  })

  it('waits for a font, and says when it is not there', async () => {
    const loaded = { load: vi.fn(async () => []), check: vi.fn(() => true) } as unknown as FontFaceSet
    expect(await fontReady('20px "Source Serif 4"', 'a', loaded)).toBe(true)
    const missing = { load: vi.fn(async () => { throw new Error('no') }), check: vi.fn(() => true) } as unknown as FontFaceSet
    expect(await fontReady('20px "Source Serif 4"', 'a', missing)).toBe(false)
    expect(await fontReady('20px "Source Serif 4"', 'a', {} as FontFaceSet)).toBe(false)
  })
})
