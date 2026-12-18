// revolucionstyle.com/cigar/shared/catalog-import.ts
//
// THE CATALOG IMPORTER, WHICH ONLY EVER DRY-RUNS (W2-23; owner decision D-31
// in documentation/cigar-journal-master-plan.md).
//
// An inventory kept somewhere else (a shop's stock list, a spreadsheet) could
// one day be read into cigars. Where it is exported from is not decided: D-31
// says the importer "dry-runs until you say where inventory is exported from".
// So this file READS an export and SAYS what it would import, and writes
// nothing at all: no resource, no pool, no browser key, no host, no effect. It
// takes no store and has no option that writes. When jwize names the export,
// the writing half is a separate, reviewed change, never a flag here.
//
// WHAT IT READS. A table, as CSV (a header row, then one row per cigar;
// comma, semicolon or tab, with quoted cells) or as JSON (an array of
// objects). A column is a cigar's word when its header folds to one of the
// five words a record is made of (brand, line, vitola, wrapper, origin;
// cigar-record.ts), or when the caller maps it to one (`columns`): what an
// export calls its columns is data the caller hands in, never a list of
// aliases kept here. Every other column is IGNORED and named as ignored, so a
// price, a stock count or a SKU is never read, never stored and never shown:
// no invented cigar is ever shown as stock (D-31).
//
// WHAT IT SAYS. Each row is made into the record it would be, by the one
// maker every cigar goes through (`makeCigarRecord`, CT5), so a row names the
// signature the same cigar has in every journal:
//
//   wouldImport  a cigar not yet in the catalog, with its row and signature
//   already      a cigar the caller says the catalog already holds (`known`)
//   repeated     a row naming a cigar an earlier row named
//   refused      a row that makes no record, with the record's own refusal
//                (`journal.cigar.refusal.<code>`)
//   ignored      the columns not read
//
// A whole export that cannot be read is refused with a code of its own
// (`journal.cigar.import.refusal.<code>`). A cell is read as one line: its
// spaces are collapsed and trimmed, as the old form's words are (cigar.ts);
// nothing else is mended.
//
// Pure: no DOM, no network, no storage, no IoC except the words a summary is
// said in. It exports and never registers.

import {
  CIGAR_RECORD_FIELDS,
  cigarWordsSpelled,
  makeCigarRecord,
  type CigarField,
  type CigarRecord,
  type CigarRecordRefusal,
  type CigarWords,
} from '../cigar-record.js'
import { foldValue } from '../cigar-words.js'
import { journalWord } from '../../journal/words/journal-words.js'

/** The only mode there is (D-31). Nothing in this file writes. */
export const CATALOG_IMPORT_MODE = 'dry-run'

export const CATALOG_IMPORT_LIMITS = Object.freeze({
  /** An export, in UTF-16 units. */
  text: 4 * 1024 * 1024,
  /** Rows read from one export, the header not counted. */
  rows: 10_000,
  /** Ignored columns named in a report. */
  ignored: 32,
})

const L = CATALOG_IMPORT_LIMITS

/** Every code a whole export is refused with. Data: a reader walks it to know each sentence it owes. */
export const CATALOG_IMPORT_REFUSAL_CODES = Object.freeze([
  'notText', 'empty', 'tooLarge', 'tooManyRows', 'notTable', 'noBrandColumn', 'columnTwice',
] as const)
export type CatalogImportRefusalCode = (typeof CATALOG_IMPORT_REFUSAL_CODES)[number]

export interface CatalogImportRefusal {
  readonly code: CatalogImportRefusalCode
  /** The i18n key of its sentence: `journal.cigar.import.refusal.<code>`. */
  readonly key: string
  /** What fills the sentence's {holes}: field names and numbers, never a cell. */
  readonly params: Readonly<Record<string, string | number>>
}

export const catalogImportRefusal = (code: CatalogImportRefusalCode, params: Readonly<Record<string, string | number>> = {}): CatalogImportRefusal =>
  Object.freeze({ code, key: `journal.cigar.import.refusal.${code}`, params: Object.freeze({ ...params }) })

