// revolucionstyle.com/decor/scene/writing/writing-desk.spec.ts
//
// THE WRITING BOX SHOWS WHAT THE SHEET WILL PAINT (plan 9.2, W1-22). The box
// asks the page the artifact states how it sets its words (the scroll's
// `typeset`), and shows exactly those lines over the page: the same breaks,
// the same inks, the page the caret is on and that page's number. The keys
// walk the engine's lines and pages; a press on the lines puts the caret
// where it lands and keeps the pen down, and a second press on the same
// place takes the word; putting the pen down paints the words on the
// artifact, turns it to the page the caret was on, and keeps them. The lines
// lie on the page where the sheet is drawn, at the size it is drawn, clipped
// to it, with nothing behind them (W2-CT, MS1.12: the lifted leaf is gone);
// a sheet drawn too small to read is itself brought toward the reader by the
// stage while it is written on, and the lines lie on its page there.
// A tool that asks to write (the pen) opens the box on the room's surface,
// and is told it is set down when the box closes.
//
// The scroll's own setting is used, with a stand-in measurer (jsdom has no
// font): what is proven is that the box and the sheet are set by one layout.
// Its page is the scroll's own state (scroll-type.ts `SheetLeaves`): what the
// box writes goes to it, and the page it is turned to is the one it holds.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { textFont, type TextMeasurer } from '../../kit/text-layout.js'
import { letters } from '../../kit/parts/letters.js'
import { LOOK, TYPE, TYPE_FAMILY } from '../../look/journal-look.js'
import { SHEET_LINE, SHEET_ROOM, SheetLeaves, typesetSheet } from '../../artifacts/scroll/scroll-type.js'
import { WRITING_KEYS, WritingDesk, writingInvitation, writingWord, type WritingScene } from './writing-desk.js'
import {
  deskTypeset, writingFont, writingLetterBoxes, writingLineAt, writingOffsetAt, writingPieces, writingRowEnd, writingRunsAt, writingXOf, type WritingTypeset,
} from './writing-lines.js'
import WORDS from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))

const pxOf = (font: string): number => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 10)
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
/** A measure faked the way a browser answers: wide letters an em, others half. */
const halfEm: TextMeasurer = {
  width: (text, font) => letters(text).reduce((sum, cluster) => sum + (WIDE.test(cluster) ? 1 : 0.5) * pxOf(font), 0),
}

/** A colour as the page reads it back. */
const rgb = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

/** A sheet drawn large enough that its hand reads where it lies (18 px). */
const SPOT = { x: 500, y: 400, width: 700 }
/** The same sheet drawn small, as a phone draws the room (5 px of hand). */
const SMALL = { x: 180, y: 400, width: 200 }
const SHAPE = { x: 13, y: 13.6, z: 2.4 }

function standIn(words: string, withTypeset = true, spot = SPOT) {
  const host = document.createElement('div')
  host.id = 'hc-journal-scene-host'
  document.body.appendChild(host)
  const show = vi.fn()
  const said: { name: string; words: string; invitation?: string }[] = []
  const held: boolean[] = []
  const kept: string[] = []
  const order: string[] = []
  // The scroll's own state: what it holds, and the page it is turned to.
  const leaves = new SheetLeaves(halfEm)
  leaves.write(words)
  const page = {
    left: 0.2, right: 0.8, top: 0.2, bottom: 0.8,
    lines: SHEET_ROOM / SHEET_LINE,
    spacing: TYPE.hand.tracking!,
    ...(withTypeset ? { typeset: (text: string, invitation?: string) => typesetSheet(text, invitation ?? '', halfEm) } : {}),
    show: (at: number) => { order.push(`show ${at}`); show(at); leaves.show(at) },
  }
  const scene: WritingScene = {
    host,
    stage: {
      page: () => page,
      shape: () => SHAPE,
      still: (_name: string, hold: boolean) => { held.push(hold) },
      write: (name: string, text: string, invitation?: string) => { order.push('write'); said.push({ name, words: text, invitation }); leaves.write(text, invitation) },
    } as unknown as WritingScene['stage'],
    spot: () => spot,
    written: () => words,
    keep: async (_name: string, text: string) => { kept.push(text) },
  }
  return { host, scene, show, said, held, kept, order, leaves }
}

const linesOf = (host: HTMLElement): HTMLDivElement => host.querySelector('.hc-journal-scene-writing-lines') as HTMLDivElement
const boxOf = (host: HTMLElement): HTMLTextAreaElement => host.querySelector('.hc-journal-scene-writing') as HTMLTextAreaElement
/** What each row of the lines reads, in order. */
const rows = (host: HTMLElement): string[] => [...linesOf(host).querySelectorAll('.row')].map(row => row.textContent ?? '')
const folio = (host: HTMLElement): string | null => linesOf(host).querySelector('.folio')?.textContent ?? null
const key = (box: HTMLElement, name: string, more: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })
  box.dispatchEvent(event)
  return event
}

/** A story long enough for two pages and more. */
const LONG = ['Padrón 1964', ...Array.from({ length: 24 }, (_, i) => `Part ${i}: cocoa and cedar, an even burn`)].join('\n')

