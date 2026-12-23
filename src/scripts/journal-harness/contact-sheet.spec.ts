// @vitest-environment node
//
// scripts/journal-harness/contact-sheet.spec.ts
//
// The sheet that sets before and after side by side: where each still lands,
// what a missing one looks like, and the small face its words are drawn in.

import { describe, expect, it } from 'vitest'
import { contactSheet, drawText, fitText, textHeight, textWidth, type SheetRow } from './contact-sheet.js'
import { blank, type Raster, type Rgba } from './raster.js'

const at = (raster: Raster, x: number, y: number): number[] =>
  [...raster.data.subarray((y * raster.width + x) * 4, (y * raster.width + x) * 4 + 4)]

const RED: Rgba = [255, 0, 0, 255]
const BLUE: Rgba = [0, 0, 255, 255]
const INK: Rgba = [1, 2, 3, 255]

/** Whether a colour appears anywhere in a box of the sheet. */
function has(raster: Raster, colour: readonly number[], x: number, y: number, width: number, height: number): boolean {
  for (let row = y; row < y + height; row++) {
    for (let column = x; column < x + width; column++) {
      const pixel = at(raster, column, row)
      if (pixel[0] === colour[0] && pixel[1] === colour[1] && pixel[2] === colour[2]) return true
    }
  }
  return false
}

describe('the sheet\'s face', () => {
  it('measures a line: five wide and one of air a letter, seven tall', () => {
    expect(textWidth('', 2)).toBe(0)
    expect(textWidth('A', 1)).toBe(5)
    expect(textWidth('AB', 2)).toBe(22)
    expect(textHeight(3)).toBe(21)
  })

  it('draws a letter from its rows of bits', () => {
    const page = blank(5, 7)
    drawText(page, 'I', 0, 0, 1, INK)
    const rows = Array.from({ length: 7 }, (_, y) => Array.from({ length: 5 }, (_, x) => (at(page, x, y)[3] ? '#' : '.')).join(''))
    expect(rows).toEqual(['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'])
  })

  it('draws at a size, a block for each bit', () => {
    const page = blank(20, 14)
    drawText(page, 'I', 0, 0, 2, INK)
    expect(at(page, 2, 0)).toEqual([1, 2, 3, 255])
    expect(at(page, 3, 1)).toEqual([1, 2, 3, 255])
    expect(at(page, 0, 0)).toEqual([0, 0, 0, 0])
  })

  it('draws small letters as capitals, and a mark it does not have as a question mark', () => {
    const small = blank(12, 7), capital = blank(12, 7)
    drawText(small, 'ab', 0, 0, 1, INK)
    drawText(capital, 'AB', 0, 0, 1, INK)
    expect([...small.data]).toEqual([...capital.data])
    const unknown = blank(6, 7), mark = blank(6, 7)
    drawText(unknown, '~', 0, 0, 1, INK)
    drawText(mark, '?', 0, 0, 1, INK)
    expect([...unknown.data]).toEqual([...mark.data])
  })

  it('cuts a line that is too long and says it did', () => {
    expect(fitText('SHORT', 1, 100)).toBe('SHORT')
    const cut = fitText('A LINE THAT IS FAR TOO LONG', 1, 60)
    expect(cut.endsWith('..')).toBe(true)
    expect(textWidth(cut, 1)).toBeLessThanOrEqual(60)
    expect(cut.length).toBeLessThan(27)
  })
})

