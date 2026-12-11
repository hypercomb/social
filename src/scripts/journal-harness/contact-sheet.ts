// scripts/journal-harness/contact-sheet.ts
//
// THE CONTACT SHEET: before and after, side by side.
//
// One row for each still of a fixture (a viewport on a build), one column for
// each run being compared. Every still is fitted into the same frame, so a
// phone and a desktop sit in rows of one height and the two columns line up.
// A still that is missing shows as a hatched frame, never as a gap.
//
// Pure: rasters in, a raster out. The words on it are drawn from a small
// built-in face, so the sheet needs no browser and no font, and two runs of
// it over the same stills are the same bytes.
//
// The sheet's own paper and ink are the harness's, chosen only to stay out of
// the way of light and dark stills alike. They are not the journal's palette.

import { blank, fillBox, fitInside, paste, resize, type Raster, type Rgba } from './raster.js'

const PAPER: Rgba = [232, 232, 232, 255]
const INK: Rgba = [28, 28, 28, 255]
const FAINT: Rgba = [96, 96, 96, 255]
const RULE: Rgba = [150, 150, 150, 255]
const HATCH: Rgba = [205, 205, 205, 255]

/** Five wide, seven tall. A row is five bits, left to right. */
const GLYPHS: Readonly<Record<string, readonly number[]>> = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01111],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  J: [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  Q: [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  Z: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
  0: [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  1: [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  2: [0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111],
  3: [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  4: [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  5: [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  6: [0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  7: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  8: [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  9: [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '-': [0, 0, 0, 0b11111, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0b01100, 0b01100],
  ',': [0, 0, 0, 0, 0b01100, 0b00100, 0b01000],
  ':': [0, 0b01100, 0b01100, 0, 0b01100, 0b01100, 0],
  '/': [0b00001, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b10000],
  '%': [0b11000, 0b11001, 0b00010, 0b00100, 0b01000, 0b10011, 0b00011],
  '(': [0b00010, 0b00100, 0b01000, 0b01000, 0b01000, 0b00100, 0b00010],
  ')': [0b01000, 0b00100, 0b00010, 0b00010, 0b00010, 0b00100, 0b01000],
  '+': [0, 0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0],
  '=': [0, 0, 0b11111, 0, 0b11111, 0, 0],
  '_': [0, 0, 0, 0, 0, 0, 0b11111],
  '<': [0b00010, 0b00100, 0b01000, 0b10000, 0b01000, 0b00100, 0b00010],
  '>': [0b01000, 0b00100, 0b00010, 0b00001, 0b00010, 0b00100, 0b01000],
  '?': [0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0, 0b00100],
  "'": [0b00100, 0b00100, 0b01000, 0, 0, 0, 0],
  ';': [0, 0b01100, 0b01100, 0, 0b01100, 0b00100, 0b01000],
}

const GLYPH_WIDE = 5
const GLYPH_TALL = 7
/** One column of air between letters. */
const ADVANCE = GLYPH_WIDE + 1

/** How wide a line of the sheet's face is, in pixels. */
export const textWidth = (text: string, size: number): number =>
  text.length ? (text.length * ADVANCE - 1) * size : 0

export const textHeight = (size: number): number => GLYPH_TALL * size

/** Draw one line. The face has capitals only; small letters are drawn as
 *  capitals and a mark it does not have as `?`. */
export function drawText(onto: Raster, text: string, x: number, y: number, size: number, ink: Rgba = INK): void {
  let left = Math.round(x)
  const top = Math.round(y)
  for (const letter of text.toUpperCase()) {
    const glyph = GLYPHS[letter] ?? GLYPHS['?']!
    for (let row = 0; row < GLYPH_TALL; row++) {
      for (let column = 0; column < GLYPH_WIDE; column++) {
        if (!(glyph[row]! & (1 << (GLYPH_WIDE - 1 - column)))) continue
        fillBox(onto, { x: left + column * size, y: top + row * size, width: size, height: size }, ink)
      }
    }
    left += ADVANCE * size
  }
}

/** A line cut to what fits a width, ending in `..` when it was cut. */
export function fitText(text: string, size: number, width: number): string {
  if (textWidth(text, size) <= width) return text
  let cut = text
  while (cut.length > 1 && textWidth(`${cut}..`, size) > width) cut = cut.slice(0, -1)
  return `${cut}..`
}

export interface SheetCell {
  /** The still as it is seen, laid over its ground; null when there is none. */
  readonly picture: Raster | null
  /** A line under the picture: its measures, or why it is missing. A note
   *  with line breaks is drawn a line at a time, and its row grows to the
   *  most lines any of its cells has. */
  readonly note?: string
}

export interface SheetRow {
  /** What the row is: `1440x900 eval`. */
  readonly label: string
  /** One cell for each column, in the columns' order. */
  readonly cells: readonly SheetCell[]
}

export interface SheetOptions {
  readonly title: string
  /** The runs being compared, left to right: `before`, `after`. */
  readonly columns: readonly string[]
  /** The frame every still is fitted into. */
  readonly frame?: { readonly width: number; readonly height: number }
}

const MARGIN = 20
const GAP = 16
const TITLE_SIZE = 3
const HEAD_SIZE = 2
const NOTE_SIZE = 2

/** A frame with nothing to show in it. */
function hatch(onto: Raster, x: number, y: number, width: number, height: number): void {
  fillBox(onto, { x, y, width, height }, PAPER)
  for (let row = 0; row < height; row++) {
    for (let column = (row % 12); column < width; column += 12) {
      fillBox(onto, { x: x + column, y: y + row, width: 2, height: 1 }, HATCH)
    }
  }
  const word = 'MISSING'
  drawText(onto, word, x + (width - textWidth(word, HEAD_SIZE)) / 2, y + (height - textHeight(HEAD_SIZE)) / 2, HEAD_SIZE, FAINT)
}

/** Lay the stills out. Columns are side by side; a row is as tall as its
 *  tallest fitted still. */
export function contactSheet(rows: readonly SheetRow[], options: SheetOptions): Raster {
  const frame = options.frame ?? { width: 560, height: 420 }
  const columns = Math.max(1, options.columns.length)
  const width = MARGIN * 2 + columns * frame.width + (columns - 1) * GAP

  const fitted = rows.map(row => Array.from({ length: columns }, (_, column) => {
    const picture = row.cells[column]?.picture ?? null
    return picture ? fitInside(picture.width, picture.height, frame) : null
  }))
  const heights = fitted.map(sizes => Math.max(...sizes.map(size => size?.height ?? 0), Math.round(frame.height / 3)))
  const rowHead = textHeight(HEAD_SIZE) + 8
  /** One line of a note, and the air under it. One line is as it always was. */
  const noteLine = textHeight(NOTE_SIZE) + 4
  const linesOf = (note: string | undefined): string[] => (note ? note.split('\n') : [])
  const rowNotes = rows.map(row => noteLine * Math.max(1, ...row.cells.map(cell => linesOf(cell.note).length)) + 4)
  const top = MARGIN + textHeight(TITLE_SIZE) + GAP + textHeight(HEAD_SIZE) + GAP
  const height = top + heights.reduce((sum, tall, index) => sum + rowHead + tall + rowNotes[index]! + GAP, 0) + MARGIN - GAP

  const sheet = blank(width, Math.max(height, top + MARGIN), PAPER)
  // A title too long for a narrow sheet is drawn a size down before it is cut.
  const titleSize = textWidth(options.title, TITLE_SIZE) <= width - MARGIN * 2 ? TITLE_SIZE : HEAD_SIZE
  drawText(sheet, fitText(options.title, titleSize, width - MARGIN * 2), MARGIN, MARGIN, titleSize)
  options.columns.forEach((name, column) => {
    drawText(sheet, fitText(name, HEAD_SIZE, frame.width), MARGIN + column * (frame.width + GAP), MARGIN + textHeight(TITLE_SIZE) + GAP, HEAD_SIZE)
  })

  let y = top
  rows.forEach((row, index) => {
    fillBox(sheet, { x: MARGIN, y: y - GAP / 2, width: width - MARGIN * 2, height: 1 }, RULE)
    drawText(sheet, fitText(row.label, HEAD_SIZE, width - MARGIN * 2), MARGIN, y, HEAD_SIZE)
    const tall = heights[index]!
    for (let column = 0; column < columns; column++) {
      const x = MARGIN + column * (frame.width + GAP)
      const cell = row.cells[column]
      const size = fitted[index]![column]
      if (cell?.picture && size) paste(sheet, resize(cell.picture, size.width, size.height), x, y + rowHead)
      else hatch(sheet, x, y + rowHead, frame.width, tall)
      linesOf(cell?.note).forEach((line, at) => {
        drawText(sheet, fitText(line, NOTE_SIZE, frame.width), x, y + rowHead + tall + 6 + at * noteLine, NOTE_SIZE, FAINT)
      })
    }
    y += rowHead + tall + rowNotes[index]! + GAP
  })
  return sheet
}