let desk: WritingDesk | null = null
afterEach(() => {
  desk?.drop()
  desk = null
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('the box shows what the sheet will paint', () => {
  it('lays the lines over the page, as the artifact sets them, the name in its red', () => {
    const { host, scene } = standIn('Padrón 1964 Anniversary\nFlavour: cocoa, cedar and a little black pepper')
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    const set = typesetSheet(box.value, '', halfEm)
    expect(rows(host)).toEqual(set.lines.map(line => box.value.slice(line.start, writingRowEnd(set, line))))
    const lines = linesOf(host)
    expect(lines.getAttribute('aria-hidden')).toBe('true')
    expect(lines.style.left).toBe(box.style.left)
    expect(lines.style.width).toBe(box.style.width)
    const first = lines.querySelector('.row span:not(.caret):not(.run):not(.letter)') as HTMLElement
    expect(first.style.color).toBe(rgb(LOOK.nameRed))
    // The part's word wears its own ink, the rest the loud ink.
    const second = [...lines.querySelectorAll('.row')][set.lines.findIndex(line => line.paragraph === 1)]!
    const inks = [...second.querySelectorAll('span:not(.caret):not(.run):not(.letter)')].map(span => (span as HTMLElement).style.color)
    expect(inks[0]).not.toBe(rgb(LOOK.inkLoud))
    expect(inks.at(-1)).toBe(rgb(LOOK.inkLoud))
  })

  it('writes in the look\'s hand, one line of it to the page\'s ruling, as the sheet does', () => {
    const { host, scene } = standIn('A')
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    const line = parseFloat(box.style.lineHeight)
    expect(parseFloat(box.style.fontSize)).toBeCloseTo(line / TYPE.hand.line, 9)
    expect(parseFloat(box.style.letterSpacing)).toBeCloseTo((line / TYPE.hand.line) * TYPE.hand.tracking!, 9)
    // The lines are set at the same size, scaled from the sheet's pixels, one
    // line of them to the page's ruling.
    expect(linesOf(host).style.lineHeight).toBe(`${line}px`)
  })

  it('goes on to the next page when one is full, and shows the page the caret is on, with its number', () => {
    const { host, scene } = standIn(LONG)
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    const set = typesetSheet(LONG, '', halfEm)
    expect(set.pages).toBeGreaterThan(1)
    const last = set.pages - 1
    const shown = set.lines.filter(line => line.page === last)
    expect(rows(host)).toEqual(shown.map(line => LONG.slice(line.start, writingRowEnd(set, line))))
    expect(folio(host)).toBe(`${set.pages} / ${set.pages}`)
    // Every word is on some page of the box.
    expect(set.lines.map(line => line.text).join('').replace(/\s+/g, '')).toBe(LONG.replace(/\s+/g, ''))

    // PageUp turns back a page; the caret goes with it.
    const event = key(box, 'PageUp')
    expect(event.defaultPrevented).toBe(true)
    desk.seat()
    expect(set.lines[writingLineAt(set, box.selectionStart)]!.page).toBe(last - 1)
    expect(folio(host)).toBe(`${last} / ${set.pages}`)
    expect(rows(host)).toEqual(set.lines.filter(line => line.page === last - 1).map(line => LONG.slice(line.start, writingRowEnd(set, line))))
  })

  it('walks the engine\'s lines with the arrows, and a line\'s ends with Home and End', () => {
    const words = 'Name\n' + 'cedar '.repeat(60)
    const { host, scene } = standIn(words)
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    const set = typesetSheet(words, '', halfEm)
    expect(set.lines.length).toBeGreaterThan(3)
    box.setSelectionRange(set.lines[2]!.start + 3, set.lines[2]!.start + 3)
    key(box, 'ArrowUp')
    expect(writingLineAt(set, box.selectionStart)).toBe(1)
    key(box, 'ArrowDown')
    key(box, 'ArrowDown')
    expect(writingLineAt(set, box.selectionStart)).toBe(3)
    expect(box.selectionStart).toBe(set.lines[3]!.start + 3)
    key(box, 'Home')
    expect(box.selectionStart).toBe(set.lines[3]!.start)
    key(box, 'End')
    // A line that wraps ends before the space it hangs, so the caret stays on it.
    expect(box.selectionStart).toBe(set.lines[3]!.start + set.lines[3]!.text.length)
    expect(writingLineAt(set, box.selectionStart)).toBe(3)
    // Shift keeps where it started.
    key(box, 'Home', { shiftKey: true })
    expect([box.selectionStart, box.selectionEnd]).toEqual([set.lines[3]!.start, set.lines[3]!.start + set.lines[3]!.text.length])
    // Up from the top line goes to the start; down from the last to the end.
    box.setSelectionRange(1, 1)
    key(box, 'ArrowUp')
    expect(box.selectionStart).toBe(0)
    box.setSelectionRange(words.length - 2, words.length - 2)
    key(box, 'ArrowDown')
    expect(box.selectionStart).toBe(words.length)
  })

  it('puts the caret where a press lands, and keeps the pen down', () => {
    const words = 'Padrón 1964\nFlavour: cocoa and cedar'
    const { host, scene } = standIn(words)
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    const lines = linesOf(host)
    vi.spyOn(lines, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 50, right: 460, bottom: 426, width: 360, height: 376, x: 100, y: 50, toJSON: () => ({}) } as DOMRect)
    const set = typesetSheet(words, '', halfEm)
    const line = set.lines[1]!
    const across = parseFloat(box.style.width) / set.measure
    const row = parseFloat(box.style.lineHeight)
    const target = line.start + 'Flavour: co'.length
    const press = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 100 + writingXOf(set, line, target) * across + 0.4, clientY: 50 + row * 1.5, button: 0, detail: 1 })
    lines.dispatchEvent(press)
    expect(press.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(box)
    expect([box.selectionStart, box.selectionEnd]).toEqual([target, target])
    // A second press on the same place takes the word. A browser says
    // nothing of it (a pointer's press is always `detail` 0): the box counts.
    lines.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 100 + writingXOf(set, line, target) * across, clientY: 50 + row * 1.5, button: 0, detail: 0 }))
    expect(words.slice(box.selectionStart, box.selectionEnd)).toBe('cocoa')
    expect(lines.querySelector('.chosen')?.textContent).toBe('cocoa')
  })

  it('takes the word only on a second press near the first and soon after it', () => {
    const words = 'Padrón 1964\nFlavour: cocoa and cedar'
    const { host, scene } = standIn(words)
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    const lines = linesOf(host)
    vi.spyOn(lines, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 50, right: 460, bottom: 426, width: 360, height: 376, x: 100, y: 50, toJSON: () => ({}) } as DOMRect)
    const set = typesetSheet(words, '', halfEm)
    const line = set.lines[1]!
    const across = parseFloat(box.style.width) / set.measure
    const row = parseFloat(box.style.lineHeight)
    const press = (offset: number, y = 50 + row * 1.5): void => {
      lines.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 100 + writingXOf(set, line, line.start + offset) * across, clientY: y, button: 0, detail: 0 }))
    }
    const at = 'Flavour: co'.length
    // Far apart: two carets, no word.
    press(at)
    press('Flavour: cocoa and ce'.length)
    expect(box.selectionStart).toBe(box.selectionEnd)
    // Too late: a caret again.
    const now = vi.spyOn(performance, 'now')
    now.mockReturnValue(10_000)
    press(at)
    now.mockReturnValue(10_900)
    press(at)
    expect(box.selectionStart).toBe(box.selectionEnd)
    expect(box.selectionStart).toBe(line.start + at)
    // Soon and near: the word; a third press starts again with a caret.
    now.mockReturnValue(11_000)
    press(at)
    expect(words.slice(box.selectionStart, box.selectionEnd)).toBe('cocoa')
    now.mockReturnValue(11_100)
    press(at)
    expect(box.selectionStart).toBe(box.selectionEnd)
  })

  it('says its invitation in the plain ink while there are no words, with the caret before it', () => {
    const { host, scene } = standIn('')
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    expect(box.placeholder).toBe(writingInvitation())
    expect(rows(host).join(' ').replace(/\s+/g, ' ')).toBe(writingInvitation())
    const spans = [...linesOf(host).querySelectorAll('.row span:not(.caret):not(.run):not(.letter)')] as HTMLElement[]
    expect(spans.every(span => span.style.color === rgb(LOOK.inkPlain))).toBe(true)
    // The caret leads the first run, where the painter starts it.
    const first = linesOf(host).querySelector('.row .run')!
    expect(first.firstElementChild?.className).toBe('caret')
    expect(folio(host)).toBeNull()
  })

  it('shows what is typed as it is typed', () => {
    const { host, scene } = standIn('')
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    box.value = 'Montecristo No. 2\nStrength: full'
    box.setSelectionRange(box.value.length, box.value.length)
    box.dispatchEvent(new Event('input'))
    desk.seat()
    expect(rows(host)).toEqual(['Montecristo No. 2', 'Strength: full'])
    const caret = linesOf(host).querySelectorAll('.caret')
    expect(caret).toHaveLength(1)
    expect(caret[0]!.closest('.row')!.textContent).toBe('Strength: full')
  })

  it('paints the words when the pen is put down, turns the artifact to the caret\'s page, and keeps them', async () => {
    const { host, scene, show, said, kept, order, held, leaves } = standIn(LONG)
    desk = new WritingDesk(scene)
    desk.write('scroll')
    // While the pen is down the sheet holds nothing: the box shows the words.
    expect(leaves.set.pages).toBe(1)
    const box = boxOf(host)
    const set = typesetSheet(LONG, '', halfEm)
    expect(set.pages).toBeGreaterThan(1)
    box.setSelectionRange(LONG.length, LONG.length)
    box.blur()
    await Promise.resolve()
    expect(show).toHaveBeenCalledWith(set.pages - 1)
    // The words first: a page asked for before them is held to the one page
    // an empty sheet has.
    expect(order.slice(-2)).toEqual(['write', `show ${set.pages - 1}`])
    expect(leaves.set.text).toBe(LONG)
    expect(leaves.shown).toBe(set.pages - 1)
    expect(said.at(-1)).toEqual({ name: 'scroll', words: LONG, invitation: writingInvitation() })
    expect(kept).toEqual([LONG])
    expect(held).toEqual([true, false])
    expect(host.querySelector('.hc-journal-scene-writing')).toBeNull()
    expect(host.querySelector('.hc-journal-scene-writing-lines')).toBeNull()
    expect(desk.open).toBe(false)
  })

  it('turns the artifact to the page the caret was on, not always the last', async () => {
    const { host, scene, leaves } = standIn(LONG)
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    const set = typesetSheet(LONG, '', halfEm)
    const second = set.lines.find(line => line.page === 1)!
    box.setSelectionRange(second.start + 2, second.start + 2)
    box.blur()
    await Promise.resolve()
    expect(leaves.shown).toBe(1)
  })

  it('lays the lines on the page where the sheet lies, at the size it is drawn, clipped to it, with nothing behind them', () => {
    const { host, scene } = standIn(LONG, true, SMALL)
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const box = boxOf(host)
    const lines = linesOf(host)
    const set = typesetSheet(LONG, '', halfEm)
    // The page as it lies on the sheet: a fifth in from each side of the sheet's spot.
    const tall = SMALL.width * (SHAPE.y / SHAPE.x)
    expect(parseFloat(lines.style.left)).toBeCloseTo(SMALL.x - SMALL.width / 2 + 0.2 * SMALL.width, 6)
    expect(parseFloat(lines.style.top)).toBeCloseTo(SMALL.y - tall / 2 + 0.2 * tall, 6)
    expect(parseFloat(lines.style.width)).toBeCloseTo(0.6 * SMALL.width, 6)
    expect(parseFloat(lines.style.height)).toBeCloseTo(0.6 * tall, 6)
    // The hand at the size the sheet paints it there, not lifted to a rem.
    const scale = Math.min(parseFloat(lines.style.width) / set.measure, (parseFloat(lines.style.height) / (SHEET_ROOM / SHEET_LINE)) / set.line)
    // In the look's spelling of a font: its size to the hundredth of a px, as the sheet's.
    expect(parseFloat(lines.style.font.match(/(\d+(?:\.\d+)?)px/)![1]!)).toBeCloseTo(set.size * scale, 2)
    expect(set.size * scale).toBeLessThan(16)
    expect(lines.classList.contains('lifted')).toBe(false)
    // The same lines, the same pages, inside the page's own clipped room.
    const last = set.pages - 1
    expect(rows(host)).toEqual(set.lines.filter(line => line.page === last).map(line => LONG.slice(line.start, writingRowEnd(set, line))))
    expect([...lines.querySelectorAll('.row')].every(row => row.parentElement?.classList.contains('leaf'))).toBe(true)
    expect(folio(host)).toBe(`${set.pages} / ${set.pages}`)
    const sheet = host.querySelector('style[data-journal-sheet="writing"]')?.textContent ?? ''
    expect(sheet).toMatch(/\.leaf\{position:absolute;inset:0;clip-path:inset\(0 -1em\);/)
    // Nothing laid behind the lines: no plate, no shadow, no paper of the box's own.
    expect(sheet).not.toMatch(/::before|box-shadow|lifted/)
    expect(sheet).toMatch(/hc-journal-scene-writing-lines\{[^}]*background:transparent/)
    // The text area stands under the lines, and is never set under a rem.
    expect(box.style.left).toBe(lines.style.left)
    expect(box.style.width).toBe(lines.style.width)
    expect(parseFloat(box.style.fontSize)).toBeGreaterThanOrEqual(16)
  })

  it('brings a sheet drawn too small to read toward the reader, lays the lines on its page there, and sends it back when the pen is put down', async () => {
    const { host, scene, said } = standIn(LONG, true, SMALL)
    const brought: { to: { x: number; y: number; width: number } | null; now: boolean }[] = []
    const stage = {
      ...scene.stage,
      bring: (name: string, to: { x: number; y: number; width: number } | null, now = false) => { if (name === 'scroll') brought.push({ to, now }) },
    } as unknown as WritingScene['stage']
    desk = new WritingDesk({ ...scene, stage })
    desk.write('scroll')
    const set = typesetSheet(LONG, '', halfEm)
    const lines = linesOf(host)
    // Where it lay its hand was under the look's smallest text (13 px at a 16 px rem).
    const tall = SMALL.width * (SHAPE.y / SHAPE.x)
    const lay = Math.min((0.6 * SMALL.width) / set.measure, ((0.6 * tall) / (SHEET_ROOM / SHEET_LINE)) / set.line)
    expect(set.size * lay).toBeLessThan(13)
    // The sheet itself is brought near, once, over the stage's time.
    expect(brought).toHaveLength(1)
    expect(brought[0]!.now).toBe(false)
    const to = brought[0]!.to!
    expect(to.width).toBeGreaterThan(SMALL.width)
    // The lines lie on its page there, a fifth in from each side, clipped to it.
    const near = to.width * (SHAPE.y / SHAPE.x)
    expect(parseFloat(lines.style.left)).toBeCloseTo(to.x - to.width / 2 + 0.2 * to.width, 6)
    expect(parseFloat(lines.style.top)).toBeCloseTo(to.y - near / 2 + 0.2 * near, 6)
    expect(parseFloat(lines.style.width)).toBeCloseTo(0.6 * to.width, 6)
    expect(parseFloat(lines.style.height)).toBeCloseTo(0.6 * near, 6)
    expect(boxOf(host).style.left).toBe(lines.style.left)
    // There, the hand is the look's smallest text, in the sheet's own lines.
    const scale = Math.min(parseFloat(lines.style.width) / set.measure, (parseFloat(lines.style.height) / (SHEET_ROOM / SHEET_LINE)) / set.line)
    expect(set.size * scale).toBeCloseTo(13, 6)
    expect(parseFloat(lines.style.font.match(/(\d+(?:\.\d+)?)px/)![1]!)).toBeCloseTo(13, 2)
    const last = set.pages - 1
    expect(rows(host)).toEqual(set.lines.filter(line => line.page === last).map(line => LONG.slice(line.start, writingRowEnd(set, line))))
    // Nothing laid behind them; they travel with the sheet, in the look's depth and ease.
    const sheet = host.querySelector('style[data-journal-sheet="writing"]')?.textContent ?? ''
    expect(sheet).not.toMatch(/::before|box-shadow|lifted/)
    expect(sheet).toMatch(/hc-journal-scene-writing-lines\{[^}]*transition:transform 360ms cubic-bezier\(0\.2,0\.7,0\.2,1\)/)
    expect(sheet).toMatch(/@media \(prefers-reduced-motion: reduce\)\{[^}]*\}#hc-journal-scene-host \.hc-journal-scene-writing-lines\{transition:none\}/)
    // The surface moves while it is near: it is laid again at once.
    desk.seat()
    expect(brought.at(-1)?.now).toBe(true)
    // The pen put down: it goes back with its words, over the stage's time.
    boxOf(host).blur()
    await Promise.resolve()
    expect(brought.at(-1)).toEqual({ to: null, now: false })
    expect(said.at(-1)).toMatchObject({ name: 'scroll', words: LONG })
  })

  it('leaves a sheet drawn large enough to read where it lies', () => {
    const { host, scene } = standIn(LONG)
    const brought: unknown[] = []
    desk = new WritingDesk({ ...scene, stage: { ...scene.stage, bring: (...asked: unknown[]) => { brought.push(asked) } } as unknown as WritingScene['stage'] })
    desk.write('scroll')
    expect(brought).toEqual([])
    expect(parseFloat(linesOf(host).style.left)).toBeCloseTo(SPOT.x - SPOT.width / 2 + 0.2 * SPOT.width, 6)
    desk.drop()
    desk = null
    expect(brought).toEqual([])
  })

  it('shows a nib\'s stroke for the caret, never the browser\'s, and no ring round the page', () => {
    const { host, scene } = standIn('Name')
    desk = new WritingDesk(scene)
    desk.write('scroll')
    expect(linesOf(host).querySelector('.caret')).not.toBeNull()
    const sheet = host.querySelector('style[data-journal-sheet="writing"]')?.textContent ?? ''
    expect(sheet).toContain('caret-color:transparent')
    expect(sheet).toMatch(/\.caret::after\{[^}]*clip-path:polygon/)
    // Above a frame's ring for every focused thing: the caret is the focus mark.
    expect(sheet).toContain('#hc-journal-scene-host textarea.hc-journal-scene-writing:focus-visible{outline:0}')
  })

  it('sets what is typed as heavy as the page paints it, its pen over each letter at the size drawn', () => {
    const plain = standIn('Name')
    desk = new WritingDesk(plain.scene)
    desk.write('scroll')
    expect(linesOf(plain.host).style.getPropertyValue('--hc-writing-pen')).toBe('0px')
    desk.drop()
    document.body.replaceChildren()
    const inked = standIn('Name')
    const page = inked.scene.stage.page('scroll')!
    const pressed: number[] = []
    const heavy = { ...page, typeset: (text: string, invitation?: string) => ({ ...page.typeset!(text, invitation), stroke: (scale: number) => { pressed.push(scale); return Math.max(1.4, 0.7 / scale) } }) }
    desk = new WritingDesk({ ...inked.scene, stage: { ...inked.scene.stage, page: () => heavy } as unknown as WritingScene['stage'] })
    desk.write('scroll')
    const scale = pressed.at(-1)!
    expect(scale).toBeGreaterThan(0)
    expect(parseFloat(linesOf(inked.host).style.getPropertyValue('--hc-writing-pen'))).toBeCloseTo(Math.max(1.4, 0.7 / scale) * scale, 6)
    const sheet = inked.host.querySelector('style[data-journal-sheet="writing"]')?.textContent ?? ''
    expect(sheet).toMatch(/\.leaf\{[^}]*-webkit-text-stroke-width:var\(--hc-writing-pen,0px\)/)
  })

  it('opens on the surface when a tool asks to write, and sets the tool down when the box closes', async () => {
    const { host, scene, said } = standIn('Name')
    const told: string[] = []
    const page = scene.stage.page('scroll')
    const stage = {
      ...scene.stage,
      page: (name: string) => name === 'scroll' ? page : null,
      names: ['pen', 'header', 'scroll'],
      role: (name: string) => ({ pen: 'tool', header: 'header', scroll: 'surface' } as Record<string, string>)[name] ?? null,
      carried: (name: string, on: boolean) => { told.push(`${name} ${on}`) },
    } as unknown as WritingScene['stage']
    desk = new WritingDesk({ ...scene, stage })
    desk.write('pen')
    const box = boxOf(host)
    expect(box.dataset['name']).toBe('scroll')
    expect(said.at(-1)).toMatchObject({ name: 'scroll', words: '', invitation: '' })
    expect(told).toEqual([])
    box.blur()
    await Promise.resolve()
    expect(told).toEqual(['pen false'])
    expect(said.at(-1)?.name).toBe('scroll')
    // Asked on the surface itself, nothing is set down.
    desk.write('scroll')
    boxOf(host).blur()
    await Promise.resolve()
    expect(told).toEqual(['pen false'])
    // Something else with no page asks: it is not a tool, so no box.
    desk.write('header')
    expect(boxOf(host)).toBeNull()
    // A stage with nothing that has a page: no box at all.
    const bare = new WritingDesk({ ...scene, stage: { ...stage, page: () => null } as unknown as WritingScene['stage'] })
    bare.write('pen')
    expect(boxOf(host)).toBeNull()
  })

  it('sets the words itself, in the look\'s hand, for a page that does not say how', () => {
    const { host, scene } = standIn('Name\nFlavour: cocoa', false)
    desk = new WritingDesk(scene)
    desk.write('scroll')
    expect(rows(host)).toEqual(['Name', 'Flavour: cocoa'])
    expect(linesOf(host).style.font).toContain('italic')
  })
})