export type CatalogImportFormat = 'csv' | 'json'

export interface CatalogImportOptions {
  /** How the export is written. Read from its first character when not given: `[` or `{` is JSON. */
  readonly format?: CatalogImportFormat
  /** What the export calls a cigar's word, by field: `{ brand: 'Manufacturer' }`. A field not named here is found by its own name. */
  readonly columns?: Partial<Readonly<Record<CigarField, string>>>
  /** The signatures the catalog already holds (cigar-catalog.service.ts `cigars()`). */
  readonly known?: Iterable<string>
}

/** One row that makes a record. `row` is its place in the export: the spreadsheet's row number (the header is row 1), or an item's place in a JSON array from 1. */
export interface ImportedCigar {
  readonly row: number
  readonly sig: string
  readonly record: CigarRecord
  /** The words as the row wrote them, one line each. */
  readonly written: CigarWords
}

export interface RepeatedCigar {
  readonly row: number
  readonly sig: string
  /** The row that named it first. */
  readonly first: number
}

export interface RefusedRow {
  readonly row: number
  readonly refusal: CigarRecordRefusal
}

export interface CatalogImportReport {
  readonly mode: typeof CATALOG_IMPORT_MODE
  /** Always 0: a dry run writes nothing. */
  readonly written: 0
  readonly format: CatalogImportFormat
  /** Rows read, blank rows not counted. */
  readonly rows: number
  readonly wouldImport: readonly ImportedCigar[]
  readonly already: readonly ImportedCigar[]
  readonly repeated: readonly RepeatedCigar[]
  readonly refused: readonly RefusedRow[]
  /** The columns not read, as the export names them, once each. */
  readonly ignored: readonly string[]
  /** Present when the export as a whole could not be read; every list is then empty. */
  readonly problem?: CatalogImportRefusal
}

// ── small things ────────────────────────────────────────────────────────────

class Refused extends Error {
  readonly refusal: CatalogImportRefusal
  constructor(refusal: CatalogImportRefusal) { super(refusal.code); this.refusal = refusal }
}
function refuse(code: CatalogImportRefusalCode, params: Readonly<Record<string, string | number>> = {}): never {
  throw new Refused(catalogImportRefusal(code, params))
}

/** One line: spaces collapsed, none at either end. The rest is the record maker's to judge. */
const oneLine = (value: string): string => value.trim().replace(/\s+/g, ' ')

const clip = (value: string, max = 40): string => (value.length > max ? `${value.slice(0, max)}…` : value)

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

/**
 * Which field a column is: the field whose name the caller mapped to it, or
 * whose own name its header folds to. Undefined for a column that is not a
 * cigar's word.
 */
const columnField = (header: string, columns: CatalogImportOptions['columns']): CigarField | undefined => {
  const folded = foldValue(header)
  if (!folded) return undefined
  for (const field of CIGAR_RECORD_FIELDS) {
    const named = columns?.[field]
    if (typeof named === 'string' && named.trim() && foldValue(named) === folded) return field
  }
  for (const field of CIGAR_RECORD_FIELDS) {
    if (typeof columns?.[field] === 'string' && columns[field]!.trim()) continue
    if (folded === field) return field
  }
  return undefined
}

// ── CSV ─────────────────────────────────────────────────────────────────────

/** The separator the header row uses: the one of comma, semicolon and tab it holds most of outside quotes; comma when none. */
const separatorOf = (text: string): string => {
  const counts = new Map<string, number>([[',', 0], [';', 0], ['\t', 0]])
  let quoted = false
  for (const char of text) {
    if (char === '"') quoted = !quoted
    else if (!quoted && (char === '\n' || char === '\r')) break
    else if (!quoted && counts.has(char)) counts.set(char, counts.get(char)! + 1)
  }
  let best = ','
  for (const [char, count] of counts) if (count > counts.get(best)!) best = char
  return best
}