describe('the contact sheet', () => {
  const frame = { width: 120, height: 90 }
  // Title (3 x 7), a gap, the column heads (2 x 7), a gap, below a margin of 20.
  const TOP = 20 + 21 + 16 + 14 + 16
  // The row's own label sits above its stills.
  const ROW_HEAD = 14 + 8
  const columnX = (column: number): number => 20 + column * (frame.width + 16)

  it('sets the runs side by side: a column each, in the order given', () => {
    const rows: SheetRow[] = [{ label: '1440x900 eval', cells: [{ picture: blank(120, 90, RED) }, { picture: blank(120, 90, BLUE) }] }]
    const sheet = contactSheet(rows, { title: 'default', columns: ['before', 'after'], frame })
    expect(sheet.width).toBe(20 * 2 + 2 * 120 + 16)
    expect(at(sheet, columnX(0), TOP + ROW_HEAD)).toEqual([255, 0, 0, 255])
    expect(at(sheet, columnX(0) + 119, TOP + ROW_HEAD + 89)).toEqual([255, 0, 0, 255])
    expect(at(sheet, columnX(1), TOP + ROW_HEAD)).toEqual([0, 0, 255, 255])
    // Between the two there is paper.
    expect(at(sheet, columnX(0) + 125, TOP + ROW_HEAD + 10)).toEqual([232, 232, 232, 255])
  })

  it('fits a phone and a desktop into the same frame without stretching either', () => {
    const rows: SheetRow[] = [
      { label: 'phone', cells: [{ picture: blank(375, 812, RED) }] },
      { label: 'desktop', cells: [{ picture: blank(1920, 1080, BLUE) }] },
    ]
    const sheet = contactSheet(rows, { title: 't', columns: ['run'], frame })
    // 375x812 in 120x90 is 42 wide and 90 tall.
    const top = TOP + ROW_HEAD
    expect(at(sheet, columnX(0) + 41, top + 89)).toEqual([255, 0, 0, 255])
    expect(at(sheet, columnX(0) + 43, top + 45)).toEqual([232, 232, 232, 255])
    // The second row starts a row below: head, still, note and a gap.
    const second = top + 90 + (14 + 8) + 16 + ROW_HEAD
    // 1920x1080 in 120x90 is 120 wide and 68 tall.
    expect(at(sheet, columnX(0) + 119, second + 67)).toEqual([0, 0, 255, 255])
    expect(at(sheet, columnX(0) + 60, second + 69)).not.toEqual([0, 0, 255, 255])
  })

  it('shows a missing still as a hatched frame that says so, never as a gap', () => {
    const rows: SheetRow[] = [{ label: 'row', cells: [{ picture: blank(120, 90, RED) }, { picture: null, note: 'not captured' }] }]
    const sheet = contactSheet(rows, { title: 't', columns: ['before', 'after'], frame })
    const x = columnX(1), y = TOP + ROW_HEAD
    expect(has(sheet, [205, 205, 205], x, y, 120, 90)).toBe(true)
    // The word MISSING, in the faint ink.
    expect(has(sheet, [96, 96, 96], x, y, 120, 90)).toBe(true)
    expect(has(sheet, [255, 0, 0], x, y, 120, 90)).toBe(false)
  })

  it('treats a row with too few cells as missing the rest', () => {
    const rows: SheetRow[] = [{ label: 'row', cells: [{ picture: blank(120, 90, RED) }] }]
    const sheet = contactSheet(rows, { title: 't', columns: ['before', 'after'], frame })
    expect(has(sheet, [205, 205, 205], columnX(1), TOP + ROW_HEAD, 120, 90)).toBe(true)
  })

  it('writes the title, the column heads, each row\'s label and each still\'s note', () => {
    const bare = contactSheet([{ label: '', cells: [{ picture: blank(120, 90, RED) }] }], { title: '', columns: [''], frame })
    const said = contactSheet([{ label: 'ROW', cells: [{ picture: blank(120, 90, RED), note: 'L 0.61' }] }], { title: 'TITLE', columns: ['BEFORE'], frame })
    const ink = [28, 28, 28], faint = [96, 96, 96]
    expect(has(bare, ink, 0, 0, bare.width, bare.height)).toBe(false)
    expect(has(said, ink, 20, 20, said.width - 40, 21)).toBe(true)
    expect(has(said, ink, 20, 20 + 21 + 16, 120, 14)).toBe(true)
    expect(has(said, ink, 20, TOP, 120, 14)).toBe(true)
    expect(has(said, faint, 20, TOP + ROW_HEAD + 90, 120, 22)).toBe(true)
  })

  it('grows a row for every still and keeps its width', () => {
    const row = (label: string): SheetRow => ({ label, cells: [{ picture: blank(120, 90, RED) }] })
    const one = contactSheet([row('a')], { title: 't', columns: ['run'], frame })
    const three = contactSheet([row('a'), row('b'), row('c')], { title: 't', columns: ['run'], frame })
    expect(three.width).toBe(one.width)
    expect(three.height - one.height).toBe(2 * (ROW_HEAD + 90 + 22 + 16))
  })

  it('draws a note of several lines a line at a time, and grows its row by the most lines in it', () => {
    const row = (note: string): SheetRow => ({ label: 'a', cells: [{ picture: blank(120, 90, RED), note }, { picture: blank(120, 90, RED), note: 'ONE' }] })
    const one = contactSheet([row('ONE')], { title: 't', columns: ['a', 'b'], frame })
    const three = contactSheet([row('ONE\nTWO\nTHREE')], { title: 't', columns: ['a', 'b'], frame })
    // A line of the note's face and the air under it: 14 and 4.
    expect(three.height - one.height).toBe(2 * 18)
    const faint = [96, 96, 96], under = TOP + ROW_HEAD + 90 + 6
    expect(has(three, faint, columnX(0), under + 2 * 18, 120, 14)).toBe(true)
    // The cell beside it has one line; nothing is drawn where its second would be.
    expect(has(three, faint, columnX(1), under + 18, 120, 14)).toBe(false)
  })

  it('is the same sheet for the same stills, and opaque', () => {
    const rows: SheetRow[] = [{ label: 'row', cells: [{ picture: blank(60, 90, RED), note: 'n' }, { picture: null }] }]
    const a = contactSheet(rows, { title: 't', columns: ['before', 'after'], frame })
    const b = contactSheet(rows, { title: 't', columns: ['before', 'after'], frame })
    expect([...a.data]).toEqual([...b.data])
    for (let i = 3; i < a.data.length; i += 4) if (a.data[i] !== 255) throw new Error('the sheet has a clear pixel')
  })

  it('uses a frame of 560 by 420 when none is named', () => {
    const sheet = contactSheet([], { title: 't', columns: ['before', 'after'] })
    expect(sheet.width).toBe(20 * 2 + 2 * 560 + 16)
  })
})