describe('the lines, worked out', () => {
  const page = { lines: 3.5, spacing: 0 }
  const set: WritingTypeset = deskTypeset('one two three four five six seven eight nine ten', '', 100, 20, page, halfEm)

  it('sets whole lines to a page, every word kept', () => {
    expect(set.perPage).toBe(3)
    expect(set.lines.every((line, i) => line.page === Math.floor(i / 3) && line.row === i % 3)).toBe(true)
    expect(set.lines.map(line => line.text).join(' ')).toBe(set.text)
  })

  it('finds the line a caret stands on, and the start of the next where a line wraps', () => {
    expect(writingLineAt(set, 0)).toBe(0)
    expect(writingLineAt(set, set.lines[1]!.start)).toBe(1)
    expect(writingLineAt(set, set.lines[1]!.start - 1)).toBe(0)
    expect(writingLineAt(set, set.text.length)).toBe(set.lines.length - 1)
  })

  it('goes from a place to a point and back', () => {
    for (const line of set.lines) {
      for (let at = line.start; at <= line.start + line.text.length; at++) expect(writingOffsetAt(set, line, writingXOf(set, line, at))).toBe(at)
    }
  })

  it('cuts a row where its inks change, where the selection starts and ends, and at the caret', () => {
    const line = set.lines[0]!
    // The painted text, then the space it hangs past the measure.
    const painted = line.start + line.text.length
    expect(writingRowEnd(set, line)).toBe(painted + 1)
    expect(writingPieces(set, line, 2, 6).map(piece => [piece.start, piece.end, piece.selected])).toEqual([[0, 2, false], [2, 6, true], [6, painted, false], [painted, painted + 1, false]])
    expect(writingPieces(set, line, 0, 0, 3).map(piece => [piece.start, piece.end])).toEqual([[0, 3], [3, painted], [painted, painted + 1]])
  })
})