/** The rows of a CSV text: quoted cells may hold separators, line breaks and doubled quotes. An unclosed quote is no table. */
function csvRows(text: string): string[][] {
  const separator = separatorOf(text)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let at = 0
  const endRow = (): void => {
    row.push(cell)
    rows.push(row)
    if (rows.length > L.rows + 1) refuse('tooManyRows', { max: L.rows })
    row = []
    cell = ''
  }
  while (at < text.length) {
    const char = text[at]!
    if (quoted) {
      if (char === '"') {
        if (text[at + 1] === '"') { cell += '"'; at += 2; continue }
        quoted = false
      } else cell += char
      at++
      continue
    }
    if (char === '"' && cell.trim() === '') { cell = ''; quoted = true }
    else if (char === separator) { row.push(cell); cell = '' }
    else if (char === '\r') { endRow(); if (text[at + 1] === '\n') at++ }
    else if (char === '\n') endRow()
    else cell += char
    at++
  }
  if (quoted) refuse('notTable')
  if (cell !== '' || row.length) endRow()
  return rows
}

interface TableRow { readonly row: number; readonly value: unknown }

function readCsv(text: string, columns: CatalogImportOptions['columns']): { rows: TableRow[]; ignored: string[] } {
  const all = csvRows(text)
  const header = all[0]
  if (!header || header.every(cell => !cell.trim())) refuse('empty')
  const fields: (CigarField | undefined)[] = []
  const taken = new Set<CigarField>()
  const ignored: string[] = []
  for (const cell of header) {
    const field = columnField(cell, columns)
    if (field && taken.has(field)) refuse('columnTwice', { field })
    if (field) taken.add(field)
    else if (oneLine(cell) && !ignored.includes(clip(oneLine(cell)))) ignored.push(clip(oneLine(cell)))
    fields.push(field)
  }
  if (!taken.has('brand')) refuse('noBrandColumn')
  const rows: TableRow[] = []
  all.slice(1).forEach((cells, place) => {
    if (cells.every(cell => !cell.trim())) return
    const value: Record<string, string> = {}
    fields.forEach((field, column) => {
      const said = oneLine(cells[column] ?? '')
      if (field && said) value[field] = said
    })
    rows.push({ row: place + 2, value })
  })
  return { rows, ignored }
}

// ── JSON ────────────────────────────────────────────────────────────────────

function readJson(text: string, columns: CatalogImportOptions['columns']): { rows: TableRow[]; ignored: string[] } {
  let doc: unknown
  try { doc = JSON.parse(text) } catch { return refuse('notTable') }
  if (!Array.isArray(doc)) return refuse('notTable')
  if (doc.length > L.rows) refuse('tooManyRows', { max: L.rows })
  const ignored: string[] = []
  const rows: TableRow[] = []
  doc.forEach((item, place) => {
    if (!isPlainObject(item)) { rows.push({ row: place + 1, value: item }); return }
    const value: Record<string, unknown> = {}
    const taken = new Set<CigarField>()
    for (const [name, cell] of Object.entries(item)) {
      const field = columnField(name, columns)
      if (!field) {
        if (oneLine(name) && !ignored.includes(clip(oneLine(name)))) ignored.push(clip(oneLine(name)))
        continue
      }
      if (taken.has(field)) refuse('columnTwice', { field })
      taken.add(field)
      // A number is a word as written ("1964"); an empty cell is not said; anything else goes to the maker as it is, and is refused there.
      const said = typeof cell === 'number' && Number.isFinite(cell) ? String(cell) : typeof cell === 'string' ? oneLine(cell) : cell
      if (said === '' || said === null || said === undefined) continue
      value[field] = said
    }
    rows.push({ row: place + 1, value })
  })
  return { rows, ignored }
}

// ── the dry run ─────────────────────────────────────────────────────────────

const emptyReport = (format: CatalogImportFormat, problem: CatalogImportRefusal): CatalogImportReport => Object.freeze({
  mode: CATALOG_IMPORT_MODE, written: 0, format, rows: 0,
  wouldImport: [], already: [], repeated: [], refused: [], ignored: [], problem,
})

/**
 * Read an export and say what importing it would do. Writes nothing: every
 * record is worked out in memory and handed back in the report. Never throws.
 */
