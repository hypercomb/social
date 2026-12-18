// @vitest-environment node
//
// scripts/journal-harness/artifact-sheet.spec.ts
//
// The artifact contact sheet (milestone MS2): what is cut for an artifact,
// what a cell says when there is nothing to cut, and how the rows and the
// sheets are laid out.

import { describe, expect, it } from 'vitest'
import {
  ARTIFACT_COLUMNS, ARTIFACTS_A_SHEET, artifactCell, artifactRows, artifactSheets, cellBox, columnOf, cut, type DeskShot,
} from './artifact-sheet.js'
import { blank, fillBox, type Raster, type Rgba } from './raster.js'

const RED: Rgba = [255, 0, 0, 255]
const PAPER: Rgba = [250, 245, 235, 255]

const at = (raster: Raster, x: number, y: number): number[] =>
  [...raster.data.subarray((y * raster.width + x) * 4, (y * raster.width + x) * 4 + 4)]

/** A desk 400 by 300 with one red thing on it. */
function desk(): Raster {
  const still = blank(400, 300, PAPER)
  fillBox(still, { x: 200, y: 100, width: 40, height: 20 }, RED)
  return still
}

const shot = (shown?: Record<string, string>): DeskShot => ({
  picture: desk(), boxes: { thing: { x: 200, y: 100, width: 40, height: 20 } }, scale: 1, ...(shown ? { shown } : {}),
})

describe('the columns', () => {
  it('are the two screens, each at rest and in use, left to right', () => {
    expect(ARTIFACT_COLUMNS).toEqual(['1440x900 at rest', '1440x900 in use', '375x812 at rest', '375x812 in use'])
    expect(columnOf('375x812', 'in use')).toBe('375x812 in use')
  })
})

describe('a cut', () => {
  it('copies the box out of the still', () => {
    const piece = cut(desk(), { x: 198, y: 98, width: 10, height: 10 })!
    expect([piece.width, piece.height]).toEqual([10, 10])
    expect(at(piece, 0, 0)).toEqual([...PAPER])
    expect(at(piece, 2, 2)).toEqual([...RED])
  })

  it('keeps only what is on the still, and is null when nothing is', () => {
    const piece = cut(desk(), { x: 390, y: 290, width: 50, height: 50 })!
    expect([piece.width, piece.height]).toEqual([10, 10])
    expect(cut(desk(), { x: 500, y: 500, width: 20, height: 20 })).toBeNull()
  })
})

describe('the box cut for an artifact', () => {
  it('is its own box grown by a margin of its larger side, about its middle', () => {
    expect(cellBox({ x: 100, y: 100, width: 200, height: 100 }, 1, 0.25, 0)).toEqual({ x: 50, y: 50, width: 300, height: 200 })
  })

  it('is never smaller than the least side, so a small thing is seen where it lies', () => {
    expect(cellBox({ x: 100, y: 100, width: 20, height: 20 }, 1, 0.35, 96)).toEqual({ x: 62, y: 62, width: 96, height: 96 })
  })

  it('is in still pixels', () => {
    expect(cellBox({ x: 100, y: 100, width: 200, height: 100 }, 2, 0.25, 0)).toEqual({ x: 100, y: 100, width: 600, height: 400 })
  })
})

describe('a cell', () => {
  it('holds the artifact, cut out, and says how large it stands', () => {
    const cell = artifactCell(shot(), 'thing')
    expect(cell.note).toBe('40x20 css')
    const picture = cell.picture!
    expect(at(picture, Math.floor(picture.width / 2), Math.floor(picture.height / 2))).toEqual([...RED])
    expect(at(picture, 0, 0)).toEqual([...PAPER])
  })

  it('says what the artifact was shown with', () => {
    expect(artifactCell(shot({ thing: 'open' }), 'thing').note).toBe('40x20 css\nopen')
  })

  it('is empty, and says why, for a still that is missing or an artifact that is not on the stage', () => {
    expect(artifactCell(undefined, 'thing')).toEqual({ picture: null, note: 'no still' })
    expect(artifactCell({ picture: null, boxes: {}, scale: 1 }, 'thing')).toEqual({ picture: null, note: 'no still' })
    expect(artifactCell(shot(), 'other')).toEqual({ picture: null, note: 'not on the stage' })
  })
})

describe('the rows and the sheets', () => {
  const shots = { [ARTIFACT_COLUMNS[0]!]: shot(), [ARTIFACT_COLUMNS[1]!]: shot({ thing: 'open' }) }

  it('are a row for each artifact and a cell for each column, in order', () => {
    const rows = artifactRows(['thing', 'other'], shots)
    expect(rows.map(row => row.label)).toEqual(['thing', 'other'])
    expect(rows[0]!.cells.map(cell => !!cell.picture)).toEqual([true, true, false, false])
    expect(rows[0]!.cells.map(cell => cell.note)).toEqual(['40x20 css', '40x20 css\nopen', 'no still', 'no still'])
    expect(rows[1]!.cells.map(cell => cell.note)).toEqual(['not on the stage', 'not on the stage', 'no still', 'no still'])
  })

  it('go on as many sheets as it takes, each holding a few', () => {
    const names = Array.from({ length: ARTIFACTS_A_SHEET * 2 + 1 }, (_, index) => `thing${index}`)
    const sheets = artifactSheets(names, shots, 'every artifact')
    expect(sheets).toHaveLength(3)
    expect(sheets[0]!.width).toBe(sheets[2]!.width)
    expect(sheets[2]!.height).toBeLessThan(sheets[0]!.height)
    expect(artifactSheets(['thing'], shots, 'one')).toHaveLength(1)
  })
})