describe('the box sets type as the sheet does (W3-R19)', () => {
  it('sets a page that does not say how in the look\'s hand, measured in the font the look spells', () => {
    const asked = new Set<string>()
    const listening: TextMeasurer = { width: (text, font) => { asked.add(font); return halfEm.width(text, font) } }
    const set = deskTypeset('Name\nFlavour: cocoa and cedar', '', 400, 39, { lines: 4, spacing: TYPE.hand.tracking! }, listening)
    const size = 39 / TYPE.hand.line
    const hand = textFont('hand', size / TYPE.hand.size)
    // Every letter was measured in the hand as the look spells it, and nothing else.
    expect([...asked]).toEqual([hand.font])
    expect(set.size).toBeCloseTo(size, 9)
    expect(set.family).toBe(TYPE_FAMILY.hand)
    // The box draws it in the same font, at the set's own size.
    expect(writingFont(set, 1).replace('/1 ', `/${TYPE.hand.line} `)).toBe(hand.font)
    // A run is as wide as its letters, counted as a reader sees them (a base and its mark are one).
    const mark = 'e\u0301'
    expect(set.width(mark)).toBeCloseTo(halfEm.width(mark, hand.font) + set.tracking, 9)
  })

  it('keeps no typesetting of its own: no letter splitter, no font spelled by hand', () => {
    for (const name of ['writing-lines.ts', 'writing-desk.ts']) {
      const code = readFileSync(join(here, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(code, name).not.toMatch(/Segmenter/)
      expect(code, name).not.toMatch(/'italic ' : ''/)
    }
  })

  it('draws the lines in the font the sheet measured, to the hundredth of a px', () => {
    const { host, scene } = standIn('Padrón 1964\nFlavour: cocoa')
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const lines = linesOf(host)
    const set = typesetSheet('Padrón 1964\nFlavour: cocoa', '', halfEm)
    const scale = Math.min(parseFloat(lines.style.width) / set.measure, (parseFloat(lines.style.height) / (SHEET_ROOM / SHEET_LINE)) / set.line)
    expect(lines.style.font).toContain(`${Math.round(set.size * scale * 100) / 100}px`)
    expect(lines.style.font).toContain('italic')
  })

  it('stands each run where the painter puts it: after the runs before it, as wide as the set says', () => {
    // A measure that kerns a colon to the space after it, as a hand's face does.
    const kerned: TextMeasurer = { width: (text, font) => halfEm.width(text, font) - 3 * (text.match(/: /g)?.length ?? 0) }
    const set = typesetSheet('Name\nFlavour: cocoa', '', kerned)
    const line = set.lines[1]!
    const [word, rest] = writingRunsAt(set, line)
    expect(set.text.slice(word!.start, word!.end)).toBe('Flavour:')
    expect(rest!.from).toBeCloseTo(set.width('Flavour:'), 9)
    // A caret two letters into the second run stands where the painter puts those letters,
    // not where the line measured whole would (the kerned pair is the painter's to lose).
    const at = rest!.start + 2
    expect(writingXOf(set, line, at)).toBeCloseTo(set.width('Flavour:') + set.width(' c'), 9)
    expect(writingXOf(set, line, at)).not.toBeCloseTo(set.width('Flavour: c'), 3)
    // And a point there finds that place again.
    expect(writingOffsetAt(set, line, writingXOf(set, line, at))).toBe(at)

    // On the screen: each run in a box as wide as the set says, at the box's scale.
    const { host, scene } = standIn('Name\nFlavour: cocoa')
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const lines = linesOf(host)
    const shown = typesetSheet('Name\nFlavour: cocoa', '', halfEm)
    const scale = Math.min(parseFloat(lines.style.width) / shown.measure, (parseFloat(lines.style.height) / (SHEET_ROOM / SHEET_LINE)) / shown.line)
    const row = [...lines.querySelectorAll('.row')][1]!
    const runs = [...row.querySelectorAll('.run')] as HTMLElement[]
    expect(runs.map(run => run.textContent)).toEqual(['Flavour:', ' cocoa'])
    for (const run of runs) {
      expect(run.style.display).toBe('inline-block')
      expect(parseFloat(run.style.width)).toBeCloseTo(shown.width(run.textContent ?? '') * scale, 6)
    }
  })

  it('gives each letter a browser spaces otherwise than the canvas a box of its own, where the sheet paints it', () => {
    const set = deskTypeset('ココア、杉 ab', '', 1000, 40, { lines: 2, spacing: 0 }, halfEm)
    const line = set.lines[0]!
    const [stretch] = writingRunsAt(set, line)
    const boxes = writingLetterBoxes(set, stretch!, stretch!.start, stretch!.end)!
    // Each kana and ideograph alone; the full-width stop kept with the letter before it; the rest together.
    expect(boxes.map(box => set.text.slice(box.start, box.end))).toEqual(['コ', 'コ', 'ア、', '杉', ' ab'])
    // Each starts where the set measures it from the run's start, and together they are the run.
    let from = 0
    for (const box of boxes) {
      expect(box.width).toBeCloseTo(set.width(set.text.slice(box.start, box.end)), 9)
      from += box.width
    }
    expect(from).toBeCloseTo(stretch!.width, 9)
    // A piece of the run (cut at a caret) is the same boxes, cut there.
    expect(writingLetterBoxes(set, stretch!, stretch!.start, stretch!.start + 1)!.map(box => set.text.slice(box.start, box.end))).toEqual(['コ'])
    // Letters that join are laid out whole, as the canvas lays them out.
    const latin = deskTypeset('cocoa and cedar', '', 1000, 40, { lines: 2, spacing: 0 }, halfEm)
    const [whole] = writingRunsAt(latin, latin.lines[0]!)
    expect(writingLetterBoxes(latin, whole!, whole!.start, whole!.end)).toBeNull()

    // On the screen: a box for each, as wide as the set says at the box's scale.
    const { host, scene } = standIn('杉の夜')
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const lines = linesOf(host)
    const shown = typesetSheet('杉の夜', '', halfEm)
    const scale = Math.min(parseFloat(lines.style.width) / shown.measure, (parseFloat(lines.style.height) / (SHEET_ROOM / SHEET_LINE)) / shown.line)
    const each = [...lines.querySelectorAll('.letter')] as HTMLElement[]
    expect(each.map(letter => letter.textContent)).toEqual(['杉', 'の', '夜'])
    for (const letter of each) expect(parseFloat(letter.style.width)).toBeCloseTo(shown.width(letter.textContent ?? '') * scale, 6)
    expect(rows(host)).toEqual(['杉の夜'])
  })

  it('keeps the canvas\'s kerning: each box starts where the stretch measured to its end puts it, less its own width', () => {
    // A face that pulls each two neighbouring wide letters together by k, as a page's kerning does.
    const k = 3
    const kerning: TextMeasurer = {
      width: (text, font) => {
        const each = letters(text)
        let pairs = 0
        for (let i = 0; i + 1 < each.length; i++) if (WIDE.test(each[i]!) && WIDE.test(each[i + 1]!)) pairs++
        return halfEm.width(text, font) - k * pairs
      },
    }
    const set = deskTypeset('杉の夜 ab', '', 1000, 40, { lines: 2, spacing: 0 }, kerning)
    const [stretch] = writingRunsAt(set, set.lines[0]!)
    const boxes = writingLetterBoxes(set, stretch!, stretch!.start, stretch!.end)!
    const textOf = (box: { start: number; end: number }): string => set.text.slice(box.start, box.end)
    expect(boxes.map(textOf)).toEqual(['杉', 'の', '夜', ' ab'])
    const startOf = (box: { start: number; end: number }): number => set.width(set.text.slice(stretch!.start, box.end)) - set.width(textOf(box))
    let sum = 0
    boxes.forEach((box, i) => {
      // Where the canvas draws its first letter when it draws the stretch whole.
      if (i > 0) expect(startOf(box)).toBeCloseTo(startOf(boxes[i - 1]!) + boxes[i - 1]!.width, 9)
      sum += box.width
    })
    expect(startOf(boxes[0]!)).toBeCloseTo(0, 9)
    // Together they are the stretch, kerned as the canvas kerns it.
    expect(sum).toBeCloseTo(stretch!.width, 9)
    expect(stretch!.width).toBeCloseTo(['杉', 'の', '夜', ' ab'].reduce((total, each) => total + set.width(each), 0) - 2 * k, 9)
    // And a box is not simply as wide as its own letters: the pair it makes with the next is kerned.
    expect(boxes.some(box => Math.abs(box.width - set.width(textOf(box))) > 1)).toBe(true)
    expect(boxes[0]!.width).toBeCloseTo(set.width('杉') - k, 9)
  })

  it('loses no letter when a piece ends inside a letter of a stretch that holds ideographs', () => {
    const text = '杉e\u0301x夜'
    const set = deskTypeset(text, '', 1000, 40, { lines: 2, spacing: 0 }, halfEm)
    const line = set.lines[0]!
    const [stretch] = writingRunsAt(set, line)
    const join = (from: number, to: number, cut?: number): string => writingPieces(set, line, from, to, cut)
      .filter(piece => piece.start >= stretch!.start && piece.end <= stretch!.end)
      .map(piece => writingLetterBoxes(set, stretch!, piece.start, piece.end)!.map(box => set.text.slice(box.start, box.end)).join('|'))
      .join('/')
    // A caret between the e and its accent.
    expect(join(0, 0, 2)).toBe('杉|e/\u0301x|夜')
    // A selection that starts and ends inside letters.
    expect(join(2, 3).replace(/[|/]/g, '')).toBe(text)
    for (let at = stretch!.start; at <= stretch!.end; at++) expect(join(0, 0, at).replace(/[|/]/g, ''), `caret at ${at}`).toBe(text)
    // Every box of a piece lies inside it, and the widths still add to the stretch.
    const pieces = writingPieces(set, line, 0, 0, 2).filter(piece => piece.end <= stretch!.end)
    let sum = 0
    for (const piece of pieces) for (const box of writingLetterBoxes(set, stretch!, piece.start, piece.end)!) {
      expect(box.start >= piece.start && box.end <= piece.end).toBe(true)
      sum += box.width
    }
    expect(sum).toBeCloseTo(stretch!.width, 9)
  })
})

describe('the box\'s words', () => {
  beforeEach(() => { Reflect.deleteProperty(globalThis, 'ioc') })

  it('has its fragment in all fourteen locales, every key under journal.writing and every text said', () => {
    expect(readdirSync(join(here, 'words'))).toContain('words.json')
    const fragment = WORDS as Record<string, Record<string, string>>
    expect(Object.keys(fragment).sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    const keys = Object.keys(fragment.en!).sort()
    expect(keys).toEqual(Object.values(WRITING_KEYS).sort())
    const tokens = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]!).sort()
    for (const [locale, words] of Object.entries(fragment)) {
      expect(Object.keys(words).sort(), locale).toEqual(keys)
      for (const each of keys) {
        expect(each.startsWith('journal.writing.')).toBe(true)
        expect(words[each]!.trim().length, `${locale} ${each}`).toBeGreaterThan(0)
        expect(tokens(words[each]!), `${locale} ${each}`).toEqual(tokens(fragment.en![each]!))
      }
    }
  })

  it('never says a bare key, and invites in today\'s English where nobody has the word', () => {
    expect(writingWord(WRITING_KEYS.folio, { page: 1, pages: 2 })).toBe('1 / 2')
    expect(writingInvitation()).toBe('Press here and tell this cigar’s story. Begin with its name, then give each part its own line, like Flavour: cocoa and cedar.')
  })

  it('names no colour of its own, and holds the caret still where less motion was asked for', () => {
    for (const name of readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))) {
      const code = readFileSync(join(here, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(code, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/)
    }
    const { host, scene } = standIn('A')
    desk = new WritingDesk(scene)
    desk.write('scroll')
    const sheet = host.querySelector('style[data-journal-sheet="writing"]')?.textContent ?? ''
    expect(sheet).toMatch(/@media \(prefers-reduced-motion: reduce\)\{[^}]*\.caret\{animation:none\}/)
    expect(sheet).toContain('caret-color:transparent')
  })
})