export async function dryRunCatalogImport(text: unknown, options: CatalogImportOptions = {}): Promise<CatalogImportReport> {
  const raw = typeof text === 'string' ? text.replace(/^﻿/, '') : ''
  const format: CatalogImportFormat = options.format === 'csv' || options.format === 'json'
    ? options.format
    : /^\s*[[{]/.test(raw) ? 'json' : 'csv'
  if (typeof text !== 'string') return emptyReport(format, catalogImportRefusal('notText'))
  if (raw.length > L.text) return emptyReport(format, catalogImportRefusal('tooLarge', { max: L.text }))
  if (!raw.trim()) return emptyReport(format, catalogImportRefusal('empty'))

  let table: { rows: TableRow[]; ignored: string[] }
  try {
    table = format === 'json' ? readJson(raw, options.columns) : readCsv(raw, options.columns)
  } catch (error) {
    return emptyReport(format, error instanceof Refused ? error.refusal : catalogImportRefusal('notTable'))
  }
  if (table.rows.length > L.rows) return emptyReport(format, catalogImportRefusal('tooManyRows', { max: L.rows }))

  const known = new Set<string>()
  for (const sig of options.known ?? []) if (typeof sig === 'string') known.add(sig)
  const seen = new Map<string, number>()
  const wouldImport: ImportedCigar[] = []
  const already: ImportedCigar[] = []
  const repeated: RepeatedCigar[] = []
  const refused: RefusedRow[] = []
  for (const { row, value } of table.rows) {
    const made = await makeCigarRecord(value)
    if (!made.ok) { refused.push(Object.freeze({ row, refusal: made.refusal })); continue }
    const first = seen.get(made.sig)
    if (first !== undefined) { repeated.push(Object.freeze({ row, sig: made.sig, first })); continue }
    seen.set(made.sig, row)
    const cigar: ImportedCigar = Object.freeze({ row, sig: made.sig, record: made.record, written: cigarWordsSpelled(value as unknown as CigarWords) })
    ;(known.has(made.sig) ? already : wouldImport).push(cigar)
  }
  return Object.freeze({
    mode: CATALOG_IMPORT_MODE,
    written: 0,
    format,
    rows: table.rows.length,
    wouldImport: Object.freeze(wouldImport),
    already: Object.freeze(already),
    repeated: Object.freeze(repeated),
    refused: Object.freeze(refused),
    ignored: Object.freeze(table.ignored.slice(0, L.ignored)),
  })
}

// ── saying it ───────────────────────────────────────────────────────────────

/** How a sentence is said: a key and its holes, in the language the hive is speaking. */
export type ImportSay = (key: string, params?: Record<string, string | number>) => string

/**
 * The report in sentences, in the language the hive is speaking: what was
 * refused as a whole, else the counts that are not zero, the ignored columns,
 * and last, always, that nothing was written.
 */
export function catalogImportSummary(report: CatalogImportReport, say: ImportSay = journalWord): string[] {
  const lines: string[] = []
  if (report.problem) {
    lines.push(say(report.problem.key, { ...report.problem.params }))
  } else {
    lines.push(say('journal.cigar.import.would', { count: report.wouldImport.length }))
    if (report.already.length) lines.push(say('journal.cigar.import.already', { count: report.already.length }))
    if (report.repeated.length) lines.push(say('journal.cigar.import.repeated', { count: report.repeated.length }))
    if (report.refused.length) lines.push(say('journal.cigar.import.refused', { count: report.refused.length }))
    if (report.ignored.length) lines.push(say('journal.cigar.import.ignored', { columns: report.ignored.join(', ') }))
  }
  lines.push(say('journal.cigar.import.dryRun'))
  return lines
}

/** A refused row in a sentence: its place, and why, in the record's own words. */
export const refusedRowLine = (refused: RefusedRow, say: ImportSay = journalWord): string =>
  say('journal.cigar.import.row', { row: refused.row, reason: say(refused.refusal.key, { ...refused.refusal.params }) })
