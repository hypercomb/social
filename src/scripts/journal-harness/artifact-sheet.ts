// scripts/journal-harness/artifact-sheet.ts
//
// THE ARTIFACT CONTACT SHEET (milestone MS2, documentation/cigar-journal-master-plan.md 9.3).
//
// Every artifact of the journal, cut out of stills of the whole desk: at rest
// and in use, at 1440x900 and at 375x812. One row for each artifact, one
// column for each of the four.
//
// A STILL IS THE HOOK'S. Each picture handed in is a still of the whole desk
// as `stage.debug.frame(at)` gave it, laid over the ground the page reports
// (drive-journal.ts does the same). Nothing here opens a page, and nothing
// here knows an artifact: a cell is whatever the still shows inside the box
// the page reports for that name (wire.ts `Boxes.artifacts`), with a margin
// around it so a shadow, a lifted lid or a card laid beside it is in the cut.
//
// WHAT "IN USE" IS belongs to whoever takes the stills: each artifact shown
// with one of its own named fixtures (kit/decor.ts `DecorFixture`, "for
// conformance and for a contact sheet"). The name it was shown with is
// written under its cell, so the sheet says what it shows.
//
// Pure: rasters in, rasters out. It imports nothing of the journal.

import { contactSheet, type SheetCell, type SheetRow } from './contact-sheet.js'
import { blank, clampBox, type Box, type Raster } from './raster.js'
import type { CssBox } from './wire.js'

/** The two states every artifact is shown in. */
export const ARTIFACT_STATES = ['at rest', 'in use'] as const
export type ArtifactState = (typeof ARTIFACT_STATES)[number]

/** The two screens the milestone asks for. */
export const ARTIFACT_VIEWPORTS = ['1440x900', '375x812'] as const

/** What a column is called. */
export const columnOf = (viewport: string, state: ArtifactState): string => `${viewport} ${state}`

/** The sheet's columns, left to right. */
export const ARTIFACT_COLUMNS: readonly string[] =
  ARTIFACT_VIEWPORTS.flatMap(viewport => ARTIFACT_STATES.map(state => columnOf(viewport, state)))

/** One still of the whole desk, and where each artifact is in it. */
export interface DeskShot {
  /** The still as it is seen, laid over its ground; null when there is none. */
  readonly picture: Raster | null
  /** Each artifact's box on the surface, in CSS pixels (wire.ts `Boxes.artifacts`). */
  readonly boxes: Readonly<Record<string, CssBox>>
  /** Still pixels to one CSS pixel. */
  readonly scale: number
  /** What each artifact was shown with, by name: the fixture's own name. */
  readonly shown?: Readonly<Record<string, string>>
}

/** A piece of a raster, copied out; null when nothing of the box is on it. */
export function cut(raster: Raster, box: Box): Raster | null {
  const inside = clampBox(raster, box)
  if (inside.width < 1 || inside.height < 1) return null
  const piece = blank(inside.width, inside.height)
  for (let row = 0; row < inside.height; row++) {
    const from = ((inside.y + row) * raster.width + inside.x) * 4
    piece.data.set(raster.data.subarray(from, from + inside.width * 4), row * inside.width * 4)
  }
  return piece
}

/**
 * The box cut for an artifact, in still pixels: its own box grown by a
 * `margin` of its larger side all round, and never smaller than `least` CSS
 * pixels on a side, so a seal 30 pixels wide is still seen where it lies.
 */
export function cellBox(box: CssBox, scale: number, margin = 0.35, least = 96): Box {
  const grow = Math.max(box.width, box.height) * margin
  const width = Math.max(least, box.width + grow * 2)
  const height = Math.max(least, box.height + grow * 2)
  const x = box.x + box.width / 2 - width / 2
  const y = box.y + box.height / 2 - height / 2
  return {
    x: Math.round(x * scale), y: Math.round(y * scale),
    width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)),
  }
}

/** One artifact's cell from one still: its cut, and what it measures there. */
export function artifactCell(shot: DeskShot | undefined, name: string): SheetCell {
  if (!shot || !shot.picture) return { picture: null, note: 'no still' }
  const box = shot.boxes[name]
  if (!box) return { picture: null, note: 'not on the stage' }
  const picture = cut(shot.picture, cellBox(box, shot.scale))
  const size = `${Math.round(box.width)}x${Math.round(box.height)} css`
  const shown = shot.shown?.[name]
  return { picture, note: shown ? `${size}\n${shown}` : size }
}

/** A row for each artifact, a cell for each column, in the columns' order. */
export function artifactRows(
  names: readonly string[], shots: Readonly<Record<string, DeskShot>>, columns: readonly string[] = ARTIFACT_COLUMNS,
): SheetRow[] {
  return names.map(name => ({ label: name, cells: columns.map(column => artifactCell(shots[column], name)) }))
}

/** How many artifacts go on one sheet, so a sheet stays a size that opens. */
export const ARTIFACTS_A_SHEET = 6

/** The sheets, in the names' order: each holds `aSheet` artifacts at most. */
export function artifactSheets(
  names: readonly string[], shots: Readonly<Record<string, DeskShot>>, title: string,
  aSheet: number = ARTIFACTS_A_SHEET, columns: readonly string[] = ARTIFACT_COLUMNS,
): Raster[] {
  const rows = artifactRows(names, shots, columns)
  const sheets: Raster[] = []
  const each = Math.max(1, Math.floor(aSheet))
  for (let from = 0; from < rows.length; from += each) {
    const page = rows.slice(from, from + each)
    const count = Math.ceil(rows.length / each)
    sheets.push(contactSheet(page, {
      title: count > 1 ? `${title} (${sheets.length + 1} of ${count})` : title,
      columns, frame: { width: 300, height: 300 },
    }))
  }
  return sheets
}
